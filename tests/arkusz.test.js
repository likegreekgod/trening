// Testy „przez arkusz” (3.12.2026, przegląd testów, docs/zmiany/2026-12-03-testy-arkusza.md): prawdziwe funkcje API serwera
// (getData, logSet, deleteSet, logSession, editPlan) na atrapie Arkuszy (tests/fake-sheets.js). Czyste środki mają własne testy
// w code.test.js; tu sprawdzamy połączenie: które kolumny funkcje czytają i zapisują, czy klient widzi tylko swoje dane i czy
// kolejka offline (ponowne wysłanie, kolejność) zostawia arkusz w dobrym stanie. Dane wyłącznie syntetyczne.
const test = require('node:test'), assert = require('node:assert');
const fs = require('fs'), path = require('path');
const { fakeSheets, wire } = require('./fake-sheets');
const TL = require('../web/lib.js');

const KA = 'k0123456789a', KB = 'k0123456789b', KC = 'k0123456789c';
const pad = n => String(n).padStart(2, '0');
/** data lokalna „dziś ± n” (jak dayRel w testach UI; nie toISOString = UTC) */
const dayRel = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const plain = v => JSON.parse(JSON.stringify(v));

/** Wiersz zakładki Klienci (A–AB) z ustawieniami po nazwie kolumny. */
function klient(key, id, imie, o) {
  const r = Array(28).fill('');
  const col = { aktywny: 3, bol: 5, tryb: 6, dod_serie: 7, zamiana: 9, skala: 10, wlasne: 12, edycja: 13, cialo: 22, sufit_kg: 26, kom_czytane: 27 };
  r[0] = key; r[1] = id; r[2] = imie; r[3] = 'TAK';
  Object.keys(o || {}).forEach(k => { r[col[k]] = o[k]; });
  return r;
}

/** Arkusz z dwoma klientami (anna PRO, bartek PROSTY) i jednym nieaktywnym. Zwraca piaskownicę S i atrapę F. */
function setup(o) {
  o = o || {};
  const S = require('./load-code')();
  const SDate = (...a) => new (require('vm').runInContext('Date', S))(...a);   // data z piaskownicy (instanceof Date jak w Apps Script)
  const PH = Array.from(S.PLAN_HEADERS);
  const P = (v) => PH.map(h => v[h] === undefined ? '' : v[h]);
  const base = { tytul: 'Siła', blok: 'B1', prio: 'A', serie: 3, powt: '5', rpe_max: 8 };
  const plan = [PH,
    P(Object.assign({}, base, { klient: 'anna', tydzien: 1, jednostka: 'A', data: dayRel(-7), nr: 1, cwiczenie: 'Przysiad', kg: 100, procent: 0.75, powt: SDate(2026, 5, 8), uwagi_jedn: 'Spokojnie dziś' })),  // „6-8” bez formatu @ = data
    P(Object.assign({}, base, { klient: 'anna', tydzien: 1, jednostka: 'A', data: dayRel(-7), nr: 2, cwiczenie: 'Pompki', prio: 'B', kg: 'BW', powt: '10', zamienniki: 'Pompki na kolanach; Dipy' })),
    P(Object.assign({}, base, { klient: 'anna', tydzien: 1, jednostka: 'A', data: dayRel(-7), nr: 3, cwiczenie: 'Wiosło', prio: 'B', kg: 40, zrodlo: 'usuniete' })),
    P(Object.assign({}, base, { klient: 'anna', tydzien: 2, jednostka: 'A', data: dayRel(0), nr: 1, cwiczenie: 'Przysiad', kg: 102.5 })),
    P(Object.assign({}, base, { klient: 'anna', tydzien: 2, jednostka: 'A', data: dayRel(0), nr: 2, cwiczenie: 'Pompki', prio: 'B', kg: 'BW', powt: '10' })),
    P(Object.assign({}, base, { klient: 'anna', tydzien: 3, jednostka: 'A', data: dayRel(7), nr: 1, cwiczenie: 'Przysiad', kg: 105 })),
    P(Object.assign({}, base, { klient: 'anna', tydzien: 3, jednostka: 'A', data: dayRel(7), nr: 2, cwiczenie: 'Pompki', prio: 'B', kg: 'BW', powt: '10' })),
    P(Object.assign({}, base, { klient: 'bartek', tydzien: 1, jednostka: 'A', data: dayRel(0), nr: 1, cwiczenie: 'Martwy ciąg', kg: 80 }))];
  const LH = Array.from(S.LOG_HEADERS), L = v => LH.map(h => v[h] === undefined ? '' : v[h]);
  const log = [LH,
    L({ id: 'anna|1|A|1|1', zapisano: new Date(), klient: 'anna', tydzien: 1, jednostka: 'A', data: dayRel(-7), nr_cw: 1, cwiczenie: 'Przysiad', seria: 1, kg: 100, powt: 5, rpe: 8, wykonane: 'TAK',
      komentarz_trenera: 'Dobra głębokość.', notatka_trenera: 'Prywatne: kolano ucieka do środka.' }),
    L({ id: 'bartek|1|A|1|1', zapisano: new Date(), klient: 'bartek', tydzien: 1, jednostka: 'A', data: dayRel(0), nr_cw: 1, cwiczenie: 'Martwy ciąg', seria: 1, kg: 80, powt: 5, rpe: 7, wykonane: 'TAK', uwagi: 'Tajne Bartka' })];
  const SH = Array.from(S.SES_HEADERS), Se = v => SH.map(h => v[h] === undefined ? '' : v[h]);
  const ses = [SH, Se({ id: 'anna|1|A', zapisano: new Date(), klient: 'anna', tydzien: 1, jednostka: 'A', data: dayRel(-7), samopoczucie: 4, czas_min: 55, rpe_sesji: 7, start: dayRel(-6) + 'T08:00:00.000Z' })];
  const F = fakeSheets({
    Klienci: [['klucz', 'klient_id', 'imie', 'aktywny'],
      klient(KA, 'anna', 'Anna', { bol: 'TAK', tryb: 'PRO', dod_serie: 2, zamiana: 'DOWOLNA', skala: 'RIR', edycja: 'TAK', cialo: 'TAK', sufit_kg: 5, kom_czytane: '["L|anna|1|A|1|1|ab12", "zły klucz"]' }),
      klient(KB, 'bartek', 'Bartek', { tryb: 'PROSTY', zamiana: 'TAK', wlasne: 'NIE' }),
      klient(KC, 'celina', 'Celina', { aktywny: 'NIE' })],
    Plan: plan, Log: log, Sesje: ses,
    Bloki: [['klient', 'blok', 'wnioski', 'dla_klienta'], ['anna', 'B1', 'Tylko dla trenera', 'Brawo za blok!'], ['bartek', 'B1', '', 'Dla Bartka']],
    'Ćwiczenia': [Array.from(S.CW_HEADERS), Array.from(S.CW_HEADERS).map(h => ({ cwiczenie: 'Przysiad', aliasy: 'Back Squat', instruktaz: 'https://example.test/przysiad', partia: 'czworogłowe; pośladki' })[h] || '')]
  });
  wire(S, F, o.props);
  return { S, F, LH };
}
const logRow = (F, LH, id) => { const r = F.sheets.Log.grid.find(x => x[0] === id); return r && Object.fromEntries(LH.map((h, i) => [h, r[i] === undefined ? '' : r[i]])); };

test('arkusz: getData klienta PRO czyta Plan, Log, Sesje, Bloki i ustawienia z Klientów', () => {
  const { S } = setup();
  const d = plain(S.getData(KA));
  // ustawienia z zakładki Klienci
  assert.deepEqual({ name: d.cfg.name, pain: d.cfg.pain, simple: d.cfg.simple, extra: d.cfg.extra, swap: d.cfg.swap, scale: d.cfg.scale, own: d.cfg.own, edit: d.cfg.edit, body: d.cfg.body, ceilKg: d.cfg.ceilKg, cnRead: d.cfg.cnRead },
    { name: 'Anna', pain: true, simple: false, extra: 2, swap: 'DOWOLNA', scale: 'RIR', own: true, edit: true, body: true, ceilKg: 5, cnRead: ['L|anna|1|A|1|1|ab12'] });   // zły wpis w komórce wypada
  assert.equal(d.cfg.coach, undefined);
  // plan: tylko wiersze Anny, bez usuniętych (te idą do removed)
  assert.equal(d.plan.length, 6);
  assert.deepEqual(d.removed, [{ week: 1, day: 'A', order: 3, name: 'Wiosło' }]);
  const sq = d.plan.find(r => r.week === 1 && r.order === 1), pu = d.plan.find(r => r.week === 1 && r.order === 2);
  assert.equal(sq.reps, '6–8', '„6-8” zamienione przez Arkusze w datę wraca jako zakres');
  assert.strictEqual(sq.kg, 100); assert.strictEqual(sq.pct, 0.75); assert.strictEqual(sq.rpe, 8);
  assert.equal(sq.date, dayRel(-7)); assert.equal(sq.block, 'B1'); assert.equal(sq.unote, 'Spokojnie dziś');
  assert.deepEqual(sq.infos, [{ n: 'Przysiad', u: 'https://example.test/przysiad' }]);
  assert.deepEqual(sq.parts, ['czworogłowe', 'pośladki']);
  assert.strictEqual(pu.kg, 'BW', 'kg tekstem (BW) zostaje tekstem');
  assert.deepEqual(pu.swaps, ['Pompki na kolanach', 'Dipy'], 'zamienniki z planu mają pierwszeństwo');
  assert.equal(pu.extra, null);
  // Log i Sesje: tylko Anny, bez prywatnej notatki trenera
  assert.deepEqual(d.logs.map(l => l.id), ['anna|1|A|1|1']);
  assert.equal(d.logs[0].komentarz_trenera, 'Dobra głębokość.');
  assert.ok(!('notatka_trenera' in d.logs[0]), 'notatka_trenera nie trafia do klienta');
  assert.deepEqual(d.sessions.map(s => [s.id, s.samopoczucie, s.rpe_sesji]), [['anna|1|A', 4, 7]]);
  assert.deepEqual(d.blockNotes, { B1: 'Brawo za blok!' }, 'tylko „dla_klienta”, bez „wnioski” trenera');
  assert.ok(Array.isArray(d.cialo) && Array.isArray(d.stan) && Array.isArray(d.readiness));
  assert.deepEqual(Object.values(d.parts), [['czworogłowe', 'pośladki']], 'mapa partii dla nazw z planu i logu');
  // jednostka z sesją jest zrobiona według tej samej reguły co w aplikacji
  assert.deepEqual(TL.doneUnits(d.plan, d.sessions, d.logs), { '1|A': 1 });
});

test('arkusz: getData klienta PROSTY, zły i nieaktywny klucz, cudze dane nie wyciekają', () => {
  const { S } = setup({ props: { TRENER_KLIENT: 'bartek' } });
  const d = plain(S.getData(KB));
  assert.equal(d.cfg.simple, true); assert.equal(d.cfg.swap, 'TRENER'); assert.equal(d.cfg.own, false); assert.equal(d.cfg.body, false);
  assert.equal(d.cfg.coach, true, '„Mój trening” trenera (TRENER_KLIENT) dostaje przycisk panelu');
  assert.deepEqual(d.plan.map(r => r.name), ['Martwy ciąg']);
  assert.deepEqual(d.logs.map(l => l.id), ['bartek|1|A|1|1']);
  assert.deepEqual(d.blockNotes, { B1: 'Dla Bartka' });
  assert.deepEqual(d.cialo, [], 'bez flagi „cialo” nie czyta pomiarów');
  const txt = JSON.stringify(d);
  assert.ok(!/anna|Anna|Dobra głębokość/.test(txt), 'w danych Bartka nie ma nic od Anny');
  assert.throws(() => S.getData('k000000000ff'), /Brak dostępu/);
  assert.throws(() => S.getData(''), /Brak dostępu/);
  assert.throws(() => S.getData(KC), /Brak dostępu/, 'nieaktywny klient (aktywny = NIE)');
  assert.throws(() => S.getData(' ' + KA.toUpperCase()), /Brak dostępu/, 'klucz rozróżnia wielkość liter');
});

test('arkusz: getData w trybie „Prowadź” zwraca notatkę trenera, cfg trenera i szablony', () => {
  const { S, F } = setup();
  F.ss.insertSheet('Szablony').appendRow(Array.from(S.SZ_HEADERS));
  F.sheets.Szablony.appendRow(['Nogi', 1, 'Przysiad', 3, '5', '', '', '']);
  S.LIVE_ = true;
  try {
    const d = plain(S.getData(KB));
    assert.deepEqual({ live: d.cfg.live, simple: d.cfg.simple, edit: d.cfg.edit, own: d.cfg.own, swap: d.cfg.swap }, { live: true, simple: false, edit: true, own: true, swap: 'DOWOLNA' });
    assert.deepEqual(d.templates.map(t => t.name), ['Nogi']);
    assert.equal(d.cfg.coach, undefined, 'w „Prowadź” bez przycisku panelu');
    const a = plain(S.getData(KA));
    assert.equal(a.logs[0].notatka_trenera, 'Prywatne: kolano ucieka do środka.');
  } finally { S.LIVE_ = false; }
});

test('arkusz: logSet → getData oddaje serię tak, jak nakłada ją kolejka telefonu (useData)', () => {
  const { S, F, LH } = setup();
  // wszystkie pola, które wysyła aplikacja (payloadOf), wypełnione: pole pominięte przy porównaniu nie mogłoby się rozjechać po cichu
  const p = { week: 2, day: 'A', order: 1, set: 1, name: 'Przysiad bułgarski', kg: 102.5, reps: '5', rpe: 9, done: true, date: dayRel(0), note: 'Ciężko', typ: 'DROP', ocena: 'S', vbt: 0.42,
    video: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view', vbtPeak: 1.1, height: 42, path: '[[0,0],[1,40]]', swap: 'Przysiad → Przysiad bułgarski | sprzęt', tempo: '-', sides: 'L5 P6', layout: '(2+3)' };
  const r = S.logSet(KA, p);
  assert.equal(r.id, 'anna|2|A|1|1');
  const row = logRow(F, LH, r.id);
  assert.deepEqual([row.klient, row.tydzien, row.jednostka, row.data, row.nr_cw, row.cwiczenie, row.seria, row.kg, row.powt, row.rpe, row.vbt_ms, row.wykonane, row.uwagi, row.typ, row.ocena, row.strony, row.tempo],
    ['anna', 2, 'A', dayRel(0), 1, 'Przysiad bułgarski', 1, 102.5, '5', 9, 0.42, 'TAK', 'Ciężko', 'DROP', 'S', 'L5 P6', '-']);
  const got = plain(S.getData(KA)).logs.find(l => l.id === r.id);
  assert.ok(got && !isNaN(Date.parse(got.zapisano)), 'zapisano wraca jako ISO');
  // aplikacja przed świeżym getData nakłada qs_ / kolejkę (useData w web/app.js); te same pola muszą przyjść z serwera
  const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.js'), 'utf8');
  const m = src.match(/\nfunction localLog\(p, id, t\)\{[\s\S]*?\n\}/);
  assert.ok(m && /it\.fn === 'logSet'\)[^\n]*localLog\(/.test(src), 'w useData nie znaleziono nakładania logSet: zmieniono kod? popraw też ten test');
  const local = new Function('p', 'id', m[0] + '\nreturn localLog(p, id);')(p, 'local');
  delete local.zapisano;                                                       // chwila zapisu: telefon i serwer mają własną
  const keys = Object.keys(local).filter(k => k !== 'id');
  assert.deepEqual(keys.filter(k => LH.indexOf(k) < 0), [], 'każde pole nakładane w telefonie jest kolumną Logu');
  assert.deepEqual(keys.filter(k => local[k] === undefined), [], 'nakładanie czyta pole, którego aplikacja nie wysyła');
  keys.forEach(k => assert.equal(String(got[k] === undefined ? '' : got[k]), String(local[k]), 'pole ' + k));
  // seria wpisana przez klienta liczy się w aplikacji: jednostka tyg. 2 zrobiona
  const d = plain(S.getData(KA));
  assert.deepEqual(TL.doneUnits(d.plan, d.sessions, d.logs), { '1|A': 1, '2|A': 1 });
});

test('arkusz: getData łączy nazwy jednego ćwiczenia (names, 25.12), a Log zostaje bez zmian', () => {
  const { S, F, LH } = setup();
  assert.deepEqual(plain(S.getData(KA)).names, {}, 'jedna nazwa = nie ma czego łączyć');
  const p = { week: 2, day: 'A', order: 1, set: 1, name: 'Back Squat', kg: 105, reps: '5', rpe: 8, done: true, date: dayRel(0) };
  const id = S.logSet(KA, p).id, d = plain(S.getData(KA));
  assert.deepEqual(d.names, { 'przysiad': 'Back Squat', 'back squat': 'Back Squat' }, 'wspólna nazwa = pisownia z ostatniego treningu');
  assert.equal(logRow(F, LH, id).cwiczenie, 'Back Squat');
  assert.equal(logRow(F, LH, 'anna|1|A|1|1').cwiczenie, 'Przysiad', 'dawna seria w arkuszu nietknięta');
  assert.deepEqual(plain(S.getData(KB)).names, {}, 'drugi klient bez zmian');
  // aplikacja widzi jedną historię
  TL.setNames(d.names);
  try { assert.equal(TL.exHistory(d.logs, 'Przysiad').length, 2); } finally { TL.setNames({}); }
});

test('arkusz: kolejka offline wysyła drugi raz tę samą serię = jeden wiersz, komentarz trenera zostaje', () => {
  const { S, F, LH } = setup();
  const p = { week: 1, day: 'A', order: 1, set: 1, name: 'Przysiad', kg: 100, reps: '5', rpe: 8, done: true, date: dayRel(-7) };
  const n0 = F.sheets.Log.grid.length;
  // telefon nie dostał odpowiedzi (słaby zasięg) i wysyła z kolejki jeszcze raz, potem klient poprawia RPE
  S.logSet(KA, p); S.logSet(KA, p); S.logSet(KA, Object.assign({}, p, { rpe: 9 }));
  assert.equal(F.sheets.Log.grid.length, n0, 'upsert po id: bez nowych wierszy');
  const row = logRow(F, LH, 'anna|1|A|1|1');
  assert.strictEqual(row.rpe, 9);
  assert.equal(row.komentarz_trenera, 'Dobra głębokość.', 'krótszy wiersz klienta nie kasuje komentarza trenera');
  assert.equal(row.notatka_trenera, 'Prywatne: kolano ucieka do środka.');
  // sesja wysłana dwa razy też jest jedna
  const s = { week: 2, day: 'A', date: dayRel(0), feel: 5, minutes: 48, note: '', start: new Date().toISOString(), end: new Date().toISOString(), pain: '', painMax: '', rpeSession: 8 };
  S.logSession(KA, s); S.logSession(KA, s);
  const ses = plain(S.getData(KA)).sessions.filter(x => x.id === 'anna|2|A');
  assert.equal(ses.length, 1); assert.strictEqual(ses[0].rpe_sesji, 8); assert.strictEqual(ses[0].czas_min, 48);
});

test('arkusz: deleteSet usuwa tylko tę serię tego klienta; kolejka w kolejności dodaj → usuń → dodaj', () => {
  const { S, F, LH } = setup();
  const w = { week: 1, day: 'A', order: 1, name: 'Przysiad', kg: 60, reps: '5', done: true, date: dayRel(-7) };
  S.logSet(KA, Object.assign({ set: 'R1' }, w));
  S.logSet(KA, Object.assign({ set: 4 }, w));
  const n = F.sheets.Log.grid.length;
  S.deleteSet(KA, { week: 1, day: 'A', order: 1, set: 'R1' });
  assert.equal(F.sheets.Log.grid.length, n - 1);
  assert.equal(logRow(F, LH, 'anna|1|A|1|R1'), undefined);
  assert.ok(logRow(F, LH, 'anna|1|A|1|4') && logRow(F, LH, 'anna|1|A|1|1'), 'inne serie zostają');
  // ponowne usunięcie z kolejki (odpowiedź nie doszła) nic nie psuje
  assert.deepEqual(plain(S.deleteSet(KA, { week: 1, day: 'A', order: 1, set: 'R1' })), { ok: true });
  assert.equal(F.sheets.Log.grid.length, n - 1);
  // Anna nie usunie serii Bartka, nawet podając te same tydzień / jednostkę / nr / serię
  S.deleteSet(KA, { week: 1, day: 'A', order: 1, set: 1 });
  assert.ok(logRow(F, LH, 'bartek|1|A|1|1'), 'seria Bartka została');
  assert.equal(logRow(F, LH, 'anna|1|A|1|1'), undefined);
  // kolejka FIFO: dodaj, usuń, dodaj ponownie (klient zmienił zdanie bez sieci) = seria jest, jeden wiersz
  const q = [['logSet', Object.assign({ set: 5 }, w)], ['deleteSet', { week: 1, day: 'A', order: 1, set: 5 }], ['logSet', Object.assign({ set: 5 }, w, { kg: 62.5 })]];
  q.forEach(([fn, x]) => S[fn](KA, x));
  assert.equal(F.sheets.Log.grid.filter(r => r[0] === 'anna|1|A|1|5').length, 1);
  assert.strictEqual(logRow(F, LH, 'anna|1|A|1|5').kg, 62.5);
});

test('arkusz: zapisy z nieaktywnym albo złym kluczem nie trafiają do arkusza', () => {
  const { S, F } = setup();
  const before = JSON.stringify(F.sheets.Log.grid) + JSON.stringify(F.sheets.Sesje.grid);
  const p = { week: 1, day: 'A', order: 1, set: 1, name: 'X', kg: 1, reps: '1', done: true };
  for (const k of [KC, 'k000000000ff', '', undefined]) {
    assert.throws(() => S.logSet(k, p), /Brak dostępu/);
    assert.throws(() => S.deleteSet(k, p), /Brak dostępu/);
    assert.throws(() => S.logSession(k, { week: 1, day: 'A' }), /Brak dostępu/);
  }
  assert.equal(JSON.stringify(F.sheets.Log.grid) + JSON.stringify(F.sheets.Sesje.grid), before);
  assert.deepEqual(F.formulas(), []);
});

test('arkusz: editPlan „zamień na stałe” zmienia niezrobione kolejne tygodnie, a getData to pokazuje', () => {
  const { S } = setup();
  S.editPlan(KA, { op: 'swap', week: 2, day: 'A', order: 2, to: 'Dipy', forever: true });
  const d = plain(S.getData(KA));
  const nm = w => d.plan.find(r => r.week === w && r.order === 2).name;
  assert.equal(nm(1), 'Pompki', 'zrobiona jednostka bez zmian');
  assert.equal(nm(2), 'Pompki', 'bieżąca jednostka: zamiana idzie przez Log (zamiana), plan bez zmian');
  assert.equal(nm(3), 'Dipy', 'kolejny niezrobiony tydzień: nowa nazwa');
  assert.match(d.plan.find(r => r.week === 3 && r.order === 2).note, /zamiana klienta: Pompki → Dipy/);
  // Bartek bez flagi „edycja” nie zmieni planu
  assert.throws(() => S.editPlan(KB, { op: 'swap', week: 1, day: 'A', order: 1, to: 'RDL', forever: true }), /wyłączone/);
});

test('arkusz: Claude „zapisz_serie” z usun (trSerie, 15.12) usuwa zbędną serię, zostawia resztę i zapisuje poprawkę', () => {
  const { S, F, LH } = setup();
  const w = { week: 2, day: 'A', order: 1, name: 'Przysiad', reps: '5', done: true, date: dayRel(0) };
  [1, 2, 3].forEach(s => S.logSet(KA, Object.assign({ set: s, kg: 102.5 }, w)));
  S.logSet(KA, Object.assign({ set: 4, kg: 120, typ: 'FAIL' }, w));            // zbędna seria oznaczona ✖
  const r = plain(S.trSerie('anna', { week: 2, day: 'A', sets: [{ nr: 1, seria: '4', usun: true }, { nr: 1, seria: '3', kg: 105, powt: '5', swiatlo: 'ciezko' }] }));
  assert.deepEqual([r.n, r.del], [1, 1]);
  assert.equal(logRow(F, LH, 'anna|2|A|1|4'), undefined);
  assert.strictEqual(logRow(F, LH, 'anna|2|A|1|3').kg, 105);
  assert.ok(logRow(F, LH, 'anna|2|A|1|1') && logRow(F, LH, 'anna|2|A|1|2') && logRow(F, LH, 'anna|1|A|1|1'), 'inne serie zostają');
  assert.deepEqual(plain(S.trSerie('anna', { week: 2, day: 'A', sets: [{ nr: 1, seria: '4', usun: true }] })).del, 0);   // drugi raz: nic do usunięcia
});

test('arkusz: setEmom (22.12) zmienia tryb i nazwę w Planie, a zapisane serie w Logu zostają pod tym samym id', () => {
  const { S, F, LH } = setup();
  const u = S.addOwnUnit(KA, { week: 2, day: 'W1', date: dayRel(0), exercises: [{ name: 'EMOM Push Jerk', sets: 3, reps: '1' }, { name: 'Pompki', sets: 3, reps: '10' }] });
  const day = u.day || 'W1';
  S.logSet(KA, { week: 2, day, order: 1, set: 1, name: 'EMOM Push Jerk', kg: 60, reps: '1', rpe: 7, done: true, date: dayRel(0) });
  S.setEmom(KA, { week: 2, day, order: 1, on: true });
  const row = () => plain(S.getData(KA)).plan.find(r => r.week === 2 && r.day === day && r.order === 1);
  assert.deepEqual([row().name, row().mode], ['Push Jerk', 'EMOM']);
  const l = logRow(F, LH, 'anna|2|' + day + '|1|1'); assert.deepEqual([l.cwiczenie, l.kg, l.wykonane], ['Push Jerk', 60, 'TAK']);
  S.setEmom(KA, { week: 2, day, order: 1, on: false });
  assert.deepEqual([row().name, row().mode || ''], ['Push Jerk', '']);
  assert.throws(() => S.setEmom(KA, { week: 2, day: 'A', order: 1, on: true }), /własnym treningu/);
});

test('arkusz: editOwn (30.12) zmienia serie, powt., kg i tryb we własnym treningu; zapisane serie zostają; plan trenera i zakończony trening bez zmian', () => {
  const { S, F, LH } = setup(), day = 'W1';
  S.addOwnUnit(KA, { week: 2, day, date: dayRel(0), exercises: [{ name: 'Block Power Clean + Power Jerk', sets: 20, reps: '1+1', kg: 115, mode: 'EMOM' }] });
  S.logSet(KA, { week: 2, day, order: 1, set: 2, name: 'Barbell Shoulder Press', swap: 'Block Power Clean + Power Jerk → Barbell Shoulder Press | Inny powód', kg: 50, reps: '6', rpe: 7, done: true, date: dayRel(0) });
  const row = () => plain(S.getData(KA)).plan.find(r => r.week === 2 && r.day === day && r.order === 1), p = x => Object.assign({ week: 2, day, order: 1 }, x);
  S.editOwn(KA, p({ sets: '4', reps: '6', kg: '52,5', mode: '' }));
  assert.deepEqual([row().sets, row().reps, row().kg, row().mode || ''], [4, '6', 52.5, '']);
  const l = logRow(F, LH, 'anna|2|W1|1|2'); assert.deepEqual([l.cwiczenie, l.kg, l.wykonane], ['Barbell Shoulder Press', 50, 'TAK']);
  assert.throws(() => S.editOwn(KA, p({ sets: '1' })), /zapisana jest seria 2/);
  S.editOwn(KA, p({ rpe: '9', name: 'X', prio: 'B' })); assert.deepEqual([row().name, row().prio], ['Block Power Clean + Power Jerk', 'A'], 'inne pola pominięte');
  assert.throws(() => S.editOwn(KA, { week: 2, day: 'A', order: 1, sets: '2' }), /własnym treningu/);
  S.logSession(KA, { week: 2, day, date: dayRel(0), feel: 4, minutes: 30, start: new Date().toISOString(), end: new Date().toISOString() });
  assert.throws(() => S.editOwn(KA, p({ sets: '5' })), /zakończony/);
});

test('arkusz: trener przestawił ćwiczenia, a telefon ma stary plan (25.12): seria i film trafiają do swojego ćwiczenia', () => {
  const { S, F, LH } = setup();
  const g = F.sheets.Plan.grid, H = g[0], nr = H.indexOf('nr'), nm = H.indexOf('cwiczenie'), t = H.indexOf('tydzien'), k = H.indexOf('klient');
  const unit = g.filter(r => r[k] === 'anna' && r[t] === 2); unit.forEach(r => { r[nr] = r[nr] === 1 ? 2 : 1; });   // Pompki teraz pierwsze
  const w = { week: 2, day: 'A', done: true, date: dayRel(0) };
  const a = plain(S.logSet(KA, Object.assign({ order: 1, set: 1, name: 'Przysiad', kg: 100, reps: '5', rpe: 8 }, w)));
  assert.deepEqual(a, { ok: true, id: 'anna|2|A|2|1', moved: 2 });
  const row = logRow(F, LH, a.id); assert.deepEqual([row.nr_cw, row.cwiczenie, row.kg], [2, 'Przysiad', 100]);
  const b = plain(S.logSet(KA, Object.assign({ order: 2, set: 1, name: 'Dipy', swap: 'Pompki → Dipy | sprzęt', kg: 'BW', reps: '10', rpe: 7 }, w)));
  assert.deepEqual([b.id, b.moved], ['anna|2|A|1|1', 1], 'zamiana: szukane jest ćwiczenie z planu');
  S.logVideo(KA, { week: 2, day: 'A', order: 1, set: 1, name: 'Przysiad', date: dayRel(0), link: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWx/view' });
  assert.ok(logRow(F, LH, a.id).film_link && !logRow(F, LH, b.id).film_link, 'film przy przysiadzie');
  // aktualny plan w telefonie: bez „moved”; ćwiczenie z nową nazwą zostaje pod swoim numerem
  assert.deepEqual(plain(S.logSet(KA, Object.assign({ order: 2, set: 2, name: 'Przysiad', kg: 100, reps: '5', rpe: 8 }, w))), { ok: true, id: 'anna|2|A|2|2' });
  unit.find(r => r[nm] === 'Przysiad')[nm] = 'Przysiad z pauzą';
  assert.deepEqual(plain(S.logSet(KA, Object.assign({ order: 2, set: 3, name: 'Przysiad', kg: 100, reps: '5', rpe: 8 }, w))), { ok: true, id: 'anna|2|A|2|3' });
});

test('planNr_: numer ćwiczenia po nazwie tylko wtedy, gdy trafienie jest pewne', () => {
  const S = require('./load-code')(), R = [{ nr: 1, cwiczenie: 'Rwanie' }, { nr: 2, cwiczenie: 'Przysiad' }, { nr: 3, cwiczenie: 'Plank' }, { nr: 4, cwiczenie: 'plank' }, { nr: 5, cwiczenie: 'Dipy', zrodlo: 'usuniete' }];
  const n = (order, name, swap) => S.planNr_(R, { order, name, swap });
  assert.equal(n(1, 'przysiad'), 2); assert.equal(n(2, 'Przysiad'), 2); assert.equal(n('2', 'Przysiad'), '2');
  assert.equal(n(1, 'EMOM Przysiad'), 2, 'dawny przedrostek EMOM nie przeszkadza');
  assert.equal(n(1, 'Plank'), 1, 'dwa takie same: bez zgadywania');
  assert.equal(n(1, 'Nieznane'), 1); assert.equal(n(1, 'Dipy'), 1, 'usunięte z planu nie jest celem'); assert.equal(n(1, ''), 1);
  assert.equal(n(3, 'Goblet', 'Przysiad → Goblet | łatwiej'), 2);
});

test('arkusz: „EMOM …” w planie i Logu: getData podaje partie nazwy wspólnej, wyłączenie EMOM w trPlan poprawia też zapisane serie', () => {
  const { S, F, LH } = setup();
  const p = { week: 2, day: 'A', order: 1, set: 1, name: 'EMOM Back Squat', kg: 100, reps: '5', rpe: 8, done: true, date: dayRel(0) };
  const id = S.logSet(KA, p).id, d = plain(S.getData(KA));
  assert.equal(d.names['emom back squat'], 'Back Squat');
  assert.deepEqual(d.parts['back squat'], ['czworogłowe', 'pośladki'], 'partie pod nazwą wspólną');
  const PH = F.sheets.Plan.grid[0], i = F.sheets.Plan.grid.findIndex(r => r[PH.indexOf('klient')] === 'anna' && r[PH.indexOf('tydzien')] === 2 && r[PH.indexOf('nr')] === 1);
  F.sheets.Plan.grid[i][PH.indexOf('cwiczenie')] = 'EMOM Back Squat';
  S.trPlan('anna', { week: 2, day: 'A', live: true, ex: [{ order: 1, mode: '' }] });
  assert.equal(F.sheets.Plan.grid[i][PH.indexOf('cwiczenie')], 'Back Squat');
  assert.equal(logRow(F, LH, id).cwiczenie, 'Back Squat');
});

// ---------- inne ćwiczenie w zrobionym treningu (27.12.2026, docs/zmiany/2026-12-27-zmiana-cwiczenia-po-treningu.md) ----------
/** jednostka „day” Anny w tyg. 15: nr 6 Przysiad, nr 7 „Clean High-Pull” (grupa CP, 3 × 12 @ 20 kg), zamknięta Sesją; o.swap = seria 3 z zamianą, o.src = zrodlo */
function zlaNazwa(day, o) {
  o = o || {};
  const x = setup(), { S, F, LH } = x, row = (H, v) => Array.from(H).map(h => v[h] === undefined ? '' : v[h]);
  const cw = F.sheets['Ćwiczenia'], C = v => cw.grid.push(row(S.CW_HEADERS, v));
  C({ cwiczenie: 'Snatch High-Pull', aliasy: 'Ciąg rwaniowy wysoki', instruktaz: 'https://example.test/shp', partia: 'plecy', grupa: 'CR' });
  C({ cwiczenie: 'Clean High-Pull', instruktaz: 'https://example.test/chp', partia: 'plecy', grupa: 'CP' });
  const P = v => F.sheets.Plan.grid.push(row(S.PLAN_HEADERS, Object.assign({ klient: 'anna', tydzien: 15, jednostka: day, data: dayRel(-3), tytul: 'Zarzut + FS', prio: 'A', serie: 3, powt: '12', kg: 20, zrodlo: o.src || '', blok: o.blok || '' }, v)));
  P({ nr: 6, cwiczenie: 'Przysiad' });
  P({ nr: 7, cwiczenie: 'Clean High-Pull', prio: 'B', grupa: 'CP', zamienniki: 'Clean Pull', uwagi: 'Łokcie wysoko' });
  [6, 7].forEach(nr => [1, 2, 3].forEach(s => F.sheets.Log.grid.push(row(LH, { id: ['anna', 15, day, nr, s].join('|'), zapisano: new Date(), klient: 'anna', tydzien: 15, jednostka: day, data: dayRel(-3), nr_cw: nr,
    cwiczenie: nr === 6 ? 'Przysiad' : o.swap && s === 3 ? 'Face pull' : 'Clean High-Pull', zamiana: nr === 7 && o.swap && s === 3 ? 'Clean High-Pull → Face pull | bark' : '', seria: s, kg: 20, powt: 12, rpe: 7, wykonane: 'TAK', film_link: s === 1 ? 'https://drive.google.com/file/d/film7/view' : '', komentarz_trenera: s === 2 ? 'Wyżej łokcie' : '' }))));
  if (!o.open) F.sheets.Sesje.grid.push(row(S.SES_HEADERS, { id: 'anna|15|' + day, klient: 'anna', tydzien: 15, jednostka: day, data: dayRel(-3), start: dayRel(-3) + 'T08:00:00.000Z', czas_min: 60, rpe_sesji: 7 }));
  x.log7 = () => F.sheets.Log.grid.filter(r => String(r[0]).indexOf('anna|15|' + day + '|7|') === 0).map(r => Object.fromEntries(LH.map((h, i) => [h, r[i] === undefined ? '' : r[i]])));
  x.plan7 = w => F.sheets.Plan.grid.map(r => Object.fromEntries(Array.from(S.PLAN_HEADERS).map((h, i) => [h, r[i]]))).find(r => r.klient === 'anna' && r.tydzien === (w || 15) && r.jednostka === day && r.nr === 7);
  return x;
}
const bezNazwy = L => L.map(l => Object.assign({}, l, { cwiczenie: '' }));

for (const [day, src] of [['P1', 'prowadzony'], ['S1', ''], ['W1', 'klient']]) test('arkusz: inne ćwiczenie w zamkniętej jednostce ' + day + ': Plan, 3 serie i grupa, reszta bez zmian', () => {
  const { S, F, log7, plan7 } = zlaNazwa(day, { src }), was = log7();
  const sum = () => plain(S.computeSummary_(S.tableOf_('Plan'), S.readRows_('Log', S.LOG_HEADERS, 'anna'), S.readRows_('Sesje', S.SES_HEADERS, 'anna'), [{ klient_id: 'anna', aktywny: 'TAK' }]).rows).map(r => ['tonaz_kg', 'serie_rob', 'serie_twarde'].map(h => r[Array.from(S.SUM_HEADERS).indexOf(h)]));
  const tot = () => log7().reduce((a, l) => a + l.kg * l.powt, 0), t0 = tot(), s0 = sum();
  assert.ok(s0.some(r => r[0] >= 1440 && r[1] >= 6), 'tydzień liczy 6 serii 20 × 12: ' + JSON.stringify(s0));
  const r = plain(S.trPlan('anna', { week: 15, day, ex: [{ order: 7, name: 'ciąg rwaniowy wysoki' }] }));      // alias → nazwa z bazy
  assert.deepEqual(r.ren, [{ order: 7, from: 'Clean High-Pull', to: 'Snatch High-Pull', sets: 3, skipped: 0 }]);
  assert.deepEqual([r.warn, r.unknown], [[], []]);
  const p = plan7(); assert.deepEqual([p.cwiczenie, p.grupa, p.zamienniki, p.nr, p.kg, p.serie, p.powt, p.uwagi], ['Snatch High-Pull', '', '', 7, 20, 3, '12', 'Łokcie wysoko']);
  assert.deepEqual(log7().map(l => l.cwiczenie), Array(3).fill('Snatch High-Pull'));
  assert.deepEqual(plain(bezNazwy(log7())), plain(bezNazwy(was)), 'id, kg, powtórzenia, RPE, film i komentarz zostają');
  assert.equal(S.getData(KA).plan.find(x => x.week === 15 && x.day === day && x.order === 7).group, 'CR');
  assert.equal(tot(), t0); assert.deepEqual(sum(), s0, 'tonaż i serie tygodnia bez zmian');
  assert.ok(!F.sheets.Log.grid.some(l => l[LHi(S, 'cwiczenie')] === 'Clean High-Pull'));
  assert.deepEqual(F.sheets.Log.grid.filter(l => String(l[0]).indexOf('anna|15|' + day + '|6|') === 0).map(l => l[LHi(S, 'cwiczenie')]), Array(3).fill('Przysiad'), 'inne ćwiczenie nietknięte');
  // kg, serie, powt. i % dalej zablokowane, także razem z nazwą
  for (const ch of [{ kg: '25' }, { sets: '4' }, { reps: '10' }, { pct: '70' }, { name: 'Clean High-Pull', kg: '25' }]) assert.throws(() => S.trPlan('anna', { week: 15, day, ex: [Object.assign({ order: 7 }, ch)] }), /tylko ćwiczenie \(nazwę\)/);
  assert.equal(plan7().cwiczenie, 'Snatch High-Pull');
});
const LHi = (S, h) => Array.from(S.LOG_HEADERS).indexOf(h);

test('arkusz: inne ćwiczenie po treningu: seria z zamianą zostaje, nazwa spoza bazy z ostrzeżeniem, klient nie zmieni', () => {
  const { S, log7, plan7 } = zlaNazwa('S1', { swap: true });
  assert.throws(() => S.editUnit(KA, { week: 15, day: 'S1', names: [{ order: 7, name: 'Snatch High-Pull' }] }), /tylko we własnym treningu/);
  let r = plain(S.trPlan('anna', { week: 15, day: 'S1', ex: [{ order: 7, name: 'Snatch High-Pull' }] }));
  assert.deepEqual(r.ren, [{ order: 7, from: 'Clean High-Pull', to: 'Snatch High-Pull', sets: 2, skipped: 1 }]);
  assert.deepEqual(log7().map(l => [l.cwiczenie, l.zamiana]), [['Snatch High-Pull', ''], ['Snatch High-Pull', ''], ['Face pull', 'Clean High-Pull → Face pull | bark']]);
  r = plain(S.trPlan('anna', { week: 15, day: 'S1', ex: [{ order: 7, name: 'Snatch High Pul z gumą' }] }));
  assert.equal(r.unknown.length, 1); assert.match(r.warn[0], /nie ma w bazie/);
  assert.equal(plan7().cwiczenie, 'Snatch High Pul z gumą');
});

test('arkusz: inne ćwiczenie po treningu: kolejne tygodnie tylko niezrobione, „Prowadź” i zmiana w trakcie też poprawiają serie i grupę', () => {
  const { S, F, log7, plan7 } = zlaNazwa('S1', { blok: 'B3' }), H = Array.from(S.PLAN_HEADERS);
  const add = w => F.sheets.Plan.grid.push(H.map(h => ({ klient: 'anna', tydzien: w, jednostka: 'S1', nr: 7, cwiczenie: 'Clean High-Pull', grupa: 'CP', prio: 'A', serie: 3, powt: '12', kg: 22.5, blok: 'B3' })[h] ?? ''));
  add(16); add(17);
  F.sheets.Sesje.grid.push(Array.from(S.SES_HEADERS).map(h => ({ id: 'anna|16|S1', klient: 'anna', tydzien: 16, jednostka: 'S1' })[h] ?? ''));
  const r = plain(S.trPlan('anna', { week: 15, day: 'S1', next: true, ex: [{ order: 7, name: 'Snatch High-Pull' }] }));
  assert.deepEqual(r.weeks, [15, 17]); assert.equal(r.ren.length, 1);
  assert.deepEqual([16, 17].map(w => [plan7(w).cwiczenie, plan7(w).grupa]), [['Clean High-Pull', 'CP'], ['Snatch High-Pull', '']]);

  const live = zlaNazwa('S1');
  live.S.LIVE_ = true;
  try { live.S.editUnit(KA, { week: 15, day: 'S1', names: [{ order: 7, name: 'Ciąg rwaniowy wysoki' }] }); } finally { live.S.LIVE_ = false; }
  assert.deepEqual([live.plan7().cwiczenie, live.plan7().grupa, live.plan7().zamienniki], ['Snatch High-Pull', '', '']);
  assert.deepEqual(live.log7().map(l => l.cwiczenie), Array(3).fill('Snatch High-Pull'));

  const st = zlaNazwa('S1', { open: true });                                    // zaczęta, bez Sesji: w_trakcie z Claude (dawniej serie zostawały pod starą nazwą)
  st.S.trPlan('anna', { week: 15, day: 'S1', started: true, ex: [{ order: 7, name: 'Snatch High-Pull', kg: '22.5' }] });
  assert.equal(st.plan7().kg, 22.5); assert.deepEqual(st.log7().map(l => l.cwiczenie), Array(3).fill('Snatch High-Pull'));
});

test('arkusz: seria z telefonu ze starą nazwą po zmianie ćwiczenia trafia pod nową, a po podmianie planu zostaje', () => {
  const { S, log7, F } = zlaNazwa('S1');
  S.trPlan('anna', { week: 15, day: 'S1', ex: [{ order: 7, name: 'Snatch High-Pull' }] });
  const set = (n, x) => S.logSet(KA, Object.assign({ week: 15, day: 'S1', order: 7, set: n, name: 'Clean High-Pull', kg: 20, reps: 12, rpe: 7, done: true }, x));
  set(4); assert.equal(log7().find(l => l.seria === 4).cwiczenie, 'Snatch High-Pull');
  set(5, { name: 'Face pull', swap: 'Clean High-Pull → Face pull | bark' }); assert.equal(log7().find(l => l.seria === 5).cwiczenie, 'Face pull');
  const b = zlaNazwa('S1'), i = Array.from(b.S.PLAN_HEADERS).indexOf('cwiczenie');
  b.F.sheets.Plan.grid.find(r => r[0] === 'anna' && r[i] === 'Clean High-Pull')[i] = 'Wykroki';     // plan podmieniony plikiem, Log bez zmian
  b.S.logSet(KA, { week: 15, day: 'S1', order: 7, set: 4, name: 'Clean High-Pull', kg: 20, reps: 12, done: true });
  assert.equal(b.log7().find(l => l.seria === 4).cwiczenie, 'Clean High-Pull');
});

test('trUnitEdit_: inne ćwiczenie w niezrobionej jednostce czyści grupę i zamienniki, zapisana seria dostaje nową nazwę', () => {
  const S = require('./load-code')(), R = (w, x) => Object.assign({ klient: 'ania', tydzien: w, jednostka: 'A', nr: 1, cwiczenie: 'Clean High-Pull', grupa: 'CP', zamienniki: 'Clean Pull', prio: 'K', serie: 3, powt: '5', kg: 40, blok: 'B1', zrodlo: '' }, x);
  const r = plain(S.trUnitEdit_([R(1), R(2)], {}, { '1|1': 1 }, 'ania', { week: 1, day: 'A', next: true, items: [{ order: 1, name: 'Snatch High-Pull' }] }));
  assert.deepEqual(r.set.map(x => x[1]), Array(2).fill({ cwiczenie: 'Snatch High-Pull', grupa: '', zamienniki: '' }));
  assert.deepEqual(r.ren, [{ week: 1, order: 1, name: 'Snatch High-Pull' }]);
});
