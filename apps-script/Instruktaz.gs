/**
 * Panel → Ćwiczenia (punkt 7 przeglądu v80): ćwiczenia z planów aktywnych klientów bez filmu „Jak wykonać”,
 * pole na link trenera (zapis do zakładki Ćwiczenia, kolumna instruktaz) i kontrola martwych linków.
 *
 * trCwiczenia  → lista (czysta trCwiczenia_)
 * trCwFilm     → zapis linku (czysta cwFilm_), pusty link usuwa film z wiersza
 * trCwSprawdz  → sprawdzenie linków teraz (sprawdzLinki) + lista
 * sprawdzLinki → z wyzwalacza co tydzień (poniedziałek ok. 4:00, linkiWyzwalacz_) albo z panelu: każdy link z kolumny instruktaz;
 *                YouTube przez oEmbed (bez klucza API), inne adresy zwykłym GET. Wynik we właściwościach CW_MARTWE / CW_LINKI_AT / CW_LINKI_N.
 */
const LINK_MAX = 500;                  // najdłuższy link do filmu
const LINKI_PACZKA = 40;               // tyle zapytań naraz (UrlFetchApp.fetchAll)
const LINKI_CZAS_MS = 270000;          // sprawdzanie przerywa się po 4,5 min (limit Apps Script to 6 min), reszta przy następnym razie
const LINKI_MARTWE_MAX = 150;          // tyle martwych zapamiętujemy (limit rozmiaru właściwości skryptu)

const cwLc_ = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
const cwDay_ = v => v instanceof Date ? v.toISOString().slice(0, 10) : /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '';
const linkOk_ = u => typeof u === 'string' && u.length <= LINK_MAX && /^https?:\/\/[^\s"<>]+$/i.test(u);

/** Czysta funkcja: adres, pod którym sprawdzamy link (YouTube → oEmbed, bo strona filmu zwraca 200 także dla usuniętego). */
function linkProbe_(u) {
  const s = String(u || '').trim();
  if (/^https?:\/\/(www\.|m\.)?(youtube\.com\/(watch|shorts\/|embed\/)|youtu\.be\/)/i.test(s)) return 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(s);
  return s;
}
/** Czysta funkcja: kod odpowiedzi → 'brak' (usunięty), 'prywatny' (bez dostępu), '' (działa) albo null (nie wiadomo: błąd serwera, limit, brak odpowiedzi). */
function linkStan_(code) {
  const c = Number(code);
  if (c >= 200 && c < 400) return '';
  if (c === 404 || c === 410 || c === 400) return 'brak';
  if (c === 401 || c === 403) return 'prywatny';
  return null;
}

/**
 * Czysta funkcja: lista do panelu.
 * plan: wiersze Planu (klient, cwiczenie, data, zrodlo), cw: wiersze Ćwiczeń, klienci: wiersze Klientów, martwe: [{u, s, at}] z ostatniego sprawdzenia.
 * → {missing: [{name, inBase, n, clients, last, as: [nazwy z planu]}], dead: [{name, url, why, n}], links}
 * missing: nazwa z bazy (albo z planu, gdy bazy brak) bez filmu, od najczęściej używanych (klienci, potem wiersze planu);
 * kompleks „A + B” daje osobne części; usunięte przez klienta i wiersze nieaktywnych klientów pominięte.
 */
function trCwiczenia_(plan, cw, klienci, martwe) {
  const act = {}; (klienci || []).forEach(k => { const id = cwLc_(k.klient_id); if (id && String(k.aktywny).trim().toUpperCase() !== 'NIE') act[id] = 1; });
  const ix = exIndex_(cw), M = {}, use = {};
  (plan || []).forEach(r => {
    const id = cwLc_(r.klient), raw = exStr_(r.cwiczenie).trim().replace(/\s+/g, ' ');
    if (!act[id] || !raw || /^usuniete/.test(cwLc_(r.zrodlo)) || sekcjaNazwa_(raw)) return;   // dawne pseudo-ćwiczenie „Rozgrzewka + …” to nie ćwiczenie do filmu
    const parts = exComplex_(ix, raw).parts;
    const day = cwDay_(r.data);
    parts.forEach(p => {
      const name = p.e ? p.e.name : p.n, k = exKey_(name);
      const u = use[k] = use[k] || { n: 0, cl: {}, last: '' }; u.n++; u.cl[id] = 1; if (day > u.last) u.last = day;
      if (p.e && p.e.info) return;
      const m = M[k] = M[k] || { name: name, inBase: !!p.e, as: [] };
      if (exKey_(raw) !== k && m.as.length < 3 && m.as.indexOf(raw) < 0) m.as.push(raw);
    });
  });
  const stat = k => ({ n: use[k].n, clients: Object.keys(use[k].cl).length, last: use[k].last });
  const missing = Object.keys(M).map(k => Object.assign(M[k], stat(k)))
    .sort((a, b) => b.clients - a.clients || b.n - a.n || a.name.localeCompare(b.name, 'pl'));
  const why = {}; (martwe || []).forEach(x => { if (x && x.u) why[x.u] = x.s; });
  const dead = [], seen = {};
  let links = 0;
  (cw || []).forEach(r => {
    const name = exStr_(r.cwiczenie).trim(), u = exStr_(r.instruktaz).trim(), k = exKey_(name);
    if (!name || !u || exStr_(r.glowna).trim() || seen[k]) return; seen[k] = 1; links++;
    if (why[u]) dead.push({ name: name, url: u, why: why[u], n: use[k] ? use[k].n : 0 });
  });
  dead.sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'pl'));
  const steps = (cw || []).filter(r => cwSkok_(r.skok) && !exStr_(r.glowna).trim()).map(r => ({ name: exStr_(r.cwiczenie).trim(), step: cwSkok_(r.skok) })).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  return { missing: missing, dead: dead, links: links, steps: steps };
}

/**
 * Czysta funkcja: zapis linku do zakładki Ćwiczenia → {i: indeks wiersza danych (od 0), value} albo {add: nowy wiersz}.
 * Wiersz = dokładna nazwa ćwiczenia (bez wierszy z „glowna”); nazwy spoza bazy dostają nowy wiersz. Pusty link = usunięcie filmu z wiersza.
 */
function cwFilm_(rows, name, url) {
  const n = exStr_(name).trim().replace(/\s+/g, ' '), u = exStr_(url).trim();
  if (!n || n.length > 120) throw new Error('Brak nazwy ćwiczenia.');
  if (u && !linkOk_(u)) throw new Error('Link musi zaczynać się od https:// (najwyżej ' + LINK_MAX + ' znaków).');
  const i = (rows || []).findIndex(r => exKey_(r.cwiczenie) === exKey_(n) && !exStr_(r.glowna).trim());
  if (i >= 0) return { i: i, value: u };
  if (!u) throw new Error('Nie ma takiego ćwiczenia w bazie.');
  return { add: CW_HEADERS.map(h => h === 'cwiczenie' ? n : h === 'instruktaz' ? u : '') };
}

function trCwiczenia() {
  const p = PropertiesService.getScriptProperties();
  let martwe = []; try { martwe = JSON.parse(p.getProperty('CW_MARTWE') || '[]'); } catch (e) {}
  return Object.assign(trCwiczenia_(pgTable_('Plan', ['klient', 'cwiczenie', 'data', 'zrodlo']), tableOf_('Ćwiczenia'), tableOf_('Klienci'), martwe), {
    at: p.getProperty('CW_LINKI_AT') || '', checked: Number(p.getProperty('CW_LINKI_N')) || 0,
    trigger: ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sprawdzLinki') });
}

function trCwFilm(name, url) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_('Ćwiczenia', CW_HEADERS), w = cwFilm_(tableOf_('Ćwiczenia'), name, url);
    if (w.add) sh.appendRow(plainRow_(w.add));
    else sh.getRange(w.i + 2, CW_HEADERS.indexOf('instruktaz') + 1).setValue(plain_(w.value));
    cwCacheClear_();
  } finally { lock.releaseLock(); }
  return trCwiczenia();
}

function trCwSprawdz() {
  sprawdzLinki();
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sprawdzLinki')) linkiWyzwalacz_();
  return trCwiczenia();
}

/** Sprawdza linki z kolumny instruktaz (każdy adres raz); martwe zapisuje we właściwościach. */
function sprawdzLinki() {
  const t0 = Date.now(), urls = [...new Set(tableOf_('Ćwiczenia').filter(r => !exStr_(r.glowna).trim()).map(r => exStr_(r.instruktaz).trim()).filter(linkOk_))];
  const dead = []; let n = 0;
  for (let i = 0; i < urls.length && Date.now() - t0 < LINKI_CZAS_MS; i += LINKI_PACZKA) {
    const part = urls.slice(i, i + LINKI_PACZKA);
    let res = [];
    try { res = UrlFetchApp.fetchAll(part.map(u => ({ url: linkProbe_(u), muteHttpExceptions: true, followRedirects: true }))); } catch (e) { continue; }
    res.forEach((r, j) => { n++; const s = linkStan_(r.getResponseCode()); if (s) dead.push({ u: part[j], s: s }); });
  }
  const p = PropertiesService.getScriptProperties();
  p.setProperty('CW_MARTWE', JSON.stringify(dead.slice(0, LINKI_MARTWE_MAX)));
  p.setProperty('CW_LINKI_AT', new Date().toISOString());
  p.setProperty('CW_LINKI_N', String(n));
  return { n: n, dead: dead.length };
}

function linkiWyzwalacz_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'sprawdzLinki').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('sprawdzLinki').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(4).create();
}

/* ---------- szukanie w bazie ćwiczeń, aliasy i nowe ćwiczenia (Claude przez MCP, 28.11.2026) ----------
 * trCwSzukaj(q, {limit, strona}) → czysta cwSzukaj_: najpierw dopasowanie jak w aplikacji (exFind_: nazwa, alias, nazwa podstawowa,
 * te same słowa, skróty DB / SL / RDL), potem przybliżone: słowa bez wielkości liter i polskich znaków (jak lib exSearch),
 * podobieństwo słów (literówki, odmiana: „sztangi” ~ „sztanga”), od najlepszego. Bez q: cała baza (nazwa + aliasy) stronami.
 * cwPropozycje_ = 3 najbliższe do ostrzeżeń przy zapisie (prowadzony, zmiana planu).
 * trCwAlias(nazwa, alias) → czysta cwAlias_: alias dopisany do kolumny aliasy; alias innego ćwiczenia = błąd.
 * trCwDodaj(f) → czysta cwDodaj_: nowy wiersz (albo wypełniona zaślepka z tą nazwą), bez zmiany kolumn zakładki.
 * trCwZmien(f) → czysta cwZmien_: partie, grupa, film, usunięcie aliasu, nowa nazwa (stara zostaje aliasem) w istniejącym wierszu.
 */
const CW_SKROTY = { ohp: 'overhead press', mc: 'martwy ciag', bp: 'bench press' };   // skróty w zapytaniu (po złożeniu znaków); DB, SL, RDL… z EX_ABBR
const CW_SZUKAJ_MIN = 0.5;             // niższy wynik = nie pokazujemy
const CW_SZUKAJ_MAX = 50;              // najwięcej trafień naraz
const CW_LISTA_STRONA = 100;           // bez q: tyle ćwiczeń na stronę
const CW_ALIAS_MAX = 80;

/** bez wielkości liter i polskich znaków, tylko litery i cyfry rozdzielone spacją */
const cwFold_ = v => exStr_(v).toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const cwWords_ = v => cwFold_(v).split(' ').filter(Boolean).map(w => CW_SKROTY[w] || EX_ABBR[w] || w).join(' ').split(' ').filter(w => w && EX_STOP.indexOf(w) < 0);

/** Czysta: wiersze zakładki Ćwiczenia → [{name, aliases, info, parts, group}] (bez zaślepek; wiersz z „glowna” = alias ćwiczenia głównego). */
function cwEntries_(rows) {
  const ix = exIndex_(rows), by = {}, out = [];
  (rows || []).forEach(r => {
    const name = exStr_(r.cwiczenie).trim().replace(/\s+/g, ' '), k = exKey_(name); if (!name || cwEmpty_(r) || exStr_(r.glowna).trim() || by[k]) return;
    const e = ix.k[k], g = exStr_(r.grupa).trim().toUpperCase();
    by[k] = { name: name, aliases: cwList_(r.aliasy), info: e ? e.info : '', parts: e ? e.parts : [], group: GROUPS.indexOf(g) >= 0 ? g : '' };
    out.push(by[k]);
  });
  (rows || []).forEach(r => {
    const g = exStr_(r.glowna).trim(), n = exStr_(r.cwiczenie).trim(); if (!g || !n) return;
    const e = exFind_(ix, g), x = e && by[exKey_(e.name)];
    if (x && x.aliases.map(exKey_).indexOf(exKey_(n)) < 0) x.aliases.push(n);
  });
  return out;
}

/** podobieństwo dwóch słów 0–1: to samo 1, początek (≥ 4 litery i ≥ 60% dłuższego) 0,84–1, inaczej 1 − odległość Levenshteina / dłuższe */
function cwSim_(a, b) {
  if (a === b) return 1;
  const lo = Math.min(a.length, b.length), hi = Math.max(a.length, b.length);
  if (lo >= 4 && lo / hi >= 0.6 && (a.indexOf(b) === 0 || b.indexOf(a) === 0)) return 0.6 + 0.4 * lo / hi;
  if (hi - lo > 3) return 0;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return Math.max(0, 1 - p[b.length] / hi);
}

/** wynik etykiety (nazwa albo alias) dla słów zapytania qw i złożonego zapytania qs */
function cwLabelScore_(qw, qs, label, memo) {
  const ls = cwFold_(label); if (!ls) return 0;
  if (ls === qs) return 1;
  const lw = cwWords_(label); if (!lw.length || !qw.length) return 0;
  memo = memo || {};
  const sim = (w, x) => { const k = w + '|' + x; return k in memo ? memo[k] : (memo[k] = cwSim_(w, x)); };
  const best = qw.map(w => Math.max.apply(null, lw.map(x => sim(w, x))));
  const qAvg = best.reduce((a, b) => a + b, 0) / qw.length;
  const lCov = lw.filter(x => qw.some(w => sim(w, x) >= 0.75)).length / lw.length;
  let sc = 0.7 * qAvg + 0.25 * lCov;
  if (qs.length >= 3 && (' ' + ls + ' ').indexOf(' ' + qs + ' ') >= 0) sc = Math.max(sc, 0.85 + 0.1 * qs.length / ls.length);
  return Math.min(sc, 0.99);
}

/**
 * Czysta: szukanie w bazie. q pusty → {razem, strona, stron, cwiczenia: [{nazwa, aliasy}]} (alfabetycznie, CW_LISTA_STRONA na stronę);
 * q → {q, razem, cwiczenia: [{nazwa, aliasy, grupa, partie, film, wynik, trafienie}]} od najlepszego (trafienie = alias, po którym znaleziono).
 */
function cwSzukaj_(rows, q, o) {
  o = o || {};
  const all = cwEntries_(rows), qs = cwFold_(q);
  if (!qs) {
    const per = Math.max(1, Math.min(200, Math.floor(Number(o.limit)) || CW_LISTA_STRONA)), stron = Math.max(1, Math.ceil(all.length / per));
    const strona = Math.max(1, Math.min(stron, Math.floor(Number(o.strona)) || 1));
    return { razem: all.length, strona: strona, stron: stron,
      cwiczenia: all.slice().sort((a, b) => a.name.localeCompare(b.name, 'pl')).slice((strona - 1) * per, strona * per)
        .map(e => e.aliases.length ? { nazwa: e.name, aliasy: e.aliases.join('; ') } : { nazwa: e.name }) };
  }
  const limit = Math.max(1, Math.min(CW_SZUKAJ_MAX, Math.floor(Number(o.limit)) || 10)), qw = cwWords_(q);
  const app = exFind_(exIndex_(rows), q), appK = app ? exKey_(app.name) : '', memo = {};
  const hits = all.map(e => {
    let best = 0, by = '';
    [e.name].concat(e.aliases).forEach((l, i) => { const sc = cwLabelScore_(qw, qs, l, memo); if (sc > best) { best = sc; by = i ? l : ''; } });
    if (appK && exKey_(e.name) === appK && best < 0.97) {                      // tak samo rozpozna aplikacja (exFind_)
      best = 0.97; by = e.aliases.find(a => exKey_(a) === exKey_(q)) || (exKey_(e.name) === exKey_(q) ? '' : by);
    }
    return { e: e, sc: best, by: by };
  }).filter(h => h.sc >= CW_SZUKAJ_MIN)
    .sort((a, b) => b.sc - a.sc || !!b.e.info - !!a.e.info || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name, 'pl'));
  const out = { q: exStr_(q).trim(), razem: hits.length, cwiczenia: hits.slice(0, limit).map(h => {
    const x = { nazwa: h.e.name, aliasy: h.e.aliases.slice(0, 12), grupa: h.e.group || groupOf_('', h.e.name), partie: h.e.parts, film: !!h.e.info, wynik: Math.round(h.sc * 100) / 100 };
    if (!h.e.group) x.grupa_z_nazwy = true;
    if (h.by) x.trafienie = h.by;
    return x;
  }) };
  return o.part ? out : Object.assign(out, cwKompleks_(rows, q));
}

/**
 * Czysta: kompleks „A + B” bez własnego wiersza w bazie → {kompleks: true, rozpoznany, partie, skladowe: [{czesc, nazwa, wynik, film, partie, grupa}
 * albo {czesc, w_bazie: false, propozycje}]}; inna nazwa → {}. Składowe jak w aplikacji (exComplex_), więc „rozpoznany” = aplikacja pokaże filmy wszystkich.
 */
function cwKompleks_(rows, q) {
  const c = exComplex_(exIndex_(rows), q); if (!c.complex) return {};
  const partie = [];
  const skladowe = c.parts.map(p => {
    if (!p.e) return { czesc: p.n, w_bazie: false, propozycje: cwPropozycje_(rows, p.n, 3) };
    p.e.parts.forEach(x => { if (partie.indexOf(x) < 0) partie.push(x); });
    const hit = cwSzukaj_(rows, p.n, { limit: 5, part: true }).cwiczenia.filter(x => exKey_(x.nazwa) === exKey_(p.e.name))[0];
    return { czesc: p.n, nazwa: p.e.name, wynik: hit ? hit.wynik : 0.97, film: !!p.e.info, partie: p.e.parts, grupa: p.e.group || groupOf_('', p.e.name) };
  });
  return { kompleks: true, rozpoznany: !c.missing.length, partie: partie, skladowe: skladowe };
}

/** Czysta: nazwa spoza bazy albo składowa kompleksu spoza bazy → ostrzeżenie do warn i {cwiczenie, skladowa?, propozycje} do unknown; sug(nazwa) = propozycje. */
function exWarn_(ix, name, sug, warn, unknown) {
  const c = exComplex_(ix, name), n = exStr_(name).trim().replace(/\s+/g, ' ');
  c.missing.forEach(m => {
    const p = sug ? sug(m) : [], near = p.length ? '; najbliższe w bazie: ' + cwPropTxt_(p) : '';
    if (c.complex) { warn.push('kompleks „' + n + '”: składowa „' + m + '” spoza bazy, więc bez filmu i partii' + near); unknown.push({ cwiczenie: n, skladowa: m, propozycje: p }); }
    else { warn.push(n + ': nie ma w bazie ćwiczeń, więc brak filmu i partii' + near); unknown.push({ cwiczenie: n, propozycje: p }); }
  });
}

/** Czysta: podgląd wczytania planu → ostrzeżenia o nazwach spoza bazy (każda nazwa raz, najwyżej CW_PLAN_WARN), bez pseudo-ćwiczeń „Rozgrzewka + …”. */
const CW_PLAN_WARN = 15;
function planUnknown_(rows, cw) {
  const ix = exIndex_(cw), seen = {}, warn = [], unknown = [];
  (rows || []).forEach(r => {
    const n = exStr_(r.cwiczenie).trim(), k = exKey_(n);
    if (!k || seen[k] || sekcjaNazwa_(n) || /^(rozgrzewka|aktywacja)/i.test(n)) return; seen[k] = 1;
    if (warn.length < CW_PLAN_WARN) exWarn_(ix, n, m => cwPropozycje_(cw, m, 3), warn, unknown);
  });
  return warn;
}

/** Czysta: n najbliższych ćwiczeń z bazy dla nazwy spoza bazy → [{nazwa, alias?}]. */
function cwPropozycje_(rows, name, n) {
  return cwSzukaj_(rows, name, { limit: n || 3 }).cwiczenia.map(x => x.trafienie ? { nazwa: x.nazwa, alias: x.trafienie } : { nazwa: x.nazwa });
}
/** propozycje → „Press (alias „Wyciskanie żołnierskie”), Push Press” */
const cwPropTxt_ = p => (p || []).map(x => x.nazwa + (x.alias ? ' (alias „' + x.alias + '”)' : '')).join(', ');

/** nazwa albo alias z zapisu: jedna linia, bez „;” (rozdziela aliasy), najwyżej CW_ALIAS_MAX znaków */
function cwName_(v, what) {
  const t = exStr_(v).replace(/\s+/g, ' ').trim();
  if (t.length < 2 || t.length > CW_ALIAS_MAX) throw new Error(what + ': od 2 do ' + CW_ALIAS_MAX + ' znaków.');
  if (/;/.test(t)) throw new Error(what + ': bez średnika (rozdziela aliasy w bazie).');
  return t;
}

/** Czysta: alias do istniejącego ćwiczenia → {i: indeks wiersza danych, value: nowe aliasy, name, alias, same?, note?}. */
function cwAlias_(rows, name, alias) {
  const ix = exIndex_(rows), n = cwName_(name, 'Nazwa ćwiczenia'), a = cwName_(alias, 'Alias');
  const e = ix.k[exKey_(n)];
  if (!e) { const p = cwPropozycje_(rows, n, 3); throw new Error('Nie ma ćwiczenia „' + n + '” w bazie.' + (p.length ? ' Najbliższe: ' + cwPropTxt_(p) + '.' : '')); }
  const i = (rows || []).findIndex(r => exKey_(r.cwiczenie) === exKey_(e.name) && !exStr_(r.glowna).trim() && !cwEmpty_(r));
  if (i < 0) throw new Error('Nie znalazłem wiersza „' + e.name + '” w zakładce Ćwiczenia.');
  const other = ix.k[exKey_(a)];
  if (other && other.name !== e.name) throw new Error('„' + a + '” wskazuje już na inne ćwiczenie: „' + other.name + '”. Nie dopisuję.');
  if (other) return { i: i, name: e.name, alias: a, same: true, value: exStr_(rows[i].aliasy) };
  const near = exFind_(ix, a), out = { i: i, name: e.name, alias: a, value: cwList_(rows[i].aliasy).concat([a]).join('; ') };
  if (near && near.name !== e.name) out.note = 'Wcześniej „' + a + '” trafiało w przybliżeniu w „' + near.name + '”; teraz trafi w „' + e.name + '”.';
  return out;
}

/**
 * Czysta: nowe ćwiczenie f = {nazwa, aliasy?: [], grupa?, partie?: [], film?} → {row (CW_HEADERS), i? (zaślepka do wypełnienia), warn: []}.
 * Nazwa albo alias, który już wskazuje na ćwiczenie z bazy = błąd (wtedy alias przez cwAlias_).
 */
function cwDodaj_(rows, f) {
  f = f || {};
  const ix = exIndex_(rows), n = cwName_(f.nazwa, 'Nazwa ćwiczenia'), warn = [];
  const dup = ix.k[exKey_(n)];
  if (dup) throw new Error('„' + n + '” jest już w bazie' + (dup.name !== n ? ' jako „' + dup.name + '”' : '') + '. Dopisz alias albo wybierz inną nazwę.');
  const near = exFind_(ix, n);
  if (near) warn.push('Dotąd „' + n + '” trafiało w przybliżeniu w „' + near.name + '”; teraz będzie osobnym ćwiczeniem.');
  const al = [];
  [].concat(f.aliasy || []).forEach(v => {
    const a = cwName_(v, 'Alias'), o = ix.k[exKey_(a)];
    if (o) throw new Error('Alias „' + a + '” wskazuje już na „' + o.name + '”.');
    if (exKey_(a) !== exKey_(n) && al.map(exKey_).indexOf(exKey_(a)) < 0) al.push(a);
  });
  const g = exStr_(f.grupa).trim().toUpperCase();
  if (g && GROUPS.indexOf(g) < 0) throw new Error('Grupa: ' + GROUPS.join(' / ') + ' albo puste.');
  const known = {}; cwEntries_(rows).forEach(e => e.parts.forEach(p => { known[p] = 1; }));
  const parts = [].concat(f.partie || []).join(';').split(/[;,]/).map(p => p.trim().toLowerCase()).filter((p, i, l) => p && l.indexOf(p) === i);
  const odd = parts.filter(p => Object.keys(known).length && !known[p]);
  if (odd.length) warn.push('Partie spoza bazy (literówka?): ' + odd.join(', ') + '. Znane: ' + Object.keys(known).sort().join(', ') + '.');
  const u = exStr_(f.film).trim();
  if (u && !linkOk_(u)) throw new Error('Link do filmu musi zaczynać się od https:// (najwyżej ' + LINK_MAX + ' znaków).');
  if (latwiejErr_(f.latwiej)) throw new Error(latwiejErr_(f.latwiej));
  const val = { cwiczenie: n, aliasy: al.join('; '), instruktaz: u, partia: parts.join('; '), zamienniki: '', grupa: g, glowna: '', latwiej: latwiej_(f.latwiej), skok: skokIn_(f.skok) };
  if (cwEmpty_(val)) val.grupa = groupOf_('', n);   // sama nazwa = zaślepka, której aplikacja nie rozpoznaje (cwEmpty_), więc dostaje grupę z nazwy
  const out = { row: CW_HEADERS.map(h => val[h]), name: n, warn: warn };
  const ph = (rows || []).findIndex(r => exKey_(r.cwiczenie) === exKey_(n) && cwEmpty_(r));   // zaślepka z „Uzupełnij listę ćwiczeń”
  if (ph >= 0) out.i = ph;
  return out;
}

/** Czysta: skok ciężaru z panelu / Claude → liczba z CW_SKOKI albo '' (puste = 2,5 kg); inna wartość = błąd */
function skokIn_(v) {
  if (blank_(v)) return '';
  const k = cwSkok_(v); if (!k) throw new Error('Skok ciężaru: ' + CW_SKOKI.join(' / ').replace(/\./g, ',') + ' kg albo puste.');
  return k;
}
/**
 * Czysta: zmiana istniejącego ćwiczenia f = {nazwa, partie?: [], grupa?, film?, usun_aliasy?: [], nowa_nazwa?}
 * → {i, set: {kolumna: wartość}, name, zmiany: [opis], warn: []}. Pole pominięte = bez zmian; partie [] / grupa '' / film '' czyszczą.
 * nowa_nazwa: stara nazwa przechodzi do aliasów (plany i Log z dawną nazwą dalej trafiają w to ćwiczenie).
 */
function cwZmien_(rows, f) {
  f = f || {};
  const ix = exIndex_(rows), n = cwName_(f.nazwa, 'Nazwa ćwiczenia'), e = ix.k[exKey_(n)], warn = [], zm = [], set = {};
  if (!e) { const p = cwPropozycje_(rows, n, 3); throw new Error('Nie ma ćwiczenia „' + n + '” w bazie.' + (p.length ? ' Najbliższe: ' + cwPropTxt_(p) + '.' : '')); }
  const i = (rows || []).findIndex(r => exKey_(r.cwiczenie) === exKey_(e.name) && !exStr_(r.glowna).trim() && !cwEmpty_(r));
  if (i < 0) throw new Error('Nie znalazłem wiersza „' + e.name + '” w zakładce Ćwiczenia.');
  const r = rows[i];
  let al = cwList_(r.aliasy), name = exStr_(r.cwiczenie).trim().replace(/\s+/g, ' ');
  if (f.partie !== undefined) {
    const known = {}; cwEntries_(rows).forEach(x => x.parts.forEach(p => { known[p] = 1; }));
    const parts = [].concat(f.partie || []).join(';').split(/[;,]/).map(p => p.trim().toLowerCase()).filter((p, j, l) => p && l.indexOf(p) === j);
    const odd = parts.filter(p => Object.keys(known).length && !known[p]);
    if (odd.length) warn.push('Partie spoza bazy (literówka?): ' + odd.join(', ') + '. Znane: ' + Object.keys(known).sort().join(', ') + '.');
    set.partia = parts.join('; '); zm.push('partie: ' + (exStr_(r.partia).trim() || '–') + ' → ' + (set.partia || '–'));
  }
  if (f.grupa !== undefined) {
    const g = exStr_(f.grupa).trim().toUpperCase();
    if (g && GROUPS.indexOf(g) < 0) throw new Error('Grupa: ' + GROUPS.join(' / ') + ' albo puste.');
    set.grupa = g; zm.push('grupa: ' + (exStr_(r.grupa).trim() || '–') + ' → ' + (g || '– (z nazwy)'));
  }
  if (f.film !== undefined) {
    const u = exStr_(f.film).trim();
    if (u && !linkOk_(u)) throw new Error('Link do filmu musi zaczynać się od https:// (najwyżej ' + LINK_MAX + ' znaków).');
    set.instruktaz = u; zm.push(u ? 'film: nowy link' : 'film: usunięty');
  }
  if (f.latwiej !== undefined) {                                             // łatwiejsza wersja (30.11): domyślna dla każdego planu, plan ma pierwszeństwo
    if (latwiejErr_(f.latwiej)) throw new Error(latwiejErr_(f.latwiej));
    const l = latwiej_(f.latwiej);
    if (l && (exKey_(l) === exKey_(name) || (ix.k[exKey_(l)] && ix.k[exKey_(l)].name === e.name))) throw new Error('Łatwiejsza wersja musi być innym ćwiczeniem niż „' + name + '”.');
    set.latwiej = l; zm.push('łatwiej: ' + (latwiej_(r.latwiej) || '–') + ' → ' + (l || '–'));
    if (l && !ix.k[exKey_(l)]) warn.push('„' + l + '” nie ma w bazie: zapisze się bez filmu i partii (cwiczenie_dodaj albo cwiczenie_alias).');
  }
  if (f.skok !== undefined) {                                                // domyślny skok ciężaru (22.12): przyciski i podpowiedzi w aplikacji
    const k = skokIn_(f.skok); set.skok = k; zm.push('skok: ' + (cwSkok_(r.skok) || '–') + ' → ' + (k || '– (2,5 kg)'));
  }
  [].concat(f.usun_aliasy || []).forEach(v => {
    const a = exStr_(v).replace(/\s+/g, ' ').trim(), j = al.map(exKey_).indexOf(exKey_(a));
    if (j < 0) throw new Error('„' + a + '” nie jest aliasem „' + name + '” w kolumnie aliasy' + (ix.k[exKey_(a)] && ix.k[exKey_(a)].name !== e.name ? ' (wskazuje na „' + ix.k[exKey_(a)].name + '”)' : '') + '.');
    zm.push('usunięty alias: ' + al[j]); al.splice(j, 1); set.aliasy = al.join('; ');
  });
  if (f.nowa_nazwa !== undefined) {
    const nn = cwName_(f.nowa_nazwa, 'Nowa nazwa'), o = ix.k[exKey_(nn)];
    if (o && o.name !== e.name) throw new Error('„' + nn + '” wskazuje już na inne ćwiczenie: „' + o.name + '”.');
    if (nn !== name) {
      al = al.filter(a => exKey_(a) !== exKey_(nn));
      if (exKey_(nn) !== exKey_(name) && al.map(exKey_).indexOf(exKey_(name)) < 0) al.push(name);
      zm.push('nazwa: ' + name + ' → ' + nn + (exKey_(nn) !== exKey_(name) ? ' (stara nazwa została aliasem)' : ''));
      set.cwiczenie = nn; set.aliasy = al.join('; '); name = nn;
      if ((rows || []).some(x => exKey_(x.glowna) === exKey_(e.name))) warn.push('Wiersze z „glowna” = „' + e.name + '” dalej trafiają w to ćwiczenie, bo stara nazwa jest aliasem.');
    }
  }
  if (!zm.length) throw new Error('Nic do zmiany: podaj partie, grupa, film, latwiej, skok, usun_aliasy albo nowa_nazwa.');
  return { i: i, set: set, name: name, zmiany: zm, warn: warn };
}

/** Claude: szukanie w bazie (tylko odczyt). */
function trCwSzukaj(q, o) {
  return cwSzukaj_(cwRowsCached_(), q, o);
}

/** Claude: alias do istniejącego ćwiczenia (kolumna aliasy). */
function trCwAlias(name, alias) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_('Ćwiczenia', CW_HEADERS), w = cwAlias_(tableOf_('Ćwiczenia'), name, alias);
    if (!w.same) { sh.getRange(w.i + 2, CW_HEADERS.indexOf('aliasy') + 1).setValue(plain_(w.value)); cwCacheClear_(); }
    return { name: w.name, alias: w.alias, same: !!w.same, aliases: cwList_(w.value), note: w.note || '' };
  } finally { lock.releaseLock(); }
}

/** Claude: zmiana istniejącego ćwiczenia (partie, grupa, film, aliasy, nazwa). */
function trCwZmien(f) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_('Ćwiczenia', CW_HEADERS), w = cwZmien_(tableOf_('Ćwiczenia'), f);
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
    Object.keys(w.set).forEach(k => { const c = h.indexOf(k); if (c >= 0) sh.getRange(w.i + 2, c + 1).setValue(plain_(w.set[k])); });
    cwCacheClear_();
    const row = tableOf_('Ćwiczenia')[w.i] || {};
    return { name: w.name, zmiany: w.zmiany, warn: w.warn, row: Object.fromEntries(CW_HEADERS.map(k => [k, exStr_(row[k])])) };
  } finally { lock.releaseLock(); }
}

/** Claude: nowe ćwiczenie w bazie (nowy wiersz albo wypełniona zaślepka). */
function trCwDodaj(f) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_('Ćwiczenia', CW_HEADERS), w = cwDodaj_(tableOf_('Ćwiczenia'), f);
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
    const row = h.map(k => { const j = CW_HEADERS.indexOf(k); return j < 0 ? '' : w.row[j]; });
    if (w.i !== undefined) sh.getRange(w.i + 2, 1, 1, row.length).setValues(plainRows_([row]));
    else sh.appendRow(plainRow_(row));
    cwCacheClear_();
    return { name: w.name, row: Object.fromEntries(CW_HEADERS.map((k, j) => [k, w.row[j]])), filled: w.i !== undefined, warn: w.warn };
  } finally { lock.releaseLock(); }
}
