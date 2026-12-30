/* Aplikacja klienta (Siła z Ruchu). Wydzielona z index.html, żeby index.html mógł blokować obce skrypty (CSP bez 'unsafe-inline' dla skryptów). */
/* ---------- konfiguracja: klucz z linku (?k=…) zapamiętany w telefonie; ustawienia klienta przychodzą z getData ---------- */
const TMO = new Set();                             // tempo: rozwinięte fazy przy ćwiczeniach (tylko w pamięci strony)
const API_URL = window.API_URL;                    // z config.js
// Klucz działa jak hasło: po zapamiętaniu znika z paska adresu (historia przeglądarki, zrzuty ekranu, udostępniony adres).
// Gdy pamięć telefonu nie działa (np. tryb prywatny), klucz zostaje w adresie, bo inaczej przeładowanie zgubiłoby plan.
// Trening prowadzony przez trenera (panel → „▶ Prowadź”): ?prowadz=<klient_id>[&j=<tydzień>|<jednostka>]. Zapytania idą z biletem
// Google trenera (tr_tok, zapisuje go panel) zamiast klucza klienta; klucz trenera-klienta w pamięci („key”) zostaje nietknięty.
const LIVE = (() => { const v = new URLSearchParams(location.search).get('prowadz') || ''; return /^[\w.-]{1,40}$/.test(v) ? v.toLowerCase() : ''; })();
let LIVE_J = LIVE ? new URLSearchParams(location.search).get('j') || '' : '';
const KEY_LINK = !LIVE && !!new URLSearchParams(location.search).get('k');   // wejście z linku od trenera (ekran powitalny)
// iPhone w Safari (nie z ekranu głównego): klucz zostaje w pasku adresu. Ikona dodana „Do ekranu początkowego” bierze bieżący adres
// i startuje z osobną pamięcią, więc bez ?k= w adresie pytała o link przy każdym otwarciu (27.11, klient dodał ikonę po powitaniu).
const KEEP_K = (() => { try { return TL.welPlatform(navigator.userAgent, navigator.maxTouchPoints) === 'ios' && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone === true); } catch (e) { return false; } })();
let VIEW = false;   // „Widok klienta” (30.11): link innego klienta na urządzeniu trenera z wybranym „Mój trening” (tr_own z panelu)
const KEY = (() => {
  if (LIVE) return 'L_' + LIVE;                    // pamięć telefonu trenera osobno dla każdego prowadzonego klienta
  const k = new URLSearchParams(location.search).get('k');
  try {
    const p = TL.keyPick(k, localStorage.getItem('key'), localStorage.getItem('tr_own'), localStorage.getItem('tr_dev'));
    VIEW = p.view;                                 // klucz klienta zostaje w adresie (przeładowanie = dalej jego widok), pamięć „key” = plan trenera
    if (p.store) {
      if (localStorage.getItem('key') !== p.key) localStorage.setItem('key', p.key);
      if (k && localStorage.getItem('key') === k && !KEEP_K) history.replaceState(history.state, '', TL.urlNoKey(location.pathname, location.search, location.hash));
    }
    return p.key;
  } catch (e) { return k || ''; }
})();
let PAIN = false;      // Klienci F „bol” = TAK → kolano i bark zawsze zaznaczone
let SIMPLE = false;    // Klienci G „tryb” = PROSTY
let EXTRA_DEF = 0;     // Klienci H „dod_serie”; Plan „dod_serie” nadpisuje
let NAME = '';
let SCALE = 'RPE';     // Klienci K „skala” (RPE/RIR); przełącznik w nagłówku zapamiętany w telefonie (sc_<klucz>)
let OLY_CEIL = 0.05;   // Klienci L „sufit_oly”: ułamek 1RM ponad plan dla bojów
let CEIL_KG = null;    // Klienci AA „sufit_kg”: kg ponad plan (ma pierwszeństwo przed sufit_oly; null = brak), lib ceilOf
let EDIT = false;    // Klienci N „edycja” = TAK: dodawanie, usuwanie i zamiana na stałe w jednostce trenera
let SWAP = '';         // Klienci J „zamiana”: TRENER (dawne TAK) = zamienniki z planu i bazy, DOWOLNA = cała baza + własna nazwa, '' = brak
function applyCfg(c){
  if (!c) return;
  PAIN = !!c.pain; SIMPLE = !!c.simple; EXTRA_DEF = Number(c.extra) || 0; EDIT = !!c.edit;
  NAME = c.name || ''; document.title = 'Siła z Ruchu – ' + c.name; embSay({ name: NAME });
  if (VIEW) { $('#live-back').setAttribute('aria-label', 'Widok klienta ' + NAME + ': wróć do swojego treningu');
    if (!applyCfg.said && NAME) { applyCfg.said = true; toast('Widok klienta: zapisy idą na konto ' + NAME + '.'); } }
  let own = null; try { own = localStorage.getItem('sc_' + KEY); } catch (e) {}
  SCALE = own || (c.scale === 'RIR' ? 'RIR' : 'RPE');
  OLY_CEIL = c.olyCeil >= 0 ? Number(c.olyCeil) : 0.05;
  CEIL_KG = c.ceilKg === null || c.ceilKg === undefined || c.ceilKg === '' ? null : Number(c.ceilKg);
  SWAP = c.swap === true ? 'TRENER' : c.swap === 'TRENER' || c.swap === 'DOWOLNA' ? c.swap : '';
}
let DATA = null, PLAN = [], LOGS = {}, SESS = {}, cur = {week: 1, day: null};
let TAB = !LIVE && new URLSearchParams(location.search).get('t') === 'trener' ? 'trener' : 'trening';   // ekran z dolnego menu: trening | dysp | plan | postep | trener (&t=trener z maila po komentarzu)
/** losowy znacznik telefonu do „ostatnio otwarta” w panelu trenera (bez danych o urządzeniu); trener w trybie „Prowadź” go nie wysyła */
const DEV = (() => { try { let d = localStorage.getItem('dev');
  if (!/^[0-9a-f]{8,16}$/.test(d || '')) { d = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('dev', d); }
  return d; } catch (e) { return ''; } })();
const dataArgs = () => LIVE || !DEV ? [] : [{ dev: DEV }];
const PULPIT_MQ = matchMedia('(min-width: 1024px)');   // tablet w poziomie i komputer: Postęp → Pulpit (1.12)
let PWS = null, PWA = true;   // Postęp → Tydzień: pokazany poniedziałek; pusty bieżący tydzień pokazuje poprzedni, dopóki klient sam nie przełączy tygodnia
let PT = PULPIT_MQ.matches ? 'pulpit' : 'tyd', PEX = '', PWK = null, PBL = null, PMO = null, PMD = null;   // zakładka, ćwiczenie, tydzień (poniedziałek; null = bieżący), blok (null = ostatni), miesiąc 'RRRR-MM' (null = bieżący) i dotknięty dzień kalendarza miesiąca na ekranie Postęp
let lastMove = null;   // ostatnie przesunięcie jednostki → propozycja „przesuń też kolejne”
const $ = s => document.querySelector(s);
/** czas ruchu z tokens.css (--t-1…--t-4) w ms i krzywa (--e-out …), żeby animacje w JS miały te same liczby co CSS (docs/wyglad.md „Ruch”) */
const tok = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const ms = (v, d) => { const x = parseFloat(tok(v)); return isFinite(x) ? x : d; };
// czyste funkcje z lib.js (testy: tests/lib.test.js)
const { fmtKg, num, esc, blank, plural, nextUnit, likeLast, tplUnit, EFF, EFF_FINE, effFine, effHint, filmOk, filmBig, filmSize, filmTime, EASY_RPE, lightOf, floor25, isNum, setKey, repsDefault, cxParse, cxSum, cxTxt, cxOf, cxNames, cxWarm, repsTxt, localDate,
  addDays, dayDiff, ddmm, weekday, monthShort, units, lightWeeks, blockInfo, unitStats,
  RIR_OPTS, rirOfRpe, rpeOfRir, rirMin, plateZone, lastTop, setNames, exHistory, histBars, planEdit, restSec, fmtClock, plates, STEPS, stepPick, stepKg,
  isOly, RATE, rateOf, olyCap, ceilOf, ceilLocked, sugOly, olyLocked, SWAP_WHY, swapOptions, swapAuto, swapText, parseSwap, loadKind, bandOf, loadKg, bwPlan, bwDefault, bwSwitch, repRange, isEasySwap, easyFromLogs, easySet, EASY_WHY,
  PLATE_M, analyse, vbtOut, pathSVG, groupOf,
  cmjHeight, CMJ_PRESETS, HOOPER, readyBase, verdict, READY_ADVICE,
  doneSets, strengthSeries, records, weeklyTonnage, ZONES, zoneReps, loadCalendar, readySeries, mean, hardSetsByPart, coachNotes, notesByWeek, notesMerge, noteArch, weekSummary, monthSummary, badges, unitSummary, unitRecord, ownWeek, ownNextDay, SECTION_NAMES, sectionRuns, volLogs, circuitGroups, circuitState, circuitLetter, circuitTidy, circuitLink, orderMove, isComplex, ownJoin, ownSplit, complexRepsOk, exSearch, exParts, exRegions, exBrowse, EX_REGIONS, EX_PART_SHORT, timeUnit, repsLabel, STW_PREP, stwGoal, stwAt, stwCues, stwResult, perSide, sidesOf, sidesTxt, sidesShow, tonReps, tempoNorm, tempoTxt, tempoTut, tempoPhases, tempoSay, tutTxt,
  circuitOpt, circuitStep, circuitBreak, isEmom, emomName, emomLogs, SETS_MAX, emomSegs, emomKg, EMOM_PREP, EMOM_COOL, emomStart, emomAt, SKIP_WHY, skipText, parseSkip, cutPlan, SET_SEC, cmjSpread, mp4Fps, slowNameLowFps, cmjFlight, CMJ_FPS, CMJ_G, mondayOf, weekDays, stripWeeks, pickUnit, todayInfo, nextTip, focusSteps, focusStart, blockReport, icsFile, gcalUrl, STAN_PLACES, stanName, STAN_CTX, stanKey, stanRecent, stanAsk, stanApply, stanDrop, CIALO, cialoVal, cialoList, cialoApply, cialoDrop, cialoDelta, rpeCalc, byPos } = window.TL;
/** słowo dla jednostki planu: klient widzi „trening”, trener w „Prowadź” „jednostkę” (jak panel i arkusz; przegląd po #195, T1). `t` = tekst dla klienta, `j` = dla trenera */
const unitWord = (t, j) => LIVE ? j : t;

/* ---------- kolejka offline ---------- */
const QK = 'q_' + KEY;
function qGet(){ try { return JSON.parse(localStorage.getItem(QK) || '[]'); } catch(e){ return []; } }
function qSet(q){ try { localStorage.setItem(QK, JSON.stringify(q)); } catch(e){} }
/* wysłane od ostatniego getData (2.12, docs/zmiany/2026-12-02-serie-po-odswiezeniu.md): serie zapisane z siecią są tylko w pamięci strony,
   a kopia `d_` pochodzi z ostatniego getData; bez tej listy odświeżenie strony bez sieci pokazywało je jako niezrobione.
   useData nakłada ją na dane jak kolejkę; świeże getData zostawia tylko zapisy nowsze niż jego wysłanie */
const QSK = 'qs_' + KEY, QS_FNS = ['logSet', 'deleteSet', 'logNote', 'logSession'], QS_MAX = 400;
function qsGet(){ try { return JSON.parse(localStorage.getItem(QSK) || '[]'); } catch(e){ return []; } }
function qsSet(q){ try { q.length ? localStorage.setItem(QSK, JSON.stringify(q.slice(-QS_MAX))) : localStorage.removeItem(QSK); } catch(e){} }
function qsAdd(fn, payload, t){ if (QS_FNS.indexOf(fn) >= 0) { const q = qsGet(); q.push({ fn, payload, t: t || Date.now() }); qsSet(q); } }
const qsTrim = t0 => qsSet(qsGet().filter(it => it.t >= t0));
// API Apps Script: POST text/plain (bez preflight CORS) → {ok, result} | {ok:false, error}
function call(fn, ...args){
  const body = LIVE ? { fn, token: liveTok(), as: LIVE, args } : { fn, key: KEY, args };
  return fetch(API_URL, { method: 'POST', redirect: 'follow', body: JSON.stringify(body) })
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(j => { if (!j.ok) { if (LIVE && /^Logowanie: /.test(j.error || '')) liveAuthLost(); throw new Error(j.error || 'błąd serwera'); } return j.result; });
}
/* ---------- tryb trenera (prowadzony trening): bilet Google z panelu ---------- */
/** bilet trenera z panelu (tr_tok), ważny jeszcze co najmniej minutę; inaczej '' */
function liveTok(){
  try { const t = localStorage.getItem('tr_tok') || '', p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return p.exp * 1000 > Date.now() + 60e3 ? t : ''; } catch (e) { return ''; }
}
/* para (docs/zmiany/2026-11-29-prowadz-para.md): aplikacja w ramce para.html z tej samej strony, jedna ramka na klienta;
   ramka zgłasza stronie pary imię, przerwę, postęp i wygaśnięcie logowania (embSay), wyjście i logowanie idą do całego okna */
const EMB = (() => { if (!LIVE || window.parent === window) return false;
  try { return parent.location.origin === location.origin && /\/para\.html$/.test(parent.location.pathname); } catch (e) { return false; } })();
function embSay(o){ if (EMB) try { parent.postMessage(Object.assign({ para: LIVE }, o), location.origin); } catch (e) {} }
const embRest = end => embSay({ rest: REST ? { end: REST.end, total: REST.total, name: REST.name } : null, end: !!end });
/* para: strona pary wysyła {scale} (jeden przełącznik RPE / RIR dla obu ramek) i {side} (obie osoby obok siebie) */
if (EMB) window.addEventListener('message', e => {
  if (e.source !== parent || e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
  if ('side' in e.data && document.body.classList.contains('pside') !== !!e.data.side) {   // obok siebie: zwarty układ ramki z imieniem w nagłówku (index.html body.emb.pside)
    document.body.classList.toggle('pside', !!e.data.side); if (DATA) render(); }
  const s = e.data.scale; if ((s !== 'RPE' && s !== 'RIR') || s === SCALE) return;
  SCALE = s; try { localStorage.setItem('sc_' + KEY, SCALE); } catch (x) {}
  if (DATA) render();
});
const LIVE_LOGIN = EMB ? 'trener.html#para/' + (() => { const q = new URLSearchParams(parent.location.search); return [q.get('a'), q.get('b')].filter(Boolean).map(encodeURIComponent).join('/'); })()
  : 'trener.html#prowadz/' + encodeURIComponent(LIVE);
/** bilet wygasł w trakcie treningu: zapisy czekają w kolejce, link do ponownego logowania wraca tu po zalogowaniu */
function liveAuthLost(){
  const a = $('#live-back'); if (a && !a.classList.contains('warn')) { a.textContent = 'Zaloguj się ›'; a.setAttribute('aria-label', 'Zaloguj się ponownie w panelu'); a.href = LIVE_LOGIN; if (EMB) a.target = '_top'; a.classList.add('warn'); embSay({ auth: false }); toast('Logowanie wygasło. Zapisy czekają w telefonie – zaloguj się ponownie w panelu.'); }
}
/** start bez ważnego biletu: najpierw logowanie w panelu (po nim panel wraca do tego treningu) */
function liveLogin(){
  $('#nav').hidden = true;
  head('Prowadzisz trening', 'Zaloguj się');
  $('#main').innerHTML = `<section class="card first"><div class="cn">Zaloguj się w panelu trenera</div><p class="sub">Prowadzenie treningu działa tylko po zalogowaniu Twoim kontem Google. Po zalogowaniu wrócisz tutaj.</p>
    <a class="btn p" href="${LIVE_LOGIN}">Zaloguj się</a></section>`;
  setSync('');
}
/* ---------- zgłaszanie błędów do zakładki „Błędy” (trener widzi je w Przeglądzie) ----------
 * Najwyżej ERR_DAY zgłoszeń dziennie, ten sam opis raz na dzień; bez kolejki (gdy nie ma sieci, nie ma czego zgłaszać).
 */
const ERR_DAY = 5, ERK = 'err_' + KEY;
const isNet = e => /Failed to fetch|NetworkError|Load failed|HTTP 5|timeout|^offline – w kolejce/i.test(String(e && e.message || e));
function reportErr(kind, msg){
  try {
    if (!KEY || navigator.onLine === false || !msg || /Logowanie: /.test(String(msg))) return;
    const day = localDate(), m = JSON.parse(localStorage.getItem(ERK) || '{}'), s = m.day === day ? m : { day, n: 0, seen: [] }, k = kind + '|' + String(msg).slice(0, 120);
    if (s.n >= ERR_DAY || s.seen.indexOf(k) >= 0) return;
    s.n++; s.seen.push(k); localStorage.setItem(ERK, JSON.stringify(s));
    // wersja z sw.js (kolumna „wersja”): inna niż świeżo opublikowana = telefon wziął stare pliki z pamięci
    let ver; try { ver = swVer(); } catch (e) { ver = Promise.resolve(''); }   // błąd przed definicją SW_VER (TDZ)
    ver.catch(() => '').then(v => call('logError', { kind, msg: String(msg).slice(0, 400), ver: v || '', ua: navigator.userAgent })).catch(() => {});
  } catch (e) {}
}
window.addEventListener('error', e => reportErr('js', (e.message || 'błąd') + ' @' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || '')));
window.addEventListener('unhandledrejection', e => { const r = e.reason; if (!isNet(r)) reportErr('js', 'obietnica: ' + (r && r.message || r)); });
/* kolejka offline (P01 przeglądu Antigravity, docs/zmiany/2026-12-02-kolejka-offline.md):
   jedna kolejka FIFO w localStorage; wysyła ją tylko jeden flush naraz (QRUN), każda pozycja schodzi z kolejki
   dopiero po udanym zapisie i po ponownym odczycie kolejki (po id), więc zapis dopisany w trakcie wysyłania zostaje;
   nowy zapis przy niepustej kolejce idzie na jej koniec, żeby starszy zapis nie nadpisał nowszego */
const QW = {};                 // id pozycji → {res, rej}: send() czekający na wysłanie z kolejki
const QBAD = new Set();        // pozycje odrzucone przez serwer w tej wizycie: zapis z send() ich nie ponawia (load / online / odświeżenie tak)
let QRUN = null, QAGAIN = false, QFULL = false;
const qId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const qStop = e => isNet(e) || /^Logowanie: /.test(String(e && e.message || e));   // bez sieci / bez logowania: dalsze pozycje też nie przejdą
function qPush(fn, payload){ const q = qGet(), it = { id: qId(), fn, payload, t: Date.now() }; q.push(it); qSet(q); return it; }
function qWait(id, ok, v){ const w = QW[id]; if (!w) return; delete QW[id]; ok ? w.res(v) : w.rej(v); }
/* Trener zmienił kolejność ćwiczeń, a telefon miał jeszcze stary plan: serwer zapisał serię przy właściwym ćwiczeniu (logSet → moved, planNr_).
   PLAN_OLD = pobierz nowy plan przy najbliższej bezczynności (arGo), do tego czasu kolejne serie też trafiają po nazwie. */
let PLAN_OLD = false;
function movedTo(payload, r){ if (!r || !r.moved) return payload; PLAN_OLD = true; return Object.assign({}, payload, { order: r.moved }); }
function send(fn, payload){
  setSync('save');
  if (qGet().length) {                                            // starsze zapisy czekają: ten idzie za nimi
    const { id } = qPush(fn, payload), pr = new Promise((res, rej) => QW[id] = { res, rej });
    flush(true); return pr;
  }
  const t = Date.now();
  return call(fn, payload).then(r => { qsAdd(fn, movedTo(payload, r), t); setSync(qGet().length ? 'queue' : 'ok'); return r; })
    .catch(err => { qPush(fn, payload); setSync('queue');
      if (!isNet(err)) reportErr('zapis', fn + ': ' + err.message); throw err; });
}
/** wysyła kolejkę; drugie wywołanie w trakcie nie startuje drugiej wysyłki, tylko zamawia jeszcze jedno przejście (quick = z send(): bez pozycji odrzuconych w tej wizycie) */
function flush(quick){
  if (QRUN) { QFULL = QFULL || !quick; QAGAIN = true; return QRUN; }
  if (!qGet().length) return Promise.resolve();                  // pusta kolejka: bez zmiany napisu „gotowe”
  QFULL = !quick;
  QRUN = (async () => {
    try { do { QAGAIN = false; const full = QFULL; QFULL = false; await qPass(!full); } while (QAGAIN); }
    catch (e) {}
    finally { QRUN = null; qAfter(); }
  })();
  return QRUN;
}
async function qPass(skipBad){
  const q0 = qGet(); if (q0.some(it => !it.id)) qSet(q0.map(it => it.id ? it : Object.assign({ id: qId() }, it)));   // kolejka sprzed 2.12 (bez id)
  const tried = new Set();
  for (;;) {
    const it = qGet().find(x => !tried.has(x.id) && !(skipBad && QBAD.has(x.id))); if (!it) return;
    tried.add(it.id);
    let r;
    try { r = await call(it.fn, it.payload); }
    catch (e) {
      if (qStop(e)) return;                                       // kolejność zostaje: nic dalej nie idzie przed tą pozycją
      QBAD.add(it.id); qWait(it.id, false, e); continue;          // serwer odrzucił: zostaje w kolejce (zgłoszenie po dobie niżej), reszta idzie dalej
    }
    qSet(qGet().filter(x => x.id !== it.id)); qsAdd(it.fn, movedTo(it.payload, r), it.t); QBAD.delete(it.id); qWait(it.id, true, r);
  }
}
function qAfter(){
  const rest = qGet();
  rest.forEach(it => qWait(it.id, false, new Error('offline – w kolejce')));   // send() czekający na pozycję, która nie przeszła = „w kolejce”
  setSync(rest.length ? 'queue' : 'ok');
  const old = rest.filter(it => it.t && Date.now() - it.t > 864e5);           // zapis, który nie przechodzi od ponad doby mimo sieci
  if (old.length && navigator.onLine !== false) reportErr('kolejka', old.length + ' zapisów czeka od ' + Math.round((Date.now() - Math.min(...old.map(it => it.t))) / 36e5) + ' h: ' + [...new Set(old.map(it => it.fn))].join(', '));
  // wysłane serie przestają być żółte
  document.querySelectorAll('.set .ok.pend').forEach(b => {
    const r = b.closest('.set'), ex = PLAN.find(x => x.week === cur.week && x.day === cur.day && x.order === +r.dataset.o);
    if (ex && !queued(ex, r.dataset.s)) b.classList.remove('pend');
  });
}
window.addEventListener('online', () => flush());
/* ---------- napis stanu w górnym pasku (3.12, PR 1 przeglądu UX, docs/zmiany/2026-12-04-stan-polaczenia.md) ----------
 * setSync(stan): 'ok' = „● 23:58” (godzina ostatnich danych z serwera, `sa_<klucz>`), 'save' zapisuję, 'load' wczytuję,
 * 'queue' zapisy czekają, 'net' brak połączenia, 'srv' błąd serwera (oba z godziną danych), 'err' bez danych, '' pusto;
 * inny tekst (filmy) idzie bez zmian. Ostrzeżenia (.warn) są pigułką; dotknięcie napisu = okno „Połączenie” (openConn). */
const SAK = 'sa_' + KEY;
let SYNC_ST = '', SYNC_AT = 0, SYNC_OK = 0;   // SYNC_AT = ostatnie dane z serwera (getData), SYNC_OK = ostatnia udana rozmowa z serwerem (też zapis)
try { SYNC_AT = +localStorage.getItem(SAK) || 0; } catch (e) {}
function syncAt(){ SYNC_AT = Date.now(); try { localStorage.setItem(SAK, String(SYNC_AT)); } catch (e) {} }
const hmTxt = t => new Date(t).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
/** „23:58”, z innego dnia „2.12, 23:58”, bez znanej chwili '' */
function atTxt(t){ if (!t) return ''; const d = new Date(t); return (localDate(d) === localDate() ? '' : d.getDate() + '.' + (d.getMonth() + 1) + ', ') + hmTxt(t); }
const offNet = () => navigator.onLine === false;
function syncLabel(st){
  const q = qGet().length, at = atTxt(SYNC_AT), data = at ? ' · dane z ' + at : ' · ostatnie dane';
  const qs = q + ' ' + plural(q, 'zapis czeka', 'zapisy czekają', 'zapisów czeka'), W = ik('warn') + ' ';
  switch (st) {
    case 'ok': return ['● <span class="syl">Na bieżąco · </span>' + esc(atTxt(SYNC_OK)), ''];
    case 'save': return ['zapisuję…', ''];
    case 'load': return [ik('again') + ' wczytuję…', ''];
    case 'queue': return [W + (offNet() ? 'Bez sieci · ' : '') + esc(qs), 'warn'];
    case 'net': return [W + (offNet() ? 'Bez sieci' : 'Brak połączenia') + esc(data), 'warn'];
    case 'srv': return [W + 'Błąd serwera' + esc(data), 'warn'];
    case 'err': return [W + 'Błąd', 'warn'];
    case '': return ['', ''];
    default: return [esc(st), /niewysłany|brak sieci/.test(st) ? 'warn' : ''];
  }
}
function setSync(st){
  if (st === 'ok') SYNC_OK = Date.now();
  SYNC_ST = st;
  const e = $('#sync'), [h, k] = syncLabel(st);
  e.innerHTML = h ? '<span class="sp">' + h + '</span>' : ''; e.hidden = !h; e.dataset.st = st;   // pigułka (.warn) w środku: cel dotyku zostaje 44 px
  e.classList.toggle('warn', k === 'warn');
  e.classList.toggle('quiet', /^(ok|save)?$/.test(st));        // quiet = nic do zrobienia (para obok siebie chowa)
  staleDraw(); sentDraw();
}
/* ---------- stare dane (23.12): pasek ruchu pod górnym paskiem i fiszka #stl „Pokazuję dane z …” ----------
 * Przy starcie ekran rysuje się z pamięci telefonu; dopóki serwer nie odpowie, body.loading daje pasek pod nagłówkiem,
 * a gdy te dane są starsze niż OLD_H, fiszka przy menu mówi, z kiedy są i czym skończyło się odświeżanie. Dotyk przechodzi przez nią. */
const OLD_H = 3;
let STALE = 0, STALE_T = 0;                                         // STALE = chwila pokazywanych starych danych (0 = nie ma o czym mówić)
function staleStart(){ if (SYNC_AT && Date.now() - SYNC_AT > OLD_H * 36e5) STALE = SYNC_AT; }
function staleDraw(){
  document.body.classList.toggle('loading', SYNC_ST === 'load');
  if (!STALE || EMB) return;
  const end = /^(ok|net|srv|queue)$/.test(SYNC_ST), when = localDate(new Date(STALE)) === addDays(localDate(), -1) ? 'wczoraj, ' + hmTxt(STALE) : atTxt(STALE);
  if (!end && SYNC_ST !== 'load') return;
  let b = $('#stl'); if (!b) { document.body.insertAdjacentHTML('beforeend', '<div id="stl" role="status"></div>'); b = $('#stl'); }
  b.hidden = false; b.dataset.st = SYNC_ST;
  b.innerHTML = SYNC_ST === 'load' ? `Pokazuję dane z ${esc(when)}<small>Pobieram nowe…</small>` : SYNC_ST === 'ok' ? 'Dane są już aktualne'
    : `Nadal dane z ${esc(when)}<small>${offNet() ? 'Bez sieci' : 'Serwer nie odpowiada'}, spróbuję ponownie sam</small>`;
  if (end) { STALE = 0; clearTimeout(STALE_T); STALE_T = setTimeout(() => { b.hidden = true; }, SYNC_ST === 'ok' ? 2500 : 6000); }
}
/** okno „Połączenie” po dotknięciu napisu: co się dzieje, godzina danych, kolejka, wersja, „Odśwież teraz” */
function openConn(){
  const q = qGet().length, w = /^(queue|net|srv|err)$/.test(SYNC_ST);
  const head = SYNC_ST === 'queue' || (q && offNet()) ? (offNet() ? 'Bez sieci' : 'Zapisy czekają') : SYNC_ST === 'net' ? (offNet() ? 'Bez sieci' : 'Brak połączenia') : SYNC_ST === 'srv' ? 'Błąd serwera' : 'Połączenie';
  const say = q ? q + ' ' + plural(q, 'zapis jest', 'zapisy są', 'zapisów jest') + ' w telefonie. Wyślą się same, gdy wróci połączenie, możesz trenować dalej.'
    : w ? 'Pokazuję ostatnie dane z telefonu. Zapisy trafią do kolejki i wyślą się same.' : 'Wszystko wysłane.';
  openSheet(`<h2 id="sheet-t">${head}</h2>
    <p>${esc(say)}</p>${verHtml()}
    <button type="button" class="btn${w ? ' p' : ''}" id="cn-try">${w ? 'Spróbuj teraz' : 'Odśwież teraz'}</button><div class="sp8"></div>
    <button type="button" class="btn" data-close>Zamknij</button>`);
  verFill();
  $('#cn-try').onclick = () => { closeSheet(); syncTry(); };
}
/** ręczne odświeżenie (okno „Połączenie”, „⋯ → Odśwież dane”): kolejka, potem świeże dane; bez odpowiedzi komunikat */
function syncTry(){
  setSync('load'); AR_AT = Date.now();
  return refreshData().then(ok => {
    const q = qGet().length;
    if (!ok) toast(offNet() ? 'Brak sieci. Spróbuj za chwilę.' : 'Serwer nie odpowiada. Spróbuj za chwilę.');
    else if (q) toast('Dane odświeżone. ' + q + ' ' + plural(q, 'zapis czeka', 'zapisy czekają', 'zapisów czeka') + ' dalej na wysłanie.');   // serwer odpowiada, ale tej pozycji nie przyjął
  });
}
$('#sync').onclick = () => openConn();
window.addEventListener('offline', () => { if (/^(ok|load)$/.test(SYNC_ST)) setSync('net'); else if (SYNC_ST === 'queue') setSync('queue'); });
window.addEventListener('online', () => { if (SYNC_ST === 'net') refreshData(); });
/** „Prowadź”: serie, które klient zapisał u siebie (Log autor = klient), po odświeżeniu dostają obwódkę i dopisek do następnego rysowania (U24) */
const kSets = () => new Set(Object.values(LOGS).filter(l => l.autor === 'klient' && l.wykonane === 'TAK' && !/^local/.test(l.id)).map(l => l.id));
function freshMark(ids){
  ids.forEach(id => {
    const [, w, d, o, st] = id.split('|'); if (w !== String(cur.week) || d !== cur.day) return;
    const r = document.querySelector(`.set[data-o="${o}"][data-s="${st}"]`); if (!r || r.classList.contains('fresh')) return;
    r.classList.add('fresh');
    r.insertAdjacentHTML('afterend', `<p class="fresh-n">↓ ${esc((DATA.cfg && DATA.cfg.name) || 'Klient')} · zapisane u siebie ${hmTxt(Date.now())}</p>`);
  });
}
/* ---------- nowa wersja aplikacji (U4): wzorzec „prompt for reload” (Workbox, handling-service-worker-updates) ----------
 * Nowy sw.js czeka (bez skipWaiting), aplikacja pokazuje pasek #nv „Jest nowa wersja · Odśwież” (nie przy otwartej klawiaturze);
 * „Odśwież” = {t:'skip'} → controllerchange → przeładowanie. Bez dotknięcia nowa wersja wchodzi przy następnym otwarciu (reg.waiting przy starcie). */
let SW_NEW = null, SW_GO = false, SW_LATER = false, SW_VER = '';
function nvDraw(){
  let b = $('#nv');
  const a = document.activeElement, on = !!SW_NEW && !EMB && !SW_LATER && !(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  if (!on) { if (b) b.hidden = true; return; }
  if (!b) {
    document.body.insertAdjacentHTML('beforeend', `<div id="nv" role="status"><span>Jest nowa wersja aplikacji</span><button type="button" class="btn p" id="nv-go">Odśwież</button><button type="button" class="ghost" id="nv-x" aria-label="Później">${ik('close')}</button></div>`);
    b = $('#nv'); $('#nv-go').onclick = swApply; $('#nv-x').onclick = () => { SW_LATER = true; nvDraw(); };
  }
  b.hidden = false;
}
function swApply(){
  if (!SW_NEW) return location.reload();
  SW_GO = true; SW_NEW.postMessage({ t: 'skip' });
  setTimeout(() => location.reload(), 4000);                        // zapas, gdyby controllerchange nie przyszło
}
/** numer wersji z service workera (publikacja nadaje v<numer>-<commit>; lokalnie „dev”) */
function swVer(){
  const c = navigator.serviceWorker && navigator.serviceWorker.controller;
  if (SW_VER || !c) return Promise.resolve(SW_VER);
  return new Promise(res => { const ch = new MessageChannel(), t = setTimeout(() => res(''), 1500);
    ch.port1.onmessage = e => { clearTimeout(t); SW_VER = String(e.data || ''); res(SW_VER); }; c.postMessage({ t: 'ver' }, [ch.port2]); });
}
const verHtml = () => `<p class="ver">Wersja aplikacji: <b class="mono" data-ver>${esc(SW_VER || '…')}</b><br>${SYNC_AT ? 'Dane z serwera: ' + esc(atTxt(SYNC_AT)) : 'Jeszcze bez danych z serwera'} · w kolejce: ${qGet().length}</p>`;
function verFill(){ swVer().then(v => document.querySelectorAll('[data-ver]').forEach(e => { e.textContent = v || 'nieznana'; })); }
document.addEventListener('focusin', () => nvDraw());
document.addEventListener('focusout', () => setTimeout(nvDraw, 0));
function toast(t){ const e = $('#toast'), s = $('#say'); if (s) { s.textContent = ''; setTimeout(() => { s.textContent = t; }, 50); } e.textContent = t; e.style.display = 'block'; clearTimeout(e._t); e._t = setTimeout(() => e.style.display = 'none', 2500); }

/* ---------- czas jednostki: od pierwszego wpisu do „Zakończ” ---------- */
const TK = 't_' + KEY;
function tGet(){ try { return JSON.parse(localStorage.getItem(TK) || '{}'); } catch(e){ return {}; } }
function tSet(m){ try { localStorage.setItem(TK, JSON.stringify(m)); } catch(e){} }
const skey = () => cur.week + '|' + cur.day;
function curSess(){
  return SESS['local|' + skey()] || Object.values(SESS).find(x => String(x.id).endsWith('|' + skey())) || {};
}
function startOf(){
  let cand = [];
  const m = tGet(), loc = m[skey()], from = m['r|' + skey()]; if (loc) cand.push(loc);
  // awaryjnie: najwcześniejszy zapis serii z serwera (np. inny telefon / wyczyszczona przeglądarka)
  Object.values(LOGS).forEach(l => {
    const p = String(l.id).split('|');
    if (p[0] !== 'local' && p[1] === String(cur.week) && p[2] === String(cur.day) && l.zapisano) {
      const t = Date.parse(l.zapisano); if (!isNaN(t)) cand.push(t);
    }
  });
  if (from) cand = cand.filter(t => t >= from);       // po „Licz od teraz” wcześniejsze zapisy nie cofają startu
  return cand.length ? Math.min(...cand) : (from || null);
}
/** czas treningu od teraz (klient włączył trening przypadkiem albo za wcześnie) */
function restartClock(){
  const m = tGet(); m[skey()] = m['r|' + skey()] = Date.now(); tSet(m); tick();
}
const STALE_H = 4;           // tyle godzin od startu bez zamknięcia treningu → start był zapomniany, liczymy od nowa
const LATE_START_MIN = 30;   // tyle bez żadnej zapisanej serii od startu → pierwsza seria zaczyna liczenie od nowa
function markStart(){
  if (!cur.day || curSess().id) return;           // jednostka już zamknięta – nie liczymy od nowa
  const m = tGet();
  if (!m[skey()]) { m[skey()] = Date.now(); tSet(m); tick(); }
  wake(true);
}
function fmtDur(ms){
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(ss)}` : `${p(m)}:${p(ss)}`;
}
function clockText(){
  const s = curSess();
  if (s.id) return blank(s.czas_min) ? '–' : s.czas_min + ' min';
  const st = startOf();
  return !st ? '00:00' : Date.now() - st > STALE_H * 3600000 ? '–' : fmtDur(Date.now() - st);
}
function tick(){ document.querySelectorAll('.clock').forEach(e => e.textContent = clockText()); }
setInterval(tick, 1000);

/* ---------- sygnał: dźwięk (Web Audio, odblokowany gestem), wibracja, mignięcie ekranu, powiadomienie, gdy aplikacja w tle ----------
 * Ustawienia w telefonie (sg_<klucz>). iPhone nie ma navigator.vibrate: tam dźwięk i powiadomienie.
 */
const SGK = 'sg_' + KEY;
const SG = { sound: true, vib: true, tap: true, vol: 0.7, pre: false, asked: false };   // vib = wibracja sygnałów, tap = wibracja przy dotknięciu
try { Object.assign(SG, JSON.parse(localStorage.getItem(SGK) || '{}')); } catch (e) {}
const sgSave = () => { try { localStorage.setItem(SGK, JSON.stringify(SG)); } catch (e) {} };
let AC = null;
/** przy geście (✓, Start): odblokowanie dźwięku krótkim cichym buforem */
function audioUnlock(){
  try {
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    if (!AC) AC = new C();
    if (AC.state === 'suspended') AC.resume();
    const src = AC.createBufferSource(); src.buffer = AC.createBuffer(1, 1, 22050); src.connect(AC.destination); src.start(0);
    acIdle(400);
  } catch (e) {}
}
function beep(n, freq = 880, dur = 0.18, gap = 0.12){
  if (!AC || !SG.sound) return;
  try {
    clearTimeout(AC_IDLE);
    if (AC.state === 'suspended') AC.resume();
    const t0 = AC.currentTime + 0.03, v = Math.max(0.05, Math.min(1, +SG.vol || 0.7));
    for (let i = 0; i < n; i++) {
      const t = t0 + i * (dur + gap), o = AC.createOscillator(), g = AC.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01);
      g.gain.setValueAtTime(v, t + dur - 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
    }
    acIdle(1000 * n * (dur + gap) + 400);
  } catch (e) {}
}
/** po dźwięku wstrzymaj kontekst audio: Android nie trzyma wtedy systemowej kontrolki multimediów; kolejny sygnał wznawia go (beep → resume) */
let AC_IDLE = null;
function acIdle(ms){ clearTimeout(AC_IDLE); AC_IDLE = setTimeout(() => { try { if (AC && AC.state === 'running') AC.suspend(); } catch (e) {} }, ms); }
const vib = pat => { if (SG.vib && navigator.vibrate) try { navigator.vibrate(pat); } catch (e) {} };
const tapVib = pat => { if (SG.tap && navigator.vibrate) try { navigator.vibrate(pat); } catch (e) {} };   // potwierdzenie dotknięcia (✓ serii, przytrzymanie dnia)
function flash(){ document.body.classList.remove('flash'); void document.body.offsetWidth; document.body.classList.add('flash'); setTimeout(() => document.body.classList.remove('flash'), 1700); }
const END_VIB = [300, 150, 300, 150, 600];
async function notifyBg(title, body){
  if (document.visibilityState === 'visible' || !('Notification' in window) || Notification.permission !== 'granted') return;
  try { const r = await navigator.serviceWorker.ready; await r.showNotification(title, { body, tag: 'trening-sygnal', renotify: true, requireInteraction: true, vibrate: END_VIB, icon: 'icons/icon-192.png', badge: 'icons/favicon-32.png' }); } catch (e) {}
}
/** pierwsza przerwa: prośba o zgodę na powiadomienia (sygnał, gdy aplikacja jest w tle); raz */
function askNotify(){
  if (SG.asked || !('Notification' in window) || Notification.permission !== 'default') return;
  SG.asked = true; sgSave();
  try { Notification.requestPermission().catch(() => {}); } catch (e) {}
}
function restSignal(){ beep(3); vib(END_VIB); flash(); notifyBg('Koniec przerwy', 'Czas na kolejną serię.'); }

/* ---------- przerwa po serii (A 2:00, B 1:30, K 1:00): czas liczony z różnicy zegara, nie z liczby taktów ---------- */
let REST = null;   // {end, total, pre, to, name, last}
const REST_END = 10;
function startRest(ex, sec, label){
  audioUnlock(); askNotify();
  const total = sec || restSec(ex.prio);
  if (REST) clearTimeout(REST.to);
  // ćwiczenie zrobione → w napisie następne niezrobione („Dalej: Farmer Carry”) zamiast zrobionego, żeby przerwa po poprzednim nie myliła
  const nx = !label && cardDone(ex.order) ? curExs().find(e => e.order !== ex.order && !cardDone(e.order)) : null;
  REST = { end: Date.now() + total * 1000, total, pre: false, name: label || ex.name, round: label && / · (przed rundą \d+)$/.test(label) ? label.match(/ · (przed rundą \d+)$/)[1] : '', next: nx ? swName(nx) : '', o: ex.order, u: cur.week + '|' + cur.day, last: null };
  REST.to = setTimeout(restTick, total * 1000 + 30);                  // pojedynczy budzik: w tle mniej przycinany niż interwał
  clearTimeout(restDone.t); $("#rest").classList.remove("done");
  $("#rest").hidden = false; document.body.classList.add("resting");
  wake(true);
  restTick(); embRest();
}
function stopRest(){ if (REST) clearTimeout(REST.to); if (REST && REST.g) GRT = { k: REST.g, t0: Math.min(Date.now(), REST.end) };   // koniec przerwy w obwodzie = początek rundy
  clearTimeout(restDone.t); REST = null; $("#rest").hidden = true; $("#rest").classList.remove("end", "done"); document.body.classList.remove("resting"); embRest(); gfDraw(); }
/* ---------- kompleks (28.12, docs/zmiany/2026-12-28-kompleks-w-nawiasie.md): w wierszu serii „(5+5)” albo „(1+1+1)×3” zamiast sumy. Pole .reps jest ukryte
   i trzyma sumę (tonaż, rekordy bez zmian), jego data-cx = układ tej liczby; przycisk .cx pokazuje układ i otwiera pod wierszem okienko .cxe z − / + ---------- */
/** układ z planu ćwiczenia, gdy jest kompleksem (po zamianie tylko na kompleks z tą samą liczbą części); inaczej null */
const cxEx = ex => { const c = cxParse(ex.reps); return c && (!ex.swap || ex.name.split(/\s+\+\s+/).length === c.p.length) ? c : null; };
/** układ serii w wierszu, zgodny z liczbą w polu (wpisaną albo proponowaną); inaczej null (stara seria z samą sumą) */
const rowCx = row => { const i = row.querySelector('.reps'), c = i && cxParse(i.dataset.cx); return c && cxSum(c) === num(fv(i)) ? c : null; };
const rowCxTxt = row => { const c = rowCx(row); return c ? cxTxt(c) : ''; };
/** powtórzenia wiersza do pokazania: „(5+5)” albo liczba */
const rowReps = row => rowCxTxt(row) || rowVal(row, '.reps');
const cxCls = (t, ph) => 'cx' + (t.length > 6 ? ' l' : '') + (ph ? ' ph' : ''), cxAria = t => (t ? 'Powtórzenia ' + t : 'Wpisz powtórzenia') + ': dotknij, aby zmienić';
const cxBtn = (t, ph) => `<button type="button" class="${cxCls(t, ph)}" aria-expanded="false" aria-label="${esc(cxAria(t))}">${esc(t) || 'powt.'}</button>`;
function cxDraw(row){
  const b = row.querySelector('.cx'); if (!b) return;
  const t = String(rowReps(row));
  b.className = cxCls(t, row.querySelector('.reps').value.trim() === '') + (b.getAttribute('aria-expanded') === 'true' ? ' open' : '');
  b.textContent = t || 'powt.'; b.setAttribute('aria-label', cxAria(t));
}
/** układ, od którego zaczyna okienko: z wiersza; stara suma dzieli się po równo, a gdy się nie da, układ z planu */
function cxNow(row, ex){
  const c = rowCx(row), p = cxEx(ex), n = num(fv(row.querySelector('.reps')));
  return c || (n > 0 && n % p.p.length === 0 ? { p: p.p.map(() => n / p.p.length), n: 1 } : p);
}
function cxSet(row, c){ const i = row.querySelector('.reps'); i.value = String(cxSum(c)); i.dataset.cx = cxTxt(c); i.classList.remove('ph'); cxDraw(row); }
/** jeden krok − / +: k = numer części albo „n” (rundy); co najmniej jedno powtórzenie w serii */
function cxStep(row, ex, k, d){
  const c = cxNow(row, ex), p = c.p.slice(); let n = c.n;
  if (k === 'n') n = Math.min(20, Math.max(1, n + d)); else p[+k] = Math.min(99, Math.max(0, p[+k] + d));
  if (p.some(x => x > 0)) cxSet(row, { p, n });
}
let CXT = null;                                                               // zapisana seria: zapis dopiero po serii dotknięć {row, t}
function cxFlush(){ if (!CXT) return; const { row, t } = CXT; clearTimeout(t); CXT = null; if (row.isConnected) row.querySelector('.reps').dispatchEvent(new Event('change', { bubbles: true })); }
function cxClose(){ document.querySelectorAll('.cxe').forEach(x => x.remove()); document.querySelectorAll('.cx.open').forEach(b => { b.classList.remove('open'); b.setAttribute('aria-expanded', 'false'); }); cxFlush(); }
/** okienko pod wierszem: każde ćwiczenie osobno i rundy w serii; niezapisana seria tylko się wypełnia, zapisana zapisuje się po chwili albo po „Gotowe” */
function cxOpen(row, ex){
  const b = row.querySelector('.cx'), was = b.classList.contains('open');
  cxClose(); if (was) return;
  document.querySelectorAll('.rate, .efp').forEach(x => x.remove()); document.querySelectorAll('.ef.open').forEach(x => x.classList.remove('open'));
  b.classList.add('open'); b.setAttribute('aria-expanded', 'true');
  row.insertAdjacentHTML('afterend', `<div class="cxe" role="group" aria-label="Powtórzenia serii ${esc(row.dataset.s)}"></div>`);
  const box = row.nextElementSibling, names = cxNames(ex.name, cxNow(row, ex).p.length);
  const line = (k, t, v, min) => `<div class="cxr${k === 'n' ? ' n' : ''}"><span>${t}</span><button type="button" data-cxk="${k}" data-d="-1" ${v <= min ? 'disabled' : ''} aria-label="${k === 'n' ? 'Rundy' : t}: mniej">−</button><b aria-live="polite">${v}</b><button type="button" data-cxk="${k}" data-d="1" aria-label="${k === 'n' ? 'Rundy' : t}: więcej">+</button></div>`;
  const draw = () => {
    const c = cxNow(row, ex), n = cxSum(c);
    box.innerHTML = c.p.map((v, i) => line(i, esc(names[i]), v, 0)).join('') + line('n', 'Rundy w serii<small>ile razy całość bez odkładania</small>', c.n, 1) +
      `<div class="cxs"><span><b>${esc(cxTxt(c))}</b> = ${n} ${plural(n, 'powtórzenie', 'powtórzenia', 'powtórzeń')}</span><button type="button" class="btn p">Gotowe</button></div>`;
    box.querySelectorAll('[data-cxk]').forEach(x => x.onclick = () => {
      cxStep(row, ex, x.dataset.cxk, +x.dataset.d); draw();
      const f = box.querySelector(`[data-cxk="${x.dataset.cxk}"][data-d="${x.dataset.d}"]`); if (f && !f.disabled) f.focus({ preventScroll: true });
      if (CXT) clearTimeout(CXT.t);
      CXT = { row, t: setTimeout(cxFlush, row.dataset.st ? 700 : 0) };
    });
    box.querySelector('.btn').onclick = () => { if (row.querySelector('.reps').value.trim() === '' || !rowCx(row)) { cxSet(row, c); CXT = CXT || { row, t: 0 }; } cxClose(); b.focus({ preventScroll: true }); if (tlOn() || EMB) tlLights(); };
  };
  draw(); box.querySelector('button:not([disabled])').focus({ preventScroll: true });
}
/** wartość z pola serii (wpisana albo propozycja) i seria w skrócie: „24 kg × 10”, „BW × 8”, „20 m”, „45 s”, „8/str”, „10/8” */
const rowVal = (row, c) => { const i = row && row.querySelector(c); return i ? fv(i) : ''; };
const rowUnit = row => ({ 'sek.': 's', metry: 'm', min: 'min' })[(row.querySelector('.reps') || { dataset: {} }).dataset.u] || '';
function rowTxt(row){
  const kg = rowVal(row, '.kg'), u = rowUnit(row), a = rowVal(row, '.sdl'), b = rowVal(row, '.sdr'), n = a && b ? (a === b ? a : a + '/' + b) : rowReps(row);
  const reps = n && n + (u ? ' ' + u : '') + (a && a === b ? '/str' : '');
  return kg && reps ? (/^\d/.test(kg) ? kg + ' kg' : kg) + ' × ' + reps : '';
}
/** co teraz (18.12): następna niezapisana seria ćwiczenia („Seria 3 · 110 kg × 5”), po ostatniej „Dalej: …”, w obwodzie runda */
function restNow(r){
  if (r.round) return 'Runda ' + r.round.replace(/\D+/g, '');
  // w podglądzie innej jednostki numer ćwiczenia oznacza co innego: wtedy bez serii
  const row = r.u === cur.week + '|' + cur.day && [...document.querySelectorAll(`.set[data-o="${r.o}"]`)].find(x => /^[px]$/.test(x.dataset.k || '') && !x.dataset.st);
  if (row) {
    const w = rowTxt(row);
    return 'Seria ' + row.dataset.s + (w ? ' · ' + w : '');
  }
  return r.next ? 'Dalej: ' + r.next : 'Czas na serię';
}
/** koniec przerwy (18.12): pasek przerwy zostaje 3 s z napisem „Koniec przerwy” i następną serią, zamiast osobnego powiadomienia */
function restDone(r){
  stopRest(); const el = $("#rest"), t = restNow(r);
  el.hidden = false; el.classList.add("done"); document.body.classList.add("resting");
  $("#rlbl").textContent = 'Koniec przerwy'; $("#rtime").textContent = t; $("#rfill").style.width = '100%';
  const s = $('#say'); if (s) { s.textContent = ''; setTimeout(() => { s.textContent = 'Koniec przerwy. ' + t + '.'; }, 50); }
  restDone.t = setTimeout(() => { if (!REST) { el.hidden = true; el.classList.remove("done"); document.body.classList.remove("resting"); } }, 3000);
}
/** napis nad zegarem przerwy (5.12): bez nazwy ćwiczenia (widać ją na ekranie); po ostatniej serii „Dalej: …”, w obwodzie numer rundy */
function restLabel(r, last){
  if (r.next) return (last ? 'Zaraz koniec · dalej: ' : 'Dalej: ') + r.next;
  return (last ? 'Zaraz koniec' : 'Przerwa') + (r.round ? ' · ' + r.round : '');
}
function restTick(){
  if (!REST) return;
  const left = (REST.end - Date.now()) / 1000;
  if (left <= 0) { const r = REST; restDone(r); embRest(true); restSignal(); return; }
  if (SG.pre && !REST.pre && left <= 10 && REST.total > 15) { REST.pre = true; vib(150); beep(1, 660, 0.12); }
  const last = left <= REST_END;                                       // ostatnie 10 s: czerwone cyfry i pasek, „Zaraz koniec”
  if (REST.last !== last) { REST.last = last; $("#rest").classList.toggle("end", last); $("#rlbl").textContent = restLabel(REST, last); }
  $("#rtime").textContent = fmtClock(left);
  $("#rfill").style.width = Math.min(100, 100 * left / REST.total) + "%";
}
setInterval(restTick, 250);
document.querySelectorAll("[data-r]").forEach(b => b.onclick = () => restAdd(+b.dataset.r));
/** −15 / +15 s przerwy, 0 = pomiń (pasek przerwy i pełny ekran obwodu) */
function restAdd(d){
  if (!REST) return;
  if (!d) { stopRest(); return; }
  REST.end += d * 1000; REST.total = Math.max(REST.total, (REST.end - Date.now()) / 1000);
  if ((REST.end - Date.now()) / 1000 > 10) REST.pre = false;
  clearTimeout(REST.to); REST.to = setTimeout(restTick, Math.max(0, REST.end - Date.now()) + 30);
  restTick(); embRest();
}
$("#r-set").onclick = openSignal;
/** ustawienia sygnału przerwy i EMOM + „Sprawdź sygnał” */
function openSignal(){
  const ios = !navigator.vibrate, perm = 'Notification' in window ? Notification.permission : 'brak';
  openSheet(`<h2 id="sheet-t" data-free>Dźwięk i wibracje</h2><p class="sub">Sygnał: koniec przerwy, minuty EMOM i stoper. W tle zamiast niego powiadomienie.</p>
    <button type="button" class="btn tg" data-sg="sound">Dźwięk sygnału</button>
    <label class="fl">Głośność<input type="range" class="scrub" id="sg-vol" min="10" max="100" value="${Math.round(100 * (+SG.vol || 0.7))}"></label>
    <button type="button" class="btn tg" data-sg="vib" ${ios ? 'disabled' : ''}>Wibracja sygnału</button>
    <button type="button" class="btn tg" data-sg="tap" ${ios ? 'disabled' : ''}>Wibracja przy dotknięciu (✓ serii)</button>
    <button type="button" class="btn tg" data-sg="pre">Krótka wibracja 10 s przed końcem</button>
    <button type="button" class="btn" id="sg-test">Sprawdź sygnał</button>
    ${perm === 'default' ? '<button type="button" class="btn" id="sg-perm">Włącz powiadomienia (sygnał w tle)</button>' : ''}
    <p class="sub">${ios ? 'Ten telefon nie wibruje z przeglądarki (iPhone): zostaje dźwięk i powiadomienie. ' : ''}${perm === 'denied' ? 'Powiadomienia są wyłączone w ustawieniach przeglądarki — w tle sygnału nie będzie. ' : perm === 'brak' ? 'Ta przeglądarka nie pokazuje powiadomień. ' : ''}Telefon wyciszony: dźwięk idzie głośnością multimediów; wibracja zależy od trybu (wibracje / wyciszony).</p>
    <button type="button" class="btn p" data-close>Gotowe</button>`);
  const draw = () => document.querySelectorAll('#sheet [data-sg]').forEach(b => b.setAttribute('aria-pressed', String(!!SG[b.dataset.sg] && !b.disabled)));
  document.querySelectorAll('#sheet [data-sg]').forEach(b => b.onclick = () => { SG[b.dataset.sg] = !SG[b.dataset.sg]; sgSave(); draw(); });
  $('#sg-vol').oninput = e => { SG.vol = +e.target.value / 100; sgSave(); };
  $('#sg-test').onclick = () => { audioUnlock(); beep(3); vib(END_VIB); flash(); };
  const pb = $('#sg-perm'); if (pb) pb.onclick = () => { SG.asked = true; sgSave(); Notification.requestPermission().then(() => { closeSheet(); openSignal(); }).catch(() => {}); };
  draw();
}

/* ---------- EMOM: zegar minut z sygnałem; liczba rund = liczba serii roboczych (− / + dodaje albo zdejmuje serie), pełny ekran z oceną rundy.
   Od 22.12 (docs/zmiany/2026-12-22-emom-zegar.md): odliczanie przed startem, pauza, start od wybranej rundy, cooldown; stan liczy lib emomAt ---------- */
const EMK = 'em_' + KEY, EMOK = 'emo_' + KEY;
let EM = (() => { try { return JSON.parse(localStorage.getItem(EMK) || 'null'); } catch (e) { return null; } })();   // {k: tydz|jedn|nr, start, go, from, m: ostatnia zasygnalizowana minuta, cue, pause?, r?: runda wybrana w pauzie, cool?, n?}
const EMO = { prep: 10, cool: 0 };                 // „Start za” (s) i „Cooldown po” (min), pamięć telefonu
try { Object.assign(EMO, JSON.parse(localStorage.getItem(EMOK) || '{}')); } catch (e) {}
const EM_TAP = 600;                                // ms: podwójne dotknięcie oceny
let EMFS = null;                                   // otwarty pełny ekran: {o, end: liczba minut po końcu zegara albo 0}
const emKey = ex => cur.week + '|' + cur.day + '|' + ex.order;
const emSave = () => { try { localStorage.setItem(EMK, JSON.stringify(EM)); } catch (e) {} };
/** koniec albo wyczyszczenie treningu: zegar minut tej jednostki nie sygnalizuje dalej */
function emEnd(){ if (EM && EM.k.startsWith(cur.week + '|' + cur.day + '|')) { EM = null; emSave(); } emClose(); GRT = null; }
const emBox = o => document.querySelector(`.emom[data-emom="${o}"]`);
const emSeg = (k, label, opts, txt) => `<div><span>${label}</span><div class="em-sg" role="group" aria-label="${label}">${opts.map(v => `<button type="button" data-emo="${k}" data-v="${v}" aria-pressed="${EMO[k] === v}">${txt(v)}</button>`).join('')}</div></div>`;
function emomBox(ex){
  return `<div class="emom" data-emom="${ex.order}" role="group" aria-label="EMOM">
      <div class="em-top"><span class="em-l">EMOM · rundy</span><b class="em-n">0</b><span class="em-of">/ ${ex.sets}</span><b class="em-t" aria-label="Minuta EMOM">–</b></div>
      <div class="em-b"><button type="button" class="btn em-go">${ik('play')} Start minut</button><button type="button" class="btn go em-fs">${ik('full')} Pełny ekran</button></div>
      ${emTgHtml(ex, 'em-tg')}
      <div class="em-set">${emSeg('prep', 'Start za', EMOM_PREP, v => v + ' s')}${emSeg('cool', 'Cooldown po', EMOM_COOL, v => v ? v + ' min' : 'brak')}</div></div>`;
}
/** „Ile rund dziś − n +”: liczba serii roboczych ćwiczenia */
function emTgHtml(ex, cls){
  return `<div class="${cls}"><span>Ile rund dziś<small>Plan ${ex.planSets || ex.sets}. − / + zdejmuje albo dodaje serie w tabeli.</small></span>
      <button type="button" class="em-minus" aria-label="Mniej rund">−</button><b class="em-cnt" aria-live="polite">${ex.sets}</b><button type="button" class="em-plus" aria-label="Więcej rund">+</button></div>`;
}
/** krótki stan zegara w karcie */
const emTxt = v => v.phase === 'prep' ? 'start za ' + v.left : v.phase === 'pause' ? 'pauza · ' + fmtClock(v.left) : v.phase === 'cool' ? 'cooldown ' + fmtClock(v.left) : 'min ' + v.m + ' · ' + fmtClock(v.left);
const emClk = v => v.phase === 'prep' ? String(v.left) : fmtClock(v.left);
function emTick(){
  if (!EM) return;
  const o = EM.k.split('|')[2], here = cur.week + '|' + cur.day + '|' + o === EM.k, box = here && emBox(o), now = Date.now();
  let v = emomAt(EM, now);
  if (v.phase === 'run' && box && box._end && v.m > box._end()) {   // ostatnia minuta minęła: długi sygnał, potem cooldown albo koniec
    const n = box._end(), total = EMO.cool * 60000, end = EM.start + n * 60000 + total;   // od końca minuty, nie od chwili powrotu z tła
    EM = total && end > now ? { k: EM.k, n, cool: { end, total } } : null; emSave();
    beep(3); vib(END_VIB); flash(); notifyBg('EMOM: koniec rund', n + ' ' + plural(n, 'minuta', 'minuty', 'minut') + (EM ? '. Teraz cooldown.' : '.'));
    if (!EM && EMFS && EMFS.o === +o) EMFS.end = n;
    box._draw(); return;
  }
  if (v.phase === 'done') {                        // cooldown minął
    if (EMFS && EMFS.o === +o) EMFS.end = EM.n;
    EM = null; emSave(); beep(3); vib(END_VIB); flash(); notifyBg('Cooldown: koniec', 'EMOM zrobiony.');
    if (box) box._draw(); return;
  }
  if (v.phase === 'prep' && v.left <= 3 && EM.cue !== v.left) { EM.cue = v.left; emSave(); beep(1, 660, 0.12); vib(80); }
  if (v.phase === 'run' && v.m > (EM.m || 0)) {
    const first = v.m === (EM.from || 1); EM.m = v.m; emSave();
    if (first) { beep(1, 988, 0.25); vib(200); } else { beep(2, 988, 0.2); vib([250, 120, 250]); notifyBg('EMOM: minuta ' + v.m, 'Kolejna runda.'); }
  }
  if (!box) return;
  box.querySelector('.em-t').textContent = emTxt(v);
  if (box.dataset.ph !== v.phase) { box._draw(); return; }        // odliczanie → minuta: inne przyciski
  const fs = EMFS && EMFS.o === +o && !EMFS.end && $('#emfs'); if (!fs) return;
  const fm = fs.querySelector('.ef-m'); if (fm && v.phase === 'run') fm.textContent = v.m;
  fs.querySelector('.ef-clk').textContent = emClk(v);
  const w = v.phase === 'prep' ? 1 - (EM.go - now) / Math.max(1000, EM.prep || 1000) : v.part;
  fs.querySelector('.ef-bar i').style.width = Math.round(w * 100) + '%';
}
setInterval(emTick, 250);
function emClose(){ const fs = $('#emfs'); if (fs) fs.remove(); EMFS = null; GF = null; document.body.classList.remove('emfs-on'); scrollLockSync(); }
// Bez powiększania dwoma palcami (26.11): Safari na iPhonie ignoruje user-scalable=no, a gest zatrzymuje dopiero gesturestart / gesturechange (tylko iOS).
// Własne powiększanie (np. odtwarzacz w panelu) działa na zdarzeniach pointer, więc tego nie dotyczy.
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (EMFS || GF) && !STWO && $('#sheet').hidden) emClose(); });
/** cztery oceny na pełnym ekranie (EMOM i obwód): dotknięcie zapisuje serię; sel = ocena poprawianej serii (null = nowa) */
const fsLbl = (k, oly) => (oly ? RATE : EFF)[k].label;
const fsRates = (oly, sel) => `<div class="ef-ev">${['L', 'S', 'W', 'X'].map(k => `<button type="button" class="${{ L: 'g', S: 'y', W: 'r', X: 'x' }[k]}" data-emrate="${k}"${sel === null ? '' : ` aria-pressed="${k === sel}"`}>${k === 'X' ? '✖' : '●'} ${fsLbl(k, oly)}</button>`).join('')}</div>`;
const fsSave = (row, k, oly) => row._save(k === 'X' ? 'x' : 'ok', oly ? k : '', k === 'X' ? '' : (oly ? RATE : EFF)[k].rpe);
const rowRate = row => row.dataset.st === 'x' ? 'X' : row.dataset.rate || lightOf(row.dataset.rpe) || '';
function bindEmom(ex, s0, h){
  const box = emBox(ex.order); if (!box) return;
  const o = ex.order, go = box.querySelector('.em-go'), oly = !!document.querySelector(`.set[data-o="${o}"] .lt`);
  const on = () => !!EM && EM.k === emKey(ex);
  const redraw = () => { const b = emBox(o); if (b && b._draw) b._draw(); };   // karta bywa przerysowana: rysuj tę, która jest na ekranie
  const rows = () => workRows(o), done = () => rows().filter(r => r.dataset.st);
  // „−” zdejmuje tylko ostatnią dodaną, niezapisaną serię (nie mniej niż w planie i niż zrobione)
  const lastFree = () => { const xs = h.rowsOf(o, 'x'), r = xs[xs.length - 1]; return r && !r.dataset.st && !getLog(ex, setKey(r.dataset.s)) ? r : null; };
  const addOne = () => {
    const rs = rows(), last = rs[rs.length - 1], set = ex.sets + h.rowsOf(o, 'x').length + 1;
    if (set > SETS_MAX) { toast('Najwyżej ' + SETS_MAX + ' rund.'); return null; }
    const kg = fv(last.querySelector('.kg')) || last.querySelector('.kg').dataset.ph || '', reps = fv(last.querySelector('.reps')) || last.querySelector('.reps').dataset.ph || '';
    h.addRow(o, rowHtml(ex, set, 'x', { kg: num(kg), reps: num(reps), cx: rowCxTxt(last) }), last);
    const row = h.rowOf(o, set); bindRow(row, ex, s0); h.refreshDel(o); placeStep(o); refreshStats();
    return row;
  };
  const plus = n => { let k = 0; for (let i = 0; i < n; i++) if (addOne()) k++; redraw(); return k; };
  const minus = () => { const r = lastFree(); if (!r) { toast(rows().length > (ex.planSets || ex.sets) ? 'Ostatnia runda jest zapisana: usuń ją w tabeli.' : 'Mniej rund niż w planie: „⋯” → Pomiń / Skróć.'); return; } r.remove(); h.refreshDel(o); placeStep(o); refreshStats(); redraw(); };
  const view = () => on() ? emomAt(EM, Date.now()) : null;
  /** start od rundy r (bez niej: pierwsza niezapisana), po odliczaniu prep s */
  const start = (r, prep) => {
    audioUnlock(); askNotify();
    const p = prep === undefined ? EMO.prep : prep, was = EM && EM.k !== emKey(ex) ? EM.k.split('|') : null;
    EM = Object.assign({ k: emKey(ex), m: 0, prep: p * 1000 }, emomStart(Date.now(), r || firstFree(), p)); emSave(); wake(true); markStart(); emTick();
    if (was && was[0] + '|' + was[1] === cur.week + '|' + cur.day) { const b = emBox(was[2]); if (b && b._draw) b._draw(); }   // zegar jest jeden: karta poprzedniego EMOM-a wraca do „Start minut”
  };
  const stop = () => { EM = null; emSave(); };
  const pause = () => { audioUnlock(); const v = view(); if (!v || v.phase !== 'run') return; EM.pause = Date.now() - EM.start; EM.r = Math.min(v.m, rows().length); emSave(); };
  // wznowienie tej samej rundy: od tej samej sekundy; innej: pełna minuta po odliczaniu
  const resume = () => {
    const v = view(); if (!v || v.phase !== 'pause') return;
    if (EM.r !== v.m) return start(EM.r);
    audioUnlock(); EM.start = Date.now() - EM.pause; EM.go = 0; delete EM.pause; delete EM.r; emSave(); wake(true); emTick();
  };
  // pełny ekran: odliczanie minuty, pasek rund, ciężar następnej rundy, ocena = zapis rundy
  const firstFree = () => { const i = rows().findIndex(r => !r.dataset.st); return i < 0 ? 1 : i + 1; };
  // następna do oceny: od rundy, od której ruszył zegar (pominięte wcześniejsze zostają puste), a gdy tam nic nie ma, pierwsza niezapisana
  const nextRow = () => { const l = rows(), from = on() && EM.from || 1; return l.slice(from - 1).find(r => !r.dataset.st) || l.find(r => !r.dataset.st); };
  const kgOf = r => rowVal(r, '.kg'), repsOf = r => rowReps(r);
  const load = r => `${esc(fmtKg(num(kgOf(r))) || '–')}${kgOf(r) !== '' && isNum(num(kgOf(r))) ? ' kg' : ''} × ${esc(String(repsOf(r) || '–'))}`;
  const like = r => { const l = rows(), i = l.indexOf(r), p = l[i - 1]; return p && p.dataset.st && kgOf(p) !== '' && num(kgOf(p)) === num(kgOf(r)) ? ' · jak runda ' + i : ' · zrobione ' + done().length; };
  const LBL = k => fsLbl(k, oly);
  const fsDraw = () => {
    let fs = $('#emfs'); if (!EMFS || EMFS.o !== o) return;
    if (!fs) { document.body.insertAdjacentHTML('beforeend', '<div id="emfs" role="dialog" aria-modal="true" aria-label="EMOM na pełnym ekranie"></div>'); fs = $('#emfs'); document.body.classList.add('emfs-on'); }
    const rs = rows(), segs = emomSegs(rs.map(r => ({ st: r.dataset.st, rate: r.dataset.rate, rpe: r.dataset.rpe }))), nd = done().length, nx = nextRow(), v = view(), ph = v ? v.phase : 'idle', fx = EMFS.fix ? done().find(r => r.dataset.s === EMFS.fix) : null;
    const head = `<div class="ef-h"><b>${esc(ex.name)}</b><button type="button" class="ef-x">${ik('close')} Zmniejsz</button></div>`;
    segs.forEach((c, i) => { if (c === 'now') segs[i] = ''; }); if (nx) segs[rs.indexOf(nx)] = 'now';
    // pasek rund: strzałki i dotknięcie kratki wybierają zapisaną rundę do poprawki (zegar idzie dalej); w odliczaniu i pauzie sam podgląd
    const pick = rs.filter(r => r.dataset.st || r === nx), at = fx || nx, pi = at ? pick.indexOf(at) : pick.length, nav = nd && ph !== 'prep' && ph !== 'pause';
    const seg = `<div class="ef-seg" style="--n:${rs.length}" aria-label="Zrobione rundy: ${nd} z ${rs.length}">${segs.map((c, i) => `<i class="${c}${fx && rs[i] === fx ? ' sel' : ''}"></i>`).join('')}</div>`;
    const arr = (d, t, off) => `<button type="button" data-emfx="${d}" aria-label="${t}" ${off ? 'disabled' : ''}>${d < 0 ? '‹' : '›'}</button>`;
    const bar = nav ? `<div class="ef-nav">${arr(-1, 'Wcześniejsza runda', pi <= 0)}${seg}${arr(1, 'Późniejsza runda', !fx)}</div>` : seg;
    const fixQ = fx ? rowRate(fx) : null, fixN = fx ? rs.indexOf(fx) + 1 : 0;
    const rates = fsRates(oly, fixQ);
    const sk = stepFor(ex), emKg = (r, d) => `<button type="button" data-emkg="${d}" aria-label="Runda ${rs.indexOf(r) + 1}: ${fmtKg(sk)} kg ${d < 0 ? 'mniej' : 'więcej'}">${d < 0 ? '−' : '+'}${fmtKg(sk)}</button>`;
    const kgRow = (r, t) => `<div class="ef-r">${emKg(r, -sk)}<button type="button" class="t skb" aria-label="${esc(load(r).replace(/<[^>]*>/g, ''))}, skok ${fmtKg(sk)} kg: zmień skok">${t}<b>${load(r)}</b>${stepLink(ex)}</button>${emKg(r, sk)}</div>`;
    const fixBox = fx ? kgRow(fx, 'Poprawiasz rundę ' + fixN) + rates : '';
    if (EMFS.end) {
      const kg = emomKg(done().filter(r => r.dataset.st === 'ok').map(r => num(kgOf(r))));
      fs.className = 'end';
      fs.innerHTML = `${head}<div class="ef-mn"><span>Koniec</span><span><b>${EMFS.end}</b> z ${EMFS.end} min</span></div>
        <div class="ef-clk">${nd} / ${rs.length}</div>${bar}
        ${fx ? fixBox : `<div class="ef-r"><div class="t">Zrobione rundy<b>${nd}${kg ? ' · ' + esc(kg) : ''}</b></div></div>
        <p class="ef-p">Zegar stanął po ostatniej minucie. Chcesz dalej? Dodaj rundy, zegar idzie od minuty ${EMFS.end + 1}.</p>
        <div class="ef-ev"><button type="button" class="x" data-emmore="1">+ 1 runda</button><button type="button" class="x" data-emmore="5">+ 5 rund</button></div>`}
        <button type="button" class="ef-ok">Gotowe</button>`;
    } else if (ph === 'prep' || ph === 'pause' || ph === 'cool') {
      fs.className = ph;
      const mn = (t, r) => `<div class="ef-mn"><span>${t}</span><span>${r}</span></div>`;
      const clk = `<div class="ef-clk" aria-live="off">${emClk(v)}</div><div class="ef-bar"><i style="width:${Math.round(v.part * 100)}%"></i></div>${bar}`;
      if (ph === 'prep') fs.innerHTML = `${head}${mn('Przygotuj się', `<b>${v.m}</b> z ${rs.length}`)}${clk}
        <div class="ef-r"><div class="t">Runda ${v.m}<b>${rs[v.m - 1] ? load(rs[v.m - 1]) : '–'}</b></div></div>
        <button type="button" class="ef-ok" data-emgo="now">Start teraz</button><button type="button" class="ef-go" data-emgo="stop">Anuluj</button>`;
      else if (ph === 'pause') fs.innerHTML = `${head}${mn('Pauza', `<b>${v.m}</b> z ${rs.length}`)}${clk}
        <div class="ef-r"><button type="button" data-emr="-1" aria-label="Wcześniejsza runda" ${EM.r <= 1 ? 'disabled' : ''}>−</button><div class="t c" aria-live="polite">Wznów od rundy<b>${EM.r} z ${rs.length}</b></div><button type="button" data-emr="1" aria-label="Późniejsza runda" ${EM.r >= rs.length ? 'disabled' : ''}>+</button></div>
        <p class="ef-p">${EM.r === v.m ? 'Zegar rusza od ' + fmtClock(v.left) + '.' : 'Runda ' + EM.r + ' dostanie pełną minutę.'}</p>
        <button type="button" class="ef-ok" data-emgo="resume">Wznów</button><button type="button" class="ef-go" data-emgo="stop">Zakończ EMOM</button>`;
      else {
        const kg = emomKg(done().filter(r => r.dataset.st === 'ok').map(r => num(kgOf(r))));
        fs.innerHTML = `${head}${mn('Cooldown', `po <b>${EM.n}</b> min`)}${clk}
        ${fx ? fixBox : `<div class="ef-r"><div class="t">Zrobione rundy<b>${nd}${kg ? ' · ' + esc(kg) : ''}</b></div></div>
        ${nx ? `<p class="ef-p">Runda ${rs.indexOf(nx) + 1} bez oceny · ${load(nx)}</p>${rates}` : `<p class="ef-p">Spokojny ruch i oddech. Nie liczy się do rund ani tonażu.</p>
        <div class="ef-ev"><button type="button" class="x" data-emgo="cool1">+ 1 min</button><button type="button" class="x" data-emmore="1">+ 1 runda</button></div>`}`}
        <button type="button" class="ef-ok" data-emgo="stop">Zakończ cooldown</button>`;
      }
    } else {
      fs.className = '';
      const m = v ? v.m : firstFree(), left = v ? v.left : 60;
      fs.innerHTML = `${head}<div class="ef-mn"><span>Minuta</span><span><b class="ef-m">${m}</b> z ${rs.length}</span></div>
        <div class="ef-clk" aria-live="off">${fmtClock(left)}</div><div class="ef-bar"><i style="width:${Math.round((60 - left) / 60 * 100)}%"></i></div>${bar}
        ${at ? kgRow(at, fx ? 'Poprawiasz rundę ' + fixN : `Runda ${rs.indexOf(nx) + 1}${like(nx)}`)
             : `<div class="ef-r"><div class="t">Wszystkie rundy zrobione<b>${nd} z ${rs.length}</b></div></div>`}
        ${at ? rates : '<p class="ef-p">Chcesz więcej? Dodaj rundę przyciskiem +.</p>'}
        ${emTgHtml(ex, 'ef-tg')}
        <button type="button" class="ef-go" data-emgo="${v ? 'pause' : 'start'}">${v ? ik('pause') + ' Pauza' : ik('play') + ' Start minut'}</button>`;
      fs.querySelector('.ef-tg small').textContent = 'Plan ' + (ex.planSets || ex.sets) + (at ? ' · ocena powyżej zapisuje rundę' : ' · + dodaje rundę');
      fs.querySelector('.em-cnt').textContent = rs.length;
    }
    fs.querySelector('.ef-x').onclick = emClose;
    fs.querySelectorAll('[data-emmore]').forEach(b => b.onclick = () => { const n = rows().length; if (plus(+b.dataset.emmore)) { EMFS.end = 0; start(n + 1); } redraw(); });
    const ok = fs.querySelector('.ef-ok:not([data-emgo])'); if (ok) ok.onclick = emClose;
    fs.querySelectorAll('[data-emkg]').forEach(b => b.onclick = () => {
      const r = fx || nextRow(), i = r && r.querySelector('.kg'); if (!i) return;
      const v = kgOf(r) === '' ? 0 : num(kgOf(r)); if (!isNum(v)) return;   // puste pole = od zera; BW, guma: bez zmian
      i.value = fmtKg(stepKg(v, b.dataset.emkg)); i.classList.remove('ph');
      i.dispatchEvent(new Event('change', { bubbles: true })); fsDraw();
    });
    const skb = fs.querySelector('.skb'); if (skb) skb.onclick = () => openStep(ex, fsDraw);
    fs.querySelectorAll('[data-emrate]').forEach(b => b.onclick = () => {
      if (!fx && Date.now() - (EMFS.tap || 0) < EM_TAP) return;                        // drugie dotknięcie tej samej oceny nie zapisuje kolejnej rundy
      if (!on() && !fx) start(0, 0);                                                    // ocena przed startem = runda już zrobiona, bez odliczania
      const k = b.dataset.emrate, r = fx || nextRow(); if (!r) return;
      EMFS.tap = Date.now();
      if (fx) EMFS.fix = '';                                                     // poprawiona ocena = powrót do bieżącej rundy
      fsSave(r, k, oly);
      toast((fx ? 'Poprawiona runda ' : 'Runda ') + (rows().indexOf(r) + 1) + ': ' + LBL(k) + '.');
    });
    const fm = fs.querySelector('.em-minus'), fp = fs.querySelector('.em-plus');
    if (fm) { fm.onclick = minus; fp.onclick = () => plus(1); fm.disabled = !lastFree(); }
    fs.querySelectorAll('[data-emr]').forEach(b => b.onclick = () => { EM.r = Math.max(1, Math.min(rows().length, EM.r + +b.dataset.emr)); emSave(); fsDraw(); const f = $(`#emfs [data-emr="${b.dataset.emr}"]`); if (f) f.focus({ preventScroll: true }); });
    const go2 = r => { EMFS.fix = r && r !== nx && r.dataset.st ? r.dataset.s : ''; fsDraw(); };
    fs.querySelectorAll('[data-emfx]').forEach(b => b.onclick = () => { go2(pick[pi + +b.dataset.emfx]); const f = $(`#emfs [data-emfx="${b.dataset.emfx}"]`); if (f && !f.disabled) f.focus({ preventScroll: true }); });
    const sg = nav && fs.querySelector('.ef-seg'); if (sg) sg.onclick = e => { const q = sg.getBoundingClientRect(), r = rs[Math.min(rs.length - 1, Math.max(0, Math.floor((e.clientX - q.left) / q.width * rs.length)))]; if (pick.includes(r)) go2(r); };
    fs.querySelectorAll('[data-emgo]').forEach(b => b.onclick = () => {
      const a = b.dataset.emgo;
      if (a === 'start') start(); else if (a === 'pause') pause(); else if (a === 'resume') resume(); else if (a === 'now') start(EM.from, 0);
      else if (a === 'cool1') { EM.cool.end += 60000; EM.cool.total += 60000; emSave(); }
      else { if (ph === 'cool') EMFS.end = EM.n; stop(); }                       // koniec cooldownu = widok końca; pauza i odliczanie = z powrotem do „Start minut”
      redraw();
    });
  };
  const draw = () => {
    if (!box.isConnected) return;
    box.querySelector('.em-n').textContent = done().length;
    box.querySelector('.em-of').textContent = '/ ' + rows().length;
    box.querySelector('.em-cnt').textContent = rows().length;
    box.querySelector('.em-minus').disabled = !lastFree();
    box.querySelector('.em-plus').disabled = rows().length >= SETS_MAX;
    const v = view(), ph = v ? v.phase : 'idle'; box.dataset.ph = ph;
    go.innerHTML = ph === 'idle' ? ik('play') + ' Start minut' : ph === 'run' ? ik('pause') + ' Pauza' : ph === 'pause' ? ik('play') + ' Wznów' : ik('stop') + (ph === 'prep' ? ' Anuluj' : ' Zakończ');
    box.querySelector('.em-set').hidden = on();                                 // ustawienia tylko przed startem
    box.querySelector('.em-t').textContent = v ? emTxt(v) : '–';
    fsDraw();
  };
  const open = () => { EMFS = { o, end: 0 }; fsDraw(); const b = $('#emfs [data-emrate]'); if (b) b.focus({ preventScroll: true }); };
  go.onclick = () => { const v = view(); if (!v) { start(); open(); } else if (v.phase === 'run') pause(); else if (v.phase === 'pause') resume(); else stop(); draw(); };
  box.querySelectorAll('[data-emo]').forEach(b => b.onclick = () => {
    EMO[b.dataset.emo] = +b.dataset.v; try { localStorage.setItem(EMOK, JSON.stringify(EMO)); } catch (e) {}
    document.querySelectorAll(`[data-emo="${b.dataset.emo}"]`).forEach(x => x.setAttribute('aria-pressed', String(+x.dataset.v === +b.dataset.v)));
  });
  box.querySelector('.em-fs').onclick = open;
  box.querySelector('.em-minus').onclick = minus;
  box.querySelector('.em-plus').onclick = () => plus(1);
  box._draw = draw; box._end = () => rows().length;
  if (EMFS && EMFS.o === o && !$('#emfs')) EMFS = null;     // po przerysowaniu treningu pełny ekran nie wraca sam
  draw();
}

/* ---------- stoper serii na czas (29.11, docs/zmiany/2026-11-29-stoper.md): ▶ przy serii „45 s” → pełny ekran #stfs;
   5 s przygotowania, odliczanie do celu z planu, sygnał 3-2-1 i na celu, potem dalej na plusie; „Stop” → czas ±1 s i światła = zapis serii.
   „30 s/str”: dwa odliczania (L, P), zapis krótszego. Czas z różnicy zegara (lib stwAt), stan w stw_<klucz>, więc przeżywa tło i przeładowanie. ---------- */
const STWK = 'stw_' + KEY;
let STW = (() => { try { return JSON.parse(localStorage.getItem(STWK) || 'null'); } catch (e) { return null; } })();   // {k: tydz|jedn|nr|seria, name, goal, sides, prep, t0, acc, run, times, side, cue, end}
let STWO = false;                                     // pełny ekran otwarty
const stwSave = () => { try { if (STW) localStorage.setItem(STWK, JSON.stringify(STW)); else localStorage.removeItem(STWK); } catch (e) {} };
const stwKey = (o, set) => cur.week + '|' + cur.day + '|' + o + '|' + set;
const stwRow = () => { if (!STW) return null; const p = STW.k.split('|'); return cur.week + '|' + cur.day === p[0] + '|' + p[1] ? document.querySelector(`.set[data-o="${p[2]}"][data-s="${p[3]}"]`) : null; };
const stwNow = () => STW ? stwAt(STW.run || STW.acc || STW.prep ? STW : null, STW.goal, Date.now()) : null;
function stwOpen(ex, set){
  const k = stwKey(ex.order, set), g = stwGoal(ex.reps); if (!g) return;
  audioUnlock(); askNotify();
  if (!STW || STW.k !== k) {
    if (STW && !STW.end && (STW.run || STW.acc)) { toast('Najpierw skończ stoper: ' + STW.name + '.'); STWO = true; stwDraw(); return; }
    STW = { k, name: ex.name, goal: g.sec, sides: g.sides, prep: Date.now() + STW_PREP * 1000, t0: 0, acc: 0, run: true, times: [], side: 0, cue: 0, end: 0 };
    stopRest(); markStart(); wake(true); stwSave();
  }
  STWO = true; stwDraw();
}
function stwClose(){ STWO = false; const d = $('#stfs'); if (d) d.remove(); document.body.classList.toggle('emfs-on', !!$('#emfs')); scrollLockSync(); stwBtn(); }
function stwDrop(){ STW = null; stwSave(); stwClose(); }
/** przycisk w wierszu: w trakcie pokazuje bieżący czas (pełny ekran zamknięty, stoper dalej idzie) */
function stwBtn(){
  document.querySelectorAll('.stw.on').forEach(b => { b.classList.remove('on'); b.querySelector('b').textContent = b.dataset.g || b.querySelector('b').textContent; });
  const r = stwRow(), b = r && r.querySelector('.stw'), v = stwNow(); if (!b || !v) return;
  if (!b.dataset.g) b.dataset.g = b.querySelector('b').textContent;
  b.classList.add('on'); b.querySelector('b').textContent = STW.end ? STW.end + ' s' : v.phase === 'prep' ? '…' : fmtClock(v.sec);
}
function stwSide(){ return STW.sides && !STW.end ? (STW.side ? 'Strona P' : 'Strona L') + ' · ' : ''; }
function stwDraw(){
  if (!STW || !STWO) return;
  let d = $('#stfs');
  if (!d) { document.body.insertAdjacentHTML('beforeend', '<div id="stfs" role="dialog" aria-modal="true" aria-label="Stoper serii"></div>'); d = $('#stfs'); document.body.classList.add('emfs-on'); }
  const p = STW.k.split('|'), v = stwNow();
  const head = `<div class="ef-h"><b>${esc(STW.name)}</b><button type="button" class="ef-x" data-sw="close">${ik('close')} Zamknij</button></div>
    <div class="ef-mn"><span>${stwSide()}Seria ${esc(p[3])}</span><b>cel ${STW.goal} s</b></div>`;
  if (STW.end) {
    const keys = ['L', 'S', 'W', 'X'];
    d.className = 'end';
    const lp = STW.lp, fix = (k, t, v) => `<div class="ef-r"><button type="button" data-sw="${k}-1" aria-label="${t}: sekunda mniej">−1</button><div class="t">${t}<b>${v} s</b></div><button type="button" data-sw="${k}+1" aria-label="${t}: sekunda więcej">+1</button></div>`;
    d.innerHTML = head + (lp   // strony L/P (1.12): oba czasy idą do serii (Log.strony), każdy z własną poprawką
      ? `<div class="ef-clk"><small>Lewa · prawa</small><b class="sw-t sw-lp2">L${lp[0]} P${lp[1]}</b></div>
      <p class="ef-p sw-lp">${lp[0] === lp[1] ? 'Obie strony równo.' : 'Różnica ' + Math.abs(lp[0] - lp[1]) + ' s · słabsza: ' + (lp[0] < lp[1] ? 'lewa' : 'prawa') + '.'} Popraw, jeśli trzeba.</p>
      ${fix('L', 'Lewa', lp[0])}${fix('P', 'Prawa', lp[1])}`
      : `<div class="ef-clk"><small>${STW.sides ? 'Krótsza strona' : 'Twój czas'}</small><b class="sw-t">${STW.end} s</b></div>
      ${fix('', 'Popraw, jeśli trzeba', STW.end)}`) + `
      <p class="ef-p">${SIMPLE ? 'Jak ciężko? Dotknij = zapisz serię.' : 'Ocena · dotknij = zapisz serię.'}</p>
      <div class="ef-ev">${keys.map(k => `<button type="button" class="${EFF[k].c}" data-swq="${k}">${k === 'X' ? '✖ ' + (SIMPLE ? 'Nie wyszło' : 'Nieudana') : EFF[k].label + (SIMPLE ? '' : ' · ' + EFF[k].rpe)}</button>`).join('')}</div>
      <button type="button" class="sw-z" data-swq="">✓ Zapisz bez oceny</button>
      <button type="button" class="sw-z" data-sw="drop">Nie zapisuj</button>`;
  } else {
    const prep = v.phase === 'prep', over = v.over > 0, pause = v.phase === 'pause';
    d.className = prep ? 'prep' : over ? 'over' : '';
    d.innerHTML = head + `<div class="ef-clk" aria-live="off"><small class="sw-l"></small><b class="sw-t"></b></div>
      <div class="ef-bar"><i class="sw-bar"></i></div>
      ${prep ? `<button type="button" class="sw-go" data-sw="go">${ik('play')} Start teraz</button><button type="button" class="sw-z" data-sw="hand">Wpiszę czas ręcznie</button>`
        : `<button type="button" class="sw-stop" data-sw="stop">${ik('stop')} Stop${STW.sides && !STW.side ? ' · strona L' : ''}</button>
      <div class="sw-2"><button type="button" data-sw="pause">${pause ? ik('play') + ' Wznów' : ik('pause') + ' Pauza'}</button><button type="button" data-sw="again">${ik('again')} Od nowa</button></div>`}
      <p class="ef-p">Sygnał 3-2-1 przed celem i na ${STW.goal} s, potem liczę dalej. Ekran nie gaśnie.</p>`;
  }
  d.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => stwAct(b.dataset.sw));
  d.querySelectorAll('[data-swq]').forEach(b => b.onclick = () => stwFin(b.dataset.swq));
  stwTick(true);
}
function stwAct(a){
  const now = Date.now(), v = stwNow();
  if (a === 'close') return stwClose();
  if (a === 'drop') return stwDrop();
  if (a === 'hand') { const r = stwRow(); stwDrop(); if (r) { r.classList.add('man'); const i = r.querySelector('.sdl') || r.querySelector('.reps'); if (i) i.focus(); } return; }
  if (a === 'go') { STW.prep = now; STW.t0 = now; STW.go = 1; beep(1, 988, 0.25); vib(200); }
  else if (a === 'pause') { if (STW.run) { STW.acc = v.sec; STW.run = false; STW.prep = 0; STW.t0 = 0; } else { STW.run = true; STW.t0 = now; } }
  else if (a === 'again') Object.assign(STW, { prep: now + STW_PREP * 1000, t0: 0, acc: 0, run: true, cue: 0, go: 0 });
  else if (a === 'stop') {
    STW.times.push(v.sec);
    if (STW.sides && STW.side === 0) Object.assign(STW, { side: 1, prep: now + STW_PREP * 1000, t0: 0, acc: 0, run: true, cue: 0, go: 0 });   // druga strona po 5 s
    else { STW.end = stwResult(STW.times) || 1; STW.run = false; if (STW.sides && STW.times.length > 1) STW.lp = STW.times.slice(0, 2).map(x => Math.max(1, Math.round(x))); }
  }
  else if (a === '-1' || a === '+1') STW.end = Math.max(1, STW.end + +a);
  else if (/^[LP][-+]1$/.test(a) && STW.lp) { const i = a[0] === 'L' ? 0 : 1; STW.lp[i] = Math.max(1, STW.lp[i] + +a.slice(1)); STW.end = Math.min(STW.lp[0], STW.lp[1]); }
  stwSave(); stwDraw();
}
/** zapis: sekundy do pola serii, światło jak w wierszu (✖ = nieudana, puste = bez oceny) */
function stwFin(q){
  const r = stwRow(), sec = STW.end;
  if (!r || !r._save) { toast('Tej serii nie ma na ekranie: otwórz ' + unitWord('trening', 'jednostkę') + ' i dotknij przycisku stopera jeszcze raz.'); return; }
  const i = r.querySelector('.reps'); if (i) { i.value = String(sec); i.classList.remove('ph'); }
  const lp = STW.lp, sl = r.querySelector('.sdl'), sr = r.querySelector('.sdr');   // strony L/P: oba czasy do pól serii
  if (lp && sl && sr) { sl.value = String(lp[0]); sr.value = String(lp[1]); sl.classList.remove('ph'); sr.classList.remove('ph'); }
  stwDrop();
  if (q === 'X') r._save('x', '', '');
  else r._save('ok', '', q ? EFF[q].rpe : '');
  toast('Zapisano: ' + (lp && sl ? 'L ' + lp[0] + ' s · P ' + lp[1] + ' s' : sec + ' s') + '.');
}
function stwTick(draw){
  if (!STW || STW.end) return;
  const v = stwNow(); if (!v) return;
  // sygnały: start po przygotowaniu, 3-2-1 przed celem, cel (też gdy aplikacja wróciła z tła: lib stwCues łapie przekroczenia)
  if (v.phase === 'run' && !STW.go) { STW.go = 1; stwSave(); beep(1, 988, 0.25); vib(200); if (STWO && !draw) return stwDraw(); }
  if (v.phase === 'run') {
    const cues = stwCues(STW.goal, STW.cue || 0, v.sec);
    if (cues.length) {
      if (cues.includes('goal')) { beep(3); vib(END_VIB); flash(); notifyBg('Cel ' + STW.goal + ' s', STW.name + ': liczę dalej, dotknij Stop.'); }
      else { beep(1, 660, 0.12); vib(80); }
      STW.cue = v.sec; stwSave();
      if (cues.includes('goal') && STWO) { stwDraw(); return; }
    } else if (v.sec > (STW.cue || 0)) STW.cue = v.sec;
  }
  stwBtn();
  const d = STWO && $('#stfs'); if (!d) return;
  if ((v.phase === 'prep') !== d.classList.contains('prep') || (v.over > 0) !== d.classList.contains('over')) { if (!draw) return stwDraw(); }
  const t = d.querySelector('.sw-t'), l = d.querySelector('.sw-l'), bar = d.querySelector('.sw-bar'); if (!t) return;
  if (v.phase === 'prep') { l.textContent = 'Przygotuj się' + (STW.sides ? ' · ' + (STW.side ? 'strona P' : 'strona L') : ''); t.textContent = Math.ceil(v.prep); bar.style.width = Math.round((1 - v.prep / STW_PREP) * 100) + '%'; }
  else if (v.over > 0) { l.textContent = `cel ${STW.goal} s ✓ · +${fmtClock(Math.floor(v.over))} ponad cel`; t.textContent = fmtClock(Math.floor(v.sec)); bar.style.width = '100%'; }   // duże cyfry = cały czas serii (ten idzie do zapisu), nadwyżka w podpisie (5.12)
  else { l.textContent = v.phase === 'pause' ? 'Pauza · zostało' : 'Zostało'; t.textContent = fmtClock(v.left); bar.style.width = Math.round(v.sec / STW.goal * 100) + '%'; }
}
setInterval(() => stwTick(false), 200);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && STWO && $('#sheet').hidden) stwClose(); });

/* ---------- ekran bez wygaszania: od pierwszego wpisu do „Zakończ” (Wake Lock) ---------- */
let WAKE = null, WAKE_ON = false;
async function wake(on){
  WAKE_ON = on;
  try {
    if (on && !WAKE && navigator.wakeLock) {
      WAKE = navigator.wakeLock.request("screen");                 // obietnica: drugie dotknięcie nie prosi ponownie
      const w = await WAKE; WAKE = w; w.addEventListener("release", () => { if (WAKE === w) WAKE = null; });
      if (!WAKE_ON) { WAKE = null; w.release(); }
    }
    if (!on && WAKE) { const w = await WAKE; WAKE = null; await w.release(); }
  } catch (e) { WAKE = null; }
}
// system zwalnia blokadę po schowaniu aplikacji → po powrocie prosimy ponownie
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && WAKE_ON) wake(true); });

// Nagłówek chowa się przy przewijaniu w dół i wraca przy przewijaniu w górę (albo na samej górze).
// Pozycja przycięta do zakresu strony, żeby odbicie na iOS nie przełączało; ruchy < 8 px pomijane.
(() => {
  const h = document.querySelector('header'); let last = 0;
  window.addEventListener('scroll', () => {
    if (scrollLocked()) return;   // pod otwartym oknem strona stoi (okno.js): skok do 0 i powrót to nie przewijanie
    const y = Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight));
    const d = y - last;
    if (Math.abs(d) < 8 && y > 0) return;
    last = y;
    h.classList.toggle('hid', d > 0 && y > h.offsetHeight);
  }, { passive: true });
  window.addEventListener('scroll', stickDraw, { passive: true });
  h.addEventListener('transitionend', stickDraw);
})();
/**
 * Przypięta nazwa ćwiczenia: otwarta karta, której góra wyszła poza ekran, trzyma nagłówek (nazwa, ikony)
 * pod górnym paskiem aplikacji, a gdy pasek jest schowany, na samej górze. Znika razem z końcem karty (position: sticky).
 * Przypięty nagłówek ma ten sam wygląd i wysokość co w karcie (klasa `stuck` dokłada tylko kreskę), więc nic nie skacze.
 */
function stickDraw(){
  const top = Math.max(0, Math.round(document.querySelector('header').getBoundingClientRect().bottom));
  document.documentElement.style.setProperty('--stick', top + 'px');
  document.querySelectorAll('#main .card[data-card] > .ch').forEach(ch => {
    const c = ch.parentNode, r = c.getBoundingClientRect();
    const on = !c.classList.contains('fold') && r.top < top - 1 && r.bottom > top + 48;
    ch.classList.toggle('stuck', on);
  });
}

/* ---------- okno (arkusz od dołu) i kalkulator talerzy ---------- */
scrollLockWatch('#sheet:not([hidden]), #emfs, #stfs, #wel:not([hidden])');   // strona pod oknem nie przewija się (okno.js)
/* Okno ma własny wpis w historii: „wstecz” telefonu (gest, przycisk) zamyka okno zamiast wychodzić z aplikacji
   (w trybie „Prowadź” wychodziło do panelu trenera). SH_HIST = nasz wpis jest na wierzchu; SH_SKIP = ile zdarzeń popstate
   z własnego history.back() (zamknięcie przyciskiem) zignorować; okno otwarte w międzyczasie dostaje wpis po tym zdarzeniu. */
let SH_HIST = false, SH_SKIP = 0, SH_BACK = false;   // SH_BACK: „wstecz” przy zmianach już raz ostrzegło (4.12, U22)
function shPush(){ if (SH_HIST || SH_SKIP) return; try { history.pushState({ sh: 1 }, ''); SH_HIST = true; } catch (e) {} }
let SH_FROM = null;   // przycisk, który otworzył okno: po zamknięciu wraca na niego fokus (klawiatura, czytnik ekranu)
function openSheet(html){
  if ($("#sheet").hidden) SH_FROM = document.activeElement;
  const t0 = $("#sheet").hidden ? null : ($("#sheet-t") || {}).textContent;
  $("#sheet-in").innerHTML = html; $("#sheet").hidden = false; shPush(); scrollLockSync();
  if (t0 !== ($("#sheet-t") || {}).textContent) SH_DIRTY = SH_BACK = false;   // nowe okno; to samo przerysowane (kolejny krok, wybór) trzyma zmiany
  const f = $("#sheet-in input, #sheet-in button"); if (f) f.focus();
}
let SHEET_ON_CLOSE = null;
function closeSheet(pop){
  SH_DIRTY = SH_BACK = false;
  const f = SHEET_ON_CLOSE; SHEET_ON_CLOSE = null; if (f) f(); $("#sheet").hidden = true; $("#sheet-in").innerHTML = ""; scrollLockSync();
  const b = SH_FROM; SH_FROM = null; if (b && b !== document.body && document.contains(b) && document.activeElement === document.body) try { b.focus({ preventScroll: true }); } catch (e) {}
  if (SH_HIST) { SH_HIST = false; if (!pop) { SH_SKIP++; history.back(); } }
}
addEventListener("popstate", () => {
  if (SH_SKIP) { SH_SKIP--; if (!$("#sheet").hidden) shPush(); return; }
  if ($("#sheet").hidden) return;
  // okno ze zmianami (Android „wstecz”, 4.12, U22): pierwsze „wstecz” zostawia okno i ostrzega, drugie zamyka bez zapisu
  if (SH_DIRTY && !SH_BACK && !$("#sheet-in [data-free]")) { SH_HIST = false; shPush(); SH_BACK = true; sheetNudge("Masz zmiany w tym oknie. „Wstecz” jeszcze raz zamknie je bez zapisu."); return; }
  closeSheet(true);
});
/* Okno z wpisanym albo wybranym czymś (30.11, wybór Damiana) nie zamyka się od dotknięcia obok ani Esc: zamyka je tylko
   jego przycisk (Zapisz / Anuluj / ✕ = [data-close] albo własny); „wstecz” telefonu najpierw ostrzega, drugie zamyka (4.12). Zmiana = zdarzenie input / change
   albo dotknięcie przełącznika (aria-pressed, radio, checkbox) w oknie; okno z [data-free] (np. Talerze: ustawienia zapisują się od razu)
   zamyka się zawsze. Tak samo działa okno jednostki w panelu (szkic KE). */
let SH_DIRTY = false;
const shMark = () => { SH_DIRTY = true; };
$("#sheet-in").addEventListener("input", shMark); $("#sheet-in").addEventListener("change", shMark);
$("#sheet-in").addEventListener("click", e => { if (e.target.closest('[aria-pressed], [role="radio"], [role="checkbox"], [aria-checked]')) shMark(); });
function sheetNudge(msg){ const i = $("#sheet-in"); i.classList.remove("nudge"); void i.offsetWidth; i.classList.add("nudge"); toast(msg); }
function sheetSoftClose(){
  if (!SH_DIRTY || $("#sheet-in [data-free]")) return closeSheet();
  sheetNudge("Masz zmiany w tym oknie: zapisz albo zamknij przyciskiem.");
}
$("#sheet").addEventListener("click", e => { if (e.target.closest("[data-close]")) closeSheet(); else if (e.target.id === "sheet") sheetSoftClose(); });
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#sheet").hidden) sheetSoftClose(); else if (e.key === "Escape" && WEL) welClose(); });
let BAR = 20, COLLARS = true;
try { const s = JSON.parse(localStorage.getItem("pl_" + KEY) || "null"); if (s) { BAR = s.bar; COLLARS = s.col; } } catch (e) {}
const plateCls = p => ({ 25: "p25", 20: "p20", 15: "p15", 10: "p10", 5: "p5" })[p] || "ps";
function openPlates(ex){
  const rows = [...document.querySelectorAll(`.set[data-o="${ex.order}"]:not([data-k="w"])`)];
  const next = rows.find(r => !r.dataset.st) || rows[rows.length - 1];
  const kg0 = next ? num(fv(next.querySelector(".kg"))) : ex.kg;
  openSheet(`<h2 id="sheet-t" data-free>Talerze</h2><p class="sub">${esc(ex.name)} · na każdą stronę</p>
    <label class="fl">Ciężar na sztandze (kg)<input id="pl-kg" inputmode="decimal" value="${esc(fmtKg(kg0))}"></label>
    <div class="seg" role="group" aria-label="Gryf">${[20, 15].map(b => `<button type="button" data-bar="${b}">Gryf ${b} kg</button>`).join("")}</div>
    <button type="button" class="btn sm tg" id="pl-col">Zamki 2 × 2,5 kg</button>
    <div id="pl-out" aria-live="polite"></div>
    <button type="button" class="btn p" data-close>Zamknij</button>`);
  const draw = () => {
    document.querySelectorAll("[data-bar]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.bar === BAR));
    $("#pl-col").setAttribute("aria-pressed", COLLARS);
    try { localStorage.setItem("pl_" + KEY, JSON.stringify({ bar: BAR, col: COLLARS })); } catch (e) {}
    const kg = num($("#pl-kg").value), r = plates(kg, BAR, COLLARS ? 5 : 0);
    $("#pl-out").innerHTML = !isNum(kg) ? "<p>Wpisz ciężar w kg.</p>"
      : r.under ? `<p>Mniej niż gryf${COLLARS ? " z zamkami" : ""} (${fmtKg(BAR + (COLLARS ? 5 : 0))} kg).</p>`
      : `<div class="pl-bar" aria-hidden="true"><span class="sleeve"></span>${r.side.map(p => `<span class="pp ${plateCls(p)}">${fmtKg(p)}</span>`).join("")}<span class="clamp"></span></div>
         <p class="pl-txt">${r.side.length ? r.side.map(fmtKg).join(" + ") + " kg" : "Sam gryf" + (COLLARS ? " z zamkami" : "")}${r.rest ? ` · brakuje ${fmtKg(r.rest)} kg (nie ma takich talerzy)` : ""}</p>`;
  };
  $("#pl-kg").oninput = draw;
  document.querySelectorAll("[data-bar]").forEach(b => b.onclick = () => { BAR = +b.dataset.bar; draw(); });
  $("#pl-col").onclick = () => { COLLARS = !COLLARS; draw(); };
  draw();
}

/* ---------- dane ---------- */
// ostatnie dane trzymane w telefonie → aplikacja otwiera się od razu, także bez sieci
const DK = 'd_' + KEY;
function useData(d){
  applyCfg(d.cfg);
  setNames(d.names);                                              // wspólne nazwy ćwiczeń do historii i statystyk
  LN = {};
  DATA = d; PLAN = d.plan; LOGS = {}; SESS = {};
  if (!FXM) FXI = null;                                           // tryb skupienia: świeże dane (start z pamięci telefonu, potem serwer) wybierają krok od nowa, dopóki klient sam nie przeszedł dalej
  d.logs.forEach(l => LOGS[l.id] = l);
  d.sessions.forEach(s => SESS[s.id] = s);
  // lokalne zapisy nadpisują dane z serwera: najpierw wysłane po ostatnim getData (kopia `d_` ich nie ma), potem niewysłane z kolejki
  qsGet().concat(qGet()).forEach(it => {
    const p = it.payload;
    if (it.fn === 'logSet') { const id = ['local', p.week, p.day, p.order, p.set].join('|'); LOGS[id] = localLog(p, id, it.t); }
    if (it.fn === 'logSession') { const id = ['local', p.week, p.day].join('|'); SESS[id] = localSess(p, id); }
    if (it.fn === 'deleteSet') { const id = ['local', p.week, p.day, p.order, p.set].join('|'); LOGS[id] = { id, deleted: true }; }   // usunięte bez sieci (np. cofnięte pominięcie)
    if (it.fn === 'logNote') Object.keys(LOGS).forEach(k => { const q = k.split('|'); if (q[1] === String(p.week) && q[2] === String(p.day) && q[3] === String(p.order) && !/SKIP/.test(LOGS[k].typ || '')) LOGS[k].uwagi = p.note; });
    if (it.fn === 'przesunJednostke') applyMoves(p, false);
    if (it.fn === 'editPlan') applyEdit(p, false);                            // zmiana w jednostce trenera czekająca w kolejce
    if (it.fn === 'addOwnUnit') applyOwn(p, false);                           // własny trening czekający w kolejce
    if (it.fn === 'setEmom') applyEmom(p, false);                              // EMOM przy ćwiczeniu czekający w kolejce
    if (it.fn === 'editOwn') applyOwnEx(p, false);                             // serie, powt., kg i tryb we własnym treningu czekające w kolejce
    if (it.fn === 'setObwod') applyCirc(p, false);                             // połączenie / rozłączenie czekające w kolejce
    if (it.fn === 'saveDyspozycja') applyReady(p, false);
    if (it.fn === 'saveStan') applyStan(p, false);                             // ból / napięcie czekające w kolejce
    if (it.fn === 'deleteStan') applyStanDel(p, false);
    if (it.fn === 'saveCialo') applyCialo(p, false);                           // pomiar ciała czekający w kolejce
    if (it.fn === 'deleteCialo') applyCialoDel(p, false);
    if (it.fn === 'replyNote') applyReply(p, false);                          // odpowiedź na komentarz trenera czekająca w kolejce
    if (it.fn === 'liveNote') LN[[p.week, p.day, p.order].join('|')] = { text: p.text, pub: !!p.pub };   // notatka trenera czekająca w kolejce
  });
}
/** zapis serii (payload logSet) jako wiersz Logu w telefonie; te same pola oddaje potem getData (test „useData” w arkusz.test.js) */
function localLog(p, id, t){
  const row = { id, tydzien: p.week, jednostka: p.day, data: p.date, nr_cw: p.order, cwiczenie: p.name, seria: p.set, kg: p.kg, powt: p.reps, rpe: p.rpe, vbt_ms: p.vbt, wykonane: p.done ? 'TAK' : '',
    film_link: p.video, uwagi: p.note || '', typ: p.typ, ocena: p.ocena || '', vbt_peak: p.vbtPeak, wysokosc_cm: p.height, sciezka: p.path, zamiana: p.swap || '', tempo: p.tempo, strony: p.sides, uklad: p.layout };
  return Object.assign(row, { zapisano: new Date(t || Date.now()).toISOString() });
}
/** podsumowanie treningu (payload logSession) jako wiersz Sesji w telefonie */
function localSess(p, id){
  return { id, tydzien: p.week, jednostka: p.day, data: p.date, bol_kolano: p.knee, bol_bark: p.shoulder, samopoczucie: p.feel, czas_min: p.minutes, uwagi: p.note,
    start: p.start, koniec: p.end, bol: p.pain, bol_max: p.painMax, rpe_sesji: p.rpeSession };
}
/** nowe daty jednostek w planie (lokalnie; serwer dostaje je przez send/kolejkę); save = zapis w pamięci telefonu */
function applyMoves(moves, save){
  [].concat(moves || []).forEach(m => PLAN.forEach(r => { if (r.week === m.week && r.day === m.day) r.date = m.date; }));
  if (save && DATA) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
function load(){
  ZWIERZAK.play($('#main .ldr'));
  if (!KEY) { askKey(); setSync(''); return; }
  if (LIVE && !liveTok()) { liveLogin(); return; }
  let cached = null;
  try { cached = JSON.parse(localStorage.getItem(DK) || 'null'); } catch (e) {}
  if (cached) { useData(cached); pickDefault(); render(); staleStart(); setSync('load'); welMaybe(); }   // dane z pamięci telefonu, serwer jeszcze nie odpowiedział (nie „offline”: 3.12)
  const t0 = Date.now();
  call('getData', ...dataArgs()).then(d => {
    try { localStorage.setItem(DK, JSON.stringify(d)); } catch (e) {} qsTrim(t0);
    const keep = cached ? { w: cur.week, d: cur.day } : null;
    useData(d);
    if (keep && !LIVE_J) { cur.week = keep.w; cur.day = keep.d;
      if (!HOME && !unitStarted(cur)) homeGo();   // pamięć telefonu była starsza (np. bez zapisanej jednostki): ekran „Dziś” według świeżych danych
    } else pickDefault();
    LIVE_J = '';
    syncAt(); render(); setSync('ok'); flush(); vqRun(); welMaybe();
    setTimeout(petWarm, 1500);                                 // po pierwszym rysowaniu, żeby nie spowalniać startu
    cnMark([]);                                                // przeczytane tylko w tej przeglądarce (np. sprzed 1.12) → na serwer
    if (NOPLAN_ASK) { NOPLAN_ASK = false; const t = localDate();   // „Prowadź” bez jednostki na dziś: trening bez planu
      if (!unitList().some(u => !u.own && u.date === t)) openNoPlan(true); }
  }).catch(e => {
    if (LIVE && /^Logowanie: /.test(e.message)) { if (!cached) liveLogin(); return; }
    if (!cached && !LIVE && /^Brak dostępu/.test(e.message)) {   // zły albo nieaktualny klucz: z powrotem do wklejenia linku, zamiast ślepego „Błąd”
      try { if (localStorage.getItem('key') === KEY) localStorage.removeItem('key'); if (localStorage.getItem('tr_own') === KEY) localStorage.removeItem('tr_own'); } catch (x) {}
      askKey(); setSync(''); $('#key-err').textContent = 'Ten link nie działa (niepełny albo nieaktualny). Skopiuj cały link od trenera jeszcze raz albo poproś o nowy.'; return; }
    if (!cached) { $('#main').innerHTML = '<div class="empty">Błąd: ' + esc(e.message) + '</div>'; setSync('err'); }
    else setSync(e instanceof TypeError ? 'net' : 'srv');   // TypeError = bez połączenia (fetch; navigator.onLine rozróżnia „Bez sieci”), reszta = odpowiedź z błędem
  });
}
/** świeże dane z serwera bez zmiany ekranu i bieżącej jednostki (najpierw wysyła kolejkę); wynik true = serwer odpowiedział */
function refreshData(skip){
  let t0;
  return flush().then(() => { t0 = Date.now(); return call('getData', ...dataArgs()); }).then(d => {
    if (skip && skip()) return;                                  // samo odświeżanie: w międzyczasie zaczęło się wpisywanie → bez śladu, następnym razem
    try { localStorage.setItem(DK, JSON.stringify(d)); } catch (e) {} qsTrim(t0);
    const w = cur.week, dd = cur.day;
    const was = LIVE ? kSets() : null;
    useData(d); syncAt(); cur.week = w; cur.day = dd; render(); setSync(qGet().length ? 'queue' : 'ok');
    if (PLAN_OLD) { PLAN_OLD = false; toast('Trener zmienił kolejność ćwiczeń. Zapisane serie są przy swoich ćwiczeniach.'); }
    if (was) freshMark([...kSets()].filter(i => !was.has(i)));
    return true;
  }).catch(e => { if (!/^Logowanie: /.test(String(e && e.message))) setSync(qGet().length ? 'queue' : e instanceof TypeError ? 'net' : 'srv'); });
}
// Samo odświeżanie (3.12.2026, docs/zmiany/2026-12-03-odswiezanie.md): „Prowadź” co 20 s, klient w trakcie treningu co 30 s,
// każdy po powrocie z tła; tylko gdy nic nie robisz, bo render() przerysowuje Trening (niezapisane wiersze i wybory żyją tylko w DOM).
const AR_LIVE = 20000, AR_CLIENT = 30000, AR_IDLE = 10000;
let AR_TOUCH = 0, AR_AT = Date.now(), AR_RUN = false, AR_SESS = false;
['pointerdown', 'keydown', 'input'].forEach(t => document.addEventListener(t, e => {
  AR_TOUCH = Date.now(); if (e.target && e.target.closest && e.target.closest('.sess')) AR_SESS = true; }, true));
/** powód, dla którego nie odświeżać teraz (pusty = można) */
function arBusy(){
  if (!DATA || AR_RUN || document.hidden || navigator.onLine === false) return 'stan';
  if (Date.now() - AR_TOUCH < AR_IDLE) return 'dotyk';
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return 'pole';
  if (!$('#sheet').hidden || $('#emfs') || $('#stfs') || $('#wel:not([hidden])')) return 'okno';
  if (document.querySelector('#main .efp:not(.auto), #main .rate, #main .cxe, #main .del.arm, #main .card.fix, #main .s-warn')) return 'wybór';
  if (AR_SESS) return 'podsumowanie';
  for (const r of document.querySelectorAll('#main .set[data-st=""]')) {      // niezapisany wiersz: dodany (R / x / D) albo z wpisaną liczbą
    if (r.dataset.k !== 'p') return 'wiersz';
    for (const i of r.querySelectorAll('input')) if (i.value.trim() !== '') return 'wiersz';
  }
  return '';
}
/** czy w tym miejscu w ogóle odświeżać co chwilę (po powrocie z tła zawsze) */
function arOn(){
  if (TAB !== 'trening' || HOME || !cur.day) return false;
  return !!LIVE || (unitEntries().length > 0 && !sessDone(cur.week, cur.day));
}
function arGo(){
  if (arBusy()) return;
  AR_RUN = true; AR_AT = Date.now(); const y = window.scrollY;
  refreshData(() => { AR_RUN = false; const w = arBusy(); AR_RUN = true; return !!w; }).then(() => { if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y); }).finally(() => { AR_RUN = false; });
}
const AR_OFF = (() => { try { return localStorage.getItem('ar_off') === '1'; } catch (e) { return false; } })();   // tylko testy UI: atrapa API nie pamięta zapisów, więc odświeżanie cofałoby stare scenariusze
if (!AR_OFF) setInterval(() => { if (PLAN_OLD || arOn() && Date.now() - AR_AT >= (LIVE ? AR_LIVE : AR_CLIENT)) arGo(); }, 5000);
document.addEventListener('visibilitychange', () => { if (!AR_OFF && document.visibilityState === 'visible' && Date.now() - AR_AT > 5000) { AR_TOUCH = 0; newDay(); arGo(); } });
/** aplikacja wraca z tła innego dnia (30.12): ekran startowy od nowa, jak po uruchomieniu; nie w „Prowadź” ani gdy coś jest niezapisane */
function newDay(){
  if (LIVE || PICK_DAY === localDate() || arBusy()) return;
  pickDefault(); render();
}
/** brak klucza (np. iOS: aplikacja z ekranu głównego ma osobną pamięć i startuje bez ?k=) → wklejenie linku albo kodu */
function askKey(){
  const paste = !!(navigator.clipboard && navigator.clipboard.readText);
  $('#main').innerHTML = `<section class="card askkey"><div class="cn">Połącz aplikację ze swoim kontem</div>
    <p class="sub">Skopiuj link od trenera (przytrzymaj go w wiadomości → Kopiuj) i wklej tutaj. Wystarczy raz: potem aplikacja otwiera się sama, także bez planu.</p>
    ${paste ? '<button type="button" class="btn p" id="key-paste">Wklej skopiowany link</button>' : ''}
    <label class="fl">Link od trenera lub kod<input id="key-in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…?k=… albo k…"></label>
    <div class="hint" id="key-err" role="alert"></div>
    <button type="button" class="btn${paste ? '' : ' p'}" id="key-go">Otwórz aplikację</button></section>`;
  const err = t => { $('#key-err').textContent = t; };
  const go = raw => {
    const k = TL.keyFrom(typeof raw === 'string' ? raw : $('#key-in').value);   // raw = tekst ze schowka z końcami linii (pole <input> je usuwa)
    if (!k) { err($('#key-in').value.trim() ? 'Nie rozpoznaję linku ani kodu. Skopiuj cały link od trenera.' : 'Pole jest puste. Wklej link od trenera.'); return; }
    try { localStorage.setItem('key', k); } catch (e) {}
    location.replace(location.pathname + '?k=' + encodeURIComponent(k));
  };
  $('#key-go').onclick = () => go();
  // 4.12 (docs/zmiany/2026-12-04-wklejanie-linku.md): iPhone po „Wklej skopiowany link” pokazuje mały dymek „Wklej” nad przyciskiem
  // i czeka; bez podpowiedzi wyglądało to jak „nic się nie dzieje”. Link skopiowany z komunikatora bywa w schowku tylko jako adres
  // (bez zwykłego tekstu), wtedy readText daje pusty tekst: druga próba przez clipboard.read() i text/uri-list.
  const clipText = () => navigator.clipboard.readText().then(t => TL.keyFrom(t) || !navigator.clipboard.read ? t
    : navigator.clipboard.read().then(items => Promise.all(items.flatMap(it => ['text/uri-list', 'text/plain'].filter(y => it.types.includes(y))
      .map(y => it.getType(y).then(b => b.text())))).then(a => a.find(x => TL.keyFrom(x)) || t)).catch(() => t));
  const kp = $('#key-paste');
  if (kp) kp.onclick = () => {
    if (TL.welPlatform(navigator.userAgent, navigator.maxTouchPoints) === 'ios') err('Dotknij „Wklej” w małym dymku nad przyciskiem.');
    clipText().then(t => {
      t = String(t || ''); $('#key-in').value = t.trim();
      if (!t.trim()) { err('Schowek jest pusty. Najpierw w wiadomości od trenera przytrzymaj link i wybierz „Kopiuj”, potem wróć tutaj.'); return; }
      go(t);
    }).catch(() => { err('Nie udało się wkleić. Przytrzymaj pole niżej i wybierz „Wklej”.'); $('#key-in').focus(); });
  };
  // wklejenie prosto w pole (przytrzymaj → Wklej): rozpoznany link otwiera aplikację od razu, bez szukania przycisku
  $('#key-in').oninput = e => { if (e.inputType === 'insertFromPaste' && TL.keyFrom($('#key-in').value)) go(); };
  $('#key-in').onpaste = e => { const t = e.clipboardData && e.clipboardData.getData('text'); if (t && TL.keyFrom(t)) { e.preventDefault(); $('#key-in').value = t.replace(/\s+/g, ' ').trim(); go(t); } };
  $('#key-in').onkeydown = e => { if (e.key === 'Enter') go(); };
}
// ostatnio otwarta jednostka (cu_<klucz>): po zamknięciu aplikacji w tle wraca do niej tego samego dnia, a nie do dzisiejszej (lib keepUnit)
const CUK = 'cu_' + KEY;
function curKeep(){
  if (!cur.day) return;
  try { localStorage.setItem(CUK, JSON.stringify({ w: cur.week, d: cur.day, t: localDate(), at: Date.now() })); } catch (e) {}
}
let PICK_DAY = '';                                               // dzień, w którym wybrano ekran startowy (newDay)
function pickDefault(){
  PICK_DAY = localDate();
  let kept = null; try { kept = JSON.parse(localStorage.getItem(CUK) || 'null'); } catch (e) {}
  const ul = unitList(), ulc = LIVE ? ul : ul.filter(u => !u.led);   // klient: trening z trenerem nie jest „dzisiejszym” do zrobienia
  const k = TL.keepUnit(kept, ul, localDate(), Date.now());
  HOME = null;
  // ekran „Dziś”: na dziś nic do zrobienia, a ostatnio otwarta jednostka jest zrobiona albo tylko oglądana (bez wpisów)
  if (!(k && !k.done && unitStarted(k)) && homeGo()) return;
  const s = k || pickUnit(ulc.length ? ulc : ul, localDate());   // ostatnio otwarta (ten sam dzień), inaczej dzisiejsza niezrobiona, potem najbliższa następna (strefa telefonu)
  if (s) { cur.week = s.week; cur.day = s.day; }
  const j = LIVE_J.split('|');                       // „▶ Prowadź” z panelu na konkretną jednostkę
  if (LIVE_J && PLAN.some(r => r.week === +j[0] && r.day === j.slice(1).join('|'))) { cur.week = +j[0]; cur.day = j.slice(1).join('|'); }
  WK = null;
}
const lid = (ex, set) => ['', cur.week, cur.day, ex.order, set].join('|');
function getLog(ex, set){
  const suffix = lid(ex, set);
  if (LOGS['local' + suffix]) return LOGS['local' + suffix].deleted ? null : LOGS['local' + suffix];
  for (const k in LOGS) if (k.endsWith(suffix)) return LOGS[k];
  return null;
}
/* ---------- ekran „Dziś” (30.11.2026, docs/zmiany/2026-11-30-ekran-dzis.md): zakładka Trening, gdy na dziś nie ma nic do zrobienia ----------
 * Po „Zakończ i zapisz” i przy otwarciu aplikacji w dzień zrobiony albo wolny: zrobiony trening, następny, ten tydzień, nowe komentarze.
 * HOME = {w, d}: jednostka bieżąca w chwili wejścia na ekran (zrobiona dziś albo następna); otwarcie innej jednostki go zamyka.
 * Nie w trybie „Prowadź”. Ponowne dotknięcie „Trening” w dolnym menu wraca na ekran, jeśli na dziś dalej nie ma nic do zrobienia. */
let HOME = null;
const HOME_OFF = (() => { try { return localStorage.getItem('dz_off') === '1'; } catch (e) { return false; } })();   // tylko testy UI: stare scenariusze bez ekranu „Dziś”
const homeData = () => LIVE || HOME_OFF ? null : TL.homeInfo(unitList(), localDate());
function homeGo(){
  const h = homeData(); if (!h) return false;
  const u = h.done || h.next || h.last || h.late[0]; cur.week = u.week; cur.day = u.day; HOME = { w: u.week, d: u.day }; WK = null;
  return true;
}
/** wejście z ekranu „Dziś” do jednostki (zapisany trening, podgląd następnego) */
function homeOpen(u){ HOME = null; cur.week = u.week; cur.day = u.day; WK = null; lastMove = null; render(); window.scrollTo(0, 0); }
/** czy w jednostce jest już jakiś wpis (wtedy po ponownym otwarciu aplikacji wraca się do niej, a nie na ekran „Dziś”) */
const unitStarted = u => Object.keys(LOGS).some(k => { const p = k.split('|'); return p[1] === String(u.week) && p[2] === String(u.day) && !(LOGS[k] && LOGS[k].deleted); });
/** kalendarz na ekranie „Dziś” (30.12): ostatnie 4 tygodnie, ten sam widok dnia co Postęp → Miesiąc; bez treningów w tym czasie nic */
function homeCal(ul, today){
  const mon = mondayOf(today), o = { units: ul, sessions: dSess(), sets: [], dates: unitDays(), today }, ds = Object.values(TL.dayGrid(addDays(mon, -21), addDays(mon, 6), o));
  if (!ds.some(c => c.units.length)) return '';
  const n = ds.reduce((t, c) => t + c.units.filter(u => u.done).length, 0), st = monthSummary(today.slice(0, 7), o).streak.now;
  return `<section class="dz dz-cal" aria-label="Ostatnie 4 tygodnie"><div class="dz-ch"><div><div class="td-e">Ostatnie 4 tygodnie</div><div class="td-t">${n} <i>${plural(n, 'trening', 'treningi', 'treningów')}</i></div></div>${st > 1 ? `<div class="dz-ps">passa<b>${st} tyg.</b></div>` : ''}</div>
    <div class="mo-g" role="group" aria-label="Kalendarz: ostatnie 4 tygodnie">${WD.map(d => `<span class="mo-h">${d}</span>`).join('')}${ds.map(c => dayCell(c, today)).join('')}</div>
    <button type="button" class="dz-l" id="dz-mo">Cały kalendarz ›</button></section>`;
}
function renderHome(h){
  const today = localDate(), ul = unitList(), d = h.done || h.last, n = h.next, end = !h.done && !n, l = end && h.late[0];   // end = koniec planu: ostatni trening zamiast dzisiejszego
  head((NAME ? NAME + ' · ' : '') + weekday(today) + ' ' + ddmm(today), 'Dziś');
  let x = '';
  const ago = u => { const k = Math.round((Date.parse(today) - Date.parse(u.date)) / 864e5); return k === 1 ? 'wczoraj' : k + ' dni temu'; };
  if (l) x += `<section class="dz dz-nx" aria-label="Zaległy trening"><div class="td-e">Zaległy · ${esc(weekday(l.date) + ' ' + ddmm(l.date))}</div><div class="td-t">${esc(l.title || l.day)}</div>
      ${h.late.length > 1 ? `<div class="td-s">i jeszcze ${h.late.length - 1} w Planie</div>` : ''}<div class="dz-b"><button type="button" class="btn p" id="dz-late">Otwórz</button></div></section>`;
  else if (end) x += `<section class="dz dz-nx" aria-label="Dziś"><div class="td-e">Dziś wolne</div><div class="td-t">Brak kolejnych treningów w planie</div>
      <div class="td-s">Pojawią się tutaj, gdy trener je doda.</div>${ownOn() ? '<div class="dz-b"><button type="button" class="btn p" id="dz-own">Dodaj własny trening</button></div>' : ''}</section>`;
  if (end) x += homeCal(ul, today);                     // koniec planu: kalendarz nad ostatnim treningiem
  if (d) {
    const s = curSess(), u = doneSummary(isNum(num(s.czas_min)) ? +s.czas_min : ''), r = u.records[0];
    const tile = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
    x += `<section class="dz dz-ok" aria-label="${end ? 'Ostatni' : 'Dzisiejszy'} trening"><span class="dz-ck" aria-hidden="true">✓</span>
      <div class="td-e">${end ? 'Ostatni trening' : 'Dziś'} · ${esc(weekday(d.date) + ' ' + ddmm(d.date))}${end ? ' · ' + ago(d) : ''}</div><div class="td-t">${end ? esc(d.title || window.TL.dayLabel(d.day, d.title)) : 'Trening zrobiony'}</div>
      ${end ? '' : `<div class="td-s">${esc(d.title || window.TL.dayLabel(d.day, d.title))} · zapisany</div>`}
      <div class="dn-t">${tile('Czas', u.min ? u.min + '<i> min</i>' : '–')}${tile('Serie', u.done + (u.all ? '<i> / ' + u.all + '</i>' : ''))}${SIMPLE
        ? tile('Rekordy', u.records.length ? ik('star') + ' ' + u.records.length : '–') : tile('Tonaż', u.ton.toLocaleString('pl-PL') + '<i> kg</i>')}</div>
      ${r ? `<p class="dz-r">${ik('star')} Rekord: ${esc(r.name)} · ${SIMPLE && !r.oly ? setTxt(r) : (r.oly ? 'zaliczone ' : 'szac. maks. ') + kgTxt(r.v) + ' kg'}${u.records.length > 1 ? ' i ' + (u.records.length - 1) + ' więcej' : ''}</p>` : ''}
      <button type="button" class="dz-l" id="dz-done">Zobacz zapisany trening ›</button></section>`;
  }
  if (n) {
    const rows = PLAN.filter(r => r.week === n.week && r.day === n.day);
    const t = todayInfo(rows.map(r => ({ order: r.order, name: r.name, prio: r.prio, sets: +r.sets || 0, done: 0 })), n.date || n.win, today, false);
    const when = n.date ? weekday(n.date) + ' ' + ddmm(n.date) : n.win ? 'tydzień od ' + ddmm(n.win) : 'dowolny termin', dd = n.date ? Math.round((Date.parse(n.date) - Date.parse(today)) / 864e5) : 0;
    x += `<section class="dz dz-nx" aria-label="Następny trening"><div class="td-e">${d ? 'Następny' : 'Dziś wolne · następny'} · ${esc(when)}${dd > 0 ? ' · ' + (dd === 1 ? 'jutro' : 'za ' + dd + ' dni') : ''}</div>
      <div class="td-t">${esc(n.title || n.day)}</div>
      <div class="td-s"><b>${t.n}</b> ${plural(t.n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} · <b>${t.all}</b> ${plural(t.all, 'seria', 'serie', 'serii')} · ok. <b>${t.min} min</b></div>
      <div class="dz-b">${calOk(n) ? `<button type="button" class="dz-l" id="dz-cal">${CAL_ADD_SVG} Dodaj do kalendarza</button>` : '<span></span>'}<button type="button" class="btn${d ? '' : ' p'}" id="dz-next">${d ? 'Podgląd' : 'Otwórz'}</button></div></section>`;
  } else if (!end) x += '<section class="dz"><div class="td-e">Dalej</div><p class="td-s">Następnego treningu jeszcze nie ma w planie. Trener doda go wkrótce.</p></section>';
  x += '<div id="nw-slot"></div>';
  if (!end) x += homeCal(ul, today);
  x += notesCard();
  if (ownOn() && !(end && !l)) x += '<button type="button" class="ghost own-new" id="own-new">+ własny trening</button>';
  const m = $('#main'); m.classList.remove('slim', 'ro'); m.innerHTML = x;
  tlDraw(); bindNotes(); nwDraw(); tipDraw();
  const on = (id, f) => { const b = $(id); if (b) b.onclick = f; };
  on('#dz-done', () => homeOpen(d));
  on('#dz-next', () => homeOpen(n));
  on('#dz-late', () => homeOpen(l));
  const month = date => { TAB = 'postep'; PT = 'mies'; PMO = date && date.slice(0, 7) !== today.slice(0, 7) ? date.slice(0, 7) : null; PMD = date || null; render(); window.scrollTo(0, 0); };
  on('#dz-mo', () => month());
  m.querySelectorAll('.dz-cal [data-md]:not([tabindex])').forEach(b => b.onclick = () => month(b.dataset.md));
  on('#dz-cal', () => openCal(n, ul.filter(u => calOk(u) && inWk(u, mondayOf(n.date)))));
  on('#own-new', () => openOwn(null)); on('#dz-own', () => openOwn(null));
}
function sessDone(week, day){ return Object.keys(SESS).some(k => k.endsWith('|' + week + '|' + day)); }

/* ---------- ekran powitalny (v80): pierwsze wejście z linku od trenera; raz na telefon (wel_<klucz>), ponownie z zakładki Trener ----------
   Kroki: powitanie → dodanie do ekranu głównego (iPhone / Android, system wykryty z przeglądarki) → jak wygląda trening.
   Aplikacja otwarta już z ekranu głównego (display-mode standalone) nie pokazuje go sama. */
const WELK = 'wel_' + KEY;
const STANDALONE = (() => { try { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } })();
const PLAT = TL.welPlatform(navigator.userAgent, navigator.maxTouchPoints);
let WEL = null, BIP = null, WEL_TRIED = false;          // WEL = { step, os, installed }; BIP = odłożone zdarzenie instalacji Chrome (Android)
addEventListener('beforeinstallprompt', e => { e.preventDefault(); BIP = e; if (WEL && WEL.step === 1) welDraw(); });
addEventListener('appinstalled', () => { BIP = null; if (WEL) { WEL.installed = true; if (WEL.step === 1) welDraw(); } });
// iPhone otwiera aplikację z ekranu początkowego pod start_url z manifestu i z osobną pamięcią: manifest z kluczem w start_url,
// żeby nie pytała o link (gdyby Safari go nie przyjął, zostaje askKey i przycisk „Kopiuj link” na ekranie powitalnym)
if (PLAT === 'ios' && KEY && !LIVE && !STANDALONE) fetch('manifest.json').then(r => r.json()).then(m => {
  const l = document.querySelector('link[rel="manifest"]');
  if (l) l.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(TL.keyManifest(m, new URL('./', location.href).href, KEY)));
}).catch(() => {});
function welMaybe(){
  if (WEL_TRIED) return; WEL_TRIED = true;
  let seen = true; try { seen = !!localStorage.getItem(WELK); } catch (e) {}
  if (KEY_LINK && !seen && !STANDALONE) welOpen();
}
function welOpen(){ WEL = { step: 0, os: PLAT === 'android' ? 'android' : 'ios', installed: STANDALONE }; $('#wel').hidden = false; welDraw(); }
function welClose(){
  try { localStorage.setItem(WELK, '1'); } catch (e) {}
  WEL = null; $('#wel').hidden = true; $('#wel').innerHTML = ''; scrollLockSync();
}
const SHARE_SVG = ik('share');
const ADDSQ_SVG = ik('addsq');
const KEBAB_SVG = ik('kebab');
function welDraw(){
  const w = WEL, n = 3, inApp = TL.welInApp(navigator.userAgent);
  const ol = items => `<div class="wl-box"><ol class="wl-list">${items.map((t, i) => `<li><span class="n">${i + 1}</span><span>${t}</span></li>`).join('')}</ol></div>`;
  let body = '', foot = '';
  if (w.step === 0) {
    body = `<img class="wl-hero" src="icons/icon-192.png" alt="">
      <h2 id="wel-t">Cześć${NAME ? ', ' + esc(NAME) : ''}!</h2>
      <p class="lead">Tu masz plan od trenera i zapisujesz, jak poszło. Dwie minuty na start.</p>
      <div class="wl-box"><ul class="wl-list">
        <li><span class="ic" aria-hidden="true">${CAL_SVG}</span><span><b>Plan na każdy dzień</b><br>ćwiczenia, serie, ciężar</span></li>
        <li><span class="ic" aria-hidden="true">✓</span><span><b>Zapis w kilka sekund</b><br>jedno dotknięcie po serii, działa też bez zasięgu</span></li>
        <li><span class="ic" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.5"><path d="${ES_ICON.note}"/></svg></span><span><b>Kontakt z trenerem</b><br>filmy z serii i komentarze do nich</span></li>
      </ul></div>`;
    foot = `<button type="button" class="btn p" data-wl="1">Dalej</button>`;
  } else if (w.step === 1) {
    const ios = w.os === 'ios';
    const steps = ios
      ? [`Dotknij <span class="wl-k">${SHARE_SVG}Udostępnij</span> na pasku Safari (na dole ekranu albo obok adresu).`,
         `Przewiń listę i wybierz <span class="wl-k">${ADDSQ_SVG}Do ekranu początkowego</span>`,
         'Dotknij <b>„Dodaj”</b> w prawym górnym rogu. Ikona z talerzem pojawi się na ekranie.']
      : [`Dotknij <span class="wl-k">${KEBAB_SVG}</span> w prawym górnym rogu Chrome.`,
         'Wybierz <b>„Dodaj do ekranu głównego”</b> albo <b>„Zainstaluj aplikację”</b>.',
         'Potwierdź <b>„Zainstaluj”</b>. Ikona z talerzem pojawi się na ekranie.'];
    body = `<h2 id="wel-t">Dodaj na ekran główny</h2>
      <p class="lead">Trening otworzysz jednym dotknięciem, jak zwykłą aplikację, także bez zasięgu.</p>
      ${w.installed ? '<div class="wl-ok">✓ Aplikacja jest już na ekranie głównym.</div>' : `
      <div class="seg" role="group" aria-label="Telefon"><button type="button" data-os="ios" aria-pressed="${ios}">iPhone</button><button type="button" data-os="android" aria-pressed="${!ios}">Android</button></div>
      ${inApp ? `<div class="wl-warn">Link otworzył się w komunikatorze. Najpierw dotknij <b>⋯</b> i wybierz <b>„Otwórz w ${ios ? 'Safari' : 'przeglądarce'}”</b>, potem wróć do tych kroków.</div>` : ''}
      ${!ios && BIP ? '<button type="button" class="btn p" id="wl-inst">Zainstaluj aplikację</button><p class="wl-note">Nie widzisz okna instalacji? Zrób to ręcznie:</p>' : ''}
      ${ol(steps)}
      ${ios ? '<p class="wl-note">Gdyby aplikacja z ekranu poprosiła o link od trenera, wklej go. <button type="button" class="btn" id="wl-copy" style="margin-top:6px;width:100%">Kopiuj mój link</button></p>' : ''}`}`;
    foot = `<button type="button" class="btn p" data-wl="2">Dalej</button>`;
  } else {
    body = `<h2 id="wel-t">Jak wygląda trening</h2>
      ${ol(['Aplikacja sama otwiera <b>dzisiejszy trening</b>. Inny dzień wybierzesz w pasku tygodnia na górze.',
            'Szare liczby w polach to <b>plan</b>. Zrobione tak samo? Dotknij <b>✓</b>. Inaczej? Wpisz swoją liczbę. W bojach zamiast ✓ dotknij <b>„oceń”</b>.',
            `Oceń, jak było: <span class="nw"><span class="wl-lt g"></span>Lekko</span> <span class="nw"><span class="wl-lt y"></span>Średnio</span> <span class="nw"><span class="wl-lt r"></span>Ciężko</span>.${SIMPLE ? '' : ' Dokładniej: RPE albo RIR.'}`,
            'Na koniec <b>„Zakończ i zapisz trening”</b>. Trener widzi wszystko u siebie.'])}
      <p class="wl-note">Przy pierwszym treningu podpowiedzi pokażą resztę. Ten ekran otworzysz ponownie w zakładce <b>Trener</b>.</p>`;
    foot = `<button type="button" class="btn p" id="wl-end">Zaczynamy</button>`;
  }
  $('#wel').innerHTML = `<div class="wl-top"><img src="icons/favicon.svg" alt=""><b>Siła z Ruchu</b>${w.step < n - 1 ? '<button type="button" class="wl-skip" id="wl-skip">Pomiń</button>' : ''}</div>
    <div class="wl-in"><div class="wl-dots" role="img" aria-label="Krok ${w.step + 1} z ${n}">${Array.from({ length: n }, (_, i) => `<i class="${i <= w.step ? 'on' : ''}"></i>`).join('')}</div>
    ${body}<div class="wl-foot">${foot}</div></div>`;
  $('#wel').scrollTop = 0;
  $('#wel').querySelectorAll('[data-wl]').forEach(b => b.onclick = () => { w.step = +b.dataset.wl; welDraw(); });
  $('#wel').querySelectorAll('[data-os]').forEach(b => b.onclick = () => { w.os = b.dataset.os; welDraw(); });
  const sk = $('#wl-skip'); if (sk) sk.onclick = welClose;
  const en = $('#wl-end'); if (en) en.onclick = welClose;
  const ins = $('#wl-inst'); if (ins) ins.onclick = () => { const e = BIP; BIP = null; e.prompt(); e.userChoice.then(c => { if (c && c.outcome === 'accepted') w.installed = true; if (WEL === w) welDraw(); }).catch(() => {}); };
  const cp = $('#wl-copy'); if (cp) cp.onclick = () => {
    const url = new URL('./', location.href).href + '?k=' + encodeURIComponent(KEY);
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => { cp.textContent = '✓ Link skopiowany'; }, () => { cp.textContent = 'Nie udało się. Link masz w wiadomości od trenera.'; });
  };
  $('#wel-t').setAttribute('tabindex', '-1'); $('#wel-t').focus({ preventScroll: true });   // czytnik ekranu zaczyna od nagłówka kroku
}

/* ---------- tryb prosty: pod podsumowaniem jednostki przycisk do pomocy (dawna długa ściągawka jest w pomoc.json) ---------- */
function helpCard(){
  return SIMPLE && !LIVE ? '<button type="button" class="ghost help" data-help="seria"><i aria-hidden="true">?</i>Jak to działa? Pomoc i słowniczek</button>' : '';
}

/* ---------- podpowiedzi przy pierwszym użyciu: dymek przy elemencie, po kolei, każda raz (tip_<klucz>) ---------- */
const TIPK = 'tip_' + KEY;
const TIPS = [
  { id: 'seria', up: true, sel: '.card[data-card]:not(.fold) .set[data-k="p"][data-st=""] .ok', h: 'Zrobione? Dotknij ✓',
    t: 'Szare liczby to plan. Zrobiłeś tak samo, dotknij ✓. Inaczej, wpisz swoją liczbę. Drugie dotknięcie ✓ = seria nieudana (✕).' },
  // boje nie mają ✓ (UX-08): osobna podpowiedź, gdy trening zaczyna się od boju (pierwsza karta jednostki)
  { id: 'boj', up: true, when: () => !!document.querySelector('#main .card[data-card] .set.oly') && document.querySelector('#main .card[data-card]') === document.querySelector('#main .card[data-card] .set.oly').closest('.card'), sel: '.card[data-card]:not(.fold) .set.oly[data-k="p"][data-st=""] .lt', h: 'Podejście? Oceń je',
    t: 'W bojach nie ma ✓: dotknij „oceń” i wybierz Łatwo, Średnio, Walka albo Spalone. Ocena zapisuje podejście.' },
  { id: 'wiecej', sel: '.card[data-card]:not(.fold) [data-more]', h: 'Więcej pod „⋯”', t: 'Komentarz do ćwiczenia, zamiana na inne i „Pomiń”.' },
  { id: 'kamera', up: true, sel: '.card[data-card]:not(.fold) .set button.cam', h: 'Nagraj serię', t: 'Film trafi do trenera razem z tą serią. Najlepiej krótki, w 720p. Potrzebny zasięg.' },
  { id: 'dzien', sel: '.wk[data-wk="t"] .wk-d.cur, .wk[data-wk="t"] .wk-d:not(.free)', h: 'Inny dzień?', t: 'Przytrzymaj dzień w pasku, żeby przenieść trening. Dotknięcie otwiera trening z tego dnia.' },
  // od 1.12 (PR 4 przeglądu): funkcje dodane bez słowa
  { id: 'pomoc', sel: '#help-b', h: 'Pomoc pod ?', t: 'Krótkie odpowiedzi i słowniczek. Tu zajrzysz, gdy coś jest niejasne.' },
  { id: 'stoper', up: true, sel: '.card[data-card]:not(.fold) .set .stw', h: 'Stoper', t: 'Dotknij przycisku z czasem: 5 s na przygotowanie, potem odliczanie do celu z sygnałem. Stop zapisuje czas.' },
  { id: 'latwiej', up: true, sel: '.card[data-card]:not(.fold) .ezb', h: 'Za trudno?', t: 'Trener przygotował łatwiejszą wersję tego ćwiczenia. Jedno dotknięcie ją wstawia.' },
  { id: 'skupienie', sel: '#umore', h: 'Tryb skupienia', t: 'Pod „⋯” włączysz jedno ćwiczenie na ekranie zamiast całej listy.' },
  { id: 'odpowiedz', tab: 'trener', up: true, sel: '#trener .cn-rb', h: 'Odpowiedz trenerowi', t: 'Jedna odpowiedź na komentarz. Trener zobaczy ją w swoim panelu.' }
];
let TIP = null;                                                   // { tip, el } pokazywanej podpowiedzi
let TIPN = null;                                                  // id podpowiedzi niewidzianych i dostępnych przy starcie: licznik „n z m” tylko z nich (nowa = „1 z 1”)
const tipSeen = () => { try { const a = JSON.parse(localStorage.getItem(TIPK) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const tipEl = t => [...document.querySelectorAll(t.sel)].find(e => e.offsetParent !== null) || null;
/** rysuje pierwszą nieobejrzaną podpowiedź, której element jest na ekranie Treningu; go = przewiń do niej */
function tipDraw(go){
  let box = $('#tip');
  if (TIP) { TIP.el.classList.remove('tipring'); TIP = null; }
  const avail = !LIVE && !EMB ? TIPS.filter(t => (t.tab || 'trening') === TAB && (!t.when || t.when()) && tipEl(t)).map(t => t.id) : [];
  const id = nextTip(TIPS.map(t => t.id), tipSeen(), avail);
  if (!id) { if (box) box.hidden = true; return; }
  const tip = TIPS.find(t => t.id === id), el = tipEl(tip);
  if (!TIPN) { const seen = tipSeen(); TIPN = avail.filter(x => !seen.includes(x)); }   // licznik z tych, które są na ekranie (stoper, „Za trudno?” dojdą, gdy się pojawią)
  if (!TIPN.includes(id)) TIPN.push(id);
  if (!box) {
    box = document.createElement('aside'); box.id = 'tip'; box.setAttribute('aria-label', 'Podpowiedź');
    document.body.appendChild(box);
    document.addEventListener('click', e => { if (TIP && TIP.el.contains(e.target)) tipOk(false); }, true);   // użył = rozumie
    window.addEventListener('resize', tipPlace);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(tipPlace).observe($('#main'));              // karta się zwinęła, doszedł wiersz
  }
  box.innerHTML = `<b class="h">${esc(tip.h)}</b>${esc(tip.t)}<div class="r"><small>${TIPN.indexOf(id) + 1} z ${TIPN.length}</small><button type="button" id="tip-ok">Rozumiem</button></div>`;
  box.className = (tip.up ? 'dn' : 'up') + (el.closest('header') ? ' hd' : ''); box.hidden = false;   // przy ? w górnym pasku dymek nad paskiem
  el.classList.add('tipring'); TIP = { tip, el };
  $('#tip-ok').onclick = () => tipOk(true);
  tipPlace();
  if (go) el.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
}
function tipPlace(){
  const box = $('#tip'); if (!TIP || !box || box.hidden) return;
  if (!TIP.el.isConnected || TIP.el.offsetParent === null) return tipDraw();
  const r = TIP.el.getBoundingClientRect(), vw = document.documentElement.clientWidth, w = Math.min(270, vw - 24);
  const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), vw - w - 12);
  box.style.width = w + 'px'; box.style.left = (left + window.scrollX) + 'px';
  box.style.setProperty('--ax', (r.left + r.width / 2 - left - 7) + 'px');
  box.style.top = (window.scrollY + (TIP.tip.up ? r.top - 16 - box.offsetHeight : r.bottom + 16)) + 'px';
}
function tipOk(go){
  if (!TIP) return;
  try { localStorage.setItem(TIPK, JSON.stringify(tipSeen().concat(TIP.tip.id))); } catch (e) {}
  tipDraw(go);
}

/* ---------- pomoc klienta (PR 4 przeglądu po #195, docs/wyglad.md): ekran „Pomoc” pod ? w górnym pasku, „Co nowego”, słowniczek;
   treść w web/pomoc.json (w SHELL sw.js, działa bez sieci); nowy temat = wpis w pliku, bez zmian w kodzie ---------- */
const NWK = 'nw_' + KEY;                                          // id przeczytanych „Co nowego”
let HELP = null, HELPP = null;                                    // treść pomoc.json, obietnica wczytania
function helpLoad(){
  if (!HELPP) HELPP = fetch('pomoc.json').then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(j => { HELP = j; nwInit(); helpDot(); nwDraw(); return j; }).catch(() => { HELPP = null; return null; });
  return HELPP;
}
/** null = jeszcze nic nie zapisano; pamięć telefonu nie działa = wszystko przeczytane (karty nie dałoby się zamknąć) */
const nwSeen = () => { try { const v = localStorage.getItem(NWK); if (v === null) return null; const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { return ['*']; } };
const nwMark = ids => { try { localStorage.setItem(NWK, JSON.stringify([...new Set((nwSeen() || []).concat(ids))])); } catch (e) {} };
const nwNew = () => { const s = nwSeen() || []; return HELP && !s.includes('*') ? (HELP.nowe || []).filter(n => !s.includes(n.id)) : []; };
/** nowy klient (bez obejrzanych podpowiedzi i ekranu powitalnego): dawne nowości uznane za przeczytane */
function nwInit(){
  if (nwSeen() !== null) return;
  let old = false; try { old = !!(localStorage.getItem(TIPK) || localStorage.getItem(WELK)); } catch (e) {}
  if (!old) nwMark((HELP.nowe || []).map(n => n.id));
}
const helpDot = () => { const b = $('#help-b'); if (b) b.classList.toggle('dot', nwNew().length > 0); };
const hpTxt = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const hpPs = a => (a || []).map(x => `<p>${hpTxt(x)}</p>`).join('');
/** karta „Co nowego”: na ekranie „Dziś” z przyciskami, w pomocy sama treść */
function nwCard(n, btns){
  return `<section class="nw" aria-label="Co nowego"><div class="td-e">Nowe w aplikacji · ${esc(ddmm(n.d))}</div><div class="nw-h">${esc(n.h)}</div>${hpPs(n.t)}${btns
    ? `<div class="nw-b"><button type="button" class="btn" id="nw-see">Zobacz</button><button type="button" class="ghost" id="nw-ok">Rozumiem</button></div>` : ''}</section>`;
}
/** ekran „Dziś”: najnowsza nieprzeczytana nowość w miejscu #nw-slot */
function nwDraw(){
  const slot = $('#nw-slot'); if (!slot) return;
  const n = nwNew()[0]; slot.innerHTML = n ? nwCard(n, true) : '';
  if (!n) return;
  $('#nw-see').onclick = () => openHelp(n.temat);
  $('#nw-ok').onclick = () => { nwMark([n.id]); helpDot(); nwDraw(); };
}
/** okno „Pomoc”: wyszukiwarka, najnowsza nowość, tematy w grupach (treść wg trybu), słowniczek; open = id tematu do rozwinięcia */
function openHelp(open){
  if (!HELP) {
    openSheet(`<h2 id="sheet-t" data-free>Pomoc</h2><p class="sub" id="hp-wait">Wczytuję…</p><button type="button" class="btn" data-close>Zamknij</button>`);
    helpLoad().then(j => { if (!$('#hp-wait')) return; if (j) openHelp(open); else $('#hp-wait').textContent = 'Pomoc wczyta się, gdy będzie zasięg.'; });
    return;
  }
  const md = SIMPLE ? 'prosty' : 'pro', top = (HELP.nowe || [])[0], fresh = nwNew(), cards = fresh.length ? fresh : top ? [top] : [];   // nieprzeczytane nowości (kilka naraz po dłuższej przerwie), inaczej najnowsza
  const topics = g => g.tematy.filter(t => (t.id !== 'wlasny' || ownOn()) && (t.t || []).concat(t[md] || []).length);
  const words = (HELP.slowa || []).filter(w => !w.pro || !SIMPLE);
  const low = x => String(x).toLowerCase();
  openSheet(`<h2 id="sheet-t" data-free tabindex="-1">Pomoc</h2>
    <input type="search" id="hp-q" class="hp-q" placeholder="Szukaj: film, ból, przerwa…" aria-label="Szukaj w pomocy" autocomplete="off" enterkeyhint="search">
    <div id="hp-nw">${cards.map(n => nwCard(n, false)).join('')}</div>
    <div id="hp-l">${HELP.grupy.map(g => { const ts = topics(g); return ts.length ? `<div class="hp-gr"><h3 class="hp-g">${esc(g.h)}</h3>${ts.map(t => {
        const ps = (t.t || []).concat(t[md] || []);
        return `<details class="hpt" data-hp="${esc(t.id)}" data-k="${esc(low([t.h, t.k || ''].concat(ps).join(' ')))}"${t.id === open ? ' open' : ''}><summary><span>${esc(t.h)}</span></summary>
          <div class="hp-b">${hpPs(ps)}${t.wel ? `<button type="button" class="btn" data-wel>${esc(t.wel)}</button>` : ''}</div></details>`; }).join('')}</div>` : ''; }).join('')}
      <div class="hp-gr"><h3 class="hp-g">Słowniczek</h3><dl class="hp-dl">${words.map(w => `<div data-k="${esc(low(w.s + ' ' + w.t))}"><dt>${esc(w.s)}</dt><dd>${esc(w.t)}</dd></div>`).join('')}</dl></div></div>
    <p class="tip" id="hp-none" hidden>Nic nie znalazłem. Zapytaj trenera w komentarzu do treningu.</p>
    ${verHtml()}
    <button type="button" class="btn" data-close>Zamknij</button>`);
  verFill();
  $('#sheet-t').focus({ preventScroll: true });                   // bez klawiatury na start: wyszukiwarka dopiero po dotknięciu
  if (cards.length) { nwMark(cards.map(n => n.id)); helpDot(); nwDraw(); }
  const wb = $('#sheet-in [data-wel]'); if (wb) wb.onclick = () => { closeSheet(); welOpen(); };
  $('#hp-q').oninput = e => {
    const q = low(e.target.value).trim().split(/\s+/).filter(Boolean), hit = el => q.every(w => el.dataset.k.includes(w));
    let any = false;
    document.querySelectorAll('#hp-l [data-k]').forEach(el => { const ok = !q.length || hit(el); el.hidden = !ok; any = any || ok; if (el.tagName === 'DETAILS') el.open = ok && q.length > 0 || (!q.length && el.dataset.hp === open); });
    document.querySelectorAll('#hp-l .hp-gr').forEach(g => { g.hidden = !g.querySelector('[data-k]:not([hidden])'); });
    $('#hp-none').hidden = any; const nw = $('#hp-nw'); if (nw) nw.hidden = q.length > 0;
  };
  if (open) { const d = document.querySelector(`#hp-l [data-hp="${open}"]`); if (d) d.scrollIntoView({ block: 'start' }); }
}
$('#help-b').onclick = () => openHelp();
document.addEventListener('click', e => { const b = e.target.closest('[data-help]'); if (b && !b.closest('#sheet-in')) openHelp(b.dataset.help); });
helpLoad();

/* ---------- render ---------- */
const ZS_TABS = new Set(['trening', 'dysp', 'plan', 'postep', 'trener']);   // kajet (docs/wyglad.md „Kajet (aplikacja klienta)”): zakładki na kartce zeszytu (wszystkie od PR 4)
function render(){
  $('#help-b').hidden = !!(LIVE || EMB);                         // pomoc dla klienta, nie w „Prowadź” i w ramce pary
  $('#nav').hidden = !PLAN.length && !ownOn();                  // bez planu, ale z własnymi treningami: menu jest
  document.body.classList.toggle('zs', ZS_TABS.has(TAB));        // kartka zeszytu (web/zeszyt.css): wszystkie zakładki klienta (kajet, 5.12)
  document.querySelectorAll('#nav [data-tab]').forEach(b => {
    b.setAttribute('aria-current', b.dataset.tab === TAB ? 'page' : 'false');
    b.onclick = () => { if (b.dataset.tab === 'trener' && TAB !== 'trener') CNEW = new Set();
      if (b.dataset.tab === 'trening' && TAB === 'trening' && !HOME) homeGo();   // drugie dotknięcie „Trening”: ekran „Dziś”, jeśli dziś nic do zrobienia
      const go = () => { TAB = b.dataset.tab; WK = null; render(); window.scrollTo(0, 0); };
      // przełożenie kartki (5.12, web/zeszyt.css „Przełożenie kartki”): View Transitions, kierunek wg kolejności w menu; bez ruchu przy reduced-motion
      if (b.dataset.tab === TAB || !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return go();
      const ord = t => [...document.querySelectorAll('#nav [data-tab]')].findIndex(x => x.dataset.tab === t), h = document.documentElement;
      h.dataset.flip = ord(b.dataset.tab) > ord(TAB) ? 'f' : 'b';
      document.startViewTransition(go).finished.finally(() => { delete h.dataset.flip; }); };
  });
  if (TAB !== 'trening') tlDraw();
  document.body.classList.toggle('ontr', TAB === 'trening');      // para obok siebie: na Treningu bez dolnego menu (Plan / Postęp w „⋯”)
  $('#main').hidden = TAB !== 'trening'; $('#plan').hidden = TAB !== 'plan'; $('#dysp').hidden = TAB !== 'dysp'; $('#postep').hidden = TAB !== 'postep'; $('#trener').hidden = TAB !== 'trener';
  if (TAB === 'plan') renderPlan(); else if (TAB === 'dysp') renderDysp(); else if (TAB === 'postep') renderPostep(); else if (TAB === 'trener') renderTrener(); else renderTrening();
  navDot();
  if (TAB !== 'trening') tipDraw();
  curKeep(); AR_SESS = false;
}
/** pusty stan: karta z ikoną; btn = [id albo atrybut, napis] */
const ES_ICON = {
  plan: 'M5 24h38M12 15v18M36 15v18M18 19v10M30 19v10',
  chart: 'M8 40V8M8 40h32M14 32l8-10 6 6 10-14',
  pulse: 'M4 26h10l5-12 8 22 5-10h12',
  note: 'M7 9h34v24H21l-10 8v-8H7z'
};
function emptyCard(icon, title, text, btn){
  return `<section class="card first es"><svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square"><path d="${ES_ICON[icon]}"/></svg>
    <div class="cn">${title}</div><p class="sub">${text}</p>${btn ? `<button type="button" class="btn" ${btn[0]}>${btn[1]}</button>` : ''}</section>`;
}
const ES_GO = ['data-go="trening"', 'Przejdź do treningu'];
/** słowa PROSTEGO bez żargonu (słowniczek w pomoc.json): tonaż = podniesione kg, CMJ = skok */
const TONW = () => SIMPLE ? 'Podniesione' : 'Tonaż', CMJW = () => SIMPLE ? 'Skok' : 'CMJ';
function head(eyebrow, title, stats, extra){
  // tryb trenera: czyj trening (data jest w pasku tygodnia)
  $('#eyebrow').textContent = EMB && NAME && document.body.classList.contains('pside') ? NAME : LIVE && NAME ? 'Prowadzisz · ' + NAME : VIEW && NAME ? 'Widok klienta · ' + NAME : eyebrow; $('#title').textContent = title; $('#stats').innerHTML = stats || ''; $('#hx').innerHTML = extra || '';
}
const weekLabel = w => { if (String(w) === '0') return 'Historia'; const b = blockInfo(PLAN, w); return b ? 'Blok ' + b.block + ' · tydz. ' + b.n : 'Tydz. ' + w; };
/** czas, serie zrobione/wszystkie, tonaż bieżącej jednostki w nagłówku */
function refreshStats(){
  if (TAB !== 'trening') return;
  const st = unitStats(curExs(), exLogs);
  const sets = $('#st-sets'), ton = $('#st-ton');
  if (sets) sets.textContent = st.done + '/' + st.all;
  if (ton) ton.textContent = st.ton.toLocaleString('pl-PL');
  todayDraw();
  fxDraw();
  sekDraw();
}
/** karta „dziś” (lib todayInfo): przed startem ile ćwiczeń, serii i minut; w trakcie postęp i następne ćwiczenie; po serii rysowana od nowa */
/* ---------- okno tygodnia (29.11, Plan.okno, lib winInfo): karta „Ten tydzień” zamiast „Dziś” ---------- */
/** ostatni trening przed bieżącą jednostką: {at (ms), day, week, day} z Sesje.start albo zapisanych serii roboczych */
function lastTraining(){
  let best = null;
  const put = (at, w, d) => { const t = Date.parse(at); if (!(t > 0) || t > Date.now() || (+w === cur.week && String(d) === String(cur.day))) return; if (!best || t > best.at) best = { at: t, week: +w, d: String(d) }; };
  Object.values(SESS).forEach(x => { const id = String(x.id).split('|'); put(x.start, id[id.length - 2], id[id.length - 1]); });
  dLogs().forEach(l => { if (String(l.wykonane).toUpperCase() === 'TAK' && /^\d+$/.test(String(l.seria))) put(l.zapisano, l.tydzien, l.jednostka); });
  return best ? Object.assign(best, { day: localDate(new Date(best.at)) }) : null;
}
const partsA = (w, d) => [...new Set(PLAN.filter(r => r.week === +w && r.day === d && String(r.prio).toUpperCase() === 'A').flatMap(r => r.parts || []))];
/** stan okna dla bieżącej jednostki (niezrobionej z okna) albo null */
function winCur(){
  const list = unitList(), u = list.find(x => x.week === cur.week && x.day === cur.day);
  if (!u || !u.win || u.done || u.skip) return null;
  const today = localDate(), ref = mondayOf(today) === u.win ? today : u.win, past = addDays(u.win, 6) < today, L = lastTraining();
  const info = TL.winInfo(list, ref, past ? {} : { last: L ? L.at : 0, lastDay: L ? L.day : '', now: Date.now(), partsLast: L ? partsA(L.week, L.d) : [], partsNext: partsA(u.week, u.day) });
  return info ? { info, u, L, past } : null;
}
const trWord = n => plural(n, 'trening', 'treningi', 'treningów');
function winHtml(W){
  const I = W.info, L = W.L, nt = I.note, other = I.queue.filter(x => !(x.week === W.u.week && x.day === W.u.day));
  const ago = L ? (L.day === localDate() ? 'dziś o ' : L.day === addDays(localDate(), -1) ? 'wczoraj o ' : weekday(L.day) + ' o ') + new Date(L.at).toTimeString().slice(0, 5) : '';
  const msg = W.past ? `Ten tydzień już minął. Zrób trening teraz albo zapytaj trenera, czy go przenieść.`
    : !nt ? '' : nt.k === 'back' ? `Ostatni trening był ${nt.d} dni temu. Po dłuższej przerwie zacznij lżej: pierwsze serie trochę poniżej planu.`
    : nt.k === 'short' ? `Krótka przerwa: ostatni trening był ${ago}, ok. ${nt.h} h temu, i ćwiczył te same partie. Mięśnie potrzebują zwykle ok. 48 h. Jeśli możesz, zrób ten trening jutro${other.length ? ' albo wybierz inny' : ''}.`
    : nt.k === 'few' ? (SIMPLE ? `Zostały ${nt.left} ${trWord(nt.left)}, a do niedzieli ${nt.days} ${plural(nt.days, 'dzień', 'dni', 'dni')}. Jeden dziennie i tydzień zaliczony.` : `Zostały ${nt.left} ${trWord(nt.left)} na ${nt.days} ${plural(nt.days, 'dzień', 'dni', 'dni')} do niedzieli.`)
    : `Minęły ${nt.d} dni od ostatniego treningu. Zostały ${I.left} ${trWord(I.left)} do niedzieli: dziś dobry dzień.`;
  return `<div class="okq" role="list" aria-label="Treningi tego tygodnia">${I.items.map(x => `<span role="listitem" class="${x.done ? 'ok-d' : x.week === W.u.week && x.day === W.u.day ? 'ok-n' : ''}">${esc(window.TL.dayLabel(x.day, x.title))}${x.done ? ' ✓' : x.week === W.u.week && x.day === W.u.day ? ' · teraz' : ''}<small>${x.done && x.date ? esc(weekday(x.date) + ' ' + ddmm(x.date)) : esc((x.title || '').replace(/^[A-Z]\s*·\s*/, ''))}</small></span>`).join('')}</div>` +
    (msg ? `<div class="okw lv-${nt && (nt.k === 'short' || nt.k === 'back') ? 'warn' : 'none'}">${esc(msg)}</div>` : '') +
    (other.length ? `<button type="button" class="okalt" id="ok-alt">Wolisz inny? <b>${other.length === 1 ? esc(window.TL.dayLabel(other[0].day, other[0].title) + ' · ' + (other[0].title || '')) : 'Wybierz z ' + other.length} ›</b></button>` : '');
}
/** „Wolisz inny?”: jedna jednostka = od razu, kilka = wybór */
function winPick(W){
  const other = W.info.queue.filter(x => !(x.week === W.u.week && x.day === W.u.day)); if (!other.length) return;
  const go = u => { cur.week = u.week; cur.day = u.day; lastMove = null; render(); window.scrollTo(0, 0); };
  if (other.length === 1) return go(other[0]);
  openSheet(`<h2 id="sheet-t">Który trening dziś?</h2><div class="opts">${other.map((u, i) => `<button type="button" class="opt" data-i="${i}"><b>${esc(window.TL.dayLabel(u.day, u.title))}</b> ${esc(u.title || '')}</button>`).join('')}</div><button type="button" class="btn" data-close>Anuluj</button>`);
  document.querySelectorAll('#sheet [data-i]').forEach(b => b.onclick = () => { closeSheet(); go(other[+b.dataset.i]); });
}
/** bieżąca jednostka z kolejki „w dowolnym terminie” (plan bez daty, lib freeQueue) albo null */
function freeCur(){
  const u = unitList().find(x => x.week === cur.week && x.day === cur.day);
  return u && !u.date && !u.win && !u.done && !u.skip && !u.own && !u.led ? u : null;
}
function todayDraw(){
  $('#main').classList.remove('slim');
  const box = $('#today'); if (!box) return;
  const exs = curExs(); if (!exs.length) return;
  const t = todayInfo(exs.map(ex => ({ order: ex.order, name: swName(ex), prio: ex.prio, sets: ex.skip && !ex.sets ? 0 : ex.sets,
    done: document.querySelectorAll(`.set[data-o="${ex.order}"][data-k="p"]:not([data-st=""])`).length })), curDate(), localDate(), unitList().some(u => u.date === localDate()));
  const d = weekday(curDate()) + ' ' + ddmm(curDate()), W = winCur(), F = freeCur();
  const eye = W ? `<span>Ten tydzień</span><em>${W.info.done} z ${W.info.n}</em>` : F ? 'Dowolny termin'
    : { today: 'Dziś · ' + d, late: 'Zaległy · ' + d, free: 'Dziś wolne · najbliższy: ' + d, plan: 'Zaplanowany · ' + d }[t.when];
  const line = !t.next ? 'Wszystkie serie zrobione. Zostało podsumowanie.'
    : t.done ? `Zrobione <b>${t.done} z ${t.all}</b> ${plural(t.all, 'serii', 'serii', 'serii')} · zostało ok. <b>${t.min} min</b>`
    : `<b>${t.n}</b> ${plural(t.n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} · <b>${t.all}</b> ${plural(t.all, 'seria', 'serie', 'serii')} · ok. <b>${t.min} min</b>`;
  box.classList.toggle('okn', !!W);
  box.innerHTML = `<div class="td-row"><div><div class="td-e">${eye}</div><div class="td-t">${esc(exs[0].title || cur.day)}</div><div class="td-s">${line}${W && !t.done ? ' · ' + (W.past ? 'tydzień minął ' + ddmm(W.info.to) : W.info.days === 1 ? 'ostatni dzień tygodnia' : 'dowolny dzień do nd ' + ddmm(W.info.to)) : ''}</div></div>
      <button type="button" class="btn p" id="td-go">${!t.next ? 'Zakończ' : t.done ? 'Dalej' : 'Zacznij'}</button></div>` +
    (t.done && t.next ? `<div class="td-pb" role="progressbar" aria-label="Zrobione serie" aria-valuemin="0" aria-valuemax="${t.all}" aria-valuenow="${t.done}"><i style="width:${Math.round(100 * t.done / t.all)}%"></i></div>
      <div class="td-n">Następne: <b>${esc(t.next.name)}</b></div>` : '') + (W && !t.done ? winHtml(W) : '');
  box.hidden = false;
  const alt = $('#ok-alt'); if (alt) alt.onclick = () => winPick(W);
  slimDraw(t);
  $('#td-go').onclick = () => {
    if (t.next) { sekOpen(t.next.order); setFold(t.next.order, false); }
    const c = t.next ? document.querySelector(`.card[data-card="${t.next.order}"]`) : document.querySelector('.card.sess'); if (!c) return;
    const g = c.closest('.grp') || c;
    window.scrollTo({ top: g.getBoundingClientRect().top + window.scrollY - 8, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
}

/** punkt 9 v80: od 1. zapisanej serii roboczej do „wszystko zrobione” zamiast karty „dziś”, paska tygodnia i banera jedna linia;
 *  ▾ rozwija pełny widok do końca tej jednostki (WKX, tylko w pamięci strony) */
let WKX = '';
function slimDraw(t){
  const m = $('#main'), box = $('#wkm'); if (!box) return;
  const u = cur.week + '|' + cur.day, on = !!(t.done && t.next) && WKX !== u;
  m.classList.toggle('slim', on);
  if (!on) return;
  const r = todayRow(), lvl = !r ? 'none' : /zmęcz/i.test(r.werdykt || '') ? 'bad' : /uwaga/i.test(r.werdykt || '') ? 'warn' : 'ok';
  const b = blockInfo(PLAN, cur.week);
  box.innerHTML = `<span class="wd">${esc(weekday(curDate()) + ' ' + curDate().slice(8, 10))} · ${esc(cur.day)}</span>` +
    `<span class="mut">${esc([b ? b.block + ' · tydz. ' + b.n : 'tydz. ' + cur.week, 'ok. ' + t.min + ' min'].join(' · '))}</span>` +
    (r ? `<i class="dot lv-${lvl}" role="img" aria-label="Dyspozycja: ${esc(r.werdykt || '')}"></i>` : '') +
    `<button type="button" id="wkm-x" aria-label="Pokaż tydzień i dyspozycję" aria-expanded="false">▾</button>`;
  $('#wkm-x').onclick = () => { WKX = u; m.classList.remove('slim'); };
}

/* ---------- ekran Dyspozycja: ankieta Hoopera, CMJ, prędkość na rozgrzewce → werdykt ---------- */
const RDK = 'rd_' + KEY;
let RD = null;   // dzisiejsze pomiary (szkic w telefonie do czasu „Zapisz”)
const readyRows = () => ((DATA && DATA.readiness) || []).map(x => Object.assign({}, x, { data: dayOf(x.data) }));
const todayRow = () => readyRows().filter(x => x.data === localDate()).pop();
function rdLoad(){
  const t = localDate();
  if (RD && RD.date === t) return RD;
  let d = null; try { d = JSON.parse(localStorage.getItem(RDK) || 'null'); } catch (e) {}
  if (d && d.date === t) return RD = d;
  const r = todayRow(), n = v => isNum(num(v)) ? num(v) : '';
  const ex = String(r && r.cmj_wykluczone || '').split(',').map(Number);
  return RD = r ? { date: t, cmj: [r.cmj1, r.cmj2, r.cmj3].map(n), excl: [1, 2, 3].map(i => ex.includes(i)), hooper: Object.fromEntries(HOOPER.map(q => [q[0], +r[q[0]] || 0])), vbt: n(r.vbt_test), saved: true }
    : { date: t, cmj: ['', '', ''], excl: [false, false, false], hooper: {}, vbt: '', saved: false };
}
const rdKeep = () => { try { localStorage.setItem(RDK, JSON.stringify(RD)); } catch (e) {} };
/** zapisany wpis od razu w danych aplikacji (baner, sufit dnia w bojach, średnie); save = pamięć telefonu */
function applyReady(p, save){
  if (!DATA) return;
  const hq = p.hooper || {};
  const row = { id: 'local|' + p.date, data: p.date, cmj1: (p.cmj || [])[0], cmj2: (p.cmj || [])[1], cmj3: (p.cmj || [])[2], cmj_sr: p.cmjAvg,
    sen: hq.sen, stres: hq.stres, zmeczenie: hq.zmeczenie, bolesnosc: hq.bolesnosc, hooper_suma: hq.suma, vbt_test: p.vbt, werdykt: p.verdict, powody: (p.reasons || []).join('; '),
    cmj_wykluczone: (p.excl || []).map((x, i) => x ? i + 1 : 0).filter(Boolean).join(',') };
  DATA.readiness = (DATA.readiness || []).filter(x => dayOf(x.data) !== p.date).concat([row]);
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
const READY_MARK = { ok: '✓', warn: '!', bad: '✗' };
/** baner dyspozycji dnia na ekranie treningu: kolor + zalecenie, dotknięcie → ekran Dyspozycja */
function readyBanner(){
  const r = todayRow();
  const lvl = !r ? 'none' : /zmęcz/i.test(r.werdykt || '') ? 'bad' : /uwaga/i.test(r.werdykt || '') ? 'warn' : 'ok';
  if (r && readyCount() < READY_MIN) return `<button type="button" class="ready lv-none" id="go-dysp"><b>Zbieram Twoją średnią</b><span>${Math.min(readyCount() + 1, READY_MIN)}/${READY_MIN} pomiarów — ocena ruszy po ${READY_MIN}. Trenuj według planu.</span></button>`;
  return `<button type="button" class="ready lv-${lvl}" id="go-dysp">` + (r ? `<b>${esc(r.werdykt)}</b><span>${READY_ADVICE[lvl]}</span>`
    : '<b>Dyspozycja dnia</b><span>Nie zmierzono dziś. Dotknij: ankieta, skok i prędkość, ok. 3 min.</span>') + '</button>';
}
/** ostatnie zapisane dni (bez dzisiejszego): data, werdykt, ankieta, CMJ, prędkość; pełna historia w Postęp → Dyspozycja */
function readyHistory(){
  const today = localDate(), f = v => isNum(num(v)) ? fmtKg(Math.round(num(v) * 100) / 100) : '';
  const rows = readyRows().filter(x => x.data && x.data !== today && (x.werdykt || x.hooper_suma || x.cmj_sr || x.vbt_test))
    .sort((a, b) => b.data.localeCompare(a.data)).slice(0, 7);
  if (!rows.length) return '';
  return `<section class="card rhist"><div class="cn">Ostatnie pomiary</div>` + rows.map(r => {
    const parts = [f(r.hooper_suma) && 'ankieta ' + f(r.hooper_suma), f(r.cmj_sr) && CMJW() + ' ' + f(r.cmj_sr) + ' cm', f(r.vbt_test) && f(r.vbt_test) + ' m/s'].filter(Boolean).join(' · ');
    return `<div class="kv"><span>${weekday(r.data)} ${ddmm(r.data)}${r.werdykt ? ' · ' + esc(r.werdykt) : ''}</span><b>${esc(parts || '–')}</b></div>`;
  }).join('') + `<p class="sub">Wykresy całej historii: Postęp → Dyspozycja.</p></section>`;
}
const READY_MIN = 5;     // tyle pomiarów, zanim aplikacja oceni dyspozycję (wcześniej: „Zbieram Twoją średnią”)
const readyCount = () => readyRows().filter(x => x.data && x.data !== localDate()).length;
function renderDysp(){
  const rd = rdLoad(); rd.excl = rd.excl || [false, false, false];
  const base = readyBase(readyRows(), rd.date), sp = cmjSpread(rd.cmj, rd.excl);
  const v = verdict(Object.assign({}, rd, { cmj: rd.cmj.map((c, i) => rd.excl[i] ? '' : c) }), base);
  const n = readyCount(), collecting = n < READY_MIN, lvl = collecting && v.lvl !== 'none' ? 'none' : v.lvl;
  const f1 = x => isFinite(x) ? fmtKg(Math.round(x * 10) / 10) : '–', f2 = x => isFinite(x) ? fmtKg(Math.round(x * 100) / 100) : '–';
  // PROSTY: sama ankieta; skok i prędkość zwinięte (rozwinięte, gdy klient już je mierzył albo wpisał dziś)
  const hasJump = readyRows().some(r => isNum(num(r.cmj_sr)) || isNum(num(r.vbt_test))) || rd.cmj.some(c => isNum(num(c))) || isNum(num(rd.vbt));
  const lite = SIMPLE && !hasJump;
  head('Przed treningiem · ok. ' + (lite ? 1 : 3) + ' min', 'Dyspozycja dnia', '');
  // brak historii ≠ dobra dyspozycja: do READY_MIN pomiarów bez oceny, same wyniki
  const title = v.lvl === 'none' ? v.title : collecting ? 'Zbieram Twoją średnią' : v.title;
  const reasons = v.out.length ? `<ul>${v.out.map(o => `<li class="${collecting ? 'lv-n' : 'lv-' + o[0]}">${collecting ? '' : `<i aria-hidden="true">${READY_MARK[o[0]]}</i> `}${esc(collecting ? o[1].replace(/ \((pierwsze[^)]*)\)$/, '') : o[1])}</li>`).join('')}</ul>` : '';
  const verdictCard = `<section class="verdict lv-${lvl}" aria-live="polite"><h2>${title}</h2>
      ${collecting && v.lvl !== 'none' ? `<p class="vcount">${Math.min(n + (rd.saved ? 1 : 0), READY_MIN)}/${READY_MIN} pomiarów · ocena ruszy po ${READY_MIN}.</p>` : ''}
      ${reasons}<p>${collecting && v.lvl !== 'none' ? 'Na razie trenuj według planu. Mierz codziennie tak samo, żeby średnia była wiarygodna.' : lite && v.lvl === 'none' ? 'Odpowiedz na 4 pytania o sen, stres, zmęczenie i mięśnie. Zajmie to minutę.' : v.advice}</p></section>`;
  const sumLine = [isFinite(v.hs) ? 'Ankieta ' + v.hs : '', isFinite(sp.avg) ? CMJW() + ' ' + f1(sp.avg) + ' cm' : '', isNum(num(rd.vbt)) ? f2(num(rd.vbt)) + ' m/s' : ''].filter(Boolean).join(' · ');
  if (rd.saved && !rd.edit) {
    $('#dysp').innerHTML = verdictCard + `<div class="rd-col"><section class="card dsum"><div><div class="lbl">Zapisane dziś</div><b>${esc(sumLine || '–')}</b></div><button type="button" class="btn" id="rd-edit">Edytuj</button></section>
      <p class="sub">To wskazówka do rozmowy z trenerem, nie diagnoza.</p></div><div class="rd-col"><div id="stanbox"></div>` + readyHistory() + '</div>';
    $('#rd-edit').onclick = () => { rd.edit = true; renderDysp(); };
    renderStan();
    return;
  }
  const odd = sp.out.filter(i => !rd.excl[i]);
  $('#dysp').innerHTML = verdictCard + `<div class="rd-col">
    <section class="card"><div class="cn">${lite ? 'Jak się dziś czujesz?' : '1 · Ankieta'}</div><div class="sub">Skala 1–7. Sen: wyżej = lepiej. Pozostałe: wyżej = gorzej.${isFinite(v.hs) ? ' Suma dziś: <b>' + v.hs + '</b>' + (isFinite(base.hooper) && !collecting ? ', średnio ' + Math.round(base.hooper) : '') + '.' : ''}</div>
      ${HOOPER.map(([k, nm, hint, rev]) => `<div class="q"><div class="plbl">${nm} <small>${hint}</small></div><div class="scale s7" data-q="${k}" role="group" aria-label="${nm}">` +
        [1, 2, 3, 4, 5, 6, 7].map(n => { const i = rev ? 8 - n : n; return `<button type="button" class="pv n ${rd.hooper[k] === i ? 'on' : ''}" data-v="${i}" aria-pressed="${rd.hooper[k] === i}">${n}</button>`; }).join('') + '</div></div>').join('')}</section>
    ${lite ? '<details class="roz rd-more"><summary>Skok i prędkość (dla chętnych)</summary>' : ''}
    <section class="card"><div class="cn">2 · ${SIMPLE ? 'Skok w górę' : 'Skok CMJ'}</div><div class="sub">3 skoki, ręce na biodrach, 30 s przerwy. Wpisz cm albo zmierz z filmu slow-mo.</div>
      <div class="jumps">${rd.cmj.map((c, i) => `<div class="jmp ${rd.excl[i] ? 'ex' : ''} ${sp.out.includes(i) ? 'odd' : ''}"><label class="fl">Skok ${i + 1}<input inputmode="decimal" data-j="${i}" value="${esc(fmtKg(c))}" placeholder="cm"></label>
        ${isNum(num(c)) ? `<button type="button" class="btn sm tg" data-ex="${i}" aria-pressed="${!!rd.excl[i]}">${rd.excl[i] ? 'Wykluczony' : 'Wyklucz'}</button>` : ''}</div>`).join('')}</div>
      ${odd.length ? `<p class="hint" role="alert">${odd.map(i => 'Skok ' + (i + 1)).join(', ')} ${odd.length > 1 ? 'odstają' : 'odstaje'} o ponad 8% od mediany (${f1(sp.median)} cm) — dotknij pola i popraw wynik, zmierz go jeszcze raz z filmu albo ${odd.length > 1 ? 'je' : 'go'} wyklucz ze średniej.</p>` : ''}
      <div class="kv"><span>Średnia dziś${rd.excl.some(Boolean) ? ' (bez wykluczonych)' : ''}</span><b>${f1(sp.avg)} cm</b></div><div class="kv"><span>Twoja średnia (5 testów)</span><b>${collecting ? '– (' + n + '/' + READY_MIN + ')' : f1(base.cmj) + ' cm'}</b></div>
      <button type="button" class="btn" id="cmj-vid">Zmierz skok z filmu</button></section>
    <section class="card"><div class="cn">3 · Prędkość na rozgrzewce</div><div class="sub">Zawsze to samo ćwiczenie i ten sam ciężar, 1 powtórzenie, najlepsza próba. Wynik z analizy filmu albo z urządzenia.</div>
      <label class="fl">Prędkość (m/s)<input id="rd-vbt" inputmode="decimal" value="${esc(fmtKg(rd.vbt))}" placeholder="np. 1,05"></label>
      <div class="kv"><span>Twoja średnia (5 pomiarów)</span><b>${collecting ? '–' : f2(base.vbt) + ' m/s'}</b></div></section>
    ${lite ? '</details>' : ''}
    <button type="button" class="btn p" id="rd-save">${rd.saved ? 'Zapisz zmiany' : 'Zapisz dyspozycję'}</button>
    <p class="sub">${rd.saved ? 'Dzisiejsza dyspozycja jest zapisana.' : 'Pomiary zostają w telefonie, dopóki nie dotkniesz „Zapisz”.'} To wskazówka do rozmowy z trenerem, nie diagnoza.</p></div><div class="rd-col"><div id="stanbox"></div>` + readyHistory() + '</div>';
  renderStan();
  const keep = () => { const y = window.scrollY; rd.saved = false; rd.edit = true; rdKeep(); renderDysp(); window.scrollTo(0, y); };
  document.querySelectorAll('#dysp .scale[data-q] button').forEach(b => b.onclick = () => { rd.hooper[b.parentElement.dataset.q] = +b.dataset.v; keep(); });
  document.querySelectorAll('#dysp input[data-j]').forEach(i => i.onchange = () => { const x = num(i.value); rd.cmj[+i.dataset.j] = isNum(x) ? x : ''; if (!isNum(x)) rd.excl[+i.dataset.j] = false; keep(); });
  document.querySelectorAll('#dysp [data-ex]').forEach(b => b.onclick = () => { rd.excl[+b.dataset.ex] = !rd.excl[+b.dataset.ex]; keep(); });
  $('#rd-vbt').onchange = e => { const x = num(e.target.value); rd.vbt = isNum(x) ? x : ''; keep(); };
  $('#cmj-vid').onclick = () => openCMJ(rd, keep);
  $('#rd-save').onclick = () => {
    if (v.lvl === 'none') { toast('Najpierw wypełnij ankietę, wpisz skok albo prędkość.'); return; }
    const p = { date: rd.date, cmj: rd.cmj, cmjAvg: isFinite(sp.avg) ? Math.round(sp.avg * 10) / 10 : '', excl: rd.excl.slice(),
      hooper: isFinite(v.hs) ? Object.assign({}, rd.hooper, { suma: v.hs }) : {}, vbt: rd.vbt, verdict: v.title, reasons: v.out.filter(o => o[0] !== 'ok').map(o => o[1]) };
    applyReady(p, true); rd.saved = true; rd.edit = false; rdKeep();
    send('saveDyspozycja', p).then(() => toast('Zapisano.')).catch(() => toast('Brak sieci – zapiszę, gdy wróci połączenie.'));
    renderDysp(); window.scrollTo(0, 0);
  };
}
/* ---------- stan ciała: ból / napięcie w dowolny dzień (zakładka Stan; kilka miejsc naraz; zapis przez kolejkę jak reszta) ---------- */
let SD = { sel: [], chg: [], e: {}, open: false, hist: false };   // szkic: wybrane miejsca (klucze „Kolano L” / „inne”), chg = z „Zmień”, wpisy {score, ctx, ex, note, place, side}; rozwinięta lista miejsc i historia
const STAN_DAYS = 14;
const stanOpts = () => STAN_PLACES.flatMap(p => ['L', 'P'].map(sd => ({ k: p + ' ' + sd, place: p, side: sd }))).concat([{ k: 'inne', place: '', side: '' }]);
/** podpis miejsca ze stroną, tak jak widzi go klient */
const stanLbl = (place, side) => stanName(place) + (side ? ' ' + side : '');
const ctxTxt = (c, ex) => c === 'w ćwiczeniu' ? 'w ćwiczeniu' + (ex ? ': ' + ex : '') : c;
/** wpisy zapisane od razu w danych aplikacji (lista pod formularzem); save = pamięć telefonu */
function applyStan(list, save){
  if (!DATA) return;
  DATA.stan = stanApply(DATA.stan || [], list, new Date().toISOString());
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
function applyStanDel(e, save){
  if (!DATA) return;
  DATA.stan = stanDrop(DATA.stan || [], e);
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e2) {}
}
/** nazwy ćwiczeń z planu klienta do podpowiedzi pola „Które ćwiczenie?” */
const stanExNames = () => [...new Set((PLAN || []).map(r => String(r.name || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pl'));
function renderStan(){
  const box = $('#stanbox'); if (!box) return;
  const today = localDate(), opts = stanOpts(), list = stanRecent((DATA && DATA.stan) || [], today, STAN_DAYS);
  const ask = stanAsk(list, today).map(a => Object.assign(a, { k: a.place + ' ' + a.side }));
  ask.forEach(a => { if (!opts.some(o => o.k === a.k)) opts.push({ k: a.k, place: a.place, side: a.side }); });   // własne miejsce z ostatnich dni
  SD.sel = SD.sel.filter(k => opts.some(o => o.k === k)); SD.chg = SD.chg.filter(k => SD.sel.includes(k) && ask.some(a => a.k === k));
  const readyOf = () => SD.sel.filter(k => { const e = SD.e[k] || {}; return isNum(e.score) && (k !== 'inne' || String(e.place || '').trim()); });
  const saveTxt = n => n ? 'Zapisz ' + (n === 1 ? '1 miejsce' : n + ' ' + plural(n, 'miejsce', 'miejsca', 'miejsc')) : 'Oceń miejsce, żeby zapisać';
  const ready = readyOf();
  const ent = k => {
    const e = SD.e[k] || (SD.e[k] = { score: null, ctx: '', ex: '', note: '', place: '', side: '' }), o = opts.find(x => x.k === k), lbl = k === 'inne' ? 'Inne' : stanLbl(o.place, o.side), id = k.replace(/\W+/g, '_');
    return `<div class="st-e" data-k="${esc(k)}"><div class="plbl">${esc(lbl)}</div>
      ${k === 'inne' ? `<label class="fl">Miejsce<input class="st-place" maxlength="40" value="${esc(e.place)}" placeholder="np. stopa, kark"></label>
        <div class="st-ch st-side" role="group" aria-label="Strona">${[['L', 'Lewa'], ['P', 'Prawa'], ['', 'Bez strony']].map(([v, t]) => `<button type="button" class="pl ${e.side === v ? 'on' : ''}" data-side="${v}" aria-pressed="${e.side === v}">${t}</button>`).join('')}</div>` : ''}
      <div class="sub">Jak mocno? 0 = nic, 10 = najgorzej</div>
      ${scale('', 0, 10, isNum(e.score) ? e.score : null, painSev, `role="group" aria-label="Ocena: ${esc(lbl)}, 0–10"`)}
      <div class="sub">Kiedy?</div>
      <div class="st-ch st-ctx" role="group" aria-label="Kiedy: ${esc(lbl)}">${STAN_CTX.map(c => `<button type="button" class="pl ${e.ctx === c ? 'on' : ''}" data-ctx="${c}" aria-pressed="${e.ctx === c}">${c}</button>`).join('')}</div>
      ${e.ctx === 'w ćwiczeniu' ? `<label class="fl">Które ćwiczenie?<input class="st-ex" list="st-exl" maxlength="80" value="${esc(e.ex)}" placeholder="np. przysiad"></label>` : ''}
      <label class="fl" for="st-n-${id}">Notatka (opcjonalnie)</label><input class="st-note" id="st-n-${id}" maxlength="300" value="${esc(e.note)}" placeholder="np. kłuje przy zejściu w dół"></div>`;
  };
  const hrow = r => `<div class="kv st-r"><span><b>${weekday(r.day)} ${ddmm(r.day)}</b> · ${esc(stanLbl(r.miejsce, r.strona))} <b class="st-o ${painSev(+r.ocena)}">${esc(String(r.ocena))}/10</b>${r.kontekst ? '<small> · ' + esc(ctxTxt(r.kontekst, r.cwiczenie)) + '</small>' : ''}${r.notatka ? '<small> · ' + esc(r.notatka) + '</small>' : ''}</span>
      <button type="button" class="st-del" data-del="${esc(stanKey(r.day, r.miejsce, r.strona))}" aria-label="Usuń wpis: ${esc(stanLbl(r.miejsce, r.strona))}, ${ddmm(r.day)}">${ik('trash')}</button></div>`;
  const now = list.filter(r => r.day === today), old = list.filter(r => r.day < today);
  // wiersz = miejsce, w nim strony (L / P); ocena otwiera się od razu pod swoim wierszem
  const picked = SD.sel.filter(k => !SD.chg.includes(k)), open = SD.open || picked.length > 0;
  const pick = o => { const on = picked.includes(o.k); return `<button type="button" class="pl ${on ? 'on' : ''}" data-st="${esc(o.k)}" aria-pressed="${on}" aria-label="${o.k === 'inne' ? 'Inne miejsce' : esc(stanLbl(o.place, o.side))}">${o.side || 'Wpisz'}</button>`; };
  const row = (name, os) => `<div class="st-w"><span>${esc(name)}</span>${os.map(pick).join('')}</div>` + os.filter(o => picked.includes(o.k)).map(o => ent(o.k)).join('');
  const askRow = a => { const on = SD.chg.includes(a.k), nm = esc(stanLbl(a.place, a.side));
    return `<div class="st-a" data-ask="${esc(a.k)}"><p><span>${nm} <b class="st-o ${painSev(a.score)}">${a.score}/10</b></span><small>${a.ago === 1 ? 'wczoraj' : a.ago + ' dni temu'}</small></p>
      <div role="group" aria-label="${nm}: jak dziś?"><button type="button" class="pl" data-sa="0">Nie boli</button><button type="button" class="pl" data-sa="=">Tak samo</button><button type="button" class="pl ${on ? 'on' : ''}" data-sa="chg" aria-pressed="${on}">Zmień</button></div></div>` + (on ? ent(a.k) : ''); };
  box.innerHTML = `<section class="card stan"><div class="cn">Ból / napięcie</div>
      <div class="sub">Zapisz ból w dowolny dzień, także bez treningu. Trener zobaczy historię.</div>
      ${ask.length ? `<div class="lbl st-q">Jak dziś?</div>${ask.map(askRow).join('')}` : ''}
      ${picked.length ? '' : `<button type="button" class="btn st-add" id="st-add" aria-expanded="${open}">${open ? 'Zwiń listę' : '+ Dodaj miejsce'}</button>`}
      ${open ? `<div class="st-h" aria-hidden="true"><span>Lewa</span><span>Prawa</span></div>
      ${STAN_PLACES.map(pl => row(stanName(pl), opts.filter(o => o.place === pl))).join('')}${row('Inne miejsce', opts.filter(o => o.k === 'inne'))}` : ''}
      <datalist id="st-exl">${stanExNames().map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      ${SD.sel.length ? `<button type="button" class="btn p" id="st-save" ${ready.length ? '' : 'disabled'}>${saveTxt(ready.length)}</button>` : ''}
      ${now.length ? `<div class="st-list"><div class="lbl">Zapisane dziś</div>${now.map(hrow).join('')}</div>` : ''}
      ${old.length ? `<details class="roz st-old" ${SD.hist ? 'open' : ''}><summary>Ostatnie ${STAN_DAYS} dni · ${old.length} ${plural(old.length, 'wpis', 'wpisy', 'wpisów')}</summary>${old.map(hrow).join('')}</details>` : ''}</section>`;
  const keep = () => { const y = window.scrollY; renderStan(); window.scrollTo(0, y); };
  box.querySelectorAll('[data-st]').forEach(b => b.onclick = () => {
    const k = b.dataset.st, on = picked.includes(k);
    SD.open = true; SD.chg = SD.chg.filter(x => x !== k); SD.sel = SD.sel.filter(x => x !== k).concat(on ? [] : [k]); keep();
  });
  const add = $('#st-add'); if (add) add.onclick = () => { SD.open = !SD.open; keep(); };
  const hist = box.querySelector('.st-old'); if (hist) hist.ontoggle = () => { SD.hist = hist.open; };
  const store = out => {
    applyStan(out, true);
    send('saveStan', out).then(() => toast('Zapisano.')).catch(() => toast('Brak sieci – zapiszę, gdy wróci połączenie.'));
    keep();
  };
  // „Nie boli” / „Tak samo” zapisują od razu (cofnięcie: kosz w „Zapisane dziś”), „Zmień” otwiera ocenę z poprzednimi wartościami
  box.querySelectorAll('[data-ask] [data-sa]').forEach(b => b.onclick = () => {
    const a = ask.find(x => x.k === b.closest('[data-ask]').dataset.ask), m = b.dataset.sa;
    if (m === 'chg') {
      const on = SD.chg.includes(a.k); SD.chg = SD.chg.filter(x => x !== a.k); SD.sel = SD.sel.filter(x => x !== a.k);
      if (!on) { SD.sel.push(a.k); SD.chg.push(a.k); SD.e[a.k] = { score: a.score, ctx: a.ctx, ex: a.ex, note: '', place: '', side: '' }; }
      keep(); return;
    }
    SD.sel = SD.sel.filter(x => x !== a.k); delete SD.e[a.k];
    const same = m === '=';
    store([{ date: today, place: a.place, side: a.side, score: same ? a.score : 0, context: same ? a.ctx : '', exercise: same ? a.ex : '', note: '' }]);
  });
  box.querySelectorAll('.st-e').forEach(el => {
    const e = SD.e[el.dataset.k];
    el.querySelectorAll('.scale .pv').forEach(b => b.onclick = () => { e.score = +b.dataset.v; keep(); });
    el.querySelectorAll('[data-ctx]').forEach(b => b.onclick = () => { e.ctx = e.ctx === b.dataset.ctx ? '' : b.dataset.ctx; keep(); });
    el.querySelectorAll('[data-side]').forEach(b => b.onclick = () => { e.side = b.dataset.side; keep(); });
    const bindIn = (sel, f) => { const i = el.querySelector(sel); if (i) i.oninput = () => {
      e[f] = i.value;
      const sv = $('#st-save'), n = readyOf().length; if (sv) { sv.disabled = !n; sv.textContent = saveTxt(n); }   // bez przerysowania (pole zostaje w edycji)
    }; };
    bindIn('.st-place', 'place'); bindIn('.st-ex', 'ex'); bindIn('.st-note', 'note');
  });
  const sv = $('#st-save');
  if (sv) sv.onclick = () => {
    const ready = readyOf(), out = ready.map(k => { const e = SD.e[k], o = opts.find(x => x.k === k);
      return { date: today, place: k === 'inne' ? String(e.place).replace(/\s+/g, ' ').trim() : o.place, side: k === 'inne' ? e.side : o.side,
        score: e.score, context: e.ctx, exercise: e.ctx === 'w ćwiczeniu' ? String(e.ex || '').trim() : '', note: String(e.note || '').trim() }; });
    ready.forEach(k => delete SD.e[k]);
    SD.sel = SD.sel.filter(k => !ready.includes(k)); SD.open = false;
    store(out);
  };
  // ✕ przy wpisie: 1. dotknięcie = „usuń?”, 2. = usunięcie (też bez sieci, przez kolejkę)
  box.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'usuń?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('arm'); b.innerHTML = ik('trash'); } }, 3000); return; }
    const i = b.dataset.del.indexOf('|'), date = b.dataset.del.slice(0, i), r = list.find(x => stanKey(x.day, x.miejsce, x.strona) === b.dataset.del);
    if (!r) return;
    const e = { date, place: r.miejsce, side: r.strona || '' };
    applyStanDel(e, true);
    send('deleteStan', e).then(() => toast('Usunięto.')).catch(() => toast('Brak sieci – usunę, gdy wróci połączenie.'));
    keep();
  });
}
/* przykładowe kadry: odbicie (oba palce już nad podłożem) i lądowanie (pierwszy kontakt) */
const CMJ_EX = (land) => `<svg viewBox="0 0 150 76" class="cmj-ex" role="img" aria-label="${land ? 'Lądowanie: pierwszy kontakt stopy z podłożem' : 'Odbicie: oba palce już nad podłożem'}">
  <line x1="6" y1="70" x2="144" y2="70" class="g"/>
  <g transform="translate(${land ? 34 : 30},${land ? 0 : -9}) rotate(${land ? 12 : 22} 60 60)"><path class="f" d="M40 18 h14 v34 q0 6 6 7 l30 4 q8 2 8 8 h-62 q-4 0 -4 -6 z"/></g>
  ${land ? '<circle class="m" cx="119" cy="70" r="5"/>' : '<line class="m" x1="112" y1="55" x2="112" y2="69" stroke-dasharray="3 3"/>'}
  </svg>`;
const CMJ_FIG = land => `<figure class="cmj-f">${CMJ_EX(land)}<figcaption>${land ? '<b>Lądowanie</b>: palce dotykają' : '<b>Odbicie</b>: szpara pod palcami'}</figcaption></figure>`;
/** cały nagłówek moov z pliku (zwykle na końcu nagrania z telefonu) → klatkaż */
async function readMoov(file){
  const rd = async (a, b) => new Uint8Array(await file.slice(a, b).arrayBuffer());
  let o = 0; const n = file.size;
  for (let i = 0; i < 64 && o + 8 <= n; i++) {
    const h = await rd(o, Math.min(n, o + 16)), dv = new DataView(h.buffer); let sz = dv.getUint32(0);
    const t = String.fromCharCode(...h.subarray(4, 8));
    if (sz === 1 && h.length >= 16) sz = Number(dv.getBigUint64(8)); else if (sz === 0) sz = n - o;
    if (sz < 8) break;
    if (t === 'moov') return sz < 64e6 ? rd(o, o + sz) : null;
    o += sz;
  }
  return null;
}
/** skok CMJ z filmu: pierwsza klatka w powietrzu i pierwsza klatka kontaktu → czas lotu → h = g·t²/8; film idzie do trenera (Dysk) */
function openCMJ(rd, done){
  let fileFps = NaN, realFps = 240, tk = null, tl = null, url = null, vid = null, file = null, send2 = true, fb = '';
  // skok do zapisu: pierwszy pusty, inaczej najbardziej odstający (pomyłka do poprawienia), inaczej 1.; klient może zmienić
  const sp0 = cmjSpread(rd.cmj, rd.excl || []), far = i => Math.abs(num(rd.cmj[i]) - sp0.median);
  let slot = rd.cmj.findIndex(x => !isNum(num(x))); if (slot < 0) slot = sp0.out.length ? sp0.out.reduce((a, b) => far(b) > far(a) ? b : a) : 0;
  openSheet(`<h2 id="sheet-t">${SIMPLE ? 'Skok z filmu' : 'CMJ z filmu'}</h2>
    <div class="cmj-how"><p><b>Odbicie</b> = pierwsza klatka, na której oba palce są już nad podłożem.</p>
      <p><b>Lądowanie</b> = pierwsza klatka, na której jakakolwiek część stopy dotyka podłoża.</p>
      <p>Ręce na biodrach, w locie i przy lądowaniu nogi proste — ugięte kolana zawyżają wynik.</p></div>
    <div class="cmj-exs">${CMJ_FIG(false)}${CMJ_FIG(true)}</div>
    <p class="sub">Telefon na podłodze 2–3 m z boku, kadr na stopy, slow-motion (120–240 kl./s).</p>
    <label class="btn p">Nagraj film<input type="file" accept="video/*" capture="environment" hidden id="cmj-rec"></label>
    <label class="btn">Wybierz film z telefonu<input type="file" accept="video/*" hidden id="cmj-file"></label>
    <div id="cmj-stage"></div>
    <button type="button" class="btn" data-close>Zamknij</button>`);
  SHEET_ON_CLOSE = () => { if (url) URL.revokeObjectURL(url); };
  const step = () => 1 / (fileFps > 0 ? fileFps : realFps);
  const upd = () => {
    const o = $('#cmj-out'); if (!o) return;
    const tF = tk !== null && tl !== null ? cmjFlight(tk, tl, fileFps, realFps) : NaN, hh = cmjHeight(tF), ok = hh > 0 && hh <= 90;
    const warn = slowNameLowFps(file && file.name, fileFps) && realFps <= 30;
    $('#cmj-warn').innerHTML = warn ? `<p class="hint" role="alert">Plik ma ${fmtKg(fileFps)} kl./s, a nazwa wskazuje slow-motion (eksport DJI Mimo / Androida zwalnia film). Wybierz faktyczny klatkaż nagrania (np. 240), inaczej czas lotu będzie zawyżony kilkukrotnie.</p>` : '';
    o.innerHTML = `<div class="kv"><span>Odbicie</span><b>${tk !== null ? fmtKg(Math.round(tk * 1000) / 1000) + ' s' : '–'}</b></div><div class="kv"><span>Lądowanie</span><b>${tl !== null ? fmtKg(Math.round(tl * 1000) / 1000) + ' s' : '–'}</b></div>
      <div class="metrics"><div class="metric"><span>Czas lotu</span><b id="cmj-t">${tF > 0 ? Math.round(tF * 1000) : '–'}</b><small>ms</small></div><div class="metric"><span>Wysokość</span><b id="cmj-h">${hh > 0 ? fmtKg(Math.round(hh * 10) / 10) : '–'}</b><small>cm</small></div><div class="metric"><span>Skok</span><b>${slot + 1}</b><small>z 3</small></div></div>
      ${hh > 90 ? '<p class="hint">Ponad 90 cm: film jest pewnie zwolniony. Sprawdź klatkaż nagrania powyżej.</p>' : ''}
      <div class="plbl">Zapisz jako</div><div class="seg" id="cmj-slot" role="group" aria-label="Zapisz jako">${[0, 1, 2].map(i => `<button type="button" data-slot="${i}" aria-pressed="${i === slot}">Skok ${i + 1}${isNum(num(rd.cmj[i])) ? ' · ' + fmtKg(num(rd.cmj[i])) : ''}</button>`).join('')}</div>
      ${fb ? `<p class="hint" id="cmj-big">${fb === 'over' ? 'Film ma ' + filmSize(file.size) + ', a limit to 1 GB: do trenera nie pójdzie. Wysokość skoku zapiszesz normalnie.'
        : 'Film ma ' + filmSize(file.size) + ': bez Wi‑Fi wysyłka zużyje tyle internetu w telefonie. Możesz ją wyłączyć albo przyciąć film do samego skoku.'}</p>` : ''}
      <button type="button" class="btn tg" id="cmj-send" aria-pressed="${send2}"${fb === 'over' ? ' disabled' : ''}>Wyślij film trenerowi</button>
      <button type="button" class="btn p" id="cmj-save" ${ok ? '' : 'disabled'}>Zapisz jako skok ${slot + 1}</button>`;
    $('#cmj-send').onclick = () => { send2 = !send2; upd(); };
    document.querySelectorAll('#cmj-slot [data-slot]').forEach(b => b.onclick = () => { slot = +b.dataset.slot; upd(); });
    $('#cmj-save').onclick = () => {
      rd.cmj[slot] = Math.round(hh * 10) / 10; if (rd.excl) rd.excl[slot] = false; closeSheet(); done();
      if (send2) queueCmjVideo(file, rd.date, slot + 1);
    };
  };
  $('#cmj-file').onchange = $('#cmj-rec').onchange = async e => {
    file = e.target.files[0]; if (!file) return;
    if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(file); tk = tl = null; fileFps = NaN;
    fb = filmBig(file.size); send2 = fb !== 'over';                 // ponad 1 GB: film zostaje w telefonie, skok się zapisze
    let det = { fps: NaN, capture: NaN }; try { const m = await readMoov(file); if (m) det = mp4Fps(m); } catch (er) {}
    fileFps = det.fps; realFps = det.capture > 0 ? det.capture : det.fps > 0 ? det.fps : 240;
    const opts = [...new Set(CMJ_FPS.concat(isFinite(det.fps) ? [Math.round(det.fps)] : [], isFinite(det.capture) ? [Math.round(det.capture)] : []))].sort((a, b) => a - b);
    $('#cmj-stage').innerHTML = `<p class="det" role="status">${isFinite(det.fps) || isFinite(det.capture) ? 'Wykryto: <b>' + fmtKg(Math.round(realFps)) + ' kl./s</b>' + (det.capture > 0 && det.fps > 0 && Math.abs(det.capture - det.fps) > 1 ? ' (plik odtwarza ' + fmtKg(Math.round(det.fps)) + ' kl./s)' : '') : 'Nie odczytałem klatkażu z pliku — wybierz go ręcznie.'}</p>
      <label class="fl">Klatkaż nagrania (kl./s)<select id="cmj-fps">${opts.map(f => `<option value="${f}" ${Math.round(realFps) === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
      <div id="cmj-warn"></div>
      <div class="vbox"><video id="cmj-v" muted playsinline preload="auto"></video></div>
      <label class="fl">Przewiń film<input type="range" class="scrub" id="cmj-s" min="0" max="1000" value="0"></label>
      <div class="seg" role="group" aria-label="Klatka po klatce"><button type="button" data-step="-5" aria-label="5 klatek wstecz">${ik('prev2')}</button><button type="button" data-step="-1" aria-label="klatka wstecz">${ik('prev')}</button><button type="button" data-step="1" aria-label="klatka dalej">${ik('next')}</button><button type="button" data-step="5" aria-label="5 klatek dalej">${ik('next2')}</button></div>
      <div class="seg"><button type="button" id="cmj-k">To odbicie</button><button type="button" id="cmj-l">To lądowanie</button></div><div id="cmj-out"></div>`;
    $('#cmj-fps').onchange = ev => { realFps = +ev.target.value; upd(); };
    vid = $('#cmj-v'); vid.src = url;
    vid.addEventListener('loadedmetadata', () => fixDuration(vid).then(() => { vid.currentTime = 0; }));
    vid.addEventListener('error', () => { $('#cmj-out').innerHTML = '<p class="hint">Ta przeglądarka nie odtworzy tego pliku. Nagraj film w formacie MP4 (H.264).</p>'; });
    $('#cmj-s').oninput = ev => { if (isFinite(vid.duration)) vid.currentTime = vid.duration * ev.target.value / 1000; };
    document.querySelectorAll('#sheet [data-step]').forEach(b => b.onclick = () => { vid.currentTime = Math.max(0, Math.min(vid.duration || 0, vid.currentTime + (+b.dataset.step) * step())); });
    $('#cmj-k').onclick = () => { tk = vid.currentTime; upd(); };
    $('#cmj-l').onclick = () => { tl = vid.currentTime; upd(); };
    upd();
  };
}

/* ---------- ekran Postęp: siła i rekordy, objętość, dyspozycja (cała historia z Logu) ---------- */
const kgTxt = v => (Math.round(v * 10) / 10).toLocaleString('pl-PL');
/** wykres liniowy jednej serii: oś czasu proporcjonalna, rekordy akcentem, etykieta ostatniej wartości; band = {mid, pct} */
function chartLine(pts, o){
  const W = 358, H = 190, L0 = 4, R0 = 52, T0 = 16, B0 = 24, unit = o.unit || '', k = Math.pow(10, o.dec === undefined ? 1 : o.dec);
  const kgTxt = v => (Math.round(v * k) / k).toLocaleString('pl-PL');
  const vals = pts.map(p => p.v).concat(o.band ? [o.band.mid * (1 - o.band.pct), o.band.mid * (1 + o.band.pct)] : []);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo || hi * 0.1 || 1) * 0.12; lo -= pad; hi += pad;
  const t = p => Date.parse(p.date + 'T00:00:00Z'), t0 = t(pts[0]), t1 = t(pts[pts.length - 1]);
  const X = p => t1 > t0 ? L0 + (t(p) - t0) / (t1 - t0) * (W - L0 - R0) : (W - R0 + L0) / 2, Y = v => T0 + (hi - v) / (hi - lo) * (H - T0 - B0);
  let g = o.band ? `<rect class="band" x="${L0}" width="${W - L0 - R0}" y="${Y(o.band.mid * (1 + o.band.pct)).toFixed(1)}" height="${(Y(o.band.mid * (1 - o.band.pct)) - Y(o.band.mid * (1 + o.band.pct))).toFixed(1)}"/>` : '';
  for (let i = 0; i < 3; i++) { const v = lo + (hi - lo) * (i + 0.5) / 3; g += `<line class="grid" x1="${L0}" x2="${W - R0}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="axis" x="${L0}" y="${(Y(v) - 4).toFixed(1)}">${kgTxt(v)}</text>`; }
  // początek kolejnego bloku: pionowa kreska z nazwą
  pts.forEach((p, i) => { if (i && p.block && p.block !== pts[i - 1].block) g += `<line class="grid" x1="${X(p).toFixed(1)}" x2="${X(p).toFixed(1)}" y1="${T0}" y2="${H - B0}"/><text class="axis" x="${(X(p) + 3).toFixed(1)}" y="${T0 + 8}">${esc(p.block)}</text>`; });
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(p).toFixed(1) + ',' + Y(p.v).toFixed(1)).join('');
  const last = pts[pts.length - 1], colW = Math.max(24, (W - L0 - R0) / pts.length);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${g}<path class="ln" d="${d}"/>` +
    pts.map(p => `<circle class="pt ${p.pr ? 'pr' : ''}" cx="${X(p).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${p.pr ? 5 : 4}"/>`).join('') +
    `<text class="val" x="${(X(last) + 8).toFixed(1)}" y="${(Y(last.v) + 4).toFixed(1)}">${kgTxt(last.v)}</text>` +
    `<text class="axis" x="${L0}" y="${H - 6}">${ddmm(pts[0].date)}</text>${pts.length > 1 ? `<text class="axis end" x="${W - R0}" y="${H - 6}">${ddmm(last.date)}</text>` : ''}` +
    pts.map(p => `<rect class="hit" x="${(X(p) - colW / 2).toFixed(1)}" y="0" width="${colW.toFixed(1)}" height="${H - B0}" data-tip="${weekday(p.date)} ${ddmm(p.date)} · ${kgTxt(p.v)} ${unit}${p.pr ? ' · rekord' : ''}"/>`).join('') + '</svg>';
}
/** słupki tygodniowe (jedna seria): cienkie, zaokrąglone u góry, przerwa 2 px */
function chartBars(ws, o){
  const W = 358, H = 170, L0 = 4, R0 = 4, T0 = 16, B0 = 24, hi = Math.max(1, ...ws.map(w => w.ton)) * 1.1;
  const bw = (W - L0 - R0) / ws.length, Y = v => T0 + (hi - v) / hi * (H - T0 - B0), base = H - B0;
  let g = '';
  for (let i = 1; i <= 2; i++) { const v = hi * i / 2.2; g += `<line class="grid" x1="${L0}" x2="${W - R0}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="axis" x="${L0}" y="${(Y(v) - 4).toFixed(1)}">${Math.round(v / 100) / 10} t</text>`; }
  const bar = (w, i) => { if (!(w.ton > 0)) return ''; const x = L0 + i * bw + 1, ww = bw - 2, y = Y(w.ton), r = Math.min(4, ww / 2, base - y);
    return `<path class="tbar" d="M${x.toFixed(1)},${base} V${(y + r).toFixed(1)} Q${x.toFixed(1)},${y.toFixed(1)} ${(x + r).toFixed(1)},${y.toFixed(1)} H${(x + ww - r).toFixed(1)} Q${(x + ww).toFixed(1)},${y.toFixed(1)} ${(x + ww).toFixed(1)},${(y + r).toFixed(1)} V${base} Z"/>`; };
  const lab = i => `<text class="axis ${i === ws.length - 1 ? 'end' : i ? 'mid' : ''}" x="${(i === ws.length - 1 ? W - R0 : i ? L0 + (i + 0.5) * bw : L0).toFixed(1)}" y="${H - 6}">${ddmm(ws[i].week)}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">${g}<line class="grid" x1="${L0}" x2="${W - R0}" y1="${base}" y2="${base}"/>` + ws.map(bar).join('') +
    lab(0) + lab(Math.floor(ws.length / 2)) + lab(ws.length - 1) +
    ws.map((w, i) => `<rect class="hit" x="${(L0 + i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${base}" data-tip="tydzień od ${ddmm(w.week)} · ${w.ton.toLocaleString('pl-PL')} kg"/>`).join('') + '</svg>';
}
/** okno „Historia”: słupki najlepszej serii w treningu (powt. / sekundy) dla ćwiczeń bez ciężaru, kolor = światło wysiłku, liczba nad słupkiem */
function chartReps(pts, o){
  const k2 = pts.some(p => p.kg), W = 358, H = k2 ? 148 : 132, T0 = 22, B0 = k2 ? 40 : 24, n = pts.length, bw = W / n, hi = Math.max(...pts.map(p => p.v)), base = H - B0;
  const Y = v => T0 + (1 - v / hi) * (base - T0 - 6), col = { L: 'g', S: 'y', W: 'r' };
  return `<svg class="chart hb" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}"><line class="grid" x1="0" x2="${W}" y1="${base}" y2="${base}"/>` +
    pts.map((p, i) => { const ww = Math.min(44, bw - 12), x = i * bw + (bw - ww) / 2, y = Y(p.v), r = Math.min(4, ww / 2, base - y), cx = (x + ww / 2).toFixed(1);
      return `<path class="hbar ${col[p.q] || ''}" d="M${x.toFixed(1)},${base} V${(y + r).toFixed(1)} Q${x.toFixed(1)},${y.toFixed(1)} ${(x + r).toFixed(1)},${y.toFixed(1)} H${(x + ww - r).toFixed(1)} Q${(x + ww).toFixed(1)},${y.toFixed(1)} ${(x + ww).toFixed(1)},${(y + r).toFixed(1)} V${base} Z"/>` +
        `<text class="axis mid hv" x="${cx}" y="${(y - 6).toFixed(1)}">${kgTxt(p.v)}</text><text class="axis mid" x="${cx}" y="${base + 18}">${p.date ? ddmm(p.date) : esc(p.day)}</text>${p.kg ? `<text class="axis mid" x="${cx}" y="${base + 34}">${kgTxt(p.kg)} kg</text>` : ''}`; }).join('') + '</svg>';
}
const tableOf = (heads, rows) => `<details class="tbl"><summary>Dane w tabeli</summary><table class="reps"><thead><tr>${heads.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>` +
  rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table></details>';
const TIP0 = 'Dotknij wykresu, żeby zobaczyć wartość.';
/** faktyczny dzień jednostki z Sesje.start: {tydzień|jednostka → RRRR-MM-DD} */
function unitDays(){
  const dates = {};
  dSess().forEach(s => { if (/T/.test(String(s.start || ''))) dates[s.tydzien + '|' + s.jednostka] = localDate(new Date(s.start)); });
  return dates;
}
/** Postęp → Tydzień: wykonanie, rekordy, odczucia, pominięte, komentarze trenera; tydzień kalendarzowy z ◀ ▶ */
function weekCards(sets, dates, today){
  const now = mondayOf(today), list = unitList(), sum = m => weekSummary(m, { units: list, plan: PLAN, sets, sessions: dSess(), ready: readyRows(), logs: vLogs(), notes: cnAll(), dates });
  let mon = PWK || now, w = sum(mon), prev = false;
  if (!PWK && PWA && w.empty) { const p = sum(addDays(now, -7)); if (!p.empty) { mon = addDays(now, -7); w = p; prev = true; } }   // pusty bieżący tydzień (np. poniedziałek rano): pokaż poprzedni
  PWS = mon; const t = wkTitle(mon, list);
  const nav = `<section class="wk" aria-label="Tydzień ${t.range}"><div class="wk-h"><button type="button" class="wk-a" data-pw="-1" aria-label="Poprzedni tydzień">${ik('prev')}</button>
      <div class="wk-t"><b>${esc(t.t)}</b><small>${t.range}</small></div>
      <button type="button" class="wk-a" data-pw="1" aria-label="Następny tydzień" ${mon >= now ? 'disabled' : ''}>${ik('next')}</button>
      <button type="button" class="btn sm wk-now" data-pw="0" ${mon === now ? 'aria-pressed="true"' : ''}>Dziś</button></div>${prev ? '<p class="wk-hint">W tym tygodniu jeszcze nic, więc pokazuję poprzedni.</p>' : ''}</section>`;
  const kv = (k, v, sm) => `<div class="kv"><span>${k}${sm ? `<small> · ${sm}</small>` : ''}</span><b>${v}</b></div>`;
  const ulist = w.units.list.map(u => esc(u.day) + (u.done ? ' ✓' : '')).join(' · ');
  if (w.empty) return nav + `<section class="card"><div class="cn">${mon > now ? 'Ten tydzień przed Tobą' : mon === now ? 'W tym tygodniu jeszcze nic' : 'Tydzień bez zapisów'}</div>
    ${w.units.list.length ? `<div class="sub">W planie: ${w.units.list.map(u => esc(u.day) + ' · ' + (u.date ? weekday(u.date) + ' ' + ddmm(u.date) : 'dowolny dzień')).join(', ')}.</div>` : `<div class="sub">Brak ${unitWord('treningów', 'jednostek')} w planie na ten tydzień.</div>`}</section>`;
  const h = Math.floor(w.min / 60), m = Math.round(w.min % 60);
  const diff = w.tonAvg ? Math.round(100 * (w.ton / w.tonAvg - 1)) : null;
  let out = nav + `<section class="card"><div class="cn">Wykonanie</div>
    ${w.units.plan ? kv(unitWord('Treningi z planu', 'Jednostki z planu'), w.units.done + ' z ' + w.units.plan, ulist) : ''}
    ${w.units.own ? kv('Własne treningi', w.units.own) : ''}
    ${w.units.led ? kv('Treningi z trenerem', w.units.led) : ''}
    ${w.units.skip && w.units.skip.length ? kv('Pominięte przez trenera', w.units.skip.map(u => esc(u.day)).join(' · '), 'nie liczą się do wykonania') : ''}
    ${kv('Serie', w.sets.plan ? w.sets.done + ' z ' + w.sets.plan : w.sets.done, w.sets.plan ? 'w planie' : '')}
    ${kv(TONW(), kgTxt(w.ton) + ' kg', diff === null ? '' : (diff >= 0 ? '▲ ' : '▼ ') + Math.abs(diff) + '% wobec śr. 4 tyg.' + (mon === now ? ' (tydzień trwa)' : ''))}
    ${w.min ? kv('Czas', (h ? h + ' h ' : '') + m + ' min') : ''}</section>`;
  if (w.records.length) out += `<section class="card"><div class="cn">Rekordy tygodnia</div>
    ${w.records.map(r => SIMPLE && !r.oly ? kv('<i class="key pr"></i> ' + esc(r.name), setTxt(r), 'najlepsza seria') : kv('<i class="key pr"></i> ' + esc(r.name), kgTxt(r.v) + ' kg', (r.oly ? 'zaliczone' : 'e1RM') + ', +' + kgTxt(r.delta) + ' kg')).join('')}</section>`;
  const rd = [['ok', 'dobra'], ['warn', 'uwaga'], ['bad', 'zmęczenie']].filter(q => w.ready[q[0]]).map(q => w.ready[q[0]] + '× ' + q[1]).join(' · ');
  if (w.rpe.length || w.feel !== null || w.pain || rd) out += `<section class="card"><div class="cn">Jak było</div>
    ${w.rpe.length ? kv('RPE sesji', 'śr. ' + kgTxt(w.rpeAvg), w.rpe.map(kgTxt).join(' · ')) : ''}
    ${w.feel !== null ? kv('Samopoczucie', kgTxt(w.feel) + '/5', 'średnio') : ''}
    ${w.pain ? kv('Ból', w.pain.v ? 'max ' + kgTxt(w.pain.v) + '/10' : 'bez bólu', w.pain.v && w.pain.place ? esc(w.pain.place) : '') : ''}
    ${rd ? kv('Dyspozycja', rd) : ''}</section>`;
  if (w.skips.length || w.fails) out += `<section class="card"><div class="cn">Do zauważenia</div>
    ${w.skips.map(x => kv('Pominięte: ' + esc(x.name), esc(x.unit), x.why ? esc(x.why) : '')).join('')}
    ${w.fails ? kv('Nieudane serie', w.fails, 'bez bojów') : ''}</section>`;
  if (w.notes) out += `<button type="button" class="btn" id="pw-cn">Komentarze trenera z tego tygodnia: ${w.notes}</button>`;
  return out;
}
/* ---------- Postęp → Miesiąc: kalendarz treningów miesiąca (lib monthSummary) ----------
 * Kafle (treningi, czas, tonaż / serie) z porównaniem do poprzedniego miesiąca, siatka Pn–Nd (zrobione = talerz,
 * zaplanowane = obrys, pominięte = przygaszone), dotknięcie dnia = lista jego treningów, passa tygodni z rzędu,
 * ostatnie 6 miesięcy, rekordy miesiąca. Liczą się wszystkie zrobione: z planu, własne, z trenerem i historia z innej aplikacji.
 */
const MON_N = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const MON_D = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
const MON_S = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
const MO_KIND = { plan: 'z planu', own: 'własny', led: 'z trenerem', imp: 'z innej aplikacji' }, MO_KINDS = { plan: 'Z planu', own: 'Własne', led: 'Z trenerem', imp: 'Z innej aplikacji' };
const minTxt = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return h ? h + ' h' + (r ? ' ' + r + ' min' : '') : r + ' min'; };
/** dzień kalendarza (lib dayGrid): Postęp → Miesiąc i ekran „Dziś” */
const dayCell = (x, today, sel) => {
  const dn = +x.date.slice(8), n = x.units.filter(u => u.done).length, led = x.units.some(u => u.done && u.kind === 'led'), imp = x.units.length && x.units.every(u => u.kind === 'imp');
  const lab = weekday(x.date) + ' ' + dn + ' ' + MON_D[+x.date.slice(5, 7) - 1] + ': ' + (x.st === 'done' ? n + ' ' + plural(n, 'trening', 'treningi', 'treningów') : x.st === 'plan' ? 'zaplanowany' : x.st === 'miss' ? 'niezrobiony' : x.st === 'skip' ? 'pominięty przez trenera' : 'bez treningu');
  return `<button type="button" class="mo-d ${x.st} ${led ? 'led' : ''} ${imp ? 'imp' : ''} ${x.date === today ? 'now' : ''} ${x.date === sel ? 'sel' : ''}" data-md="${x.date}" aria-label="${lab}" ${x.units.length ? '' : 'tabindex="-1"'}><span>${dn}</span>${n > 1 ? `<i>${n}</i>` : ''}</button>`;
};
function monthCards(sets, dates, today){
  const now = today.slice(0, 7), mo = PMO || now, M = monthSummary(mo, { units: unitList(), sessions: dSess(), sets, dates, today });
  const mi = +mo.slice(5, 7) - 1, name = MON_N[mi], pn = MON_N[+M.prev.month.slice(5, 7) - 1];
  const nav = `<section class="wk" aria-label="Miesiąc ${name} ${mo.slice(0, 4)}"><div class="wk-h"><button type="button" class="wk-a" data-pm="-1" aria-label="Poprzedni miesiąc" ${M.firstEver && M.first <= M.firstEver ? 'disabled' : ''}>${ik('prev')}</button>
      <div class="wk-t"><b class="mo-n">${name} ${mo.slice(0, 4)}</b><small>${M.n ? M.n + ' ' + plural(M.n, 'trening', 'treningi', 'treningów') : 'bez treningów'}</small></div>
      <button type="button" class="wk-a" data-pm="1" aria-label="Następny miesiąc" ${mo >= now ? 'disabled' : ''}>${ik('next')}</button>
      <button type="button" class="btn sm wk-now" data-pm="0" ${mo === now ? 'aria-pressed="true"' : ''}>Dziś</button></div></section>`;
  const tile = (k, v, sm) => `<div><span>${k}</span><b>${v}</b>${sm ? `<small>${sm}</small>` : ''}</div>`;
  const pms = MON_S[+M.prev.month.slice(5, 7) - 1] + '.', vs = (a, b, f) => !b ? '' : (a > b ? '▲ ' : a < b ? '▼ ' : '= ') + pms + ' ' + f(b);
  const live = mo === now ? ' (miesiąc trwa)' : '';
  const tiles = `<div class="dn-t">${tile('Treningi', M.n, vs(M.n, M.prev.n, String))}
    ${tile('Czas', M.min ? (M.min >= 60 ? Math.floor(M.min / 60) + '<i> h</i> ' + Math.round(M.min % 60) + '<i> min</i>' : M.min + '<i> min</i>') : '–', M.min && M.minN < M.n ? 'bez czasu: ' + (M.n - M.minN) : vs(M.min, M.prev.min, x => minTxt(x)))}
    ${SIMPLE ? tile('Dni', M.active, 'z treningiem') : tile('Tonaż', M.ton >= 1000 ? kgTxt(Math.round(M.ton / 100) / 10) + '<i> t</i>' : kgTxt(M.ton) + '<i> kg</i>', M.prev.ton ? (M.ton >= M.prev.ton ? '▲ ' : '▼ ') + Math.abs(Math.round(100 * (M.ton / M.prev.ton - 1))) + '% wobec ' + pms : '')}</div>`;
  const kinds = ['plan', 'own', 'led', 'imp'].filter(k => M.kinds[k]).map(k => `<span class="mo-k ${k}">${MO_KINDS[k]}: <b>${M.kinds[k]}</b></span>`).join('');
  const cell = x => dayCell(x, today, PMD);
  const sel = PMD && PMD.slice(0, 7) === mo ? M.days.find(x => x.date === PMD) : null;
  const detail = !sel ? `<p class="tip">Dotknij dnia, żeby zobaczyć trening.</p>` : `<div class="mo-sel"><div class="mo-st">${weekday(sel.date)} ${+sel.date.slice(8)} ${MON_D[mi]}</div>
    ${sel.units.length ? sel.units.map((u, i) => `<button type="button" class="mo-u" data-mu="${i}"><span><b>${esc(window.TL.dayLabel(u.day, u.title))}</b> ${esc(window.TL.importDay(u.day) ? '' : u.title || '')}</span>
      <small>${u.done ? '✓ ' + (u.min ? minTxt(u.min) + ' · ' : '') + MO_KIND[u.kind] : u.skip ? ik('skip') + ' pominięty przez trenera: ' + esc(u.skip) : sel.st === 'plan' ? 'zaplanowany' : 'niezrobiony'} ›</small></button>`).join('') : '<div class="sub">Dzień bez treningu.</div>'}</div>`;
  const cal = `<section class="card first"><div class="cn">Kalendarz</div>${tiles}
    <div class="mo-g" role="group" aria-label="Kalendarz: ${name} ${mo.slice(0, 4)}">${WD.map(d => `<span class="mo-h">${d}</span>`).join('')}${'<span></span>'.repeat(M.lead)}${M.days.map(cell).join('')}</div>
    <div class="mo-lg"><span><i class="done"></i>trening</span><span><i class="done led"></i>z trenerem</span><span><i class="plan"></i>zaplanowany</span>${M.miss ? '<span><i class="miss"></i>niezrobiony</span>' : ''}${M.days.some(x => x.st === 'skip') ? '<span><i class="skip"></i>pominięty przez trenera</span>' : ''}</div>
    ${kinds ? `<div class="mo-ks">${kinds}</div>` : ''}${detail}</section>`;
  // passa: tygodnie z rzędu z treningiem
  const wk = [], w0 = mondayOf(today), has = {};
  unitList().forEach(u => { if (u.done && u.date) has[mondayOf(u.date)] = 1; });
  for (let i = 7; i >= 0; i--) { const w = addDays(w0, -7 * i); wk.push({ w, on: !!has[w], now: !i }); }
  const st = M.streak;
  const streak = `<section class="card"><div class="cn">Passa</div><div class="mo-pa"><b>${st.now}</b><span>${plural(st.now, 'tydzień', 'tygodnie', 'tygodni')} z rzędu<br><small>z co najmniej jednym treningiem${st.best > st.now ? ' · najdłuższa: ' + st.best : st.now && st.now === st.best ? ' · Twój rekord' : ''}</small></span></div>
    <div class="mo-wk" role="img" aria-label="Ostatnie 8 tygodni: ${wk.filter(x => x.on).length} z treningiem">${wk.map(x => `<i class="${x.on ? 'on' : ''} ${x.now ? 'now' : ''}" title="od ${ddmm(x.w)}"></i>`).join('')}</div>
    <div class="sub">Ostatnie 8 tygodni, ostatni = ten tydzień${has[w0] ? '' : ': trening w tym tygodniu przedłuży passę'}.</div></section>`;
  const ms = M.months.filter((x, i) => i >= 3 || (M.firstEver && x.month >= M.firstEver.slice(0, 7))), hi = Math.max(1, ...ms.map(x => x.n));
  const months = `<section class="card"><div class="cn">Ostatnie miesiące</div><div class="mo-bars" role="img" aria-label="Treningi w ostatnich miesiącach: ${ms.map(x => MON_S[+x.month.slice(5, 7) - 1] + ' ' + x.n).join(', ')}">
    ${ms.map(x => `<div class="${x.month === mo ? 'on' : ''}"><b>${x.n || ''}</b><i style="height:${Math.round(100 * x.n / hi)}%"></i><span>${MON_S[+x.month.slice(5, 7) - 1]}</span></div>`).join('')}</div></section>`;
  const kv = (k, v, sm) => `<div class="kv"><span>${k}${sm ? `<small> · ${sm}</small>` : ''}</span><b>${v}</b></div>`;
  const recs = M.records.length ? `<section class="card"><div class="cn">Rekordy miesiąca · ${M.records.length}</div>
    ${M.records.map(r => kv('<i class="key pr"></i> ' + esc(r.name), SIMPLE ? setTxt(r) : kgTxt(r.v) + ' kg', SIMPLE ? ddmm(r.date) : (r.oly ? 'zaliczone' : 'e1RM') + ', +' + kgTxt(r.delta) + ' kg')).join('')}</section>` : '';
  const bd = badges({ units: unitList(), sessions: dSess(), sets, today });
  const got = bd.filter(b => b.got).sort((a, b) => b.got.localeCompare(a.got) || b.goal - a.goal), next = bd.filter(b => !b.got);
  const topK = {}; got.forEach(b => { const k = b.cat === 'kg' ? b.id : b.cat; if (!topK[k] || b.goal > topK[k].goal) topK[k] = b; });
  const top = got.filter(b => topK[b.cat === 'kg' ? b.id : b.cat] === b);   // najwyższa zdobyta w kategorii (kg: na ćwiczenie)
  const medal = b => `<div class="bd ${b.got ? 'on' : ''} ${b.cat} ${b.got && b.got.slice(0, 7) === mo ? 'new' : ''}" role="listitem"><i aria-hidden="true">${b.goal}</i><b>${esc(b.name)}</b><small>${esc(b.sub)}</small>
    ${b.got ? `<span>${b.got.slice(0, 7) === mo ? 'nowa · ' : ''}${ddmm(b.got)}.${b.got.slice(2, 4)}</span>` : `<span class="bdp" aria-label="${b.have} z ${b.goal}"><u style="width:${Math.round(100 * Math.min(1, b.have / b.goal))}%"></u></span><span>${b.have} / ${b.goal}</span>`}</div>`;
  const BD_SHOW = 6;
  const badgeCard = !bd.length ? '' : `<section class="card"><div class="cn">Odznaki · ${got.length}</div>
    ${got.length ? `<div class="bdg" role="list">${top.slice(0, BD_SHOW).map(medal).join('')}</div>` : '<div class="sub">Pierwsza odznaka po pierwszym treningu.</div>'}
    ${got.length > Math.min(top.length, BD_SHOW) ? `<details class="bdm"><summary>Wszystkie zdobyte (${got.length})</summary><div class="bdg" role="list">${got.map(medal).join('')}</div></details>` : ''}
    ${next.length ? `<div class="mo-st bdn">Następne</div><div class="bdg" role="list">${next.map(medal).join('')}</div>` : ''}</section>`;
  return nav + cal + streak + badgeCard + months + recs + (live && M.n ? `<p class="sub mo-live">Liczby za ${name}${live}.</p>` : '');
}
function monthBind(today){
  document.querySelectorAll('#postep [data-pm]').forEach(b => b.onclick = () => {
    const d = +b.dataset.pm, now = today.slice(0, 7), base = PMO || now, t = new Date(Date.UTC(+base.slice(0, 4), +base.slice(5, 7) - 1 + d, 1)).toISOString().slice(0, 7);
    PMO = !d || t >= now ? null : t; PMD = null; renderPostep();
  });
  document.querySelectorAll('#postep [data-md]').forEach(b => b.onclick = e => { e.stopPropagation(); PMD = PMD === b.dataset.md ? null : b.dataset.md; renderPostep(); });
  document.querySelectorAll('#postep [data-mu]').forEach(b => b.onclick = () => {
    const mo = PMD.slice(0, 7), M = monthSummary(mo, { units: unitList(), sessions: dSess(), sets: [], dates: unitDays(), today }), x = M.days.find(q => q.date === PMD), u = x && x.units[+b.dataset.mu];
    if (!u) return; HOME = null; cur.week = u.week; cur.day = u.day; lastMove = null; WK = null; TAB = 'trening'; render(); window.scrollTo(0, 0);
  });
}
/** Postęp → Blok: raport po bloku (lib blockReport, jak zakładka Bloki w arkuszu), ◀ ▶ między blokami */
function blockCards(sets, dates, today){
  const all = blockReport({ plan: PLAN, logs: vLogs(), sessions: dSess(), ready: readyRows(), dates,
    notes: (DATA && DATA.blockNotes) || {}, today });
  const list = all.filter(b => b.state !== 'next' && (!b.empty || b.state === 'now' || b.note));
  if (!list.length) return emptyCard('chart', 'Tu będzie raport z bloku', 'Raport pojawi się po pierwszym treningu z planu podzielonego na bloki.', ES_GO);
  let i = list.findIndex(b => b.block === PBL); if (i < 0) { i = list.length - 1; PBL = null; }
  const b = list[i], st = { done: 'zakończony', now: 'w trakcie' }[b.state];
  const kv = (k, v, sm) => `<div class="kv"><span>${k}${sm ? `<small> · ${sm}</small>` : ''}</span><b>${v}</b></div>`;
  const tile = (k, v, sm) => `<div><span>${k}</span><b>${v}</b>${sm ? `<small>${sm}</small>` : ''}</div>`;
  const range = b.from ? ddmm(b.from) + (b.to && b.to !== b.from ? '–' + ddmm(b.to) : '') : '';
  const wks = b.weeks ? (b.weeks[0] === b.weeks[1] ? 'tydz. ' + b.weeks[0] : 'tydz. ' + b.weeks[0] + '–' + b.weeks[1]) : '';
  const nav = `<section class="wk" aria-label="Blok ${esc(b.block)}"><div class="wk-h"><button type="button" class="wk-a" ${i ? `data-pb="${esc(list[i - 1].block)}"` : 'disabled'} aria-label="Poprzedni blok">${ik('prev')}</button>
      <div class="wk-t"><b>Blok ${esc(b.block)} · ${st}</b><small>${[range, wks].filter(Boolean).join(' · ')}</small></div>
      <button type="button" class="wk-a" ${i < list.length - 1 ? `data-pb="${esc(list[i + 1].block)}"` : 'disabled'} aria-label="Następny blok">${ik('next')}</button></div></section>`;
  const t = b.ton >= 1000 ? kgTxt(b.ton / 1000) + '<i> t</i>' : b.ton + '<i> kg</i>';
  const perW = b.state === 'done' && b.nWeeks > 1 && b.ton ? (b.ton / b.nWeeks >= 1000 ? kgTxt(b.ton / b.nWeeks / 1000) + ' t' : Math.round(b.ton / b.nWeeks) + ' kg') + ' / tydz.' : '';
  const h = Math.floor(b.min / 60), m = Math.round(b.min % 60);
  const tiles = `<div class="dn-t">${b.state === 'done' && b.pct !== null
      ? tile('Wykonanie', b.pct + '<i> %</i>', b.units.done + ' z ' + b.units.plan + ' ' + plural(b.units.plan, 'treningu', 'treningów', 'treningów'))
      : tile('Treningi', b.units.done + '<i> z ' + b.units.plan + '</i>', 'blok trwa')}
    ${tile(TONW(), t, perW)}
    ${tile('Czas', b.min ? (h ? h + '<i> h </i>' + (m || '') : m + '<i> min</i>') : '–', b.minN ? b.minN + ' × ok. ' + Math.round(b.min / b.minN) + ' min' : '')}</div>`;
  let out = nav + `<section class="card"><div class="cn">Podsumowanie bloku</div>${tiles}</section>`;
  if (b.lifts.length) {
    const bs = sets.filter(x => x.block === b.block), main = b.lifts.find(x => !x.oly), ser = main ? strengthSeries(bs, main.name, SIMPLE) : [];
    const kgFT = x => { const s = strengthSeries(bs, x.name, true); return s.length > 1 ? setTxt(s[0]) + ' → ' + setTxt(s[s.length - 1]) : s.length ? setTxt(s[0]) : ''; };
    out += `<section class="card"><div class="cn">Siła</div><div class="sub">Ćwiczenia główne: ${SIMPLE ? 'najcięższa seria na' : ''} początek → koniec bloku.</div>
      ${b.lifts.map(x => x.oly ? kv('<i class="key pr"></i> ' + esc(x.name), kgTxt(x.best) + ' kg', 'najcięższe zaliczone')
        : SIMPLE ? kv('<i class="key pr"></i> ' + esc(x.name), kgFT(x))
        : kv('<i class="key pr"></i> ' + esc(x.name), Math.round(x.from) + ' → ' + Math.round(x.to) + ' kg', 'e1RM, ' + (x.pct >= 0 ? '+' : '') + kgTxt(x.pct) + '%')).join('')}
      ${ser.length > 1 ? chartLine(ser, { unit: 'kg', label: (SIMPLE ? 'Najcięższy ciężar w bloku ' : 'e1RM w bloku ') + b.block + ': ' + main.name }) + `<p class="tip" aria-live="polite">${TIP0}</p>` : ''}</section>`;
  }
  const rd = [['ok', 'dobra'], ['warn', 'uwaga'], ['bad', 'zmęczenie']].filter(q => b.ready[q[0]]).map(q => b.ready[q[0]] + '× ' + q[1]).join(' · ');
  if (b.rpe.length || b.feel !== null || b.pain || rd) out += `<section class="card"><div class="cn">Jak było</div>
    ${b.rpe.length ? kv('RPE sesji', 'śr. ' + kgTxt(b.rpeAvg), b.rpe.map(kgTxt).join(' · ')) : ''}
    ${b.feel !== null ? kv('Samopoczucie', kgTxt(b.feel) + '/5', 'średnio') : ''}
    ${b.pain ? kv('Ból', b.pain.v ? 'max ' + kgTxt(b.pain.v) + '/10' : 'bez bólu', b.pain.v ? [b.pain.place ? esc(b.pain.place) : '', b.painN + ' ' + plural(b.painN, 'raz', 'razy', 'razy')].filter(Boolean).join(', ') : '') : ''}
    ${rd ? kv('Dyspozycja', rd) : ''}</section>`;
  if (b.note) out += `<section class="card"><div class="cn">Od trenera</div><p class="bl-note">${esc(b.note)}</p></section>`;
  return out;
}
/* ---------- Postęp → Ciało (punkt 15 przeglądu v80): masa i obwody raz w tygodniu, tylko klienci z Klienci T „cialo” = TAK (cfg.body) ---------- */
const bodyOn = () => !!(DATA && DATA.cfg && DATA.cfg.body);
let CB = { date: '', v: {}, err: '' };   // szkic pomiaru, tylko w pamięci strony
const cmTxt = v => (Math.round(v * 10) / 10).toLocaleString('pl-PL');
function applyCialo(e, save){
  if (!DATA) return;
  DATA.cialo = cialoApply(DATA.cialo || [], e, new Date().toISOString());
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (er) {}
}
function applyCialoDel(date, save){
  if (!DATA) return;
  DATA.cialo = cialoDrop(DATA.cialo || [], date);
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (er) {}
}
function cialoCards(today){
  const list = cialoList(DATA.cialo), date = CB.date || today, cur = list.find(o => o.date === date), last = list.filter(o => o.date < date).pop();
  const val = k => CB.v[k] !== undefined ? CB.v[k] : cur && cur[k] !== null ? String(cur[k]).replace('.', ',') : '';
  const ph = k => { const o = list.filter(x => x[k] !== null && x.date !== date).pop(); return o ? cmTxt(o[k]) : '–'; };
  const form = `<section class="card first cia"><div class="cn">Pomiar</div><div class="sub">Raz w tygodniu, najlepiej rano, przed jedzeniem. Wpisz tylko to, co mierzysz; obwody w najszerszym miejscu.</div>
    <label class="fl cia-d">Dzień<input type="date" id="cb-date" value="${date}" max="${today}"></label>
    <div class="cia-g">${CIALO.map(([k, n, u]) => `<label class="fl">${n} (${u})<input type="text" inputmode="decimal" autocomplete="off" data-cb="${k}" value="${esc(val(k))}" placeholder="${esc(ph(k))}" aria-label="${n} w ${u === 'kg' ? 'kilogramach' : 'centymetrach'}"></label>`).join('')}</div>
    ${CB.err ? `<p class="hint" role="alert">${esc(CB.err)}</p>` : ''}
    <button type="button" class="btn p" id="cb-save">${cur ? 'Zapisz zmiany' : 'Zapisz pomiar'}</button>
    ${cur ? `<p class="sub">Ten dzień ma już pomiar: zapis go zastąpi.</p>` : last ? `<p class="sub">Poprzedni pomiar: ${weekday(last.date)} ${ddmm(last.date)} (szare liczby w polach).</p>` : ''}</section>`;
  if (!list.length) return form + emptyCard('chart', 'Tu będą Twoje pomiary', 'Wykres masy i zmiany obwodów pojawią się po pierwszym zapisie.');
  const mass = list.filter(o => o.masa !== null && o.date >= addDays(today, -7 * 26)).map(o => ({ date: o.date, v: o.masa })), dm = cialoDelta(list, 'masa', today);
  const sgn = d => (d > 0 ? '+' : d < 0 ? '−' : '±') + cmTxt(Math.abs(d));
  const chart = mass.length ? `<section class="card"><div class="cn">Masa ciała</div><div class="sub">Ostatnie pół roku.</div>
      <div class="stat"><span>Ostatnio</span><b>${cmTxt(dm.now)}</b><small>kg · ${ddmm(dm.date)}${dm.since !== dm.date ? ' · ' + sgn(dm.d) + ' kg od ' + ddmm(dm.since) : ''}</small></div>
      ${mass.length > 1 ? chartLine(mass, { unit: 'kg', label: 'Masa ciała, kg' }) + `<p class="tip" aria-live="polite">${TIP0}</p>` : ''}
      ${tableOf(['Data', 'kg'], mass.map(p => [ddmm(p.date) + '.' + p.date.slice(0, 4), cmTxt(p.v)]))}</section>` : '';
  const obw = CIALO.slice(1).map(([k, n]) => [n, cialoDelta(list, k, today)]).filter(x => x[1]);
  const pills = obw.length ? `<section class="card"><div class="cn">Obwody</div><div class="sub">Ostatni pomiar i zmiana w 12 tygodniach.</div>
      <div class="cia-p">${obw.map(([n, x]) => `<span class="cia-o"><b>${n}</b> ${cmTxt(x.now)} cm${x.since !== x.date ? ` <i class="${x.d < 0 ? 'dn' : x.d > 0 ? 'up' : ''}">${sgn(x.d)}</i>` : ''}</span>`).join('')}</div></section>` : '';
  const rows = list.slice(-8).reverse().map(o => `<div class="kv st-r"><span><b>${weekday(o.date)} ${ddmm(o.date)}</b> · ${CIALO.filter(([k]) => o[k] !== null).map(([k, n, u]) => esc(n.split(' ')[0].toLowerCase()) + ' ' + cmTxt(o[k]) + ' ' + u).join(', ')}</span>
      <button type="button" class="st-del" data-cbdel="${o.date}" aria-label="Usuń pomiar z ${ddmm(o.date)}">${ik('trash')}</button></div>`).join('');
  return form + chart + pills + `<section class="card stan"><div class="cn">Ostatnie pomiary</div>${rows}</section>`;
}
function cialoBind(today){
  const d = $('#cb-date');
  d.onchange = () => { CB = { date: d.value && d.value <= today ? d.value : today, v: {}, err: '' }; renderPostep(); };
  document.querySelectorAll('[data-cb]').forEach(i => i.oninput = () => { CB.v[i.dataset.cb] = i.value; if (!CB.date) CB.date = d.value || today;
    if (CB.err) { CB.err = ''; const a = document.querySelector('.cia [role=alert]'); if (a) a.remove(); } });
  $('#cb-save').onclick = () => {
    const date = d.value && d.value <= today ? d.value : today, e = { date }, cur = cialoList(DATA.cialo).find(o => o.date === date);
    let n = 0;
    for (const [k] of CIALO) {
      const raw = CB.v[k] !== undefined ? CB.v[k] : cur && cur[k] !== null ? String(cur[k]) : '', v = cialoVal(k, raw);
      if (typeof v === 'string') { CB.err = v + '.'; renderPostep(); return; }
      e[k] = v === null ? '' : v; if (v !== null) n++;
    }
    if (!n) { CB.err = 'Wpisz co najmniej jeden pomiar.'; renderPostep(); return; }
    applyCialo(e, true); CB = { date: '', v: {}, err: '' };
    send('saveCialo', e).then(() => toast('Zapisano pomiar.')).catch(() => toast('Brak sieci – zapiszę, gdy wróci połączenie.'));
    renderPostep();
  };
  document.querySelectorAll('[data-cbdel]').forEach(b => b.onclick = () => {
    if (!b.classList.contains('arm')) { b.classList.add('arm'); b.textContent = 'usuń?'; setTimeout(() => { if (b.isConnected) { b.classList.remove('arm'); b.innerHTML = ik('trash'); } }, 3000); return; }
    applyCialoDel(b.dataset.cbdel, true);
    send('deleteCialo', b.dataset.cbdel).then(() => toast('Usunięto.')).catch(() => toast('Brak sieci – usunę, gdy wróci połączenie.'));
    renderPostep();
  });
}
/** tryb PROSTY: rekord jako najlepsza seria „kg × powt.” zamiast e1RM (bez żargonu; e1RM z trzech świateł to zgrubny szacunek) */
const setTxt = r => r && r.kg > 0 ? kgTxt(r.kg) + ' kg' + (r.reps > 0 ? ' × ' + (r.rt || r.reps) : '') : kgTxt(r.v) + ' kg';
/** Postęp → Pulpit (tablet w poziomie, ≥ 1024 px): kafle (passa jak ekran „Dziś”, ten tydzień, siła, tonaż / serie) i najważniejsze karty
 *  z innych zakładek na jednym ekranie: Siła, Kalendarz miesiąca, Tonaż, Wykonanie i Rekordy tygodnia (bieżący tydzień i miesiąc) */
function pulpitCards(sets, dates, today, bodyOf){
  const list = unitList();
  if (!sets.length && !list.some(u => u.done)) return bodyOf('tyd');
  const pick = html => { const t = document.createElement('template'); t.innerHTML = html; return [...t.content.querySelectorAll('section.card:not(.es)')].map(x => x.outerHTML); };
  const keep = [PWK, PMO, PWA]; PWK = null; PMO = null; PWA = false;   // Pulpit: zawsze bieżący tydzień i miesiąc
  const sila = pick(bodyOf('sila')), mies = pick(bodyOf('mies')), obj = pick(bodyOf('obj')), tyd = pick(bodyOf('tyd'));
  [PWK, PMO, PWA] = keep;
  const M = monthSummary(today.slice(0, 7), { units: list, sessions: dSess(), sets, dates, today });
  const w = weekSummary(mondayOf(today), { units: list, plan: PLAN, sets, sessions: dSess(), ready: readyRows(), logs: vLogs(), notes: cnAll(), dates });
  const r = records(sets, SIMPLE).find(x => x.name === PEX) || records(sets, SIMPLE)[0];
  const diff = w.tonAvg ? Math.round(100 * (w.ton / w.tonAvg - 1)) : null;
  const tile = (k, v, sm) => `<div><span>${k}</span><b>${v}</b>${sm ? `<small>${sm}</small>` : ''}</div>`;
  const kp = `<div class="pd-k">${tile('Passa', M.streak.now + '<i> ' + plural(M.streak.now, 'tydzień', 'tygodnie', 'tygodni') + '</i>', M.streak.best > M.streak.now ? 'najdłuższa: ' + M.streak.best : 'z rzędu z treningiem')}
    ${tile('Ten tydzień', w.units.plan ? w.units.done + '<i> z ' + w.units.plan + '</i>' : String(w.sets.done), w.units.plan ? 'treningów z planu' : 'serii')}
    ${r ? tile(SIMPLE && !r.oly ? 'Najcięższa seria' : r.oly ? 'Najlepsze zaliczone' : 'Szac. maks.', SIMPLE && !r.oly ? setTxt(r) : kgTxt(r.best) + '<i> kg</i>', esc(r.name)) : ''}
    ${SIMPLE ? tile('Serie w tygodniu', String(w.sets.done), w.sets.plan ? 'z ' + w.sets.plan + ' w planie' : '')
      : tile('Tonaż tygodnia', kgTxt(w.ton) + '<i> kg</i>', diff === null ? '' : (diff >= 0 ? '▲ ' : '▼ ') + Math.abs(diff) + '% wobec śr. 4 tyg.')}</div>`;
  const cls = (h, c) => h ? h.replace('class="card', 'class="card ' + c) : '';
  const cal = mies.find(h => h.includes('mo-g')), rec = tyd.find(h => h.includes('Rekordy tygodnia'));
  return kp + `<div class="pd-g">${cls(sila[0], 'pd2')}${cls(cal, 'pd1')}${cls(obj[0], 'pd2')}${cls(tyd[0], 'pd1')}${cls(rec, 'pd1')}</div>`;
}
function renderPostep(){
  const logs = vLogs(), dates = unitDays();
  const sets = doneSets(logs, PLAN, dates), today = localDate();
  head(NAME ? 'Cała historia · ' + NAME : 'Cała historia', 'Postęp', '');
  const bodyOf = pt => {   // zawartość jednej zakładki (Pulpit składa ją z kilku)
    let body = '';
    if (pt === 'tyd') body = weekCards(sets, dates, today);
    else if (pt === 'mies') body = monthCards(sets, dates, today);
    else if (pt === 'blok') body = blockCards(sets, dates, today);
    else if (pt === 'sila') {
      const recs = records(sets, SIMPLE);
      if (!recs.some(r => r.name === PEX)) PEX = recs.length ? recs[0].name : '';
      const r = recs.find(x => x.name === PEX), ser = r ? strengthSeries(sets, PEX, SIMPLE) : [], kgm = r && (r.oly || SIMPLE);
      body = !recs.length ? emptyCard('chart', 'Tu będzie Twoja siła', 'Wykres pojawi się po pierwszych treningach: ćwiczenia główne z RPE albo zaliczone boje.', ES_GO)
        : `<section class="card first"><label class="fl">Ćwiczenie<select id="p-ex">${recs.map(x => `<option ${x.name === PEX ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
          <div class="stat"><span>${SIMPLE && !r.oly ? 'Najcięższa seria' : r.oly ? 'Najlepsze zaliczone' : 'Najlepsze e1RM'}</span><b>${kgTxt(r.best)}</b><small>kg${SIMPLE && !r.oly && r.reps > 0 ? ' × ' + (r.rt || r.reps) : ''} · ${ddmm(r.date)}</small></div>
          ${chartLine(ser, { unit: 'kg', label: (kgm ? 'Najcięższy ciężar, kg: ' : 'e1RM: ') + PEX })}
          <p class="tip" aria-live="polite">${TIP0}</p>
          <p class="sub">${r.oly ? 'Boje: najcięższy zaliczony ciężar danego dnia.' : SIMPLE ? 'Najcięższa zaliczona seria danego dnia.' : 'e1RM = kg × (1 + (powt. + RIR) / 30), najlepsza seria dnia z wpisanym RPE.'} <i class="key pr"></i> rekord.</p>
          ${tableOf(['Data', SIMPLE ? 'Seria' : r.oly ? 'kg' : 'e1RM kg'], ser.map(p => [ddmm(p.date) + '.' + p.date.slice(0, 4), (SIMPLE ? setTxt(p) : kgTxt(p.v)) + (p.pr ? ' ' + ik('star') : '')]))}</section>
          <section class="card"><div class="cn">Rekordy</div>${recs.map(x => `<div class="kv"><span>${esc(x.name)}<small> · ${SIMPLE ? ddmm(x.date) : x.oly ? 'zaliczone' : 'e1RM'}</small></span><b>${SIMPLE ? setTxt(x) : kgTxt(x.best) + ' kg · ' + ddmm(x.date)}</b></div>`).join('')}</section>`;
    } else if (pt === 'obj') {
      const hp = hardSetsByPart(sets, (DATA && DATA.parts) || {}, today), hpMax = Math.max(1, ...hp.map(x => Math.max(x.now, x.avg)));
      const ws = weeklyTonnage(sets, today, 12), z = zoneReps(sets), zt = ZONES.reduce((s, q) => s + z[q[0]], 0), cal = loadCalendar(
        dSess().map(s => ({ date: dates[s.tydzien + '|' + s.jednostka] || dayOf(s.data), rpe: s.rpe_sesji, min: s.czas_min })), sets, today, 12);
      body = !sets.length ? (SIMPLE ? emptyCard('chart', 'Tu zobaczysz, ile pracy za Tobą', 'Wykres pojawi się po pierwszych zapisanych seriach.', ES_GO) : emptyCard('chart', 'Tu będzie Twoja objętość', 'Objętość pojawi się po pierwszych zapisanych seriach.', ES_GO))
        : `<section class="card first"><div class="cn">${SIMPLE ? 'Podniesione kg w tygodniu' : 'Tonaż tygodniowy'}</div><div class="sub">Ostatnie 12 tygodni, kg × powtórzenia, bez rozgrzewki.</div>
            ${chartBars(ws, { label: (SIMPLE ? 'Podniesione kg w tygodniu' : 'Tonaż tygodniowy') + ', ostatnie 12 tygodni' })}<p class="tip" aria-live="polite">${TIP0}</p>
            ${tableOf(['Tydzień od', SIMPLE ? 'Podniesione kg' : 'Tonaż kg'], ws.map(w => [ddmm(w.week), w.ton.toLocaleString('pl-PL')]))}</section>
          ${zt && !SIMPLE ? `<section class="card"><div class="cn">Strefy intensywności</div><div class="sub">Zaliczone powtórzenia w bojach, ciągach i przysiadach wg % 1RM z planu. Kolory jak talerze.</div>
            <div class="zbar" role="img" aria-label="Udział powtórzeń w strefach">${ZONES.filter(q => z[q[0]]).map(q => `<i class="${q[0]}" style="flex:${z[q[0]]}"></i>`).join('')}</div>
            ${ZONES.map(q => `<div class="kv"><span><i class="zone ${q[0]}"></i> ${q[1]}</span><b>${z[q[0]]} powt. · ${Math.round(100 * z[q[0]] / zt)}%</b></div>`).join('')}</section>` : ''}
          ${hp.length ? `<section class="card"><div class="cn">${SIMPLE ? 'Mocne serie na partię' : 'Serie twarde na partię'}</div><div class="sub">Ten tydzień: ${SIMPLE ? 'serie z oceną Lekko, Średnio albo Ciężko' : 'serie z RPE ≥ 7'}, nieudane i dropy. Kreska = średnia z 4 poprzednich tygodni.</div>
            ${hp.map(x => `<div class="hp"><span>${esc(x.part)}</span><div class="hpb" role="img" aria-label="${esc(x.part)}: ${x.now} serii twardych, średnio ${fmtKg(x.avg)}"><i style="width:${Math.round(100 * x.now / hpMax)}%"></i>${x.avg ? `<u style="left:${Math.round(100 * x.avg / hpMax)}%"></u>` : ''}</div><b>${x.now}</b><small>śr. ${fmtKg(x.avg)}</small></div>`).join('')}</section>` : ''}
          <section class="card"><div class="cn">Kalendarz obciążenia</div><div class="sub">12 tygodni. Obciążenie dnia = ${SIMPLE ? 'jak ciężki był trening' : 'RPE sesji'} × minuty (bez nich: ${SIMPLE ? 'podniesione kg' : 'tonaż'}).</div>
            <div class="cal" role="img" aria-label="Kalendarz obciążenia, 12 tygodni"><div class="cald">${['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map(x => `<span>${x}</span>`).join('')}</div>
              <div class="calg">${cal.map(c => `<i class="h${c.level} ${c.future ? 'fut' : ''} ${c.date === today ? 'now' : ''}" data-tip="${weekday(c.date)} ${ddmm(c.date)} · ${c.load ? 'obciążenie ' + c.load : 'bez treningu'}"></i>`).join('')}</div></div>
            <div class="calk"><span>mniej</span><i class="h1"></i><i class="h2"></i><i class="h3"></i><i class="h4"></i><span>więcej</span></div>
            <p class="tip" aria-live="polite">Dotknij dnia, żeby zobaczyć obciążenie.</p></section>`;
    } else if (pt === 'cialo' && bodyOn()) body = cialoCards(today);
    else {
      const rows = readyRows(), cmj = readySeries(rows, 'cmj_sr'), vb = readySeries(rows, 'vbt_test');
      const one = (ser, title, unit, band, sub, dec) => !ser.length ? '' : `<section class="card"><div class="cn">${title}</div><div class="sub">${sub}</div>
          <div class="stat"><span>Ostatnio</span><b>${ser[ser.length - 1].v.toLocaleString('pl-PL')}</b><small>${unit} · średnia ${(Math.round(mean(ser.map(p => p.v)) * 100) / 100).toLocaleString('pl-PL')}</small></div>
          ${chartLine(ser, { unit, band, label: title, dec })}<p class="tip" aria-live="polite">${TIP0}</p>
          ${tableOf(['Data', unit], ser.map(p => [ddmm(p.date) + '.' + p.date.slice(0, 4), p.v.toLocaleString('pl-PL')]))}</section>`;
      body = !cmj.length && !vb.length ? emptyCard('pulse', 'Tu będzie Twoja dyspozycja', 'Wykresy pojawią się po pierwszych zapisach na ekranie Dyspozycja.', ['data-go="dysp"', 'Przejdź do dyspozycji'])
        : one(cmj, SIMPLE ? 'Skok w górę' : 'Skok CMJ', 'cm', cmj.length ? { mid: mean(cmj.map(p => p.v)), pct: 0.05 } : null, 'Średnia z 3 skoków w dniu. Szary pas: Twoja średnia ±5%.', 1) +
          one(vb, 'Prędkość na rozgrzewce', 'm/s', null, 'To samo ćwiczenie i ciężar, najlepsza próba.', 2);
    }
    return body;
  };
  if (PT === 'pulpit' && !PULPIT_MQ.matches) PT = 'tyd';
  const body = PT === 'pulpit' ? pulpitCards(sets, dates, today, bodyOf) : bodyOf(PT);
  $('#postep').classList.toggle('pd', PT === 'pulpit');
  $('#postep').innerHTML = `<div class="row tabs" role="tablist">${(PULPIT_MQ.matches ? [['pulpit', 'Pulpit']] : []).concat([['tyd', 'Tydzień'], ['mies', 'Miesiąc'], ['blok', 'Blok'], ['sila', 'Siła'], ['obj', SIMPLE ? 'Ile pracy' : 'Objętość'], ['dys', 'Dyspozycja']]).concat(bodyOn() ? [['cialo', 'Ciało']] : []).map(([k, n]) =>
    `<button class="chip ${PT === k ? 'on' : ''}" data-pt="${k}" role="tab" aria-selected="${PT === k}">${n}</button>`).join('')}</div>` + body;
  $('#postep').classList.toggle('p2', PT !== 'pulpit');   // szeroki ekran: dwie kolumny kart (Pulpit ma własną siatkę)
  document.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => { PT = b.dataset.pt; renderPostep(); });
  document.querySelectorAll('#postep [data-go]').forEach(b => b.onclick = () => { TAB = b.dataset.go; WK = null; render(); window.scrollTo(0, 0); });
  const sel = $('#p-ex'); if (sel) sel.onchange = () => { PEX = sel.value; renderPostep(); };
  if (PT === 'cialo' && bodyOn()) cialoBind(today);
  const on = document.querySelector('#postep .tabs .on'), tb = on && on.parentNode;   // wybrana zakładka widoczna, gdy pasek się przewija
  if (tb && (on.offsetLeft + on.offsetWidth > tb.scrollLeft + tb.clientWidth || on.offsetLeft < tb.scrollLeft)) tb.scrollLeft = on.offsetLeft - 16;
  if (tb) { const fade = () => { tb.classList.toggle('fdl', tb.scrollLeft > 2); tb.classList.toggle('fdr', tb.scrollLeft + tb.clientWidth < tb.scrollWidth - 2); }; tb.onscroll = fade; fade(); }   // zanikanie na krawędzi = dalej są zakładki; nie „fl” / „fr”: .fl to etykieta pola (display:grid), pasek przestawiał się w siatkę i zakładki uciekały spod palca (4.12)
  document.querySelectorAll('#postep [data-pb]').forEach(b => b.onclick = () => { PBL = b.dataset.pb; renderPostep(); });
  document.querySelectorAll('#postep [data-pw]').forEach(b => b.onclick = () => {
    const d = +b.dataset.pw, now = mondayOf(localDate()), m = d ? addDays(PWS || PWK || now, 7 * d) : now;
    PWK = m >= now ? null : m; PWA = false; renderPostep();
  });
  if (PT === 'mies' || PT === 'pulpit') monthBind(today);
  const gt = $('#pw-cn'); if (gt) gt.onclick = () => { CNEW = new Set(); TAB = 'trener'; render(); window.scrollTo(0, 0); };
  // wartość pod wykresem po dotknięciu albo najechaniu
  const tip = e => { const t = e.target.closest('[data-tip]'); if (!t) return; const p = t.closest('section, #postep').querySelector('.tip'); if (p) p.textContent = t.dataset.tip; };
  $('#postep').onclick = tip; $('#postep').onmouseover = tip;
}

/* ---------- pasek tygodnia Pn–Nd (Trening i Plan): jednostka w dniu faktycznym (zrobiona) albo z planu / przesunięta ----------
 * Dotknięcie dnia otwiera jednostkę (dwie tego dnia → wybór), przytrzymanie → zmiana dnia; ◀ ▶ i przesunięcie palcem zmieniają tydzień.
 */
let WK = null;          // poniedziałek oglądanego tygodnia; null = tydzień bieżącej jednostki
let WKF = '';           // dzień na środku taśmy dni (liczy się tylko w oglądanym tygodniu)
const WK_MARK = { done: '✓', late: '!', today: '●', plan: '', skip: '⊘' };
const WK_TXT = { done: 'zrobiona', late: 'zaległa', today: 'dziś', plan: 'zaplanowana', skip: 'pominięta przez trenera' };
const WD = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So', 'Nd'];
/** jednostki z datą do paska: zrobiona = dzień z Sesje.start, inaczej data z planu (także przesunięta) */
function unitList(){
  const act = {};
  Object.values(SESS).forEach(x => { const id = String(x.id).split('|'); if (/T/.test(String(x.start || ''))) act[id.slice(-2).join('|')] = localDate(new Date(x.start)); });
  return units(PLAN).map(u => { const done = sessDone(u.week, u.day), win = u.date && u.rows.some(r => r.win) ? mondayOf(u.date) : '';
    return { week: u.week, day: u.day, title: u.title, done, own: !!(u.rows[0] && u.rows[0].own), led: !!(u.rows[0] && u.rows[0].led), skip: (u.rows.find(r => r.uskip) || {}).uskip || '',
      win, date: (done && act[u.week + '|' + u.day]) || (win && !done ? '' : u.date) }; });   // okno tygodnia: niezrobiona bez dnia (pasek „dowolny dzień”)
}
/** dzień bieżącej jednostki; okno tygodnia bez zapisu = dziś, gdy dziś jest w oknie, inaczej poniedziałek okna */
const curDate = () => { const u = unitList().find(x => x.week === cur.week && x.day === cur.day);
  return !u ? localDate() : u.date || (u.win ? (mondayOf(localDate()) === u.win ? localDate() : u.win) : localDate()); };
const inWk = (u, mon) => (u.date && u.date >= mon && u.date <= addDays(mon, 6)) || (!u.date && u.win === mon);
const wkMon = () => WK || mondayOf(curDate() || localDate());
function wkTitle(mon, list){
  const inW = list.filter(u => inWk(u, mon) && !u.own && !u.led), first = inW[0] || (mon === mondayOf(localDate()) ? TL.freeQueue(list)[0] : null);   // plan bez daty: blok następnej z kolejki
  const b = first ? blockInfo(PLAN, first.week) : null, end = addDays(mon, 6);
  const range = mon.slice(5, 7) === end.slice(5, 7) ? mon.slice(8, 10) + '–' + ddmm(end) : ddmm(mon) + '–' + ddmm(end);
  return { t: b ? 'Blok ' + b.block + ' · tydz. bloku ' + b.n : first ? 'Tydz. ' + first.week : 'Bez treningów w planie', range, week: first ? first.week : null };
}
function weekBar(mode){
  const list = unitList(), mon = wkMon(), today = localDate(), days = weekDays(list, mon, today), t = wkTitle(mon, list);
  const offer = lastMove ? (() => { const u = list.find(x => x.week === lastMove.week && x.day === lastMove.day); return u ? `<div class="offer"><span>${esc(u.day)} przesunięta na ${weekday(u.date)} ${ddmm(u.date)}.</span>
      <button class="btn sm" data-shift>Przesuń też kolejne (${lastMove.delta > 0 ? '+' : ''}${lastMove.delta} ${Math.abs(lastMove.delta) === 1 ? 'dzień' : 'dni'})</button>
      <button class="btn sm" data-noshift>Nie</button></div>` : ''; })() : '';
  return `<section class="wk" data-wk="${mode}" aria-label="Tydzień ${t.range}">
    <div class="wk-h"><button type="button" class="wk-a" data-wkd="-1" aria-label="Poprzedni tydzień">${ik('prev')}</button>
      <div class="wk-t"><b>${esc(t.t)}</b><small>${t.range}</small></div>
      <button type="button" class="wk-a" data-wkd="1" aria-label="Następny tydzień">${ik('next')}</button>
      <button type="button" class="btn sm wk-now" data-wkd="0" ${mon === mondayOf(today) ? 'aria-pressed="true"' : ''}>Dziś</button></div>
    <div class="wk-s" role="group" aria-label="Dni · przesuń palcem">${stripWeeks(list.map(u => u.date), today, mon).map(m => weekDays(list, m, today).map((d, i) => {
      const curIn = mode === 't' && d.items.some(it => it.week === cur.week && it.day === cur.day);
      // etykieta zaczyna się od widocznego napisu „Wt 06 T1” (WCAG 2.5.3), potem stan i pełna data
      const lbl = (d.date === today ? 'Dziś' : WD[i]) + ' ' + d.date.slice(8, 10) + ' ' + (d.items.length ? d.items.map(it => window.TL.dayLabel(it.day, it.title) + ' ' + WK_TXT[it.st]).join(', ') : 'wolne') + ', ' + (+d.date.slice(8, 10)) + ' ' + MON_D[+d.date.slice(5, 7) - 1];
      return `<button type="button" class="wk-d ${i ? '' : 'mon'} ${d.date === today ? 'now' : ''} ${d.items.length ? 'has' : 'free'} ${d.items.length && d.items.every(it => it.st === 'done') ? 'dn' : ''} ${curIn ? 'cur' : ''} ${m === mon ? 'in' : ''}" data-date="${d.date}" aria-label="${esc(lbl)}" ${d.items.length ? '' : 'tabindex="-1"'}>
        <span class="wk-wd">${d.date === today ? 'Dziś' : WD[i]}</span> <span class="wk-dd">${d.date.slice(8, 10)}</span>
        ${d.items.map(it => `<span class="wk-u st-${it.st}">${esc(window.TL.dayLabel(it.day, it.title))}<i aria-hidden="true">${WK_MARK[it.st]}</i></span>`).join('')}</button>`; }).join('')).join('')}</div>
    ${wkWin(list, mon, today, mode)}${wkFree(list, mon, today, mode)}
    ${offer}</section>`;   /* bez stałej podpowiedzi „Dotknij dnia…” (kajet, 5.12): jest w Pomocy i w podpowiedzi przy pierwszym użyciu */
}
/** okno tygodnia pod dniami paska: niezrobione jednostki „dowolny dzień” (Plan.okno), następna z kolejki obwiedziona */
function wkWin(list, mon, today, mode){
  const q = list.filter(u => u.win === mon && !u.done && !u.skip).sort(TL.dayCmp); if (!q.length) return '';
  const end = addDays(mon, 6), past = end < today;
  return `<div class="wk-ok"><span>${past ? 'Nie zrobione w tym tygodniu:' : 'Dowolny dzień do niedzieli:'}</span>${q.map((u, i) => {
    const on = mode === 't' && u.week === cur.week && u.day === cur.day;
    return `<button type="button" class="wk-u ${i || past ? '' : 'nx'} ${on ? 'cur' : ''}" data-wu="${u.week}|${esc(u.day)}" aria-label="${esc(window.TL.dayLabel(u.day, u.title) + ' ' + (u.title || '') + (i || past ? '' : ', następny'))}">${esc(window.TL.dayLabel(u.day, u.title))}</button>`; }).join('')}</div>`;
}
/** kolejka „w dowolnym terminie” pod dniami paska (plan bez daty, 3.12): tylko następna jednostka, w bieżącym tygodniu */
function wkFree(list, mon, today, mode){
  const u = TL.freeQueue(list)[0]; if (!u || mon !== mondayOf(today)) return '';
  const on = mode === 't' && u.week === cur.week && u.day === cur.day;
  return `<div class="wk-ok"><span>W dowolnym terminie:</span><button type="button" class="wk-u nx ${on ? 'cur' : ''}" data-wu="${u.week}|${esc(u.day)}" aria-label="${esc(window.TL.dayLabel(u.day, u.title) + ' ' + (u.title || '') + ', następny, w dowolnym terminie')}">${esc(window.TL.dayLabel(u.day, u.title))}</button></div>`;
}
function bindWeekBar(){
  const bar = document.querySelector((TAB === 'plan' ? '#plan' : '#main') + ' .wk'); if (!bar) return;
  const mode = bar.dataset.wk, list = unitList(), at = d => list.filter(u => u.date === d);
  const go = u => {
    if (mode === 'p' || u.week !== cur.week || u.day !== cur.day) { cur.week = u.week; cur.day = u.day; lastMove = null; }
    HOME = null; TAB = 'trening'; render(); window.scrollTo(0, 0);
  };
  const choose = (us, then, title) => {
    openSheet(`<h2 id="sheet-t">${title}</h2><div class="opts">${us.map((u, i) => `<button type="button" class="opt" data-i="${i}"><b>${esc(window.TL.dayLabel(u.day, u.title))}</b> ${esc(u.title || '')}${u.done ? ' · zrobiona ✓' : ''}</button>`).join('')}</div><button type="button" class="btn" data-close>Anuluj</button>`);
    document.querySelectorAll('#sheet [data-i]').forEach(b => b.onclick = () => { closeSheet(); then(us[+b.dataset.i]); });
  };
  bar.querySelectorAll('[data-wkd]').forEach(b => b.onclick = () => {
    const d = +b.dataset.wkd;
    if (!d) { WK = mondayOf(localDate()); if (mode === 't') { const u = pickUnit(unitList().filter(x => inWk(x, WK)), localDate()); if (u) { cur.week = u.week; cur.day = u.day; } } }
    else { const f = WKF && mondayOf(WKF) === wkMon() ? WKF : addDays(wkMon(), 3), c = cellOf(addDays(f, 7 * d));
      if (c) { center(c.dataset.date, true); return; } WK = addDays(wkMon(), 7 * d); }
    WKF = !d ? localDate() : ''; lastMove = null; render();
  });
  bar.querySelectorAll('.wk-d').forEach(c => {
    let t = null, held = false;
    c.onpointerdown = () => { held = false; clearTimeout(t); t = setTimeout(() => {
      held = true; const us = at(c.dataset.date); if (!us.length) return;
      tapVib(20);
      us.length > 1 ? choose(us, openMove, 'Którą przesunąć?') : openMove(us[0]); }, 550); };
    c.onpointerup = c.onpointerleave = c.onpointercancel = () => clearTimeout(t);
    c.oncontextmenu = e => e.preventDefault();
    c.onclick = () => { if (held) { held = false; return; } const us = at(c.dataset.date); if (!us.length) return; us.length > 1 ? choose(us, go, 'Który trening?') : go(us[0]); };
  });
  // taśma dni: środek = WKF; po zatrzymaniu przewijania tydzień dnia na środku staje się oglądanym tygodniem
  const sEl = bar.querySelector('.wk-s'), today = localDate(), mon = wkMon();
  const cellOf = d => sEl.querySelector(`.wk-d[data-date="${d}"]`);
  const center = (d, smooth) => { const c = cellOf(d); if (!c) return;
    const x = c.offsetLeft + c.offsetWidth / 2 - sEl.clientWidth / 2;
    smooth && !calm() ? sEl.scrollTo({ left: x, behavior: 'smooth' }) : (sEl.scrollLeft = x); };
  const cu = list.find(u => u.week === cur.week && u.day === cur.day && u.date);
  center(WKF && mondayOf(WKF) === mon ? WKF : mondayOf(today) === mon ? today : cu && mondayOf(cu.date) === mon ? cu.date : addDays(mon, 3));
  const settle = () => {
    // schowana taśma (tryb skupienia: fx-off = display:none) ma szerokość 0, więc „środek” wypadłby na pierwszy dzień taśmy
    // i pasek wróciłby jako nowy, widoczny element z dawnym tygodniem (nagranie 5.12)
    if (!sEl.isConnected || !sEl.clientWidth) return;
    const mid = sEl.scrollLeft + sEl.clientWidth / 2; let best = null, bd = 1e9;
    sEl.querySelectorAll('.wk-d').forEach(c => { const dd = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (dd < bd) { bd = dd; best = c; } });
    if (!best) return; WKF = best.dataset.date; const m = mondayOf(WKF);
    if (m === wkMon()) return;
    WK = m; lastMove = null;
    if (mode === 'p') renderPlan(); else { bar.outerHTML = weekBar('t'); bindWeekBar(); }
  };
  let st = null; const later = () => { clearTimeout(st); st = setTimeout(settle, 140); };
  sEl.addEventListener('scroll', later, { passive: true });
  if ('onscrollend' in window) sEl.addEventListener('scrollend', () => { clearTimeout(st); settle(); });
  bar.querySelectorAll('[data-wu]').forEach(b => b.onclick = () => { const u = list.find(x => x.week + '|' + x.day === b.dataset.wu); if (u) go(u); });
  const sh = bar.querySelector('[data-shift]'); if (sh) sh.onclick = shiftRest;
  const ns = bar.querySelector('[data-noshift]'); if (ns) ns.onclick = () => { lastMove = null; render(); };
}
/** zmiana dnia jednostki: widoczne przyciski dni (bez ukrytego pola daty, które Android w PWA potrafi zablokować) */
function openMove(u){
  if (!u) return;
  if (sessDone(u.week, u.day)) { toast(unitWord('Ten trening jest zrobiony — jego dnia nie zmienisz.', 'Ta jednostka jest zrobiona — jej dnia nie zmienisz.')); return; }
  const from = mondayOf(u.date), today = localDate(), days = Array.from({ length: 21 }, (_, i) => addDays(addDays(from, -7), i));
  openSheet(`<h2 id="sheet-t">Zmień dzień · ${esc(u.day)}</h2><p class="sub">${esc(u.title || '')} · teraz ${weekday(u.date)} ${ddmm(u.date)}</p>
    <div class="mv-g" role="group" aria-label="Nowy dzień">${WD.map(w => `<span class="lbl">${w}</span>`).join('')}${days.map(d => `<button type="button" class="mv-d ${d === u.date ? 'on' : ''} ${d === today ? 'now' : ''}" data-to="${d}" aria-pressed="${d === u.date}" aria-label="${weekday(d)} ${ddmm(d)}">${d.slice(8, 10)}<small>${monthShort(d)}</small></button>`).join('')}</div>
    <label class="fl">Inny dzień<input type="date" id="mv-in" value="${u.date}"></label>
    <button type="button" class="btn" id="mv-ok">Zapisz ten dzień</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  const pick = d => { closeSheet(); moveUnit(u, d); };
  document.querySelectorAll('#sheet [data-to]').forEach(b => b.onclick = () => pick(b.dataset.to));
  $('#mv-ok').onclick = () => pick($('#mv-in').value);
}

/* ---------- ekran Plan: pasek tygodnia, jednostki tego tygodnia, zmiana dnia ---------- */
function renderPlan(){
  const light = lightWeeks(PLAN), today = localDate(), list = unitList(), mon = wkMon(), t = wkTitle(mon, list);
  head(NAME || 'Plan', 'Plan', t.week !== null && light.has(t.week) ? '<span class="tag">tydzień lżejszy</span>' : '');   // tydzień i blok są w pasku dni (kajet, 5.12)
  const fq = mon === mondayOf(today) ? TL.freeQueue(list).slice(0, 1) : [];   // plan bez daty: tylko następna, w bieżącym tygodniu
  const us = list.filter(u => inWk(u, mon)).concat(fq), byKey = {};
  units(PLAN).forEach(u => { byKey[u.week + '|' + u.day] = u; });
  const state = u => u.done ? 'done' : u.skip ? 'skip' : u.date === today ? 'today' : '';
  let h = weekBar('p');
  if (!us.length) h += `<p class="empty">W tym tygodniu nie ma treningów. ${list.some(u => u.date > addDays(mon, 6)) ? 'Następne ' + ik('next') : ''}</p>`;
  us.forEach(u => {
    const k = u.week + '|' + u.day, exs = byKey[k].rows.slice().sort(byPos);
    const fl = !u.date && u.win, fr = fq.indexOf(u) >= 0;   // okno tygodnia: dowolny dzień do niedzieli; bez daty: dowolny termin
    const cls = fr ? 'okno today' : fl ? 'okno ' + (u === us.find(x => !x.date && x.win && !x.done && !x.skip) && addDays(u.win, 6) >= today ? 'today' : '') : state(u);
    h += `<section class="unit ${cls}" id="u-${u.week}-${esc(u.day)}">
      <div class="uh"><div class="dd">${fr ? '<b>—</b><small>dowolny termin</small>' : fl ? '<b>—</b><small>do nd ' + ddmm(addDays(u.win, 6)) + '</small>' : `<b>${u.date.slice(8, 10)}</b><small>${weekday(u.date)} · ${monthShort(u.date)}</small>`}</div>
        <div class="ut"><strong>${esc(window.TL.dayLabel(u.day, u.title))}</strong> ${esc(u.title)}${u.own ? ' <span class="tag">własny</span>' : u.led ? ' <span class="tag">' + TL.LED_TAG + '</span>' : u.skip && !u.done ? ' <span class="tag">pominięta</span>' : ''}<small>${exs.length} ${plural(exs.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} · ${u.done ? 'zrobiona ✓' : u.skip ? 'trener ją pominął: ' + esc(u.skip) : fr ? 'w dowolnym terminie' : fl ? (addDays(u.win, 6) < today ? 'nie zrobiona w tym tygodniu' : 'dowolny dzień') : u.date === today ? 'dziś' : u.date < today ? 'zaległa' : 'zaplanowana'}</small></div>
        ${calOk(u) && !u.skip ? `<button type="button" class="btn cal" data-cal="${k}" title="Dodaj do kalendarza" aria-label="Dodaj do kalendarza: ${esc(u.day)}">${CAL_ADD_SVG}</button>` : ''}</div>
      <details><summary>Ćwiczenia</summary><ol>${exs.map(ex => `<li><b>${esc(ex.name)}</b><span>${SIMPLE ? rxSimple(ex) : rxPro(ex)}</span></li>`).join('')}</ol></details>
      <div class="uact"><button class="btn${/today/.test(cls) ? ' go' : ''}" data-go="${k}">Przejdź do treningu</button>
        ${u.done ? '<span class="sub">Zrobiona — dnia nie zmienisz.</span>' : u.led && !LIVE ? '<span class="sub">Trening z trenerem.</span>' : u.skip ? '<span class="sub">Pominięta przez trenera.</span>' : fr ? '<span class="sub">Zrób, kiedy Ci pasuje. Następny pojawi się po tym.</span>' : fl ? '<span class="sub">Zrób w dowolny dzień tego tygodnia.</span>' : `<button type="button" class="btn" data-mv="${k}">Zmień dzień</button>`}
</div></section>`;
  });
  if (ownOn()) h += `<button type="button" class="ghost own-new" id="own-new">${LIVE ? '+ nowa jednostka' : '+ własny trening'}</button>`;
  $('#plan').innerHTML = h;
  const on = $('#own-new'); if (on) on.onclick = () => openOwn(null);
  const unitOf = k => list.find(u => u.week + '|' + u.day === k);
  bindWeekBar();
  document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
    const u = unitOf(b.dataset.go); HOME = null; cur.week = u.week; cur.day = u.day; TAB = 'trening'; lastMove = null; render(); window.scrollTo(0, 0);
  });
  document.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => openMove(unitOf(b.dataset.mv)));
  document.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => openCal(unitOf(b.dataset.cal), us.filter(calOk)));
}
/* ---------- „Dodaj do kalendarza” (lib icsFile, gcalUrl): niezrobiona jednostka od dziś; godzina i przypomnienie w kal_<klucz> ---------- */
const CAL_SVG = ik('cal', 'ic');
const CAL_ADD_SVG = ik('caladd', 'ic');
const CAL_ALARM = [[0, 'Bez'], [30, '30 min'], [60, '1 h'], [120, '2 h']];
const calOk = u => !!u && !u.done && u.date >= localDate();
/** wydarzenie jednostki: tytuł, ćwiczenia z planu, notatka trenera, adres aplikacji bez klucza (wpis w kalendarzu może trafić do innych osób) */
function calEvent(u, time, alarm){
  const exs = ((units(PLAN).find(x => x.week === u.week && x.day === u.day) || {}).rows || []).slice().sort(byPos);
  const t = todayInfo(exs.map(ex => ({ order: ex.order, name: ex.name, prio: ex.prio, sets: ex.sets, done: 0 })), u.date, u.date, true);
  const rx = ex => (isEmom(ex) ? 'EMOM ' : '') + ex.sets + '×' + repsTxt(ex.reps) + (ex.kg !== '' ? ' · ' + fmtKg(ex.kg) + (typeof ex.kg === 'number' ? ' kg' : '') : '');
  const note = (exs.find(ex => String(ex.unote || '').trim()) || {}).unote;
  return { uid: ('trening-' + u.week + '-' + u.day).replace(/[^\w-]+/g, '_') + '@' + (location.host || 'sila-z-ruchu'),
    date: u.date, time, alarm, min: t.min, title: 'Trening · ' + (u.title || u.day),
    desc: [weekLabel(u.week) + ' · ' + u.day + ' · ok. ' + Math.max(30, t.min) + ' min', exs.map((ex, i) => (i + 1) + '. ' + ex.name + ' – ' + rx(ex)).join('\n'), note ? 'Od trenera: ' + String(note).trim() : ''].filter(Boolean).join('\n\n'),
    url: location.origin + location.pathname };
}
function openCal(u, week){
  if (!calOk(u)) { toast('Ten trening jest już zrobiony albo minął.'); return; }
  let o = { t: '18:00', a: 60 }; try { o = Object.assign(o, JSON.parse(localStorage.getItem('kal_' + KEY) || '{}')); } catch (e) {}
  const more = (week || []).filter(x => !(x.week === u.week && x.day === u.day)).length ? week : null;
  let all = false;
  const min = Math.max(30, calEvent(u, o.t, 0).min);
  openSheet(`<h2 id="sheet-t">Dodaj do kalendarza</h2><p class="sub" id="kal-sub"></p>
    ${more ? `<div class="seg" role="group" aria-label="Co dodać"><button type="button" data-kall="0" aria-pressed="true">Ten trening</button><button type="button" data-kall="1" aria-pressed="false">Cały tydzień (${week.length})</button></div>` : ''}
    <label class="fl">Godzina<input type="time" id="kal-t" value="${esc(o.t)}"></label>
    <div class="kal-l">Przypomnienie</div>
    <div class="seg" role="group" aria-label="Przypomnienie">${CAL_ALARM.map(([m, l]) => `<button type="button" data-kal="${m}" aria-pressed="${m === o.a}">${l}</button>`).join('')}</div>
    <div class="kal-b"><button type="button" class="btn p" id="kal-g">Kalendarz Google</button>
    <button type="button" class="btn" id="kal-i">iPhone / Outlook · plik .ics</button></div>
    <p class="sub kal-n" id="kal-n"></p>
    <button type="button" class="btn" data-close>Zamknij</button>`);
  const keep = () => { try { localStorage.setItem('kal_' + KEY, JSON.stringify(o)); } catch (e) {} };
  const draw = () => {
    $('#kal-sub').textContent = all ? week.length + ' ' + plural(week.length, 'trening', 'treningi', 'treningów') + ': ' + week.map(x => weekday(x.date) + ' ' + ddmm(x.date)).join(', ') + ' · o tej samej godzinie'
      : u.day + ' · ' + (u.title || '') + ' · ' + weekday(u.date) + ' ' + ddmm(u.date) + ' · ok. ' + min + ' min';
    document.querySelectorAll('#sheet [data-kall]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.kall === '1') === all)));
    $('#kal-g').disabled = all;
    $('#kal-n').textContent = (all ? 'Kalendarz Google dodaje po jednym treningu; cały tydzień naraz doda plik .ics. ' : 'Google: przypomnienie jak w ustawieniach Twojego kalendarza. ') +
      'Zmienisz dzień w aplikacji? Dodaj trening jeszcze raz: kalendarz z pliku podmieni wpis, w Google usuń stary.';
  };
  draw();
  $('#kal-t').onchange = e => { if (/^\d\d:\d\d$/.test(e.target.value)) { o.t = e.target.value; keep(); } };
  document.querySelectorAll('#sheet [data-kal]').forEach(b => b.onclick = () => { o.a = +b.dataset.kal; keep(); document.querySelectorAll('#sheet [data-kal]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  document.querySelectorAll('#sheet [data-kall]').forEach(b => b.onclick = () => { all = b.dataset.kall === '1'; draw(); });
  $('#kal-g').onclick = () => { window.open(gcalUrl(calEvent(u, o.t, 0)), '_blank', 'noopener'); closeSheet(); };
  $('#kal-i').onclick = () => {
    const evs = (all ? week : [u]).map(x => calEvent(x, o.t, o.a)), ics = icsFile(evs, new Date());
    const a = document.createElement('a'), ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // iPhone: bez „download” Safari od razu pokazuje „Dodaj do kalendarza”; gdzie indziej plik do pobrania i otwarcia
    if (ios) a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics);
    else { a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' })); a.download = (all ? 'treningi-' + u.date : 'trening-' + u.date) + '.ics'; setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    document.body.appendChild(a); a.click(); a.remove();
    closeSheet(); toast(ios ? 'Dotknij „Dodaj”, żeby zapisać w kalendarzu.' : 'Plik kalendarza pobrany: otwórz go, żeby dodać trening.');
  };
}
/** klient przesuwa niezrobioną jednostkę; potem propozycja przesunięcia kolejnych o tyle samo dni; zawsze komunikat o wyniku */
function moveUnit(u, date){
  if (!u || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast('Wybierz dzień.'); return; }
  if (sessDone(u.week, u.day)) { toast(unitWord('Ten trening jest zrobiony — jego dnia nie zmienisz.', 'Ta jednostka jest zrobiona — jej dnia nie zmienisz.')); return; }
  if (date === u.date) { toast('To ten sam dzień.'); return; }
  const move = { week: u.week, day: u.day, date };
  lastMove = { week: u.week, day: u.day, from: u.date, delta: dayDiff(u.date, date) };
  applyMoves([move], true);
  WK = mondayOf(date);
  send('przesunJednostke', [move]).then(r => {
    const sk = r && r.skipped || [];
    toast(sk.length ? 'Nie przesunięto: ' + sk.map(x => x.why).join(', ') + '.' : u.day + ': nowy dzień ' + weekday(date) + ' ' + ddmm(date) + ' ✓');
  }).catch(e => toast(isNet(e) ? 'Brak sieci — zmiana zapisze się, gdy wróci połączenie.' : 'Nie udało się zapisać zmiany: ' + e.message));
  render();
}
function shiftRest(){
  if (!lastMove) return;
  const m = lastMove, moves = units(PLAN)
    .filter(u => !(u.week === m.week && u.day === m.day) && u.date > m.from && !sessDone(u.week, u.day))
    .map(u => ({ week: u.week, day: u.day, date: addDays(u.date, m.delta) }));
  lastMove = null;
  if (moves.length) { applyMoves(moves, true); send('przesunJednostke', moves).catch(() => {}); }
  toast(moves.length ? 'Przesunięto ' + moves.length + ' ' + unitWord(plural(moves.length, 'trening', 'treningi', 'treningów'), plural(moves.length, 'jednostkę', 'jednostki', 'jednostek')) + '.' : unitWord('Brak kolejnych treningów.', 'Brak kolejnych jednostek.'));
  render();
}

/* ---------- zamiana ćwiczenia: zapis w telefonie (sw_<klucz>) i w Logu (kolumna „zamiana”) ---------- */
const SWK = 'sw_' + KEY;
function swGet(){ try { return JSON.parse(localStorage.getItem(SWK) || '{}'); } catch (e) { return {}; } }
const swKey = ex => cur.week + '|' + cur.day + '|' + ex.order;
/** ćwiczenie z naniesioną zamianą: telefon (także „cofnięta” = null) ma pierwszeństwo przed wpisami z Logu */
function withSwap(ex){
  const m = swGet(), k = swKey(ex);
  let s = k in m ? m[k] : null;
  if (!(k in m)) { const l = Object.values(exLogs(ex)).find(x => x.zamiana && !isEasySwap(x.zamiana)); s = l ? parseSwap(l.zamiana) : null; }
  return s && s.to ? Object.assign({}, ex, { name: s.to, swap: s }) : ex;
}
/* ---------- łatwiejsza wersja (30.11): „⇣ Łatwiej: B” od następnej niezapisanej serii; zapisane serie zostają jako A (ez_<klucz>, Log „A → B | łatwiej”) ---------- */
const EZK = 'ez_' + KEY;
function ezGet(){ try { return JSON.parse(localStorage.getItem(EZK) || '{}'); } catch (e) { return {}; } }
/** {to, from} albo null: telefon (także cofnięta = null) ma pierwszeństwo przed Logiem */
function easyOf(ex){ const m = ezGet(), k = swKey(ex); return k in m ? m[k] : easyFromLogs(exLogs(ex)); }
function setEasy(ex, e){ const m = ezGet(); m[swKey(ex)] = e; try { localStorage.setItem(EZK, JSON.stringify(m)); } catch (err) {} }
/** łatwiejsza wersja z planu (kolumna latwiej) albo bazy; nie przy zamianie całego ćwiczenia, boju, pominięciu ani własnym treningu */
const easyName = ex => !ex.swap && !ex.own && !isOly(ex) && String(ex.easy || '').trim() && String(ex.easy).trim().toLowerCase() !== String(ex.name).trim().toLowerCase() ? String(ex.easy).trim() : '';
/** pierwsza robocza / dodatkowa seria bez zapisu (od niej zaczyna się łatwiejsza wersja) */
function easyStart(ex){ const L0 = exLogs(ex); let n = 1; while (L0[n] && L0[n].wykonane === 'TAK') n++; return n; }
function easyLine(ex){
  const to = easyName(ex), e = easyOf(ex); if (!to && !e) return '';
  if (e) return `<div class="easy on" data-ez="${ex.order}"><span><b>${ik('easier')} ${esc(e.to)}</b><small>od serii ${e.from} · łatwiejsza wersja</small></span><button type="button" class="btn sm" data-ezu="${ex.order}">${ik('undo')} Wróć</button></div>`;
  return `<div class="easy" data-ez="${ex.order}"><button type="button" class="ghost ezb" data-eza="${ex.order}"><i aria-hidden="true">${ik('easier')}</i><span>Za trudno? <b>${esc(to)}</b></span></button></div>`;
}
/** włącza / cofa łatwiejszą wersję: niezapisane serie od „from” dostają nową nazwę; zapisane nie zmieniają się (cofnięcie zapisuje je jeszcze raz bez zamiany) */
function easySet0(ex, on){
  const e = on ? { to: easyName(ex), from: easyStart(ex) } : null, old = easyOf(ex);
  setEasy(ex, e);
  if (!on && old) { const L0 = exLogs(ex), s0 = curExs()[0] || {};
    Object.keys(L0).forEach(set => { const l = L0[set]; if (!l || l.deleted || !isEasySwap(l.zamiana)) return;
      const row = document.querySelector(`.set[data-o="${ex.order}"][data-s="${set}"]`); if (!row) return;
      const p = Object.assign(payloadOf(row, ex, s0), { name: ex.name, swap: '' }); putLocal(ex, p); send('logSet', p).catch(() => {}); }); }
  toast(on ? 'Od serii ' + e.from + ': ' + e.to + '. Zrobione serie zostają jako ' + ex.name + '.' : 'Wracasz do: ' + ex.name + '.');
  renderTrening();
}
/** nazwa ćwiczenia z dzisiejszą zamianą (pasek „Następne”, zakładka pary) */
const swName = ex => ex ? withSwap(ex).name || '' : '';
/** „Zamień” w treningu bez planu (P, tryb „Prowadź”): nowa nazwa ćwiczenia w Planie i w zapisanych seriach (editUnit), dawna zamiana z telefonu znika */
function swRename(ex, to){
  const err = t => { const e = $('#sw-err'); if (e) { e.textContent = t; e.hidden = false; } };
  if (navigator.onLine === false) return err('Bez sieci ćwiczenia nie zmienisz. Serie zapisują się dalej.');
  const b = $('#sw-ok'); b.disabled = true; b.textContent = 'Zapisuję…';
  const old = withSwap(ex).swap;
  call('editUnit', { week: cur.week, day: cur.day, names: [{ order: ex.order, name: to }], next: false }).then(r => {
    to = ((r.rows || []).find(x => x.order === ex.order) || {}).name || to;   // alias → nazwa z bazy
    if (old) { setSwap(ex, null); resaveSwap(ex, to, null); }   // serie zapisane z zamianą: nazwa z nowego ćwiczenia, bez „zamiana”
    ordApply(r); closeSheet(); renderTrening(); toast('Zmieniono na: ' + to + '.');
  }).catch(e => { b.disabled = false; b.textContent = 'Zmień'; err(e.message); });
}
function setSwap(ex, s){
  const m = swGet(); m[swKey(ex)] = s;
  try { localStorage.setItem(SWK, JSON.stringify(m)); } catch (e) {}
}
/**
 * po zamianie (albo jej cofnięciu) zapisane już serie ćwiczenia idą do Logu jeszcze raz: nazwa wykonanego ćwiczenia i pole „zamiana”
 * (id serii bez zmian, upsert). Bez tego serie sprzed zamiany zostawały pod starą nazwą bez śladu zamiany (22.11.2026).
 * name = nazwa po zmianie, s = zamiana {from, to, why} albo null (cofnięta).
 */
function resaveSwap(ex, name, s){
  const L0 = exLogs(ex), s0 = curExs()[0] || {}, v = x => x === undefined || x === null ? '' : x;
  Object.keys(L0).forEach(set => {
    const l = L0[set]; if (!l || l.deleted) return;
    const p = { week: cur.week, day: cur.day, date: s0.date, order: ex.order, name, set: /^\d+$/.test(set) ? +set : set,
      kg: v(l.kg), reps: v(l.powt), rpe: v(l.rpe), vbt: v(l.vbt_ms), vbtPeak: v(l.vbt_peak), height: v(l.wysokosc_cm), path: l.sciezka || '',
      done: l.wykonane === 'TAK', video: l.film_link || '', typ: l.typ || '', ocena: l.ocena || '', swap: swapText(s), note: l.uwagi || '', ...(l.uklad ? { layout: l.uklad } : {}) };
    putLocal(ex, p);
    send('logSet', p).catch(() => {});
  });
}
function openSwap(ex){
  const opts = swapOptions(ex), free = SWAP === 'DOWOLNA';
  const ren = LIVE && !!ex.led;   // trening bez planu (P) w „Prowadź”: „Zamień” zmienia ćwiczenie w jednostce na stałe (30.11.2026), bez śladu zamiany i powodu
  let to = '', why = ren ? '-' : '';
  openSheet(`<h2 id="sheet-t">${ren ? 'Zmień ćwiczenie' : 'Zamień ćwiczenie'}</h2><p class="sub">${ren ? 'Teraz: ' + esc(ex.name) + ' · trening bez planu, więc zmieniam je w tej jednostce' : 'Zamiast: ' + esc(ex.name)}</p>
    ${opts.length ? `<div class="lbl">${swapAuto(ex) ? 'Podobne ćwiczenia' : 'Zamienniki od trenera'}</div><div class="opts" role="group" aria-label="Zamiennik">${opts.map(o => `<button type="button" class="opt" data-to="${esc(o)}">${esc(o)}</button>`).join('')}</div>`
      : free ? '' : '<p class="hint">Trener nie podał zamienników tego ćwiczenia. Napisz do trenera albo zrób je jak w planie.</p>'}
    ${free ? `<label class="fl">${opts.length ? 'Albo szukaj w bazie' : 'Szukaj ćwiczenia'}<input id="sw-q" placeholder="np. wiosłowanie, przysiad" autocomplete="off"></label><div id="sw-res" class="ow-res"></div>` : ''}
    ${ren ? '' : `<div class="fl">Powód</div>
    <div class="opts why" role="group" aria-label="Powód">${SWAP_WHY.map(w => `<button type="button" class="opt" data-why="${w}">${w}</button>`).join('')}</div>`}
    <p class="hint" id="sw-err" role="alert" hidden></p>
    <p class="hint" id="sw-hint" hidden>Ból: na końcu treningu zaznacz miejsce i oceń ból 0–10 w podsumowaniu.</p>
    <p class="sub" id="sw-sel" aria-live="polite"></p>
    ${edOn(ex) && !ren ? lenSeg('Na stałe = to ćwiczenie także w kolejnych tygodniach tego treningu (' + esc(cur.day) + '), do końca obecnego planu.') : ''}
    <button type="button" class="btn p" id="sw-ok" disabled>${ren ? 'Zmień' : 'Zamień'}</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  const upd = () => {
    document.querySelectorAll('#sheet [data-to]').forEach(b => b.setAttribute('aria-pressed', b.dataset.to === to));
    document.querySelectorAll('#sheet [data-why]').forEach(b => b.setAttribute('aria-pressed', b.dataset.why === why));
    $('#sw-hint').hidden = why !== 'Ból';
    $('#sw-sel').textContent = to ? 'Wybrane: ' + to : '';
    $('#sw-ok').disabled = !to || !why;
  };
  const bindTo = () => document.querySelectorAll('#sheet [data-to]').forEach(b => b.onclick = () => { to = b.dataset.to; upd(); });
  // DOWOLNA: cała baza Ćwiczenia (lista z getExNames) + własna nazwa
  const res = q => {
    const box = $('#sw-res'); if (!box) return;
    if (PK.reg) box.innerHTML = pkList(PK, q);
    else {
      const r = exSearch([], EXN.list, q, 8), exact = exExact(r, q);
      box.innerHTML = (q.trim() ? '' : pkTiles(PK)) + r.map(x => `<button type="button" class="opt" data-to="${esc(x.name)}">${exOptIn(x)}</button>`).join('') +
        (q.trim() && !exact ? `<button type="button" class="opt ow-new" data-to="${esc(q.trim().replace(/\s+/g, ' ').slice(0, 80))}">+ Własna nazwa: „${esc(q.trim().slice(0, 80))}”</button>` : '');
    }
    bindTo(); upd(); pkBind(PK, box, () => res($('#sw-q').value));
  };
  const q = $('#sw-q');
  PK = pkNew({ attr: 'to' });
  if (q) { q.oninput = () => res(q.value); res(''); exnLoad(() => { const qq = $('#sw-q'); if (qq) res(qq.value); }); }
  bindTo();
  document.querySelectorAll('#sheet [data-why]').forEach(b => b.onclick = () => { why = b.dataset.why; upd(); });
  const len = bindLen();
  $('#sw-ok').onclick = () => {
    if (ren) return swRename(ex, to);
    const forever = len(), row = ownExOk(ex) && PLAN.find(x => x.week === cur.week && x.day === cur.day && x.order === ex.order);
    setSwap(ex, { from: ex.name, to, why, ...(row ? { was: ownExVal(row) } : {}) }); resaveSwap(ex, to, { from: ex.name, to, why }); closeSheet();
    const n = forever ? edSend(Object.assign({ op: 'swap', week: cur.week, day: cur.day, order: ex.order, to, forever: true }, edDx(to))) : 0;
    if (!row) toast('Zamieniono na: ' + to + '.' + (forever ? (n ? ' Także w kolejnych tygodniach: ' + n + '.' : ' W kolejnych tygodniach tego ćwiczenia nie ma.') : ' Serie zapiszą się pod nową nazwą.'));
    renderTrening();
    if (row) openTPlan(ex.order, true);   // bez dymka (zasłaniałby „Zapisz”); własny trening: liczby były dobrane do starego ćwiczenia (30.12.2026: kompleks EMOM 20×(1+1) po zamianie na wyciskanie)
  };
  upd();
}

/* ---------- zmiany w jednostce trenera dla osób z flagą „edycja”: dodaj / usuń / zamień, tylko ten trening albo na stałe ---------- */
/** czy ćwiczenie można zmieniać: flaga klienta, jednostka trenera, jeszcze niezakończona */
const edOn = ex => EDIT && !ex.own && !((ex.led || ex.uskip) && !LIVE) && !sessDone(cur.week, cur.day);
const edDone = () => { const d = {}; Object.keys(SESS).forEach(k => { d[String(k).split('|').slice(-2).join('|')] = 1; }); return d; };
/** nanosi zmianę na dane w telefonie (lib planEdit); save = zapis w pamięci telefonu. Zwraca wynik planEdit. */
function applyEdit(p, save){
  if (!DATA) return { error: 'Brak danych.' };
  const r = planEdit(DATA.plan, DATA.removed || [], edDone(), p);
  if (r.error) return r;
  DATA.plan = r.plan; DATA.removed = r.removed; PLAN = DATA.plan;
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
  return r;
}
/** zmiana lokalnie + wysyłka (bez sieci: kolejka); zwraca liczbę zmienionych wierszy albo -1 przy błędzie */
function edSend(p){
  // pamięć telefonu (d_<klucz>) dostaje zmianę dopiero po potwierdzeniu serwera: do tego czasu zmiana żyje w kolejce
  // i przy ponownym otwarciu jest nanoszona na dane z pamięci dokładnie raz
  const r = applyEdit(p, false);
  if (r.error) { toast(r.error); return -1; }
  send('editPlan', p).then(() => { try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {} if (r.partial) refreshData(); }).catch(() => {});
  return r.n;
}
/** film „Jak wykonać” i partie nowego ćwiczenia: z planu albo z bazy (getExNames) */
function edDx(n){
  const lc = s => String(s).toLowerCase(), p = PLAN.find(r => lc(r.name) === lc(n) && (r.infos || []).length), b = EXN.list.find(x => lc(x[0]) === lc(n));
  return { infos: p ? p.infos : b && /^https?:\/\//i.test(String(b[1])) ? [{ n: b[0], u: b[1] }] : [],
    parts: p ? p.parts || [] : b && b[2] ? String(b[2]).split(';').map(s => s.trim()).filter(Boolean) : [] };
}
const lenSeg = txt => `<div class="lbl ed-q">Na jak długo?</div><div class="seg" role="group" aria-label="Na jak długo">
    <button type="button" data-len="0" aria-pressed="true">Tylko ten trening</button><button type="button" data-len="1" aria-pressed="false">Na stałe</button></div>
    <p class="sub ed-s">${txt}</p>`;
/** przełącznik „Tylko ten trening / Na stałe” w otwartym oknie; zwraca funkcję czytającą wybór */
function bindLen(){
  let v = false;
  document.querySelectorAll('#sheet [data-len]').forEach(b => b.onclick = () => { v = b.dataset.len === '1';
    document.querySelectorAll('#sheet [data-len]').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.len === '1') === v))); });
  return () => v;
}
/** rodzaj ćwiczenia w oknie dodawania / zmiany planu: ciężar (kg albo masa ciała „BW”) i miara (powtórzenia albo sekundy „30 s”) */
const tmOf = reps => { const u = timeUnit(reps); return u === 's' || u === 'm' ? u : ''; };   // '' / 's' / 'm' dla przełączników
const secOf = reps => timeUnit(reps) === 's' || timeUnit(reps) === 'm' ? String(reps).replace(/^\s*(\d+(?:[.,]\d+)?).*$/, '$1') : String(reps === undefined || reps === null ? '' : reps);
/** rodzaj obciążenia (lib loadKind): Z ciężarem / Masa ciała (BW) / Guma (pomoc: kolor gumy jako tekst, bez tonażu) */
const LOAD_SEG = [['kg', 'Z ciężarem'], ['bw', 'Masa ciała'], ['band', 'Guma (pomoc)']];
const kindSeg = (lk, tm) => `<div class="ed-k"><div class="seg" role="group" aria-label="Ciężar">${LOAD_SEG.map(([k, t]) => `<button type="button" data-kbw="${k}" aria-pressed="${k === lk}">${t}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Powtórzenia czy czas"><button type="button" data-ktm="0" aria-pressed="${!tm}">Powtórzenia</button><button type="button" data-ktm="s" aria-pressed="${tm === 's' || tm === true}">${ik('timer')} Na czas</button><button type="button" data-ktm="m" aria-pressed="${tm === 'm'}">Dystans (m)</button></div></div>`;
/** tryb trenera: priorytet ćwiczenia (A główne / B opcjonalne / K korekcja) i „⛓ Połącz z poprzednim” (obwód, serie łączone) */
const PRIOS = [['A', 'Główne'], ['B', 'Opcjonalne'], ['K', 'Korekcja']];
const prioSeg = pr => `<div class="lbl ed-q">Priorytet</div><div class="seg" role="group" aria-label="Priorytet">${PRIOS.map(([k, t]) => `<button type="button" data-kpr="${k}" aria-pressed="${k === pr}">${t}</button>`).join('')}</div>`;
const linkBtn = (prev, on) => prev ? `<button type="button" class="btn tg ed-ln" data-klink aria-pressed="${!!on}">${ik('link')} Połącz z poprzednim: ${esc(prev.name)}</button>
    <p class="sub ed-s">Serie łączone: ćwiczenia na zmianę, przerwa po całej rundzie.</p>` : '';
/** przełączniki z prioSeg i linkBtn w otwartym oknie; zwraca {prio(), link()} */
function bindPrio(pr, on){
  let p = pr, l = !!on;
  document.querySelectorAll('#sheet [data-kpr]').forEach(b => b.onclick = () => { p = b.dataset.kpr;
    document.querySelectorAll('#sheet [data-kpr]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.kpr === p))); });
  const lb = document.querySelector('#sheet [data-klink]'); if (lb) lb.onclick = () => { l = !l; lb.setAttribute('aria-pressed', String(l)); };
  return { prio: () => p, link: () => l };
}
/** obwody jednostki po połączeniu (on) albo rozłączeniu ćwiczenia z poprzednim → [{order, circuit}] tylko zmienione (lib circuitLink) */
const linkChanges = (exs, order, on) => circuitLink(exs, order, on);
/** przełączniki z kindSeg w otwartym oknie; kg / reps = pola, rl = podpis pola powt.; zwraca {set(kind, tm), kg(), reps()} do zapisu.
 *  set(kind, tm, v): kind 'kg' | 'bw' | 'band' (true / false = bw / kg), v = kg z planu do pola (guma → sam kolor) */
function bindKind(kg, reps, rl){
  let lk = 'kg', tm = '';                              // tm: '' powtórzenia, 's' sekundy, 'm' metry (dystans, 3.12)
  const mem = { kg: '', band: '' }, kl = kg.parentElement.querySelector('.kl');
  const draw = () => {
    document.querySelectorAll('#sheet [data-kbw]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.kbw === lk)));
    document.querySelectorAll('#sheet [data-ktm]').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.ktm === '0' ? '' : x.dataset.ktm) === tm)));
    kg.value = lk === 'bw' ? '' : mem[lk]; kg.disabled = lk === 'bw';
    kg.placeholder = lk === 'bw' ? 'BW' : lk === 'band' ? 'np. czerwona' : '—'; kg.inputMode = lk === 'band' ? 'text' : 'decimal';
    if (kl) kl.textContent = lk === 'band' ? 'Guma' : 'Kg';
    rl.textContent = tm === 'm' ? 'Metry' : tm ? 'Sekundy' : 'Powt.'; reps.inputMode = tm ? 'numeric' : 'text';
  };
  const keep = () => { if (lk !== 'bw') mem[lk] = kg.value; };
  const set = (k, t, v) => { keep(); if (k !== undefined) lk = k === true ? 'bw' : k === false ? 'kg' : k; if (t !== undefined) tm = t === true ? 's' : t === 's' || t === 'm' ? t : '';
    if (v !== undefined) { const vk = loadKind(v); if (vk === 'band') mem.band = bandOf(v); else if (vk === 'kg') mem.kg = v === '' ? '' : String(fmtKg(v)); } draw(); };
  document.querySelectorAll('#sheet [data-kbw]').forEach(b => b.onclick = () => set(b.dataset.kbw));
  document.querySelectorAll('#sheet [data-ktm]').forEach(b => b.onclick = () => set(undefined, b.dataset.ktm === '0' ? '' : b.dataset.ktm));
  draw();
  return { set,
    kg: () => loadKg(lk, kg.value),
    // na czas / dystans: sama liczba = sekundy („30 s”) albo metry („20 m”); wpisane z jednostką („1 min”) zostaje jak jest
    reps: () => { const v = reps.value.trim(); return tm && /^\d+(?:[.,]\d+)?$/.test(v) ? v + ' ' + tm : v; } };
}
/** ostatnie ćwiczenie jednostki, z którym „+ Ćwiczenie” może zrobić obwód (nie EMOM) */
const addPrev = () => { const e = curExs().slice(-1)[0]; return e && !isEmom(e) ? e : null; };
function openAdd(){
  let name = '';
  openSheet(`<h2 id="sheet-t">Dodaj ćwiczenie</h2><p class="sub">${esc((curExs()[0] || {}).title || cur.day)} · ${LIVE ? 'od razu w planie: ' + esc(NAME) : 'na koniec treningu'}</p>
    <label class="fl">Szukaj ćwiczenia<input id="ed-q" autocomplete="off" placeholder="np. wykroki, curl, plank"></label>
    <div id="ed-res" class="ow-res"></div>
    <p class="sub" id="ed-sel" aria-live="polite"></p>
    <div class="ed-3"><label class="fl">Serie<input id="ed-sets" inputmode="numeric" value="3"></label><label class="fl"><span id="ed-rl">Powt.</span><input id="ed-reps" value="10"></label><label class="fl"><span class="kl">Kg</span><input id="ed-kg" inputmode="decimal" placeholder="—"></label></div>
    ${kindSeg('kg', '')}
    ${LIVE ? prioSeg('A') + linkBtn(addPrev(), false) : ''}
    ${lenSeg('Na stałe = także w kolejnych tygodniach tego treningu (' + esc(cur.day) + '), do końca obecnego planu.')}
    <p class="hint" id="ed-err" role="alert" hidden></p>
    <button type="button" class="btn p" id="ed-ok" disabled>${LIVE ? 'Dodaj do treningu: ' + esc(NAME) : 'Dodaj do treningu'}</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  const kind = bindKind($('#ed-kg'), $('#ed-reps'), $('#ed-rl')), pri = bindPrio('A', false);
  const q = $('#ed-q'), pick = n => {
    name = n; const last = PLAN.slice().reverse().find(r => r.name === n);
    if (last) { $('#ed-sets').value = last.sets; $('#ed-reps').value = secOf(last.reps); kind.set(loadKind(last.kg), tmOf(last.reps), last.kg); }
    q.value = ''; Object.assign(PK, { reg: '', part: '', more: 0, pv: '' }); res(''); $('#ed-sel').textContent = 'Wybrane: ' + n; $('#ed-ok').disabled = false;
    $('#ed-sel').scrollIntoView({ block: 'center' });
  };
  PK = pkNew({ who: LIVE ? NAME : '' });
  const res = v => {
    const box = $('#ed-res'); if (!box) return;
    q.placeholder = PK.reg ? 'szukaj w: ' + (EX_REGIONS.find(r => r.id === PK.reg) || {}).name : 'np. wykroki, curl, plank';
    if (PK.reg) box.innerHTML = pkList(PK, v);
    else if (!v.trim()) box.innerHTML = pkStart(PK);
    else {
      const r = exSearch(pkMine(), EXN.list, v, 8), exact = exExact(r, v);
      box.innerHTML = r.map(x => `<button type="button" class="opt" data-n="${esc(x.name)}">${exOptIn(x)}</button>`).join('') +
        (!exact ? `<button type="button" class="opt ow-new" data-n="${esc(v.trim().replace(/\s+/g, ' ').slice(0, 80))}">+ Własna nazwa: „${esc(v.trim().slice(0, 80))}”</button>` : '');
    }
    box.querySelectorAll('[data-n]').forEach(b => b.onclick = () => pick(b.dataset.n));
    pkBind(PK, box, () => res(q.value));
  };
  q.oninput = () => res(q.value); res('');
  exnLoad(() => { const qq = $('#ed-q'); if (qq) res(qq.value); });
  const len = bindLen();
  $('#ed-ok').onclick = () => {
    const p = Object.assign({ op: 'add', week: cur.week, day: cur.day, name, sets: $('#ed-sets').value, reps: kind.reps(), kg: kind.kg(), forever: len() }, LIVE ? { trainer: true, prio: pri.prio(), link: pri.link() } : {}, edDx(name));
    const r = planEdit(DATA.plan, DATA.removed || [], edDone(), p);
    if (r.error || !r.n) { const er = $('#ed-err'); er.textContent = r.error || 'To ćwiczenie jest już dodane do tego treningu.'; er.hidden = false; return; }
    closeSheet(); const n = edSend(p);
    if (LIVE && FX) { FXI = focusSteps(curExs(), circuitGroups(curExs())).length - 1; FXM = true; }   // tryb skupienia: od razu nowe ćwiczenie
    toast('Dodano: ' + name + (n > 1 ? ' (ten trening i ' + (n - 1) + ' ' + plural(n - 1, 'kolejny', 'kolejne', 'kolejnych') + ').' : '.'));
    renderTrening();
    const c = [...document.querySelectorAll('.card[data-card]')].pop(); if (c) c.scrollIntoView({ block: 'center' });
  };
}
function openDel(ex){
  if (curExs().length < 2) { toast('To jedyne ćwiczenie w treningu – zostaw je albo pomiń.'); return; }
  openSheet(`<h2 id="sheet-t">Usuń z treningu</h2><p class="sub">${esc(ex.name)}</p>
    ${lenSeg('Na stałe = także z kolejnych tygodni tego treningu (' + esc(cur.day) + '), do końca obecnego planu. Trener widzi w arkuszu, że ćwiczenie zostało usunięte; możesz je przywrócić na dole treningu.')}
    <button type="button" class="btn p" id="ed-del">Usuń</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  const len = bindLen();
  $('#ed-del').onclick = () => {
    closeSheet(); setSwap(ex, null);
    const n = edSend({ op: 'del', week: cur.week, day: cur.day, order: ex.order, forever: len() });
    if (n < 0) return;
    toast('Usunięto: ' + ex.name + (n > 1 ? ' (ten trening i ' + (n - 1) + ' ' + plural(n - 1, 'kolejny', 'kolejne', 'kolejnych') + ').' : '.'));
    renderTrening();
  };
}
/** usunięte ćwiczenia tej jednostki z przyciskiem „Przywróć” (na dole Treningu) */
function edRemoved(){
  const rm = ((DATA && DATA.removed) || []).filter(x => Number(x.week) === cur.week && String(x.day) === String(cur.day));
  if (!rm.length) return '';
  return `<section class="ed-rm" aria-label="Usunięte ćwiczenia"><div class="lbl">Usunięte z tego treningu</div>${rm.map(x =>
    `<div class="ed-r"><span>${esc(x.name)}</span><button type="button" class="btn sm" data-undel="${x.order}" aria-label="Przywróć ${esc(x.name)}">Przywróć</button></div>`).join('')}</section>`;
}
function edUndel(order){
  const n = edSend({ op: 'undel', week: cur.week, day: cur.day, order });
  if (n < 0) return;
  toast('Przywrócono.' + (navigator.onLine === false ? ' Pełne dane wrócą po połączeniu z siecią.' : ''));
  renderTrening();
}

/* ---------- ekran Trening ---------- */
/* ---------- komentarze trenera (do serii, filmu albo całego treningu) ---------- */
/* Przeczytane (1.12.2026, docs/zmiany/2026-12-01-przeczytane-komentarze.md): pamięć telefonu cn_<klucz> + lista z serwera
 * (Klienci AB, getData cfg.cnRead), bo na iPhonie Safari (link z maila) i aplikacja z ekranu głównego mają osobne pamięci,
 * a klient bywa na dwóch urządzeniach. Oznaczenie idzie na serwer (readNotes) z pełną listą kluczy istniejących komentarzy. */
const CNK = 'cn_' + KEY;
const cnLocal = () => { try { const a = JSON.parse(localStorage.getItem(CNK) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
const cnServer = () => DATA && DATA.cfg && Array.isArray(DATA.cfg.cnRead) ? DATA.cfg.cnRead : [];
function cnSeen(){ return [...new Set(cnLocal().concat(cnServer()))]; }
function cnMark(keys){
  if (!DATA) return;
  const now = new Set(cnAll().map(n => n.key)), all = [...new Set(cnSeen().concat(keys || []))].filter(k => now.has(k));   // tylko istniejące komentarze: lista nie rośnie bez końca
  try { localStorage.setItem(CNK, JSON.stringify(all)); } catch (e) {}
  cnPush(all);
}
/** lista przeczytanych na serwer, gdy ma coś, czego serwer nie zna; nie w „Prowadź” i nie w „Widoku klienta” (to trener patrzy) */
function cnPush(all){
  if (LIVE || VIEW || !DATA || !DATA.cfg) return;
  const srv = new Set(cnServer()); if (all.every(k => srv.has(k))) return;
  const cfg = DATA.cfg;
  call('readNotes', all).then(() => { cfg.cnRead = [...new Set(all.concat(cfg.cnRead || []))]; try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {} }).catch(() => {});   // bez sieci: następne oznaczenie albo otwarcie wyśle całą listę jeszcze raz
}
/** komentarz, na który klient odpowiedział albo którego film obejrzał, jest przeczytany (karta zostaje do następnego rysowania) */
function cnRead(rk){
  const all = cnAll(), n = all.find(x => rkOf(x) === rk); if (!n) return;
  const m = notesMerge(all).find(x => (x.keys || [x.key]).indexOf(n.key) >= 0);       // uwaga scalona z serii 1–3: przeczytana cała
  cnMark((m && m.keys) || [n.key]); navDot();
}
/** logi do objętości i tonażu: bez ćwiczeń z sekcji Rozgrzewka (lib volLogs) */
/* Log i Sesje z serwera z naniesionymi zapisami z telefonu (LOGS / SESS „local|…”): Postęp, „Ostatnio” i Historia widzą trening od razu
   po zapisie, też bez sieci, a nie dopiero po następnym getData. DATA zostaje tym, co przyszło z serwera. */
const unitKey = id => String(id).split('|').slice(1).join('|');
/** wiersz z serwera z polami wpisu z telefonu (pole undefined = bez zmiany); id, więc i komentarze trenera, z serwera */
function overRow(row, loc){ const o = Object.assign({}, row); Object.keys(loc).forEach(k => { if (k !== 'id' && loc[k] !== undefined) o[k] = loc[k]; }); return o; }
function dLogs(){
  const base = (DATA && DATA.logs) || [], loc = new Map();
  Object.keys(LOGS).forEach(k => { if (k.startsWith('local|')) loc.set(unitKey(k), LOGS[k]); });
  const out = [];
  base.forEach(l => { const k = unitKey(l.id), p = loc.get(k); loc.delete(k);
    if (p) { if (!p.deleted) out.push(overRow(l, p)); } else if (LOGS[l.id]) out.push(l); });   // brak w LOGS = usunięte w telefonie
  loc.forEach(p => { if (!p.deleted) out.push(p); });
  return out;
}
function dSess(){
  const base = (DATA && DATA.sessions) || [], loc = new Map();
  Object.keys(SESS).forEach(k => { if (k.startsWith('local|')) loc.set(unitKey(k), SESS[k]); });
  const out = base.map(x => { const k = unitKey(x.id), p = loc.get(k); loc.delete(k); return p ? overRow(x, p) : x; });
  loc.forEach(p => out.push(p));
  return out;
}
const vLogs = () => volLogs(PLAN, dLogs());
const cnAll = () => coachNotes((DATA && DATA.logs) || [], (DATA && DATA.sessions) || []);
/** chwila z komentarza: przy serii z filmem przycisk, który otwiera film od tej chwili (openFilm) */
const cnTime = (n, l) => { const sl = l.set ? 's.' + l.set + ' · ' : '';
  return !l.t ? '' : (l.rk ? l.video : n.video) && l.s >= 0 ? `<button type="button" class="cn-t cn-tb" data-fv="${esc(l.rk || rkOf(n))}" data-ft="${l.s}" aria-label="Film${l.set ? ' serii ' + esc(l.set) : ''} od ${esc(l.t)}">${ik('play')} ${esc(sl + l.t)}</button> ` : `<b class="cn-t">${esc(sl + l.t)}</b> `; };
/** przycisk filmu: jeden film = „▶ Film”, uwaga scalona z kilku serii (notesMerge) = „▶ 1”, „▶ 2”… */
const cnFilms = n => LIVE || !n.video ? '' : n.films && n.films.length > 1
  ? `<span class="cn-fs">${n.films.map(f => `<button type="button" class="btn sm cn-fb" data-fv="${esc(f.rk)}" aria-label="Obejrzyj film serii ${esc(f.set)}">${ik('play')} ${esc(f.set)}</button>` + (f.om ? cnOm(f.rk, f.om, f.set) : '')).join('')}</span>`
  : cnFilm1(n, n.films && n.films[0] || { rk: rkOf(n), om: n.om ? n.om.dur : 0 });
const cnFilm1 = (n, f) => (f.om ? '<span class="cn-fs">' + cnOm(f.rk, f.om) : '') + `<button type="button" class="btn sm cn-fb" data-fv="${esc(f.rk)}" aria-label="Obejrzyj film: ${esc(n.title)}">${ik('play')} Film</button>` + (f.om ? '</span>' : '');
/** omówienie głosem (9.12): „🎙 Omówienie · 1:23” otwiera film i od razu odtwarza głos trenera z ruchami filmu (openFilm z om) */
const cnOm = (rk, dur, set) => `<button type="button" class="btn sm cn-fb cn-ob" data-fv="${esc(rk)}" data-fo aria-label="Posłuchaj omówienia trenera${set ? ' do serii ' + esc(set) : ''}, ${TL.omTime(dur)}">${ik('mic')} ${set ? esc(set) : 'Omówienie'} · ${TL.omTime(dur)}</button>`;
const cnNew = (n, isNew) => !!isNew && (n.keys || [n.key]).some(k => isNew({ key: k }));
const cnList = (notes, isNew, withDate = true) => '<ul class="cn-l">' + notesMerge(notes).map(n => `<li class="${cnNew(n, isNew) ? 'new' : ''}"><div class="cn-hr"><span class="cn-h">${esc(n.title)}${withDate && n.date ? ' · ' + ddmm(n.date) : ''}${cnNew(n, isNew) ? '<span class="cw-new">NOWE</span>' : ''}</span>` +
  cnFilms(n) + '</div>' +
  n.lines.map(l => `<p>${cnTime(n, l)}${esc(l.txt)}</p>`).join('') + repArea(n) + '</li>').join('') + '</ul>';
/* ---------- odpowiedź klienta na komentarz trenera (Log / Sesje odpowiedz_klienta, akcja replyNote; offline przez kolejkę) ---------- */
const REPLY_MAX = 600;
const REPD = {};                                    // komentarz (kind|id) → szkic odpowiedzi w trakcie pisania, tylko w pamięci strony
const rkOf = n => n.kind + '|' + n.id;
function repArea(n){
  const rk = rkOf(n), d = REPD[rk];
  if (d !== undefined) return `<div class="cn-rep cn-ed" data-rk="${esc(rk)}"><textarea maxlength="${REPLY_MAX}" rows="3" aria-label="Twoja odpowiedź trenerowi" placeholder="Np. Dzięki! Przy drugiej serii łokieć znowu uciekał.">${esc(d)}</textarea>
    <span class="cnt">${d.length}/${REPLY_MAX}</span><div class="row"><button type="button" class="btn" data-rep-x>Anuluj</button>${n.rep ? '<button type="button" class="btn x" data-rep-del>Usuń</button>' : ''}<button type="button" class="btn go" data-rep-go>Wyślij</button></div></div>`;
  if (n.rep) return `<div class="cn-rep" data-rk="${esc(rk)}"><div class="cn-my"><span class="cn-mh">Twoja odpowiedź${n.repAt ? ' · ' + ddmm(n.repAt) : ''}</span><p>${esc(n.rep)}</p>
    <button type="button" class="lnk" data-rep-ed aria-label="Zmień odpowiedź do: ${esc(n.title)}">Zmień</button></div></div>`;
  return `<div class="cn-rep" data-rk="${esc(rk)}"><button type="button" class="btn sm cn-rb" data-rep-ed aria-label="Odpowiedz na komentarz: ${esc(n.title)}">${ik('reply')} Odpowiedz</button></div>`;
}
/** odpowiedź od razu w danych aplikacji (zakładka Trener, karta „Trener skomentował”); save = pamięć telefonu */
function applyReply(r, save){
  if (!DATA) return;
  const x = ((r.kind === 'L' ? DATA.logs : DATA.sessions) || []).find(o => String(o.id) === String(r.id));
  if (x) { x.odpowiedz_klienta = r.text; x.odpowiedz_at = r.text ? (r.at || new Date().toISOString()) : ''; }
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
function repDraw(rk, focus){
  const n = cnAll().find(x => rkOf(x) === rk); if (!n) return;
  document.querySelectorAll('.cn-rep[data-rk="' + CSS.escape(rk) + '"]').forEach(el => { el.outerHTML = repArea(n); });
  const t = focus && [...document.querySelectorAll('.cn-ed[data-rk="' + CSS.escape(rk) + '"] textarea')].find(x => x.offsetParent);   // ta sama karta bywa też na schowanym ekranie
  if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); }
}
function repSend(rk, text){
  const i = rk.indexOf('|'), r = { kind: rk.slice(0, i), id: rk.slice(i + 1), text: String(text || '').trim().slice(0, REPLY_MAX) };
  delete REPD[rk]; applyReply(r, true); repDraw(rk);
  if (r.text) cnRead(rk);
  send('replyNote', r).then(() => toast(r.text ? 'Wysłano trenerowi.' : 'Usunięto odpowiedź.'))
    .catch(() => toast('Brak sieci – wyślę, gdy wróci połączenie.'));
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-rep-ed],[data-rep-x],[data-rep-go],[data-rep-del]'); if (!b) return;
  const box = b.closest('.cn-rep'), rk = box && box.dataset.rk; if (!rk) return;
  if (b.hasAttribute('data-rep-ed')) { const n = cnAll().find(x => rkOf(x) === rk); REPD[rk] = n ? n.rep : ''; repDraw(rk, true); }
  else if (b.hasAttribute('data-rep-x')) { delete REPD[rk]; repDraw(rk); }
  else if (b.hasAttribute('data-rep-del')) repSend(rk, '');
  else { const t = (REPD[rk] || '').trim(); if (!t) { delete REPD[rk]; repDraw(rk); return; } repSend(rk, t); }
});
document.addEventListener('input', e => {
  const t = e.target, box = t.closest && t.closest('.cn-ed'); if (!box || t.tagName !== 'TEXTAREA') return;
  REPD[box.dataset.rk] = t.value; const c = box.querySelector('.cnt'); if (c) c.textContent = t.value.length + '/' + REPLY_MAX;
});
/* ---------- film z komentarza: odtwarzacz w aplikacji (filmy na Dysku są prywatne, więc plik idzie kawałkami przez skrypt: filmPart) ---------- */
const FVC = new Map();                              // seria (kind|id) → adres pobranego filmu w pamięci strony, najwyżej 3
function fvKeep(rk, url){ FVC.set(rk, url); while (FVC.size > 3) { const [k, u] = FVC.entries().next().value; URL.revokeObjectURL(u); FVC.delete(k); } }
const fvMB = b => (b / 1048576).toLocaleString('pl-PL', { maximumFractionDigits: b < 10485760 ? 1 : 0 });
async function fvLoad(n, st, prog, fn = 'filmPart'){
  const parts = []; let at = 0, size = 0, type = fn === 'glosPart' ? 'audio/mp4' : 'video/mp4';
  do {
    const r = await call(fn, { id: n.id, start: at });
    if (st.stop) return '';
    const bin = atob(r.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    parts.push(u); at += u.length; size = r.size || at; type = r.type || type; prog(at, size);
    if (!u.length) break;
  } while (at < size);
  return URL.createObjectURL(new Blob(parts, { type }));
}
function openFilm(rk, sec, om){
  const n = cnAll().find(x => rkOf(x) === rk); if (!n || !n.video) return;
  cnRead(rk);
  const times = n.lines.filter(l => l.t && l.s >= 0), st = { stop: false, om: false };
  const line = l => l.t && l.s >= 0 ? `<button type="button" class="fv-m" data-fs="${l.s}"><b class="cn-t">${esc(l.t)}</b><span>${esc(l.txt)}</span></button>` : `<p class="fv-p">${esc(l.txt)}</p>`;
  openSheet(`<h2 id="sheet-t" data-free>${esc(n.title)}</h2><p class="sub">${n.date ? weekday(n.date) + ' ' + ddmm(n.date) + ' · ' : ''}${times.length ? 'dotknij chwili, żeby przewinąć film' : n.om ? 'trener omówił ten film głosem' : 'Twój film z tej serii'}</p>
    <div class="fv-box"><video id="fv-v" playsinline controls preload="auto" hidden></video><canvas class="fv-c" id="fv-c" aria-hidden="true" hidden></canvas><div class="fv-ld" id="fv-ld" role="status"><span id="fv-lt">Wczytuję film…</span><i><b id="fv-lb"></b></i></div></div>
    ${n.om ? fvOmHtml(n.om) : ''}<div class="fv-sp" role="group" aria-label="Tempo"><span>Tempo</span>${[0.25, 0.5, 1].map(v => `<button type="button" class="btn sm${v === 1 ? ' on' : ''}" data-rate="${v}" aria-pressed="${v === 1}">${v === 1 ? '1×' : v === 0.5 ? '½×' : '¼×'}</button>`).join('')}</div>
    <div class="fv-l">${n.lines.map(line).join('')}</div><button type="button" class="btn" data-close>Zamknij</button>`);
  const v = $('#fv-v'), box = $('#sheet-in'), cur = { t: sec >= 0 ? sec : -1 };
  const mark = () => box.querySelectorAll('.fv-m').forEach(b => b.classList.toggle('on', +b.dataset.fs === cur.t));
  const go = t => { cur.t = t; mark(); if (v.hidden) return; v.currentTime = Math.min(t, (v.duration || t + 1) - 0.05); v.play().catch(() => {}); };
  box.querySelectorAll('.fv-m').forEach(b => b.onclick = () => go(+b.dataset.fs));
  box.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => { v.playbackRate = +b.dataset.rate; box.querySelectorAll('[data-rate]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
  mark();
  let ready, noFilm; const vReady = new Promise((r, x) => { ready = r; noFilm = () => x(new Error('film')); }); vReady.catch(() => {});   // bez filmu omówienie nie rusza (fvOm mówi dlaczego)
  const omc = n.om ? fvOm(n, rk, v, st, vReady, om) : null;
  SHEET_ON_CLOSE = () => { st.stop = true; if (omc) omc.end(); v.pause(); };
  fvRys(n, v, st);
  const show = url => { if (st.stop) return; $('#fv-ld').hidden = true; v.hidden = false; v.src = url;
    v.addEventListener('loadedmetadata', ready, { once: true });
    v.addEventListener('loadedmetadata', () => { if (cur.t >= 0) go(cur.t); }, { once: true });
    v.addEventListener('error', () => { $('#fv-ld').hidden = false; v.hidden = true; $('#fv-lt').textContent = 'Telefon nie umie odtworzyć tego pliku. Poproś trenera o film w innym formacie.'; noFilm(); }, { once: true }); };
  if (FVC.has(rk)) return show(FVC.get(rk));
  if (!navigator.onLine) { $('#fv-lt').textContent = 'Film jest na Dysku trenera: obejrzysz go po połączeniu z internetem.'; noFilm(); return; }
  fvLoad(n, st, (a, b) => { $('#fv-lt').textContent = 'Wczytuję film · ' + fvMB(a) + ' z ' + fvMB(b) + ' MB'; $('#fv-lb').style.width = Math.round(100 * a / Math.max(b, 1)) + '%'; })
    .then(url => { if (!url) return; fvKeep(rk, url); show(url); })
    .catch(e => { if (!st.stop) { $('#fv-lt').textContent = /Filmu nie ma/.test(e.message) ? 'Filmu nie ma już na Dysku trenera.' : 'Nie udało się wczytać filmu (' + e.message + '). Spróbuj za chwilę.'; $('#fv-lb').style.width = '0'; noFilm(); } });
}
/* Omówienie filmu głosem u klienta (9.12.2026, docs/zmiany/2026-12-09-omowienie-klient.md): głos trenera z Dysku (glosPart,
 * kawałkami jak film) jest zegarem, film i rysunki idą za scenariuszem ruchów (RYS.omPlay, lib omState). Na czas odsłuchu film
 * bez własnych przycisków i tempa (prowadzi trener), suwak przewija nagranie. Plik głosu w pamięci strony jak film (FVC). */
const fvOmHtml = o => `<div class="fv-om" id="fv-om"><button type="button" class="btn go" id="fv-op">${ik('mic')}<span>Posłuchaj omówienia</span></button>
  <div class="fv-ob"><input type="range" id="fv-or" min="0" max="${o.dur}" step="0.1" value="0" aria-label="Chwila omówienia" disabled><span id="fv-ot">0:00 / ${TL.omTime(o.dur)}</span></div>
  <p class="fv-os" id="fv-os" role="status">Trener omawia film głosem: przewija go, zatrzymuje i rysuje, a Ty słuchasz.</p></div>`;
function fvOm(n, rk, v, st, vReady, auto){
  const O = n.om, ok = 'om|' + rk, au = new Audio();               // element utworzony w dotknięciu: iPhone pozwoli potem odtworzyć głos
  au.preload = 'auto'; let play = null, busy = false;
  if (auto) au.play().catch(() => {});
  const btn = $('#fv-op'), rng = $('#fv-or'), tx = $('#fv-ot'), msg = $('#fv-os');
  const say = t => { msg.textContent = t; };
  const draw = () => { if (st.stop) return;
    const on = !!play && !au.paused, lab = busy ? 'Wczytuję nagranie…' : on ? 'Pauza' : play ? 'Dalej' : 'Posłuchaj omówienia';
    btn.innerHTML = ik(on ? 'pause' : busy ? 'mic' : play ? 'play' : 'mic') + '<span>' + lab + '</span>'; btn.disabled = busy; btn.setAttribute('aria-pressed', on);
    rng.disabled = !play; document.querySelectorAll('#sheet-in [data-rate]').forEach(b => { b.disabled = !!play; }); };
  const tick = t => { rng.value = t; tx.textContent = TL.omTime(t) + ' / ' + TL.omTime(O.dur); };
  const end = () => { if (!play) return; play.stop(); play = null; st.om = false; au.pause(); v.controls = true; tick(0); au.currentTime = 0; if (st.paint) st.paint(); draw(); };
  const start = () => { if (st.stop) return;
    if (!play) { st.om = true; v.pause(); v.controls = false; play = RYS.omPlay(v, au, $('#fv-c'), O.ev, { onTick: tick }); }
    au.play().then(() => { say('Słuchasz omówienia. Suwak przewija nagranie, film idzie za nim.'); draw(); })
      .catch(e => { if (e && e.name === 'NotAllowedError') { end(); say('Nagranie gotowe: dotknij „Posłuchaj omówienia”.'); } else { end(); say('Telefon nie umie odtworzyć tego nagrania.'); } });
    draw(); };
  /** głos i film razem: przycisk czeka na oba, a gdy film się nie wczyta, mówi dlaczego */
  const load = () => {
    const url = FVC.get(ok);
    if (!au.src && !url && !navigator.onLine) { say('Nagranie jest na Dysku trenera: posłuchasz go po połączeniu z internetem.'); return Promise.reject(new Error('')); }
    busy = true; draw();
    const voice = au.src ? Promise.resolve() : url ? Promise.resolve(url) : fvLoad(n, st, (a, b) => say('Wczytuję nagranie · ' + Math.round(100 * a / Math.max(b, 1)) + '%'), 'glosPart');
    return voice.then(x => { if (!au.src) { if (!x) throw new Error(''); fvKeep(ok, x); au.src = x; } if (v.readyState < 1) say('Nagranie gotowe. Czekam na film…'); return vReady; })
      .then(() => { busy = false; draw(); }, e => { busy = false; draw();
        if (e.message && !st.stop) say(e.message === 'film' ? 'Film się nie wczytał, a omówienie idzie razem z nim. Zamknij okno i spróbuj za chwilę.'
          : /Nagrania nie ma/.test(e.message) ? 'Nagrania nie ma już na Dysku trenera.' : 'Nie udało się wczytać nagrania (' + e.message + '). Spróbuj za chwilę.');
        throw e; });
  };
  au.onended = () => { end(); say('Koniec omówienia. Możesz posłuchać jeszcze raz.'); };
  au.onpause = au.onplay = draw;
  au.onerror = () => { if (au.src) { end(); say('Telefon nie umie odtworzyć tego nagrania.'); } };
  btn.onclick = () => { if (busy) return;
    if (play) { if (au.paused) au.play().catch(() => {}); else au.pause(); return; }
    au.play().catch(() => {});                                     // odblokowanie dźwięku w dotknięciu (iPhone), właściwy start po wczytaniu
    load().then(start, () => {}); };
  rng.oninput = () => { if (play) { au.currentTime = Math.min(+rng.value, O.dur); tick(au.currentTime); } };
  if (auto) load().then(start, () => {});
  draw();
  return { end };
}
/* Rysunki trenera na filmie (30.11.2026, docs/zmiany/2026-11-30-rysowanie-film.md): płótno na obrazie filmu (bez dotyku,
 * sterowanie filmem zostaje), rysunek widać od swojej chwili przez d sekund, a film zatrzymuje się na chwili rysunku (RYS.stopper). */
function fvRys(n, v, st){
  const cv = $('#fv-c'), items = n.rys || []; if (!cv || (!items.length && !n.om) || !window.RYS) return;
  const paint = () => { if (!cv.hidden && !st.om) RYS.render(cv, items, v.currentTime); };   // w trakcie omówienia rysuje RYS.omPlay
  st.paint = paint;
  const place = () => { if (st.stop || v.hidden || !v.videoWidth) return;
    const bw = v.clientWidth, bh = v.clientHeight; let w = bw, h = bw * v.videoHeight / v.videoWidth; if (h > bh) { h = bh; w = bh * v.videoWidth / v.videoHeight; }
    RYS.size(cv, w, h); cv.style.left = Math.round(v.offsetLeft + (bw - w) / 2) + 'px'; cv.style.top = Math.round(v.offsetTop + (bh - h) / 2) + 'px'; cv.hidden = false; paint(); };
  const stop = RYS.stopper(v, () => items); let raf = 0;
  const loop = () => { if (!st.om) stop(); paint(); raf = v.paused || st.stop ? 0 : requestAnimationFrame(loop); };
  v.addEventListener('loadedmetadata', place); v.addEventListener('resize', place);
  if (window.ResizeObserver) new ResizeObserver(place).observe(v);
  v.addEventListener('play', () => { if (!raf) raf = requestAnimationFrame(loop); });
  ['seeked', 'pause', 'timeupdate'].forEach(e => v.addEventListener(e, paint));
}
document.addEventListener('click', e => { const b = e.target.closest('[data-fv]'); if (b) openFilm(b.dataset.fv, b.dataset.ft !== undefined ? +b.dataset.ft : -1, b.hasAttribute('data-fo')); });
const cnFresh = () => { const seen = cnSeen(); return cnAll().filter(n => !n.quiet && seen.indexOf(n.key) < 0); };   // cichy = samo omówienie bez linii w komentarzu
/** kropka na „Trener” w dolnym menu, gdy są nieprzeczytane komentarze */
function navDot(){
  const b = document.querySelector('#nav [data-tab="trener"]'); if (!b) return;
  const n = TAB === 'trener' ? 0 : cnFresh().length, d = b.querySelector('.nd');
  b.setAttribute('aria-label', n ? 'Trener, nowe komentarze: ' + n : 'Trener');
  if (n && !d) b.insertAdjacentHTML('beforeend', '<i class="nd" aria-hidden="true"></i>'); else if (!n && d) d.remove();
}
/** nowe komentarze = karta na górze Treningu; wszystkie są w zakładce Trener */
let CNX = false;   // Trening (niezapisany): komentarze zwinięte do jednej linii także w trakcie (kajet, 5.12: karta zasłaniała ćwiczenie), dopóki klient ich nie rozwinie (tylko w pamięci strony)
function notesCard(short){
  if (LIVE) return '';                                            // trener prowadzi trening: komentarze są dla klienta
  const fresh = cnFresh(); if (!fresh.length) return '';
  if (short && !CNX) return `<section class="cnote cn1" aria-label="Nowe komentarze trenera"><button type="button" class="cn-line" id="cn-open" aria-expanded="false"><span><b>Trener skomentował</b><small>${fresh.length} ${plural(fresh.length, 'nowy komentarz', 'nowe komentarze', 'nowych komentarzy')} · dotknij, żeby przeczytać</small></span><i aria-hidden="true">›</i></button></section>`;
  return `<section class="cnote" aria-label="Nowe komentarze trenera"><h3>Trener skomentował</h3>${cnList(fresh)}
    <p class="cn-s">Dotknij „Film” albo chwili przy komentarzu, żeby obejrzeć swój film od tej chwili.</p>
    <div class="row"><button type="button" class="btn" id="cn-ok">Przeczytane</button><button type="button" class="btn" id="cn-all">Wszystkie komentarze</button></div></section>`;
}
function bindNotes(){
  const ok = $('#cn-ok'), all = $('#cn-all'), op = $('#cn-open');
  if (op) op.onclick = () => { CNX = true; renderTrening(); const c = $('#main .cnote'); if (c) c.scrollIntoView({ block: 'nearest' }); };
  if (ok) ok.onclick = () => { cnMark(cnAll().map(n => n.key)); renderTrening(); navDot(); };
  if (all) all.onclick = () => { CNEW = new Set(); TAB = 'trener'; render(); window.scrollTo(0, 0); };
}
/* ---------- zakładka Trener: wszystkie komentarze trenera, tygodniami ---------- */
let CNEW = new Set();                               // nowe w chwili wejścia do zakładki: zostają oznaczone do jej opuszczenia
/* ---------- pakiet treningów (Pakiety.gs): odhaczenie w trybie „Prowadź”, licznik u klienta (cfg.pkg) ---------- */
let PKG_ON = true;   // „Zdejmij z pakietu” w podsumowaniu prowadzonego treningu, tylko w pamięci strony
const pkgN = n => n === 1 ? 'trening' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'treningi' : 'treningów';
function pkgLiveBox(s){
  const k = LIVE && !s.id && DATA && DATA.pkg;
  if (!LIVE || s.id) return '';
  if (!k) return '<p class="pkt-no">Klient nie ma pakietu: trening zapisze się bez liczenia wejść.</p>';
  const after = k.left - 1, to = k.to ? ' · ważny do ' + ddmm(k.to) : '';
  const sub = !PKG_ON ? 'nie zdejmuję: np. trening gratis albo próbny' : after >= 0 ? 'zostanie ' + after + ' z ' + k.n + to : 'pakiet wykorzystany: zapiszę jako trening poza pakietem';
  return `<button type="button" class="pkt${PKG_ON ? ' on' : ''}${PKG_ON && after < 0 ? ' over' : ''}" id="pk-on" aria-pressed="${PKG_ON}"><span class="bx" aria-hidden="true">${PKG_ON ? '✓' : ''}</span>
    <span><b>Zdejmij 1 trening z pakietu</b><small>${esc(sub)}</small></span><span class="pkt-n">${Math.max(0, k.left)}<i>/${k.n}</i></span></button>`;
}
function pkgClient(){
  const k = DATA && DATA.cfg && DATA.cfg.pkg;
  if (!k) return '';
  const cells = Array.from({ length: k.n }, (_, i) => `<i class="${i < k.n - Math.max(0, k.left) ? 'u' : ''}"></i>`).join('');
  return `<div class="card pkc-c"><div class="cn">Twój pakiet</div><div class="pkn"><b>${Math.max(0, k.left)}</b><span>z ${k.n} ${pkgN(k.n)}<br>zostało${k.to ? ' · ważny do ' + ddmm(k.to) : ''}</span></div>
    <div class="pkc" aria-hidden="true">${cells}</div>${k.left <= 0 ? '<p class="sub">Pakiet wykorzystany. Porozmawiaj z trenerem o kolejnym.</p>' : ''}</div>`;
}
function renderTrener(){
  const all = cnAll(), seen = cnSeen();
  all.forEach(n => { if (!n.quiet && seen.indexOf(n.key) < 0) CNEW.add(n.key); });
  const isNew = n => CNEW.has(n.key), dates = unitDays(), today = localDate();
  // archiwum (5.12.2026): przeczytane z odpowiedzią albo starsze niż 2 tyg. (lib noteArch) w zwiniętej karcie na dole;
  // uwaga scalona z serii 1–3 (notesMerge) idzie do archiwum w całości
  const arch = new Set();
  notesByWeek(all, dates).forEach(w => w.units.forEach(u => notesMerge(u.notes).forEach(m => { if (noteArch(Object.assign({}, m, { date: u.date || m.date }), cnNew(m, isNew), today)) (m.keys || [m.key]).forEach(k => arch.add(k)); })));
  const weeks = notesByWeek(all.filter(n => !arch.has(n.key)), dates), old = notesByWeek(all.filter(n => arch.has(n.key)), dates);
  const mN = ws => ws.reduce((s, w) => s + w.units.reduce((a, u) => a + notesMerge(u.notes).length, 0), 0);   // uwaga do serii 1–3 liczy się raz
  const fresh = weeks.reduce((s, w) => s + w.units.reduce((a, u) => a + notesMerge(u.notes).filter(n => cnNew(n, isNew)).length, 0), 0);
  head(NAME ? 'Komentarze trenera · ' + NAME : 'Komentarze trenera', 'Trener', fresh ? `<span><b>${fresh}</b> ${fresh === 1 ? 'nowy' : 'nowe'}</span>` : '');
  const range = w => w.from ? ddmm(w.from) + (w.to && w.to !== w.from ? '–' + ddmm(w.to) : '') : '';
  const unitHead = (w, u) => esc((PLAN.find(r => String(r.week) === w.week && String(r.day) === u.unit && r.title) || {}).title || 'Trening ' + u.unit) + (u.date ? ' · ' + weekday(u.date) + ' ' + ddmm(u.date) : '');
  const cnt = n => n + ' ' + (n === 1 ? 'komentarz' : n < 5 ? 'komentarze' : 'komentarzy');
  /** tygodnie jako karty: na górze otwarte (tam tylko nowe i czekające na odpowiedź), w archiwum zwinięte */
  const weekCards = (ws, open, cls) => ws.map((w, i) => {
    const n = mN([w]), nw = w.units.reduce((s, u) => s + notesMerge(u.notes).filter(x => cnNew(x, isNew)).length, 0);
    return `<details class="card cw${cls}${i ? '' : ' first'}" ${open ? 'open' : ''}><summary><span><span class="cn">${esc(weekLabel(+w.week || w.week))}</span>
      <span class="sub">${range(w)}${range(w) ? ' · ' : ''}${cnt(n)}${nw ? ' · ' + nw + ' ' + (nw === 1 ? 'nowy' : 'nowe') : ''}</span></span></summary>
      ${w.units.map(u => `<div class="cw-u">${unitHead(w, u)}</div>${cnList(u.notes, isNew, false)}`).join('')}</details>`;
  }).join('');
  const na = mN(old);
  // przejście do panelu: na urządzeniu, na którym trener raz zalogował się do panelu (trener.html ustawia tr_dev),
  // albo w „Moim treningu” trenera (cfg.coach z serwera: aplikacja z ikony ma osobną pamięć bez tr_dev, 3.12.2026)
  const dev = coachDev();
  $('#trener').innerHTML = (dev ? '<a class="btn trp" href="trener.html">Panel trenera ›</a>' : '') + pkgClient() + (!all.length
    ? emptyCard('note', 'Jeszcze bez komentarzy', 'Tu pojawią się komentarze trenera do Twoich filmów i treningów. Nagraj serię ikoną kamery, a trener ją obejrzy.', ['data-help="film"', 'Jak nagrać film'])
    : (weeks.length ? weekCards(weeks, true, '') : '<div class="card cw-ok"><b class="cn">Wszystko przeczytane</b><span class="sub">Nowy komentarz trenera pojawi się tutaj.</span></div>') +
      (na ? `<details class="card cw cw-ar" id="cn-arch"><summary><span><span class="cn">Archiwum</span><span class="sub">${cnt(na)} · przeczytane</span></span></summary>${weekCards(old, false, ' in')}</details>` : '') +
      '<p class="cn-s" style="margin-top:12px">Dotknij „Film” albo chwili przy komentarzu, żeby obejrzeć swój film od tej chwili.</p>') +
    '<button type="button" class="ghost wl-again" id="help-open" data-help=""><i aria-hidden="true">?</i>Pomoc i słowniczek</button>';
  cnMark(all.filter(n => seen.indexOf(n.key) < 0).map(n => n.key));
}
/** urządzenie trenera (tr_dev z panelu) albo jego „Mój trening” (cfg.coach): przycisk „Panel trenera”; nigdy w „Prowadź” i „Widoku klienta” */
function coachDev(){
  if (LIVE || VIEW) return false;
  let dev = !!(DATA && DATA.cfg && DATA.cfg.coach); try { dev = dev || !!localStorage.getItem('tr_dev'); } catch (e) {}
  return dev;
}
/* ---------- własny trening klienta: składanie z ćwiczeń z bazy, zapis do Planu jako W1, W2… ---------- */
const ownOn = () => !!(DATA && DATA.cfg && DATA.cfg.own !== false);
let OWN = null;
/* lista nazw z bazy: pobierana dopiero przy własnym treningu, trzymana w telefonie na dobę */
/** wynik wyszukiwarki ćwiczeń: nazwa z bazy, pod nią trafiony alias (np. „wiosłowanie sztangą w opadzie”), znacznik filmu */
const exOptIn = x => `<span class="ow-n">${esc(x.name)}${x.alias ? `<small class="ow-a">${esc(x.alias)}</small>` : ''}</span>${x.film ? '<small class="ow-f">film</small>' : ''}`;
const exExact = (r, q) => r.some(x => [x.name, x.alias || ''].some(n => n.toLowerCase() === String(q).trim().toLowerCase()));
const EXK = 'exn3_' + KEY;                         // exn3: lista z linkami do filmów, partiami i aliasami (v84)
let EXN = (() => { try { return JSON.parse(localStorage.getItem(EXK) || 'null') || { t: 0, list: [] }; } catch (e) { return { t: 0, list: [] }; } })();
function exnLoad(done){
  if (EXN.list.length && Date.now() - EXN.t < 864e5) return;
  call('getExNames').then(list => { EXN = { t: Date.now(), list: list || [] }; try { localStorage.setItem(EXK, JSON.stringify(EXN)); } catch (e) {} done(); }).catch(() => {});
}                                                   // {week, day, date, title, list: [{name, sets, reps, kg, old}], edit}
/* ---------- przeglądanie bazy po partii (26.11.2026): kafle regionów → partie → lista z filmem / opisem ----------
 * wspólne dla „Dodaj ćwiczenie” (openAdd), kreatora (openOwn) i zamiany DOWOLNA (openSwap); stan okna w PK (tylko w pamięci strony).
 * st = {reg, part, film, more, pv, attr: 'n' | 'to', cls: klasa wierszy wyboru, who: imię do „W planie …”} */
const PK_PAGE = 30;
let PK = null, PKR = { t: -1, r: [] };
const pkNew = o => Object.assign({ reg: '', part: '', film: false, more: 0, pv: '', attr: 'n', cls: '', who: '' }, o);
const pkMine = () => [...new Set(PLAN.slice().reverse().map(r => r.name))];
const pkRegs = () => { if (PKR.t !== EXN.t) PKR = { t: EXN.t, r: exRegions(EXN.list) }; return PKR.r; };
/** kafle regionów (bez partii w bazie = nic) */
function pkTiles(st){
  const rs = pkRegs();
  if (!rs.some(r => r.id !== 'inne' && r.id !== 'boje')) return '';
  return `<div class="lbl pk-l">Według partii</div><div class="pk-g" role="group" aria-label="Partie">${rs.map(r =>
    `<button type="button" class="pk-t" data-pkr="${r.id}"><b>${esc(r.name)}</b><small>${r.n} ${plural(r.n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}${r.f ? ` · <i>${ik('play')} ${r.f}</i>` : ''}</small></button>`).join('')}</div>`;
}
/** początek listy bez zapytania („+ Ćwiczenie” i kreator): ostatnie ćwiczenia z planu jako pigułki, pod nimi kafle partii */
function pkStart(st){
  const m = pkMine().slice(0, 8);
  return (m.length ? `<div class="lbl pk-l">${LIVE ? 'Z planu: ' + esc(NAME) : 'Z Twojego planu'}</div><div class="pk-ch">${m.map(n => `<button type="button"${st.cls ? ` class="${st.cls}"` : ''} data-n="${esc(n)}">${esc(n)}</button>`).join('')}</div>` : '') + pkTiles(st);
}
/** lista regionu: nagłówek, pigułki partii, „tylko z filmem”, wiersze (wybór + film / opis), „Pokaż dalsze” */
function pkList(st, q){
  const reg = EX_REGIONS.find(r => r.id === st.reg) || { name: '' }, b = exBrowse(pkMine(), EXN.list, { region: st.reg, part: st.part, q, film: st.film });
  const n = b.mine.length + b.rest.length, lim = PK_PAGE * (st.more + 1), rest = b.rest.slice(0, Math.max(0, lim - b.mine.length));
  const sel = `data-${st.attr}`, cls = 'pk-n' + (st.cls ? ' ' + st.cls : '');
  const row = x => {
    const fx = !x.film && FXD && FXD[x.name], open = st.pv === x.name && fx, f = EXN.list.find(e => e[0] === x.name);
    const sub = [x.pl ? x.name : '', x.parts.map(p => EX_PART_SHORT[p] || p).join(' · ')].filter(Boolean).join(' · ');
    const v = x.film && f && /^https?:\/\//i.test(String(f[1])) ? `<a class="pk-v" href="${esc(f[1])}" target="_blank" rel="noopener" aria-label="Film: ${esc(x.name)}"><span aria-hidden="true">${ik('play')}</span>film</a>`
      : fx ? `<button type="button" class="pk-v" data-pkv="${esc(x.name)}" aria-expanded="${!!open}" aria-label="Zdjęcia i opis: ${esc(x.name)}"><span aria-hidden="true">${ik('photo')}</span>opis</button>`
      : '<span class="pk-v off" aria-hidden="true"><span>–</span>brak</span>';
    const d = open ? FXD[x.name] : null;
    return `<div class="pk-r${open ? ' open' : ''}"><button type="button" class="${cls}" ${sel}="${esc(x.name)}"><b>${esc(x.pl || x.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${v}${d ? `<div class="pk-pv">${d.i ? `<div class="fxi">${[0, 1].map(k => `<img src="cw/${encodeURIComponent(d.i)}/${k}.jpg" alt="${k ? 'Koniec ruchu' : 'Początek ruchu'}: ${esc(x.name)}" width="400" height="267" loading="lazy" decoding="async">`).join('')}</div>` : ''}<ol class="fxk">${d.k.map(t => `<li>${esc(t)}</li>`).join('')}</ol><button type="button" class="btn p pk-ok${st.cls ? ' ' + st.cls : ''}" ${sel}="${esc(x.name)}">Wybierz to ćwiczenie</button></div>` : ''}</div>`;
  };
  return `<div class="pk-h"><button type="button" class="btn sm" data-pkb>‹ Partie</button><b>${esc(reg.name)}</b><small>${q.trim() || st.part || st.film ? n + ' z ' + b.total : b.total}</small></div>
    <div class="pk-ch" role="group" aria-label="Partia: ${esc(reg.name)}">${b.parts.length > 1 ? `<button type="button" data-pkp="" aria-pressed="${!st.part}">Wszystkie ${b.total}</button>` + b.parts.map(([p, c]) =>
      `<button type="button" data-pkp="${esc(p)}" aria-pressed="${st.part === p}">${esc(EX_PART_SHORT[p] || p)} ${c}</button>`).join('') : ''}<button type="button" class="pk-fl" data-pkf aria-pressed="${st.film}">${ik('play')} tylko z filmem</button></div>
    ${b.mine.length ? `<div class="lbl pk-s">W planie${st.who ? ': ' + esc(st.who) : ''}</div>` + b.mine.map(row).join('') : ''}
    ${rest.length ? `<div class="lbl pk-s">${b.mine.length ? 'Z bazy' : 'Baza'} · najpierw z filmem</div>` + rest.map(row).join('') : ''}
    ${n > lim ? `<button type="button" class="pk-more" data-pkm>Pokaż dalsze (${n - lim})</button>` : ''}
    ${!n ? `<p class="sub">Nic tu nie pasuje${q.trim() ? ' do „' + esc(q.trim().slice(0, 40)) + '”' : ''}.${st.film ? ' Spróbuj bez „tylko z filmem”.' : ''}</p>` : ''}`;
}
/** przyciski przeglądania w oknie; redraw() rysuje wyniki od nowa (z bieżącym zapytaniem) */
function pkBind(st, box, redraw){
  const go = f => () => { f(); redraw(); };
  box.querySelectorAll('[data-pkr]').forEach(b => b.onclick = go(() => { Object.assign(st, { reg: b.dataset.pkr, part: '', more: 0, pv: '' }); fxLoad(); }));
  box.querySelectorAll('[data-pkb]').forEach(b => b.onclick = go(() => Object.assign(st, { reg: '', part: '', film: false, more: 0, pv: '' })));
  box.querySelectorAll('[data-pkp]').forEach(b => b.onclick = go(() => Object.assign(st, { part: b.dataset.pkp, more: 0, pv: '' })));
  box.querySelectorAll('[data-pkf]').forEach(b => b.onclick = go(() => Object.assign(st, { film: !st.film, more: 0, pv: '' })));
  box.querySelectorAll('[data-pkm]').forEach(b => b.onclick = go(() => { st.more++; }));
  box.querySelectorAll('[data-pkv]').forEach(b => b.onclick = go(() => { st.pv = st.pv === b.dataset.pkv ? '' : b.dataset.pkv; }));
  box.querySelectorAll('.pk-pv img').forEach(im => im.onerror = () => { const w = im.parentNode; im.remove(); if (w && !w.querySelector('img')) w.remove(); });
  if (st.reg && !FXD) { const l = fxLoad(); if (l) l.then(() => { if (PK === st && st.reg && box.isConnected) redraw(); }); }
}
/** wiersze planu własnej jednostki (lokalnie, zanim serwer odpowie); save = zapis w pamięci telefonu */
function applyOwn(u, save){
  const same = PLAN.filter(r => r.week === u.week && !r.own), block = (same[0] || PLAN[PLAN.length - 1] || {}).block || '';
  const kgOf = v => String(v === undefined || v === null ? '' : v).trim() === '' ? '' : isNum(num(v)) ? num(v) : String(v);
  // film „Jak wykonać” i partie od razu: z wcześniejszego wiersza planu o tej nazwie albo z bazy (getExNames)
  const lc = s => String(s).toLowerCase(), dx = n => {
    const p = PLAN.find(r => lc(r.name) === lc(n) && (r.infos || []).length), b = EXN.list.find(x => lc(x[0]) === lc(n));
    if (!p && !b && isComplex(n)) {                                              // kompleks bez własnego wiersza w bazie: film każdej części, partie razem
      const ps = String(n).split(/\s+\+\s+/).map(dx);
      return { infos: [].concat(...ps.map(x => x.infos)), parts: [...new Set([].concat(...ps.map(x => x.parts)))] };
    }
    return { infos: p ? p.infos : b && /^https?:\/\//i.test(String(b[1])) ? [{ n: b[0], u: b[1] }] : [],
      parts: p ? p.parts || [] : b && b[2] ? String(b[2]).split(';').map(s => s.trim()).filter(Boolean) : [] };
  };
  const led = LIVE && TL.ledDay(u.day), coach = LIVE && /^T\d/.test(String(u.day));   // trener: trening prowadzony P (poza planem) albo dawna jednostka planu T
  const rows = u.exercises.map((e, i) => ({ week: u.week, day: u.day, title: led ? u.title || 'Trening z trenerem' : coach ? u.title || 'Trening' : 'Własny' + (u.title ? ' · ' + u.title : ''), date: u.date, order: i + 1,
    name: e.name, prio: 'A', sets: +e.sets, reps: String(e.reps), pct: null, kg: kgOf(e.kg), rpe: '', note: '', extra: null, drop: 0,
    group: '', block: led ? '' : block, swaps: [], infos: dx(e.name).infos, parts: dx(e.name).parts, ...(led ? { led: true } : coach ? { coach: true } : { own: true }), circuit: e.circuit || '', tempo: e.tempo || '', mode: e.mode || '' }));
  DATA.plan = DATA.plan.filter(r => !(r.week === u.week && r.day === u.day)).concat(rows); PLAN = DATA.plan;
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
/* ---------- trening bez planu i szablony (prowadzony trening, punkt 17 przeglądu v80, 23.11.2026) ----------
 * „Prowadź” bez jednostki na dziś (albo „⋯ → Nowa jednostka”): „Jak ostatnio” (lib likeLast), szablony trenera (DATA.templates,
 * kg z historii klienta: lib tplUnit / histKg) albo pusty trening → kreator jednostki (openOwn) z gotową listą do poprawki.
 * „⋯ → Zapisz jako szablon” → saveTemplate (zakładka Szablony, bez kg i imion klientów).
 */
let NOPLAN_ASK = LIVE && !LIVE_J;   // raz po pierwszym wczytaniu: wejście z panelu bez wskazanej jednostki
function openNoPlan(auto){
  const last = likeLast(PLAN, dLogs()), tpls = (DATA && DATA.templates) || [], logs = dLogs();
  const n = x => x + ' ' + plural(x, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń');
  const opts = [];
  if (last) opts.push(['last', 'Jak ostatnio: ' + last.title, weekday(last.date) + ' ' + ddmm(last.date) + ' · ' + n(last.list.length) + ' · kg z tamtego treningu']);
  tpls.forEach((t, i) => opts.push(['t' + i, 'Szablon: ' + t.name, 'Twój szablon · ' + n(t.ex.length) + ' · kg z historii']));
  opts.push(['empty', 'Pusty trening', 'Dodajesz ćwiczenia sam']);
  openSheet(`<h2 id="sheet-t">${auto ? 'Trening bez planu' : 'Nowa jednostka'}</h2><p class="sub">${auto ? esc(NAME || 'Klient') + ' nie ma dziś jednostki w planie. ' : ''}Od czego zaczynasz?</p>
    <div class="opts act" id="np">${opts.map(o => `<button type="button" class="opt" data-np="${o[0]}"><i aria-hidden="true">${ik(o[0] === 'empty' ? 'add' : o[0] === 'last' ? 'again' : 'copy')}</i><b>${esc(o[1])}</b><small>${esc(o[2])}</small></button>`).join('')}</div>
    <p class="sub">Trening trafi do planu jako Twoja jednostka (bieżący blok); przed zapisem poprawisz ćwiczenia, serie i kg.${tpls.length ? '' : ' Szablon zapiszesz z „⋯ → Zapisz jako szablon” w dowolnym treningu.'}</p>
    <button type="button" class="btn" data-close>${auto ? 'Nie teraz' : 'Anuluj'}</button>`);
  $('#np').onclick = e => { const b = e.target.closest('[data-np]'); if (!b) return; const k = b.dataset.np;
    closeSheet(); openOwn(null, k === 'empty' ? null : k === 'last' ? { title: last.title, list: last.list } : tplUnit(tpls[+k.slice(1)], logs)); };
}
function openTplSave(s0){
  const exs = PLAN.filter(r => r.week === cur.week && r.day === cur.day && !r.own).sort(byPos);
  const name0 = String(s0.title || '').slice(0, 40), have = ((DATA && DATA.templates) || []).map(t => t.name.toLowerCase());
  openSheet(`<h2 id="sheet-t">Zapisz jako szablon</h2><p class="sub">${esc(exs.map(e => e.name).join(' · '))}</p>
    <label class="fl">Nazwa szablonu<input id="tp-name" maxlength="40" value="${esc(name0)}"></label>
    <p class="hint" id="tps-same" hidden>Szablon o tej nazwie już jest: zapis go zastąpi.</p>
    <p class="sub">Zapisuję ćwiczenia, serie i powtórzenia. Kg dobierze się z historii klienta, który z niego trenuje. Szablony są wspólne dla wszystkich Twoich klientów.</p>
    <p class="hint" id="tps-err" role="alert" hidden></p>
    <button type="button" class="btn p" id="tps-ok">Zapisz szablon</button><button type="button" class="btn" data-close>Anuluj</button>`);
  const nm = $('#tp-name'), same = () => { $('#tps-same').hidden = have.indexOf(nm.value.trim().replace(/\s+/g, ' ').toLowerCase()) < 0; };
  nm.oninput = same; same();
  $('#tps-ok').onclick = () => {
    const err = t => { const x = $('#tps-err'); x.textContent = t; x.hidden = false; };
    if (!nm.value.trim()) return err('Wpisz nazwę szablonu.');
    if (navigator.onLine === false) return err('Bez sieci szablonu nie zapiszę.');
    const b = $('#tps-ok'); b.disabled = true; b.textContent = 'Zapisuję…';
    call('saveTemplate', { name: nm.value.trim(), ex: exs.map(e => ({ name: e.name, sets: e.sets, reps: String(e.reps), circuit: e.circuit || '', ...(e.tempo ? { tempo: e.tempo } : {}), ...(isEmom(e) ? { mode: 'EMOM' } : {}) })) })
      .then(list => { DATA.templates = list || []; try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {} closeSheet(); toast('Szablon zapisany.'); })
      .catch(e => { b.disabled = false; b.textContent = 'Zapisz szablon'; err(e.message); });
  };
}
function openOwn(unit, preset){   // preset (trening bez planu): {title, list: [{name, sets, reps, kg, c}]} = gotowa lista do poprawki
  const kgS = v => v === '' || v === null || v === undefined ? '' : typeof v === 'number' ? String(fmtKg(v)) : String(v);
  OWN = unit ? { week: unit.week, day: unit.day, date: unit.date, title: String(unit.title || '').replace(/^Własny( · )?/, ''), edit: true,
      list: unit.rows.slice().sort(byPos).map(r => ({ name: r.name, sets: r.sets, reps: String(r.reps), kg: r.kg === '' ? '' : String(fmtKg(r.kg)), old: true, c: r.circuit || '', tempo: r.tempo || '', mode: r.mode || '' })) }
    : { date: localDate(), title: preset ? String(preset.title || '').slice(0, 40) : '', list: preset ? preset.list.map(e => ({ name: e.name, sets: e.sets, reps: String(e.reps), kg: kgS(e.kg), c: e.c || '', tempo: e.tempo || '', mode: e.mode || '' })) : [], edit: false };
  OWN.pick = -1; OWN.ren = -1; PK = pkNew({ cls: 'ow-add', who: LIVE ? NAME : '' });
  const lv = LIVE && !OWN.edit;                                  // trener: nowa jednostka w planie klienta (bieżący blok)
  const tab = (k, t) => `<button type="button" role="tab" id="ow-t-${k}" data-owt="${k}" aria-controls="ow-p-${k}">${t}</button>`;
  openSheet(`<h2 id="sheet-t">${OWN.edit ? 'Dodaj ćwiczenie' : lv ? 'Nowa jednostka: ' + esc(NAME) : 'Własny trening'}</h2>
    ${OWN.edit ? '' : `${lv ? '' : '<p class="sub">Poza planem trenera. Trener go zobaczy.</p>'}
    <button type="button" class="ow-when" id="ow-when" aria-controls="ow-wh"></button>
    <div class="ow-wh" id="ow-wh" hidden><label class="fl">Dzień<input type="date" id="ow-date" value="${OWN.date}"></label>
      <label class="fl">Tytuł (opcjonalnie)<input id="ow-title" maxlength="40" placeholder="np. Ramiona" value="${esc(OWN.title)}"></label></div>`}
    <div class="ow-tabs" role="tablist" aria-label="Skład treningu">${tab('add', 'Dodaj ćwiczenia')}${tab('list', 'W treningu <i id="ow-n"></i>')}</div>
    <div class="ow-p" id="ow-p-add" role="tabpanel" aria-labelledby="ow-t-add"><input id="ow-q" autocomplete="off" aria-label="Szukaj ćwiczenia"><div id="ow-res" class="ow-res"></div></div>
    <div class="ow-p" id="ow-p-list" role="tabpanel" aria-labelledby="ow-t-list"><div id="ow-list"></div></div>
    <div class="ow-foot"><p class="hint" id="ow-err" role="alert" hidden></p><button type="button" class="btn ghost" data-close>Anuluj</button>
      <button type="button" class="btn p" id="ow-save">${OWN.edit ? 'Zapisz' : lv ? 'Zapisz i prowadź' : 'Zapisz i zacznij'}</button></div>`);
  const q = $('#ow-q');
  q.oninput = () => ownRes(q.value);
  if (!OWN.edit) { $('#ow-when').onclick = () => ownWhen($('#ow-wh').hidden); $('#ow-wh').oninput = () => ownWhen(true); ownWhen(false); }
  document.querySelectorAll('[data-owt]').forEach(b => {
    b.onclick = () => ownTab(b.dataset.owt);
    b.onkeydown = e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); const k = b.dataset.owt === 'add' ? 'list' : 'add'; ownTab(k); $('#ow-t-' + k).focus(); };
  });
  ownRes(''); ownList(); exnLoad(() => { const qq = $('#ow-q'); if (qq) ownRes(qq.value); });
  ownTab(preset ? 'list' : 'add');   // gotowa lista (szablon, „Jak ostatnio”): od razu to, co jest w treningu
  $('#ow-save').onclick = ownSave;
}
/* okno kreatora w dwóch zakładkach (30.12, wariant 1): „Dodaj ćwiczenia” (szukanie, z planu, partie) i „W treningu n” (lista z polami);
   dzień i tytuł w jednej linii, rozwijane; zapis przypięty na dole okna */
function ownTab(k){
  document.querySelectorAll('[data-owt]').forEach(b => { const on = b.dataset.owt === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('#ow-p-' + b.dataset.owt).hidden = !on; });
  $('#sheet-in').scrollTop = 0;
}
/** linia „Dziś, śr 30.12 · tytuł”; open = pola dnia i tytułu widoczne */
function ownWhen(open){
  const b = $('#ow-when'), d = $('#ow-date').value, t = $('#ow-title').value.trim();
  $('#ow-wh').hidden = !open; b.setAttribute('aria-expanded', open);
  b.innerHTML = `<b>${d ? (d === localDate() ? 'Dziś, ' : '') + weekday(d) + ' ' + ddmm(d) : 'Wybierz dzień'} · ${t ? esc(t) : 'bez tytułu'}</b><span>${open ? 'Gotowe' : ik('edit') + ' Zmień'}</span>`;
}
function ownRes(q){
  const box = $('#ow-res'), qi = $('#ow-q'); if (!box) return;
  if (qi) qi.placeholder = PK.reg ? 'szukaj w: ' + (EX_REGIONS.find(r => r.id === PK.reg) || {}).name : 'Szukaj, np. curl, przysiad, plank';
  if (PK.reg) box.innerHTML = pkList(PK, q);
  else if (!q.trim()) box.innerHTML = pkStart(PK);
  else {
    const res = exSearch(pkMine(), EXN.list, q, 12), exact = exExact(res, q);
    box.innerHTML = res.map(r => `<button type="button" class="opt ow-add" data-n="${esc(r.name)}">${exOptIn(r)}</button>`).join('') +
      (!exact ? `<button type="button" class="opt ow-add ow-new" data-n="${esc(q.trim().replace(/\s+/g, ' ').slice(0, 80))}">+ Dodaj „${esc(q.trim().slice(0, 80))}” jako nowe ćwiczenie</button>` : '') +
      (!res.length ? '<p class="sub">Nie ma takiego ćwiczenia w bazie. Możesz dodać je pod własną nazwą — trener podepnie film.</p>' : '');
  }
  pkBind(PK, box, () => ownRes($('#ow-q').value));
  document.querySelectorAll('.ow-add').forEach(b => b.onclick = () => {
    const n = b.dataset.n, last = PLAN.slice().reverse().find(r => r.name === n);
    const t = last ? tmOf(last.reps) : '';                                       // ostatnio na czas („30 s”) albo dystans („20 m”) → od razu ta jednostka
    OWN.list.push({ name: n, sets: last ? last.sets : 3, reps: last ? (t ? String(parseInt(last.reps)) : String(last.reps)) : '10', kg: last && last.kg !== '' ? String(fmtKg(last.kg)) : '', t });
    $('#ow-q').value = ''; $('#ow-err').hidden = true; ownRes(''); ownList(); toast('Dodano: ' + n + '.');
  });
}
/* ---------- kolejność i nazwa ćwiczenia (kreator i „Kolejność i nazwy”): strzałki ↑ ↓ (lib orderMove), ✎ = nazwa w miejscu ---------- */
/** strzałki pozycji i (grp = cały obwód); a = [{c, lock}] w kolejności listy */
const ordMvBtns = (a, i, grp, nm) => [-1, 1].map(d => `<button type="button" class="ow-mv" data-mv="${i}" data-d="${d}"${grp ? ' data-g="1"' : ''}${orderMove(a, i, d, grp) ? '' : ' disabled'} aria-label="${esc(nm)}: ${d < 0 ? 'wyżej' : 'niżej'}">${ik(d < 0 ? 'up' : 'down')}</button>`).join('');
const ordRenBtn = (i, nm) => `<button type="button" class="ow-mv ow-ed" data-ren-go="${i}" aria-label="Zmień nazwę: ${esc(nm)}">${ik('edit')}</button>`;
const ordNameIn = (i, nm) => `<div class="ow-nm"><input class="ow-ni" data-ren="${i}" maxlength="80" value="${esc(nm)}" aria-label="Nazwa ćwiczenia" autocomplete="off"><button type="button" class="ow-tm" data-ren-ok="${i}">OK</button></div>`;
/** st = {list: [{name, c, old | lock}], ren}; redraw = rysuje listę od nowa. Nazwa zmienia się od razu przy pisaniu, OK / Enter zamyka pole. */
function ordBind(box, st, redraw){
  const L = st.list;
  box.querySelectorAll('[data-ren-go]').forEach(b => b.onclick = () => {
    st.ren = +b.dataset.renGo; redraw();
    const inp = box.querySelector('input[data-ren]'); if (inp) { inp.focus(); inp.select(); }
  });
  const close = () => { st.ren = -1; redraw(); };
  box.querySelectorAll('input[data-ren]').forEach(inp => {
    inp.oninput = () => { L[+inp.dataset.ren].name = inp.value; const er = $('#ow-err') || $('#or-err'); if (er) er.hidden = true; };
    inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); if (inp.value.trim()) close(); } };
  });
  box.querySelectorAll('[data-ren-ok]').forEach(b => b.onclick = () => { if (String(L[+b.dataset.renOk].name).trim()) close(); });
  box.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
    const i = +b.dataset.mv, d = +b.dataset.d, grp = !!b.dataset.g;
    const r = orderMove(L.map((e, k) => ({ c: e.c, lock: !!(e.old || e.lock), k })), i, d, grp); if (!r) return;
    const moved = L[i], out = r.map(x => L[x.k]);
    L.splice(0, L.length, ...out); st.pick = -1; st.ren = -1; redraw();
    // fokus zostaje na tej samej strzałce przesuniętej pozycji (czytnik ekranu, klawiatura)
    const ni = L.indexOf(moved), sel = `[data-mv="${ni}"]${grp ? '[data-g]' : ':not([data-g])'}`;
    const f = box.querySelector(sel + `[data-d="${d}"]:not([disabled])`) || box.querySelector(sel + ':not([disabled])'); if (f) f.focus();
  });
}
const OWN_TM = { '': 'powtórzenia', s: 'na czas', m: 'dystans (m)' };   // przełącznik w kreatorze: kolejne dotknięcia (dystans od 3.12)
const OWN_LK = { kg: 'z ciężarem', bw: 'masa ciała', band: 'z gumą' };   // przełącznik ciężaru w kreatorze (kolejność = kolejne dotknięcia)
function ownList(){
  const box = $('#ow-list'), L = OWN.list, cnt = $('#ow-n');
  cnt.textContent = L.length; cnt.hidden = !L.length;
  // rodzaj obciążenia nowych ćwiczeń (kg / BW / guma): z wartości kg przy pierwszym rysowaniu, w polu sam kolor gumy
  L.forEach(e => { if (e.old || e.k) return; e.k = loadKind(e.kg); if (e.k === 'band') e.kg = bandOf(e.kg); else if (e.k === 'bw') e.kg = ''; });
  // kompleks z poprzednim: oba nowe (niezapisane), żadne na czas ani w obwodzie, nazwa mieści się w 80 znakach (limit Planu)
  const canJoin = i => { const a = L[i - 1], b = L[i]; return !!a && !a.old && !b.old && !a.t && !b.t && !a.c && !b.c && (a.name + ' + ' + b.name).length <= 80; };
  // obwód z poprzednim: to ćwiczenie nowe i jeszcze bez obwodu; poprzednie może być już zapisane (dopisanie do niezakończonego treningu), bez EMOM
  const canCirc = i => { const a = L[i - 1], b = L[i]; return !!a && !b.old && !b.c && !isEmom(a) && !isEmom(b); };
  const oldHead = i => { let j = i; while (L[j - 1] && L[j - 1].c === L[i].c) j--; return !!L[j].old; };   // obwód zaczyna zapisane ćwiczenie: „Rozłącz” przy nowym
  const first = i => L[i].c && !(L[i - 1] && L[i - 1].c === L[i].c), last = i => L[i].c && !(L[i + 1] && L[i + 1].c === L[i].c);
  const tagOf = i => { let j = i; while (L[j - 1] && L[j - 1].c === L[i].c) j--; return L[i].c + (i - j + 1); };
  const size = c => L.filter(e => e.c === c).length;
  const mvL = L.map(e => ({ c: e.c, lock: !!e.old }));                       // strzałki: zapisane (old) stoją
  const item = (e, i) => {
    const cx = isComplex(e.name), nm = (e.c ? tagOf(i) + ' · ' : '') + e.name;
    if (e.old) return `<div class="ow-it old"><b>${esc(nm)}</b><span>${e.mode ? 'EMOM · ' : ''}${esc(String(e.sets))} × ${esc(repsTxt(e.reps))}${e.kg ? ' · ' + esc(e.kg) + ' kg' : ''}</span></div>`;
    const link = canJoin(i) || canCirc(i);
    const open = !!e.op || OWN.pick === i;                                      // „⋯”: nazwa, kolejność, rodzaj, połączenie; bez tego tylko serie / powt. / kg
    return `<div class="ow-it ${e.c ? 'in' : ''}">${OWN.ren === i ? ordNameIn(i, e.name) : `<div class="ow-nm"><b>${esc(nm)}</b>${open ? ordRenBtn(i, e.name) + ordMvBtns(mvL, i, false, e.name) : ''}<button type="button" class="ow-op" data-op="${i}" aria-expanded="${open}" aria-label="Więcej: ${esc(e.name)}">${ik('more')}</button></div>`}
        ${e.c ? '' : `<label>${isEmom(e) ? 'rundy' : 'serie'}<input inputmode="numeric" data-i="${i}" data-f="sets" value="${esc(String(e.sets))}"></label>`}
        <label>${e.t === 'm' ? 'metry' : e.t ? 'sek.' : 'powt.'}<input ${e.t ? 'inputmode="numeric" ' : ''}${cx ? 'placeholder="1+1" ' : ''}data-i="${i}" data-f="reps" value="${esc(e.reps)}"></label>
        ${e.k === 'bw' ? '<label>kg<input value="BW" disabled aria-label="masa ciała"></label>' : e.k === 'band' ? `<label>guma<input data-i="${i}" data-f="kg" value="${esc(e.kg)}" placeholder="kolor"></label>` : `<label>kg<input inputmode="decimal" data-i="${i}" data-f="kg" value="${esc(e.kg)}" placeholder="—"></label>`}
        <button type="button" class="ow-rm" data-rm="${i}" aria-label="Usuń ${esc(e.name)}">${ik('trash')}</button>
        ${open ? `<div class="ow-row">${cx ? `<span class="ow-tag">kompleks</span><button type="button" class="ow-tm" data-split="${i}" aria-label="Rozłącz kompleks ${esc(e.name)}">Rozłącz</button>`
          : `<button type="button" class="ow-tm" data-tm="${i}" aria-pressed="${!!e.t}" aria-label="${esc(e.name)}: ${OWN_TM[e.t || '']}, dotknij, aby zmienić">${e.t === 's' ? ik('timer') + ' ' : ''}${OWN_TM[e.t || '']}</button>`}
          <button type="button" class="ow-tm" data-lk="${i}" aria-label="${esc(e.name)}: ciężar ${OWN_LK[e.k || 'kg']}, dotknij, aby zmienić">${OWN_LK[e.k || 'kg']}</button>
          ${e.c || e.t || /^\s*EMOM\b/i.test(e.name) ? '' : `<button type="button" class="ow-tm" data-em="${i}" aria-pressed="${!!e.mode}" aria-label="${esc(e.name)}: EMOM, runda co minutę">EMOM</button>`}
          ${e.c && oldHead(i) ? `<button type="button" class="ow-tm" data-unlink="${i}" aria-label="Rozłącz ${esc(e.name)} z obwodu ${esc(e.c)}">Rozłącz</button>` : ''}
          ${link ? `<button type="button" class="ow-tm" data-link="${i}" aria-expanded="${OWN.pick === i}" aria-label="Połącz ${esc(e.name)} z poprzednim: ${esc(L[i - 1].name)}">${ik('link')} Połącz z poprzednim</button>` : ''}</div>
        ${link && OWN.pick === i ? `<div class="ow-ch">${canJoin(i) ? `<button type="button" class="opt" data-join="${i}"><b>Kompleks</b><small>Jedno po drugim bez odkładania ciężaru. Jedno ćwiczenie „A + B”, powt. „1+1”.</small></button>` : ''}
          ${canCirc(i) ? `<button type="button" class="opt" data-circ="${i}"><b>Obwód / superseria</b><small>Na zmianę: po serii jednego od razu następne, przerwa po całej rundzie.</small></button>` : ''}</div>` : ''}` : ''}</div>`;
  };
  box.innerHTML = !L.length ? '<p class="sub">Jeszcze nic. Dodaj pierwsze ćwiczenie w zakładce obok.</p>'
    : L.map((e, i) => (first(i) && size(e.c) > 1 ? `<div class="ow-grp"><div class="ow-gh k"><b>${size(e.c) === 2 ? 'Superseria' : 'Obwód'} ${esc(e.c)} · na zmianę</b>` +
        (e.old ? `<span class="sub">${esc(String(e.sets))} rundy</span>` : `<label>rundy<input inputmode="numeric" data-rounds="${esc(e.c)}" value="${esc(String(e.sets))}" aria-label="Rundy obwodu ${esc(e.c)}"></label>
        <button type="button" class="ow-tm" data-uncirc="${esc(e.c)}" aria-label="Rozłącz obwód ${esc(e.c)}">Rozłącz</button><span class="ow-mvs">${ordMvBtns(mvL, i, true, (size(e.c) === 2 ? 'superseria ' : 'obwód ') + e.c)}</span>`) + '</div>' : '') +
      item(e, i) + (last(i) && size(e.c) > 1 ? '</div>' : '')).join('');
  box.querySelectorAll('input[data-i]').forEach(inp => inp.oninput = () => { L[+inp.dataset.i][inp.dataset.f] = inp.value; $('#ow-err').hidden = true; });
  box.querySelectorAll('input[data-rounds]').forEach(inp => inp.oninput = () => { L.forEach(e => { if (e.c === inp.dataset.rounds && !e.old) e.sets = inp.value; }); $('#ow-err').hidden = true; });
  box.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { const i = +b.dataset.op, open = L[i].op || OWN.pick === i; if (OWN.pick === i) OWN.pick = -1; L[i].op = !open; ownList(); const f = box.querySelector(`[data-op="${i}"]`); if (f) f.focus(); });
  box.querySelectorAll('[data-lk]').forEach(b => b.onclick = () => {             // ciężar: kg → masa ciała → guma → kg
    const e = L[+b.dataset.lk], ks = Object.keys(OWN_LK), k = ks[(ks.indexOf(e.k || 'kg') + 1) % ks.length];
    if (e.k !== 'bw') e['kg_' + (e.k || 'kg')] = e.kg; e.k = k; e.kg = k === 'bw' ? '' : e['kg_' + k] || ''; ownList();
  });
  box.querySelectorAll('[data-tm]').forEach(b => b.onclick = () => {             // powtórzenia → na czas → dystans → powtórzenia: domyślnie 10 powt. / 30 s / 20 m
    const e = L[+b.dataset.tm], ks = Object.keys(OWN_TM), was = e.t || '', k = ks[(ks.indexOf(was) + 1) % ks.length], DEF = { '': '10', s: '30', m: '20' };
    e.t = k; if (String(e.reps).trim() === DEF[was] || !/^\d+$/.test(String(e.reps).trim())) e.reps = DEF[k];
    ownList();
  });
  box.querySelectorAll('[data-em]').forEach(b => b.onclick = () => { const i = +b.dataset.em; L[i].mode = L[i].mode ? '' : 'EMOM'; ownList(); const f = box.querySelector(`[data-em="${i}"]`); if (f) f.focus(); });   // EMOM = tryb ćwiczenia, nie osobna nazwa
  const redo = () => { OWN.pick = -1; OWN.list = circuitTidy(OWN.list); ownList(); };
  const circ = i => { const a = L[i - 1]; if (!a.c) a.c = circuitLetter(L); L[i].c = a.c; redo(); };   // dołącz do obwodu poprzedniego albo załóż nowy (litera od razu, przed zapisem)
  box.querySelectorAll('[data-link]').forEach(b => b.onclick = () => {          // jedna możliwość (tylko obwód) = od razu; dwie = wybór Kompleks / Obwód
    const i = +b.dataset.link;
    if (!canJoin(i) && canCirc(i)) return circ(i);
    OWN.pick = OWN.pick === i ? -1 : i; $('#ow-err').hidden = true; ownList();
  });
  box.querySelectorAll('[data-join]').forEach(b => b.onclick = () => { const i = +b.dataset.join; L.splice(i - 1, 2, ownJoin(L[i - 1], L[i])); redo(); });
  box.querySelectorAll('[data-split]').forEach(b => b.onclick = () => { const i = +b.dataset.split, c = L[i].c || ''; L.splice(i, 1, ...ownSplit(L[i]).map(e => Object.assign(e, { c }))); redo(); });
  box.querySelectorAll('[data-circ]').forEach(b => b.onclick = () => circ(+b.dataset.circ));
  box.querySelectorAll('[data-unlink]').forEach(b => b.onclick = () => { L[+b.dataset.unlink].c = ''; redo(); });
  box.querySelectorAll('[data-uncirc]').forEach(b => b.onclick = () => { L.forEach(e => { if (e.c === b.dataset.uncirc && !e.old) e.c = ''; }); redo(); });
  box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { L.splice(+b.dataset.rm, 1); OWN.ren = -1; redo(); });
  ordBind(box, OWN, ownList);
}
function ownSave(){
  const err = (t, tab = 'list') => { ownTab(tab); $('#toast').style.display = 'none'; const e = $('#ow-err'); e.textContent = t; e.hidden = false; };   // błąd otwiera zakładkę, w której się go poprawia
  // otwarty wybór „Kompleks / Obwód” = klient chciał połączyć, a nie wybrał jak (28.11: superseria Marcina zapisała się bez litery)
  if (OWN.pick >= 0) return err('Wybierz, jak połączyć ' + OWN.list[OWN.pick].name + ' z poprzednim: Kompleks albo Obwód / superseria.');
  OWN.list = circuitTidy(OWN.list);
  if (!OWN.list.length) return err('Dodaj co najmniej jedno ćwiczenie.', 'add');
  OWN.list.forEach(e => { if (!e.old) e.name = String(e.name).trim().replace(/\s+/g, ' ').slice(0, 80); });
  if (OWN.list.some(e => !e.name)) { OWN.ren = OWN.list.findIndex(e => !e.name); ownList(); return err('Wpisz nazwę ćwiczenia.'); }
  if (OWN.list.some(e => !(+e.sets >= 1 && +e.sets <= SETS_MAX) || !String(e.reps).trim())) return err('Przy każdym ćwiczeniu wpisz serie (1–' + SETS_MAX + ') i powtórzenia albo czas.');
  if (OWN.list.some(e => e.t && !e.old && !(parseInt(e.reps) > 0))) return err(OWN.list.some(e => e.t === 'm' && !e.old && !(parseInt(e.reps) > 0)) ? 'Przy dystansie wpisz liczbę metrów.' : 'Przy ćwiczeniu na czas wpisz liczbę sekund.');
  if (OWN.list.some(e => !e.old && !e.t && isComplex(e.name) && !complexRepsOk(e.name, e.reps))) return err('W kompleksie wpisz powtórzenia każdej części, np. 1+2, a kilka rund bez odkładania jako (1+2)x3.');
  if (!OWN.edit) {
    const d = $('#ow-date').value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { ownWhen(true); return err('Wybierz dzień.'); }
    OWN.date = d; OWN.title = $('#ow-title').value.trim(); OWN.week = ownWeek(PLAN, d); OWN.day = LIVE ? TL.liveNextDay(PLAN) : ownNextDay(PLAN, OWN.week);
  }
  const u = { week: OWN.week, day: OWN.day, date: OWN.date, title: OWN.title,
    exercises: OWN.list.map(e => ({ name: e.name, sets: +e.sets, reps: e.t && !e.old ? parseInt(e.reps) + (e.t === 'm' ? ' m' : ' s') : String(e.reps).trim(), kg: e.old ? String(e.kg || '').trim() : loadKg(e.k, e.kg), ...(e.c ? { circuit: e.c } : {}), ...(e.tempo ? { tempo: e.tempo } : {}), ...(e.mode ? { mode: e.mode } : {}) })) };
  applyOwn(u, true);
  send('addOwnUnit', u).catch(() => {});
  closeSheet();
  HOME = null; cur.week = u.week; cur.day = u.day; TAB = 'trening'; WK = null; render(); window.scrollTo(0, 0);
  toast(OWN.edit ? 'Dodano do treningu.' : LIVE ? 'Nowa jednostka w planie.' : 'Własny trening gotowy.');
}
/* Samsung Internet z trybem ciemnym przyciemnia aplikację po swojemu (czarny nagłówek, szare karty): podpowiedź, żeby otworzyć ją w Chrome; „Rozumiem” chowa ją na stałe (sb_<klucz>) */
const SBK = 'sb_' + KEY;
function sbNote(){
  if (!/SamsungBrowser/i.test(navigator.userAgent)) return '';
  try { if (localStorage.getItem(SBK)) return ''; } catch (e) {}
  return `<section class="sbnote" role="note"><b>Kolory mogą być zmienione przez przeglądarkę</b>
    <span>Samsung Internet w trybie ciemnym przyciemnia aplikację po swojemu. Najlepiej otwórz link od trenera w Chrome i stamtąd dodaj aplikację do ekranu głównego.</span>
    <button type="button" class="btn sm" id="sb-ok">Rozumiem</button></section>`;
}
/** ćwiczenia bieżącej jednostki z naniesioną zamianą i pominięciem */
/* ---------- obwód / superseria na Treningu: ramka, „Teraz / Potem”, przerwa po rundzie ---------- */
let CIRC = [];                                                                // grupy bieżącej jednostki (circuitGroups)
const grpOf = o => CIRC.find(g => g.orders.includes(+o));
const grpState = g => circuitState(g.orders.map(o => { const w = work(o), c = document.querySelector(`.card[data-card="${o}"]`);
  return { order: o, sets: c && c.classList.contains('skip') ? 0 : w.length, done: w.filter(r => r.dataset.st).length }; }));
const grpTag = (g, o) => g.id + (g.orders.indexOf(o) + 1);
function grpDraw(id){
  const g = CIRC.find(x => x.id === id), box = document.querySelector(`.grp[data-grp="${id}"]`); if (!g || !box) return null;
  const st = grpState(g), nm = o => { const c = document.querySelector(`.card[data-card="${o}"] .cn`); return grpTag(g, o) + ' · ' + (c ? c.textContent : ''); };
  box.querySelector('.grp-r').textContent = st.done ? 'zrobione ✓' : 'runda ' + st.round + ' z ' + st.rounds + (GRO.mode === 'every' ? ' · co ' + fmtClock(GRO.every) : ' · przerwa po rundzie');
  box.querySelector('.grp-now').innerHTML = st.done ? 'Wszystkie rundy zrobione.' : 'Teraz: <b>' + esc(nm(st.next)) + '</b>.' + (st.after ? ' Potem ' + esc(nm(st.after)) + '.' : ' Potem przerwa.');
  document.querySelectorAll('.set.nowrow').forEach(r => { if (grpOf(r.dataset.o) === g) r.classList.remove('nowrow'); });
  const row = st.next && work(st.next).find(r => !r.dataset.st); if (row) row.classList.add('nowrow');
  const gs = box.querySelector('.gs'); if (gs) gs.hidden = st.done;
  gfDraw();
  return { st, row };
}
/** po zaliczonej serii w obwodzie: koniec rundy → przerwa, inaczej bez przerwy i przejście do następnego ćwiczenia */
function grpAfter(ex){
  const g = grpOf(ex.order), d = g && grpDraw(g.id); if (!d) return;
  if (d.st.fresh) {
    const k = grpKey(g), sec = d.st.done ? GRO.rest : circuitBreak(GRO, GRT && GRT.k === k ? GRT.t0 : 0, Date.now());
    if (sec < 1) { stopRest(); GRT = { k, t0: Date.now() }; beep(2, 988, 0.2); vib([250, 120, 250]); toast('Runda ' + d.st.round + ' od razu: poprzednia trwała ponad ' + fmtClock(GRO.every) + '.'); gfDraw(); return; }
    startRest(ex, sec, grpName(g) + (d.st.done ? '' : ' · przed rundą ' + d.st.round));
    if (!d.st.done) REST.g = k;
    gfDraw(); return;
  }
  if (REST && REST.g === grpKey(g)) stopRest();               // seria zapisana w trakcie przerwy: runda już trwa
  if (GF) return;                                             // pełny ekran sam pokazuje następne ćwiczenie
  if (d.row && +d.row.dataset.o !== ex.order) setTimeout(() => {
    setFold(+d.row.dataset.o, false);
    d.row.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' });
  }, 350);
}
/* ---------- superseria / obwód na pełnym ekranie (27.12, docs/zmiany/2026-12-27-superseria-pelny-ekran.md): lista ćwiczeń rundy z podświetlonym bieżącym,
   ocena = zapis serii i następne ćwiczenie, po rundzie zegar. Zegar: stała przerwa albo „runda co n min” (lib circuitBreak); przerwę liczy zwykłe REST.
   Ekran nie ma własnego stanu serii: rysuje się z wierszy kart po każdym zapisie (grpDraw), jak EMOM. ---------- */
const GROK = 'gro_' + KEY;
let GRO = (() => { try { return circuitOpt(JSON.parse(localStorage.getItem(GROK) || 'null')); } catch (e) { return circuitOpt(null); } })();   // {mode, rest, every}, pamięć telefonu
let GRT = null;                                                               // początek bieżącej rundy {k: tydz|jedn|litera, t0}
let GF = null;                                                                // otwarty pełny ekran {k, id, fix: 'nr|seria' poprawianej serii, tap}
const grpKey = g => cur.week + '|' + cur.day + '|' + g.id;
const grpName = g => (g.orders.length === 2 ? 'Superseria ' : 'Obwód ') + g.id;
/** w ramce obwodu: wejście na pełny ekran i wybór zegara */
const gsHtml = g => `<div class="gs" data-gs="${g.id}"><button type="button" class="btn go gs-go">${ik('play')} Prowadź ${g.orders.length === 2 ? 'superserię' : 'obwód'}</button>
    <div class="gs-o" role="group" aria-label="Zegar rundy"><div class="gs-sg">${[['rest', 'Przerwa'], ['every', 'Runda co']].map(([m, t]) => `<button type="button" data-gsm="${m}" aria-pressed="${GRO.mode === m}">${t}</button>`).join('')}</div>
      <div class="gs-t"><button type="button" data-gsd="-1" aria-label="Krócej">−</button><b aria-live="polite">${fmtClock(GRO[GRO.mode])}</b><button type="button" data-gsd="1" aria-label="Dłużej">+</button></div></div></div>`;
function gsBind(){
  const set = o => {
    GRO = o; try { localStorage.setItem(GROK, JSON.stringify(GRO)); } catch (e) {}
    document.querySelectorAll('.gs').forEach(x => {
      x.querySelectorAll('[data-gsm]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.gsm === GRO.mode)));
      x.querySelector('.gs-t b').textContent = fmtClock(GRO[GRO.mode]);
    });
    CIRC.forEach(g => grpDraw(g.id));
  };
  document.querySelectorAll('[data-gsm]').forEach(b => b.onclick = () => set(circuitOpt(Object.assign({}, GRO, { mode: b.dataset.gsm }))));
  document.querySelectorAll('[data-gsd]').forEach(b => b.onclick = () => set(circuitStep(GRO, +b.dataset.gsd)));
  document.querySelectorAll('.gs-go').forEach(b => b.onclick = () => gfOpen(b.closest('.gs').dataset.gs));
}
function gfOpen(id){
  const g = CIRC.find(x => x.id === id); if (!g) return;
  const k = grpKey(g), st = grpState(g);
  audioUnlock(); askNotify(); wake(true); markStart();
  if (REST && REST.g !== k) stopRest();                                       // przerwa po poprzednim ćwiczeniu kończy się startem superserii
  if (!REST && st.fresh && !(GRT && GRT.k === k)) GRT = { k, t0: Date.now() };
  GF = { k, id, fix: '', tap: 0 }; gfDraw();
  const b = $('#emfs [data-emrate], #emfs .ef-ok'); if (b) b.focus({ preventScroll: true });
}
function gfDraw(){
  if (!GF) return;
  const g = CIRC.find(x => x.id === GF.id);
  if (!g || grpKey(g) !== GF.k) { emClose(); return; }
  let fs = $('#emfs');
  if (!fs) { document.body.insertAdjacentHTML('beforeend', '<div id="emfs" role="dialog" aria-modal="true"></div>'); fs = $('#emfs'); document.body.classList.add('emfs-on'); }
  fs.setAttribute('aria-label', grpName(g) + ' na pełnym ekranie');
  const st = grpState(g), L = g.orders.map(o => ({ o, ex: unitEx(o), tag: grpTag(g, o), rows: st.rounds && !document.querySelector(`.card[data-card="${o}"].skip`) ? work(o) : [] }));
  const fx = GF.fix ? L.flatMap(x => x.rows).find(r => r.dataset.o + '|' + r.dataset.s === GF.fix && r.dataset.st) || null : null;
  const rest = REST && REST.g === GF.k && !fx, nx = st.next ? work(st.next).find(r => !r.dataset.st) : null, at = fx || (rest ? null : nx);
  const me = at && L.find(x => x.o === +at.dataset.o), ri = fx ? me.rows.indexOf(fx) : st.round - 1, oly = !!at && !!at.querySelector('.lt');
  const segOf = r => !r ? 'off' : r === fx ? emomSegs([r.dataset])[0] + ' sel' : r.dataset.st ? emomSegs([r.dataset])[0] : r === nx ? 'now' : '';
  const nm = x => esc(x.ex ? x.ex.name : ''), id = r => r.dataset.o + '|' + r.dataset.s, txt = r => esc(rowTxt(r) || [rowReps(r) || (r.querySelector('.reps') || { dataset: {} }).dataset.rr || '–', rowUnit(r) || 'powt.'].join(' '));
  const seg = `<div class="ef-seg gf-seg" style="--n:${st.rounds}" role="group" aria-label="Rundy">${Array.from({ length: st.rounds }, (_, i) => `<span style="--k:${L.length}">${L.map(x => { const r = x.rows[i], c = segOf(r);
    return r && r.dataset.st ? `<button type="button" data-gfx="${id(r)}" aria-label="Popraw: runda ${i + 1}, ${x.tag}, ${txt(r)}"><i class="${c}"></i></button>` : `<i class="${c}"></i>`; }).join('')}</span>`).join('')}</div>`;
  const step = (c, d, t, big, unit) => `<div><button type="button" data-gfv="${c}" data-d="${-d}" aria-label="${t}: ${fmtKg(d)} mniej">−${fmtKg(d)}</button>${big}<button type="button" data-gfv="${c}" data-d="${d}" aria-label="${t}: ${fmtKg(d)} więcej">+${fmtKg(d)}</button></div>`;
  const panel = x => {
    const kg = rowVal(at, '.kg'), n = num(kg), sk = stepFor(x.ex), u = rowUnit(at), ru = { s: 5, m: 5 }[u] || 1, i = at.querySelector('.reps');
    const kgBox = kg !== '' && !isNum(n) ? `<p class="gf-bw">${loadKind(kg) === 'bw' ? 'masa ciała' : esc(kg)}</p>`
      : step('kg', sk, 'Ciężar', `<button type="button" class="skb" aria-label="${esc(kg || 'brak')} kg, skok ${fmtKg(sk)} kg: zmień skok"><b>${kg === '' ? '–' : esc(fmtKg(n))}<small>kg</small></b>${stepLink(x.ex)}</button>`);
    const one = (c, t, l) => step(c, ru, t, `<p><b>${esc(rowVal(at, '.' + c) || i.dataset.rr || '–')}<small>${l}</small></b></p>`);
    const cx = at.querySelector('.cx') && cxNow(at, x.ex), cn = cx && cxNames(x.ex.name, cx.p.length), cxB = (c, v, l) => step(c, 1, l, `<p><b>${v}</b><small>${esc(l)}</small></p>`);
    const lab = u || 'powt.', reps = cx ? cx.p.map((v, j) => cxB('cx' + j, v, cn[j])).join('') + cxB('cxn', '×' + cx.n, 'Rundy w serii') : at.querySelector('.sdl') ? one('sdl', 'Lewa strona', lab + ' L') + one('sdr', 'Prawa strona', lab + ' P') : one('reps', { s: 'Sekundy', m: 'Metry', min: 'Minuty' }[u] || 'Powtórzenia', lab);
    return `<div class="gf-i on" aria-current="step"><span>${x.tag}</span><b>${nm(x)}</b><div class="gf-v">${kgBox}${reps}${!at.dataset.st && at.querySelector('.stw') ? `<button type="button" class="ef-go gf-stw">${ik('play')} Stoper</button>` : ''}</div></div>`;
  };
  const list = `<div class="gf-l">${L.map(x => {
    const r = x.rows[ri]; if (at && r === at) return panel(x);
    const c = !r ? 'off' : r.dataset.st ? 'dn' : r === nx ? 'nx' : '', body = `<span>${x.tag}</span><b>${nm(x)}</b><i>${!r ? (x.rows.length ? 'bez tej rundy' : 'pominięte') : (r.dataset.st === 'x' ? '✖ ' : r.dataset.st ? '✓ ' : '') + txt(r)}</i>`;
    return c === 'dn' ? `<button type="button" class="gf-i dn${r.dataset.st === 'x' ? ' x' : ''}" data-gfx="${id(r)}">${body}</button>` : `<div class="gf-i ${c}">${body}</div>`;
  }).join('')}</div>`;
  const mn = (a, b) => `<div class="ef-mn"><span>${a}</span><span>${b}</span></div>`, head = `<div class="ef-h"><b>${grpName(g)}</b><button type="button" class="ef-x">${ik('close')} Zmniejsz</button></div>`;
  const every = GRO.mode === 'every' && GRT && GRT.k === GF.k && !fx, y = fs.scrollTop;
  if (fx) {
    fs.className = 'gf';
    fs.innerHTML = head + mn('Poprawiasz', `runda <b>${ri + 1}</b> z ${st.rounds}`) + seg + list + fsRates(oly, rowRate(fx)) + '<button type="button" class="ef-go gf-back">Wróć bez zmiany oceny</button>';
  } else if (st.done) {
    fs.className = 'gf end';
    const sum = x => { const w = x.rows.filter(r => r.dataset.st), kg = emomKg(w.map(r => num(rowVal(r, '.kg')))) || (w[0] ? esc(rowVal(w[0], '.kg')) : ''), u = w[0] && rowUnit(w[0]); return w.length ? [kg, w.map(r => esc(rowReps(r) || '–')).join('/') + (u ? ' ' + u : '')].filter(Boolean).join(' × ') : 'pominięte'; };
    fs.innerHTML = head + mn('Koniec', `<b>${st.rounds}</b> z ${st.rounds}`) + seg + `<div class="gf-l"><p class="gf-end">${grpName(g)} zrobion${g.orders.length === 2 ? 'a' : 'y'}</p>${L.map(x => `<div class="gf-i"><span>${x.tag}</span><b>${nm(x)}</b><i>${sum(x)}</i></div>`).join('')}</div><button type="button" class="ef-ok">Gotowe</button>`;
  } else if (rest) {
    fs.className = 'gf rest';
    fs.innerHTML = head + mn(GRO.mode === 'every' ? 'Odpoczynek' : 'Przerwa', `przed rundą <b>${st.round}</b> z ${st.rounds}`) + seg + `<div class="ef-clk" aria-live="off"></div><div class="ef-bar"><i></i></div>${list}
      <div class="gf-2"><button type="button" class="ef-go" data-gfr="-15">−15 s</button><button type="button" class="ef-go" data-gfr="15">+15 s</button></div><button type="button" class="ef-ok" data-gfr="0">Zacznij rundę ${st.round}</button>`;
  } else {
    fs.className = 'gf';
    const af = L.find(x => x.o === st.after);
    fs.innerHTML = head + mn(`Runda <b>${st.round}</b> z ${st.rounds}`, every ? 'następna za <b class="gf-t"></b>' : 'potem ' + (af ? af.tag : st.round < st.rounds ? 'przerwa' : 'koniec')) + seg + list + fsRates(oly, null);
  }
  fs.scrollTop = y; gfTick();
  const again = sel => { const b = fs.querySelector(sel); if (b) b.focus({ preventScroll: true }); };
  fs.querySelector('.ef-x').onclick = emClose;
  fs.querySelectorAll('[data-gfx]').forEach(b => b.onclick = () => { GF.fix = b.dataset.gfx; gfDraw(); again('[data-emrate]'); });
  fs.querySelectorAll('[data-gfr]').forEach(b => b.onclick = () => { if (+b.dataset.gfr) { restAdd(+b.dataset.gfr); gfTick(); } else restAdd(0); });
  const back = fs.querySelector('.gf-back'); if (back) back.onclick = () => { GF.fix = ''; gfDraw(); };
  const ok = fs.querySelector('.ef-ok:not([data-gfr])'); if (ok) ok.onclick = emClose;
  const skb = fs.querySelector('.skb'); if (skb) skb.onclick = () => openStep(me.ex, gfDraw);
  const sw = fs.querySelector('.gf-stw'); if (sw) sw.onclick = () => stwOpen(me.ex, at.dataset.s);
  fs.querySelectorAll('[data-gfv]').forEach(b => b.onclick = () => {
    const c = b.dataset.gfv, d = +b.dataset.d;
    if (/^cx/.test(c)) { cxStep(at, me.ex, c.slice(2), d); at.querySelector('.reps').dispatchEvent(new Event('change', { bubbles: true })); gfDraw(); again(`[data-gfv="${c}"][data-d="${b.dataset.d}"]`); return; }
    const i = at.querySelector('.' + c), v = num(rowVal(at, '.' + c)), rr = (i.dataset.rr || '').split('–').map(num);
    // puste powtórzenia przy zakresie „8–12”: pierwsze dotknięcie ustawia brzeg zakresu
    i.value = fmtKg(c === 'kg' ? stepKg(isNum(v) ? v : 0, d) : isNum(v) ? Math.max(0, v + d) : rr.length === 2 ? (d < 0 ? rr[0] : rr[1]) : Math.max(0, d));
    i.classList.remove('ph'); i.dispatchEvent(new Event('change', { bubbles: true }));
    gfDraw(); again(`[data-gfv="${c}"][data-d="${b.dataset.d}"]`);
  });
  fs.querySelectorAll('[data-emrate]').forEach(b => b.onclick = () => {
    if (!fx && Date.now() - GF.tap < EM_TAP) return;                          // drugie dotknięcie tej samej oceny nie zapisuje następnego ćwiczenia
    const i = at.querySelector('.reps');
    if (b.dataset.emrate !== 'X' && i && i.dataset.rr && !rowVal(at, '.reps')) { toast('Ustaw liczbę powtórzeń przyciskiem − albo + (plan ' + i.dataset.rr + ').'); return; }
    GF.tap = Date.now(); GF.fix = '';
    fsSave(at, b.dataset.emrate, oly); gfDraw();
  });
}
/** sam zegar pełnego ekranu: przerwa albo czas do następnej rundy (po czasie „zaraz”: runda czeka na ocenę ostatniego ćwiczenia) */
function gfTick(){
  const fs = GF && $('#emfs'); if (!fs) return;
  const c = fs.querySelector('.ef-clk'), t = fs.querySelector('.gf-t');
  if (c && REST) { const left = Math.max(0, (REST.end - Date.now()) / 1000); c.textContent = fmtClock(left); fs.classList.toggle('last', left <= REST_END); fs.querySelector('.ef-bar i').style.width = Math.min(100, 100 * left / REST.total) + '%'; }
  if (t && GRT) { const left = (GRT.t0 - Date.now()) / 1000 + GRO.every; t.textContent = left > 0 ? fmtClock(left) : 'zaraz'; }
}
setInterval(gfTick, 250);
const curExs = () => PLAN.filter(r => r.week === cur.week && r.day === cur.day).sort(byPos).map(withSwap).map(withSkip);
/** notatka trenera do całej jednostki (Plan.uwagi_jedn, pierwszy wiersz z treścią) */
function unoteCard(exs){
  const r = exs.slice().sort(byPos).find(x => String(x.unote || '').trim());
  return r ? `<section class="unote" id="unote" aria-label="Notatka trenera do tego treningu"><h3>${ik('edit')} ${unitWord('Od trenera do tego treningu', 'Twoja notatka do tej jednostki')}</h3><p>${esc(String(r.unote).trim())}</p></section>` : '';
}
/** „Dodaj ćwiczenie” w otwartej jednostce: 'own' = własny trening (kreator openOwn), 'edit' = zmiany klienta / tryb „Prowadź” w jednostce trenera (openAdd), '' = brak */
function addKind(s0, open){
  if (!s0 || sessDone(cur.week, cur.day)) return '';
  if (s0.led && !LIVE) return '';                                     // trening z trenerem (P): klient tylko dopisuje serie
  if (s0.own) return ownOn() ? 'own' : '';
  return EDIT && open ? 'edit' : '';
}
/** duży przycisk pod listą ćwiczeń (id own-add / ed-add zostają dla testów i fxDraw) */
const addBtn = k => `<button type="button" class="addx own-add" id="${k === 'own' ? 'own-add' : 'ed-add'}"><i aria-hidden="true">${ik('add')}</i><span><b>Dodaj ćwiczenie</b><small>${k === 'own' ? 'z bazy albo własne · możesz dodawać w trakcie' : 'z bazy albo własne'}</small></span></button>`;
function addGo(){
  const s0 = curExs()[0];
  if (s0 && s0.own) openOwn(units(PLAN).find(u => u.week === cur.week && u.day === cur.day)); else openAdd();
}
function renderTrening(){
  if (!PLAN.some(r => r.week === cur.week && r.day === cur.day)) pickDefault();
  if (HOME && (HOME.w !== cur.week || HOME.d !== cur.day)) HOME = null;   // otwarta inna jednostka (Plan, Postęp, pasek tygodnia)
  if (HOME) { if (homeGo()) return renderHome(homeData()); HOME = null; }
  const exs = curExs();
  if (!exs.length) {
    head(NAME, 'Trening');
    $('#main').innerHTML = ownOn()
      ? '<section class="card first noplan"><div class="cn">Jeszcze nie masz planu</div><p class="sub">Trener doda go wkrótce. Do tego czasu możesz zrobić własny trening: wybierasz ćwiczenia i zapisujesz serie jak zwykle, a trener je widzi.</p>' +
        '<button type="button" class="btn p" id="own-first">+ Własny trening</button></section>'
      : emptyCard('plan', 'Jeszcze nie masz planu', 'Trener doda go wkrótce. Gdy plan będzie gotowy, zobaczysz go tutaj.', ['id="es-again"', 'Sprawdź ponownie']);
    const f = $('#own-first'); if (f) f.onclick = () => openOwn(null);
    const a = $('#es-again'); if (a) a.onclick = () => { a.disabled = true; refreshData().then(() => { if (!PLAN.length) toast('Planu jeszcze nie ma.'); }).catch(() => { a.disabled = false; toast('Brak sieci. Spróbuj za chwilę.'); }); };
    return;
  }
  const s0 = exs[0], skipU = !sessDone(cur.week, cur.day) && exs.some(x => x.uskip) ? (exs.find(x => x.uskip) || {}).uskip : '';
  const ro = !!skipU && !LIVE;                                       // pominięty przez trenera: klient tylko ogląda
  const ledC = !!s0.led && !LIVE;                                    // trening z trenerem (P…): klient dopisuje swoje serie, serie trenera stoją (🔒, ledSetErr_ w Code.gs)
  head(weekLabel(cur.week) + ' · ' + window.TL.dayLabel(cur.day, s0.title) + (!s0.win ? ' · ' + weekday(s0.date) + ' ' + ddmm(s0.date) : sessDone(cur.week, cur.day) ? ' · ' + weekday(curDate()) + ' ' + ddmm(curDate()) : '') + (sessDone(cur.week, cur.day) ? ' · zrobiona\u00a0✓' : ''),
    s0.title || cur.day,
    `<span>Czas <b class="clock">${clockText()}</b></span><span>Serie <b id="st-sets"></b></span><span>${TONW()} <b id="st-ton"></b> kg</span>`,
    (SIMPLE ? '' : `<span class="sc" role="group" aria-label="Skala">${['RPE', 'RIR'].map(s => `<button type="button" data-sc="${s}" aria-pressed="${SCALE === s}">${s}</button>`).join('')}</span>`) +
    (!ro && !ledC && (exs.length > 1 || LIVE || ordOk(s0) || addKind(s0, !sessDone(cur.week, cur.day)) || (!sessDone(cur.week, cur.day) && unitEntries().length)) ? `<button type="button" class="hmore" id="umore" aria-label="Więcej akcji: ${esc(s0.title || cur.day)}">${MORE_SVG}</button>` : ''));
  document.querySelectorAll('[data-sc]').forEach(b => b.onclick = () => {
    SCALE = b.dataset.sc; try { localStorage.setItem('sc_' + KEY, SCALE); } catch (e) {}
    renderTrening();
  });
  embSay({ scale: SIMPLE ? '' : SCALE });
  const open = !sessDone(cur.week, cur.day) && !ro;
  const fx = FX && exs.length > 1;
  let h = sbNote() + (fx ? '<section class="fx" id="fx" aria-label="Tryb skupienia"></section>' : '') + unoteCard(exs) + (open ? '<section class="today" id="today" aria-label="Ten trening" hidden></section><div class="wkm" id="wkm"></div>' : '') + weekBar('t') + notesCard(open) + readyBanner()
    + (skipU ? '<section class="card ledro skipro"><b>Trener pominął ten trening</b><p class="sub">' + esc(skipU) + '</p><p class="sub">Nie zapisujesz w nim serii i nie liczy się jako zaległy.' + (LIVE ? ' Przywrócisz go w panelu (okno jednostki) albo w Claude.' : ' Jeśli chcesz go jednak zrobić, napisz do trenera.') + '</p></section>'
      : ledC ? '<section class="card ledro"><b>Trening z trenerem</b><p class="sub">Ten trening prowadził trener. Serie, które zapisał (' + ik('lock') + '), zostają bez zmian; możesz dopisać swoje (niezrobione serie i „+ seria”). Liczy się do Twojego Postępu, ale nie do planu.</p></section>' : '');
  const grps = circuitGroups(exs), gOf = o => grps.find(g => g.orders.includes(o));
  SKALL = sectionRuns(exs);
  const sks = fx ? [] : SKALL;                                      // sekcje (Rozgrzewka / Główne / Korekcyjne): nagłówki tylko w całej liście
  exs.forEach(ex => {
    const g = gOf(ex.order), i = g ? g.orders.indexOf(ex.order) : -1;
    const sk = sks.find(r => r.orders[0] === ex.order);
    if (sk) h += `<button type="button" class="sek-h" data-sek="${sk.i}" aria-expanded="true"><span class="sek-n">${esc(sk.name)}</span><span class="sek-m"></span><i class="chev" aria-hidden="true"></i></button>`;
    if (i === 0) h += `<section class="grp" data-grp="${g.id}" aria-label="Obwód ${g.id}"><div class="grp-h"><b>${g.orders.length === 2 ? 'Superseria' : 'Obwód'} ${g.id}</b><span class="grp-r"></span></div><div class="grp-now" aria-live="polite"></div>${ro || (ledC && sessDone(cur.week, cur.day)) ? '' : gsHtml(g)}`;
    h += card(ex, g ? g.id + (i + 1) : '');
    if (g && i === g.orders.length - 1) h += '</section>';
  });
  const ak = addKind(s0, open);
  if (ak) h += addBtn(ak);
  if (EDIT && !s0.own && !ro && !ledC) h += edRemoved();
  h += sessCard(s0) + helpCard() + (fx ? '<div class="fx-nav" id="fx-nav"></div>' : '');
  $('#main').innerHTML = h;
  $('#main').classList.toggle('ro', ro); $('#main').classList.toggle('ledc', ledC); $('#main').classList.toggle('ledd', ledC && sessDone(cur.week, cur.day));   // sesję zamknął trener: klient jej nie nadpisuje
  CIRC = grps; SKS = sks; bind(exs, s0);
  grps.forEach(g => grpDraw(g.id)); gsBind(); if (!grps.length) gfDraw();
  bindNotes();
  const oa = $('#own-add'); if (oa) oa.onclick = addGo;
  const ea = $('#ed-add'); if (ea) ea.onclick = addGo;
  document.querySelectorAll('[data-undel]').forEach(b => b.onclick = () => edUndel(+b.dataset.undel));
  vqMarks();
  bindFold(exs);
  sekBind();
  stickDraw();
  refreshStats();
  bindWeekBar();
  tipDraw();
  const sb = $('#sb-ok'); if (sb) sb.onclick = () => { try { localStorage.setItem(SBK, '1'); } catch (e) {} sb.closest('.sbnote').remove(); };
  $('#go-dysp').onclick = () => { TAB = 'dysp'; render(); window.scrollTo(0, 0); };
  // „⋯” jednostki w górnym pasku: rzadkie akcje całego treningu
  const foldAll = () => { let n = 0; exs.forEach(ex => { if (cardDone(ex.order) && !document.querySelector(`.card[data-card="${ex.order}"]`).classList.contains('fold')) { setFold(ex.order, true); n++; } });
    SKS.forEach(r => { if (sekDone(r) && !sekShut(r)) { sekSet(r, true); n++; } }); toast(n ? 'Zwinięto: ' + n + '.' : 'Brak zrobionych do zwinięcia.'); };
  const um = $('#umore'); if (um) um.onclick = () => {
    openSheet(`<h2 id="sheet-t">${esc(s0.title || cur.day)}</h2><p class="sub">Więcej akcji</p>
      <div class="opts act">${optGroups([
        // ten trening
        [ak ? '<button type="button" class="opt" id="u-add"><i aria-hidden="true">' + ik('add') + '</i>Dodaj ćwiczenie<small>z bazy albo własne</small></button>' : '',
         open ? '<button type="button" class="opt" id="cut"><i aria-hidden="true">' + ik('timer') + '</i>Skróć trening<small>gdy brakuje czasu</small></button>' : '',
         fx ? '' : '<button type="button" class="opt" id="fold-all"><i aria-hidden="true">' + ik('collapse') + '</i>Zwiń zrobione</button>',
         ordOk(s0) ? '<button type="button" class="opt" id="u-ord"><i aria-hidden="true">' + ik('order') + '</i>Kolejność i nazwy<small>przesuń ćwiczenie, popraw nazwę</small></button>' : '',
         // tryb skupienia ma własne „☰ Cała lista” w pasku kroków (U5), więc w menu tylko włączenie
         fx ? '' : `<button type="button" class="opt" id="fx-sw"><i aria-hidden="true">${ik('focus')}</i>Tryb skupienia<small>jedno ćwiczenie na ekranie</small></button>`,
         `<button type="button" class="opt" id="u-ref"><i aria-hidden="true">${ik('again')}</i>Odśwież dane<small>serie i plan z serwera</small></button>`,
         `<button type="button" class="opt" id="u-sig"><i aria-hidden="true">${ik('sound')}</i>Dźwięk i wibracje<small>sygnały i dotknięcia</small></button>`,
         `<button type="button" class="opt" id="u-step"><i aria-hidden="true">${ik('up')}</i>Skok ciężaru<small>domyślnie ${esc(fmtKg(stepFor(null)))} kg</small></button>`],
        // dalej: kolejne treningi i inne miejsca
        [!LIVE && calOk(unitList().find(x => x.week === cur.week && x.day === cur.day)) ? `<button type="button" class="opt" id="u-cal"><i aria-hidden="true">${CAL_SVG}</i>Dodaj do kalendarza<small>Google, iPhone</small></button>` : '',
         LIVE ? '<button type="button" class="opt" id="u-new"><i aria-hidden="true">' + ik('addsq') + '</i>Nowa jednostka<small>jak ostatnio, z szablonu albo pusta</small></button>' : '',
         LIVE && exs.length && !exs[0].own ? '<button type="button" class="opt" id="u-tpl"><i aria-hidden="true">' + ik('copy') + '</i>Zapisz jako szablon<small>ćwiczenia, serie, powt. (bez kg)</small></button>' : '',
         EMB && document.body.classList.contains('pside') ? '<button type="button" class="opt" id="u-plan"><i aria-hidden="true">' + ik('cal') + '</i>Plan<small>tydzień i kolejne jednostki</small></button><button type="button" class="opt" id="u-post"><i aria-hidden="true">' + ik('chart') + '</i>Postęp<small>siła, objętość, bloki</small></button>' : '',
         LIVE && !EMB ? `<a class="opt" id="u-para" href="para.html?a=${encodeURIComponent(LIVE)}&amp;ja=${encodeURIComponent(cur.week + '|' + cur.day)}"><i aria-hidden="true">${ik('pair')}</i>Prowadź parę<small>drugi klient obok, przełączasz zakładką</small></a>` : '',
         coachDev() ? `<a class="opt" id="u-panel" href="trener.html"><i aria-hidden="true">${ik('next')}</i>Panel trenera<small>klienci, plan, filmy</small></a>` : ''],
        // koniec: wyjście i jedyna akcja niszcząca na samym dole, z inną ikoną niż „Odśwież” (U6)
        [LIVE && !EMB ? `<a class="opt" id="u-exit" href="${esc($('#live-back').href)}"><i aria-hidden="true">${ik('close')}</i>Wyjdź z prowadzenia<small>wracasz do panelu, zapisy zostają</small></a>` : '',
         open && unitEntries().length ? '<button type="button" class="opt warnopt" id="u-reset"><i aria-hidden="true">' + ik('trash') + '</i>Wyczyść trening<small>od zera</small></button>' : '']])}
      </div>
      <button type="button" class="btn" data-close>Zamknij</button>`);
    const ua = $('#u-add'); if (ua) ua.onclick = () => { closeSheet(); addGo(); };
    const ct = $('#cut'); if (ct) ct.onclick = () => { closeSheet(); openCut(); };
    const fa = $('#fold-all'); if (fa) fa.onclick = () => { closeSheet(); foldAll(); };
    const fs = $('#fx-sw'); if (fs) fs.onclick = () => { closeSheet(); fxSet(!fx); };
    $('#u-ref').onclick = () => { closeSheet(); syncTry(); };
    $('#u-sig').onclick = () => { closeSheet(); openSignal(); };
    $('#u-step').onclick = () => { closeSheet(); openStep(null); };
    const uc = $('#u-cal'); if (uc) uc.onclick = () => { const l = unitList(), u = l.find(x => x.week === cur.week && x.day === cur.day), m = mondayOf(u.date);
      openCal(u, l.filter(x => calOk(x) && x.date >= m && x.date <= addDays(m, 6))); };
    const ur = $('#u-reset'); if (ur) ur.onclick = () => openReset(s0);
    const un = $('#u-new'); if (un) un.onclick = () => openNoPlan(false);
    [['#u-plan', 'plan'], ['#u-post', 'postep']].forEach(([q, t]) => { const b = $(q); if (b) b.onclick = () => { closeSheet(); TAB = t; WK = null; render(); window.scrollTo(0, 0); }; });
    const uo = $('#u-ord'); if (uo) uo.onclick = () => { closeSheet(); openOrder(); };
    const ut = $('#u-tpl'); if (ut) ut.onclick = () => openTplSave(s0);
  };
}
function rxPro(ex){
  const hasKg = typeof ex.kg === 'number', z = plateZone(ex.pct);
  return `${ex.sets}×${esc(repsTxt(ex.reps))}` + (ex.kg !== '' ? ' · ' + (typeof ex.kg === 'number' ? `<button type="button" class="kgb" data-plates="${ex.order}" aria-label="Talerze na ${esc(fmtKg(ex.kg))} kg">${esc(fmtKg(ex.kg))} kg</button>` : `<b>${esc(fmtKg(ex.kg))}</b>`) : '') +
         (ex.pct !== null ? ` <span class="badge">${z ? `<i class="zone ${z}" aria-hidden="true"></i>` : ''}${Math.round(ex.pct * 1000) / 10}%</span>` : '') +
         (isOly(ex) ? maxToday(ex) : ex.rpe === '' ? '' : SCALE === 'RIR' ? ` · RIR ≥${rirMin(ex.rpe)}` : ` · RPE ≤${esc(fmtKg(ex.rpe))}`);
}
/* ---------- sufit dnia od kg z planu (lib ceilOf, 29.11.2026): Plan „sufit”, Klienci „sufit_kg”, % z sufit_oly; w bojach słaba dyspozycja dnia → plan ---------- */
const dayOf = v => /T/.test(String(v)) ? localDate(new Date(v)) : String(v || '').slice(0, 10);
/** dzisiejsza dyspozycja „Uwaga” / „Zmęczenie” → tekst do propozycji; inaczej '' */
function weakToday(){
  const r = ((DATA && DATA.readiness) || []).filter(x => dayOf(x.data) === localDate()).pop();
  return r && /uwaga|zmęcz/i.test(r.werdykt || '') ? String(r.werdykt).toLowerCase() : '';
}
function capOf(ex){
  const why = isOly(ex) ? weakToday() : '', kg = isNum(ex.kg) ? ex.kg : NaN;
  const c = ceilOf(kg, { pct: ex.pct, row: ex.ceil, kg: CEIL_KG, frac: OLY_CEIL, weak: !!why });
  return { cap: c ? c.cap : null, kgMode: !!(c && c.kg), noUp: !!(c && c.plan), one: kg > 0 && ex.pct > 0 ? kg / ex.pct : 0, weak: !!why, why };
}
/** „max dziś” w recepcie (sufit od kg z planu); „bez dokładania”, gdy sufit = plan; po pierwszym 🟡 / 🔴 / ✖ szare z dopiskiem „zablokowane” (updateSug przełącza klasę lock) */
const maxToday = ex => { const c = capOf(ex); return !c.cap ? '' : c.noUp && !c.weak ? `<span class="mxd" data-mx="${ex.order}"> · bez dokładania</span>`
  : `<span class="mxd" data-mx="${ex.order}"> · max dziś <b>${fmtKg(c.cap)} kg</b><small> · zablokowane</small></span>`; };
const lightsHtml = q => `<span class="lights" aria-hidden="true">${[...(RATE[q] ? RATE[q].lights : 'ooo')].map(c => `<i class="${c}"></i>`).join('')}</span>`;
const RATE_HINT = { L: '3 białe', S: '2 białe, 1 czerwone', W: '1 białe, 2 czerwone', X: '3 czerwone' };
const rateHtml = (cur, rpe) => `<div class="rate" role="group" aria-label="Ocena podejścia">` +
  ['L', 'S', 'W', 'X'].map(q => `<button type="button" data-q="${q}" aria-pressed="${cur === q}">${lightsHtml(q)}<b>${RATE[q].label}</b><small>${RATE_HINT[q]}</small></button>`).join('') +
  (cur && cur !== 'X' ? fineHtml(cur, rpe, true, true) : '') + (cur ? '<button type="button" class="rclr" data-q="">Wyczyść ocenę</button>' : '') + '</div>';
/**
 * propozycja ciężaru pod ostatnio ocenionym podejściem (lib sugOly); fresh = właśnie zapisana ocena:
 * po zablokowaniu sufitu (🟡 / 🔴 / ✖) niezrobione serie bez wpisanego ciężaru dostają propozycję (kg z planu) jako domyślne
 */
/** PRO, ćwiczenie A z RPE w planie: po ostatniej zapisanej serii z RPE propozycja kg na kolejne serie (lib rpeCalc) */
function rpeSug(ex){
  const o = ex.order, old = document.querySelector(`.sug[data-o="${o}"]`);
  const html = rpeSugHtml(ex);
  // ten sam tekst w tym samym miejscu: bez przebudowy (zmiana układu między naciśnięciem a puszczeniem gubi dotknięcie)
  if (old && html && old.previousElementSibling === html[0]) {                   // w miejscu: bez skoku układu pod palcem
    const t = document.createElement('div'); t.innerHTML = html[1];
    old.className = t.firstChild.className; old.innerHTML = t.firstChild.innerHTML; return rpeSugBind(ex);
  }
  document.querySelectorAll(`.sug[data-o="${o}"]`).forEach(x => x.remove());
  if (!html) return;
  html[0].insertAdjacentHTML('afterend', html[1]);
  rpeSugBind(ex);
}
/** [wiersz, html] albo null */
function rpeSugHtml(ex){
  const o = ex.order;
  if (SIMPLE || ex.prio !== 'A' || !isNum(ex.rpe) || isEmom(ex) || timeUnit(ex.reps)) return null;
  const rows = workRows(o), todo = rows.filter(r => !r.dataset.st);
  let i = -1; rows.forEach((r, j) => { if (r.dataset.st === 'ok' && isNum(num(r.dataset.rpe))) i = j; });
  if (i < 0 || !todo.length) return null;
  const r = rows[i], kg = num(fv(r.querySelector('.kg'))), reps = num(fv(r.querySelector('.reps'))), rpe = num(r.dataset.rpe);
  // sufit dnia od kg z planu; po serii 🟡 / 🔴 / ✖ (RPE ≥ 8 albo nieudana) wyżej niż plan już nie (29.11.2026)
  const plan = isNum(ex.kg) && ex.kg > 0 ? ex.kg : 0, c = capOf(ex);
  const lock = plan && ceilLocked(rows.map(x => ({ done: !!x.dataset.st, fail: x.dataset.st === 'x', rpe: num(x.dataset.rpe) })));
  const s = rpeCalc(kg, reps, rpe, ex.rpe, repsDefault(ex.reps), plan, lock ? plan : c.cap, stepBase(ex));
  if (!s) return null;
  const sc = v => SCALE === 'RIR' ? 'RIR ' + fmtKg(rirOfRpe(v)) : 'RPE ' + fmtKg(v);
  const txt = `${sc(rpe)} przy ${fmtKg(kg)} kg → na ${sc(ex.rpe)}: ${fmtKg(s.kg)} kg${s.up && isNum(ex.kg) && s.kg > ex.kg ? ' (ponad plan)' : ''}`;
  const need = todo.some(x => num(fv(x.querySelector('.kg'))) !== s.kg);
  const anchor = r.nextElementSibling && r.nextElementSibling.classList.contains('rec') ? r.nextElementSibling : r;
  return [anchor, `<div class="sug ${s.up ? 'up' : 'down'}" data-o="${o}" role="status"><span>${esc(txt)}</span>` +
    (need ? `<button type="button" class="btn sm" data-setkg="${s.kg}">Ustaw ${fmtKg(s.kg)} kg</button>` : `<button type="button" class="btn sm" disabled>✓ Ustawione</button>`) + '</div>'];
}
function rpeSugBind(ex){
  const o = ex.order, todo = workRows(o).filter(r => !r.dataset.st), b = document.querySelector(`.sug[data-o="${o}"] [data-setkg]`);
  const kg = b ? +b.dataset.setkg : 0;
  if (b) b.onclick = () => {
    todo.forEach(x => setPh(x.querySelector('.kg'), fmtKg(kg)));
    toast('Propozycja ' + fmtKg(kg) + ' kg w ' + todo.length + ' ' + plural(todo.length, 'serii', 'seriach', 'seriach') + '.');
    placeStep(o); rpeSug(ex);
  };
}
/** stan podpowiedzi w boju: serie robocze, blokada sufitu, ostatnie ocenione podejście i propozycja (lib sugOly) */
function olySug(ex){
  const rows = workRows(ex.order), plan = isNum(ex.kg) && ex.kg > 0 ? ex.kg : null;
  const model = rows.map(r => ({ kg: num(fv(r.querySelector('.kg'))), rate: r.dataset.rate || '', done: !!r.dataset.st, rpe: num(r.dataset.rpe) }));
  let i = -1; model.forEach((m, j) => { if (m.done && m.rate) i = j; });
  return { rows, model, i, lock: !!plan && olyLocked(model), s: i < 0 || !isNum(model[i].kg) ? null : sugOly(model, i, Object.assign(capOf(ex), { plan, simple: SIMPLE, step: stepBase(ex) })) };
}
const lockPh = (rows, kg) => rows.forEach(r => { const x = r.querySelector('.kg'); if (x && x.value.trim() === '') setPh(x, fmtKg(kg)); });
/** po przerysowaniu treningu (odświeżenie, powrót): niezrobione serie dalej jak ostatnia zapisana, a nie znów z planu */
function followSaved(ex){
  const rows = workRows(ex.order), last = rows.filter(r => r.dataset.st).pop(); if (!last || rows.every(r => r.dataset.st)) return;
  followRow(last);
  if (isOly(ex) && !isEmom(ex)) { const { s } = olySug(ex); if (s && s.lock) lockPh(rows.filter(r => !r.dataset.st), s.kg); }
}
function updateSug(ex, fresh){
  if (!isOly(ex)) { rpeSug(ex); return; }
  const o = ex.order;
  document.querySelectorAll(`.sug[data-o="${o}"]`).forEach(x => x.remove());
  const { rows, model, lock, i, s } = olySug(ex);
  document.querySelectorAll(`.mxd[data-mx="${o}"]`).forEach(m => { m.classList.toggle('lock', lock); m.setAttribute('aria-label', lock ? 'max dziś zablokowane, sufit = plan' : ''); if (!lock) m.removeAttribute('aria-label'); });
  if (!s || s.drop && document.querySelector(`.set[data-o="${o}"][data-k="d"]`)) return;   // drop set już dodany
  const todo = rows.filter(r => !r.dataset.st);
  if (fresh && s.lock && !isEmom(ex)) { lockPh(todo, s.kg); placeStep(o); }      // EMOM: runda zostaje przy ciężarze poprzedniej, powrót do planu tylko jako podpowiedź
  const at = rows[i].nextElementSibling && rows[i].nextElementSibling.classList.contains('rate') ? rows[i].nextElementSibling : rows[i];
  const need = !s.drop && todo.some(r => num(fv(r.querySelector('.kg'))) !== s.kg);
  at.insertAdjacentHTML('afterend', `<div class="sug ${s.lvl}" data-o="${o}" role="status"><span>${esc(s.txt)}</span>` +
    (s.drop ? `<button type="button" class="btn sm" data-dropkg="${s.kg}">+ drop set ${fmtKg(s.kg)} kg</button>`
      : need ? `<button type="button" class="btn sm" data-setkg="${s.kg}">Ustaw ${fmtKg(s.kg)} kg</button>` : '') + '</div>');
  const b = document.querySelector(`.sug[data-o="${o}"] [data-setkg]`);
  if (b) b.onclick = () => {
    let n = 0;
    todo.forEach(r => { r.querySelector('.kg').value = fmtKg(s.kg); n++; });
    toast('Ustawiono ' + fmtKg(s.kg) + ' kg w ' + n + ' ' + plural(n, 'serii', 'seriach', 'seriach') + '.');
    placeStep(o); updateSug(ex);
  };
  const d = document.querySelector(`.sug[data-o="${o}"] [data-dropkg]`), add = document.querySelector(`[data-drop="${o}"]`);
  if (d) d.onclick = () => {
    if (!add) return;
    add.hidden = false; add.click();
    const ds = document.querySelectorAll(`.set[data-o="${o}"][data-k="d"]`), x = ds.length && ds[ds.length - 1].querySelector('.kg');
    if (x) { setPh(x, fmtKg(s.kg)); x.focus(); }
    updateSug(ex);
  };
}
/** ciężar przed „×”: 105 → „105”, „BW” → „BW”, brak wpisu → '' (puste kg to nie zawsze masa ciała) */
const kgLab = v => typeof v === 'number' ? fmtKg(v) : blank(v) || /^(|undefined|null|NaN)$/.test(String(v).trim()) ? '' : esc(v);
/** najlepsza seria w „Ostatnio” i Historii: „24 kg × 10 na stronę”, „BW × 8”, „L10/P8”, bez kg samo „10 na stronę” */
function topTxt(t, unit){
  const kg = kgLab(t.kg);
  return (kg ? kg + (typeof t.kg === 'number' ? ' kg' : '') + ' × ' : '') + esc(t.rt || t.reps) + (unit ? ' ' + unit : '') + (t.side && !t.rt ? ' na stronę' : '');
}
/** serie jednostki z exHistory w skrócie: „50 × 8 · 8”, „BW × 10 · 10”, bez kg samo „10 · 10” */
const runsTxt = (runs, sep) => runs.map(r => (kgLab(r.kg) ? kgLab(r.kg) + ' × ' : '') + r.reps.map(esc).join(' · ')).join(sep);
/** „Ostatnio: 105 kg × 5 · RPE 9” (PROSTY: słownie) – z poprzedniej jednostki z tym ćwiczeniem */
function lastLine(ex){
  const t = lastTop(emomLogs(dLogs(), PLAN, isEmom(ex)), ex.name, cur.week, cur.day, PLAN);
  if (!t) return '';
  const eff = effTxt(ex, t);
  return `<button type="button" class="last" data-hist="${ex.order}" aria-label="Historia ćwiczenia ${esc(ex.name)}"><span>Ostatnio: ${topTxt(t, timeUnit(ex.reps))}${eff ? ' · ' + eff : ''}</span></button>`;
}
/** wysiłek serii słownie: ocena podejścia w bojach, PROSTY słownie, PRO jako RPE albo RIR wg przełącznika */
function effTxt(ex, t){
  return isOly(ex) && RATE[t.ocena] ? RATE[t.ocena].label : blank(t.rpe) ? '' : SIMPLE ? (EFF[lightOf(t.rpe)] || { label: '' }).label
    : SCALE === 'RIR' ? 'RIR ' + fmtKg(rirOfRpe(t.rpe)) : 'RPE ' + fmtKg(t.rpe);
}
/** okno „Historia”: wykres siły (jak Postęp → Siła) i 5 ostatnich jednostek z tym ćwiczeniem, bez bieżącej */
function openHist(ex){
  const logs = emomLogs(dLogs(), PLAN, isEmom(ex)), dates = unitDays(), hist = exHistory(logs, ex.name, cur.week, cur.day, 5, dates, PLAN);
  if (!hist.length) return;
  const oly = isOly(ex), unit = timeUnit(ex.reps), noKg = bwDefault(ex.prio, ex.reps);   // korekcyjne K, minuty i metry zwykle nie mają kg: bez dopisku
  // punkty wykresu z całej wcześniejszej historii (rekord = lepszy od wszystkiego przed nim), pokazane ostatnie 5
  const sets = doneSets(logs.filter(l => !(String(l.tydzien) === String(cur.week) && String(l.jednostka) === String(cur.day))), PLAN, dates);
  const all = unit ? [] : strengthSeries(sets, ex.name, SIMPLE), ser = all.slice(-5), pr = {}; all.forEach(p => { if (p.pr) pr[p.date] = 1; });
  const rows = hist.map(u => `<div class="hx-r"><div><span>${pr[u.date] ? '<i class="key pr"></i> ' : ''}${u.date ? weekday(u.date) + ' ' + ddmm(u.date) : esc(u.day)}</span>
      <small>${runsTxt(u.runs, ' &nbsp; ')}${unit ? ' ' + unit : ''}</small>${noKg && u.runs.some(r => kgLab(r.kg) === '') ? '<small class="nk">kg nie wpisane</small>' : ''}</div>
      ${u.top ? `<b>${topTxt(u.top, unit)}<br><i>${esc(effTxt(ex, u.top))}</i></b>` : '<b>–</b>'}</div>`).join('');
  // bez ciężaru (BW, guma) i na czas: słupki najlepszej serii; wszystko równe = jedno zdanie zamiast płaskich słupków
  const hb = ser.length > 1 ? null : histBars(hist, unit), uW = hb && hb.by === 'kg' ? 'kg' : unit === 's' ? 'sek.' : unit === 'm' ? 'm' : unit === 'min' ? 'min' : 'powt.', uS = hb && hb.side ? ' na stronę' : '', light = q => EFF[q] ? (SIMPLE ? EFF[q].label.toLowerCase() : effTxt(ex, { rpe: EFF[q].rpe })) : '';
  const bars = !hb ? '' : hb.same ? `<p class="hsame">Bez zmian: ${hb.kg ? kgTxt(hb.kg) + ' kg × ' : ''}${kgTxt(hb.max)} ${uW}${uS} w każdym z ${hb.pts.length} ${plural(hb.pts.length, 'treningu', 'treningów', 'treningów')}${hb.pts.every(p => p.q === hb.pts[0].q) && hb.pts[0].q ? ' · zawsze ' + light(hb.pts[0].q) : ''}.</p>`
    : `<div><div class="dn-s">Najlepsza seria (${uW}${uS}${hb.by === 'kg' ? ', zawsze ' + kgTxt(hb.reps) + ' ' + unit : ''})</div>${chartReps(hb.pts, { label: 'Najlepsza seria, ' + uW + uS + ': ' + ex.name })}
      <p class="sub hkey"><i class="key g"></i> lekko <i class="key y"></i> średnio <i class="key r"></i> ciężko <i class="key"></i> bez oceny</p></div>`;
  openSheet(`<h2 id="sheet-t" data-free>Historia</h2><p class="sub">${esc(ex.name)} · ${hist.length === 1 ? 'ostatni trening' : 'ostatnie ' + hist.length + ' ' + plural(hist.length, 'trening', 'treningi', 'treningów')}</p>
    ${bars}${ser.length > 1 ? `<div><div class="dn-s">${oly ? 'Najlepsze zaliczone (kg)' : SIMPLE ? 'Najcięższa seria (kg)' : 'Siła (e1RM, kg)'}</div>${chartLine(ser, { unit: 'kg', label: (oly || SIMPLE ? 'Najcięższy ciężar, kg: ' : 'e1RM: ') + ex.name })}
      <p class="sub" style="margin:0"><i class="key pr"></i> rekord${oly || SIMPLE ? '' : ' · e1RM liczone z ciężaru, powtórzeń i zapasu'}</p></div>` : ''}
    <div>${rows}</div><button type="button" class="btn" data-close>Zamknij</button>`);
}
function rxSimple(ex){
  const n = ex.sets, reps = String(ex.reps).trim(), r = parseInt(reps);
  const range = reps.match(/^(\d+)\s*[-–]\s*(\d+)$/);
  const repTxt = /^\d+$/.test(reps) ? `${r} ${plural(r, 'powtórzenie', 'powtórzenia', 'powtórzeń')}`
    : range ? `${range[1]}–${range[2]} ${plural(+range[2], 'powtórzenie', 'powtórzenia', 'powtórzeń')}` : esc(repsTxt(reps));
  return `${n} ${plural(n, 'seria', 'serie', 'serii')} po ${repTxt}` +
         (ex.kg !== '' ? ' · ' + (typeof ex.kg === 'number' ? `<button type="button" class="kgb" data-plates="${ex.order}" aria-label="Talerze na ${esc(fmtKg(ex.kg))} kg">${esc(fmtKg(ex.kg))} kg</button>` : `<b>${esc(fmtKg(ex.kg))}</b>`) : '') + (isOly(ex) ? maxToday(ex) : '');
}
function hintSimple(ex){
  if (typeof ex.rpe !== 'number' || ex.rpe >= 10) return '';
  const rir = Math.max(1, Math.round(10 - ex.rpe));
  return `<div class="hint">Nie do upadku – zostaw ok. ${rir} ${plural(rir, 'powtórzenie', 'powtórzenia', 'powtórzeń')} w zapasie.</div>`;
}
/* ---------- serie: robocze (p), rozgrzewka (w: R1…), dodatkowe (x: > serii z planu), drop set (d: D1…) ---------- */
/** napis „+ seria (n)”: n = ile jeszcze pozwolił trener; we własnym treningu bez liczby */
const extraTxt = (ex, left) => '+ seria' + (ex.own && !isEmom(ex) ? '' : ' (' + Math.max(0, left) + ')');
function allowedExtra(ex){
  if (ex.skip) return 0;                                                      // skrócone: bez dopisywania (numer serii wszedłby w plan)
  if (isEmom(ex)) return Math.max(0, SETS_MAX - ex.sets);                     // EMOM: rund tyle, ile zrobiono (do 40 serii)
  if (ex.own) return Math.max(0, SETS_MAX - ex.sets);                         // własny trening: limit serii dodatkowych dotyczy tylko planu trenera (22.12)
  return (ex.extra !== null && ex.extra !== undefined && ex.extra !== '') ? (Number(ex.extra) || 0) : (Number(EXTRA_DEF) || 0);
}
/* ---------- pominięte / skrócone ćwiczenie (Log: seria 0, typ SKIP, uwagi = „skrócone do 2 z 4 serii · powód” albo powód) ---------- */
function skipOf(ex){ const l = exLogs(ex)['0']; return l && /SKIP/.test(l.typ || '') ? parseSkip(l.uwagi) : null; }
/** ćwiczenie z naniesionym pominięciem: sets = do ilu skrócone (zrobione serie zostają), planSets = z planu */
function withSkip(ex){
  const k = skipOf(ex); if (!k) return ex;
  const top = Math.max(0, ...Object.keys(exLogs(ex)).filter(x => /^\d+$/.test(x) && +x >= 1 && +x <= ex.sets).map(Number));
  return Object.assign({}, ex, { skip: k, planSets: ex.sets, sets: Math.max(k.to, top) });
}
function saveSkip(ex, to, why){
  const s0 = curExs()[0] || {}, from = ex.planSets || ex.sets;
  const p = { week: cur.week, day: cur.day, date: s0.date, order: ex.order, name: ex.name, set: 0, kg: '', reps: '', rpe: '', vbt: '', vbtPeak: '', height: '', path: '',
    done: false, video: '', typ: 'SKIP', ocena: '', swap: swapText(ex.swap), note: skipText({ to, from, why }) };
  markStart(); putLocal(ex, p);
  send('logSet', p).catch(() => {});
}
function unSkip(ex){
  Object.keys(LOGS).forEach(k => { if (k.endsWith(lid(ex, 0))) delete LOGS[k]; });
  send('deleteSet', { week: cur.week, day: cur.day, order: ex.order, set: 0 }).catch(() => {});
}
/** zapisane wpisy bieżącej jednostki (serie, rozgrzewki, dropy, pominięcia): [{order, set}] bez powtórzeń */
function unitEntries(){
  const out = {}, w = String(cur.week), d = String(cur.day);
  Object.keys(LOGS).forEach(k => {
    const p = k.split('|'), l = LOGS[k];
    if (p.length < 5 || p[1] !== w || p[2] !== d || !l || l.deleted) return;
    out[p[3] + '|' + p[4]] = { order: +p[3], set: p[4] };
  });
  return Object.values(out);
}
/** „Wyczyść trening” (⋯ w górnym pasku, tylko przed „Zakończ i zapisz”): drugie dotknięcie usuwa wszystkie wpisy jednostki i czas */
function openReset(s0){
  const es = unitEntries(), skips = es.filter(e => String(e.set) === '0').length, sets = es.length - skips;
  openSheet(`<h2 id="sheet-t">Wyczyścić trening?</h2>
    <p class="sub">${esc(s0.title || cur.day)}: usunę ${sets} ${plural(sets, 'zapisaną serię', 'zapisane serie', 'zapisanych serii')}${skips ? ' i ' + skips + ' ' + plural(skips, 'pominięcie', 'pominięcia', 'pominięć') : ''}, także z arkusza trenera, i wyzeruję czas. Filmy zostają na Dysku.</p>
    <button type="button" class="btn bad" id="ur-go">Wyczyść trening</button>
    <button type="button" class="btn wide" data-close>Anuluj</button>`);
  const go = $('#ur-go');
  go.onclick = () => {
    if (!go.dataset.arm) { go.dataset.arm = '1'; go.textContent = 'Na pewno? Dotknij jeszcze raz'; return; }
    closeSheet(); resetUnit();
  };
}
function resetUnit(){
  const es = unitEntries(), w = String(cur.week), d = String(cur.day);
  Object.keys(LOGS).forEach(k => { const p = k.split('|'); if (p[1] === w && p[2] === d) delete LOGS[k]; });
  es.forEach(e => send('deleteSet', { week: cur.week, day: cur.day, order: e.order, set: e.set }).catch(() => {}));
  const m = tGet(); delete m[skey()]; delete m['r|' + skey()]; tSet(m);
  stopRest(); emEnd(); wake(false);
  renderTrening(); window.scrollTo(0, 0);
  toast('Trening wyczyszczony. Możesz zacząć od nowa.');
}
/** „Pomiń”: opcjonalne (B) od razu, główne i korekcyjne z powodem (trener widzi je w Przeglądzie) */
function openSkip(ex){
  const done = work(ex.order).filter(r => r.dataset.st).length;
  if (ex.prio === 'B') { saveSkip(ex, done, ''); toast('Pominięto: ' + ex.name + '.'); renderTrening(); return; }
  let why = '';
  openSheet(`<h2 id="sheet-t">Pomiń ćwiczenie</h2><p class="sub">${esc(ex.name)} · ${ex.prio === 'K' ? 'korekcyjne' : 'główne'}: trener zobaczy powód.</p>
    <div class="opts why" role="group" aria-label="Powód">${SKIP_WHY.map(w => `<button type="button" class="opt" data-why="${w}">${w[0].toUpperCase() + w.slice(1)}</button>`).join('')}</div>
    <label class="fl">Opis (opcjonalnie)<input id="sk-txt" maxlength="120" placeholder="np. zajęty sprzęt" autocomplete="off"></label>
    <p class="hint" id="sk-hint" hidden>Ból: na końcu treningu zaznacz miejsce i oceń ból 0–10 w podsumowaniu.</p>
    <button type="button" class="btn p" id="sk-ok" disabled>${done ? 'Zakończ na ' + done + ' ' + plural(done, 'serii', 'seriach', 'seriach') : 'Pomiń'}</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  const upd = () => { document.querySelectorAll('#sheet [data-why]').forEach(b => b.setAttribute('aria-pressed', b.dataset.why === why)); $('#sk-hint').hidden = why !== 'ból'; $('#sk-ok').disabled = !why; };
  document.querySelectorAll('#sheet [data-why]').forEach(b => b.onclick = () => { why = b.dataset.why; upd(); });
  $('#sk-ok').onclick = () => {
    const t = $('#sk-txt').value.trim().replace(/\s+/g, ' ');
    saveSkip(ex, done, why === 'inne' && t ? t : why + (t ? ': ' + t : '')); closeSheet();
    toast((done ? 'Zakończono: ' : 'Pominięto: ') + ex.name + '.'); renderTrening();
  };
  upd();
}
/** „Skróć trening”: ile minut zostało → cięcia wg planu (ciecie, serie_min), zatwierdzane jednym dotknięciem */
function openCut(){
  const exs = curExs(), base = exs.map(ex => ({ order: ex.order, name: ex.name, prio: ex.prio, sets: ex.sets, cut: ex.cut, setsMin: ex.setsMin,
    done: work(ex.order).filter(r => r.dataset.st).length, skip: !!ex.skip && !ex.sets }));
  const need = cutPlan(base, 999).need;
  openSheet(`<h2 id="sheet-t">Skróć trening</h2><p class="sub">Do końca zostało ok. ${need} min (seria ok. ${SET_SEC} s + przerwa). Ile masz czasu?</p>
    <div class="seg" role="group" aria-label="Szybki wybór">${[15, 30, 45].map(m => `<button type="button" data-min="${m}">${m} min</button>`).join('')}</div>
    <label class="fl">Minuty<input id="ct-min" inputmode="numeric" placeholder="np. 20"></label>
    <div id="ct-out" aria-live="polite"></div>
    <button type="button" class="btn p" id="ct-ok" disabled>Zatwierdź cięcia</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  let plan = null;
  const draw = () => {
    const m = num($('#ct-min').value);
    plan = isNum(m) && m >= 0 ? cutPlan(base, m) : null;
    document.querySelectorAll('#sheet [data-min]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.min === m)));
    $('#ct-out').innerHTML = !plan ? '' : !plan.cuts.length ? `<p class="sub">${plan.fits ? 'Zmieścisz się bez cięć.' : 'Plan nie ma ćwiczeń do cięcia (główne i korekcyjne bez „ciecie” zostają). Pomiń je ręcznie, jeśli musisz.'}</p>`
      : `<ul class="ct-l">${plan.cuts.map(c => `<li><b>${esc(c.name)}</b> ${c.to ? `${c.from} → ${c.to} ${plural(c.to, 'seria', 'serie', 'serii')}` : 'pomiń'}</li>`).join('')}</ul>
         <p class="sub">Zostanie ok. ${plan.left} min${plan.fits ? '.' : ' — nadal więcej, niż masz.'}</p>`;
    $('#ct-ok').disabled = !plan || !plan.cuts.length;
  };
  $('#ct-min').oninput = draw;
  document.querySelectorAll('#sheet [data-min]').forEach(b => b.onclick = () => { $('#ct-min').value = b.dataset.min; draw(); });
  $('#ct-ok').onclick = () => {
    plan.cuts.forEach(c => saveSkip(exs.find(e => e.order === c.order), c.to, 'brak czasu'));
    closeSheet(); toast('Skrócono: ' + plan.cuts.length + ' ' + plural(plan.cuts.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') + '.'); renderTrening();
  };
}
const plannedDrops = ex => Number(ex.drop) || 0;
/* ---------- tryb trenera: notatka do ćwiczenia i zmiana planu w trakcie treningu ----------
 * Notatka (liveNote) siedzi w jednym wierszu serii ćwiczenia (lib liveNoteRow = liveNoteRow_ w Code.gs): „tylko ja” → Log.notatka_trenera
 * (klient jej nie dostaje), „dla klienta” → Log.komentarz_trenera (zakładka Trener u klienta). LN = zapisane w tej wizycie / w kolejce,
 * TND = niezapisany tekst i przełącznik (tylko w pamięci strony, przetrwa przerysowanie karty).
 */
let LN = {};
const TND = {};
const lnKey = ex => [cur.week, cur.day, ex.order].join('|');
function liveNoteOf(ex){
  const k = lnKey(ex); if (TND[k]) return TND[k];
  if (LN[k]) return LN[k];
  const rows = Object.values(exLogs(ex)).filter(l => l && !l.deleted).map(l => ({ seria: String(l.id).split('|')[4], notatka_trenera: l.notatka_trenera, komentarz_trenera: l.komentarz_trenera }));
  const i = TL.liveNoteRow(rows), r = i >= 0 ? rows[i] : {}, priv = String(r.notatka_trenera || '').trim(), pub = String(r.komentarz_trenera || '').trim();
  return { text: priv || pub, pub: !priv && !!pub };
}
function liveNoteBox(ex){
  const n = liveNoteOf(ex), k = lnKey(ex), wait = TNP[k];
  // zwinięta (U9 przeglądu UX 3.12): pusta = jeden wiersz „Notatka trenera”, wpisana = tekst jak komentarz klienta (.exn); pełne pole dopiero po dotknięciu
  if (!TNO[k] && !TND[k]) {
    const t = wait ? wait.text : n.text, who = (wait ? wait.pub : n.pub) ? 'dla klienta' : 'tylko Ty';
    return `<div class="tnote min" data-tn="${ex.order}"><button type="button" class="exn tnb" data-tno aria-label="${t ? 'Popraw notatkę' : 'Dodaj notatkę'} trenera: ${esc(ex.name)}"><span><small>${t ? 'Twoja notatka · ' + who + (wait ? ' · czeka na 1. serię' : '') : 'Twoja notatka'}</small><span class="exn-x">${t ? esc(t) : '<span class="tnb-e">Dodaj notatkę do tego ćwiczenia</span>'}</span></span><i aria-hidden="true">${ik('edit')}</i></button></div>`;
  }
  return `<div class="tnote" data-tn="${ex.order}"><div class="tn-h"><b>Twoja notatka</b><span class="seg2" role="group" aria-label="Kto widzi notatkę">` +
    `<button type="button" data-tnp="0" aria-pressed="${!n.pub}">${ik('lock')} tylko ja</button><button type="button" data-tnp="1" aria-pressed="${!!n.pub}">${ik('eye')} dla klienta</button></span></div>` +
    `<textarea rows="2" maxlength="600" aria-label="Notatka trenera: ${esc(ex.name)}" placeholder="np. kolana uciekają w 5. powt.">${esc(n.text)}</textarea>` +
    `<div class="tn-f"><small class="tn-s" aria-live="polite">${wait ? TN_WAIT : !lnHasSet(ex) ? 'Zapisze się razem z pierwszą serią.' : n.pub ? 'Klient zobaczy ją w zakładce Trener.' : 'Widzisz ją tylko Ty (arkusz i ten tryb).'}</small><span class="tn-b"><button type="button" class="ghost sm" data-tnc>Zwiń</button><button type="button" class="btn sm" data-tns>Zapisz</button></span></div></div>`;
}
/** przerysowanie samej notatki (zwiń / rozwiń / po zapisie) */
function tnRedraw(ex, focus){
  const box = document.querySelector(`.tnote[data-tn="${ex.order}"]`); if (!box) return;
  box.outerHTML = liveNoteBox(ex);
  if (focus) { const t = document.querySelector(`.tnote[data-tn="${ex.order}"] textarea`); if (t) t.focus(); }
}
function liveNoteSave(box){
  const ex = curExs().find(x => x.order === +box.dataset.tn); if (!ex) return;
  const k = lnKey(ex), text = box.querySelector('textarea').value.trim(), pub = box.querySelector('[data-tnp="1"]').getAttribute('aria-pressed') === 'true';
  // przed pierwszą serią (UX-07 Antigravity, 4.12): notatka czeka (TNP) i wysyła się sama przy zapisie pierwszej serii (tnFlush)
  if (!lnHasSet(ex)) { if (text) TNP[k] = { text, pub }; else delete TNP[k]; delete TND[k]; delete TNO[k]; tnRedraw(ex); toast(text ? TN_WAIT : 'Notatka usunięta.'); return; }
  lnSend(ex, k, text, pub, null); delete TNO[k]; tnRedraw(ex);
  toast(!text ? 'Notatka usunięta.' : pub ? 'Zapisano ✓ · klient zobaczy ją w zakładce Trener.' : 'Zapisano ✓ · tylko dla Ciebie.');
}
const TN_WAIT = 'Czeka ✓ · zapisze się przy pierwszej serii.';
const TNP = {};
const TNO = {};                                                   // notatki rozwinięte do pisania (tylko w pamięci strony)                                                   // notatki czekające na pierwszą serię (tylko w pamięci strony)
const lnHasSet = ex => Object.values(exLogs(ex)).some(l => l && !l.deleted && String(l.id).split('|')[4] !== '0');
function lnSend(ex, k, text, pub, box){
  LN[k] = { text, pub }; delete TND[k]; delete TNP[k];
  send('liveNote', { week: cur.week, day: cur.day, order: ex.order, text, pub }).catch(() => {});
  const st = box && box.querySelector('.tn-s'); if (st) st.textContent = !text ? 'Notatka usunięta.' : pub ? 'Zapisano ✓ · klient zobaczy ją w zakładce Trener.' : 'Zapisano ✓ · tylko dla Ciebie.';
}
/** po zapisie serii: czekająca notatka idzie do serwera (kolejka zachowuje kolejność: najpierw seria, potem notatka) */
function tnFlush(ex){
  const k = lnKey(ex), n = TNP[k]; if (!n || !lnHasSet(ex)) return;
  lnSend(ex, k, n.text, n.pub, document.querySelector(`.tnote[data-tn="${ex.order}"]`));
  if (!TNO[k]) tnRedraw(ex);
}
/** odpowiedź trPlan → wiersze planu w danych aplikacji i pamięci telefonu */
function tpApply(r){
  const F = { sets: 'sets', reps: 'reps', kg: 'kg', pct: 'pct', rpe: 'rpe', note: 'note', unote: 'unote', prio: 'prio', circuit: 'circuit', tempo: 'tempo', mode: 'mode', name: 'name' };
  (r.rows || []).forEach(x => { const row = DATA.plan.find(p => p.week === x.week && p.day === x.day && p.order === x.order); if (row) Object.keys(x.f).forEach(f => { if (F[f]) row[F[f]] = x.f[f]; }); });
  PLAN = DATA.plan; try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
/** tryb trenera: „− seria” / „+ seria” zmienia liczbę serii roboczych w planie (trPlan, tylko ta jednostka) */
const liveSetsOk = ex => LIVE && !ex.skip && !isEmom(ex);   // od 3.12 także własny trening klienta (trener prowadzi)
const liveSetsMin = ex => Math.max(1, ...Object.keys(exLogs(ex)).filter(k => /^\d+$/.test(k) && +k > 0 && +k <= ex.sets).map(Number));
const liveSetsBtns = ex => `<button type="button" class="ghost" data-tsets="${ex.order}" data-d="-1" ${ex.sets <= liveSetsMin(ex) ? 'disabled' : ''} aria-label="Usuń serię roboczą: ${esc(ex.name)}">− seria w planie</button>` +
  `<button type="button" class="ghost" data-tsets="${ex.order}" data-d="1" ${ex.sets >= SETS_MAX ? 'disabled' : ''} aria-label="Dodaj serię roboczą: ${esc(ex.name)}">+ seria w planie</button>`;
function liveSets(b){
  const ex = curExs().find(x => x.order === +b.dataset.tsets); if (!ex) return;
  const n = ex.sets + Number(b.dataset.d);
  if (n < liveSetsMin(ex) || n > SETS_MAX) return;
  if (navigator.onLine === false) { toast('Bez sieci liczby serii nie zmienisz. Serie zapisują się dalej.'); return; }
  document.querySelectorAll('[data-tsets="' + ex.order + '"]').forEach(x => { x.disabled = true; });
  call('trPlan', LIVE, { week: cur.week, day: cur.day, live: true, next: false, ex: [{ order: ex.order, sets: String(n) }] }).then(r => {
    tpApply(r); renderTrening(); toast(ex.name + ': ' + n + ' ' + plural(n, 'seria', 'serie', 'serii') + ' w planie.');
  }).catch(e => { toast(e.message); renderTrening(); });
}
/** „✎ zmień plan”: serie, powt., kg i RPE max ćwiczenia w planie (trPlan z live: bieżąca jednostka może być zaczęta), opcjonalnie też kolejne tygodnie */
const tpPrev = ex => { const a = curExs(), i = a.findIndex(x => x.order === ex.order); return i > 0 && !isEmom(a[i - 1]) && !isEmom(ex) ? a[i - 1] : null; };
const tpLinked = ex => { const p = tpPrev(ex); return !!(p && ex.circuit && p.circuit === ex.circuit); };
const tpNext = () => { const c = $('#tp-next'); return !!(c && c.checked); };   // własny trening: bez „kolejnych tygodni”
/* własny trening klienta (30.12.2026): to samo okno bez pól trenera (RPE, tempo, priorytet), zapis editOwn, działa też bez sieci */
const ownExOk = ex => !LIVE && !!ex.own && ownOn() && !(ex.skip && !ex.sets) && !sessDone(cur.week, cur.day);
/** „− seria” obok „+ seria”: własny trening przed zakończeniem; EMOM ma „Ile rund dziś”, skrócone ćwiczenie „Przywróć” */
const ownMinusOk = ex => ownExOk(ex) && !ex.skip && !isEmom(ex);
/** najwyższa zapisana seria (także dodatkowa): poniżej niej nie da się zejść (tak samo liczy serwer) */
const ownSetsMin = ex => Math.max(1, ...Object.keys(exLogs(ex)).filter(k => /^\d+$/.test(k) && +k > 0).map(Number));
/** pola ćwiczenia, które klient zmienia we własnym treningu (tekst, jak w oknie) */
const ownExVal = r => ({ sets: String(r.sets), reps: String(r.reps), kg: r.kg === '' || r.kg === null || r.kg === undefined ? '' : String(typeof r.kg === 'number' ? fmtKg(r.kg) : r.kg), mode: isEmom(r) ? 'EMOM' : '' });
/** p = {week, day, order, sets?, reps?, kg?, mode?} → wiersz planu w telefonie (też z kolejki); save = zapis w pamięci telefonu */
function applyOwnEx(p, save){
  const r = PLAN.find(x => x.week === p.week && x.day === p.day && x.order === p.order); if (!r) return;
  if ('sets' in p) r.sets = +p.sets;
  if ('reps' in p) r.reps = String(p.reps);
  if ('kg' in p) r.kg = String(p.kg).trim() !== '' && isNum(num(p.kg)) ? num(p.kg) : p.kg;
  if ('mode' in p) applyEmom({ week: p.week, day: p.day, order: p.order, on: !!p.mode }, false);
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
/** zmienione pola ćwiczenia → editOwn; nigdy mniej serii niż już zapisane */
function ownExSend(ex, val){
  const r = PLAN.find(x => x.week === cur.week && x.day === cur.day && x.order === ex.order); if (!r) return;
  const was = ownExVal(r), v = Object.assign({}, val, 'sets' in val && +val.sets !== +was.sets ? { sets: String(Math.max(ownSetsMin(r), +val.sets)) } : {});
  const ch = {}; Object.keys(v).forEach(f => { if (v[f] !== was[f]) ch[f] = v[f]; });
  if (!Object.keys(ch).length) return;
  if (ch.mode !== undefined) emClock(ex, !!ch.mode);
  const p = Object.assign({ week: cur.week, day: cur.day, order: ex.order }, ch);
  applyOwnEx(p, true);
  send('editOwn', p).catch(() => {});
}
/** zmiana trybu: zegar minut ćwiczenia niepotrzebny po wyłączeniu, przerwa po włączeniu (w EMOM odmierza ją minuta) */
function emClock(ex, on){
  if (!on && EM && EM.k === emKey(ex)) { EM = null; emSave(); }
  if (on && REST) stopRest();
}
const MODE_SEG = [['', 'Zwykłe serie'], ['EMOM', 'EMOM']];
const modeSeg = m => `<div class="lbl ed-q">Tryb</div><div class="seg" role="group" aria-label="Tryb">${MODE_SEG.map(([k, t]) => `<button type="button" data-kmode="${k}" aria-pressed="${k === m}">${t}</button>`).join('')}</div>`;
/** sw = okno otwarte zaraz po zamianie (własny trening): kompleks „1+1” i ciężar starego ćwiczenia nie pasują, więc propozycja z historii nowego */
function openTPlan(order, sw){
  const ex = curExs().find(x => x.order === order); if (!ex) return;
  const own = !LIVE, was = ownExVal(ex), emOk = !ex.circuit;
  const reps0 = sw && !isComplex(ex.name) && cxParse(ex.reps) ? '10' : ex.reps, kg0 = sw ? TL.histKg(dLogs(), ex.name) : ex.kg;
  const v = x => x === null || x === undefined ? '' : esc(String(typeof x === 'number' ? fmtKg(x) : x));
  openSheet(`<h2 id="sheet-t">${sw ? 'Ustaw nowe ćwiczenie' : own ? 'Zmień serie, powt., kg' : 'Zmień plan'}</h2><p class="sub">${esc(ex.name)}${sw ? ' · zamiast: ' + esc((ex.swap || {}).from || '') : ' · ' + esc(ex.title || cur.day)}</p>
    ${emOk ? modeSeg(was.mode) : '<p class="hint">EMOM włączysz po rozłączeniu superserii („⋯ → Rozłącz z poprzednim”).</p>'}
    <div class="ed-3"><label class="fl"><span id="tp-sl">Serie</span><input id="tp-sets" inputmode="numeric" value="${v(ex.sets)}"></label><label class="fl"><span id="tp-rl">Powt.</span><input id="tp-reps" value="${v(secOf(reps0))}"></label><label class="fl"><span class="kl">Kg</span><input id="tp-kg" inputmode="decimal"></label></div>
    ${kindSeg(loadKind(kg0), tmOf(reps0))}
    ${own ? '' : `${prioSeg(ex.prio)}
    ${tpPrev(ex) ? linkBtn(tpPrev(ex), tpLinked(ex)) : ''}
    <label class="fl">RPE max (puste = bez)<input id="tp-rpe" inputmode="decimal" value="${v(ex.rpe)}"></label>
    <label class="fl">Tempo (np. 3-1-X-0, puste = bez)<input id="tp-tempo" autocomplete="off" maxlength="9" value="${ex.tempo ? esc(tempoTxt(ex.tempo)) : ''}"></label>`}
    ${ex.own ? '' : '<label class="chk"><input type="checkbox" id="tp-next"> Także kolejne tygodnie tej jednostki (kg o tę samą różnicę)</label>'}
    <p class="hint" id="tp-err" role="alert" hidden></p>
    <button type="button" class="btn p" id="tp-ok">${own ? 'Zapisz' : 'Zapisz w planie'}</button>
    <button type="button" class="btn" data-close>${sw ? 'Zostaw jak było' : 'Anuluj'}</button>`);
  let mode = was.mode;
  const mDraw = () => { document.querySelectorAll('#sheet [data-kmode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kmode === mode))); $('#tp-sl').textContent = mode ? 'Rundy' : 'Serie'; };
  document.querySelectorAll('#sheet [data-kmode]').forEach(b => b.onclick = () => { mode = b.dataset.kmode; mDraw(); });
  mDraw();
  const kind = bindKind($('#tp-kg'), $('#tp-reps'), $('#tp-rl'));
  kind.set(loadKind(kg0), tmOf(reps0), kg0);
  const pri = own ? null : bindPrio(ex.prio, tpLinked(ex));
  $('#tp-ok').onclick = () => {
    const err = t => { const e = $('#tp-err'); e.textContent = t; e.hidden = false; };
    if (mode && timeUnit(kind.reps())) return err('EMOM działa z powtórzeniami. Wybierz „Powtórzenia” albo zwykłe serie.');
    if (own) {
      const n = $('#tp-sets').value.trim(), min = ownSetsMin(ex), val = { sets: n, reps: kind.reps(), kg: kind.kg(), ...(emOk ? { mode } : {}) };
      if (!/^\d+$/.test(n) || +n < 1 || +n > SETS_MAX) return err((mode ? 'Rundy' : 'Serie') + ': liczba od 1 do ' + SETS_MAX + '.');
      if (+n < min && +n !== ex.sets) return err('Masz już zapisaną serię ' + min + '. Najpierw usuń zbędne serie: „⋯ → Popraw albo usuń serie”.');
      if (!val.reps || val.reps.length > 12) return err('Wpisz powtórzenia, np. 5 albo 6-8.');
      const k = num(val.kg); if (isNum(k) && (k < 0 || k > 500)) return err('Kg: liczba od 0 do 500.');
      ownExSend(ex, val); closeSheet(); renderTrening(); toast('Zmieniono: ' + ex.name + '.');
      return;
    }
    const tr = $('#tp-tempo').value.trim(), tn = tr ? tempoNorm(tr) : { t: '' };
    if (tn.err) return err(tn.err);
    const ch = { order: ex.order }, val = { sets: $('#tp-sets').value.trim(), reps: kind.reps(), kg: kind.kg(), rpe: $('#tp-rpe').value.trim(), prio: pri.prio(), tempo: tn.t };
    Object.keys(val).forEach(f => { const o = ex[f] === null || ex[f] === undefined ? '' : String(typeof ex[f] === 'number' ? fmtKg(ex[f]) : ex[f]); if (val[f] !== o) ch[f] = val[f]; });
    if (emOk && mode !== was.mode) ch.mode = mode;
    // obwód: zmiana połączenia z poprzednim przestawia litery tego ćwiczenia i sąsiadów (tylko ta jednostka)
    const lk = tpPrev(ex) && pri.link() !== tpLinked(ex) ? linkChanges(curExs(), ex.order, pri.link()) : [];
    const exs = [ch];
    lk.forEach(x => { const o = exs.find(y => y.order === x.order); if (o) o.circuit = x.circuit; else exs.push(x); });
    if (Object.keys(ch).length < 2 && exs.length < 2 && !tpNext()) { closeSheet(); return; }
    if (navigator.onLine === false) return err('Bez sieci planu nie zmienisz. Serie zapisują się dalej.');
    const b = $('#tp-ok'); b.disabled = true; b.textContent = 'Zapisuję…';
    call('trPlan', LIVE, { week: cur.week, day: cur.day, live: true, next: tpNext(), ex: exs.filter(x => Object.keys(x).length > 1) }).then(r => {
      if ('mode' in ch) emClock(ex, !!mode);
      tpApply(r); closeSheet(); renderTrening();
      const w = (r.weeks || []).length; toast(!r.n ? 'Bez zmian.' : 'Plan zmieniony' + (w > 1 ? ' (ten tydzień i ' + (w - 1) + ' ' + plural(w - 1, 'kolejny', 'kolejne', 'kolejnych') + ').' : '.'));
    }).catch(e => { b.disabled = false; b.textContent = 'Zapisz w planie'; err(e.message); });
  };
}
/* ---------- „⋯ → Kolejność i nazwy” zapisanej jednostki (editUnit, 26.11.2026): trener w „Prowadź” każda jednostka, klient własny trening ----------
 * Ćwiczenie z zapisanym wpisem stoi w miejscu (id serii w Logu ma numer ćwiczenia), obwód przesuwa się w całości; tylko z siecią. */
let ORD = null;
const ordOk = s0 => !!s0 && !!(LIVE || (s0.own && ownOn()));
function openOrder(){
  const exs = PLAN.filter(r => r.week === cur.week && r.day === cur.day).sort(byPos);
  if (!exs.length) return;
  ORD = { list: exs.map(ex => ({ order: ex.order, name: ex.name, name0: ex.name, c: isEmom(ex) ? '' : ex.circuit || '', lock: Object.keys(exLogs(ex)).length > 0,
    info: ex.sets + ' × ' + repsTxt(ex.reps) + (ex.kg !== '' ? ' · ' + (typeof ex.kg === 'number' ? fmtKg(ex.kg) + ' kg' : ex.kg) : ''), sw: (withSwap(ex).swap || {}).to || '' })), seq0: exs.map(ex => ex.order), ren: -1, pick: -1 };
  const nx = LIVE && !exs[0].own;
  openSheet(`<h2 id="sheet-t">Kolejność i nazwy</h2><p class="sub">${esc(exs[0].title || cur.day)} · ${ik('up')} ${ik('down')} przesuwa, ${ik('edit')} poprawia nazwę</p>
    <div id="or-list"></div>
    ${nx ? '<label class="chk"><input type="checkbox" id="or-next"> Nową nazwę także w kolejnych tygodniach tej jednostki</label>' : ''}
    <p class="hint" id="or-err" role="alert" hidden></p>
    <button type="button" class="btn p" id="or-ok">Zapisz</button>
    <button type="button" class="btn" data-close>Anuluj</button>`);
  ordDraw();
  $('#or-ok').onclick = ordSave;
}
function ordDraw(){
  const box = $('#or-list'); if (!box) return;
  const L = ORD.list, a = L.map(e => ({ c: e.c, lock: e.lock }));
  const same = (i, j) => !!L[j] && L[i].c && L[j].c === L[i].c, size = c => L.filter(e => e.c === c).length;
  const item = (e, i) => `<div class="ow-it ord">${ORD.ren === i ? ordNameIn(i, e.name) : `<div class="ow-nm"><b>${esc(e.name)}</b>${ordRenBtn(i, e.name)}${e.lock ? '<span class="lk">' + ik('lock') + '</span>' : ordMvBtns(a, i, false, e.name)}</div>`}
      <small>${esc(e.info)}${e.sw ? ' · dziś zamiana: ' + esc(e.sw) : ''}${e.lock ? ' · zapisane serie, zostaje na miejscu' : ''}</small></div>`;
  box.innerHTML = L.map((e, i) => (e.c && !same(i, i - 1) && size(e.c) > 1 ? `<div class="ow-grp"><div class="ow-gh"><b>${size(e.c) === 2 ? 'Superseria' : 'Obwód'} ${esc(e.c)} · na zmianę</b>${ordMvBtns(a, i, true, (size(e.c) === 2 ? 'superseria ' : 'obwód ') + e.c)}</div>` : '') +
    item(e, i) + (e.c && !same(i, i + 1) && size(e.c) > 1 ? '</div>' : '')).join('');
  ordBind(box, ORD, ordDraw);
}
/** wynik editUnit: nowe numery i nazwy w planie telefonu; zamiany, komentarze, notatki i zwinięcie idą za ćwiczeniem */
function ordApply(r){
  const rows = r.rows || [], mp = {};
  rows.forEach(x => { if (x.to !== x.order) mp[x.order] = x.to; });
  const unit = DATA.plan.filter(p => p.week === cur.week && p.day === cur.day);
  rows.forEach(x => { const row = unit.find(p => p.order === x.order); if (row) { row._to = x.to; if (x.name !== row.name) { row.name = x.name; row.group = ''; row.swaps = []; } if ('pos' in x) { if (x.pos) row.pos = x.pos; else delete row.pos; } } });   // pos: kolejność z kolumny kolejnosc (nr zostają)
  unit.forEach(p => { if ('_to' in p) { p.order = p._to; delete p._to; } });
  if (Object.keys(mp).length) {
    const pre = cur.week + '|' + cur.day + '|', remap = m => { const out = {}; Object.keys(m).forEach(k => { const o = k.indexOf(pre) === 0 ? Number(k.slice(pre.length)) : NaN; out[o in mp ? pre + mp[o] : k] = m[k]; }); return out; };
    [[SWK, swGet], [ENK, enGet], [FK, foldGet]].forEach(([k, get]) => { try { localStorage.setItem(k, JSON.stringify(remap(get()))); } catch (e) {} });
    const t = remap(TND); Object.keys(TND).forEach(k => delete TND[k]); Object.assign(TND, t); LN = remap(LN);
    const tp = remap(TNP); Object.keys(TNP).forEach(k => delete TNP[k]); Object.assign(TNP, tp);
  }
  PLAN = DATA.plan; try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
function ordSave(){
  const err = t => { const e = $('#or-err'); e.textContent = t; e.hidden = false; };
  const L = ORD.list, orig = ORD.seq0, seq = L.map(e => e.order), moved = seq.some((o, k) => o !== orig[k]);
  L.forEach(e => { e.name = String(e.name).trim().replace(/\s+/g, ' ').slice(0, 80); });
  if (L.some(e => !e.name)) { ORD.ren = L.findIndex(e => !e.name); ordDraw(); return err('Wpisz nazwę ćwiczenia.'); }
  const names = L.filter(e => e.name !== e.name0).map(e => ({ order: e.order, name: e.name }));
  if (!moved && !names.length) { closeSheet(); return; }
  if (navigator.onLine === false) return err('Bez sieci kolejności ani nazw nie zmienisz. Serie zapisują się dalej.');
  const nx = $('#or-next'), b = $('#or-ok'); b.disabled = true; b.textContent = 'Zapisuję…';
  const fxo = FX && FXI !== null ? (focusSteps(curExs(), CIRC)[FXI] || {}).orders : null;
  call('editUnit', Object.assign({ week: cur.week, day: cur.day, names, next: !!(nx && nx.checked) }, moved ? { seq } : {})).then(r => {
    ordApply(r); closeSheet();
    if (fxo) { const to = ((r.rows || []).find(x => x.order === fxo[0]) || {}).to || fxo[0], ex = curExs(), i = focusSteps(ex, circuitGroups(ex)).findIndex(st => st.orders.includes(to)); if (i >= 0) { FXI = i; FXM = true; } }   // tryb skupienia: zostaje to samo ćwiczenie
    renderTrening();
    const w = (r.weeks || []).length;
    toast(moved && names.length ? 'Zapisano kolejność i nazwy.' : moved ? 'Zapisano kolejność.' : 'Zapisano nazwę' + (w ? ' (też ' + w + ' ' + plural(w, 'kolejny tydzień', 'kolejne tygodnie', 'kolejnych tygodni') + ').' : '.'));
  }).catch(e => { b.disabled = false; b.textContent = 'Zapisz'; err(e.message); });
}
if (VIEW) {   // widok klienta na urządzeniu trenera: pasek w kolorze ostrzeżenia, „✕ Mój trening” = plan trenera (adres bez ?k=)
  document.body.classList.add('view');
  const lb = $('#live-back'); lb.hidden = false; lb.innerHTML = ik('close') + ' Mój trening'; lb.href = './'; lb.setAttribute('aria-label', 'Widok klienta: wróć do swojego treningu');
}
if (LIVE) {
  document.body.classList.add('live');
  document.querySelectorAll('#nav [data-tab="dysp"], #nav [data-tab="trener"]').forEach(b => { b.hidden = true; });
  const lb = $('#live-back'); lb.hidden = false; lb.href = 'trener.html#k/' + encodeURIComponent(LIVE);
  if (EMB) { document.body.classList.add('emb'); lb.target = '_top'; }
  $('#main').addEventListener('click', e => {
    const tp = e.target.closest('[data-tplan]'); if (tp) return openTPlan(+tp.dataset.tplan);
    const ts = e.target.closest('[data-tsets]'); if (ts) return liveSets(ts);
    const box = e.target.closest('.tnote'); if (!box) return;
    const tx = curExs().find(x => x.order === +box.dataset.tn);
    if (tx && e.target.closest('[data-tno]')) { TNO[lnKey(tx)] = 1; return tnRedraw(tx, true); }
    if (tx && e.target.closest('[data-tnc]')) { const k = lnKey(tx), v = box.querySelector('textarea').value.trim(), d = TND[k]; delete TND[k];
      if (d && v !== String(liveNoteOf(tx).text || '').trim()) { TND[k] = d; toast('Notatka niezapisana: dotknij „Zapisz” albo wyczyść pole.'); return; }
      delete TNO[k]; return tnRedraw(tx); }
    const p = e.target.closest('[data-tnp]');
    if (p) { box.querySelectorAll('[data-tnp]').forEach(x => x.setAttribute('aria-pressed', String(x === p)));
      const ex = curExs().find(x => x.order === +box.dataset.tn); if (ex) TND[lnKey(ex)] = { text: box.querySelector('textarea').value, pub: p.dataset.tnp === '1' };
      box.querySelector('.tn-s').textContent = p.dataset.tnp === '1' ? 'Klient zobaczy ją w zakładce Trener (po zapisaniu).' : 'Tylko dla Ciebie (po zapisaniu).'; return; }
    if (e.target.closest('[data-tns]')) liveNoteSave(box);
  });
  $('#main').addEventListener('input', e => {
    const box = e.target.closest('.tnote'); if (!box) return;
    const ex = curExs().find(x => x.order === +box.dataset.tn); if (!ex) return;
    TND[lnKey(ex)] = { text: e.target.value, pub: box.querySelector('[data-tnp="1"]').getAttribute('aria-pressed') === 'true' };
  });
}
function exLogs(ex){ // wpisy Logu tego ćwiczenia w bieżącej jednostce: {seria: log}, lokalne mają pierwszeństwo
  const out = {};
  for (const k in LOGS) {
    const p = String(k).split('|');
    if (p[1] !== String(cur.week) || p[2] !== String(cur.day) || p[3] !== String(ex.order)) continue;
    if (p[0] === 'local' || !out[p[4]]) out[p[4]] = LOGS[k];
  }
  Object.keys(out).forEach(k => { if (out[k].deleted) delete out[k]; });
  return out;
}
/* ---------- komentarz klienta do ćwiczenia: telefon (en_<klucz>), w Logu kolumna „uwagi” każdej serii ćwiczenia ---------- */
const ENK = 'en_' + KEY;
function enGet(){ try { return JSON.parse(localStorage.getItem(ENK) || '{}'); } catch (e) { return {}; } }
function exNote(ex){
  const m = enGet(), k = swKey(ex);
  if (k in m) return m[k];
  const l = Object.values(exLogs(ex)).find(x => !blank(x.uwagi) && !/SKIP/.test(x.typ || ''));
  return l ? String(l.uwagi) : '';
}
function setNote(ex, t){
  const m = enGet(); m[swKey(ex)] = t;
  try { localStorage.setItem(ENK, JSON.stringify(m)); } catch (e) {}
  Object.values(exLogs(ex)).forEach(l => { if (!/SKIP/.test(l.typ || '')) l.uwagi = t; });
  const saved = Object.keys(exLogs(ex)).some(k => k !== '0');
  if (saved) send('logNote', { week: cur.week, day: cur.day, order: ex.order, note: t }).catch(() => {});
  toast(saved ? 'Komentarz zapisany.' : 'Komentarz zapisze się razem z pierwszą serią.');
}
function loggedSets(ex){
  let warm = 0, extra = 0, drop = 0;
  Object.keys(exLogs(ex)).forEach(s => {
    let m;
    if ((m = /^R(\d+)$/.exec(s))) warm = Math.max(warm, +m[1]);
    else if ((m = /^D(\d+)$/.exec(s))) drop = Math.max(drop, +m[1]);
    else if (+s > ex.sets) extra = Math.max(extra, +s - ex.sets);
  });
  return { warm, extra, drop };
}
/** wysiłek serii = światło (lib EFF): PRO pokazuje liczbę RPE albo RIR, PROSTY słowo; bez światła „oceń” (RPE puste) */
function effInner(rpe, st){
  if (st === 'x') return `<i class="d x" aria-hidden="true">✕</i><small>${SIMPLE ? 'nieudana' : 'fail'}</small>`;
  const q = st ? lightOf(rpe) : '';
  if (!q) return '<i class="d" aria-hidden="true"></i><small>oceń</small>';
  const txt = SIMPLE ? EFF[q].label : SCALE === 'RIR' ? 'RIR ' + fmtKg(rirOfRpe(rpe)) : fmtKg(num(rpe));
  return `<i class="d ${EFF[q].c}" aria-hidden="true"></i><b>${esc(txt)}</b>`;
}
const effLabel = (rpe, st) => st === 'x' ? 'nieudana' : st && lightOf(rpe) ? EFF[lightOf(rpe)].label + (SIMPLE ? '' : ', RPE ' + fmtKg(num(rpe))) : 'bez oceny';
// etykieta zaczyna się od widocznego napisu (WCAG 2.5.3: sterowanie głosem „dotknij oceń”)
const effAria = (rpe, st) => { const q = st ? lightOf(rpe) : '';
  const vis = st === 'x' ? (SIMPLE ? 'nieudana' : 'fail') : !q ? 'oceń' : SIMPLE ? EFF[q].label : SCALE === 'RIR' ? 'RIR ' + fmtKg(rirOfRpe(rpe)) : fmtKg(num(rpe));
  return vis + ', jak ciężko: ' + effLabel(rpe, st) + ' – dotknij, aby ocenić'; };
const effBtn = (rpe, st) => `<button type="button" class="ef" aria-label="${esc(effAria(rpe, st))}">${effInner(rpe, st)}</button>`;
/**
 * dokładne RPE w zakresie światła (tylko PRO, przy zaznaczonym świetle); RIR = 10 − RPE.
 * wide = ćwiczenie A albo bój: przy 🟢 także 5–6,5 (lib effFine); oly = bój: dopisek, że bardzo lekko otwiera „max dziś”
 */
function fineHtml(q, rpe, wide, oly){
  const vs = effFine(q, wide);
  if (SIMPLE || !vs.length) return '';
  const rir = SCALE === 'RIR', e = EASY_RPE;
  return `<div class="fine">Dokładniej, ${rir ? 'RIR' : 'RPE'}: ${vs.map(v => `<button type="button" data-v="${v}" aria-pressed="${num(rpe) === v}">${fmtKg(rir ? 10 - v : v)}</button>`).join('')}` +
    (oly && q === 'L' ? `<small class="fe">${rir ? 'RIR ≥ ' + fmtKg(10 - e) : 'RPE ≤ ' + fmtKg(e)} = bardzo łatwo: otwiera „max dziś”</small>` : '') + '</div>';
}
/** wybór światła pod wierszem: dotknięcie = seria zapisana z tym RPE */
const effPick = (q, rpe, wide) => `<div class="efp" role="group" aria-label="Jak ciężko">` +
  ['L', 'S', 'W', 'X'].map(k => `<button type="button" data-q="${k}" aria-pressed="${q === k}"><i class="d ${EFF[k].c}" aria-hidden="true">${k === 'X' ? '✕' : ''}</i><b>${EFF[k].label}</b><small>${effHint(k, !SIMPLE && SCALE === 'RIR')}</small></button>`).join('') +
  (q && q !== 'X' ? fineHtml(q, rpe, wide) + '<button type="button" class="rclr" data-q="">Bez oceny (zostaje ✓)</button>' : '') + '</div>';
/** seria czeka w kolejce offline → pole żółte także po ponownym otwarciu */
const queued = (ex, set) => qGet().some(it => it.fn === 'logSet' && it.payload.week === cur.week && it.payload.day === cur.day && it.payload.order === ex.order && String(it.payload.set) === String(set));
const STATE_TXT = { '': 'niezapisana – dotknij: zrobiona', ok: 'zrobiona – dotknij: nieudana', x: 'nieudana – dotknij: wyczyść' };
const CAM_SVG = ik('cam');
/** seria „/str” z dwoma polami L / P: robocza, dodatkowa i drop; bez bojów (strony 1.12) */
const sidesRow = (ex, kind) => (kind === 'p' || kind === 'x' || kind === 'd') && !isOly(ex) && perSide(ex.reps);
const sidesHead = ex => !isOly(ex) && perSide(ex.reps);
/** pola L / P → ukryte pole .reps = słabsza strona; zwraca „L10 P8” albo '' (brak którejś strony) */
function sdSync(row){
  const a = row.querySelector('.sdl'), b = row.querySelector('.sdr'), r = row.querySelector('.reps'); if (!a || !b || !r) return '';
  const l = num(fv(a)), p = num(fv(b));
  if (isNum(l) && isNum(p)) { r.value = fmtKg(Math.min(l, p)); r.classList.remove('ph'); return sidesTxt(l, p); }
  const one = isNum(l) ? l : isNum(p) ? p : NaN; if (isNum(one)) { r.value = fmtKg(one); r.classList.remove('ph'); }
  return '';
}
/** powtórzenia do tonażu z wiersza: L + P przy stronach, inaczej pole .reps */
const rowTonReps = r => { const a = r.querySelector('.sdl'), b = r.querySelector('.sdr'); if (a && b) { const l = num(fv(a)), p = num(fv(b)); if (isNum(l) && isNum(p)) return l + p; } return num(fv(r.querySelector('.reps'))); };
/* ---------- masa ciała w seriach (4.12): plan bez kg (np. dipy) → „BW” z wyboru klienta albo z ostatniego razu ----------
 * Wybór „⋯ → Masa ciała (BW)” / „Z ciężarem (kg)” zapamiętany po nazwie ćwiczenia w bw_<klucz>, więc działa też w kolejnych tygodniach. */
function bwPrefs(){ try { return JSON.parse(localStorage.getItem('bw_' + KEY) || '{}') || {}; } catch (e) { return {}; } }
const bwName = ex => String(ex.name || '').trim().toLowerCase();
/** co klient robił w tym ćwiczeniu: 'bw' / 'kg' (liczba) w tej jednostce, inaczej ostatnim razem; '' = nic nie wiadomo (puste kg) */
function bwSeen(ex){
  const kinds = Object.entries(exLogs(ex)).filter(([k]) => workSet(k)).map(([, l]) => l.kg).filter(v => !blank(v) && String(v).trim() !== '');
  if (kinds.some(v => loadKind(v) === 'bw')) return 'bw';
  if (kinds.some(v => loadKind(v) === 'kg')) return 'kg';
  const t = lastTop(dLogs(), ex.name, cur.week, cur.day), v = t ? String(t.kg).trim() : '';
  return !v || v === 'NaN' ? '' : loadKind(v) === 'bw' ? 'bw' : loadKind(v) === 'kg' ? 'kg' : '';
}
/** ciężar z planu do pustych pól serii roboczych: ex.kg albo „BW” / '' wg wyboru klienta (lib bwPlan); bez historii BW domyślnie (lib bwDefault) */
function planKg(ex){
  if (!bwSwitch(ex.kg) || isOly(ex)) return ex.kg;
  const p = bwPrefs()[bwName(ex)];
  return bwPlan(ex.kg, p === undefined ? undefined : !!p, bwSeen(ex), !isEmom(ex) && bwDefault(ex.prio, ex.reps));
}
/** pozycja w „⋯”: 'on' = przełącz na BW, 'off' = na kg, '' = bez (liczba albo guma w planie, bój, EMOM, pominięte) */
const bwOpt = ex => !bwSwitch(ex.kg) || isOly(ex) || isEmom(ex) || (ex.skip && !ex.sets) ? '' : loadKind(planKg(ex)) === 'bw' ? 'off' : 'on';
/** „⋯ → Masa ciała / Z ciężarem”: zapamiętuje wybór, zmienia podpowiedzi pustych serii i kg zapisanych serii (BW ↔ puste, zapis od razu) */
function bwSet(ex, on){
  const all = bwPrefs(); all[bwName(ex)] = on ? 1 : 0;
  try { localStorage.setItem('bw_' + KEY, JSON.stringify(all)); } catch (e) {}
  document.querySelectorAll(`.set[data-o="${ex.order}"]:not(.lk)`).forEach(r => {
    if (r.dataset.k === 'w' || r.dataset.k === 'd') return;
    const i = r.querySelector('.kg'); if (!i) return;
    const v = i.value.trim();
    if (!r.dataset.st) { if (v === '' || loadKind(v) === 'bw') { i.value = ''; setPh(i, on ? 'BW' : ''); } return; }
    if (on && v === '') { i.value = 'BW'; i.dispatchEvent(new Event('change', { bubbles: true })); }
    else if (!on && loadKind(v) === 'bw') { i.value = ''; setPh(i, ''); i.dispatchEvent(new Event('change', { bubbles: true })); }
  });
  toast(on ? ex.name + ': masa ciała (BW).' : ex.name + ': z ciężarem, wpisz kg.');
}
function rowHtml(ex, set, kind, def){
  const cls = SIMPLE ? 'simple' : '';
  const l = getLog(ex, set) || {}, d = def || {};
  // pole puste + propozycja (z planu, z poprzedniej serii, drop ~80%) jako szary placeholder; zapisana seria = wartość z Logu
  const kg = blank(l.kg) ? '' : l.kg, reps = blank(l.powt) ? '' : l.powt;
  const kgP = kind === 'p' ? planKg(ex) : (blank(d.kg) ? '' : d.kg);
  const rr = kind === 'p' || kind === 'x' ? repRange(ex.reps) : null;          // zakres „8-12”: podpowiedź „8–12” bez wartości, klient wpisuje, ile zrobił
  const repsP = kind === 'p' ? (rr ? '' : repsDefault(ex.reps) || '') : (blank(d.reps) ? '' : d.reps);
  const fail = /FAIL/.test(l.typ || ''), st = l.wykonane !== 'TAK' ? '' : fail ? 'x' : 'ok';
  const drop = (kind === 'p' || kind === 'x') && /DROP/.test(l.typ || '');
  const lk = !!ex.led && !LIVE && !!l.id && !/^local/.test(l.id) && l.autor !== 'klient' ? ' lk' : '';   // seria trenera w treningu z trenerem: klient jej nie zmienia
  const phAttr = (v, lbl) => blank(v) ? ` placeholder="${lbl}" data-ph=""` : ` placeholder="${esc(fmtKg(v))}" data-ph="${esc(fmtKg(v))}"`;
  const kgIn = `<input inputmode="decimal" class="kg${blank(kgP) ? '' : ' ph'}" value="${esc(fmtKg(kg))}"${phAttr(kgP, 'kg')} aria-label="kg">`;
  const cx = cxEx(ex), cxT = !cx ? '' : blank(reps) ? kind === 'p' ? cxTxt(cx) : d.cx || '' : cxOf(l);   // kompleks (28.12): układ „(5+5)”, Log.uklad; ukryte pole .reps = suma
  const rl = repsLabel(ex.reps);                                               // ćwiczenie na czas („30 s”): w polu sekundy zamiast powtórzeń
  const sd = sidesRow(ex, kind);                                               // „/str” (1.12): lewa i prawa osobno, Log.strony; ukryte pole .reps = słabsza strona
  const repsIn = `<input inputmode="decimal" class="reps${blank(repsP) ? '' : ' ph'}${sd || cx ? ' sdh' : ''}"${cx ? ` data-cx="${esc(cxT)}"` : ''} value="${esc(fmtKg(reps))}"${phAttr(repsP, rr && blank(repsP) ? rr.lo + '–' + rr.hi : rl)}${sd || cx ? ' tabindex="-1" aria-hidden="true"' : ''} data-u="${rl}"${rr ? ` data-rr="${rr.lo}–${rr.hi}"` : ''} aria-label="${rl === 'powt.' ? 'powtórzenia' : rl === 'min' ? 'minuty' : rl === 'metry' ? 'metry' : 'sekundy'}">`;
  // seria na czas („45 s”): niezapisana = przycisk stopera ▶ (pole sekund schowane, „Wpiszę ręcznie” je pokazuje); zapisana = zwykłe pole
  const goal = kind !== 'w' && !isOly(ex) ? stwGoal(ex.reps) : null;
  let sdIn = '';
  if (sd) {
    const so = sidesOf(l.strony), side = (k, v, t) => `<label class="sdx"><i aria-hidden="true">${k}</i><input inputmode="decimal" class="sdi sd${k === 'L' ? 'l' : 'r'}${blank(repsP) || v !== '' ? '' : ' ph'}" value="${esc(v)}"${phAttr(repsP, rl)} aria-label="${rl === 'powt.' ? 'powtórzenia' : 'sekundy'}, strona ${t}"></label>`;
    sdIn = `<div class="sdp">${side('L', so ? fmtKg(so.l) : '', 'lewa')}${side('P', so ? fmtKg(so.p) : '', 'prawa')}</div>`;
  }
  const repsCell = !goal ? (sd ? `<div class="sdw">${sdIn}${repsIn}</div>` : repsIn + (cx ? cxBtn(cxT || String(fmtKg(reps)), blank(reps)) : ''))
    : `<div class="rw">${sdIn}${repsIn}<button type="button" class="stw" aria-label="Stoper: seria ${setLabel(set, kind)}, cel ${goal.sec} s${goal.sides ? ' na stronę, najpierw lewa' : ''}"><i aria-hidden="true">${ik('play')}</i><b>${goal.sec}</b>${sd ? '<small>L → P</small>' : ''}</button></div>`;
  const rpe0 = st === 'ok' && isNum(num(l.rpe)) ? num(l.rpe) : '';                    // światło = widok RPE z Logu; bez wpisu brak oceny
  const rpeCell = kind === 'w' ? `<div class="lbl">${SIMPLE ? 'rozgrzewka' : 'rozgrz.'}</div>` : effBtn(rpe0, st);
  const oly = isOly(ex) && kind !== 'w', q = oly ? rateOf(l) : '';
  // kamera przy serii roboczej, dodatkowej i drop (nie przy rozgrzewce); wypełniona = jest film albo prędkość
  const has = !!l.film_link || !blank(l.vbt_ms) || !!l.sciezka;
  const camCell = kind === 'w' ? '<div></div>'
    : `<button type="button" class="cam ${has ? 'has' : ''}" aria-label="Film${SIMPLE ? '' : ' i prędkość'}: seria ${setLabel(set, kind)}${has ? ' (dodano)' : ''}">${CAM_SVG}</button>`;
  // robocze i dodatkowe: dotknięcie numeru zmienia typ serii (zwykła → drop → nieudana); boje: ocena światłami
  const num0 = !oly && !SIMPLE && (kind === 'p' || kind === 'x')   // PROSTY: bez przełączania typu (przypadkowe dotknięcia); drop = „+ drop set”, nieudana = ✓ / światło
    ? `<button type="button" class="nt" aria-label="Seria ${setLabel(set, kind)}: ${fail ? 'nieudana' : drop ? 'drop' : 'zwykła'}, dotknij, aby zmienić typ">${setLabel(set, kind)}<small></small></button>`
    : `<span>${setLabel(set, kind)}</span>`;
  if (oly) return `<div class="set ${cls}${lk} oly k-${kind} ${fail ? 'fail' : ''}" data-o="${ex.order}" data-s="${set}" data-k="${kind}" data-st="${st}" data-rate="${q}" data-rpe="${esc(String(rpe0))}">
      <div class="n">${num0}${lk ? ik('lock', 'lkm') : ''}</div>
      ${kgIn}
      ${repsCell}
      <button type="button" class="lt ${queued(ex, set) ? 'pend' : ''}" aria-label="${q ? RATE[q].label : 'oceń'}, ocena podejścia – dotknij, aby ocenić">${lightsHtml(q)}<small>${q ? RATE[q].label : 'oceń'}</small></button>
      ${camCell}
    </div>`;
  const ez = kind !== 'w' && easySet(easyOf(ex), set) ? ' ez' : '';
  return `<div class="set ${cls}${lk} k-${kind} ${fail ? 'fail' : ''} ${drop ? 't-d' : ''}${ez}${sd ? ' sd' : ''}" data-o="${ex.order}" data-s="${set}" data-k="${kind}" data-st="${st}" data-rpe="${esc(String(rpe0))}">
      <div class="n">${num0}${lk ? ik('lock', 'lkm') : ''}</div>
      ${kgIn}
      ${repsCell}
      ${rpeCell}
      <button class="ok ${queued(ex, set) ? 'pend' : ''}" aria-label="Seria ${STATE_TXT[st]}">${st === 'x' ? '✕' : '✓'}</button>
      ${camCell}
    </div>`;
}
/** pole serii: wartość wpisana, a gdy puste — propozycja z placeholdera (z planu albo z poprzedniej serii) */
const fv = el => !el ? '' : el.value.trim() !== '' ? el.value : (el.dataset.ph || '');
const setPh = (el, v) => { v = v === undefined || v === null ? '' : String(v); el.dataset.ph = v; el.placeholder = v || (el.classList.contains('kg') ? 'kg' : el.dataset.rr || el.dataset.u || 'powt.'); el.classList.toggle('ph', !!v); };
const setLabel = set => set;   // numer serii taki sam w PROSTYM i PRO (5.12, kajet: dawniej „S1” w PRO); rozgrzewka R1…, drop D1… przychodzą już z literą
/** proponowana rozgrzewka (lib warmupSets): tylko ćwiczenie główne (A) z liczbą kg w planie, nie na czas */
const warmPlan = ex => warmBase(ex).map(w => { const c = cxEx(ex) && cxWarm(ex.reps, w.reps); return c ? Object.assign(w, { reps: cxSum(c), cx: cxTxt(c) }) : w; });   // kompleks: rozgrzewka też w układzie
const warmBase = ex => ex.prio !== 'A' || timeUnit(ex.reps) || (ex.skip && !ex.sets) ? []
  : window.TL.warmupSets(num(ex.kg), repsDefault(ex.reps), { bar: BAR, oly: isOly(ex), noBar: window.TL.noBar(ex.name) });
const warmTxt = w => `<span class="wu-s">${w.map(x => `<span>${x.bar ? (SIMPLE ? 'sam gryf' : 'gryf') : fmtKg(x.kg)} × ${x.cx || x.reps}</span>`).join('<span class="sr"> · </span>')}</span>`;
const dropDefault = (ex, fromKg) => window.TL.dropDefault(ex.kg, fromKg);   // ~80% ostatniego ciężaru, w dół do 2,5 kg
const PLAY_SVG = ik('how');
const MORE_SVG = ik('more');
/** „⋯” w nagłówku karty: rzadkie akcje (komentarz, zamiana, pominięcie) */
/** PROSTY: „+ drop set” schowany pod „⋯” karty, chyba że plan ma drop sety albo jakiś już jest */
const dropHid = (ex, nd) => SIMPLE && !plannedDrops(ex) && !nd;
function openMore(ex){
  const sk = ex.skip, gone = sk && !ex.sets;
  openSheet(`<h2 id="sheet-t">${esc(ex.name)}</h2><p class="sub">Więcej akcji</p>
    <div class="opts act">
      ${fixRows(ex).length ? `<button type="button" class="opt" data-mfix="${ex.order}"><i aria-hidden="true">${ik('edit')}</i>Popraw albo usuń serie<small>kg, powtórzenia, ocena, zbędna seria</small></button>` : ''}
      ${bwOpt(ex) ? `<button type="button" class="opt" data-mbw="${bwOpt(ex)}"><i aria-hidden="true">${ik('swap')}</i>${bwOpt(ex) === 'on' ? 'Masa ciała (BW)<small>bez ciężaru, np. dipy, podciąganie</small>' : 'Z ciężarem (kg)<small>wpiszesz kg w seriach</small>'}</button>` : ''}
      ${LIVE ? `<button type="button" class="opt" data-mplan="${ex.order}"><i aria-hidden="true">${ik('cal')}</i>Zmień plan…<small>serie, powt., kg, tryb, RPE, tempo</small></button>`
        : ownExOk(ex) ? `<button type="button" class="opt" data-mplan="${ex.order}"><i aria-hidden="true">${ik('cal')}</i>Zmień serie, powt., kg…<small>także tryb: zwykłe serie albo EMOM</small></button>` : ''}
      <button type="button" class="opt" data-mnote="${ex.order}"><i aria-hidden="true">${ik('reply')}</i>Komentarz do ćwiczenia</button>
      ${SWAP && !gone && (!ex.swap || (LIVE && ex.led)) ? `<button type="button" class="opt" data-swap="${ex.order}"><i aria-hidden="true">${ik('swap')}</i>${LIVE && ex.led ? 'Zmień ćwiczenie<small>trening bez planu: na stałe w tej jednostce</small>' : 'Zamień ćwiczenie'}</button>` : ''}
      ${exTempo(ex) && tempoSaved(ex) ? `<button type="button" class="opt" data-tmpm="${ex.order}"><i aria-hidden="true">${ik('timer')}</i>${tempoMiss(ex) ? '<span>Tempo jednak wyszło</span><small>cofa znacznik dla trenera</small>' : '<span>Tempo nie wyszło</span><small>trener zobaczy to przy seriach</small>'}</button>` : ''}
      ${SIMPLE && !gone && document.querySelector(`[data-drop="${ex.order}"][hidden]`) ? `<button type="button" class="opt" data-mdrop="${ex.order}"><i aria-hidden="true">${ik('easier')}</i>Dodaj drop set<small>od razu lżej, do zmęczenia</small></button>` : ''}
      ${sk ? '' : `<button type="button" class="opt" data-skip="${ex.order}"><i aria-hidden="true">${ik('skip')}</i>${ex.prio === 'B' ? 'Pomiń' : 'Pomiń…<small>z powodem dla trenera</small>'}</button>`}
      ${circOpt(ex) ? `<button type="button" class="opt" data-mcirc="${circOpt(ex)}"><i aria-hidden="true">${ik('link')}</i>${circOpt(ex) === 'on' ? 'Połącz z poprzednim<small>superseria z: ' + esc(circPrev(ex).name) + '</small>' : 'Rozłącz z poprzednim<small>osobno od: ' + esc(circPrev(ex).name) + '</small>'}</button>` : ''}
      ${emOpt(ex) ? `<button type="button" class="opt" data-memom="${emOpt(ex)}"><i aria-hidden="true">${ik('timer')}</i>${emOpt(ex) === 'off' ? 'Zwykłe serie (bez EMOM)<small>zapisane serie zostają</small>' : emOpt(ex) === 'name' ? 'Popraw nazwę: ' + esc(emomName(ex.name)) + '<small>EMOM zostaje jako tryb, wraca film i historia</small>' : 'Zrób z tego EMOM<small>runda co minutę, z zegarem; zapisane serie zostają</small>'}</button>` : ''}
      ${edOn(ex) ? `<button type="button" class="opt" data-del="${ex.order}"><i aria-hidden="true">${ik('trash')}</i>Usuń z treningu…<small>np. brak sprzętu</small></button>` : ''}
    </div>
    <button type="button" class="btn" data-close>Zamknij</button>`);
  const on = (sel, f) => { const b = $('#sheet ' + sel); if (b) b.onclick = () => { closeSheet(); f(); }; };
  on('[data-swap]', () => openSwap(ex));
  on('[data-skip]', () => openSkip(ex));
  on('[data-del]', () => openDel(ex));
  on('[data-mnote]', () => openNote(ex));
  on('[data-mfix]', () => fixOn(ex));
  on('[data-mplan]', () => openTPlan(ex.order));
  const bwTo = bwOpt(ex) === 'on';
  on('[data-mbw]', () => bwSet(ex, bwTo));
  on('[data-mdrop]', () => { const d = document.querySelector(`[data-drop="${ex.order}"]`); if (d) { d.hidden = false; d.click(); } });
  on('[data-tmpm]', () => setTempoMiss(ex, !tempoMiss(ex)));
  on('[data-memom]', () => emSet(ex, emOpt(ex) !== 'off'));
  on('[data-mcirc]', () => circSet(ex, circOpt(ex) === 'on'));
}
/* ---------- „⋯ → Popraw zapisane serie” (4.12, U1 przeglądu UX): jedno wejście do poprawek ----------
 * Zapis zostaje jak był (zmiana liczby w zapisanej serii zapisuje ją od razu); tryb tylko pokazuje, co da się poprawić:
 * przerywana ramka pól zapisanych serii (.card.fix) i pasek z „Gotowe”. Seria trenera w treningu z trenerem (.lk) bez ramki. */
const fixRows = ex => [...document.querySelectorAll(`.set[data-o="${ex.order}"]:not(.lk)`)].filter(r => r.dataset.st);
function fixOn(ex){
  const c = document.querySelector(`.card[data-card="${ex.order}"]`); if (!c || !fixRows(ex).length) return;
  if (c.classList.contains('fold')) setFold(ex.order, false, false);
  document.querySelectorAll('.card.fix').forEach(x => fixOff(x));
  c.classList.add('fix');
  c.querySelector('.sets').insertAdjacentHTML('beforebegin', `<div class="fixb" role="status"><span>Dotknij liczby, zmiana zapisze się od razu. ${ik('trash')} usuwa serię.</span><button type="button" class="btn sm" data-fixok>Gotowe</button></div>`);
  c.querySelector('[data-fixok]').onclick = () => fixOff(c);
  fixDel(ex);
  c.querySelector('.fixb').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
}
function fixOff(c){ c.classList.remove('fix'); const b = c.querySelector('.fixb'); if (b) b.remove(); c.querySelectorAll('.del.fdel').forEach(x => x.remove()); }
/**
 * „Popraw albo usuń serie” (15.12): kosz przy zapisanych seriach roboczych z planu i przy ostatniej serii z planu (też niezapisanej).
 * Ostatnia seria = usunięcie wpisu i skrócenie ćwiczenia o jedną serię (Log seria 0 SKIP „skrócone do n z m serii”, format pominięcia);
 * wcześniejsza zapisana = tylko usunięcie wpisu (wiersz wraca pusty). Dodatkowe, rozgrzewki i dropy mają kosz jak dotąd (refreshDel).
 */
const fixCut = ex => !isEmom(ex) && ex.sets > 1;
function fixDel(ex){
  const c = document.querySelector(`.card.fix[data-card="${ex.order}"]`); if (!c) return;
  const ps = [...c.querySelectorAll(`.set[data-o="${ex.order}"][data-k="p"]:not(.lk)`)], last = ps[ps.length - 1];
  ps.forEach(r => { if (r.querySelector('.del') || !(r.dataset.st || (r === last && fixCut(ex)))) return;
    r.querySelector('.n').insertAdjacentHTML('beforeend', `<button class="del fdel" aria-label="${r === last && fixCut(ex) ? 'usuń serię ' + r.dataset.s + ' z dzisiejszego treningu' : 'usuń zapis serii ' + r.dataset.s}">${ik('trash')}</button>`); });
}
/** kosz przy serii z planu w trybie poprawek: ex = ćwiczenie z curExs (sets po skróceniu), row = wiersz serii */
function fixDrop(ex, row){
  const set = row.dataset.s, cut = +set === ex.sets && fixCut(ex);
  if (getLog(ex, set)) {
    Object.keys(LOGS).forEach(k => { if (k.endsWith(lid(ex, set))) delete LOGS[k]; });
    send('deleteSet', { week: cur.week, day: cur.day, order: ex.order, set }).catch(() => {});
  }
  if (cut) saveSkip(ex, ex.sets - 1, ex.skip ? ex.skip.why : '');
  renderTrening();
  const e2 = curExs().find(x => x.order === ex.order);
  if (e2 && fixRows(e2).length) fixOn(e2);
  toast(cut ? `Seria ${set} usunięta: dziś ${ex.sets - 1} z ${ex.planSets || ex.sets} serii.` : `Usunięto zapis serii ${set}. Zapisz ją jeszcze raz albo usuń.`);
}
/* ---------- łączenie po fakcie we własnym treningu (28.11.2026): „⋯ → Połącz z poprzednim / Rozłącz z poprzednim” ----------
 * Tylko własny trening klienta (row.own), niezakończony (bez Sesji), także w trakcie; zmienia tylko obwód (lib circuitLink) → setObwod. */
const circPrev = ex => { const a = curExs(), i = a.findIndex(x => x.order === ex.order); return i > 0 ? a[i - 1] : null; };
/** 'on' = można połączyć, 'off' = można rozłączyć, '' = nic */
function circOpt(ex){
  const pv = circPrev(ex);
  if (!pv || !ex.own || !pv.own || sessDone(cur.week, cur.day) || isEmom(ex) || isEmom(pv)) return '';
  return ex.circuit && ex.circuit === pv.circuit ? 'off' : 'on';
}
/** obwody jednostki po połączeniu / rozłączeniu (lokalnie, też z kolejki); zwraca liczbę zmienionych ćwiczeń */
function applyCirc(p, save){
  const rows = PLAN.filter(r => r.week === p.week && r.day === p.day).sort(byPos);
  const ch = circuitLink(rows, p.order, !!p.on);
  ch.forEach(c => rows.forEach(r => { if (r.order === c.order) r.circuit = c.circuit; }));
  if (save && ch.length) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
  return ch.length;
}
function circSet(ex, on){
  const p = { week: cur.week, day: cur.day, order: ex.order, on };
  if (!applyCirc(p, true)) return;
  send('setObwod', p).catch(() => {});
  render();
  toast(on ? 'Połączone: ' + ex.name + ' na zmianę z poprzednim.' : 'Rozłączone: ' + ex.name + '.');
}
/* ---------- EMOM jako tryb ćwiczenia (22.12.2026): „⋯ → Zrób z tego EMOM / Zwykłe serie” → setEmom ----------
 * Własny trening klienta (także zakończony), w „Prowadź” każda jednostka. Zapisane serie zostają: zmienia się tylko Plan.tryb,
 * a nazwa „EMOM …” (dawny sposób) traci przedrostek także w zapisanych seriach, więc ćwiczenie wraca do filmu i historii z bazy. */
const emOpt = ex => (!LIVE && !ex.own) || (ex.skip && !ex.sets) || ex.circuit || timeUnit(ex.reps) ? ''
  : String(ex.mode || '').toUpperCase() === 'EMOM' ? 'off' : isEmom(ex) ? 'name' : 'on';
function applyEmom(p, save){
  const r = PLAN.find(x => x.week === p.week && x.day === p.day && x.order === p.order); if (!r) return;
  const name = emomName(r.name);
  r.mode = p.on ? 'EMOM' : '';
  if (name !== r.name) {
    r.name = name;
    Object.values(LOGS).forEach(l => { if (+l.tydzien === p.week && String(l.jednostka) === p.day && +l.nr_cw === p.order && !l.zamiana) l.cwiczenie = name; });
  }
  if (save) try { localStorage.setItem(DK, JSON.stringify(DATA)); } catch (e) {}
}
function emSet(ex, on){
  const p = { week: cur.week, day: cur.day, order: ex.order, on }, ren = emomName(ex.name) !== ex.name;
  emClock(ex, on);
  applyEmom(p, true);
  send('setEmom', p).then(() => { if (ren) refreshData(); }).catch(() => {});   // nowa nazwa: film i partie z bazy przychodzą z serwera
  render();
  toast(ren ? 'Ćwiczenie: ' + emomName(ex.name) + ', tryb EMOM.' : on ? 'EMOM włączony: ' + ex.name + '.' : 'Zwykłe serie: ' + ex.name + '.');
}
/** okno „Komentarz”: jeden komentarz na ćwiczenie; gdy już jest, okno go poprawia (albo usuwa), a nie dodaje kolejnego */
function openNote(ex){
  const was = exNote(ex);
  openSheet(`<h2 id="sheet-t">Komentarz</h2><p class="sub">${esc(ex.name)} · widzi go trener</p>
    <label class="fl" for="nt">${was ? 'Twój komentarz (popraw albo dopisz)' : 'Twój komentarz'}</label>
    <textarea id="nt" rows="4" maxlength="500" placeholder="np. 3×10 na TRX zamiast wyciągu">${esc(was)}</textarea>
    <button type="button" class="btn p" id="nt-ok">${was ? 'Zapisz zmiany' : 'Zapisz komentarz'}</button>
    ${was ? '<button type="button" class="btn x" id="nt-del">Usuń komentarz</button>' : ''}
    <button type="button" class="btn" data-close>Anuluj</button>`);
  const t = $('#nt'); t.focus(); try { t.setSelectionRange(t.value.length, t.value.length); } catch (e) {}
  const save = v => {
    closeSheet();
    if (v === was) return;
    setNote(ex, v);
    const box = document.querySelector(`.card[data-card="${ex.order}"] .exn`);     // karta bez przerysowania: wpisane, niezapisane serie zostają
    if (box) { box.hidden = !v; box.querySelector('.exn-x').textContent = v; }
    if (!v) toast('Komentarz usunięty.');
  };
  $('#nt-ok').onclick = () => save(t.value.trim());
  const d = $('#nt-del'); if (d) d.onclick = () => save('');
}
/** ćwiczenie bez filmu: zdjęcia (początek i koniec ruchu) i 4 kroki po polsku z free-exercise-db (domena publiczna), cw/opisy.json */
let FXD = null, FXL = null, FXE = [];   // FXE: ćwiczenia narysowanej jednostki (dla fxUpgrade)
function fxLoad(){
  if (FXD || FXL) return FXL;
  FXL = fetch('cw/opisy.json').then(r => r.ok ? r.json() : null).then(d => { FXD = d || {}; fxUpgrade(); return FXD; }).catch(() => { FXL = null; return null; });
  return FXL;
}
/** nazwy z bazy bez filmu: z serwera (row.fx), w zamianie albo własnym treningu sama nazwa */
function fxNames(ex){ return ex.swap ? [ex.name] : ex.fx && ex.fx.length ? ex.fx : (ex.infos || []).length ? [] : [ex.name]; }
function fxOf(ex){ return FXD ? fxNames(ex).filter(n => FXD[n]) : []; }
function fxBtn(ex){ return `<button type="button" class="infb" data-fx="${ex.order}" aria-label="Jak wykonać: ${esc(ex.name)} (zdjęcia i opis)">${PLAY_SVG}</button>`; }
/** opisy przyszły po narysowaniu kart: puste miejsce przy ćwiczeniu z opisem staje się przyciskiem */
function fxUpgrade(){
  document.querySelectorAll('span.infb[data-fxo]').forEach(sp => { const ex = FXE.find(e => e.order === +sp.dataset.fxo); if (!ex || !fxOf(ex).length) return;
    sp.outerHTML = fxBtn(ex); const b = document.querySelector(`[data-fx="${ex.order}"]`); if (b) b.onclick = () => openFx(ex); });
}
function openFx(ex){
  const ns = fxOf(ex);
  if (!ns.length) return;
  const one = n => { const d = FXD[n];
    return `<div class="fxe">${ns.length > 1 || n !== ex.name ? `<h3>${esc(n)}</h3>` : ''}${d.i ? `<div class="fxi">${[0, 1].map(k => `<img src="cw/${encodeURIComponent(d.i)}/${k}.jpg" alt="${k ? 'Koniec ruchu' : 'Początek ruchu'}: ${esc(n)}" width="400" height="267" loading="lazy" decoding="async">`).join('')}</div>` : ''}
      <ol class="fxk">${d.k.map(t => `<li>${esc(t)}</li>`).join('')}</ol></div>`; };
  openSheet(`<h2 id="sheet-t">Jak wykonać</h2><p class="sub">${esc(ex.name)}</p>${ns.map(one).join('')}
    <p class="fxs">Zdjęcia i opis: free-exercise-db (domena publiczna). Film od trenera, gdy go doda, pojawi się zamiast nich.</p>
    <button type="button" class="btn" data-close>Zamknij</button>`);
  document.querySelectorAll('.fxi img').forEach(im => im.onerror = () => { const w = im.parentNode; im.remove(); if (w && !w.querySelector('img')) w.remove(); });   // bez sieci sam opis
}
/** kompleks z kilkoma filmami: lista „Jak wykonać” */
function openInf(ex){
  openSheet(`<h2 id="sheet-t">Jak wykonać</h2><p class="sub">${esc(ex.name)}</p>
    <div class="opts act">${(ex.infos || []).map(i => `<a class="opt inf" href="${esc(i.u)}" target="_blank" rel="noopener"><i aria-hidden="true">${ik('play')}</i>${esc(i.n)}</a>`).join('')}</div>
    <button type="button" class="btn" data-close>Zamknij</button>`);
}
function card(ex, tag){
  const { warm, extra, drop } = loggedSets(ex), allowX = allowedExtra(ex), nd = Math.max(drop, plannedDrops(ex));
  let rows = '', allDone = true;
  for (let i = 1; i <= warm; i++) rows += rowHtml(ex, 'R' + i, 'w');
  for (let i = 1; i <= ex.sets; i++) { rows += rowHtml(ex, i, 'p'); const l = getLog(ex, i); if (!l || l.wykonane !== 'TAK') allDone = false; }
  for (let i = ex.sets + 1; i <= ex.sets + extra; i++) {
    if (ex.skip && i <= ex.planSets && !getLog(ex, i)) continue;                // skrócone, a dalej jest seria dodatkowa: bez pustego wiersza po usuniętej
    rows += rowHtml(ex, i, 'x');
  }
  for (let i = 1; i <= nd; i++) rows += rowHtml(ex, 'D' + i, 'd', dropDefault(ex));
  const oly = isOly(ex), rl = repsLabel(ex.reps);
  const head = oly
    ? `<div class="set-head set ${SIMPLE ? 'simple' : ''}"><div></div><div class="lbl">kg</div><div class="lbl">powt.</div><div class="lbl hl2">ocena</div><div></div></div>`
    : SIMPLE
    ? `<div class="set-head set simple${sidesHead(ex) ? ' sd' : ''}"><div class="lbl">#</div><div class="lbl">kg</div><div class="lbl">${sidesHead(ex) ? 'L · P' : rl}</div><div class="lbl">jak ciężko?</div><div></div><div></div></div>`
    : `<div class="set-head set${sidesHead(ex) ? ' sd' : ''}"><div></div><div class="lbl">kg</div><div class="lbl">${sidesHead(ex) ? 'L · P' : rl}</div><div class="lbl">${SCALE}</div><div></div><div></div></div>`;
  const tools = `<div class="adds">
      <button type="button" class="ghost w" data-warm="${ex.order}">+ rozgrzewka</button>
      ${ownMinusOk(ex) ? `<button type="button" class="ghost" data-minus="${ex.order}" aria-label="Usuń ostatnią niezapisaną serię: ${esc(ex.name)}">− seria</button>` : ''}
      ${liveSetsOk(ex) ? liveSetsBtns(ex) : allowX > 0 ? `<button type="button" class="ghost" data-extra="${ex.order}" ${extra >= allowX ? 'disabled' : ''}>${extraTxt(ex, allowX - extra)}</button>` : ''}
      <button type="button" class="ghost d" data-drop="${ex.order}" ${dropHid(ex, nd) ? 'hidden' : ''}>+ drop set</button>
    </div>`;
  const wp = warmPlan(ex), anyWork = Object.keys(exLogs(ex)).some(k => /^\d+$/.test(k) && +k > 0);
  const warmLine = wp.length ? `<div class="wu" data-wu="${ex.order}" ${warm || anyWork ? 'hidden' : ''}><div class="wu-t"><b>Rozgrzewka</b>${warmTxt(wp)}</div><button type="button" class="btn sm" data-wuadd="${ex.order}">Wstaw (${wp.length})</button></div>` : '';
  const dropInfo = plannedDrops(ex) ? `<div class="hint">+ ${plannedDrops(ex)} × drop set po ostatniej serii (ok. −20% ciężaru, do upadku technicznego).</div>` : '';
  const sk = ex.skip, gone = sk && !ex.sets, emom = isEmom(ex) && !gone;
  const emB = String(ex.mode || '').toUpperCase() === 'EMOM' && !/^\s*EMOM\b/i.test(ex.name) ? '<span class="badge emb bp">EMOM</span>' : '';   // EMOM = tryb, więc nie ma go w nazwie
  const note = exNote(ex);
  // komentarz: pusty schowany (dodaje go „⋯” → Komentarz), wpisany widoczny w karcie; dotknięcie otwiera okno z tym samym komentarzem do poprawy
  const noteBox = `<button type="button" class="exn" data-note="${ex.order}" ${note ? '' : 'hidden'} aria-label="Popraw komentarz do ćwiczenia ${esc(ex.name)}"><span><small>Twój komentarz</small><span class="exn-x">${esc(note)}</span></span><i aria-hidden="true">${ik('edit')}</i></button>`;
  const skipLine = sk ? `<div class="skipped"><span>${gone ? 'Pominięte' : 'Skrócone do ' + ex.sets + ' z ' + ex.planSets + ' ' + plural(ex.planSets, 'serii', 'serii', 'serii')}${sk.why ? ' · ' + esc(sk.why) : ''}</span><button type="button" class="btn sm" data-unskip="${ex.order}">Przywróć</button></div>` : '';
  // film „Jak wykonać”: ikona w nagłówku (jeden film = link, kilka = lista); bez filmu puste miejsce, żeby „⋯” i strzałka stały w miejscu
  const infs = ex.swap ? [] : (ex.infos || []), prioTxt = ex.prio === 'K' ? 'korekcja' : ex.prio === 'B' ? 'opcjonalne' : 'główne';
  // w jednostce z sekcjami etykieta priorytetu powtarzająca sekcję znika (K w Rozgrzewce i Korekcyjnych, A w Głównych); „opcjonalne” zostaje
  const skr = SKALL.find(r => r.orders.includes(ex.order)), prioHide = !!skr && (ex.prio === 'K' ? skr.sec !== 'G' : ex.prio !== 'B' && skr.sec === 'G');
  const infBtn = infs.length === 1 ? `<a class="infb inf" href="${esc(infs[0].u)}" target="_blank" rel="noopener" aria-label="Jak wykonać: ${esc(ex.name)}">${PLAY_SVG}</a>`
    : infs.length ? `<button type="button" class="infb" data-inf="${ex.order}" aria-label="Jak wykonać: ${esc(ex.name)} (${infs.length} filmy)">${PLAY_SVG}</button>`
    : fxOf(ex).length ? fxBtn(ex) : `<span class="infb" data-fxo="${ex.order}" aria-hidden="true"></span>`;
  const top = `<div class="card ${ex.prio === 'K' ? 'k' : ''} ${oly ? 'oly' : ''} ${gone ? 'skip' : ''}" data-card="${ex.order}">
    <div class="ch"><button type="button" class="fold-b" data-fold="${ex.order}" aria-expanded="true">${tag ? `<span class="gl">${tag}</span>` : ''}<span class="ft"><span class="cn">${esc(ex.name)}</span>${emB}${prioHide ? '' : `<span class="badge ${ex.prio}">${prioTxt}</span>`}<span class="fsum"></span></span></button>
      <div class="acts">${infBtn}<button type="button" class="more" data-more="${ex.order}" aria-label="Więcej akcji: ${esc(ex.name)}">${MORE_SVG}</button><button type="button" class="fold-c" data-fold="${ex.order}" aria-expanded="true" aria-label="Zwiń albo rozwiń: ${esc(ex.name)}"><i class="chev" aria-hidden="true"></i></button></div></div>
    <div class="cbody">
    ${ex.swap ? `<div class="swapped"><span>Zamiast: ${esc(ex.swap.from)} · ${esc(ex.swap.why)}</span><button type="button" class="btn sm" data-unswap="${ex.order}">Cofnij zamianę</button></div>` : ''}
    ${skipLine}`;
  if (gone) return top + noteBox + '</div></div>';
  return top + `
    <div class="rx">${emB}${prioHide ? '' : `<span class="badge ${ex.prio} bp">${prioTxt}</span>`}${SIMPLE ? rxSimple(ex) : rxPro(ex)}${tempoBadge(ex)}${LIVE ? `<button type="button" class="tplan" data-tplan="${ex.order}" aria-label="Zmień plan: ${esc(ex.name)}">${ik('edit')} zmień plan</button>` : ''}</div>
    ${tempoBox(ex)}
    ${ex.note ? `<div class="note"><span class="note-h">Od trenera</span>${esc(ex.note)}</div>` : ''}
    ${lastLine(ex)}
    ${SIMPLE ? hintSimple(ex) : ''}
    ${easyLine(ex)}
    ${dropInfo}
    ${emom ? emomBox(ex) : ''}
    ${warmLine}
    ${head}
    <div class="sets">${rows}</div>
    ${tools}
    ${SIMPLE && !oly && !repRange(ex.reps) ? `<button class="btn all" data-all="${ex.order}" ${allDone ? 'hidden' : ''}>✓ Wszystko jak w planie</button>` : ''}
    ${noteBox}
    ${LIVE ? liveNoteBox(ex) : ''}
    </div>
  </div>`;
}
/* ---------- podsumowanie: przyciski zamiast suwaków, ból z wyborem miejsca ---------- */
const PLACES = [['kolano', 'Kolano'], ['bark', 'Bark'], ['plecy', 'Plecy'], ['biodro', 'Biodro'], ['lokiec', 'Łokieć'],
  ['nadgarstek', 'Nadgarstek'], ['kostka', 'Kostka'], ['szyja', 'Szyja'], ['inne', 'Inne']];
function parsePain(s){
  const m = {};
  String(s.bol || '').split(';').forEach(x => {
    const [k, v] = x.split(':').map(t => (t || '').trim());
    if (k && v !== '' && !isNaN(+v)) m[k] = +v;
  });
  if (!blank(s.bol_kolano) && m.kolano === undefined) m.kolano = +s.bol_kolano;
  if (!blank(s.bol_bark) && m.bark === undefined) m.bark = +s.bol_bark;
  return m;
}
const painSev = i => i <= 3 ? 'g' : i <= 6 ? 'a' : 'r';
const feelSev = i => i <= 2 ? 'r' : i === 3 ? 'a' : 'g';
function scale(id, from, to, val, sev, attr){
  let h = '';
  for (let i = from; i <= to; i++) h += `<button type="button" class="pv ${sev(i)} ${val === i ? 'on' : ''}" data-v="${i}" aria-pressed="${val === i}">${i}</button>`;
  return `<div class="scale ${to - from > 5 ? 's11' : 's5'}" ${id ? `id="${id}"` : ''} ${attr || ''} data-v="${val === null ? '' : val}">${h}</div>`;
}
function sessCard(s0){
  const s = curSess(), pains = parsePain(s);
  if (PAIN && !s.id) { if (pains.kolano === undefined) pains.kolano = 0; if (pains.bark === undefined) pains.bark = 0; }
  const chips = PLACES.map(([k, t]) => `<button type="button" class="pl ${pains[k] !== undefined ? 'on' : ''}" data-p="${k}" aria-pressed="${pains[k] !== undefined}">${t}</button>`).join('');
  const rows = PLACES.map(([k, t]) => `<div class="prow" data-p="${k}" ${pains[k] !== undefined ? '' : 'hidden'}>
      <div class="plbl">${t}${k === 'inne' ? ' <small>(opisz w uwagach)</small>' : ''}</div>
      ${scale('', 0, 10, pains[k] === undefined ? null : pains[k], painSev)}</div>`).join('');
  const painInner = `<div class="pls">${chips}</div><div class="cap"><span>0 = brak bólu</span><span>10 = najgorszy</span></div>${rows}`;
  const painBlock = PAIN
    ? `<label>Ból – dotknij miejsca, potem oceń</label>${painInner}`
    : `<label>Coś bolało? (opcjonalnie)</label><details class="bol" ${Object.keys(pains).length ? 'open' : ''}><summary class="btn"><span class="bol-z">+ Dodaj miejsce</span><span class="bol-o">Zwiń listę</span></summary>${painInner}</details>`;
  const feel = blank(s.samopoczucie) ? 3 : +s.samopoczucie;
  return `<div class="card sess"><div class="cn">Podsumowanie ${unitWord('treningu', 'jednostki')}</div>
    <label>Jak ciężki był cały trening?</label>
    <div class="sub">Oceń całość, nie ostatnią serię.</div>
    ${scale('srpe', 0, 10, blank(s.rpe_sesji) ? null : +s.rpe_sesji, () => 'n')}
    <div class="cap"><span>0 = odpoczynek</span><span>10 = maksimum</span></div>
    ${SIMPLE ? `<div class="srpe-w" id="srpe-w" aria-live="polite">${srpeWord(s.rpe_sesji)}</div>` : '<div class="sub">3 umiarkowanie · 5 ciężko · 7 bardzo ciężko</div>'}
    <label>Samopoczucie</label>${scale('feel', 1, 5, feel, feelSev)}<div class="cap"><span>1 = źle</span><span>5 = świetnie</span></div>
    ${painBlock}
    <label>Czas treningu</label>
    <div class="timebox"><span class="clock">${clockText()}</span><small>${s.id ? 'zapisany' : 'liczy się od pierwszego wpisu do „Zakończ”'}</small></div>
    ${s.id ? '' : '<button type="button" class="btn sm" id="t-reset">Licz czas od teraz</button>'}
    <label class="fl" for="smin">Popraw czas, jeśli się nie zgadza (min)<input id="smin" inputmode="numeric" value="${esc(s.id && !blank(s.czas_min) ? s.czas_min : '')}" placeholder="policzę sam"></label>
    <label for="snote">Uwagi dla trenera</label><textarea id="snote" rows="3">${esc(s.uwagi || '')}</textarea>
    ${pkgLiveBox(s)}
    <div style="height:10px"></div><button class="btn p" id="saveSess">${s.id ? 'Zapisz zmiany' : 'Zakończ i zapisz ' + unitWord('trening', 'jednostkę')}</button></div>`;
}
/** zaliczone serie bieżącej jednostki z telefonu (bez rozgrzewki i pominięć) w kształcie dla lib unitSummary / unitRecord */
function unitSets(exs){
  const sets = [];
  exs.forEach(ex => { const L2 = exLogs(ex); Object.keys(L2).sort((a, b) => (parseInt(a) || 999) - (parseInt(b) || 999)).forEach(k => { const l = L2[k];
    if (l.wykonane !== 'TAK' || /^R/i.test(k) || /SKIP/.test(l.typ || '')) return;
    sets.push({ set: k, name: ex.name, prio: ex.prio, group: ex.group, kg: num(l.kg), reps: num(l.powt), tr: tonReps(l, ex.reps), rpe: num(l.rpe), fail: /FAIL/.test(l.typ || ''), timed: !!timeUnit(ex.reps) }); }); });
  return sets;
}
/**
 * ćwiczenie zamknięte (18.11.2026: rekord dopiero wtedy, nie między seriami): wszystkie serie robocze zrobione,
 * karta zwinięta ręcznie, jest już seria w dalszym ćwiczeniu (poza własnym obwodem) albo tryb skupienia przeszedł dalej
 */
function exClosed(o){
  o = +o;
  const c = document.querySelector(`.card[data-card="${o}"]`);
  if (cardDone(o) || c && c.classList.contains('fold')) return true;
  const exs = curExs(), k = exs.findIndex(e => e.order === o), g = grpOf(o);
  if (exs.slice(k + 1).some(e => !(g && g.orders.includes(e.order)) && work(e.order).some(r => r.dataset.st))) return true;
  if (fxOn() && FXI !== null) { const j = focusSteps(exs, CIRC).findIndex(x => x.orders.includes(o)); return j >= 0 && FXI > j; }
  return false;
}
/** rekordy wszystkich ćwiczeń jednostki (po zapisie serii, zwinięciu karty, przejściu kroku) */
const recAll = () => { if (PLAN) curExs().forEach(recDraw); };
/** rekord po zamknięciu ćwiczenia: pasek pod najlepszą serią ćwiczenia głównego, gdy bije całą wcześniejszą historię (lib unitRecord) */
function recDraw(ex){
  if (!ex) return;
  document.querySelectorAll(`.rec[data-o="${ex.order}"]`).forEach(x => x.remove());
  document.querySelectorAll(`.set.isrec[data-o="${ex.order}"]`).forEach(x => x.classList.remove('isrec'));
  recSum(ex);
  if (ex.prio !== 'A' || timeUnit(ex.reps) || !exClosed(ex.order)) return;
  const r = unitRecord({ week: cur.week, day: cur.day, plan: PLAN, logs: dLogs(), dates: unitDays(), sets: unitSets([ex]) }, ex.name);
  const row = r && document.querySelector(`.set[data-o="${ex.order}"][data-s="${r.set}"]`);
  if (!row) return;
  row.classList.add('isrec');
  const val = (r.oly ? 'najlepsze zaliczone ' : 'szacowane maks. ') + kgTxt(r.v) + ' kg';
  row.insertAdjacentHTML('afterend', r.first
    ? `<div class="rec first" data-o="${ex.order}" role="status"><b>${ik('star')} Pierwszy wynik</b><span>${SIMPLE ? 'Od niego liczymy rekordy' : val}</span></div>`
    : `<div class="rec" data-o="${ex.order}" role="status"><b>${ik('star')} Rekord</b><span>${SIMPLE ? 'Najlepszy wynik w tym ćwiczeniu' : val + ' · było ' + kgTxt(r.was)}</span></div>`);
  recSum(ex);
}
/** „★ rekord” w wyniku zwiniętej karty: pasek pod serią chowa się razem z kartą */
const recSum = ex => foldSum(ex.order);
/** dane do okna „Trening zrobiony”: bieżąca jednostka z telefonu, porównanie i rekordy z historii (lib unitSummary) */
function doneSummary(minutes){
  const exs = curExs(), sets = unitSets(exs);
  const u = unitList().find(x => x.week === cur.week && x.day === cur.day);
  return Object.assign(unitSummary({ week: cur.week, day: cur.day, plan: PLAN, logs: vLogs(), sessions: dSess(),
    dates: unitDays(), stats: unitStats(exs, exLogs), minutes, sets }), { title: (u && u.title) || '', date: localDate() });
}
/* stan wysyłki w oknie „Trening zrobiony” (23.12): okno otwiera się od razu, linia #dn-st mówi, czy trener już ma trening.
 * SENT = {st: 'go' wysyłam | 'ok' trener ma | 'q' czeka w telefonie, at}; zmienia go wynik send() i opróżniona kolejka (setSync). */
let SENT = null;
function sentHtml(){
  return SENT.st === 'go' ? ik('again') + ' Wysyłam do trenera…' : SENT.st === 'ok' ? '<b aria-hidden="true">✓</b> Trener ma Twój trening · ' + hmTxt(SENT.at)
    : ik('warn') + ' Trening czeka w telefonie. Wyślę go sam, gdy wróci połączenie.';
}
function sentSet(st){ if (!SENT) return; SENT.st = st; SENT.at = Date.now(); const e = $('#dn-st'); if (e) { e.dataset.st = st; e.innerHTML = sentHtml(); } }
function sentDraw(){ if (SENT && SENT.st === 'q' && SYNC_ST === 'ok' && !qGet().length) sentSet('ok'); }
/* zwierzak (26.12, web/zwierzak.js, lib petPoints / petLevel / petForm): punkty liczą się z historii, więc każdy telefon pokazuje to samo.
 * PETK = najwyższy pokazany wynik: poziom nie spada, gdy trener dopisze coś do dawnego tygodnia albo seria zostanie poprawiona. */
const PETK = 'pet_' + KEY;
function petState(skip){   // skip = {week, day}: bez tej jednostki (stan sprzed treningu)
  const isU = (w, d) => !!skip && String(w) === String(skip.week) && String(d) === String(skip.day);
  return TL.petPoints({ units: unitList().map(u => isU(u.week, u.day) ? Object.assign({}, u, { done: false }) : u), plan: PLAN, sessions: dSess(),
    logs: vLogs().filter(l => !isU(l.tydzien, l.jednostka)), dates: unitDays(), today: localDate(), ceil: { kg: CEIL_KG, frac: OLY_CEIL } });
}
const petTop = () => { try { return Number(localStorage.getItem(PETK)) || 0; } catch (e) { return 0; } };
/** wynik treningu: punkty z podziałem, poziom i forma przed i po → {gain, why, lv, form, up, grew} */
function petGain(){
  const a = petState({ week: cur.week, day: cur.day }), b = petState(), was = Math.max(petTop(), a.pts), now = Math.max(was, b.pts), P = TL.PET;
  try { localStorage.setItem(PETK, String(now)); } catch (e) {}
  const lv = TL.petLevel(now), l0 = TL.petLevel(was), form = TL.petForm(lv.level);
  const why = [b.tr > a.tr && 'trening ' + P.tr, b.weeks > a.weeks && 'cały tydzień ' + P.week, b.rec > a.rec && 'rekord ' + P.rec].filter(Boolean).join(' + ');
  return { gain: now - was, why, lv, form, up: lv.level > l0.level, grew: form.at > TL.petForm(l0.level).at, week: b.weeks > a.weeks };
}
/** rysunki bieżącej (a tuż przed progiem także następnej) formy do pamięci telefonu */
function petWarm(){
  if (LIVE || VIEW) return;
  const l = TL.petLevel(Math.max(petTop(), petState().pts)).level, f = TL.petForm(l);
  ZWIERZAK.warm(f.at); if (f.next && f.next - l <= 1) ZWIERZAK.warm(f.next);
}
/** co powiedzieć obok zwierzaka: tylko fakty z planu i zapisów (nowy poziom, cały tydzień planu, rekord, passa tygodni), bez haseł */
function doneCheer(u, pet){
  const today = localDate(), ul = unitList(), o = { units: ul, plan: PLAN, sessions: Object.values(SESS), sets: [], dates: unitDays(), today };
  const mon = mondayOf(today), w = weekSummary(mon, o).units, st = monthSummary(today.slice(0, 7), o).streak.now, rec = u.records.length;
  const now = ul.find(x => x.week === cur.week && x.day === cur.day), wk = !!now && !now.own && !now.led && TL.fullWeeks(ul).includes(mon);
  const facts = [pet.grew ? 'Nowa forma: ' + pet.form.name : pet.up ? 'Nowy poziom: ' + pet.lv.level : '', wk ? 'Cały plan tygodnia zrobiony' : '',
    rec ? (rec > 1 ? rec + ' ' + plural(rec, 'rekord', 'rekordy', 'rekordów') + ' w jednym treningu' : 'Nowy rekord') : ''].filter(Boolean);
  return { dance: facts.length > 0,
    big: facts[0] || (w.plan && w.done ? w.done + ' z ' + w.plan + ' ' + plural(w.plan, 'treningu', 'treningów', 'treningów') + ' w tym tygodniu' : 'Kolejny trening za Tobą'),
    small: facts[1] || (st > 1 ? st + '. tydzień z rzędu z treningiem' : '') };
}
/** ruch zwierzaka: wg zapisanych serii (lib petMoves), po nim taniec przy nowym poziomie, rekordzie albo całym tygodniu planu */
function doneMoves(dance){
  const mv = TL.petMoves(curExs().map(ex => ({ name: ex.name, prio: ex.prio, group: ex.group, section: ex.section, parts: ((DATA && DATA.parts) || {})[ex.name] || ex.parts, sets: unitSets([ex]).length })));
  return dance ? [mv[0], 'taniec'] : mv;
}
/** poziom, pasek do następnego i punkty z tego treningu */
function petBar(p){
  const l = p.lv, left = l.need - l.have;
  return `<div class="zwl"><p><b>Poziom ${l.level}</b><span>${esc(p.form.name)}</span></p>
    ${l.need ? `<div class="td-pb" role="progressbar" aria-label="Do poziomu ${l.level + 1}" aria-valuemin="0" aria-valuemax="${l.need}" aria-valuenow="${l.have}"><i style="width:${Math.round(100 * l.have / l.need)}%"></i></div>` : ''}
    <p class="sub">${[p.gain ? '+' + p.gain + ' pkt' + (p.why ? ': ' + p.why : '') : '', l.need ? 'do poziomu ' + (l.level + 1) + ' brakuje ' + left : ''].filter(Boolean).join(' · ')}</p></div>`;
}
function openDone(u, off){
  const pet = LIVE ? null : petGain(), ch = pet && doneCheer(u, pet);
  const h = u.min ? Math.floor(u.min / 60) : 0, tile = (k, v, sm) => `<div><span>${k}</span><b>${v}</b>${sm ? `<small>${sm}</small>` : ''}</div>`;
  openSheet(`<div class="dn-h"><span class="dn-ck" aria-hidden="true">✓</span><div><h2 id="sheet-t">Trening zrobiony</h2>
      <p class="sub">${esc([u.title, weekday(u.date) + ' ' + ddmm(u.date)].filter(Boolean).join(' · '))}</p></div></div>
    ${ch ? `<div class="dn-r">${ZWIERZAK.html(pet.form.at, doneMoves(ch.dance))}<div><p class="dn-big">${esc(ch.big)}</p>${ch.small ? `<p class="dn-sm">${esc(ch.small)}</p>` : ''}</div></div>${petBar(pet)}` : ''}
    ${SENT && !LIVE ? `<p class="dn-st" id="dn-st" role="status" data-st="${SENT.st}">${sentHtml()}</p>` : ''}
    <div class="dn-t">
      ${tile('Czas', u.min ? (h ? h + '<i> h </i>' + (u.min % 60) : u.min) + '<i> min</i>' : '–', TL.cmpMin(u.dMin))}
      ${tile('Serie', u.done + (u.all ? '<i> / ' + u.all + '</i>' : ''), u.all && u.done >= u.all ? 'cały plan' : '')}
      ${tile(TONW(), u.ton.toLocaleString('pl-PL') + '<i> kg</i>', TL.cmpTon(u.dTon))}</div>
    ${TL.cmpMin(u.dMin) || TL.cmpTon(u.dTon) ? `<p class="sub dn-cmp">Porównanie z poprzednim razem: ${esc(cur.day)}${u.prev.date ? ', ' + weekday(u.prev.date) + ' ' + ddmm(u.prev.date) : ''}.</p>` : ''}
    ${u.records.length ? `<div><div class="dn-s">Rekordy z tego treningu</div>${u.records.map(r =>
      (SIMPLE && !r.oly ? `<div class="kv"><span><i class="key pr"></i> ${esc(r.name)}<small> · najlepsza seria</small></span><b>${setTxt(r)}</b></div>`
        : `<div class="kv"><span><i class="key pr"></i> ${esc(r.name)}<small> · ${r.oly ? 'zaliczone' : 'e1RM'}, +${kgTxt(r.delta)} kg</small></span><b>${kgTxt(r.v)} kg</b></div>`)).join('')}</div>` : ''}
    ${off && LIVE ? '<p class="sub dn-cmp">Brak sieci: zapiszę, gdy wróci połączenie.</p>' : ''}
    <div class="dn-b">${LIVE ? '<button type="button" class="btn" data-close>Zamknij</button><button type="button" class="btn p" id="dn-go">Zobacz postęp</button>'
      : '<button type="button" class="btn" id="dn-go">Zobacz postęp</button><button type="button" class="btn p" data-close>Gotowe</button>'}</div>`);
  ZWIERZAK.play($('#sheet'));
  // Postęp liczy się z danych serwera: po przejściu dociągnij świeże (z tą jednostką); bez sieci zostaje dotychczasowy stan
  $('#dn-go').onclick = () => { closeSheet(); TAB = 'postep'; PT = 'tyd'; PWK = null; render(); window.scrollTo(0, 0); refreshData(); };
}
/* ---------- „Zaplanuj następną” (prowadzony trening, punkt 3c przeglądu v80, 23.11.2026) ----------
 * Po „Zakończ i zapisz” w trybie trenera: ta sama jednostka w tyg. + 1 z kg według dzisiejszych świateł (lib nextUnit),
 * poprawki w miejscu (serie, powt., kg, RPE max), „Zapisz w planie” → trNastepna (zmiana jednostki albo nowa jednostka trenera).
 * Potem zwykłe okno „Trening zrobiony”. Klient tego okna nie widzi.
 */
const NU_EMO = { L: '🟢', S: '🟡', W: '🔴', X: '✖' };
let NU = null;   // szkic: {week, day, title, date, exists, items}, tylko w pamięci strony
function nextDraft(){
  if (!LIVE) return null;
  const raw = PLAN.filter(r => r.week === cur.week && r.day === cur.day && !r.added).sort(byPos);
  if (!raw.length || raw.some(r => r.own)) return null;
  const week = cur.week + 1, target = PLAN.filter(r => r.week === week && r.day === cur.day).sort(byPos);
  if (target.some(r => r.own) || target.length && sessDone(week, cur.day)) return null;
  const exs = curExs(), done = {};
  raw.forEach(r => { const ex = exs.find(x => x.order === r.order); if (!ex) return; const L2 = exLogs(ex);
    done[r.order] = Object.keys(L2).filter(k => /^\d+$/.test(k) && +k > 0).map(k => L2[k]).filter(l => l.wykonane === 'TAK' || /FAIL/.test(l.typ || ''))
      .map(l => ({ kg: num(l.kg), reps: num(l.powt), rpe: num(l.rpe), fail: /FAIL/.test(l.typ || ''), easy: isEasySwap(l.zamiana) })); });
  const t0 = target[0], date = t0 ? t0.date || '' : addDays(curDate(), 7);
  return { week, day: cur.day, title: (t0 || raw[0]).title || cur.day, date, exists: !!target.length,
    items: nextUnit(raw.map(r => ({ order: r.order, name: r.name, sets: r.sets, reps: r.reps, kg: r.kg, rpe: r.rpe, prio: r.prio, step: r.step })), done, target.length ? target : null) };
}
const nuKg = v => typeof v === 'number' ? fmtKg(v) : String(v === null || v === undefined ? '' : v);
function nuRow(it, i){
  const kg = it.kg === '' ? '' : it.up && typeof it.was === 'number' ? fmtKg(it.was) + ' → ' + fmtKg(it.kg) + ' kg' : typeof it.kg === 'number' ? fmtKg(it.kg) + ' kg' : nuKg(it.kg);
  const ch = typeof it.kg === 'number' && typeof it.was === 'number' && it.kg !== it.was ? (it.kg > it.was ? '+' : '−') + fmtKg(Math.abs(it.kg - it.was)) + ' kg' : 'bez zmian';   // słowem, nie „=” (U23 przeglądu UX)
  const rated = it.lights.filter(q => NU_EMO[q]), nr = it.lights.length - rated.length;
  const today = !it.lights.length ? '' : !rated.length ? 'dziś bez ocen' : 'dziś ' + (rated.every(q => q === 'L') ? 'same 🟢' : rated.map(q => NU_EMO[q]).join(' ')) + (nr ? ' + ' + nr + ' bez oceny' : '');
  const sub = [it.sets + '×' + repsTxt(it.reps), kg, !blank(it.rpe) ? (SCALE === 'RIR' ? 'RIR ' + fmtKg(rirOfRpe(it.rpe)) : 'RPE ' + fmtKg(it.rpe)) : '', today].filter(Boolean).join(' · ');
  const v = x => esc(nuKg(x));
  return `<div class="nu" data-nu="${i}"><button type="button" aria-expanded="${!!it.open}"><b>${esc(it.name)}</b><span class="ch${ch === 'bez zmian' ? ' eq' : ''}">${ch}</span><small>${esc(sub)}</small></button>` +
    (it.open ? `<div class="ed-4"><label class="fl">Serie<input data-f="sets" inputmode="numeric" value="${v(it.sets)}"></label><label class="fl">Powt.<input data-f="reps" value="${v(it.reps)}"></label>` +
      `<label class="fl">Kg<input data-f="kg" inputmode="decimal" value="${v(it.kg)}"></label><label class="fl">RPE<input data-f="rpe" inputmode="decimal" value="${v(it.rpe)}" placeholder="—"></label></div>` : '') + '</div>';
}
function openNext(nx, sum, off){
  NU = nx;
  const when = nx.date ? ' · ' + weekday(nx.date) + ' ' + ddmm(nx.date) : '';
  openSheet(`<h2 id="sheet-t">Zaplanuj następną</h2><p class="sub">${esc(nx.title)} · tydz. ${nx.week}${esc(when)}. Propozycja z dzisiejszych świateł, popraw przed zapisem.</p>
    <div id="nu-l">${nx.items.map(nuRow).join('')}</div>
    <p class="sub" style="margin-top:10px">${nx.exists ? 'Ta jednostka w tyg. ' + nx.week + ' jest już w planie: zmieni się tylko to, co tu widać.' : 'Tej jednostki w tyg. ' + nx.week + ' jeszcze nie ma: dopiszę ją do planu jako Twoją.'} Dotknij ćwiczenia, żeby zmienić serie, powt., kg albo RPE.</p>
    <p class="hint" id="nu-err" role="alert" hidden></p>
    <button type="button" class="btn p" id="nu-ok">Zapisz w planie</button><button type="button" class="btn" id="nu-no">Nie teraz</button>`);
  const done = () => { NU = null; if (sum) openDone(sum, off); else closeSheet(); };
  const l = $('#nu-l');
  l.addEventListener('click', e => { const b = e.target.closest('.nu>button'); if (!b) return; const i = +b.parentElement.dataset.nu;
    nx.items[i].open = !nx.items[i].open; b.parentElement.outerHTML = nuRow(nx.items[i], i); });
  l.addEventListener('input', e => { const f = e.target.dataset.f; if (!f) return; const it = nx.items[+e.target.closest('.nu').dataset.nu], t = e.target.value.trim(), n = Number(t.replace(',', '.'));
    it[f] = f === 'sets' ? t : f === 'kg' ? (t !== '' && isFinite(n) ? n : t) : f === 'rpe' ? (t === '' ? null : t) : t; it.up = false; });
  l.addEventListener('change', e => { const r = e.target.closest('.nu'); if (!r || !e.target.dataset.f) return; const i = +r.dataset.nu, f = e.target.dataset.f;   // po wyjściu z pola: nowa różnica i opis
    const box = r.ownerDocument.createElement('div'); box.innerHTML = nuRow(nx.items[i], i); r.querySelector('button').replaceWith(box.firstElementChild.querySelector('button')); });
  $('#nu-no').onclick = done;
  $('#nu-ok').onclick = () => {
    const err = t => { const x = $('#nu-err'); x.textContent = t; x.hidden = false; };
    if (navigator.onLine === false) return err('Bez sieci planu nie zapiszę. Zrób to później w panelu → Plan.');
    const b = $('#nu-ok'); b.disabled = true; b.textContent = 'Zapisuję…';
    const s = x => x === null || x === undefined ? '' : String(typeof x === 'number' ? fmtKg(x) : x);
    call('trNastepna', LIVE, { week: nx.week - 1, day: nx.day, date: nx.exists ? '' : nx.date, ex: nx.items.map(it => ({ order: it.order, sets: s(it.sets), reps: s(it.reps), kg: s(it.kg), rpe: s(it.rpe) })) })
      .then(r => { toast(r.mode === 'new' ? 'Dopisane do planu: tydz. ' + r.week + (r.day && r.day !== nx.day ? ', ' + r.day : '') + '.' : r.n ? 'Plan na tydz. ' + r.week + ' zmieniony.' : 'Plan na tydz. ' + r.week + ' bez zmian.'); done(); refreshData(); })
      .catch(e => { b.disabled = false; b.textContent = 'Zapisz w planie'; err(e.message); });
  };
}
/** PROSTY: RPE sesji słowem (skala CR-10 Fostera); w arkuszu dalej liczba 0–10 */
const SRPE_W = ['Odpoczynek', 'Bardzo, bardzo lekko', 'Lekko', 'Umiarkowanie', 'Trochę ciężko', 'Ciężko', 'Ciężko', 'Bardzo ciężko', 'Bardzo ciężko', 'Bardzo, bardzo ciężko', 'Maksimum, nie dało się więcej'];
const srpeWord = v => blank(v) || !SRPE_W[+v] ? 'Dotknij liczby: im wyżej, tym ciężej' : `<b>${+v}</b> · ${SRPE_W[+v]}`;
function sessClick(e){
  const pv = e.target.closest('.pv');
  if (pv) {
    const sc = pv.parentElement;
    sc.querySelectorAll('.pv').forEach(b => { b.classList.toggle('on', b === pv); b.setAttribute('aria-pressed', b === pv); });
    sc.dataset.v = pv.dataset.v;
    if (sc.id === 'srpe' && $('#srpe-w')) $('#srpe-w').innerHTML = srpeWord(pv.dataset.v);
    return true;
  }
  const pl = e.target.closest('.pl');
  if (pl) {
    const on = !pl.classList.contains('on');
    pl.classList.toggle('on', on); pl.setAttribute('aria-pressed', on);
    document.querySelector(`.prow[data-p="${pl.dataset.p}"]`).hidden = !on;
    return true;
  }
  return false;
}
/** „✓ Wszystko jak w planie” tylko wtedy, gdy zostały niezapisane serie z planu (po ręcznym odhaczeniu znika, po wyczyszczeniu wraca) */
function refreshAll(o, saved){
  const b = document.querySelector(`[data-all="${o}"]`);
  if (b) b.hidden = !document.querySelector(`.set[data-o="${o}"][data-k="p"][data-st=""]`);
  foldSum(o); placeStep(o);
  const emom = !!document.querySelector(`.emom[data-emom="${o}"]`);            // EMOM: rund bywa więcej niż w planie, bez samozwijania
  if (saved && !emom && cardDone(o)) setTimeout(() => {   // ostatnia seria zapisana (ćwiczenie właśnie zrobione) → zwiń i pokaż następne, także po ręcznym rozwinięciu
    if (!cardDone(o) || document.querySelector(`.allq[data-allq="${o}"]`)) return;   // pytanie „Jak ciężko było?” czeka na odpowiedź
    setFold(o, true);
    const next = document.querySelector(`.card[data-card="${o}"]`) && document.querySelector(`.card[data-card="${o}"]`).nextElementSibling;
    if (next && next.classList.contains('card')) next.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' });
  }, 900);
}
/* kolejne serie jak poprzednia: niezrobione serie robocze po tej przejmują jej kg i powt. (tylko pola automatyczne, szare) */
const workRows = o => [...document.querySelectorAll(`.set[data-o="${o}"]`)].filter(r => r.dataset.k === 'p' || r.dataset.k === 'x');
function followRow(row){
  const all = workRows(row.dataset.o), i = all.indexOf(row);
  if (i < 0) return;                                                           // rozgrzewka nie zmienia propozycji serii roboczych
  if (all.slice(i + 1).some(r => r.dataset.st)) return;                        // poprawka wcześniejszej serii: propozycje trzymają się ostatniej zapisanej
  all.slice(i + 1).forEach(r => {
    ['.kg', '.reps', '.sdl', '.sdr'].forEach(c => { const x = r.querySelector(c), s = row.querySelector(c); if (x && s && x.value.trim() === '') { if (c === '.reps' && 'cx' in x.dataset) x.dataset.cx = rowCxTxt(row); setPh(x, fv(s)); } });
    cxDraw(r);
  });
}
/* ---------- skok ciężaru (22.12): o ile kg zmieniają przyciski − / + ----------
 * Domyślny dla wszystkich ćwiczeń (klucz „*”) i wyjątki po nazwie ćwiczenia, w telefonie (skok_<klucz>).
 * Zmienia tylko przyciski: podpowiedzi po ocenie i „Zaplanuj następną” liczą dalej co 2,5 kg. */
const STEPK = 'skok_' + KEY;
function stepPrefs(){ try { return JSON.parse(localStorage.getItem(STEPK) || '{}') || {}; } catch (e) { return {}; } }
const stepBase = ex => ex && !ex.swap && ex.step || '';                       // skok ćwiczenia z Biblioteki trenera: zmienia też podpowiedzi
const stepFor = ex => stepPick(stepPrefs(), ex && bwName(ex), stepBase(ex));  // wyjątek w telefonie → Biblioteka → domyślny → 2,5
const stepLink = ex => `<small>skok ${esc(fmtKg(stepFor(ex)))} kg ▾</small>`;
/** okno wyboru skoku: dla ćwiczenia albo (ex = null, z „⋯” treningu) domyślny; after = przerysowanie miejsca, z którego je otwarto */
function openStep(ex, after){
  const all = stepPrefs(), nm = ex && bwName(ex), own = !!ex && all[nm] !== undefined;
  const save = f => { f(all); try { localStorage.setItem(STEPK, JSON.stringify(all)); } catch (e) {} closeSheet(); document.querySelectorAll('.step').forEach(x => placeStep(x.dataset.o)); if (after) after(); };
  const draw = every => {
    const now = stepFor(every ? null : ex), others = Object.keys(all).filter(k => k !== '*' && k !== nm).length;
    openSheet(`<h2 id="sheet-t" data-free>Skok ciężaru</h2><p class="sub">${ex ? esc(ex.name) + '. ' : ''}O tyle zmieniają ciężar przyciski − i +.</p>
      ${ex ? `<div class="seg" role="group" aria-label="Dla czego"><button type="button" data-skw="0" aria-pressed="${!every}">To ćwiczenie</button><button type="button" data-skw="1" aria-pressed="${every}">Wszystkie</button></div>` : ''}
      <div class="skg" role="group" aria-label="Skok ciężaru">${STEPS.map(x => `<button type="button" data-skok="${x}" aria-pressed="${x === now}">${esc(fmtKg(x))} kg</button>`).join('')}</div>
      <p class="sub">${every ? 'Skok domyślny.' + (others ? ' Ćwiczenia z własnym skokiem (' + others + ') zostają bez zmian.' : ' Przy każdym ćwiczeniu możesz ustawić inny.') : 'Na sztandze to suma obu stron: skok 1 kg = po 0,5 kg na stronę.'}</p>
      ${own && !every ? `<button type="button" class="btn" id="sk-def">Wróć do domyślnego (${esc(fmtKg(stepBase(ex) || stepFor(null)))} kg)</button>` : ''}
      <button type="button" class="btn" data-close>Zamknij</button>`);
    document.querySelectorAll('#sheet [data-skw]').forEach(b => b.onclick = () => { draw(b.dataset.skw === '1'); $(`#sheet [data-skw="${b.dataset.skw}"]`).focus(); });
    document.querySelectorAll('#sheet [data-skok]').forEach(b => b.onclick = () => save(a => { if (every) { a['*'] = +b.dataset.skok; delete a[nm]; } else a[nm] = +b.dataset.skok; }));
    const d = $('#sk-def'); if (d) d.onclick = () => save(a => { delete a[nm]; });
  };
  draw(!ex);
}
/* pasek skoku ciężaru pod pierwszą niezrobioną serią roboczą: zmienia ją i kolejne; wewnętrzne przyciski = 1 skok, zewnętrzne = 2 */
function placeStep(o){
  document.querySelectorAll(`.step[data-o="${o}"]`).forEach(x => x.remove());
  const row = workRows(o).find(r => !r.dataset.st), i = row && row.querySelector('.kg'), kg = i ? num(fv(i)) : NaN, ex = unitEx(o);
  if (!row || !ex || !isNum(kg)) return;                                      // BW, „max” itp.: bez paska
  const at0 = row.nextElementSibling && row.nextElementSibling.classList.contains('efp') ? row.nextElementSibling : row, cxe = at0.nextElementSibling, at = cxe && cxe.classList.contains('cxe') ? cxe : at0;   // tablet: światła zostają tuż pod serią
  const s = stepFor(ex), btn = d => `<button type="button" data-d="${d}" aria-label="${d < 0 ? 'minus' : 'plus'} ${fmtKg(Math.abs(d))} kg">${d < 0 ? '−' : '+'}${fmtKg(Math.abs(d))}</button>`;
  at.insertAdjacentHTML('afterend', `<div class="step" data-o="${o}" role="group" aria-label="Ciężar serii ${esc(row.dataset.s)} i kolejnych">
    ${btn(-2 * s)}${btn(-s)}<button type="button" class="skb" aria-label="${esc(fmtKg(kg))} kg, skok ${esc(fmtKg(s))} kg: zmień skok"><b>${esc(fmtKg(kg))} kg</b>${stepLink(ex)}</button>${btn(s)}${btn(2 * s)}</div>`);
  at.nextElementSibling.querySelectorAll('[data-d]').forEach(b => b.onclick = () => bump(o, +b.dataset.d));
  at.nextElementSibling.querySelector('.skb').onclick = () => openStep(ex);
}
const unitEx = o => curExs().find(x => x.order === +o);   // z naniesioną zamianą i skróceniem, jak na karcie
function bump(o, d){
  const row = workRows(o).find(r => !r.dataset.st); if (!row) return;
  const i = row.querySelector('.kg'), v = stepKg(num(fv(i)), d);
  i.value = fmtKg(v);
  workRows(o).slice(workRows(o).indexOf(row) + 1).forEach(r => { const x = r.querySelector('.kg'); if (!r.dataset.st && x && x.value.trim() === '') setPh(x, fmtKg(v)); });
  placeStep(o);
  const ex = unitEx(o); if (ex) updateSug(ex);
}
/* zwijanie ćwiczeń: stan w localStorage per jednostka; brak wpisu = zwinięte, gdy wszystkie serie robocze zrobione */
const FK = 'fold_' + KEY;
function foldGet(){ try { return JSON.parse(localStorage.getItem(FK) || '{}'); } catch (e) { return {}; } }
const foldKey = o => [cur.week, cur.day, o].join('|');
const work = o => [...document.querySelectorAll(`.set[data-o="${o}"]:not([data-k="w"])`)];
const cardDone = o => { const c = document.querySelector(`.card[data-card="${o}"]`), w = work(o); return !!c && (c.classList.contains('skip') || w.length > 0 && w.every(r => r.dataset.st)); };
function foldSum(o){
  const s = document.querySelector(`.card[data-card="${o}"] .fsum`); if (!s) return;
  if (s.closest('.card').classList.contains('skip')) { s.textContent = 'pominięte'; return; }
  // tonaż tylko z powtórzeń; na czas bez sumy, dystans (1.12) jako suma metrów, nie kg × m (UX-02 Antigravity, 4.12)
  const w = work(o), done = w.filter(r => r.dataset.st), unit = r => (r.querySelector('.reps') || { dataset: {} }).dataset.u || 'powt.';
  const ok = done.filter(r => r.dataset.st === 'ok');
  const ton = ok.reduce((a, r) => { const kg = num(fv(r.querySelector('.kg'))), n = rowTonReps(r); return a + (unit(r) === 'powt.' && isNum(kg) && isNum(n) ? kg * n : 0); }, 0);
  const dist = ok.reduce((a, r) => { const m = num(fv(r.querySelector('.reps'))); return a + (unit(r) === 'metry' && isNum(m) ? m : 0); }, 0);
  s.innerHTML = done.length + ' z ' + w.length + ' ' + plural(w.length, 'serii', 'serii', 'serii') + (ton ? ' · ' + fmtKg(Math.round(ton)) + ' kg' : '') + (dist ? ' · ' + fmtKg(Math.round(dist)) + ' m' : '') + (cardDone(o) ? ' · ✓' : '') + (document.querySelector(`.rec[data-o="${o}"]`) ? (document.querySelector(`.rec.first[data-o="${o}"]`) ? ' · ' + ik('star') + ' pierwszy wynik' : ' · ' + ik('star') + ' rekord') : '');
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** płynna zmiana wysokości karty przy zwijaniu i rozwijaniu; stan (klasa fold) zmienia się od razu, animuje się tylko wysokość */
function foldMove(c, h0){
  const h1 = c.offsetHeight;
  if (calm() || !c.animate || h0 === h1 || !h0) return;
  c.classList.add('folding');
  const a = c.animate([{ height: h0 + 'px' }, { height: h1 + 'px' }], { duration: ms('--t-2', 200), easing: tok('--e-out') || 'ease-out' });
  a.onfinish = a.oncancel = () => { c.classList.remove('folding'); stickDraw(); };
}
function setFold(o, on, keep = true){
  const c = document.querySelector(`.card[data-card="${o}"]`); if (!c) return;
  const h0 = keep && c.classList.contains('fold') !== on ? c.offsetHeight : 0;
  c.classList.toggle('fold', on && !fxOn()); foldMove(c, h0); c.querySelectorAll('[data-fold]').forEach(b => b.setAttribute('aria-expanded', String(!on)));
  if (on) { const ch = c.querySelector('.ch'); if (ch) ch.classList.remove('stuck'); }   // zwinięta karta nie ma przypiętej nazwy (bez czekania na przewinięcie)
  if (keep) { const m = foldGet(); m[foldKey(o)] = on ? 1 : 0; try { localStorage.setItem(FK, JSON.stringify(m)); } catch (e) {} }
}
function bindFold(exs){
  exs.forEach(ex => { const st = foldGet()[foldKey(ex.order)]; foldSum(ex.order); setFold(ex.order, st === undefined ? cardDone(ex.order) : st === 1, false); });
  document.querySelectorAll('[data-fold]').forEach(b => b.onclick = () => { if (!fxOn()) { setFold(b.dataset.fold, !b.closest('.card').classList.contains('fold')); recAll(); } });
}
/* ---------- sekcje jednostki w całej liście (lib sectionRuns): nagłówek zwija i rozwija ćwiczenia sekcji; tylko widok ----------
 * Stan w sk_<klucz> {„tydzień|jednostka”: {nr sekcji: 1 zwinięta / 0 rozwinięta}}; bez wpisu sekcja zrobiona jest zwinięta.
 * Sekcja, która właśnie stała się zrobiona, zwija się sama (także po ręcznym rozwinięciu), jak karta ćwiczenia. */
let SKS = [], SKDN = null, SKALL = [];                                       // SKALL: sekcje jednostki także w trybie skupienia (etykieta priorytetu)                                                    // sekcje bieżącej jednostki, zrobione przy ostatnim rysowaniu
const SKK = 'sk_' + KEY, skUnit = () => cur.week + '|' + cur.day;
const skGet = () => { try { return JSON.parse(localStorage.getItem(SKK) || '{}') || {}; } catch (e) { return {}; } };
const sekDone = r => r.orders.every(o => cardDone(o));
const sekShut = r => { const v = (skGet()[skUnit()] || {})[r.i]; return v === undefined ? sekDone(r) : v === 1; };
function sekSet(r, on){
  const m = skGet(), u = skUnit(); (m[u] = m[u] || {})[r.i] = on ? 1 : 0;
  try { localStorage.setItem(SKK, JSON.stringify(m)); } catch (e) {}
  sekPaint(r, on);
}
/** pokazuje albo chowa ćwiczenia sekcji (karty i ramki obwodów); karty zostają w DOM */
function sekPaint(r, on){
  const b = document.querySelector(`.sek-h[data-sek="${r.i}"]`); if (!b) return;
  b.setAttribute('aria-expanded', String(!on)); b.classList.toggle('shut', on);
  r.orders.forEach(o => { const c = document.querySelector(`.card[data-card="${o}"]`); if (c) (c.closest('.grp') || c).classList.toggle('sek-off', on); });
}
function sekDraw(){
  if (!SKS.length || !$('.sek-h')) return;
  const now = new Set(SKS.filter(sekDone).map(r => r.i));
  SKS.forEach(r => {
    const dn = r.orders.filter(o => cardDone(o)).length, b = document.querySelector(`.sek-h[data-sek="${r.i}"]`); if (!b) return;
    b.querySelector('.sek-m').textContent = r.orders.length + ' · ' + dn + '/' + r.orders.length + (dn === r.orders.length ? ' ✓' : '');
    b.setAttribute('aria-label', `${r.name}: ${r.orders.length} ${plural(r.orders.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}, zrobione ${dn} z ${r.orders.length}`);
    if (SKDN && SKDN.u === skUnit() && now.has(r.i) && !SKDN.s.has(r.i)) sekSet(r, true);   // właśnie zrobiona: zwiń
    else sekPaint(r, sekShut(r));
  });
  SKDN = { u: skUnit(), s: now };
}
/** rozwija sekcję z ćwiczeniem o (przejście do ćwiczenia z „Dalej” albo z trybu skupienia) */
const sekOpen = o => { const r = SKS.find(x => x.orders.includes(+o)); if (r && sekShut(r)) sekSet(r, false); };
function sekBind(){
  document.querySelectorAll('.sek-h').forEach(b => b.onclick = () => { const r = SKS.find(x => x.i === +b.dataset.sek); if (r) { sekSet(r, !sekShut(r)); stickDraw(); } });
  sekDraw();
}
// „⋯” jednostki (U5, U6, U17 przeglądu UX 3.12): pozycje w grupach (ten trening · dalej · koniec), puste grupy znikają, między grupami cienka linia
const optGroups = gs => gs.map(g => g.filter(Boolean).join('')).filter(Boolean).join('<hr class="osep">');
/* ---------- tryb skupienia (lib focusSteps, focusStart): wszystkie karty zostają w DOM, widać jeden krok; przełącznik pod „⋯” górnego paska, wybór w fx_<klucz> ---------- */
const FXK = 'fx_' + KEY;
let FX = false, FXI = null, FXU = '', FXM = false;                // włączony, numer kroku (liczba kroków = podsumowanie), jednostka, której dotyczy krok, klient sam zmienił krok
try { const v = localStorage.getItem(FXK); FX = v === null ? !!LIVE || matchMedia('(min-width: 768px)').matches : v === '1'; } catch (e) {}   // prowadzony trening i tablet (od 768 px, 1.12): domyślnie jedno ćwiczenie na ekranie; wybór klienta zapamiętany
const fxOn = () => !!$('#fx');
function fxSet(on){
  const st = focusSteps(curExs(), CIRC)[FXI], o = fxOn() && st ? st.orders[0] : 0;
  FX = on; FXI = null; FXM = false; try { localStorage.setItem(FXK, on ? '1' : '0'); } catch (e) {}
  renderTrening();
  const c = !on && o ? document.querySelector(`.card[data-card="${o}"]`) : null;   // powrót do listy: zostań przy ćwiczeniu, które było na ekranie
  if (c) { sekOpen(o); setFold(o, false, false); window.scrollTo(0, (c.closest('.grp') || c).getBoundingClientRect().top + window.scrollY - 8); } else window.scrollTo(0, 0);
  stickDraw();
}
/** przejście do kroku i; z = obrót (°), na którym palec puścił kartę: wtedy (i przy „‹” / „Następne”) karty jadą po łuku, fxArc */
function fxGo(i, z){ const g = z === undefined ? null : fxGhosts(); FXI = i; FXM = true; fxDraw(); recAll(); window.scrollTo(0, 0); stickDraw(); tipDraw(); if (g) fxArc(g, z); }
/* ---------- przejście „karty w ręku” (tryb skupienia): karta obraca się wokół punktu daleko pod ekranem (FXA.piv, „dłoń”), więc jedzie po łuku;
   palec prowadzi ją na żywo, spod spodu wychyla się sąsiedni krok; stara karta to kopia (fx-gh) nad stroną, bez id; przy ograniczeniu ruchu bez animacji ---------- */
const FXA = { ang: 11, piv: 1100, peek: .35, get dur(){ return ms('--t-4', 400); } };   // czas = --t-4, krzywa łuku własna (strojona do obrotu)
const fxStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const fxVis = () => [...$('#main').children].filter(e => !e.classList.contains('fx-off') && e.id !== 'fx' && e.id !== 'fx-nav');
/** obrót elementów kroku wokół wspólnego punktu pod pierwszym z nich */
function fxPivot(els, top){ els.forEach(e => e.style.transformOrigin = `50% ${top + FXA.piv - e.getBoundingClientRect().top}px`); }
/** kopia elementu w miejscu `r` (pozycja na ekranie), bez id i poza dostępnością */
function fxGhost(el, r, z){
  const c = el.cloneNode(true); c.classList.remove('fx-off', 'fx-mv'); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach(e => e.removeAttribute('id'));
  c.style.transform = ''; c.style.transformOrigin = '';
  // kopia w ramce .fx-gl: style kartki zeszytu (zeszyt.css, `:is(#main, .fx-gl)`) obejmują ją tak samo jak kartę w #main (15.12)
  const w = document.createElement('div'); w.className = 'fx-gh fx-gl'; w.appendChild(c);
  w.setAttribute('aria-hidden', 'true'); w.inert = true;
  // pod #main (−2 / −1): #main ma view-transition-name, więc jest osobną warstwą i karta w ruchu (z-index w środku) nie wyjdzie nad kopię z 1–2
  Object.assign(w.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', zIndex: z - 3, transform: el.style.transform, transformOrigin: el.style.transformOrigin });
  document.body.appendChild(w); return w;
}
function fxGhosts(){
  document.querySelectorAll('.fx-gh').forEach(g => g.remove());
  if (fxStill()) return null;
  const els = fxVis(); if (!els.length) return null;
  return { top: els[0].getBoundingClientRect().top, g: els.map(e => fxGhost(e, e.getBoundingClientRect(), 2)), from: FXI };
}
/** stara karta odjeżdża po łuku w bok i gaśnie, nowa wjeżdża z drugiej strony na środek (nad starą) */
function fxArc(o, z){
  const d = FXI > o.from ? 1 : -1, ease = 'cubic-bezier(.25,.8,.3,1)', els = fxVis();
  o.g.forEach(g => g.animate([{ transform: `rotate(${z}deg)` }, { opacity: 1, offset: .6 }, { transform: `rotate(${-d * FXA.ang * 1.6}deg)`, opacity: 0 }],
    { duration: FXA.dur, easing: ease, fill: 'forwards' }).onfinish = () => g.remove());
  if (!els.length) return;
  fxPivot(els, els[0].getBoundingClientRect().top);
  els.forEach(e => { e.classList.add('fx-mv'); e.animate([{ transform: `rotate(${d * FXA.ang}deg)` }, { transform: 'rotate(0deg)' }], { duration: FXA.dur, easing: ease })
    .onfinish = () => { e.classList.remove('fx-mv'); e.style.transformOrigin = ''; }; });
}
/** rysuje pasek i przyciski, pokazuje bieżący krok; wołane też po każdej serii (odcinki paska) */
function fxDraw(){
  const bar = $('#fx'); if (!bar) { tlDraw(); return; }
  const exs = curExs(), steps = focusSteps(exs, CIRC), u = cur.week + '|' + cur.day;
  const done = exs.filter(ex => cardDone(ex.order)).map(ex => ex.order);
  if (FXU !== u) FXM = false;
  if (FXU !== u || FXI === null) { FXU = u; FXI = sessDone(cur.week, cur.day) ? 0 : focusStart(steps, done); }
  FXI = Math.max(0, Math.min(FXI, steps.length));
  const st = steps[FXI], show = st ? st.orders : [], pos = o => exs.findIndex(ex => ex.order === o) + 1;
  // „Trener skomentował” (notesCard), „Trener pominął…” i „Trening z trenerem” (.ledro): na pierwszym kroku i na kroku, na którym klient wszedł, dopóki sam nie przejdzie dalej (FXM)
  [...$('#main').children].forEach(e => {
    const keep = e === bar || e.id === 'fx-nav' || e.id === 'unote' && FXI === 0 || e.matches('.cnote, .ledro') && (FXI === 0 || !FXM) || (st ? e.matches('.card[data-card]') && show.includes(+e.dataset.card) || e.matches('.grp') && e.dataset.grp === st.grp
      : e.matches('.card.sess, .own-add, .ed-rm'));
    e.classList.toggle('fx-off', !keep);
  });
  show.forEach(o => { const c = document.querySelector(`.card[data-card="${o}"]`); if (c) { c.classList.remove('fold'); c.classList.add('fxc'); } });
  const title = !st ? 'Podsumowanie' : show.length > 1 ? `Ćwiczenia ${pos(show[0])}–${pos(show[show.length - 1])} z ${exs.length}` : `Ćwiczenie ${pos(show[0])} z ${exs.length}`;
  const skr = sectionRuns(exs).find(r => st && r.orders.includes(st.orders[0]));   // etykieta sekcji, gdy jednostka ma ich kilka
  bar.innerHTML = `<div class="fx-t"><span class="fx-tt">${skr ? `<small class="fx-sk">${esc(skr.name)}</small>` : ''}<b id="fx-title">${title}</b></span><button type="button" class="fx-l" id="fx-list">${ik('list')} Cała lista</button></div>
    <div class="fx-seg" role="img" aria-label="Zrobione ${done.length} z ${exs.length} ćwiczeń">${exs.map(ex => `<i class="${done.includes(ex.order) ? 'd' : show.includes(ex.order) ? 'c' : ''}"></i>`).join('')}</div>`;
  $('#fx-list').onclick = () => fxSet(false);
  const nx = steps[FXI + 1], nav = $('#fx-nav');
  const nxName = nx ? (nx.grp ? (nx.orders.length === 2 ? 'Superseria ' : 'Obwód ') + nx.grp : swName(exs.find(ex => ex.order === nx.orders[0]))) : 'Podsumowanie';
  const add = exs[0] && addKind(exs[0], !sessDone(cur.week, cur.day) && !$('#main').classList.contains('ro')) ? '<button type="button" class="fx-add" id="fx-add" aria-label="Dodaj ćwiczenie">' + ik('add') + ' Ćwiczenie</button>' : '';
  nav.innerHTML = (st
    ? `<button type="button" id="fx-prev" aria-label="Poprzednie ćwiczenie" ${FXI ? '' : 'disabled'}>‹</button>${add}<button type="button" class="n" id="fx-next"><small>${nx ? 'Następne' : 'Dalej'}</small><span>${esc(nxName)} ›</span></button>`
    : '<button type="button" class="b" id="fx-prev">‹ Wróć do ćwiczeń</button>' + add);
  $('#fx-prev').onclick = () => fxGo(FXI - 1, 0);
  const fa = $('#fx-add'); if (fa) fa.onclick = addGo;
  const nb = $('#fx-next'); if (nb) nb.onclick = () => fxGo(FXI + 1, 0);
  tlDraw(steps, exs, done);
  if (EMB && !tlOn()) tlLights();   // para obok siebie (pół ekranu = układ telefonu): światła też od razu pod serią
  if (EMB) { const rows = [...document.querySelectorAll('#main .card[data-card] .set')].filter(r => /^[px]$/.test(r.dataset.k || ''));
    embSay({ sets: [rows.filter(r => r.dataset.st).length, rows.length], ex: st ? (show.length > 1 ? title : swName(exs.find(ex => ex.order === show[0]))) : 'Podsumowanie' }); }
}
/* ---------- tablet w trybie „Prowadź” (szerokość ≥ 768 px, tryb skupienia; docs/zmiany/2026-11-29-prowadz-tablet.md):
   #tl = lista ćwiczeń jednostki (poziom: kolumna po lewej, pion: pasek nad kartą), #tr = przerwa (#rest przeniesiony, tylko ≥ 1024 px),
   historia bieżącego ćwiczenia i sygnały klienta z dziś; światła otwarte pod pierwszą niezapisaną serią (tlLights). Telefon bez zmian. ---------- */
const TL_MQ = matchMedia('(min-width: 768px)'), TL_WIDE = matchMedia('(min-width: 1024px)');
const tlOn = () => !!(TL_MQ.matches && TAB === 'trening' && $('#fx'));   // tablet: trener w „Prowadź” i klient (30.11) w trybie skupienia
function tlDraw(steps, exs, done){
  const on = tlOn() && !!steps, rest = $('#rest');
  if (document.body.classList.contains('tl') !== on) { document.body.classList.toggle('tl', on); stickDraw(); }   // układ tabletu zmienia wysokość górnego paska: przypięta nazwa ćwiczenia pod nowym paskiem
  let l = $('#tl'), r = $('#tr');
  if (!on) { if (l) l.remove(); if (r) r.remove(); if (rest.parentNode !== document.body) document.body.insertBefore(rest, $('#wel')); return; }
  if (!l) { l = document.createElement('aside'); l.id = 'tl'; l.setAttribute('aria-label', 'Ćwiczenia jednostki'); $('#main').before(l); }
  if (!r) { r = document.createElement('aside'); r.id = 'tr'; r.setAttribute('aria-label', 'Przerwa, historia i sygnały'); $('#main').after(r); }
  document.body.style.setProperty('--hh', $('header').offsetHeight + 'px');
  const byO = o => exs.find(ex => ex.order === o) || {}, kgT = v => typeof v === 'number' ? fmtKg(v) + ' kg' : esc(v);
  const sub = ex => [ex.prio, (ex.sets || '') + ' × ' + esc(repsTxt(ex.reps)), ex.kg === '' || ex.kg === null || ex.kg === undefined ? '' : kgT(ex.kg)].filter(Boolean).join(' · ');
  const runs = sectionRuns(exs), sek = st => { const r = runs.length > 1 && runs.find(x => x.orders[0] === st.orders[0]); return r ? `<div class="tl-s">${esc(r.name)}</div>` : ''; };   // sekcje (na telefonie etykieta w pasku #fx)
  l.innerHTML = `<div class="tl-h"><span>${exs.length} ${plural(exs.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}</span><button type="button" class="fx-l tl-all" id="tl-all">${ik('list')} Cała lista</button></div>` + steps.map((st, i) => {
    const xs = st.orders.map(byO), sd = unitStats(xs, exLogs), ok = st.orders.every(o => done.includes(o));
    const name = st.grp ? (st.orders.length === 2 ? 'Superseria ' : 'Obwód ') + st.grp : xs[0].name;
    return sek(st) + `<button type="button" class="tl-i ${i === FXI ? 'on' : ''} ${ok ? 'dn' : ''}" data-tl="${i}" ${i === FXI ? 'aria-current="step"' : ''}><i>${ok ? '✓' : i + 1}</i>
      <span><b>${esc(name)}</b><small>${st.grp ? xs.map(x => esc(x.name)).join(' + ') : sub(xs[0])}</small></span><em>${sd.done + '/' + sd.all}</em></button>`;
  }).join('') + tlDay(exs) + `<button type="button" class="tl-i tl-end ${FXI >= steps.length ? 'on' : ''}" data-tl="${steps.length}"><i>✓</i><span><b>Podsumowanie</b><small>zakończ i zapisz</small></span><em></em></button>`;
  l.querySelectorAll('[data-tl]').forEach(b => b.onclick = () => { const i = +b.dataset.tl; if (i !== FXI) fxGo(i, 0); });
  $('#tl-all').onclick = () => fxSet(false);
  // prawa kolumna: przerwa (poziom), historia ćwiczenia z kroku, sygnały klienta z dziś
  if (TL_WIDE.matches) { if (rest.parentNode !== r) r.prepend(rest); } else if (rest.parentNode !== document.body) document.body.insertBefore(rest, $('#wel'));
  const st = steps[FXI], ex = st ? byO(st.orders[0]) : null;
  let hx = '';
  if (ex && ex.name) {
    const logs = emomLogs(dLogs(), PLAN, isEmom(ex)), dates = unitDays(), hist = exHistory(logs, ex.name, cur.week, cur.day, 3, dates, PLAN), unit = timeUnit(ex.reps);
    const all = unit ? [] : strengthSeries(doneSets(logs.filter(x => !(String(x.tydzien) === String(cur.week) && String(x.jednostka) === String(cur.day))), PLAN, dates), ex.name, SIMPLE);
    const best = all.reduce((m, x) => Math.max(m, x.v), 0);
    hx = `<section class="tr-c"><div class="tr-h">${esc(ex.name)} · ostatnio</div>` + (hist.length ? hist.map(u => `<div class="tr-r"><span>${u.date ? weekday(u.date) + ' ' + ddmm(u.date) : esc(u.day)}</span>
        <b>${runsTxt(u.runs, ' · ')}${unit ? ' ' + unit : ''}${u.top && u.top.side && !u.top.rt ? ' na stronę' : ''}</b>${u.top && effTxt(ex, u.top) ? `<small>najlepsza: ${esc(effTxt(ex, u.top))}</small>` : ''}</div>`).join('')
        : '<p class="sub">Pierwszy raz w historii klienta.</p>') +
      (best ? `<div class="tr-best"><span>${isOly(ex) ? 'najlepsze zaliczone' : SIMPLE ? 'najcięższa seria' : 'szac. maks. (e1RM)'}</span><b>${fmtKg(Math.round(best * 2) / 2)} kg</b></div>` : '') +
      (hist.length ? `<button type="button" class="tr-more" id="tr-hist">Cała historia ›</button>` : '') + '</section>';
    hx = tlChart(all.slice(-8), ex.name) + hx + tlCoach(ex);
  }
  const today = localDate(), rd = ((DATA && DATA.readiness) || []).filter(x => dayOf(x.data) === today).pop();
  const pain = stanRecent((DATA && DATA.stan) || [], today, 3);
  const sig = (rd && rd.werdykt ? `<div class="tr-s ${/uwaga|zmęcz/i.test(rd.werdykt) ? 'w' : ''}"><i></i>Dyspozycja: ${esc(rd.werdykt)}${rd.powody ? ' · ' + esc(rd.powody) : ''}</div>` : '') +
    pain.map(p => `<div class="tr-s ${+p.ocena >= 4 ? 'b' : 'w'}"><i></i>${p.day === today ? 'dziś' : weekday(p.day) + ' ' + ddmm(p.day)} · ${esc(p.miejsce)}${p.strona ? ' ' + esc(p.strona) : ''} ${esc(String(p.ocena))}/10${p.kontekst ? ' · ' + esc(ctxTxt(p.kontekst, p.cwiczenie)) : ''}</div>`).join('');
  const box = r.querySelector('.tr-dyn') || r.appendChild(Object.assign(document.createElement('div'), { className: 'tr-dyn' }));
  box.innerHTML = hx + (sig && LIVE ? `<section class="tr-c"><div class="tr-h">Od klienta · ostatnie 3 dni</div>${sig}</section>` : '');
  const hb = $('#tr-hist'); if (hb) hb.onclick = () => openHist(ex);
  const hw = $('button#tr-how'); if (hw) hw.onclick = () => { const b = document.querySelector(`#main .card[data-card="${ex.order}"] .infb:not(span)`); if (b) b.click(); };
  tlLights();
}
/** tablet, lewa kolumna: postęp jednostki (zrobione serie z planu, ile zostało, następne ćwiczenie; lib todayInfo jak karta „dziś”) */
function tlDay(exs){
  const t = todayInfo(exs.map(ex => ({ order: ex.order, name: swName(ex), prio: ex.prio, sets: ex.skip && !ex.sets ? 0 : ex.sets,
    done: document.querySelectorAll(`.set[data-o="${ex.order}"][data-k="p"]:not([data-st=""])`).length })), curDate(), localDate(), true);
  if (!t.all) return '';
  return `<div class="tl-day"><div>Dziś · <b>${t.done}</b> z ${t.all} ${plural(t.all, 'serii', 'serii', 'serii')}</div>
    <div class="tl-pb" role="progressbar" aria-label="Zrobione serie" aria-valuemin="0" aria-valuemax="${t.all}" aria-valuenow="${t.done}"><i style="width:${Math.round(100 * t.done / t.all)}%"></i></div>
    <small>${t.next ? `zostało ok. ${t.min} min · następne: ${esc(t.next.name)}` : 'Wszystkie serie zrobione'}</small></div>`;
}
/** tablet, prawa kolumna: wykres siły ćwiczenia (e1RM albo w bojach najcięższe zaliczone, do 8 ostatnich dni; ta sama wartość co „szac. maks.” pod historią) */
function tlChart(ser, name){
  if (ser.length < 2) return '';
  const up = Math.round((ser[ser.length - 1].v - ser[0].v) * 2) / 2, pts = ser.map(p => Object.assign({}, p, { v: Math.round(p.v * 2) / 2 }));
  return `<section class="tr-c tr-ch"><div class="tr-h">Siła · ${pts.length} ${plural(pts.length, 'trening', 'treningi', 'treningów')}</div>
    <div class="tr-up ${up < 0 ? 'dn' : ''}">${up > 0 ? '▲ +' : up < 0 ? '▼ ' : ''}${fmtKg(up)} kg od ${ddmm(pts[0].date)}</div>${chartLine(pts, { unit: 'kg', label: 'Siła: ' + name })}</section>`;
}
/** tablet, prawa kolumna: ostatni komentarz trenera do tego ćwiczenia (z filmu albo serii) i „Jak wykonać” (ten sam przycisk co ▶ w karcie) */
function tlCoach(ex){
  const nm = String(swName(ex)).trim().toLowerCase(), n = cnAll().find(x => x.kind === 'L' && x.ex.toLowerCase() === nm);
  const how = document.querySelector(`#main .card[data-card="${ex.order}"] .infb:not(span)`), a = how && how.matches('a[href]');   // jeden film = prawdziwy link: iPad (Safari) nie otwiera nowej karty z a.click() wywołanego przez inny przycisk
  if (!n && !how) return '';
  return `<section class="tr-c"><div class="tr-h">${n ? unitWord('Od trenera', 'Twój komentarz') : unitWord('Od trenera', 'Ćwiczenie')}</div>${n ? `<p class="tr-q">${n.lines.map(l => esc((l.t ? l.t + ' ' : '') + l.txt)).join('<br>')}<small>${n.video ? 'do filmu' : 'do serii ' + esc(n.set)} · ${n.date ? weekday(n.date) + ' ' + ddmm(n.date) : ''}</small></p>` : ''}
    ${how ? `${a ? `<a class="tr-how" id="tr-how" href="${esc(how.getAttribute('href'))}" target="_blank" rel="noopener">` : '<button type="button" class="tr-how" id="tr-how">'}<i aria-hidden="true">${ik('how')}</i><span><b>Jak wykonać</b><small>${how.matches('[data-fx]') ? 'zdjęcia i opis' : 'film'}</small></span>${a ? '</a>' : '</button>'}` : ''}</section>`;
}
[TL_MQ, TL_WIDE].forEach(m => m.addEventListener('change', () => { if (TAB === 'trening') fxDraw(); }));
PULPIT_MQ.addEventListener('change', () => { if (PULPIT_MQ.matches && PT === 'tyd') PT = 'pulpit'; if (TAB === 'postep') renderPostep(); });   // obrót tabletu   // obrót tabletu, Split View
/** tablet: cztery światła otwarte pod pierwszą niezapisaną serią bieżącego kroku; dotknięcie światła = seria zapisana z oceną (jedno dotknięcie) */
function tlLights(){
  document.querySelectorAll('.efp.auto').forEach(b => { let row = b.previousElementSibling; while (row && !row.classList.contains('set')) row = row.previousElementSibling;
    if (row && row.dataset.st !== '') { b.remove(); const e = row.querySelector('.ef'); if (e) e.classList.remove('open'); } });
  if (document.querySelector('#main .efp, #main .rate')) return;
  const row = [...document.querySelectorAll('#main .card.fxc:not(.fx-off) .set[data-st=""]')].find(x => x.querySelector('.ef') && /^[pxd]$/.test(x.dataset.k));
  if (row) row.querySelector('.ef').onclick(true);
}
// przesunięcie palcem w bok = poprzednie / następne ćwiczenie (tylko w trybie skupienia); kierunek ustala pierwsze 10 px ruchu,
// w bok: karta idzie za palcem po łuku (obrót = dx / promień), spod spodu sąsiedni krok (fx-pk); przesunięcie zaczęte na przycisku go nie naciska
(() => {
  let x0 = null, y0 = null, lock = null, ang = 0, pk = null, els = [], top = 0; const m = $('#main');
  const reset = () => { els.forEach(e => { e.style.transform = ''; e.classList.remove('fx-mv'); }); if (pk) pk.remove(); pk = null; els = []; };
  m.addEventListener('touchstart', e => { x0 = fxOn() ? e.touches[0].clientX : null; y0 = e.touches[0].clientY; lock = null; ang = 0; }, { passive: true });
  m.addEventListener('touchmove', e => {
    if (x0 === null) return; const dx = e.touches[0].clientX - x0, dy = e.touches[0].clientY - y0;
    if (lock === null && Math.hypot(dx, dy) > 10) lock = Math.abs(dx) > 1.5 * Math.abs(dy) ? 'x' : 'y';
    if (lock !== 'x') return;
    if (e.cancelable) e.preventDefault();
    if (fxStill()) return;
    if (!els.length) { els = fxVis(); if (!els.length) return; top = els[0].getBoundingClientRect().top; fxPivot(els, top); els.forEach(c => c.classList.add('fx-mv')); }
    ang = dx / FXA.piv * 180 / Math.PI;
    els.forEach(c => c.style.transform = `rotate(${ang}deg)`);
    const d = dx < 0 ? 1 : -1;
    if (pk && +pk.dataset.d !== d) { pk.remove(); pk = null; }
    if (!pk) {
      const steps = focusSteps(curExs(), CIRC), st = steps[FXI + d], j = FXI + d;
      const t = j < 0 || j > steps.length ? null : !st ? $('#main > .card.sess') : st.grp ? $(`#main > .grp[data-grp="${st.grp}"]`) : $(`#main > .card[data-card="${st.orders[0]}"]`);
      if (t) { const r = els[0].getBoundingClientRect(); pk = fxGhost(t, { left: r.left, top, width: r.width }, 1); pk.dataset.d = d; pk.style.transformOrigin = `50% ${FXA.piv}px`; }
    }
    if (pk) { pk.style.transform = `rotate(${d * FXA.ang + ang * FXA.peek}deg)`; pk.style.opacity = Math.min(1, Math.abs(dx) / 120); }
  }, { passive: false });
  m.addEventListener('touchend', e => {
    if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0, a = ang, live = els.slice(); x0 = null; ang = 0;
    if (lock === 'x') { const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener('click', eat, true); setTimeout(() => removeEventListener('click', eat, true), 400); }
    const n = focusSteps(curExs(), CIRC).length, i = FXI + (dx < 0 ? 1 : -1);
    const go = fxOn() && Math.abs(dx) >= 70 && Math.abs(dx) >= 2 * Math.abs(dy) && i >= 0 && i <= n;
    if (pk) { pk.remove(); pk = null; }
    if (go) { els = []; fxGo(i, a); live.forEach(c => { c.style.transform = ''; c.classList.remove('fx-mv'); }); return; }
    reset();
    if (live.length && !fxStill()) live.forEach(c => { c.classList.add('fx-mv'); c.animate([{ transform: `rotate(${a}deg)` }, { transform: 'rotate(0deg)' }], { duration: ms('--t-2', 200), easing: tok('--e-out') || 'ease-out' }).onfinish = () => c.classList.remove('fx-mv'); });
  });
  m.addEventListener('touchcancel', () => { x0 = null; reset(); });
})();
/** stan pola odhaczenia: '' (puste) → ok (✓ zrobiona) → x (✕ nieudana, FAIL); pend = czeka na zapis / w kolejce */
function setState(row, st, pend){
  const btn = row.querySelector('.ok'), lt = row.querySelector('.lt'), nt = row.querySelector('.nt');
  row.dataset.st = st; row.classList.toggle('fail', st === 'x'); cxDraw(row);
  if (lt) {
    const q = st ? row.dataset.rate : '';
    lt.innerHTML = lightsHtml(q) + '<small>' + (q ? RATE[q].label : 'oceń') + '</small>';
    lt.classList.toggle('pend', !!pend);
    lt.setAttribute('aria-label', (q ? RATE[q].label : 'oceń') + ', ocena podejścia' + (pend ? ' (czeka na zapis)' : '') + ' – dotknij, aby ocenić');
    return;
  }
  const ef = row.querySelector('.ef');
  if (ef) { ef.innerHTML = effInner(row.dataset.rpe, st); ef.setAttribute('aria-label', effAria(row.dataset.rpe, st)); }
  btn.textContent = st === 'x' ? '✕' : '✓';
  btn.classList.toggle('pend', !!pend);
  btn.setAttribute('aria-label', 'Seria ' + STATE_TXT[st] + (pend ? ' (czeka na zapis)' : ''));
  if (nt) nt.setAttribute('aria-label', 'Seria ' + nt.firstChild.textContent + ': ' + (st === 'x' ? 'nieudana' : row.classList.contains('t-d') ? 'drop' : 'zwykła') + ', dotknij, aby zmienić typ');
}
/** wpis serii do Logu z bieżącego stanu wiersza; film i prędkość z dotychczasowego wpisu */
function payloadOf(row, ex, s0){
  const sides = row.querySelector('.sdl') ? { sides: sdSync(row) } : {};   // strony L/P: „L10 P8”, '' czyści; .reps = słabsza strona
  const set = setKey(row.dataset.s), prev = getLog(ex, set) || {}, st = row.dataset.st, lt = !!row.querySelector('.lt');
  const fail = st === 'x', drop = row.dataset.k === 'd' || row.classList.contains('t-d');
  const ocena = lt && st ? row.dataset.rate || '' : '';
  const e = easyOf(ex), ez = easySet(e, set);
  return { week: cur.week, day: cur.day, date: s0.date, order: ex.order, name: ez ? e.to : ex.name, set,
    kg: num(fv(row.querySelector('.kg'))), reps: num(fv(row.querySelector('.reps'))),
    rpe: fail || !st || !isNum(num(row.dataset.rpe)) ? '' : num(row.dataset.rpe), vbt: blank(prev.vbt_ms) ? '' : prev.vbt_ms,
    vbtPeak: blank(prev.vbt_peak) ? '' : prev.vbt_peak, height: blank(prev.wysokosc_cm) ? '' : prev.wysokosc_cm, path: prev.sciezka || '',
    done: st !== '', video: prev.film_link || '', typ: [drop ? 'DROP' : '', fail ? 'FAIL' : ''].filter(Boolean).join('+'), ocena, swap: ez ? swapText({ from: ex.name, to: e.to, why: EASY_WHY }) : swapText(ex.swap), note: exNote(ex),
    ...tempoField(ex, set, prev), ...sides, ...(row.querySelector('.cx') ? { layout: rowCxTxt(row) } : {}) };
}
/* ---------- tempo (28.11): plakietka „⏱ 6-0-1-0” w recepcie, fazy po dotknięciu, „⋯ → Tempo nie wyszło” = Log.tempo „-” w seriach roboczych ---------- */
function exTempo(ex){ return tempoNorm(ex && ex.tempo).t; }
function workSet(k){ return !/^R/i.test(String(k)) && String(k) !== '0'; }   // rozgrzewka i pominięcie bez tempa
/** czy klient zaznaczył, że nie trzymał tempa (wpis „-” w którejś zapisanej serii roboczej) */
function tempoMiss(ex){ return Object.entries(exLogs(ex)).some(([k, l]) => workSet(k) && String(l.tempo === undefined || l.tempo === null ? '' : l.tempo).trim() === '-'); }
/** pole tempo do logSet: tylko przy ćwiczeniu z tempem albo gdy seria ma już wyjątek; tempo innej serii od trenera zostaje */
function tempoField(ex, set, prev){
  const old = String(prev.tempo === undefined || prev.tempo === null ? '' : prev.tempo).trim();
  if (!workSet(set) || (!exTempo(ex) && !old)) return {};
  return { tempo: tempoMiss(ex) ? '-' : old === '-' ? '' : old };
}
function tempoBadge(ex){
  const t = exTempo(ex); if (!t) return '';
  return `<button type="button" class="tmp" data-tmp="${ex.order}" aria-expanded="${TMO.has(ex.order)}" aria-label="Tempo ${esc(tempoTxt(t))}: pokaż fazy"><span><i aria-hidden="true">${ik('timer')}</i>${esc(tempoTxt(t))}</span></button>`;
}
function tempoBox(ex){
  const t = exTempo(ex); if (!t) return '';
  const sec = tempoTut(t, 1), tut = tempoTut(t, ex.reps);
  const txt = SIMPLE ? tempoSay(t) : 'Jedno powtórzenie ok. ' + sec + ' s' + (tut ? ' · seria ok. ' + tutTxt(tut) + ' pod napięciem' : '');
  return `<div class="tmpx" data-tmpx="${ex.order}" ${TMO.has(ex.order) ? '' : 'hidden'}><div class="tg">${tempoPhases(t).map(f => `<div class="tc${f.v === 'X' ? ' x' : ''}"><b>${f.v === 'X' ? 'X' : f.v + ' s'}</b><span>${f.s}</span></div>`).join('')}</div><p>${esc(txt)}</p></div>
    <div class="tmpq" data-tmpq="${ex.order}" ${tempoMiss(ex) ? '' : 'hidden'}><span>${ik('timer')} Tempo nie wyszło</span><button type="button" class="btn sm" data-tmpu="${ex.order}">Cofnij</button></div>`;
}
/** zaznacza / cofa „Tempo nie wyszło”: zapisane serie robocze idą do Logu jeszcze raz z tempo „-” albo pustym (ten sam id, upsert) */
function setTempoMiss(ex, miss){
  const L0 = exLogs(ex), s0 = curExs()[0] || {}, v = x => x === undefined || x === null ? '' : x;
  Object.keys(L0).forEach(set => {
    const l = L0[set]; if (!l || l.deleted || !workSet(set) || /SKIP/.test(l.typ || '')) return;
    const old = String(v(l.tempo)).trim();
    const p = { week: cur.week, day: cur.day, date: s0.date, order: ex.order, name: ex.name, set: /^\d+$/.test(set) ? +set : set,
      kg: v(l.kg), reps: v(l.powt), rpe: v(l.rpe), vbt: v(l.vbt_ms), vbtPeak: v(l.vbt_peak), height: v(l.wysokosc_cm), path: l.sciezka || '',
      done: l.wykonane === 'TAK', video: l.film_link || '', typ: l.typ || '', ocena: l.ocena || '', swap: swapText(ex.swap), note: l.uwagi || '',
      tempo: miss ? '-' : old === '-' ? '' : old, ...(l.uklad ? { layout: l.uklad } : {}) };
    putLocal(ex, p);
    send('logSet', p).catch(() => {});
  });
  const q = document.querySelector(`[data-tmpq="${ex.order}"]`); if (q) q.hidden = !miss;
  toast(miss ? 'Zapisane: tempo nie wyszło. Trener to zobaczy.' : 'Cofnięte: tempo jak w planie.');
}
function tempoSaved(ex){ const L0 = exLogs(ex); return Object.keys(L0).some(k => workSet(k) && !/SKIP/.test(L0[k].typ || '')); }
/** wpis od razu widoczny lokalnie (przed odpowiedzią serwera / w kolejce) */
function putLocal(ex, p){
  const id = 'local' + lid(ex, p.set);
  LOGS[id] = localLog(p, id);
}
function bindRow(row, ex, s0){
  const kind = row.dataset.k;
  const btn = row.querySelector('.ok'), nt = row.querySelector('.nt'), lt = row.querySelector('.lt'), cam = row.querySelector('.cam');
  // st: '' / ok / x; oc: ocena boju (L/S/W/X); rpe: nowe RPE (undefined = bez zmiany, '' = bez oceny)
  const save = (st, oc, rpe) => {
    // start dawno temu, a to pierwsza zapisana seria: trening był włączony przypadkiem albo za wcześnie
    const t0 = tGet()[skey()];
    if (st && t0 && !curSess().id && (Date.now() - t0 > STALE_H * 3600000 || Date.now() - t0 > LATE_START_MIN * 60000 && !document.querySelector('.set[data-st]:not([data-st=""])'))) {
      restartClock(); toast('Czas treningu liczę od teraz.');
    }
    const ri = row.querySelector('.reps');
    if (st === 'ok' && ri && ri.dataset.rr && ri.value.trim() === '' && !ri.dataset.ph) {   // zakres: liczba powtórzeń od klienta, nigdy z planu
      ri.classList.remove('need'); void ri.offsetWidth; ri.classList.add('need'); ri.focus();
      toast('Wpisz liczbę zrobionych powtórzeń (plan ' + ri.dataset.rr + ').'); return;
    }
    markStart();
    const was = row.dataset.st, wasDone = cardDone(ex.order);
    if (st) row.querySelectorAll('.kg, .reps, .sdi').forEach(x => { if (x.value.trim() === '' && x.dataset.ph) x.value = x.dataset.ph; });   // ✓ przy pustym polu = wartość z propozycji
    if (lt) row.dataset.rate = st ? oc || '' : '';
    // RPE serii: tylko zaliczona ma RPE; ✓ bez światła = puste (brak danych), ✕ i wyczyszczenie kasują
    row.dataset.rpe = st !== 'ok' ? '' : rpe !== undefined ? String(rpe) : lt && oc && blank(row.dataset.rpe) ? String(RATE[oc].rpe) : row.dataset.rpe || '';
    setState(row, st, true);
    const okb = row.querySelector('.ok'); if (okb && st === 'ok' && was !== 'ok') { okb.classList.remove('pop'); void okb.offsetWidth; okb.classList.add('pop'); }   // krótki ruch ✓
    const p = payloadOf(row, ex, s0);
    const inGrp = !!grpOf(ex.order);                                   // obwód: przerwa dopiero po całej rundzie (grpAfter)
    if (!was && st && kind !== 'w' && !isEmom(ex) && !inGrp) startRest(ex);       // przerwa po zaliczeniu (✓ lub ✕), nie po rozgrzewce; EMOM ma zegar minut
    putLocal(ex, p);
    if (st) followRow(row);
    refreshStats(); updateSug(ex, !!st); recAll(); refreshAll(ex.order, !!st && !wasDone);
    if (inGrp) { if (!was && st && kind !== 'w') grpAfter(ex); else grpDraw(grpOf(ex.order).id); }
    const tn = () => { if (LIVE && st) tnFlush(ex); };            // czekająca notatka trenera: dopiero po serii (online) albo za nią w kolejce
    send('logSet', p).then(() => { if (row.dataset.st === st) setState(row, st); tn(); }).catch(tn);
    const em = document.querySelector(`.emom[data-emom="${ex.order}"]`); if (em && em._draw) em._draw();
    if (st) tapVib(st === 'x' ? [30, 60, 30] : 30);
  };
  row._save = save;                                     // EMOM: ocena rundy na pełnym ekranie
  const sw = row.querySelector('.stw'); if (sw) sw.onclick = () => stwOpen(ex, row.dataset.s);   // stoper serii na czas
  const cb = row.querySelector('.cx'); if (cb) cb.onclick = () => cxOpen(row, ex);
  if (cam) cam.onclick = () => openCam(ex, row, s0);
  if (btn) btn.onclick = () => cxClose() || save(row.dataset.st === '' ? 'ok' : row.dataset.st === 'ok' ? 'x' : '');
  // boje: dotknięcie świateł → wybór oceny pod wierszem
  if (lt) lt.onclick = () => {
    cxClose();
    const open = row.nextElementSibling && row.nextElementSibling.classList.contains('rate');
    document.querySelectorAll('.rate, .efp').forEach(x => x.remove()); document.querySelectorAll('.ef.open').forEach(x => x.classList.remove('open'));
    if (open) return;
    row.insertAdjacentHTML('afterend', rateHtml(row.dataset.st ? row.dataset.rate : '', row.dataset.rpe));
    const box = row.nextElementSibling;
    box.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const r = b.dataset.q; box.remove(); save(r ? (r === 'X' ? 'x' : 'ok') : '', r, r && r !== 'X' ? RATE[r].rpe : ''); });
    box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { box.remove(); save('ok', lightOf(+b.dataset.v) || row.dataset.rate, +b.dataset.v); });   // Łatwo poprawione na RPE 8 = Średnio
    box.querySelector('button').focus();
  };
  // zwykłe ćwiczenia: dotknięcie „oceń” → cztery światła pod wierszem; wybór zapisuje serię z RPE (lib EFF)
  const ef = row.querySelector('.ef');
  if (ef) ef.onclick = quiet => {
    if (quiet !== true) cxClose();                    // quiet === true: tablet otwiera światła sam (tlLights), bez przenoszenia fokusu
    const open = row.nextElementSibling && row.nextElementSibling.classList.contains('efp');
    document.querySelectorAll('.rate, .efp').forEach(x => x.remove());
    document.querySelectorAll('.ef.open').forEach(x => x.classList.remove('open'));
    if (open) return;
    const st = row.dataset.st, q = st === 'x' ? 'X' : st ? lightOf(row.dataset.rpe) : '';
    row.insertAdjacentHTML('afterend', effPick(q, row.dataset.rpe, ex.prio === 'A')); ef.classList.add('open');
    const box = row.nextElementSibling, done = () => { box.remove(); ef.classList.remove('open'); };
    box.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const k = b.dataset.q; done(); save(k === 'X' ? 'x' : 'ok', '', k && k !== 'X' ? EFF[k].rpe : ''); });
    box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { done(); save('ok', '', +b.dataset.v); });
    if (quiet === true) box.classList.add('auto'); else box.querySelector('button').focus();
  };
  // typ serii pod numerem: zwykła → drop → nieudana → zwykła (niezapisana)
  if (nt) nt.onclick = () => {
    const st = row.dataset.st, isDrop = row.classList.contains('t-d');
    if (st === 'x') { save(''); return; }
    if (!isDrop) { row.classList.add('t-d'); if (st) save(st); else setState(row, st); return; }
    row.classList.remove('t-d'); save('x');
  };
  // poprawka zapisanej serii (kg, powt., RPE) → zapis od razu, bez odznaczania
  row.querySelectorAll('input, select').forEach(el => el.addEventListener('change', () => { if (row.dataset.st) save(row.dataset.st, row.dataset.rate); else updateSug(ex); }));
}
function bind(exs, s0){
  const exOf = o => exs.find(e => e.order === +o);
  const rowOf = (o, s) => document.querySelector(`.set[data-o="${o}"][data-s="${s}"]`);
  const rowsOf = (o, k) => [...document.querySelectorAll(`.set[data-o="${o}"]${k ? `[data-k="${k}"]` : ''}`)];
  /** seria, którą zdejmie „− seria”: ostatnia robocza albo dodatkowa, niezapisana i nie jedyna */
  const minusRow = o => { const w = rowsOf(o).filter(r => r.dataset.k === 'p' || r.dataset.k === 'x'), l = w[w.length - 1]; return w.length > 1 && !l.dataset.st && !getLog(exOf(o), setKey(l.dataset.s)) ? l : null; };
  // ✕ tylko przy OSTATNIM dodanym wierszu danego rodzaju (rozgrzewka, dodatkowa, drop spoza planu)
  const refreshDel = o => {
    const ex = exOf(o);
    rowsOf(o).forEach(r => { const b = r.querySelector('.del'); if (b) b.remove(); });
    ['w', 'x', 'd'].forEach(k => {
      const rs = rowsOf(o, k), last = rs[rs.length - 1];
      if (!last) return;
      if (k === 'd' && rs.length <= plannedDrops(ex)) return;       // drop z planu – nie usuwamy
      if (last.classList.contains('lk')) return;                    // seria trenera w treningu z trenerem
      last.querySelector('.n').insertAdjacentHTML('beforeend', '<button class="del" aria-label="usuń serię">' + ik('trash') + '</button>');
    });
    fixDel(ex);                                                     // tryb „Popraw albo usuń serie”: kosze przy seriach z planu
    recDraw(ex);                                                    // pasek rekordu zostaje pod swoją serią po dodaniu / usunięciu wiersza
    const b = document.querySelector(`[data-extra="${o}"]`);
    if (b) { const left = allowedExtra(ex) - rowsOf(o, 'x').length; b.disabled = left <= 0; b.textContent = extraTxt(ex, left); }
    const m = document.querySelector(`[data-minus="${o}"]`); if (m) m.disabled = !minusRow(o);
  };
  const addRow = (o, html, after, before) => {
    if (after) after.insertAdjacentHTML('afterend', html); else before.insertAdjacentHTML('beforebegin', html);
  };
  document.querySelectorAll('.set[data-o]').forEach(row => bindRow(row, exOf(row.dataset.o), s0));
  exs.forEach(ex => refreshDel(ex.order));
  document.querySelectorAll('[data-plates]').forEach(b => b.onclick = () => openPlates(exOf(b.dataset.plates)));
  exs.forEach(updateSug);
  document.querySelectorAll('[data-more]').forEach(b => b.onclick = () => openMore(exOf(b.dataset.more)));
  document.querySelectorAll('[data-hist]').forEach(b => b.onclick = () => openHist(exOf(b.dataset.hist)));
  document.querySelectorAll('[data-inf]').forEach(b => b.onclick = () => openInf(exOf(b.dataset.inf)));
  document.querySelectorAll('[data-fx]').forEach(b => b.onclick = () => openFx(exOf(b.dataset.fx)));
  FXE = exs; if (!FXD) fxLoad();
  document.querySelectorAll('[data-unswap]').forEach(b => b.onclick = () => { const e = exOf(b.dataset.unswap); setSwap(e, null); if (e.swap) { resaveSwap(e, e.swap.from, null); if (e.swap.was && ownExOk(e)) ownExSend(e, e.swap.was); } toast('Wrócono do ćwiczenia z planu.'); renderTrening(); });
  document.querySelectorAll('[data-unskip]').forEach(b => b.onclick = () => { unSkip(exOf(b.dataset.unskip)); toast('Przywrócono ćwiczenie.'); renderTrening(); });
  // komentarz do ćwiczenia: dotknięcie tekstu w karcie otwiera okno z tym komentarzem
  document.querySelectorAll('[data-note]').forEach(b => b.onclick = () => openNote(exOf(b.dataset.note)));
  // tempo: plakietka rozwija fazy w miejscu (bez przerysowania), „Cofnij” zdejmuje „Tempo nie wyszło”
  document.querySelectorAll('[data-tmp]').forEach(b => b.onclick = () => { const o = +b.dataset.tmp, box = document.querySelector(`[data-tmpx="${o}"]`), open = !TMO.has(o);
    if (open) TMO.add(o); else TMO.delete(o); b.setAttribute('aria-expanded', String(open)); if (box) box.hidden = !open; });
  document.querySelectorAll('[data-tmpu]').forEach(b => b.onclick = () => setTempoMiss(exOf(b.dataset.tmpu), false));
  document.querySelectorAll('[data-eza]').forEach(b => b.onclick = () => easySet0(exOf(b.dataset.eza), true));
  document.querySelectorAll('[data-ezu]').forEach(b => b.onclick = () => easySet0(exOf(b.dataset.ezu), false));
  exs.filter(ex => isEmom(ex) && !(ex.skip && !ex.sets)).forEach(ex => bindEmom(ex, s0, { rowsOf, rowOf, addRow, refreshDel }));
  // tryb prosty: zaznacz wszystkie niezapisane serie robocze ćwiczenia
  document.querySelectorAll('[data-all]').forEach(b => b.onclick = () => {
    const todo = [...document.querySelectorAll(`.set[data-o="${b.dataset.all}"][data-k="p"][data-st=""] .ok`)];
    todo.forEach(btn => btn.click());
    toast(todo.length ? 'Zapisano ' + todo.length + ' ' + plural(todo.length, 'serię', 'serie', 'serii') + '.' : 'Wszystkie serie są już zapisane.');
    if (todo.length) allAsk(b, todo.map(x => x.closest('.set')));
  });
  // jedno pytanie „Jak ciężko było?” po „✓ Wszystko jak w planie”: światło dla wszystkich tych serii naraz albo „Pomiń” (U25, 5.12)
  const allAsk = (b, rows) => {
    const o = b.dataset.all; document.querySelectorAll('.rate, .efp').forEach(x => x.remove());
    b.insertAdjacentHTML('afterend', `<div class="efp allq" data-allq="${o}" role="group" aria-label="Jak ciężko było"><p>Jak ciężko było? Jedna ocena dla ${rows.length} serii.</p>` +
      ['L', 'S', 'W'].map(k => `<button type="button" data-q="${k}"><i class="d ${EFF[k].c}" aria-hidden="true"></i><b>${EFF[k].label}</b><small>${effHint(k, false)}</small></button>`).join('') +
      '<button type="button" class="ghost" data-q="">Pomiń</button></div>');
    const box = b.nextElementSibling;
    box.querySelectorAll('[data-q]').forEach(x => x.onclick = () => {
      const k = x.dataset.q; box.remove();
      if (k) rows.forEach(r => { if (r.dataset.st === 'ok' && r._save) r._save('ok', '', EFF[k].rpe); });
      refreshAll(+o, true);                                            // zwinięcie zrobionej karty czekało na odpowiedź
    });
  };
  // ręczna zmiana kg / powt. w serii roboczej: wartość klienta (już nie szara) i przejście na kolejne serie z wartościami automatycznymi
  document.querySelectorAll('.sets').forEach(box => box.addEventListener('change', e => {
    const i = e.target.closest('.kg, .reps, .sdi'), row = i && i.closest('.set'); if (!row || (row.dataset.k !== 'p' && row.dataset.k !== 'x')) return;
    followRow(row); placeStep(row.dataset.o);
  }));
  exs.forEach(ex => { followSaved(ex); placeStep(ex.order); });
  // + rozgrzewka (R1, R2…) przed seriami roboczymi
  // kolejny krok proponowanej rozgrzewki (ćwiczenie A) jako placeholder; poza propozycją wiersz pusty
  const addWarm = o => {
    const ex = exOf(o), ws = rowsOf(o, 'w'), set = 'R' + (ws.length + 1), st = warmPlan(ex)[ws.length];
    addRow(o, rowHtml(ex, set, 'w', st ? { kg: st.kg, reps: st.reps, cx: st.cx } : null), ws[ws.length - 1], rowOf(o, 1));
    const row = rowOf(o, set); bindRow(row, ex, s0);
    const wu = document.querySelector(`[data-wu="${o}"]`); if (wu) wu.hidden = true;
    return row;
  };
  document.querySelectorAll('[data-warm]').forEach(b => b.onclick = () => {
    const o = b.dataset.warm, row = addWarm(o); refreshDel(o); row.querySelector('.kg').focus();
  });
  // „Wstaw (n)”: wszystkie kroki propozycji naraz; ✓ przy pustym polu zapisuje propozycję jako R1, R2…
  document.querySelectorAll('[data-wuadd]').forEach(b => b.onclick = () => {
    const o = b.dataset.wuadd, n = warmPlan(exOf(o)).length;
    for (let i = rowsOf(o, 'w').length; i < n; i++) addWarm(o);
    refreshDel(o);
  });
  // + seria dodatkowa (tylko gdy trener pozwolił: Klienci kol. H lub Plan kol. dod_serie)
  document.querySelectorAll('[data-extra]').forEach(b => b.onclick = () => {
    const o = b.dataset.extra, ex = exOf(o);
    const work = rowsOf(o).filter(r => r.dataset.k === 'p' || r.dataset.k === 'x'), last = work[work.length - 1];
    const set = ex.sets + rowsOf(o, 'x').length + 1;
    addRow(o, rowHtml(ex, set, 'x', { kg: num(fv(last.querySelector('.kg'))), reps: num(fv(last.querySelector('.reps'))), cx: rowCxTxt(last) }), last);
    bindRow(rowOf(o, set), ex, s0); refreshDel(o); placeStep(o);
  });
  // „− seria” (własny trening, 30.12): dodatkowa znika od razu, seria ustawiona na początku = o jedną mniej w treningu; wpisane liczby w innych seriach zostają
  document.querySelectorAll('[data-minus]').forEach(b => b.onclick = () => {
    const o = b.dataset.minus, ex = exOf(o), row = minusRow(o); if (!row) return;
    if (row.dataset.k === 'p') { const n = ex.sets - 1; ownExSend(ex, { sets: String(n) }); ex.sets = n; }   // ex bywa kopią wiersza planu (po zamianie)
    if (ex.circuit) return renderTrening();                       // obwód: rundy liczą się z serii wszystkich ćwiczeń
    row.remove(); refreshDel(o); refreshStats(); placeStep(o);
  });
  // + drop set (D1, D2…) po ostatniej serii, ~80% ciężaru poprzedniej
  document.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => {
    const o = b.dataset.drop, ex = exOf(o), all = rowsOf(o).filter(r => r.dataset.k !== 'w'), last = all[all.length - 1];
    const set = 'D' + (rowsOf(o, 'd').length + 1);
    addRow(o, rowHtml(ex, set, 'd', dropDefault(ex, num(fv(last.querySelector('.kg'))))), last);
    bindRow(rowOf(o, set), ex, s0); refreshDel(o);
  });
  // ✕ usuń: 1. dotknięcie = „usuń?”, 2. dotknięcie = usunięcie (także z Logu, jeśli było zapisane)
  $('#main').onclick = e => {
    if (sessClick(e)) return;
    const del = e.target.closest('.del'); if (!del) return;
    if (!del.classList.contains('arm')) { del.classList.add('arm'); del.textContent = 'usuń?'; setTimeout(() => { if (del.isConnected) { del.classList.remove('arm'); del.innerHTML = ik('trash'); } }, 3000); return; }
    const row = del.closest('.set'), o = row.dataset.o, ex = exOf(o), set = setKey(row.dataset.s);
    if (del.classList.contains('fdel')) { fixDrop(curExs().find(x => x.order === +o) || ex, row); return; }
    const saved = !!getLog(ex, set), suffix = lid(ex, set);
    Object.keys(LOGS).forEach(k => { if (k.endsWith(suffix)) delete LOGS[k]; });
    row.remove(); refreshDel(o); refreshStats(); placeStep(o);
    if (saved) send('deleteSet', { week: cur.week, day: cur.day, order: ex.order, set }).catch(() => {});
    toast('Usunięto serię ' + set + '.');
  };
  // „Licz czas od teraz”: drugie dotknięcie potwierdza
  const tr = $('#t-reset');
  if (tr) tr.onclick = () => {
    if (tr.dataset.arm) { restartClock(); delete tr.dataset.arm; tr.textContent = 'Licz czas od teraz'; toast('Czas treningu liczę od teraz.'); return; }
    tr.dataset.arm = '1'; tr.textContent = 'Na pewno? Dotknij jeszcze raz';
    setTimeout(() => { if (tr.isConnected && tr.dataset.arm) { delete tr.dataset.arm; tr.textContent = 'Licz czas od teraz'; } }, 4000);
  };
  const pk = $('#pk-on');   // „Zdejmij 1 trening z pakietu” (tylko „Prowadź”): przełącza na miejscu
  if (pk) pk.onclick = () => { PKG_ON = !PKG_ON; const h = pk.onclick; $('#pk-on').outerHTML = pkgLiveBox(curSess()); $('#pk-on').onclick = h; };
  $('#saveSess').onclick = () => {
    const sb = $('#saveSess'); if (sb.disabled || endWarn()) return;
    stopRest(); emEnd(); wake(false);
    const s = curSess(), k = skey();
    const pains = {};
    document.querySelectorAll('.pl.on').forEach(c => {
      const v = document.querySelector(`.prow[data-p="${c.dataset.p}"] .scale`).dataset.v;
      if (v !== '') pains[c.dataset.p] = +v;
    });
    const vals = Object.values(pains);
    const end = Date.now(), st = startOf();
    // jednostka już zapisana → zachowaj pierwotny czas; nowa → od pierwszego wpisu do teraz
    const own = num($('#smin').value);                  // ręczna poprawka ma pierwszeństwo
    const minutes = isNum(own) && own > 0 ? Math.round(own) : s.id ? (blank(s.czas_min) ? '' : s.czas_min) : (st ? Math.max(1, Math.round((end - st) / 60000)) : '');
    const p = { week: cur.week, day: cur.day, date: s0.date, knee: pains.kolano ?? '', shoulder: pains.bark ?? '',
      pain: Object.entries(pains).map(([a, b]) => a + ':' + b).join('; '), painMax: vals.length ? Math.max(...vals) : '',
      feel: +$('#feel').dataset.v || 3,
      rpeSession: $('#srpe').dataset.v === '' ? '' : +$('#srpe').dataset.v, minutes, note: $('#snote').value,
      start: s.id ? (s.start || '') : (st ? new Date(st).toISOString() : ''),
      end: s.id ? (s.koniec || '') : new Date(end).toISOString() };
    if (LIVE && !s.id && DATA && DATA.pkg) {   // logSession dopisuje wiersz „trening” w zakładce Pakiety (odhaczone = usuwa go)
      p.pkg = PKG_ON ? 1 : 0;
      p.title = (PLAN.find(r => String(r.week) === String(cur.week) && String(r.day) === String(cur.day) && r.title) || {}).title || '';
      if (PKG_ON) DATA.pkg = Object.assign({}, DATA.pkg, { left: DATA.pkg.left - 1, used: DATA.pkg.used + 1 });
      PKG_ON = true;
    }
    SESS['local|' + k] = localSess(p, 'local|' + k);
    const m = tGet(); delete m[k]; delete m['r|' + k]; tSet(m);
    // nowa jednostka: okno „Trening zrobiony” (liczone przed render, z danych w telefonie); poprawka zapisanej: tylko komunikat
    const sum = s.id ? null : doneSummary(minutes), nx = s.id ? null : nextDraft();   // prowadzony trening: „Zaplanuj następną”
    const after = off => { if (sum && !LIVE) homeGo(); render(); if (nx && !off) openNext(nx, sum, off); else if (sum) openDone(sum, off); else toast(off ? 'Brak sieci – zapiszę, gdy wróci połączenie.' : 'Zmiany zapisane.'); };
    sb.disabled = true;                                    // drugie dotknięcie nic nie robi
    if (sum && !LIVE) {                                    // klient: okno od razu, wynik wysyłki dochodzi do niego (sentSet)
      const mine = SENT = { st: 'go', at: Date.now() }, set = st => { if (SENT === mine) sentSet(st); };
      after(false); send('logSession', p).then(() => set('ok')).catch(() => set('q')); return;
    }
    sb.textContent = 'Zapisuję…';                          // trener i poprawka zapisanego treningu: przycisk czeka na wynik
    send('logSession', p).then(() => after(false)).catch(() => after(true));
  };
}
/* „Zakończ i zapisz” przy niezapisanych seriach z planu (4.12, U20 przeglądu UX): pierwsze dotknięcie pokazuje, co zostało,
 * z „Wróć do: …”, drugie („Zakończ mimo to”) zapisuje. Pominięte w całości ćwiczenia i dodatkowe wiersze się nie liczą; poprawka zapisanej jednostki bez pytania. */
function unsavedLeft(){
  return curExs().filter(ex => !(ex.skip && !ex.sets)).map(ex => {   // skrócone („do 2 z 4”) też: jego wiersze z planu to już tylko te, które zostały
    const w = [...document.querySelectorAll(`.set[data-o="${ex.order}"][data-k="p"]`)];
    return { ex, n: w.filter(r => !r.dataset.st).length, all: w.length };
  }).filter(x => x.n);
}
function endWarn(){
  const b = $('#saveSess'); if (!b || b.dataset.arm || curSess().id) return false;
  const left = unsavedLeft(); if (!left.length) return false;
  const li = left.slice(0, 5).map(x => `<li>${esc(x.ex.name)}: ${x.n} z ${x.all} ${plural(x.all, 'serii', 'serii', 'serii')}</li>`).join('') + (left.length > 5 ? `<li>i ${left.length - 5} więcej</li>` : '');
  b.insertAdjacentHTML('beforebegin', `<div class="s-warn" role="alert"><b>Nie wszystko zapisane</b><ul>${li}</ul>
    <button type="button" class="btn" id="sw-back">Wróć do: ${esc(left[0].ex.name)}</button></div>`);
  b.dataset.arm = '1'; b.textContent = 'Zakończ mimo to';
  $('#sw-back').onclick = () => { endUnarm(); unitGo(left[0].ex.order); };
  b.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
  return true;
}
function endUnarm(){
  const w = $('.s-warn'); if (w) w.remove();
  const b = $('#saveSess'); if (b && b.dataset.arm) { delete b.dataset.arm; b.textContent = 'Zakończ i zapisz ' + unitWord('trening', 'jednostkę'); }
}
/** przejście do ćwiczenia: w trybie skupienia jego krok, w liście rozwinięta karta na górze ekranu */
function unitGo(o){
  if (fxOn()) { const i = focusSteps(curExs(), CIRC).findIndex(x => x.orders.includes(o)); if (i >= 0) return fxGo(i); }
  sekOpen(o); setFold(o, false);
  const c = document.querySelector(`.card[data-card="${o}"]`); if (!c) return;
  const g = c.closest('.grp') || c;
  window.scrollTo({ top: g.getBoundingClientRect().top + window.scrollY - 8, behavior: calm() ? 'auto' : 'smooth' });
}
// pole z wpisaną wartością: dotknięcie zaznacza całość, więc pierwsza cyfra nadpisuje zamiast dopisywać
$('#main').addEventListener('focusin', e => { const i = e.target.closest('.set input'); if (i && i.value) setTimeout(() => { try { i.select(); } catch (er) {} }, 0); });
// start zegara przy pierwszym wpisie w serii lub uwagach
$('#main').addEventListener('input', e => { if (e.target.closest('.set') || e.target.id === 'snote') markStart(); });
$('#main').addEventListener('change', e => { if (e.target.closest('.set')) markStart(); });

/* ---------- film: wgrywanie w kawałkach do Google Drive ---------- */
function readB64(blob){
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
}
/* ---------- kolejka filmów: plik zostaje w telefonie (IndexedDB), wysyłka kawałkami, wznawiana po przerwie ----------
 * Przerwa (aplikacja w tle, wygaszony ekran, brak sieci, zamknięta aplikacja) nie kasuje postępu: przy powrocie do
 * aplikacji, odzyskaniu sieci albo następnym otwarciu wysyłka rusza od miejsca, w którym stanęła. Postęp sesji trzymamy
 * w localStorage (vqp_…), żeby nie zapisywać filmu ponownie po każdym kawałku.
 */
const VQ_CHUNK = 8 * 1024 * 1024;                              // wielokrotność 256 KB (wymóg Google)
const VQ_MEM = {}, VQ_LIVE = {};                               // VQ_MEM: gdy IndexedDB niedostępne; VQ_LIVE: sesje znane w tym uruchomieniu
let VQ_DB = null, VQ_BUSY = false, VQ_WAKE = null, VQ_NOW = null, VQ_IDS = [];
function vqDb(){
  if (!VQ_DB) VQ_DB = new Promise((res, rej) => {
    try { const r = indexedDB.open('trening-filmy', 1); r.onupgradeneeded = () => r.result.createObjectStore('q', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }
    catch (e) { rej(e); }
  });
  return VQ_DB;
}
async function vqTx(mode, fn){
  const db = await vqDb();
  return new Promise((res, rej) => { const t = db.transaction('q', mode), q = fn(t.objectStore('q')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); });
}
async function vqAll(){
  let saved = []; try { saved = await vqTx('readonly', s => s.getAll()) || []; } catch (e) {}
  const by = {}; saved.concat(Object.values(VQ_MEM)).forEach(r => { if (r.key === KEY) by[r.id] = r; });
  return Object.values(by).sort((a, b) => a.created - b.created);
}
async function vqPut(r){ VQ_MEM[r.id] = r; try { await vqTx('readwrite', s => s.put(r)); delete VQ_MEM[r.id]; } catch (e) {} }
async function vqDel(id){ delete VQ_MEM[id]; delete VQ_LIVE[id]; try { localStorage.removeItem('vqp_' + id); } catch (e) {} try { await vqTx('readwrite', s => s.delete(id)); } catch (e) {} }
const vqP = id => { try { return JSON.parse(localStorage.getItem('vqp_' + id) || '{}'); } catch (e) { return {}; } };
const vqPSet = (id, p) => { try { localStorage.setItem('vqp_' + id, JSON.stringify(p)); } catch (e) {} };
const vqId = (v) => [KEY, v.week, v.day, v.order, v.set].join('|');
/** film do kolejki i od razu w drogę; arkusz kamery można zamknąć */
async function queueVideo(ex, s0, file, row){
  const set = setKey(row.dataset.s), v = { week: cur.week, day: cur.day, order: ex.order, set, name: ex.name, date: s0.date, ...(ex.swap ? { swap: swapText(ex.swap) } : {}) };
  const r = { id: vqId(v), key: KEY, file, size: file.size, v, created: Date.now(),
    meta: { date: s0.date, day: cur.day, name: ex.name, set, fileName: file.name, mimeType: file.type || 'video/mp4', size: file.size } };
  const bad = filmOk({ size: file.size, mimeType: file.type, fileName: file.name }); if (bad) { toast(bad); return; }   // 1 GB, tylko wideo (jak serwer)
  await vqDel(r.id); await vqPut(r);
  closeSheet(); vqMarks();
  toast(navigator.onLine === false ? 'Brak sieci: film poczeka w telefonie i wyśle się sam po odzyskaniu zasięgu.'
    : 'Film w kolejce (seria ' + setLabel(set, row.dataset.k) + '). Możesz trenować dalej.');
  vqRun();
}
/** film skoku CMJ → kolejka (ta sama wysyłka co filmy serii) → Dysk „<Imię>/Dyspozycja/<data>/”, link w Dyspozycja.film_link */
async function queueCmjVideo(file, date, n){
  if (!file) return;
  const bad = filmOk({ size: file.size, mimeType: file.type, fileName: file.name }); if (bad) { toast(bad); return; }
  const v = { kind: 'cmj', date, set: n, name: 'CMJ skok ' + n };
  const r = { id: [KEY, 'cmj', date, n].join('|'), key: KEY, file, size: file.size, v, created: Date.now(),
    meta: { kind: 'cmj', date, day: 'Dyspozycja', name: 'CMJ', set: n, fileName: file.name, mimeType: file.type || 'video/mp4', size: file.size } };
  await vqDel(r.id); await vqPut(r);
  toast(navigator.onLine === false ? 'Film skoku poczeka w telefonie i wyśle się po odzyskaniu sieci.' : 'Film skoku wysyła się do trenera.');
  vqRun();
}
/** stan w pasku i oznaczenie kamer przy seriach z filmem w kolejce */
async function vqMarks(){
  const all = await vqAll(); VQ_IDS = all.map(r => r.id);
  document.querySelectorAll('.set').forEach(row => {
    const c = row.querySelector('.cam'), ex = PLAN.find(x => x.week === cur.week && x.day === cur.day && x.order === +row.dataset.o);
    if (c && ex) c.classList.toggle('pend', VQ_IDS.indexOf(vqId({ week: cur.week, day: cur.day, order: ex.order, set: setKey(row.dataset.s) })) >= 0);
  });
  const bad = all.filter(r => vqP(r.id).failed).length, wait = all.length - bad;
  if (VQ_NOW) setSync('film ' + Math.round(100 * VQ_NOW.f) + '%' + (wait > 1 ? ' · w kolejce ' + wait : ''));
  else if (wait) setSync('filmy w kolejce: ' + wait + (navigator.onLine === false ? ' (brak sieci)' : ''));
  else if (bad) setSync('film niewysłany – otwórz kamerę przy serii');
  else if (/^film/.test(SYNC_ST)) setSync(qGet().length ? 'queue' : offNet() ? 'net' : 'ok');   // ostatni film wysłany: koniec napisu „film 100%”
}
async function vqWake(on){
  try {
    if (on && !VQ_WAKE && navigator.wakeLock) VQ_WAKE = await navigator.wakeLock.request('screen');
    if (!on && VQ_WAKE) { VQ_WAKE.release(); VQ_WAKE = null; }
  } catch (e) { VQ_WAKE = null; }
}
const vqNet = e => /Failed to fetch|NetworkError|Load failed|sieć|HTTP 5|timeout/i.test(String(e && e.message));
async function vqRun(){
  if (VQ_BUSY || navigator.onLine === false || !KEY) return;
  VQ_BUSY = true;
  try {
    for (;;) {
      const r = (await vqAll()).find(x => !vqP(x.id).failed);
      if (!r || navigator.onLine === false) break;
      vqWake(true);                                             // ekran nie gaśnie, dopóki film się wysyła
      try { await vqOne(r); }
      catch (e) {
        if (vqNet(e)) break;                                    // sieć: spróbujemy przy powrocie do aplikacji / sieci
        const p = vqP(r.id); p.tries = (p.tries || 0) + 1;
        if (/wygasła|expired/i.test(e.message)) { p.url = null; p.uploadId = null; p.next = 0; }
        if (/limit to 1 GB|To nie jest film|Pusty plik/.test(e.message)) p.tries = 3;   // serwer odrzucił plik (filmOk_): bez ponawiania
        if (p.tries >= 3) { p.failed = e.message; reportErr('film', r.v.name + ' S' + r.v.set + ', ' + Math.round(r.size / 1048576) + ' MB: ' + e.message); }
        vqPSet(r.id, p); delete VQ_LIVE[r.id];
        if (!p.failed) break;
      }
    }
  } finally { VQ_BUSY = false; VQ_NOW = null; vqWake(false); vqMarks(); }
}
function vqXhr(url, blob, range, onProg){
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('PUT', url);
    if (range) x.setRequestHeader('Content-Range', range);
    x.upload.onprogress = e => { if (e.lengthComputable) onProg(e.loaded / e.total); };
    x.onload = () => {
      if (x.status === 308) return res({ done: false });
      if (x.status === 200 || x.status === 201) {
        try { const f = JSON.parse(x.responseText); res({ done: true, link: f.webViewLink || ('https://drive.google.com/file/d/' + f.id + '/view') }); }
        catch (e) { rej(new Error('odpowiedź Drive nieczytelna')); }
      } else rej(new Error(x.status >= 500 ? 'HTTP ' + x.status : 'Drive ' + x.status));
    };
    x.onerror = () => rej(new Error('Failed to fetch'));
    x.send(blob);
  });
}
/** jeden film: sesja → kawałki → link przy serii */
async function vqOne(r){
  const p = vqP(r.id), save = () => vqPSet(r.id, p);
  const show = f => { VQ_NOW = { id: r.id, f }; vqMarks(); };
  if (p.link) return vqDone(r, p.link);
  if (!p.url && !p.uploadId) {
    const init = await call('startUpload', Object.assign({ origin: location.origin }, r.meta));
    Object.assign(p, init.url ? { url: init.url, mode: 'direct' } : { uploadId: init.uploadId, chunk: init.chunk, mode: 'relay' }, { next: 0 });
    save(); VQ_LIVE[r.id] = 1;
  }
  if (p.url && !VQ_LIVE[r.id] && p.next > 0) {                 // wznowienie: zapytaj Google, ile naprawdę doszło
    const st = await call('uploadStatus', p.url, r.size);
    if (st.done) { p.link = st.link; save(); return vqDone(r, st.link); }
    if (st.expired) { p.url = null; p.next = 0; save(); return vqOne(r); }
    p.next = st.next; save();
  }
  VQ_LIVE[r.id] = 1;
  if (p.mode === 'direct') {
    while (p.next < r.size) {
      const end = Math.min(p.next + VQ_CHUNK, r.size), from = p.next;
      let res;
      try { res = await vqXhr(p.url, r.file.slice(from, end), 'bytes ' + from + '-' + (end - 1) + '/' + r.size, f => show((from + f * (end - from)) / r.size)); }
      catch (e) {
        if (from > 0 || navigator.onLine === false || !vqNet(e)) throw e;
        // pierwszy kawałek odrzucony mimo sieci: przeglądarka nie puszcza wysyłki kawałkami → cały plik naraz, a potem przez serwer
        try { res = await vqXhr(p.url, r.file, '', f => show(f)); }
        catch (e2) { Object.assign(p, { url: null, mode: 'relay', next: 0 }); const init = await call('startUpload', r.meta); p.uploadId = init.uploadId; p.chunk = init.chunk; save(); return vqOne(r); }
      }
      if (res.done) { p.link = res.link; save(); return vqDone(r, res.link); }
      p.next = end; save();
    }
  }
  while (p.next < r.size) {                                     // przez serwer (gdy Google nie przyjmuje wysyłki z przeglądarki)
    const end = Math.min(p.next + p.chunk, r.size);
    const out = await call('uploadChunk', p.uploadId, await readB64(r.file.slice(p.next, end)), p.next, r.size);
    p.next = end; save(); show(end / r.size);
    if (out.done) { p.link = out.link; save(); return vqDone(r, out.link); }
  }
  throw new Error('wysyłka nie zakończyła się linkiem');
}
async function vqDone(r, link){
  if (r.v.kind === 'cmj') { await call('logReadyVideo', { link, date: r.v.date, n: r.v.set }); await vqDel(r.id); toast('Film skoku ' + r.v.set + ' wysłany.'); return; }
  await call('logVideo', Object.assign({ link }, r.v));
  const suffix = ['', r.v.week, r.v.day, r.v.order, r.v.set].join('|');
  for (const k in LOGS) if (k.endsWith(suffix)) LOGS[k].film_link = link;
  await vqDel(r.id);
  toast('Film wysłany: ' + r.v.name + ', seria ' + r.v.set + '.');
  document.querySelectorAll('.set').forEach(row => { const ex = PLAN.find(x => x.week === cur.week && x.day === cur.day && x.order === +row.dataset.o); if (ex) camMark(row, ex); });
}
window.addEventListener('online', vqRun);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') vqRun(); });
const camMark = (row, ex) => { const l = getLog(ex, setKey(row.dataset.s)) || {}, c = row.querySelector('.cam'); if (c) c.classList.toggle('has', !!l.film_link || !blank(l.vbt_ms) || !!l.sciezka); };
/* śledzenie talerza (track, videoSource, fixDuration) jest w vbt.js: wspólne z panelem trenera */
const f2 = v => fmtKg(Math.round(v * 100) / 100);
/** grp R / P: pod torem fazy boju (TL.liftPhases, 25.12) */
function vbtResult(res, grp){
  if (!res.reps.length) return '<p class="hint">Nie wykryłem powtórzenia (ruch w górę ≥ 15 cm). Sprawdź, czy talerz był widoczny przez cały film i czy dotknąłeś jego środka.</p>';
  const M = (l, v, u) => `<div class="metric"><span>${l}</span><b>${v}</b>${u ? `<small>${u}</small>` : ''}</div>`;
  const m = res.kind === 'oly' ? M('v max', f2(res.vmax), 'm/s') + M('Uniesienie', res.h, 'cm') + M('Powt.', res.reps.length)
    : M('MCV najlepsze', f2(res.mcv), 'm/s') + M('Spadek', Math.round(res.loss), '%') + M('Powt.', res.reps.length);
  return `<div class="metrics">${m}</div>${pathSVG(vbtOut(res).path)}
    <table class="reps"><thead><tr><th>Powt.</th><th>MCV m/s</th><th>v peak m/s</th><th>Zakres cm</th></tr></thead><tbody>` +
    res.reps.map(r => `<tr><td>${r.n}</td><td>${f2(r.mcv)}</td><td>${f2(r.peak)}</td><td>${Math.round(r.dy * 100)}</td></tr>`).join('') + '</tbody></table>' +
    TL.liftHTML(res, TL.liftPhases(res, grp));
}
/** tryb „Film + ścieżka + VBT”: start powtórzenia suwakiem, środek i krawędź talerza, analiza w telefonie */
function vbtStage(file, ex, row, s0){
  const stage = $('#cam-stage'), url = URL.createObjectURL(file), abort = { stop: false, busy: false, done: false };
  let pl = null, ds = 1, res = null, trace = null, pt = null, tk = /sztang|barbell|gryf/i.test(ex.name) || isOly(ex) ? 'plate' : 'pt', first = TL.pointFirst(ex.name);
  SHEET_ON_CLOSE = () => { abort.stop = true; URL.revokeObjectURL(url); };
  stage.innerHTML = `<div class="seg" role="group" aria-label="Co śledzić na filmie"><button type="button" data-tk="plate">Talerz</button><button type="button" data-tk="pt">Inny punkt</button></div>
    <div class="vbox"><canvas id="vc" width="360" height="200" role="img" aria-label="Klatka filmu: dotknij talerza"></canvas></div>
    <p class="hint" id="vhint" aria-live="polite">Wczytuję film…</p>
    <label class="fl">Klatka przed startem<input type="range" class="scrub" id="vs" min="0" max="1000" value="0"></label>
    <div class="fl" id="vfirst" hidden><span>Na filmie najpierw</span><div class="seg" role="group" aria-label="Pierwszy ruch na filmie"><button type="button" data-pf="con">Podnoszę / ciągnę</button><button type="button" data-pf="ecc">Opuszczam</button></div></div>
    <div class="bar" id="vpg"><i></i></div><div id="vres"></div>
    <div class="uact"><button type="button" class="btn" id="vreset">Od nowa</button><button type="button" class="btn go" id="vgo" disabled>Analizuj</button></div>`;
  const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = url;
  const cv = $('#vc'), cx = cv.getContext('2d'), hint = $('#vhint'), css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const paint = () => {
    cx.drawImage(video, 0, 0, cv.width, cv.height);
    if (tk === 'pt') { if (pt && !abort.busy) pointDraw(cx, pt, ds, css('--accent')); }
    else if (pl && !pl.a) { cx.fillStyle = css('--accent'); cx.beginPath(); cx.arc(pl.x * ds, pl.y * ds, 4, 0, 7); cx.fill(); }
    else if (pl && !abort.busy) plateDraw(cx, pl, ds, css('--accent'));
    if (trace && !abort.busy) { cx.strokeStyle = css('--accent'); cx.lineWidth = 2.5; cx.beginPath(); trace.forEach((q, i) => i ? cx.lineTo(q[0] * ds, q[1] * ds) : cx.moveTo(q[0] * ds, q[1] * ds)); cx.stroke(); }
  };
  video.addEventListener('loadedmetadata', async () => {
    ds = 360 / video.videoWidth; cv.width = 360; cv.height = Math.round(video.videoHeight * ds);
    await fixDuration(video);
    video.currentTime = Math.min(0.05, (video.duration || 1) / 2);
  });
  const tip = () => { hint.textContent = tk === 'pt' ? (pt ? 'Śledzę ten kwadrat. Przeciągnij, jeśli nie trafił w uchwyt. Dotknij „Analizuj”.' : 'Przesuń suwak przed start, potem dotknij tego, co się rusza razem z ciężarem: uchwytu, hantli albo dłoni.')
    : pl ? hint.textContent : 'Przesuń suwak przed start (nie musi być dokładnie), potem dotknij talerza.'; };
  const setTk = m => { tk = m; res = null; trace = null; abort.done = false; $('#vres').innerHTML = '';
    document.querySelectorAll('#cam-stage [data-tk]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tk === m));
    $('#vfirst').hidden = m !== 'pt'; $('#vgo').disabled = m === 'pt' ? !pt : !(pl && pl.a); if (video.videoWidth) paint(); tip(); };
  const setFirst = f => { first = f; document.querySelectorAll('#cam-stage [data-pf]').forEach(b => b.setAttribute('aria-pressed', b.dataset.pf === f)); };
  document.querySelectorAll('#cam-stage [data-tk]').forEach(b => b.onclick = () => { if (!abort.busy) setTk(b.dataset.tk); });
  document.querySelectorAll('#cam-stage [data-pf]').forEach(b => b.onclick = () => setFirst(b.dataset.pf));
  setFirst(first);
  video.addEventListener('seeked', () => { if (!abort.busy) { paint(); if (tk === 'pt' ? !pt : !pl) tip(); } });
  video.addEventListener('error', () => { hint.textContent = 'Ta przeglądarka nie odtworzy tego pliku. Nagraj film w formacie MP4 (H.264).'; });
  $('#vs').addEventListener('input', e => { if (isFinite(video.duration) && !abort.busy) video.currentTime = video.duration * e.target.value / 1000; });
  pointBind(cv, { video, ds: () => ds, busy: () => abort.busy, on: () => tk === 'pt', set: p => { pt = p; trace = null; abort.done = false; $('#vgo').disabled = false; paint(); tip(); } });
  plateBind(cv, { video, ds: () => ds, busy: () => abort.busy || tk === 'pt', get: () => pl && (pl.a ? pl : { cx: pl.x, cy: pl.y }),
    set: (e, how) => {
      trace = null; abort.done = false;
      pl = how === 'none' ? { x: e.cx, y: e.cy } : e; $('#vgo').disabled = !pl.a;
      hint.textContent = how === 'none' ? 'Nie widzę brzegu talerza. Dotknij jego krawędzi albo dotknij talerza w innym miejscu.'
        : plateTxt(pl) + (how === 'find' ? ' Nie pasuje? Przeciągnij „+” albo brzeg.' : '') + ' Dotknij „Analizuj”.';
      paint();
    } });
  $('#vreset').onclick = () => { if (abort.busy) return; abort.done = false; pl = null; pt = null; res = null; trace = null; $('#vgo').disabled = true; $('#vres').innerHTML = ''; paint(); tip(); };
  setTk(tk);
  $('#vgo').onclick = async () => {
    $('#vgo').classList.add('go');
    if (tk === 'pt') return pointGo();
    abort.busy = true; $('#vgo').disabled = true;
    const pg = $('#vpg'); pg.style.display = 'block'; hint.textContent = 'Śledzę talerz…';
    trace = null;
    try {
      const raw = await track(videoSource(video), { x: pl.cx, y: pl.cy }, pl.b, (p, x, y) => {
        pg.querySelector('i').style.width = Math.round(p * 100) + '%';
        paint(); cx.fillStyle = css('--light-amber'); cx.beginPath(); cx.arc(x * ds, y * ds, 4, 0, 7); cx.fill();
      }, abort, TL.plateView(pl));
      if (abort.stop) return;
      const pts = TL.trackTrim(raw);
      res = analyse(pts, groupOf(ex.group, ex.name));
      hint.textContent = trackEndTxt(pts);
      abort.busy = false; trace = pts.raw; paint();
      $('#vres').innerHTML = vbtResult(res, groupOf(ex.group, ex.name)) + (res.reps.length ? '<button type="button" class="btn p" id="vsave">Zapisz przy serii</button>' : '');
      const sv = $('#vsave');
      if (sv) sv.onclick = () => {
        const o = vbtOut(res), p = Object.assign(payloadOf(row, ex, s0), { vbt: o.vbt, vbtPeak: o.vbtPeak, height: o.height, path: JSON.stringify(o.path) });
        putLocal(ex, p); camMark(row, ex);
        send('logSet', p).catch(() => {});
        queueVideo(ex, s0, file, row);
      };
    } catch (err) { hint.textContent = 'Analiza przerwana: ' + err.message; }
    pg.style.display = 'none'; abort.busy = false; abort.done = true; $('#vgo').disabled = false;
  };
  /** dowolny punkt (17.12.2026, szkic): bez skali, cała seria do 60 s; wynik = powtórzenia, czasy faz wobec tempa z planu, spadek prędkości */
  const pointGo = async () => {
    abort.busy = true; $('#vgo').disabled = true; trace = null;
    const pg = $('#vpg'); pg.style.display = 'block'; hint.textContent = 'Śledzę punkt…';
    try {
      const raw = await track(videoSource(video, 60), { x: pt.x, y: pt.y }, pt.r, (p, x, y) => {
        pg.querySelector('i').style.width = Math.round(p * 100) + '%';
        paint(); cx.fillStyle = css('--light-amber'); cx.beginPath(); cx.arc(x * ds, y * ds, 4, 0, 7); cx.fill();
      }, abort, { rel: true });
      if (abort.stop) return;
      res = TL.pointReps(raw, { first });
      abort.busy = false; trace = raw.raw; paint();
      hint.textContent = raw.end === 'lost' ? 'Punkt zgubiony po ' + fmtKg(Math.round(raw[raw.length - 1].t * 10) / 10) + ' s: wynik do tej chwili. Wybierz coś wyraźniejszego (np. ciemny uchwyt na jasnym tle).' : 'Gotowe.';
      $('#vres').innerHTML = pointResult(res, exTempo(ex)) + (res && res.reps.length ? '<button type="button" class="btn p" id="vsave">Zapisz film przy serii</button>' : '');
      const sv = $('#vsave');
      if (sv) sv.onclick = () => { queueVideo(ex, s0, file, row); camMark(row, ex); };
      $('#vgo').classList.toggle('go', !sv);                                     // jeden główny przycisk na ekranie
    } catch (err) { hint.textContent = 'Analiza przerwana: ' + err.message; }
    pg.style.display = 'none'; abort.busy = false; abort.done = true; $('#vgo').disabled = false;
  };
}
/** wynik dowolnego punktu: powtórzenia, spadek prędkości, czasy faz w kolejności tempa (opuszczanie · pauza · podnoszenie · pauza) */
function pointResult(res, tempo){
  if (!res || !res.reps.length) return '<p class="hint">Nie wykryłem powtórzeń. Punkt musi przejść cały ruch tam i z powrotem, a telefon stać nieruchomo.</p>';
  const tp = TL.tempoParts(tempo), slack = TL.RAP.slack, n1 = v => v == null ? '–' : fmtKg(v);
  const pz = r => res.first === 'con' ? [r.rest, r.hold] : [r.hold, r.rest];      // [pauza po opuszczeniu, pauza po podnoszeniu]
  const avg = k => Math.round(res.reps.reduce((a, r) => a + r[k], 0) / res.reps.length * 10) / 10;
  const M = (l, v, u) => `<div class="metric"><span>${l}</span><b>${v}</b>${u ? `<small>${u}</small>` : ''}</div>`;
  const fast = r => tp && tp.ecc >= 2 && r.ecc < tp.ecc - slack;
  return `<div class="metrics">${M('Powt.', res.reps.length)}${M('Spadek', res.loss, '% prędkości')}${M('Opuszczanie', n1(avg('ecc')), 's śr.')}</div>
    ${tp ? `<p class="hint">Plan ${esc(tempoTxt(tempo))}: opuszczanie ${tp.ecc} s, podnoszenie ${tempo[2] === 'X' ? 'wybuchowo' : tp.con + ' s'}. Czasy z filmu ±0,2 s.</p>` : '<p class="hint">Plan bez tempa. Czasy z filmu ±0,2 s.</p>'}
    <table class="reps"><thead><tr><th>Powt.</th><th>Opusz&shy;czanie s</th><th>Pauza</th><th>Podno&shy;szenie s</th><th>Pauza</th><th>Prędkość</th></tr></thead><tbody>` +
    res.reps.map(r => { const [p1, p2] = pz(r); return `<tr${fast(r) ? ' class="pfast"' : ''}><td>${r.n}</td><td>${n1(r.ecc)}${fast(r) ? ' ↓' : ''}</td><td>${n1(p1)}</td><td>${n1(r.con)}</td><td>${n1(p2)}</td><td>${r.v}%</td></tr>`; }).join('') +
    '</tbody></table><p class="hint">Bez skali: prędkość w % najszybszego powtórzenia, bez m/s i cm.</p>';
}
/**
 * duży film (3.12.2026, lib filmBig, próg 300 MB): zanim film pójdzie do kolejki, karta z rozmiarem, długością i „Jak przyciąć film”;
 * „Wyślij taki” = go(), „Wybierz inny film” = etykieta pola pliku `pick`. Ponad 1 GB bez „Wyślij”. Mały film = go() od razu.
 * hide = przyciski nagrania / wyboru schowane na czas karty (jeden główny przycisk na ekranie).
 */
function bigFilm(file, box, pick, hide, go){
  const k = filmBig(file && file.size), over = k === 'over';
  hide.forEach(el => { if (el) el.hidden = !!k; });
  if (!k || !box) { if (box) box.innerHTML = ''; go(); return; }
  const mb = filmSize(file.size);
  box.innerHTML = `<div class="bigf${over ? ' over' : ''}" role="${over ? 'alert' : 'status'}"><b class="bt">${over ? 'Za duży film' : 'Duży film'}: ${mb}<span class="bfd"></span></b>
    <p>${over ? 'Limit to 1 GB. Przytnij film do samej serii albo nagraj w 1080p i wybierz go jeszcze raz.'
      : 'Wysyłka potrwa dłużej, a bez Wi‑Fi zużyje ok. ' + mb + ' internetu w telefonie. Trenerowi wystarczy samo powtórzenie: przycięty film będzie kilka razy mniejszy.'}</p>
    <details class="bfh"${over ? ' open' : ''}><summary>Jak przyciąć film</summary><ol>
      <li><b>iPhone:</b> Zdjęcia → ten film → Edytuj → przeciągnij żółte krawędzie do samego powtórzenia → Gotowe → „Zapisz jako nowy film”.</li>
      <li><b>Android:</b> Galeria → film → Edytuj (ołówek) → Przytnij → Zapisz kopię.</li>
      <li>Następnym razem: ustawienia aparatu → nagrywanie 1080p, 30 kl./s zamiast 4K. Trenerowi to wystarczy.</li></ol></details>
    <div class="uact">${over ? '' : '<button type="button" class="btn p" id="bf-go">Wyślij taki</button>'}<label class="btn${over ? ' p' : ''}" for="${pick}">Wybierz inny film</label></div></div>`;
  const url = URL.createObjectURL(file), v = document.createElement('video');   // długość z nagłówka pliku, bez odtwarzania
  v.preload = 'metadata'; v.muted = true;
  v.onloadedmetadata = () => { const t = filmTime(v.duration), el = box.querySelector('.bfd'); if (el && t) el.textContent = ' · ' + t; URL.revokeObjectURL(url); };
  v.onerror = () => URL.revokeObjectURL(url);
  v.src = url;
  const b = box.querySelector('#bf-go');
  if (b) b.onclick = () => { box.innerHTML = ''; hide.forEach(el => { if (el) el.hidden = false; }); go(); };
}
/** okno kamery serii: film na Drive, (PRO) analiza ścieżki i VBT z filmu, prędkość wpisana z urządzenia, np. Enode */
function openCam(ex, row, s0){
  const set = setKey(row.dataset.s), l = getLog(ex, set) || {};
  let mode = 'film', saved = '';
  if (!SIMPLE && (l.sciezka || !blank(l.vbt_peak))) {
    let pts = []; try { pts = JSON.parse(l.sciezka || '[]'); } catch (e) {}
    saved = `<div class="saved"><p>Zapisana analiza: ${isOly(ex) ? 'v max' : 'MCV'} <b>${fmtKg(l.vbt_ms)} m/s</b>${blank(l.wysokosc_cm) ? '' : ` · <b>${fmtKg(l.wysokosc_cm)} cm</b>`}</p>${pathSVG(pts)}</div>`;
  }
  openSheet(`<h2 id="sheet-t">Film · seria ${esc(setLabel(set, row.dataset.k))}</h2><p class="sub">${esc(ex.name)}</p>
    ${l.film_link ? `<a class="btn" href="${esc(l.film_link)}" target="_blank" rel="noopener">Otwórz zapisany film</a>` : ''}
    ${saved}
    <div id="cam-q"></div>
    ${SIMPLE ? '' : `<div class="seg" role="group" aria-label="Co zrobić z filmem"><button type="button" data-m="film">Tylko film</button><button type="button" data-m="vbt">Film + ścieżka + VBT</button></div>
    <p class="sub" id="cam-tip" hidden>Nagraj z boku, cały talerz w kadrze, telefon nieruchomo na wysokości bioder. Lekki skos jest w porządku: prędkość i wysokość liczą się z ruchu w pionie. Analiza działa w telefonie, także bez sieci.</p>`}
    <label class="btn p">${l.film_link ? 'Nagraj nowy film' : 'Nagraj film'}<input type="file" accept="video/*" capture="environment" hidden id="cam-rec"></label>
    <label class="btn">Wybierz film z telefonu<input type="file" accept="video/*" hidden id="cam-file"></label>
    <div id="cam-big"></div>
    <div id="cam-stage"></div>
    <div class="bar" id="cam-bar"><i></i></div>
    <p class="hint" id="cam-msg" hidden></p>
    ${SIMPLE ? '' : `<label class="fl">Prędkość z urządzenia (m/s)<input id="cam-vbt" inputmode="decimal" value="${esc(fmtKg(blank(l.vbt_ms) ? '' : l.vbt_ms))}" placeholder="np. 0,85"></label>
    <button type="button" class="btn" id="cam-vsave">Zapisz prędkość</button>`}
    <button type="button" class="btn" data-close>Zamknij</button>`);
  vqAll().then(all => {
    const r = all.find(x => x.id === vqId({ week: cur.week, day: cur.day, order: ex.order, set })), box = $('#cam-q'); if (!r || !box) return;
    const p = vqP(r.id), now = VQ_NOW && VQ_NOW.id === r.id ? Math.round(100 * VQ_NOW.f) + '%' : '';
    box.innerHTML = `<div class="vq" role="status">${p.failed ? 'Film nie został wysłany: ' + esc(p.failed) : now ? 'Film się wysyła: ' + now : 'Film czeka w kolejce' + (navigator.onLine === false ? ' (brak sieci)' : '')} · ${Math.round(r.size / 1048576)} MB<br>` +
      (p.failed ? '<button type="button" class="btn sm" id="vq-retry">Spróbuj ponownie</button>' : '') + '<button type="button" class="btn sm" id="vq-del">Usuń z kolejki</button></div>';
    const rt = $('#vq-retry'); if (rt) rt.onclick = () => { vqPSet(r.id, {}); closeSheet(); vqRun(); toast('Wysyłam film ponownie.'); };
    $('#vq-del').onclick = async () => { if (VQ_NOW && VQ_NOW.id === r.id) { toast('Film właśnie się wysyła – poczekaj albo spróbuj za chwilę.'); return; } await vqDel(r.id); closeSheet(); vqMarks(); toast('Usunięto film z kolejki.'); };
  });
  const setMode = m => { mode = m; document.querySelectorAll('#sheet [data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m)); const t = $('#cam-tip'); if (t) t.hidden = m !== 'vbt'; };
  document.querySelectorAll('#sheet [data-m]').forEach(b => b.onclick = () => setMode(b.dataset.m));
  setMode(mode);
  $('#cam-file').onchange = $('#cam-rec').onchange = e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;   // pusta wartość: ten sam plik wybrany drugi raz też da „change”
    bigFilm(file, $('#cam-big'), 'cam-file', [$('#cam-rec').parentElement, $('#cam-file').parentElement], () => {
      markStart();
      if (mode === 'vbt') vbtStage(file, ex, row, s0); else queueVideo(ex, s0, file, row);
    });
  };
  const vs = $('#cam-vsave');
  if (vs) vs.onclick = () => {
    const v = num($('#cam-vbt').value), p = Object.assign(payloadOf(row, ex, s0), { vbt: isNum(v) ? v : '' });
    putLocal(ex, p); camMark(row, ex);
    send('logSet', p).catch(() => {});
    closeSheet(); toast(isNum(v) ? 'Zapisano prędkość ' + fmtKg(v) + ' m/s.' : 'Usunięto prędkość.');
  };
}

/* ---------- animacja otwarcia „Siła z Ruchu” ----------
   Zasłona #intro jest w HTML na samej górze; mały skrypt pod nią zostawia ją tylko przy wejściu po co najmniej 30 minutach bez aplikacji (i bez ograniczenia ruchu).
   Tu sam ruch: pomarańczowa linia = tor sztangi w rwaniu w tempie boju (lib introTempo), jasna linia = taniec na wysokości talerza (lib introDance),
   napis litera po literze, chwila na przeczytanie, zgaszenie (czasy: lib INTRO, introTimes). Dotknięcie albo klawisz pomija.
   Dane ładują się w tym czasie pod zasłoną (load nie czeka na animację). Każdy błąd = zasłona znika od razu. */
let introEnd = null;                                   // kończy od razu trwającą animację (null = nic nie gra)
function introRun(){
  const S = $('#intro'); if (!S) return;
  const I = TL.INTRO, tc = $('#intro-tc');
  let over = false, raf = 0, guard = 0;
  const end = () => {
    if (over) return; over = true; introEnd = null;
    cancelAnimationFrame(raf); clearTimeout(guard); removeEventListener('keydown', skip, true);
    S.remove(); if (tc) tc.remove();
  };
  introEnd = end;
  function skip(){                                     // szybkie zgaszenie zamiast czekania do końca
    if (over || S.dataset.skip) return; S.dataset.skip = '1';
    try { S.animate([{ opacity: getComputedStyle(S).opacity }, { opacity: 0 }], { duration: I.SKIP, fill: 'forwards' }).onfinish = end; } catch (e) {}
    setTimeout(end, I.SKIP + 60);
  }
  try {
    const bar = $('#in-bar'), dance = $('#in-dance'), ring = $('#in-ring'), hub = $('#in-hub'), dot = $('#in-dot');
    const letters = [...S.querySelectorAll('.in-wm span')], tm = TL.introTimes(letters.length);
    const LB = bar.getTotalLength(), LD = dance.getTotalLength(), N = 240, dy = [];
    for (let i = 0; i <= N; i++) dy.push(dance.getPointAtLength(LD * i / N).y);        // wysokość linii tańca co 1/N jej długości
    const danceAt = TL.introDance(dy, bar.getPointAtLength(LB * I.TEMPO[3][1]).y);
    const frame = k => {                               // k = ułamek czasu ruchu sztangi (lib przycina do 0…1)
      const sb = TL.introTempo(k), p = bar.getPointAtLength(LB * sb), sd = danceAt(sb, p.y), d = dance.getPointAtLength(LD * sd);
      bar.style.strokeDashoffset = 1 - sb; dance.style.strokeDashoffset = 1 - sd;
      [ring, hub].forEach(c => { c.setAttribute('cx', p.x); c.setAttribute('cy', p.y); });
      dot.setAttribute('cx', d.x); dot.setAttribute('cy', d.y);
    };
    // pomijanie przy puszczeniu palca, nie przy dotknięciu: zasłona jeszcze stoi, więc to samo dotknięcie nie trafi w przycisk pod spodem
    S.addEventListener('pointerup', skip); S.addEventListener('click', skip); addEventListener('keydown', skip, true);
    guard = setTimeout(end, tm.end + 4000);            // gdyby przeglądarka nie zgłosiła klatki albo końca zgaszenia
    // zegar rusza z pierwszą klatką po narysowaniu aplikacji pod spodem; napis, podpis i zgaszenie to animacje przeglądarki z opóźnieniem od tej chwili
    raf = requestAnimationFrame(t0 => {
      try {
        S.style.animation = 'none';                    // ruch ruszył: bezpiecznik z CSS niepotrzebny, pilnuje guard
        letters.forEach((el, i) => el.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }],
          { duration: I.LETTER_IN, delay: tm.text + i * I.LETTER, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }));
        S.querySelector('.in-tag').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280, delay: tm.grab + 150, fill: 'forwards' });
        dot.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, delay: tm.grab, fill: 'forwards' });   // kropka tańca gaśnie w talerzu
        S.animate([{ opacity: 1 }, { opacity: 0 }], { duration: I.OUT, delay: tm.fade, fill: 'forwards' }).onfinish = end;
        const step = t => { const k = (t - t0 - I.PRE) / I.T; frame(k); if (k < 1 && !over) raf = requestAnimationFrame(step); };
        step(t0);
      } catch (e) { end(); }
    });
  } catch (e) { end(); }
}

/* Znacznik „ostatnio na ekranie” (pamięć telefonu „intro”) i powrót do otwartej aplikacji.
   introMark odświeża znacznik przy starcie, co minutę, gdy aplikacja jest na ekranie (na wypadek, gdyby telefon zamknął stronę bez ostrzeżenia), i w chwili schowania.
   Schowana aplikacja znacznika nie odświeża. Gdy wraca na ekran po przerwie ≥ INTRO_GAP bez przeładowania strony, animacja idzie jeszcze raz (introVis);
   o powrocie decyduje chwila schowania zapamiętana w tej karcie, nie zegar co minutę, więc animacja nigdy nie wyskoczy z opóźnieniem w trakcie pracy.
   Schowanie aplikacji w trakcie animacji kończy ją od razu: po powrocie jest aplikacja, a nie resztka zasłony. */
let introHid = 0;                                      // kiedy aplikacja zeszła z ekranu (0 = jest na ekranie)
const introMark = () => { try { localStorage.setItem('intro', Date.now()); } catch (e) {} };
function introVis(){
  if (document.hidden) {                                // liczy się pierwsze zgłoszenie schowania: kolejne (np. przy zamykaniu schowanej strony) nie przesuwają znacznika
    if (!introHid) { introHid = Date.now(); introMark(); if (introEnd) introEnd(); }
    return;
  }
  const away = introHid ? Date.now() - introHid : 0; introHid = 0;
  introMark();
  if (away >= INTRO_GAP && !$('#intro') && introShow()) introRun();
}
document.addEventListener('visibilitychange', introVis);
addEventListener('pagehide', () => { if (!document.hidden) introMark(); });
setInterval(() => { if (!document.hidden) introMark(); }, 60000);

introRun();
if (!document.hidden) introMark();
load();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (SW_GO) location.reload(); });
  navigator.serviceWorker.register('sw.js').then(reg => {
    const seen = w => { if (w && navigator.serviceWorker.controller) { SW_NEW = w; nvDraw(); } };
    if (reg.waiting && navigator.serviceWorker.controller) {          // nowa wersja czeka od poprzedniej wizyty: przy otwarciu wchodzi sama (raz na minutę, bez pętli)
      let last = 0; try { last = +sessionStorage.getItem('sw_go') || 0; } catch (e) {}
      if (Date.now() - last > 6e4) { try { sessionStorage.setItem('sw_go', String(Date.now())); } catch (e) {} SW_NEW = reg.waiting; return swApply(); }
      seen(reg.waiting);
    }
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') seen(w); }); });
  }).catch(() => {});
}
