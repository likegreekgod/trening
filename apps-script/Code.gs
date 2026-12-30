/**
 * Trening – aplikacja klienta (Google Apps Script, web app)
 * Arkusz: zakładki Plan, Klienci, Log, Sesje.
 * Wdrożenie: Wdróż → Nowe wdrożenie → Aplikacja internetowa
 *            Wykonaj jako: Ja | Kto ma dostęp: Każdy
 * Link klienta: <URL_WDROŻENIA>?k=<klucz z zakładki Klienci>
 * Klienci, kolumna F „bol”: TAK = pola bólu kolana/barku zawsze widoczne; puste/NIE = opcjonalne (zwinięte).
 * Klienci, kolumna G „tryb”: PROSTY = tryb prosty (słowa zamiast RPE, bez VBT/%, „Wszystko jak w planie”, ściągawka);
 *                            puste/PRO = pełny tryb.
 * Klienci, kolumna I „masters”: TAK = ostrzejsze progi w podsumowaniu.
 * Plan, kolumna „grupa” (opcjonalna): R, P, CR, CP, PS, I — do podsumowania ciężarowców (brak = rozpoznanie po nazwie).
 * Klienci, kolumna H „dod_serie”: ile dodatkowych serii klient może dopisać do każdego ćwiczenia (puste/0 = nie może).
 * Plan, kolumna „dod_serie” (opcjonalna): to samo dla konkretnego ćwiczenia — ma pierwszeństwo przed kolumną H.
 * Plan, kolumna „drop” (opcjonalna): liczba zaplanowanych drop setów po ostatniej serii.
 * Log, seria: 1…n robocze, n+1… dodatkowe, R1… rozgrzewka, D1… drop set, 0 = ćwiczenie pominięte / skrócone (typ SKIP).
 * Log, typ: DROP, FAIL (nieudana) lub DROP+FAIL; SKIP = pominięte (uwagi = powód); puste = zwykła seria.
 * Log, uwagi: komentarz klienta do ćwiczenia (ten sam we wszystkich seriach ćwiczenia, logNote).
 * Plan, kolumny opcjonalne: „tryb” (EMOM), „ciecie” (1 = tnij jako pierwsze przy „Skróć trening”), „serie_min”,
 * „obwod” (litera A–Z: sąsiednie ćwiczenia jednostki robione na zmianę, przerwa po rundzie; superseria = obwód z 2 ćwiczeń).
 * Plan bez dat (kolumna „data” pusta): jednostka zamknięta dostaje datę wykonania z Sesji, niezamknięta — dzisiejszą.
 *   Dzięki temu aplikacja otwiera pierwszą niezrobioną jednostkę, a Log/Sesje/podsumowanie mają faktyczne daty.
 * Klienci, kolumna J „zamiana”: TRENER (albo TAK) = zamienniki z planu i bazy; DOWOLNA = cała baza i własna nazwa; puste/NIE = bez zamiany.
 * Klienci, kolumna K „skala”: RIR = widok RIR zamiast RPE (arkusz zawsze zapisuje RPE; RIR = 10 − RPE).
 * Klienci, kolumna L „sufit_oly”: ułamek 1RM ponad plan dla bojów (domyślnie 0,05).
 * Plan, kolumna „zamienniki” (opcjonalna): nazwy rozdzielone „;”. Kolumna „blok” (opcjonalna): np. B2;
 *   tygodnie numerowane u klienta ciągle (blok 2 od tyg. 7), bo id serii = klient|tydzien|jednostka|nr|seria.
 * Data faktyczna jednostki = dzień z Sesje.start (data w Sesjach to data z planu); bez Sesji – data z planu.
 */

const ROOT_FOLDER_NAME = 'Trening – Klienci';
const CHUNK = 4 * 1024 * 1024; // musi być wielokrotnością 256 KB

const LOG_HEADERS = ['id', 'zapisano', 'klient', 'tydzien', 'jednostka', 'data', 'nr_cw', 'cwiczenie',
  'seria', 'kg', 'powt', 'rpe', 'vbt_ms', 'wykonane', 'film_link', 'uwagi', 'typ',
  'ocena', 'vbt_peak', 'wysokosc_cm', 'sciezka', 'zamiana', 'komentarz_trenera', 'komentarz_dysk', 'odpowiedz_klienta', 'odpowiedz_at', 'notatka_trenera', 'tempo', 'autor', 'rysunki', 'strony', 'omowienie', 'uklad'];
const SES_HEADERS = ['id', 'zapisano', 'klient', 'tydzien', 'jednostka', 'data',
  'bol_kolano', 'bol_bark', 'samopoczucie', 'czas_min', 'uwagi', 'start', 'koniec', 'bol', 'bol_max', 'rpe_sesji', 'komentarz_trenera', 'odpowiedz_klienta', 'odpowiedz_at', 'prowadzil'];
const DYS_HEADERS = ['id', 'zapisano', 'klient', 'data', 'cmj1', 'cmj2', 'cmj3', 'cmj_sr',
  'sen', 'stres', 'zmeczenie', 'bolesnosc', 'hooper_suma', 'vbt_test', 'werdykt', 'powody', 'cmj_wykluczone', 'film_link'];
// Stan ciała: ból / napięcie zapisane w dowolny dzień (zakładka „Stan”, Dyspozycja w aplikacji); id = klient|data|miejsce z stroną
const STAN_HEADERS = ['id', 'zapisano', 'klient', 'data', 'miejsce', 'strona', 'ocena', 'kontekst', 'cwiczenie', 'notatka'];
// Ciało (punkt 15 przeglądu v80): masa i obwody, jeden wpis dziennie (id = klient|data); tylko klienci z Klienci W „cialo” = TAK
const CIALO_HEADERS = ['id', 'zapisano', 'klient', 'data', 'masa', 'talia', 'biodra', 'klatka', 'ramie', 'udo'];
const CIALO_ZAKRES = { masa: [25, 300], talia: [30, 250], biodra: [30, 250], klatka: [30, 250], ramie: [10, 100], udo: [20, 150] };
const STAN_KONTEKST = ['spoczynek', 'przy rozciąganiu', 'w ćwiczeniu', 'po treningu'];
const OCENY = ['L', 'S', 'W', 'X'];   // boje: Łatwo / Średnio / Walka / Spalone

/* ---------- WEB ---------- */

/**
 * Stara wersja (link /exec?k=…, Index.html + google.script.run) wyłączona 17.11.2026: wszyscy klienci są w aplikacji z GitHub Pages.
 * Celowo zwykły tekst (ContentService), nie strona HtmlService: z każdej strony HtmlService tego wdrożenia da się przez
 * google.script.run wywołać każdą funkcję skryptu bez „_” na końcu (np. dodajKlientaZapisz), także bez klucza klienta.
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.api !== undefined) return agentGet_(e);   // bot klienta: odczyt GET /exec/<akcja>?api=… (Agent.gs)
  return ContentService.createTextOutput(oldLinkText_(PropertiesService.getScriptProperties().getProperty('PWA_URL')));
}
/** Czysta funkcja: komunikat dla starego linku (adres aplikacji bez klucza; klucz klient ma w nowym linku od trenera). */
function oldLinkText_(pwa) {
  const url = String(pwa || '').trim();
  return 'Ta wersja aplikacji jest wyłączona. Używaj nowego linku od trenera' + (/^https:\/\//.test(url) ? ' (aplikacja: ' + url + ')' : '') + '.';
}

/* ---------- API dla aplikacji na GitHub Pages ----------
 * POST (Content-Type text/plain, bez preflight CORS), body: {fn, key, args:[…]} → {ok:true, result} | {ok:false, error}
 */
const API_FNS = {   // po jednej nazwie w linii, alfabetycznie: równoległe PR-y dopisują w różnych miejscach
  addOwnUnit,
  deleteCialo,
  deleteSet,
  deleteStan,
  editOwn,
  editPlan,
  editUnit,
  filmPart,
  getData,
  getExNames,
  glosPart,
  logError,
  logNote,
  logReadyVideo,
  logSession,
  logSet,
  logVideo,
  przesunJednostke,
  readNotes,
  replyNote,
  saveCialo,
  saveDyspozycja,
  saveStan,
  setEmom,
  setObwod,
  startUpload,
  uploadChunk,
  uploadStatus,
};
/*
 * Trening prowadzony przez trenera („▶ Prowadź” w panelu): aplikacja klienta otwarta z ?prowadz=<klient_id> wysyła
 * {fn, token (bilet Google trenera), as: klient_id, args} zamiast klucza. doPost sprawdza bilet (trAuth_), bierze klucz
 * klienta z zakładki Klienci i woła zwykłą funkcję API z LIVE_FNS z LIVE_ = true. Klient z samym kluczem tego trybu
 * nie włączy (LIVE_ ustawia tylko ta ścieżka), a liveNote nie ma w API_FNS.
 * W trybie trenera: getData zwraca prywatne notatki trenera (Log.notatka_trenera, klient ich nie dostaje) i cfg jak w PRO
 * ze zmianami w jednostce, logSession zapisuje Sesje.prowadzil = „trener”, editPlan / addOwnUnit dopisują ćwiczenia
 * i jednostki trenera (Plan.zrodlo = „trener”, liczą się do planu jak zwykłe).
 */
const LIVE_FNS = {   // po jednej nazwie w linii, alfabetycznie: równoległe PR-y dopisują w różnych miejscach
  addOwnUnit,
  deleteSet,
  editPlan,
  editUnit,
  getData,
  getExNames,
  liveNote,
  logError,
  logNote,
  logSession,
  logSet,
  logVideo,
  przesunJednostke,
  saveTemplate,
  setEmom,
  setObwod,
  startUpload,
  uploadChunk,
  uploadStatus,
};
var LIVE_ = false;   // var: widoczne w testach (piaskownica vm)

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const apiKey = req.api !== undefined ? req.api : e && e.parameter && e.parameter.api;
    if (apiKey !== undefined && apiKey !== null) {                      // bot klienta: osobny klucz API (Agent.gs), /exec/<akcja> albo {fn}
      const fn = req.fn !== undefined ? req.fn : (e && e.pathInfo) || '';
      out = { ok: true, result: agentDo_(fn, apiKey, Array.isArray(req.args) ? req.args[0] : req) };
    } else if (Object.prototype.hasOwnProperty.call(TR_FNS, req.fn)) {          // panel trenera: bilet Google zamiast klucza klienta
      if (req.fn !== 'trConfig') trAuth_(req.token);
      try { out = { ok: true, result: TR_FNS[req.fn].apply(null, req.args || []) }; }
      catch (err) { mcpLog_(req, false, err && err.message); throw err; }
      mcpLog_(req, true, '');                                           // zapis z Claude (pośrednik MCP, mcp/) → zakładka API
    } else if (req.as !== undefined && req.as !== null) {               // trener prowadzi trening klienta (bilet + klient_id)
      const f = Object.prototype.hasOwnProperty.call(LIVE_FNS, req.fn) ? LIVE_FNS[req.fn] : null;
      if (!f) throw new Error('Nieznana funkcja: ' + req.fn);
      trAuth_(req.token);
      const c = clientById_(req.as);
      if (!c) throw new Error('Nie ma takiego klienta (albo jest nieaktywny).');
      LIVE_ = true;
      out = { ok: true, result: f.apply(null, [c.key].concat(req.args || [])) };
    } else {
      const f = Object.prototype.hasOwnProperty.call(API_FNS, req.fn) ? API_FNS[req.fn] : null;
      if (!f) throw new Error('Nieznana funkcja: ' + req.fn);
      out = { ok: true, result: f.apply(null, [req.key].concat(req.args || [])) };
    }
  } catch (err) {
    out = { ok: false, error: String(err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

/* ---------- API (google.script.run – stara wersja, link /exec?k=) ---------- */

function getData(key, o) {
  const t0 = Date.now(), c = mustClient_(key), d = clientData_(c, t0);
  // pakiet treningów (Pakiety.gs): trener w „Prowadź” zawsze, klient tylko z włączonym licznikiem
  let k = null; try { k = pkgOf_(c.id); } catch (e) { d.ms = Object.assign({}, d.ms, { pakietErr: String(e && e.message || e) }); }
  if (LIVE_) d.pkg = pkgShort_(k); else if (k && k.show) d.cfg.pkg = pkgShort_(k);
  if (!LIVE_ && o && o.dev) seen_(c, o.dev);       // „ostatnio otwarta” w panelu (trener prowadzący trening się nie liczy)
  // „Mój trening” trenera (TRENER_KLIENT): aplikacja pokazuje „Panel trenera ›” także tam, gdzie pamięć telefonu nie ma tr_dev
  // (aplikacja z ikony na iPhonie / iPadzie ma inną pamięć niż Safari, iOS potrafi ją wyczyścić; 3.12.2026)
  if (!LIVE_) { try { if (c.id === String(PropertiesService.getScriptProperties().getProperty('TRENER_KLIENT') || '')) d.cfg.coach = true; } catch (e) {} }
  return liveView_(d, LIVE_);
}

/* ---------- „ostatnio otwarta” (punkt 13 przeglądu v80, 23.11.2026) ----------
 * Aplikacja przy pobraniu planu wysyła losowy znacznik telefonu (localStorage „dev”, bez danych o urządzeniu). Serwer zapisuje
 * w Klienci U „otwarta” chwilę otwarcia i w V „urzadzenia” listę [[znacznik, ostatnio]] z SEEN_DNI dni (najwyżej SEEN_MAX).
 * Najwyżej raz na SEEN_CO sekund na telefon (CacheService), żeby nie pisać do arkusza przy każdym odświeżeniu. Panel: Klienci.
 */
const SEEN_DNI = 60, SEEN_MAX = 5, SEEN_CO = 600;
/** Czysta: lista urządzeń (tekst JSON z kolumny S) + znacznik + teraz → nowy tekst JSON (najnowsze najpierw). */
function seenUpd_(json, dev, now) {
  let a = []; try { a = JSON.parse(String(json || '[]')); } catch (e) {}
  if (!Array.isArray(a)) a = [];
  const min = new Date(Date.parse(now) - SEEN_DNI * 864e5).toISOString();
  a = a.filter(x => Array.isArray(x) && x[0] !== dev && String(x[1]) >= min);
  a.unshift([dev, now]);
  return JSON.stringify(a.sort((x, y) => String(y[1]).localeCompare(String(x[1]))).slice(0, SEEN_MAX));
}
function seen_(c, dev) {
  try {
    dev = String(dev || '');
    if (!/^[0-9a-f]{8,16}$/.test(dev)) return;
    const cache = CacheService.getScriptCache(), ck = 'seen|' + c.id + '|' + dev;
    if (cache.get(ck)) return;
    cache.put(ck, '1', SEEN_CO);
    const sh = klSheet_(), rows = klRows_(sh), i = rows.findIndex(r => String(r[0]).trim() === c.key);
    if (i < 0) return;
    const now = new Date().toISOString();
    sh.getRange(i + 2, 21, 1, 2).setValues(plainRows_([[now, seenUpd_(rows[i][21], dev, now)]]));
  } catch (e) { /* bez wpisu: plan ma się wczytać zawsze */ }
}
/**
 * Czysta funkcja: dane getData dla klienta albo dla trenera, który prowadzi trening. Klient nie dostaje prywatnych
 * notatek trenera (Log.notatka_trenera); trener dostaje je i cfg trybu prowadzenia: PRO, zmiany w jednostce, nowe jednostki,
 * zamiana z całej bazy (skala RPE/RIR i ból jak u klienta).
 */
function liveView_(d, live) {
  if (!live) { (d.logs || []).forEach(l => { delete l.notatka_trenera; }); return d; }
  d.cfg = Object.assign({}, d.cfg, { live: true, simple: false, edit: true, own: true, swap: 'DOWOLNA' });
  d.templates = templates_();                                          // szablony jednostek trenera (trening bez planu)
  return d;
}

/** Dane jednego klienta jak w getData (aplikacja klienta i karta klienta w panelu trenera, trKlient). */
function clientData_(client, t0) {
  const ms = {}, lap = k => { ms[k] = Date.now() - t0; };
  lap('klient');
  const ss = SpreadsheetApp.getActive();
  const plan = ss.getSheetByName('Plan').getDataRange().getValues(); lap('plan');
  const h = plan.shift();
  const idx = name => h.indexOf(name);
  const ix = idx('dod_serie'), idr = idx('drop');
  const opt = (r, name) => idx(name) < 0 || r[idx(name)] === null || r[idx(name)] === undefined ? '' : String(r[idx(name)]).trim();
  const cwRows = cwRowsCached_(); lap('cwiczenia');
  const cwIx = exIndex_(cwRows), memo = {}, pm = {}; lap('indeks');
  const dxOf = n => { const k = exKey_(n); if (!k) return exInfo_(cwIx, ''); if (!memo[k]) { memo[k] = exInfo_(cwIx, n); if (memo[k].parts.length) pm[k] = memo[k].parts; } return memo[k]; };
  const src = r => opt(r, 'zrodlo').toLowerCase();
  const mineRows = plan.filter(r => String(r[idx('klient')]).toLowerCase() === client.id);
  // ćwiczenia usunięte przez klienta (Plan.zrodlo „usuniete…”) nie idą do planu; osobna krótka lista do „Przywróć”
  const removed = mineRows.filter(r => /^usuniete/.test(src(r))).map(r => ({ week: Number(r[idx('tydzien')]), day: String(r[idx('jednostka')]), order: Number(r[idx('nr')]), name: String(r[idx('cwiczenie')]) }));
  const rows = mineRows.filter(r => !/^usuniete/.test(src(r)))
    .map(r => { const dx = dxOf(r[idx('cwiczenie')]), own = opt(r, 'zamienniki').split(';').map(s => s.trim()).filter(Boolean); return {
      week: Number(r[idx('tydzien')]), day: String(r[idx('jednostka')]), title: String(r[idx('tytul')]),
      date: fmtDate_(r[idx('data')]), order: Number(r[idx('nr')]), name: String(r[idx('cwiczenie')]),
      prio: String(r[idx('prio')]), sets: Number(r[idx('serie')]) || 1, reps: txt_(r[idx('powt')]),
      pct: r[idx('procent')] === '' ? null : Number(String(r[idx('procent')]).replace(',', '.')),
      kg: numOr_(txt_(r[idx('kg')])), rpe: numOr_(r[idx('rpe_max')]), note: String(r[idx('uwagi')]),
      extra: ix < 0 || r[ix] === '' || r[ix] === null ? null : (Number(r[ix]) || 0),
      drop: idr < 0 ? 0 : (Number(r[idr]) || 0),
      group: opt(r, 'grupa').toUpperCase() || dx.group || '', block: opt(r, 'blok'),
      swaps: own.length ? own : dx.swaps, infos: dx.infos, fx: dx.fx || [], parts: dx.parts, own: src(r) === 'klient', added: /^(dodane|dopisane)$/.test(src(r)), appended: src(r) === 'dopisane', coach: src(r) === 'trener', led: src(r) === 'prowadzony',
      mode: opt(r, 'tryb').toUpperCase(), cut: Number(opt(r, 'ciecie')) || null, setsMin: opt(r, 'serie_min') === '' ? null : Number(opt(r, 'serie_min')),
      circuit: circuit_(opt(r, 'obwod')), unote: opt(r, 'uwagi_jedn'), section: sekcja_(opt(r, 'sekcja')) || '',
      tempo: idx('tempo') < 0 ? '' : tempoOf_(r[idx('tempo')]), uskip: opt(r, 'pominieta'), win: opt(r, 'okno') !== '', ceil: sufitPlan_(opt(r, 'sufit')).v || '',
      easy: latwiej_(opt(r, 'latwiej')) || dx.easy || '', ...(dx.step ? { step: dx.step } : {})
    }; });
  if (idx('kolejnosc') >= 0) mineRows.filter(r => !/^usuniete/.test(src(r))).forEach((r, k) => { const v = Number(r[idx('kolejnosc')]); if (r[idx('kolejnosc')] !== '' && v > 0) rows[k].pos = v; });
  lap('wiersze');
  const sessions = readRows_('Sesje', SES_HEADERS, client.id), logs = readRows_('Log', LOG_HEADERS, client.id); lap('log');
  logs.forEach(l => dxOf(l.cwiczenie)); cxFill_(logs, rows);
  rows.forEach(r => r.swaps.forEach(dxOf));
  const names = namesMap_(cwIx, logs, rows.map(r => r.name)); lap('nazwy');
  Object.keys(names).forEach(k => dxOf(names[k]));   // partie też dla nazwy wspólnej („EMOM Back Squat” w Logu → partie „back squat”), jak w podsumowaniach (canonLog_)
  fillDates_(rows, sessions);
  return { cfg: { name: client.name, pain: client.pain, simple: client.simple, extra: client.extra,
      swap: client.swap, scale: client.scale, olyCeil: client.olyCeil, ceilKg: client.ceilKg === undefined ? null : client.ceilKg, own: client.own, edit: client.edit, body: !!client.body, cnRead: client.read || [] },
    plan: rows, removed: removed, logs: logs, sessions: sessions,
    readiness: readRows_('Dyspozycja', DYS_HEADERS, client.id), stan: readRows_('Stan', STAN_HEADERS, client.id), blockNotes: blockNotes_(tableOf_('Bloki'), client.id),
    cialo: client.body ? readRows_('Ciało', CIALO_HEADERS, client.id) : [],
    parts: pm, names: names, ms: Object.assign(ms, { razem: Date.now() - t0 }) };
}

/** Notatki trenera dla klienta z zakładki Bloki (kolumna „dla_klienta”; „wnioski” zostają u trenera): {blok → tekst}. */
function blockNotes_(rows, clientId) {
  const out = {};
  (rows || []).forEach(r => { const t = String(r.dla_klienta === undefined || r.dla_klienta === null ? '' : r.dla_klienta).trim();
    if (t && String(r.klient).toLowerCase() === clientId) out[String(r.blok)] = t; });
  return out;
}

/** Zapis jednej serii. Idempotentny po id (klient|tydz|jedn|nr|seria). */
function logSet(key, s) {
  const client = mustClient_(key);
  if (!filmLink_(s.video)) throw new Error('Zły link do filmu.');
  const unit = unitPlan_(client.id, s), nr = planNr_(unit, s), moved = String(nr) !== String(s.order);
  if (moved) s = Object.assign({}, s, { order: nr });                          // trener przestawił ćwiczenia, telefon miał stary plan
  const now = lateName_(unit, s, () => pgTable_('Log', ['id', 'cwiczenie', 'zamiana']), client.id);
  if (now) s = Object.assign({}, s, { name: now });                            // trener zmienił ćwiczenie, telefon miał starą nazwę
  const who = ledSet_(client.id, s);   // trening z trenerem: klient dopisuje swoje serie, serii trenera nie zmienia
  const id = [client.id, s.week, s.day, s.order, s.set].join('|');
  const tmp = logTempo_(s.tempo), sd = sidesNorm_(s.sides), ly = cxNorm_(s.layout);
  const extra = Object.assign(tmp === undefined ? {} : { tempo: tmp }, sd === undefined ? {} : { strony: sd }, ly === undefined ? {} : { uklad: ly }, who || {});   // strony L/P („L10 P8”) na końcu wiersza
  upsert_('Log', LOG_HEADERS, id, [id, new Date(), client.id, s.week, s.day, s.date || today_(), s.order, s.name,
    s.set, s.kg, s.reps, s.rpe, s.vbt, s.done ? 'TAK' : '', s.video || '', s.note || '', s.typ || '']
    .concat(logV2_(s)), Object.keys(extra).length ? extra : null);   // tempo serii (wyjątek od planu) na końcu wiersza, bez ruszania komentarzy trenera
  return moved ? { ok: true, id: id, moved: nr } : { ok: true, id: id };
}

/**
 * Czysta: numer ćwiczenia, do którego należy seria z telefonu (25.12.2026). Numery w niezaczętej jednostce zmieniają się, gdy trener
 * przestawia ćwiczenia, a telefon może mieć jeszcze stary plan: wtedy „nr 1” to już inne ćwiczenie. Zgadza się nazwa pod tym numerem
 * (przy zamianie nazwa oryginału) = bez zmian; ta nazwa stoi w jednostce dokładnie raz pod innym numerem = tamten numer;
 * brak albo kilka takich samych (np. ćwiczenie dostało nową nazwę) = numer z telefonu, żeby seria nigdy nie przepadła.
 * rows = wiersze Planu tej jednostki {nr, cwiczenie, zrodlo}, s = {order, name, swap}.
 */
function planNr_(rows, s) {
  const nm = x => emomName_(x).toLowerCase(), m = /^(.+?) → /.exec(String(s.swap || '')), want = nm(m ? m[1] : s.name);
  if (!want || rows.some(r => Number(r.nr) === Number(s.order) && nm(r.cwiczenie) === want)) return s.order;
  const hit = rows.filter(r => !removed_(r) && nm(r.cwiczenie) === want);
  return hit.length === 1 ? Number(hit[0].nr) : s.order;
}
/**
 * Spóźniona seria ze starą nazwą (27.12.2026, docs/zmiany/2026-12-27-zmiana-cwiczenia-po-treningu.md): trener zmienił ćwiczenie w Planie
 * i w zapisanych seriach (logRename_), a telefon wysyła serię z kolejki pod dawną nazwą. Zwraca nazwę z Planu, gdy tej z telefonu nie ma
 * już w jednostce ani w Logu tego numeru, a inna seria ma tam nazwę z Planu; inaczej '' (np. nowy plan z pliku: seria zostaje pod tym, co klient zrobił).
 * Seria z zamianą zostaje. rows = unitPlan_, readLog = () => Log (czytany tylko przy niezgodnej nazwie).
 */
function lateName_(rows, s, readLog, clientId) {
  const nm = x => emomName_(x).toLowerCase(), want = nm(s.name);
  if (!want || String(s.swap || '').trim() || rows.some(r => nm(r.cwiczenie) === want)) return '';
  const row = rows.find(r => Number(r.nr) === Number(s.order) && !removed_(r));
  if (!row) return '';
  const pre = [clientId, s.week, s.day, s.order].join('|') + '|', now = nm(row.cwiczenie);
  const L = readLog().filter(l => String(l.id).indexOf(pre) === 0);
  return L.some(l => !String(l.zamiana || '').trim() && nm(l.cwiczenie) === now) && !L.some(l => nm(l.cwiczenie) === want) ? String(row.cwiczenie).trim() : '';
}
/** wiersze Planu jednej jednostki klienta, tylko kolumny potrzebne do planNr_ (zapis serii ma zostać szybki) */
function unitPlan_(clientId, s) {
  return pgTable_('Plan', ['klient', 'tydzien', 'jednostka', 'nr', 'cwiczenie', 'zrodlo'])
    .filter(r => String(r.klient).toLowerCase() === clientId && String(r.tydzien) === String(s.week) && String(r.jednostka) === String(s.day));
}

/** Kolumny Log v2 (ocena boju, VBT z filmu, ścieżka, zamiana). Brak pól (stara aplikacja) = puste. */
function logV2_(s) {
  const o = String(s.ocena || '').toUpperCase();
  let path = s.path === undefined || s.path === null ? '' : (typeof s.path === 'string' ? s.path : JSON.stringify(s.path));
  if (path.length > 45000) path = '';                                         // limit komórki 50 000 znaków
  const v = x => x === undefined || x === null ? '' : x;
  return [OCENY.indexOf(o) >= 0 ? o : '', v(s.vbtPeak), v(s.height), path, String(s.swap || '')];
}

/** Dyspozycja dnia: jeden wpis na klienta i dzień (ponowny zapis tego dnia nadpisuje). */
function saveDyspozycja(key, d) {
  const client = mustClient_(key);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(d.date || '')) ? d.date : today_();
  const id = [client.id, date].join('|');
  const v = x => x === undefined || x === null ? '' : x;
  const h = d.hooper || {};
  upsert_('Dyspozycja', DYS_HEADERS, id, [id, new Date(), client.id, date,
    v((d.cmj || [])[0]), v((d.cmj || [])[1]), v((d.cmj || [])[2]), v(d.cmjAvg),
    v(h.sen), v(h.stres), v(h.zmeczenie), v(h.bolesnosc), v(h.suma), v(d.vbt),
    String(d.verdict || ''), [].concat(d.reasons || []).join('; '), cmjExcl_(d.excl)]);
  return { ok: true, id: id };
}

/**
 * Czysta funkcja: wpisy „Ból / napięcie” z aplikacji → wiersze zakładki Stan (STAN_HEADERS); błędne pomijane.
 * e = {date, place, side (L/P/''), score 0–10, context (STAN_KONTEKST), exercise (tylko „w ćwiczeniu”), note}.
 */
function stanRows_(clientId, list, savedAt, today) {
  const t = (v, n) => String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
  const out = [], seen = {};
  [].concat(list || []).forEach(e => {
    if (!e) return;
    const place = t(e.place, 40), side = /^[LP]$/.test(String(e.side || '').toUpperCase()) ? String(e.side).toUpperCase() : '';
    const score = Number(e.score), ctx = STAN_KONTEKST.indexOf(t(e.context, 30)) >= 0 ? t(e.context, 30) : '';
    if (!place || e.score === '' || e.score === null || !(score >= 0 && score <= 10) || Math.round(score) !== score) return;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) ? e.date : today;
    const id = [clientId, date, place + (side ? ' ' + side : '')].join('|');
    if (seen[id] !== undefined) out.splice(seen[id], 1);                       // dwa razy to samo miejsce = ostatni wpis
    seen[id] = out.length;
    out.push([id, savedAt, clientId, date, place, side, score, ctx, ctx === 'w ćwiczeniu' ? t(e.exercise, 80) : '', t(e.note, 300)]);
  });
  return out;
}

/** Ból / napięcie w dowolny dzień (też bez treningu): kilka miejsc naraz; ten sam dzień i miejsce = nadpisanie. */
function saveStan(key, list) {
  const client = mustClient_(key);
  const rows = stanRows_(client.id, list, new Date(), today_());
  if (!rows.length) throw new Error('Brak poprawnego wpisu (miejsce i ocena 0–10).');
  const sh = sheet_('Stan', STAN_HEADERS);
  sh.getRange(1, STAN_HEADERS.indexOf('data') + 1, sh.getMaxRows(), 1).setNumberFormat('@');   // data jako tekst, nie data arkusza
  rows.forEach(r => upsert_('Stan', STAN_HEADERS, r[0], r));
  return { ok: true, ids: rows.map(r => r[0]) };
}

/** Usunięcie wpisu Stanu: {date, place, side}. */
function deleteStan(key, e) {
  const client = mustClient_(key);
  const side = /^[LP]$/.test(String(e && e.side || '').toUpperCase()) ? String(e.side).toUpperCase() : '';
  const id = [client.id, String(e && e.date || ''), String(e && e.place || '').replace(/\s+/g, ' ').trim() + (side ? ' ' + side : '')].join('|');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Stan', STAN_HEADERS);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (hit && hit.getRow() > 1) sh.deleteRow(hit.getRow());
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/**
 * Czysta funkcja: pomiar ciała z aplikacji → wiersz zakładki Ciało (CIALO_HEADERS) albo {error}.
 * e = {date, masa, talia, biodra, klatka, ramie, udo}: kg i cm, przecinek albo kropka, puste pole pominięte; co najmniej jedno pole.
 */
function cialoRow_(clientId, e, savedAt, today) {
  e = e || {};
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || '')) ? String(e.date) : today;
  if (date > addDaysStr_(today, 1)) return { error: 'Data pomiaru w przyszłości.' };
  const row = [clientId + '|' + date, savedAt, clientId, date];
  let n = 0;
  for (const k of CIALO_HEADERS.slice(4)) {
    const raw = String(e[k] === undefined || e[k] === null ? '' : e[k]).trim().replace(',', '.');
    if (!raw) { row.push(''); continue; }
    const v = Number(raw), z = CIALO_ZAKRES[k];
    if (!isFinite(v) || v < z[0] || v > z[1]) return { error: (k === 'masa' ? 'Masa ciała' : 'Obwód ' + k) + ': ' + z[0] + '–' + z[1] + (k === 'masa' ? ' kg.' : ' cm.') };
    row.push(Math.round(v * 10) / 10); n++;
  }
  if (!n) return { error: 'Wpisz co najmniej jeden pomiar.' };
  return { row: row };
}
const addDaysStr_ = (d, n) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

/** Masa ciała i obwody (Postęp → Ciało): jeden wpis dziennie, ten sam dzień = nadpisanie. */
function saveCialo(key, e) {
  const client = mustClient_(key);
  if (!client.body) throw new Error('Pomiary ciała są wyłączone.');
  const r = cialoRow_(client.id, e, new Date(), today_());
  if (r.error) throw new Error(r.error);
  const sh = sheet_('Ciało', CIALO_HEADERS);
  sh.getRange(1, CIALO_HEADERS.indexOf('data') + 1, sh.getMaxRows(), 1).setNumberFormat('@');   // data jako tekst
  upsert_('Ciało', CIALO_HEADERS, r.row[0], r.row);
  return { ok: true, id: r.row[0] };
}

/** Usunięcie pomiaru ciała z danego dnia. */
function deleteCialo(key, date) {
  const client = mustClient_(key), id = client.id + '|' + String(date || '');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Ciało', CIALO_HEADERS);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (hit && hit.getRow() > 1) sh.deleteRow(hit.getRow());
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/** Wykluczone skoki CMJ (nie wchodzą do cmj_sr, zostają w cmj1–3): [false, true, false] / [2] → „2”. */
function cmjExcl_(x) {
  const a = [].concat(x || []), out = [];
  a.forEach((v, i) => { if (v === true) out.push(i + 1); else if ([1, 2, 3].indexOf(Number(v)) >= 0 && typeof v !== 'boolean') out.push(Number(v)); });
  return [...new Set(out)].sort().join(',');
}

/** Link do filmu skoku CMJ w zakładce Dyspozycja (kolumna film_link, kilka filmów rozdzielonych „ ; ”). Brak wpisu z tego dnia → nowy wiersz z samym linkiem. */
function logReadyVideo(key, v) {
  const client = mustClient_(key);
  if (!v.link || !filmLink_(v.link)) throw new Error('Zły link do filmu.');
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(v.date || '')) ? v.date : today_();
  const id = [client.id, date].join('|'), col = DYS_HEADERS.indexOf('film_link') + 1;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Dyspozycja', DYS_HEADERS);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (hit) {
      const c = sh.getRange(hit.getRow(), col), was = String(c.getValue() || '');
      if (was.indexOf(v.link) < 0) c.setValue(plain_(was ? was + ' ; ' + v.link : v.link));
    } else {
      const row = DYS_HEADERS.map(() => ''); row[0] = id; row[1] = new Date(); row[2] = client.id; row[3] = date; row[col - 1] = v.link;
      sh.appendRow(plainRow_(row));
    }
  } finally { lock.releaseLock(); }
  return { ok: true, id: id };
}

/** Klient przesuwa niezrobione jednostki: moves = [{week, day, date}]. Zrobionych (z wpisem w Sesjach) nie zmienia. */
function przesunJednostke(key, moves) {
  const client = mustClient_(key);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = SpreadsheetApp.getActive().getSheetByName('Plan');
    const v = sh.getDataRange().getValues(), h = v[0];
    const all = [].concat(moves || []), led = LIVE_ ? [] : all.filter(m => m && LED_DAY.test(String(m.day)));   // trening z trenerem: dzień ustawia trener
    const res = planMoves_(tableOf_('Plan'), readRows_('Sesje', SES_HEADERS, client.id), client.id, all.filter(m => led.indexOf(m) < 0));
    led.forEach(m => res.skipped.push({ week: m.week, day: m.day, why: 'trening z trenerem' }));
    if (res.rows.length) {
      planTextCols_();
      const col = h.indexOf('data') + 1;
      res.rows.forEach(([i, date]) => sh.getRange(i + 2, col).setValue(plain_(date)));
    }
    return { ok: true, moved: res.moved, skipped: res.skipped };
  } finally { lock.releaseLock(); }
}

/** Czysta funkcja: które wiersze Planu (indeks od 0, bez nagłówka) dostają nową datę. */
function planMoves_(plan, sessions, clientId, moves) {
  const done = {};
  sessions.forEach(s => { done[s.tydzien + '|' + s.jednostka] = 1; });
  const rows = [], moved = [], skipped = [];
  moves.forEach(m => {
    const u = m.week + '|' + m.day;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(m.date || ''))) { skipped.push({ week: m.week, day: m.day, why: 'zła data' }); return; }
    if (done[u]) { skipped.push({ week: m.week, day: m.day, why: 'jednostka zrobiona' }); return; }
    let n = 0;
    plan.forEach((r, i) => {
      if (String(r.klient).toLowerCase() === clientId && String(r.tydzien) === String(m.week) && String(r.jednostka) === String(m.day)) { rows.push([i, m.date]); n++; }
    });
    if (n) moved.push({ week: m.week, day: m.day, date: m.date }); else skipped.push({ week: m.week, day: m.day, why: 'brak w planie' });
  });
  return { rows, moved, skipped };
}

/**
 * Komentarz klienta do ćwiczenia (np. „face pull 3×10 na TRX”): kolumna Log „uwagi” we wszystkich zapisanych seriach
 * tego ćwiczenia w jednostce. Serie zapisane później dostają go z aplikacji (logSet, pole note).
 */
function logNote(key, n) {
  const client = mustClient_(key);
  const pre = [client.id, n.week, n.day, n.order].join('|') + '|', note = String(n.note || '').slice(0, 500);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Log', LOG_HEADERS), last = sh.getLastRow();
    if (last < 2) return { ok: true, rows: 0 };
    const ids = sh.getRange(2, 1, last - 1, 1).getValues(), col = LOG_HEADERS.indexOf('uwagi') + 1;
    let k = 0;
    ids.forEach((r, i) => { if (String(r[0]).indexOf(pre) === 0) { sh.getRange(i + 2, col).setValue(plain_(note)); k++; } });
    return { ok: true, rows: k };
  } finally { lock.releaseLock(); }
}

/* ---------- notatka trenera do ćwiczenia w prowadzonym treningu ----------
 * n = {week, day, order, text, pub}. Notatka siedzi w jednym wierszu serii tego ćwiczenia (liveNoteRow_): pub = false →
 * Log.notatka_trenera (tylko trener: arkusz, tryb prowadzenia), pub = true → Log.komentarz_trenera (klient widzi ją w zakładce
 * Trener jak każdy komentarz i może odpowiedzieć). Druga kolumna w tym wierszu jest czyszczona, więc przełącznik przenosi tekst.
 * Pusty tekst = notatka usunięta. Tylko w trybie trenera (LIVE_FNS); bez zapisanej serii ćwiczenia nie ma gdzie jej zapisać.
 */
const LIVE_NOTE_MAX = 600;
/** Czysta funkcja: wiersz na notatkę. rows = [{seria, notatka_trenera, komentarz_trenera}] jednego ćwiczenia → indeks albo -1.
 *  Wiersz, który już ma notatkę albo komentarz (pierwszy wg serii), inaczej najniższa seria robocza, inaczej pierwszy (bez pominięć). */
function liveNoteRow_(rows) {
  const ord = s => { const n = Number(s); return isFinite(n) && String(s).trim() !== '' ? n : 1e6; };
  const ix = (rows || []).map((r, i) => i).filter(i => String(rows[i].seria).trim() !== '0')
    .sort((a, b) => ord(rows[a].seria) - ord(rows[b].seria) || String(rows[a].seria).localeCompare(String(rows[b].seria)));
  const has = i => String(rows[i].notatka_trenera || '').trim() || String(rows[i].komentarz_trenera || '').trim();
  const pick = ix.find(has);
  if (pick !== undefined) return pick;
  const work = ix.find(i => ord(rows[i].seria) >= 1 && ord(rows[i].seria) < 1e6);
  return work !== undefined ? work : ix.length ? ix[0] : -1;
}
function liveNote(key, n) {
  if (!LIVE_) throw new Error('Brak dostępu.');
  const client = mustClient_(key);
  const pre = [client.id, n.week, n.day, n.order].join('|') + '|';
  const text = String(n.text === undefined || n.text === null ? '' : n.text).replace(/\r\n?/g, '\n').trim();
  if (text.length > LIVE_NOTE_MAX) throw new Error('Notatka jest za długa (najwyżej ' + LIVE_NOTE_MAX + ' znaków).');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Log', LOG_HEADERS), last = sh.getLastRow();
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
    const cS = h.indexOf('seria') + 1, cP = h.indexOf('notatka_trenera') + 1, cK = h.indexOf('komentarz_trenera') + 1;
    if (last < 2 || cS < 1 || cP < 1 || cK < 1) throw new Error('Zapisz najpierw jedną serię tego ćwiczenia.');
    const ids = sh.getRange(2, 1, last - 1, 1).getValues(), at = [];
    ids.forEach((r, i) => { if (String(r[0]).indexOf(pre) === 0) at.push(i + 2); });
    if (!at.length) throw new Error('Zapisz najpierw jedną serię tego ćwiczenia.');
    const rows = at.map(r => ({ seria: sh.getRange(r, cS).getValue(), notatka_trenera: sh.getRange(r, cP).getValue(), komentarz_trenera: sh.getRange(r, cK).getValue() }));
    const i = liveNoteRow_(rows);
    if (i < 0) throw new Error('Zapisz najpierw jedną serię tego ćwiczenia.');
    sh.getRange(at[i], n.pub ? cK : cP).setValue(plain_(text));
    sh.getRange(at[i], n.pub ? cP : cK).setValue(plain_(''));
    return { ok: true, set: String(rows[i].seria), pub: !!n.pub, text: text };
  } finally { lock.releaseLock(); }
}

/* ---------- odpowiedź klienta na komentarz trenera ----------
 * r = {kind: 'L' (seria, Log) | 'S' (trening, Sesje), id, text}. Tekst do REPLY_MAX znaków, pusty = odpowiedź usunięta.
 * Zapis tylko w wierszu tego klienta (id zaczyna się od jego klient_id) i tylko w kolumnach odpowiedz_klienta / odpowiedz_at,
 * więc komentarz trenera i seria zostają bez zmian. Trener widzi odpowiedź w panelu (pulpit, Sesje, Filmy).
 */
const REPLY_MAX = 600;
function replyRow_(clientId, r) {
  const kind = r && r.kind === 'S' ? 'S' : r && r.kind === 'L' ? 'L' : '', id = String(r && r.id || '').trim();
  if (!kind) throw new Error('Nieznany rodzaj komentarza.');
  if (id.toLowerCase().indexOf(String(clientId).toLowerCase() + '|') !== 0) throw new Error('Brak dostępu.');
  const text = String(r.text === undefined || r.text === null ? '' : r.text).replace(/\r\n?/g, '\n').trim();
  if (text.length > REPLY_MAX) throw new Error('Odpowiedź jest za długa (najwyżej ' + REPLY_MAX + ' znaków).');
  return { kind: kind, id: id, text: text };
}
function replyNote(key, r) {
  const client = mustClient_(key), x = replyRow_(client.id, r);
  const name = x.kind === 'L' ? 'Log' : 'Sesje', headers = x.kind === 'L' ? LOG_HEADERS : SES_HEADERS, at = new Date();
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(name, headers);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(x.id).matchEntireCell(true).findNext();
    if (!hit || hit.getRow() < 2) throw new Error('Nie ma już tego komentarza.');
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0], cT = h.indexOf('odpowiedz_klienta') + 1, cA = h.indexOf('odpowiedz_at') + 1;
    if (cT < 1 || cA < 1) throw new Error('Brak kolumn odpowiedzi w zakładce ' + name + '.');
    sh.getRange(hit.getRow(), cT).setValue(plain_(x.text));
    sh.getRange(hit.getRow(), cA).setValue(plain_(x.text ? at : ''));
  } finally { lock.releaseLock(); }
  return { ok: true, text: x.text, at: x.text ? at.toISOString() : '' };
}

/*
 * Przeczytane komentarze trenera (1.12.2026, docs/zmiany/2026-12-01-przeczytane-komentarze.md). Do tej pory „Przeczytane”
 * żyło tylko w pamięci jednej przeglądarki (localStorage cn_<klucz>), a na iPhonie aplikacja z ekranu głównego ma inną
 * pamięć niż Safari, w którym otwiera się link z maila po komentarzu: komentarz „wisiał” jako nowy. Teraz lista kluczy
 * przeczytanych komentarzy (klucz = lib coachNotes: rodzaj|id wiersza|skrót treści) leży też w Klienci AB „kom_czytane”
 * (tekst JSON) i wraca w getData jako cfg.cnRead. Aplikacja wysyła pełną listę (tylko klucze istniejących komentarzy),
 * serwer dokłada do niej wcześniejsze wpisy (inne urządzenie mogło coś oznaczyć w międzyczasie) i przycina z końca.
 */
const KN_MAX = 1000, KN_LEN = 45000;                 // najwyżej tyle kluczy i znaków w komórce (limit komórki to 50 000)
/** Czysta: komórka AB (tekst JSON) → lista kluczy; złe wpisy wypadają. */
function knList_(v) {
  let a = []; try { a = JSON.parse(String(v === undefined || v === null ? '' : v).trim() || '[]'); } catch (e) {}
  return Array.isArray(a) ? a.filter(knOk_) : [];
}
const knOk_ = k => typeof k === 'string' && k.length <= 200 && /^[LS]\|\S/.test(k);
/** Czysta: nowe klucze z aplikacji + to, co było w komórce → tekst JSON do AB (najpierw przysłane, bez powtórzeń, przycięte). */
function knMerge_(sent, old) {
  const out = [], seen = {};
  [].concat(Array.isArray(sent) ? sent : [], knList_(old)).forEach(k => { if (knOk_(k) && !seen[k]) { seen[k] = 1; out.push(k); } });
  let a = out.slice(0, KN_MAX);
  while (a.length && JSON.stringify(a).length > KN_LEN) a = a.slice(0, Math.floor(a.length * 0.9));
  return JSON.stringify(a);
}
/** API: klient oznacza komentarze trenera jako przeczytane (lista kluczy) → {n} */
function readNotes(key, keys) {
  const c = mustClient_(key);
  if (!Array.isArray(keys)) throw new Error('Zła lista komentarzy.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = klSheet_(), rows = klRows_(sh), i = rows.findIndex(r => String(r[0]).trim() === c.key);
    if (i < 0) throw new Error('Brak dostępu.');
    const cell = sh.getRange(i + 2, KL_KOM_CZYT + 1), old = cell.getValue(), next = knMerge_(keys, old);
    if (next !== String(old === undefined || old === null ? '' : old)) cell.setValue(plain_(next));
    return { n: JSON.parse(next).length };
  } finally { lock.releaseLock(); }
}

/*
 * Film klienta do obejrzenia w aplikacji (przycisk „▶ Film” i chwile przy komentarzu trenera). Filmy na Dysku są prywatne,
 * więc klient nie otworzy linku z Logu; skrypt (konto trenera) czyta plik kawałkami po FILM_PART bajtów i oddaje je
 * w base64, a telefon składa film w pamięci strony. Tylko seria tego klienta (id zaczyna się od jego klient_id, jak
 * replyRow_) i tylko plik z jej kolumny film_link. Id pliku i rozmiar w CacheService na czas oglądania.
 */
const FILM_PART = 4 * 1024 * 1024;
function filmPartRange_(start, size) {
  const a = Math.max(0, Math.floor(Number(start) || 0));
  if (size && a >= size) throw new Error('Poza końcem filmu.');
  return { a: a, b: (size ? Math.min(size, a + FILM_PART) : a + FILM_PART) - 1 };
}
/**
 * Czysta: czy plik z Dysku można oddać klientowi w „▶ Film” (punkt A przeglądu bezpieczeństwa 3.12.2026). Bez tego klient
 * mógł zapisać przy swojej serii link do cudzego pliku z Dysku trenera i odczytać go przez filmPart.
 * f = {mimeType, name} z Drive API, up = id folderów nad plikiem od najbliższego (najwyżej FILM_POZIOMY),
 * own = id folderu klienta „Trening – Klienci/<Imię>” (`clientFolder_`, przypisany do klient_id). '' = wolno, inaczej powód po polsku.
 * Film serii leży w „<Imię>/<data>_<jednostka>/” (up[1]), film CMJ w „<Imię>/Dyspozycja/<data>/” (up[2]).
 */
const FILM_POZIOMY = 3;
function filmWlasny_(f, up, own, kind) {
  const t = String(f && f.mimeType || ''), n = String(f && f.name || '');
  if (kind === 'glos') { if (!/^audio\//i.test(t) && !((!t || /octet-stream/i.test(t)) && GLOS_EXT.test(n))) return 'To nie jest nagranie głosu.'; }   // omówienie trenera (Omowienie.gs)
  else if (!/^video\//i.test(t) && !FILM_EXT.test(n)) return 'To nie jest film.';
  const ids = [].concat(own || []).map(String).filter(Boolean);
  if (!ids.length || ![].concat(up || []).slice(0, FILM_POZIOMY).some(id => ids.indexOf(String(id)) >= 0)) return 'Tego filmu nie ma w Twoim folderze na Dysku. Poproś trenera o ponowne wgranie.';
  return '';
}
/** Id folderu klienta w „Trening – Klienci” (przypisany do klient_id, `clientFolder_`; bez tworzenia nowego). */
function filmFoldery_(client) {
  const f = clientFolder_(client, false);
  return f ? [f.getId()] : [];
}
/** Id folderów nad plikiem: parents[0], jego rodzic … (najwyżej FILM_POZIOMY, przez Drive API z biletem skryptu). */
function filmPrzodkowie_(parents, tok) {
  const up = []; let p = (parents || [])[0];
  while (p && up.length < FILM_POZIOMY) {
    up.push(p);
    if (up.length === FILM_POZIOMY) break;
    const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/files/' + p + '?fields=parents', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) break;
    p = (JSON.parse(r.getContentText()).parents || [])[0];
  }
  return up;
}
/** Czysta: link do filmu, jaki daje wysyłka na Dysk („https://drive.google.com/file/d/<id>/…”). Pusty = brak filmu. */
function filmLink_(link) {
  const s = String(link || '');
  return !s || /^https:\/\/drive\.google\.com\/file\/d\/[\w-]{20,}(\/|\?|$)/.test(s);
}
function filmPart(key, r) {
  return drivePart_(mustClient_(key), r, 'film');
}
/** Plik z Dysku przy serii klienta kawałkami: kind 'film' = Log.film_link, 'glos' = plik z Log.omowienie (glosPart). */
function drivePart_(client, r, kind) {
  const id = String(r && r.id || '').trim();
  if (id.toLowerCase().indexOf(String(client.id).toLowerCase() + '|') !== 0) throw new Error('Brak dostępu.');
  const cache = CacheService.getScriptCache(), ck = (kind === 'glos' ? 'gp_' : 'fp_') + Utilities.base64EncodeWebSafe(id).slice(0, 200);
  let meta = null; try { meta = JSON.parse(cache.get(ck) || 'null'); } catch (e) {}
  const tok = ScriptApp.getOAuthToken(), api = 'https://www.googleapis.com/drive/v3/files/';
  if (!meta || !Number(r.start)) {
    const sh = sheet_('Log', LOG_HEADERS);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (!hit || hit.getRow() < 2) throw new Error('Nie ma już tej serii.');
    const col = LOG_HEADERS.indexOf(kind === 'glos' ? 'omowienie' : 'film_link') + 1;
    const cell = col <= sh.getLastColumn() ? sh.getRange(hit.getRow(), col).getValue() : '';
    const file = kind === 'glos' ? (omInfo_(cell) || {}).f : fileIdOf_(cell);
    if (!file) throw new Error(kind === 'glos' ? 'Ta seria nie ma omówienia.' : 'Ta seria nie ma filmu.');
    const m = UrlFetchApp.fetch(api + file + '?fields=size,mimeType,name,parents', { headers: { Authorization: 'Bearer ' + tok }, muteHttpExceptions: true });
    if (m.getResponseCode() === 404) throw new Error(kind === 'glos' ? 'Nagrania nie ma już na Dysku.' : 'Filmu nie ma już na Dysku.');
    if (m.getResponseCode() !== 200) throw new Error('Dysk: ' + m.getResponseCode());
    const j = JSON.parse(m.getContentText());
    const bad = filmWlasny_(j, filmPrzodkowie_(j.parents, tok), filmFoldery_(client), kind);   // tylko film z folderu tego klienta (przegląd bezpieczeństwa 3.12, punkt A)
    if (bad) throw new Error(bad);
    meta = { file: file, size: Number(j.size) || 0, type: String(j.mimeType || (kind === 'glos' ? 'audio/mp4' : 'video/mp4')) };
    cache.put(ck, JSON.stringify(meta), 3600);
  }
  const g = filmPartRange_(r.start, meta.size);
  const res = UrlFetchApp.fetch(api + meta.file + '?alt=media', { headers: { Authorization: 'Bearer ' + tok, Range: 'bytes=' + g.a + '-' + g.b }, muteHttpExceptions: true });
  if (res.getResponseCode() !== 206 && res.getResponseCode() !== 200) throw new Error('Dysk: ' + res.getResponseCode());
  return { b64: Utilities.base64Encode(res.getContent()), start: g.a, size: meta.size, type: meta.type };
}

/** Usunięcie serii dodanej przez klienta (rozgrzewka / dodatkowa / drop) — kasuje wiersz w Log. */
function deleteSet(key, s) {
  const client = mustClient_(key);
  ledSet_(client.id, s);   // trening z trenerem: klient usuwa tylko swoje serie
  const id = [client.id, s.week, s.day, s.order, s.set].join('|');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Log', LOG_HEADERS);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1)
      .createTextFinder(id).matchEntireCell(true).findNext();
    if (hit && hit.getRow() > 1) sh.deleteRow(hit.getRow());
  } finally { lock.releaseLock(); }
  return { ok: true };
}

/**
 * Czysta: Sesje.start. Jednostka zamknięta bez żadnego wpisu (np. w „Prowadź”, serie dopisane później) przychodzi bez startu;
 * wtedy start = koniec − czas_min, sam koniec albo chwila zapisu. Bez tego dzień jednostki brał się z Sesje.data, którą arkusz
 * zamienia w datę o północy, i narzędzia MCP pokazywały dzień wcześniej (27.11.2026).
 */
function sesStart_(s, now) {
  const st = String(s.start || '').trim(); if (st) return st;
  const end = Date.parse(String(s.end || '')), at = isNaN(end) ? now.getTime() : end, m = Number(s.minutes);
  return new Date(isFinite(m) && m > 0 ? at - m * 60000 : at).toISOString();
}

/** Zapis jednostki. Ból: liczba 0–10 lub '' (nie zgłoszono); bol = „miejsce:0–10; …”, bol_max = najwyższa ocena. Czas liczony w aplikacji: od pierwszego wpisu do „Zakończ”. */
function logSession(key, s) {
  const client = mustClient_(key);
  const id = [client.id, s.week, s.day].join('|');
  // trening z trenerem: sesję (czas, RPE sesji, samopoczucie) zapisuje trener; klient zapisuje ją tylko, gdy trener jej nie zamknął
  if (!LIVE_ && LED_DAY.test(String(s && s.day || '').trim()) && rowById_('Sesje', SES_HEADERS, id)) return { ok: true, kept: true };
  upsert_('Sesje', SES_HEADERS, id, [id, new Date(), client.id, s.week, s.day, s.date || today_(),
    s.knee, s.shoulder, s.feel, s.minutes, s.note || '', sesStart_(s, new Date()), s.end || '', s.pain || '', s.painMax === undefined ? '' : s.painMax, s.rpeSession === undefined ? '' : s.rpeSession]);
  if (LIVE_) cellSet_('Sesje', SES_HEADERS, id, 'prowadzil', 'trener');      // trening prowadzony przez trenera
  if (LIVE_ && s.pkg !== undefined) pkgSession_(client.id, s);              // „Zdejmij z pakietu” (Pakiety.gs)
  return { ok: true };
}

/** Start wgrywania filmu: tworzy sesję resumable w Drive, zwraca uploadId. */
function startUpload(key, meta) {
  const client = mustClient_(key);
  const location = uploadInit_(client, meta);
  const uploadId = Utilities.getUuid();
  CacheService.getScriptCache().put('up_' + uploadId, location, 21600);
  return { uploadId: uploadId, chunk: CHUNK, url: meta.origin ? location : null };
}

/**
 * Sesja resumable na Dysku w folderze klienta („<Imię>/<data>_<jednostka>/”, CMJ: „<Imię>/Dyspozycja/<data>/”) → adres sesji.
 * meta.origin = adres strony, która wyśle plik prosto do Google (CORS); wspólne dla aplikacji (startUpload) i panelu (trFilmWgraj).
 */
function uploadInit_(client, meta) {
  const glos = meta.kind === 'glos';                                 // nagranie omówienia trenera (Omowienie.gs)
  const bad = glos ? glosOk_(meta) : filmOk_(meta); if (bad) throw new Error(bad);   // limit 1 GB i tylko filmy (Kopia.gs)
  meta.date = meta.date || today_();
  const folder = meta.kind === 'cmj' ? readyFolder_(client, meta.date) : sessionFolder_(client, meta.date, meta.day);
  const safe = String(meta.name).replace(/[^\wąćęłńóśźżĄĆĘŁŃÓŚŹŻ \-]/g, '').slice(0, 40);
  const ext = (String(meta.fileName).match(/\.[a-z0-9]+$/i) || [glos ? '.m4a' : '.mp4'])[0];
  const fileName = glos ? `${meta.date}_${meta.day}_${safe}_s${meta.set || 0}_omowienie_${Date.now()}${ext}` : meta.kind === 'cmj' ? `${meta.date}_CMJ_skok${meta.set || 0}${ext}` : `${meta.date}_${meta.day}_${safe}_s${meta.set || 0}${ext}`;
  const headers = {
    Authorization: 'Bearer ' + ScriptApp.getOAuthToken(),
    'X-Upload-Content-Type': meta.mimeType || (glos ? 'audio/mp4' : 'video/mp4'),
    'X-Upload-Content-Length': String(meta.size)
  };
  // Tryb bezpośredni: sesja z nagłówkiem Origin pozwala telefonowi wysłać plik prosto do Google (CORS)
  if (meta.origin) headers.Origin = meta.origin;
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink', {
    method: 'post',
    contentType: 'application/json; charset=UTF-8',
    headers: headers,
    payload: JSON.stringify({ name: fileName, parents: [folder.getId()] }),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) throw new Error('Drive init ' + res.getResponseCode() + ': ' + res.getContentText());
  return res.getHeaders()['Location'] || res.getHeaders()['location'];
}

/** Wysyła jeden fragment (base64). Zwraca {done:false} lub {done:true, link}. */
function uploadChunk(key, uploadId, b64, start, total) {
  mustClient_(key);
  const location = CacheService.getScriptCache().get('up_' + uploadId);
  if (!location) throw new Error('Sesja wgrywania wygasła — spróbuj ponownie.');
  const bytes = Utilities.base64Decode(b64);
  const end = start + bytes.length - 1;
  const res = UrlFetchApp.fetch(location, {
    method: 'put',
    contentType: 'application/octet-stream',
    headers: { 'Content-Range': `bytes ${start}-${end}/${total}` },
    payload: bytes,
    muteHttpExceptions: true,
    followRedirects: false
  });
  const code = res.getResponseCode();
  if (code === 308) return { done: false };
  if (code === 200 || code === 201) {
    const f = JSON.parse(res.getContentText());
    return { done: true, id: f.id, link: f.webViewLink || ('https://drive.google.com/file/d/' + f.id + '/view') };
  }
  throw new Error('Drive upload ' + code + ': ' + res.getContentText());
}

/** Czysta funkcja: nagłówek Range z odpowiedzi 308 sesji resumable („bytes=0-1234”) → następny bajt do wysłania. */
function rangeNext_(range) {
  const m = /bytes=0-(\d+)/.exec(String(range || ''));
  return m ? Number(m[1]) + 1 : 0;
}
const UPLOAD_URL_ = /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?[^\s]*upload_id=[\w-]+/;

/**
 * Ile bajtów filmu dotarło do Google (wznowienie po przerwie: aplikacja w tle, brak sieci, zamknięty telefon).
 * url = adres sesji resumable z startUpload. → {next} albo {done, id, link}; sesja nieważna → {expired: true}.
 */
function uploadStatus(key, url, total) {
  mustClient_(key);
  if (!UPLOAD_URL_.test(String(url || ''))) throw new Error('Zły adres sesji wgrywania.');
  const res = UrlFetchApp.fetch(url, { method: 'put', headers: { 'Content-Range': 'bytes */' + Number(total) },
    payload: '', muteHttpExceptions: true, followRedirects: false });
  const code = res.getResponseCode(), h = res.getHeaders();
  if (code === 308) return { next: rangeNext_(h['Range'] || h['range']) };
  if (code === 200 || code === 201) {
    const f = JSON.parse(res.getContentText());
    return { done: true, id: f.id, link: f.webViewLink || ('https://drive.google.com/file/d/' + f.id + '/view') };
  }
  if (code === 404 || code === 410) return { expired: true };
  throw new Error('Drive status ' + code);
}

/** Link do filmu przy serii (po wgraniu w tle). Zmienia tylko film_link, a gdy serii nie ma jeszcze w Logu – dopisuje wiersz. */
function logVideo(key, v) {
  const client = mustClient_(key);
  if (!v.link || !filmLink_(v.link)) throw new Error('Zły link do filmu.');
  v = Object.assign({}, v, { order: planNr_(unitPlan_(client.id, v), v) });    // film wysyła się długo: numer mógł się w tym czasie zmienić
  const id = [client.id, v.week, v.day, v.order, v.set].join('|');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Log', LOG_HEADERS);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    if (hit) sh.getRange(hit.getRow(), LOG_HEADERS.indexOf('film_link') + 1).setValue(plain_(v.link));
    else sh.appendRow(plainRow_([id, new Date(), client.id, v.week, v.day, v.date || today_(), v.order, v.name, v.set, '', '', '', '', '', v.link, '', '']));
  } finally { lock.releaseLock(); }
  return { ok: true, id: id };
}

/* ---------- POMOCNICZE ---------- */

function findClient_(key) {
  key = String(key || '').trim();
  if (!key) return null;
  const sh = SpreadsheetApp.getActive().getSheetByName('Klienci');
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][0]).trim() === key && String(v[i][3]).toUpperCase() !== 'NIE') return clientOf_(v[i]);
  }
  return null;
}

/** Wiersz zakładki Klienci (A klucz … N edycja) → ustawienia klienta. */
function clientOf_(r) {
  const cell = i => String(r[i] === undefined || r[i] === null ? '' : r[i]).trim().toUpperCase();
  return { key: String(r[0]).trim(), id: String(r[1]).toLowerCase(), name: String(r[2]),
    pain: cell(5) === 'TAK',
    simple: cell(6) === 'PROSTY',
    extra: Number(String(r[7] === undefined ? '' : r[7]).replace(',', '.')) || 0,
    swap: swapMode_(cell(9)),
    scale: cell(10) === 'RIR' ? 'RIR' : 'RPE',
    olyCeil: olyCeil_(r[11]), own: cell(12) !== 'NIE', edit: cell(13) === 'TAK', body: cell(22) === 'TAK', ceilKg: ceilKg_(r[26]), read: knList_(r[KL_KOM_CZYT]) };
}

/** Klienci AA „sufit_kg” (29.11.2026): kg ponad plan, o ile podpowiedź ciężaru może pójść w górę (ma pierwszeństwo przed sufit_oly); puste / błędne = null, 0 = bez dokładania. */
const CEIL_KG_MAX = 20;
function ceilKg_(v) {
  const t = String(v === undefined || v === null ? '' : v).trim().replace(',', '.').replace(/\s*kg$/i, '');
  if (!t) return null;
  const n = Number(t);
  return isFinite(n) && n >= 0 && n <= CEIL_KG_MAX ? Math.round(n * 2) / 2 : null;
}

/** Klienci J „zamiana”: TAK / TRENER → zamienniki z planu i bazy, DOWOLNA → cała baza i własna nazwa, inne → brak (false). */
function swapMode_(v) {
  v = String(v || '').trim().toUpperCase();
  return v === 'TAK' || v === 'TRENER' ? 'TRENER' : v === 'DOWOLNA' ? 'DOWOLNA' : false;
}

/** Klienci L „sufit_oly”: ułamek (0,05) albo procent (5 / „5%”); puste lub błędne = 0,05. */
function olyCeil_(v) {
  const n = parseFloat(String(v === undefined || v === null ? '' : v).replace(',', '.').replace('%', ''));
  if (!(n >= 0)) return 0.05;
  return n >= 1 ? n / 100 : n;
}

/** Aktywny klient po klient_id (kolumna B zakładki Klienci) → ustawienia z kluczem albo null. */
function clientById_(id) {
  id = String(id || '').trim().toLowerCase();
  if (!/^[\w.-]{1,40}$/.test(id)) return null;
  const v = SpreadsheetApp.getActive().getSheetByName('Klienci').getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (String(v[i][1]).trim().toLowerCase() === id && String(v[i][0]).trim() && String(v[i][3]).toUpperCase() !== 'NIE') return clientOf_(v[i]);
  }
  return null;
}

function mustClient_(key) {
  const c = findClient_(key);
  if (!c) throw new Error('Brak dostępu.');
  return c;
}

/* ---------- zapis do arkusza: tekst zostaje tekstem ----------
 * Arkusze traktują wpis zaczynający się od „=” jak formułę (przy wpisie ręcznym także od „+” i „-”). Skrypt nigdy
 * nie zapisuje formuł, więc KAŻDY zapis (setValue, setValues, appendRow) idzie przez plain_ / plainRow_ / plainRows_:
 * tekst zaczynający się od = + - @ dostaje z przodu apostrof, którym Arkusze oznaczają zwykły tekst (w komórce
 * i w getValues() apostrofu nie ma). „Zaczyna się” liczymy z zapasem: z przodu pomijamy odstępy i wszystko, co nie
 * jest widocznym znakiem ASCII ani literą (znaki niewidoczne, sterujące, symbole spoza ASCII), bo nie wiemy, co
 * Arkusze same pomijają; odmiany znaków (pełna szerokość „＝”, małe, indeksy, minus typograficzny) liczą się tak samo.
 * Zwykły tekst („6-8”, „a=b”, data, link), liczby zapisane jako tekst („-2,5”, „+10”) i sam znak („-”) zostają bez
 * zmian. Tablica albo obiekt w miejscu wartości (aplikacja ich nie wysyła) zapisuje się jako tekst JSON.
 * Dotyczy też przepisywania danych odczytanych z arkusza (podsumowania, import planu, podgląd), bo getValues()
 * oddaje tekst już bez apostrofu. Test „zapis do arkusza” pilnuje, że w apps-script/ nie ma zapisu obok tych funkcji.
 */
const PLAIN_SIGN = /[=+\-@\u2212\u207a-\u207c\u208a-\u208c\u2a75\u2a76\ufb29\ufe62\ufe63\ufe66\ufe6b\uff0b\uff0d\uff1d\uff20]/;
function plain_(v) {
  if (v === null || v === undefined) return v;
  const t = typeof v;
  if (t === 'number' || t === 'boolean') return v;
  if (t !== 'string') {
    if (Object.prototype.toString.call(v) === '[object Date]') return v;
    try { v = JSON.stringify(v); } catch (e) { v = ''; }
    if (typeof v !== 'string') v = '';
  }
  let i = 0, c = '';
  for (; i < v.length; i++) {                                                      // pierwszy znak, którego arkusz na pewno nie pominie
    const k = v.charCodeAt(i);
    c = v.charAt(i);
    if (k > 32 && k < 127) break;                                                  // widoczny znak ASCII
    if (k > 127 && (c.toLowerCase() !== c.toUpperCase() || PLAIN_SIGN.test(c))) break;   // litera albo odmiana znaku = + - @
  }
  if (i >= v.length || !PLAIN_SIGN.test(c)) return v;
  if (/^\s*[+-]\s*(?:(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*%?)?\s*$/.test(v)) return v;   // liczba albo sam znak
  return "'" + v;
}
function plainRow_(row) { return row.map(plain_); }
function plainRows_(rows) { return rows.map(plainRow_); }

/* ---------- szablony jednostek trenera (prowadzony trening, punkt 17 przeglądu v80, 23.11.2026) ----------
 * Zakładka Szablony: ćwiczenia jednostki zapisanej z „⋯ → Zapisz jako szablon” w trybie „Prowadź”, bez kg i bez imion klientów
 * (kg aplikacja dobiera z historii klienta, lib histKg). Wspólne dla wszystkich klientów; getData w trybie trenera zwraca `templates`.
 * Ten sam szablon (nazwa bez względu na wielkość liter) jest nadpisywany; del = usunięcie. Tylko w trybie trenera (LIVE_FNS).
 */
const SZ_HEADERS = ['szablon', 'nr', 'cwiczenie', 'serie', 'powt', 'obwod', 'zapisano', 'tempo', 'prio', 'rpe_max', 'uwagi', 'sekcja', 'tryb'];   // tryb (EMOM) od 22.12; 4.12: prio … sekcja na końcu (plan z szablonu, trSzablonWstaw)
const SZ_MAX = 100;
const SZ_NOTE_MAX = 200;
/** Czysta: dodatkowe pola ćwiczenia szablonu (4.12) → {prio, rpe, note, section} albo {err}; puste = brak */
function tplExtra_(e) {
  e = e || {};
  const prio = String(blank_(e.prio) ? '' : e.prio).trim().toUpperCase(), rpe = blank_(e.rpe) ? '' : n_(e.rpe), section = sekcja_(e.section);
  if (prio && !/^[ABK]$/.test(prio)) return { err: 'priorytet A, B albo K' };
  if (rpe !== '' && !(rpe >= 5 && rpe <= 10 && Math.round(rpe * 2) === rpe * 2)) return { err: 'RPE max 5–10 co 0,5' };
  if (section === null) return { err: 'sekcja Rozgrzewka, Główne, Korekcyjne albo pusta' };
  return { prio, rpe, note: String(blank_(e.note) ? '' : e.note).replace(/\s+/g, ' ').trim().slice(0, SZ_NOTE_MAX), section, mode: emomRow_({ mode: e.mode }) && !circuit_(e.circuit) ? 'EMOM' : '' };
}

/** Czysta funkcja: t = {name, ex: [{name, sets, reps, circuit, tempo?}]} → {name, rows} albo {error} (tempo na końcu wiersza, jak kolumna) */
function tplRows_(t, at) {
  t = t || {};
  const name = String(t.name || '').replace(/\s+/g, ' ').trim();
  if (!name || name.length > 40) return { error: 'Nazwa szablonu: 1–40 znaków.' };
  const ex = [].concat(t.ex || []).map(e => ({ name: String(e && e.name || '').replace(/\s+/g, ' ').trim().slice(0, 80), sets: Math.round(Number(e && e.sets)),
    reps: String(e && e.reps === undefined || e && e.reps === null ? '' : e && e.reps).trim().slice(0, 12), circuit: circuit_(e && e.circuit),
    tempo: e && !blank_(e.tempo) ? tempoNorm_(e.tempo) : { t: '' }, x: tplExtra_(e) })).filter(e => e.name);
  if (!ex.length) return { error: 'Szablon bez ćwiczeń.' };
  if (ex.length > OWN_MAX) return { error: 'Najwyżej ' + OWN_MAX + ' ćwiczeń.' };
  if (ex.some(e => !(e.sets >= 1 && e.sets <= SETS_MAX) || !e.reps)) return { error: 'Serie 1–' + SETS_MAX + ' i powtórzenia przy każdym ćwiczeniu.' };
  const bad = ex.find(e => e.tempo.err);
  if (bad) return { error: bad.name + ': ' + bad.tempo.err };
  const badX = ex.find(e => e.x.err);
  if (badX) return { error: badX.name + ': ' + badX.x.err + '.' };
  return { name: name, rows: ex.map((e, i) => [name, i + 1, e.name, e.sets, e.reps, e.circuit || '', at || '', e.tempo.t || '', e.x.prio, e.x.rpe, e.x.note, e.x.section, e.x.mode]) };
}
/** Czysta funkcja: wiersze zakładki Szablony → [{name, ex: [{name, sets, reps, circuit, tempo}]}] (alfabetycznie, ćwiczenia wg nr) */
function tplList_(rows) {
  const T = {};
  (rows || []).forEach(r => { const n = String(r.szablon || '').trim(); if (!n || !String(r.cwiczenie || '').trim()) return;
    (T[n.toLowerCase()] = T[n.toLowerCase()] || { name: n, ex: [] }).ex.push({ nr: Number(r.nr) || 0, name: String(r.cwiczenie).trim(), sets: Number(r.serie) || 1, reps: String(r.powt === undefined || r.powt === null ? '' : r.powt).trim(), circuit: String(r.obwod || '').trim(), tempo: tempoOf_(r.tempo), x: tplExtra_({ prio: r.prio, rpe: r.rpe_max, note: r.uwagi, section: r.sekcja, mode: r.tryb, circuit: r.obwod }) }); });
  return Object.keys(T).map(k => T[k]).sort((a, b) => a.name.localeCompare(b.name, 'pl')).slice(0, SZ_MAX)
    .map(t => ({ name: t.name, ex: t.ex.sort((a, b) => a.nr - b.nr).map(e => ({ name: e.name, sets: e.sets, reps: e.reps, circuit: e.circuit, tempo: e.tempo,
      prio: e.x.err ? '' : e.x.prio, rpe: e.x.err ? '' : e.x.rpe, note: e.x.err ? '' : e.x.note, section: e.x.err ? '' : e.x.section || '', ...(e.x.mode ? { mode: e.x.mode } : {}) })) }));
}
function templates_() {
  try { return tplList_(tableOf_('Szablony')); } catch (e) { return []; }
}
function saveTemplate(key, t) {
  if (!LIVE_) throw new Error('Brak dostępu.');
  mustClient_(key);
  return tplSave_(t);
}
/** Zapis szablonu (tryb „Prowadź” i panel → Biblioteka, trSzablon): ta sama nazwa zastępuje, del = usunięcie, old = poprzednia nazwa (zmiana nazwy). */
function tplSave_(t) {
  const name = String(t && t.name || '').replace(/\s+/g, ' ').trim(), res = t && t.del ? { name: name, rows: [] } : tplRows_(t, new Date().toISOString());
  if (res.error) throw new Error(res.error);
  if (!name) throw new Error('Nazwa szablonu: 1–40 znaków.');
  const drop = [name.toLowerCase()], old = String(t && t.old || '').replace(/\s+/g, ' ').trim().toLowerCase();
  if (old && !t.del) drop.push(old);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Szablony', SZ_HEADERS), n = sh.getLastRow() - 1;
    if (n > 0) {
      const v = sh.getRange(2, 1, n, 1).getValues();
      for (let i = n - 1; i >= 0; i--) if (drop.indexOf(String(v[i][0]).trim().toLowerCase()) >= 0) sh.deleteRow(i + 2);
    }
    if (res.rows.length) {
      const start = sh.getLastRow() + 1;
      sh.getRange(start, 5, res.rows.length, 1).setNumberFormat('@');          // powt jako tekst („6-8”)
      sh.getRange(start, 8, res.rows.length, 1).setNumberFormat('@');          // tempo jako tekst („0030”)
      sh.getRange(start, 11, res.rows.length, 1).setNumberFormat('@');         // uwagi jako tekst
      sh.getRange(start, 1, res.rows.length, SZ_HEADERS.length).setValues(plainRows_(res.rows));
    }
  } finally { lock.releaseLock(); }
  return templates_();
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); }
  if (sh.getLastRow() === 0) { sh.appendRow(plainRow_(headers)); sh.setFrozenRows(1); }
  else if (sh.getLastColumn() < headers.length) sh.getRange(1, 1, 1, headers.length).setValues(plainRows_([headers])); // nowe kolumny
  return sh;
}

function upsert_(name, headers, id, row, extra) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(name, headers);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1)
      .createTextFinder(id).matchEntireCell(true).findNext();
    if (hit) sh.getRange(hit.getRow(), 1, 1, row.length).setValues(plainRows_([row]));
    else sh.appendRow(plainRow_(row));
    // extra = {kolumna: wartość} za krótkim wierszem (np. Log.tempo za komentarzami trenera, których krótki wiersz nie rusza)
    if (extra) {
      const at = hit ? hit.getRow() : sh.getLastRow();
      Object.keys(extra).forEach(k => { const c = headers.indexOf(k) + 1; if (c > row.length) sh.getRange(at, c).setNumberFormat('@').setValue(plain_(extra[k])); });
    }
  } finally { lock.releaseLock(); }
}

/** Jedna komórka wiersza o danym id (kolumna po nazwie nagłówka); bez wiersza nic nie robi. */
function cellSet_(name, headers, id, col, value) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_(name, headers);
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(id).matchEntireCell(true).findNext();
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim()), c = h.indexOf(col) + 1;
    if (hit && hit.getRow() > 1 && c > 0) sh.getRange(hit.getRow(), c).setValue(plain_(value));
  } finally { lock.releaseLock(); }
}

function readRows_(name, headers, clientId) {
  const sh = sheet_(name, headers);
  const v = sh.getDataRange().getValues();
  const h = v.shift();
  return v.filter(r => String(r[2]).toLowerCase() === clientId).map(r => {
    const o = {};
    h.forEach((k, i) => { o[k] = r[i] instanceof Date ? r[i].toISOString() : r[i]; });
    return o;
  });
}

/** Arkusze zamieniają zakresy typu „6-8” na datę — odtwarzamy tekst „6–8” (miesiąc–dzień). */
function txt_(v) {
  if (v instanceof Date) return (v.getMonth() + 1) + '–' + v.getDate();
  return v === null || v === undefined ? '' : String(v);
}

/** Kolumny tekstowe w Plan (data, powt, kg) — ustawiane PRZED wpisaniem, żeby „6-8” nie stało się datą. */
function planTextCols_() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('Plan') || ss.getSheets()[0];
  PLAN_TEXT_A1().forEach(a => sh.getRange(a).setNumberFormat('@'));
}
/** kolumny Planu z formatem tekstowym: data, powt, kg, tempo („0030” nie może zostać liczbą 30) */
const PLAN_TEXT_A1 = () => ['data', 'powt', 'kg', 'tempo'].map(k => { const c = colA1_(PLAN_HEADERS.indexOf(k) + 1); return c + ':' + c; });

function numOr_(v) {
  if (v === '' || v === null) return '';
  const n = Number(String(v).replace(',', '.'));
  return isNaN(n) ? String(v) : n;
}

function fmtDate_(d) {
  if (d instanceof Date) return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(d).slice(0, 10);
}

/** Dzisiejsza data w strefie skryptu (YYYY-MM-DD). */
function today_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/** Data z Sesji: tekst „YYYY-MM-DD” albo ISO z readRows_ (komórka-data → UTC) → dzień w strefie skryptu. */
function sesDay_(v) {
  const t = String(v === null || v === undefined ? '' : v);
  if (/^\d{4}-\d{2}-\d{2}T/.test(t)) return fmtDate_(new Date(t));
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : '';
}

/** Plan bez dat: jednostka zamknięta → data z Sesji, niezamknięta zostaje bez daty (aplikacja: kolejka „w dowolnym terminie”, lib freeQueue). Wiersze z datą bez zmian. */
function fillDates_(rows, sessions) {
  if (!rows.some(r => !r.date)) return;
  const done = {};
  sessions.forEach(s => { const d = sesDay_(s.data); if (d) done[s.tydzien + '|' + s.jednostka] = d; });
  rows.forEach(r => { if (!r.date) r.date = done[r.week + '|' + r.day] || ''; });   // niezrobiona bez daty zostaje bez daty (3.12: dawniej dziś)
}

function rootFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ROOT_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* utworzymy nowy */ } }
  const it = DriveApp.getFoldersByName(ROOT_FOLDER_NAME);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(ROOT_FOLDER_NAME);
  props.setProperty('ROOT_FOLDER_ID', f.getId());
  return f;
}

function child_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

/*
 * Folder klienta „Trening – Klienci/<Imię>” przypisany do klient_id (właściwość skryptu KF_<klient_id> = id folderu, 3.12).
 * Dawniej szukany po imieniu: po zmianie imienia w Klientach filmy trafiały do nowego folderu, a stare przestawały się
 * otwierać w „▶ Film”; dwie osoby o tym samym imieniu dzieliły folder. Teraz pierwszy dostęp (wysyłka albo „▶ Film”)
 * zapamiętuje folder, a nowy klient o zajętym imieniu dostaje własny „<Imię> (<klient_id>)”.
 */
const KF_PREFIX = 'KF_';
/**
 * Czysta: który folder przypisać klientowi bez zapamiętanego folderu. cands = [{id, name}] foldery w „Trening – Klienci”
 * o nazwie „<Imię>” albo „<Imię> (<klient_id>)”, bound = {id folderu → klient_id} już przypisane.
 * → {id} istniejący folder albo {create: nazwa} nowy.
 */
function folderPick_(client, cands, bound) {
  const own = String(client.name) + ' (' + client.id + ')', free = c => !bound[c.id] || bound[c.id] === client.id;
  const hit = (cands || []).find(c => c.name === own && free(c)) || (cands || []).find(c => c.name === client.name && free(c));
  if (hit) return { id: hit.id };
  return { create: (cands || []).some(c => c.name === client.name) ? own : String(client.name) };
}
/** Folder klienta (Folder z DriveApp); create = false → null, gdy go jeszcze nie ma. */
function clientFolder_(client, create) {
  const pr = PropertiesService.getScriptProperties(), key = KF_PREFIX + client.id, fid = pr.getProperty(key);
  if (fid) { try { const f = DriveApp.getFolderById(fid); if (!f.isTrashed()) return f; } catch (e) { /* folder usunięty: szukamy od nowa */ } }
  const root = rootFolder_(), cands = [];
  [String(client.name), client.name + ' (' + client.id + ')'].forEach(n => {
    const it = root.getFoldersByName(n);
    while (it.hasNext()) { const f = it.next(); cands.push({ id: f.getId(), name: n, f: f }); }
  });
  const bound = {}, all = pr.getProperties();
  Object.keys(all).forEach(k => { if (k.indexOf(KF_PREFIX) === 0) bound[all[k]] = k.slice(KF_PREFIX.length); });
  const p = folderPick_(client, cands, bound);
  if (!p.id && !create) return null;
  const f = p.id ? cands.find(c => c.id === p.id).f : root.createFolder(p.create);
  pr.setProperty(key, f.getId());
  return f;
}

function sessionFolder_(client, date, day) {
  return child_(clientFolder_(client, true), `${date}_${day}`);
}

/** Filmy testu CMJ: „Trening – Klienci/<Imię>/Dyspozycja/<RRRR-MM-DD>/”. */
function readyFolder_(client, date) {
  return child_(child_(clientFolder_(client, true), 'Dyspozycja'), String(date));
}

/** Uruchom raz ręcznie z edytora — nadaje uprawnienia i tworzy zakładki/folder. */
function setup() {
  planTextCols_();
  if (typeof seedPlan === 'function') seedPlan();   // stary sposób (Plan.gs); nowy: wczytajPlany() z Drive
  const kl = sheet_('Klienci', ['klucz', 'klient_id', 'imie', 'aktywny']);
  kl.getRange('A:A').setNumberFormat('@');
  if (kl.getLastRow() < 2) kl.appendRow(plainRow_([newKey_(), 'damian', 'Damian', 'TAK']));
  if (!kl.getRange(1, 5).getValue()) kl.getRange(1, 5).setValue(plain_('link'));
  if (!kl.getRange(1, 6).getValue()) kl.getRange(1, 6).setValue(plain_('bol'));
  if (!kl.getRange(1, 7).getValue()) kl.getRange(1, 7).setValue(plain_('tryb'));
  if (!kl.getRange(1, 8).getValue()) kl.getRange(1, 8).setValue(plain_('dod_serie'));
  if (!kl.getRange(1, 9).getValue()) kl.getRange(1, 9).setValue(plain_('masters'));
  if (!kl.getRange(1, 10).getValue()) kl.getRange(1, 10).setValue(plain_('zamiana'));
  if (!kl.getRange(1, 11).getValue()) kl.getRange(1, 11).setValue(plain_('skala'));
  if (!kl.getRange(1, 12).getValue()) kl.getRange(1, 12).setValue(plain_('sufit_oly'));
  if (!kl.getRange(1, 13).getValue()) kl.getRange(1, 13).setValue(plain_('wlasne'));
  if (!kl.getRange(1, 14).getValue()) kl.getRange(1, 14).setValue(plain_('edycja'));
  klienciListy_(kl);
  // klucze liczbowe (Arkusze potrafią zamienić je na liczbę) → nowy klucz tekstowy
  const keys = kl.getRange(2, 1, kl.getLastRow() - 1, 1).getValues();
  keys.forEach((r, i) => { if (!/^k[0-9a-f]{11}$/.test(String(r[0]))) kl.getRange(i + 2, 1).setValue(plain_(newKey_())); });
  sheet_('Log', LOG_HEADERS);
  sheet_('Sesje', SES_HEADERS);
  sheet_('Dyspozycja', DYS_HEADERS);
  sheet_('Ćwiczenia', CW_HEADERS);
  const f = rootFolder_();
  UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }
  });
  Logger.log('OK. Folder na filmy: ' + f.getUrl());
}

function newKey_() {
  return 'k' + Utilities.getUuid().replace(/-/g, '').slice(0, 11);
}

/** Adres, pod który prowadzą linki klientów (PWA albo /exec). Pusty = brak wdrożenia. */
function linkBase_() {
  // Adres z Zarządzaj wdrożeniami → „URL aplikacji internetowej”, zapisany we Właściwościach skryptu jako WEBAPP_URL.
  // getService().getUrl() potrafi zwrócić adres wersji testowej (head), który po zamianie /dev→/exec wymaga logowania.
  const props = PropertiesService.getScriptProperties();
  const pwa = String(props.getProperty('PWA_URL') || '').trim();   // np. https://login.github.io/trening/
  const saved = props.getProperty('WEBAPP_URL');
  const url = String(saved || ScriptApp.getService().getUrl() || '').trim().replace(/\?.*$/, '').replace(/\/dev$/, '/exec');
  if (!pwa && url && !saved) Logger.log('UWAGA: brak WEBAPP_URL we Właściwościach skryptu — link może nie działać dla klientów.');
  return pwa || url;
}

/** Po wdrożeniu: uruchom, aby wypisać linki dla klientów (Dziennik wykonania). */
function linki() {
  const base = linkBase_();
  if (!base) { Logger.log('Brak wdrożenia — najpierw Wdróż → Nowe wdrożenie.'); return; }
  const sh = SpreadsheetApp.getActive().getSheetByName('Klienci');
  if (!sh) { Logger.log('Brak zakładki Klienci — uruchom najpierw setup.'); return; }
  sh.getRange(1, 5).setValue(plain_('link'));
  const v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    const link = base + '?k=' + v[i][0];
    sh.getRange(i + 1, 5).setValue(plain_(link));
    Logger.log(v[i][2] + ': ' + link);
  }
}

/* ================== NOWY KLIENT (menu Trening → Dodaj klienta) ================== */

/** „Mikołaj Góral” → „mikolaj-goral”: małe litery, bez polskich znaków, tylko a–z 0–9 i „-”. */
function slugId_(name) {
  const map = { 'ł': 'l', 'Ł': 'l' };
  return String(name || '').replace(/[łŁ]/g, c => map[c]).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/** Czysta: pierwsze wolne „id-2”, „id-3”… (podpowiedź przy zajętym ID). */
function freeId_(id, existingIds) {
  const taken = (existingIds || []).map(x => String(x).trim().toLowerCase());
  let n = 2;
  while (taken.indexOf(id + '-' + n) >= 0) n++;
  return id + '-' + n;
}

/** Sprawdza formularz i buduje wiersz Klienci (A–I). Czysta funkcja: {row, id} albo {error}. */
function buildClientRow_(f, existingIds, key) {
  f = f || {};
  const name = String(f.imie || '').trim();
  if (!name) return { error: 'Podaj imię.' };
  const id = slugId_(String(f.id || '').trim() || name);
  if (!id) return { error: 'ID klienta może zawierać tylko litery i cyfry.' };
  if ((existingIds || []).map(x => String(x).toLowerCase()).indexOf(id) >= 0)
    return { error: 'Klient „' + id + '” już istnieje — wybierz inne ID (np. ' + freeId_(id, existingIds) + ').' };
  const extra = String(f.dod_serie === undefined ? '' : f.dod_serie).trim();
  if (extra !== '' && !(Number(extra) >= 0 && Number(extra) <= 5)) return { error: 'Dodatkowe serie: liczba 0–5.' };
  return { id: id, row: [key, id, name, 'TAK', '', f.bol ? 'TAK' : '', f.prosty ? 'PROSTY' : '',
    extra === '' ? '' : Number(extra), f.masters ? 'TAK' : ''] };
}

function dodajKlienta() {
  const html = HtmlService.createHtmlOutput(DODAJ_KLIENTA_HTML_).setWidth(380).setHeight(470);
  SpreadsheetApp.getUi().showModalDialog(html, 'Nowy klient');
}

/**
 * Wywoływane z okna „Nowy klient”. Zwraca {ok, id, link} albo {error}. Zapis robi wspólna `klientNowy_` (Trener.gs),
 * ta sama co „Nowy klient” w panelu i narzędzie „dodaj_klienta” w Claude (MCP).
 */
function dodajKlientaZapisz(f) {
  try {
    const k = klientNowy_(klientForm_(f));
    return { ok: true, id: k.id, link: k.link || '' };
  } catch (e) { return { error: String((e && e.message) || e) }; }
}
/** Czysta: pola okna „Nowy klient” w arkuszu → ustawienia jak w panelu (tryb, ból, masters, dodatkowe serie). */
function klientForm_(f) {
  f = f || {};
  const extra = String(f.dod_serie === undefined || f.dod_serie === null ? '' : f.dod_serie).trim();
  return { imie: f.imie, id: f.id, mode: f.prosty ? 'PROSTY' : 'PRO', pain: !!f.bol, masters: !!f.masters, extra: extra === '' ? 0 : Number(extra) };
}

const DODAJ_KLIENTA_HTML_ = `<!doctype html><html><head><base target="_top"><style>
body{font:14px/1.4 Arial,sans-serif;margin:0;padding:4px 2px}label{display:block;margin:10px 0 4px;font-weight:bold}
input[type=text],input[type=number]{width:100%;box-sizing:border-box;padding:7px;font-size:14px}
.chk{display:flex;gap:8px;align-items:center;margin:8px 0;font-weight:normal}small{color:#666;font-weight:normal}
button{margin-top:14px;padding:8px 16px;font-size:14px;cursor:pointer}#msg{margin-top:12px}.err{color:#b00020}
.ok{background:#e6f4ea;padding:10px;border-radius:4px;word-break:break-all}</style></head><body>
<form id="f" onsubmit="go(event)">
<label>Imię <small>(widoczne w aplikacji)</small></label><input type="text" name="imie" id="imie" required oninput="sug()">
<label>ID klienta <small>(w planach JSON: „klient”)</small></label><input type="text" name="id" id="id" placeholder="np. mikolaj">
<label class="chk"><input type="checkbox" name="prosty"> Tryb prosty <small>(słowa zamiast RPE)</small></label>
<label class="chk"><input type="checkbox" name="bol"> Ból kolana/barku zawsze widoczny</label>
<label class="chk"><input type="checkbox" name="masters"> Masters <small>(ostrzejsze progi)</small></label>
<label>Dodatkowe serie <small>(domyślny limit, puste = brak)</small></label><input type="number" name="dod_serie" min="0" max="5">
<button type="submit" id="b">Dodaj klienta</button></form><div id="msg"></div>
<script>
var touched=false;document.getElementById('id').addEventListener('input',function(){touched=true});
function slug(s){return s.replace(/[łŁ]/g,'l').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')}
function sug(){if(!touched)document.getElementById('id').value=slug(document.getElementById('imie').value)}
function go(e){e.preventDefault();var f=e.target,b=document.getElementById('b'),m=document.getElementById('msg');
 var d={imie:f.imie.value,id:f.id.value,prosty:f.prosty.checked,bol:f.bol.checked,masters:f.masters.checked,dod_serie:f.dod_serie.value};
 b.disabled=true;m.textContent='Zapisuję…';m.className='';
 google.script.run.withSuccessHandler(function(r){b.disabled=false;
  if(r.error){m.textContent=r.error;m.className='err';return}
  f.style.display='none';m.className='ok';
  m.innerHTML='Dodano: <b>'+r.id+'</b><br><br>'+(r.link?'Link dla klienta:<br><input type="text" readonly value="'+r.link+'" onclick="this.select()" style="width:100%;margin-top:4px">':'Brak wdrożenia — uruchom <b>linki</b> po wdrożeniu.')+'<br><br>W planach JSON użyj: "klient": "'+r.id+'"';
 }).withFailureHandler(function(err){b.disabled=false;m.textContent=String(err.message||err);m.className='err'}).dodajKlientaZapisz(d);}
</script></body></html>`;

/* ================== PODSUMOWANIE (dla trenera) ==================
 * Uruchom `podsumowanie` (albo menu Trening → Odśwież podsumowanie). `instalujPodsumowanie` = codziennie ok. 5:00.
 * Tydzień = pon–niedz wg daty jednostki z planu (plan bez dat: data z Sesji). Liczone tylko serie wykonane (✓), bez rozgrzewki (R…).
 * Miary: wykonanie planu, serie robocze / twarde (RPE ≥ 7, FAIL, DROP; 🟢 Lekko = RPE 7, więc to w praktyce każda oceniona seria),
 * serie blisko upadku (RPE ≥ 9 albo FAIL = 🔴 / ✖; 24.11.2026), tonaż [kg], NL i średnia intensywność [%1RM]
 * dla ćwiczeń z % w planie, % FAIL, serie dodatkowe + drop, sRPE-TL = RPE sesji × min [AU] (Foster 2001),
 * ACWR „uncoupled” = sRPE-TL tygodnia ÷ średnia 4 poprzednich tygodni bez tygodni lżejszych z planu (Gabbett 2016, Lolli 2019;
 * min. 3 tyg. historii). Tylko pomarańczowy sygnał „skok obciążenia”: ACWR jako predyktor kontuzji jest podważony
 * (Impellizzeri 2020, 2021), więc nie robi czerwonego statusu (24.11.2026). Monotonia i strain (Foster 1998), zmiana e1RM
 * ćwiczeń głównych (e1rm_: Epley z RIR, singiel do upadku = sam ciężar), RPE względem rpe_max z planu, samopoczucie, ból.
 * Spadek e1RM: 🟠 ≤ −5%, 🔴 ≤ −8% albo ≤ −5% drugi tydzień z rzędu (jedno światło ≈ 3,3% e1RM, więc mniejsze spadki to szum oceny).
 * Ciężarowcy: grupy R rwanie, P podrzut/zarzut, CR ciąg rwaniowy, CP ciąg podrzutowy, PS przysiad, I inne
 * (kolumna Plan „grupa” albo rozpoznanie po nazwie). NL w strefach intensywności jak u Torokhtiya / Miedwiediewa,
 * Kompleksy bojów „A + B” (cxLift_, 28.12.2026) mają własne kolumny i nie wchodzą do NL_R … NL_I, int_*, stref ani max_R / max_P:
 * Clean w kompleksie to inny wysiłek niż sam Clean. NL_razem, spec_%, skuteczność, spalone, skok NL > 90%, K-value i taper liczą je dalej.
 * skuteczność ≥ 85%, spalone < 85%, prędkość VBT w strefie 80–90%. e1RM nie jest liczone dla R i P.
 * fail_% w Podsumowaniu = serie spalone BEZ bojów (R, P); boje ocenia „spal_<85_%” w Podsumowanie_OLY.
 * Klienci, kolumna I „masters” = TAK → ostrzejsze progi (skok obciążenia ACWR > 1,2 zamiast 1,3; spalone < 85%: 7/15%).
 * Status: 🔴 za dużo / 🟠 uwaga / 🟢 OK / 🔵 za lekko — flagi do decyzji trenera, nie diagnoza.
 */
/**
 * Szacowane maksimum (Epley z zapasem): kg × (1 + (powt + RIR) / 30), RIR = 10 − RPE. Gdy powt + RIR ≤ 1 (singiel do upadku),
 * e1RM = sam ciężar: Epley dawałby 103,3% i fałszywy rekord (24.11.2026). Ta sama reguła w web/lib.js (L.e1rm).
 */
const e1rm_ = (kg, reps, rpe) => { const n = reps + (10 - rpe); return n <= 1 ? kg : kg * (1 + n / 30); };
const SUM_HEADERS = ['klient', 'tydzien_od', 'tyg_planu', 'jednostki', 'wykonanie_%', 'serie_rob', 'serie_twarde', 'tonaz_kg',
  'NL_%', 'sr_int_%', 'fail_%', 'dod+drop', 'sRPE_TL_AU', 'ACWR', 'monotonia', 'strain', 'e1RM_zm_%', 'RPE_vs_plan',
  'samopocz_sr', 'samopocz_min', 'bol_max', 'status', 'powody', 'opcjonalne', 'blisko_upadku', 'ponad_plan_%', 'ponad_plan_max'];
const OLY_HEADERS = ['klient', 'tydzien_od', 'masters', 'NL_R', 'NL_P', 'NL_CR', 'NL_CP', 'NL_PS', 'NL_I', 'NL_razem', 'spec_%',
  'int_R_%', 'int_P_%', 'int_CR_%', 'int_CP_%', 'int_PS_%', 'z≤60', 'z61-70', 'z71-80', 'z81-90', 'z91-100', 'z>100', 'z>80_%', 'NL>90',
  'max_R', 'max_P', 'skut_≥85_%', 'spal_<85_%', 'VBT_80-90_zm_ms', 'sygnaly', 'NL_prob_R', 'NL_prob_P', 'K_value',
  'dni_do_startu', 'ost_R_100', 'ost_P_100', 'NL_kompleksy', 'int_kompleksy_%', 'NL_kompleksy>90', 'max_kompleks'];
/** Zapas na błąd zaokrąglenia przy %1RM: 90 kg przy planie 90% ze 100 kg daje rel 0,8999999… albo 0,9000000…1 (25.11.2026). */
const REL_EPS = 1e-9;
/** Ciężar ponad plan: seria liczy się, gdy kg wykonane > kg z planu + PONAD_PLAN_KG; 🟠 przy ≥ PONAD_PLAN_PCT % serii
 *  albo przy choć jednej serii rwania / podrzutu (R, P). Ustalenie Damiana 25.11.2026, flaga dla trenera, nie błąd. */
const PONAD_PLAN_KG = 0.01, PONAD_PLAN_PCT = 10;
/** K-value: średni ciężar zaliczonych powtórzeń R, P, CR, CP, PS przy ≥ K_REL_MIN 1RM ÷ (max rwanie + max podrzut) × 100
 *  (wskaźnik szkoły radzieckiej / Miedwiediew; ustalenie Damiana 25.11.2026). */
const K_GROUPS = ['R', 'P', 'CR', 'CP', 'PS'], K_REL_MIN = 0.6;
/**
 * Taper przed startem: najmniejsza liczba dni od serii w danej strefie do startu (Klienci „start”, pierwszy dzień zawodów).
 * Źródło: R. A. Roman, „The Training of the Weightlifter”, s. 109–110. [próg %1RM, dni]; seria bliżej niż limit = 🔴.
 * Sprawdzane tylko u klienta ze startem w ciągu TAPER_DNI dni (Podsumowanie_OLY i import planu).
 */
const TAPER = { R: [[1.00, 7], [0.95, 6], [0.90, 5]], P: [[1.00, 9], [0.95, 7], [0.90, 5]] };
const TAPER_DNI = 28;
const GROUPS = ['R', 'P', 'CR', 'CP', 'PS', 'I'];
const SUMX_HEADERS = ['klient', 'tydzien_od', 'cwiczenie', 'serie', 'tonaz_kg', 'e1RM_max', 'NL', 'sr_int_%', 'RPE_sr', 'fail',
  'uwagi_klienta', 'pominiete'];
const STATUS_BG = { '🔴 za dużo': '#f8c9c4', '🟠 uwaga': '#fde2b8', '🟢 OK': '#cdebd3', '🔵 za lekko': '#cfe0fb', '– za mało danych': '#eeeeee' };

function onOpen() {
  // 27.11.2026: grupy zamiast 16 pozycji w jednym rzędzie (Arkusz.gs, docs/zmiany/2026-11-27-porzadek-w-arkuszu.md)
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('Trening')
    .addItem('Przelicz podsumowanie i pokaż Przegląd', 'przeglad')
    .addItem('Wczytaj plany z Dysku teraz', 'menuPlany')
    .addItem('Pobierz komentarze do filmów teraz', 'pobierzKomentarze')
    .addSeparator()
    .addItem('Sprawdź arkusz', 'sprawdzArkusz')
    .addItem('Zrób kopię arkusza teraz', 'menuKopia')
    .addItem('Uporządkuj zakładki', 'uporzadkujZakladki')
    .addSeparator()
    .addSubMenu(ui.createMenu('Baza ćwiczeń')
      .addItem('Wczytaj bazę ćwiczeń', 'wczytajBazeCwiczen')
      .addItem('Uzupełnij listę ćwiczeń', 'uzupelnijCwiczenia'))
    .addSubMenu(ui.createMenu('Ustawienia (raz)')
      .addItem('Zainstaluj albo napraw wyzwalacze', 'menuWyzwalacze')
      .addItem('Ustaw panel trenera', 'ustawPanel')
      .addItem('Ustaw adres alertu', 'ustawAlert')
      .addItem('Ustaw klucz Claude API', 'ustawAI'))
    .addSubMenu(ui.createMenu('Naprawy (rzadko)')
      .addItem('Dodaj klienta', 'dodajKlienta')
      .addItem('Odśwież linki klientów', 'menuLinki')
      .addItem('Uzupełnij puste bloki', 'uzupelnijBloki')
      .addItem('Usuń plany bez klienta', 'usunPlanyBezKlienta'))
    .addToUi();
}

/* ---------- menu Trening: to, co dotąd wymagało edytora Apps Script ---------- */
function alert_(title, text) { SpreadsheetApp.getUi().alert(title, text, SpreadsheetApp.getUi().ButtonSet.OK); }

/** Listy rozwijane w Klienci: G „tryb”, J „zamiana”, K „skala” (setup i menu „Odśwież linki klientów”, żeby nowe wartości doszły do istniejącego arkusza). */
function klienciListy_(kl) {
  kl = kl || SpreadsheetApp.getActive().getSheetByName('Klienci');
  if (!kl) return;
  const list = (col, vals) => kl.getRange(2, col, Math.max(kl.getMaxRows() - 1, 1), 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(vals, true).setAllowInvalid(true).build());
  list(7, ['PROSTY', 'PRO']);
  list(10, ['NIE', 'TRENER', 'DOWOLNA', 'TAK']);
  list(11, ['RPE', 'RIR']);
}

function menuLinki() {
  klienciListy_();                                                     // także nowe wartości list (np. zamiana TRENER / DOWOLNA)
  if (!linkBase_()) { alert_('Linki klientów', 'Brak adresu aplikacji: ustaw właściwość skryptu PWA_URL.'); return; }
  linki();
  const n = Math.max(0, SpreadsheetApp.getActive().getSheetByName('Klienci').getLastRow() - 1);
  alert_('Linki klientów', 'Odświeżono linki w kolumnie E: ' + n + '.');
}

function menuWyzwalacze() {
  instalujWyzwalacze();
  alert_('Wyzwalacze', 'Zadania, które skrypt robi sam:\n' + wyzwalaczeOpis_(ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()), mailGodz_()).join('\n') +
    '\n\nMaile idą tylko do klientów z włączoną opcją w panelu → Klienci → Ustawienia.');
}

function menuKopia() {
  const r = kopiaArkusza();
  alert_('Kopia arkusza', 'Zapisano „' + kopiaNazwa_(r.day) + '” w folderze „' + ROOT_FOLDER_NAME + '/' + KOPIE_FOLDER + '”. Zostaje ' + KOPIE_ILE + ' ostatnich kopii.');
}

/**
 * Czysta funkcja: lista uwag do arkusza, [['błąd' | 'uwaga' | 'info', tekst], …]; pusta = wszystko w porządku.
 * d: {klienci, plan (tableOf_), pwaUrl, triggers (nazwy funkcji), bledy, czeka (liczba plików w _plany/bledy i _plany), today,
 *     formuly ([{tab, cells: ['P12', …]}] z formulasIn_)}
 */
function diagnose_(d) {
  const out = [], lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const add = (lvl, txt) => out.push([lvl, txt]);
  if (!String(d.pwaUrl || '').trim()) add('błąd', 'Brak właściwości skryptu PWA_URL: linki klientów nie prowadzą do aplikacji.');
  ['podsumowanie', 'wczytajPlany'].forEach(fn => { if ((d.triggers || []).indexOf(fn) < 0) add('błąd', 'Brak wyzwalacza „' + fn + '”: Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze.'); });
  const active = (d.klienci || []).filter(k => !blank_(k.klient_id) && String(k.aktywny).toUpperCase() !== 'NIE');
  const ids = {};
  (d.klienci || []).forEach(k => { if (!blank_(k.klient_id)) ids[lc(k.klient_id)] = (ids[lc(k.klient_id)] || 0) + 1; });
  Object.keys(ids).forEach(id => { if (ids[id] > 1) add('błąd', 'Powtórzone klient_id „' + id + '” w zakładce Klienci (' + ids[id] + ' wiersze).'); });
  const mailOn = active.filter(k => String(k.mail_rano || '').trim().toUpperCase() === 'TAK');
  if (d.triggers && d.triggers.indexOf('kopiaArkusza') < 0) add('uwaga', 'Brak cotygodniowej kopii arkusza: Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze.');
  if (mailOn.length && d.triggers && (d.triggers || []).indexOf('porannyMail') < 0) add('błąd', 'Brak wyzwalacza „porannyMail”: poranny mail nie wyjdzie (Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze).');
  mailOn.forEach(k => { if (!mailOk_(k.email)) add('uwaga', lc(k.klient_id) + ': poranny mail włączony, ale brak poprawnego adresu w kolumnie email.'); });
  const komOn = active.filter(k => String(k.mail_kom || '').trim().toUpperCase() === 'TAK');
  if (komOn.length && d.triggers && d.triggers.indexOf('wieczornyMail') < 0) add('błąd', 'Brak wyzwalacza „wieczornyMail”: mail po komentarzu nie wyjdzie (Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze).');
  komOn.forEach(k => { if (!mailOk_(k.email)) add('uwaga', lc(k.klient_id) + ': mail po komentarzu włączony, ale brak poprawnego adresu w kolumnie email.'); });
  active.forEach(k => {
    const id = lc(k.klient_id);
    if (!/^k[0-9a-f]{11}$/.test(String(k.klucz))) add('błąd', id + ': brak poprawnego klucza (uruchom setup w edytorze albo dodaj klienta z menu).');
    else if (blank_(k.link) || String(k.link).indexOf(String(k.klucz)) < 0) add('uwaga', id + ': brak aktualnego linku w kolumnie E (menu Trening → Odśwież linki klientów).');
  });
  // plan: klienci bez planu, plan bez klienta, zepsute komórki, koniec planu, brak bloku
  const P = {};
  (d.plan || []).forEach((r, i) => {
    const c = lc(r.klient); if (!c) return;
    const p = P[c] || (P[c] = { n: 0, end: '', noBlock: 0, badReps: [] });
    p.n++;
    if (Object.prototype.toString.call(r.powt) === '[object Date]') p.badReps.push(i + 2);   // Arkusze zamieniły „6-8” w datę
    if (blank_(r.blok)) p.noBlock++;
    const dt = blank_(r.data) ? NaN : day_(r.data); if (!isNaN(dt) && iso_(dt) > p.end) p.end = iso_(dt);
  });
  active.forEach(k => { if (!P[lc(k.klient_id)]) add('uwaga', lc(k.klient_id) + ': aktywny klient bez planu.'); });
  Object.keys(P).forEach(c => {
    const p = P[c];
    if (!ids[c]) add('uwaga', 'Plan dla „' + c + '”, którego nie ma w zakładce Klienci (' + p.n + ' wierszy).');
    if (p.badReps.length) add('błąd', c + ': kolumna powt zamieniona na datę w wierszach Planu ' + p.badReps.slice(0, 5).join(', ') + (p.badReps.length > 5 ? '…' : '') + ' (wczytaj plan ponownie z pliku).');
    if (ids[c] && p.end && d.today) {
      const left = Math.round((day_(p.end) - day_(d.today)) / 864e5);
      if (left < 0) add('uwaga', c + ': plan skończył się ' + p.end + '.'); else if (left <= 7) add('uwaga', c + ': plan kończy się za ' + left + ' dni (' + p.end + ').');
    }
    if (ids[c] && p.noBlock === p.n) add('info', c + ': plan bez kolumny blok; kolejny blok nazwij np. B2 i numeruj tygodnie dalej.');
  });
  // formuły w danych: skrypt zapisuje tam tylko wartości (plain_), więc formułę ktoś wpisał ręcznie albo polem tekstowym aplikacji
  (d.formuly || []).forEach(f => {
    const cells = (f && f.cells) || [];
    if (cells.length) add(f.tab === 'Plan' ? 'uwaga' : 'błąd', 'Formuły w zakładce ' + f.tab + ' (' + cells.length + '): ' + cells.slice(0, 5).join(', ') + (cells.length > 5 ? '…' : '') +
      '. Skrypt nie zapisuje tam formuł: obejrzyj te komórki i usuń formuły, których nie wpisałeś sam.');
  });
  if (d.bledy > 0) add('uwaga', 'Pliki w _plany/bledy: ' + d.bledy + ' (opis błędu w zakładce Import).');
  if (d.czeka > 0) add('info', 'Pliki czekające w _plany: ' + d.czeka + ' (Trening → Wczytaj plany z Dysku teraz).');
  return out;
}

/** Zakładki z danymi od klientów: skrypt zapisuje w nich same wartości, więc formuła nie pochodzi od skryptu. */
const DANE_TABS = ['Log', 'Sesje', 'Dyspozycja', 'Stan', 'Błędy', 'Pakiety', 'Plan'];
/** Numer kolumny → litery (1 → A, 27 → AA). */
function colA1_(n) { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }
/** Czysta funkcja: wynik getFormulas() od wiersza 2 → adresy komórek z formułą („P12”). */
function formulaCells_(f) {
  const out = [];
  (f || []).forEach((r, i) => (r || []).forEach((x, j) => { if (String(x === undefined || x === null ? '' : x) !== '') out.push(colA1_(j + 1) + (i + 2)); }));
  return out;
}
function formulasIn_(names) {
  const ss = SpreadsheetApp.getActive(), out = [];
  names.forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastRow() < 2) return;
    const cells = formulaCells_(sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getFormulas());
    if (cells.length) out.push({ tab: name, cells: cells });
  });
  return out;
}

function sprawdzArkusz() {
  let bledy = 0, czeka = 0, formuly = [];
  try { formuly = formulasIn_(DANE_TABS); } catch (e) { /* odczyt formuł się nie udał: reszta sprawdzenia działa dalej */ }
  try {
    const dir = child_(rootFolder_(), '_plany'), count = it => { let n = 0; while (it.hasNext()) { if (/\.json$/i.test(it.next().getName())) n++; } return n; };
    czeka = count(dir.getFiles()); bledy = count(child_(dir, 'bledy').getFiles());
  } catch (e) { /* brak dostępu do Drive: pomijamy tę część */ }
  const res = diagnose_({ klienci: tableOf_('Klienci'), plan: tableOf_('Plan'), today: today_(), bledy: bledy, czeka: czeka, formuly: formuly,
    pwaUrl: PropertiesService.getScriptProperties().getProperty('PWA_URL'), triggers: ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()) });
  const mark = { 'błąd': '✗', 'uwaga': '!', 'info': '·' };
  let size = []; try { size = rozmiarOpis_(rozmiarArkusza_()); } catch (e) { /* pomiar się nie udał: reszta bez niego */ }
  alert_('Sprawdzenie arkusza', (res.length ? res.map(r => mark[r[0]] + ' ' + r[1]).join('\n') : '✓ Wszystko w porządku.') +
    (size.length ? '\n\nROZMIAR\n' + size.join('\n') : '') +
    '\n\nWYZWALACZE\n' + wyzwalaczeOpis_(ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()), mailGodz_()).join('\n'));
}

function instalujPodsumowanie() { instalujWyzwalacze(); }

/** Instaluje od nowa wszystkie wyzwalacze z listy WYZWALACZE (Arkusz.gs); menu Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze. */
function instalujWyzwalacze() {
  ScriptApp.getProjectTriggers().filter(t => ['podsumowanie', 'wczytajPlany'].indexOf(t.getHandlerFunction()) >= 0)
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('podsumowanie').timeBased().everyDays(1).atHour(5).create();
  ScriptApp.newTrigger('wczytajPlany').timeBased().everyMinutes(15).create();
  mailWyzwalacz_(mailGodz_());
  komWyzwalacz_();
  kopiaWyzwalacz_();
  linkiWyzwalacz_();
  podgladWyzwalacz_();
  Logger.log('OK:\n' + wyzwalaczeOpis_(ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()), mailGodz_()).join('\n'));
}

/** e: zdarzenie wyzwalacza czasowego (wtedy idzie też alert mailowy); z menu bez argumentu. */
function podsumowanie(e) {
  const localDay = t => Utilities.formatDate(new Date(t), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const plan = tableOf_('Plan'), cw = tableOf_('Ćwiczenia'), log = canonLog_(tableOf_('Log'), cw), ses = tableOf_('Sesje');   // jedno ćwiczenie = jedna nazwa
  try { klSheet_(); } catch (err) { Logger.log('Klienci: ' + err); }   // nagłówki max_rwanie, max_podrzut, start
  const klienci = tableOf_('Klienci'), dys = tableOf_('Dyspozycja');
  const res = computeSummary_(plan, log, ses, klienci, { localDay, today: today_() });
  const bl = computeBlocks_(plan, log, ses, dys, res.rows, { localDay });
  const ov = computeOverview_(plan, log, ses, klienci, dys, res.rows, { today: today_(), localDay, errs: tableOf_('Błędy') });
  writeTable_('Przegląd', PRZ_HEADERS, ov, (sh, n) => {
    if (!n) return;
    const c = PRZ_HEADERS.indexOf('pilnosc') + 1;
    sh.getRange(2, c, n, 1).setBackgrounds(ov.map(r => [r[c - 1] >= 3 ? '#f8c9c4' : r[c - 1] >= 1 ? '#fde2b8' : '#cdebd3']));
    ['do_reakcji', 'uwagi_klienta'].forEach(k => sh.getRange(2, PRZ_HEADERS.indexOf(k) + 1, n, 1).setWrap(true));
  });
  if (e && e.triggerUid) { try { alertRano_(ov); } catch (err) { Logger.log('alert: ' + err); } }
  writeTable_('Bloki', BLOK_HEADERS, keepNotes_(bl, tableOf_('Bloki')));
  writeTable_('Podsumowanie', SUM_HEADERS, res.rows, (sh, n) => {
    const col = SUM_HEADERS.indexOf('status') + 1;
    if (n) sh.getRange(2, col, n, 1).setBackgrounds(res.rows.map(r => [STATUS_BG[r[col - 1]] || '#ffffff']));
  });
  writeTable_('Podsumowanie_cw', SUMX_HEADERS, res.exRows);
  writeTable_('Podsumowanie_OLY', OLY_HEADERS, res.olyRows);
  writeTable_('Podsumowanie_partie', PART_HEADERS, computeParts_(plan, log, ses, cw, { localDay }));
  PropertiesService.getScriptProperties().setProperty('PODSUM_AT', new Date().toISOString());   // panel trenera: „przeliczone o …”
  Logger.log('Podsumowanie: ' + res.rows.length + ' tygodni, ' + res.exRows.length + ' wierszy ćwiczeń.');
}

function tableOf_(name) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const v = sh.getDataRange().getValues(), h = v.shift();
  return v.map(r => { const o = {}; h.forEach((k, i) => o[k] = r[i]); return o; });
}

function writeTable_(name, headers, rows, after) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  sh.clear();
  sh.getRange(1, 1, 1, headers.length).setValues(plainRows_([headers])).setFontWeight('bold');
  textCols_(rows).forEach(c => sh.getRange(2, c + 1, Math.max(rows.length, 1), 1).setNumberFormat('@'));
  if (rows.length) sh.getRange(2, 1, rows.length, headers.length).setValues(plainRows_(rows));
  sh.setFrozenRows(1);
  if (after) after(sh, rows.length);
}

/**
 * Kolumny (indeksy od 0), w których jest tekst „zrobione/plan” („1/4”, „8/10”): Arkusze zamieniłyby go w datę
 * (panel pokazywał wtedy „Sun Jan 04 2026 …”), więc writeTable_ ustawia im format „@” przed zapisem.
 */
function textCols_(rows) {
  const out = [];
  (rows || []).forEach(r => (r || []).forEach((v, i) => {
    if (out.indexOf(i) < 0 && typeof v === 'string' && /^\s*\d+\s*\/\s*\d+\s*$/.test(v)) out.push(i);
  }));
  return out.sort((a, b) => a - b);
}

/** „zrobione/plan” odczytane z arkusza: data (stary zapis bez formatu „@”, do najbliższego przeliczenia) = puste */
const frac_ = v => Object.prototype.toString.call(v) === '[object Date]' || blank_(v) ? '' : String(v);

/* --- obliczenia (czyste funkcje, bez Arkuszy) --- */
const blank_ = v => v === '' || v === null || v === undefined;
const n_ = v => blank_(v) ? NaN : Number(String(v).replace(',', '.'));
const day_ = d => (d instanceof Date) ? new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) : new Date(String(d).slice(0, 10) + 'T00:00:00Z');
const iso_ = d => d.toISOString().slice(0, 10);
const r1_ = v => isFinite(v) ? Math.round(v * 10) / 10 : '';
const r2_ = v => isFinite(v) ? Math.round(v * 100) / 100 : '';
/** „2+1” → 3, „8” → 8, „8/str” → 8, „10 m” → 10 */
function repsOf_(v) {
  const t = String(v === null || v === undefined ? '' : v).trim();
  const c = cxParse_(t);
  return c ? cxSum_(c) : parseInt(t, 10) || 0;
}
/* --- kompleks (28.12): układ serii w Log.uklad („(5+5)”, „(1+1+1)×3” = 3 rundy bez odkładania); Log.powt = suma (tonaż, NL i rekordy bez zmian) --- */
/** „1+1”, „(5+5)”, „(1+1+1)x3” → {p: [1, 1, 1], n: 3}; inaczej null (= lib cxParse) */
function cxParse_(v) {
  const m = /^\(?\s*(\d{1,3}(?:\s*\+\s*\d{1,3})+)\s*\)?(?:\s*[x×*]\s*(\d{1,2}))?$/i.exec(String(v === undefined || v === null ? '' : v).trim());
  if (!m) return null;
  const p = m[1].split('+').map(Number), n = m[2] ? Number(m[2]) : 1;
  return n > 0 && p.some(x => x > 0) ? { p: p, n: n } : null;
}
const cxSum_ = c => c.p.reduce((a, b) => a + b, 0) * c.n;
const cxTxt_ = c => '(' + c.p.join('+') + ')' + (c.n > 1 ? '×' + c.n : '');
/** Czysta: pole układu z aplikacji → „(5+5)”; zła wartość albo '' = '' (czyści), undefined = nie ruszaj */
function cxNorm_(v) { if (v === undefined || v === null) return undefined; const c = cxParse_(v); return c ? cxTxt_(c) : ''; }
/** Czysta: powtórzenia wpisane w panelu → Log.powt: kompleks „5+5” = suma, reszta jak wpisana (do 12 znaków) */
const repsOfLog_ = v => { const c = cxParse_(v); return c ? cxSum_(c) : String(v === undefined || v === null ? '' : v).trim().slice(0, 12); };
/** powtórzenia z planu do pokazania: „1+1” → „(1+1)” (= lib repsTxt) */
const repsTxt_ = v => cxNorm_(v) || String(v === undefined || v === null ? '' : v);
/** powtórzenia serii z Logu do pokazania: „L10/P8”, „(5+5)” (układ zgodny z powt) albo liczba (= lib setReps) */
function setReps_(l) {
  if (sidesOf_(l && l.strony)) return String(l.strony).trim().replace(' ', '/');
  const c = cxParse_(l && l.uklad);
  return c && cxSum_(c) === n_(l.powt) ? cxTxt_(c) : String(!l || l.powt === undefined || l.powt === null ? '' : l.powt);
}
/** Czysta: serie sprzed 28.12 mają samą sumę; gdy równa się planowi („1+1” i 2), układ jest pewny. Inna suma (10) zostaje liczbą: 5+5 i (1+1)×5 to nie to samo. */
function cxFill_(logs, plan) {
  const P = {}; plan.forEach(r => { const c = cxParse_(r.reps); if (c) P[r.week + '|' + r.day + '|' + r.order] = c; });
  logs.forEach(l => { const c = P[Number(l.tydzien) + '|' + String(l.jednostka) + '|' + Number(l.nr_cw)];
    if (c && blank_(l.uklad) && blank_(l.zamiana) && n_(l.powt) === cxSum_(c)) l.uklad = cxTxt_(c); });
}
/* --- strony L/P (1.12): seria „/str” zapisuje lewą i prawą osobno w Log.strony („L10 P8”); Log.powt = słabsza strona (e1RM, rekordy, światła bez zmian) --- */
/** Plan.powt „8/str”, „30 s/str”, „8 na stronę”, „8 każda” (= lib perSide) */
const perSide_ = v => /\/\s*str|na\s+stron|każd/i.test(String(v === undefined || v === null ? '' : v));
const sideNum_ = v => { const t = String(v === undefined || v === null ? '' : v).trim().replace(',', '.'); const n = t === '' ? NaN : Number(t); return isFinite(n) && n >= 0 && n <= 9999 ? n : NaN; };
/** „L10 P8” → {l, p} albo null (= lib sidesOf) */
function sidesOf_(v) {
  const m = /^\s*L\s*([\d.,]+)\s*[·/;,]?\s*P\s*([\d.,]+)\s*$/i.exec(String(v === undefined || v === null ? '' : v));
  if (!m) return null;
  const l = sideNum_(m[1]), p = sideNum_(m[2]);
  return isNaN(l) || isNaN(p) ? null : { l: l, p: p };
}
/** Czysta: pole strony z aplikacji / Claude („L10 P8” albo {l, p}) → „L10 P8”; '' = brak (czyści), undefined = nie ruszaj; zła wartość = '' */
function sidesNorm_(v) {
  if (v === undefined || v === null) return undefined;
  const o = typeof v === 'object' ? { l: sideNum_(v.l), p: sideNum_(v.p) } : sidesOf_(v);
  if (!o || isNaN(o.l) || isNaN(o.p)) return '';
  const f = x => String(x).replace('.', ',');
  return 'L' + f(o.l) + ' P' + f(o.p);
}
/** powtórzenia do tonażu: Log.strony = L + P; plan „/str” bez stron (stare wpisy: liczba na stronę) = 2 × powt; inaczej powt (= lib tonReps).
 *  Seria nieudana (typ FAIL) = 0: ✖ nie wchodzi do tonażu (15.12.2026), tak jak nie wchodzi do e1RM. */
function tonReps_(l, planPowt) {
  if (/FAIL/.test(String(l && l.typ || ''))) return 0;
  const s = sidesOf_(l && l.strony);
  if (s) return s.l + s.p;
  const r = n_(l && l.powt);
  return perSide_(planPowt) ? 2 * r : r;
}
/** ćwiczenie na czas: Plan.powt „30 s”, „45 sek”, „2 min” (jak timeUnit w web/lib.js); wtedy Log.powt to sekundy, nie powtórzenia */
// na czas („30 s”, „2 min”) albo dystans („20 m”, od 1.12) = lib timeUnit: bez tonażu, e1RM i NL, serie liczone
const timed_ = v => /^\s*\d+(?:[.,]\d+)?\s*(sekund|sek|sec|s|min|m)(?![a-ząćęłńóśźż])/i.test(String(v === undefined || v === null ? '' : v));
const unitOf_ = v => { const m = /^\s*\d+(?:[.,]\d+)?\s*(sekund|sek|sec|s|min|m)(?![a-ząćęłńóśźż])/i.exec(String(v === undefined || v === null ? '' : v)); return !m ? '' : /^min/i.test(m[1]) ? 'min' : /^m$/i.test(m[1]) ? 'm' : 's'; };
function groupOf_(g, name) {
  const G = String(g || '').trim().toUpperCase();
  if (GROUPS.indexOf(G) >= 0) return G;
  const n = String(name || '').toLowerCase();
  if (/(ciąg|pull).*(rwan|snatch)|(rwan|snatch).*(ciąg|pull)|high pull/.test(n)) return 'CR';
  if (/(ciąg|pull).*(podrzut|zarzut|clean)|(zarzut|clean).*(ciąg|pull)/.test(n)) return 'CP';
  if (/martwy|rdl|rumuń|romanian|good ?morning|wyciskan|bench|sots|dip/.test(n)) return 'I';
  if (/rwan|snatch/.test(n)) return 'R';
  if (/podrzut|zarzut|jerk|clean|wybicie|(^|[^a-ząćęłńóśźż])bicie|push press/.test(n)) return 'P';
  if (/przysiad|squat/.test(n)) return 'PS';
  return 'I';
}
/** Czysta: kompleks „A + B” z bojem albo ciągiem w środku (28.12.2026) = osobna grupa w Podsumowanie_OLY i w najlepszych bojach Bloków.
 *  „Clean & Jerk” (bez plusa) to cały podrzut, nie kompleks; grupa I albo PS wpisana w planie wygrywa (kompleks pomocniczy, przysiady). */
function cxLift_(g, name) {
  const p = String(name || '').replace(/\([^)]*\)/g, ' ').split(/\s\+\s/).map(x => x.trim()).filter(Boolean), G = String(g || '').trim().toUpperCase();
  const lift = x => ['R', 'P', 'CR', 'CP'].indexOf(x) >= 0;
  return p.length > 1 && G !== 'I' && G !== 'PS' && (lift(G) || p.some(x => lift(groupOf_('', x))));
}
/** Strefa %1RM: ≤60, 61–70, 71–80, 81–90, 91–100, >100. Granica należy do niższej strefy, z zapasem REL_EPS na zaokrąglenie. */
const zoneIx_ = rel => { const L = [0.6, 0.7, 0.8, 0.9, 1]; for (let i = 0; i < L.length; i++) if (rel <= L[i] + REL_EPS) return i; return 5; };
const avg_ = a => a.length ? a.reduce((s2, v) => s2 + v, 0) / a.length : NaN;

function weekOf_(d) {
  const x = day_(d); if (isNaN(x)) return '';
  x.setUTCDate(x.getUTCDate() - (x.getUTCDay() + 6) % 7);
  return iso_(x);
}

/** Dzień w strefie Europe/Warsaw z ISO (Sesje.start). Apps Script: podsumowanie() podaje wersję z Utilities. */
function localDayDefault_(t) {
  try { return new Date(t).toLocaleDateString('sv-SE', { timeZone: 'Europe/Warsaw' }); } catch (e) { return String(t).slice(0, 10); }
}

/** Faktyczna data jednostki: klient|tydzien|jednostka → dzień z Sesje.start (data w Sesjach to data z planu). */
function unitDates_(ses, localDay) {
  const AD = {};
  ses.forEach(s => {
    const t = s.start instanceof Date ? s.start.toISOString() : String(s.start || '');
    if (/^\d{4}-\d{2}-\d{2}T/.test(t)) AD[[String(s.klient).toLowerCase(), s.tydzien, s.jednostka].join('|')] = (localDay || localDayDefault_)(t);
  });
  return AD;
}

/**
 * Ćwiczenia pominięte albo skrócone przez klienta (Log: seria 0, typ SKIP, uwagi = powód).
 * → {klient|tydzien|jednostka|nr: powód}. Pominięte opcjonalne (B) nie obniżają wykonania planu.
 */
function skips_(log) {
  const out = {};
  (log || []).forEach(l => { if (/SKIP/.test(String(l.typ || ''))) out[[String(l.klient).toLowerCase(), l.tydzien, l.jednostka, l.nr_cw].join('|')] = String(l.uwagi || '').trim(); });
  return out;
}
const optB_ = r => String(r && r.prio || '').trim().toUpperCase() === 'B';

/* ---------- taper przed startem (Klienci „start”, stała TAPER) ---------- */
/** Dzień 'RRRR-MM-DD' z tekstu albo komórki-daty; inaczej ''. */
const dayStr_ = v => {
  if (v instanceof Date) return isNaN(v) ? '' : iso_(day_(v));
  const t = String(v === undefined || v === null ? '' : v).trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
};
const daysBetween_ = (a, b) => Math.round((day_(b) - day_(a)) / 864e5);
/** Czysta: klient → data startu dla klientów ze startem w ciągu TAPER_DNI dni od today (start dziś też). */
function taperStarts_(klienci, today) {
  const out = {};
  (klienci || []).forEach(k => {
    const c = String(k.klient_id || '').trim().toLowerCase(), st = dayStr_(k.start);
    if (!c || !st || !today) return;
    const n = daysBetween_(today, st);
    if (n >= 0 && n <= TAPER_DNI) out[c] = st;
  });
  return out;
}
/** Czysta: wiersze Planu grup R i P z procentem i datą → [{grp, rel, day, src: 'plan'}] (bez usuniętych przez klienta). */
function taperPlanItems_(rows) {
  const out = [];
  (rows || []).forEach(r => {
    if (removed_(r)) return;
    const grp = groupOf_(r.grupa, r.cwiczenie), rel = n_(r.procent), day = dayStr_(r.data);
    if ((grp === 'R' || grp === 'P') && rel > 0 && day) out.push({ grp, rel, day, src: 'plan' });
  });
  return out;
}
/**
 * Czysta: serie [{grp, rel, day, src}] → naruszenia taperu przed startem `start` [{day, text}], od najwcześniejszej.
 * Seria w strefie ≥ próg z TAPER bliżej startu niż limit (dni < limit) = 🔴. Dzień startu i później pomijane.
 * Ta sama strefa i dzień z planu i z wykonania liczą się raz (pierwsze wygrywa: podawaj najpierw wykonanie).
 */
function taperCheck_(items, start) {
  const out = [], seen = {};
  if (!dayStr_(start)) return out;
  (items || []).forEach(x => {
    const L = TAPER[x.grp], day = dayStr_(x.day);
    if (!L || !(x.rel > 0) || !day) return;
    const n = daysBetween_(day, start);
    if (n <= 0) return;
    const lim = L.find(z => x.rel >= z[0] - REL_EPS);
    if (!lim || n >= lim[1]) return;
    const pct = Math.round(100 * x.rel), k = x.grp + '|' + pct + '|' + day;
    if (seen[k]) return; seen[k] = 1;
    out.push({ day, text: 'taper: ' + x.grp + ' ' + pct + '% na ' + n + (n === 1 ? ' dzień' : ' dni') + ' przed startem (limit ' + lim[1] + ') · ' +
      (x.src || 'plan') + ' ' + day.slice(8, 10) + '.' + day.slice(5, 7) });
  });
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
/** Czysta: ostrzeżenia taperu dla wierszy planu z pliku (import): ['klient: taper: …'] — tylko klienci ze startem w ciągu TAPER_DNI dni. */
function taperImport_(rows, klienci, today) {
  const st = taperStarts_(klienci, today), by = {}, out = [];
  (rows || []).forEach(r => { const c = String(r.klient || '').trim().toLowerCase(); if (st[c]) (by[c] = by[c] || []).push(r); });
  Object.keys(by).sort().forEach(c => taperCheck_(taperPlanItems_(by[c]), st[c]).forEach(m => out.push(c + ': ' + m.text)));
  return out;
}

function computeSummary_(plan, log, ses, klienci, opts) {
  const P = {}, B = {}, D = {}, M = {}, SD = {}, SK = skips_(log), KM = {}, ST = {};
  const today = (opts && opts.today) || new Date().toISOString().slice(0, 10), wkNow = weekOf_(today);
  (klienci || []).forEach(k => {
    const c = String(k.klient_id).toLowerCase();
    M[c] = String(k.masters || '').trim().toUpperCase() === 'TAK';
    const mr = n_(k.max_rwanie), mp = n_(k.max_podrzut);
    if (mr > 0 && mp > 0) KM[c] = mr + mp;                                  // K-value tylko przy obu maksach
    const st = dayStr_(k.start); if (st) ST[c] = st;
  });
  const TS = taperStarts_(klienci, today), TI = {}, L100 = {};             // taper: serie z Logu; daty zaliczonych ≥ 100% (R, P)
  const g0 = () => ({ R: 0, P: 0, CR: 0, CP: 0, PS: 0, I: 0 });
  const key = (...a) => a.map(String).join('|');
  plan.forEach(r => { P[key(String(r.klient).toLowerCase(), r.tydzien, r.jednostka, r.nr)] = r; });
  // plan bez dat: data jednostki = data wykonania z Sesji (jednostki niezrobione nie wchodzą do tygodnia)
  ses.forEach(s => { if (!blank_(s.data)) SD[key(String(s.klient).toLowerCase(), s.tydzien, s.jednostka)] = s.data; });
  // jednostka zrobiona: tydzień wg faktycznej daty treningu (jednostki bywają przesuwane)
  const AD = unitDates_(ses, opts && opts.localDay);
  const acc = (c, w) => B[c + '|' + w] || (B[c + '|' + w] = { c, w, planW: {}, sess: 0, planned: 0, planTon: 0, donePlanned: 0, work: 0, hard: 0, near: 0,
    ton: 0, nl: 0, intSum: 0, fail: 0, addDrop: 0, e1: {}, rpeDiff: [], feel: [], pain: NaN, srpe: 0, srpeN: 0, ex: {},
    strWork: 0, strFail: 0, olyAny: false, optPlan: 0, optDone: {}, ppN: 0, ppOver: 0, ppLift: false, ppMax: 0, ppName: '',
    o: { nl: g0(), int: g0(), intN: g0(), zones: [0, 0, 0, 0, 0, 0], nl90: 0, nlTry: { R: 0, P: 0 }, kSum: 0, kN: 0, maxKg: { R: 0, P: 0 }, maxName: { R: '', P: '' }, maxRel: { R: 0, P: 0 },
         hiSets: 0, hiMade: 0, loSets: 0, loMiss: 0, cx: { nl: 0, int: 0, intN: 0, nl90: 0, kg: 0, rel: 0, name: '' } } });

  plan.forEach(r => {
    const c = String(r.klient).toLowerCase(), u = key(c, r.tydzien, r.jednostka);
    const w = weekOf_(AD[u] || (blank_(r.data) ? SD[u] : r.data));
    if (!c || !w || offPlan_(r)) return;
    const a = acc(c, w), k = key(c, r.tydzien, r.jednostka, r.nr); a.planW[r.tydzien] = 1;
    if (optB_(r)) a.optPlan++;
    if (!(optB_(r) && k in SK)) a.planned += n_(r.serie) || 0;              // pominięte / skrócone opcjonalne poza wykonaniem
    const pk = n_(r.kg), pr = timed_(r.powt) || warmEx_(r) ? 0 : repsOf_(r.powt);   // na czas i sekcja Rozgrzewka: bez tonażu
    if (pk > 0 && pr > 0) a.planTon += (n_(r.serie) || 0) * pr * pk;
  });

  const exOf = (a, name) => a.ex[name] || (a.ex[name] = { sets: 0, ton: 0, e1: 0, nl: 0, intSum: 0, rpe: [], fail: 0, v80: [], notes: [], skip: [] });
  // komentarze klienta do ćwiczenia (Log „uwagi”) i pominięcia, także bez wykonanej serii
  log.forEach(l => {
    const c = String(l.klient).toLowerCase(), note = String(l.uwagi || '').trim(), skip = /SKIP/.test(String(l.typ || ''));
    if (!c || (!note && !skip)) return;
    const w = weekOf_(AD[key(c, l.tydzien, l.jednostka)] || l.data); if (!w) return;
    const x = exOf(acc(c, w), String(l.cwiczenie));
    if (skip) x.skip.push(note || 'bez powodu'); else if (x.notes.indexOf(note) < 0) x.notes.push(note);
  });

  log.forEach(l => {
    if (String(l.wykonane).toUpperCase() !== 'TAK') return;
    const c = String(l.klient).toLowerCase(), s = String(l.seria), w = weekOf_(AD[key(c, l.tydzien, l.jednostka)] || l.data);
    if (!c || !w || /^R/i.test(s)) return;                                   // rozgrzewka poza objętością
    const pk = key(c, l.tydzien, l.jednostka, l.nr_cw), pr = P[pk] || {};
    const a = acc(c, w), name = String(l.cwiczenie);
    if (warmEx_(pr)) {                                                       // sekcja Rozgrzewka: tylko wykonanie planu
      if (optB_(pr) && !offPlan_(pr)) a.optDone[pk] = 1;
      if (!offPlan_(pr) && !(optB_(pr) && pk in SK) && /^\d+$/.test(s) && +s <= (n_(pr.serie) || 0)) a.donePlanned++;
      return;
    }
    const x = exOf(a, name);
    if (optB_(pr) && !offPlan_(pr)) a.optDone[pk] = 1;
    const typ = String(l.typ || ''), fail = /FAIL/.test(typ), drop = /DROP/.test(typ) || /^D/i.test(s);
    // ćwiczenie na czas: seria się liczy (wykonanie, twarde), ale sekundy nie wchodzą do tonażu, NL ani e1RM
    const kg = n_(l.kg), reps = timed_(pr.powt) ? 0 : n_(l.powt), rpe = n_(l.rpe);
    a.work++; x.sets++;
    if (offPlan_(pr) || (optB_(pr) && pk in SK)) { /* własny trening, skrócone opcjonalne: objętość tak, wykonanie planu nie */ }
    else if (/^\d+$/.test(s) && +s <= (n_(pr.serie) || 0)) a.donePlanned++; else a.addDrop++;
    if (fail) { a.fail++; x.fail++; }
    const grp = groupOf_(pr.grupa, name), lift = grp === 'R' || grp === 'P', o = a.o;
    if (!lift) { a.strWork++; if (fail) a.strFail++; }
    if (fail || drop || rpe >= 7) a.hard++;
    if (fail || rpe >= 9) a.near++;                                          // blisko upadku: 🔴 Ciężko / Walka albo ✖
    if (kg > 0 && reps > 0) { const t = kg * tonReps_(l, pr.powt); a.ton += t; x.ton += t; }   // strony L/P: L + P
    const pct = n_(pr.procent), pkg = n_(pr.kg);
    const rel = pct > 0 && pkg > 0 && kg > 0 ? kg / (pkg / pct) : NaN;       // %1RM rzeczywisty z 1RM zakodowanego w planie
    if (rel > 0 && reps > 0 && !fail) { a.nl += reps; a.intSum += reps * rel; x.nl += reps; x.intSum += reps * rel; }
    // ciężarowcy: NL (zaliczone), strefy, skuteczność, VBT
    const cx = cxLift_(pr.grupa, name), X = o.cx;                            // kompleks bojów: osobne kolumny
    if (lift || cx || grp === 'CR' || grp === 'CP') a.olyAny = true;
    if (!fail && reps > 0) {
      if (cx) X.nl += reps; else o.nl[grp] += reps;
      if (rel > 0) {
        if (cx) { X.int += reps * rel; X.intN += reps; if (rel >= 0.9 - REL_EPS) X.nl90 += reps; }
        else { o.int[grp] += reps * rel; o.intN[grp] += reps; }
        if (!cx && grp !== 'I') { o.zones[zoneIx_(rel)] += reps; if (rel >= 0.9 - REL_EPS) o.nl90 += reps; }
        if (K_GROUPS.indexOf(grp) >= 0 && kg > 0 && rel >= K_REL_MIN - REL_EPS) { o.kSum += kg * reps; o.kN += reps; }
      }
    }
    // NL prób (R, P): zaliczone + spalone; spalona bez wpisanych powtórzeń liczy się powtórzeniami z planu
    if (lift && !cx) o.nlTry[grp] += reps > 0 ? reps : fail ? repsOf_(pr.powt) : 0;
    // ciężar ponad plan: serie robocze (bez rozgrzewki i drop setów), liczbowe kg w planie, bez zamiany ćwiczenia
    if (/^\d+$/.test(s) && +s > 0 && !drop && !offPlan_(pr) && blank_(l.zamiana) && /^\s*\d+(?:[.,]\d+)?\s*$/.test(String(pr.kg === undefined || pr.kg === null ? '' : pr.kg)) && pkg > 0 && kg > 0) {
      a.ppN++;
      if (kg > pkg + PONAD_PLAN_KG) {
        a.ppOver++; if (lift) a.ppLift = true;
        if (kg - pkg > a.ppMax) { a.ppMax = kg - pkg; a.ppName = name; }
      }
    }
    if (lift && rel > 0 && !drop) {                                          // taper: serie robocze rwania i podrzutu
      const dd = dayStr_(AD[key(c, l.tydzien, l.jednostka)] || l.data);
      if (TS[c]) (TI[c] = TI[c] || []).push({ grp, rel, day: dd, src: 'wykonane' });
      if (!fail && rel >= 1 - REL_EPS && dd) ((L100[c] = L100[c] || { R: [], P: [] })[grp]).push(dd);
    }
    if (lift && rel > 0) {
      if (rel >= 0.85 - REL_EPS) { o.hiSets++; if (!fail) o.hiMade++; } else { o.loSets++; if (fail) o.loMiss++; }
    }
    if (cx && !fail && kg > X.kg) { X.kg = kg; X.rel = rel > 0 ? rel : 0; X.name = name; }
    if (lift && !cx && !fail && kg > 0) {
      if (kg > o.maxKg[grp]) { o.maxKg[grp] = kg; o.maxName[grp] = name; }
      if (rel > o.maxRel[grp]) o.maxRel[grp] = rel;
    }
    const vb = n_(l.vbt_ms);
    if (!fail && vb > 0 && rel >= 0.8 - REL_EPS && rel <= 0.9 + REL_EPS) x.v80.push(vb);
    if (rpe >= 5) x.rpe.push(rpe);
    if (!fail && !lift && rpe >= 5 && kg > 0 && reps > 0) {                  // e1RM tylko poza rwaniem i podrzutem
      const e = e1rm_(kg, reps, rpe);
      x.e1 = Math.max(x.e1, e);
      if (String(pr.prio) === 'A') a.e1[name] = Math.max(a.e1[name] || 0, e);
    }
    const rmax = n_(pr.rpe_max);
    if (rpe >= 5 && rmax > 0) a.rpeDiff.push(rpe - rmax);
  });

  ses.forEach(s => {
    const c = String(s.klient).toLowerCase(), sd = AD[key(c, s.tydzien, s.jednostka)] || s.data, w = weekOf_(sd);
    if (!c || !w) return;
    const a = acc(c, w); a.sess++;
    const f = n_(s.samopoczucie); if (f > 0) a.feel.push(f);
    const pm = !blank_(s.bol_max) ? n_(s.bol_max) : Math.max(n_(s.bol_kolano) || -1, n_(s.bol_bark) || -1);
    if (pm >= 0) a.pain = isNaN(a.pain) ? pm : Math.max(a.pain, pm);
    const rs = n_(s.rpe_sesji), mn = n_(s.czas_min);
    if (rs >= 0 && mn > 0) {
      const d = iso_(day_(sd)), load = rs * mn;
      a.srpe += load; a.srpeN++;
      (D[c] || (D[c] = {}))[d] = ((D[c] || {})[d] || 0) + load;
    }
  });

  const rows = [], exRows = [], olyRows = [];
  const byClient = {};
  Object.values(B).forEach(a => (byClient[a.c] || (byClient[a.c] = [])).push(a));
  // klienci ze startem w ciągu TAPER_DNI dni, ale bez żadnego tygodnia w danych, też dostają wiersz taperu
  Object.keys(TS).forEach(c => { if (!byClient[c]) byClient[c] = []; });
  Object.keys(byClient).sort().forEach(c => {
    const weeks = byClient[c].filter(a => a.work || a.sess).sort((x, y) => x.w.localeCompare(y.w));
    // taper: najpierw wykonanie, potem plan (ten sam dzień i strefa raz); wynik w wierszu bieżącego tygodnia
    const taper = TS[c] ? taperCheck_((TI[c] || []).concat(taperPlanItems_(plan.filter(r => String(r.klient).toLowerCase() === c))), TS[c]).map(m => '🔴 ' + m.text) : [];
    const last100 = (g, w) => { const e = iso_(new Date(day_(w).getTime() + 6 * 864e5)); return ((L100[c] || {})[g] || []).filter(d => d <= e).sort().pop() || ''; };
    const olyTail = (w, o) => {
      const now = w === wkNow, dLeft = now && ST[c] ? daysBetween_(today, ST[c]) : NaN;
      return [o ? o.nlTry.R || '' : '', o ? o.nlTry.P || '' : '',
        o && o.kN && KM[c] ? r1_(100 * (o.kSum / o.kN) / KM[c]) : '',
        dLeft >= 0 ? dLeft : '', last100('R', w), last100('P', w)].concat(!o || !o.cx.nl ? ['', '', '', ''] : [o.cx.nl,
        o.cx.intN ? r1_(100 * o.cx.int / o.cx.intN) : '', o.cx.nl90 || '',
        o.cx.kg ? o.cx.kg + ' kg' + (o.cx.rel ? ' · ' + Math.round(100 * o.cx.rel) + '%' : '') + ' (' + o.cx.name + ')' : '']);
    };
    let nowRow = false;
    weeks.forEach((a, i) => {
      // monotonia z 7 dni tygodnia (dni bez treningu = 0)
      const dl = D[c] || {}, daily = [];
      for (let k = 0; k < 7; k++) { const d = day_(a.w); d.setUTCDate(d.getUTCDate() + k); daily.push(dl[iso_(d)] || 0); }
      const mean = daily.reduce((s, v) => s + v, 0) / 7;
      const sd = Math.sqrt(daily.reduce((s, v) => s + (v - mean) * (v - mean), 0) / 7);
      const mono = a.srpeN >= 2 && sd > 0 ? mean / sd : NaN;
      // ACWR uncoupled: ten tydzień ÷ średnia z maks. 4 poprzednich tygodni kalendarzowych (brak treningu = 0)
      const prevW = [];
      for (let k = 1; k <= 4; k++) { const d = day_(a.w); d.setUTCDate(d.getUTCDate() - 7 * k); const p = byClient[c].find(z => z.w === iso_(d)); prevW.push(p ? { v: p.srpe, light: !!p.planLight } : { v: 0, light: false }); }
      const firstW = weeks.find(z => z.srpeN > 0);
      const histW = firstW ? Math.round((day_(a.w) - day_(firstW.w)) / 6048e5) : 0;
      // tygodnie lżejsze z planu (deload) poza średnią: inaczej tydzień po deloadzie zawsze wychodzi „skokiem”
      const base = prevW.slice(0, Math.min(4, histW)).filter(p => !p.light);
      const chronic = base.length ? base.reduce((s2, p) => s2 + p.v, 0) / base.length : 0;
      const acwr = a.srpeN && histW >= 3 && chronic > 0 ? a.srpe / chronic : NaN;
      // tydzień lżejszy z planu (deload): planowany tonaż ≥ 25% niższy niż średnia 3 poprzednich
      const pPrev = weeks.slice(Math.max(0, i - 3), i).map(z => z.planTon).filter(v => v > 0);
      const planLight = pPrev.length > 0 && a.planTon > 0 && a.planTon <= 0.75 * pPrev.reduce((s2, v) => s2 + v, 0) / pPrev.length;
      a.planLight = planLight;
      // e1RM: bieżący tydzień vs średnia z 2 poprzednich (te same ćwiczenia główne)
      const chg = (back) => {
        const prev = weeks.slice(Math.max(0, i - back), i), d = [];
        Object.keys(a.e1).forEach(k => {
          const pv = prev.map(p => p.e1[k]).filter(v => v > 0);
          if (pv.length) d.push(a.e1[k] / (pv.reduce((s, v) => s + v, 0) / pv.length) - 1);
        });
        return d.length ? 100 * d.reduce((s, v) => s + v, 0) / d.length : NaN;
      };
      const e1chg = chg(2), e1flat3 = i >= 3 ? chg(3) : NaN;
      a.e1chg = e1chg;
      const prevE1 = i > 0 ? weeks[i - 1].e1chg : NaN;
      const rpeVs = a.rpeDiff.length ? a.rpeDiff.reduce((s, v) => s + v, 0) / a.rpeDiff.length : NaN;
      const failPct = a.strWork ? 100 * a.strFail / a.strWork : NaN;
      const T = M[c] ? { aO: 1.2, mO: 7, mR: 15 } : { aO: 1.3, mO: 10, mR: 20 };
      const o = a.o, prev3 = weeks.slice(Math.max(0, i - 3), i);
      const missPct = o.loSets ? 100 * o.loMiss / o.loSets : NaN;
      const vd = [];
      Object.keys(a.ex).forEach(k => {
        const cur = avg_(a.ex[k].v80), pv = prev3.map(p => p.ex[k] ? avg_(p.ex[k].v80) : NaN).filter(v => v > 0);
        if (cur > 0 && pv.length) vd.push(cur - avg_(pv));
      });
      const vbtChg = avg_(vd);
      const n90 = x => x.nl90 + x.cx.nl90, nl90prev = avg_(prev3.map(p => n90(p.o)));   // sygnał razem z kompleksami
      const nl90jump = nl90prev > 0 && n90(o) > 1.5 * nl90prev && n90(o) - nl90prev >= 4;
      const OS = [];
      const lowFeel = a.feel.filter(f => f <= 2).length;
      const feelAvg = a.feel.length ? a.feel.reduce((s, v) => s + v, 0) / a.feel.length : NaN;
      const R = [], O = [], L = [];
      if (acwr > T.aO) O.push('skok obciążenia (ACWR ' + String(r2_(acwr)).replace('.', ',') + ')'); else if (acwr < 0.8) L.push('ACWR < 0,8');
      if (a.olyAny) {
        if (missPct > T.mR) OS.push('R', 'spalone < 85%: ' + r1_(missPct) + '%');
        else if (missPct > T.mO) OS.push('O', 'spalone < 85%: ' + r1_(missPct) + '%');
        if (vbtChg <= -0.05) OS.push('O', 'VBT 80–90% ' + r2_(vbtChg) + ' m/s');
        if (nl90jump) OS.push('O', 'NL > 90% +' + Math.round(100 * (n90(o) / nl90prev - 1)) + '%');
        for (let k = 0; k < OS.length; k += 2) (OS[k] === 'R' ? R : O).push(OS[k + 1]);
      }
      const ppPct = a.ppN ? 100 * a.ppOver / a.ppN : NaN;
      if (a.ppOver && (a.ppLift || ppPct >= PONAD_PLAN_PCT)) O.push('ciężar ponad plan: ' + a.ppOver + ' z ' + a.ppN + ' serii' + (a.ppLift ? ' (także boje)' : ''));
      if (e1chg <= -8) R.push('e1RM −8% lub więcej');
      else if (e1chg <= -5 && prevE1 <= -5) R.push('e1RM −5% drugi tydzień');
      else if (e1chg <= -5) O.push('e1RM −5% lub więcej');
      if (failPct > 10) R.push('FAIL > 10%'); else if (failPct >= 5) O.push('FAIL 5–10%');
      if (lowFeel >= 2) R.push('samopoczucie ≤ 2 (2×)'); else if (lowFeel === 1) O.push('samopoczucie ≤ 2');
      if (a.pain > 3) R.push('ból > 3/10');
      if (mono > 2) R.push('monotonia > 2'); else if (mono > 1.5) O.push('monotonia > 1,5');
      if (rpeVs >= 1) O.push('RPE ≥ +1 ponad plan'); else if (rpeVs <= -1.5) L.push('RPE ≤ −1,5 poniżej planu');
      if (Math.abs(e1flat3) < 1) L.push('e1RM płaski 3 tyg.');
      if (a.work && a.fail === 0 && feelAvg >= 4.8) L.push('0 FAIL, samopoczucie 5');
      if (planLight) L.length = 0;                                             // deload z planu ≠ „za lekko”
      const enough = a.work > 0 && (i > 0 || a.srpeN > 0);
      const status = !enough ? '– za mało danych'
        : (R.length >= 2 || (R.length && O.length)) ? '🔴 za dużo'
        : (R.length || O.length) ? '🟠 uwaga'
        : L.length >= 2 ? '🔵 za lekko' : '🟢 OK';
      rows.push([c, a.w, Object.keys(a.planW).join(','), a.sess, a.planned ? Math.round(100 * a.donePlanned / a.planned) : '',
        a.work, a.hard, Math.round(a.ton), a.nl || '', a.nl ? r1_(100 * a.intSum / a.nl) : '', r1_(failPct), a.addDrop,
        a.srpeN ? Math.round(a.srpe) : '', r2_(acwr), r2_(mono), isFinite(mono) ? Math.round(a.srpe * mono) : '', r1_(e1chg), r2_(rpeVs),
        r1_(feelAvg), a.feel.length ? Math.min(...a.feel) : '', isNaN(a.pain) ? '' : a.pain, status,
        (planLight ? ['tydzień lżejszy z planu'] : []).concat(R, O, L).join('; '),
        a.optPlan ? Object.keys(a.optDone).length + '/' + a.optPlan : '', a.work ? a.near : '',
        a.ppN ? r1_(ppPct) : '', a.ppOver ? '+' + String(Math.round(a.ppMax * 100) / 100).replace('.', ',') + ' kg (' + a.ppName + ')' : '']);
      if (a.olyAny) {
        const nlAll = GROUPS.reduce((s2, g) => s2 + o.nl[g], 0) + o.cx.nl, spec = nlAll - o.nl.I, zAll = o.zones.reduce((s2, v) => s2 + v, 0);
        const mx = g => o.maxKg[g] ? o.maxKg[g] + ' kg' + (o.maxRel[g] ? ' · ' + Math.round(100 * o.maxRel[g]) + '%' : '') + ' (' + o.maxName[g] + ')' : '';
        const sig = a.w === wkNow ? taper.slice() : []; for (let k = 0; k < OS.length; k += 2) sig.push(OS[k + 1]);
        if (a.w === wkNow) nowRow = true;
        olyRows.push([c, a.w, M[c] ? 'TAK' : ''].concat(GROUPS.map(g => o.nl[g] || ''), [nlAll, nlAll ? Math.round(100 * spec / nlAll) : ''],
          ['R', 'P', 'CR', 'CP', 'PS'].map(g => o.intN[g] ? r1_(100 * o.int[g] / o.intN[g]) : ''),
          o.zones.map(z => z || ''), [zAll ? Math.round(100 * (o.zones[3] + o.zones[4] + o.zones[5]) / zAll) : '', o.nl90 || '',
          mx('R'), mx('P'), o.hiSets ? Math.round(100 * o.hiMade / o.hiSets) : '', isFinite(missPct) ? r1_(missPct) : '',
          isFinite(vbtChg) ? r2_(vbtChg) : '', sig.join('; ')], olyTail(a.w, o)));
      }
      Object.keys(a.ex).sort().forEach(k => {
        const x = a.ex[k];
        const why = {}; x.skip.forEach(t => { why[t] = (why[t] || 0) + 1; });
        exRows.push([c, a.w, k, x.sets, Math.round(x.ton), x.e1 ? r1_(x.e1) : '', x.nl || '', x.nl ? r1_(100 * x.intSum / x.nl) : '',
          x.rpe.length ? r1_(x.rpe.reduce((s, v) => s + v, 0) / x.rpe.length) : '', x.fail || '', x.notes.join(' | '),
          x.skip.length ? x.skip.length + '× ' + Object.keys(why).map(t => why[t] > 1 ? t + ' (' + why[t] + ')' : t).join(', ') : '']);
      });
    });
    // start w ciągu TAPER_DNI dni, a w tym tygodniu jeszcze nic z bojów: osobny wiersz bieżącego tygodnia z taperem
    if (TS[c] && !nowRow) {
      const row = OLY_HEADERS.map(() => '');
      row[0] = c; row[1] = wkNow; row[2] = M[c] ? 'TAK' : ''; row[OLY_HEADERS.indexOf('sygnaly')] = taper.join('; ');
      olyTail(wkNow, null).forEach((v, k) => { row[OLY_HEADERS.indexOf('NL_prob_R') + k] = v; });
      olyRows.push(row);
    }
  });
  return { rows, exRows, olyRows };
}

/* ================== BLOKI (klient × blok, historia współpracy) ==================
 * Blok = kolumna Plan „blok” (pusta = „(bez bloku)”). Liczone z całej historii przy każdym podsumowaniu.
 * Kolumna „wnioski” należy do trenera: keepNotes_ przenosi ją między przeliczeniami (klucz klient|blok).
 */
const BLOK_HEADERS = ['klient', 'blok', 'od', 'do', 'tygodnie', 'jednostki', 'wykonanie_%', 'tonaz_kg', 'e1RM_zm',
  'najlepsze_boje', 'sRPE_sr', 'samopocz_sr', 'dyspozycja', 'bol_max', 'statusy', 'wnioski', 'dla_klienta'];
/** Kolumny Bloków wpisywane przez trenera: „wnioski” (tylko trener), „dla_klienta” (pokazuje raport po bloku w aplikacji). */
const BLOK_NOTES = ['wnioski', 'dla_klienta'];
const NO_BLOCK = '(bez bloku)';

function computeBlocks_(plan, log, ses, dys, sumRows, opts) {
  const key = (...a) => a.map(String).join('|');
  const AD = unitDates_(ses, opts && opts.localDay);
  const U = {}, P = {}, X = {}, OWN = {}, SK = skips_(log);
  const blockOf = r => String(r.blok === undefined || r.blok === null ? '' : r.blok).trim() || NO_BLOCK;
  plan.forEach(r => {
    const c = String(r.klient).toLowerCase(); if (!c || led_(r)) return;   // trening prowadzony: poza Blokami (także tonaż bloku)
    const u = key(c, r.tydzien, r.jednostka), b = blockOf(r);
    P[key(c, r.tydzien, r.jednostka, r.nr)] = r;
    const x = X[c + '|' + b] || (X[c + '|' + b] = { c, b, units: {}, weeks: [], planned: 0, donePlanned: 0, ton: 0,
      e1: {}, best: { R: [0, ''], P: [0, ''], K: [0, ''] }, rpe: [], feel: [], pain: NaN, dates: [] });
    U[u] = x;
    if (own_(r)) { OWN[u] = 1; return; }                                    // własny: objętość tak, jednostki i wykonanie nie
    if (offPlan_(r)) return;                                                // dodane / usunięte przez klienta: poza planem trenera
    if (!(optB_(r) && key(c, r.tydzien, r.jednostka, r.nr) in SK)) x.planned += n_(r.serie) || 0;
    if (!x.units[u]) { x.units[u] = 0; x.weeks.push(n_(r.tydzien)); const pd = blank_(r.data) ? NaN : day_(r.data), d = AD[u] || (isNaN(pd) ? '' : iso_(pd)); if (d) x.dates.push(d); }
  });
  log.forEach(l => {
    if (String(l.wykonane).toUpperCase() !== 'TAK') return;
    const c = String(l.klient).toLowerCase(), s = String(l.seria), x = U[key(c, l.tydzien, l.jednostka)];
    if (!x || /^R/i.test(s)) return;
    const pr = P[key(c, l.tydzien, l.jednostka, l.nr_cw)] || {};
    const fail = /FAIL/.test(String(l.typ || '')), kg = n_(l.kg), reps = timed_(pr.powt) ? 0 : n_(l.powt), rpe = n_(l.rpe);
    if (!offPlan_(pr) && !(optB_(pr) && key(c, l.tydzien, l.jednostka, l.nr_cw) in SK) && /^\d+$/.test(s) && +s <= (n_(pr.serie) || 0)) x.donePlanned++;
    if (warmEx_(pr)) return;                                                 // sekcja Rozgrzewka: bez tonażu i e1RM
    if (kg > 0 && reps > 0) x.ton += kg * tonReps_(l, pr.powt);
    const name = String(l.cwiczenie), grp = groupOf_(pr.grupa, name);
    const bg = cxLift_(pr.grupa, name) ? 'K' : grp;                          // K = kompleks bojów, osobno od R i P
    if (x.best[bg] && !fail && kg > x.best[bg][0]) x.best[bg] = [kg, name];
    if (grp !== 'R' && grp !== 'P' && String(pr.prio) === 'A' && !fail && rpe >= 5 && kg > 0 && reps > 0) {
      const e = e1rm_(kg, reps, rpe), w = n_(l.tydzien), m = x.e1[name] || (x.e1[name] = {});
      m[w] = Math.max(m[w] || 0, e);
    }
  });
  ses.forEach(s => {
    const x = U[key(String(s.klient).toLowerCase(), s.tydzien, s.jednostka)]; if (!x) return;
    if (!OWN[key(String(s.klient).toLowerCase(), s.tydzien, s.jednostka)]) x.units[key(String(s.klient).toLowerCase(), s.tydzien, s.jednostka)] = 1;
    const r = n_(s.rpe_sesji), f = n_(s.samopoczucie);
    if (r >= 0) x.rpe.push(r);
    if (f > 0) x.feel.push(f);
    const pm = !blank_(s.bol_max) ? n_(s.bol_max) : Math.max(n_(s.bol_kolano) || -1, n_(s.bol_bark) || -1);
    if (pm >= 0) x.pain = isNaN(x.pain) ? pm : Math.max(x.pain, pm);
  });
  const SI = SUM_HEADERS.indexOf('status');
  const pl = v => String(r1_(v)).replace('.', ',');
  return Object.values(X).map(x => {
    const d = x.dates.slice().sort(), od = d[0] || '', dd = d[d.length - 1] || '';
    const wk = x.weeks.filter(w => w > 0), units = Object.values(x.units);
    const e1 = Object.keys(x.e1).sort().map(n => {
      const ws = Object.keys(x.e1[n]).map(Number).sort((a, b) => a - b);
      if (ws.length < 2) return '';
      const a = x.e1[n][ws[0]], b = x.e1[n][ws[ws.length - 1]];
      return n + ' ' + Math.round(a) + '→' + Math.round(b) + ' (' + (b >= a ? '+' : '') + pl(100 * (b / a - 1)) + '%)';
    }).filter(Boolean).join('; ');
    const best = ['R', 'P', 'K'].filter(g => x.best[g][0]).map(g => (g === 'K' ? 'kompleks' : g) + ' ' + x.best[g][0] + ' kg (' + x.best[g][1] + ')').join('; ');
    const inRange = t => od && dd && t >= od && t <= dd;
    const verd = {};
    (dys || []).forEach(r => {
      const t = r.data instanceof Date ? iso_(day_(r.data)) : String(r.data || '').slice(0, 10);
      if (String(r.klient).toLowerCase() === x.c && inRange(t) && r.werdykt) verd[r.werdykt] = (verd[r.werdykt] || 0) + 1;
    });
    const st = { '🔴': 0, '🟠': 0 };
    (sumRows || []).forEach(r => {
      if (r[0] !== x.c || !od || r[1] < weekOf_(od) || r[1] > weekOf_(dd)) return;
      const s = String(r[SI] || '');
      if (s.indexOf('🔴') === 0) st['🔴']++; else if (s.indexOf('🟠') === 0) st['🟠']++;
    });
    return [x.c, x.b, od, dd, wk.length ? Math.min(...wk) + '–' + Math.max(...wk) : '',
      units.filter(Boolean).length + '/' + units.length, x.planned ? Math.round(100 * x.donePlanned / x.planned) : '',
      Math.round(x.ton), e1, best, x.rpe.length ? r1_(avg_(x.rpe)) : '', x.feel.length ? r1_(avg_(x.feel)) : '',
      Object.keys(verd).map(k => k + ' ' + verd[k]).join(', '), isNaN(x.pain) ? '' : x.pain,
      st['🔴'] || st['🟠'] ? '🔴 ' + st['🔴'] + ', 🟠 ' + st['🟠'] : '', '', ''];
  }).sort((a, b) => a[0].localeCompare(b[0]) || String(a[2]).localeCompare(String(b[2])));
}

/** Przenosi notatki trenera („wnioski”, „dla_klienta”) do nowych wierszy; blok, który zniknął z planu, zostaje z notatkami. */
function keepNotes_(rows, old) {
  const seen = {}, prev = {};
  (old || []).forEach(r => { if (BLOK_NOTES.some(h => String(r[h] || '').trim())) prev[String(r.klient) + '|' + String(r.blok)] = r; });
  const out = rows.map(r => { const k = r[0] + '|' + r[1]; seen[k] = 1; const c = r.slice();
    if (prev[k]) BLOK_NOTES.forEach(h => { c[BLOK_HEADERS.indexOf(h)] = prev[k][h] === undefined ? '' : prev[k][h]; }); return c; });
  Object.keys(prev).filter(k => !seen[k]).forEach(k => out.push(BLOK_HEADERS.map(h => prev[k][h] === undefined ? '' : prev[k][h])));
  return out;
}

/* ================== ĆWICZENIA (baza: instruktaż, partie, zamienniki, grupa) ==================
 * Zakładka „Ćwiczenia”: jeden wiersz na ćwiczenie. Start: menu Trening → Wczytaj bazę ćwiczeń (CW_BAZA w Cwiczenia.gs).
 * instruktaz = link (film / opis) pod przyciskiem „Jak wykonać”; partia = partie mięśniowe („;”) do liczenia serii twardych;
 * aliasy („;”) = inne nazwy tego samego ćwiczenia używane w planach; zamienniki („;”) i grupa (R/P/CR/CP/PS/I) działają,
 * gdy plan ich nie podaje. Plan ma zawsze pierwszeństwo.
 * Dopasowanie nazwy z planu (exFind_): 1) dokładna nazwa lub alias, 2) nazwa podstawowa (bez nawiasów, „– TEST”,
 * „z pauzą…”, „, tempo …”), 3) te same słowa w innej kolejności i skróty (DB, SL, RDL…). Kompleks „A + B” bez własnego wiersza
 * dostaje instruktaż każdej rozpoznanej części. Wiersz z samą nazwą (bez danych) nie bierze udziału w dopasowaniu. „… 1¼” szuka najpierw wariantu „1-1/4 …”, potem ćwiczenia bez dopisku.
 */
const CW_HEADERS = ['cwiczenie', 'aliasy', 'instruktaz', 'partia', 'zamienniki', 'grupa', 'glowna', 'latwiej', 'skok'];
const CW_SKOKI = [0.25, 0.5, 1, 1.25, 2.5, 5];   // Ćwiczenia „skok” (22.12.2026): domyślny skok ciężaru w kg (= lib STEPS), puste = 2,5
const cwSkok_ = v => { const x = blank_(v) ? NaN : n_(v); return CW_SKOKI.indexOf(x) >= 0 ? x : ''; };
const PART_HEADERS = ['klient', 'tydzien_od', 'partia', 'serie', 'serie_twarde', 'tonaz_kg', 'blisko_upadku'];
const EX_ABBR = { db: 'dumbbell', kb: 'kettlebell', bb: 'barbell', sl: 'single leg', rdl: 'romanian deadlift', ohs: 'overhead squat' };
const EX_STOP = ['and', 'from', 'the', 'a', 'on', 'with', 'to'];
const exStr_ = v => String(v === undefined || v === null ? '' : v);
const exKey_ = v => exStr_(v).trim().replace(/\s+/g, ' ').toLowerCase();
/** nazwa podstawowa: bez nawiasów i dopisków z planu */
const exBase_ = v => exKey_(exStr_(v).replace(/\(.*?\)/g, ' ').replace(/\s[–-]\s*test\b.*$/i, '').replace(/\sz pauzą.*$/i, '').replace(/\s*,?\s*tempo\s.*$/i, '').replace(/1\s?¼/g, ' 1-1/4 '));
/** słowa nazwy podstawowej: skróty rozwinięte, liczba pojedyncza, kolejność bez znaczenia; w połączeniu „A + B” / „A & B” tylko w obrębie części
 *  („Clean + Power Jerk” to nie „Power Clean & Jerk”) */
function exTok_(v) {
  return exBase_(v).split(/\s(?:\+|&|and)\s/).map(exTokPart_).filter(Boolean).join(' + ');
}
function exTokPart_(v) {
  return v.replace(/(push|pull|chin|sit|step)-?up/g, '$1 up').replace(/[^a-z0-9ąćęłńóśźż ]/g, ' ').split(' ')
    .map(w => EX_ABBR[w] || w).join(' ').split(' ').filter(w => w && EX_STOP.indexOf(w) < 0)
    .map(w => w.replace(/ies$/, 'y').replace(/s$/, '')).sort().join(' ');
}

/** Czysta funkcja: wiersze zakładki Ćwiczenia → indeks {k: dokładne nazwy i aliasy, b: nazwy podstawowe, t: słowa}. Link tylko http(s). */
function exIndex_(rows) {
  const ix = { k: {}, b: {}, t: {} };
  (rows || []).forEach(r => {
    const name = exStr_(r.cwiczenie).trim().replace(/\s+/g, ' '); if (!name || cwEmpty_(r) || exStr_(r.glowna).trim()) return;
    const url = exStr_(r.instruktaz).trim(), g = exStr_(r.grupa).trim().toUpperCase();
    const e = { name: name, info: /^https?:\/\/\S+$/i.test(url) ? url : '',
      parts: exStr_(r.partia).split(/[;,]/).map(s => s.trim().toLowerCase()).filter(Boolean),
      swaps: exStr_(r.zamienniki).split(';').map(s => s.trim()).filter(Boolean), group: GROUPS.indexOf(g) >= 0 ? g : '' };
    if (latwiej_(r.latwiej)) e.easy = latwiej_(r.latwiej);                  // łatwiejsza wersja (30.11): tylko gdy wpisana
    if (cwSkok_(r.skok)) e.step = cwSkok_(r.skok);                           // domyślny skok ciężaru (22.12): tylko gdy wpisany
    [name].concat(exStr_(r.aliasy).split(';')).forEach(n => {
      const k = exKey_(n), b = exBase_(n), t = exTok_(n); if (!k) return;
      ix.k[k] = e; if (b && !ix.b[b]) ix.b[b] = e; if (t && !ix.t[t]) ix.t[t] = e;
    });
  });
  (rows || []).forEach(r => {                                                // wiersze z „glowna”: nazwa wskazuje ćwiczenie główne
    const g = exStr_(r.glowna).trim(), n = exStr_(r.cwiczenie).trim(); if (!g || !n) return;
    const e = exFind_(ix, g); if (!e) return;
    const k = exKey_(n), b = exBase_(n), t = exTok_(n);
    if (!ix.k[k]) ix.k[k] = e; if (b && !ix.b[b]) ix.b[b] = e; if (t && !ix.t[t]) ix.t[t] = e;
  });
  return ix;
}

/** Czysta funkcja: nazwy do wyszukiwarki własnego treningu [[nazwa, link do filmu albo '', partie „a; b”, aliasy „a; b”]], bez wierszy-aliasów i zaślepek. */
function exNames_(rows) {
  const seen = {}, out = [];
  (rows || []).forEach(r => { const n = exStr_(r.cwiczenie).trim().replace(/\s+/g, ' '), k = exKey_(n); if (!n || seen[k] || cwEmpty_(r) || exStr_(r.glowna).trim()) return; seen[k] = 1; const u = exStr_(r.instruktaz).trim(); out.push([n, /^https?:\/\/\S+$/i.test(u) ? u : '', exStr_(r.partia).split(/[;,]/).map(s => s.trim().toLowerCase()).filter(Boolean).join('; '), cwList_(r.aliasy).join('; ')]); });
  return out;
}

/** Czysta funkcja: wiersze z „glowna” → nazwa dopisana do aliasów ćwiczenia głównego, wiersz do usunięcia → {aliases: [{i, value}], drop}. */
function cwMerge_(rows) {
  const ix = exIndex_(rows), at = {}, val = {}, drop = [];
  (rows || []).forEach((r, i) => { const k = exKey_(r.cwiczenie); if (k && !exStr_(r.glowna).trim() && !cwEmpty_(r)) at[k] = i; });
  (rows || []).forEach((r, i) => {
    const g = exStr_(r.glowna).trim(), n = exStr_(r.cwiczenie).trim(); if (!g || !n) return;
    const e = exFind_(ix, g), j = e ? at[exKey_(e.name)] : undefined; if (j === undefined) return;
    const cur = val[j] !== undefined ? val[j] : exStr_(rows[j].aliasy), list = cwList_(cur);
    if (list.map(exKey_).indexOf(exKey_(n)) < 0) list.push(n);
    val[j] = list.join('; '); drop.push(i);
  });
  return { aliases: Object.keys(val).map(j => ({ i: Number(j), value: val[j] })), drop: drop };
}

/** Czysta funkcja: wiersz bazy dla nazwy z planu albo null. */
function exFind_(ix, name) {
  const k = exKey_(name); if (!k) return null;
  const b = exBase_(name);
  return ix.k[k] || ix.k[b] || ix.b[b] || ix.t[exTok_(name)] || (/1-1\/4/.test(b) ? exFind_(ix, b.replace(/1-1\/4/g, ' ')) : null);
}

/**
 * Czysta funkcja: nazwa z planu → {whole, complex, parts: [{n, e}], missing: [nazwy spoza bazy]} (15.12.2026).
 * Cała nazwa w bazie (nazwa, alias, nazwa podstawowa) = ta pozycja, jak dotąd (np. „Front Squat + Back Squat”).
 * Inaczej nazwa z „ + ” (spacje wokół plusa) to kompleks: każda składowa dopasowana jak pojedyncze ćwiczenie (exFind_).
 * Wspólne dla aplikacji (exInfo_ → getData), partii (computeParts_), ostrzeżeń przy zapisie (exWarn_) i Claude (cwSzukaj_).
 */
function exComplex_(ix, name) {
  const raw = exStr_(name).trim().replace(/\s+/g, ' '), whole = raw ? exFind_(ix, raw) : null;
  if (whole || !/\s\+\s/.test(raw)) return { whole: whole, complex: false, parts: raw ? [{ n: raw, e: whole }] : [], missing: whole || !raw ? [] : [raw] };
  const parts = raw.split(/\s\+\s/).map(p => p.trim()).filter(Boolean).map(p => ({ n: p, e: exFind_(ix, p) }));
  return { whole: null, complex: true, parts: parts, missing: parts.filter(p => !p.e).map(p => p.n) };
}

/* ---------- jedna historia mimo różnych nazw (25.12.2026) ----------
 * „Rwanie”, „EMOM Snatch” i „Snatch” to w statystykach jedno ćwiczenie. Log zostaje bez zmian: nazwy łączy dopiero odczyt
 * (getData.names w aplikacji i panelu, canonLog_ w podsumowaniach). Pokazywana jest nazwa z ostatniego treningu klienta.
 */
/** dopisek w nazwie, który zmienia ćwiczenie (pauza, deficyt, z kolan…): bez dokładnego aliasu taki wariant ma własną historię */
const EX_VAR = /pauz|pause|podwyższ|deficyt|deficit|kolan|izometr|1\s?¼/i;
const exExtra_ = n => (n.match(/\(.*?\)|\sz pauzą.*$|1\s?¼/gi) || []).join(' ');
/** Czysta: klucz ćwiczenia do statystyk: pozycja z bazy, kompleks z części, a spoza bazy sama nazwa (bez „EMOM” z przodu). */
function exSame_(ix, name) {
  const n = emomName_(exStr_(name).trim().replace(/\s+/g, ' ')), k = exKey_(n), e = ix.k[k] || (EX_VAR.test(exExtra_(n)) ? null : exFind_(ix, n));
  if (e) return exKey_(e.name);
  return /\s\+\s/.test(n) && !/\([^)]*\s\+\s/.test(n) ? n.split(/\s\+\s/).map(p => exSame_(ix, p)).join(' + ') : k;
}
/**
 * Czysta: {nazwa małymi literami → nazwa wspólna} tylko dla ćwiczeń zapisanych pod kilkoma nazwami. logs = wiersze Logu jednego klienta,
 * names = nazwy z planu (gdy ćwiczenia nie ma jeszcze w Logu). Nazwa wspólna = z najnowszego treningu, bez „EMOM” z przodu.
 */
function namesMap_(ix, logs, names) {
  const G = {}, seen = {}, out = {};
  const add = (v, at) => {
    const raw = exStr_(v).trim(); if (!raw) return;
    const s = seen[raw] = seen[raw] || { g: exSame_(ix, raw) }, g = G[s.g] = G[s.g] || { at: '', name: '', raw: {} };
    g.raw[raw] = 1; if (!g.name || at > g.at) { g.at = at; g.name = emomName_(raw); }
  };
  (logs || []).forEach(l => add(l.cwiczenie, dayStr_(l.data) || ''));
  (names || []).forEach(n => add(n, ''));
  Object.keys(G).forEach(k => { const g = G[k], r = Object.keys(g.raw); if (r.length > 1 || r[0] !== g.name) r.forEach(x => { out[x.toLowerCase()] = g.name; }); });
  return out;
}
/** Czysta: kopia Logu wszystkich klientów z nazwami wspólnymi (podsumowania); wiersze bez zmian zostają te same. */
function canonLog_(log, cwRows) {
  const ix = exIndex_(cwRows), by = {}, id = l => String(l.klient).trim().toLowerCase();
  (log || []).forEach(l => { (by[id(l)] = by[id(l)] || []).push(l); });
  const M = {}; Object.keys(by).forEach(c => { M[c] = namesMap_(ix, by[c]); });
  return (log || []).map(l => { const n = sameName_(M[id(l)], l.cwiczenie); return n === l.cwiczenie ? l : Object.assign({}, l, { cwiczenie: n }); });
}
/** nazwa wspólna wg mapy z namesMap_ (bez wpisu = ta sama nazwa) */
const sameName_ = (map, n) => (map || {})[exStr_(n).trim().toLowerCase()] || n;

/** Czysta funkcja: {found, infos: [{n, u}], parts, swaps, group, fx: [nazwy bez filmu]} dla nazwy z planu; kompleks „A + B” składa się z części (exComplex_), grupa z pierwszej składowej. */
function exInfo_(ix, name) {
  const c = exComplex_(ix, name), whole = c.whole, infos = [], parts = [];
  const comps = c.parts.map(p => p.e).filter(Boolean);
  comps.forEach(e => {
    if (e.info && !infos.some(i => i.u === e.info)) infos.push({ n: e.name, u: e.info });
    e.parts.forEach(p => { if (parts.indexOf(p) < 0) parts.push(p); });
  });
  // fx: części bez filmu → nazwy z bazy, po których aplikacja szuka zdjęć i opisu z free-exercise-db (web/cw/opisy.json)
  const fx = comps.filter(e => !e.info).map(e => e.name).filter((n, i, a) => a.indexOf(n) === i);
  const group = whole ? whole.group : c.complex && c.parts[0].e ? c.parts[0].e.group : '';
  return { found: comps.length > 0, infos: infos.slice(0, 4), parts: parts, swaps: whole ? whole.swaps : [], group: group, fx: fx.slice(0, 4), ...(whole && whole.easy ? { easy: whole.easy } : {}), ...(whole && whole.step ? { step: whole.step } : {}) };
}

/** Czysta funkcja: nazwy ćwiczeń z Planu, których nie da się dopasować do bazy (do dopisania albo aliasu), alfabetycznie. */
function missingExercises_(plan, dictRows) {
  const ix = exIndex_(dictRows), seen = {}, out = [];
  (plan || []).forEach(r => { const k = exKey_(r.cwiczenie); if (k && !seen[k] && !sekcjaNazwa_(r.cwiczenie)) { seen[k] = 1; if (!exInfo_(ix, r.cwiczenie).found) out.push(exStr_(r.cwiczenie).trim().replace(/\s+/g, ' ')); } });
  return out.sort((a, b) => a.localeCompare(b, 'pl'));
}

/** Czysta funkcja: baza do wczytania = CW_BAZA z aliasami z CW_ALIASY + CW_DODATKI + CW_FEDB → [nazwa, id filmu, partie, aliasy]; dawne nazwy z CW_SCALONE dochodzą do aliasów. */
function cwBaza_(baza, aliasy, dodatki, fedb, scalone) {
  const al = aliasy || {}, sc = scalone || {}, join = a => a.filter(Boolean).join('; ');
  return (baza || []).map(b => [b[0], b[1], b[2], join([b[3], al[b[0]], sc[b[0]]])])
    .concat((dodatki || []).map(d => [d[0], '', d[2], join([d[1], sc[d[0]]])])).concat((fedb || []).map(f => [f[0], '', f[1], sc[f[0]] || '']));
}

/** wiersz-zaślepka: sama nazwa dopisana przez „Uzupełnij listę ćwiczeń”, bez żadnych danych */
const cwEmpty_ = r => ['aliasy', 'instruktaz', 'partia', 'zamienniki', 'grupa', 'glowna', 'latwiej', 'skok'].every(h => !exStr_(r[h]).trim());
const cwList_ = v => exStr_(v).split(';').map(s => s.trim()).filter(Boolean);

/**
 * Czysta funkcja: co zrobić w zakładce Ćwiczenia, żeby miała całą bazę → {add, aliases, drop}.
 * add: nowe wiersze; aliases: [{i, value}] – nowa wartość kolumny aliasy (dopisane brakujące, usunięte wycofane;
 * pozostałych ręcznych nie rusza);
 * drop: indeksy wierszy-zaślepek, których nazwa ma już dopasowanie gdzie indziej, i wierszy dawnych nazw z `scalone` bez ręcznych wpisów
 * (merged: ile z nich); kept: „dawna → zostaje” dla dawnych wierszy z ręcznymi wpisami (zostają, do scalenia przez kolumnę glowna).
 * Indeksy liczone od pierwszego wiersza danych.
 */
function cwSync_(baza, dictRows, wycofane, scalone) {
  const rows = dictRows || [], byKey = {}, add = [], aliases = [], drop = [];
  rows.forEach((r, i) => { const k = exKey_(r.cwiczenie); if (k && !cwEmpty_(r)) byKey[k] = i; });
  (baza || []).forEach(b => {
    if (!b[0]) return;
    const i = byKey[exKey_(b[0])], want = cwList_(b[3]);
    if (i === undefined) { add.push([b[0], want.join('; '), b[1] ? 'https://www.youtube.com/watch?v=' + b[1] : '', b[2] || '', '', '']); return; }
    const out = cwList_((wycofane || {})[b[0]]).map(exKey_), old = cwList_(rows[i].aliasy), have = old.filter(a => out.indexOf(exKey_(a)) < 0);
    const hk = have.map(exKey_), extra = want.filter(a => hk.indexOf(exKey_(a)) < 0);
    if (extra.length || have.length < old.length) aliases.push({ i: i, value: have.concat(extra).join('; ') });
  });
  const after = rows.map((r, i) => { const a = aliases.filter(x => x.i === i)[0]; return a ? Object.assign({}, r, { aliasy: a.value }) : r; })
    .concat(add.map(a => ({ cwiczenie: a[0], aliasy: a[1], instruktaz: a[2], partia: a[3] })));
  const ix = exIndex_(after);
  rows.forEach((r, i) => { if (exKey_(r.cwiczenie) && cwEmpty_(r) && exInfo_(ix, r.cwiczenie).found) drop.push(i); });
  const gone = {}, kept = []; let merged = 0;
  Object.keys(scalone || {}).forEach(k => cwList_(scalone[k]).forEach(n => { gone[exKey_(n)] = k; }));
  rows.forEach((r, i) => {                                                   // dawne nazwy scalonych duplikatów
    const g = gone[exKey_(r.cwiczenie)]; if (!g || cwEmpty_(r) || exStr_(r.glowna).trim()) return;
    if (['aliasy', 'instruktaz', 'zamienniki', 'grupa'].some(h => exStr_(r[h]).trim())) kept.push(exStr_(r.cwiczenie).trim() + ' → ' + g);
    else { drop.push(i); merged++; }
  });
  return { add: add, aliases: aliases, drop: drop, merged: merged, kept: kept };
}

function appendCw_(rows) {
  const sh = sheet_('Ćwiczenia', CW_HEADERS);
  rows = rows.map(r => r.concat(Array(Math.max(0, CW_HEADERS.length - r.length)).fill('')));     // krótsze wiersze dopełnione do nagłówków
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, CW_HEADERS.length).setValues(plainRows_(rows));
  sh.activate();
}

/**
 * Menu Trening → Wczytaj bazę ćwiczeń: dopisuje brakujące ćwiczenia z bazy i aliasy, usuwa puste wiersze-zaślepki,
 * które mają już dopasowanie. Linków, partii, zamienników ani ręcznie wpisanych aliasów nie zmienia.
 */
function wczytajBazeCwiczen() {
  const sh = sheet_('Ćwiczenia', CW_HEADERS), s = cwSync_(cwBaza_(CW_BAZA, CW_ALIASY, CW_DODATKI, CW_FEDB, CW_SCALONE), tableOf_('Ćwiczenia'), CW_WYCOFANE, CW_SCALONE);
  const col = CW_HEADERS.indexOf('aliasy') + 1;
  s.aliases.forEach(a => sh.getRange(a.i + 2, col).setValue(plain_(a.value)));
  s.drop.slice().sort((a, b) => b - a).forEach(i => sh.deleteRow(i + 2));
  appendCw_(s.add); cwCacheClear_();
  const left = missingExercises_(tableOf_('Plan'), tableOf_('Ćwiczenia')).length;
  alert_('Ćwiczenia', 'Nowe ćwiczenia: ' + s.add.length + ', wiersze ze zmienionymi aliasami: ' + s.aliases.length + ', usunięte puste wiersze: ' + (s.drop.length - s.merged) +
    (s.merged ? ', scalone duplikaty (dawna nazwa jest teraz aliasem): ' + s.merged : '') +
    (s.kept.length ? '.\nDuplikaty z Twoimi wpisami, zostawione bez zmian (scal je ręcznie: wpisz w kolumnie „glowna” nazwę, która zostaje, potem „Uzupełnij listę ćwiczeń”): ' + s.kept.join('; ') : '') +
    '.\nĆwiczenia z planów nadal bez dopasowania: ' + left + (left ? ' (menu „Uzupełnij listę ćwiczeń” pokaże je na dole zakładki).' : '.'));
}

/** Menu Trening → Uzupełnij listę ćwiczeń: dopisuje nazwy z Planu, których nie udało się dopasować do bazy. */
function uzupelnijCwiczenia() {
  const sh0 = sheet_('Ćwiczenia', CW_HEADERS), mg = cwMerge_(tableOf_('Ćwiczenia')), col = CW_HEADERS.indexOf('aliasy') + 1;
  mg.aliases.forEach(a => sh0.getRange(a.i + 2, col).setValue(plain_(a.value)));
  mg.drop.slice().sort((a, b) => b - a).forEach(i => sh0.deleteRow(i + 2));
  const dict = tableOf_('Ćwiczenia'), have = {};
  dict.forEach(r => { have[exKey_(r.cwiczenie)] = 1; });
  const miss = missingExercises_(tableOf_('Plan'), dict), fresh = miss.filter(n => !have[exKey_(n)]);
  appendCw_(fresh.map(n => [n, '', '', '', '', ''])); cwCacheClear_();
  alert_('Ćwiczenia', (mg.drop.length ? 'Przeniesiono do aliasów (kolumna glowna): ' + mg.drop.length + '.\n' : '') + (miss.length ? 'Ćwiczenia z planów bez dopasowania: ' + miss.length + ' (nowo dopisane na dole: ' + fresh.length + '). Uzupełnij przy nich link i partię albo wpisz w kolumnie „glowna” nazwę ćwiczenia z bazy (ta nazwa zostanie jego aliasem).' : 'Wszystkie ćwiczenia z planów mają dopasowanie w bazie.'));
}

/**
 * Czysta funkcja: serie na partię mięśniową (klient × tydzień × partia). Partie z nazwy wykonanego ćwiczenia
 * (po zamianie liczy się zamiennik), a gdy nie ma go w bazie – z nazwy z planu. Ćwiczenie z kilkoma partiami liczy się
 * do każdej. Serie twarde jak w podsumowaniu: RPE ≥ 7, FAIL albo DROP; blisko upadku: RPE ≥ 9 albo FAIL. Bez rozgrzewki; tydzień wg faktycznej daty treningu.
 */
function computeParts_(plan, log, ses, dictRows, opts) {
  const ix = exIndex_(dictRows), key = (...a) => a.map(String).join('|'), AD = unitDates_(ses, opts && opts.localDay), P = {}, B = {}, memo = {};
  const partsOf = n => { const k = exKey_(n); return !k ? [] : memo[k] || (memo[k] = exInfo_(ix, n).parts); };
  plan.forEach(r => { P[key(String(r.klient).toLowerCase(), r.tydzien, r.jednostka, r.nr)] = r; });
  log.forEach(l => {
    if (String(l.wykonane).toUpperCase() !== 'TAK') return;
    const c = String(l.klient).toLowerCase(), s = String(l.seria), w = weekOf_(AD[key(c, l.tydzien, l.jednostka)] || l.data);
    if (!c || !w || /^R/i.test(s)) return;
    const pr = P[key(c, l.tydzien, l.jednostka, l.nr_cw)] || {};
    if (warmEx_(pr)) return;                                                 // sekcja Rozgrzewka poza seriami na partię
    let parts = partsOf(l.cwiczenie); if (!parts.length) parts = partsOf(pr.cwiczenie);
    const typ = String(l.typ || ''), kg = n_(l.kg), reps = timed_(pr.powt) ? 0 : n_(l.powt), rpe = n_(l.rpe);
    parts.forEach(part => {
      const b = B[key(c, w, part)] || (B[key(c, w, part)] = [c, w, part, 0, 0, 0, 0]);
      b[3]++;
      if (/FAIL/.test(typ) || /DROP/.test(typ) || /^D/i.test(s) || rpe >= 7) b[4]++;
      if (kg > 0 && reps > 0) b[5] += kg * tonReps_(l, pr.powt);
      if (/FAIL/.test(typ) || rpe >= 9) b[6]++;
    });
  });
  return Object.values(B).map(b => { b[5] = Math.round(b[5]); return b; })
    .sort((a, b) => a[0].localeCompare(b[0]) || String(a[1]).localeCompare(String(b[1])) || a[2].localeCompare(b[2], 'pl'));
}

/* ================== PRZEGLĄD (klient × dziś: komu trzeba się przyjrzeć) ==================
 * Liczony razem z podsumowaniem (codziennie ok. 5:00, menu Trening → Przegląd klientów). Jeden wiersz na aktywnego klienta,
 * najpilniejsi na górze. pilnosc = 3 × sygnały czerwone + sygnały pomarańczowe (flagi do decyzji trenera, nie diagnoza).
 * Czerwone (ostatnie 7 dni): ból > 3/10, ≥ 2 FAIL w ćwiczeniu poza bojami w jednej jednostce, dyspozycja „Zmęczenie” (3 dni).
 * Pomarańczowe: samopoczucie ≤ 2, ≥ 2 spalone boje < 85% w jednostce, zamiana z powodu bólu, dyspozycja „Uwaga”,
 * jednostka zaległa (≥ 2 dni po dacie z planu, do 28 dni wstecz), brak treningu ≥ 7 dni, plan kończy się za ≤ 7 dni albo brak planu.
 * Plan bez dat (kolejka „w dowolnym terminie”, lib freeQueue): koniec planu liczy się w treningach, nie w dniach: kolejka_bez_daty = niezrobione
 * jednostki bez daty, sygnał „w kolejce bez daty: zostały n treningi” przy ≤ PRZ.queue i bez dalszych jednostek z datą; koniec_planu_dni wtedy puste.
 * filmy_bez_kom_7dni: filmy z 7 dni bez komentarza trenera (komentarz_dysk i komentarz_trenera puste); bez sygnału, klient tego nie widzi.
 */
const PRZ_HEADERS = ['klient', 'imie', 'pilnosc', 'do_reakcji', 'ostatni_trening', 'dni_temu', 'ten_tydzien', 'zalegle', 'status_tygodnia',
  'uwagi_klienta', 'filmy_7dni', 'koniec_planu_dni', 'czerwone', 'wlasne_7dni', 'bledy_7dni', 'filmy_bez_kom_7dni', 'kolejka_bez_daty'];
const PRZ = { late: 2, lateMax: 28, window: 7, readyDays: 3, idle: 7, planEnd: 7, queue: 2 };

function computeOverview_(plan, log, ses, klienci, dys, sumRows, opts) {
  const today = opts.today, localDay = (opts && opts.localDay) || localDayDefault_;
  const key = (...a) => a.map(String).join('|'), lc = v => String(v === undefined || v === null ? '' : v).toLowerCase();
  const dayOf = v => blank_(v) ? '' : v instanceof Date ? localDay(v.toISOString()) : /T/.test(String(v)) ? localDay(String(v)) : String(v).slice(0, 10);
  const planDay = v => { if (blank_(v)) return ''; const d = day_(v); return isNaN(d) ? '' : iso_(d); };
  const diff = (a, b) => Math.round((day_(a) - day_(b)) / 864e5);          // a − b w dniach
  const dm = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) : '';
  const AD = unitDates_(ses, localDay), ws = weekOf_(today), SI = SUM_HEADERS.indexOf('status');
  const P = {}; plan.forEach(r => { P[key(lc(r.klient), r.tydzien, r.jednostka, r.nr)] = r; });

  return (klienci || []).filter(k => !blank_(k.klient_id) && String(k.aktywny).toUpperCase() !== 'NIE').map(k => {
    const c = lc(k.klient_id), red = [], amb = [];
    // jednostki z planu: data z planu, czy zrobiona, faktyczny dzień
    const U = {};
    plan.forEach(r => { if (lc(r.klient) !== c || offPlan_(r)) return; const u = key(c, r.tydzien, r.jednostka); if (!U[u]) U[u] = { name: String(r.jednostka), date: planDay(r.data), done: false, act: '', win: win_(r) }; });
    const mine = ses.filter(s => lc(s.klient) === c).map(s => { const u = key(c, s.tydzien, s.jednostka); return { s, u, act: AD[u] || planDay(s.data) }; });
    mine.forEach(m => { if (U[m.u]) { U[m.u].done = true; U[m.u].act = m.act; } });
    const units = Object.values(U);
    const logs = log.filter(l => lc(l.klient) === c && String(l.wykonane).toUpperCase() === 'TAK').map(l => {
      const u = key(c, l.tydzien, l.jednostka); return { l, u, day: AD[u] || dayOf(l.zapisano) || planDay(l.data) }; });
    const recent = d => d && diff(today, d) >= 0 && diff(today, d) < PRZ.window;

    // ostatni trening
    const last = mine.map(m => m.act).concat(logs.map(x => x.day)).filter(d => d && d <= today).sort().pop() || '';
    const ago = last ? diff(today, last) : '';

    // sesje z ostatnich 7 dni: ból, samopoczucie
    mine.filter(m => recent(m.act)).forEach(m => {
      let top = ['', -1];
      String(m.s.bol || '').split(';').forEach(x => { const q = x.split(':'), v = n_((q[1] || '').trim()); if (v > top[1]) top = [(q[0] || '').trim(), v]; });
      if (top[1] < 0) [['kolano', n_(m.s.bol_kolano)], ['bark', n_(m.s.bol_bark)], ['', n_(m.s.bol_max)]].forEach(q => { if (q[1] > top[1]) top = q; });
      if (top[1] > 3) red.push('ból' + (top[0] ? ' ' + top[0] : '') + ' ' + top[1] + '/10 (' + dm(m.act) + ')');
      const feel = n_(m.s.samopoczucie); if (feel > 0 && feel <= 2) amb.push('samopoczucie ' + feel + '/5 (' + dm(m.act) + ')');
    });
    // serie z ostatnich 7 dni: FAIL poza bojami, spalone boje < 85%, zamiany z powodu bólu
    const fails = {}, burns = {}, swaps = {};
    logs.filter(x => recent(x.day)).forEach(x => {
      const l = x.l, pr = P[key(c, l.tydzien, l.jednostka, l.nr_cw)] || {}, name = String(l.cwiczenie), g = groupOf_(pr.grupa, name);
      if (/FAIL/.test(String(l.typ || ''))) {
        const id = x.u + '|' + name, pct = n_(pr.procent), pkg = n_(pr.kg), kg = n_(l.kg), rel = pct > 0 && pkg > 0 && kg > 0 ? kg / (pkg / pct) : NaN;
        if (g === 'R' || g === 'P') { if (rel < 0.85) burns[id] = (burns[id] || 0) + 1; } else fails[id] = (fails[id] || 0) + 1;
      }
      const z = String(l.zamiana || ''); if (/\|\s*ból/i.test(z)) swaps[z.replace(/\s*\|.*$/, '')] = 1;
    });
    Object.keys(fails).forEach(id => { if (fails[id] >= 2) red.push(fails[id] + '× FAIL: ' + id.split('|').pop()); });
    Object.keys(burns).forEach(id => { if (burns[id] >= 2) amb.push(burns[id] + '× spalone < 85%: ' + id.split('|').pop()); });
    Object.keys(swaps).forEach(z => amb.push('zamiana (ból): ' + z));
    // pominięte ćwiczenia główne i korekcyjne (opcjonalne B bez sygnału)
    log.filter(l => lc(l.klient) === c && /SKIP/.test(String(l.typ || ''))).forEach(l => {
      const u = key(c, l.tydzien, l.jednostka), pr = P[key(c, l.tydzien, l.jednostka, l.nr_cw)] || {};
      if (optB_(pr) || offPlan_(pr) || !recent(AD[u] || dayOf(l.zapisano) || planDay(l.data))) return;
      amb.push('pominięte: ' + String(l.cwiczenie) + (blank_(l.uwagi) ? '' : ' (' + String(l.uwagi).trim().slice(0, 60) + ')'));
    });
    // dyspozycja z ostatnich 3 dni (najnowszy wpis)
    const rd = (dys || []).filter(r => lc(r.klient) === c).map(r => ({ d: dayOf(r.data), w: String(r.werdykt || '') }))
      .filter(r => r.d && diff(today, r.d) >= 0 && diff(today, r.d) < PRZ.readyDays).sort((a, b) => a.d.localeCompare(b.d)).pop();
    if (rd && /zmęcz/i.test(rd.w)) red.push('dyspozycja: Zmęczenie (' + dm(rd.d) + ')'); else if (rd && /uwaga/i.test(rd.w)) amb.push('dyspozycja: Uwaga (' + dm(rd.d) + ')');

    // ten tydzień, zaległe, koniec planu
    const inWeek = d => d && d >= ws && diff(d, ws) < 7;
    const wk = units.filter(u => inWeek(u.done ? u.act : u.date));
    // okno tygodnia: termin = niedziela okna, zaległa od poniedziałku po nim (PRZ.late nie dotyczy)
    const due = u => u.win ? winRange_(u.date).to : u.date, lateOk = u => u.win ? diff(today, due(u)) >= 1 : diff(today, u.date) >= PRZ.late;
    const late = units.filter(u => !u.done && u.date && lateOk(u) && diff(today, due(u)) <= PRZ.lateMax).sort((a, b) => a.date.localeCompare(b.date));
    if (late.length) amb.push('zaległe: ' + late.map(u => u.name + (u.win ? ' (tydz. od ' + dm(winRange_(u.date).from) + ')' : ' ' + dm(u.date))).join(', '));
    const ws_ = winSignals_(units, today, last);
    if (ws_ && ws_.few) amb.push('okno tygodnia: ' + ws_.left + ' ' + (ws_.left < 5 ? 'treningi' : 'treningów') + ' na ' + ws_.days + ' ' + (ws_.days === 1 ? 'dzień' : 'dni'));
    else if (ws_ && ws_.gap) amb.push(ws_.gap + ' dni bez treningu (okno ' + ws_.done + ' z ' + ws_.n + ')');
    // koniec planu: z dat; zrobiona jednostka bez daty liczy się dniem treningu; kolejka bez daty na końcu planu = licznik treningów zamiast dni
    const free = units.filter(u => !u.date && !u.done), ahead = units.some(u => !u.done && u.date && u.date >= today);
    const end = units.map(u => u.date || (u.done ? u.act : '')).filter(Boolean).sort().pop() || '', left = end && !free.length ? diff(end, today) : '';
    if (!units.length) amb.push('brak planu');
    else if (free.length && !ahead) { if (free.length <= PRZ.queue) amb.push('w kolejce bez daty: ' + (free.length === 1 ? 'został 1 trening' : 'zostały ' + free.length + ' treningi')); }
    else if (left !== '' && left < 0 && !units.some(u => !u.done)) amb.push('plan skończony');
    else if (left !== '' && left >= 0 && left <= PRZ.planEnd) amb.push('plan kończy się za ' + left + ' dni');
    if (units.length && ago !== '' && ago >= PRZ.idle) amb.push('brak treningu od ' + ago + ' dni');

    const sr = (sumRows || []).filter(r => r[0] === c).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    const st = sr.filter(r => r[1] === ws).pop() || sr.pop();
    const films = logs.filter(x => !blank_(x.l.film_link) && recent(x.day));
    const note = mine.filter(m => !blank_(m.s.uwagi) && m.act).sort((a, b) => a.act.localeCompare(b.act)).pop();
    return [c, String(k.imie || ''), 3 * red.length + amb.length, red.concat(amb).join('; '), last, ago,
      wk.filter(u => u.done).length + '/' + wk.length, late.length || '', st ? st[SI] + (st[1] === ws ? '' : ' (tydz. od ' + dm(st[1]) + ')') : '',
      note ? dm(note.act) + ': ' + String(note.s.uwagi).replace(/\s+/g, ' ').slice(0, 300) : '',
      films.length || '', left, red.length || '', ownRecent_(plan, ses, c, today, PRZ.window, opts && opts.localDay), errRecent_(opts && opts.errs, c, today, PRZ.window),
      films.filter(x => blank_(x.l.komentarz_dysk) && blank_(x.l.komentarz_trenera)).length || '', free.length || ''];
  }).sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0]));
}

/* ---------- własny trening klienta (jednostka W1, W2… poza planem trenera) ----------
 * Klient składa trening z ćwiczeń z bazy (albo własnych nazw) i robi go jak każdy inny. Wiersze trafiają do Planu
 * z zrodlo = „klient”: wczytanie nowego planu ich nie kasuje, nie liczą się do wykonania planu ani zaległych,
 * ale liczą się do tonażu, obciążenia i serii na partię. Klienci M „wlasne” = NIE wyłącza tę funkcję klientowi.
 */
const own_ = r => String(r && r.zrodlo !== undefined && r.zrodlo !== null ? r.zrodlo : '').trim().toLowerCase() === 'klient';
/**
 * Zmiany klienta w jednostce trenera (Klienci N „edycja” = TAK, API editPlan). Plan.zrodlo:
 *   „dodane” = ćwiczenie dopisane przez klienta, „usuniete” = ćwiczenie z planu usunięte przez klienta (wiersz zostaje jako ślad),
 *   „usuniete_d” = usunięte ćwiczenie, które wcześniej sam dodał. Takie wiersze są poza planem trenera (offPlan_):
 *   nie liczą się do wykonania planu ani zaległych; zrobione serie liczą się do objętości jak własny trening.
 */
const zr_ = r => String(r && r.zrodlo !== undefined && r.zrodlo !== null ? r.zrodlo : '').trim().toLowerCase();
const added_ = r => /^(dodane|dopisane)$/.test(zr_(r));   // „dopisane” = trener dopisał po fakcie ćwiczenie ponad plan (dopisz_wykonane, Prowadzony.gs)
const removed_ = r => /^usuniete/.test(zr_(r));
/**
 * Trening prowadzony (P1, P2… u klienta, Plan.zrodlo = „prowadzony”; 27.11.2026): trener prowadzi trening poza planem
 * (Claude przez MCP albo „Nowa jednostka” / „Trening bez planu” w „▶ Prowadź”). Jak własny trening: poza wykonaniem planu,
 * Blokami, zaległymi i końcem planu, import planu go nie rusza; tonaż, obciążenie, partie, e1RM i Postęp tak. Klient go nie zmienia.
 */
const led_ = r => zr_(r) === 'prowadzony';
const LED_DAY = /^P\d{1,3}$/;   // kod jednostki prowadzonej; plany z pliku go nie używają (validatePlan_)
/** Klient (bez trybu trenera) nie zmienia treningu prowadzonego: serie, sesja i dzień tylko przez trenera. */
function ledGuard_(day) {
  if (!LIVE_ && LED_DAY.test(String(day === undefined || day === null ? '' : day).trim())) throw new Error('To trening z trenerem – zmienia go tylko trener.');
}
/**
 * Seria w treningu prowadzonym (30.11.2026, docs/zmiany/2026-11-30-para-naglowek.md): klient dopisuje swoje serie, serie trenera stoją.
 * Seria klienta ma w Logu autor = „klient” (przed 30.11 klient nie mógł pisać w P, więc wiersz bez znacznika = trenera).
 * Czysta: '' = wolno, inaczej komunikat. row = istniejący wiersz Logu o tym id albo null.
 */
function ledSetErr_(live, day, row) {
  if (live || !LED_DAY.test(String(day === undefined || day === null ? '' : day).trim()) || !row) return '';
  return String(row.autor === undefined || row.autor === null ? '' : row.autor).trim() === 'klient' ? '' : 'Tę serię zapisał trener – zmienia ją tylko trener.';
}
/** wiersz zakładki o danym id (pierwsza kolumna) jako obiekt po nagłówkach albo null */
function rowById_(name, headers, id) {
  const sh = sheet_(name, headers), last = sh.getLastRow();
  if (last < 2) return null;
  const hit = sh.getRange(1, 1, last, 1).createTextFinder(id).matchEntireCell(true).findNext();
  if (!hit || hit.getRow() < 2) return null;
  const n = sh.getLastColumn(), h = sh.getRange(1, 1, 1, n).getValues()[0].map(x => String(x).trim()), v = sh.getRange(hit.getRow(), 1, 1, n).getValues()[0], o = {};
  h.forEach((k, i) => { if (k) o[k] = v[i]; });
  return o;
}
/** klient w P: sprawdza serię (ledSetErr_) i zwraca znacznik autora do zapisu; poza P / tryb trenera = null */
function ledSet_(clientId, s) {
  const day = String(s && s.day !== undefined && s.day !== null ? s.day : '').trim();
  if (LIVE_ || !LED_DAY.test(day)) return null;
  const id = [clientId, s.week, day, s.order, s.set].join('|');
  const e = ledSetErr_(false, day, rowById_('Log', LOG_HEADERS, id));
  if (e) throw new Error(e);
  return { autor: 'klient' };
}
/**
 * Jednostka pominięta przez trenera (28.11.2026, Plan.pominieta = powód, np. „regeneracja · przeniesiono do tyg. 12 T1”, ten sam we wszystkich
 * wierszach jednostki): niezrobiona jednostka bez serii, którą trener odpuścił. Poza planem jak własny trening: nie liczy się do wykonania
 * (wypada z mianownika), nie jest zaległa, nie idzie do porannego maila ani „Dziś trenują”; w kalendarzach widać ją wyszarzoną z powodem.
 * Klient jej nie robi (aplikacja tylko do odczytu); trener przywraca ją jednym ruchem (trPomin z undo). Import pliku jej nie rusza.
 */
const skip_ = r => !!r && r.pominieta !== undefined && r.pominieta !== null && String(r.pominieta).trim() !== '';

/**
 * Okno tygodnia (29.11.2026, docs/zmiany/2026-11-29-okno-tygodnia.md): Plan.okno niepuste (zwykle „T”) = trening w dowolny dzień tygodnia.
 * Plan.data = dowolny dzień tego tygodnia (zwykle poniedziałek), okno = poniedziałek–niedziela. Klient robi treningi w dowolne dni,
 * faktyczny dzień = Sesje.start. Zaległa dopiero po niedzieli; poranny mail tylko w poniedziałek (cały tydzień); sygnały `winSignals_`.
 */
const win_ = r => !!r && r.okno !== undefined && r.okno !== null && String(r.okno).trim() !== '';
const WIN = { gapPlus: 1, backDays: 14 };
/** data z planu → {from: poniedziałek, to: niedziela} (RRRR-MM-DD) albo null */
function winRange_(d) {
  const from = weekOf_(d); if (!from) return null;
  const x = day_(from); x.setUTCDate(x.getUTCDate() + 6);
  return { from, to: iso_(x) };
}
/**
 * Czysta: sygnały okna tygodnia klienta. units: [{date (data z planu), done, win}] (bez offPlan), today, last = dzień ostatniego treningu ('' = brak).
 * → {n, done, left, days, few (za mało dni na resztę), gap (dni bez treningu ponad próg 7/n + 1), limit} dla okna z dzisiejszym dniem; null bez okna.
 */
function winSignals_(units, today, last) {
  const w = (units || []).filter(u => u.win && u.date && weekOf_(u.date) === weekOf_(today));
  if (!w.length) return null;
  const r = winRange_(today), n = w.length, done = w.filter(u => u.done).length, left = n - done;
  const days = Math.round((day_(r.to) - day_(today)) / 864e5) + 1;
  const limit = Math.ceil(7 / n) + WIN.gapPlus, ago = last ? Math.round((day_(today) - day_(last)) / 864e5) : null;
  return { n, done, left, days, limit, few: left > 1 && left >= days, gap: left > 0 && ago !== null && ago > limit ? ago : 0 };
}
const offPlan_ = r => own_(r) || led_(r) || added_(r) || removed_(r) || skip_(r);
const EDIT_NR = 50;      // ćwiczenia dodane przez klienta mają nr od 51, żeby nie zderzyć się z numerami z planu trenera
const EDIT_MAX = 10;     // najwięcej dodanych ćwiczeń w jednostce

/**
 * Czysta funkcja: zmiana w jednostce trenera → {error} albo {set: [[indeks wiersza Planu od 0, {kolumna: wartość}]], add: [wiersze], n}.
 * e = {op, week, day, forever, …}; plan = cała zakładka Plan (obiekty), ses = Sesje klienta.
 *   add:   {name, sets, reps, kg}  → nowy wiersz „dodane” na końcu jednostki
 *   del:   {order}                  → zrodlo „usuniete” / „usuniete_d”
 *   undel: {order}                  → przywraca (ta jednostka i kolejne tygodnie)
 *   swap:  {order, to}              → tylko kolejne tygodnie: inna nazwa ćwiczenia, ślad w uwagach (bieżąca jednostka: zamiana w Logu)
 * forever = także kolejne tygodnie tej samej jednostki w tym samym bloku, niezrobione; ćwiczenie szukane po nazwie.
 */
function planEdit_(plan, ses, clientId, e) {
  e = e || {};
  const week = Number(e.week), day = String(e.day || '').trim(), op = String(e.op || '');
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const mine = []; (plan || []).forEach((r, i) => { if (lc(r.klient) === clientId) mine.push({ r, i }); });
  const inUnit = (x, w) => Number(x.r.tydzien) === w && String(x.r.jednostka) === day;
  const cur = mine.filter(x => inUnit(x, week));
  if (!(week >= 1) || !day || !cur.length) return { error: 'Nie ma takiej jednostki w planie.' };
  if (cur.some(x => own_(x.r))) return { error: 'To własny trening – popraw go w kreatorze.' };
  const led = cur.some(x => led_(x.r));
  if (led && !e.trainer) return { error: 'To trening z trenerem – zmienia go tylko trener.' };
  const done = {}; (ses || []).forEach(s => { done[s.tydzien + '|' + s.jednostka] = 1; });
  const blok = lc(cur[0].r.blok);
  // kolejne tygodnie tej jednostki: ten sam blok, bez wpisu w Sesjach
  const later = [...new Set(mine.filter(x => Number(x.r.tydzien) > week && String(x.r.jednostka) === day && lc(x.r.blok) === blok && !own_(x.r) && !done[x.r.tydzien + '|' + day])
    .map(x => Number(x.r.tydzien)))].sort((a, b) => a - b);
  const weeks = [week].concat(e.forever ? later : []);
  const set = [], add = [];
  let full = false;
  if (op === 'add') {
    const name = String(e.name || '').trim().replace(/\s+/g, ' ').slice(0, 80), sets = Math.round(Number(e.sets)), reps = String(e.reps === undefined || e.reps === null ? '' : e.reps).trim().slice(0, 12);
    if (!name) return { error: 'Podaj nazwę ćwiczenia.' };
    if (!(sets >= 1 && sets <= SETS_MAX) || !reps) return { error: 'Serie 1–' + SETS_MAX + ' i powtórzenia.' };
    const kg = e.kg === undefined || e.kg === null || String(e.kg).trim() === '' ? '' : (isFinite(Number(String(e.kg).replace(',', '.'))) ? Number(String(e.kg).replace(',', '.')) : String(e.kg).slice(0, KG_TXT_MAX));
    weeks.forEach(w => {
      const rows = mine.filter(x => inUnit(x, w)), act = rows.filter(x => !removed_(x.r));
      // już jest: w kolejnych tygodniach dowolne ćwiczenie o tej nazwie, w tej jednostce wcześniej dodane (ponowiona wysyłka nic nie dubluje)
      if (act.some(x => lc(x.r.cwiczenie) === lc(name) && (w !== week || added_(x.r) || (e.trainer && /^(trener|prowadzony)$/.test(zr_(x.r)))))) return;
      if (!e.trainer && rows.filter(x => added_(x.r)).length >= EDIT_MAX) { if (w === week) full = true; return; }
      // trener (prowadzony trening): zwykłe ćwiczenie planu na końcu jednostki, prio B; klient: „dodane” od nr 51
      const nr = Math.max(e.trainer ? 0 : EDIT_NR, ...rows.map(x => Number(x.r.nr) || 0)) + 1, b = rows[0].r;
      // trener: priorytet z okna (A / B / K; starsza aplikacja bez pola = B) i „połącz z poprzednim” = obwód z ostatnim ćwiczeniem jednostki (nie EMOM)
      let ob = '';
      if (e.trainer && e.link) {
        const last = act.slice().sort((a, c) => (Number(c.r.nr) || 0) - (Number(a.r.nr) || 0))[0];
        if (last && !/EMOM/i.test(String(last.r.tryb || ''))) {
          ob = circuit_(last.r.obwod) || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(c => !act.some(x => circuit_(x.r.obwod) === c)) || 'Z';
          if (!circuit_(last.r.obwod)) set.push([last.i, { obwod: ob }]);
        }
      }
      add.push({ klient: clientId, tydzien: w, jednostka: day, tytul: b.tytul, data: b.data instanceof Date ? fmtDate_(b.data) : String(b.data === undefined || b.data === null ? '' : b.data),
        nr: nr, cwiczenie: name, prio: e.trainer ? (/^[ABK]$/.test(String(e.prio || '')) ? String(e.prio) : 'B') : 'A', serie: sets, powt: reps, procent: '', kg: kg, rpe_max: '', uwagi: '', dod_serie: '', drop: '', grupa: '', zamienniki: '', blok: led ? '' : b.blok, zrodlo: led ? 'prowadzony' : e.trainer ? 'trener' : 'dodane', obwod: ob });
    });
    if (full) return { error: 'Najwyżej ' + EDIT_MAX + ' dodanych ćwiczeń w jednostce.' };
    return { set, add, n: add.length };
  }
  const hit = cur.find(x => Number(x.r.nr) === Number(e.order));
  if (!hit) return { error: 'Nie ma takiego ćwiczenia w jednostce.' };
  if (zr_(hit.r) === 'dopisane' && !e.trainer) return { error: 'To ćwiczenie dopisał trener – zmienia je tylko trener.' };
  const name = lc(hit.r.cwiczenie);
  const same = w => w === week ? [hit] : mine.filter(x => inUnit(x, w) && lc(x.r.cwiczenie) === name);
  if (op === 'del') {
    if (removed_(hit.r)) return { error: 'To ćwiczenie jest już usunięte.' };
    weeks.forEach(w => same(w).forEach(x => { if (!removed_(x.r)) set.push([x.i, { zrodlo: added_(x.r) ? 'usuniete_d' : 'usuniete' }]); }));
  } else if (op === 'undel') {
    if (!removed_(hit.r)) return { error: 'To ćwiczenie nie jest usunięte.' };
    [week].concat(later).forEach(w => same(w).forEach(x => { if (removed_(x.r)) set.push([x.i, { zrodlo: zr_(x.r) === 'usuniete_d' ? 'dodane' : '' }]); }));
  } else if (op === 'swap') {
    const to = String(e.to || '').trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!to || lc(to) === name) return { error: 'Podaj inne ćwiczenie.' };
    const from = String(hit.r.cwiczenie).trim();
    later.forEach(w => same(w).forEach(x => { if (removed_(x.r)) return;
      const note = String(x.r.uwagi === undefined || x.r.uwagi === null ? '' : x.r.uwagi).trim();
      set.push([x.i, { cwiczenie: to, uwagi: ((note ? note + ' · ' : '') + 'zamiana klienta: ' + from + ' → ' + to).slice(0, 300) }]); }));
  } else return { error: 'Nieznana zmiana.' };
  return { set, add, n: set.length };
}

/** API: zmiana w jednostce trenera (dodaj / usuń / przywróć / zamień na stałe). Tylko dla osób z Klienci N „edycja” = TAK. */
function editPlan(key, e) {
  const client = mustClient_(key);
  if (!client.edit && !LIVE_) throw new Error('Zmiany w treningu są wyłączone – zapytaj trenera.');
  e = Object.assign({}, e, { trainer: LIVE_ });                     // tylko tryb trenera dodaje ćwiczenia trenera
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const res = planEdit_(tableOf_('Plan'), readRows_('Sesje', SES_HEADERS, client.id), client.id, e);
    if (res.error) throw new Error(res.error);
    const sh = SpreadsheetApp.getActive().getSheetByName('Plan');
    const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
    PLAN_HEADERS.forEach(k => { if (h.indexOf(k) < 0) { sh.getRange(1, h.length + 1).setValue(plain_(k)); h.push(k); } });
    res.set.forEach(([i, o]) => Object.keys(o).forEach(k => sh.getRange(i + 2, h.indexOf(k) + 1).setValue(plain_(o[k]))));
    if (res.add.length) planAppend_(sh, h, res.add);
    return { ok: true, n: res.n };
  } finally { lock.releaseLock(); }
}

/* ---------- kolejność i nazwy ćwiczeń w jednostce (26.11.2026) ----------
 * Trener w trybie „Prowadź”: dowolna jednostka klienta; klient: tylko własny trening (zrodlo = klient).
 * Kolejność = numery nr tych samych wierszy rozdane od nowa (te same liczby, inny porządek). Id serii w Logu zawiera nr,
 * więc gdy przesuwa się ćwiczenie z zapisanym wpisem albo jednostka ma już kolumnę kolejnosc, nr zostają, a kolejność idzie
 * do kolumny kolejnosc (rows[].pos); obwód musi zostać razem (sąsiedzi).
 * Nowa nazwa: Plan.cwiczenie, a w Logu cwiczenie zapisanych serii tego ćwiczenia (bez zamiany: tam cwiczenie = zamiennik).
 * next (tylko trener) = nowa nazwa także w kolejnych tygodniach tej jednostki w tym bloku, niezrobionych, po starej nazwie.
 */
const UNIT_NAME_MAX = 80;
/**
 * Czysta funkcja: e = {week, day, seq?: [nr w nowej kolejności], names?: [{order, name}], next?}; done = unitsDone_,
 * logged = {nr: 1} ćwiczeń jednostki z wpisem w Logu → {error} albo {set: [[indeks wiersza Planu, {kolumna: wartość}]],
 * logRen: [{order, name}] (wiersze Logu tej jednostki), rows: [{order (stary nr), to (nowy nr), name, pos? (kolejnosc albo '')}], n, weeks}.
 */
function unitEdit_(plan, done, logged, clientId, e, trainer) {
  e = e || {}; logged = logged || {}; done = done || {};
  const week = Number(e.week), day = String(e.day === undefined || e.day === null ? '' : e.day).trim();
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const mine = []; (plan || []).forEach((r, i) => { if (lc(r.klient) === clientId) mine.push({ r, i }); });
  const cur = mine.filter(x => Number(x.r.tydzien) === week && String(x.r.jednostka).trim() === day && !removed_(x.r));
  if (!(week >= 0) || !day || !cur.length) return { error: 'Nie ma takiej jednostki w planie.' };
  if (!trainer && !cur.every(x => own_(x.r))) return { error: 'Kolejność i nazwy zmienisz tylko we własnym treningu.' };
  const byNr = {}; cur.forEach(x => { byNr[Number(x.r.nr)] = x; });
  const set = {}, rows = {}, put = (x, col, v) => { (set[x.i] = set[x.i] || {})[col] = v; return true; };
  const row = x => rows[x.i] = rows[x.i] || { order: Number(x.r.nr), to: Number(x.r.nr), name: String(x.r.cwiczenie).trim() };
  let n = 0;
  if (e.seq !== undefined && e.seq !== null) {
    const seq = [].concat(e.seq).map(Number), slots = cur.map(x => Number(x.r.nr)).sort((a, b) => a - b);
    if (seq.length !== slots.length || new Set(seq).size !== seq.length || seq.some(o => !byNr[o])) return { error: 'Lista ćwiczeń się zmieniła – odśwież i spróbuj jeszcze raz.' };
    const order = seq.map(o => byNr[o]);
    // obwód: ćwiczenia z tą samą literą dalej obok siebie
    const seen = {}; let prev = '';
    for (const x of order) { const c = circuit_(x.r.obwod); if (c && c !== prev && seen[c]) return { error: 'Obwód ' + c + ' musi zostać razem.' }; if (c) seen[c] = 1; prev = c; }
    // jednostka z kolumną kolejnosc albo przesunięte ćwiczenie z wpisem w Logu: nr zostają, kolejność w kolumnie (posOf_)
    const byPos = cur.some(x => !blank_(x.r.kolejnosc)) || order.some((x, k) => logged[Number(x.r.nr)] && Number(x.r.nr) !== slots[k]);
    if (byPos) {
      const inNr = order.every((x, k) => Number(x.r.nr) === slots[k]);
      order.forEach((x, k) => { const v = inNr ? '' : k + 1; if (String(x.r.kolejnosc === undefined || x.r.kolejnosc === null ? '' : x.r.kolejnosc).trim() !== String(v)) { put(x, 'kolejnosc', v); n++; } row(x).pos = v; });
    } else for (let k = 0; k < order.length; k++) {
      const x = order[k], to = slots[k];
      if (Number(x.r.nr) === to) continue;
      put(x, 'nr', to); row(x).to = to; n++;
    }
  }
  const weeks = {}; let later = [];
  if (e.next && trainer) {
    const blok = lc(cur[0].r.blok);
    later = mine.filter(x => Number(x.r.tydzien) > week && String(x.r.jednostka).trim() === day && lc(x.r.blok) === blok && !own_(x.r) && !removed_(x.r) && !done[doneKey_(clientId, x.r.tydzien, day)]);
  }
  const logRen = [];
  for (const ch of [].concat(e.names || [])) {
    const x = byNr[Number(ch && ch.order)];
    if (!x) return { error: 'Nie ma takiego ćwiczenia w jednostce.' };
    const name = String(ch.name === undefined || ch.name === null ? '' : ch.name).trim().replace(/\s+/g, ' ');
    if (!name) return { error: 'Nazwa ćwiczenia nie może być pusta.' };
    if (name.length > UNIT_NAME_MAX) return { error: 'Nazwa: najwyżej ' + UNIT_NAME_MAX + ' znaków.' };
    const old = String(x.r.cwiczenie).trim();
    if (name === old) continue;
    exRename_(put, x, name); row(x).name = name; n++;
    if (logged[Number(x.r.nr)]) logRen.push({ order: Number(x.r.nr), name });
    later.filter(y => lc(y.r.cwiczenie) === lc(old)).forEach(y => { exRename_(put, y, name); weeks[Number(y.r.tydzien)] = 1; });
  }
  return { set: Object.keys(set).map(i => [Number(i), set[i]]), logRen, rows: Object.keys(rows).map(k => rows[k]), n, weeks: Object.keys(weeks).map(Number).sort((a, b) => a - b) };
}

/** API: kolejność i nazwy ćwiczeń jednostki (unitEdit_). Klient: własny trening; trener (tryb „Prowadź”): każda jednostka. */
function editUnit(key, e) {
  const client = mustClient_(key);
  if (!LIVE_ && !client.own) throw new Error('Własne treningi są wyłączone – zapytaj trenera.');
  e = e || {};
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const plan = tableOf_('Plan'), log = pgTable_('Log', DONE_LOG_COLS);
    const logged = {};
    log.forEach(l => { if (String(l.klient).trim().toLowerCase() === client.id && Number(l.tydzien) === Number(e.week) && String(l.jednostka).trim() === String(e.day).trim()) logged[Number(l.nr_cw)] = 1; });
    const done = e.next && LIVE_ ? unitsDone_(plan, pgTable_('Sesje', ['klient', 'tydzien', 'jednostka']), log) : {};
    const names = LIVE_ ? exCanonNames_(e.names, cwRowsCached_) : { list: e.names };   // trener: alias = nazwa z bazy, spoza bazy = ostrzeżenie
    const res = unitEdit_(plan, done, logged, client.id, Object.assign({}, e, { names: names.list }), LIVE_);
    if (res.error) throw new Error(res.error);
    if (res.set.length) trPlanSet_(res.set);
    if (res.logRen.length) logRename_(client.id, Number(e.week), String(e.day).trim(), res.logRen);
    return Object.assign({ ok: true, n: res.n, rows: res.rows, weeks: res.weeks }, names.warn && names.warn.length ? { warn: names.warn } : {});
  } finally { lock.releaseLock(); }
}

/** nowa nazwa ćwiczenia w zapisanych seriach (Log.cwiczenie); serie z zamianą zostają (tam cwiczenie = zamiennik) */
function logRename_(clientId, week, day, list) {
  const out = list.map(x => ({ order: x.order, week: x.week === undefined ? week : x.week, n: 0, skipped: 0 }));
  const sh = sheet_('Log', LOG_HEADERS), last = sh.getLastRow();
  if (last < 2) return out;
  const v = sh.getRange(2, 1, last - 1, LOG_HEADERS.length).getValues(), ci = LOG_HEADERS.indexOf('cwiczenie'), zi = LOG_HEADERS.indexOf('zamiana');
  list.forEach((x, k) => {
    const pre = [clientId, out[k].week, day, x.order].join('|') + '|';
    v.forEach((r, i) => {
      if (String(r[0]).indexOf(pre) !== 0) return;
      if (String(r[zi] === undefined || r[zi] === null ? '' : r[zi]).trim()) { out[k].skipped++; return; }
      if (String(r[ci]).trim() === x.name) return;
      sh.getRange(i + 2, ci + 1).setValue(plain_(x.name)); out[k].n++;
    });
  });
  return out;
}
/** nowe ćwiczenie w wierszu Planu: nazwa, a grupa i zamienniki starego znikają (wracają z bazy); put(x, kolumna, wartość) → true, gdy zmiana */
function exRename_(put, x, name) {
  if (!put(x, 'cwiczenie', name)) return false;
  ['grupa', 'zamienniki'].forEach(k => { if (!blank_(x.r[k])) put(x, k, ''); });
  return true;
}
/** nazwy wpisane przez trenera [{…, name}] → alias zamieniony na nazwę z bazy; spoza bazy: warn i unknown z propozycjami (exWarn_) */
function exCanonNames_(list, cwRows) {
  const has = x => x && x.name !== undefined && x.name !== null && String(x.name).trim();
  list = [].concat(list || []);
  if (!list.some(has)) return { list: list };
  const cw = cwRows(), ix = exIndex_(cw), warn = [], unknown = [];
  const out = list.map(x => {
    if (!has(x)) return x;
    const raw = String(x.name).trim().replace(/\s+/g, ' '), hit = ix.k[exKey_(raw)], name = hit ? hit.name : raw;
    exWarn_(ix, name, m => cwPropozycje_(cw, m, 3), warn, unknown);
    return Object.assign({}, x, { name: name });
  });
  return { list: out, warn: warn, unknown: unknown };
}

/** Dopisuje wiersze na końcu Planu (format tekstowy dat, powtórzeń i kg ustawiony przed zapisem). */
function planAppend_(sh, h, rows) {
  const start = sh.getLastRow() + 1;
  ['data', 'powt', 'kg', 'tempo'].forEach(k => { if (h.indexOf(k) >= 0) sh.getRange(start, h.indexOf(k) + 1, rows.length, 1).setNumberFormat('@'); });
  sh.getRange(start, 1, rows.length, h.length).setValues(plainRows_(rows.map(r => h.map(k => r[k] === undefined || r[k] === null ? '' : r[k]))));
}

const OWN_MAX = 20;
const LED_TITLE = 'Trening z trenerem';
const SETS_MAX = 40;   // górny limit serii ćwiczenia (EMOM 20+ rund)

/**
 * Czysta funkcja: wiersze Planu dla własnej jednostki → {rows} albo {error}. u = {week, day, date, title, exercises: [{name, sets, reps, kg}]}.
 * plan = wiersze Planu tego klienta (do sprawdzenia, że jednostka o tej nazwie nie jest jednostką trenera, i do bloku).
 */
function ownRows_(clientId, u, plan, trainer) {
  u = u || {};
  const week = Number(u.week), day = String(u.day || '').trim(), date = String(u.date || ''), led = trainer === 'P';
  // trener: trening prowadzony P<n> (Plan.zrodlo „prowadzony”, poza planem) albo dawna jednostka planu T<n> („trener”); klient: własny trening W<n>
  if (!(week >= 1) || !(led ? LED_DAY : trainer ? /^T\d{1,3}$/ : /^W\d{1,3}$/).test(day)) return { error: 'Zła jednostka.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Zła data.' };
  const mine = (plan || []).filter(r => String(r.klient).toLowerCase() === clientId);
  if (mine.some(r => Number(r.tydzien) === week && String(r.jednostka) === day && (led ? !led_(r) : trainer ? zr_(r) !== 'trener' : !own_(r)))) return { error: trainer ? 'Taka jednostka już jest w planie.' : 'Ta jednostka jest w planie trenera.' };
  const ex = [].concat(u.exercises || []).map(e => ({ name: String(e && e.name || '').trim().replace(/\s+/g, ' ').slice(0, 80),
    sets: Math.round(Number(e && e.sets)), reps: String(e && e.reps === undefined ? '' : e.reps).trim().slice(0, 12), kg: e && e.kg, circuit: circuit_(e && e.circuit),
    tempo: e && !blank_(e.tempo) ? tempoNorm_(e.tempo) : { t: '' }, x: tplExtra_(e) })).filter(e => e.name);
  if (!ex.length) return { error: 'Dodaj co najmniej jedno ćwiczenie.' };
  const tbad = ex.find(e => e.tempo.err);
  if (tbad) return { error: tbad.name + ': ' + tbad.tempo.err };
  if (ex.length > OWN_MAX) return { error: 'Najwyżej ' + OWN_MAX + ' ćwiczeń.' };
  if (ex.some(e => !(e.sets >= 1 && e.sets <= SETS_MAX) || !e.reps)) return { error: 'Serie 1–' + SETS_MAX + ' i powtórzenia przy każdym ćwiczeniu.' };
  const same = mine.filter(r => Number(r.tydzien) === week && !offPlan_(r)), blok = led ? '' : same.length ? String(same[0].blok || '') : String((mine.filter(r => !offPlan_(r)).pop() || {}).blok || '');
  const tt = String(u.title || '').trim().slice(0, 40), title = led ? tt || LED_TITLE : trainer ? tt || 'Trening' : 'Własny' + (tt ? ' · ' + tt : '');
  // obwód tylko dla sąsiadów pod tą samą literą; pojedyncze ćwiczenie z literą = zwykłe
  const solo = (e, i) => !(ex[i - 1] && ex[i - 1].circuit === e.circuit) && !(ex[i + 1] && ex[i + 1].circuit === e.circuit);
  return { rows: ex.map((e, i) => {
    const kg = e.kg === undefined || e.kg === null || String(e.kg).trim() === '' ? '' : (isFinite(Number(String(e.kg).replace(',', '.'))) ? Number(String(e.kg).replace(',', '.')) : String(e.kg).slice(0, KG_TXT_MAX));
    return { klient: clientId, tydzien: week, jednostka: day, tytul: title, data: date, nr: i + 1, cwiczenie: e.name, prio: 'A',
      serie: e.sets, powt: e.reps, procent: '', kg: kg, rpe_max: '', uwagi: '', dod_serie: '', drop: '', grupa: '', zamienniki: '', blok: blok, zrodlo: led ? 'prowadzony' : trainer ? 'trener' : 'klient', obwod: e.circuit && !solo(e, i) ? e.circuit : '', tempo: e.tempo.t || '', tryb: e.x.mode || '' };
  }) };
}

/** API: zapis (albo poprawka) własnej jednostki. Cała lista ćwiczeń za każdym razem; zrobione serie zostają w Logu. */
function addOwnUnit(key, u) {
  const client = mustClient_(key);
  if (!client.own && !LIVE_) throw new Error('Własne treningi są wyłączone – zapytaj trenera.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d0 = String(u && u.day || ''), plan = tableOf_('Plan');
    // trener: trening prowadzony P<n> (starsza aplikacja: jednostka planu T<n>); własny trening klienta (W<n>) jak zwykle
    const res = ownRows_(client.id, u, plan, LIVE_ && LED_DAY.test(d0) ? 'P' : LIVE_ && /^T\d/.test(d0));
    if (res.error) throw new Error(res.error);
    const day = String(u.day).trim(), week = Number(u.week);
    ownWrite_(client.id, week, day, res.rows);
    return { ok: true, rows: res.rows.length };
  } finally { lock.releaseLock(); }
}

/** Czysta funkcja: Przegląd – własne treningi klienta z ostatnich dni → „Ramiona 16.10; Własny 18.10”. */
function ownRecent_(plan, ses, clientId, today, days, localDay) {
  const key = (...a) => a.map(String).join('|'), AD = unitDates_(ses, localDay), T = {}, out = [];
  (plan || []).forEach(r => { if (own_(r) && String(r.klient).toLowerCase() === clientId) T[key(clientId, r.tydzien, r.jednostka)] = String(r.tytul || '').replace(/^Własny( · )?/, '') || 'Własny'; });
  Object.keys(T).forEach(u => {
    const d = AD[u]; if (!d) return;
    const ago = Math.round((Date.parse(today) - Date.parse(d)) / 864e5);
    if (ago >= 0 && ago < days) out.push([d, T[u] + ' ' + d.slice(8, 10) + '.' + d.slice(5, 7)]);
  });
  return out.sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]).join('; ');
}

/* ---------- pamięć podręczna zakładki Ćwiczenia (ok. 1400 wierszy czytanych przy każdym otwarciu aplikacji) ----------
 * Trzymamy zwięzłe wiersze w CacheService (kawałki po ok. 90 KB, limit Google to 100 KB na klucz) na CW_TTL sekund.
 * Czyszczą ją: Wczytaj bazę / Uzupełnij listę ćwiczeń i każda ręczna edycja zakładki (onEdit).
 */
const CW_TTL = 21600, CW_CHUNK = 90000;
function cwRowsCached_() {
  const c = CacheService.getScriptCache();
  try {
    const n = Number(c.get('cw_n'));
    if (n > 0) {
      const parts = c.getAll(Array.from({ length: n }, (_, i) => 'cw_' + i)), s = Array.from({ length: n }, (_, i) => parts['cw_' + i]);
      if (s.every(x => typeof x === 'string')) return JSON.parse(s.join('')).map(a => Object.fromEntries(CW_HEADERS.map((h, i) => [h, a[i]])));
    }
  } catch (e) { /* uszkodzona pamięć: czytamy arkusz */ }
  const rows = tableOf_('Ćwiczenia');
  try {
    const s = JSON.stringify(rows.map(r => CW_HEADERS.map(h => r[h] === undefined || r[h] === null ? '' : r[h]))), put = {};
    for (let i = 0; i * CW_CHUNK < s.length; i++) put['cw_' + i] = s.slice(i * CW_CHUNK, (i + 1) * CW_CHUNK);
    put.cw_n = String(Object.keys(put).length);
    c.putAll(put, CW_TTL);
  } catch (e) { /* za duże albo usługa niedostępna: bez pamięci */ }
  return rows;
}
function cwCacheClear_() { try { CacheService.getScriptCache().remove('cw_n'); } catch (e) {} }

/** Prosty wyzwalacz: ręczna edycja zakładki Ćwiczenia czyści pamięć podręczną (link, alias, glowna widać od razu). */
function onEdit(e) {
  try { if (e && e.range && e.range.getSheet().getName() === 'Ćwiczenia') cwCacheClear_(); } catch (err) {}
}

/** API: lista nazw do wyszukiwarki własnego treningu (osobno, żeby nie obciążać każdego otwarcia aplikacji). */
function getExNames(key) {
  const client = mustClient_(key);
  return client.own || client.swap === 'DOWOLNA' ? exNames_(cwRowsCached_()) : [];   // własny trening i zamiana DOWOLNA
}

/* ---------- błędy z aplikacji klienta → zakładka „Błędy” ---------- */
const ERR_HEADERS = ['kiedy', 'klient', 'rodzaj', 'opis', 'wersja', 'urzadzenie'];
const ERR_KINDS = ['js', 'zapis', 'kolejka', 'film'];
/** Czysta funkcja: zgłoszenie z aplikacji → wiersz zakładki Błędy (przycięte pola, znany rodzaj) albo null. */
function errRow_(clientId, e, now) {
  e = e || {};
  const kind = ERR_KINDS.indexOf(String(e.kind)) >= 0 ? String(e.kind) : 'js';
  const msg = String(e.msg === undefined || e.msg === null ? '' : e.msg).replace(/\s+/g, ' ').trim().slice(0, 400);
  if (!msg) return null;
  return [now, clientId, kind, msg, String(e.ver || '').slice(0, 20), String(e.ua || '').replace(/\s+/g, ' ').slice(0, 120)];
}
/** API: zgłoszenie błędu (aplikacja wysyła najwyżej kilka dziennie). */
function logError(key, e) {
  const client = mustClient_(key), row = errRow_(client.id, e, new Date());
  if (!row) return { ok: false };
  const sh = sheet_('Błędy', ERR_HEADERS);
  sh.appendRow(plainRow_(row));
  if (sh.getLastRow() > 3001) sh.deleteRows(2, sh.getLastRow() - 3001);       // najwyżej 3000 ostatnich wpisów
  return { ok: true };
}
/** Czysta funkcja: Przegląd – zgłoszenia klienta z ostatnich dni → „2× zapis, 1× film”. */
function errRecent_(errs, clientId, today, days) {
  const n = {}, t = Date.parse(today);
  (errs || []).forEach(r => {
    if (String(r.klient).toLowerCase() !== clientId) return;
    const d = r.kiedy instanceof Date ? r.kiedy.getTime() : Date.parse(r.kiedy);
    if (!(t - d < days * 864e5) || d - t > 864e5) return;
    n[r.rodzaj] = (n[r.rodzaj] || 0) + 1;
  });
  return Object.keys(n).sort().map(k => n[k] + '× ' + k).join(', ');
}

/** Własny trening bez przepisywania całej zakładki Plan: usuwa wiersze tej jednostki i dopisuje nowe na końcu. */
function ownWrite_(clientId, week, day, rows) {
  const sh = SpreadsheetApp.getActive().getSheetByName('Plan');
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
  PLAN_HEADERS.forEach(k => { if (h.indexOf(k) < 0) { sh.getRange(1, h.length + 1).setValue(plain_(k)); h.push(k); } });   // brakujące kolumny (np. zrodlo)
  const n = sh.getLastRow() - 1, ci = h.indexOf('klient'), wi = h.indexOf('tydzien'), di = h.indexOf('jednostka');
  if (n > 0) {
    const v = sh.getRange(2, 1, n, h.length).getValues(), hit = [];
    v.forEach((r, i) => { if (String(r[ci]).toLowerCase() === clientId && Number(r[wi]) === week && String(r[di]) === day) hit.push(i + 2); });
    for (let i = hit.length - 1; i >= 0;) {                                   // od dołu, ciągłymi blokami
      let j = i; while (j > 0 && hit[j - 1] === hit[j] - 1) j--;
      sh.deleteRows(hit[j], i - j + 1); i = j - 1;
    }
  }
  planAppend_(sh, h, rows);
}

/* ---------- łączenie ćwiczeń w obwód po fakcie (28.11.2026) ----------
 * Klient: „⋯ → Połącz z poprzednim / Rozłącz z poprzednim” we własnym treningu (setObwod). Trener: narzędzie MCP „polacz” (trObwod, Trener.gs).
 * Zmienia tylko kolumnę `obwod`. Reguła jak w aplikacji (lib circuitLink): poprzednie ma literę → nowe ją przejmuje, nie ma → oba
 * pierwsza wolna litera w jednostce; rozłączenie = od tego ćwiczenia w dół nowa litera, zostaje jedno ćwiczenie = bez litery; EMOM nigdy.
 */
const emomRow_ = r => /^EMOM$/i.test(String(r && r.mode || '').trim()) || /^\s*EMOM\b/i.test(String(r && r.name || ''));
/** Czysta funkcja (= lib circuitLink): exs = [{order, circuit, mode?, name?}] w kolejności jednostki → [{order, circuit}] tylko zmienione. */
function circuitLink_(exs, order, on) {
  const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const a = (exs || []).map(x => ({ order: x.order, c: emomRow_(x) ? '' : String(x.circuit || '') })), i = a.findIndex(x => x.order === order);
  if (i < 1 || (on && (emomRow_(exs[i]) || emomRow_(exs[i - 1])))) return [];
  const was = a.map(x => x.c), fresh = () => AZ.find(c => !a.some(x => x.c === c)) || 'Z';
  if (on) {
    const A = a[i - 1].c || a[i].c || fresh(), M = a[i].c;
    a[i - 1].c = A; for (let j = i; j < a.length && (j === i || (M && was[j] === M)); j++) a[j].c = A;
  } else if (a[i].c && a[i].c === a[i - 1].c) {
    const M = a[i].c, N = fresh();
    for (let j = i; j < a.length && was[j] === M; j++) a[j].c = N;
  }
  const same = (j, c) => !!a[j] && a[j].c === c;
  return a.map((x, j) => ({ order: x.order, circuit: x.c && (same(j - 1, x.c) || same(j + 1, x.c)) ? x.c : '', was: was[j] }))
    .filter(x => x.circuit !== x.was).map(x => ({ order: x.order, circuit: x.circuit }));
}
/**
 * Czysta funkcja: połączenie / rozłączenie w jednostce → {error} albo {set: [[indeks wiersza Planu od 0, {obwod}]], ch: [{nr, cwiczenie, obwod, bylo}], unit: [{nr, cwiczenie, obwod}]}.
 * p = {week, day, order, on} (klient: jedno ćwiczenie z poprzednim) albo {week, day, nrs: [..], off} (trener: kilka sąsiednich naraz).
 * who = 'klient': tylko własny trening klienta (zrodlo = klient) i tylko niezakończony (bez wpisu w Sesjach); 'trener': każda jednostka.
 */
function obwodEdit_(plan, ses, clientId, p, who) {
  p = p || {};
  const week = Number(p.week), day = String(p.day === undefined || p.day === null ? '' : p.day).trim(), lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const cur = []; (plan || []).forEach((r, i) => { if (lc(r.klient) === clientId && Number(r.tydzien) === week && String(r.jednostka).trim() === day && !removed_(r)) cur.push({ r, i }); });
  if (!(week >= 1) || !day || !cur.length) return { error: 'Nie ma takiej jednostki w planie.' };
  cur.sort((a, b) => Number(a.r.nr) - Number(b.r.nr));
  if (who === 'klient') {
    if (!cur.every(x => own_(x.r))) return { error: 'Łączyć ćwiczenia możesz tylko we własnym treningu. W planie trenera zmienia je trener.' };
    if ((ses || []).some(s => lc(s.klient) === clientId && Number(s.tydzien) === week && String(s.jednostka).trim() === day)) return { error: 'Ten trening jest już zakończony.' };
  }
  const st = cur.map(x => ({ order: Number(x.r.nr), circuit: circuit_(x.r.obwod), mode: x.r.tryb, name: x.r.cwiczenie }));
  const nameOf = o => String((cur.find(x => Number(x.r.nr) === o) || {}).r.cwiczenie || '');
  const apply = (o, on) => circuitLink_(st, o, on).forEach(c => { st.find(x => x.order === c.order).circuit = c.circuit; });
  const pos = o => st.findIndex(x => x.order === o);
  if (p.nrs !== undefined) {
    const nrs = [...new Set([].concat(p.nrs || []).map(Number))];
    const bad = nrs.find(o => pos(o) < 0); if (bad !== undefined) return { error: 'Nie ma takiego ćwiczenia w jednostce (nr ' + bad + ').' };
    nrs.sort((a, b) => pos(a) - pos(b));
    if (p.off) { if (!nrs.length) return { error: 'Podaj numery ćwiczeń do rozłączenia.' }; nrs.forEach(o => { apply(o, false); const nx = st[pos(o) + 1]; if (nx) apply(nx.order, false); }); }
    else {
      if (nrs.length < 2) return { error: 'Do połączenia potrzeba co najmniej 2 ćwiczeń (nr).' };
      if (nrs.some((o, k) => k && pos(o) !== pos(nrs[k - 1]) + 1)) return { error: 'Połączyć można tylko sąsiednie ćwiczenia (kolejne numery w jednostce); najpierw zmień kolejność.' };
      const em = nrs.find(o => emomRow_(st[pos(o)])); if (em !== undefined) return { error: nameOf(em) + ': EMOM nie łączy się w obwód.' };
      nrs.slice(1).forEach(o => apply(o, true));
    }
  } else {
    const o = Number(p.order); if (pos(o) < 0) return { error: 'Nie ma takiego ćwiczenia w jednostce.' };
    if (pos(o) < 1) return { error: 'Pierwszego ćwiczenia nie ma z czym połączyć.' };
    if (p.on && (emomRow_(st[pos(o)]) || emomRow_(st[pos(o) - 1]))) return { error: 'EMOM nie łączy się w obwód.' };
    apply(o, !!p.on);
  }
  const set = [], ch = [];
  cur.forEach((x, k) => { const was = circuit_(x.r.obwod), now = st[k].circuit;
    if (was !== now) { set.push([x.i, { obwod: now }]); ch.push({ nr: st[k].order, cwiczenie: String(x.r.cwiczenie), obwod: now, bylo: was }); } });
  return { set, ch, unit: st.map(x => ({ nr: x.order, cwiczenie: String(x.name), obwod: x.circuit })) };
}
/* ---------- EMOM jako tryb zwykłego ćwiczenia (22.12.2026) ----------
 * „⋯ → Zrób z tego EMOM / Zwykłe serie”: tylko Plan.tryb. Nazwa z „EMOM …” z przodu (dawny sposób) traci ten przedrostek, także w zapisanych
 * seriach, bo z nim ćwiczenie nie trafia w bazę (brak filmu, partii i historii). Serie w Logu zostają bez zmian.
 */
const emomName_ = n => { const t = String(n || '').trim(); return t.replace(/^EMOM\b[\s:·–-]*/i, '').trim() || t; };   // = lib emomName
/** Czysta: p = {week, day, order, on}; trainer = każda jednostka, klient tylko własny trening → {error} albo {set, name, ren} (ren = nazwa zmieniona). */
function emomEdit_(plan, clientId, p, trainer) {
  p = p || {};
  const week = Number(p.week), day = String(p.day === undefined || p.day === null ? '' : p.day).trim(), order = Number(p.order);
  const i = (plan || []).findIndex(r => String(r.klient).trim().toLowerCase() === clientId && Number(r.tydzien) === week && String(r.jednostka).trim() === day && Number(r.nr) === order && !removed_(r));
  if (i < 0) return { error: 'Nie ma takiego ćwiczenia w jednostce.' };
  const r = plan[i];
  if (!trainer && !own_(r)) return { error: 'EMOM włączysz tylko we własnym treningu. W planie trenera zmienia go trener.' };
  if (p.on && circuit_(r.obwod)) return { error: 'EMOM nie łączy się w obwód. Najpierw rozłącz ćwiczenia.' };
  const was = String(r.cwiczenie).trim(), name = emomName_(was), o = { tryb: p.on ? 'EMOM' : '' };
  if (name !== was) o.cwiczenie = name;
  return { set: [[i, o]], name: name, ren: name !== was };
}
/** API: EMOM włącz / wyłącz przy jednym ćwiczeniu. p = {week, day, order, on}; także w zakończonym treningu (zmienia tylko sposób pokazania). */
function setEmom(key, p) {
  const client = mustClient_(key);
  if (!LIVE_) ledGuard_(p && p.day);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const res = emomEdit_(tableOf_('Plan'), client.id, p, LIVE_);
    if (res.error) throw new Error(res.error);
    trPlanSet_(res.set);
    if (res.ren) logRename_(client.id, Number(p.week), String(p.day).trim(), [{ order: Number(p.order), name: res.name }]);
    return { ok: true, name: res.name };
  } finally { lock.releaseLock(); }
}
/* ---------- serie, powt., kg i tryb we własnym treningu (30.12.2026) ----------
 * „⋯ → Zmień serie, powt., kg…” i okno po zamianie. Reguły pól i trybu jak w „Prowadź” (trPlanEdit_ z live: nie mniej serii niż zapisane),
 * ale tylko własny trening klienta i tylko przed „Zakończ i zapisz”.
 */
const OWN_EX_F = ['sets', 'reps', 'kg', 'mode'];
/** Czysta: p = {week, day, order, sets?, reps?, kg?, mode?} → {error} albo wynik trPlanEdit_. */
function ownExEdit_(plan, ses, log, clientId, p) {
  p = p || {};
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase(), week = Number(p.week), day = String(p.day === undefined || p.day === null ? '' : p.day).trim();
  const unit = r => lc(r.klient) === clientId && Number(r.tydzien) === week && String(r.jednostka).trim() === day, cur = (plan || []).filter(unit);
  if (!cur.length) return { error: 'Nie ma takiego treningu.' };
  if (!cur.every(own_)) return { error: 'Serie, powtórzenia i kg zmienisz tylko we własnym treningu.' };
  if ((ses || []).some(unit)) return { error: 'Ten trening jest już zakończony.' };
  const ch = { order: Number(p.order) }; OWN_EX_F.forEach(f => { if (f in p) ch[f] = p[f]; });
  return trPlanEdit_(plan, ses, log, clientId, { week: week, day: day, live: true, ex: [ch] });
}
/** API (klient): jedno ćwiczenie własnego treningu. */
function editOwn(key, p) {
  const client = mustClient_(key);
  if (!client.own) throw new Error('Własne treningi są wyłączone – zapytaj trenera.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const res = ownExEdit_(tableOf_('Plan'), pgTable_('Sesje', ['klient', 'tydzien', 'jednostka']), pgTable_('Log', DONE_LOG_COLS), client.id, p);
    if (res.error) throw new Error(res.error);
    trPlanSet_(res.set);
    if (res.ren.length) logRename_(client.id, Number(p.week), String(p.day).trim(), res.ren);
    return { ok: true, n: res.n };
  } finally { lock.releaseLock(); }
}
/** API (klient): połącz ćwiczenie z poprzednim albo rozłącz je, we własnym niezakończonym treningu. p = {week, day, order, on}. */
function setObwod(key, p) {
  const client = mustClient_(key);
  ledGuard_(p && p.day);
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const res = obwodEdit_(tableOf_('Plan'), pgTable_('Sesje', ['klient', 'tydzien', 'jednostka']), client.id, p, 'klient');
    if (res.error) throw new Error(res.error);
    trPlanSet_(res.set);
    return { ok: true, rows: res.unit };
  } finally { lock.releaseLock(); }
}

/* ---------- alert mailowy: raz dziennie rano, tylko gdy pojawił się nowy czerwony sygnał ---------- */
/**
 * Czysta funkcja: wiersze Przeglądu + podpis poprzedniego alertu → {send, subject, body, sig}.
 * Mail idzie tylko, gdy któryś klient ma czerwony sygnał, którego nie było w poprzednim alercie (ten sam ból nie wraca co rano).
 * sig = aktualne czerwone sygnały („klient|sygnał”, po jednym w wierszu) do zapamiętania we właściwości skryptu ALERT_SIG.
 */
function alertMail_(ov, prev, url, disk) {
  const ix = k => PRZ_HEADERS.indexOf(k), old = String(prev || '').split('\n'), sig = [], fresh = [], rest = [];
  if (disk && disk.low) {   // mało miejsca na Dysku (dyskStan_, Kopia.gs): ten sam mechanizm „nowy sygnał” co u klientów
    sig.push('_dysk|low');
    (old.indexOf('_dysk|low') < 0 ? fresh : rest).push('• Dysk Google: zostało ' + (Math.round(disk.free / 1024 / 1024 / 102.4) / 10).toString().replace('.', ',') + ' GB wolnego. Pełny Dysk = filmy klientów i kopie arkusza przestają się zapisywać.');
  }
  (ov || []).forEach(r => {
    const n = Number(r[ix('czerwone')]) || 0; if (!n) return;
    const all = String(r[ix('do_reakcji')]).split('; '), red = all.slice(0, n), keys = red.map(s => r[ix('klient')] + '|' + s);
    keys.forEach(k => sig.push(k));
    const line = '• ' + (r[ix('imie')] || r[ix('klient')]) + ': ' + red.join('; ') + (all.length > n ? '\n   poza tym: ' + all.slice(n).join('; ') : '');
    (keys.some(k => old.indexOf(k) < 0) ? fresh : rest).push(line);
  });
  if (!fresh.length) return { send: false, subject: '', body: '', sig: sig.join('\n') };
  const dk = fresh[0].indexOf('• Dysk Google') === 0 ? 1 : 0, n = fresh.length - dk, word = n === 1 ? 'klient' : 'klientów';
  return { send: true, sig: sig.join('\n'), subject: 'Trening: ' + (n ? n + ' ' + word + ' do reakcji' + (dk ? ', mało miejsca na Dysku' : '') : 'mało miejsca na Dysku'),
    body: 'Nowe sygnały do reakcji:\n' + fresh.join('\n') + (rest.length ? '\n\nBez zmian od poprzedniego alertu:\n' + rest.join('\n') : '') +
      '\n\nSzczegóły w zakładce Przegląd' + (url ? ':\n' + url : '.') +
      '\n\nTo flagi do Twojej decyzji, nie diagnoza. Adres zmienisz albo wyłączysz w menu Trening → Ustaw adres alertu.' };
}

/** Wołane tylko z porannego wyzwalacza. Adres: właściwość skryptu ALERT_EMAIL (pusta = alert wyłączony). */
function alertRano_(ov) {
  const props = PropertiesService.getScriptProperties(), to = String(props.getProperty('ALERT_EMAIL') || '').trim();
  if (!to) return;
  const m = alertMail_(ov, props.getProperty('ALERT_SIG'), SpreadsheetApp.getActive().getUrl(), dysk_());
  if (m.send) MailApp.sendEmail(to, m.subject, m.body);
  props.setProperty('ALERT_SIG', m.sig.slice(0, 8000));
}

/** Menu Trening → Ustaw adres alertu: zapisuje adres we właściwościach skryptu (nie w arkuszu ani w repozytorium). */
function ustawAlert() {
  const ui = SpreadsheetApp.getUi(), props = PropertiesService.getScriptProperties(), cur = String(props.getProperty('ALERT_EMAIL') || '').trim();
  const r = ui.prompt('Alert mailowy', 'Adres, na który ok. 5:00 przyjdzie mail, gdy klient ma nowy czerwony sygnał (ból > 3/10, ≥ 2 FAIL w ćwiczeniu, dyspozycja „Zmęczenie”). ' +
    'Puste pole = alert wyłączony.\n\nTeraz: ' + (cur || 'wyłączony'), ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const v = r.getResponseText().trim();
  if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { alert_('Alert mailowy', 'To nie wygląda na adres e-mail. Nic nie zmieniono.'); return; }
  if (v) props.setProperty('ALERT_EMAIL', v); else props.deleteProperty('ALERT_EMAIL');
  props.deleteProperty('ALERT_SIG');
  const left = MailApp.getRemainingDailyQuota();
  alert_('Alert mailowy', v ? 'Zapisano. Mail przyjdzie rano tylko wtedy, gdy pojawi się nowy czerwony sygnał (dzienny limit wysyłki: ' + left + ').' : 'Alert wyłączony.');
}

/* ---------- komentarze trenera do filmów (Dysk Google) → Log.komentarz_dysk ----------
 * Trener komentuje film klienta na Dysku (komentarz przypięty do czasu w filmie). Skrypt co ok. 30 min i z menu
 * „Pobierz komentarze” przepisuje komentarze do kolumny komentarz_dysk przy serii z tym filmem; aplikacja pokazuje je
 * klientowi przy następnym otwarciu. Ręczne uwagi trener wpisuje w komentarz_trenera (Log albo Sesje) – skrypt ich nie rusza.
 */
const KOM_DNI = 30;
const fileIdOf_ = link => { const m = /\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/.exec(String(link || '')); return m ? (m[1] || m[2]) : ''; };
// „0:05” albo z dziesiątymi „0:05,1” (jak „Wstaw chwilę” w panelu), gdy kotwica nie jest pełną sekundą
const mmss_ = s => { s = Math.round(Math.max(0, s) * 10) / 10; const m = Math.floor(s / 60), x = Math.round((s - m * 60) * 10) / 10, f = Math.round(x * 10) % 10;
  return m + ':' + ('0' + Math.floor(x)).slice(-2) + (f ? ',' + f : ''); };

/**
 * Czysta funkcja: kotwica komentarza Dysku → sekunda filmu albo null. Dysk zapisuje czas filmu jako tablicę
 * [null, null, null, id, null, [[sekundy, nanosekundy]]] (ustalone na prawdziwym komentarzu, 13.10.2026). Dla innych zapisów szukamy pierwszej wartości pod kluczem z „time / start / offset / sec / ms”: liczba (ms, gdy klucz mówi o ms albo
 * wartość > 36000), „15s”, „15.2s”, „0:15”, „PT15S”.
 */
function anchorSec_(anchor) {
  let o = anchor;
  if (typeof anchor === 'string') { try { o = JSON.parse(anchor); } catch (e) { return null; } }
  if (Array.isArray(o)) {                                                      // Dysk, film: [null, null, null, id, null, [[sekundy, nanosekundy]]]
    const t = o.filter(x => Array.isArray(x) && Array.isArray(x[0])).map(x => x[0]).pop();
    const s = t ? Number(t[0]) || 0 : NaN, n = t ? Number(t[1]) || 0 : NaN;
    return t && (typeof t[0] === 'number' || typeof t[1] === 'number') && s >= 0 && n >= 0 && n < 1e9 ? s + n / 1e9 : null;
  }
  let best = null;
  const val = (v, key) => {
    if (typeof v === 'number' && isFinite(v) && v >= 0) return /ms|milli/i.test(key) || v > 36000 ? v / 1000 : v;
    const t = String(v).trim();
    let m = /^(\d+(?:\.\d+)?)\s*s$/i.exec(t) || /^PT(\d+(?:\.\d+)?)S$/i.exec(t); if (m) return Number(m[1]);
    m = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.\d+)?$/.exec(t); if (m) return (Number(m[1]) || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    if (/^\d+(\.\d+)?$/.test(t)) return val(Number(t), key);
    return null;
  };
  (function walk(x, key) {
    if (best !== null || x === null || x === undefined) return;
    if (typeof x === 'object') { Object.keys(x).forEach(k => walk(x[k], k)); return; }
    if (/time|start|offset|sec|ms|milli/i.test(key || '')) best = val(x, key);
  })(o, '');
  return best;
}

/** Czysta funkcja: komentarze Dysku jednego pliku → {text: „0:15 treść” po jednym w wierszu wg czasu, raw: pierwsza nierozpoznana kotwica}. */
function commentLines_(comments) {
  let raw = '';
  const rows = (comments || []).filter(c => c && !c.deleted && !c.resolved && String(c.content || '').trim()).map(c => {
    const sec = c.anchor ? anchorSec_(c.anchor) : null;
    if (c.anchor && sec === null && !raw) raw = String(c.anchor).slice(0, 300);
    return { sec: sec, at: String(c.createdTime || ''), txt: String(c.content).replace(/\s+/g, ' ').trim() };
  }).sort((a, b) => (a.sec === null ? 1e9 : a.sec) - (b.sec === null ? 1e9 : b.sec) || a.at.localeCompare(b.at));
  return { text: rows.map(r => (r.sec === null ? '' : mmss_(r.sec) + ' ') + r.txt).join('\n').slice(0, 4000), raw: raw };
}

/** Pobiera komentarze do filmów z ostatnich KOM_DNI dni i wpisuje do Log.komentarz_dysk → {files, changed, errors, raw}. */
function syncComments_() {
  const sh = sheet_('Log', LOG_HEADERS), v = sh.getDataRange().getValues(), h = v.shift();
  const fi = h.indexOf('film_link'), zi = h.indexOf('zapisano'), ki = h.indexOf('komentarz_dysk'), since = Date.now() - KOM_DNI * 864e5, by = {};
  const out = { files: 0, changed: 0, errors: 0, raw: '' };
  if (fi < 0 || ki < 0) return out;
  v.forEach((r, i) => {
    const id = fileIdOf_(r[fi]), t = r[zi] instanceof Date ? r[zi].getTime() : Date.parse(r[zi]);
    if (id && !(t < since)) (by[id] = by[id] || []).push(i);
  });
  const ids = Object.keys(by).slice(0, 150); out.files = ids.length;
  if (!ids.length) return out;
  const auth = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  const res = UrlFetchApp.fetchAll(ids.map(id => ({ url: 'https://www.googleapis.com/drive/v3/files/' + id +
    '/comments?pageSize=100&fields=comments(content,anchor,createdTime,deleted,resolved)', headers: auth, muteHttpExceptions: true })));
  res.forEach((r, n) => {
    if (r.getResponseCode() !== 200) { out.errors++; return; }
    let c; try { c = commentLines_(JSON.parse(r.getContentText()).comments); } catch (e) { out.errors++; return; }
    if (c.raw && !out.raw) out.raw = c.raw;
    by[ids[n]].forEach(i => { if (String(v[i][ki] === undefined ? '' : v[i][ki]) !== c.text) { sh.getRange(i + 2, ki + 1).setValue(plain_(c.text)); out.changed++; } });
  });
  return out;
}

/** Menu Trening → Pobierz komentarze. */
function pobierzKomentarze() {
  const o = syncComments_();
  alert_('Komentarze do filmów', 'Sprawdzone filmy z ostatnich ' + KOM_DNI + ' dni: ' + o.files + '. Zmienione wiersze Logu: ' + o.changed + '.' +
    (o.errors ? '\nFilmy, których nie udało się odczytać (usunięte albo brak dostępu): ' + o.errors + '.' : '') +
    (o.raw ? '\n\nNie rozpoznałem czasu w komentarzu. Pokaż ten tekst Claude’owi:\n' + o.raw : ''));
}

/** Z wyzwalacza planów (co 15 min), nie częściej niż co 30 min; błąd nie zatrzymuje wczytywania planów. */
function komentarzeAuto_() {
  try {
    const p = PropertiesService.getScriptProperties(), last = Number(p.getProperty('KOM_TS')) || 0;
    if (Date.now() - last < 30 * 60000) return;
    p.setProperty('KOM_TS', String(Date.now()));
    syncComments_();
  } catch (err) { Logger.log('komentarze: ' + err); }
}

/**
 * Czysta funkcja: wiersze Planu z pustą kolumną blok → {rows: [[indeks, blok]], ids: {klient: liczba wierszy}}.
 * Pusty blok dostaje ostatni blok wpisany wcześniej u tego klienta, a gdy klient nie ma żadnego – „B1”.
 */
function fillBlocks_(plan) {
  const last = {}, rows = [], ids = {};
  (plan || []).forEach((r, i) => {
    const c = String(r.klient === undefined || r.klient === null ? '' : r.klient).trim().toLowerCase(); if (!c) return;
    const b = String(r.blok === undefined || r.blok === null ? '' : r.blok).trim();
    if (b) { last[c] = b; return; }
    rows.push([i, last[c] || 'B1']); ids[c] = (ids[c] || 0) + 1;
  });
  return { rows: rows, ids: ids };
}

/** Menu Trening → Uzupełnij puste bloki: po potwierdzeniu wpisuje blok tam, gdzie go brakuje (pierwszy plan klienta = B1). */
function uzupelnijBloki() {
  const ui = SpreadsheetApp.getUi(), o = fillBlocks_(tableOf_('Plan'));
  if (!o.rows.length) { alert_('Bloki', 'Każdy wiersz Planu ma wpisany blok.'); return; }
  const sh = SpreadsheetApp.getActive().getSheetByName('Plan'), col = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].indexOf('blok') + 1;
  if (!col) { alert_('Bloki', 'W zakładce Plan nie ma kolumny blok.'); return; }
  const list = Object.keys(o.ids).map(id => '• ' + id + ': ' + o.ids[id] + ' wierszy').join('\n');
  if (ui.alert('Bloki', 'Wiersze Planu bez bloku:\n' + list + '\n\nWpisać blok? Klient bez żadnego bloku dostanie B1, pozostali swój ostatni wpisany blok.', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const rng = sh.getRange(2, col, sh.getLastRow() - 1, 1), v = rng.getValues();
  o.rows.forEach(([i, b]) => { v[i][0] = b; });
  rng.setValues(plainRows_(v));
  alert_('Bloki', 'Uzupełniono wierszy: ' + o.rows.length + '. Zakładka Bloki odświeży się przy najbliższym podsumowaniu (albo teraz: Trening → Odśwież podsumowanie).');
}

/** Czysta funkcja: wiersze Planu, których klienta nie ma w zakładce Klienci → {ids: {klient: liczba wierszy}, n}. */
function orphanPlans_(plan, klienci) {
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase(), known = {}, ids = {};
  (klienci || []).forEach(k => { if (lc(k.klient_id)) known[lc(k.klient_id)] = 1; });
  let n = 0;
  (plan || []).forEach(r => { const c = lc(r.klient); if (c && !known[c]) { ids[c] = (ids[c] || 0) + 1; n++; } });
  return { ids: ids, n: n };
}

/** Menu Trening → Usuń plany bez klienta: po potwierdzeniu usuwa z Planu wiersze klientów, których nie ma w zakładce Klienci. */
function usunPlanyBezKlienta() {
  const ui = SpreadsheetApp.getUi(), o = orphanPlans_(tableOf_('Plan'), tableOf_('Klienci'));
  if (!o.n) { alert_('Plany bez klienta', 'Każdy wiersz Planu należy do klienta z zakładki Klienci. Nic do usunięcia.'); return; }
  const list = Object.keys(o.ids).map(id => '• ' + id + ': ' + o.ids[id] + ' wierszy').join('\n');
  const ans = ui.alert('Plany bez klienta', 'W Planie są wiersze klientów, których nie ma w zakładce Klienci:\n' + list +
    '\n\nUsunąć te wiersze z Planu? Log i Sesje zostają bez zmian. Cofniesz to tylko przez Plik → Historia wersji.', ui.ButtonSet.YES_NO);
  if (ans !== ui.Button.YES) return;
  const sh = SpreadsheetApp.getActive().getSheetByName('Plan'), v = sh.getDataRange().getValues(), h = v.shift(), ci = h.indexOf('klient');
  const keep = v.filter(r => !o.ids[String(r[ci]).trim().toLowerCase()]);
  sh.getRange(2, 1, v.length, h.length).clearContent();
  if (keep.length) sh.getRange(2, 1, keep.length, h.length).setValues(plainRows_(keep));
  alert_('Plany bez klienta', 'Usunięto wierszy: ' + (v.length - keep.length) + '.');
}

/** Menu Trening → Przegląd klientów: przelicza wszystko i otwiera zakładkę. */
function przeglad() {
  podsumowanie();
  const sh = SpreadsheetApp.getActive().getSheetByName('Przegląd');
  if (sh) sh.activate();
}

/* ================== WCZYTYWANIE PLANÓW Z DRIVE ==================
 * Plik JSON w „Trening – Klienci/_plany/”: lista wierszy planu (klucze = PLAN_HEADERS; data, dod_serie, drop, grupa,
 * zamienniki, blok, uwagi_jedn opcjonalne; `uwagi_jedn` = notatka trenera do całej jednostki, wpisywana w jednym
 * wierszu jednostki (np. nr 1), w aplikacji karta „Od trenera” nad treningiem; opcjonalne `zastepuje` = blok, którego niezrobione jednostki od pierwszej daty
 * klienta w pliku zostają zamknięte, patrz mergePlan_). Poprawny plik → podmiana wierszy klientów z pliku w zakładce Plan, plik przeniesiony
 * do „_plany/wczytane”. Plik podmienia tylko bloki, które sam zawiera; inne bloki klienta zostają. Jednostki zmienione po wczytaniu
 * (panel, Claude, kopie, jednostki od trenera) zostają, chyba że plik ma `nadpisz: true` (unitChanged_, od 28.11). Jednostki już
 * zrobione (wpis w Sesjach albo seria w Logu) zostają z dotychczasowego planu; plik, który nadpisałby zrobioną
 * jednostkę innego bloku (ten sam tydzień i jednostka), trafia do „_plany/bledy”. Usunięte jednostki: Import, „usunięto: …”.
 * Każdy import zapisuje wiersz w zakładce „Import”.
 */
const PLAN_HEADERS = ['klient', 'tydzien', 'jednostka', 'tytul', 'data', 'nr', 'cwiczenie', 'prio', 'serie', 'powt',
  'procent', 'kg', 'rpe_max', 'uwagi', 'dod_serie', 'drop', 'grupa', 'zamienniki', 'blok', 'zrodlo', 'tryb', 'ciecie', 'serie_min', 'obwod',
  'uwagi_jedn', 'sekcja', 'z_pliku', 'tempo', 'pominieta', 'okno', 'sufit', 'kolejnosc', 'latwiej'];
/**
 * Ochrona zmian przy ponownym wczytaniu planu (28.11.2026, wariant B): każda jednostka z pliku dostaje w kolumnie `z_pliku`
 * odcisk „tydzień|jednostka|data|skrót treści” (`planSig_`, ten sam we wszystkich wierszach jednostki). Przy kolejnym imporcie
 * `unitChanged_` porównuje jednostkę w Planie z odciskiem: inna treść (panel, Claude, asystent, klient „na stałe”), inny tydzień
 * albo kod (przeniesiona, kopia) albo ćwiczenie dodane przez trenera (`zrodlo` = trener) = jednostka zmieniona po wczytaniu:
 * import jej nie rusza (uwaga w Import). Sama inna data (przesunięcie w tygodniu) = treść z pliku, data zostaje.
 * Wiersz pliku z `nadpisz: true` wyłącza ochronę dla tego klienta (jak przed 28.11). Jednostki bez odcisku (sprzed tej zmiany) dostają go
 * z wyzwalacza wczytajPlany (sigFill_, co 15 min); do tego czasu import traktuje je jak dawniej.
 */
const SIG_SKIP = ['klient', 'tydzien', 'jednostka', 'data', 'zrodlo', 'z_pliku', 'pominieta', 'kolejnosc'];   // pominieta: osobny powód niżej, przywrócona = ta sama treść
/** kolumny dopisane po 28.11: puste nie wchodzą do skrótu, więc odciski sprzed ich dodania zostają ważne (inaczej każda jednostka byłaby „zmieniona”) */
const SIG_OPT = ['tempo', 'sufit', 'latwiej'];
/**
 * Łatwiejsza wersja ćwiczenia (30.11.2026): Plan „latwiej” (ma pierwszeństwo) albo Ćwiczenia „latwiej” (domyślna dla każdego planu),
 * np. Pompki → „Pompki na kolanach”. Aplikacja: „⇣ Za trudno? …” zmienia ćwiczenie od następnej niezapisanej serii; serie idą do Logu
 * pod nazwą łatwiejszej wersji z zamiana „A → B | łatwiej”, więc liczą się do jej historii, e1RM i rekordów, nie oryginału.
 * Czysta funkcja: tekst → nazwa (pojedyncze odstępy, do LATWIEJ_MAX znaków) albo ''.
 */
const LATWIEJ_MAX = 80;
/** najdłuższy tekst w kolumnie kg (BW, „guma czerwona”; = lib KG_TXT) */
const KG_TXT_MAX = 24;
function latwiej_(v) { return exStr_(v).replace(/\s+/g, ' ').trim().slice(0, LATWIEJ_MAX); }
/** Czysta (2.12.2026): za długa łatwiejsza wersja = komunikat błędu, inaczej ''. Każdy zapis sprawdza ją przed `latwiej_`, więc nic nie ucina się po cichu. */
function latwiejErr_(v) { return exStr_(v).replace(/\s+/g, ' ').trim().length > LATWIEJ_MAX ? 'Łatwiejsza wersja: nazwa do ' + LATWIEJ_MAX + ' znaków albo puste.' : ''; }
/**
 * Plan „sufit” (29.11.2026; = lib sufitNorm): '' = sufit klienta (sufit_kg albo sufit_oly), „plan” (albo 0) = podpowiedź bez dokładania ponad kg z planu
 * (np. lżejszy tydzień), liczba = plan + n kg tylko w tym ćwiczeniu. Dopuszcza „+5”, „5 kg”, „2,5”. → {v} albo {err}.
 */
const SUFIT_MAX = 20;
function sufitPlan_(v) {
  const t = String(v === undefined || v === null ? '' : v).trim().toLowerCase().replace(/\s*kg$/, '').replace(/^\+\s*/, '').replace(',', '.');
  if (!t) return { v: '' };
  if (t === 'plan' || t === 'p') return { v: 'plan' };
  const x = Number(t);
  if (!isFinite(x) || x < 0 || x > SUFIT_MAX) return { err: 'sufit: „plan” albo liczba kg 0–' + SUFIT_MAX + ' ponad plan' };
  return { v: x === 0 ? 'plan' : Math.round(x * 2) / 2 };
}
/**
 * Plan „kolejnosc” (29.11.2026, docs/zmiany/2026-11-29-kolejnosc-wyswietlania.md): pozycja ćwiczenia w jednostce tylko do wyświetlania,
 * bo nr jest częścią id serii w Logu. Puste = kolejność wg nr (wszystkie dotychczasowe plany). Ustawiona = 1…n w całej jednostce
 * (dopisz_wykonane), a ćwiczenie dopisane później bez niej (nr > n) staje na końcu. Edycja całej jednostki (trUnitEdit_, unitEdit_)
 * rozdaje nr od nowa i czyści ją, gdy nr wystarczają. getData: row.pos (tylko ustawiona); widoki sortują lib byPos.
 */
const posOf_ = r => { const k = Number(r && r.kolejnosc); return r && !blank_(r.kolejnosc) && k > 0 ? k : Number(r && r.nr); };
/** sortowanie wierszy Planu w kolejności wyświetlania */
const planPos_ = (a, b) => posOf_(a) - posOf_(b) || Number(a.nr) - Number(b.nr);
/** to samo dla wierszy z getData (order = nr, pos = kolejnosc) */
const rowPos_ = (a, b) => ((a.pos || a.order) - (b.pos || b.order)) || (a.order - b.order);
/** Wartość do odcisku: tekst bez odstępów, liczba (także „2,5”) w jednej postaci, data jako RRRR-MM-DD. */
function sigVal_(v) {
  if (v === undefined || v === null) return '';
  if (v instanceof Date) return fmtDate_(v);
  const t = String(v).trim();
  return /^-?\d+([.,]\d+)?$/.test(t) ? String(Number(t.replace(',', '.'))) : t;
}
/** Czysta funkcja: wiersze jednostki (bez ćwiczeń dodanych przez klienta) → skrót treści (FNV-1a, 8 znaków hex). */
function planSigHash_(rows) {
  const rs = (rows || []).filter(r => !added_(r) && zr_(r) !== 'usuniete_d').slice().sort((a, b) => Number(a.nr) - Number(b.nr));
  const txt = rs.map(r => PLAN_HEADERS.filter(h => SIG_SKIP.indexOf(h) < 0 && !(SIG_OPT.indexOf(h) >= 0 && blank_(r[h]))).map(h => sigVal_(r[h])).join('\u0001')).join('\u0002');
  let h = 0x811c9dc5;
  for (let i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return ('0000000' + h.toString(16)).slice(-8);
}
/** Czysta funkcja: odcisk jednostki do kolumny `z_pliku`. */
function planSig_(rows) {
  const r0 = (rows || [])[0] || {}, d = r0.data instanceof Date ? fmtDate_(r0.data) : String(r0.data === undefined || r0.data === null ? '' : r0.data).trim().slice(0, 10);
  return [Number(r0.tydzien), String(r0.jednostka === undefined || r0.jednostka === null ? '' : r0.jednostka).trim(), d, planSigHash_(rows)].join('|');
}
/**
 * Czysta funkcja: czy niezrobiona jednostka w Planie zmieniła się od wczytania z pliku.
 * → {changed: '' | powód, orig: 'tydzień|jednostka' z pliku albo '', date: data z pliku, moved: true gdy zmieniła się tylko data}
 */
function unitChanged_(rows) {
  rows = rows || [];
  const sig = (rows.find(r => !blank_(r.z_pliku)) || {}).z_pliku, r0 = rows.find(r => !added_(r)) || rows[0] || {};
  const cur = Number(r0.tydzien) + '|' + String(r0.jednostka === undefined || r0.jednostka === null ? '' : r0.jednostka).trim();
  const curD = r0.data instanceof Date ? fmtDate_(r0.data) : String(r0.data === undefined || r0.data === null ? '' : r0.data).trim().slice(0, 10);
  if (rows.some(r => zr_(r) === 'trener')) return { changed: 'ćwiczenie albo jednostka od trenera', orig: '', date: '', moved: false };
  if (rows.some(skip_)) return { changed: 'pominięta przez trenera', orig: '', date: '', moved: false };
  if (blank_(sig)) return { changed: '', orig: '', date: '', moved: false };
  const p = String(sig).split('|');
  if (p.length !== 4) return { changed: '', orig: '', date: '', moved: false };
  const orig = Number(p[0]) + '|' + p[1];
  if (orig !== cur) return { changed: 'przeniesiona albo skopiowana z tyg. ' + p[0] + ' ' + p[1], orig: orig, date: p[2], moved: false };
  if (planSigHash_(rows) !== p[3]) return { changed: 'zmieniona po wczytaniu', orig: orig, date: p[2], moved: false };
  return { changed: '', orig: orig, date: p[2], moved: p[2] !== curD };
}
/**
 * Czysta funkcja: odciski dla jednostek Planu bez `z_pliku` (wczytane przed 28.11 albo w ciągu ostatnich minut): [[indeks wiersza, odcisk]].
 * Bez własnych, prowadzonych i od trenera (te i tak są chronione). Od tej chwili ich zmiany w panelu są chronione przy imporcie.
 */
function sigFill_(plan) {
  const U = {};
  (plan || []).forEach((r, i) => { if (blank_(r.klient) || blank_(r.jednostka) || own_(r) || led_(r)) return;
    const k = [String(r.klient).trim().toLowerCase(), Number(r.tydzien), String(r.jednostka).trim()].join('|'); (U[k] = U[k] || []).push([i, r]); });
  const out = [];
  Object.keys(U).forEach(k => { const rs = U[k].map(x => x[1]);
    if (rs.some(r => !blank_(r.z_pliku)) || rs.some(r => zr_(r) === 'trener')) return;
    const own = rs.filter(r => !added_(r)), sig = planSig_(own.length ? own : rs);
    U[k].forEach(([i, r]) => { if (!added_(r)) out.push([i, sig]); }); });
  return out;
}
/** Wpisuje brakujące odciski (sigFill_) w kolumnie z_pliku; wołać pod blokadą. */
function sigFillSheet_() {
  const sh = SpreadsheetApp.getActive().getSheetByName('Plan');
  if (!sh || sh.getLastRow() < 2) return 0;
  const fill = sigFill_(tableOf_('Plan'));
  if (!fill.length) return 0;
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(x => String(x).trim());
  let col = h.indexOf('z_pliku') + 1;
  if (!col) { col = h.length + 1; sh.getRange(1, col).setValue(plain_('z_pliku')); }
  const rng = sh.getRange(2, col, sh.getLastRow() - 1, 1), v = rng.getValues();
  fill.forEach(([i, sig]) => { v[i][0] = sig; });
  rng.setValues(plainRows_(v));
  return fill.length;
}
/**
 * Sekcja ćwiczenia w jednostce (kolumna `sekcja`): R = Rozgrzewka, G = Główne, K = Korekcyjne; w pliku i arkuszu litera albo
 * słowo („rozgrzewka”, „główne”, „korekcyjne”). Pusta = bez sekcji; aplikacja grupuje dopiero, gdy jakieś ćwiczenie jednostki ma sekcję
 * (puste wtedy: prio K → Korekcyjne, reszta → Główne). Sekcja to nagłówek grupy, nigdy nazwa ćwiczenia (`sekcjaNazwa_`).
 */
const SEKCJE = { R: 'Rozgrzewka', G: 'Główne', K: 'Korekcyjne' };
const sekcja_ = v => {
  const t = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  if (!t) return '';
  if (/^(r|rozgrzewka)$/.test(t)) return 'R';
  if (/^(g|główne|glowne|główna|glowna)$/.test(t)) return 'G';
  if (/^(k|korekcyjne|korekcja|korekcyjna)$/.test(t)) return 'K';
  return null;                                                         // nieznana: błąd walidacji, w getData puste
};
/** ćwiczenie z sekcji Rozgrzewka (decyzja Damiana 27.11): liczy się do wykonania planu jak dotąd (po prio), ale nie do objętości:
 *  tonażu, serii (też twardych), NL, e1RM i partii, tak jak serie rozgrzewkowe R1… */
const warmEx_ = r => !!r && sekcja_(r.sekcja) === 'R';
/** nazwa sekcji wpisana jako ćwiczenie („Rozgrzewka”, „Rozgrzewka + aktywacja pośladków”, „Korekcyjne: …”) */
const sekcjaNazwa_ = n => /^\s*(rozgrzewka|główne|glowne|część główna|korekcyjne|korekcja|ćwiczenia korekcyjne|schłodzenie|warm[ -]?up|cool[ -]?down)\s*($|[+:(–—-])/i.test(String(n === undefined || n === null ? '' : n));
/**
 * Czysta funkcja: ostrzeżenia (nie błędy) o pseudo-ćwiczeniach w pliku planu: nazwa zaczyna się od „Rozgrzewka” / „Aktywacja”
 * albo 1 × „1” przy ćwiczeniu spoza bazy (dictRows = wiersze Ćwiczeń). → ['wiersz n: …']
 */
function planWarnings_(rows, dictRows) {
  const ix = exIndex_(dictRows || []), out = [];
  (rows || []).forEach((r, i) => {
    const n = exStr_(r.cwiczenie).trim();
    if (!n) return;
    const one = Number(r.serie) === 1 && String(r.powt === undefined || r.powt === null ? '' : r.powt).trim() === '1' && !exInfo_(ix, n).found;
    if (/^(rozgrzewka|aktywacja)/i.test(n) || one) out.push('wiersz ' + (i + 1) + ': „' + n + '” to wygląda na opis bloku, a nie ćwiczenie; rozbij na wiersze i ustaw sekcja=R');
  });
  return out;
}
/** obwód / superseria: jedna litera A–Z, inaczej brak */
const circuit_ = v => { const t = String(v === undefined || v === null ? '' : v).trim().toUpperCase(); return /^[A-Z]$/.test(t) ? t : ''; };
/**
 * Tempo 4-cyfrowe (28.11.2026, kolumna Planu `tempo`): ekscentryka · pauza na dole · koncentryka · pauza na górze, w sekundach;
 * X = w górę wybuchowo, tylko na 3. miejscu. W arkuszu 4 znaki bez myślników („6010”, „31X1”); „6-0-1-0”, „31x1” → normalizacja;
 * 3 znaki („3-1-X”) → dopisane 0 z ostrzeżeniem. Te same reguły co lib `tempoNorm` (test porównuje obie).
 * Log.tempo = wyjątek serii: puste = jak w planie, „-” = klient nie trzymał tempa, 4 znaki = inne tempo serii.
 */
const TEMPO_ERR = 'tempo jako 4 znaki 0–9 albo X, np. 3010 albo 31X1';
function tempoNorm_(v) {
  if (v === undefined || v === null) return { t: '' };
  if (typeof v === 'number') {                                         // arkusz bez formatu @ oddaje „0310” jako 310
    if (!(Number.isInteger(v) && v >= 0 && v <= 9999)) return { t: '', err: TEMPO_ERR };
    v = ('000' + v).slice(-4);
  }
  let s = String(v).trim().toUpperCase().replace(/[\s.,/:–—-]+/g, ''), warn = '';
  if (!s) return { t: '' };
  if (/^[0-9X]{3}$/.test(s)) { s += '0'; warn = 'tempo z 3 znaków: dopisano 0 (pauza na górze)'; }
  if (!/^[0-9X]{4}$/.test(s)) return { t: '', err: TEMPO_ERR };
  if (/X/.test(s[0] + s[1] + s[3])) return { t: '', err: 'tempo: X tylko na 3. miejscu (w górę wybuchowo); szybkie opuszczenie wpisz jako 1' };
  return warn ? { t: s, warn: warn } : { t: s };
}
const tempoOf_ = v => tempoNorm_(v).t;
/** Log.tempo z aplikacji / panelu: undefined = bez zmiany, '' = jak w planie, „-” = nie trzymał tempa, inaczej 4 znaki (błędne = bez zmiany) */
function logTempo_(v) {
  if (v === undefined || v === null) return undefined;
  const t = String(v).trim();
  if (t === '' || t === '-') return t;
  const n = tempoNorm_(v);
  return n.err ? undefined : n.t;
}
/** Czysta: ostrzeżenia o tempie w pliku planu (nie błędy): 3 znaki, boje, ćwiczenie na czas, EMOM, „tempo” w nazwie ćwiczenia. */
function tempoWarnings_(rows) {
  const out = [];
  (rows || []).forEach((r, i) => {
    const w = 'wiersz ' + (i + 1) + ': ', n = exStr_(r.cwiczenie);
    if (/[,(\s]tempo\s*[0-9X]/i.test(n)) out.push(w + '„' + n.trim() + '”: tempo w nazwie dzieli historię ćwiczenia; wpisz je w polu tempo');
    if (blank_(r.tempo)) return;
    const t = tempoNorm_(r.tempo);
    if (t.warn) out.push(w + t.warn);
    if (['R', 'P'].indexOf(String(r.grupa || '').toUpperCase()) >= 0) out.push(w + 'tempo przy boju (grupa ' + String(r.grupa).toUpperCase() + ') zwykle nie ma sensu');
    if (timed_(r.powt)) out.push(w + 'tempo przy ćwiczeniu na czas (' + r.powt + ') nie liczy się do TUT');
    if (String(r.tryb || '').trim().toUpperCase() === 'EMOM') out.push(w + 'tempo przy EMOM: sprawdź, czy runda się zmieści');
  });
  const seen = {};                                                     // ta sama uwaga w kolejnych tygodniach tylko raz
  return out.filter(m => { const k = m.replace(/^wiersz \d+: /, ''); if (seen[k]) return false; seen[k] = 1; return true; });
}
const PLAN_REQUIRED = ['klient', 'tydzien', 'jednostka', 'nr', 'cwiczenie', 'serie', 'powt'];

function wczytajPlany(e) {
  if (e && e.triggerUid) komentarzeAuto_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return null;                                // wczytywanie już trwa
  const out = [];                                                      // wynik dla menu (menuPlany): [{name, ok, status}]
  try {
    try { sigFillSheet_(); } catch (err) { Logger.log('odciski planu: ' + err); }   // ochrona zmian po wczytaniu (sigFill_)
    const dir = child_(rootFolder_(), '_plany'), it = dir.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (/\.json$/i.test(f.getName())) { const name = f.getName(), r = importPlanFile_(f, dir) || {}; out.push({ name: name, ok: !!r.ok, status: String(r.status || '') }); }
    }
  } finally { lock.releaseLock(); }
  return out;
}

/**
 * Import jednego pliku planu z „_plany” (wołać pod blokadą skryptu): walidacja, mergePlan_, zapis Planu, przeniesienie pliku
 * do „wczytane” albo „bledy”, wiersz w zakładce Import. → {ok, status, msg, n, removed, notes, warnings}
 */
function importPlanFile_(f, dir) {
  const ok = child_(dir, 'wczytane'), bad = child_(dir, 'bledy');
  let rows, errs;
  try {
    rows = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
    if (!Array.isArray(rows)) rows = rows && rows.rows;
    errs = validatePlan_(rows);
  } catch (e) { errs = ['JSON: ' + e.message]; }
  if (errs.length) {
    f.moveTo(bad);
    importLog_(f.getName(), 'BŁĄD', 0, '', errs.slice(0, 10).join(' | '));
    return { ok: false, status: 'BŁĄD', msg: errs.slice(0, 10).join(' | ') };
  }
  const tw = tempoWarnings_(rows);
  rows.forEach(r => { if (r && !blank_(r.tempo)) r.tempo = tempoOf_(r.tempo); });   // „6-0-1-0” → „6010” przed odciskiem i zapisem
  rows.forEach(r => { if (r && !blank_(r.sufit)) r.sufit = sufitPlan_(r.sufit).v; });  // „+5 kg” → 5, „0” → „plan”
  rows.forEach(r => { if (r && !blank_(r.latwiej)) r.latwiej = latwiej_(r.latwiej); });
  const log = pgTable_('Log', DONE_LOG_COLS);   // tylko kolumny do „zrobionej” jednostki: Log jest duży
  const m = mergePlan_(tableOf_('Plan'), rows, tableOf_('Sesje'), log);
  if (m.errors.length) {
    f.moveTo(bad);
    importLog_(f.getName(), 'BŁĄD', 0, m.clients.join(', '), m.errors.slice(0, 10).join(' | '));
    return { ok: false, status: 'BŁĄD', msg: m.errors.slice(0, 10).join(' | ') };
  }
  // taper przed startem (Klienci „start”): ostrzeżenie w Import, import idzie dalej
  try { m.warnings = taperImport_(rows, tableOf_('Klienci'), today_()).concat(m.warnings); } catch (e) { Logger.log('taper: ' + e); }
  try { m.warnings = m.warnings.concat(planWarnings_(rows, cwRowsCached_())); } catch (e) { Logger.log('pseudo-ćwiczenia: ' + e); }
  m.warnings = m.warnings.concat(tw);
  writePlanRows_(m.rows);
  f.moveTo(ok);
  const msg = m.removed.map(g => g.text).concat(m.notes, m.warnings.slice(0, 10)).join(' | ');
  importLog_(f.getName(), importStatus_(m), rows.length, m.clients.join(', '), msg);
  return { ok: true, status: importStatus_(m), msg: msg, n: rows.length, removed: m.removed.length, notes: m.notes, warnings: m.warnings };
}

/** Zwraca listę błędów (pusta = OK). Czysta funkcja – testowana w tests/. */
function validatePlan_(rows) {
  const e = [];
  if (!Array.isArray(rows) || !rows.length) return ['Plik nie zawiera listy wierszy planu'];
  const seen = {}, zast = {}, units = {}, unote = {}, wins = {};
  rows.forEach((r, i) => {
    const w = 'wiersz ' + (i + 1) + ': ';
    const uk = [String(r.klient).toLowerCase(), r.tydzien, r.jednostka].join('|');
    (units[uk] || (units[uk] = [])).push({ nr: Number(r.nr), c: blank_(r.obwod) ? '' : String(r.obwod).trim().toUpperCase(), s: sekcja_(r.sekcja) || (String(r.prio) === 'K' ? 'K' : 'G'), x: !!sekcja_(r.sekcja), i: i + 1 });
    if (!blank_(r.obwod) && !circuit_(r.obwod)) e.push(w + 'obwod jako jedna litera A–Z (albo puste)');
    if (!blank_(r.sekcja) && !sekcja_(r.sekcja)) e.push(w + 'sekcja tylko R (rozgrzewka) / G (główne) / K (korekcyjne) albo puste');
    if (!blank_(r.tempo) && tempoNorm_(r.tempo).err) e.push(w + tempoNorm_(r.tempo).err + ' (jest „' + r.tempo + '”)');
    if (!blank_(r.sufit) && sufitPlan_(r.sufit).err) e.push(w + sufitPlan_(r.sufit).err + ' (jest „' + r.sufit + '”)');
    if (!blank_(r.latwiej) && latwiejErr_(r.latwiej)) e.push(w + 'latwiej: nazwa łatwiejszej wersji do ' + LATWIEJ_MAX + ' znaków');
    if (!blank_(r.obwod) && !blank_(r.tryb)) e.push(w + 'obwod i tryb EMOM nie łączą się w jednym ćwiczeniu');
    PLAN_REQUIRED.forEach(k => { if (r[k] === undefined || r[k] === null || r[k] === '') e.push(w + 'brak „' + k + '”'); });
    if (r.data && !/^\d{4}-\d{2}-\d{2}$/.test(String(r.data))) e.push(w + 'data nie w formacie RRRR-MM-DD');
    if (r.serie !== undefined && !(Number(r.serie) >= 1 && Number(r.serie) <= SETS_MAX)) e.push(w + 'serie od 1 do ' + SETS_MAX);
    if (!blank_(r.tryb) && ['EMOM'].indexOf(String(r.tryb).trim().toUpperCase()) < 0) e.push(w + 'tryb tylko EMOM (albo puste)');
    if (!blank_(r.ciecie) && !(Number.isInteger(Number(r.ciecie)) && Number(r.ciecie) >= 1)) e.push(w + 'ciecie jako liczba całkowita ≥ 1 (1 = tnij jako pierwsze)');
    if (!blank_(r.serie_min) && !(Number.isInteger(Number(r.serie_min)) && Number(r.serie_min) >= 1 && Number(r.serie_min) <= Number(r.serie))) e.push(w + 'serie_min od 1 do liczby serii');
    if (r.tydzien !== undefined && !(Number(r.tydzien) >= 1)) e.push(w + 'tydzien musi być ≥ 1');
    if (LED_DAY.test(String(r.jednostka === undefined || r.jednostka === null ? '' : r.jednostka).trim())) e.push(w + 'jednostka ' + r.jednostka + ': P1, P2… to treningi prowadzone (zapis przez Claude), nie używaj ich w planie (np. S1, T1)');
    if (r.prio && ['A', 'B', 'K'].indexOf(String(r.prio)) < 0) e.push(w + 'prio tylko A/B/K');
    if (r.procent !== undefined && r.procent !== '' && !(Number(r.procent) > 0 && Number(r.procent) <= 1.3)) e.push(w + 'procent jako ułamek (np. 0.75)');
    if (r.grupa && GROUPS.indexOf(String(r.grupa).toUpperCase()) < 0) e.push(w + 'grupa tylko R/P/CR/CP/PS/I');
    if (r.zastepuje !== undefined && r.zastepuje !== null && typeof r.zastepuje !== 'string') e.push(w + 'zastepuje jako nazwa bloku (tekst, np. "B1")');
    else if (!blank_(r.zastepuje)) {
      const k = String(r.klient).toLowerCase(), z = String(r.zastepuje).trim();
      if (zast[k] === undefined) zast[k] = z;
      else if (zast[k] !== z) e.push(w + 'zastepuje „' + z + '” ≠ „' + zast[k] + '” — jeden blok do zamknięcia na klienta');
    }
    if (!blank_(r.okno) && String(r.okno).trim().toUpperCase() !== 'T') e.push(w + 'okno tylko „T” (trening w dowolny dzień tygodnia) albo puste');
    if (!blank_(r.okno) && blank_(r.data)) e.push(w + 'okno „T” wymaga daty: dowolny dzień tygodnia, zwykle poniedziałek');
    const wk = blank_(r.okno) ? '' : 'T';
    if (wins[uk] !== undefined && wins[uk] !== wk) e.push(w + 'okno różne w jednej jednostce (' + r.jednostka + ' tyg. ' + r.tydzien + '): „T” we wszystkich wierszach albo w żadnym');
    wins[uk] = wk;
    if (!blank_(r.uwagi_jedn)) {
      const t = String(r.uwagi_jedn).trim();
      if (unote[uk] !== undefined && unote[uk] !== t) e.push(w + 'uwagi_jedn różne w jednej jednostce (' + r.jednostka + ' tyg. ' + r.tydzien + '): wpisz notatkę w jednym wierszu');
      unote[uk] = t;
    }
    const id = [String(r.klient).toLowerCase(), r.tydzien, r.jednostka, r.nr].join('|');
    if (seen[id]) e.push(w + 'powtórzony nr ' + r.nr + ' w ' + r.jednostka + ' tyg. ' + r.tydzien);
    seen[id] = 1;
  });
  // obwód: co najmniej 2 ćwiczenia jednostki pod tą samą literą, kolejne po sobie (wg nr)
  Object.keys(units).forEach(uk => {
    const u = units[uk].slice().sort((a, b) => a.nr - b.nr), by = {};           // x = sekcja wpisana; bez żadnej w jednostce obwód A + K jak dotąd
    u.forEach((x, pos) => { if (circuit_(x.c)) (by[x.c] || (by[x.c] = [])).push(pos); });
    Object.keys(by).forEach(c => {
      const p = by[c], w = 'wiersz ' + u[p[0]].i + ': ';
      if (p.length < 2) e.push(w + 'obwod ' + c + ' ma jedno ćwiczenie w jednostce (potrzeba co najmniej 2)');
      else if (p[p.length - 1] - p[0] !== p.length - 1) e.push(w + 'ćwiczenia obwodu ' + c + ' muszą iść po sobie (kolejne nr)');
      if (u.some(x => x.x) && p.some(k => u[k].s !== u[p[0]].s)) e.push(w + 'obwod ' + c + ' przechodzi przez dwie sekcje: cały obwód w jednej sekcji');
    });
  });
  return e;
}

/**
 * Kiedy jednostka jest zrobiona (23.11.2026): wpis w Sesjach albo w Logu seria robocza / dodatkowa / drop (nie rozgrzewka R…,
 * nie pominięcie 0) z ✓ (wykonane = TAK) albo nieudana (typ FAIL), w ćwiczeniu innym niż korekcja K. Jednostka z samymi K
 * (albo seria spoza planu) liczy się po takiej serii K. Seria wyzerowana (✓ → ✕ → puste), sam film i sama prędkość się nie liczą.
 * Ta sama reguła: import (mergePlan_), poranny mail, Plan w panelu (trPlanEdit_), aplikacja-panel (lib doneUnits).
 * plan, ses, log: wiersze arkusza (log co najmniej DONE_LOG_COLS) → {klucz doneKey_: 'S' (Sesje) | 'L' (Log)}.
 */
const DONE_LOG_COLS = ['klient', 'tydzien', 'jednostka', 'nr_cw', 'seria', 'wykonane', 'typ'];
function doneKey_(klient, tydzien, jednostka) {
  const t = v => String(v === undefined || v === null ? '' : v).trim();
  return t(klient).toLowerCase() + '|' + (Number(t(tydzien)) || t(tydzien)) + '|' + t(jednostka);
}
function doneWork_(l) {
  const se = String(l.seria === undefined || l.seria === null ? '' : l.seria).trim();
  if (!se || se === '0' || /^R/i.test(se)) return false;
  return String(l.wykonane || '').trim().toUpperCase() === 'TAK' || /FAIL/i.test(String(l.typ || ''));
}
function unitsDone_(plan, ses, log) {
  const prio = {}, notK = {}, out = {};
  (plan || []).forEach(r => {
    if (removed_(r)) return;
    const u = doneKey_(r.klient, r.tydzien, r.jednostka), p = String(r.prio || '').trim().toUpperCase();
    prio[u + '|' + Number(r.nr)] = p;
    if (p !== 'K') notK[u] = 1;
  });
  (ses || []).forEach(x => { if (String(x.klient || '').trim()) out[doneKey_(x.klient, x.tydzien, x.jednostka)] = 'S'; });
  (log || []).forEach(l => {
    if (!String(l.klient || '').trim() || !doneWork_(l)) return;
    const u = doneKey_(l.klient, l.tydzien, l.jednostka);
    if (out[u]) return;
    if (prio[u + '|' + Number(l.nr_cw)] !== 'K' || !notK[u]) out[u] = 'L';
  });
  return out;
}

/**
 * Czysta funkcja: nowy plan klientów z pliku + reszta zakładki Plan.
 * Zakres: plik podmienia u swoich klientów tylko bloki, które sam zawiera (pole `blok`; pusty blok to też blok),
 * i jednostki, które sam zawiera (ten sam tydzień i jednostka, nawet z innym blokiem: uwaga). Niezrobione jednostki
 * tych bloków, których nie ma w pliku, znikają i każda trafia do `removed` (raport w Import). Inne bloki klienta zostają.
 * Zrobiona jednostka = wpis w Sesjach albo seria A/B w Logu (`unitsDone_`, log z DONE_LOG_COLS); takiej nigdy nie usuwamy ani nie zmieniamy:
 * wiersze pliku dla niej są pomijane (uwaga), a gdy blok w pliku i w planie się różni — błąd (tygodnie numeruj ciągle).
 * Własne treningi klienta (`zrodlo` = klient) są nietykalne.
 * Pole wiersza `zastepuje` (nazwa bloku, np. „B1”; nie trafia do Planu): usuwa niezrobione wiersze tego bloku
 * klienta z datą ≥ najwcześniejszej daty klienta w pliku (bez własnych); wynik w `notes` („zamknięto n jedn. bloku B1”)
 * i w `removed`, blok, którego klient nie ma = uwaga.
 */
function mergePlan_(existing, incoming, ses, log) {
  const lc = v => String(v === undefined || v === null ? '' : v).toLowerCase();
  const blk = r => String(r.blok === undefined || r.blok === null ? '' : r.blok).trim();
  const unit = r => [lc(r.klient), r.tydzien, r.jednostka].join('|');
  const clients = [...new Set(incoming.map(r => lc(r.klient)))];
  const dk = unitsDone_(existing, ses, log), done = {}, inSes = {};                     // zrobiona: Sesje albo seria A/B (unitsDone_)
  existing.concat(incoming).forEach(r => { const k = dk[doneKey_(r.klient, r.tydzien, r.jednostka)]; if (k) { done[unit(r)] = 1; if (k === 'S') inSes[unit(r)] = 1; } });
  const day = v => v instanceof Date ? fmtDate_(v) : String(v === undefined || v === null ? '' : v).slice(0, 10);
  const zast = {}, from = {}, fileBlocks = {}, fileUnits = {};               // klient → blok do zamknięcia, od daty, bloki z pliku
  incoming.forEach(r => {
    const k = lc(r.klient), d = day(r.data);
    if (!blank_(r.zastepuje) && zast[k] === undefined) zast[k] = String(r.zastepuje).trim();
    if (d && (!from[k] || d < from[k])) from[k] = d;
    (fileBlocks[k] = fileBlocks[k] || {})[blk(r)] = 1;
    fileUnits[unit(r)] = blk(r);
  });
  // ochrona zmian po wczytaniu (unitChanged_): `nadpisz` w pliku wyłącza ją dla klienta
  const force = {}; incoming.forEach(r => { if (r.nadpisz === true || /^(tak|true|1)$/i.test(String(r.nadpisz === undefined || r.nadpisz === null ? '' : r.nadpisz).trim())) force[lc(r.klient)] = 1; });
  const exU = {}; existing.forEach(r => { if (r.klient === '' || r.klient === undefined || own_(r) || led_(r)) return; (exU[unit(r)] = exU[unit(r)] || []).push(r); });
  const prot = {}, protOrig = {}, keepDate = {};
  Object.keys(exU).forEach(u => {
    const k = lc(exU[u][0].klient);
    if (clients.indexOf(k) < 0 || force[k] || done[u]) return;
    const st = unitChanged_(exU[u]);
    if (st.changed) { prot[u] = st.changed; if (st.orig && !exU[k + '|' + st.orig]) protOrig[k + '|' + st.orig] = u; }   // przeniesiona (nie kopia): plik pod starym kluczem = ta jednostka
    else if (st.moved) { const r0 = exU[u].find(r => !added_(r)) || exU[u][0]; keepDate[u] = { from: st.date, to: day(r0.data) }; }
  });
  const protWarn = {}, warnProt = (u, r) => { if (protWarn[u]) return; protWarn[u] = 1;
    warnings.push(lc(r.klient) + ' tyg. ' + r.tydzien + ' ' + r.jednostka + ': ' + prot[u] + ' w panelu, w Claude albo przez klienta — zostaje bez zmian (nadpisz: true w pliku, żeby zastąpić)'); };
  const others = [], kept = [], keptBlock = {}, keptOwn = {}, closed = {}, hasBlock = {}, edAdd = {}, edDel = {};
  const gone = {}, warnings = [], doneOut = {}, moved = {};                 // usunięte jednostki: unit → {klient, tydzien, jednostka, blok}
  existing.forEach(r => {
    if (r.klient === '' || r.klient === undefined) return;
    const k = lc(r.klient), u = unit(r);
    if (clients.indexOf(k) < 0) { others.push(r); return; }
    if (own_(r) || led_(r)) { kept.push(r); keptOwn[u] = led_(r) ? 'prowadzony trening' : 'własny trening klienta'; return; }     // własny trening klienta i trening prowadzony zostają
    if (zast[k] !== undefined && blk(r) === zast[k]) hasBlock[k] = 1;
    if (done[u]) {
      kept.push(r); keptBlock[u] = blk(r);
      if (!(u in fileUnits) && fileBlocks[k][blk(r)] && !doneOut[u]) {
        doneOut[u] = 1;
        warnings.push(k + ' tyg. ' + r.tydzien + ' ' + r.jednostka + ': zrobiona' + (inSes[u] ? '' : ' (serie w Logu)') + ', nie ma jej w pliku — zostaje');
      }
      return;
    }
    const closes = zast[k] !== undefined && blk(r) === zast[k] && from[k] && day(r.data) >= from[k];
    if (prot[u] && !closes) { kept.push(r); if (u in fileUnits || fileBlocks[k][blk(r)]) warnProt(u, r); return; }   // zmieniona po wczytaniu: zostaje
    // blok spoza pliku i jednostka spoza pliku: nietknięte (z dodanymi i usuniętymi przez klienta)
    if (!closes && !(u in fileUnits) && !fileBlocks[k][blk(r)]) { kept.push(r); return; }
    if (u in fileUnits && fileUnits[u] !== blk(r) && !moved[u]) {
      moved[u] = 1;
      warnings.push(k + ' tyg. ' + r.tydzien + ' ' + r.jednostka + ': niezrobiona jednostka bloku ' + (blk(r) || NO_BLOCK) + ' zastąpiona jednostką z pliku (blok ' + (fileUnits[u] || NO_BLOCK) + ')');
    }
    // zmiany klienta w niezrobionej jednostce: dodane wracają, jeśli jednostka jest w pliku; usunięte zostają usunięte
    if (added_(r)) { (edAdd[u] = edAdd[u] || []).push(r); return; }
    if (removed_(r)) { if (zr_(r) === 'usuniete') edDel[u + '|' + lc(r.cwiczenie).trim()] = 1; return; }
    if (closes) (closed[k] = closed[k] || {})[u] = 1;                       // zamknięty: nie wraca do Planu
    if (!(u in fileUnits) && !gone[u]) gone[u] = { klient: k, tydzien: r.tydzien, jednostka: r.jednostka, blok: blk(r) };
  });
  const errors = [], notes = [], fresh = [], skipped = {};
  Object.keys(zast).forEach(k => {
    if (!hasBlock[k]) warnings.push(k + ': zastepuje „' + zast[k] + '”, ale w Planie nie ma takiego bloku');
    else if (!from[k]) warnings.push(k + ': zastepuje „' + zast[k] + '” bez dat w pliku — nic nie zamknięto');
    else notes.push(k + ': zamknięto ' + Object.keys(closed[k] || {}).length + ' jedn. bloku ' + zast[k]);
  });
  incoming.forEach(r => {
    const u = unit(r), pu = prot[u] ? u : protOrig[lc(r.klient) + '|' + Number(r.tydzien) + '|' + String(r.jednostka).trim()];
    if (pu && !force[lc(r.klient)]) { if (!skipped[u]) warnProt(pu, exU[pu][0]); skipped[u] = 1; return; }
    if (keptOwn[u]) { if (!skipped[u]) warnings.push(lc(r.klient) + ' tyg. ' + r.tydzien + ' ' + r.jednostka + ': to ' + keptOwn[u] + ', wiersze z pliku pominięte'); skipped[u] = 1; return; }
    if (!(u in keptBlock)) { fresh.push(r); return; }
    if (blk(r) && keptBlock[u] !== blk(r)) {                              // plik z blokiem ≠ blok zrobionej jednostki
      const was = keptBlock[u] || NO_BLOCK;
      if (!skipped[u]) errors.push(lc(r.klient) + ' tyg. ' + r.tydzien + ' ' + r.jednostka + ': już zrobiona w bloku ' + was +
        ', plik ma blok ' + blk(r) + ' — numeruj tygodnie dalej (np. od ' + (Math.max(...existing.filter(e => lc(e.klient) === lc(r.klient)).map(e => Number(e.tydzien) || 0)) + 1) + ')');
    } else if (!skipped[u]) warnings.push(lc(r.klient) + ' tyg. ' + r.tydzien + ' ' + r.jednostka + ': zrobiona, zostaje bez zmian');
    skipped[u] = 1;
  });
  // niezrobiona jednostka z zapisaną serią (np. sama korekcja K): id serii ma numer ćwiczenia, więc inne ćwiczenie pod tym numerem
  // w pliku przejmie tę serię — uwaga w Import
  const exAt = {}; existing.forEach(r => { exAt[unit(r) + '|' + Number(r.nr)] = String(r.cwiczenie || '').trim(); });
  const inAt = {}; fresh.forEach(r => { inAt[unit(r) + '|' + Number(r.nr)] = String(r.cwiczenie || '').trim(); });
  const nrWarn = {};
  (log || []).forEach(l => {
    if (blank_(l.klient) || !doneWork_(l)) return;
    const k = unit(l) + '|' + Number(l.nr_cw), was = exAt[k], now = inAt[k];
    if (nrWarn[k] || !was || now === undefined || lc(was) === lc(now)) return;
    nrWarn[k] = 1;
    warnings.push(lc(l.klient) + ' tyg. ' + l.tydzien + ' ' + l.jednostka + ': seria w Logu pod nr ' + Number(l.nr_cw) + ' (' + was + '), w pliku pod tym numerem ' + now + ' — seria przypisze się do nowego ćwiczenia');
  });
  const freshU = {}, edN = {};
  const fresh2 = fresh.map(r => { const u = unit(r); freshU[u] = 1;
    if (!edDel[u + '|' + lc(r.cwiczenie).trim()]) return Object.assign({}, r, { pominieta: '' });   // pominięcie ustawia tylko trener (trPomin), nie plik
    edN[lc(r.klient)] = (edN[lc(r.klient)] || 0) + 1; return Object.assign({}, r, { zrodlo: 'usuniete', pominieta: '' }); });
  Object.keys(edAdd).forEach(u => { if (!freshU[u]) return; edAdd[u].forEach(r => { fresh2.push(r); edN[lc(r.klient)] = (edN[lc(r.klient)] || 0) + 1; }); });
  Object.keys(edN).forEach(k => notes.push(k + ': zachowano ' + edN[k] + ' zmian klienta (dodane / usunięte ćwiczenia)'));
  // data przesunięta po wczytaniu (klient, panel) zostaje, jeśli plik ma dla jednostki tę samą datę co przy wczytaniu
  const dN = {}, dU = {};
  fresh2.forEach(r => { const u = unit(r), kd = keepDate[u]; if (!kd || added_(r) || day(r.data) !== kd.from) return; r.data = kd.to; if (!dU[u]) { dU[u] = 1; dN[lc(r.klient)] = (dN[lc(r.klient)] || 0) + 1; } });
  Object.keys(dN).forEach(k => notes.push(k + ': zachowano ' + dN[k] + ' przesuniętych dat'));
  // odcisk jednostek z pliku (planSig_) do kolumny z_pliku
  const byU = {}; fresh2.forEach(r => { if (freshU[unit(r)]) (byU[unit(r)] = byU[unit(r)] || []).push(r); });
  Object.keys(byU).forEach(u => { const own = byU[u].filter(r => !added_(r)), sig = planSig_(own.length ? own : byU[u]); byU[u].forEach(r => { if (!added_(r)) r.z_pliku = sig; }); });
  const nP = Object.keys(protWarn).length; if (nP) notes.push('zostawiono ' + nP + ' jedn. zmienionych po wczytaniu');
  const removed = Object.keys(gone).map(u => gone[u]).map(g =>
    Object.assign(g, { text: 'usunięto: ' + g.klient + ' tydz. ' + g.tydzien + ' jednostka ' + g.jednostka + ' (blok ' + (g.blok || NO_BLOCK) + ')' }));
  return { rows: others.concat(kept, fresh2), clients, errors, warnings, notes, removed };
}

/** Status importu: „OK”, „OK (uwagi)”, „OK (usunięto N)” albo „OK (usunięto N, uwagi)”. */
function importStatus_(m) {
  const x = [];
  if (m.removed && m.removed.length) x.push('usunięto ' + m.removed.length);
  if (m.warnings.length) x.push('uwagi');
  return x.length ? 'OK (' + x.join(', ') + ')' : 'OK';
}

/** Zapisuje całą zakładkę Plan (wiersze z mergePlan_); kolumny układane wg PLAN_HEADERS (starsze arkusze też). */
function writePlanRows_(all0) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('Plan') || ss.insertSheet('Plan');
  const toRow = r => PLAN_HEADERS.map(h => {
    let v = r[h] === undefined || r[h] === null ? '' : r[h];
    if (h === 'klient') v = String(v).toLowerCase();
    if (h === 'powt' || h === 'data') v = v instanceof Date ? fmtDate_(v) : String(v);
    return v;
  });
  const all = [PLAN_HEADERS].concat(all0.map(toRow));
  sh.clearContents();
  PLAN_TEXT_A1().forEach(a => sh.getRange(a).setNumberFormat('@'));   // przed zapisem: „6-8” nie zmieni się w datę
  sh.getRange(1, 1, all.length, PLAN_HEADERS.length).setValues(plainRows_(all));
  sh.setFrozenRows(1);
}

function importLog_(file, status, n, clients, msg) {
  const sh = sheet_('Import', ['kiedy', 'plik', 'status', 'wierszy', 'klienci', 'bledy']);
  sh.appendRow(plainRow_([new Date(), file, status, n, clients, msg]));
}
