// Test panelu trenera (web/trener.html): web/ serwowane lokalnie, API i logowanie Google podmienione atrapami.
// Dane wyłącznie syntetyczne.
const test = require('node:test'), assert = require('node:assert');
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const WEB = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const SCREENS = path.join(__dirname, 'screens');
const FILM = fs.readFileSync(path.join(__dirname, 'fixtures', 'film.webm'));   // syntetyczny film 2 s (ffmpeg testsrc2)
const TODAY = '2026-11-17';
const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const waitCalls = async (calls, fn, n = 1, ms = 5000) => { for (const t0 = Date.now(); ;) { const c = calls.filter(x => x.fn === fn); if (c.length >= n) return c; if (Date.now() - t0 > ms) assert.fail(fn + ': ' + c.length + ' z ' + n + ' wywołań po ' + ms + ' ms'); await new Promise(z => setTimeout(z, 20)); } };
const MON = addDays(TODAY, -1);                               // poniedziałek bieżącego tygodnia
const WEEKS = Array.from({ length: 12 }, (_, i) => addDays(MON, -7 * (11 - i)));

// ---------- dane syntetyczne ----------
const load = (base, statusAt) => WEEKS.map((w, i) => ({ week: w, srpe: base ? Math.round(base * (0.7 + 0.05 * i) + (i % 3) * 40) : null, ton: base ? base * 10 + i * 300 : 0, status: i === statusAt ? 'za dużo' : base ? 'OK' : '' }));
const PULPIT = {
  today: TODAY, at: TODAY + 'T06:10:00.000Z', weeks: WEEKS,
  clients: [
    { id: 'ania', name: 'Ania', urg: 4, red: 1, signals: [{ lv: 'bad', t: 'ból 5/10 kolano' }, { lv: 'warn', t: '2 serie FAIL' }], last: TODAY, ago: 0, week: '1/2', late: 0, status: 'za dużo', note: 'Kolano po przysiadach trochę ćmi', films: 3, filmsNew: 2, planLeft: 26, own: 0, errors: 0, load: load(900, 11) },
    { id: 'bartek', name: 'Bartek', urg: 2, red: 0, signals: [{ lv: 'warn', t: 'zaległa jednostka' }, { lv: 'warn', t: 'koniec planu za 5 dni' }], last: addDays(TODAY, -4), ago: 4, week: '0/3', late: 1, status: 'uwaga', note: '', films: 1, filmsNew: 0, planLeft: 5, own: 0, errors: 0, load: load(700, -1) },
    { id: 'celina', name: 'Celina', urg: 0, red: 0, signals: [], last: addDays(TODAY, -1), ago: 1, week: '1/2', late: 0, status: 'OK', note: '', films: 0, filmsNew: 0, planLeft: 40, own: 1, errors: 0, load: load(500, -1) },
    { id: 'darek', name: 'Darek', urg: 1, red: 0, signals: [{ lv: 'warn', t: 'brak treningu 9 dni' }], last: addDays(TODAY, -9), ago: 9, week: '0/2', late: 0, status: '', note: '', films: 0, filmsNew: 0, planLeft: null, own: 0, errors: 0, load: load(0, -1) }
  ],
  blocks: [{ id: 'bartek', name: 'Bartek', block: 'B1', from: addDays(TODAY, -40), to: addDays(TODAY, -2), wnioski: '', dlaKlienta: '' }],
  videos: [
    { id: 'ania', name: 'Ania', at: TODAY, week: 12, day: 'T1', order: 1, ex: 'Przysiad tylny', set: 3, kg: 80, reps: 5, rpe: 8.5, ocena: '', typ: '', note: 'Ostatnie powtórzenie wolne', tempo: '3010', file: 'film1', link: 'https://drive.google.com/file/d/film1/view', kom: '' },
    { id: 'ania', name: 'Ania', at: TODAY, week: 12, day: 'T1', order: 1, ex: 'Przysiad tylny', set: 1, kg: 80, reps: 5, rpe: 7.5, ocena: '', typ: '', note: '', file: 'film2', link: 'https://drive.google.com/file/d/film2/view', kom: '' },
    { id: 'ania', name: 'Ania', at: addDays(TODAY, -5), week: 11, day: 'T2', order: 2, ex: 'Wyciskanie na ławce', set: 2, kg: 45, reps: 6, rpe: 9, ocena: '', typ: 'FAIL', note: '', file: 'film3', link: 'https://drive.google.com/file/d/film3/view', kom: '0:04 łokcie za szeroko', komD: '0:04 łokcie za szeroko', komT: '' },
    { id: 'bartek', name: 'Bartek', at: addDays(TODAY, -6), week: 4, day: 'T1', order: 1, ex: 'Rwanie', set: 2, kg: 60, reps: 1, rpe: '', ocena: 'S', typ: '', note: '', file: 'film4', link: 'https://drive.google.com/file/d/film4/view', kom: 'Dobra pozycja startowa', komD: '', komT: 'Dobra pozycja startowa',
      rep: 'Dzięki, w końcu poczułem start z podłogi', repAt: addDays(TODAY, -1) }
  ],
  dzis: [   // „Dziś trenują” (trDzis_): w trakcie, czeka, zrobione
    { id: 'celina', name: 'Celina', week: 8, day: 'T2', title: 'Góra', own: false, ex: 4, sets: 12, done: 3, st: 'live', rpe: null, min: null },
    { id: 'ania', name: 'Ania', week: 12, day: 'T2', title: 'Góra', own: false, ex: 5, sets: 15, done: 0, st: 'wait', rpe: null, min: null },
    { id: 'bartek', name: 'Bartek', week: 4, day: 'T1', title: 'FBW', own: false, ex: 4, sets: 12, done: 12, st: 'done', rpe: 8, min: 55 }
  ],
  replies: [   // odpowiedzi klientów na komentarze trenera (trPulpit_), najnowsze pierwsze
    { kind: 'S', id: 'ania', name: 'Ania', at: TODAY, week: 10, day: 'T1', order: '', set: '', title: 'Trening T1', film: false, file: '', kom: 'Bardzo równe serie, tak trzymaj.', text: 'Dzięki! Kolano dziś <b>1/10</b>.' },
    { kind: 'L', id: 'bartek', name: 'Bartek', at: addDays(TODAY, -1), week: 4, day: 'T1', order: 1, set: '2', title: 'Rwanie · seria 2', film: true, file: 'film4', kom: 'Dobra pozycja startowa', text: 'Dzięki, w końcu poczułem start z podłogi' }
  ]
};
// pakiety treningów (trPulpit clients[].pkg, trKlient pkg z historią): Ania 2 z 10 zostały, Bartek poza pakietem, Celina wygasa za 3 dni
const PKG = {
  ania: { n: 10, bought: 10, carry: 0, used: 8, left: 2, from: addDays(TODAY, -40), to: addDays(TODAY, 50), price: 1200, show: false, note: '',
    hist: [{ date: addDays(TODAY, -2), typ: 'trening', d: -1, txt: 'Góra · prowadzony', over: false }, { date: addDays(TODAY, -6), typ: 'korekta', d: -1, txt: 'trening w parku · dopisany ręcznie', over: false },
      { date: addDays(TODAY, -40), typ: 'zakup', d: 10, txt: 'zakup 10 treningów · 1200 zł' }] },
  bartek: { n: 5, used: 6, left: -1, from: addDays(TODAY, -60), to: '', show: true },
  celina: { n: 8, used: 3, left: 5, from: addDays(TODAY, -20), to: addDays(TODAY, 3), show: false }
};
const SZKIC = 'Przysiad 84 kg na 3×5 to Twój najlepszy wynik w tym bloku, a ostatnia seria była ciężka, ale czysta. W czwartek zostajemy przy tym ciężarze.\n\nKolano 5/10 traktuję poważnie: dłuższa rozgrzewka, a jeśli ból wróci powyżej 3/10, zejdź o 10% i napisz mi.';
function klient() {
  const plan = [], logs = [], sessions = [], readiness = [], summary = [];
  WEEKS.forEach((mon, i) => {
    const wk = i + 1, block = wk <= 6 ? 'B1' : 'B2';
    [['T1', 1, 'Nogi'], ['T2', 3, 'Góra']].forEach(([day, off, title]) => {
      const date = addDays(mon, off);
      const ex = day === 'T1' ? [['Przysiad tylny', 'A', 60 + wk * 2], ['Wiosłowanie hantlą', 'B', 20]] : [['Wyciskanie na ławce', 'A', 35 + wk], ['Podciąganie', 'B', 0]];
      ex.forEach(([name, prio, kg], k) => plan.push({ week: wk, day, title, date, order: k + 1, name, prio, sets: 3, reps: '5', kg, rpe: 8, block, group: '', tempo: name === 'Przysiad tylny' ? '31X0' : '' }));
      if (date > TODAY || (date === TODAY && day !== 'T1')) return;
      if (wk === 5 && day === 'T2') return;                    // jedna opuszczona jednostka
      ex.forEach(([name, , kg], k) => { for (let s = 1; s <= 3; s++) logs.push({ id: ['ania', wk, day, k + 1, s].join('|'), zapisano: date + 'T17:00:00.000Z', tydzien: wk, jednostka: day, data: date, nr_cw: k + 1, cwiczenie: name, seria: s, kg: kg || 'BW', powt: 5, rpe: 7 + s * 0.5, wykonane: 'TAK', typ: wk === 11 && k === 0 && s === 3 ? 'FAIL' : '', film_link: date === TODAY && k === 0 && s !== 2 ? 'https://drive.google.com/file/d/x/view' : '', uwagi: date === TODAY && k === 0 ? 'Ostatnie powtórzenie wolne' : '' }); });
      sessions.push({ id: 'ania|' + wk + '|' + day, tydzien: wk, jednostka: day, data: date, start: date + 'T16:00:00.000Z', czas_min: 55 + (wk % 3) * 5, samopoczucie: 4, rpe_sesji: date === TODAY ? 8 : 7, bol: date === TODAY ? 'kolano:5' : '', bol_max: date === TODAY ? 5 : 0, uwagi: date === TODAY ? 'Kolano po przysiadach trochę ćmi' : '', komentarz_trenera: wk === 10 && day === 'T1' ? 'Bardzo równe serie, tak trzymaj.' : '',
        odpowiedz_klienta: wk === 10 && day === 'T1' ? 'Dzięki! Kolano dziś <b>1/10</b>.' : '', odpowiedz_at: wk === 10 && day === 'T1' ? TODAY + 'T07:30:00.000Z' : '' });
    });
    summary.push({ week: mon, srpe: 700 + i * 40, acwr: 1 + i * 0.03, ton: 5000 + i * 200, done: 100, hard: 6, status: i === 11 ? '🔴 za dużo' : '🟢 OK', why: '' });
    readiness.push({ data: addDays(mon, 1), werdykt: i === 11 ? 'Uwaga' : 'OK', cmj_sr: 31 + (i % 4) * 0.5, hooper_suma: 12 + (i % 3), vbt_test: 0.92, powody: i === 11 ? 'CMJ −6%' : '' });
  });
  return {
    cfg: { name: 'Ania', id: 'ania', active: true, masters: false, simple: false, scale: 'RPE', pain: true, body: true },
    plan, logs, sessions, readiness, summary, removed: [], blockNotes: {},
    cialo: [0, 4, 8, 11].map((i, j) => ({ data: addDays(WEEKS[i], 1), masa: [68.4, 67.9, 67.1, 66.8][j], talia: j % 2 ? '' : [76, 74.5][j / 2], biodra: '', klatka: '', ramie: '', udo: j === 3 ? 55 : '' })),
    blocks: [{ blok: 'B1', od: WEEKS[0], do: addDays(WEEKS[5], 6), tygodnie: 6, jednostki: 11, 'wykonanie_%': 92, tonaz_kg: 41250, e1RM_zm: 'Przysiad tylny +8%', najlepsze_boje: '', sRPE_sr: 720, samopocz_sr: 4, dyspozycja: 'OK', bol_max: 2, statusy: 'OK ×6', wnioski: 'Dobra adaptacja, więcej objętości na górę.', dla_klienta: 'Świetny blok, przysiad +8%.' },
      { blok: 'B2', od: WEEKS[6], do: addDays(WEEKS[11], 13), tygodnie: 6, jednostki: 11, 'wykonanie_%': 100, tonaz_kg: 30100, e1RM_zm: '', najlepsze_boje: '', sRPE_sr: 790, samopocz_sr: 4, dyspozycja: 'Uwaga ×1', bol_max: 5, statusy: 'OK ×5, za dużo ×1', wnioski: '', dla_klienta: '' }]
  };
}

// Kalendarz (trKalendarz): Ania z klient() (zrobione = z Sesją), reszta syntetycznie w bieżącym tygodniu; bez daty: Darek
function kalendarz(from, to, skip) {
  const d = klient(), units = [], seen = {};
  d.plan.forEach(r => { const k = r.week + '|' + r.day; if (seen[k]) return; seen[k] = 1;
    const rows = d.plan.filter(x => x.week === r.week && x.day === r.day), s = d.sessions.find(x => x.tydzien === r.week && x.jednostka === r.day);
    units.push({ id: 'ania', name: 'Ania', week: r.week, day: r.day, title: r.title, block: r.block, date: r.date, plan: r.date, own: false, led: !!s && r.week === 11 && r.day === 'T1',
      ex: rows.length, sets: rows.length * 3, done: s ? rows.length * 3 : 0, st: s ? 'done' : r.date < TODAY ? 'late' : 'wait', rpe: s ? s.rpe_sesji : null, min: s ? s.czas_min : null }); });
  const U = (id, name, week, day, title, date, st, extra) => Object.assign({ id, name, week, day, title, block: 'B1', date, plan: date, own: false, led: false, ex: 4, sets: 12, done: 0, st, rpe: null, min: null }, extra || {});
  units.push(U('bartek', 'Bartek', 4, 'T1', 'FBW', MON, 'done', { done: 12, rpe: 8, min: 55, led: true }),
    U('celina', 'Celina', 8, 'T2', 'Góra', TODAY, 'live', { done: 3 }),
    U('darek', 'Darek', 3, 'T1', 'Siła dół', MON, 'late', { ex: 5, sets: 14 }),
    U('celina', 'Celina', 8, 'T3', 'Dół', addDays(MON, 3), 'wait'),
    U('bartek', 'Bartek', 4, 'T2', 'Klatka i plecy', addDays(MON, 4), 'wait', { ex: 5, sets: 15, plan: addDays(MON, 2) }),
    U('darek', 'Darek', 3, 'T2', 'Siła góra', addDays(MON, 5), 'wait'));
  if (skip) units.forEach(u => { if (u.id === 'ania' && u.st === 'wait' && u.title === 'Góra') Object.assign(u, { st: 'skip', skip: 'regeneracja · przeniesiono do tyg. 12 T1' }); });
  return { from, to, today: TODAY, units: units.filter(u => u.date >= from && u.date <= to).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'pl')),
    undated: [U('darek', 'Darek', 3, 'T3', 'Mobilność', '', 'wait', { plan: '', ex: 5, sets: 10 })],
    okno: [{ id: 'darek', name: 'Darek', from: MON, to: addDays(MON, 6), n: 3, done: 1,     // okno tygodnia: treningi bez stałego dnia
      units: [U('darek', 'Darek', 3, 'S2', 'Góra', '', 'wait', { plan: MON, win: MON }), U('darek', 'Darek', 3, 'S3', 'Całe ciało', '', 'wait', { plan: MON, win: MON })] }] };
}

const KL1 = { scale: 'RPE', pain: false, masters: false, extra: 0, oly: 5, own: true, edit: false, email: '', mail: false, mailKom: false, seen: '', devs: 0, body: false, snatch: '', cj: '', start: '' };
const KLIENCI = [   // panel → Klienci (trKlienci): ustawienia z zakładki Klienci, dane syntetyczne
  Object.assign({}, KL1, { id: 'ania', name: 'Ania', on: true, mode: 'PRO', swap: 'DOWOLNA', pain: true, edit: true, extra: 2, seen: new Date(Date.now() - 2 * 3600e3).toISOString(), devs: 3, link: 'https://example.com/trening/?k=kaaaaaaaaaa1' }),
  Object.assign({}, KL1, { id: 'bartek', name: 'Bartek', on: true, mode: 'PROSTY', swap: 'TRENER', extra: 1, seen: new Date(Date.now() - 26 * 3600e3).toISOString(), devs: 1, link: 'https://example.com/trening/?k=kbbbbbbbbbb2' }),
  Object.assign({}, KL1, { id: 'ewa', name: 'Ewa', on: false, mode: 'PRO', swap: 'NIE', link: 'https://example.com/trening/?k=keeeeeeeeee3' })
];
const BLOK_SZKIC = {   // syntetyczny szkic AI zamknięcia bloku
  wnioski: 'Wykonanie 100% (11 z 11), ale sRPE rosło z 700 do 790, a w tyg. 12 dyspozycja „Uwaga” i kolano 5/10. Przysiad e1RM 74 → 80 kg (+8%), wyciskanie stoi na 46 kg od tyg. 9. Kolano pojawia się tylko po T1 z przysiadem powyżej 85%. Następny blok: przysiad 3×5 od 62,5 kg z pauzą, wyciskanie 5×3 na 42,5 kg z dokładaniem 1,25 kg tygodniowo, deload w tyg. 4.',
  dla_klienta: 'Zrobione wszystkie 11 treningów z bloku, a przysiad urósł o 6 kg szacowanego maksimum. Wyciskanie od trzech tygodni stoi, więc w następnym bloku zmieniamy mu schemat. Kolano dało znać przy najcięższych przysiadach: zaczynamy lżej, z pauzą na dole, i wracamy do ciężaru po 3 tygodniach.' };
const BLOK_KROCEJ = { wnioski: 'Przysiad +8%, wyciskanie stoi od tyg. 9, kolano 5/10 po ciężkich T1. Następny blok: przysiad z pauzą od 62,5 kg, wyciskanie 5×3 na 42,5 kg.', dla_klienta: 'Komplet 11 treningów i przysiad +6 kg. Teraz ruszamy wyciskanie i oszczędzamy kolano.' };

// ---------- serwer, przeglądarka, atrapy ----------
let server, base, browser;
test.before(async () => {
  server = http.createServer((req, res) => {
    const p = path.join(WEB, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/plain' }); res.end(b); });
  }).listen(0);
  base = 'http://localhost:' + server.address().port + '/';
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });

function blokPlan(o) {   // syntetyczny szkic następnego bloku (trBlokPlan): 2 jednostki, n tygodni od tyg. 13
  const rows = [], W = Array.from({ length: o.weeks }, (_, i) => 13 + i), lz = o.tweak === 'lzej' ? -2.5 : 0;
  W.forEach((w, i) => [['T1', 1, 'Nogi', [['Przysiad tylny', 'A', 86.5 - 1 + lz + i * 2.5, 8], ['Wiosłowanie hantlą', 'B', 22, 9]]], ['T2', 3, 'Góra', [['Wyciskanie na ławce', 'A', 47 + lz, 8], ['Podciąganie', 'B', 'BW', 9], ['Face pull', 'K', 15, '']]]]
    .forEach(([day, off, title, ex]) => ex.forEach(([name, prio, kg, rpe], k) => rows.push({ klient: 'ania', tydzien: w, jednostka: day, tytul: title, data: addDays(o.start, 7 * i + off - 1), nr: k + 1, cwiczenie: name, prio, serie: name === 'Wyciskanie na ławce' ? 4 : 3, powt: '5', procent: '', kg, rpe_max: rpe, uwagi: '', blok: 'B3',
      uwagi_jedn: i === 1 && k === 0 && day === 'T1' ? 'Dwa tygodnie w górę, potem test.' : '' }))));
  return { blok: 'B3', weeks: W, start: o.start, prevWeek: 12, rows, why: 'Przysiad: same 🟢 w tyg. 12, więc +2,5 kg. Wyciskanie: 🔴 na ostatniej serii, ciężar bez zmian, seria więcej.',
    prev: { 'T1|Przysiad tylny': { sets: 3, reps: '5', kg: 84, lights: 'LSS' }, 'T1|Wiosłowanie hantlą': { sets: 3, reps: '5', kg: 20, lights: 'LSS' }, 'T2|Wyciskanie na ławce': { sets: 3, reps: '5', kg: 47, lights: 'LSW' }, 'T2|Podciąganie': { sets: 3, reps: '5', kg: 0, lights: 'LS·' } },
    warnings: [], cost: 0.12, n: 1, limit: 30, model: 'claude-opus-5-5' };
}
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const JWT = (exp) => b64({ alg: 'RS256' }) + '.' + b64({ email: 'trener@example.com', exp }) + '.podpis';
// atrapa Google Identity Services: przycisk „Zaloguj (atrapa)” oddaje bilet przez callback
const GSI = `window.google = { accounts: { id: {
  initialize(o){ window.__gcb = o.callback; window.__gcfg = o; },
  renderButton(el){ el.innerHTML = '<button id="fake-g" type="button">Zaloguj (atrapa)</button>'; el.querySelector('button').onclick = () => window.__gcb({ credential: window.__jwt }); },
  prompt(){}, disableAutoSelect(){ window.__noauto = true; } } } };`;

// klient nagrał / wpisał serie dzisiejszej sesji, ale żadnej nie odhaczył (wykonane puste, jak po samym filmie)
// tor sztangi z filmu (Log vbt_ms, wysokosc_cm, sciezka) w przysiadzie: 4 tygodnie, 2. seria, prędkość rośnie, tor coraz bliżej pionu
const vbtLogs = d => { d.logs.filter(l => l.cwiczenie === 'Przysiad tylny' && l.seria === 2).slice(-4).forEach((l, i) => Object.assign(l, { vbt_ms: [0.52, 0.55, 0.57, 0.61][i], vbt_peak: [0.9, 0.95, 0.98, 1.04][i], wysokosc_cm: 58,
  sciezka: JSON.stringify(Array.from({ length: 12 }, (_, k) => [Math.round(Math.sin(k / 3) * (4 - i) * 10) / 10, k * 5])), notatka_trenera: i === 3 ? 'Kolana mniej do środka.' : '' })); return d; };
// prywatne wnioski trenera (Log.notatka_trenera) w bloku B2 i jeden starszy z B1
const wnLogs = d => { const at = (w, day, nr, set, t) => { const l = d.logs.find(x => x.tydzien === w && x.jednostka === day && x.nr_cw === nr && x.seria === set); if (l) Object.assign(l, { notatka_trenera: t, film_link: set === 2 ? 'https://drive.google.com/file/d/f' + w + '/view' : '' }); };
  at(11, 'T1', 1, 2, 'Kolana uciekają do środka przy wyjściu. Następny blok: przysiad z pauzą 2 s.'); at(9, 'T1', 1, 3, 'Ostatnie powtórzenie wolne, ale tor prosty.');
  at(10, 'T2', 1, 2, 'Łokcie za szeroko, bark boli przy 3. serii. Rozważyć wąski chwyt.'); at(3, 'T1', 1, 1, 'Pięty odrywają się, mobilność skokowa do pracy.'); return d; };
const untick = d => { d.logs.forEach(l => { if (l.data === TODAY) { l.wykonane = ''; if (l.film_link) { l.kg = ''; l.powt = ''; l.rpe = ''; } } }); return d; };
// syntetyczny fragment „moov” MP4: tabela stsd z jednym wpisem wideo (fourcc, szerokość, wysokość), opcjonalnie hvcC (profil) i colr nclx (krzywa)
const mp4Stsd = (cc, w, h, prof, tr) => {
  const e = Buffer.alloc(120); e.write('stsd', 0); e.writeUInt32BE(1, 8); e.writeUInt32BE(110, 12); e.write(cc, 16); e.writeUInt16BE(w, 44); e.writeUInt16BE(h, 46);
  if (prof) { e.write('hvcC', 90); e[94] = 1; e[95] = prof; }
  if (tr) { e.write('colrnclx', 100); e.writeUInt16BE(9, 108); e.writeUInt16BE(tr, 110); e.writeUInt16BE(9, 112); }
  return Buffer.concat([Buffer.from('....ftypisomavc1mp41....mdat'), Buffer.alloc(64), e]);   // „avc1” w ftyp nie może zmylić
};
async function page(calls, opt = {}) {
  const ctx = await browser.newContext({ viewport: opt.vp || { width: 1440, height: 900 }, colorScheme: opt.scheme || 'light', reducedMotion: 'reduce', ...(opt.ua ? { userAgent: opt.ua } : {}), ...(opt.touch ? { hasTouch: true } : {}) });
  const st = { authFail: 0 };
  await ctx.route('**/macros/**', async r => {
    const b = JSON.parse(r.request().postData() || '{}'); calls.push(b);
    let out;
    if (b.fn === 'trConfig') out = { ok: true, result: { clientId: 'test.apps.googleusercontent.com', ready: opt.ready !== false } };
    else if (!b.token) out = { ok: false, error: 'Logowanie: brak biletu' };
    else if (st.authFail > 0) { st.authFail--; out = { ok: false, error: 'Logowanie: bilet wygasł' }; }
    else if (b.fn === 'trOdhacz') { await new Promise(res => setTimeout(res, 80));   // „Do zrobienia”: odhaczenie na serwerze (Trener.gs odhSet_)
      const a = new Set(b.args[2]); st.odh = (st.odh || []).filter(k => a.has(k) && k !== b.args[0]).concat(b.args[1] ? [b.args[0]] : []); out = { ok: true, result: { odhaczone: st.odh } }; }
    else if (b.fn === 'trPulpit' && opt.pulWait && !st.pulDone) { st.pulDone = 1; await opt.pulWait; out = { ok: true, result: Object.assign({}, PULPIT, { odhaczone: [] }) }; }
    else if (b.fn === 'trPulpit' || b.fn === 'trPrzelicz') out = { ok: true, result: Object.assign({}, PULPIT, { odhaczone: st.odh || [] }, b.fn === 'trPrzelicz' ? { at: TODAY + 'T09:30:00.000Z' } : {}, opt.diskLow ? { dysk: { used: 13.5 * 1024 ** 3, limit: 15 * 1024 ** 3, free: 1.5 * 1024 ** 3, low: true } } : {},
      opt.queue ? { clients: PULPIT.clients.map(c => c.id === 'bartek' ? Object.assign({}, c, { queue: 2, planLeft: null, signals: c.signals.concat([{ lv: 'warn', t: 'w kolejce bez daty: zostały 2 treningi' }]) }) : c) } : {},
      opt.late ? { clients: PULPIT.clients.map(c => c.id === 'bartek' ? Object.assign({}, c, { signals: [{ lv: 'warn', t: 'zaległe: B (tydz. od 30.10), A (tydz. od 03.11), B (tydz. od 06.11), A 10.11, B (tydz. od 13.11)' }, { lv: 'warn', t: '21 dni bez treningu (okno 0 z 2)' }] }) : c) } : {},
      opt.pkg ? { clients: PULPIT.clients.map(c => PKG[c.id] ? Object.assign({}, c, { pkg: PKG[c.id] }) : c) } : {},
      opt.agent ? { agent: [{ pid: 'ania|z|1', id: 'ania', name: 'Ania', at: TODAY, typ: 'czerwona_flaga', zgl: true, pilne: true, text: 'Drętwienie palców przy martwym ciągu', why: '' },
        { pid: 'ania|p|2', id: 'ania', name: 'Ania', at: TODAY, typ: 'zamiana', zgl: false, pilne: false, text: 'Przysiad → Przysiad przedni', why: 'barki bolą przy gryfie', week: 12, day: 'D1', nr: 1, ex: 'Przysiad', to: 'Przysiad przedni' },
        { pid: 'bartek|p|3', id: 'bartek', name: 'Bartek', at: TODAY, typ: 'ciezar', zgl: false, pilne: false, text: 'Wyciskanie leżąc: 82,5 kg', why: 'ostatnio lekko', week: 7, day: 'D2', nr: 2, ex: 'Wyciskanie leżąc', kg: 82.5 }],
        agentOdrz: [{ name: 'Bartek', at: TODAY, text: 'Przysiad: 90 kg', uwaga: 'Najwyżej +2,5 kg (reguła 1.9)' }],
        agentAuto: [{ pid: 'ania|a|9', id: 'ania', name: 'Ania', at: TODAY + 'T07:07:00.000Z', typ: 'skrot', week: 12, day: 'D2', text: 'skrócony trening Nogi: Wykroki 3 → 2 serie, Wspięcia pominięte', why: 'mam tylko 45 minut' }] } : {}) };
    else if (b.fn === 'trPropozycja') { await new Promise(res => setTimeout(res, 60)); const e = b.args[1];
      out = b.args[0] === 'bartek|p|3' && e.mode === 'tak' ? { ok: false, error: 'Plan się zmienił od propozycji (tydz. 7, D2, nr 2): odrzuć ją albo zmień plan ręcznie.' }
        : { ok: true, result: { status: e.mode === 'tak' ? 'zatwierdzona' : e.mode === 'nie' ? 'odrzucona' : e.mode === 'cofnij' ? 'cofnieta' : 'przeczytane', rows: e.mode === 'tak' ? 1 : 0, memo: !!e.zasada } }; }
    else if (b.fn === 'trPakiet') { await new Promise(res => setTimeout(res, 100)); const f = b.args[1], k = st.pkg || (st.pkg = opt.pkg ? JSON.parse(JSON.stringify(PKG.ania)) : null);
      if (f.mode === 'nowy' && !(f.n >= 1 && f.n <= 100)) out = { ok: false, error: 'Liczba treningów: 1–100.' };
      else if (f.mode === 'korekta' && !k) out = { ok: false, error: 'Klient nie ma pakietu: najpierw dodaj pakiet.' };
      else { if (f.mode === 'nowy') { const carry = k && k.left > 0 ? k.left : 0; st.pkg = { n: f.n + carry, bought: f.n, carry, used: 0, left: f.n + carry, from: f.from || TODAY, to: f.to || '', price: Number(f.price) || 0, show: !!(k && k.show), note: f.note || '',
          hist: [{ date: f.from || TODAY, typ: 'zakup', d: f.n, txt: 'zakup ' + f.n + ' treningów' + (carry ? ' · +' + carry + ' z poprzedniego' : '') }] }; }
        else if (f.mode === 'korekta') { const d = Number(f.k); k.left += d; k.used -= d; k.hist.unshift({ date: f.date || TODAY, typ: 'korekta', d, txt: (f.note || 'trening') + ' · dopisany ręcznie' }); }
        else k.show = !!f.show;
        out = { ok: true, result: st.pkg }; } }
    else if (b.fn === 'trKlient') out = b.args[0] === 'ania' ? { ok: true, result: Object.assign(opt.noSets ? Object.assign(klient(), { logs: [] }) : opt.unticked ? untick(klient()) : opt.wn ? wnLogs(klient()) : opt.vbt ? vbtLogs(klient()) : klient(), opt.pkg ? { pkg: PKG.ania } : {}) } : { ok: false, error: 'Nie ma klienta: ' + b.args[0] };
    else if (b.fn === 'trTytul') { await new Promise(res => setTimeout(res, 100)); const t = String(b.args[1].title).replace(/\s+/g, ' ').trim();
      out = t.length > 40 ? { ok: false, error: 'Nazwa: najwyżej 40 znaków.' } : { ok: true, result: { title: t, n: 2 } }; }
    else if (b.fn === 'trKomentarz') out = { ok: true, result: { text: String(b.args[3]).trim(), at: TODAY + 'T19:52:00.000Z' } };
    else if (b.fn === 'trSzkic') { st.ai = (st.ai || 0) + 1; await new Promise(res => setTimeout(res, 150));
      out = opt.ai === false ? { ok: false, error: 'Szkic AI nie jest jeszcze włączony: wklej klucz Claude API w panelu → Ustawienia (klucz z console.anthropic.com).' }
        : { ok: true, result: { text: (b.args[3] && b.args[3].tweak === 'krocej' ? 'Krótko: ' : '') + SZKIC, cost: 0.024, n: st.ai, limit: 30, model: 'claude-opus-5-5' } }; }
    else if (b.fn === 'trBlokSzkic') { st.ai = (st.ai || 0) + 1; await new Promise(res => setTimeout(res, 150));
      out = { ok: true, result: Object.assign({}, b.args[2] && b.args[2].tweak === 'krocej' ? BLOK_KROCEJ : BLOK_SZKIC, { cost: 0.031, n: st.ai, limit: 30, model: 'claude-opus-5-5' }) }; }
    else if (b.fn === 'trBlok') { await new Promise(res => setTimeout(res, 100)); out = { ok: true, result: { wnioski: String(b.args[2]).trim(), dla_klienta: String(b.args[3]).trim() } }; }
    else if (b.fn === 'trAI') out = { ok: true, result: st.key ? { set: true, end: '…' + st.key.slice(-4), limit: 30, n: 2, model: 'claude-opus-5-5' } : { set: false, end: '', limit: 30, n: 0, model: 'claude-opus-5-5' } };
    else if (b.fn === 'trUstawAI') { await new Promise(res => setTimeout(res, 150)); const k = String(b.args[0] || '').trim();
      if (k && !/^sk-ant-/.test(k)) out = { ok: false, error: 'To nie wygląda na klucz Claude API (zaczyna się od sk-ant-). Nic nie zmieniono.' };
      else { st.key = k; out = { ok: true, result: Object.assign(k ? { set: true, end: '…' + k.slice(-4), limit: 30, n: 0 } : { set: false, end: '', limit: 30, n: 0 }, { checked: true }) }; } }
    else if (b.fn === 'trFilm') { st.nFilm = (st.nFilm || 0) + 1; if (st.nFilm > 1) st.fresh = true; out = { ok: true, result: { token: 'tok-film', exp: Date.now() + 3e6 } }; }
    else if (b.fn === 'trKomentarzFilm') { await new Promise(res => setTimeout(res, 100)); out = { ok: true, result: { text: String(b.args[5]).trim(), at: TODAY + 'T20:00:00.000Z',
      also: (b.args[6] || []).map(a => Object.assign({}, a, { text: String(b.args[5]).split('\n').filter(l => !/^\s*\d{1,3}:[0-5]\d/.test(l)).join('\n').trim() })) } }; }
    else if (b.fn === 'trRysunki') { await new Promise(res => setTimeout(res, 60)); const items = (b.args[5] && b.args[5].items) || []; out = { ok: true, result: { rys: items.length ? JSON.stringify({ v: 1, items }) : '', n: items.length, at: TODAY + 'T20:00:00.000Z' } }; }
    else if (b.fn === 'trRaportSzkic') { await new Promise(res => setTimeout(res, 80)); out = { ok: true, result: { text: (b.args[6] && b.args[6].tweak === 'krocej' ? '1. Krótko.\n2. Krótko.\n3. Krótko.' : '1. Schodź wolniej: liczymy 3 s w dół, dziś ok. 1 s.\n2. Piąte płycej o ok. 4 cm.\n3. W czwartek 80 kg, bez dokładania.'), cost: 0.012, n: 1, limit: 30, model: 'claude-opus-5-5' } }; }
    else if (b.fn === 'trWnioskiFilm') { await new Promise(res => setTimeout(res, 60)); out = { ok: true, result: { text: String(b.args[5]).trim(), at: TODAY + 'T20:00:00.000Z' } }; }
    else if (b.fn === 'trOmowienieWgraj') { st.omw = b.args; out = { ok: true, result: { url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test-om' } }; }
    else if (b.fn === 'trOmowienie') { await new Promise(res => setTimeout(res, 60)); const om = b.args[5], d = om ? Math.round(om.dur) : 0;
      out = { ok: true, result: { om: om ? JSON.stringify(om) : '', dur: om ? om.dur : 0, n: om ? om.ev.length : 0, kom: b.args[6] && b.args[6].kom === false ? null : om ? '🎙 Omówienie ' + Math.floor(d / 60) + ':' + String(d % 60).padStart(2, '0') : '', at: TODAY + 'T20:00:00.000Z' } }; }
    else if (b.fn === 'trFilmWgraj') { st.wg = b.args; out = { ok: true, result: { url: 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=test-wg' } }; }
    else if (b.fn === 'trFilmSeria') { await new Promise(res => setTimeout(res, 60)); (st.fs = st.fs || []).push(b.args); out = { ok: true, result: { id: b.args[0] + '|x', added: false } }; }
    else if (b.fn === 'trKalendarz') out = { ok: true, result: kalendarz(b.args[0], b.args[1], opt.skip) };
    else if (b.fn === 'trPomin') { await new Promise(res => setTimeout(res, 60)); const m = b.args[1]; out = { ok: true, result: { week: m.week, day: m.day, title: 'Góra', date: '', skip: m.undo ? '' : m.why, prev: m.undo ? 'regeneracja' : '', n: 2 } }; }
    else if (b.fn === 'trCwNazwy') out = { ok: true, result: [['Wyciskanie hantli nad głowę', 'https://example.com/v', 'barki; triceps', 'wycisk nad głowę'], ['Wyciskanie żołnierskie', '', 'barki', 'OHP'], ['Face pull', '', 'barki', '']] };
    else if (b.fn === 'trJednostka') { await new Promise(res => setTimeout(res, 100)); out = /^X/.test(b.args[1].items[0].name) ? { ok: false, error: 'Lista ćwiczeń się zmieniła – odśwież i spróbuj jeszcze raz.' } : { ok: true, result: { n: 4, weeks: b.args[1].next ? [12, 13] : [12] } }; }
    else if (b.fn === 'trKopiuj') { await new Promise(res => setTimeout(res, 60)); const e = b.args[1]; out = { ok: true, result: { n: 4, made: e.units.map((u, i) => ({ week: e.toWeek, day: u.day, from: u.week + '|' + u.day, date: e.date || '' })) } }; }
    else if (b.fn === 'trPrzesun') { await new Promise(res => setTimeout(res, 60)); const m = b.args[1];   // dzień przed tym tygodniem kalendarza = inny tydzień planu: pytanie
      out = { ok: true, result: m.date < MON && !m.confirm ? { ask: { week: m.week, day: m.day, toWeek: m.week - 1, toDay: m.day + '2', block: 'B2', fromBlock: 'B2', date: m.date } }
        : m.date < MON ? { date: m.date, n: 2, week: m.week - 1, day: m.day + '2', block: 'B2', from: m.week + '|' + m.day } : { date: m.date, n: 2 } }; }
    else if (b.fn === 'trUsunJednostke') { await new Promise(res => setTimeout(res, 60)); out = { ok: true, result: { n: 3, week: b.args[1].week, day: b.args[1].day } }; }
    else if (b.fn === 'trKlienci') { st.kl = st.kl || KLIENCI.map(k => Object.assign({}, k)); out = { ok: true, result: st.kl }; }
    else if (b.fn === 'trKlientUstaw') { await new Promise(res => setTimeout(res, 100)); const f = b.args[1], i = st.kl.findIndex(k => k.id === b.args[0]);
      if (f.extra > 5) out = { ok: false, error: 'Dodatkowe serie: liczba 0–5.' };
      else { st.kl[i] = Object.assign({}, st.kl[i], f, { link: st.kl[i].link }); out = { ok: true, result: st.kl[i] }; } }
    else if (b.fn === 'trKlientNowy') { await new Promise(res => setTimeout(res, 100)); const f = b.args[0];
      if (st.kl.some(k => k.id === f.id)) out = { ok: false, error: 'Klient „' + f.id + '” już istnieje — wybierz inne ID (np. ' + f.id + '-2).' };
      else { const k = { id: f.id, name: f.imie, on: true, mode: f.mode, scale: 'RPE', swap: f.swap, pain: false, masters: f.masters, extra: 0, oly: 5, own: true, edit: false, link: 'https://example.com/trening/?k=knowy0000001' }; out = { ok: true, result: k }; } }
    else if (b.fn === 'trKlientLink') { const i = st.kl.findIndex(k => k.id === b.args[0]); st.kl[i] = Object.assign({}, st.kl[i], { link: 'https://example.com/trening/?k=knowylink001' }); out = { ok: true, result: st.kl[i] }; }
    else if (b.fn === 'trZasady') out = { ok: true, result: st.zs || { tekst: '', limity: { skok_kg: 2.5, zapisy: 50, propozycje: 5, zgloszenia: 10 }, at: '' } };
    else if (b.fn === 'trZasadyUstaw') { await new Promise(res => setTimeout(res, 100));
      out = /^#+\s*5\./m.test(b.args[0]) ? { ok: false, error: 'Usuń sekcję 5 (ograniczenia per klient).' } : { ok: true, result: st.zs = { tekst: String(b.args[0]).trim(), limity: b.args[1], at: TODAY + 'T10:00:00.000Z' } }; }
    else if (b.fn === 'trAgent' || b.fn === 'trAgentUstaw' || b.fn === 'trAgentKlucz') { await new Promise(res => setTimeout(res, 60));   // asystent AI klienta (Agent.gs)
      const a = st.ag = st.ag || { on: false, has: false, read: true, write: true, prop: true, auto: false, limit: 200, at: '', end: '', ogr: '', dzis: 0, dziennik: [] };
      if (b.fn === 'trAgentUstaw') Object.assign(a, b.args[1]);
      let key = '';
      if (b.fn === 'trAgentKlucz') { if (b.args[1] === 'nowy') { key = 'sz_' + '0123456789abcdef'.repeat(2); Object.assign(a, { on: true, has: true, at: TODAY + 'T10:00:00.000Z', end: key.slice(-4),
          dziennik: [{ at: TODAY + 'T10:05:00.000Z', fn: 'plan', ok: true, why: '' }, { at: TODAY + 'T10:06:00.000Z', fn: 'zaproponuj', ok: false, why: 'Najwyżej +2,5 kg (reguła 1.9)' }] }); }
        else Object.assign(a, { on: false, has: false, end: '' }); }
      out = { ok: true, result: Object.assign({}, a, key ? { key } : {}) }; }
    else if (b.fn === 'trAsystent') { await new Promise(res => setTimeout(res, 150));   // czat „Wypróbuj asystenta”
      const last = b.args[1][b.args[1].length - 1].text;
      out = /błąd/.test(last) ? { ok: false, error: 'Dzisiejszy limit szkiców AI (30) wyczerpany. Jutro znowu.' } : { ok: true, result: { text: 'Dziś przysiad 3×5.\nNajwyżej 102,5 kg.', cost: 0.0312, n: 1, limit: 30, real: !!b.args[2].real,
        steps: [{ fn: 'plan', args: 'dni: 1', ok: true, info: '' }, { fn: 'zapiszSerie', args: 'kg: 120', ok: false, info: 'Najwyżej 102,5 kg (reguła 1.9)' }] } }; }
    else if (b.fn === 'trMojTrening') { if (b.args.length) st.ja = b.args[0] || '';   // „Mój trening”: który klient to trener
      const opcje = [{ id: 'ania', name: 'Ania' }, { id: 'damian', name: 'Damian' }], j = opcje.find(o => o.id === st.ja);
      out = { ok: true, result: { ja: j ? Object.assign({ key: 'kDAMIAN000001' }, j) : null, opcje } }; }
    else if (b.fn === 'trMail') out = { ok: true, result: { hour: st.hour || 6, hours: [5, 6, 7, 8, 9], trigger: true, quota: 97,
      day: { day: TODAY, at: TODAY + 'T05:02:00.000Z', names: ['Ania', 'Bartek'] }, log: { ania: { at: TODAY + 'T05:02:00.000Z', day: TODAY, title: 'Siła B' } } } };
    else if (b.fn === 'trMailUstaw') { await new Promise(res => setTimeout(res, 100)); st.hour = b.args[0];
      out = { ok: true, result: { hour: st.hour, hours: [5, 6, 7, 8, 9], trigger: true, quota: 97, day: null, log: {} } }; }
    else if (b.fn === 'trDysk' || b.fn === 'trKopia') { const G = 1024 * 1024 * 1024;   // miejsce na Dysku i kopie arkusza (apps-script/Kopia.gs)
      if (b.fn === 'trKopia') { await new Promise(res => setTimeout(res, 100)); st.kopia = true; }
      const kopie = [7, 14].map(d => ({ name: 'Trening – kopia ' + addDays(TODAY, -d), at: addDays(TODAY, -d) + 'T03:05:00.000Z' }));
      if (st.kopia) kopie.unshift({ name: 'Trening – kopia ' + TODAY, at: TODAY + 'T10:00:00.000Z' });
      out = { ok: true, result: { dysk: { used: 12.5 * G, limit: 15 * G, free: 2.5 * G, low: false }, kopie, ile: 8, at: '', trigger: true } }; }
    else if (b.fn === 'trProwadzone') { const m = b.args[0] || TODAY.slice(0, 7), prev = addDays(TODAY.slice(0, 7) + '-01', -1).slice(0, 7);
      out = { ok: true, result: m === prev ? { mies: m, months: [TODAY.slice(0, 7), prev], clients: [], n: 0, min: 0 } : { mies: m, months: [TODAY.slice(0, 7), prev], n: 3, min: 160,
        clients: [{ id: 'ania', name: 'Ania', n: 2, min: 100, items: [{ date: m + '-03', week: 12, day: 'T1', title: 'Dół; „mocno”', min: 55 }, { date: m + '-10', week: 13, day: 'T1', title: 'Dół', min: 45 }] },
          { id: 'bartek', name: 'Bartek', n: 1, min: 60, items: [{ date: m + '-05', week: 4, day: 'T2', title: 'FBW', min: 60 }] }] } }; }
    else if (b.fn === 'trCwiczenia' || b.fn === 'trCwFilm' || b.fn === 'trCwSprawdz' || b.fn === 'trCwZmien') {   // panel → Ćwiczenia (apps-script/Instruktaz.gs)
      if (b.fn !== 'trCwiczenia') await new Promise(res => setTimeout(res, 100));
      st.cw = st.cw || { films: {}, at: '' };
      if (b.fn === 'trCwFilm') st.cw.films[b.args[0]] = b.args[1];
      if (b.fn === 'trCwZmien') st.cw.step = b.args[0].skok;
      if (b.fn === 'trCwSprawdz') st.cw.at = TODAY + 'T09:30:00.000Z';
      const miss = [{ name: 'Goblet Squat', inBase: true, as: ['Przysiad goblet'], n: 6, clients: 2, last: TODAY }, { name: 'Face Pull', inBase: true, as: ['Hang Clean + Face Pull'], n: 2, clients: 1, last: addDays(TODAY, -3) },
        { name: 'Wymyślone „ćwiczenie” <b>', inBase: false, as: [], n: 1, clients: 1, last: '' }].filter(x => !st.cw.films[x.name]);
      const dead = [{ name: 'Hang Clean', url: 'https://youtu.be/bbbbbbbbbbb', why: 'brak', n: 2 }].filter(x => !st.cw.films[x.name]);
      out = { ok: true, result: { missing: miss, dead, links: 640, at: st.cw.at, checked: st.cw.at ? 641 : 0, trigger: true, steps: st.cw.step ? [{ name: 'Hang Clean', step: Number(st.cw.step) }] : [] } };
      if (b.fn === 'trCwZmien') out.result = { name: b.args[0].nazwa }; }
    else if (b.fn === 'trSzablony' || b.fn === 'trSzablon') {   // Biblioteka → Szablony (zakładka Szablony, tplSave_)
      st.sz = st.sz || [{ name: 'Full body A', ex: [{ name: 'Przysiad tylny', sets: 3, reps: '5', circuit: '' }, { name: 'Wyciskanie na ławce', sets: 3, reps: '6-8', circuit: '' }, { name: 'Plank', sets: 2, reps: '30 s', circuit: '' }] },
        { name: 'Rozruch', ex: [{ name: 'Goblet Squat', sets: 2, reps: '10', circuit: 'A' }, { name: 'Face pull', sets: 2, reps: '15', circuit: 'A' }] }];
      if (b.fn === 'trSzablon') { await new Promise(res => setTimeout(res, 80)); const t = b.args[0], drop = [t.name.toLowerCase(), String(t.old || '').toLowerCase()];
        st.sz = st.sz.filter(x => !drop.includes(x.name.toLowerCase()));
        if (!t.del) st.sz.push({ name: t.name, ex: t.ex });
        st.sz.sort((a, c) => a.name.localeCompare(c.name, 'pl')); }
      out = { ok: true, result: st.sz }; }
    else if (b.fn === 'trSzablonWstaw') {   // „＋ Do planu klienta” (tplPlan_): podgląd z preview, potem zapis
      await new Promise(res => setTimeout(res, 60));
      const [id, e] = b.args, t = (st.sz || []).find(x => x.name === e.name);
      if (!t) out = { ok: false, error: 'Nie ma takiego szablonu.' };
      else if (e.date < addDays(TODAY, -400)) out = { ok: false, error: 'Ten dzień wypada przed początkiem planu klienta (tydzień -3). Wybierz późniejszy.' };
      else out = { ok: true, result: { week: 13, day: id === 'ania' ? 'T3' : 'T1', block: id === 'ania' ? 'B2' : '', date: e.date, title: t.name,
        ex: t.ex.map((x, i) => ({ name: x.name, sets: x.sets, reps: x.reps, kg: id === 'ania' && i < 2 ? [85, 42.5][i] : '', kgDate: id === 'ania' && i < 2 ? addDays(TODAY, -3) : '', prio: x.prio || 'B' })) } }; }
    else if (b.fn === 'trPakiety') out = { ok: true, result: { today: TODAY, list: [
      { id: 'bartek', name: 'Bartek', on: true, n: 8, used: 9, left: -1, from: addDays(TODAY, -40), to: '', price: 960, show: true, last: addDays(TODAY, -2) },
      { id: 'ania', name: 'Ania', on: true, n: 10, used: 8, left: 2, from: addDays(TODAY, -30), to: addDays(TODAY, 20), price: 1200, show: false, last: addDays(TODAY, -1) },
      { id: 'kasia', name: 'Kasia', on: true, n: 12, used: 3, left: 9, from: addDays(TODAY, -10), to: addDays(TODAY, 80), price: 0, show: true, last: '' },
      { id: 'ewa', name: 'Ewa', on: false, n: 5, used: 2, left: 3, from: addDays(TODAY, -200), to: addDays(TODAY, -100), price: 500, show: true, last: addDays(TODAY, -120) }] } };
    else if (b.fn === 'trKlientEksport') { await new Promise(res => setTimeout(res, 100));   // RODO (apps-script/Rodo.gs)
      out = { ok: true, result: { name: 'dane-' + b.args[0] + '-' + TODAY + '.zip', b64: Buffer.from('PK\u0003\u0004 syntetyczny zip').toString('base64'), tabs: { Plan: 40, Log: 120, Sesje: 20, Klienci: 1 }, films: 3 } }; }
    else if (b.fn === 'trKlientUsun') { await new Promise(res => setTimeout(res, 100)); st.kl = st.kl || KLIENCI.map(k => Object.assign({}, k));
      const k = st.kl.find(x => x.id === b.args[0]);
      if (!k || String(b.args[1]).trim().toLowerCase() !== k.name.toLowerCase()) out = { ok: false, error: 'Wpisz dokładnie imię klienta: ' + (k ? k.name : '?') + '.' };
      else { st.kl = st.kl.filter(x => x !== k); out = { ok: true, result: { name: k.name, tabs: { Plan: 40, Log: 120, Klienci: 1 }, rows: 161, folder: 'kosz' } }; } }
    else if (b.fn === 'trMailProba') { await new Promise(res => setTimeout(res, 100)); out = { ok: true, result: { day: addDays(TODAY, 2), title: 'Trening A' } }; }
    else if (b.fn === 'trPlan') { await new Promise(res => setTimeout(res, 100)); const e = b.args[1];
      if (e.ex[0] && e.ex[0].name) { const x = e.ex[0];                                                          // inne ćwiczenie w zrobionej jednostce (27.12)
        if (x.name === 'Błąd') return r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Nie ma takiego ćwiczenia w jednostce (nr 2).' }) });
        st.ren = { week: e.week, day: e.day, order: x.order, to: x.name }; out = { ok: true, result: { n: 1, weeks: [e.week], rows: [], ren: [{ order: x.order, from: 'Wiosłowanie hantlą', to: x.name, sets: 3, skipped: 0 }], warn: [], unknown: [] } }; } else
      if (/błąd/.test(e.unote || '')) out = { ok: false, error: 'Ta jednostka jest już zrobiona (albo klient zaczął ją zapisywać) – zmiany tylko w niezrobionych.' };
      else out = { ok: true, result: { n: e.ex.reduce((a, o) => a + Object.keys(o).length - 1, 0) + (e.unote !== undefined ? 1 : 0), weeks: [e.week],
        rows: e.ex.map(o => ({ week: e.week, day: e.day, order: o.order, f: Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'order').map(([k, v]) => [k, /^\d+([.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : v])) }))
          .concat(e.unote !== undefined ? [{ week: e.week, day: e.day, order: 1, f: { unote: e.unote } }] : []) } }; }
    else if (b.fn === 'trBlokPlan') { await new Promise(res => setTimeout(res, 150)); const o = b.args[1];
      out = opt.ai === false ? { ok: false, error: 'Szkic AI nie jest jeszcze włączony: wklej klucz Claude API w panelu → Ustawienia (klucz z console.anthropic.com).' } : { ok: true, result: blokPlan(o) }; }
    else if (b.fn === 'trBlokWczytaj') { await new Promise(res => setTimeout(res, 100)); out = { ok: true, result: { status: 'OK', text: 'Wczytano blok B3: ' + new Set(b.args[1].map(r => r.tydzien + r.jednostka)).size + ' jednostek. Import: OK. Klient widzi plan w aplikacji.' } }; }
    else if (b.fn === 'trImport') { await new Promise(res => setTimeout(res, 80)); const a = b.args[1];
      if (a.mode === 'stan') out = { ok: true, result: { prev: st.imp || null } };
      else if (a.mode === 'podglad') out = { ok: true, result: { match: Object.fromEntries(a.names.map(n => [n, { 'Squat (Barbell)': 'Back Squat', 'Bench Press (Dumbbell)': 'Dumbbell Bench Press' }[n] || ''])), taken: a.dates.filter(d => d === '2026-03-05'), prev: st.imp || null } };
      else if (a.mode === 'wczytaj') { const ds = a.workouts.map(w => w.date).sort(); st.imp = { n: a.workouts.length, first: ds[0], last: ds[ds.length - 1], src: 'Hevy' };
        out = { ok: true, result: { units: a.workouts.length, sets: a.workouts.reduce((x, w) => x + w.ex.reduce((y, e) => y + e.sets.length, 0), 0), prev: st.imp } }; }
      else { const n = st.imp ? st.imp.n : 0; st.imp = null; out = { ok: true, result: { units: n } }; } }
    else out = { ok: false, error: 'Nieznana funkcja: ' + b.fn };
    if (b.fn === 'trKlient' && st.ren && out.ok) { const z = st.ren, d = out.result;
      d.plan.forEach(q => { if (q.week === z.week && q.day === z.day && q.order === z.order) q.name = z.to; }); d.logs.forEach(l => { if (l.tydzien === z.week && l.jednostka === z.day && l.nr_cw === z.order) l.cwiczenie = z.to; }); }
    await r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(out) });
  });
  await ctx.route('https://accounts.google.com/**', r => r.fulfill({ status: 200, headers: { 'Content-Type': 'text/javascript' }, body: GSI }));
  await ctx.route('https://www.googleapis.com/drive/v3/files/**', r => {               // Dysk: rozmiar i film, bilet w nagłówku, kawałki (Range)
    const u = new URL(r.request().url()), id = decodeURIComponent(u.pathname.split('/').pop()), h = r.request().headers();
    const tok = h.authorization ? h.authorization.replace(/^Bearer /, '') : '';      // jak prawdziwy Dysk: bilet tylko w nagłówku, nie w adresie
    st.drive = (st.drive || []).concat([{ id, tok, alt: u.searchParams.get('alt'), range: h.range || '' }]);
    const cors = { 'Access-Control-Allow-Origin': '*' };
    if (tok !== 'tok-film' || (opt.mediaExpired && u.searchParams.get('alt') === 'media' && !st.fresh)) return r.fulfill({ status: 401, headers: cors, body: '' });
    if (opt.film404) return r.fulfill({ status: 404, headers: cors, body: '' });
    if (opt.sniff && /^bytes=0-\d+$/.test(h.range || '')) return r.fulfill({ status: 206, headers: { ...cors, 'Content-Type': 'video/mp4' }, body: opt.sniff });   // początek pliku do odczytu formatu
    if (u.searchParams.get('alt') !== 'media') return r.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ size: String(opt.filmSize || (opt.film || FILM).length), mimeType: 'video/webm' }) });
    const m = /bytes=(\d+)-(\d*)/.exec(h.range || ''), F = opt.film || FILM;
    if (!m) return r.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes', 'Content-Length': String(F.length) }, body: F });
    const a = Number(m[1]), b = m[2] ? Math.min(Number(m[2]), F.length - 1) : F.length - 1;
    return r.fulfill({ status: 206, headers: { ...cors, 'Content-Type': 'video/webm', 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes ' + a + '-' + b + '/' + F.length, 'Content-Length': String(b - a + 1) }, body: F.subarray(a, b + 1) });
  });
  await ctx.route('https://www.googleapis.com/upload/drive/v3/files**', async r => {   // wysyłka filmu z panelu prosto na Dysk (sesja resumable)
    const h = r.request().headers(), m = /bytes (\d+)-(\d+)\/(\d+)/.exec(h['content-range'] || ''), cors = { 'Access-Control-Allow-Origin': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'PUT', 'Access-Control-Allow-Headers': 'content-range' } });
    (st.put = st.put || []).push(h['content-range']);
    if (!m) return r.fulfill({ status: 400, headers: cors, body: '' });
    if (Number(m[2]) + 1 < Number(m[3])) return r.fulfill({ status: 308, headers: cors, body: '' });
    return r.fulfill({ status: 200, headers: { ...cors, 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'wgfilm', webViewLink: 'https://drive.google.com/file/d/wgfilm/view' }) });
  });
  await ctx.route('https://drive.google.com/**', r => r.fulfill({ status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: '<body style="margin:0;background:#222;color:#bbb;font:14px sans-serif;display:grid;place-items:center;height:100vh">podgląd filmu (atrapa)</body>' }));
  const exp = Math.floor(Date.now() / 1000) + 3600;
  if (opt.noPic) await ctx.addInitScript(() => { for (const k of ['videoWidth', 'videoHeight']) Object.defineProperty(HTMLVideoElement.prototype, k, { get: () => 0 }); });
  await ctx.addInitScript(([j, tok]) => { window.__jwt = j; if (tok) try { localStorage.setItem('tr_tok', j); } catch (e) {} }, [JWT(exp), !!opt.loggedIn]);
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  // blokada obcych skryptów (CSP w trener.html): każde jej naruszenie to błąd testu, żeby nowy adres zewnętrzny nie przepadł po cichu
  p.on('console', m => { if (/Content Security Policy/i.test(m.text())) p.errors.push(m.text()); });
  p.st = st;
  return { ctx, p };
}
/** czeka na n wywołań funkcji serwera (nie stały czas: pod obciążeniem CI zapytanie dochodzi później) → wywołania {fn, args} */
const callsOf = async (calls, fn, n = 1, ms = 5000) => {
  for (const t0 = Date.now(); ;) {
    const c = calls.filter(x => x.fn === fn); if (c.length >= n) return c;
    if (Date.now() - t0 > ms) assert.fail(fn + ': ' + c.length + ' z ' + n + ' wywołań po ' + ms + ' ms');
    await new Promise(z => setTimeout(z, 20));
  }
};
const shot = async (p, name) => { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, name), fullPage: true }); };

test('panel: ładowanie = szkic ekranu bez napisów, inicjały od razu, pasek postępu nad górnym paskiem (18.12)', async () => {
  const calls = []; let go; const pulWait = new Promise(r => { go = r; });
  const { ctx, p } = await page(calls, { loggedIn: true, pulWait, vp: { width: 390, height: 844 } });
  await p.goto(base + 'trener.html');
  await p.waitForSelector('.ld .sk-p');
  assert.equal(await p.locator('#main .sk-p').count(), 3, 'trzy karteczki na „Dziś”');
  assert.equal(await p.evaluate(() => [...document.querySelectorAll('#main *')].filter(e => !e.closest('.vh') && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).length), 0, 'bez widocznych napisów pod szkicem');
  assert.equal(await p.locator('.ld [role=status]').textContent(), 'Wczytuję dane');
  assert.equal(await p.locator('#av').textContent(), 'T', 'inicjały z biletu przed danymi');
  assert.equal(await p.evaluate(() => document.elementFromPoint(100, 1).id), 'busy', 'pasek postępu nad górnym paskiem');
  await shot(p, 'trener-ladowanie-telefon.png');
  go();
  await p.waitForSelector('.r5');
  assert.equal(await p.locator('.ld').count(), 0);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: logowanie przyciskiem Google → ekran Dziś (liczby, kto dziś trenuje, co wymaga uwagi, klienci)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base + 'trener.html');
  await p.waitForSelector('#fake-g');
  assert.equal(await p.isVisible('#app'), false);
  assert.deepEqual(calls.map(c => c.fn), ['trConfig']);           // przed zalogowaniem tylko konfiguracja
  assert.equal(await p.evaluate(() => window.__gcfg.client_id), 'test.apps.googleusercontent.com');
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_dev')), null);
  await p.click('#fake-g');
  await p.waitForSelector('.r5');
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_dev')), '1');   // urządzenie trenera: aplikacja pokaże „Panel trenera”
  assert.equal(await p.getAttribute('#mine', 'href'), './');                   // „Mój trening” = aplikacja z kluczem zapamiętanym w telefonie
  const pul = calls.find(c => c.fn === 'trPulpit');
  assert.ok(pul.token && pul.token.split('.').length === 3, 'bilet idzie z każdym zapytaniem');
  assert.equal(pul.key, undefined, 'panel nie używa klucza klienta');
  const txt = await p.textContent('#main');
  assert.match(txt, /Dziś/);
  assert.match(txt, /2 \/ 9\s*treningów w tym tygodniu/);
  assert.match(txt, /Dziś na sali/);
  // „Dziś na sali”: post-ity w kolorze klienta; w trakcie (pasek serii) i czeka → „▶ Prowadź” (aplikacja w trybie trenera, ta jednostka), zrobiony → sesja
  assert.deepEqual(await p.$$eval('.r5', a => a.map(x => [x.querySelector('b').textContent, x.querySelector('strong').textContent, x.querySelector('.stc').textContent, x.querySelector('.sb').textContent.trim(), x.querySelector('.sb').getAttribute('href')])), [
    ['Celina', 'Góra', 'trwa · 3 z 12 serii', 'Prowadź', './?prowadz=celina&j=8%7CT2'],
    ['Ania', 'Góra', '5 ćwiczeń', 'Prowadź', './?prowadz=ania&j=12%7CT2'],
    ['Bartek', 'FBW', 'zrobione, 55 min, RPE 8', 'Sesja', '#k/bartek/sesje']]);
  assert.equal(await p.$$eval('.r5 .pb', a => a.length), 1);
  assert.deepEqual(await p.$$eval('.r5 .sb', a => a.map(x => x.classList.contains('acc'))), [true, false, false]);   // jeden główny na ekranie: pierwszy do poprowadzenia
  assert.equal(await p.getAttribute('.r5[data-dz^="ania|"]', 'style'), '--c:var(--k0)');   // kolor klienta jak w Kalendarzu
  // „Do zrobienia”: czerwony sygnał, filmy, koniec planu, bloki do zamknięcia w jednej sprawie; kwadrat odhacza i zapisuje na serwerze (trOdhacz)
  const todo = await p.$$eval('.todo2 .ck .tx span', a => a.map(x => x.textContent));
  assert.deepEqual(todo, ['Ból 5/10 kolano', '2 filmy bez komentarza', 'Plan kończy się za 5 dni', 'Zamknąć 1 blok']);
  assert.deepEqual(await p.$$eval('.todo2 .ckg', a => a.map(x => [x.querySelector('h3').textContent, x.querySelectorAll('.ck').length])), [['Ania', 2], ['Bartek', 1], ['Bloki', 1]]);
  assert.match(await p.textContent('.todo2 h2'), /zostało 4 z 4/);
  await p.click('.todo2 [data-ck^="film|"]');
  assert.match(await p.textContent('.todo2 h2'), /zostało 3 z 4/);
  assert.equal(await p.getAttribute('.todo2 [data-ck^="film|"]', 'aria-pressed'), 'true');
  const odh = (await waitCalls(calls, 'trOdhacz', 1))[0].args;
  assert.deepEqual(odh, ['film|Ania: 2 filmy bez komentarza', true, ['sig|Ania: ból 5/10 kolano', 'film|Ania: 2 filmy bez komentarza', 'blok|Bartek: plan kończy się za 5 dni', 'blok|1']]);
  // „Odpisali”: karteczki z odpowiedziami klientów
  assert.deepEqual(await p.$$eval('.rp .post', a => a.map(x => x.querySelector('b').textContent)), ['Ania', 'Bartek']);
  assert.equal(await p.textContent('#n-filmy'), '2');
  assert.equal(await p.getAttribute('#nav a[data-v="dzis"]', 'aria-current'), 'page');
  assert.equal(await p.$('#rail-kl'), null, 'lista klientów zniknęła z menu (4.12): klienta otwiera się z Klientów');
  assert.equal(await p.$('table.kl'), null, 'tabela klientów jest na ekranie Klienci');
  assert.match(await p.textContent('#at'), /^podsumowania z /);
  assert.match(await p.textContent('#at-r'), /^odświeżone \d\d:\d\d$/);   // dwie godziny (U13 przeglądu UX 3.12)
  assert.equal(await p.textContent('#av'), 'T');                 // inicjał z biletu (atrapa ma tylko adres)
  await shot(p, 'trener-pulpit-jasny.png');
  // odświeżenie strony: bilet zapamiętany, bez ponownego logowania
  await p.waitForTimeout(150);   // odpowiedź trOdhacz (atrapa: 80 ms)
  await p.reload(); await p.waitForSelector('.r5');
  assert.equal(await p.isVisible('#login'), false);
  // odhaczenie przeżyło odświeżenie (z trPulpit.odhaczone); drugie dotknięcie cofa
  assert.match(await p.textContent('.todo2 h2'), /zostało 3 z 4/);
  assert.equal(await p.getAttribute('.todo2 [data-ck^="film|"]', 'aria-pressed'), 'true');
  await p.click('.todo2 [data-ck^="film|"]');
  assert.match(await p.textContent('.todo2 h2'), /zostało 4 z 4/);
  assert.equal((await waitCalls(calls, 'trOdhacz', 2))[1].args[1], false);
  // przeliczenie
  await p.click('#recalc'); await p.waitForFunction(() => /09:30|10:30/.test(document.querySelector('#at').textContent));
  // stary adres pulpitu prowadzi do ekranu Dziś
  await p.goto(base + 'trener.html#pulpit'); await p.waitForSelector('.r5');
  assert.ok(calls.some(c => c.fn === 'trPrzelicz'));
  // wylogowanie
  await p.click('#logout'); await p.waitForSelector('#login:not([hidden])');
  assert.match(await p.textContent('#login-msg'), /Wylogowano/);
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_tok')), null);
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_dev')), '1');   // przycisk w aplikacji zostaje po wylogowaniu
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: karta klienta (przegląd, sesje, bloki, dyspozycja)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html#klienci'); await p.waitForSelector('table.kl');
  assert.equal(await p.$$eval('.heat i', a => a.length), 48);    // obciążenie: 4 klientów × 12 tygodni
  await p.click('table.kl a.who[href="#k/ania"]');               // imię otwiera kartę klienta
  await p.waitForSelector('.tabs');
  assert.equal(calls.find(c => c.fn === 'trKlient').args[0], 'ania');
  let txt = await p.textContent('#main');
  assert.match(txt, /Blok B2 · tydz\. 6 z 6 · PRO/);
  // nagłówek: sygnały z Przeglądu i dyspozycja jako pigułki, „Prowadź trening” z najbliższą niezrobioną jednostką
  assert.deepEqual(await p.$$eval('.kpl .pill', a => a.map(x => x.textContent)), ['ból 5/10 kolano', '2 serie FAIL', 'dyspozycja: uwaga']);
  assert.equal((await p.textContent('.kgo')).trim(), 'Prowadź trening');
  assert.deepEqual(await p.$$eval('.tabs a', a => a.map(x => x.textContent)), ['Przegląd', 'Plan', 'Sesje', 'Bloki', 'Dyspozycja', 'Ustawienia', 'Filmy · 2']);
  assert.equal(await p.getAttribute('.tabs a[data-kf]', 'href'), '#filmy/ania');
  assert.deepEqual(await p.$$eval('.stats .st', a => a.map(x => x.textContent)), ['1/2ten tydzień', '5/10ból, kolano', '1140sRPE, za dużo', '1,6 ttonaż −22%', 'Uwagadyspozycja 17.11']);  // −22%: ✖ poza tonażem (15.12)
  assert.match(await p.getAttribute('.stats .st:nth-child(3)', 'title'), /ACWR 1,3/);
  // frekwencja 8 tygodni (tyg. 5–12): opuszczony tyg. 5 T2, czwartek tyg. 12 jeszcze przed klientem; 4 tygodnie bez braków
  assert.match(await p.textContent('#att .atn'), /^93%14 z 15 treningów z planu · 8 tyg\.ostatnie 4 tyg\.: 100% \(7 z 7\)$/);
  assert.equal(await p.textContent('#att .atb'), 'Blok B2 · tydz. 6 z 6');
  assert.equal(await p.getAttribute('#att .hq', 'href'), '#pomoc/frekwencja');
  assert.match(await p.getAttribute('#att', 'class'), /lv-ok/);
  assert.deepEqual(await p.$$eval('#att .atw li b', a => a.map(x => x.textContent)), ['1/2', '2/2', '2/2', '2/2', '2/2', '2/2', '2/2', '1/2']);
  assert.equal(await p.$$eval('#att .atw li:first-child i.m', a => a.length), 1);
  assert.equal(await p.getAttribute('#att .atw li.now', 'aria-label'), 'ten tydzień: 1 z 2 z planu');
  // ostatnie sesje w skrócie: ten sam ciężar = sama ocena, uwaga klienta pod spodem
  assert.equal(await p.$$eval('.sr', a => a.length), 5);
  assert.match(await p.textContent('.sr'), /wt 17\.11 · T1 Nogi\s*55 min · RPE 8 · ból 5 kolano\s*Przysiad tylny 84×5 @7,5\s+· @8 · @8,5\s*Kolano po przysiadach/);
  assert.match(txt, /Wszystkie 22 ›/);
  assert.match(await p.textContent('.sg'), /Przysiad tylny\s*od 01\.09: \+27,5 kg\s*105 kg/);
  assert.equal(await p.$$eval('svg.ch', a => a.length), 2);      // tonaż i masa ciała (cfg.body); siła jako małe wykresy w wierszach
  await shot(p, 'trener-klient-jasny.png');
  await p.click('.tabs a[href$="/sesje"]'); await p.waitForSelector('details.ses');
  txt = await p.textContent('#main');
  assert.match(txt, /Sesje \(22\)/);                             // 12 tygodni × 2 − opuszczona − jutrzejsza
  assert.match(txt, /Bardzo równe serie/);
  assert.equal(await p.$$eval('details.ses[open]', a => a.length), 1);
  await p.click('.tabs a[href$="/bloki"]'); await p.waitForFunction(() => /Wnioski \(tylko Ty\)/.test(document.querySelector('#main').textContent));
  txt = await p.textContent('#main');
  assert.match(txt, /Blok B2[\s\S]*Wnioski \(tylko Ty\)[\s\S]*Szkic AI[\s\S]*Blok B1[\s\S]*Dobra adaptacja/);
  await p.click('.tabs a[href$="/dyspozycja"]'); await p.waitForSelector('#main table');
  assert.match(await p.textContent('#main'), /Uwaga\s*32,5 cm/);
  assert.equal(calls.filter(c => c.fn === 'trKlient').length, 1, 'karta pobrana raz, zakładki bez nowych zapytań');
  // klient, którego serwer nie zna: błąd i „Spróbuj ponownie”, bez wylogowania
  await p.goto(base + 'trener.html#k/nikt'); await p.waitForSelector('[data-retry]');
  assert.match(await p.textContent('#main'), /Nie ma klienta: nikt/);
  assert.equal(await p.isVisible('#login'), false);
  assert.deepEqual(p.errors, []);
  // link „▶ Prowadź” z karty w Claude: #prowadz/<id>/<tydzień>|<jednostka> → aplikacja z tą jednostką
  await p.goto(base + 'trener.html#prowadz/ania/12%7CT2'); await p.waitForURL(/\?prowadz=ania&j=12%7CT2/);
  await ctx.close();
});

test('panel: filmy bez komentarza i bloki do zamknięcia', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, filmSize: 87 * 1048576 });
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('.vi');
  assert.equal(await p.$$eval('.vi', a => a.length), 2);
  assert.equal(await p.$('.pv'), null);                                             // komputer / tablet: lista, film dopiero w oknie po dotknięciu
  assert.equal((p.st.drive || []).length, 0);                                       // nic nie pobrane przed otwarciem
  await p.click('.vi:nth-child(1)'); await p.waitForSelector('.vwin .vwh');
  await p.waitForSelector('.pv[data-file="film1"] video');
  assert.match(await p.getAttribute('.pv video', 'src'), /^(blob:|film-strumien\/film1\?t=tok-film$)/);   // film z Dysku, nie okienko Dysku
  await p.waitForFunction(() => document.querySelector('#pvv').duration > 1);
  assert.match(await p.textContent('#main'), /plik 87 MB/);                          // rozmiar pliku z Dysku
  assert.match(await p.textContent('#main'), /Komentarz klienta\s*Ostatnie powtórzenie wolne/);
  assert.match(await p.textContent('.vwh'), /Film 1 z 2/);
  await p.click('.vwh [data-vgo="1"]');                                              // ‹ › w oknie
  await p.waitForSelector('.pv[data-file="film2"] video');
  const meta = p.st.drive.filter(d => d.alt !== 'media'), media = p.st.drive.filter(d => d.alt === 'media');
  assert.deepEqual(meta.map(d => [d.id, d.tok]), [['film1', 'tok-film'], ['film2', 'tok-film']]);   // przed filmem tylko pytanie o rozmiar
  assert.ok(media.some(d => d.id === 'film1') && media.every(d => d.tok === 'tok-film'));
  assert.equal(calls.filter(c => c.fn === 'trFilm').length, 1);                     // bilet pobrany raz na kilka filmów
  await p.keyboard.press('Escape'); await p.waitForSelector('.vwin', { state: 'detached' });   // Esc zamyka okno
  await p.click('[data-vall="1"]');
  assert.equal(await p.$$eval('.vi', a => a.length), 4);
  await p.click('.vi:nth-child(3)');
  assert.match(await p.textContent('.kom'), /0:04 łokcie za szeroko/);                // komentarz z Dysku osobno, tylko do odczytu
  assert.match(await p.textContent('#main'), /Z komentarzy na Dysku/);
  assert.equal(await p.inputValue('#kf-txt'), '');
  assert.match(await p.textContent('#main'), /45 kg × 6 · RPE 9 · nieudana/);
  await shot(p, 'trener-filmy-jasny.png');
  // filmy jednego klienta
  await p.click('.vwh [data-vx]'); await p.waitForSelector('.vwin', { state: 'detached' });   // ✕ zamyka okno
  await p.goto(base + 'trener.html#filmy/bartek'); await p.waitForSelector('.vi');
  assert.equal(await p.$$eval('.vi', a => a.length), 1);
  assert.match(await p.textContent('#main'), /60 kg × 1 · ocena S/);
  await p.goto(base + 'trener.html#bloki'); await p.waitForSelector('#main table');
  assert.match(await p.textContent('#main'), /Bartek\s*B1.*skończony/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: wygasły bilet wraca do logowania, brak konfiguracji = instrukcja', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  p.st.authFail = 1;
  await p.goto(base + 'trener.html'); await p.waitForSelector('#login:not([hidden])');
  assert.match(await p.textContent('#login-msg'), /bilet wygasł/);
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_tok')), null);
  await p.waitForSelector('#fake-g'); await p.click('#fake-g');
  await p.waitForSelector('.r5');
  await ctx.close();
  const c2 = await page([], { ready: false });
  await c2.p.goto(base + 'trener.html'); await c2.p.waitForFunction(() => /skonfigurowany/.test(document.querySelector('#login-msg').textContent));
  assert.match(await c2.p.textContent('#login-msg'), /Ustaw panel trenera/);
  await c2.ctx.close();
});

test('panel: zrzuty w ciemnym motywie i na telefonie', async () => {
  for (const [scheme, vp, sfx] of [['light', null, 'jasny'], ['dark', null, 'ciemny'], ['light', { width: 390, height: 844 }, 'telefon-jasny'], ['dark', { width: 390, height: 844 }, 'telefon-ciemny']]) {
    const { ctx, p } = await page([], { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html'); await p.waitForSelector('.r5');
    await shot(p, 'trener-pulpit-' + sfx + '.png');
    await p.goto(base + 'trener.html#k/ania'); await p.waitForSelector('.tabs');
    await shot(p, 'trener-klient-' + sfx + '.png');
    await p.goto(base + 'trener.html#k/ania/plan'); await p.waitForSelector('.pu, .pgg');
    await shot(p, 'trener-plan-' + sfx + '.png');
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Plan bez przewijania w bok na telefonie');
    await p.goto(base + 'trener.html#k/ania'); await p.waitForSelector('.kgo');
    assert.match(await p.textContent('#k-cialo'), /Ciało · ostatni pomiar[\s\S]*Masa ciała 66,8 kg · −1,6 od [\s\S]*Talia 74,5 cm · −1,5 od[\s\S]*Udo 55 cm/);
    assert.equal(await p.$$eval('#k-cialo svg', s => s.length), 1);
    assert.equal(await p.getAttribute('.kgo', 'href'), './?prowadz=ania');   // „▶ Prowadź trening” w karcie klienta: bez narzucania jednostki z planu
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'bez przewijania w bok na telefonie');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel na tablecie (iPad w pionie 820 px): wąskie menu z ikonami, „Dziś trenują” na całą szerokość, bez przewijania w bok', async () => {
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], { loggedIn: true, scheme, vp: { width: 820, height: 1180 } });
    await p.goto(base + 'trener.html'); await p.waitForSelector('.r5');
    const aw = await p.$eval('aside', a => a.getBoundingClientRect().width);
    assert.ok(aw >= 90 && aw <= 100, 'wąskie menu: ' + aw);
    assert.equal(await p.isVisible('#rail-kl'), false);                 // lista klientów tylko na ekranie Klienci
    assert.equal(await p.isVisible('.bnav'), false);
    assert.ok(await p.isVisible('#logout'));                            // całe menu mieści się na wysokości ekranu
    // „Dziś na sali” na całą szerokość kartki, nad „Do zrobienia”; przycisk „Prowadź” w jednej linii
    const tr = await p.$eval('.r5g', e => e.getBoundingClientRect()), main = await p.$eval('#main', e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { width: r.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) }; });
    assert.ok(tr.width > main.width - 4, 'Dziś na sali na całą szerokość: ' + tr.width + ' / ' + main.width);
    assert.ok(tr.bottom <= await p.$eval('.todo2', e => e.getBoundingClientRect().top) + 1, 'Dziś na sali nad Do zrobienia');
    const b = await p.$eval('.r5 .sb', e => e.getBoundingClientRect());
    assert.ok(b.height >= 44 && b.height < 70, 'Prowadź w jednej linii: ' + b.height);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'bez przewijania w bok');
    await shot(p, 'trener-tablet-pion-' + scheme + '.png');
    // menu chowane jak w Claude: przycisk w menu, potem pływający; wybór zostaje po przeładowaniu
    await p.click('#mtg'); assert.equal(await p.isVisible('aside'), false); assert.ok(await p.isVisible('#mopen'));
    assert.ok(await p.$eval('#main', e => e.getBoundingClientRect().left) < 60);
    await p.reload(); await p.waitForSelector('.r5'); assert.equal(await p.isVisible('aside'), false);
    await p.click('#mopen'); assert.ok(await p.isVisible('aside')); assert.equal(await p.isVisible('#mopen'), false);
    // Filmy: film w oknie, w pionie komentarz pod filmem
    await p.goto(base + 'trener.html#filmy'); await p.click('.vi'); await p.waitForSelector('.vwin .pv video');
    const w = await p.$eval('.vwin', e => e.getBoundingClientRect()), pv = await p.$eval('.vwin .pv', e => e.getBoundingClientRect()), kf = await p.$eval('.vwin #kfw', e => e.getBoundingClientRect());
    assert.ok(w.width > 760 && pv.width > 700 && kf.top > pv.bottom, 'okno filmu na całą szerokość, komentarz pod filmem');
    await shot(p, 'trener-tablet-film-' + scheme + '.png');
    await p.keyboard.press('Escape');
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Kalendarz bez przewijania w bok');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel na telefonie: pasek u góry i menu na dole, „Więcej” z wylogowaniem, puste filmy bez powtórzonego komunikatu', async () => {
  const { ctx, p } = await page([], { loggedIn: true, vp: { width: 390, height: 844 }, scheme: 'dark' });
  await p.route('**/macros/**', r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
    body: JSON.stringify({ ok: true, result: Object.assign({}, PULPIT, { videos: [] }) }) }));
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('.vids');
  assert.equal(await p.isVisible('aside'), false);                // na telefonie bez menu z boku: pasek u góry i menu na dole
  const h = await p.$eval('.ab', a => a.getBoundingClientRect().height);
  assert.ok(h < 70, 'pasek ma ' + h + ' px');
  assert.equal(await p.getAttribute('#bnav a[data-v="filmy"]', 'aria-current'), 'page');
  assert.equal((await p.textContent('#main')).match(/Brak filmów/g).length, 1);
  await shot(p, 'trener-filmy-puste-telefon-ciemny.png');
  // „Więcej”: bloki, ustawienia, mój trening, przeliczenie, wylogowanie (avatar u góry prowadzi tu samo)
  await p.click('#bnav a[data-v="wiecej"]'); await p.waitForSelector('#logout-w');
  assert.equal(await p.getAttribute('#av', 'href'), '#wiecej');
  assert.match(await p.textContent('#main'), /Bloki do zamknięcia\s*1[\s\S]*Ustawienia[\s\S]*Mój trening[\s\S]*Przelicz dane teraz[\s\S]*Wyloguj/);
  await p.click('.mo a[href="#bloki"]'); await p.waitForSelector('#main table');
  assert.equal(await p.getAttribute('#bnav a[data-v="wiecej"]', 'aria-current'), 'page');
  await p.click('#bnav a[data-v="wiecej"]'); await p.click('#logout-w'); await p.waitForSelector('#login:not([hidden])');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: komentarz do sesji ze szkicem AI (szkic, poprawka „Krócej”, zapis, edycja) i bez klucza AI', async () => {
  for (const scheme of ['light', 'dark']) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme });
    await p.goto(base + 'trener.html#k/ania/sesje'); await p.waitForSelector('details.ses[open] .kedit textarea');
    const box = 'details.ses[open] .kedit';
    assert.equal(await p.$(box + ' .aiflag'), null);
    await p.click(box + ' button.ai');
    await p.waitForSelector(box + ' .aiflag');
    const sz = calls.find(c => c.fn === 'trSzkic');
    assert.deepEqual(sz.args.slice(0, 3), ['ania', 12, 'T1']);                 // ostatnia sesja: tydz. 12, T1
    assert.deepEqual(sz.args[3], { tweak: '', draft: '' });
    assert.match(await p.inputValue(box + ' textarea'), /^Przysiad 84 kg/);
    assert.match(await p.textContent(box), /koszt szkicu 0,024 \$ · dziś 1 z 30/);
    assert.equal(calls.filter(c => c.fn === 'trKomentarz').length, 0);          // szkic nie trafia do klienta bez „Zapisz”
    if (scheme === 'light') await shot(p, 'trener-szkic-ai-jasny.png'); else await shot(p, 'trener-szkic-ai-ciemny.png');
    // ręczna poprawka zostaje w szkicu wysyłanym do „Krócej”
    await p.fill(box + ' textarea', 'Mój poprawiony szkic.');
    await p.click(box + ' .chip[data-t="krocej"]');
    await p.waitForFunction(b => /^Krótko:/.test(document.querySelector(b + ' textarea').value), box);
    assert.deepEqual(calls.filter(c => c.fn === 'trSzkic')[1].args[3], { tweak: 'krocej', draft: 'Mój poprawiony szkic.' });
    await p.fill(box + ' textarea', '  Dobra sesja, kolano obserwujemy.  ');
    await p.click(box + ' button[data-k="save"]');
    await p.waitForSelector(box + ' .saved');
    assert.deepEqual(calls.find(c => c.fn === 'trKomentarz').args, ['ania', 12, 'T1', '  Dobra sesja, kolano obserwujemy.  ']);
    assert.equal(await p.textContent(box + ' .kom'), 'Dobra sesja, kolano obserwujemy.');
    if (scheme === 'light') await shot(p, 'trener-komentarz-zapisany.png');
    await p.click(box + ' button[data-k="edit"]');
    assert.equal(await p.inputValue(box + ' textarea'), 'Dobra sesja, kolano obserwujemy.');
    await p.click(box + ' button[data-k="cancel"]');
    await p.waitForSelector(box + ' .kom');
    // sesja z komentarzem w danych: od razu tekst i „Edytuj”
    await p.click('details.ses:has-text("tydz. 10 · T1") summary');
    assert.match(await p.textContent('details.ses:has-text("tydz. 10 · T1") .kedit .kom'), /Bardzo równe serie/);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // telefon i brak klucza Claude API: czytelny komunikat w polu, bez zgubienia tekstu
  const { ctx, p } = await page([], { loggedIn: true, ai: false, vp: { width: 390, height: 844 }, scheme: 'dark' });
  await p.goto(base + 'trener.html#k/ania/sesje'); await p.waitForSelector('details.ses[open] .kedit textarea');
  await p.fill('details.ses[open] .kedit textarea', 'Mój tekst');
  await p.click('details.ses[open] .kedit button.ai');
  await p.waitForSelector('details.ses[open] .kedit .err');
  assert.match(await p.textContent('details.ses[open] .kedit .err'), /panelu → Ustawienia/);
  assert.ok(await p.$('details.ses[open] .kedit .err a[href="#ustawienia"]'));     // link prosto do wklejenia klucza
  assert.equal(await p.inputValue('details.ses[open] .kedit textarea'), 'Mój tekst');
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  await p.$eval('details.ses[open] .kedit', e => e.scrollIntoView());
  await p.screenshot({ path: path.join(SCREENS, 'trener-szkic-ai-telefon-ciemny.png') });
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // sesja bez zapisanych serii (klient tylko kliknął „Zakończ”): bez przycisku AI, więc bez zapytania i opłaty; komentarz da się zapisać
  const c2 = [], s2 = await page(c2, { loggedIn: true, noSets: true });
  await s2.p.goto(base + 'trener.html#k/ania/sesje'); await s2.p.waitForSelector('details.ses[open] .kedit textarea');
  assert.equal(await s2.p.$('details.ses[open] .kedit button.ai'), null);
  assert.match(await s2.p.textContent('details.ses[open] .kedit .hint'), /Brak zapisanych serii, więc bez szkicu AI/);
  assert.ok(await s2.p.$('details.ses[open] .kedit button[data-k="save"]'));
  assert.equal(c2.filter(c => c.fn === 'trSzkic').length, 0);
  assert.deepEqual(s2.p.errors, []);
  await s2.ctx.close();
  // serie nagrane albo wpisane bez ✓ (np. boje z filmem): widać je na szaro z objaśnieniem, a szkic AI jest dostępny
  const s3 = await page([], { loggedIn: true, unticked: true });
  await s3.p.goto(base + 'trener.html#k/ania/sesje'); await s3.p.waitForSelector('details.ses[open] .kedit textarea');
  assert.ok(await s3.p.$('details.ses[open] .kedit button.ai'));
  assert.ok((await s3.p.$$('details.ses[open] .sets .nd')).length >= 3);
  assert.match(await s3.p.textContent('details.ses[open]'), /s\. 1 ,[\s\S]*klient nagrał albo wpisał serię, ale jej nie odhaczył/);
  await s3.p.goto(base + 'trener.html#k/ania/przeglad'); await s3.p.waitForSelector('.sr .sx .nd');   // szare też w skrócie sesji w Przeglądzie
  assert.deepEqual(s3.p.errors, []);
  await s3.ctx.close();
});

test('panel: nazwa sesji (✎ przy nagłówku → trTytul, Enter zapisuje, Esc anuluje)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme }, vp ? { vp } : {}));
    await p.goto(base + 'trener.html#k/ania/sesje'); await p.waitForSelector('details.ses[open] .kedit textarea');
    const ses = 'details.ses:has-text("tydz. 11 · T2")', ren = '.sesw:has(' + ses + ') > .sren';   // ✎ obok <details>, nie w <summary>
    assert.equal(await p.$eval(ses, d => d.open), false);
    await p.click(ren);                                                // ✎ otwiera sesję i pole z obecną nazwą, bez zwijania
    await p.waitForSelector(ses + '[open] .snm input:focus');
    assert.equal(await p.inputValue(ses + ' .snm input'), 'Góra');
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await p.fill(ses + ' .snm input', '  Trening   personalny 2 ');
    await p.$eval(ses + ' .snm', e => e.scrollIntoView({ block: 'center' }));
    await p.screenshot({ path: path.join(SCREENS, vp ? 'trener-nazwa-sesji-telefon-ciemny.png' : 'trener-nazwa-sesji-jasny.png') });
    await p.click(ses + ' .snm [data-sn="save"]');
    await p.waitForSelector(ses + ' .snm', { state: 'detached' });
    assert.deepEqual(calls.find(c => c.fn === 'trTytul').args, ['ania', { week: 11, day: 'T2', title: 'Trening personalny 2' }]);
    assert.match(await p.textContent(ses + ' summary b'), /tydz\. 11 · T2 · Trening personalny 2$/);
    assert.equal(await p.$eval(ses, d => d.open), true);
    // Esc zamyka pole bez zapisu; za długa nazwa = komunikat serwera w polu
    await p.click(ren); await p.waitForSelector(ses + ' .snm input:focus');
    assert.equal(await p.inputValue(ses + ' .snm input'), 'Trening personalny 2');
    await p.keyboard.press('Escape'); await p.waitForSelector(ses + ' .snm', { state: 'detached' });
    await p.click(ren); await p.waitForSelector(ses + ' .snm input:focus');
    await p.$eval(ses + ' .snm input', i => { i.removeAttribute('maxlength'); });
    await p.fill(ses + ' .snm input', 'x'.repeat(41)); await p.keyboard.press('Enter');
    await p.waitForSelector(ses + ' .snm .err');
    assert.match(await p.textContent(ses + ' .snm .err'), /40 znaków/);
    assert.equal(calls.filter(c => c.fn === 'trTytul').length, 2);
    // nowa nazwa także w „Ostatnie sesje” w Przeglądzie
    await p.click('.tabs a[href$="/przeglad"]'); await p.waitForSelector('.sr');
    assert.match(await p.textContent('.sr:has-text("T2")'), /Trening personalny 2/);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: mało miejsca na Dysku = czerwony wpis w „Wymaga uwagi” z linkiem do Ustawień', async () => {
  const { ctx, p } = await page([], { loggedIn: true, diskLow: true });
  await p.goto(base + 'trener.html'); await p.waitForSelector('.todo2 .ck');
  const it = await p.$$eval('.todo2 .ck', a => a.map(x => [x.querySelector('.tx span').textContent, x.className, x.querySelector('a') ? x.querySelector('a').getAttribute('href') : '']));
  const d = it.find(x => /Dysku/.test(x[0]));
  assert.ok(d, 'wpis o Dysku'); assert.equal(d[0], 'Na Dysku zostało 1,5 GB'); assert.match(d[1], /\bbad\b/); assert.equal(d[2], '#ustawienia/dane');
  await ctx.close();
});

test('panel: „Do zrobienia” zebrane po kliencie; niezrobione z okna tygodnia: liczba, poniedziałki i link do najstarszego tygodnia', async () => {
  for (const [vp, scheme] of [[{ width: 390, height: 844 }, 'dark'], [{ width: 390, height: 844 }, 'light'], [{ width: 1440, height: 900 }, 'light']]) {
    const { ctx, p } = await page([], { loggedIn: true, late: true, vp, scheme, touch: vp.width < 768 });
    await p.goto(base + 'trener.html'); await p.waitForSelector('.todo2 .ck');
    const g = await p.$$eval('.todo2 .ckg', a => a.map(x => [x.querySelector('h3').textContent, ...[...x.querySelectorAll('.ck')].map(c => [c.querySelector('.tx span').textContent, c.querySelector('small').textContent, c.querySelector('.szic').getAttribute('href')])]));
    assert.deepEqual(g.map(x => x[0]), ['Ania', 'Bartek', 'Bloki']);                         // każdy klient raz, najpilniejszy pierwszy
    assert.deepEqual(g[1].slice(1), [
      ['5 niezrobionych treningów', 'tygodnie od 26.10, 02.11, 09.11 · pomiń albo przenieś', '#kalendarz/2026-10-26'],
      ['21 dni bez treningu', 'w tym tygodniu zrobione 0 z 2', '#kalendarz'],
      ['Plan kończy się za 5 dni', 'czas na kolejny blok', '#k/bartek/bloki']]);
    if (vp.width < 768) {   // telefon: podpis pod ikoną, tekst dostaje resztę szerokości
      const m = await p.$eval('.todo2 .ck', e => { const r = q => e.querySelector(q).getBoundingClientRect(); return [r('.szic span').top - r('.szic .ik').bottom, r('.tx').width / e.getBoundingClientRect().width]; });
      assert.ok(m[0] >= 0 && m[1] > 0.6, JSON.stringify(m));
    }
    await p.locator('.todo2').scrollIntoViewIfNeeded();
    await p.locator('.todo2').screenshot({ path: path.join(SCREENS, 'trener-do-zrobienia-' + vp.width + '-' + scheme + '.png') });
    assert.deepEqual(p.errors || [], []);
    await ctx.close();
  }
});

test('panel: plan bez dat kończy się w treningach: „Do zrobienia” i lista klientów pokazują kolejkę zamiast dni', async () => {
  const { ctx, p } = await page([], { loggedIn: true, queue: true });
  await p.goto(base + 'trener.html'); await p.waitForSelector('.todo2 .ck');
  const todo = await p.$$eval('.todo2 .ck .tx span', a => a.map(x => x.textContent));
  assert.ok(todo.includes('Zostały 2 treningi bez daty') && !todo.some(t => /Plan kończy/.test(t)), JSON.stringify(todo));
  await p.evaluate(() => { location.hash = '#klienci'; }); await p.waitForSelector('table.kl');
  assert.match(await p.textContent('table.kl tr:has-text("Bartek")'), /2 treningi w kolejce/);
  assert.deepEqual(p.errors || [], []);
  await ctx.close();
});

test('panel: Kalendarz (tydzień, miesiąc, filtr klienta, kolory) i okno jednostki (wykonanie, plan, komentarz, ← →)', async () => {
  for (const [vp, scheme, sfx] of [[null, 'light', 'jasny'], [{ width: 390, height: 844 }, 'dark', 'telefon-ciemny']]) {
    const calls = [], { ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme }, vp ? { vp } : {}));
    await p.goto(base + 'trener.html'); await p.waitForSelector('.r5');
    await p.click((vp ? '#bnav' : '#nav') + ' a[data-v="kalendarz"]'); await p.waitForSelector('.kal');
    assert.deepEqual(calls.filter(c => c.fn === 'trKalendarz').pop().args, [MON, addDays(MON, 6)]);
    assert.equal(await p.getAttribute((vp ? '#bnav' : '#nav') + ' a[data-v="kalendarz"]', 'aria-current'), 'page');
    assert.equal(await p.locator('.kal .ku').count(), 8);
    assert.equal(await p.locator('.kund .ku').count(), 1, 'bez daty: najbliższy tydzień planu bez dnia');
    assert.equal(await p.locator('.okc .ku').count(), 2, 'okno tygodnia: niezaczęte treningi bez dnia');
    assert.match(await p.textContent('.okc .okr'), /Darek.*1 z 3/s);
    assert.match(await p.textContent('.kd.t'), /dziś/);
    assert.match(await p.textContent('.ku:has-text("Celina"):has-text("Góra")'), /w trakcie.*3 z 12 serii/s);
    assert.match(await p.textContent('.ku:has-text("Darek"):has-text("Siła dół")'), /zaległa/);
    assert.match(await p.textContent('.ku:has-text("Bartek"):has-text("Klatka")'), /w planie śr 18\.11/);
    const col = n => p.$eval('.kal .ku:has-text("' + n + '")', e => e.style.getPropertyValue('--c'));
    assert.deepEqual([await col('Ania'), await col('Bartek'), await col('Celina'), await col('Darek')], ['var(--k0)', 'var(--k1)', 'var(--k2)', 'var(--k3)'], 'kolor = miejsce klienta w alfabecie');
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-kalendarz-' + sfx + '.png');
    // filtr klienta: tylko Ania, bez osobnego zapytania
    const n0 = calls.length;
    await p.click('[data-kf="ania"]'); assert.equal(await p.locator('.kal .ku').count(), 2); assert.equal(await p.$('.kund'), null);
    assert.equal(calls.length, n0);
    await p.click('[data-kf=""]'); assert.equal(await p.locator('.kal .ku').count(), 8);
    // okno zrobionej jednostki: wykonanie z karty klienta, komentarz do sesji, ← → po kalendarzu, Esc
    await p.click('.ku:has-text("Ania"):has-text("Nogi")'); await p.waitForSelector('#kw .kwe');
    assert.equal(calls.filter(c => c.fn === 'trKlient').pop().args[0], 'ania');
    assert.match(await p.textContent('#kw .kwh .eb'), /Ania · blok B2 · tydz\. 12 · T1 · zrobiona wt 17\.11/);
    assert.equal(await p.textContent('#kw-t'), 'Nogi');
    assert.equal(await p.locator('#kw .kwe').count(), 2);
    assert.match(await p.textContent('#kw .kws'), /55 min.*6\/6.*kolano 5\/10/s);
    assert.equal(await p.getAttribute('#kw .kwh a.sb', 'href'), '#k/ania/sesje');
    await p.fill('#kw .kedit textarea', 'Równe serie, brawo.'); await p.click('#kw .kedit [data-k="save"]'); await p.waitForSelector('#kw .kedit .saved');
    assert.deepEqual(calls.filter(c => c.fn === 'trKomentarz').pop().args, ['ania', 12, 'T1', 'Równe serie, brawo.']);
    if (!vp) await shot(p, 'trener-kalendarz-okno-jasny.png');
    await p.click('#kw .kwf [data-kwgo]:last-child'); await p.waitForFunction(() => (document.querySelector('#kw-t') || {}).textContent === 'Góra');
    assert.match(await p.textContent('#kw .kwh .eb'), /Celina/);
    await p.keyboard.press('ArrowRight'); await p.waitForSelector('#kw .pxl');                      // Ania T2: plan, „▶ Prowadź”
    assert.match(await p.textContent('#kw .kwh .eb'), /Ania · .*T2 · zaplanowana cz 19\.11/);
    assert.equal(await p.locator('#kw .pxl').count(), 2);
    assert.equal(await p.getAttribute('#kw .kwgo a.sb', 'href'), './?prowadz=ania&j=12%7CT2');
    assert.equal(calls.filter(c => c.fn === 'trKlient' && c.args[0] === 'ania').length, 1, 'karta klienta z pamięci strony');
    if (vp) { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390)); await shot(p, 'trener-kalendarz-okno-telefon-ciemny.png'); }
    await p.keyboard.press('ArrowLeft'); await p.waitForFunction(() => /Celina/.test((document.querySelector('#kw .kwh .eb') || {}).textContent));
    assert.equal(await p.evaluate(() => document.body.style.position), 'fixed', 'strona pod oknem jednostki stoi (okno.js)');
    await p.keyboard.press('Escape'); assert.equal(await p.$('#kw'), null);
    assert.equal(await p.evaluate(() => document.body.style.position), '', 'po zamknięciu strona znów się przewija');
    // następny tydzień i miesiąc
    await p.click('.szh a[aria-label="Następny tydzień"]'); await p.waitForFunction(() => /23–29 listopada/.test((document.querySelector('.klab') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trKalendarz').pop().args, [addDays(MON, 7), addDays(MON, 13)]);
    await p.click('.seg a:has-text("Miesiąc")'); await p.waitForSelector('.kalm');
    assert.deepEqual(calls.filter(c => c.fn === 'trKalendarz').pop().args, ['2026-10-26', '2026-12-06']);
    assert.equal(await p.locator('.kmd').count(), 42);
    assert.match(await p.textContent('.klab'), /listopad 2026/i);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-kalendarz-miesiac-' + sfx + '.png');
    await p.click('.kmd.t .kmn'); await p.waitForSelector('.kal');                                  // dzień w miesiącu → jego tydzień
    assert.equal(await p.evaluate(() => location.hash), '#kalendarz/' + MON);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: Kalendarz → edycja jednostki w oknie (kolejność, nowe z bazy, obwód, dzień) i przeciąganie na inny dzień', async () => {
  for (const [vp, scheme, sfx] of [[null, 'light', 'jasny'], [{ width: 390, height: 844 }, 'dark', 'telefon-ciemny']]) {
    const calls = [], { ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme }, vp ? { vp } : {}));
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
    // zrobiona i w trakcie: bez przeciągania i bez edycji
    assert.equal(await p.getAttribute('.ku:has-text("Ania"):has-text("Nogi")', 'draggable'), null);
    assert.equal(await p.getAttribute('.ku:has-text("Celina"):has-text("Góra")', 'draggable'), null);
    assert.equal(await p.getAttribute('.ku:has-text("Darek"):has-text("Siła góra")', 'draggable'), 'true');
    if (!vp) {    // przeciągnięcie jednostki na niedzielę → trPrzesun, komunikat nad kalendarzem
      await p.dragAndDrop('.ku:has-text("Darek"):has-text("Siła góra")', '.kd[data-kday="' + addDays(MON, 6) + '"]');
      await p.waitForSelector('#kmsg .saved');
      assert.deepEqual(calls.filter(c => c.fn === 'trPrzesun').pop().args, ['darek', { week: 3, day: 'T2', date: addDays(MON, 6) }]);
      assert.match(await p.textContent('#kmsg'), /Darek · T2 Siła góra → nd 22\.11/);
      await p.dragAndDrop('.kund .ku', '.kd[data-kday="' + addDays(MON, 4) + '"]'); await p.waitForFunction(() => /Mobilność → pt/.test((document.querySelector('#kmsg') || {}).textContent));
      assert.deepEqual(calls.filter(c => c.fn === 'trPrzesun').pop().args[1], { week: 3, day: 'T3', date: addDays(MON, 4) });
    }
    // okno niezrobionej jednostki: dzień i „✎ Edytuj”
    await p.click('.ku:has-text("Ania"):has-text("Góra")'); await p.waitForSelector('#kw [data-kwedit]');
    assert.equal(await p.inputValue('#kw [data-kwdate]'), addDays(MON, 3));
    await p.click('#kw [data-kwedit]'); await p.waitForSelector('#kw .ke[data-ke]');
    assert.equal(await p.locator('#kw .ke[data-ke]').count(), 2);
    assert.equal(await p.isDisabled('#kw [data-kesave]'), true);
    // kg, kolejność (↓), nowe ćwiczenie z bazy (alias), obwód z poprzednim, notatka do jednostki
    await p.fill('#kw [data-ke="0"] [data-kef="kg"]', '50');
    assert.match(await p.textContent('#kw [data-ke="0"] .kc-kg .was'), /było 47/);
    assert.match(await p.textContent('#kw .kef'), /Zmienione: 1/);
    await p.click('#kw [data-ke="0"] [data-kemv="1"]');
    assert.match(await p.inputValue('#kw [data-ke="1"] [data-kef="name"]'), /Wyciskanie na ławce/);
    await p.fill('#ke-q', 'wycisk nad'); await p.waitForSelector('#ke-res [data-keadd]');
    assert.equal(await p.getAttribute('#ke-res [data-keadd]', 'data-keadd'), 'Wyciskanie hantli nad głowę');
    await p.press('#ke-q', 'Enter'); await p.waitForSelector('#kw .ke.kenew');
    assert.equal(await p.inputValue('#kw .ke.kenew [data-kef="name"]'), 'Wyciskanie hantli nad głowę');
    if (!vp) {
      await p.check('#kw [data-ke="1"] [data-kesel]'); await p.check('#kw [data-ke="2"] [data-kesel]'); await p.click('#kw [data-kelink]');
      assert.match(await p.textContent('#kw .kecg'), /Obwód A/);
      assert.deepEqual(await p.$$eval('#kw .ke[data-ke] .ktag', a => a.map(x => x.textContent)), ['1', 'A1', 'A2']);
      await p.focus('#kw [data-ke="1"] [data-kef="sets"]'); await p.keyboard.press('Alt+ArrowUp');       // obwód rozdzielony → błąd, bez zapisu
      assert.match(await p.textContent('#kw .kef .err'), /Obwód A musi zostać razem/);
      assert.equal(await p.isDisabled('#kw [data-kesave]'), true);
      await p.keyboard.press('Alt+ArrowDown');
    }
    // EMOM = tryb zaznaczonego ćwiczenia (22.12)
    if (!vp) { await p.check('#kw [data-ke="0"] [data-kesel]'); await p.click('#kw [data-keemom]');
      assert.match(await p.textContent('#kw [data-ke="0"] .ken small'), /EMOM · seria co minutę/); }
    await p.fill('#kw [data-kef="unote"]', 'Pauza 1 s na klatce');
    await p.keyboard.press('Escape'); assert.ok(await p.$('#kw'), 'niezapisane zmiany: Esc nie zamyka okna');
    assert.match(await p.textContent('#kw .kef'), /niezapisane zmiany/);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-kalendarz-edycja-' + sfx + '.png');
    await p.click('#kw [data-kesave]'); await p.waitForFunction(() => /Zapisano/.test((document.querySelector('#kmsg') || {}).textContent));
    const req = calls.filter(c => c.fn === 'trJednostka').pop().args;
    assert.equal(req[0], 'ania');
    const L = vp ? '' : 'A';
    assert.deepEqual(req[1].items.map(x => [x.order, x.name, x.kg, x.circuit]), [[2, 'Podciąganie', '0', ''], [1, 'Wyciskanie na ławce', '50', L], [undefined, 'Wyciskanie hantli nad głowę', '', L]]);
    assert.equal(req[1].items[0].mode || '', vp ? '' : 'EMOM');
    assert.equal(req[1].unote, 'Pauza 1 s na klatce');
    assert.equal(req[1].date, undefined);
    assert.match(await p.textContent('#kmsg'), /Zapisano 4 zmiany/);
    assert.ok(await p.$('#kw .kwgo'), 'po zapisie okno wraca do podglądu');
    // anuluj = szkic znika
    await p.click('#kw [data-kwedit]'); await p.fill('#kw [data-ke="0"] [data-kef="sets"]', '5'); await p.click('#kw [data-kecancel]');
    await p.waitForSelector('#kw .kwgo'); assert.equal(calls.filter(c => c.fn === 'trJednostka').length, 1);
    // dzień z okna → trPrzesun, okno zostaje
    await p.fill('#kw [data-kwdate]', addDays(MON, 5)); await p.dispatchEvent('#kw [data-kwdate]', 'change');
    await p.waitForFunction(() => /→ sb 21\.11/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trPrzesun').pop().args, ['ania', { week: 12, day: 'T2', date: addDays(MON, 5) }]);
    assert.ok(await p.$('#kw'));
    // usunięcie z planu: dwa dotknięcia → trUsunJednostke, okno się zamyka
    await p.click('#kw [data-kwdel]'); assert.match(await p.textContent('#kw [data-kwdel]'), /jeszcze raz/);
    assert.equal(calls.filter(c => c.fn === 'trUsunJednostke').length, 0);
    await p.click('#kw [data-kwdel]');
    await p.waitForFunction(() => /Usunięto z planu/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trUsunJednostke').pop().args, ['ania', { week: 12, day: 'T2' }]);
    assert.equal(await p.$('#kw'), null);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: Więcej → Prowadzone treningi (miesiąc, na klienta, CSV do rozliczeń)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html#wiecej'); await p.waitForSelector('.mo a[href="#rozliczenia"]');
    await p.click('.mo a[href="#rozliczenia"]'); await p.waitForSelector('#pw-sum');
    assert.equal(calls.find(c => c.fn === 'trProwadzone').args[0], '');
    assert.match(await p.textContent('#pw-sum'), /3 treningi · 2 h 40 min · 2 klientów/);
    assert.deepEqual(await p.$$eval('tr.row', a => a.map(x => [...x.querySelectorAll('td')].slice(0, 3).map(t => t.textContent))), [['Ania', '2', '1 h 40 min'], ['Bartek', '1', '1 h']]);
    if (!vp) assert.equal(await p.getAttribute('#nav2 a[data-v="rozliczenia"]', 'aria-current'), 'page');
    else assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-prowadzone-' + (vp ? 'telefon-ciemny' : 'jasny') + '.png');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#pw-csv')]);
    assert.match(dl.suggestedFilename(), /^prowadzone-\d{4}-\d{2}\.csv$/);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    assert.equal(csv.split('\r\n')[0], '\ufeffklient;data;tydzien;jednostka;tytul;minuty');
    assert.match(csv, /\r\nAnia;\d{4}-\d{2}-03;12;T1;"Dół; „mocno”";55\r\n/);
    assert.match(csv, /RAZEM;\d{4}-\d{2};;;3 treningów;160$/);
    // poprzedni miesiąc: pusty stan
    await p.selectOption('#pw-m', { index: 1 }); await p.waitForSelector('.es b');
    assert.match(await p.textContent('.es'), /Brak prowadzonych treningów/);
    assert.equal(await p.$('#pw-csv'), null);
    await ctx.close();
  }
});

test('panel: szablony do planu (zapis z okna jednostki, „Do planu klienta” w Bibliotece)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [], sfx = vp ? 'telefon-ciemny' : 'jasny';
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    // okno jednostki w Kalendarzu → „Zapisz jako szablon”
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
    await p.evaluate(() => [...document.querySelectorAll('[data-ku]')].find(x => /Ania/.test(x.textContent) && /done/.test(x.className)).click());
    await p.waitForSelector('#kw-sz');
    const title = await p.textContent('#kw-t');
    assert.equal(await p.inputValue('#ksz-n'), title.replace(/^Własny( · )?/, ''));
    await p.fill('#ksz-n', 'Nogi i plecy'); await p.click('[data-kszgo]');
    await p.waitForSelector('#kw-sz .saved');
    const sv = (await waitCalls(calls, 'trSzablon')).pop().args[0];
    assert.equal(sv.name, 'Nogi i plecy'); assert.ok(sv.ex.length >= 1);
    assert.deepEqual(Object.keys(sv.ex[0]).sort(), ['circuit', 'name', 'note', 'prio', 'reps', 'rpe', 'section', 'sets', 'tempo']);
    assert.ok(sv.ex.every(x => !('kg' in x)), 'szablon bez kg');
    assert.match(await p.textContent('#kw-sz .saved'), /Zapisano szablon „Nogi i plecy”/);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-kw-szablon-' + sfx + '.png');
    // Biblioteka → „＋ Do planu klienta”: klient i dzień → podgląd → wstaw
    await p.goto(base + 'trener.html#biblioteka/szablony'); await p.waitForSelector('#sz-list');
    await p.click('[data-szt="Full body A"] [data-szw]'); await p.waitForSelector('#szw');
    assert.ok(await p.$('[data-szwgo][disabled]'), 'bez klienta nie da się wstawić');
    await p.selectOption('#szw-k', 'ania');
    await p.waitForFunction(() => /tydz\. 13 · blok B2 · nowa jednostka T3/.test(document.querySelector('#szw-to').textContent));
    assert.match(await p.textContent('#szw .szwp'), /Przysiad tylny.*3 × 5 · 85 kg z historii/s);
    const pv = (await waitCalls(calls, 'trSzablonWstaw')).pop().args;
    assert.deepEqual([pv[0], pv[1].name, pv[1].preview], ['ania', 'Full body A', true]);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-szablon-do-planu-' + sfx + '.png');
    await p.click('[data-szwgo]'); await p.waitForSelector('#szw .saved');
    const go = calls.filter(c => c.fn === 'trSzablonWstaw').pop().args;
    assert.deepEqual([go[0], go[1].name, !!go[1].preview], ['ania', 'Full body A', false]);
    assert.match(await p.textContent('#szw .saved'), /Wstawiono do planu: Ania · tydz\. 13 · T3/);
    assert.equal(await p.getAttribute('#szw .saved a', 'href'), '#k/ania/plan');
    // błąd z serwera (dzień przed planem) = komunikat, bez wstawiania
    await p.click('[data-szwx]'); await p.click('[data-szt="Rozruch"] [data-szw]'); await p.selectOption('#szw-k', 'bartek');
    await p.fill('#szw-d', '2020-01-06'); await p.dispatchEvent('#szw-d', 'change');
    await p.waitForSelector('#szw .err'); assert.match(await p.textContent('#szw .err'), /przed początkiem planu/);
    assert.ok(await p.$('[data-szwgo][disabled]'));
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: Biblioteka → Szablony (lista, nowy szablon, zmiana nazwy, usunięcie po drugim dotknięciu)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [], sfx = vp ? 'telefon-ciemny' : 'jasny';
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html#biblioteka'); await p.waitForSelector('#cw-sum');
    await p.click('.tabs a[href="#biblioteka/szablony"]'); await p.waitForSelector('#sz-list');
    assert.equal(await p.getAttribute('.tabs a[href="#biblioteka/szablony"]', 'aria-current'), 'page');
    assert.deepEqual(await p.$$eval('.szth b', b => b.map(x => x.textContent)), ['Full body A', 'Rozruch']);
    assert.match(await p.textContent('[data-szt="Full body A"]'), /3 ćwiczenia · 8 serii.*Wyciskanie na ławce 3 × 6-8/s);
    assert.match(await p.textContent('[data-szt="Rozruch"]'), /obwód A/);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-szablony-' + sfx + '.png');
    // nowy: walidacja, dwa ćwiczenia, zamiana kolejności
    await p.click('#sz-new'); await p.waitForSelector('#sz-form');
    await p.click('#sz-save'); assert.match(await p.textContent('#sz-form .err'), /Nazwa szablonu/);
    await p.fill('#sz-name', 'Rozruch'); await p.fill('[data-szi="0"] [data-szf="name"]', 'Plank'); await p.fill('[data-szi="0"] [data-szf="reps"]', '30 s');
    await p.click('#sz-save'); assert.match(await p.textContent('#sz-form .err'), /już jest/);
    await p.fill('#sz-name', 'Góra B');
    await p.click('#sz-add'); await p.fill('[data-szi="1"] [data-szf="name"]', 'Wyciskanie żołnierskie'); await p.fill('[data-szi="1"] [data-szf="sets"]', '4'); await p.fill('[data-szi="1"] [data-szf="circuit"]', 'b');
    assert.equal(await p.inputValue('[data-szi="1"] [data-szf="circuit"]'), 'B');
    await p.click('[data-szi="1"] [data-szmv="-1"]');
    assert.equal(await p.inputValue('[data-szi="0"] [data-szf="name"]'), 'Wyciskanie żołnierskie');
    assert.ok(await p.$('#sz-dl option[value="Face pull"]'), 'podpowiedzi z bazy ćwiczeń');
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-szablon-edycja-' + sfx + '.png');
    await p.click('#sz-save'); await p.waitForSelector('#sz-ok');
    assert.deepEqual(calls.filter(c => c.fn === 'trSzablon').pop().args[0], { name: 'Góra B', old: '', ex: [{ name: 'Wyciskanie żołnierskie', sets: 4, reps: '30 s', circuit: 'B' }, { name: 'Plank', sets: 3, reps: '30 s', circuit: '' }] });
    assert.deepEqual(await p.$$eval('.szth b', b => b.map(x => x.textContent)), ['Full body A', 'Góra B', 'Rozruch']);
    // zmiana nazwy: old = poprzednia nazwa
    await p.click('[data-szt="Rozruch"] [data-szed]'); await p.waitForSelector('#sz-form');
    assert.equal(await p.inputValue('#sz-name'), 'Rozruch');
    await p.fill('#sz-name', 'Rozruch obwód'); await p.click('#sz-save'); await p.waitForSelector('#sz-ok');
    const r = calls.filter(c => c.fn === 'trSzablon').pop().args[0];
    assert.deepEqual([r.name, r.old, r.ex.length], ['Rozruch obwód', 'Rozruch', 2]);
    // usunięcie po drugim dotknięciu
    await p.click('[data-szt="Full body A"] [data-szdel]');
    assert.match(await p.textContent('[data-szt="Full body A"] [data-szdel]'), /Na pewno/);
    assert.equal(calls.filter(c => c.fn === 'trSzablon' && c.args[0].del).length, 0);
    await p.click('[data-szt="Full body A"] [data-szdel]'); await p.waitForFunction(() => /Usunięto/.test((document.querySelector('#sz-ok') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trSzablon').pop().args[0], { name: 'Full body A', del: true });
    assert.deepEqual(await p.$$eval('.szth b', b => b.map(x => x.textContent)), ['Góra B', 'Rozruch obwód']);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: Rozliczenia → Pakiety wszystkich klientów (najmniej zostało na górze, link do karty klienta)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html#rozliczenia'); await p.waitForSelector('#pw-sum');
    await p.click('.tabs a[href="#rozliczenia/pakiety"]'); await p.waitForSelector('#pk-sum');
    assert.match(await p.textContent('#pk-sum'), /3 aktywne pakiety · 2 do odnowienia · niewykorzystane ok\. 240 zł/);
    assert.deepEqual(await p.$$eval('.pkt tbody tr', a => a.map(x => [...x.querySelectorAll('td')].slice(0, 3).map(t => t.textContent.trim()))),
      [['Bartek', '0 z 8 (+1 poza)', '9 / 8'], ['Ania', '2 z 10', '8 / 10'], ['Kasia', '9 z 12', '3 / 12'], ['Ewa nieaktywny', '3 z 5', '2 / 5']]);
    assert.ok(await p.$('.pkt tr[data-pk="bartek"] .pill.lv-bad')); assert.ok(await p.$('.pkt tr[data-pk="ania"] .pill.lv-warn')); assert.ok(await p.$('.pkt tr[data-pk="kasia"] .pill.lv-ok'));
    assert.match(await p.textContent('.pkt tr[data-pk="ewa"]'), /wygasł/);
    assert.match(await p.textContent('.pkt tr[data-pk="ania"]'), /1200 zł · 120 zł\/tr\..*ukryty/s);
    if (!vp) assert.equal(await p.getAttribute('#nav2 a[data-v="rozliczenia"]', 'aria-current'), 'page');
    else assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-pakiety-' + (vp ? 'telefon-ciemny' : 'jasny') + '.png');
    await p.click('.pkt tr[data-pk="ania"] a.who'); await p.waitForFunction(() => location.hash === '#k/ania/przeglad');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: ustawienia klienta → maksy w bojach i dzień startu (Klienci Q–S)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html#k/bartek/ustawienia/aplikacja'); await p.waitForSelector('[data-kin="snatch"]');
  await p.fill('[data-kin="snatch"]', '82,5'); await p.fill('[data-kin="cj"]', '105');
  await p.fill('#kl-start', '2026-11-10'); await p.dispatchEvent('#kl-start', 'change');
  await p.waitForSelector('#kl-form .hint');
  assert.match(await p.textContent('#kl-form'), /Start już minął/);
  await p.fill('#kl-start', '2027-03-14'); await p.dispatchEvent('#kl-start', 'change');
  assert.doesNotMatch(await p.textContent('#kl-form'), /Start już minął/);
  assert.match(await p.textContent('#kl-form'), /Zmienione: 3/);
  await shot(p, 'trener-klient-maksy-jasny.png');
  await p.click('#kl-save'); await p.waitForSelector('#kl-form .saved');
  const f = calls.filter(c => c.fn === 'trKlientUstaw').pop().args[1];
  assert.deepEqual([f.snatch, f.cj, f.start], [82.5, 105, '2027-03-14']);
  assert.equal(await p.inputValue('[data-kin="snatch"]'), '82,5');
  // czyszczenie pola = pusty maks
  await p.fill('[data-kin="cj"]', ''); await p.click('#kl-save'); await p.waitForSelector('#kl-form .saved');
  assert.equal(calls.filter(c => c.fn === 'trKlientUstaw').pop().args[1].cj, '');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: Ćwiczenia bez filmu (link trenera do bazy, martwe linki, szukanie, sprawdzenie teraz)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    if (vp) { await p.goto(base + 'trener.html#wiecej'); await p.waitForSelector('.mo a[href="#biblioteka"]'); await p.click('.mo a[href="#biblioteka"]'); }
    else { await p.goto(base + 'trener.html#dzis'); await p.waitForSelector('#nav2 a[data-v="biblioteka"]'); await p.click('#nav2 a[data-v="biblioteka"]'); }
    await p.waitForSelector('#cw-sum');
    assert.match(await p.textContent('#cw-sum'), /3 ćwiczenia bez filmu · 1 martwy link · 640 z filmem w bazie/);
    assert.deepEqual(await p.$$eval('#cw-miss .cwn b', b => b.map(x => x.textContent)), ['Goblet Squat', 'Face Pull', 'Wymyślone „ćwiczenie” <b>']);   // tekst, nie HTML
    assert.match(await p.textContent('#cw-miss .cwr'), /2 klientów · 6 wierszy planu · ostatnio .* · w planie: Przysiad goblet/);
    assert.match(await p.textContent('#cw-dead'), /Hang Clean.*Film usunięty albo zły adres · 2 wiersze planu/s);
    assert.match(await p.textContent('#cw-miss .cwr:last-child'), /nowe w bazie/);
    if (!vp) assert.equal(await p.getAttribute('#nav2 a[data-v="biblioteka"]', 'aria-current'), 'page');
    else { assert.equal(await p.getAttribute('#bnav a[data-v="wiecej"]', 'aria-current'), 'page'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390)); }
    // zły link: przycisk nieaktywny, komunikat; dobry: zapis, ćwiczenie zostaje na liście z potwierdzeniem
    // skok ciężaru ćwiczenia (22.12): trCwZmien, lista, powrót do 2,5
    await p.fill('#cws-n', 'Hang Clean'); await p.selectOption('#cws-k', '1.25'); await p.click('#cws-go'); await p.waitForSelector('#cw-step .cwsr');
    assert.deepEqual(calls.filter(c => c.fn === 'trCwZmien').pop().args, [{ nazwa: 'Hang Clean', skok: '1.25' }]);
    assert.match(await p.textContent('#cw-step .cwsr'), /Hang Clean.*1,25 kg/);
    if (process.env.SCREENS !== '0') { await p.locator('#cw-step').scrollIntoViewIfNeeded(); await shot(p, 'trener-skok-' + (vp ? 'telefon' : 'komputer') + '.png'); }
    await p.click('[data-cwsd="0"]'); await p.waitForSelector('#cw-step .cwsr', { state: 'detached' });
    assert.equal(calls.filter(c => c.fn === 'trCwZmien').pop().args[0].skok, '');
    const inp = '[data-cwu="m:Goblet Squat"]', btn = '[data-cws="m:Goblet Squat"]';
    assert.ok(await p.$eval(btn, b => b.disabled));
    await p.fill(inp, 'youtu.be/abc'); await p.locator(inp).blur();
    assert.ok(await p.$eval(btn, b => b.disabled)); assert.ok(await p.isVisible('[data-cwbad="m:Goblet Squat"]'));
    assert.ok(!(await p.isVisible('[data-cwbad="m:Face Pull"]')));
    await p.fill(inp, ' https://youtu.be/goblet01 ');
    assert.ok(!(await p.$eval(btn, b => b.disabled)));
    await p.click(btn); await p.waitForSelector('#cw-miss .saved');
    assert.deepEqual(calls.filter(c => c.fn === 'trCwFilm').pop().args, ['Goblet Squat', 'https://youtu.be/goblet01']);
    assert.match(await p.textContent('#cw-miss .cwr'), /Goblet Squat.*Zapisano/s);
    assert.match(await p.textContent('#cw-sum'), /2 ćwiczenia bez filmu/);
    await shot(p, 'trener-cwiczenia-' + (vp ? 'telefon-ciemny' : 'jasny') + '.png');
    // szukanie po nazwie i po nazwie z planu
    await p.fill('#cw-q', 'hang');
    assert.deepEqual(await p.$$eval('.cwn b', b => b.map(x => x.textContent)), ['Hang Clean', 'Face Pull']);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'cw-q');
    await p.fill('#cw-q', '');
    // sprawdzenie linków teraz
    assert.match(await p.textContent('#cw-chk'), /Sprawdź teraz/); assert.match(await p.textContent('#main'), /Linki nie były jeszcze sprawdzane/);
    await p.click('#cw-chk'); await p.waitForFunction(() => /Sprawdzone/.test(document.querySelector('#main').textContent));
    assert.match(await p.textContent('#main'), /Sprawdzone .*, 641 linków\. Samo sprawdza co poniedziałek ok\. 4:00\./);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: RODO – pobranie danych klienta (ZIP) i usunięcie po wpisaniu imienia', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html#k/bartek/ustawienia/rodo'); await p.waitForSelector('#rodo-card');
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#rodo-dl')]);
    assert.match(dl.suggestedFilename(), /^dane-bartek-\d{4}-\d{2}-\d{2}\.zip$/);
    assert.equal(fs.readFileSync(await dl.path()).slice(0, 2).toString(), 'PK');
    await p.waitForSelector('#rodo-card .saved');
    assert.match(await p.textContent('#rodo-card .saved'), /181 wierszy z 4 zakładek, 3 filmy na liście/);
    await p.click('#rodo-del'); await p.waitForSelector('#rodo-name');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'rodo-name');
    assert.ok(await p.isDisabled('#rodo-go'));
    await p.fill('#rodo-name', 'Bart'); assert.ok(await p.isDisabled('#rodo-go'));
    await p.fill('#rodo-name', ' bartek '); assert.ok(!(await p.isDisabled('#rodo-go')));             // wielkość liter i odstępy bez znaczenia
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await p.$eval('#rodo-card', e => e.scrollIntoView()); await shot(p, 'trener-rodo-' + (vp ? 'telefon-ciemny' : 'jasny') + '.png');
    await p.click('#rodo-no'); assert.equal(await p.$('#rodo-name'), null);                          // anuluj
    assert.equal(calls.filter(c => c.fn === 'trKlientUsun').length, 0);
    await p.click('#rodo-del'); await p.fill('#rodo-name', 'Bartek'); await p.click('#rodo-go');
    await p.waitForSelector('#kl-gone');
    assert.deepEqual(calls.filter(c => c.fn === 'trKlientUsun').pop().args, ['bartek', 'Bartek']);
    assert.match(await p.textContent('#kl-gone'), /Usunięto dane: Bartek \(161 wierszy; filmy: folder w koszu Dysku\)/);
    assert.equal(await p.$('a.who[href*="bartek"]'), null);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: Ustawienia, klucz Claude API wklejany w panelu (też na telefonie), bez pokazywania całego klucza', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html#ustawienia'); await p.waitForSelector('#aikey-card');
    assert.match(await p.textContent('#aikey-card .kstat'), /Brak klucza/);
    assert.equal(await p.$('#aikey-del'), null);
    assert.equal(await p.getAttribute('#aikey', 'type'), 'password');             // klucz nie widać na ekranie
    await p.fill('#aikey', 'sk-proj-zly-klucz');                                    // klucz innej firmy: komunikat, nic nie zapisane
    await p.click('#aikey-save'); await p.waitForSelector('#aikey-card .err');
    assert.match(await p.textContent('#aikey-card .err'), /sk-ant-/);
    const key = 'sk-ant-api03-' + 'q'.repeat(40) + 'AbCd';
    await p.fill('#aikey', '  ' + key + ' ');
    await p.click('#aikey-save'); await p.waitForSelector('#aikey-card .saved');
    assert.equal(calls.filter(c => c.fn === 'trUstawAI').pop().args[0], key);     // bez spacji z wklejania
    assert.match(await p.textContent('#aikey-card .saved'), /Klucz działa/);
    assert.match(await p.textContent('#aikey-card .kstat'), /Klucz ustawiony …AbCd/);
    assert.ok(!(await p.content()).includes(key), 'cały klucz nie zostaje na stronie');
    if (vp) { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390)); await shot(p, 'trener-ustawienia-telefon-ciemny.png'); }
    else await shot(p, 'trener-ustawienia-jasny.png');
    await p.click('#aikey-del'); assert.match(await p.textContent('#aikey-del'), /Na pewno/);   // usunięcie: drugie dotknięcie
    await p.click('#aikey-del'); await p.waitForSelector('#aikey-card .saved');
    assert.match(await p.textContent('#aikey-card .kstat'), /Brak klucza/);
    assert.equal(calls.filter(c => c.fn === 'trUstawAI').pop().args[0], '');
    // Dysk i kopie arkusza (sekcja „Dane i kopie”): miejsce, ostatnia kopia, „Zrób kopię teraz”
    await p.click('.snav a[href="#ustawienia/dane"]'); await p.waitForSelector('#dysk-card .dbar');
    assert.match(await p.textContent('#dysk-card'), /wolne 2,5 GB/);
    assert.match(await p.textContent('#dysk-card'), /2 z 8 kopii/);
    assert.equal(await p.$('#dysk-card .dbar.low'), null);
    await p.click('#kopia-go'); await p.waitForSelector('#dysk-card .saved');
    assert.match(await p.textContent('#dysk-card .saved'), /Kopia zapisana/);
    assert.match(await p.textContent('#dysk-card'), /3 z 8 kopii/);
    assert.equal(calls.filter(c => c.fn === 'trKopia').length, 1);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: zamknięcie bloku (wnioski i notatka dla klienta, szkic AI obu naraz, zapis)', async () => {
  for (const [vp, scheme, nm] of [[{ width: 390, height: 844 }, 'dark', 'telefon-ciemny'], [null, 'light', 'jasny']]) {
    const calls = [], { ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme }, vp ? { vp } : {}));
    await p.goto(base + 'trener.html#bloki'); await p.waitForSelector('#main table');
    assert.equal(await p.getAttribute('text=Zamknij blok ›', 'href'), '#k/bartek/bloki');     // z listy prosto do karty klienta
    if (!vp) await shot(p, 'trener-bloki-lista-jasny.png');
    await p.goto(base + 'trener.html#k/ania/bloki'); await p.waitForSelector('.bedit[data-b="B2"] textarea');
    assert.match(await p.textContent('.bedit[data-b="B1"]'), /Dobra adaptacja/);                // zapisane wnioski: tekst i „Edytuj”
    assert.ok(await p.$('.bedit[data-b="B1"] [data-k="edit"]'));
    await p.click('.bedit[data-b="B2"] [data-k="ai"]'); await p.waitForSelector('.bedit[data-b="B2"] .aiflag');
    assert.deepEqual(calls.filter(c => c.fn === 'trBlokSzkic').map(c => c.args.slice(0, 2)), [['ania', 'B2']]);   // jedno zapytanie na oba pola
    assert.match(await p.inputValue('.bedit[data-b="B2"] [data-k="w"]'), /Następny blok: przysiad 3×5 od 62,5 kg/);
    assert.match(await p.inputValue('.bedit[data-b="B2"] [data-k="k"]'), /Zrobione wszystkie 11 treningów/);
    assert.match(await p.textContent('.bedit[data-b="B2"]'), /koszt szkicu 0,031 \$ · dziś 1 z 30/);
    await p.click('.bedit[data-b="B2"] [data-t="krocej"]'); await p.waitForFunction(() => /^Przysiad \+8%/.test(document.querySelector('.bedit[data-b="B2"] [data-k="w"]').value));
    const tw = calls.filter(c => c.fn === 'trBlokSzkic').pop().args[2];
    assert.equal(tw.tweak, 'krocej'); assert.match(tw.draft.w, /Wykonanie 100%/); assert.match(tw.draft.k, /Zrobione wszystkie/);   // poprawka dostaje poprzedni szkic
    await p.fill('.bedit[data-b="B2"] [data-k="k"]', 'Komplet treningów. Teraz wyciskanie.');
    const card = p.locator('.card', { has: p.locator('.bedit[data-b="B2"]') });
    await card.screenshot({ path: path.join(SCREENS, 'trener-blok-szkic-' + nm + '.png') });
    await p.click('.bedit[data-b="B2"] [data-k="save"]'); await p.waitForSelector('.bedit[data-b="B2"] .saved');
    const sv = calls.filter(c => c.fn === 'trBlok').pop().args;
    assert.deepEqual(sv.slice(0, 2), ['ania', 'B2']); assert.match(sv[2], /^Przysiad \+8%/); assert.equal(sv[3], 'Komplet treningów. Teraz wyciskanie.');
    assert.match(await p.textContent('.bedit[data-b="B2"]'), /Postęp → Blok/);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: szkic następnego bloku z AI (tygodnie, start, wskazówki, poprawki, wczytanie do planu)', async () => {
  for (const [vp, scheme, nm] of [[null, 'light', 'jasny'], [{ width: 390, height: 844 }, 'dark', 'telefon-ciemny']]) {
    const calls = [], { ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme }, vp ? { vp } : {}));
    await p.goto(base + 'trener.html#k/ania/bloki'); await p.waitForSelector('#nb [data-nb="go"]');
    assert.match(await p.textContent('#nb'), /AI układa blok B3 na podstawie bloku B2/);
    assert.equal(await p.inputValue('#nb [data-nbf="weeks"]'), '6');                              // jak ostatni blok
    assert.equal(await p.inputValue('#nb [data-nbf="start"]'), addDays(MON, 7));                  // poniedziałek po ostatniej jednostce bloku
    await p.fill('#nb [data-nbf="weeks"]', '3'); await p.fill('#nb [data-nbf="hint"]', 'wyciskanie bez forsowania');
    await p.click('#nb [data-nb="go"]'); await p.waitForSelector('#nb .nbt');
    assert.deepEqual(calls.filter(c => c.fn === 'trBlokPlan').map(c => c.args), [['ania', { blok: 'B2', weeks: 3, start: addDays(MON, 7), hint: 'wyciskanie bez forsowania' }]]);
    const t = await p.textContent('#nb');
    assert.match(t, /Blok B3 · tyg\. 13–15/); assert.match(t, /same 🟢 w tyg\. 12/); assert.match(t, /koszt szkicu 0,12 \$ · dziś 1 z 30/);
    assert.match(t, /Od trenera · tydz\. 14Dwa tygodnie w górę/);
    assert.equal(await p.$$eval('#nb .nbt', x => x.length), 2);                                    // jednostka = tabela
    assert.match(await p.textContent('#nb .nbt tbody tr:first-child'), /Przysiad tylny\+1,5 kg/);
    assert.match(await p.textContent('#nb .nbt tbody tr:first-child .nbp'), /3×5 · 84 kg🟢🟡🟡/);
    assert.match(await p.textContent('#nb'), /Face pullnowe/);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot(p, 'trener-nowy-blok-' + nm + '.png');
    await p.click('#nb [data-t="lzej"]'); await p.waitForFunction(() => /83 kg/.test(document.querySelector('#nb .nbt tbody tr:first-child td:nth-child(3)').textContent));
    const tw = calls.filter(c => c.fn === 'trBlokPlan').pop().args[1];
    assert.equal(tw.tweak, 'lzej'); assert.equal(tw.draft.length, 15);                             // poprawka dostaje poprzedni szkic
    assert.equal(await p.isDisabled('#nb [data-nb="fixtxt"]'), true);
    await p.fill('#nb [data-nbf="fix"]', 'bez wiosłowania'); await p.click('#nb [data-nb="fixtxt"]'); await p.waitForFunction(() => document.querySelector('#nb [data-nbf="fix"]').value === '');
    assert.deepEqual([calls.filter(c => c.fn === 'trBlokPlan').pop().args[1].tweak, calls.filter(c => c.fn === 'trBlokPlan').pop().args[1].text], ['tekst', 'bez wiosłowania']);
    await p.click('#nb [data-nb="sure"]');
    assert.match(await p.textContent('#nb'), /Wczytać blok B3 do planu\? Klient zobaczy go w aplikacji od razu/);
    assert.equal(calls.filter(c => c.fn === 'trBlokWczytaj').length, 0);                           // pierwsze dotknięcie nic nie wysyła
    await p.click('#nb [data-nb="load"]'); await p.waitForSelector('#nb .saved');
    const ld = calls.filter(c => c.fn === 'trBlokWczytaj');
    assert.equal(ld.length, 1); assert.equal(ld[0].args[0], 'ania'); assert.equal(ld[0].args[1].length, 15); assert.equal(ld[0].args[1][0].blok, 'B3');
    assert.match(await p.textContent('#nb'), /Wczytano blok B3: 6 jednostek/);
    assert.equal(await p.getAttribute('#nb a.b', 'href'), '#k/ania/plan');
    if (!vp) await shot(p, 'trener-nowy-blok-wczytany-jasny.png');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true, ai: false });                 // bez klucza: komunikat z linkiem do Ustawień
  await p.goto(base + 'trener.html#k/ania/bloki'); await p.waitForSelector('#nb [data-nb="go"]');
  await p.click('#nb [data-nb="go"]'); await p.waitForSelector('#nb .err');
  assert.equal(await p.getAttribute('#nb .err a', 'href'), '#ustawienia');
  await ctx.close();
});

test('panel: odtwarzacz filmu (klatka, prędkość, pętla, powiększenie, pełny ekran) i komentarz z chwilą filmu', async () => {
  // telefon, ciemny: przełącznik „Film n z m” zamiast listy
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, scheme: 'dark', vp: { width: 390, height: 844 } });
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('.pv video');
  await p.waitForFunction(() => document.querySelector('#pvv').duration > 1);
  assert.equal(await p.isVisible('.vlist'), false);
  assert.match(await p.textContent('.vsw'), /Film 1 z 2 · bez komentarza/);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  // klatka po klatce: pauza i krok 1/30 s
  await p.click('[data-pv="fwd"]'); await p.click('[data-pv="fwd"]');
  assert.ok(Math.abs(await p.$eval('#pvv', v => v.currentTime) - 2 / 30) < 0.005);
  await p.click('[data-pv="back"]');
  assert.ok(Math.abs(await p.$eval('#pvv', v => v.currentTime) - 1 / 30) < 0.005);
  // prędkość i pętla
  await p.click('[data-spd="0.25"]');
  assert.equal(await p.$eval('#pvv', v => v.playbackRate), 0.25);
  assert.equal(await p.getAttribute('[data-spd="0.25"]', 'aria-pressed'), 'true');
  assert.equal(await p.$eval('#pvv', v => v.loop), true);
  await p.click('[data-pv="loop"]');
  assert.equal(await p.$eval('#pvv', v => v.loop), false);
  // suwak → „Wstaw chwilę” dopisuje sekundę na początku linii
  await p.$eval('#pvr', r => { r.value = '1.2'; r.dispatchEvent(new Event('input')); });
  await p.waitForFunction(() => /0:01,2/.test(document.querySelector('#pvt').textContent));
  assert.match(await p.textContent('#kf-ins'), /Wstaw chwilę 0:01,2/);
  await p.click('#kf-ins');
  await p.type('#kf-txt', 'Kolana na zewnątrz.');
  assert.equal(await p.inputValue('#kf-txt'), '0:01,2 Kolana na zewnątrz.');
  assert.equal(await p.$$eval('#pvm button', a => a.length), 1);                     // kreska na pasku w tej chwili
  await p.$eval('#pvr', r => { r.value = '0'; r.dispatchEvent(new Event('input')); });
  await p.click('#pvm button');
  assert.ok(Math.abs(await p.$eval('#pvv', v => v.currentTime) - 1.2) < 0.05);       // kreska przewija film
  await p.click('#kf-ins');                                                           // druga chwila w nowej linii
  assert.equal(await p.inputValue('#kf-txt'), '0:01,2 Kolana na zewnątrz.\n0:01,2 ');
  await p.fill('#kf-txt', '0:01 Kolana na zewnątrz.');
  await shot(p, 'trener-filmy-telefon-ciemny.png');
  await p.click('#kf-save'); await p.waitForSelector('#kfw .saved');
  const save = calls.find(c => c.fn === 'trKomentarzFilm');
  assert.deepEqual(save.args, ['ania', 12, 'T1', 1, 3, '0:01 Kolana na zewnątrz.']);   // klient, tydzień, jednostka, ćwiczenie, seria, tekst
  assert.match(await p.textContent('.vsw'), /Film 1 z 2/);                           // skomentowany zostaje na liście do końca wizyty
  // pełny ekran i powiększenie
  await p.click('.fsb');
  assert.ok(await p.$('.pv.fs'));
  const box = await p.$eval('.pv.fs', e => { const r = e.getBoundingClientRect(); return [r.width, r.height]; });
  assert.deepEqual(box, [390, 844]);
  await p.dispatchEvent('.pv .stage', 'wheel', { deltaY: -100 });
  await p.dispatchEvent('.pv .stage', 'wheel', { deltaY: -100 });
  await p.dispatchEvent('.pv .stage', 'wheel', { deltaY: -100 });
  await p.dispatchEvent('.pv .stage', 'wheel', { deltaY: -100 });
  assert.match(await p.textContent('.pv .zoom'), /^1,7× · dotknij dwa razy/);
  assert.match(await p.$eval('#pvv', v => v.style.transform), /scale\(1\.7/);
  await p.screenshot({ path: path.join(SCREENS, 'trener-filmy-pelny-ekran.png') });
  for (let i = 0; i < 2; i++) { await p.dispatchEvent('.pv .stage', 'pointerdown', { pointerId: 1, clientX: 200, clientY: 300, isPrimary: true }); await p.dispatchEvent('.pv .stage', 'pointerup', { pointerId: 1, clientX: 200, clientY: 300, isPrimary: true }); }
  assert.equal(await p.$eval('#pvv', v => v.style.transform), '');                  // dwa dotknięcia = 1×
  await p.keyboard.press('Escape');
  assert.equal(await p.$('.pv.fs'), null);
  // następny film
  await p.click('[data-vgo="1"]'); await p.waitForSelector('.pv[data-file="film2"] video');
  assert.match(await p.textContent('.vsw'), /Film 2 z 2/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // komputer, jasny: lista, klawiatura; film, którego nie ma na Dysku = komunikat i link
  const c2 = [], s2 = await page(c2, { loggedIn: true });
  await s2.p.goto(base + 'trener.html#filmy'); await s2.p.click('.vi'); await s2.p.waitForSelector('.pv video');
  await s2.p.waitForFunction(() => document.querySelector('#pvv').duration > 1);
  await s2.p.keyboard.press('ArrowRight'); await s2.p.keyboard.press('ArrowRight');
  assert.ok(Math.abs(await s2.p.$eval('#pvv', v => v.currentTime) - 2 / 30) < 0.005);
  await s2.p.keyboard.press('2');
  assert.equal(await s2.p.$eval('#pvv', v => v.playbackRate), 0.5);
  await s2.p.keyboard.press('f'); assert.ok(await s2.p.$('.pv.fs')); await s2.p.keyboard.press('f'); assert.equal(await s2.p.$('.pv.fs'), null);
  assert.equal(await s2.p.isVisible('.vsw'), false);
  await shot(s2.p, 'trener-filmy-odtwarzacz-jasny.png');
  // film ma proporcje pliku (rozmiar w pikselach z wymiarów filmu), a nie sceny
  assert.ok(await s2.p.evaluate(() => { const v = document.querySelector('#pvv'), r = v.getBoundingClientRect(); return v.videoWidth > 0 && Math.abs(r.width / r.height - v.videoWidth / v.videoHeight) < 0.02; }));
  assert.deepEqual(s2.p.errors, []);
  await s2.ctx.close();
  // drugie wejście (service worker już działa): film gra od razu z film-strumien/, sw.js dokłada nagłówek i przekazuje Range
  const c5 = [], s5 = await page(c5, { loggedIn: true });
  await s5.p.goto(base + 'trener.html#filmy'); await s5.p.evaluate(() => navigator.serviceWorker.ready);
  await s5.p.reload(); await s5.p.waitForFunction(() => !!navigator.serviceWorker.controller);
  await s5.p.click('.vi'); await s5.p.waitForSelector('.pv video');
  assert.match(await s5.p.getAttribute('.pv video', 'src'), /^film-strumien\/film1\?t=tok-film$/);
  await s5.p.waitForFunction(() => document.querySelector('#pvv').duration > 1);
  await s5.p.keyboard.press('ArrowRight'); await s5.p.keyboard.press('ArrowRight');
  await s5.p.waitForFunction(() => Math.abs(document.querySelector('#pvv').currentTime - 2 / 30) < 0.005);
  const sm = s5.p.st.drive.filter(d => d.alt === 'media');
  assert.ok(sm.length && sm.every(d => d.tok === 'tok-film') && sm.some(d => d.range));   // bilet w nagłówku i zapytania o kawałek
  // „Czarny obraz, a słychać dźwięk?”: format z pliku i wymiary obrazu w przeglądarce, porady
  await s5.p.click('#pvh summary'); await s5.p.waitForFunction(() => /Plik: VP8/.test(document.querySelector('#pvh-b').textContent));
  assert.match(await s5.p.textContent('#pvh-b'), /Plik: VP8\. Przeglądarka widzi obraz \d+×\d+[\s\S]*Rozszerz klipy wideo[\s\S]*przyspieszenie graficzne[\s\S]*Otwórz na Dysku/);
  assert.deepEqual(s5.p.errors, []);
  await s5.ctx.close();
  // bilet wygasł w trakcie oglądania: nowy bilet i film gra dalej, bez komunikatu
  const c4 = [], s4 = await page(c4, { loggedIn: true, mediaExpired: true });
  await s4.p.goto(base + 'trener.html#filmy'); await s4.p.click('.vi'); await s4.p.waitForSelector('.pv video');
  await s4.p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1);
  assert.equal(c4.filter(c => c.fn === 'trFilm').length, 2);
  assert.equal(await s4.p.$('#pv-retry'), null);
  assert.deepEqual(s4.p.errors, []);
  await s4.ctx.close();
  // dźwięk bez obrazu (HEVC bez dekodera): komunikat z „Otwórz na Dysku”, bez „Spróbuj ponownie”
  const s6 = await page([], { loggedIn: true, noPic: true });
  await s6.p.goto(base + 'trener.html#filmy'); await s6.p.click('.vi'); await s6.p.waitForSelector('.pv .pmsg a');
  assert.match(await s6.p.textContent('.pv .pmsg'), /Słychać dźwięk, ale ta przeglądarka nie pokaże obrazu tego filmu\.Format: VP8\.Przeglądarka nie dekoduje obrazu tego filmu\.Przyspieszenie sprzętowe: w Edge.*Na Dysku film zagra/);
  assert.equal(await s6.p.$('#pv-retry'), null);
  assert.doesNotMatch(await s6.p.textContent('.pv .pmsg'), /Sklepu Microsoft/);   // podpowiedź o rozszerzeniu tylko w Edge
  assert.equal(await s6.p.getAttribute('.pv .pmsg a', 'href'), 'https://drive.google.com/file/d/film1/view');
  assert.deepEqual(await s6.p.evaluate(() => [tFmt(9.96, true), tFmt(69.97, true), tFmt(70.04, true), tFmt(59.99)]), ['0:10,0', '1:10,0', '1:10,0', '0:59']);
  assert.deepEqual(s6.p.errors, []);
  await s6.ctx.close();
  // Edge na Windows bez dekodera HEVC: podpowiedź o rozszerzeniu ze Sklepu Microsoft
  const s7 = await page([], { loggedIn: true, noPic: true, sniff: mp4Stsd('hvc1', 3840, 2160, 2, 18), ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0' });
  await s7.p.addInitScript(() => { if (window.MediaSource) MediaSource.isTypeSupported = t => !/hvc1/.test(t); });
  await s7.p.goto(base + 'trener.html#filmy'); await s7.p.click('.vi'); await s7.p.waitForSelector('.pv .pmsg a');
  await s7.p.screenshot({ path: path.join(SCREENS, 'trener-film-bez-obrazu.png') });
  assert.match(await s7.p.textContent('.pv .pmsg'), /Format: HEVC \(H\.265\), 3840×2160 \(4K\), 10 bitów, HDR \(HLG\)\.Ta przeglądarka nie obsługuje HEVC\. W Edge pomaga rozszerzenie „HEVC Video Extensions”.*Na Dysku film zagra.*wideo 1080p, bez „wydajnego wideo”/);
  assert.deepEqual(s7.p.errors, []);
  await s7.ctx.close();
  const s3 = await page([], { loggedIn: true, film404: true });
  await s3.p.goto(base + 'trener.html#filmy'); await s3.p.click('.vi'); await s3.p.waitForSelector('#pv-retry');
  assert.match(await s3.p.textContent('.pv .pmsg'), /Filmu nie ma już na Dysku/);
  assert.equal(await s3.p.getAttribute('.pv .pmsg a', 'href'), 'https://drive.google.com/file/d/film1/view');
  assert.deepEqual(s3.p.errors, []);
  await s3.ctx.close();
});

test('panel: prywatne wnioski trenera przy filmie i „Twoje wnioski” w Blokach (30.11)', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true, wn: true, vp: { width: 1180, height: 820 } });
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]');
  await p.click('[data-vk="film1|3"]'); await p.waitForSelector('#kf-pn-txt');
  await p.waitForSelector('#kf-ins:not([disabled])');                              // film wczytany: przerysowanie okna już było (jak w teście autozapisu)
  assert.match(await p.textContent('#kf-pn'), /klient tego nie widzi/);
  await p.fill('#kf-txt', 'Łokcie wysoko.');
  await p.fill('#kf-pn-txt', 'Kolana do środka w 3 seriach. Następny blok: przysiad z pauzą.');
  assert.equal(await p.inputValue('#kf-txt'), 'Łokcie wysoko.');                       // dwa osobne pola, osobny zapis
  await p.click('#kf-pn-save'); await p.waitForSelector('#kf-pn .saved');
  const save = calls.filter(c => c.fn === 'trWnioskiFilm').pop();
  assert.deepEqual(save.args, ['ania', 12, 'T1', 1, 3, 'Kolana do środka w 3 seriach. Następny blok: przysiad z pauzą.']);
  assert.equal(calls.filter(c => c.fn === 'trKomentarzFilm').length, 0);              // komentarz dla klienta nie poszedł
  assert.equal(await p.inputValue('#kf-txt'), 'Łokcie wysoko.');                       // szkic komentarza został
  await p.$eval('#kf-pn', el => el.scrollIntoView({ block: 'center' }));
  await shot(p, 'trener-filmy-wnioski.png');
  // karta klienta → Bloki: zbiór wniosków po ćwiczeniach, zakres blok B2 / wszystkie
  await p.goto(base + 'trener.html#k/ania/bloki'); await p.waitForSelector('#wn');
  assert.match(await p.textContent('[data-wna="0"]'), /Blok B2 od \d{2}\.\d{2} · 3/);
  assert.deepEqual(await p.$$eval('#wn .wng > b', a => a.map(x => x.firstChild.textContent)), ['Przysiad tylny', 'Wyciskanie na ławce']);
  assert.doesNotMatch(await p.textContent('#wn'), /Pięty odrywają/);                     // B1 dopiero pod „Wszystkie”
  await shot(p, 'trener-bloki-wnioski.png');
  await p.click('[data-wna="1"]'); assert.match(await p.textContent('#wn'), /Pięty odrywają/);
  await ctx.close();
});

// Filmy w oknie: po zmianie filmu `filmLoad` przerysowuje okno dopiero po odpowiedzi Dysku (rozmiar, plik). Kliknięcie
// trafione w tę chwilę gubi się (wciśnięcie na starym przycisku, puszczenie na nowym), więc test czeka na stan, nie na czas:
// najpierw film wczytany (#pvv, nic już nie przerysuje okna), potem strzałka, potem nagłówek z właściwą serią i jej film.
async function vReady(p, set) {
  await p.waitForFunction(s => { const t = document.querySelector('.vwin .vwh .t span');
    return !!t && t.textContent.endsWith('seria ' + s) && !!document.querySelector('.vwin #pvv'); }, set);
}
async function vGo(p, d, set) {
  await p.waitForSelector('.vwin #pvv');
  await p.click('.vwin [data-vgo="' + d + '"]');
  await vReady(p, set);
}

test('panel: ta sama uwaga do kilku serii, „Jak w serii N” i ostatnie uwagi do ćwiczenia (29.11)', async () => {
  // Ania ma dwa filmy przysiadu z tej samej jednostki (seria 3 i 1), bez komentarza; od 761 px film otwiera się w oknie
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]');
  await p.click('[data-vk="film1|3"]'); await vReady(p, 3); await p.waitForSelector('#kf-txt');
  assert.match(await p.textContent('#kf-same'), /Seria 3 · ten film/);
  assert.equal(await p.getAttribute('[data-kfa]', 'aria-pressed'), 'false');              // nic z góry: kolejnych filmów jeszcze nie widział
  assert.equal(await p.$('#kf-like'), null);                                               // nikt jeszcze nie skomentował tej jednostki
  await p.fill('#kf-txt', '0:01 Kolana na zewnątrz.\nŁokcie wysoko.');
  assert.equal(await p.textContent('#kf-save'), 'Zapisz');
  await p.click('[data-kfa]');                                                              // obejrzał serię 1: ten sam błąd
  assert.equal(await p.textContent('#kf-save'), 'Zapisz do 2 filmów');
  assert.equal(await p.inputValue('#kf-txt'), '0:01 Kolana na zewnątrz.\nŁokcie wysoko.');  // tekst zostaje po przełączeniu
  await shot(p, 'trener-filmy-ta-sama-uwaga.png');
  await p.click('#kf-save'); await p.waitForSelector('#kfw .saved');
  const save = calls.filter(c => c.fn === 'trKomentarzFilm').pop();
  assert.deepEqual(save.args, ['ania', 12, 'T1', 1, 3, '0:01 Kolana na zewnątrz.\nŁokcie wysoko.', [{ week: 12, day: 'T1', order: 1, set: 1 }]]);
  assert.match(await p.textContent('#kfw .saved'), /przy seriach 1, 3/);
  assert.equal(await p.$$eval('.vi .new.done', a => a.length), 2);                          // oba filmy oznaczone jako skomentowane
  // seria 1: ma już wspólną uwagę; „Jak w serii 3” w rzędzie przycisków i pigułka „ma komentarz”
  await vGo(p, 1, 1); await p.waitForSelector('#kf-like');
  assert.equal(await p.inputValue('#kf-txt'), 'Łokcie wysoko.');
  assert.match(await p.textContent('#kf-like'), /Jak w serii 3/);
  assert.match(await p.textContent('[data-kfa]'), /ma komentarz · dopisze/);
  // pusty komentarz: duża karta „Seria 3 ma już uwagę” z jednym przyciskiem (zwykła kolejność: film po filmie)
  await p.fill('#kf-txt', ''); await vGo(p, -1, 3); await vGo(p, 1, 1); await p.waitForSelector('#kf-likebox');
  assert.match(await p.textContent('#kf-likebox'), /Seria 3 ma już uwagę\s*Łokcie wysoko\./);
  await shot(p, 'trener-filmy-jak-w-serii.png');
  await p.click('#kf-like');
  assert.equal(await p.inputValue('#kf-txt'), 'Łokcie wysoko.');                            // bez linii z chwilą innego filmu
  assert.equal(await p.$('#kf-likebox'), null);
  // ostatnie uwagi do ćwiczenia: z komentarzy z 14 dni, bez tych, które już są w polu
  await p.fill('#kf-txt', ''); await vGo(p, -1, 3); await vGo(p, 1, 1); await p.waitForSelector('[data-kfq]');
  assert.deepEqual(await p.$$eval('[data-kfq]', a => a.map(b => b.textContent)), ['+ Łokcie wysoko.']);
  await p.click('[data-kfq="0"]');
  assert.equal(await p.inputValue('#kf-txt'), 'Łokcie wysoko.');
  assert.equal(await p.$('[data-kfq]'), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: Klienci (lista, kopiowanie linku, ustawienia klienta, nowy link, nowy klient)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.goto(base + 'trener.html#klienci');
  await p.waitForSelector('table.kl');
  assert.equal(await p.getAttribute('#nav a[data-v="klienci"]', 'aria-current'), 'page');
  const txt = await p.textContent('#main');
  assert.match(txt, /2 aktywnych · 1 nieaktywny/);
  assert.match(txt, /Ania.*PRO · zamiana dowolna · zmiany w treningu · ból zawsze · \+2 serie/s);
  assert.match(txt, /Bartek.*Prosty · zamiana od trenera · \+1 seria/s);
  assert.match(txt, /Ewa.*nieaktywny/s);
  assert.equal(await p.$$eval('table.kl tbody tr', t => t.map(r => r.querySelector('.who').textContent.trim())).then(a => a.join()), 'Ania,Bartek,Ewa');   // aktywni najpierw
  assert.equal(await p.$('tr.off [data-copy]'), null, 'nieaktywny bez kopiowania linku');
  // kopiowanie linku do schowka
  await p.click('[data-copy="bartek"]');
  await p.waitForSelector('[data-copy="bartek"].done');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'https://example.com/trening/?k=kbbbbbbbbbb2');
  await shot(p, 'trener-klienci-jasny.png');
  // ustawienia Bartka: zmiana trybu, zamiany, dodatkowych serii i sufitu, zapis
  await p.click('a.cp[href="#k/bartek/ustawienia"]');
  await p.waitForSelector('#kl-form');
  assert.equal(await p.getAttribute('.tabs a[href="#k/bartek/ustawienia"]', 'aria-current'), 'page');
  assert.deepEqual(await p.$$eval('.snav a', a => a.map(x => x.firstChild.textContent)), ['Aplikacja klienta', 'Co klient może zmieniać', 'Maile', 'Link i telefony', 'Asystent AI', 'Historia z innej aplikacji', 'Dane klienta (RODO)']);
  assert.equal(await p.isDisabled('#kl-save'), true, 'bez zmian nie ma czego zapisać');
  await p.click('[data-seg="mode"][data-val="PRO"]');
  await p.click('[data-sw="masters"]');
  await p.click('[data-num="oly"][data-d="2.5"]');
  // druga sekcja: szkic zostaje, zapis bierze zmiany z obu
  await p.click('.snav a[href="#k/bartek/ustawienia/zmiany"]');
  await p.waitForSelector('[data-seg="swap"]');
  await p.click('[data-seg="swap"][data-val="DOWOLNA"]');
  await p.click('[data-num="extra"][data-d="1"]');
  assert.match(await p.textContent('#kl-form'), /też w innych sekcjach/);
  assert.match(await p.textContent('#kl-form'), /Zmienione: 5/);
  await p.click('[data-num="extra"][data-d="-1"]');
  assert.match(await p.textContent('#kl-form'), /Zmienione: 4/, 'powrót do starej wartości nie liczy się jako zmiana');
  await p.click('#kl-save');
  await p.waitForSelector('#kl-form .saved');
  const u = calls.filter(c => c.fn === 'trKlientUstaw').pop();
  assert.equal(u.args[0], 'bartek');
  assert.deepEqual([u.args[1].mode, u.args[1].swap, u.args[1].masters, u.args[1].extra, u.args[1].oly, u.args[1].on, u.args[1].own], ['PRO', 'DOWOLNA', true, 1, 7.5, true, true]);
  assert.ok(u.token && !u.key, 'zapis tylko z biletem trenera');
  assert.match(await p.textContent('#kl-form'), /Zapisano/);
  assert.equal(await p.isDisabled('#kl-save'), true);
  await shot(p, 'trener-klient-ustawienia-jasny.png');
  // nowy link: dopiero po drugim dotknięciu
  await p.click('.snav a[href="#k/bartek/ustawienia/link"]');
  await p.waitForSelector('#kl-rekey');
  await p.click('#kl-rekey');
  assert.match(await p.textContent('#kl-rekey'), /Na pewno/);
  assert.equal(calls.filter(c => c.fn === 'trKlientLink').length, 0);
  await p.click('#kl-rekey');
  await p.waitForFunction(() => /knowylink001/.test(document.querySelector('#kl-link').textContent));
  assert.match(await p.textContent('#kl-linkc'), /Stary już nie działa/);
  // lista pokazuje nowe ustawienia
  await p.click('a[href="#klienci"]');
  await p.waitForSelector('table.kl');
  assert.match(await p.textContent('#main'), /Bartek.*PRO · zamiana dowolna · masters · \+1 seria · sufit 7,5%/s);
  // nowy klient: ID z imienia, błąd z serwera, potem sukces z linkiem
  await p.click('a[href="#klienci/nowy"]');
  await p.waitForSelector('#kl-new');
  await p.click('#kl-add');
  assert.match(await p.textContent('#kl-new .err'), /Podaj imię/);
  assert.equal(calls.filter(c => c.fn === 'trKlientNowy').length, 0);
  await p.fill('#kl-imie', 'Ania');
  assert.equal(await p.inputValue('#kl-id'), 'ania');
  await p.click('#kl-add');
  await p.waitForSelector('#kl-new .err');
  assert.match(await p.textContent('#kl-new .err'), /już istnieje/);
  await p.fill('#kl-imie', 'Żaneta Łoś');
  assert.equal(await p.inputValue('#kl-id'), 'zaneta-los');
  await p.click('[data-sw="masters"]');
  await p.click('#kl-add');
  await p.waitForSelector('.okbox');
  const n = calls.filter(c => c.fn === 'trKlientNowy').pop().args[0];
  assert.deepEqual(n, { imie: 'Żaneta Łoś', id: 'zaneta-los', mode: 'PROSTY', swap: 'TRENER', masters: true });
  assert.match(await p.textContent('#main'), /Dodano: Żaneta Łoś.*"zaneta-los".*knowy0000001/s);
  await p.click('[data-copy="zaneta-los"]');
  await p.waitForSelector('[data-copy="zaneta-los"].done');
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'https://example.com/trening/?k=knowy0000001');
  await p.click('a[href="#klienci"]');
  await p.waitForSelector('table.kl');
  assert.match(await p.textContent('#main'), /3 aktywnych · 1 nieaktywny/);
  // karta klienta prowadzi do ustawień
  await p.goto(base + 'trener.html#k/ania');
  await p.waitForSelector('.tabs a[href="#k/ania/ustawienia"]');
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // telefon, ciemny motyw
  for (const [scheme, nm] of [['dark', 'ciemny'], ['light', 'jasny']]) {
    const s2 = await page([], { loggedIn: true, vp: { width: 390, height: 844 }, scheme });
    // telefon z udostępnianiem: trzy przyciski w rzędzie (Kopiuj, Wyślij, Ustawienia) muszą się zmieścić
    await s2.ctx.addInitScript(() => { navigator.share = () => Promise.resolve(); });
    await s2.p.goto(base + 'trener.html#klienci/bartek');
    await s2.p.waitForSelector('#kl-form');
    assert.equal(await s2.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'bez przewijania w bok');
    await shot(s2.p, 'trener-klient-ustawienia-telefon-' + nm + '.png');
    await s2.p.goto(base + 'trener.html#klienci');
    await s2.p.waitForSelector('table.kl');
    assert.equal(await s2.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'lista bez przewijania w bok');
    assert.equal(await s2.p.$$eval('table.kl tr:not(.off) .lk', l => l.every(x => x.children.length === 3 && x.scrollWidth <= x.clientWidth && new Set([...x.children].map(b => b.offsetTop)).size === 1)), true, 'trzy przyciski w jednym rzędzie, bez ucięcia');
    await shot(s2.p, 'trener-klienci-telefon-' + nm + '.png');
    assert.deepEqual(s2.p.errors, []);
    await s2.ctx.close();
  }
});

test('panel: poranny mail (e-mail i przełącznik klienta, mail próbny, godzina w Ustawieniach)', async () => {
  for (const [scheme, vp] of [['light', null], ['dark', { width: 390, height: 844 }]]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    await p.goto(base + 'trener.html#k/bartek/ustawienia/maile'); await p.waitForSelector('#kl-email');
    assert.equal(await p.isDisabled('#kl-mailtest'), true, 'bez adresu nie ma mail próbnego');
    // włączenie bez adresu: błąd z serwera (atrapa przepuszcza), więc najpierw adres
    await p.fill('#kl-email', ' bartek@example.com ');
    await p.waitForFunction(() => !document.querySelector('#kl-save').disabled, null, { timeout: 3000 }).catch(() => {});   // pod obciążeniem zdarzenie input dociera chwilę później
    assert.equal(await p.isDisabled('#kl-save'), false, 'wpisany adres = jest co zapisać');
    await p.click('[data-sw="mail"]');
    assert.equal(await p.inputValue('#kl-email'), 'bartek@example.com', 'adres zostaje po przerysowaniu');
    assert.equal(await p.isDisabled('#kl-mailtest'), true, 'przed zapisem bez próby');
    assert.match(await p.textContent('#kl-form'), /Zapisz zmiany, potem wyślij próbę/);
    await p.click('#kl-save'); await p.waitForSelector('#kl-form .saved');
    const sent = calls.filter(c => c.fn === 'trKlientUstaw').pop().args[1];
    assert.equal(sent.email, 'bartek@example.com'); assert.equal(sent.mail, true);
    await p.click('#kl-mailtest'); await p.waitForSelector('#kl-form .mrow .saved');
    assert.deepEqual(calls.filter(c => c.fn === 'trMailProba').pop().args, ['bartek']);
    assert.match(await p.textContent('#kl-form .mrow'), /Wysłano do Ciebie: Trening A/);
    if (vp) { assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390)); await shot(p, 'trener-mail-klient-telefon-ciemny.png'); }
    else await shot(p, 'trener-mail-klient-jasny.png');
    // mail po komentarzu: przełącznik obok porannego, „ostatnio otwarta” w karcie linku
    await p.click('[data-sw="mailKom"]'); await p.click('#kl-save'); await p.waitForFunction(() => document.querySelector('#kl-save') && document.querySelector('#kl-save').disabled && document.querySelector('#kl-save').textContent === 'Zapisz zmiany');
    assert.equal(calls.filter(c => c.fn === 'trKlientUstaw').pop().args[1].mailKom, true);
    await p.click('.snav a[href="#k/bartek/ustawienia/link"]'); await p.waitForSelector('#kl-seen');
    assert.match(await p.textContent('#kl-seen'), /otwarta wczoraj · 1 telefon/);
    // lista: „mail rano” i „mail po komentarzu” w skrócie ustawień, „otwarta …” pod imieniem, ⚠ przy 3 telefonach
    await p.goto(base + 'trener.html#klienci'); await p.waitForSelector('table.kl');
    assert.match(await p.textContent('table.kl'), /Bartek.*mail rano · mail po komentarzu/s);
    assert.match(await p.textContent('table.kl'), /Ania.*otwarta 2 h temu ·\s+3 telefony/s);
    assert.equal(await p.locator('table.kl .seen b.warn').count(), 1, 'ostrzeżenie tylko u Ani');
    // Ustawienia: godzina i wynik dzisiejszej wysyłki
    await p.goto(base + 'trener.html#ustawienia/maile'); await p.waitForSelector('#mail-card');
    assert.match(await p.textContent('#mail-card'), /wysłano 2 maile \(Ania, Bartek\)/);
    assert.equal(await p.getAttribute('[data-hour="6"]', 'aria-pressed'), 'true');
    await p.click('[data-hour="7"]'); await p.waitForSelector('#mail-card .saved');
    assert.deepEqual(calls.filter(c => c.fn === 'trMailUstaw').pop().args, [7]);
    assert.equal(await p.getAttribute('[data-hour="7"]', 'aria-pressed'), 'true');
    assert.match(await p.textContent('#mail-card'), /ok\. 7:00/);
    if (!vp) await shot(p, 'trener-mail-ustawienia-jasny.png');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: Ustawienia → Mój trening: wybór siebie zapamiętuje klucz planu na urządzeniu (tr_own), „nie trenuję” go usuwa', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html#ustawienia/ja'); await p.waitForSelector('#ja-card');
  assert.match(await p.textContent('#ja-card .kstat'), /Nie wskazano/);
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_own')), null);
  await p.selectOption('#ja-sel', 'damian'); await p.click('#ja-save'); await p.waitForSelector('#ja-card .saved');
  assert.deepEqual(calls.filter(c => c.fn === 'trMojTrening').pop().args, ['damian']);
  assert.match(await p.textContent('#ja-card .kstat'), /Twój plan: Damian/);
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_own')), 'kDAMIAN000001');
  await shot(p, 'trener-moj-trening-jasny.png');
  await p.selectOption('#ja-sel', ''); await p.click('#ja-save'); await p.waitForFunction(() => /Nie wskazano planu/.test((document.querySelector('#ja-card .saved') || {}).textContent || ''));
  assert.equal(await p.evaluate(() => localStorage.getItem('tr_own')), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: odpowiedzi klientów na komentarze (pulpit, sesja, film)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html'); await p.waitForSelector('.rp .post');
  // karteczki „Odpisali” na ekranie Dziś: kto, odpowiedź (tekst, nie HTML), czego dotyczy i przejście
  assert.deepEqual(await p.$$eval('.rp .post', a => a.map(x => [x.querySelector('b').textContent, x.querySelector('p').textContent, x.querySelector('small').textContent, x.querySelector('.sb').textContent.trim()])),
    [['Ania', 'Dzięki! Kolano dziś <b>1/10</b>.', 'wt 17.11 · Trening T1', 'Sesja'], ['Bartek', 'Dzięki, w końcu poczułem start z podłogi', 'pn 16.11 · Rwanie · seria 2', 'Film']]);
  assert.equal(await p.$('.rp .post p b'), null);                                     // tekst klienta nie jest HTML-em
  assert.equal(await p.getAttribute('.rp .post:nth-of-type(1) .sb', 'href'), '#k/ania/sesje');
  await shot(p, 'trener-odpowiedzi-pulpit.png');
  // „Film”: skomentowany film, więc lista „Wszystkie” i od razu ten film z odpowiedzią pod komentarzem
  await p.click('.rp .post:nth-of-type(2) .sb');
  await p.waitForSelector('.pv[data-file="film4"]');
  assert.equal(await p.getAttribute('[data-vall="1"]', 'aria-pressed'), 'true');
  assert.match(await p.textContent('#kfw .rep'), /Bartek odpowiada · pn 16\.11\s*Dzięki, w końcu poczułem start z podłogi/);
  // sesja: odpowiedź pod komentarzem trenera i znak w nagłówku sesji
  await p.goto(base + 'trener.html#k/ania/sesje'); await p.waitForSelector('details.ses');
  const box = 'details.ses:has-text("tydz. 10 · T1")';
  assert.match(await p.textContent(box + ' summary'), / odpowiedź klienta/);
  assert.match(await p.textContent(box + ' .kedit .rep'), /Ania odpowiada · wt 17\.11\s*Dzięki! Kolano dziś <b>1\/10<\/b>\./);
  assert.equal(await p.$(box + ' .rep b'), null);                                     // tekst klienta nie jest HTML-em
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: blokada obcych skryptów (CSP) zatrzymuje wstrzyknięty kod', async () => {
  const { ctx, p } = await page([], { loggedIn: true });
  await p.goto(base + 'trener.html'); await p.waitForSelector('.r5');
  // tak wyglądałby atak przez tekst klienta, gdyby gdzieś zabrakło esc(): obrazek z kodem w onerror i wstawiony <script>
  await p.evaluate(() => {
    const d = document.createElement('div'); d.innerHTML = '<img src="nie-ma.png" onerror="window.__xss = 1">'; document.body.append(d);
    const s = document.createElement('script'); s.textContent = 'window.__xss2 = 1'; document.body.append(s);
  });
  await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => [window.__xss, window.__xss2].join()), ',');
  assert.ok(p.errors.length >= 2 && p.errors.every(e => /Content Security Policy/i.test(e)), p.errors.join('\n'));   // przeglądarka zgłosiła obie blokady
  await ctx.close();
});

test('panel: karta klienta → Plan jako siatka bloku (bloki, okno, przeciąganie, kopia z Shift, + Tydzień, Kopiuj tydzień)', async () => {
  for (const scheme of ['light', 'dark']) {
    const calls = [], { ctx, p } = await page(calls, { loggedIn: true, scheme });
    await p.goto(base + 'trener.html#k/ania/plan'); await p.waitForSelector('.pgg');
    assert.deepEqual(await p.$$eval('[data-pgb]', a => a.map(x => [x.textContent, x.getAttribute('aria-pressed')])), [['B1 · 6 tyg. · 11 z 12 zrobione', 'false'], ['B2 · 6 tyg. · 11 z 12 zrobione', 'true']]);
    assert.deepEqual(await p.$$eval('.pgw:not(.pgh) .pgl b', a => a.map(x => x.textContent)), ['Tydz. 7', 'Tydz. 8', 'Tydz. 9', 'Tydz. 10', 'Tydz. 11', 'Tydz. 12']);
    assert.match(await p.textContent('.pgc[data-kday="' + addDays(MON, 3) + '"]'), /T2 · Góra/);
    assert.match(await p.textContent('.pgc[data-kday="' + addDays(MON, 1) + '"]'), /T1 · Nogi✓/);
    await shot(p, 'trener-plan-siatka-' + (scheme === 'light' ? 'jasny' : 'ciemny') + '.png');
    if (scheme === 'dark') { assert.deepEqual(p.errors, []); await ctx.close(); continue; }
    // okno jednostki z siatki: ← → po jednostkach bloku
    await p.click('.pgc[data-kday="' + addDays(MON, 3) + '"] .ku'); await p.waitForSelector('#kw [data-kwedit]');
    assert.match(await p.textContent('#kw .kwh .eb'), /tydz\. 12 · T2/);
    await p.keyboard.press('ArrowLeft'); await p.waitForFunction(() => /tydz\. 12 · T1/.test((document.querySelector('#kw .kwh .eb') || {}).textContent));
    await p.keyboard.press('Escape'); assert.equal(await p.$('#kw'), null);
    // przeciągnięcie w tym samym tygodniu = nowy dzień; do innego tygodnia bez Shift = komunikat; z Shift = kopia
    await p.dragAndDrop('.pgc[data-kday="' + addDays(MON, 3) + '"] .ku', '.pgc[data-kday="' + addDays(MON, 4) + '"]');
    await p.waitForFunction(() => /→ pt 20\.11/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trPrzesun').pop().args, ['ania', { week: 12, day: 'T2', date: addDays(MON, 4) }]);
    // do innego tygodnia bez Shift = przeniesienie z pytaniem (tydzień z daty), Anuluj nic nie zapisuje, Przenieś = confirm
    const nP = calls.filter(c => c.fn === 'trPrzesun').length;
    await p.dragAndDrop('.pgc[data-kday="' + addDays(MON, 3) + '"] .ku', '.pgc[data-kday="' + addDays(MON, -3) + '"]');
    await p.waitForSelector('#kmsg [data-kmok]');
    assert.match(await p.textContent('#kmsg'), /z tyg\. 12 do tyg\. 11 jako T22/);
    await p.click('#kmsg [data-kmno]'); assert.equal(await p.$('#kmsg [data-kmok]'), null);
    await p.dragAndDrop('.pgc[data-kday="' + addDays(MON, 3) + '"] .ku', '.pgc[data-kday="' + addDays(MON, -3) + '"]');
    await p.click('#kmsg [data-kmok]');
    await p.waitForFunction(() => /teraz tyg\. 11 T22/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trPrzesun').slice(nP).map(c => c.args[1].confirm || false), [false, false, true]);
    await p.evaluate(([a, b]) => {                     // Playwright nie przekazuje Shift do zdarzeń przeciągania: zdarzenia z shiftKey ręcznie
      const dt = new DataTransfer(), src = document.querySelector('.pgc[data-kday="' + a + '"] .ku'), dst = document.querySelector('.pgc[data-kday="' + b + '"]');
      src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
      dst.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      dst.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, shiftKey: true }));
    }, [addDays(MON, 1), addDays(MON, -3)]);
    await p.waitForFunction(() => /Skopiowano/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trKopiuj').pop().args, ['ania', { units: [{ week: 12, day: 'T1' }], toWeek: 11, date: addDays(MON, -3) }]);
    // + Tydzień 13 = kopia ostatniego tygodnia bloku
    await p.click('[data-pgadd]');
    await p.waitForFunction(() => /tydz\. 13/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trKopiuj').pop().args, ['ania', { units: [{ week: 12, day: 'T1' }, { week: 12, day: 'T2' }], toWeek: 13 }]);
    // Kopiuj tydzień… (formularz), blok B1 nie ma wolnego tygodnia 7
    await p.click('[data-pgcp]'); await p.waitForSelector('#pg-from');
    assert.equal(await p.inputValue('#pg-to'), '13');
    await p.selectOption('#pg-from', '10'); await p.fill('#pg-to', '14'); await p.click('[data-pgcpgo]');
    await p.waitForFunction(() => /tydz\. 14/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trKopiuj').pop().args, ['ania', { units: [{ week: 10, day: 'T1' }, { week: 10, day: 'T2' }], toWeek: 14 }]);
    assert.equal(await p.$('#pg-from'), null);
    await p.click('[data-pgb="B1"]'); await p.waitForSelector('[data-pgb="B1"][aria-pressed="true"]');
    assert.equal(await p.isDisabled('[data-pgadd]'), true);
    // Lista = dotychczasowy widok z edycją w miejscu
    await p.click('[data-pgv="lista"]'); await p.waitForSelector('.pu');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // telefon: lista bez przełącznika
  const { ctx, p } = await page([], { loggedIn: true, scheme: 'dark', vp: { width: 390, height: 844 } });
  await p.goto(base + 'trener.html#k/ania/plan'); await p.waitForSelector('.pu');
  assert.equal(await p.$('.pgg'), null); assert.equal(await p.$('[data-pgv]'), null);
  await ctx.close();
});

test('panel: karta klienta → Plan, szybka zmiana kg / serii w niezrobionej jednostce (trPlan)', async () => {
  for (const [vp, scheme, sfx] of [[{ width: 1440, height: 900 }, 'light', 'jasny'], [{ width: 390, height: 844 }, 'dark', 'telefon-ciemny']]) {
    const calls = [];
    const { ctx, p } = await page(calls, { loggedIn: true, vp, scheme });
    await p.goto(base + 'trener.html#k/ania/plan'); await p.waitForSelector('.pu, .pgg'); if (await p.$('.pgg')) { await p.click('[data-pgv="lista"]'); await p.waitForSelector('.pu'); }
    // tylko niezrobiona jednostka (tydz. 12 T2, czwartek); dzisiejsza T1 ma serie w Logu → zablokowana, nie ma jej na liście
    assert.deepEqual(await p.$$eval('.pu', a => a.map(x => x.dataset.u)), ['12|T2']);
    assert.match(await p.textContent('.wkh'), /Tydzień 12\s*16\.11–22\.11 · blok B2 · 1 z 2 zrobione/);
    assert.match(await p.textContent('.pdn'), /✓T1 · Nogi\s*zrobiona wt 17\.11\s*Sesja ›/);           // zrobiona jednostka tygodnia: jedna linia do sesji
    assert.match(await p.textContent('.pu'), /cz 19\.11\s*T2 · Góra Prowadź\s*Edytuj[\s\S]*Wyciskanie na ławce3 × 5 · 47 kg · RPE ≤ 8[\s\S]*Podciąganie3 × 5 · RPE ≤ 8/);
    assert.equal(await p.getAttribute('.pu a.sb', 'href'), './?prowadz=ania&j=12%7CT2');
    assert.equal(await p.$('.pu a.sb.acc'), null);                              // główny (akcent) jest w nagłówku karty: przy jednostkach zwykłe ▶ Prowadź
    await p.click('.pu [data-pe="edit"]');
    const kg = '.pu input[data-pf="kg"][data-o="1"]', sets = '.pu input[data-pf="sets"][data-o="2"]', save = '.pu [data-pe="save"]';
    assert.equal(await p.evaluate(() => document.activeElement.dataset.pf), 'kg');      // od razu kursor w kg
    assert.equal(await p.isDisabled(save), true);                                        // bez zmian nie ma czego zapisać
    await p.fill(kg, '50');
    assert.equal(await p.$eval(kg, i => i.closest('.pc').className), 'pc pv-kg chg');
    assert.match(await p.textContent('.pu .pc.chg .was'), /było 47/);
    assert.match(await p.textContent(save), /Zapisz zmiany \(1\)/);
    await p.fill(sets, '0');                                                             // zła liczba serii: pole czerwone, zapis zablokowany
    assert.equal(await p.$eval(sets, i => i.getAttribute('aria-invalid')), 'true');
    assert.equal(await p.isDisabled(save), true);
    assert.match(await p.textContent('.pu .pef'), /Popraw zaznaczone pola/);
    await p.fill(sets, '4');
    await p.fill('.pu textarea[data-pf="unote"]', 'Ostatnia seria bez walki');
    assert.match(await p.textContent(save), /Zapisz zmiany \(3\)/);
    assert.equal(await p.$('.pu [data-pf="next"]'), null);                                // brak kolejnych tygodni tej jednostki
    if (sfx === 'jasny') await shot(p, 'trener-plan-edycja-jasny.png'); else await shot(p, 'trener-plan-edycja-telefon-ciemny.png');
    await p.click(save); await p.waitForSelector('.pu .saved');
    const req = calls.find(c => c.fn === 'trPlan');
    assert.deepEqual(req.args, ['ania', { week: 12, day: 'T2', ex: [{ order: 1, kg: '50' }, { order: 2, sets: '4' }], next: false, unote: 'Ostatnia seria bez walki' }]);
    const txt = await p.textContent('.pu');
    assert.match(txt, /Zapisano 3 zmiany · klient zobaczy je przy następnym otwarciu aplikacji/);
    assert.match(txt, /Od trenera\s*Ostatnia seria bez walki/);
    assert.match(txt, /Wyciskanie na ławce3 × 5 · 50 kg/);
    assert.match(txt, /Podciąganie4 × 5/);
    // błąd z serwera zostaje w edycji z komunikatem
    await p.click('.pu [data-pe="edit"]'); await p.fill('.pu textarea[data-pf="unote"]', 'błąd'); await p.click(save);
    await p.waitForSelector('.pu .pef .err[role="alert"]');
    assert.match(await p.textContent('.pu .pef'), /już zrobiona/);
    await p.click('.pu [data-pe="cancel"]');
    assert.equal(await p.$('.pu textarea'), null);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: pakiet treningów (Wymaga uwagi, Dziś trenują, karta klienta: nowy pakiet, trening poza aplikacją, licznik u klienta)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, pkg: true });
  await p.goto(base + 'trener.html');
  await p.waitForSelector('.r5');
  const grp = n => p.textContent('.ckg:has(h3:text-is("' + n + '"))');
  assert.match(await grp('Bartek'), /1 trening poza pakietem/);
  assert.match(await grp('Ania'), /Zostały 2 treningi z pakietu/);
  assert.match(await grp('Celina'), /Pakiet ważny do/);
  assert.match(await p.textContent('.r5[data-dz^="ania|"] .stc'), /pakiet 2 z 10/);
  await p.goto(base + 'trener.html#k/ania/przeglad'); await p.waitForSelector('#pakiet');
  assert.match(await p.textContent('.kpl'), /pakiet 2 z 10/);
  assert.match(await p.textContent('#pakiet'), /Pakiet treningów\s*Klient widzi licznik\s*2z 10 zostało/);
  assert.match(await p.textContent('#pakiet .pkh'), /Góra · prowadzony[\s\S]*trening w parku/);
  assert.equal(await p.$$eval('#pakiet .pkc i.u', a => a.length), 8);
  await shot(p, 'trener-pakiet.png');
  // licznik u klienta: przełącznik w karcie → trPakiet {mode: 'widok'}
  await p.click('#pk-show'); await p.waitForSelector('#pk-show[aria-checked="true"]');
  assert.deepEqual(calls.filter(c => c.fn === 'trPakiet').pop().args, ['ania', { mode: 'widok', show: true }]);
  // trening poza aplikacją
  await p.click('[data-pkf="korekta"]'); await p.waitForSelector('#pk-save');
  await p.fill('#pk-note', 'trening w parku'); await p.click('#pk-save');
  await p.waitForFunction(() => /^1/.test(document.querySelector('#pakiet .pkn b').textContent));
  let a = calls.filter(c => c.fn === 'trPakiet').pop().args[1];
  assert.equal(a.mode, 'korekta'); assert.equal(a.k, '-1'); assert.equal(a.note, 'trening w parku'); assert.equal(a.date, TODAY);
  // nowy pakiet: 12 treningów, reszta przechodzi
  await p.click('[data-pkf="nowy"]'); await p.waitForSelector('#pk-save');
  assert.match(await p.textContent('#pakiet .pkf'), /Niewykorzystane z obecnego \(1\) przejdą do nowego: razem 11/);
  await p.click('[data-seg="pk-n"][data-val="12"]');
  assert.match(await p.textContent('#pakiet .pkf'), /razem 13/);
  await p.fill('#pk-price', '1440'); await p.click('#pk-save');
  await p.waitForFunction(() => /^13/.test(document.querySelector('#pakiet .pkn b').textContent));
  a = calls.filter(c => c.fn === 'trPakiet').pop().args[1];
  assert.equal(a.mode, 'nowy'); assert.equal(a.n, 12); assert.equal(a.price, '1440'); assert.equal(a.from, TODAY);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// syntetyczny eksport Hevy: 3 treningi (jeden w dniu, w którym klient ma już trening w aplikacji)
const HEVY = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"']
  .concat([['1 Mar 2026', 'Nogi'], ['5 Mar 2026', 'Góra'], ['8 Mar 2026', 'Nogi']].flatMap(([d, t]) => (t === 'Nogi' ? [['Squat (Barbell)', 'warmup', 40, 8], ['Squat (Barbell)', 'normal', 100, 5], ['Squat (Barbell)', 'normal', 100, 5], ['Zercher Hold', 'normal', 60, '']]
    : [['Bench Press (Dumbbell)', 'normal', 26, 10], ['Bench Press (Dumbbell)', 'normal', 26, 9]]).map(([n, ty, kg, r], i) => `"${t}","${d}, 18:00","${d}, 19:05","","${n}",,"",${i},"${ty}",${kg},${r},,${r === '' ? 30 : ''},${ty === 'normal' && kg > 50 ? 8 : ''}`))).join('\n');

test('panel: historia z innej aplikacji (plik Hevy → podgląd → wczytanie → cofnięcie)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html#k/ania/ustawienia/import'); await p.waitForSelector('#import #hv-file', { state: 'attached' });
  assert.match(await p.textContent('#import'), /Hevy:.*Export Workouts[\s\S]*Strong:[\s\S]*szablon CSV/);
  assert.match(await p.getAttribute('#import a[download]', 'href'), /^data:text\/csv/);
  await p.setInputFiles('#hv-file', { name: 'hevy_workouts.csv', mimeType: 'text/csv', buffer: Buffer.from(HEVY) });
  await p.waitForSelector('#hv-go');
  assert.deepEqual(calls.filter(c => c.fn === 'trImport').pop().args[1], { mode: 'podglad', names: ['Squat (Barbell)', 'Zercher Hold', 'Bench Press (Dumbbell)'], dates: ['2026-03-01', '2026-03-05', '2026-03-08'] });
  await p.click('[data-hvfrom="all"]');
  let t = await p.textContent('#import');
  assert.match(t, /Rozpoznano: Hevy · 3 treningi w pliku/);
  assert.match(t, /2\s*treningi\s*6\s*serii roboczych\s*2\s*ćwiczeń/, 'dzień z treningiem w aplikacji pominięty');
  assert.match(t, /1 dzień już w aplikacji/);
  assert.match(t, /1 bez odpowiednika w bazie[\s\S]*Zercher Hold\s*zostaje pod tą nazwą/);
  assert.match(t, /Dopasowane do bazy: 1 z 2/);
  await shot(p, 'trener-import.png');
  await p.click('[data-sw="hv-taken"]');
  assert.match(await p.textContent('#hv-go'), /Wczytaj 3 treningi/);
  await p.click('[data-sw="hv-taken"]');
  await p.click('#hv-go');
  assert.match(await p.textContent('#hv-go'), /Na pewno\? Wczytaj 2/);
  assert.equal(calls.filter(c => c.fn === 'trImport' && c.args[1].mode === 'wczytaj').length, 0, 'pierwsze dotknięcie niczego nie zapisuje');
  await p.click('#hv-go'); await p.waitForSelector('#import .okbox');
  const a = calls.filter(c => c.fn === 'trImport').pop().args[1];
  assert.equal(a.mode, 'wczytaj'); assert.equal(a.src, 'hevy');
  assert.deepEqual(a.workouts.map(w => [w.day, w.date, w.title, w.ex.length]), [['H260301', '2026-03-01', 'Nogi', 2], ['H260308', '2026-03-08', 'Nogi', 2]]);
  assert.match(a.workouts[0].start, /^2026-03-01T\d{2}:00:00\.000Z$/);
  assert.deepEqual(a.workouts[0].ex[0].sets.map(s => s.t), ['R', 'W', 'W']);
  assert.deepEqual(a.workouts[0].ex[1].sets[0].sec, 30);
  t = await p.textContent('#import');
  assert.match(t, /Wczytano 2 treningi \(8 serii\)/);
  assert.match(t, /Hevy w aplikacji: 2 treningi, 01\.03\.2026 – 08\.03\.2026/);
  await p.click('#hv-undo'); assert.match(await p.textContent('#hv-undo'), /Na pewno/);
  await p.click('#hv-undo'); await p.waitForFunction(() => /Usunięto 2 treningi/.test(document.querySelector('#import').textContent));
  assert.equal(await p.$('#hv-undo'), null);
  // plik spoza obsługiwanych formatów
  await p.setInputFiles('#hv-file', { name: 'inne.csv', mimeType: 'text/csv', buffer: Buffer.from('a,b\n1,2') });
  await p.waitForFunction(() => /Nie rozpoznaję/.test(document.querySelector('#import').textContent));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: asystent AI klienta (zasady w Ustawieniach, klucz i uprawnienia klienta, zgłoszenia w „Wymaga uwagi”)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, agent: true });
  await p.addInitScript(() => {   // atrapa rozpoznawania mowy (mikrofon w czacie próbnym)
    window.SpeechRecognition = window.webkitSpeechRecognition = class { start(){ window.__mic = this; } stop(){ this.onend && this.onend(); }
      say(t){ this.onresult({ results: [[{ transcript: t }]] }); } };
  });
  await p.goto(base + 'trener.html'); await p.waitForSelector('.todo2 .ck');
  const it = await p.$$eval('.todo2 .ck', a => a.map(x => [x.querySelector('.tx span').textContent, x.className]));
  assert.deepEqual(it.filter(x => /asystenta AI/.test(x[0])).map(x => [x[0], /\bbad\b/.test(x[1])]), [['Czerwona flaga od asystenta AI', true]], 'propozycje tylko w karcie');
  // karta „Od asystenta AI”: zatwierdź (plan się zmienia), odrzuć z powodem i „zapamiętaj”, przeczytane zgłoszenie, odrzucone przez serwer
  assert.match(await p.textContent('#asy h2'), /Od asystenta AI · 3/);
  assert.match(await p.textContent('#asy .aodrz'), /Odrzucone przez serwer · 1/);
  assert.match(await p.textContent('[data-asy="ania|p|2"]'), /Przysiad → Przysiad przedni · tylko w tej jednostce.*Powód klienta: „barki bolą przy gryfie”/s);
  await shot(p, 'trener-od-asystenta.png');
  await p.click('[data-asy-ok="bartek|p|3"]'); await p.waitForSelector('[data-asy="bartek|p|3"] .err');
  assert.match(await p.textContent('[data-asy="bartek|p|3"] .err'), /Plan się zmienił/);
  await p.click('[data-asy-no="bartek|p|3"]'); await p.click('[data-asy-nogo="bartek|p|3"]');
  assert.match(await p.textContent('[data-asy="bartek|p|3"] .err'), /Napisz powód/);
  assert.equal(calls.filter(c => c.fn === 'trPropozycja').length, 1, 'bez powodu nic nie idzie');
  await p.fill('[data-asy-why="bartek|p|3"]', 'Najpierw technika na filmie'); await p.check('[data-asy-mem="bartek|p|3"]');
  await p.click('[data-asy-nogo="bartek|p|3"]'); await p.waitForFunction(() => !document.querySelector('[data-asy="bartek|p|3"]'));
  assert.deepEqual(calls.filter(c => c.fn === 'trPropozycja').pop().args, ['bartek|p|3', { mode: 'nie', why: 'Najpierw technika na filmie', zasada: true }]);
  assert.match(await p.textContent('#asy .saved'), /Bartek: odrzucone, powód pójdzie do klienta · dopisane do ograniczeń/);
  await p.click('[data-asy-ok="ania|p|2"]'); await p.waitForFunction(() => !document.querySelector('[data-asy="ania|p|2"]'));
  assert.deepEqual(calls.filter(c => c.fn === 'trPropozycja').pop().args, ['ania|p|2', { mode: 'tak', why: '', zasada: false }]);
  assert.match(await p.textContent('#asy .saved'), /Ania: zatwierdzone, plan zmieniony/);
  await p.click('.todo2 [data-asygo]');
  await p.click('[data-asy-read="ania|z|1"]'); await p.waitForFunction(() => !document.querySelector('[data-asy="ania|z|1"]'));
  assert.deepEqual(calls.filter(c => c.fn === 'trPropozycja').pop().args, ['ania|z|1', { mode: 'czytane', why: '', zasada: false }]);
  assert.equal(await p.$$eval('.todo2 .ck', a => a.filter(x => /asystenta AI/.test(x.textContent)).length), 0, 'przeczytana flaga znika z „Wymaga uwagi”');
  assert.match(await p.textContent('#asy'), /Nic nie czeka na decyzję/);
  // „Zrobił sam”: zmiana bota bez czekania, Cofnij po drugim dotknięciu
  assert.match(await p.textContent('#asy .asec'), /Zrobił sam · 7 dni/);
  assert.match(await p.textContent('[data-asy="ania|a|9"]'), /skrócony.*Wykroki 3 → 2 serie, Wspięcia pominięte.*Powód klienta: „mam tylko 45 minut”/s);
  await p.click('[data-asy-undo="ania|a|9"]'); assert.match(await p.textContent('[data-asy-undo="ania|a|9"]'), /Na pewno cofnąć/);
  assert.equal(calls.filter(c => c.fn === 'trPropozycja').length, 4, 'cofnięcie dopiero po drugim dotknięciu');
  await p.click('[data-asy-undo="ania|a|9"]'); await p.waitForFunction(() => !document.querySelector('[data-asy="ania|a|9"]'));
  assert.deepEqual(calls.filter(c => c.fn === 'trPropozycja').pop().args, ['ania|a|9', { mode: 'cofnij', why: '', zasada: false }]);
  assert.match(await p.textContent('#asy .saved'), /Ania: cofnięte, plan jak przed zmianą/);
  // Ustawienia: zasady trenera (sekcja 5 odrzucona, limity)
  await p.goto(base + 'trener.html#ustawienia'); await p.waitForSelector('#zasady-card');
  assert.match(await p.textContent('#zasady-card'), /Brak zasad/);
  assert.ok(await p.isDisabled('#zs-save'));
  await p.fill('#zs-t', '## 1. Ciężar\n1.1 RPE nie wyżej niż rpe_max.\n## 5. Ograniczenia per klient\nAnia: kolano');
  await p.click('#zs-save'); await p.waitForSelector('#zasady-card .err');
  assert.match(await p.textContent('#zasady-card .err'), /sekcję 5/);
  await p.fill('#zs-t', '## 1. Ciężar\n1.1 RPE nie wyżej niż rpe_max.');
  await p.click('[data-agnum="propozycje"][data-d="-1"]');
  await p.click('#zs-save'); await p.waitForSelector('#zasady-card .saved');
  const z = calls.filter(c => c.fn === 'trZasadyUstaw').pop().args;
  assert.equal(z[0], '## 1. Ciężar\n1.1 RPE nie wyżej niż rpe_max.'); assert.deepEqual(z[1], { skok_kg: 2.5, zapisy: 50, propozycje: 4, zgloszenia: 10 });
  assert.match(await p.textContent('#zasady-card .kstat'), /Zapisane/);
  await shot(p, 'trener-zasady-ai.png');
  // ustawienia klienta: klucz pokazany raz, uprawnienia, ograniczenia, instrukcja i OpenAPI
  await p.goto(base + 'trener.html#k/ania/ustawienia/asystent'); await p.waitForSelector('#agent #ag-new');
  assert.match(await p.textContent('#agent .kstat'), /Wyłączony/);
  // bez klucza (brak api_ustawienia): przełączniki, limit i ograniczenia wyszarzone z dopiskiem, „Utwórz klucz i włącz” jako przycisk główny
  assert.match(await p.textContent('#ag-offn'), /Zadziała po utworzeniu klucza\. Bez klucza bot nie ma żadnego dostępu\./);
  assert.ok(await p.$eval('#agent fieldset.agset', f => f.disabled && f.classList.contains('off')));
  for (const sel of ['[data-agsw="read"]', '[data-agsw="write"]', '[data-agsw="prop"]', '[data-agnum="limit"][data-d="10"]', '#ag-ogr']) assert.ok(await p.isDisabled(sel), sel);
  assert.equal(await p.$('#ag-save'), null, 'bez klucza nie ma czego zapisać');
  assert.equal(await p.getAttribute('#ag-new', 'class'), 'b p'); assert.equal(await p.textContent('#ag-new'), 'Utwórz klucz i włącz');
  await shot(p, 'trener-agent-ai-bez-klucza.png');
  await p.click('#ag-new'); await p.waitForSelector('#ag-key');
  assert.equal(await p.$('#ag-offn'), null); assert.ok(!(await p.isDisabled('[data-agsw="read"]')), 'po utworzeniu klucza przełączniki działają');
  assert.equal(await p.getAttribute('#ag-new', 'class'), 'cp');
  assert.equal(await p.textContent('#ag-key'), 'sz_' + '0123456789abcdef'.repeat(2));
  assert.match(await p.textContent('#agent .kstat'), /Włączony · klucz …cdef/);
  assert.match(await p.textContent('#agent .aglog'), /zaproponuj\s*odmowa · Najwyżej \+2,5 kg/);
  await p.click('#ag-new'); assert.match(await p.textContent('#ag-new'), /Na pewno/);
  assert.equal(calls.filter(c => c.fn === 'trAgentKlucz').length, 1, 'nowy klucz dopiero po drugim dotknięciu');
  assert.equal(await p.getAttribute('[data-agsw="auto"]', 'aria-checked'), 'false', '„Sam skraca i zamienia” domyślnie wyłączone');
  await p.click('[data-agsw="write"]'); await p.click('[data-agsw="auto"]'); await p.fill('#ag-ogr', 'Bez skoków na kolano lewe.');
  await p.click('[data-agnum="limit"][data-d="-10"]');
  assert.equal(await p.$('#kl-form'), null, 'formularz klienta jest w innej sekcji');
  await p.click('#ag-save'); await p.waitForSelector('#agent .saved');
  assert.deepEqual(calls.filter(c => c.fn === 'trAgentUstaw').pop().args, ['ania', { read: true, write: false, prop: true, auto: true, limit: 190, ogr: 'Bez skoków na kolano lewe.' }]);
  const oa = JSON.parse(decodeURIComponent((await p.getAttribute('#ag-oapi', 'href')).split(',')[1]));
  assert.equal(oa.openapi, '3.1.0'); assert.ok(oa.paths['/ciezarNaDzis'].get);
  await shot(p, 'trener-agent-ai.png');
  // lista klientów: znacznik AI tylko przy kliencie z włączonym asystentem
  await p.evaluate(() => { location.hash = '#klienci'; }); await p.waitForSelector('table.kl');
  assert.deepEqual(await p.$$eval('table.kl tr', t => t.filter(r => r.querySelector('.aitag')).map(r => r.querySelector('.who').textContent.trim())), ['Ania AI']);
  await p.evaluate(() => { location.hash = '#k/ania/ustawienia/asystent'; }); await p.waitForSelector('#agent #ag-new'); await p.waitForSelector('#agchat');
  // czat „Wypróbuj asystenta”: domyślnie próba, historia idzie w całości, kroki pod odpowiedzią, błąd przywraca wiadomość
  assert.equal(await p.$eval('#agchat', d => d.open), false, 'czat próbny zwinięty');
  await p.click('#agchat summary');
  assert.ok(await p.isDisabled('#ach-go'));
  assert.equal(await p.getAttribute('#ach-real', 'aria-checked'), 'false');
  // mikrofon: dyktowanie dopisuje tekst do pola, drugie dotknięcie zatrzymuje
  await p.click('#ach-mic'); await p.waitForSelector('#ach-mic.on');
  assert.match(await p.textContent('#agchat .acmic'), /Słucham/);
  await p.evaluate(() => window.__mic.say('Co mam dziś?'));
  assert.equal(await p.inputValue('#ach-in'), 'Co mam dziś?'); assert.ok(!(await p.isDisabled('#ach-go')));
  await p.click('#ach-mic'); await p.waitForSelector('#ach-mic:not(.on)');
  await p.click('#ach-go');
  await p.waitForSelector('#agchat .acm.a');
  assert.match(await p.textContent('#agchat .acm.a .acb'), /Dziś przysiad 3×5\.Najwyżej 102,5 kg/);
  assert.match(await p.textContent('#agchat .acst li.no'), /zapiszSerie\s*kg: 120\s*✕ Najwyżej 102,5 kg \(reguła 1\.9\)/);
  assert.match(await p.textContent('#agchat'), /Koszt rozmowy ok\. 0,03 USD/);
  await p.click('#ach-real'); await p.fill('#ach-in', 'Zrobiłem 3×5 po 120'); await p.click('#ach-go'); await p.waitForFunction(() => document.querySelectorAll('#agchat .acm.a').length === 2);
  const ac = calls.filter(c => c.fn === 'trAsystent');
  assert.deepEqual(ac[0].args, ['ania', [{ role: 'user', text: 'Co mam dziś?' }], { real: false }]);
  assert.deepEqual(ac[1].args[1].map(m => m.role), ['user', 'assistant', 'user']);
  assert.deepEqual(ac[1].args[1][1].steps.map(x => x.fn), ['plan', 'zapiszSerie'], 'akcje idą z historią');
  assert.match(await p.textContent('#agchat .acm.a .acx'), /ok\. 0,031 USD/); assert.deepEqual(ac[1].args[2], { real: true });
  await shot(p, 'trener-asystent-czat.png');
  await p.fill('#ach-in', 'błąd'); await p.click('#ach-go'); await p.waitForSelector('#agchat .err');
  assert.match(await p.textContent('#agchat .err'), /limit szkiców AI/);
  assert.equal(await p.inputValue('#ach-in'), 'błąd', 'nieudana wiadomość wraca do pola');
  assert.equal(await p.$$eval('#agchat .acm', a => a.length), 4);
  await p.click('#ach-clr'); assert.equal(await p.$$eval('#agchat .acm', a => a.length), 0);
  await p.click('#ag-off'); await p.click('#ag-off'); await p.waitForFunction(() => /Wyłączony/.test(document.querySelector('#agent .kstat').textContent));
  assert.equal(await p.$('#ag-key'), null, 'klucz znika po wyłączeniu');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: Filmy → „Analizuj” w „Tor sztangi i prędkość” (podstawiony track): wynik, raport i fazy bez błędu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  await p.goto(base + 'trener.html#filmy'); await p.click('.vi'); await p.waitForSelector('.pv video'); await p.waitForSelector('#pv-tor');
  await p.click('#pv-tor summary'); await p.waitForSelector('.torc');
  await p.waitForFunction(() => document.querySelector('#pvv').readyState >= 2);
  // film testowy nie ma talerza: track podstawiony, oddaje ruch wzorcowy (3 przysiady) w metrach jak prawdziwy
  await p.evaluate(() => { window.track = async () => { const pts = [], ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u); let T = 0;
    const seg = (dur, f) => { for (let k = 0; k < Math.round(dur * 30); k++, T += 1 / 30) pts.push(Object.assign({ t: T }, f(k / Math.round(dur * 30)))); };
    seg(0.3, () => ({ x: 0, y: 0 }));
    [0.55, 0.55, 0.5].forEach(r => { seg(1.1, u => ({ x: 0, y: -r * ss(u) })); seg(0.3, () => ({ x: 0, y: -r })); seg(0.7, u => ({ x: 0, y: -r + r * ss(u) })); seg(0.5, () => ({ x: 0, y: 0 })); });
    return Object.assign(pts, { end: 'still', raw: pts.map(() => [240, 135]) }); }; });
  const box = await p.$('.torc'); await box.scrollIntoViewIfNeeded(); const bb = await box.boundingBox();
  await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.click(bb.x + bb.width / 2 + 40, bb.y + bb.height / 2);
  await p.click('[data-tor="go"]');
  await p.waitForFunction(() => /Gotowe|przerwana/.test(document.querySelector('#pv-torb .tor-h').textContent), null, { timeout: 30000 });
  assert.match(await p.textContent('#pv-torb .tor-h'), /^Gotowe/, 'analiza bez wyjątku');
  assert.match(await p.textContent('#pv-torb .tor-res'), /powt\./);
  await p.waitForSelector('#pv-rap .rap');                                            // raport dostaje wynik z res.t0
  assert.match(await p.textContent('#pv-rap summary'), /Raport z filmu · 3 powtórzenia/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: Filmy → Raport z filmu (kontrole powtórzeń z toru, szkic AI do komentarza, tabela do wniosków)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  await p.goto(base + 'trener.html#filmy'); await p.click('.vi'); await p.waitForSelector('.pv video'); await p.waitForSelector('#pv-tor');
  await p.click('#pv-tor summary'); await p.waitForSelector('.torc');
  // film testowy nie ma talerza: wynik analizy z ruchu wzorcowego (przysiad od góry, zejście ok. 1 s, 3 powtórzenia, ostatnie płytsze i z odjazdem toru)
  await p.evaluate(() => { const pts = [], ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u); let T = 0;
    const seg = (dur, f) => { for (let k = 0; k < Math.round(dur * 30); k++, T += 1 / 30) pts.push(Object.assign({ t: T }, f(k / Math.round(dur * 30)))); };
    seg(0.3, () => ({ x: 0, y: 0 }));
    [[0.55, 0.02], [0.55, 0.03], [0.48, 0.08]].forEach(([r, w]) => { seg(1.1, u => ({ x: w * ss(u), y: -r * ss(u) })); seg(0.3, () => ({ x: w, y: -r })); seg(0.7, u => ({ x: w * (1 - ss(u)), y: -r + r * ss(u) })); seg(0.5, () => ({ x: 0, y: 0 })); });
    rapDraw(PUL.videos.find(v => v.file === 'film1'), '', TL.analyse(pts, '')); });
  await p.waitForSelector('#pv-rap .rap');
  assert.match(await p.textContent('#pv-rap summary'), /Raport z filmu · 3 powtórzenia/);
  assert.match(await p.textContent('#pv-rap .hint'), /tempa z planu 3010/);
  assert.equal(await p.$$eval('#pv-rap .rck li', l => l.length), 4);
  assert.deepEqual(await p.$$eval('#pv-rap .rs', a => a.map(x => x.dataset.st)), ['bad', 'ok', 'warn', 'warn']);   // zejście, prędkość, zakres, tor
  assert.match(await p.textContent('#pv-rap .rck'), /Za szybko.*Płycej: P3.*Ucieka od pionu/s);
  await shot(p, 'trener-raport-filmu-jasny.png');
  // szkic AI: liczby z raportu do serwera, tekst do pola komentarza (bez zapisu)
  await p.click('[data-rap="ai"]'); await p.waitForSelector('#pv-rap .rat');
  const ai = (await callsOf(calls, 'trRaportSzkic', 1))[0].args;
  assert.deepEqual(ai.slice(0, 5), ['ania', 12, 'T1', 1, '3']);
  assert.match(ai[5], /^Zejście \(s\): .* → Za szybko/);
  await p.click('[data-rap="short"]'); await p.waitForFunction(() => /Krótko/.test(document.querySelector('#pv-rap .rat').textContent));
  assert.deepEqual((await callsOf(calls, 'trRaportSzkic', 2))[1].args[6].tweak, 'krocej');
  await p.click('[data-rap="ins"]');
  assert.match(await p.inputValue('#kf-txt'), /^1\. Krótko\./);
  assert.equal(calls.filter(c => c.fn === 'trKomentarzFilm').length, 0);                // klient zobaczy dopiero po „Zapisz”
  await p.click('[data-rap="pn"]');
  assert.match(await p.inputValue('#kf-pn-txt'), /^Raport z filmu, seria 3:\nZejście \(s\)/);
  assert.equal(calls.filter(c => c.fn === 'trWnioskiFilm').length, 0);
  // kąty ze szkieletu (17.12): znana chwila startu toru, szkielet niepoliczony = wiersz „Nie policzone” z „Policz szkielet”
  await p.evaluate(() => { const v = PUL.videos.find(v => v.file === 'film1'); RAPS[vKey(v)].res.t0 = 0; rapDraw(v, ''); });
  assert.equal(await p.$$eval('#pv-rap .rck li', l => l.length), 5);
  assert.match(await p.textContent('#pv-rap .rck li:last-child'), /Kolano i tułów \(szkielet\).*Nie policzone/s);
  assert.ok(await p.$('#pv-rap [data-rap="szk"]'));
  // po policzeniu (tu wynik podstawiony): kolano i tułów w dole każdego powtórzenia, P3 płycej i bardziej pochylony
  await p.evaluate(() => { const v = PUL.videos.find(v => v.file === 'film1'), res = RAPS[vKey(v)].res, bots = res.reps.map(r => res.t[r.s]), low = [[62, 38], [63, 39], [71, 47]];
    const raw = [], knee = [], trunk = []; for (let t = 0; t < 8; t += 1 / 30) { const k = bots.findIndex(b => Math.abs(t - b) < 0.2); raw.push({ t, fix: false }); knee.push(k < 0 ? 170 : low[k][0]); trunk.push(k < 0 ? 10 : low[k][1]); }
    SKL.film1 = { res: { frames: [] }, ser: { raw, knee, trunk, lows: [] }, fix: {} }; rapRe(v); });
  assert.equal(await p.$$eval('#pv-rap .rck li', l => l.length), 6);
  assert.deepEqual(await p.$$eval('#pv-rap .rs', a => a.slice(4).map(x => x.dataset.st + ' ' + x.textContent)), ['warn zwróć uwagę: Płycej: P3', 'warn zwróć uwagę: Pochyla się: P3']);
  assert.deepEqual(await p.$$eval('#pv-rap .rck li:nth-child(5) .v i', a => a.map(x => x.textContent)), ['P162', 'P263', 'P371']);
  await p.$eval('#pv-rap .rck li:nth-child(5)', e => e.scrollIntoView({ block: 'center' })); await shot(p, 'trener-raport-szkielet-jasny.png');
  await p.evaluate(() => { delete SKL.film1; });
  // boje: bez raportu, tylko dopisek
  await p.evaluate(() => { const pts = Array.from({ length: 40 }, (_, k) => ({ t: k / 30, x: 0, y: k < 30 ? 0.9 * (1 - Math.cos(Math.PI * k / 30)) / 2 : 0.9 }));
    rapDraw(PUL.videos.find(v => v.file === 'film1'), '', TL.analyse(pts, 'R')); });
  assert.match(await p.textContent('#pv-rap'), /tylko dla ćwiczeń siłowych/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: Filmy → Wgraj z komputera (osoba, trening, seria, tor sztangi, wnioski, wysyłka na Dysk, postęp)', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true, vbt: true });
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('.vi');
  await p.click('.wgb'); await p.waitForSelector('#wg-drop');
  await p.setInputFiles('#wg-file', { name: 'DJI_0042_przysiad.webm', mimeType: 'video/webm', buffer: FILM });
  await p.waitForSelector('#wgv');
  assert.match(await p.textContent('.wgl'), /DJI_0042_przysiad\.webm/);
  assert.match(await p.textContent('.wgl'), /Tor sztangi policzysz po wybraniu ćwiczenia/);
  await p.selectOption('#wg-who', 'ania'); await p.waitForSelector('#wg-u');
  const units = await p.$$eval('#wg-u option', o => o.map(x => x.textContent));
  assert.match(units[1], /Nogi · tydz\. 12/);                                       // najnowszy trening na górze, bez przyszłych
  assert.ok(!units.some(u => /Góra · tydz\. 12/.test(u)));
  await p.selectOption('#wg-u', '12|T1'); await p.selectOption('#wg-ex', '1');
  assert.equal(await p.$$eval('.wgs', b => b.length), 4);                              // 3 serie z planu + nowa
  assert.match(await p.textContent('.wgs[data-wgs="2"]'), /84 kg × 5 · RPE 8 · 0,61 m\/s/);
  // postęp ćwiczenia: wykres prędkości, tory, tabela
  assert.match(await p.textContent('.wgp'), /Postęp: Przysiad tylny/);
  assert.equal(await p.$$eval('.wgp svg.path path', a => a.length), 4);
  assert.match(await p.textContent('.wgp table'), /0,61/);
  assert.match(await p.textContent('.wgp .wgleg'), /84 kg/);
  // nowa seria: kg / powt. / RPE
  await p.click('.wgs[data-wgs="4"]');
  assert.equal(await p.isDisabled('#wg-go'), true);
  await p.fill('#wg-kg', '90'); await p.fill('#wg-reps', '3');
  assert.equal(await p.isDisabled('#wg-go'), false);
  // tor sztangi: kadr, środek i krawędź talerza, analiza w przeglądarce
  await p.click('#wg-tor summary'); await p.waitForSelector('.torc');
  await p.waitForFunction(() => document.querySelector('#wgv').readyState >= 2);
  const box = await p.$('.torc'); await box.scrollIntoViewIfNeeded(); const bb = await box.boundingBox();
  await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2);
  await p.mouse.click(bb.x + bb.width / 2 + 40, bb.y + bb.height / 2);
  assert.match(await p.textContent('.tor-h'), /px = 450 mm/);
  await p.click('[data-tor="go"]');
  await p.waitForFunction(() => /Gotowe|przerwana/.test(document.querySelector('.tor-h').textContent), null, { timeout: 30000 });
  // wynik z ruchu wzorcowego (film testowy nie ma talerza): tak, jak gdyby analiza wykryła jedno powtórzenie
  await p.evaluate(() => { const pts = Array.from({ length: 40 }, (_, k) => ({ t: k / 30, x: 0, y: k < 30 ? 0.6 * (1 - Math.cos(Math.PI * k / 30)) / 2 : 0.6 })); WG.res = TL.analyse(pts, ''); });
  await p.fill('#wg-note', 'Kolana mniej do środka, tor prosty.');
  await p.fill('#wg-fc', 'Dobra seria!');
  await p.click('.wgs[data-wgs="4"]');                                                // przerysowanie z wynikiem toru (pola zostają)
  assert.match(await p.textContent('#wg-go'), /Wyślij film i zapisz tor/);
  assert.equal(await p.inputValue('#wg-kg'), '90');
  assert.equal(await p.inputValue('#wg-note'), 'Kolana mniej do środka, tor prosty.');
  await shot(p, 'trener-wgraj-jasny.png');
  await p.click('#wg-go');
  await p.waitForSelector('.wgok');
  assert.match(await p.textContent('.wgok'), /Przysiad tylny, seria 4, tor i prędkość, wnioski/);
  const wg = p.st.wg; assert.equal(wg[0], 'ania');
  assert.deepEqual([wg[1].week, wg[1].day, wg[1].order, wg[1].set, wg[1].size, wg[1].origin], [12, 'T1', 1, '4', FILM.length, new URL(base).origin]);
  assert.deepEqual(p.st.put, ['bytes 0-' + (FILM.length - 1) + '/' + FILM.length]);   // plik prosto na Dysk (bez serwera skryptu)
  const fs1 = p.st.fs[0][1];
  assert.equal(fs1.link, 'https://drive.google.com/file/d/wgfilm/view');
  assert.deepEqual([fs1.kg, fs1.reps, fs1.note, fs1.forClient, fs1.set], ['90', '3', 'Kolana mniej do środka, tor prosty.', 'Dobra seria!', '4']);
  assert.ok(fs1.vbt > 0.4 && fs1.height >= 59 && JSON.parse(fs1.path).length > 5, JSON.stringify(fs1).slice(0, 200));
  // film od razu na liście Filmy
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('.vi');
  await p.click('[data-vall="1"]');
  assert.match(await p.textContent('.vlist'), /Przysiad tylny.*seria 4/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: pominięcie jednostki w oknie kalendarza („Pomiń…” z powodem) i przywrócenie pominiętej', async () => {
  for (const [vp, scheme, sfx] of [[null, 'light', 'jasny'], [{ width: 390, height: 844 }, 'dark', 'telefon-ciemny']]) {
    let calls = [], { ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme }, vp ? { vp } : {}));
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
    await p.click('.ku:has-text("Ania"):has-text("Góra")'); await p.waitForSelector('#kw [data-kwskip]');
    assert.equal(await p.isVisible('#kw .kwskf'), false);
    await p.click('#kw [data-kwskip]'); assert.equal(await p.isVisible('#kw .kwskf'), true);
    await p.click('#kw [data-kwskipgo]'); assert.match(await p.textContent('#kw .kwmsg'), /Wpisz powód/);
    assert.equal(calls.filter(c => c.fn === 'trPomin').length, 0);
    await p.fill('#kw [data-kwwhy]', 'regeneracja'); await p.click('#kw [data-kwskipgo]');
    await p.waitForFunction(() => /Pominięta: Ania/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trPomin').pop().args, ['ania', { week: 12, day: 'T2', why: 'regeneracja' }]);
    assert.equal(await p.$('#kw'), null);
    assert.deepEqual(p.errors, []);
    await ctx.close();
    // pominięta: wyszarzona z powodem, bez przeciągania; okno z „Przywróć do planu”
    calls = []; ({ ctx, p } = await page(calls, Object.assign({ loggedIn: true, scheme, skip: true }, vp ? { vp } : {})));
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
    const ku = '.ku.st-skip:has-text("Ania")';
    assert.match(await p.textContent(ku), /pominięta.*regeneracja · przeniesiono do tyg\. 12 T1/s);
    assert.equal(await p.getAttribute(ku, 'draggable'), null);
    assert.match(await p.textContent('.kleg'), /pominięta/);
    await p.click(ku); await p.waitForSelector('#kw [data-kwunskip]');
    assert.match(await p.textContent('#kw .kwsk'), /regeneracja · przeniesiono/);
    assert.equal(await p.$('#kw [data-kwedit]'), null); assert.equal(await p.$('#kw [data-kwdel]'), null);
    await shot(p, 'trener-pominieta-' + sfx + '.png');
    await p.click('#kw [data-kwunskip]');
    await p.waitForFunction(() => /Przywrócono do planu/.test((document.querySelector('#kmsg') || {}).textContent));
    assert.deepEqual(calls.filter(c => c.fn === 'trPomin').pop().args, ['ania', { week: 12, day: 'T2', undo: true }]);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: rysowanie po filmie (✎ Rysuj: linia, kąt, cofnij, zapis do Log.rysunki, kreski na pasku, miniatury; 30.11)', async () => {
  const calls = [], errs = [], { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]');
  await p.click('[data-vk="film1|3"]');
  await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1);
  assert.equal(await p.isVisible('#pvrt'), false);
  // płótno leży dokładnie na obrazie filmu
  const fit = await p.evaluate(() => { const a = document.querySelector('#pvv').getBoundingClientRect(), b = document.querySelector('#pvc').getBoundingClientRect(); return [a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height].map(x => Math.round(x)); });
  assert.deepEqual(fit, [0, 0, 0, 0]);
  await p.click('[data-pv="draw"]');
  assert.equal(await p.getAttribute('[data-pv="draw"]', 'aria-pressed'), 'true');
  await p.waitForSelector('#pvrt:not([hidden]) [data-rt="line"]');
  await p.waitForSelector('#pvf:not([hidden]) [data-ft]');
  assert.equal(await p.$$eval('#pvf [data-ft]', a => a.length), 10);                  // pasek miniatur
  await p.$eval('#pvr', r => { r.value = '0.5'; r.dispatchEvent(new Event('input')); });
  // linia myszą (płótno mierzone po kliknięciu narzędzia: kliknięcie może przewinąć stronę)
  await p.$eval('[data-rt="line"]', b => b.click()); await p.$eval('#pvc', c => c.scrollIntoView({ block: 'center' }));
  const cb = await p.$eval('#pvc', c => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  const at = (fx, fy) => [cb.x + fx * cb.w, cb.y + fy * cb.h];
  await p.mouse.move(...at(0.2, 0.2)); await p.mouse.down(); await p.mouse.move(...at(0.5, 0.6), { steps: 5 }); await p.mouse.up();
  // kąt: trzy stuknięcia (bark, biodro, kolano) = 90°
  await p.$eval('[data-rt="angle"]', b => b.click());
  for (const q of [[0.5, 0.2], [0.5, 0.5], [0.8, 0.5]]) await p.mouse.click(...at(...q));
  assert.match(await p.textContent('#pvrs'), /2 rysunki · niezapisane/);
  const px = await p.$eval('#pvc', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  assert.ok(px > 200, 'na płótnie coś widać: ' + px);
  // cofnij i ponów
  await p.click('[data-ra="undo"]'); assert.match(await p.textContent('#pvrs'), /1 rysunek · niezapisane/);
  await p.click('[data-ra="redo"]'); assert.match(await p.textContent('#pvrs'), /2 rysunki/);
  // napis: pole w pasku narzędzi zamiast okienka przeglądarki (18.12); Esc anuluje, Enter wstawia
  await p.$eval('[data-rt="text"]', b => b.click()); await p.mouse.click(...at(0.3, 0.3));
  await p.waitForSelector('#pvrx'); await p.press('#pvrx', 'Escape'); assert.equal(await p.$('#pvrx'), null);
  assert.match(await p.textContent('#pvrs'), /2 rysunki/);
  await p.mouse.click(...at(0.3, 0.3)); await p.fill('#pvrx', 'Kolano'); await p.press('#pvrx', 'Enter');
  assert.equal(await p.$('#pvrx'), null); assert.match(await p.textContent('#pvrs'), /3 rysunki/);
  await p.click('[data-ra="undo"]'); assert.match(await p.textContent('#pvrs'), /2 rysunki/);
  await p.$eval('[data-rt="line"]', b => b.click());
  assert.equal(await p.$$eval('#pvm button.rm', a => a.length), 1);                    // jedna chwila z rysunkami na pasku
  await shot(p, 'trener-filmy-rysuj.png');
  await p.click('[data-ra="save"]'); await p.waitForFunction(() => /Zapisane/.test(document.querySelector('#pvrs').textContent));
  const save = calls.filter(c => c.fn === 'trRysunki').pop();
  assert.deepEqual(save.args.slice(0, 5), ['ania', 12, 'T1', 1, 3]);
  const items = save.args[5].items;
  assert.deepEqual(items.map(x => [x.k, x.t, x.d, x.p.length]), [['line', 0.5, 1.5, 2], ['angle', 0.5, 1.5, 3]]);
  assert.ok(Math.abs(items[0].p[0][0] - 0.2) < 0.02 && Math.abs(items[0].p[1][1] - 0.6) < 0.02);
  // poza chwilą rysunku płótno puste; wyjście z trybu rysowania chowa narzędzia
  await p.$eval('#pvr', r => { r.value = '0.2'; r.dispatchEvent(new Event('input')); });
  await p.waitForFunction(() => { const c = document.querySelector('#pvc'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; });
  await p.click('[data-pv="draw"]');
  assert.equal(await p.isVisible('#pvrt'), false); assert.equal(await p.isVisible('#pvf'), false);
  assert.deepEqual(errs, []);
  await ctx.close();
});

// Omówienie filmu głosem, część 2 (8.12, docs/zmiany/2026-12-08-omowienie-panel.md): mikrofon udawany tonem z oscylatora (bez zgody i bez urządzenia)
test('panel: omówienie filmu głosem (Omów → głos i ruchy filmu → odsłuch → wyślij; usuń zapisane; 8.12)', async () => {
  const calls = [], errs = [], { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  p.on('pageerror', e => errs.push(e.message));
  await ctx.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { const ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.connect(d); o.start(); return d.stream; }; });
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]');
  await p.click('[data-vk="film1|3"]');
  await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1);
  assert.equal(await p.isVisible('#om-rc'), false);
  await p.click('[data-pv="om"]');
  await p.waitForSelector('#om-t');
  assert.equal(await p.getAttribute('[data-pv="om"]', 'aria-pressed'), 'true');
  assert.match(await p.textContent('[data-pv="om"]'), /Nagrywam/);
  assert.equal(await p.isVisible('#om-rc'), true);
  // ruchy filmu: przewinięcie suwakiem, odtwarzanie, pauza, tempo ½×
  await p.$eval('#pvr', r => { r.value = '0.4'; r.dispatchEvent(new Event('input')); });
  await p.waitForTimeout(350);
  await p.click('[data-spd="0.5"]');
  await p.click('[data-pv="play"]'); await p.waitForTimeout(400); await p.click('[data-pv="play"]');
  // rysunek w czasie nagrania trafia do omówienia, nie do stałych rysunków filmu
  await p.click('[data-pv="draw"]'); await p.waitForSelector('#pvrt:not([hidden]) [data-rt="line"]');
  assert.match(await p.textContent('#pvrs'), /Nagrywasz omówienie/);
  assert.equal(await p.getAttribute('[data-ra="save"]', 'disabled'), '');
  await p.$eval('[data-rt="line"]', b => b.click()); await p.$eval('#pvc', c => c.scrollIntoView({ block: 'center' }));
  const cb = await p.$eval('#pvc', c => { const r = c.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
  await p.mouse.move(cb.x + 0.2 * cb.w, cb.y + 0.3 * cb.h); await p.mouse.down(); await p.mouse.move(cb.x + 0.6 * cb.w, cb.y + 0.6 * cb.h, { steps: 5 }); await p.mouse.up();
  await p.waitForFunction(() => /rysunek: linia/.test(document.querySelector('#om-l').textContent));
  await shot(p, 'trener-filmy-omowienie-nagrywanie.png');
  await p.waitForTimeout(300);
  await p.click('[data-om="stop"]');
  await p.waitForSelector('[data-om="send"]');
  assert.equal(await p.getAttribute('[data-pv="om"]', 'aria-pressed'), 'false');
  assert.equal(await p.isVisible('#om-rc'), false);
  const list = await p.textContent('#pv-om .oml');
  for (const w of [/przewinięcie do 0:00,4/, /tempo ½×/, /odtwarzanie od/, /pauza na/, /rysunek: linia/]) assert.match(list, w);
  assert.match(await p.textContent('#pvrs'), /Wybierz narzędzie|zapisane/);                      // stałe rysunki filmu bez zmian
  await p.click('[data-pv="draw"]');
  await shot(p, 'trener-filmy-omowienie-odsluch.png');
  // odsłuch z ruchami: zegar idzie, film idzie za scenariuszem
  await p.click('[data-om="play"]');
  await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#om-pt').textContent) || /Odsłuchaj/.test(document.querySelector('[data-om="play"]').textContent), null, { timeout: 8000 });
  if (/Zatrzymaj/.test(await p.textContent('[data-om="play"]'))) await p.click('[data-om="play"]');
  // wysyłka: plik na Dysk (sesja resumable), potem scenariusz przy serii i linia w komentarzu
  await p.click('[data-om="send"]');
  await p.waitForFunction(() => /Wysłane/.test(document.querySelector('#pv-om').textContent));
  const wg = calls.find(c => c.fn === 'trOmowienieWgraj'), om = calls.filter(c => c.fn === 'trOmowienie').pop();
  assert.equal(wg.args[0], 'ania'); assert.match(wg.args[1].mimeType, /^audio\//); assert.ok(wg.args[1].size > 0);
  assert.deepEqual([wg.args[1].week, wg.args[1].day, wg.args[1].order, wg.args[1].set, wg.args[1].name], [12, 'T1', 1, 3, 'Przysiad tylny']);
  assert.match(wg.args[1].fileName, /^omowienie\.(m4a|webm|ogg)$/);
  assert.deepEqual(om.args.slice(0, 5), ['ania', 12, 'T1', 1, 3]);
  const o = om.args[5];
  assert.equal(o.f, 'wgfilm'); assert.ok(o.dur > 0.8 && o.dur < 30, 'długość ' + o.dur); assert.deepEqual(om.args[6], { kom: true });
  assert.deepEqual(o.ev.slice(0, 2).map(e => e.k), ['rate', 'pause']);
  assert.ok(o.ev.some(e => e.k === 'draw' && e.i.k === 'line'), 'rysunek w scenariuszu');
  assert.ok(o.ev.every((e, i) => !i || e.t >= o.ev[i - 1].t), 'ruchy po kolei');
  assert.match(await p.inputValue('#kf-txt'), /^🎙 Omówienie 0:0\d/);
  assert.equal(calls.filter(c => c.fn === 'trRysunki').length, 0);
  // zapisane omówienie: usunięcie po drugim dotknięciu
  assert.match(await p.textContent('#pv-om'), /Omówienie 0:0\d/);
  await p.click('[data-om="del"]'); assert.match(await p.textContent('[data-om="del"]'), /Na pewno/);
  await p.click('[data-om="del"]');
  await p.waitForFunction(() => !document.querySelector('#pv-om').textContent.trim());
  const del = calls.filter(c => c.fn === 'trOmowienie').pop();
  assert.equal(del.args[5], '');
  assert.equal(await p.inputValue('#kf-txt'), '');
  assert.deepEqual(errs, []);
  await ctx.close();
});

test('panel: porównanie dwóch filmów obok siebie (Porównaj → wybór → wspólny pasek, wyrównanie startu, zamiana; 3.12)', async () => {
  for (const [scheme, vp] of [['light', { width: 1180, height: 820 }], ['dark', { width: 1180, height: 820 }], ['light', { width: 820, height: 1180 }]]) {
    const calls = [], errs = [], { ctx, p } = await page(calls, { loggedIn: true, scheme, vp });
    p.on('pageerror', e => errs.push(e.message));
    const sfx = (vp.width > vp.height ? 'poziom-' : 'pion-') + (scheme === 'dark' ? 'ciemny' : 'jasny');
    await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]');
    // film bez drugiego filmu tego ćwiczenia: bez przycisku
    await p.click('[data-vall="1"]'); await p.click('[data-vk="film3|2"]'); await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1);
    assert.equal(await p.$('[data-pv="cmp"]'), null);
    await p.click('.vwh [data-vx]'); await p.click('[data-vk="film1|3"]'); await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1);
    await p.click('[data-pv="cmp"]'); await p.waitForSelector('#cmpk');
    assert.equal(await p.getAttribute('[data-cmpb="film2|1"]', 'aria-checked'), 'true');          // jedyny kandydat zaznaczony od razu
    assert.match(await p.textContent('[data-cmpb="film2|1"]'), /seria 1 · 80 kg × 5.*ta jednostka/s);
    if (vp.width > vp.height) await shot(p, 'trener-porownanie-wybor-' + sfx + '.png');
    await p.click('#cmp-go');
    await p.waitForFunction(() => ['#cv0', '#cv1'].every(s => document.querySelector(s) && document.querySelector(s).duration > 1));
    assert.match(await p.textContent('.vwh .t'), /Porównanie · obok siebie/);
    assert.match(await p.textContent('.cmpt'), /Ciężar.*80 kg × 5.*80 kg × 5.*Wysiłek.*🟡 średnio.*🟢 lekko/s);
    const t = () => p.evaluate(() => ['#cv0', '#cv1'].map(s => Math.round(document.querySelector(s).currentTime * 30)));
    // klatka naprzód przesuwa oba
    await p.click('[data-cm="fwd"]'); await p.waitForFunction(() => document.querySelector('#cv1').currentTime > 0.02);
    assert.deepEqual(await t(), [1, 1]);
    // mały pasek przesuwa tylko prawy film; „Wyrównaj start” = oba od tej chwili
    await p.$eval('#cmr1', el => { el.value = 0.5; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForFunction(() => Math.abs(document.querySelector('#cv1').currentTime - 0.5) < 0.02);
    assert.deepEqual(await t(), [1, 15]);
    await p.click('[data-cm="sync"]'); assert.match(await p.textContent('#cmm'), /Wyrównane/);
    assert.equal(await p.isVisible('#cms1'), true);
    await p.click('[data-cm="fwd"]'); await p.click('[data-cm="fwd"]');
    await p.waitForFunction(() => Math.round(document.querySelector('#cv1').currentTime * 30) === 17);
    assert.deepEqual(await t(), [3, 17]);
    // wspólny pasek: chwila 0,5 s od startu w obu filmach
    await p.$eval('#cmr', el => { el.value = 0.5; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForFunction(() => Math.round(document.querySelector('#cv1').currentTime * 30) === 30);
    assert.deepEqual(await t(), [16, 30]);
    // odtwarzanie: oba grają, drugi trzyma się pierwszego
    await p.click('[data-cm="play"]'); await p.waitForTimeout(500);
    const d = await p.evaluate(() => { const a = document.querySelector('#cv0'), b = document.querySelector('#cv1'); return { pa: a.paused, pb: b.paused, drift: Math.abs((b.currentTime - 1 / 30 * 15) - a.currentTime) }; });
    assert.equal(d.pa, false); assert.equal(d.pb, false); assert.ok(d.drift < 0.15, 'rozjazd ' + d.drift);
    await p.click('[data-cm="play"]'); await p.waitForFunction(() => document.querySelector('#cv1').paused);
    await p.$eval('#cmr', el => { el.value = 0.4; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await p.waitForTimeout(200);
    await shot(p, 'trener-porownanie-' + sfx + '.png');
    // zamiana stron i koniec porównania
    const tag0 = await p.textContent('.cst.ca .ctag');
    await p.click('[data-cm="swap"]'); await p.waitForFunction(() => document.querySelector('#cv0') && document.querySelector('#cv0').duration > 1);
    assert.notEqual(await p.textContent('.cst.ca .ctag'), tag0);
    await p.click('[data-cm="x"]'); await p.waitForSelector('#pvv');
    assert.equal(await p.$('.pv.cmp'), null);
    assert.equal(calls.filter(c => !/^tr(Pulpit|Film|Klienci|Cw)/.test(c.fn)).length, 0, 'porównanie nic nie zapisuje: ' + calls.map(c => c.fn).join(','));
    assert.deepEqual(errs, []); assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// Czytelność głównych ekranów panelu (1.12, przegląd po #195, D6): kontrast tekstu wg WCAG 1.4.3, czcionki ≥ 12 px, bez poziomego przewijania,
// a na telefonie i iPadzie (dotyk) także cele ≥ 44 px. KNOWN = problemy znane z przeglądu, do poprawy w PR „panel na wspólnych częściach”;
// lista tylko maleje (nowy problem przerywa test). A11Y_DUMP=plik zapisuje pełną listę.
// PR 7 przeglądu po #195 (1.12): pomoc trenera w panelu (web/pomoc-trener.json), znak ? przy ukrytych gestach,
// „Kopiuj z instrukcją” przy linku klienta i strona „Pierwsze kroki” dla nowego klienta
test('panel: Pomoc (tematy z pliku, szukanie, adres #pomoc/<temat>, znak ? przy gestach, „Więcej” na telefonie)', { timeout: 90000 }, async () => {
  const H = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'web', 'pomoc-trener.json'), 'utf8'));
  const ids = H.grupy.flatMap(g => g.tematy.map(t => t.id));
  assert.equal(new Set(ids).size, ids.length, 'id tematów bez powtórzeń');
  H.grupy.forEach(g => g.tematy.forEach(t => { assert.ok(t.h && t.t.length && t.k, t.id + ': nagłówek, treść i słowa do szukania'); assert.match(t.id, /^[a-z]+$/); }));
  const used = [...fs.readFileSync(path.join(__dirname, '..', 'web', 'trener.js'), 'utf8').matchAll(/hq\('([a-z]+)'/g)].map(m => m[1]);
  assert.ok(used.length >= 4); used.forEach(id => assert.ok(ids.includes(id), 'znak ? prowadzi do istniejącego tematu: ' + id));
  const { ctx, p } = await page([], { loggedIn: true });
  await p.goto(base + 'trener.html#dzis'); await p.waitForSelector('#hlp');
  await p.click('#hlp'); await p.waitForSelector('#hq-l');
  assert.equal(await p.getAttribute('#hlp', 'aria-current'), 'page');
  assert.deepEqual(await p.$$eval('#hq-l .hqc h2', a => a.map(x => x.textContent)), H.grupy.map(g => g.h));
  assert.equal(await p.$$eval('#hq-l details', a => a.length), ids.length);
  assert.equal(await p.$$eval('#hq-l details[open]', a => a.length), 0, 'bez adresu tematu wszystko zwinięte');
  assert.ok(await p.$$eval('#hq-filmy kbd', a => a.length) >= 5, 'klawisze jak klawisze');
  assert.equal(await p.$eval('#hq-filmy', d => d.innerHTML.includes('`') || d.innerHTML.includes('**')), false, 'bez znaczników z pliku');
  // szukanie: zostają tematy z tym słowem, reszta i puste grupy znikają
  await p.fill('#hq-q', 'shift');
  assert.deepEqual(await p.$$eval('#hq-l details:not([hidden])', a => a.map(d => d.id)), ['hq-plan']);
  assert.equal(await p.$eval('#hq-plan', d => d.open), true);
  assert.equal(await p.$$eval('#hq-l .hqc:not([hidden])', a => a.length), 1);
  await p.fill('#hq-q', 'zzzz'); assert.equal(await p.isVisible('#hq-none'), true);
  await p.fill('#hq-q', ''); assert.equal(await p.$$eval('#hq-l details:not([hidden])', a => a.length), ids.length);
  // adres tematu: otwarty i widoczny na górze ekranu
  await p.goto(base + 'trener.html#pomoc/pakiety'); await p.waitForSelector('#hq-pakiety[open]'); await p.waitForTimeout(100);
  assert.equal(await p.$eval('#hq-pakiety', d => { const r = d.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight - 100; }), true, 'temat na ekranie');
  // znak ? przy gestach: kalendarz, okno jednostki, siatka planu, odtwarzacz
  await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.hq[href="#pomoc/kalendarz"]');
  const hb = await p.$eval('.hq[href="#pomoc/kalendarz"]', a => { const r = a.getBoundingClientRect(); return [r.width, r.height, a.getAttribute('aria-label')]; });
  assert.deepEqual(hb.slice(0, 2), [44, 44], 'cel dotyku 44 px'); assert.match(hb[2], /^Pomoc: /);
  await p.click('.ku:has-text("Ania"):has-text("Góra")'); await p.waitForSelector('#kw .hq[href="#pomoc/jednostka"]');
  await p.click('#kw .hq'); await p.waitForSelector('#hq-jednostka[open]');
  assert.equal(await p.isVisible('#kw'), false, 'zmiana adresu zamyka okno jednostki');
  await p.goto(base + 'trener.html#k/ania/plan'); await p.waitForSelector('.hq[href="#pomoc/plan"]');
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]'); await p.click('[data-vk="film1|3"]');
  await p.waitForSelector('.hq[href="#pomoc/filmy"]');
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // telefon: Pomoc w „Więcej”
  const t = await page([], { loggedIn: true, vp: { width: 390, height: 844 } });
  await t.p.goto(base + 'trener.html#wiecej'); await t.p.waitForSelector('.mo a[href="#pomoc"]');
  await t.p.click('.mo a[href="#pomoc"]'); await t.p.waitForSelector('#hq-l');
  await t.p.goto(base + 'trener.html#pomoc/asystent'); await t.p.waitForSelector('#hq-asystent[open]'); await t.p.waitForTimeout(100);
  const [y, sy] = await t.p.$eval('#hq-asystent', d => [d.getBoundingClientRect().top, scrollY]);
  assert.ok(sy > 0 && y >= 56 && y < 844 - 120, 'ostatni temat przewinięty na ekran, pod pasek: ' + y + ' / ' + sy);
  await t.p.goto(base + 'trener.html#pomoc'); await t.p.waitForSelector('#hq-l');
  assert.equal(await t.p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'bez przewijania w bok');
  await shot(t.p, 'trener-pomoc-telefon.png');
  assert.deepEqual(t.p.errors, []);
  await t.ctx.close();
});

test('panel: link klienta z instrukcją („Kopiuj z instrukcją”, „Pierwsze kroki ›”, „↗ Wyślij…” z wiadomością)', async () => {
  const { ctx, p } = await page([], { loggedIn: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await p.addInitScript(() => { navigator.share = d => { window.__shared = d; return Promise.resolve(); }; });
  await p.goto(base + 'trener.html#k/bartek/ustawienia/link'); await p.waitForSelector('[data-copyi="bartek"]');
  const link = 'https://example.com/trening/?k=kbbbbbbbbbb2', pk = 'https://example.com/trening/pierwsze-kroki.html';
  assert.equal(await p.getAttribute('a.cp[href$="pierwsze-kroki.html"]', 'href'), pk);
  assert.equal(await p.getAttribute('a.cp[href$="pierwsze-kroki.html"]', 'target'), '_blank');
  await p.click('[data-copyi="bartek"]'); await p.waitForSelector('[data-copyi="bartek"].done');
  const msg = await p.evaluate(() => navigator.clipboard.readText());
  assert.equal(msg, ['Cześć Bartek! Twój link do aplikacji treningowej:', link, '', 'Jak zacząć (2 minuty): dodaj aplikację na ekran główny, zapisz pierwszą serię i nagraj film.', pk].join('\n'));
  assert.match(await p.textContent('[data-copyi="bartek"]'), /Skopiowano/);
  assert.match(await p.textContent('[data-copy="bartek"]'), /Kopiuj link/, 'zwykłe kopiowanie bez zmian');
  const sh = await p.$('[data-share="bartek"]');
  assert.ok(sh, '↗ Wyślij… tam, gdzie jest navigator.share'); await sh.click(); await p.waitForFunction(() => window.__shared);
  assert.equal(await p.evaluate(() => window.__shared.text), msg, 'Wyślij też z instrukcją');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Pierwsze kroki: strona bez skryptów i danych klienta, zrzuty w 2×, czytelna na telefonie i komputerze (jasny i ciemny)', { timeout: 60000 }, async () => {
  const { probe, unknown } = require('./a11y');
  const html = fs.readFileSync(path.join(__dirname, '..', 'web', 'pierwsze-kroki.html'), 'utf8');
  assert.doesNotMatch(html, /<script/i); assert.match(html, /script-src 'none'/);
  assert.doesNotMatch(html, /[?&]k=k/, 'bez klucza klienta');
  for (const [vp, scheme] of [[{ width: 390, height: 844 }, 'light'], [{ width: 390, height: 844 }, 'dark'], [{ width: 1180, height: 820 }, 'light'], [{ width: 1180, height: 820 }, 'dark']]) {
    const { ctx, p } = await page([], { vp, scheme, touch: vp.width < 768 });
    await p.goto(base + 'pierwsze-kroki.html'); await p.waitForSelector('main .st');
    await p.evaluate(async () => { for (const i of document.images) { i.loading = 'eager'; if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; }); } });
    const imgs = await p.$$eval('img[src^="pk/"]', a => a.map(i => [i.getAttribute('src'), i.naturalWidth, +i.getAttribute('width'), i.naturalHeight, +i.getAttribute('height')]));
    assert.equal(imgs.length, 4);
    imgs.forEach(([src, nw, w, nh, h]) => { assert.equal(nw, 2 * w, src + ': ostrość 2×'); assert.ok(Math.abs(nh - 2 * h) <= 1, src + ': proporcje z atrybutów'); });
    assert.equal(await p.$$eval('main .st', a => a.length), 7);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(unknown(await probe(p, { targets: vp.width < 768 }), []), [], vp.width + ' ' + scheme);
    if (vp.width < 768 && scheme === 'light') await shot(p, 'pierwsze-kroki-telefon.png');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

const A11Y_KNOWN_PANEL = [];
// PR 5 przeglądu po #195: panel składa się z tych samych przycisków co aplikacja (web/styl.html). Panel jest gęstszy (wysokość, odstęp),
// ale krój, rozmiar, kolory, obrys i zaokrąglenie mają być te same: zwykły (.b, .sb), główny (.b.p, .sb.acc), niszczący (.cp.danger / .b.x).
test('panel = aplikacja: przyciski zwykły, główny i niszczący wyglądają tak samo (jasny i ciemny)', { timeout: 60000 }, async () => {
  const PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'textTransform', 'letterSpacing', 'borderTopStyle', 'borderTopWidth', 'borderTopColor', 'backgroundColor', 'color', 'borderTopLeftRadius'];
  const look = (p, sel) => p.$eval(sel, (e, props) => { const cs = getComputedStyle(e); return Object.fromEntries(props.map(k => [k, cs[k]])); }, PROPS);
  let lightApp;
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], { loggedIn: true, scheme, pkg: true });
    await p.goto(base + 'styl.html'); await p.waitForSelector('#s-main');
    const app = { main: await look(p, '#s-main'), std: await look(p, '#s-std'), bad: await look(p, '#s-bad') };
    lightApp = lightApp || app;
    // kajet (docs/wyglad.md „Kajet”): przyciski na karteczkach są obłe i z grubszym obrysem, ale krój, rozmiar, wersaliki i kolory jak w aplikacji;
    // karteczki wyglądają tak samo w obu motywach, więc ich przyciski porównujemy z jasnym motywem aplikacji
    const KJ = ['fontFamily', 'fontSize', 'textTransform', 'letterSpacing', 'backgroundColor', 'color'], kj = o => Object.fromEntries(KJ.map(k => [k, o[k]]));
    await p.goto(base + 'trener.html#dzis'); await p.waitForSelector('.r5 .sb.acc');
    assert.deepEqual(kj(await look(p, '.r5 .sb.acc')), kj(lightApp.main), scheme + ': ▶ Prowadź = przycisk główny');
    const ch = o => { const r = kj(o); if (scheme === 'dark') delete r.color; return r; };   // ciemny: na tablicy tekst kredą (--chalk-*)
    assert.deepEqual(ch(await look(p, '.dz-para')), ch(app.std), scheme + ': ⇆ Prowadź parę = przycisk zwykły');
    await p.goto(base + 'trener.html#k/ania/przeglad'); await p.waitForSelector('.kgo');
    const kgo = await look(p, '.kgo'); delete kgo.borderTopStyle; delete kgo.borderTopWidth; delete kgo.borderTopColor;
    // kajet: główny na kartce i na tablicy w kolorach jasnego motywu
    const m = Object.assign({}, app.main, { backgroundColor: lightApp.main.backgroundColor, color: lightApp.main.color }); delete m.borderTopStyle; delete m.borderTopWidth; delete m.borderTopColor;
    assert.deepEqual(kgo, m, scheme + ': ▶ Prowadź trening w nagłówku karty = przycisk główny');
    await p.goto(base + 'trener.html#k/ania/ustawienia/rodo'); await p.waitForSelector('#rodo-del');
    const bad = await look(p, '#rodo-del'), b2 = Object.assign({}, app.bad);
    // ciemny: na tablicy kolor niszczący to kreda --chalk-bad (5,6:1), więc sprawdzamy tylko obrys
    for (const k of scheme === 'dark' ? ['borderTopStyle', 'borderTopWidth'] : ['borderTopStyle', 'borderTopWidth', 'borderTopColor', 'color']) assert.equal(bad[k], b2[k], scheme + ': Usuń dane klienta = niszczący (' + k + ')');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('panel: czytelność Dziś, Kalendarz, Klienci, karta klienta, link klienta, Filmy, Ustawienia, Pomoc (telefon, iPad, komputer; jasny i ciemny)', { timeout: 240000 }, async () => {
  const { probe, unknown } = require('./a11y');
  const bad = [];
  const routes = ['dzis', 'kalendarz', 'klienci', 'k/ania/przeglad', 'k/ania/plan', 'k/ania/sesje', 'k/bartek/ustawienia/link', 'filmy', 'ustawienia', 'pomoc'];
  for (const [vp, width, height, touch] of [['tel', 390, 844, true], ['ipad', 820, 1180, true], ['komputer', 1440, 900, false]]) for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], { loggedIn: true, scheme, vp: { width, height }, pkg: true, agent: true, touch });   // ekran dotykowy: (pointer: coarse)
    for (const r of routes) {
      await p.goto(base + 'trener.html#' + r); await p.waitForSelector('#main h1, #main h2, #main .kh'); await p.waitForTimeout(300);
      unknown(await probe(p, { targets: touch }), A11Y_KNOWN_PANEL).forEach(x => bad.push(`${vp} ${scheme} ${r} · ${x}`));
    }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  if (process.env.A11Y_DUMP) fs.writeFileSync(process.env.A11Y_DUMP, [...new Set(bad)].join('\n'));
  assert.deepEqual([...new Set(bad)], []);
});

// Szkielet ruchu (PR 4a, prototyp): prawdziwy MediaPipe Pose z web/mp/ (pobiera tools/mp-pobierz.js) pod blokadą CSP panelu
// ('wasm-unsafe-eval'), na syntetycznym filmie przysiadu z boku (tests/fixtures/przysiad.webm: rysowana postać, 2 powtórzenia, 4,4 s, 30 kl./s;
// prawdziwy kąt kolana na dole 54°, tułów 43° od pionu; rysuje go tests/fixtures/przysiad-film.js).
const PRZYSIAD = fs.readFileSync(path.join(__dirname, 'fixtures', 'przysiad.webm'));
test('panel: szkielet ruchu przy filmie (iPad): wykresy, najniżej, przesunięcie punktu, wstawienie do komentarza', { timeout: 240000 }, async () => {
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'mp-pobierz.js')], { stdio: 'inherit' });
  for (const scheme of ['light', 'dark']) {
    const calls = [], { ctx, p } = await page(calls, { loggedIn: true, film: PRZYSIAD, scheme, touch: true, vp: scheme === 'light' ? { width: 1194, height: 834 } : { width: 834, height: 1194 } });   // iPad poziomo / pionowo
    await p.goto(base + 'trener.html#filmy'); await p.click('[data-vk="film1|3"]'); await p.waitForSelector('.pv video');
    await p.waitForFunction(() => document.querySelector('#pvv').duration > 4);
    assert.equal(await p.getAttribute('[data-pv="szk"]', 'aria-pressed'), 'false');
    await p.click('[data-pv="szk"]');                                                 // „Szkielet”: sekcja się otwiera i liczy od razu
    await p.waitForSelector('#pv-szkb svg.skg', { timeout: 180000 });
    assert.equal(await p.getAttribute('[data-pv="szk"]', 'aria-pressed'), 'true');
    assert.equal(await p.$$eval('#pv-szkb svg.skg', a => a.length), 2);              // kąt kolana i tułów
    const lows = await p.$$eval('[data-skt]', a => a.map(b => [Number(b.dataset.skt), Number(/(\d+)°/.exec(b.textContent)[1])]));
    assert.equal(lows.length, 2, 'dwa powtórzenia: ' + JSON.stringify(lows));
    lows.forEach(([t, k], i) => { assert.ok(Math.abs(t - (1.4 + 2 * i)) < 0.4, 'dół powtórzenia ' + (i + 1) + ' w ' + t + ' s'); assert.ok(k > 35 && k < 95, 'kolano na dole ' + k + '°'); });
    assert.match(await p.textContent('#pv-szkb'), /ms na klatkę/);
    // dół drugiego powtórzenia: szkielet na filmie i liczby „teraz”
    await p.click('[data-skt]:nth-of-type(2)'); await p.waitForFunction(() => /^0:03/.test(document.querySelector('#pvt').textContent) && /teraz \d+°/.test(document.querySelector('[data-skn="knee"]').textContent));
    assert.ok(await p.$eval('#pvs', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n > 500; }), 'szkielet narysowany');
    if (scheme === 'light') {
      // „Przesuń punkt”: palcem przeciągnięte biodro w zatrzymanej klatce → poprawka, inny kąt w tej klatce
      await p.click('[data-sk="edit"]'); assert.ok(await p.$('.pv.szkfix'));
      const hip = await p.evaluate(() => { const S = SKL.film1, i = TL.poseAt(S.res.frames, document.querySelector('#pvv').currentTime), j = TL.poseJoints(S.res.frames[i].p, S.side), r = document.querySelector('#pvs').getBoundingClientRect();
        return [r.left + j.h[0] * r.width, r.top + j.h[1] * r.height, S.ser.knee[i]]; });
      const ev = (type, x, y) => p.dispatchEvent('#pvs', type, { pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true });
      await ev('pointerdown', hip[0], hip[1]); await ev('pointermove', hip[0] - 20, hip[1] - 30); await ev('pointerup', hip[0] - 20, hip[1] - 30);
      assert.match(await p.textContent('#pv-szkb .skm'), /Poprawione: biodro w 0:0\d,\d, kolano \d+°/);
      assert.match(await p.textContent('[data-sk="unfix"]'), /Usuń poprawki \(1\)/);
      assert.notEqual(await p.evaluate(() => { const S = SKL.film1; return S.ser.knee[TL.poseAt(S.res.frames, document.querySelector('#pvv').currentTime)]; }), hip[2]);
      await p.click('[data-sk="edit"]'); assert.equal(await p.$('.pv.szkfix'), null);
    }
    // „Wstaw do komentarza”: linia z chwilą w polu komentarza, zapis zwykłym „Zapisz”
    await p.click('[data-sk="ins"]');
    assert.match(await p.inputValue('#kf-txt'), /^0:0[3-5],\d kolano \d+°, tułów \d+° od pionu \(szkielet\)$/);
    if (scheme === 'light') await shot(p, 'trener-szkielet-ipad-poziomo-jasny.png');
    // zrzut pełnej strony zmienia na chwilę rozmiar okna, a panel rysuje wtedy odtwarzacz od nowa (film wraca na 0:00): zrzut po wstawieniu
    if (scheme === 'dark') { await p.$eval('.pv', e => e.scrollIntoView({ block: 'start' })); await shot(p, 'trener-szkielet-ipad-pionowo-ciemny.png'); }
    if (scheme === 'light') {
      await p.click('#kf-save'); await p.waitForSelector('#kfw .saved');
      assert.match(calls.find(c => c.fn === 'trKomentarzFilm').args[5], /kolano \d+°/);
      assert.equal(calls.filter(c => /szkielet|pose/i.test(JSON.stringify(c))).length, 1, 'punkty szkieletu nie idą na serwer, tylko linia komentarza');
      // druga seria tego ćwiczenia: porównanie z policzoną wcześniej
      await p.click('.vxb'); await p.click('[data-vk="film2|1"]'); await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 4);
      await p.click('[data-pv="szk"]'); await p.waitForSelector('#pv-szkb svg.skg', { timeout: 180000 });
      assert.match(await p.textContent('#pv-szkb'), /Seria 3 \(policzona wcześniej w tej wizycie\): najniżej kolano \d+°/);
      // „Na filmie” chowa szkielet (przycisk w odtwarzaczu też)
      await p.click('[data-pv="szk"]'); assert.equal(await p.getAttribute('[data-sk="on"]', 'aria-pressed'), 'false');
    }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});
// film bez człowieka (syntetyczny testsrc): komunikat zamiast wykresów
test('panel: szkielet bez sylwetki w kadrze = komunikat', { timeout: 120000 }, async () => {
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, '..', 'tools', 'mp-pobierz.js')], { stdio: 'inherit' });
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html#filmy'); await p.click('.vi'); await p.waitForSelector('.pv video');
  await p.waitForFunction(() => document.querySelector('#pvv').duration > 1);
  await p.click('[data-pv="szk"]'); await p.waitForSelector('#pv-szkb .err', { timeout: 100000 });
  assert.match(await p.textContent('#pv-szkb .err'), /Nie znalazłem sylwetki/);
  assert.ok(await p.$('#pv-szkb [data-sk="run"]'));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: autozapis szkiców w karcie przeglądarki (komentarz sesji, edytor jednostki)', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true });
  const T = 'details.ses[open] .kedit textarea';
  // komentarz do sesji: pisanie → dopisek „Szkic zachowany”, tekst tylko w sessionStorage (localStorage bez danych klientów)
  await p.goto(base + 'trener.html#k/ania/sesje'); await p.waitForSelector(T);
  await p.fill(T, 'Kolano: w czwartek lżej.');
  await p.waitForFunction(() => /Szkic zachowany/.test((document.querySelector('details.ses[open] .dft') || {}).textContent));
  assert.match(await p.evaluate(() => sessionStorage.getItem('tr_szkice')), /Kolano: w czwartek lżej/);
  assert.ok(!/Kolano/.test(await p.evaluate(() => JSON.stringify(localStorage))));
  // odświeżenie: tekst wraca z paskiem „Przywrócono…”; „Odrzuć szkic” czyści pole i pamięć karty
  await p.reload(); await p.waitForSelector(T);
  assert.equal(await p.inputValue(T), 'Kolano: w czwartek lżej.');
  assert.match(await p.textContent('details.ses[open] .rst'), /Przywrócono niezapisany komentarz/);
  await p.click('details.ses[open] [data-drx]'); await p.waitForSelector('details.ses[open] .rst', { state: 'detached' });
  assert.equal(await p.inputValue(T), '');
  assert.equal(await p.evaluate(() => sessionStorage.getItem('tr_szkice')), null);
  // zapis = szkic znika (po odświeżeniu bez paska)
  await p.fill(T, 'Równe serie.');
  await p.waitForFunction(() => /Równe serie/.test(sessionStorage.getItem('tr_szkice') || ''));
  await p.click('details.ses[open] .kedit [data-k="save"]'); await p.waitForSelector('details.ses[open] .kedit .saved');
  await p.waitForFunction(() => sessionStorage.getItem('tr_szkice') === null);
  await p.reload(); await p.waitForSelector('details.ses[open] .kedit');
  assert.ok(!(await p.$('details.ses[open] .rst')), 'details.ses[open] .rst');
  // komentarz do filmu: po odświeżeniu film ze szkicem ma znacznik „szkic”, a w polu wraca tekst
  await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('.vi');
  // film wczytuje się w tle, a po wczytaniu okno komentarza rysuje się od nowa: pisanie przed tym trafiało w znikające pole (CI 3.12)
  await p.click('.vi'); await p.waitForSelector('#kf-ins:not([disabled])');
  await p.fill('#kf-txt', 'Łokcie wyżej.');
  await p.waitForFunction(() => /Łokcie wyżej/.test(sessionStorage.getItem('tr_szkice') || ''));
  await p.reload(); await p.waitForSelector('.vi .drf');
  await p.click('.vi:has(.drf)'); await p.waitForSelector('#kf-ins:not([disabled])');
  assert.equal(await p.inputValue('#kf-txt'), 'Łokcie wyżej.');
  assert.match(await p.textContent('#kfw .rst'), /Przywrócono niezapisany komentarz do filmu/);
  await p.keyboard.press('Escape');
  // edytor jednostki: okno zamyka się przy odświeżeniu → w Kalendarzu „Wróć do edycji” z tymi samymi zmianami
  await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
  await p.click('.ku:has-text("Ania"):has-text("Góra")'); await p.click('#kw [data-kwedit]'); await p.waitForSelector('#kw .ke[data-ke]');
  await p.fill('#kw [data-ke="0"] [data-kef="sets"]', '5');
  await p.waitForFunction(() => /"ke\|ania/.test(sessionStorage.getItem('tr_szkice') || ''));
  await p.reload(); await p.waitForSelector('.kal');
  assert.ok(!(await p.$('#kw')), '#kw');
  assert.match(await p.textContent('.drk'), /Niezapisane zmiany jednostki.*Ania/);
  await p.click('.drk [data-drke]'); await p.waitForSelector('#kw .ke[data-ke]');
  assert.equal(await p.inputValue('#kw [data-ke="0"] [data-kef="sets"]'), '5');
  assert.equal(await p.isDisabled('#kw [data-kesave]'), false);
  assert.ok(!(await p.$('.drk')), '.drk');
  // wylogowanie czyści szkice tej karty
  await p.evaluate(() => logout());
  assert.equal(await p.evaluate(() => sessionStorage.getItem('tr_szkice')), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('panel: samo odświeżanie karty klienta co 60 s (bez „Przelicz”), nie przy wpisywaniu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, { loggedIn: true });
  await p.clock.install();
  await p.goto(base + 'trener.html#k/ania'); await p.waitForSelector('.tabs');
  const n = fn => calls.filter(c => c.fn === fn).length;
  const k0 = n('trKlient'), p0 = n('trPulpit');
  await p.clock.fastForward(66000); await p.clock.runFor(6000);
  for (let i = 0; i < 100 && n('trKlient') === k0; i++) await new Promise(z => setTimeout(z, 30));
  assert.equal(n('trKlient'), k0 + 1); assert.equal(n('trPulpit'), p0 + 1); assert.equal(n('trPrzelicz'), 0);
  // kursor w polu (np. komentarz) → czeka
  await p.click('.tabs a[href$="/sesje"]'); await p.waitForSelector('textarea');
  const k1 = n('trKlient'); await p.focus('textarea');
  await p.clock.fastForward(70000); await p.clock.runFor(6000);
  assert.equal(n('trKlient'), k1);
  await ctx.close();
});

// czytnik ekranu (6.12, przegląd dostępności W5–W7, W17): bez przycisku w <summary>, link widoku z aria-current, bez pustych nagłówków tabel
test('panel: czytnik ekranu (✎ poza <summary> w Sesjach, Tydzień / Miesiąc z aria-current, nagłówki tabel z nazwą)', async () => {
  const { ctx, p } = await page([], { loggedIn: true, pkg: true, agent: true });
  await p.goto(base + 'trener.html#k/ania/sesje'); await p.waitForSelector('details.ses');
  assert.equal(await p.$('summary button, summary a, summary input'), null);
  assert.ok(await p.$$eval('.sesw > .sren', b => b.length) > 1);
  await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.seg a');
  assert.equal(await p.$('.seg a[aria-pressed]'), null);
  assert.equal(await p.textContent('.seg a[aria-current="page"]'), 'Tydzień');
  for (const r of ['klienci', 'bloki']) {
    await p.goto(base + 'trener.html#' + r); await p.waitForSelector('#main h1, #main h2'); await p.waitForTimeout(200);
    assert.deepEqual(await p.$$eval('th', t => t.filter(x => !x.textContent.trim()).length), 0, r);
  }
  assert.ok((await p.textContent('#recalc-m')).includes('Przelicz dane teraz'));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

/* ---------- 26.12.2026: przegląd, PR 3 (docs/zmiany/2026-12-26-przeglad-pr3-panel-liczby.md) ---------- */
/** jasność względna i kontrast koloru napisu do tła elementu (WCAG), tło = pierwszy nieprzezroczysty przodek */
const kontrast = (p, sel) => p.$eval(sel, el => {
  const rgb = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const lum = c => { const a = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  let b = el, bg; do { bg = rgb(getComputedStyle(b).backgroundColor); b = b.parentElement; } while (bg[3] < 255 && b);
  const x = lum(rgb(getComputedStyle(el).color)), y = lum(bg); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); });
const otworzFilm = async (p, k = 'film1|3') => { await p.click('[data-vk="' + k + '"]'); await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1); };

test('panel, przegląd PR 3: dwa szybkie odhaczenia, odpowiedzi w odwrotnej kolejności = oba zostają', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html'); await p.waitForSelector('.todo2 [data-ck]');
  const r = await p.evaluate(async () => {
    const ks = dzNotes().slice(0, 2).map(x => x.key), done = {};
    window.api = (fn, k) => new Promise(res => { done[k] = res; });
    const a = chkSet(ks[0], true), b = chkSet(ks[1], true);
    done[ks[1]]({ odhaczone: ks }); await b; done[ks[0]]({ odhaczone: [ks[0]] }); await a;       // starsza odpowiedź przychodzi druga
    return ks.map(k => chk(k)); });
  assert.deepEqual(r, [true, true]);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('panel, przegląd PR 3: Filmy (skomentowany z ✓, przyciski na czarnym tle, „te same serie” w ciemnym, fazy boju w kolumnie okna)', async () => {
  for (const scheme of ['light', 'dark']) {
    const calls = [], { ctx, p } = await page(calls, { loggedIn: true, scheme, vp: { width: 1180, height: 820 } });
    await p.goto(base + 'trener.html#filmy'); await p.waitForSelector('[data-vk="film1|3"]');
    await p.click('[data-vall="1"]'); await p.waitForSelector('[data-vk="film4|2"]');
    assert.match(await p.textContent('[data-vk="film4|2"]'), /✓ skomentowany/);
    await shot(p, 'trener-pr3-filmy-wszystkie-' + scheme + '.png');
    await otworzFilm(p);
    await p.waitForSelector('#kf-same .sl button');
    assert.ok(await kontrast(p, '#kf-same .sl button') >= 4.5, 'kontrast pigułki serii, ' + scheme);
    await p.$eval('#kf-same', e => e.scrollIntoView({ block: 'center' })); await shot(p, 'trener-pr3-te-same-serie-' + scheme + '.png');
    // fazy boju w kolumnie 360 px
    await p.click('#pv-tor summary'); await p.waitForSelector('.torc');
    await p.evaluate(() => { const ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
      const at = T => T < 0.95 ? 0.96 * (1 - Math.cos(Math.PI * Math.pow(T / 0.95, 1.6))) / 2 : T < 1.18 ? 0.96 - 0.17 * ss((T - 0.95) / 0.23) : T < 1.6 ? 0.79 : 0.79 + 0.86 * ss((T - 1.6) / 1.3);
      const res = TL.analyse(Array.from({ length: 94 }, (_, k) => ({ t: k / 30, x: 0, y: at(k / 30) })), 'R');
      document.querySelector('.tor-res').innerHTML = torResHtml(res, 'R'); });
    const w = await p.$eval('.lift', e => ({ in: e.scrollWidth, box: e.clientWidth, card: e.closest('.card').scrollWidth - e.closest('.card').clientWidth }));
    assert.ok(w.in <= w.box + 1 && w.card <= 1, 'fazy mieszczą się w kolumnie: ' + JSON.stringify(w));
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await (await p.$('.lift')).screenshot({ path: path.join(SCREENS, 'trener-pr3-fazy-' + scheme + '.png') }); }
    // błąd filmu: „Spróbuj ponownie” i „Otwórz na Dysku” czytelne na czarnym
    await p.evaluate(() => { FB.film1 = { st: 'err', err: 'Przeglądarka nie odtwarza tego filmu.' }; renderFilmy(); });
    await p.waitForSelector('#pv-retry');
    assert.ok(await kontrast(p, '#pv-retry') >= 4.5 && await kontrast(p, '.pmsg a.b') >= 4.5, 'przyciski na czarnym, ' + scheme);
    await shot(p, 'trener-pr3-blad-filmu-' + scheme + '.png');
    assert.deepEqual(p.errors, []); await ctx.close();
  }
});

test('panel, przegląd PR 3: tor sztangi (grupa boju z planu, chwila startu po uciętym początku, przerwanie przy zmianie filmu)', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  await p.goto(base + 'trener.html#filmy'); await otworzFilm(p);
  await p.evaluate(() => { const v = PUL.videos.find(x => x.file === 'film1'); v.group = 'R'; v.ex = 'Kompleks Ani'; renderFilmy(); });
  await p.click('#pv-tor summary'); await p.waitForSelector('.torc'); await p.waitForFunction(() => document.querySelector('#pvv').readyState >= 2);
  // 1,5 s bezruchu, potem rwanie do góry
  await p.evaluate(() => { window.track = async (src, a, b, on, st) => { window._st = st; const pts = Array.from({ length: 90 }, (_, k) => { const T = k / 30 - 1.5; return { t: k / 30, x: 0, y: T <= 0 ? 0 : 0.9 * (1 - Math.cos(Math.PI * Math.min(1, T / 0.9))) / 2 }; });
    if (window._slow) { for (let i = 0; i < 40 && !st.stop; i++) { on(i / 40, 0, 0); await new Promise(r => setTimeout(r, 50)); } }
    return Object.assign(pts, { end: 'still', raw: pts.map(() => [240, 135]) }); }; });
  const klik = async () => { const box = await p.$('.torc'); await box.scrollIntoViewIfNeeded(); const bb = await box.boundingBox();
    await p.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.click(bb.x + bb.width / 2 + 40, bb.y + bb.height / 2); await p.click('[data-tor="go"]'); };
  await klik(); await p.waitForFunction(() => /Gotowe|przerwana/.test(document.querySelector('#pv-torb .tor-h').textContent));
  assert.match(await p.textContent('#pv-torb .tor-res'), /v max/);                     // grupa R z planu, nazwa nic nie mówi
  const r = await p.evaluate(() => { const v = PUL.videos.find(x => x.file === 'film1'), s = RAPS[vKey(v)]; return [s.res.kind, s.res.t0, document.querySelector('#pvv').currentTime]; });
  assert.equal(r[0], 'oly'); assert.ok(r[1] > 1.2 && r[1] < 1.6, 'start toru w filmie: ' + r[1]);
  // drugi film w trakcie śledzenia: analiza staje, wynik nie trafia do nowego filmu
  await p.evaluate(() => { window._slow = true; delete RAPS[vKey(PUL.videos.find(x => x.file === 'film1'))]; });
  await klik(); await p.waitForFunction(() => /Śledzę/.test(document.querySelector('#pv-torb .tor-h').textContent));
  await p.evaluate(() => { VSEL = 'film2|1'; renderFilmy(); });
  await p.waitForFunction(() => window._st.stop === true);
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => { const s = RAPS[vKey(PUL.videos.find(x => x.file === 'film1'))]; return !!(s && s.res); }), false);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('panel, przegląd PR 3: szkielet (film 11 s od bieżącej chwili, zmiana filmu przerywa liczenie)', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  await p.goto(base + 'trener.html#filmy'); await otworzFilm(p);
  await p.evaluate(() => { window._run = [];
    SZK.run = async (src, t0, on, ab) => { window._run.push({ t0, ab }); for (let i = 0; i < 40 && !ab.stop; i++) { on(i / 40, i, 40); await new Promise(r => setTimeout(r, 50)); } return { frames: [], found: 0, t0, t1: t0 + 1, ms: 1 }; };
    const v = document.querySelector('#pvv'); Object.defineProperty(v, 'duration', { value: 11, configurable: true }); Object.defineProperty(v, 'currentTime', { value: 5, writable: true, configurable: true }); });
  await p.click('[data-pv="szk"]'); await p.waitForFunction(() => window._run.length === 1);
  assert.equal(await p.evaluate(() => window._run[0].t0), 5, 'film dłuższy niż 10 s liczy się od bieżącej chwili');
  await p.evaluate(() => { VSEL = 'film2|1'; renderFilmy(); });
  await p.waitForFunction(() => window._run[0].ab.stop === true);
  await p.waitForFunction(() => SKL.film1.busy === false);
  assert.deepEqual(await p.evaluate(() => [SKL.film1.err || '', !!SKL.film1.res]), ['', false]);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('panel, przegląd PR 3: omówienie głosem (podwójne „Omów”, zgoda po zamknięciu filmu, pauza bez zatrzymania nagrania, „usuń” w pauzie, tempo po odsłuchu)', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true, vp: { width: 1180, height: 820 } });
  await ctx.addInitScript(() => { window._ask = 0; window._tr = []; const mk = () => { const ac = new AudioContext(), o = ac.createOscillator(), d = ac.createMediaStreamDestination(); o.connect(d); o.start(); window._tr.push(...d.stream.getTracks()); return d.stream; };
    navigator.mediaDevices.getUserMedia = () => { window._ask++; return new Promise(r => { window._ok = () => r(mk()); }); }; });
  await p.goto(base + 'trener.html#filmy'); await otworzFilm(p);
  await p.click('[data-pv="om"]'); await p.click('[data-pv="om"]');
  assert.equal(await p.evaluate(() => window._ask), 1, 'jedno pytanie o mikrofon');
  // inny film przed zgodą: mikrofon od razu wyłączony, bez nagrania
  await p.evaluate(() => { VSEL = 'film2|1'; renderFilmy(); window._ok(); });
  await p.waitForFunction(() => window._tr.length === 1 && window._tr[0].readyState === 'ended');
  assert.equal(await p.evaluate(() => !!OMX), false);
  await p.waitForFunction(() => document.querySelector('#pvv') && document.querySelector('#pvv').duration > 1);
  await p.click('[data-pv="om"]'); await p.evaluate(() => window._ok()); await p.waitForSelector('#om-t');
  // pauza, której przeglądarka nie wykonała: zegar idzie dalej razem z głosem
  await p.evaluate(() => { OMX.rec.pause = () => { throw new Error('nie'); }; });
  await p.click('[data-om="pause"]');
  assert.equal(await p.evaluate(() => OMS[OMX.k].st), 'rec'); assert.match(await p.textContent('#pv-om'), /nie zatrzymuje nagrania/);
  await p.evaluate(() => { delete OMX.rec.pause; });
  await p.click('[data-om="pause"]'); assert.equal(await p.evaluate(() => OMS[OMX.k].st), 'pause');
  const ev = await p.evaluate(() => { const v = PUL.videos.find(x => vKey(x) === OMX.k); document.querySelector('#pvv').currentTime = 1; omOp(v, 'clear'); return OMS[OMX.k].ev.slice(-2); });
  assert.deepEqual(ev.map(e => [e.k, e.at]), [['seek', 1], ['clear', undefined]]);
  await p.click('[data-om="pause"]'); await p.click('[data-om="stop"]'); await p.waitForSelector('[data-om="send"]');
  // odsłuch zmienia tempo filmu wg scenariusza, po zatrzymaniu wraca dawne
  const rate = await p.evaluate(async () => { const vid = document.querySelector('#pvv'); vid.playbackRate = 0.5; const au = { currentTime: 0.1, paused: false };
    const pl = RYS.omPlay(vid, au, null, [{ t: 0, k: 'play', at: 0, r: 1 }]); await new Promise(r => setTimeout(r, 120)); const mid = vid.playbackRate; pl.stop(); return [mid, vid.playbackRate]; });
  assert.deepEqual(rate, [1, 0.5]);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('panel, przegląd PR 3: okno jednostki (szablon o tej samej nazwie, tonaż jak w podsumowaniu), lista szablonów, edycja planu', async () => {
  for (const scheme of ['light', 'dark']) {
    const calls = [], { ctx, p } = await page(calls, { loggedIn: true, scheme });
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.kal');
    await p.evaluate(() => [...document.querySelectorAll('[data-ku]')].find(x => /Ania/.test(x.textContent) && /done/.test(x.className)).click());
    await p.waitForSelector('#kw-sz'); await waitCalls(calls, 'trSzablony');
    assert.equal(await p.textContent('#ksz-dup'), '');
    await p.fill('#ksz-n', 'full body a'); await p.waitForFunction(() => /zostanie zastąpiony/.test(document.querySelector('#ksz-dup').textContent));
    await p.fill('#ksz-n', 'Inna'); assert.equal(await p.textContent('#ksz-dup'), '');
    // tonaż: nieodhaczona seria i rozgrzewka z planu (sekcja R) nie liczą się
    const ton = await p.evaluate(() => { const u = KLIST[KW.i], d = { plan: [{ week: 1, day: 'A', order: 1, name: 'X', sets: 2, reps: '5', kg: 100, prio: 'A' }, { week: 1, day: 'A', order: 2, name: 'Y', sets: 1, reps: '10', kg: 20, prio: 'K', section: 'R' }],
        logs: [['1', 1, 100, 5, 'TAK'], ['2', 1, 100, 5, ''], ['1', 2, 20, 10, 'TAK']].map(([seria, nr_cw, kg, powt, wykonane]) => ({ tydzien: 1, jednostka: 'A', seria, nr_cw, kg, powt, wykonane, cwiczenie: nr_cw === 1 ? 'X' : 'Y', typ: '' })), sessions: [{ tydzien: 1, jednostka: 'A' }] };
      const e = document.createElement('div'); e.innerHTML = kwBody(Object.assign({}, u, { week: 1, day: 'A' }), d); return [...e.querySelectorAll('.st')].find(x => /tonaż/.test(x.textContent)).textContent; });
    assert.match(ton, /^500 kg/);
    // lista szablonów: przyciski w jednym wierszu z nazwą
    await p.goto(base + 'trener.html#biblioteka/szablony'); await p.waitForSelector('#sz-list, .szlst');
    const y = await p.$eval('.szlst li', e => { const a = e.querySelector('b').getBoundingClientRect(), b = e.querySelector('.szb').getBoundingClientRect(); return a.top < b.bottom && b.top < a.bottom; });
    assert.ok(y, 'przyciski obok nazwy'); await shot(p, 'trener-pr3-szablony-' + scheme + '.png');
    // edycja planu z listy: nazwa ćwiczenia bez ramki karty „Twoje wnioski”
    await p.goto(base + 'trener.html#k/ania/plan'); await p.waitForSelector('[data-pgv], .pgt');
    await p.evaluate(() => { PGV = 'lista'; route(); }); await p.waitForSelector('.pu');
    await p.click('[data-pe]'); await p.waitForSelector('.pet.ed .pnm');
    assert.equal(await p.$eval('.pet.ed .pnm', e => getComputedStyle(e).borderLeftWidth), '0px');
    await shot(p, 'trener-pr3-plan-lista-' + scheme + '.png');
    assert.deepEqual(p.errors, []); await ctx.close();
  }
});

test('panel, przegląd PR 3: wnioski pod wspólną nazwą, tonaż na początku tygodnia bez „−100%”, dawne „EMOM …” w edytorze', async () => {
  const calls = [], { ctx, p } = await page(calls, { loggedIn: true });
  await p.goto(base + 'trener.html#k/ania/przeglad'); await p.waitForSelector('.stats');
  const r = await p.evaluate(() => { TL.setNames({ 'przysiad': 'Back Squat', 'emom back squat': 'Back Squat' });
    const g = wnGroups([{ cwiczenie: 'Przysiad', data: '2026-11-01', notatka_trenera: 'a', seria: 1 }, { cwiczenie: 'EMOM Back Squat', data: '2026-11-08', notatka_trenera: 'b', seria: 1 }], '').map(x => [x.ex, x.items.length]); TL.setNames({}); return g; });
  assert.deepEqual(r, [['Back Squat', 2]]);
  await p.evaluate(() => { CUR.logs = CUR.logs.filter(l => String(l.data) < TL.mondayOf(PUL.today) && String(l.zapisano || '').slice(0, 10) < TL.mondayOf(PUL.today)); route(); });
  await p.waitForSelector('.stats');
  const t = await p.$$eval('.stats .st', a => a.map(x => x.textContent).find(x => /tonaż/.test(x)));
  assert.equal(t, '–tonaż');
  // edytor jednostki: „EMOM Clean” bez trybu = EMOM; wyłączenie zdejmuje przedrostek i dopiero wtedy tryb idzie na serwer
  const k = await p.evaluate(() => { const r0 = CUR.plan.find(x => x.week === 12 && x.day === 'T2'); r0.name = 'EMOM Clean'; delete r0.mode; CK.ania = CUR; keStart({ id: 'ania', week: 12, day: 'T2', title: '', block: 'B2' });
    return [KE.items[0].mode, KE.items[0].name, keChanges()]; });
  assert.deepEqual(k, ['EMOM', 'EMOM Clean', 0]);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('panel: ✎ w oknie zrobionej jednostki zmienia ćwiczenie w planie i zapisanych seriach (komputer i telefon)', async () => {
  for (const [vp, scheme, sfx] of [[null, 'light', 'komputer-jasny'], [{ width: 390, height: 844 }, 'dark', 'telefon-ciemny']]) {
    const calls = [], { ctx, p } = await page(calls, { loggedIn: true, scheme, ...(vp ? { vp, touch: true } : {}) });
    await p.goto(base + 'trener.html#kalendarz'); await p.waitForSelector('.ku');
    await p.click('.ku:has-text("Ania"):has-text("Nogi")'); await p.waitForSelector('#kw .kwe');
    assert.equal(await p.locator('#kw [data-kzopen]').count(), 2);
    await p.click('#kw [data-kzopen="2"]'); await p.waitForSelector('#kz-q');
    assert.match(await p.textContent('#kw [data-kz="2"]'), /teraz: Wiosłowanie hantlą/);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'kz-q');
    await p.fill('#kz-q', 'face'); await p.waitForSelector('#kz-res [data-kzpick="Face pull"]');
    await shot(p, 'trener-zmien-cwiczenie-1-' + sfx + '.png');
    await p.keyboard.press('Escape'); assert.equal(await p.$('#kz-q'), null); assert.ok(await p.$('#kw'), 'Esc zamyka najpierw pole');
    // błąd serwera zostaje w polu
    await p.click('#kw [data-kzopen="2"]'); await p.fill('#kz-q', 'Błąd'); await p.click('#kz-res [data-kzpick="Błąd"]'); await p.click('#kw [data-kzgo]');
    await p.waitForSelector('#kw .kz .err'); assert.match(await p.textContent('#kw .kz .err'), /Nie ma takiego/);
    await p.click('#kw [data-kzback]'); await p.fill('#kz-q', 'face'); await p.waitForSelector('#kz-res .on'); await p.keyboard.press('Enter');
    await p.waitForSelector('#kw [data-kzgo]');
    assert.match(await p.textContent('#kw [data-kz="2"]'), /Wiosłowanie hantlą → Face pull.*w 3 zapisanych seriach.*Kg, powtórzenia, RPE, filmy i komentarze zostają/s);
    if (vp) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    assert.equal(await p.$('#kw [data-kznext]'), null, 'bez kolejnych niezrobionych tygodni nie pyta');
    await shot(p, 'trener-zmien-cwiczenie-2-' + sfx + '.png');
    await p.click('#kw [data-kzgo]'); await p.waitForFunction(() => /✓/.test((document.querySelector('#kw .kzok') || {}).textContent || ''));
    const c = calls.filter(x => x.fn === 'trPlan').pop();
    assert.deepEqual(c.args, ['ania', { week: 12, day: 'T1', next: false, ex: [{ order: 2, name: 'Face pull' }] }]);
    assert.match(await p.textContent('#kw .kzok'), /Wiosłowanie hantlą → Face pull · poprawione serie: 3/);
    assert.match(await p.textContent('#kw .kwe:has([data-kz="2"])'), /^Face pull/);
    await shot(p, 'trener-zmien-cwiczenie-3-' + sfx + '.png');
    // poprzedni tydzień: „Góra” zrobiona, ta sama jednostka w tyg. 12 jeszcze nie → pytanie o kolejne tygodnie
    await p.keyboard.press('Escape'); await p.goto(base + 'trener.html#kalendarz/' + addDays(MON, -7)); await p.waitForSelector('.ku:has-text("Ania"):has-text("Góra")');
    await p.click('.ku:has-text("Ania"):has-text("Góra")'); await p.click('#kw [data-kzopen="2"]'); await p.fill('#kz-q', 'face'); await p.waitForSelector('#kz-res .on'); await p.keyboard.press('Enter');
    assert.match(await p.textContent('#kw .kz .pnx'), /T2 w tyg\. 12/); await p.check('#kw [data-kznext]');
    await shot(p, 'trener-zmien-cwiczenie-4-' + sfx + '.png');
    await p.click('#kw [data-kzgo]'); await p.waitForFunction(() => /✓/.test((document.querySelector('#kw .kzok') || {}).textContent || ''));
    assert.equal(calls.filter(x => x.fn === 'trPlan').pop().args[1].next, true);
    assert.deepEqual(p.errors, []); await ctx.close();
  }
});
