/* ---------- poranny mail do klienta w dniu treningu (v77) ----------
 * Klient z Klienci P „mail_rano” = TAK i adresem w O „email” dostaje rano (godzina: właściwość MAIL_GODZ, domyślnie 6) mail
 * z planem dnia i przyciskiem do aplikacji (link z kluczem: tylko do samego klienta). Mail idzie tylko, gdy plan ma na dziś
 * jednostkę z datą, której klient jeszcze nie zaczął (brak wpisu w Sesjach i w Logu). Bez daty, w dzień wolny, przy własnych
 * treningach i nieaktywnym kliencie mail nie idzie. Wysyłka: MailApp z konta trenera (te same uprawnienia co alert mailowy),
 * nadawca „Siła z Ruchu”. Ostatnia wysyłka per klient: właściwość MAIL_LOG (JSON), wynik dnia: MAIL_DZIEN.
 * Czyste funkcje (z testami): rannyDo_, rannyUnit_, rannyMail_, plDay_.
 */
const MAIL_GODZ = 6;                    // domyślna godzina wysyłki
const MAIL_GODZINY = [5, 6, 7, 8, 9];   // do wyboru w panelu
const MAIL_NADAWCA = 'Siła z Ruchu';
const MAIL_DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
// Kolory maila = tokeny aplikacji (web/tokens.css, jasny motyw; mail nie zna zmiennych CSS, więc wartości wpisane).
// Test „kolory maila i kart w Claude = tokeny” porównuje je z tokens.css: zmiana palety = zmiana w tokens.css i tutaj.
// Przycisk = główny (--cta), notatka trenera z paskiem --ink-2 (jak w aplikacji), nagłówek w kolorach marki (--intro-*).
const MAIL_C = { bg: '#edf4f2', card: '#ffffff', ink: '#17221c', ink2: '#31473a', muted: '#5f6649', olive: '#7c8363', line: '#c9d4cf',
  cta: '#a9542a', onCta: '#ffffff', brand: '#17241d', brandAcc: '#e0a34a', brandInk: '#f3f1e8', A: '#31473a', onA: '#ffffff' };

/** Czysta: „2026-11-24” → „wtorek 24.11”. */
function plDay_(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || ''));
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return MAIL_DNI[d.getUTCDay()] + ' ' + (+m[3]) + '.' + m[2];
}

/** Czysta: plakietka priorytetu jak w aplikacji: A wypełnione, B obrys --ink-2, K obrys --olive z tekstem --muted. */
const mailBadge_ = p => p === 'A' ? 'background:' + MAIL_C.A + ';color:' + MAIL_C.onA + ';border:1px solid ' + MAIL_C.A
  : p === 'K' ? 'background:transparent;color:' + MAIL_C.muted + ';border:1px solid ' + MAIL_C.olive
  : 'background:transparent;color:' + MAIL_C.ink2 + ';border:1px solid ' + MAIL_C.ink2;

const mailEsc_ = s => String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const mailNum_ = v => { const n = Number(String(v === undefined || v === null ? '' : v).replace(',', '.')); return String(v).trim() !== '' && isFinite(n) ? n : null; };
const mailTr_ = n => n === 1 ? 'trening' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'treningi' : 'treningów';
const mailPl_ = n => String(Math.round(n * 10) / 10).replace('.', ',');

/**
 * Czysta: wiersze Klienci (tablice A…P), Plan, Log, Sesje (obiekty), dziś → [{c, key, email, units: [[wiersze planu jednostki]]}].
 * dayOf: wartość komórki data → „RRRR-MM-DD” (Date z arkusza przez strefę skryptu). force: {id: true} = pomiń przełącznik (mail próbny).
 */
function rannyDo_(klienci, plan, log, ses, today, dayOf) {
  dayOf = dayOf || (v => String(v === undefined || v === null ? '' : v).slice(0, 10));
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const started = unitsDone_(plan, ses, log);                                   // zaczęta = Sesje albo seria A/B (nie sama korekcja K)
  const out = [];
  (klienci || []).forEach(r => {
    const c = clientOf_(r), cell = i => String(r[i] === undefined || r[i] === null ? '' : r[i]).trim();
    const email = cell(14);
    if (!c.id || !c.key || cell(3).toUpperCase() === 'NIE' || cell(15).toUpperCase() !== 'TAK' || !mailOk_(email)) return;
    const units = rannyUnits_(c.id, plan, today, dayOf).filter(u => !started[doneKey_(c.id, u[0].tydzien, u[0].jednostka)]);
    if (units.length) out.push({ c: c, key: c.key, email: email, units: units });
  });
  return out;
}

/**
 * Czysta: jednostki klienta z planu z datą `day` (bez własnych, dodanych i usuniętych) → [[wiersze]] po kolei.
 * Okno tygodnia (Plan.okno, win_): jednostka idzie w poniedziałek swojego tygodnia (`day` = poniedziałek), w mailu jako „W tym tygodniu”.
 */
function rannyUnits_(id, plan, day, dayOf) {
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase(), by = {}, order = [];
  const hit = r => win_(r) ? weekOf_(day) === day && weekOf_(dayOf(r.data)) === day : dayOf(r.data) === day;
  (plan || []).forEach(r => {
    if (lc(r.klient) !== id || offPlan_(r) || !r.data || !hit(r)) return;
    const k = lc(r.tydzien) + '|' + lc(r.jednostka);
    if (!by[k]) { by[k] = []; order.push(k); }
    by[k].push(r);
  });
  return order.map(k => by[k].slice().sort((a, b) => (posOf_(a) || 0) - (posOf_(b) || 0) || (Number(a.nr) || 0) - (Number(b.nr) || 0)));
}

const mailOk_ = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());

/**
 * Czysta: wiersze jednostki (+ cały plan klienta, żeby policzyć tydzień bloku) → {title, meta, note, ex: [{prio, name, sets, reps, kg, pct, rpe}]}.
 * Czas jak karta „dziś” w aplikacji: seria 45 s + przerwa A 2:00 / B 1:30 / K 1:00, zaokrąglone do 5 min.
 */
function rannyUnit_(rows, planAll) {
  const r0 = rows[0] || {}, blok = String(r0.blok || '').trim();
  const rest = p => ({ A: 120, B: 90, K: 60 })[String(p).toUpperCase()] || 90;
  const ex = rows.map(r => ({ prio: String(r.prio || 'B').trim().toUpperCase().charAt(0) || 'B', name: String(r.cwiczenie || '').trim(),
    sets: Number(r.serie) || 0, reps: txt_(r.powt).trim(), kg: r.kg === undefined || r.kg === null ? '' : String(r.kg).trim(),
    pct: mailNum_(r.procent), rpe: mailNum_(r.rpe_max) })).filter(e => e.name);
  const sec = ex.reduce((a, e) => a + e.sets * (45 + rest(e.prio)), 0), min = sec ? Math.max(5, Math.round(sec / 300) * 5) : 0;
  let wk = '';
  if (blok) {
    const ws = {};
    (planAll || []).forEach(r => { if (String(r.klient).trim().toLowerCase() === String(r0.klient).trim().toLowerCase() && String(r.blok || '').trim() === blok && !offPlan_(r)) ws[Number(r.tydzien)] = 1; });
    const list = Object.keys(ws).map(Number).sort((a, b) => a - b), i = list.indexOf(Number(r0.tydzien));
    wk = i >= 0 ? 'tydz. ' + (i + 1) : '';
  } else if (r0.tydzien !== '' && r0.tydzien !== undefined) wk = 'tydz. ' + r0.tydzien;
  const n = ex.length, word = n === 1 ? 'ćwiczenie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'ćwiczenia' : 'ćwiczeń';
  const note = rows.map(r => String(r.uwagi_jedn || '').trim()).find(Boolean) || '';
  return { title: String(r0.tytul || '').trim() || 'Trening ' + String(r0.jednostka || '').trim(),
    meta: [blok ? 'Blok ' + blok : '', wk, n + ' ' + word, min ? 'ok. ' + min + ' min' : ''].filter(Boolean).join(' · '), note: note, ex: ex, win: rows.some(win_) };
}

/**
 * Czysta: klient (clientOf_), jednostki (rannyUnit_), {url, day: „RRRR-MM-DD”, test} → {subject, html, body}.
 * PRO: kg, % i RPE (albo RIR wg skali); PROSTY: kg i „zapas n powt.” zamiast RPE, bez %.
 */
function rannyMail_(c, units, o) {
  o = o || {};
  const C = MAIL_C, e = mailEsc_, day = plDay_(o.day);
  const effort = r => r === null ? '' : c.simple ? 'zapas ' + mailPl_(10 - r) + ' powt.' : c.scale === 'RIR' ? 'RIR ≥ ' + mailPl_(10 - r) : 'RPE ≤ ' + mailPl_(r);
  const kgTxt = k => { const n = mailNum_(k); return n !== null ? mailPl_(n) + ' kg' : k; };
  const fixed = units.filter(u => !u.win), week = units.filter(u => u.win), sun = o.day ? winRange_(o.day).to : '';
  const groups = [fixed.length ? { h: 'Dziś · ' + day, u: fixed } : null,
    week.length ? { h: 'W tym tygodniu · do ' + plDay_(sun), sub: week.length + ' ' + mailTr_(week.length) + ' w dowolne dni. Zacznij od pierwszego, aplikacja podpowie kolejny.', u: week } : null].filter(Boolean);
  const line = x => [x.sets && x.reps ? x.sets + ' × ' + repsTxt_(x.reps) : x.sets ? x.sets + ' serie' : '', kgTxt(x.kg), !c.simple && x.pct !== null ? mailPl_(x.pct <= 1.5 ? x.pct * 100 : x.pct) + '%' : '', effort(x.rpe)].filter(Boolean).join(' · ');
  const unitHtml = u => '<div style="font:800 24px/1.15 Arial,sans-serif;color:' + C.ink + ';margin-top:2px">' + e(u.title) + '</div>' +
    '<div style="font:14px Arial,sans-serif;color:' + C.muted + ';margin-top:4px">' + e(u.meta) + '</div>' +
    (u.note ? '<div style="margin:16px 0 0;padding:12px 14px;border-left:4px solid ' + C.ink2 + ';background:' + C.bg + ';border-radius:6px;font:15px/1.4 Arial,sans-serif;color:' + C.ink + '">' +
      '<div style="font:700 12px Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:' + C.muted + ';margin-bottom:4px">Od trenera</div>' + e(u.note) + '</div>' : '') +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin-top:14px">' + u.ex.map(x =>
      '<tr><td style="padding:10px 0;border-top:1px solid ' + C.line + ';vertical-align:top;width:30px"><span style="display:inline-block;min-width:22px;padding:2px 0;border-radius:6px;' + mailBadge_(x.prio) + ';font:700 12px Arial,sans-serif;text-align:center">' + e(x.prio) + '</span></td>' +
      '<td style="padding:10px 0 10px 8px;border-top:1px solid ' + C.line + ';font:15px/1.35 Arial,sans-serif;color:' + C.ink + '"><b>' + e(x.name) + '</b>' +
      (line(x) ? '<div style="color:' + C.muted + ';font-size:14px;margin-top:2px">' + e(line(x)) + '</div>' : '') + '</td></tr>').join('') + '</table>';
  const html = '<div style="background:' + C.bg + ';padding:16px 10px">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;margin:0 auto;border-collapse:collapse">' +
    '<tr><td style="background:' + C.brand + ';border-radius:12px 12px 0 0;padding:14px 18px;font:800 15px Arial,sans-serif;letter-spacing:.14em;color:' + C.brandInk + '">SIŁA <span style="color:' + C.brandAcc + '">Z</span> RUCHU</td></tr>' +
    '<tr><td style="background:' + C.card + ';border-radius:0 0 12px 12px;padding:18px 18px 20px">' +
    '<div style="font:15px Arial,sans-serif;color:' + C.ink + '">Cześć ' + e(c.name) + '!</div>' +
    groups.map(g => '<div style="font:700 13px Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:' + C.muted + ';margin-top:14px">' + e(g.h) + '</div>' +
      (g.sub ? '<div style="font:14px/1.4 Arial,sans-serif;color:' + C.ink + ';margin-top:4px">' + e(g.sub) + '</div>' : '') +
      g.u.map(unitHtml).join('<div style="height:22px"></div>')).join('<div style="height:26px"></div>') +
    (o.url ? '<div style="text-align:center;margin:20px 0 6px"><a href="' + e(o.url) + '" style="display:inline-block;background:' + C.cta + ';color:' + C.onCta + ';text-decoration:none;font:700 16px Arial,sans-serif;padding:14px 28px;border-radius:10px">Otwórz trening</a></div>' : '') +
    '<div style="font:13px/1.4 Arial,sans-serif;color:' + C.muted + ';text-align:center">' + (fixed.length ? 'Inny dzień pasuje lepiej? W aplikacji przytrzymaj trening w pasku tygodnia i przesuń.' : 'Wybierz dni, które Ci pasują: aplikacja podpowie następny trening.') + '</div>' +
    '</td></tr>' +
    '<tr><td style="padding:14px 8px 0;font:12px/1.45 Arial,sans-serif;color:' + C.muted + ';text-align:center">Przycisk otwiera Twoją aplikację: nie przesyłaj tego maila dalej.<br>Nie chcesz porannych maili? Odpisz na tę wiadomość.</td></tr>' +
    '</table></div>';
  const body = 'Cześć ' + c.name + '!\n' + groups.map(g => '\n' + g.h + (g.sub ? '\n' + g.sub : '') + '\n' + g.u.map(u => '\n' + u.title + '\n' + u.meta + (u.note ? '\n\nOd trenera: ' + u.note : '') + '\n\n' +
    u.ex.map(x => '[' + x.prio + '] ' + x.name + (line(x) ? ': ' + line(x) : '')).join('\n')).join('\n')).join('\n') +
    (o.url ? '\n\nOtwórz trening: ' + o.url : '') + '\n\nLink otwiera Twoją aplikację: nie przesyłaj tego maila dalej. Nie chcesz porannych maili? Odpisz na tę wiadomość.';
  const subject = (o.test ? '[Próba] ' : '') + (fixed.length ? 'Dziś trening: ' + fixed[0].title + (units.length > 1 ? ' (+' + (units.length - 1) + ')' : '')
    : 'W tym tygodniu: ' + week.length + ' ' + mailTr_(week.length) + ' w dowolne dni');
  return { subject: subject, html: html, body: body };
}

/* ---------- wywołania z Google (bez testów w Node) ---------- */
function mailGodz_() {
  const h = Number(PropertiesService.getScriptProperties().getProperty('MAIL_GODZ'));
  return MAIL_GODZINY.indexOf(h) >= 0 ? h : MAIL_GODZ;
}
function mailWyzwalacz_(h) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'porannyMail').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('porannyMail').timeBased().everyDays(1).atHour(h).nearMinute(0).create();
}
function mailDayOf_() {
  const tz = Session.getScriptTimeZone();
  return v => v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : String(v === undefined || v === null ? '' : v).slice(0, 10);
}
function mailSend_(to, m) {
  MailApp.sendEmail({ to: to, subject: m.subject, body: m.body, htmlBody: m.html, name: MAIL_NADAWCA });
}
function mailLog_() {
  try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('MAIL_LOG') || '{}') || {}; } catch (e) { return {}; }
}

/** Wyzwalacz dzienny (menu Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze albo zmiana godziny w panelu). */
function porannyMail() {
  const props = PropertiesService.getScriptProperties(), today = today_(), dayOf = mailDayOf_();
  const plan = tableOf_('Plan');
  const list = rannyDo_(klRows_(klSheet_()), plan, pgTable_('Log', DONE_LOG_COLS), pgTable_('Sesje', ['klient', 'tydzien', 'jednostka']), today, dayOf);
  const log = mailLog_(), base = linkBase_(), sent = [], at = new Date().toISOString();
  list.forEach(x => {
    if (log[x.c.id] && log[x.c.id].day === today) return;   // już dziś wysłany (np. po zmianie godziny)
    try {
      const units = x.units.map(u => rannyUnit_(u, plan));
      mailSend_(x.email, rannyMail_(x.c, units, { url: base ? base + '?k=' + x.key : '', day: today }));
      log[x.c.id] = { at: at, day: today, title: units[0].title };
      sent.push(x.c.name);
    } catch (e) {
      try { sheet_('Błędy', ERR_HEADERS).appendRow(plainRow_([new Date(), x.c.id, 'mail', ('poranny mail: ' + e).slice(0, 400), '', 'porannyMail'])); } catch (e2) { Logger.log('mail: ' + e); }
    }
  });
  props.setProperty('MAIL_LOG', JSON.stringify(log).slice(0, 8000));
  props.setProperty('MAIL_DZIEN', JSON.stringify({ day: today, at: at, names: sent }));
  Logger.log('Poranny mail: ' + sent.length + ' (' + sent.join(', ') + ')');
}

/* ---------- wieczorny mail „Trener skomentował Twój trening” (punkt 12 przeglądu v80, 23.11.2026) ----------
 * Klient z Klienci T „mail_kom” = TAK i adresem w O dostaje ok. 20:00 (MAIL_KOM_GODZ) jeden mail, gdy od poprzedniego wieczoru
 * pojawił się nowy komentarz trenera do jego treningu: Log komentarz_trenera / komentarz_dysk albo Sesje komentarz_trenera,
 * w jednostkach z ostatnich MAIL_KOM_DNI dni. „Nowy” = jego skrót nie jest we właściwości MKS_<klient> (skróty komentarzy z okna,
 * zapisywane po każdym wieczorze). Pierwszy wieczór po włączeniu: za nowe liczą się tylko komentarze do treningów z wczoraj i dziś.
 * W mailu: trening, dzień i pierwsze zdanie komentarza; przycisk otwiera zakładkę Trener (link z kluczem, tylko do klienta).
 * Czyste funkcje (z testami): komHash_, komPierwsze_, komNowe_, komMail_.
 */
const MAIL_KOM_GODZ = 20;
const MAIL_KOM_DNI = 14;

/** Czysta: krótki skrót tekstu (djb2, base36) do zapamiętania „ten komentarz już był w mailu”. */
function komHash_(s) {
  let h = 5381; s = String(s); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
/** Czysta: pierwsze zdanie komentarza (bez znaczników czasu „1:05” i „0:03,5”), najwyżej 160 znaków. */
function komPierwsze_(t) {
  const s = String(t || '').replace(/^\s*\d{1,2}:\d{2}(?:[.,]\d)?\s*/gm, '').replace(/\s+/g, ' ').trim();
  const m = /^(.+?[.!?])(\s|$)/.exec(s), f = m ? m[1] : s;
  return f.length > 160 ? f.slice(0, 157).replace(/\s+\S*$/, '') + '…' : f;
}

/**
 * Czysta: klienci (wiersze A…V), Log, Sesje, Plan (obiekty), prev = {klient: [skróty] | undefined}, today, dayOf
 * → {send: [{c, key, email, units: [{title, day, items: [tekst]}]}], sig: {klient: [skróty]}}
 */
function komNowe_(klienci, log, ses, plan, prev, today, dayOf) {
  dayOf = dayOf || (v => String(v === undefined || v === null ? '' : v).slice(0, 10));
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase(), txt = v => String(v === undefined || v === null ? '' : v).trim();
  const from = new Date(Date.parse(today + 'T12:00:00Z') - MAIL_KOM_DNI * 864e5).toISOString().slice(0, 10);
  const yest = new Date(Date.parse(today + 'T12:00:00Z') - 864e5).toISOString().slice(0, 10);
  const T = {}; (plan || []).forEach(r => { const k = [lc(r.klient), r.tydzien, txt(r.jednostka)].join('|'); if (!T[k] && txt(r.tytul)) T[k] = txt(r.tytul); });
  const D = {}; (ses || []).forEach(s => { const k = [lc(s.klient), s.tydzien, txt(s.jednostka)].join('|'), d = s.start ? dayOf(s.start) : dayOf(s.data); if (/^\d{4}-\d{2}-\d{2}$/.test(d)) D[k] = d; });
  const C = {};   // klient → [{u, day, kind, text}]
  const put = (id, u, day, kind, text) => { if (!text || !(day >= from && day <= today)) return; (C[id] = C[id] || []).push({ u, day, h: komHash_(kind + '|' + u + '|' + text), text }); };
  (log || []).forEach(l => { const id = lc(l.klient), u = [id, l.tydzien, txt(l.jednostka)].join('|'), day = D[u] || dayOf(l.data) || dayOf(l.zapisano);
    put(id, u, day, 'L', txt(l.komentarz_trenera)); put(id, u, day, 'D', txt(l.komentarz_dysk)); });
  (ses || []).forEach(s => { const id = lc(s.klient), u = [id, s.tydzien, txt(s.jednostka)].join('|'); put(id, u, D[u] || dayOf(s.data), 'S', txt(s.komentarz_trenera)); });
  const send = [], sig = {};
  (klienci || []).forEach(r => {
    const c = clientOf_(r), cell = i => String(r[i] === undefined || r[i] === null ? '' : r[i]).trim(), email = cell(14);
    if (!c.id || !c.key || cell(3).toUpperCase() === 'NIE' || cell(19).toUpperCase() !== 'TAK' || !mailOk_(email)) return;
    const all = C[c.id] || [], seen = prev && prev[c.id], fresh = {}, U = {}, order = [];
    sig[c.id] = [...new Set(all.map(x => x.h))];
    all.forEach(x => {
      if (seen ? seen.indexOf(x.h) >= 0 : x.day < yest) return;
      if (fresh[x.h]) return; fresh[x.h] = 1;
      if (!U[x.u]) { U[x.u] = { title: T[x.u] || x.u.split('|')[2], day: x.day, items: [] }; order.push(x.u); }
      const f = komPierwsze_(x.text); if (U[x.u].items.indexOf(f) < 0) U[x.u].items.push(f);
    });
    if (order.length) send.push({ c: c, key: c.key, email: email, units: order.map(k => U[k]).sort((a, b) => b.day.localeCompare(a.day)) });
  });
  return { send: send, sig: sig };
}

/** Czysta: treść maila (HTML + tekst). o = {url} */
function komMail_(c, units, o) {
  o = o || {};
  const C = MAIL_C, e = mailEsc_, n = units.reduce((a, u) => a + u.items.length, 0);
  const unitHtml = u => '<div style="font:700 13px Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:' + C.muted + '">' + e(plDay_(u.day)) + '</div>' +
    '<div style="font:800 20px/1.2 Arial,sans-serif;color:' + C.ink + ';margin-top:2px">' + e(u.title) + '</div>' +
    u.items.map(t => '<div style="margin:10px 0 0;padding:10px 12px;border-left:4px solid ' + C.ink2 + ';background:' + C.bg + ';border-radius:6px;font:15px/1.4 Arial,sans-serif;color:' + C.ink + '">' + e(t) + '</div>').join('');
  const html = '<div style="background:' + C.bg + ';padding:16px 10px">' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="max-width:520px;width:100%;margin:0 auto;border-collapse:collapse">' +
    '<tr><td style="background:' + C.brand + ';border-radius:12px 12px 0 0;padding:14px 18px;font:800 15px Arial,sans-serif;letter-spacing:.14em;color:' + C.brandInk + '">SIŁA <span style="color:' + C.brandAcc + '">Z</span> RUCHU</td></tr>' +
    '<tr><td style="background:' + C.card + ';border-radius:0 0 12px 12px;padding:18px 18px 20px">' +
    '<div style="font:15px Arial,sans-serif;color:' + C.ink + ';margin-bottom:14px">Cześć ' + e(c.name) + '! Trener ' + (n === 1 ? 'napisał komentarz' : 'napisał komentarze') + ' do Twojego treningu.</div>' +
    units.map(unitHtml).join('<div style="height:18px"></div>') +
    (o.url ? '<div style="text-align:center;margin:20px 0 6px"><a href="' + e(o.url) + '" style="display:inline-block;background:' + C.cta + ';color:' + C.onCta + ';text-decoration:none;font:700 16px Arial,sans-serif;padding:14px 28px;border-radius:10px">Przeczytaj w aplikacji</a></div>' : '') +
    '<div style="font:13px/1.4 Arial,sans-serif;color:' + C.muted + ';text-align:center">W aplikacji zobaczysz cały komentarz i możesz odpowiedzieć.</div>' +
    '</td></tr>' +
    '<tr><td style="padding:14px 8px 0;font:12px/1.45 Arial,sans-serif;color:' + C.muted + ';text-align:center">Przycisk otwiera Twoją aplikację: nie przesyłaj tego maila dalej.<br>Nie chcesz tych maili? Odpisz na tę wiadomość.</td></tr>' +
    '</table></div>';
  const body = 'Cześć ' + c.name + '! Trener ' + (n === 1 ? 'napisał komentarz' : 'napisał komentarze') + ' do Twojego treningu.\n' +
    units.map(u => '\n' + plDay_(u.day) + ' · ' + u.title + '\n' + u.items.map(t => '— ' + t).join('\n')).join('\n') +
    (o.url ? '\n\nPrzeczytaj w aplikacji: ' + o.url : '') + '\n\nLink otwiera Twoją aplikację: nie przesyłaj tego maila dalej. Nie chcesz tych maili? Odpisz na tę wiadomość.';
  return { subject: 'Trener skomentował Twój trening' + (units.length === 1 ? ': ' + units[0].title : ''), html: html, body: body };
}

function komWyzwalacz_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'wieczornyMail').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('wieczornyMail').timeBased().everyDays(1).atHour(MAIL_KOM_GODZ).nearMinute(0).create();
}

/** Wyzwalacz dzienny ok. 20:00 (menu Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze albo włączenie „Mail po komentarzu” w panelu). */
function wieczornyMail() {
  const props = PropertiesService.getScriptProperties(), today = today_(), dayOf = mailDayOf_(), klienci = klRows_(klSheet_());
  const prev = {}; klienci.forEach(r => { const id = String(r[1]).trim().toLowerCase(), v = props.getProperty('MKS_' + id); if (id && v) try { prev[id] = JSON.parse(v); } catch (e) {} });
  const res = komNowe_(klienci, pgTable_('Log', ['klient', 'tydzien', 'jednostka', 'data', 'zapisano', 'komentarz_trenera', 'komentarz_dysk']),
    pgTable_('Sesje', ['klient', 'tydzien', 'jednostka', 'data', 'start', 'komentarz_trenera']), pgTable_('Plan', ['klient', 'tydzien', 'jednostka', 'tytul']), prev, today, dayOf);
  const base = linkBase_(), sent = [];
  res.send.forEach(x => {
    try { mailSend_(x.email, komMail_(x.c, x.units, { url: base ? base + '?k=' + x.key + '&t=trener' : '' })); sent.push(x.c.name); }
    catch (e) { if (prev[x.c.id]) res.sig[x.c.id] = prev[x.c.id]; else delete res.sig[x.c.id];   // nie zapamiętujemy: spróbujemy jutro
      try { sheet_('Błędy', ERR_HEADERS).appendRow(plainRow_([new Date(), x.c.id, 'mail', ('mail po komentarzu: ' + e).slice(0, 400), '', 'wieczornyMail'])); } catch (e2) { Logger.log('mail: ' + e); } }
  });
  Object.keys(res.sig).forEach(id => props.setProperty('MKS_' + id, JSON.stringify(res.sig[id]).slice(0, 8000)));
  props.setProperty('MAIL_KOM_DZIEN', JSON.stringify({ day: today, at: new Date().toISOString(), names: sent }));
  Logger.log('Mail po komentarzu: ' + sent.length + ' (' + sent.join(', ') + ')');
}
