// Czyste funkcje aplikacji z web/lib.js.
const test = require('node:test'), assert = require('node:assert');
const L = require('../web/lib.js');
// syntetyczny fragment „moov” MP4: tabela stsd z jednym wpisem wideo (fourcc, szerokość, wysokość), opcjonalnie hvcC (profil) i colr nclx (krzywa)
const mp4Stsd = (cc, w, h, prof, tr) => {
  const e = Buffer.alloc(120); e.write('stsd', 0); e.writeUInt32BE(1, 8); e.writeUInt32BE(110, 12); e.write(cc, 16); e.writeUInt16BE(w, 44); e.writeUInt16BE(h, 46);
  if (prof) { e.write('hvcC', 90); e[94] = 1; e[95] = prof; }
  if (tr) { e.write('colrnclx', 100); e.writeUInt16BE(9, 108); e.writeUInt16BE(tr, 110); e.writeUInt16BE(9, 112); }
  return Buffer.concat([Buffer.from('....ftypisomavc1mp41....mdat'), Buffer.alloc(64), e]);   // „avc1” w ftyp nie może zmylić
};

test('repsDefault: kompleksy i zapisy powtórzeń', () => {
  assert.equal(L.repsDefault('1+1'), 2);
  assert.equal(L.repsDefault('2 + 1'), 3);
  assert.equal(L.repsDefault('8/str'), 8);
  assert.equal(L.repsDefault('6-8'), 6);
  assert.ok(isNaN(L.repsDefault('max')));
});

test('num, fmtKg, floor25, dropDefault: kilogramy', () => {
  assert.equal(L.num('97,5'), 97.5);
  assert.equal(L.num('BW'), 'BW');
  assert.equal(L.fmtKg(97.5), '97,5');
  assert.equal(L.fmtKg(''), '');
  assert.equal(L.floor25(83.9), 82.5);
  assert.deepEqual(L.dropDefault(100, 90), { kg: 70, reps: '' });      // 80% z 90 = 72 → 70
  assert.deepEqual(L.dropDefault(100), { kg: 80, reps: '' });
  assert.deepEqual(L.dropDefault('BW'), { kg: '', reps: '' });
});

test('plural, setKey, esc', () => {
  assert.equal(L.plural(1, 'seria', 'serie', 'serii'), 'seria');
  assert.equal(L.plural(3, 'seria', 'serie', 'serii'), 'serie');
  assert.equal(L.plural(12, 'seria', 'serie', 'serii'), 'serii');
  assert.equal(L.plural(22, 'seria', 'serie', 'serii'), 'serie');
  assert.equal(L.setKey('3'), 3);
  assert.equal(L.setKey('R1'), 'R1');
  assert.equal(L.esc('<b>"x"&</b>'), '&lt;b&gt;&quot;x&quot;&amp;&lt;/b&gt;');
});

test('lightOf: RPE → światło (jedna skala w całej aplikacji), puste = brak oceny, FAIL = nieudana', () => {
  assert.deepEqual(['', null, 'x', 5, 6, 7, '7,5', 8, '8,5', 8.9, 9, 9.5, 10].map(r => L.lightOf(r)), ['', '', '', 'L', 'L', 'L', 'L', 'S', 'S', 'S', 'W', 'W', 'W']);
  assert.equal(L.lightOf('', 'FAIL'), 'X'); assert.equal(L.lightOf(9, 'DROP+FAIL'), 'X'); assert.equal(L.lightOf(8, 'DROP'), 'S');
  // światło → RPE i z powrotem to samo światło; korekty z zakresu też
  ['L', 'S', 'W'].forEach(q => { assert.equal(L.lightOf(L.EFF[q].rpe), q); assert.ok(L.EFF_FINE[q].includes(L.EFF[q].rpe)); });
  assert.deepEqual([L.EFF.L.rpe, L.EFF.S.rpe, L.EFF.W.rpe, L.EFF.X.rpe], [7, 8, 9, '']);
  // boje: te same stopnie i te same RPE
  ['L', 'S', 'W', 'X'].forEach(q => assert.equal(L.RATE[q].rpe, L.EFF[q].rpe));
});

test('RPE ↔ RIR: RIR = 10 − RPE, 5+ = RPE 5, recepta z ceil', () => {
  assert.deepEqual([10, 9, 8.5, 8, 7, 5, 4].map(L.rirOfRpe), [0, 1, 1.5, 2, 3, 5, 5]);
  assert.deepEqual(L.RIR_OPTS.map(L.rpeOfRir), [10, 9, 8, 7, 6, 5]);
  assert.equal(L.rpeOfRir('5+'), 5);
  assert.equal(L.rirOfRpe(''), '');
  assert.equal(L.rirMin(8), 2);
  assert.equal(L.rirMin(7.5), 3);     // RPE ≤ 7,5 → RIR ≥ 3 (nie 2,5)
  assert.equal(L.rirMin('8,5'), 2);
  assert.equal(L.rirMin(10), 0);
});

test('plateZone: kolor talerza wg % 1RM', () => {
  assert.deepEqual([0.6, 0.65, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, null].map(L.plateZone),
    ['p5', 'p10', 'p10', 'p15', 'p15', 'p20', 'p20', 'p25', '']);
});

test('addDays, dayDiff, ddmm, weekday', () => {
  assert.equal(L.addDays('2026-10-30', 3), '2026-11-02');
  assert.equal(L.addDays('2026-10-25', 1), '2026-10-26');       // zmiana czasu nie przesuwa dnia
  assert.equal(L.dayDiff('2026-10-06', '2026-10-09'), 3);
  assert.equal(L.dayDiff('2026-10-09', '2026-10-06'), -3);
  assert.equal(L.ddmm('2026-10-06'), '06.10');
  assert.equal(L.weekday('2026-10-06'), 'wt');
  assert.equal(L.monthShort('2026-10-06'), 'paź');
  assert.equal(L.monthShort(''), '');
});

const P = (week, day, date, kg, extra) => Object.assign({ week, day, date, title: 'J' + day, sets: 4, reps: '5', kg }, extra || {});
test('units: jednostki planu po dacie', () => {
  const u = L.units([P(1, 'T2', '2026-10-08', 50), P(1, 'T1', '2026-10-06', 50), P(1, 'T1', '2026-10-06', 30)]);
  assert.deepEqual(u.map(x => [x.day, x.rows.length]), [['T1', 2], ['T2', 1]]);
});

test('lightWeeks: tydzień lżejszy z planu', () => {
  const plan = [1, 2, 3, 4].map(w => P(w, 'T1', '', w === 4 ? 60 : 100)).concat([P(2, 'T2', '', 'BW')]);
  assert.deepEqual([...L.lightWeeks(plan)], [4]);
  assert.deepEqual([...L.lightWeeks([P(1, 'T1', '', 50)])], []);
});

test('blockInfo: numer tygodnia w bloku', () => {
  const plan = [P(1, 'T1', '', 50, { block: 'B1' }), P(7, 'T1', '', 50, { block: 'B2' }), P(8, 'T1', '', 50, { block: 'B2' })];
  assert.deepEqual(L.blockInfo(plan, 8), { block: 'B2', n: 2 });
  assert.deepEqual(L.blockInfo(plan, 1), { block: 'B1', n: 1 });
  assert.equal(L.blockInfo([P(1, 'T1', '', 50)], 1), null);
});

test('unitStats: serie zrobione/wszystkie i tonaż bez rozgrzewki', () => {
  const exs = [{ order: 1, sets: 3 }, { order: 2, sets: 2 }];
  const logs = { 1: { R1: { wykonane: 'TAK', kg: 40, powt: 5 }, 1: { wykonane: 'TAK', kg: '50', powt: 5 }, 2: { wykonane: '', kg: 50, powt: 5 }, 4: { wykonane: 'TAK', kg: 50, powt: 5 } },
    2: { D1: { wykonane: 'TAK', kg: '22,5', powt: 10 } } };
  assert.deepEqual(L.unitStats(exs, ex => logs[ex.order]), { done: 1, all: 5, ton: 250 + 250 + 225 });
});

test('lastTop: „Ostatnio” z poprzedniej jednostki, najcięższa zaliczona seria', () => {
  const l = (w, d, s, kg, powt, extra) => Object.assign({ cwiczenie: 'Przysiad', tydzien: w, jednostka: d, seria: s, kg, powt, rpe: 8, wykonane: 'TAK', zapisano: `2026-10-0${w}T10:00:00Z` }, extra || {});
  const logs = [l(1, 'T1', 1, 100, 5), l(1, 'T1', 2, 102.5, 3), l(2, 'T1', 'R1', 140, 1), l(2, 'T1', 1, 105, 5, { rpe: 9 }),
    l(2, 'T1', 2, 110, 2, { typ: 'FAIL' }), l(2, 'T1', 3, 105, 4), l(3, 'T1', 1, 120, 5), l(2, 'T1', 1, 200, 5, { cwiczenie: 'Martwy' }),
    l(2, 'T2', 1, 300, 5, { wykonane: '' })];
  assert.deepEqual(L.lastTop(logs, ' przysiad ', 3, 'T1'), { kg: 105, reps: 5, rpe: 9, ocena: '' });   // tydz. 3 = bieżąca jednostka
  assert.equal(L.lastTop(logs, 'Wyciskanie', 3, 'T1'), null);
  assert.deepEqual(L.lastTop([l(1, 'T1', 1, 'BW', 10)], 'Przysiad', 2, 'T1'), { kg: 'BW', reps: 10, rpe: 8, ocena: '' });
});

test('restSec i fmtClock: przerwa A/B/K', () => {
  assert.deepEqual(['A', 'B', 'K', 'k', ''].map(L.restSec), [120, 90, 60, 60, 90]);
  assert.deepEqual([120, 95, 9, 0.2, -5].map(L.fmtClock), ['2:00', '1:35', '0:09', '0:01', '0:00']);
});

test('plates: talerze na stronę, gryf i zamki', () => {
  assert.deepEqual(L.plates(60), { side: [15, 2.5], rest: 0, under: false });             // (60 − 20 − 5) / 2 = 17,5
  assert.deepEqual(L.plates(60, 15).side, [20]);
  assert.deepEqual(L.plates('142,5').side, [25, 25, 5, 2.5, 1.25]);                       // 58,75 na stronę
  assert.deepEqual(L.plates(21), { side: [], rest: 0, under: true });
  assert.deepEqual(L.plates(26), { side: [0.5], rest: 0, under: false });                 // małe talerzyki (skok 1 kg = po 0,5 na stronę)
  assert.deepEqual(L.plates(101).side, [25, 10, 2.5, 0.5]);

  assert.deepEqual([L.stepOf(1), L.stepOf('0.25'), L.stepOf(3), L.stepOf(undefined)], [1, 0.25, 2.5, 2.5]);
  assert.deepEqual([L.stepPick({}, 'a'), L.stepPick({ '*': 1 }, 'a'), L.stepPick({ '*': 1, a: 5 }, 'a'), L.stepPick({ '*': 1, a: 5 }, null), L.stepPick({ '*': 1 }, 'a', 0.5), L.stepPick({ a: 5 }, 'a', 0.5)], [2.5, 1, 5, 1, 0.5, 5]);   // trzeci argument = skok z Biblioteki
  assert.deepEqual([L.stepKg(100, 0.25), L.stepKg(0.1, 0.2), L.stepKg(1, -2.5)], [100.25, 0.3, 0]);
  assert.deepEqual(L.plates(20, 20, 0), { side: [], rest: 0, under: false });
  assert.deepEqual(L.plates(''), { side: [], rest: 0, under: false });
});

test('groupOf / isOly: boje rozpoznane po nazwie albo z kolumny grupa', () => {
  assert.deepEqual(['Rwanie', 'Zarzut i podrzut', 'Squat jerk zza karku', 'Ciąg rwaniowy', 'Przysiad przedni', 'Martwy ciąg'].map(n => L.groupOf('', n)),
    ['R', 'P', 'P', 'CR', 'PS', 'I']);
  assert.deepEqual(['Bicie góry', 'Bicie na nożyce', 'Bicie na unik bez rozbicia nóg', 'Bicie do siadu'].map(n => L.isOly({ name: n })), Array(4).fill(true));   // jerk po polsku (25.12.2026)
  assert.equal(L.groupOf('', 'Wejście pod sztangę z podbiciem'), 'I');
  assert.equal(L.groupOf('i', 'Rwanie z zawisu'), 'I');                       // kolumna planu wygrywa
  assert.deepEqual([{ name: 'Rwanie' }, { name: 'Przysiad' }, { name: 'X', group: 'P' }].map(L.isOly), [true, false, true]);
});

test('rateOf: ocena z kolumny „ocena”, a dla starszych wpisów z FAIL / RPE', () => {
  const T = (o) => Object.assign({ wykonane: 'TAK' }, o);
  assert.deepEqual([T({ ocena: 'w' }), T({ typ: 'FAIL' }), T({ rpe: 7 }), T({ rpe: '7,5' }), T({ rpe: 8 }), T({ rpe: '8,5' }), T({ rpe: 9 }), T({ rpe: 9.5 }), T({}), { ocena: 'L' }].map(L.rateOf),
    ['W', 'X', 'L', 'L', 'S', 'S', 'W', 'W', '', '']);
});

test('olyCap: sufit dnia', () => {
  assert.equal(L.olyCap(70, 0.7, 0.05), 75);                                  // 1RM 100 × 0,75
  assert.equal(L.olyCap(77.5, 0.75, 0.05, false), 82.5);                      // 1RM 103,3 × 0,8 = 82,67 → 82,5
  assert.equal(L.olyCap(70, 0.7, 0.05, true), 70);                            // słaba dyspozycja = plan
  assert.equal(L.olyCap(70, null, 0.05), null);
});

test('sugOly: propozycje wg tabeli ocen', () => {
  const R = (kg, rate, done = true) => ({ kg, rate, done });
  const open = R(70, '', false);
  const s = (rows, i, o) => { const x = L.sugOly(rows, i, Object.assign({ cap: 75, one: 100 }, o)); return x && [x.lvl, x.kg]; };
  assert.deepEqual(s([R(70, 'L'), open], 0), ['up', 72.5]);
  assert.deepEqual(s([R(75, 'L'), open], 0), ['stay', 75]);                   // sufit
  assert.match(L.sugOly([R(70, 'L'), open], 0, { cap: 70, weak: true, why: 'uwaga' }).txt, /dyspozycja dnia: uwaga/);
  assert.deepEqual(s([R(70, 'L'), open], 0, { cap: null }), ['up', 72.5]);   // bez % w planie
  assert.deepEqual(s([R(70, 'S'), open], 0), ['stay', 70]);
  assert.deepEqual(s([R(70, 'W'), open], 0), ['stay', 70]);
  assert.deepEqual(s([R(70, 'W'), R(70, 'W'), open], 1), ['down', 67.5]);
  assert.deepEqual(s([R(70, 'X'), open], 0), ['stay', 70]);
  assert.deepEqual(s([R(70, 'X'), R(70, 'X'), open], 1), ['down', 65]);       // −5% 1RM
  assert.deepEqual(s([R(72.5, 'X'), R(70, 'X'), open], 1), ['stay', 70]);    // inne ciężary – liczy się od nowa
  assert.deepEqual(s([R(70, 'L'), R(72.5, 'S'), open], 0), null);             // nie ostatnie ocenione
  assert.deepEqual(s([R(70, 'L'), R(72.5, 'S')], 1), null);                   // brak serii do zrobienia (po 🟡 bez drop setu)
});

test('sugOly: zejście po 🟡 / 🔴 (sufit = plan) i drop set po ostatniej serii', () => {
  const R = (kg, rate, done = true) => ({ kg, rate, done });
  const open = R(112.5, '', false), o = { cap: 120, one: 150, plan: 112.5 };
  const s = (rows, i, x) => { const r = L.sugOly(rows, i, Object.assign({}, o, x)); return r && [r.lvl, r.kg, !!r.lock]; };
  // 17.11: 5×2 @112,5, max dziś 120, S4 120 Średnio → S5 wraca do planu
  const day = [R(112.5, 'L'), R(115, 'L'), R(117.5, 'L'), R(120, 'S'), open];
  assert.deepEqual(s(day, 3), ['down', 112.5, true]);
  assert.equal(L.sugOly(day, 3, o).txt, '🟡 → wracasz do planu (112,5 kg).');
  assert.equal(L.olyLocked(day), true);
  assert.equal(L.olyLocked(day.slice(0, 3)), false);
  assert.match(L.sugOly([R(120, 'W'), open], 0, o).txt, /^🔴 → wracasz do planu \(112,5 kg\)/);
  assert.deepEqual(s([R(120, 'X'), open], 0), ['down', 112.5, true]);
  // po blokadzie Łatwo nie podnosi ponad plan
  assert.deepEqual(s([R(112.5, 'S'), R(112.5, 'L'), open], 1), ['stay', 112.5, true]);
  assert.match(L.sugOly([R(112.5, 'S'), R(112.5, 'L'), open], 1, o).txt, /po 🟡 sufit to plan/);
  assert.deepEqual(s([R(112.5, 'S'), R(110, 'L'), open], 1), ['up', 112.5, true]);
  assert.deepEqual(s([R(112.5, 'S'), R(120, 'L'), open], 1), ['down', 112.5, true]);   // ręcznie wyżej mimo blokady → znów plan
  assert.equal(L.sugOly([R(112.5, 'S'), open], 0, o).txt, '🟡 → zostajesz przy planie (112,5 kg).');
  // na planie dalej działają zejścia poniżej planu
  assert.deepEqual(s([R(112.5, 'W'), R(112.5, 'W'), open], 1), ['down', 110, true]);
  assert.deepEqual(s([R(112.5, 'X'), R(112.5, 'X'), open], 1), ['down', 105, true]);
  // bez blokady (same 🟢), PROSTY jak dotąd: zwykłe Łatwo daje +2,5 do max dziś
  assert.deepEqual(s([R(112.5, 'L'), open], 0, { simple: true }), ['up', 115, false]);
  // 🔴 / ✖ na ostatniej serii → drop set −10% w dół do 2,5 kg; 🟡 na ostatniej = nic
  assert.deepEqual(s([R(112.5, 'L'), R(120, 'W')], 1), ['drop', 107.5, false]);
  assert.deepEqual(s([R(112.5, 'X')], 0), ['drop', 100, false]);
  assert.match(L.sugOly([R(120, 'W')], 0, o).txt, /\+ drop set 107,5 kg \(−10%\)/);
  assert.equal(L.sugOly([R(120, 'S')], 0, o), null);
  // bez kg w planie: bez blokady (np. „max”)
  assert.deepEqual(s([R(120, 'S'), open], 0, { plan: null }), ['stay', 120, false]);
});

test('sugOly, effFine: wariant b (22.11) – w PRO „max dziś” tylko po bardzo łatwym (RPE ≤ 6,5)', () => {
  const R = (kg, rate, rpe) => ({ kg, rate, done: true, rpe }), open = { kg: 112.5, rate: '', done: false };
  const o = { cap: 120, one: 150, plan: 112.5 };
  const s = (rows, i, x) => { const r = L.sugOly(rows, i, Object.assign({}, o, x)); return r && [r.lvl, r.kg]; };
  // zwykłe Łatwo (RPE 7) na planie: zostań, z podpowiedzią o Dokładniej
  assert.deepEqual(s([R(112.5, 'L', 7), open], 0), ['stay', 112.5]);
  assert.match(L.sugOly([R(112.5, 'L', 7), open], 0, o).txt, /Do 120 kg dokładasz tylko po bardzo łatwym: Dokładniej, RPE ≤ 6,5/);
  // bez RPE (stary wpis) = zwykłe Łatwo
  assert.deepEqual(s([R(112.5, 'L'), open], 0), ['stay', 112.5]);
  // bardzo łatwo (6,5 i niżej): +2,5 aż do max dziś
  assert.deepEqual(s([R(112.5, 'L', 6.5), open], 0), ['up', 115]);
  assert.deepEqual(s([R(117.5, 'L', 5), open], 0), ['up', 120]);
  assert.deepEqual(s([R(120, 'L', 6), open], 0), ['stay', 120]);
  // pod planem zwykłe Łatwo dalej podnosi, ale najwyżej do planu
  assert.deepEqual(s([R(105, 'L', 7), open], 0), ['up', 107.5]);
  assert.deepEqual(s([R(111, 'L', 7), open], 0), ['up', 112.5]);
  // dyspozycja „Uwaga” (sufit = plan) i bez kg w planie: bez zmian
  assert.deepEqual(s([R(112.5, 'L', 7), open], 0, { cap: 112.5, weak: true }), ['stay', 112.5]);
  assert.deepEqual(s([R(100, 'L', 7), open], 0, { plan: null, cap: null }), ['up', 102.5]);
  // Dokładniej: A i boje mają przy 🟢 dół skali co 0,5; reszta bez zmian
  assert.deepEqual(L.effFine('L', true), [5, 5.5, 6, 6.5, 7, 7.5]);
  assert.deepEqual(L.effFine('L', false), [6, 6.5, 7, 7.5, 8]);
  assert.deepEqual(L.effFine('S', true), [7.5, 8, 8.5, 9]);
  assert.ok(L.effFine('L', true).every(v => L.lightOf(v) === 'L'));
});

test('swapOptions: wiosłowanie „…Bench Row” to nie wyciskanie; swapAuto; exSearch po aliasach', () => {
  assert.deepEqual(L.swapOptions({ name: 'Dumbbell Incline Bench Row' }), ['Wiosłowanie hantlem', 'Wiosłowanie na wyciągu', 'Ściąganie drążka wyciągu']);
  assert.equal(L.swapOptions({ name: 'Bench press' })[0], 'Wyciskanie hantli na ławce');
  assert.deepEqual(L.swapOptions({ name: 'Medicine ball throw' }), []);
  assert.equal(L.swapAuto({ name: 'X', swaps: [] }), true);
  assert.equal(L.swapAuto({ name: 'X', swaps: ['Y'] }), false);
  const base = [['Bent Row', 'https://example.test/br', 'plecy', 'Wiosłowanie sztangą w opadzie; Bent Over Barbell Row'],
    ['Bent Over Two-Dumbbell Row', '', 'plecy', ''], ['Pull-up', '', 'plecy', 'podciąganie']];
  const n = (q, part) => L.exSearch([], base, q, 8, part).map(x => x.name + (x.alias ? ' / ' + x.alias : ''));
  assert.deepEqual(n('wiosłowanie'), ['Bent Row / Wiosłowanie sztangą w opadzie']);
  assert.deepEqual(n('wioslowanie sztanga'), ['Bent Row / Wiosłowanie sztangą w opadzie']);
  assert.deepEqual(n('bent over row'), ['Bent Over Two-Dumbbell Row', 'Bent Row / Bent Over Barbell Row']);
  assert.deepEqual(n('podciąganie', 'nogi'), []);
  assert.deepEqual(n('row'), ['Bent Row', 'Bent Over Two-Dumbbell Row']);                     // trafienie po nazwie bez dopisku aliasu
});

test('doneUnits: ta sama reguła co unitsDone_ (sama korekcja K i wyzerowana seria = niezrobiona)', () => {
  const plan = [{ week: 12, day: 'S1', order: 1, prio: 'K' }, { week: 12, day: 'S1', order: 2, prio: 'A' }, { week: 12, day: 'S2', order: 1, prio: 'K' }, { week: 12, day: 'S3', order: 1, prio: 'B' }];
  const logs = [{ tydzien: '12', jednostka: 'S1', nr_cw: 1, seria: 1, wykonane: 'TAK' }, { tydzien: 12, jednostka: 'S2', nr_cw: 1, seria: 1, wykonane: 'TAK' },
    { tydzien: 12, jednostka: 'S3', nr_cw: 1, seria: 1, wykonane: '' }, { tydzien: 12, jednostka: 'S3', nr_cw: 1, seria: 'R1', wykonane: 'TAK' }];
  assert.deepEqual(L.doneUnits(plan, [{ tydzien: 13, jednostka: 'S1' }], logs), { '12|S2': 1, '13|S1': 1 });
  assert.deepEqual(L.doneUnits(plan, [], logs.concat([{ tydzien: 12, jednostka: 'S3', nr_cw: 1, seria: 2, typ: 'FAIL' }])), { '12|S2': 1, '12|S3': 1 });
});

test('stan ciała: klucz, ostatnie 14 dni, nadpisanie tego samego miejsca, usunięcie', () => {
  assert.equal(L.stanKey('2026-11-18', ' Czworoboczny  lędźwi ', 'L'), '2026-11-18|Czworoboczny lędźwi L');
  assert.equal(L.stanKey('2026-11-18', 'Inne: stopa', ''), '2026-11-18|Inne: stopa');
  assert.ok(L.STAN_PLACES.includes('Czworoboczny lędźwi'));                                  // nazwa w arkuszu bez zmian
  assert.deepEqual(['Czworoboczny lędźwi', 'Kolano', 'stopa', undefined].map(L.stanName), ['Dół pleców (czworoboczny)', 'Kolano', 'stopa', '']);
  const rows = [
    { data: '2026-11-18', miejsce: 'Kolano', strona: 'L', ocena: 3, zapisano: '2026-11-18T08:00:00Z' },
    { data: '2026-11-18', miejsce: 'Bark', strona: 'P', ocena: 2, zapisano: '2026-11-18T09:00:00Z' },
    { data: '2026-11-05', miejsce: 'Biodro', strona: 'L', ocena: 1, zapisano: '' },            // 14. dzień wstecz
    { data: '2026-11-04', miejsce: 'Biodro', strona: 'L', ocena: 5, zapisano: '' },            // za stary
    { data: '2026-11-19', miejsce: 'Bark', strona: 'L', ocena: 5, zapisano: '' }               // jutro
  ];
  assert.deepEqual(L.stanRecent(rows, '2026-11-18').map(r => r.miejsce + r.day), ['Bark2026-11-18', 'Kolano2026-11-18', 'Biodro2026-11-05']);
  const upd = L.stanApply(rows, [{ date: '2026-11-18', place: 'Kolano', side: 'L', score: 6, context: 'w ćwiczeniu', exercise: 'Przysiad', note: '' },
    { date: '2026-11-18', place: 'Kolano', side: 'P', score: 0, context: 'spoczynek', exercise: 'nie' }], '2026-11-18T10:00:00Z');
  assert.equal(upd.length, 6);
  assert.deepEqual(upd.filter(r => r.miejsce === 'Kolano').map(r => [r.strona, r.ocena, r.cwiczenie]), [['L', 6, 'Przysiad'], ['P', 0, '']]);
  assert.equal(L.stanRecent(upd, '2026-11-18')[0].strona, 'L');                                  // najnowszy zapis na górze
  assert.equal(L.stanDrop(upd, { date: '2026-11-18', place: 'Kolano', side: 'L' }).length, 5);
});

test('stanAsk: „Jak dziś?” tylko dla miejsc, które ostatnio bolały i nie mają dziś wpisu', () => {
  const row = (data, miejsce, strona, ocena, kontekst = '') => ({ data, miejsce, strona, ocena, kontekst, zapisano: data + 'T10:00:00Z' });
  const ask = rows => L.stanAsk(L.stanRecent(rows, '2026-12-23'), '2026-12-23').map(a => [a.place, a.side, a.score, a.ago]);
  assert.deepEqual(ask([row('2026-12-21', 'Kolano', 'L', 3), row('2026-12-18', 'Kolano', 'L', 6), row('2026-12-22', 'stopa', '', 2)]), [['stopa', '', 2, 1], ['Kolano', 'L', 3, 2]]);
  assert.deepEqual(ask([row('2026-12-21', 'Bark', 'P', 0), row('2026-12-18', 'Bark', 'P', 6)]), []);              // ostatnio już nie bolało
  assert.deepEqual(ask([row('2026-12-23', 'Bark', 'P', 4), row('2026-12-18', 'Bark', 'P', 6)]), []);              // dziś już zapisane
  assert.deepEqual(ask([row('2026-12-21', 'Kolano', 'L', 3), row('2026-12-21', 'Kolano', 'P', 5)]).length, 2);   // strony osobno
  assert.deepEqual(L.stanAsk([], '2026-12-23'), []);
});

test('swapOptions, swapText, parseSwap: zamiana ćwiczenia', () => {
  assert.deepEqual(L.swapOptions({ name: 'Przysiad tylny', swaps: ['Leg press', ' Hack ', 'Leg press', ''] }), ['Leg press', 'Hack']);
  assert.deepEqual(L.swapOptions({ name: 'Przysiad tylny' }).slice(0, 2), ['Goblet squat', 'Wypychanie nogami (leg press)']);
  assert.equal(L.swapOptions({ name: 'Ciąg rwaniowy' })[0], 'Ciąg z zawisu');
  assert.equal(L.swapOptions({ name: 'Rwanie' })[0], 'Rwanie z zawisu');
  assert.equal(L.swapOptions({ name: 'Wyciskanie sztangi na ławce płaskiej' })[0], 'Wyciskanie hantli na ławce');
  assert.deepEqual(L.swapOptions({ name: 'Plank boczny' }), []);
  const s = { from: 'Przysiad tylny', to: 'Leg press', why: 'Sprzęt zajęty' };
  assert.equal(L.swapText(s), 'Przysiad tylny → Leg press | Sprzęt zajęty');
  assert.deepEqual(L.parseSwap(L.swapText(s)), s);
  assert.equal(L.swapText(null), '');
  assert.equal(L.parseSwap(''), null);
});

// --- ścieżka i VBT na ruchu syntetycznym (tests/synth.js) ---
const SY = require('./synth');
test('analyse: rwanie → v max, uniesienie, ścieżka przycięta do wejścia pod sztangę', () => {
  const pts = SY.snatch(), r = L.analyse(pts, 'R'), vTrue = SY.trueVmax(SY.snatchAt, 0.95);
  assert.equal(r.kind, 'oly');
  assert.equal(r.reps.length, 1);                                              // wstanie z przysiadu to nie drugi ciąg
  assert.ok(Math.abs(r.vmax - vTrue) <= 0.06, `v max ${r.vmax.toFixed(2)} vs ${vTrue.toFixed(2)}`);
  assert.ok(Math.abs(r.h - 96) <= 2, 'uniesienie ' + r.h);
  assert.ok(pts[r.crop[1]].t < 1.6 && pts[r.crop[1]].t > 1.0, 'koniec ścieżki po wejściu pod sztangę, przed wstaniem');
  const o = L.vbtOut(r);
  assert.equal(o.vbt, Math.round(r.vmax * 100) / 100);
  assert.equal(o.height, r.h);
  assert.ok(o.path.length >= 10 && o.path.length <= 30 && o.path.every(p => p.length === 2));
  assert.ok(JSON.stringify(o.path).length < 1000);                             // mieści się w komórce z zapasem
});

test('analyse: siła → MCV każdego powtórzenia, najlepsze MCV, spadek prędkości', () => {
  const r = L.analyse(SY.strength(), 'PS');
  assert.equal(r.kind, 'str');
  assert.equal(r.reps.length, 3);
  SY.UP.forEach((up, i) => assert.ok(Math.abs(r.reps[i].mcv - SY.ROM / up) <= 0.04, `powt. ${i + 1}: ${r.reps[i].mcv.toFixed(2)} vs ${(SY.ROM / up).toFixed(2)}`));
  assert.ok(Math.abs(r.mcv - SY.ROM / 0.6) <= 0.04);
  assert.ok(Math.abs(r.loss - 25) <= 4, 'spadek ' + r.loss.toFixed(1));       // (0,833 − 0,625) / 0,833
  assert.ok(Math.abs(r.h - 50) <= 3);
  const o = L.vbtOut(r);
  assert.ok(o.vbtPeak >= o.vbt);
});

test('raport z filmu: zejście, spadek prędkości, zakres i tor powtórzenie po powtórzeniu (filmReport)', () => {
  const r = L.analyse(SY.squat(), 'PS');
  assert.equal(r.reps.length, 3);
  // przysiad zaczyna się od zejścia: zejście przed powtórzeniem; pomiar kończy się na pauzie, więc zaniża (do 0,3 s na gładkim ruchu)
  L.repDowns(r).forEach((d, i) => assert.ok(d <= SY.SQ_DOWN[i] && d >= SY.SQ_DOWN[i] - 0.3, `zejście ${i + 1}: ${d} vs ${SY.SQ_DOWN[i]}`));
  assert.deepEqual(L.repDrift(r), SY.SQ_DRIFT.map(v => Math.round(v * 100)));
  // wyciskanie z synth zaczyna od ruchu w górę: opuszczanie po powtórzeniu (0,8 s)
  L.repDowns(L.analyse(SY.strength(), 'PS')).forEach(d => assert.ok(Math.abs(d - 0.8) <= 0.15, 'opuszczanie ' + d));
  const rep = L.filmReport(r, { tempo: '3-0-1-0' }), c = k => rep.checks.find(x => x.k === k);
  assert.equal(rep.n, 3);
  assert.equal(c('down').st, 'bad'); assert.deepEqual(c('down').hi, [0, 1, 2]); assert.match(c('down').why, /plan 3 s w dół \(tempo 3010\).*poniżej 2 s/);
  assert.equal(c('speed').st, 'ok'); assert.match(c('speed').word, /^Spadek \d+%$/);
  assert.equal(c('depth').st, 'warn'); assert.deepEqual(c('depth').hi, [2]); assert.equal(c('depth').word, 'Płycej: P3');
  assert.equal(c('path').st, 'warn'); assert.deepEqual(c('path').hi, [2]); assert.equal(rep.kpi.path, 7);
  // wyciskanie leżąc: łuk „J” to norma, tor tylko jako informacja (bez „Ucieka od pionu”)
  const arc = L.filmReport(r, { ex: 'Wyciskanie leżąc' }).checks.find(x => x.k === 'path');
  assert.equal(arc.st, 'info'); assert.deepEqual(arc.hi, []); assert.equal(arc.word, 'Łuk „J”');
  assert.ok(L.rapArc('Bench press') && L.rapArc('Wyciskanie na ławce skośnej') && !L.rapArc('Wyciskanie żołnierskie') && !L.rapArc('Przysiad'));
  // tempo 1010: zejście ~1 s mieści się w planie; bez tempa = tylko informacja
  assert.equal(L.filmReport(r, { tempo: '1010' }).checks[0].st, 'ok');
  assert.equal(L.filmReport(r, {}).checks[0].st, 'info'); assert.equal(L.filmReport(r, {}).kpi.tempoDown, null);
  // spadek ≥ 20% = zwróć uwagę na ostatnim powtórzeniu (synth wyciskania: ok. 25%)
  const b = L.filmReport(L.analyse(SY.strength(), 'PS'), {}).checks.find(x => x.k === 'speed');
  assert.equal(b.st, 'warn'); assert.deepEqual(b.hi, [2]);
  // boje i brak powtórzeń: bez raportu
  assert.equal(L.filmReport(L.analyse(SY.snatch(), 'R'), {}), null);
  assert.equal(L.filmReport(null, {}), null);
  const txt = L.filmReportTxt(rep);
  assert.match(txt, /^Zejście \(s\): \d,\d · \d,\d · \d,\d → Za szybko/);
  assert.equal(txt.split('\n').length, 4);
});

test('raport z filmu: kolano i tułów ze szkieletu w dole powtórzeń (repPose, rapPose)', () => {
  const r = L.analyse(SY.squat(), 'PS'), t0 = 5, bots = r.reps.map(x => t0 + r.t[x.s]);
  // szkielet co 1/30 s: wysoko 170° / 10°, w dole każdego powtórzenia dołek (najniżej 0,1 s po dole toru); trzecie płycej i bardziej pochylone
  const raw = [], knee = [], trunk = [], low = [[62, 38], [63, 39], [71, 47]];
  for (let t = t0 - 0.5; t < bots[2] + 1; t += 1 / 30) { const k = bots.findIndex(b => Math.abs(t - b - 0.1) < 0.25);
    raw.push({ t, fix: false }); knee.push(k < 0 ? 170 : low[k][0] + Math.abs(t - bots[k] - 0.1) * 40); trunk.push(k < 0 ? 10 : low[k][1]); }
  const ser = { raw, knee, trunk }, pose = L.repPose(r, ser, t0);
  assert.deepEqual(pose.knee, [62, 63, 71]); assert.deepEqual(pose.trunk, [38, 39, 47]); assert.equal(pose.fix, 0);
  assert.deepEqual(L.repPose(r, ser, 60).knee, [null, null, null], 'tor śledzony od innej chwili = poza policzonym fragmentem');
  const [kn, tr] = L.rapPose(pose);
  assert.equal(kn.st, 'warn'); assert.deepEqual(kn.hi, [2]); assert.equal(kn.word, 'Płycej: P3'); assert.match(kn.why, /^o 9° więcej niż P1 \(zwróć uwagę od 8°\)/);
  assert.equal(tr.word, 'Pochyla się: P3'); assert.doesNotMatch(tr.why, /poprawion/);
  // poprawka rysikiem w dole liczy się i jest w opisie; 7° różnicy = w porządku; jedno pewne powtórzenie = informacja
  const i3 = knee.indexOf(Math.min(...knee.filter((v, i) => Math.abs(raw[i].t - bots[2]) < 0.3))); raw[i3].fix = true; trunk[i3] = 46;
  const p2 = L.repPose(r, ser, t0); assert.equal(p2.fix, 1); assert.match(L.rapPose(p2)[1].why, /^o 8° więcej niż P1.*1 klatka poprawiona rysikiem/);
  assert.equal(L.rapPose({ knee: [60, 64, 67], trunk: [40, 40, 40], fix: 0 })[0].st, 'ok');
  assert.deepEqual(L.rapPose({ knee: [null, 70, null], trunk: [null, null, null], fix: 0 }).map(c => [c.st, c.word]), [['info', 'Jedno powtórzenie'], ['info', 'Brak pewnych punktów']]);
  assert.equal(L.rapPose({ knee: [null, 60, 69], trunk: [null, 30, 30], fix: 0 })[0].word, 'Płycej: P3', 'porównanie z pierwszym pewnym powtórzeniem');
  // w raporcie: pose = wiersze na końcu, null = „Nie policzone” (bez tekstu dla AI), brak = jak dawniej
  const ks = o => L.filmReport(r, o).checks.map(c => c.k);
  assert.deepEqual(ks({ pose }), ['down', 'speed', 'depth', 'path', 'knee', 'trunk']);
  assert.deepEqual(ks({ pose: null }), ['down', 'speed', 'depth', 'path', 'szk']);
  assert.deepEqual(ks({}), ['down', 'speed', 'depth', 'path']);
  assert.equal(L.filmReportTxt(L.filmReport(r, { pose: null })).split('\n').length, 4);
  assert.match(L.filmReportTxt(L.filmReport(r, { pose })), /\nKolano najniżej \(°, szkielet\): 62 · 63 · 71 → Płycej: P3 \(o 9°/);
});

test('analyse / vbtOut / pathSVG: brak ruchu i rysunek', () => {
  const still = Array.from({ length: 60 }, (_, k) => ({ t: k / 30, x: 0, y: 0.01 * Math.sin(k) }));
  assert.equal(L.analyse(still, 'PS').reps.length, 0);
  assert.equal(L.vbtOut(L.analyse(still, 'PS')), null);
  const svg = L.pathSVG(L.vbtOut(L.analyse(SY.snatch(), 'R')).path);
  assert.match(svg, /^<svg class="path"[^>]*role="img"/);
  assert.match(svg, /<path class="trace" d="M[\d.]+,[\d.]+L/);
  assert.equal(L.pathSVG([]), '');
});

// --- dyspozycja dnia ---
test('cmjHeight: h = 1,22625·t²', () => {
  assert.ok(Math.abs(L.cmjHeight(0.5) - 30.66) < 0.01);
  assert.ok(Math.abs(L.cmjHeight(0.6) - 44.15) < 0.01);
  assert.ok(isNaN(L.cmjHeight(0)));
});

test('readyBase: średnie z historii bez dzisiejszego wpisu (Hooper 7, CMJ i prędkość 5 ostatnich)', () => {
  const rows = Array.from({ length: 9 }, (_, i) => ({ data: `2026-10-0${i + 1}`, hooper_suma: 10 + i, cmj_sr: String(40 + i).replace('.', ','), vbt_test: i < 2 ? '' : 1 + i / 100 }));
  const b = L.readyBase(rows, '2026-10-09');
  assert.equal(b.hooper, (11 + 12 + 13 + 14 + 15 + 16 + 17) / 7);                 // 7 ostatnich przed dziś
  assert.equal(b.cmj, (43 + 44 + 45 + 46 + 47) / 5);
  assert.ok(Math.abs(b.vbt - (1.03 + 1.04 + 1.05 + 1.06 + 1.07) / 5) < 1e-9);
  assert.ok(isNaN(L.readyBase([], '2026-10-09').cmj));
});

test('verdict: progi ze specyfikacji i werdykt', () => {
  const base = { cmj: 40, hooper: 12, vbt: 1.0 };
  const H = s => { const q = [3, 3, 3, 3]; for (let e = s - 12, i = 0; e > 0; i++) if (q[i % 4] < 7) { q[i % 4]++; e--; } return { sen: q[0], stres: q[1], zmeczenie: q[2], bolesnosc: q[3] }; };   // ankieta o sumie s
  const v = (cur, b = base) => { const r = L.verdict(cur, b); return [r.lvl, r.out.map(o => o[0]).join()]; };
  assert.deepEqual(v({ cmj: [40, 41, 39], hooper: H(12), vbt: 1.0 }), ['ok', 'ok,ok,ok']);
  assert.deepEqual(v({ cmj: [38, 38, 38] }), ['warn', 'warn']);                  // −5%
  assert.deepEqual(v({ cmj: [36, 36, 36] }), ['warn', 'bad']);                   // −10%: jeden czerwony = Uwaga
  assert.deepEqual(v({ cmj: [38.2] }), ['ok', 'ok']);                            // −4,5%
  assert.deepEqual(v({ hooper: H(16) }), ['warn', 'warn']);                      // +4
  assert.deepEqual(v({ hooper: H(15) }), ['ok', 'ok']);
  assert.deepEqual(v({ hooper: H(19) }), ['warn', 'bad']);                       // +7
  assert.deepEqual(v({ vbt: 0.95 }), ['warn', 'warn']);                          // −0,05
  assert.deepEqual(v({ vbt: 0.9 }), ['warn', 'bad']);                            // −0,10
  assert.deepEqual(v({ vbt: 0.96 }), ['ok', 'ok']);
  assert.deepEqual(v({ cmj: [36], vbt: 0.95 }), ['bad', 'bad,warn']);            // czerwony + pomarańczowy
  assert.deepEqual(v({ cmj: [36], hooper: H(19) }), ['bad', 'bad,bad']);         // dwa czerwone
  assert.deepEqual(v({ cmj: [38], vbt: 0.95 }), ['warn', 'warn,warn']);          // dwa pomarańczowe = Uwaga
  assert.deepEqual(v({}), ['none', '']);
  assert.deepEqual(v({ hooper: { sen: 3, stres: 3 } }), ['none', '']);           // niepełna ankieta nie liczy się
  assert.deepEqual(v({ cmj: [30], hooper: H(25), vbt: 0.5 }, {}), ['ok', 'ok,ok,ok']);   // bez historii brak sygnałów
  const r = L.verdict({ cmj: [36, 37, 35], hooper: H(19) }, base);
  assert.equal(r.title, 'Zmęczenie'); assert.equal(r.cmjAvg, 36); assert.equal(r.hs, 19);
  assert.match(r.out[0][1], /CMJ -10% vs Twoja średnia \(36 vs 40 cm\)/);
});

// --- postęp ---
const PP = [{ week: 1, day: 'T1', order: 1, name: 'Przysiad', prio: 'A', group: '', pct: 0.8, kg: 80, block: 'B1' },
  { week: 1, day: 'T1', order: 2, name: 'Rwanie', prio: 'A', group: 'R', pct: 0.7, kg: 70, block: 'B1' },
  { week: 2, day: 'T1', order: 1, name: 'Przysiad', prio: 'A', group: '', pct: 0.85, kg: 85, block: 'B1' },
  { week: 2, day: 'T1', order: 2, name: 'Rwanie', prio: 'A', group: 'R', pct: 0.95, kg: 95, block: 'B1' },
  { week: 2, day: 'T1', order: 3, name: 'Plank', prio: 'K', group: '', pct: null, kg: 'BW', block: 'B1' }];
const LG = (w, nr, s, kg, powt, rpe, extra) => Object.assign({ tydzien: w, jednostka: 'T1', nr_cw: nr, seria: s, kg, powt, rpe, wykonane: 'TAK', typ: '', data: w === 1 ? '2026-09-28' : '2026-10-05',
  cwiczenie: nr === 1 ? 'Przysiad' : nr === 2 ? 'Rwanie' : 'Plank' }, extra || {});
const LOGS = [LG(1, 1, 'R1', 40, 5, ''), LG(1, 1, 1, 80, 5, 8), LG(1, 1, 2, 80, 5, 9), LG(1, 2, 1, 70, 2, 7), LG(1, 2, 2, 72.5, 2, '', { typ: 'FAIL' }),
  LG(2, 1, 1, 85, 5, 8), LG(2, 1, 2, 85, 4, '', { wykonane: '' }), LG(2, 2, 1, 95, 1, 9.5), LG(2, 3, 1, 'BW', 30, '')];

test('doneSets, e1rm, strengthSeries, records: siła z Logu', () => {
  const sets = L.doneSets(LOGS, PP, { '2|T1': '2026-10-07' });                 // faktyczna data jednostki zamiast daty z planu
  assert.equal(sets.length, 7);                                               // bez rozgrzewki i niewykonanej
  assert.equal(sets.find(s => s.week === 2).date, '2026-10-07');
  assert.equal(Math.round(L.e1rm(80, 5, 8) * 10) / 10, 98.7);                 // 80 × (1 + 7/30)
  assert.equal(Math.round(L.e1rm(80, 5, '') * 10) / 10, 93.3);              // bez RPE = jak RPE 10: 80 × (1 + 5/30)
  assert.equal(L.e1rm(80, 5, NaN), L.e1rm(80, 5, 10));
  assert.ok(isNaN(L.e1rm(80, 5, 4)));                                          // RPE < 5 pomijane
  assert.equal(L.e1rm(150, 1, 10), 150);                                       // singiel do upadku = sam ciężar (24.11.2026)
  assert.equal(L.e1rm(150, 1, ''), 150);                                       // singiel bez RPE (= RPE 10) też

  assert.deepEqual(L.strengthSeries(sets, 'Przysiad'), [{ date: '2026-09-28', v: 98.7, block: 'B1', kg: 80, reps: 5, pr: true }, { date: '2026-10-07', v: 104.8, block: 'B1', kg: 85, reps: 5, pr: true }]);
  // PROSTY: najcięższy zaliczony ciężar dnia zamiast e1RM, z najlepszą serią do opisu „kg × powt.”
  assert.deepEqual(L.strengthSeries(sets, 'Przysiad', true).map(p => [p.v, p.kg, p.reps]), [[80, 80, 5], [85, 85, 5]]);
  assert.deepEqual(L.strengthSeries(sets, 'Rwanie').map(p => p.v), [70, 95]);  // boje: zaliczone kg, spalone 72,5 się nie liczy
  assert.deepEqual(L.records(sets).map(r => [r.name, r.oly, r.best, r.date]), [['Przysiad', false, 104.8, '2026-10-07'], ['Rwanie', true, 95, '2026-10-07']]);
});

test('weeklyTonnage, zoneReps, loadCalendar, readySeries: objętość i obciążenie', () => {
  const sets = L.doneSets(LOGS, PP);
  const wt = L.weeklyTonnage(sets, '2026-10-11', 3);
  assert.deepEqual(wt, [{ week: '2026-09-21', ton: 0 }, { week: '2026-09-28', ton: 80 * 5 * 2 + 70 * 2 }, { week: '2026-10-05', ton: 85 * 5 + 95 }]);
  // strefy: przysiad to nie grupa I (PS); 80/100 = 80% → żółty, 85% → niebieski; rwanie 70% → zielony, 95% → czerwony; spalone pominięte
  assert.deepEqual(L.zoneReps(sets), { p5: 0, p10: 2, p15: 10, p20: 5, p25: 1 });
  const cal = L.loadCalendar([{ date: '2026-09-28', rpe: 7, min: 60 }], sets, '2026-10-07', 2);
  assert.equal(cal.length, 14);
  assert.equal(cal[0].date, '2026-09-28');                                     // poniedziałek
  assert.deepEqual([cal[0].load, cal[7].load, cal[1].load], [420, 5, 0]);      // sRPE 7 × 60; bez sesji: tonaż / 100
  assert.deepEqual([cal[0].level, cal[7].level, cal[1].level], [4, 1, 0]);
  assert.equal(cal[13].future, true);
  assert.deepEqual(L.readySeries([{ data: '2026-10-02', cmj_sr: '41,5' }, { data: '2026-10-01', cmj_sr: 40 }, { data: '2026-10-03', cmj_sr: '' }], 'cmj_sr'),
    [{ date: '2026-10-01', v: 40 }, { date: '2026-10-02', v: 41.5 }]);
});

test('hardSetsByPart: serie twarde na partię w tym tygodniu i średnia z 4 poprzednich', () => {
  const S = (name, date, x) => Object.assign({ name, plan: name, date, kg: 100, reps: 5, rpe: 8, fail: false, drop: false }, x || {});
  const parts = { 'przysiad tylny': ['nogi', 'pośladki'], 'leg press': 'nogi', 'wiosłowanie': ['plecy'] }, today = '2026-10-14';   // środa, tydzień od 12.10
  const sets = [S('Przysiad  Tylny', '2026-10-12'), S('Przysiad tylny', '2026-10-12', { rpe: 6 }), S('Leg press', '2026-10-13', { rpe: '', fail: true }),
    S('Hack', '2026-10-13', { plan: 'Przysiad tylny', rpe: 5, drop: true }),      // zamiennik spoza słownika → partia z nazwy z planu
    S('Wiosłowanie', '2026-10-05'), S('Wiosłowanie', '2026-09-28'), S('Wiosłowanie', '2026-09-14', { rpe: 6 }),
    S('Przysiad tylny', '2026-09-07'),                                           // 5 tygodni temu: poza oknem
    S('Plank', '2026-10-12')];                                                   // bez partii
  assert.deepEqual(L.hardSetsByPart(sets, parts, today), [{ part: 'nogi', now: 3, all: 4, avg: 0 }, { part: 'pośladki', now: 2, all: 3, avg: 0 }, { part: 'plecy', now: 0, all: 0, avg: 0.5 }]);
  assert.deepEqual(L.hardSetsByPart(sets, {}, today), []);
});

test('localDate: data w strefie telefonu', () => {
  assert.equal(L.localDate(new Date(2026, 9, 10, 0, 30)), '2026-10-10');
  assert.match(L.localDate(), /^\d{4}-\d{2}-\d{2}$/);
});

test('coachNotes: komentarze trenera do serii, filmu i treningu', () => {
  const logs = [{ id: 'a|1|T1|1|2', data: '2026-10-10', cwiczenie: 'Przysiad tylny', seria: 2, komentarz_dysk: '0:15 Dobre zejście\n1:15 Łokcie wyżej', komentarz_trenera: ' Pas od tej serii ' },
    { id: 'a|1|T1|1|3', data: '2026-10-10', cwiczenie: 'Przysiad tylny', seria: 3 }, { id: 'a|1|T1|2|1', data: '2026-10-12T00:00:00.000Z', cwiczenie: 'Rwanie', seria: 1, komentarz_dysk: '12:05 biodra' }];
  const ses = [{ id: 'a|1|T1', data: '2026-10-10', jednostka: 'T1', komentarz_trenera: 'Dobra robota' }, { id: 'a|1|T2', data: '2026-10-11', jednostka: 'T2', komentarz_trenera: '' }];
  const n = L.coachNotes(logs, ses);
  assert.deepEqual(n.map(x => [x.date, x.title, x.lines]), [
    ['2026-10-12', 'Rwanie · seria 1', [{ t: '12:05', s: 725, txt: 'biodra' }]],
    ['2026-10-10', 'Przysiad tylny · seria 2', [{ t: '', s: -1, txt: 'Pas od tej serii' }, { t: '0:15', s: 15, txt: 'Dobre zejście' }, { t: '1:15', s: 75, txt: 'Łokcie wyżej' }]],
    ['2026-10-10', 'Trening T1', [{ t: '', s: -1, txt: 'Dobra robota' }]]]);
  assert.equal(new Set(n.map(x => x.key)).size, 3);
  const n2 = L.coachNotes([Object.assign({}, logs[2], { komentarz_dysk: '12:05 biodra wyżej' })], []);
  assert.notEqual(n2[0].key, n[0].key);                                          // zmieniona treść = nowy komentarz
  assert.equal(L.coachNotes([Object.assign({}, logs[2])], [])[0].key, n[0].key);
  assert.deepEqual(L.coachNotes([], []), []); assert.deepEqual(L.coachNotes(undefined, undefined), []);
});

test('coachNotes: film przy komentarzu i chwile z dziesiątymi (v98)', () => {
  const l = { id: 'a|1|T1|1|1', data: '2026-10-10', cwiczenie: 'Rwanie', seria: 1, komentarz_trenera: '0:23,5 kolano do środka\n1:02.4 łokcie\n0:75 to nie chwila', film_link: 'https://drive.google.com/file/d/abc/view' };
  const n = L.coachNotes([l], [{ id: 'a|1|T1', data: '2026-10-10', jednostka: 'T1', komentarz_trenera: 'ok' }]);
  const f = n.find(x => x.kind === 'L');
  assert.equal(f.video, true);
  assert.deepEqual(f.lines, [{ t: '0:23,5', s: 23.5, txt: 'kolano do środka' }, { t: '1:02.4', s: 62.4, txt: 'łokcie' }, { t: '', s: -1, txt: '0:75 to nie chwila' }]);
  assert.equal(n.find(x => x.kind === 'S').video, false);
  assert.equal(L.coachNotes([Object.assign({}, l, { film_link: '' })], [])[0].video, false);
  assert.equal(L.coachNotes([Object.assign({}, l, { film_link: 'javascript:alert(1)' })], [])[0].video, false);
  assert.equal(L.filmSec('0:03'), 3); assert.equal(L.filmSec('10:00,9'), 600.9); assert.equal(L.filmSec('1:60'), -1); assert.equal(L.filmSec(''), -1);
});

test('notesByWeek: komentarze trenera tygodniami i jednostkami', () => {
  const logs = [{ id: 'a|7|T2|2|1', tydzien: 7, jednostka: 'T2', data: '2026-10-23', nr_cw: 2, cwiczenie: 'Podrzut', seria: 1, komentarz_dysk: '0:04 łokcie' },
    { id: 'a|7|T1|2|3', tydzien: 7, jednostka: 'T1', data: '2026-10-21', nr_cw: 2, cwiczenie: 'Przysiad', seria: 3, komentarz_dysk: 'ok' },
    { id: 'a|7|T1|1|10', tydzien: 7, jednostka: 'T1', data: '2026-10-21', nr_cw: 1, cwiczenie: 'Rwanie', seria: 10, komentarz_dysk: 'x' },
    { id: 'a|7|T1|1|2', tydzien: 7, jednostka: 'T1', data: '2026-10-21', nr_cw: 1, cwiczenie: 'Rwanie', seria: 2, komentarz_dysk: 'y' },
    { id: 'a|7|T1|1|D1', tydzien: 7, jednostka: 'T1', data: '2026-10-21', nr_cw: 1, cwiczenie: 'Rwanie', seria: 'D1', komentarz_dysk: 'z' },
    { id: 'a|6|T1|1|1', tydzien: 6, jednostka: 'T1', data: '2026-10-14', nr_cw: 1, cwiczenie: 'Rwanie', seria: 1, komentarz_dysk: 'stary' }];
  const ses = [{ id: 'a|7|T1', tydzien: 7, jednostka: 'T1', data: '2026-10-21', komentarz_trenera: 'Dobra sesja' }];
  const w = L.notesByWeek(L.coachNotes(logs, ses), { '7|T1': '2026-10-22', '7|T2': '2026-10-20' });   // faktyczny dzień z Sesje.start
  assert.deepEqual(w.map(x => [x.week, x.from, x.to]), [['7', '2026-10-20', '2026-10-22'], ['6', '2026-10-14', '2026-10-14']]);
  assert.deepEqual(w[0].units.map(u => [u.unit, u.date]), [['T2', '2026-10-20'], ['T1', '2026-10-22']]);
  assert.deepEqual(w[0].units[1].notes.map(n => n.title), ['Trening T1', 'Rwanie · seria 2', 'Rwanie · seria 10', 'Rwanie · seria D1', 'Przysiad · seria 3']);
  assert.deepEqual(L.notesByWeek([], {}), []);
});

test('noteArch: archiwum w zakładce Trener = przeczytany i z odpowiedzią albo starszy niż 14 dni (5.12)', () => {
  const t = '2026-12-05';
  assert.equal(L.noteArch({ date: '2026-12-01', rep: 'Ok' }, false, t), true);           // przeczytany z odpowiedzią
  assert.equal(L.noteArch({ date: '2026-12-01', rep: 'Ok' }, true, t), false);           // nowy zostaje na górze, choć ma odpowiedź
  assert.equal(L.noteArch({ date: '2026-12-01', rep: '' }, false, t), false);            // przeczytany bez odpowiedzi czeka na górze
  assert.equal(L.noteArch({ date: '2026-11-21', rep: ' ' }, false, t), false);           // dokładnie 14 dni: jeszcze na górze
  assert.equal(L.noteArch({ date: '2026-11-20', rep: '' }, false, t), true);             // starszy niż 14 dni
  assert.equal(L.noteArch({ date: '', rep: '' }, false, t), false);
});

test('notesMerge: ta sama uwaga przy kilku seriach = jedna pozycja „serie 1–3” (29.11)', () => {
  const F = 'https://drive.google.com/file/d/', lg = (set, kom, x) => Object.assign({ id: 'b|4|T2|1|' + set, tydzien: 4, jednostka: 'T2', data: '2026-11-28', nr_cw: 1, cwiczenie: 'Hang Snatch', seria: set, film_link: F + set + '/view', komentarz_trenera: kom }, x || {});
  assert.equal(L.komShared('0:01,2 Za wcześnie ręce.\nŁokcie wysoko.'), 'Łokcie wysoko.');
  assert.equal(L.komShared('Ciężar 2:1'), 'Ciężar 2:1');
  assert.deepEqual([[1, 2, 3], [1, 3], [1, 2], ['1', 'R1']].map(L.setsRange), ['1–3', '1, 3', '1, 2', '1, R1']);
  const logs = [lg(3, 'Łokcie wysoko.'), lg(2, '0:01,2 Za wcześnie ręce.\nŁokcie wysoko.'), lg(1, 'Łokcie wysoko.'),
    lg(4, 'Inna uwaga.'), lg(1, 'Łokcie wysoko.', { id: 'b|4|T2|2|1', nr_cw: 2, cwiczenie: 'Przysiad', film_link: '' })];
  const all = L.coachNotes(logs, [{ id: 'b|4|T2', tydzien: 4, jednostka: 'T2', data: '2026-11-28', komentarz_trenera: 'Łokcie wysoko.' }]);
  const u = L.notesByWeek(all, {})[0].units[0].notes, m = L.notesMerge(u);
  assert.deepEqual(m.map(n => n.title), ['Trening T2', 'Hang Snatch · serie 1–3', 'Hang Snatch · seria 4', 'Przysiad · seria 1']);   // inne ćwiczenie i sesja osobno
  const hs = m[1];
  assert.equal(hs.id, 'b|4|T2|1|1'); assert.equal(hs.merged, true);                               // odpowiedź klienta idzie do serii 1
  assert.deepEqual(hs.keys.length, 3);
  assert.deepEqual(hs.lines.map(l => [l.set || '', l.t, l.txt, l.rk || '']), [['2', '0:01,2', 'Za wcześnie ręce.', 'L|b|4|T2|1|2'], ['', '', 'Łokcie wysoko.', '']]);   // chwila z filmem swojej serii
  assert.deepEqual(hs.films.map(f => f.set), ['1', '2', '3']);
  // inna jednostka albo różny tekst = bez scalania; pusta lista
  assert.equal(L.notesMerge(L.coachNotes([lg(1, 'A.'), lg(2, 'B.')], [])).length, 2);
  assert.equal(L.notesMerge(L.coachNotes([lg(1, 'A.'), lg(2, 'A.', { id: 'b|5|T2|1|2', tydzien: 5 })], [])).length, 2);
  assert.deepEqual(L.notesMerge([]), []);
});

test('weekSummary: podsumowanie tygodnia w Postępie', () => {
  const S = (date, name, kg, reps, x) => Object.assign({ name, date, kg, reps, rpe: 8, prio: 'A', grp: '', fail: false }, x || {});
  const sets = [S('2026-10-06', 'Przysiad', 100, 5), S('2026-10-13', 'Przysiad', 100, 5),                 // poprzednie tygodnie: 500 i 500 kg
    S('2026-10-20', 'Przysiad', 105, 5), S('2026-10-20', 'Przysiad', 105, 5, { fail: true }), S('2026-10-22', 'Wiosło', 50, 10, { prio: 'B' }),
    S('2026-10-22', 'Rwanie', 70, 1, { grp: 'R', fail: true }), S('2026-10-22', 'Martwy', 140, 3)];   // martwy pierwszy raz: bez rekordu
  const units = [{ week: 7, day: 'T1', date: '2026-10-20', done: true }, { week: 7, day: 'T2', date: '2026-10-22', done: true },
    { week: 7, day: 'T3', date: '2026-10-24', done: false }, { week: 7, day: 'W1', date: '2026-10-23', done: true, own: true }, { week: 6, day: 'T1', date: '2026-10-13', done: true }];
  const plan = [{ week: 7, day: 'T1', sets: 4 }, { week: 7, day: 'T2', sets: 3 }, { week: 7, day: 'T3', sets: 3 }, { week: 7, day: 'W1', sets: 9, own: true }, { week: 6, day: 'T1', sets: 5 }];
  const sessions = [{ tydzien: 7, jednostka: 'T1', data: '2026-10-19', rpe_sesji: 7, samopoczucie: 4, czas_min: 60, bol: 'kolano:3; bark:1' },
    { tydzien: 7, jednostka: 'T2', data: '2026-10-22', rpe_sesji: 8, samopoczucie: 3, czas_min: 75, bol: '', bol_max: '' },
    { tydzien: 6, jednostka: 'T1', data: '2026-10-13', rpe_sesji: 9, czas_min: 50, bol: 'kolano:7' }];
  const logs = [{ tydzien: 7, jednostka: 'T2', data: '2026-10-22', cwiczenie: 'Face pull', typ: 'SKIP', uwagi: 'brak czasu' }, { tydzien: 6, jednostka: 'T1', data: '2026-10-13', cwiczenie: 'X', typ: 'SKIP' }];
  const ready = [{ data: '2026-10-20', werdykt: 'Dobra dyspozycja' }, { data: '2026-10-22', werdykt: 'Uwaga' }, { data: '2026-10-14', werdykt: 'Zmęczenie' }];
  const notes = [{ week: '7', unit: 'T1', date: '2026-10-19' }, { week: '6', unit: 'T1', date: '2026-10-13' }];
  const w = L.weekSummary('2026-10-20', { units, plan, sets, sessions, logs, ready, notes, dates: { '7|T1': '2026-10-20' } });
  assert.deepEqual([w.end, w.week, w.units.plan, w.units.done, w.units.own], ['2026-10-26', 7, 3, 2, 1]);
  assert.deepEqual(w.sets, { done: 5, plan: 10 });
  assert.deepEqual([w.ton, w.tonAvg], [525 + 500 + 420, 500]);   // ✖ (FAIL) poza tonażem (15.12)
  assert.deepEqual(w.records.map(r => [r.name, r.delta, r.oly]), [['Przysiad', Math.round((L.e1rm(105, 5, 8) - L.e1rm(100, 5, 8)) * 10) / 10, false]]);
  assert.deepEqual([w.min, w.rpe, w.rpeAvg, w.feel], [135, [7, 8], 7.5, 3.5]);
  assert.deepEqual(w.pain, { place: 'kolano', v: 3, date: '2026-10-20' });
  assert.deepEqual(w.ready, { ok: 1, warn: 1, bad: 0 });
  assert.deepEqual(w.skips, [{ name: 'Face pull', why: 'brak czasu', unit: 'T2' }]);
  assert.deepEqual([w.fails, w.notes, w.empty], [1, 1, false]);                  // spalone rwanie to nie „nieudana seria”
  const e = L.weekSummary('2026-11-02', { units, plan, sets, sessions, logs, ready, notes });
  assert.deepEqual([e.empty, e.units.plan, e.tonAvg, e.pain, e.feel, e.records], [true, 0, Math.round((1445 + 500 + 500) / 3), null, null, []]);
});

test('monthSummary: kalendarz miesiąca (wszystkie rodzaje jednostek, czas, passa, poprzedni miesiąc)', () => {
  const units = [
    { week: 0, day: 'H261007', title: 'Push · Hevy', date: '2026-10-07', done: true, own: true },
    { week: 1, day: 'S1', title: 'A', date: '2026-10-27', done: true },
    { week: 2, day: 'S1', title: 'A', date: '2026-11-02', done: true },
    { week: 2, day: 'W1', title: 'Własny', date: '2026-11-02', done: true, own: true },
    { week: 2, day: 'S2', title: 'B', date: '2026-11-04', done: false },          // pominięty (przed dziś)
    { week: 3, day: 'P1', title: 'Z trenerem', date: '2026-11-10', done: true, led: true },
    { week: 3, day: 'S1', title: 'A', date: '2026-11-30', done: false },          // zaplanowany
    { week: 3, day: 'W2', title: 'Własny', date: '2026-11-29', done: false, own: true }   // niezrobiony własny: nie w kalendarzu
  ];
  const sessions = [
    { tydzien: 0, jednostka: 'H261007', start: '2026-10-07T17:00:00Z', koniec: '2026-10-07T18:00:00Z' },   // czas ze start–koniec
    { tydzien: 1, jednostka: 'S1', czas_min: 50 },
    { tydzien: 2, jednostka: 'S1', czas_min: 60 }, { tydzien: 2, jednostka: 'W1', czas_min: 1 },           // 1 min = zegar źle zatrzymany
    { tydzien: 3, jednostka: 'P1', czas_min: 75 }];
  const sets = [{ name: 'Przysiad', date: '2026-10-27', prio: 'A', kg: 100, reps: 5, rpe: 8 }, { name: 'Przysiad', date: '2026-11-02', prio: 'A', kg: 105, reps: 5, rpe: 8 }];
  const m = L.monthSummary('2026-11', { units, sessions, sets, today: '2026-11-28' });
  assert.equal(m.lead, 6);                                                         // 1.11.2026 = niedziela
  assert.equal(m.days.length, 30);
  assert.deepEqual([m.n, m.active, m.min, m.minN, m.sets, m.ton], [3, 2, 135, 2, 1, 525]);
  assert.deepEqual(m.kinds, { plan: 1, own: 1, led: 1, imp: 0 });
  const st = d => m.days.find(x => x.date === d).st;
  assert.deepEqual(['2026-11-02', '2026-11-04', '2026-11-10', '2026-11-30', '2026-11-29', '2026-11-05'].map(st), ['done', 'miss', 'done', 'plan', '', '']);
  assert.equal(m.days.find(x => x.date === '2026-11-02').units.length, 2);
  assert.deepEqual([m.prev.month, m.prev.n, m.prev.min], ['2026-10', 2, 110]);
  assert.equal(L.monthSummary('2026-10', { units, sessions, sets, today: '2026-11-28' }).kinds.imp, 1);   // historia z Hevy liczy się jak trening
  assert.deepEqual(m.months.map(x => x.n), [0, 0, 0, 0, 2, 3]);
  assert.deepEqual(m.streak, { now: 0, best: 3 });                                // 26.10, 2.11, 9.11; potem przerwa
  assert.equal(m.records.length, 1);
  assert.equal(m.firstEver, '2026-10-07');
  // passa trwa, gdy w bieżącym tygodniu jeszcze nie było treningu
  assert.equal(L.monthSummary('2026-11', { units, sessions, sets, today: '2026-11-15' }).streak.now, 3);
});

test('badges: odznaki z całej historii (progi, dzień zdobycia, następna z postępem, kg na ćwiczenie)', () => {
  const units = [], sessions = [], sets = [];
  for (let i = 0; i < 12; i++) { const date = L.addDays('2026-09-07', 7 * i + (i % 2)); units.push({ week: i + 1, day: 'S1', date, done: true }); sessions.push({ tydzien: i + 1, jednostka: 'S1', czas_min: 60 }); }
  sets.push({ name: 'Przysiad', date: '2026-09-07', prio: 'A', kg: 75, reps: 5, rpe: 8 }, { name: 'Przysiad', date: '2026-09-21', prio: 'A', kg: 82.5, reps: 5, rpe: 8 },
    { name: 'Przysiad', date: '2026-10-05', prio: 'A', kg: 100, reps: 1, fail: true }, { name: 'Wyciskanie', date: '2026-09-14', prio: 'B', kg: 60, reps: 5 });
  const b = L.badges({ units, sessions, sets, today: '2026-11-30' }), by = id => b.find(x => x.id === id);
  assert.equal(by('tr1').got, '2026-09-07');
  assert.equal(by('tr10').got, units[9].date);
  assert.deepEqual([by('tr25').got, by('tr25').have], ['', 12]);                  // następna: 12 z 25
  assert.equal(b.filter(x => x.cat === 'tr' && !x.got).length, 1);               // tylko jedna niezdobyta w kategorii
  assert.equal(by('passa12').got, units[11].date);                                // 12 tygodni z rzędu
  assert.equal(by('passa26').have, 12);                                           // bieżąca passa (ostatni trening w tym tygodniu)
  assert.equal(by('godz10').got, units[9].date);                                  // 10 × 60 min
  assert.equal(by('rek1').got, '2026-09-21');                                     // pierwszy wynik to nie rekord
  assert.deepEqual(b.filter(x => x.cat === 'kg').map(x => [x.name, x.sub, x.got]), [['80 kg', 'Przysiad', '2026-09-21']]);   // nieudana i B się nie liczą
  assert.deepEqual([by('mies8').got, by('mies8').have], ['', 4]);                // listopad: 4 z 8
});

test('exRegions, exBrowse, exPl: przeglądanie bazy po partii (kafle → partie → lista)', () => {
  const base = [['Bent Row', 'https://x/br', 'plecy', 'Bent Over Barbell Row; Wiosłowanie sztangą w opadzie'], ['Alternating Kettlebell Row', '', 'plecy'],
    ['Back Extension', 'https://x/be', 'prostowniki grzbietu; pośladki', 'Wyprost na ławce 45°'], ['Pendlay Row', 'https://x/pr', 'plecy', 'Wiosłowanie Pendlaya'],
    ['Back Squat', 'https://x/bs', 'czworogłowe; pośladki'], ['Hang Snatch', 'https://x/hs', ''], ['Snatch Pull', 'https://x/sp', ''], ['Band Pull-Apart', '', ''], ['Neck Flexion', '', 'szyja']];
  assert.deepEqual(L.exRegionsOf(base[2]), ['nogi', 'plecy']);                       // kilka partii = kilka regionów
  assert.deepEqual([5, 6, 7, 8].map(i => L.exRegionsOf(base[i])[0]), ['boje', 'boje', 'inne', 'inne']);
  assert.deepEqual(L.exRegions(base).map(r => [r.id, r.n, r.f]), [['nogi', 2, 2], ['plecy', 4, 3], ['boje', 2, 2], ['inne', 2, 0]]);   // bez pustych
  assert.equal(L.exPl('Bent Over Barbell Row; Wiosłowanie sztangą w opadzie'), 'Wiosłowanie sztangą w opadzie');
  assert.equal(L.exPl('Ab Wheel; Ab Roller'), '');
  const b = L.exBrowse(['Pendlay Row', 'Przysiad'], base, { region: 'plecy' });
  assert.deepEqual(b.mine.map(x => x.name), ['Pendlay Row']);                         // z planu najpierw
  assert.deepEqual(b.rest.map(x => x.name), ['Bent Row', 'Back Extension', 'Alternating Kettlebell Row']);   // z filmem, potem alfabetycznie po polskiej nazwie
  assert.deepEqual([b.total, b.parts], [4, [['plecy', 3], ['prostowniki grzbietu', 1]]]);
  assert.equal(b.rest[0].pl, 'Wiosłowanie sztangą w opadzie');
  assert.deepEqual(L.exBrowse([], base, { region: 'plecy', part: 'prostowniki grzbietu' }).rest.map(x => x.name), ['Back Extension']);
  assert.deepEqual(L.exBrowse([], base, { region: 'plecy', film: true }).rest.map(x => x.name), ['Pendlay Row', 'Bent Row', 'Back Extension']);
  assert.deepEqual(L.exBrowse([], base, { region: 'plecy', q: 'wioslowanie' }).rest.map(x => x.name), ['Pendlay Row', 'Bent Row']);   // aliasy, bez polskich znaków
  assert.deepEqual(L.exBrowse([], base, { region: 'xyz' }), { mine: [], rest: [], total: 0, parts: [] });
});

test('ownWeek, ownNextDay, exSearch: własny trening klienta', () => {
  const plan = [{ week: 1, day: 'T1', date: '2026-10-05' }, { week: 1, day: 'T2', date: '2026-10-07' }, { week: 2, day: 'T1', date: '2026-10-12' },
    { week: 2, day: 'W1', date: '2026-10-20', own: true }, { week: 2, day: 'W3', date: '2026-10-21', own: true }];
  assert.deepEqual(['2026-10-01', '2026-10-06', '2026-10-12', '2026-10-30'].map(d => L.ownWeek(plan, d)), [1, 1, 2, 2]);
  assert.equal(L.ownWeek([], '2026-10-01'), 1);
  assert.deepEqual([L.ownNextDay(plan, 2), L.ownNextDay(plan, 1)], ['W4', 'W1']);
  const base = [['Hammer Curl', 1], ['EZ-Curl', 1], ['Barbell Curl', 0], ['Back Squat', 1], ['Łańcuch – wiosłowanie', 0]];
  assert.deepEqual(L.exSearch(['Uginanie młotkowe', 'Hammer Curl'], base, 'curl').map(r => [r.name, r.film, r.mine]),
    [['Hammer Curl', true, true], ['EZ-Curl', true, false], ['Barbell Curl', false, false]]);       // najpierw ćwiczenia z planu
  assert.deepEqual(L.exSearch(['Uginanie młotkowe'], base, '').map(r => r.name), ['Uginanie młotkowe']);   // pusto = tylko swoje
  assert.deepEqual(L.exSearch([], base, 'lancuch').map(r => r.name), ['Łańcuch – wiosłowanie']);           // bez polskich znaków
  assert.deepEqual(L.exSearch([], base, 'curl hammer').map(r => r.name), ['Hammer Curl']);
  const bp = [['Hammer Curl', 'https://example.test/hc', 'biceps; przedramiona'], ['Pull-up', '', 'plecy; biceps'], ['Back Squat', '', 'czworogłowe']];
  assert.deepEqual(L.exParts(bp), ['biceps', 'czworogłowe', 'plecy', 'przedramiona']);
  assert.deepEqual(L.exSearch(['Back Squat', 'Pull-up'], bp, '', 12, 'biceps').map(r => r.name), ['Pull-up', 'Hammer Curl']);   // partia bez zapytania: swoje, potem baza
  assert.deepEqual(L.exSearch([], bp, 'curl', 12, 'plecy').map(r => r.name), []);
  assert.deepEqual(L.exSearch([], bp, 'squat', 12, 'Czworogłowe').map(r => r.name), ['Back Squat']);
  assert.deepEqual(['30 s', '45sek', '30 sek.', '2 min', '10', '8/str', '10 m', '20 m/str', '6-8', '5 serii', '10 mm', ''].map(L.timeUnit), ['s', 's', 's', 'min', '', '', 'm', 'm', '', '', '', '']);
  assert.deepEqual(['30 s', '2 min', '20 m', '8'].map(L.repsLabel), ['sek.', 'min', 'metry', 'powt.']);
  assert.equal(L.stwGoal('20 m'), null, 'dystans bez stopera');
  assert.equal(L.unitStats([{ sets: 1, reps: '30 s' }, { sets: 1, reps: '5' }], () => ({ 1: { wykonane: 'TAK', kg: 20, powt: 30 } })).ton, 600);   // czas nie liczy się do tonażu
  assert.equal(L.exSearch([], base.concat(Array.from({ length: 30 }, (_, i) => ['Curl ' + i, 0])), 'curl').length, 12);
  assert.deepEqual([...L.lightWeeks([{ week: 1, sets: 3, reps: '5', kg: 100 }, { week: 2, sets: 3, reps: '5', kg: 100 }, { week: 2, sets: 9, reps: '10', kg: 50, own: true }])], []);
});

// --- 29.11: stoper serii na czas ---
test('stoper: cel z planu, stan w czasie, sygnały, wynik ze stron', () => {
  assert.deepEqual(L.stwGoal('45 s'), { sec: 45, sides: false });
  assert.deepEqual(L.stwGoal('30 s/str'), { sec: 30, sides: true });
  assert.deepEqual(L.stwGoal('20 sek'), { sec: 20, sides: false });
  assert.equal(L.stwGoal('2 min'), null);                        // minuty: bez stopera (Log trzyma minuty)
  assert.equal(L.stwGoal('8'), null);
  assert.equal(L.stwGoal(''), null);
  const T = 1e6;
  assert.equal(L.stwAt(null, 45, T).phase, 'idle');
  const prep = { prep: T + 5000, t0: 0, acc: 0, run: true };
  assert.equal(L.stwAt(prep, 45, T + 1000).phase, 'prep');
  assert.equal(Math.round(L.stwAt(prep, 45, T + 1000).prep), 4);
  const r = L.stwAt(prep, 45, T + 5000 + 30000);                  // bieg liczy się od końca przygotowania
  assert.equal(r.phase, 'run'); assert.equal(Math.round(r.sec), 30); assert.equal(Math.round(r.left), 15); assert.equal(r.over, 0);
  const o = L.stwAt({ prep: 0, t0: T, acc: 40, run: true }, 45, T + 11000);   // po pauzie 40 s + 11 s
  assert.equal(Math.round(o.sec), 51); assert.equal(Math.round(o.over), 6); assert.equal(o.left, 0);
  const p = L.stwAt({ prep: 0, t0: 0, acc: 12.4, run: false }, 45, T + 99999);
  assert.equal(p.phase, 'pause'); assert.equal(p.sec, 12.4);
  assert.deepEqual(L.stwCues(45, 41.9, 42.1), ['tick']);
  assert.deepEqual(L.stwCues(45, 41, 46), ['tick', 'tick', 'tick', 'goal']);    // aplikacja wróciła z tła: wszystko naraz
  assert.deepEqual(L.stwCues(45, 45, 50), []);
  assert.deepEqual(L.stwCues(2, 0, 3), ['tick', 'goal']);        // krótki cel: bez sygnałów przed zerem
  assert.equal(L.stwResult([47.6]), 48);
  assert.equal(L.stwResult([33.2, 29.7]), 30);                   // strony: krótsza
  assert.equal(L.stwResult([]), 0);
});

// --- 17.10: EMOM, CMJ (rozrzut, klatkaż), pasek tygodnia, pominięcia, „Skróć trening” ---
test('isEmom: kolumna tryb albo nazwa „EMOM …”', () => {
  assert.equal(L.isEmom({ name: 'EMOM Power Snatch from blocks' }), true);
  assert.equal(L.isEmom({ name: 'Rwanie', mode: 'emom' }), true);
  assert.equal(L.isEmom({ name: 'Przysiad (bez EMOM)' }), false);
  assert.equal(L.SETS_MAX, 40);
});

test('cmjSpread: mediana, skok odstający > 8%, średnia bez wykluczonych', () => {
  const r = L.cmjSpread([41.7, 45.9, 41.1]);
  assert.equal(r.median, 41.7); assert.deepEqual(r.out, [1]); assert.equal(Math.round(r.avg * 10) / 10, 42.9);
  const x = L.cmjSpread([41.7, 45.9, 41.1], [false, true, false]);
  assert.equal(Math.round(x.avg * 10) / 10, 41.4); assert.equal(x.n, 2);
  assert.deepEqual(L.cmjSpread([40, 41, 42]).out, []);
  assert.deepEqual(L.cmjSpread([40, '', 50]).out, []);                           // przy 2 skokach bez oceny rozrzutu
  assert.ok(isNaN(L.cmjSpread(['', '', '']).avg));
});

test('mp4Fps: klatkaż ścieżki wideo (mdhd + stts) i com.android.capture.fps', () => {
  const u32 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], s4 = t => [...t].map(c => c.charCodeAt(0));
  const box = (t, ...p) => { const b = [].concat(...p); return u32(b.length + 8).concat(s4(t), b); };
  const f32 = v => { const b = Buffer.alloc(4); b.writeFloatBE(v); return [...b]; };
  const vide = (scale, delta, count) => box('trak', box('mdia',
    box('mdhd', [0, 0, 0, 0], u32(0), u32(0), u32(scale), u32(count * delta), [0, 0, 0, 0]),
    box('hdlr', [0, 0, 0, 0], u32(0), s4('vide'), u32(0), u32(0), u32(0), [0]),
    box('minf', box('stbl', box('stts', [0, 0, 0, 0], u32(1), u32(count), u32(delta))))));
  const soun = box('trak', box('mdia', box('hdlr', [0, 0, 0, 0], u32(0), s4('soun'), u32(0), u32(0), u32(0), [0])));
  const meta = box('meta', box('hdlr', [0, 0, 0, 0], u32(0), s4('mdta'), u32(0), u32(0), u32(0), [0]),
    box('keys', [0, 0, 0, 0], u32(1), u32(8 + 23), s4('mdta'), s4('com.android.capture.fps')),
    box('ilst', u32(28), u32(1), box('data', u32(23), u32(0), f32(240))));          // pozycja ilst: typ = numer klucza (1)
  const file = new Uint8Array(box('ftyp', s4('isom'), u32(0)).concat(box('moov', soun, vide(90000, 3000, 120), meta)));
  assert.deepEqual(L.mp4Fps(file), { fps: 30, capture: 240 });                  // eksport slow-mo: plik 30 kl./s, nagranie 240
  assert.deepEqual(L.mp4Fps(new Uint8Array(box('moov', vide(24000, 100, 50)))), { fps: 240, capture: NaN });
  assert.equal(L.slowNameLowFps('DJI_slowmotion_0042.mp4', 30), true);
  assert.equal(L.slowNameLowFps('skok.mp4', 30), false);
  assert.equal(L.slowNameLowFps('slow.mp4', 240), false);
  // plik 30 kl./s z nagrania 240: 2 s pliku = 0,25 s lotu → h = g·t²/8
  const t = L.cmjFlight(1, 3, 30, 240); assert.equal(t, 0.25);
  assert.equal(Math.round(L.cmjHeight(t) * 10) / 10, 7.7);
  assert.equal(L.cmjFlight(1, 1.5, NaN, 240), 0.5);                              // bez kl./s pliku: czas pliku
});

test('weekDays i pickUnit: pasek Pn–Nd ze stanami, domyślna jednostka', () => {
  const list = [{ week: 1, day: 'S1', date: '2026-10-19', done: true }, { week: 1, day: 'T1', date: '2026-10-20', done: false },
    { week: 1, day: 'S2', date: '2026-10-21', done: false }, { week: 1, day: 'T2', date: '2026-10-23', done: false }, { week: 1, day: 'W1', date: '2026-10-23', done: false }];
  assert.equal(L.mondayOf('2026-10-25'), '2026-10-19'); assert.equal(L.mondayOf('2026-10-19'), '2026-10-19');
  const d = L.weekDays(list, '2026-10-19', '2026-10-21');
  assert.deepEqual(d.map(x => x.items.map(i => i.day + ':' + i.st).join(',')), ['S1:done', 'T1:late', 'S2:today', '', 'T2:plan,W1:plan', '', '']);
  assert.equal(d[6].date, '2026-10-25');
  // taśma dni: pełne tygodnie z jednostkami, dziś ± 2 tyg. i oglądany tydzień; bez historii starszej niż pół roku
  assert.deepEqual(L.stripWeeks(list.map(u => u.date), '2026-10-21'), ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26', '2026-11-02']);
  assert.deepEqual(L.stripWeeks(['2026-12-20'], '2026-10-21', '2026-09-21').slice(0, 1).concat(L.stripWeeks(['2026-12-20'], '2026-10-21').slice(-1)), ['2026-09-21', '2026-12-14']);
  assert.equal(L.stripWeeks(['2025-01-06'], '2026-10-21')[0], '2026-10-05');
  assert.equal(L.pickUnit(list, '2026-10-21').day, 'S2');
  assert.equal(L.pickUnit(list, '2026-10-22').day, 'T2');                         // najbliższa następna
  assert.equal(L.pickUnit(list.slice(0, 1), '2026-10-30').day, 'S1');             // nic dalej: ostatnia
  // keepUnit: ostatnio otwarta jednostka po ponownym otwarciu aplikacji
  const at = Date.parse('2026-10-21T22:00:00');
  assert.equal(L.keepUnit({ w: 1, d: 'T1', t: '2026-10-21', at }, list, '2026-10-21', at + 60e3).day, 'T1');   // ten sam dzień
  assert.equal(L.keepUnit({ w: 1, d: 'T1', t: '2026-10-21', at }, list, '2026-10-22', at + 3 * 3600e3).day, 'T1');   // po północy, < 6 h
  assert.equal(L.keepUnit({ w: 1, d: 'T1', t: '2026-10-21', at }, list, '2026-10-22', at + 7 * 3600e3), null);   // następny dzień: dzisiejsza
  assert.equal(L.keepUnit({ w: 1, d: 'X9', t: '2026-10-21', at }, list, '2026-10-21', at), null);   // jednostki już nie ma
  assert.equal(L.keepUnit(null, list, '2026-10-21', at), null);
});

test('freeQueue: jednostki bez daty po jednej (rotacja A/B), pickUnit i homeInfo', () => {
  const T = L.addDays(new Date().toISOString().slice(0, 10), 0), u = (week, day, o) => Object.assign({ week, day, title: day, date: '', done: false }, o);
  const A = u(1, 'A'), B = u(1, 'B'), A2 = u(2, 'A');
  assert.deepEqual(L.freeQueue([A2, B, A]).map(x => x.week + x.day), ['1A', '1B', '2A']);           // tydzień, potem kod
  assert.deepEqual(L.freeQueue([A, B, u(1, 'W1', { own: true }), u(1, 'P1', { led: true }), u(1, 'C', { skip: 'x' }), u(1, 'D', { win: L.mondayOf(T) }), u(1, 'E', { date: T })]).map(x => x.day), ['A', 'B']);
  assert.equal(L.pickUnit([B, A], T).day, 'A');                                                     // klient dostaje A
  assert.equal(L.homeInfo([A, B], T), null);                                                        // A do zrobienia dziś (bez czerwonego: nie ma daty)
  const Ad = u(1, 'A', { done: true, date: T });
  assert.equal(L.pickUnit([Ad, B], T).day, 'B');                                                    // po A przychodzi B
  assert.deepEqual(L.homeInfo([Ad, B], T), { done: Ad, next: B });                                  // ale nie na ten sam dzień: „Następny · dowolny termin”
  const late = u(1, 'X', { date: L.addDays(T, -3) }), fut = u(1, 'Y', { date: L.addDays(T, 2) }), today = u(1, 'Z', { date: T });
  assert.equal(L.pickUnit([A, today], T).day, 'Z');                                                 // jednostka z datą na dziś ma pierwszeństwo
  assert.equal(L.pickUnit([A, fut], T).day, 'A');                                                   // bez daty przed przyszłą z datą
  assert.equal(L.weekDays([A, late], L.mondayOf(T), T).flatMap(d => d.items).map(i => i.day).join(), late.date >= L.mondayOf(T) ? 'X' : '');   // bez daty nie ma w pasku dni (ani „zaległa”)
});

test('dayGrid: dni od–do przez granicę roku, stany dni', () => {
  const u = (day, date, x) => Object.assign({ week: 1, day, title: day, date, done: false }, x);
  const D = L.dayGrid('2026-12-28', '2027-01-03', { today: '2026-12-30', sessions: [], units: [u('T1', '2026-12-28', { done: true }), u('T2', '2026-12-29'), u('T3', '2027-01-02'), u('T4', '2027-01-03', { skip: 'urlop' }), u('W1', '2027-01-01', { own: true }), u('T9', '2027-02-01')] });
  assert.deepEqual(Object.values(D).map(x => x.date.slice(5) + x.st), ['12-28done', '12-29miss', '12-30', '12-31', '01-01', '01-02plan', '01-03skip']);
});

test('homeInfo: ekran „Dziś” tylko, gdy na dziś nie ma nic do zrobienia', () => {
  const T = '2026-11-30', u = (day, date, o) => Object.assign({ week: 8, day, title: day, date, done: false }, o);
  const list = [u('T1', T, { done: true }), u('T2', '2026-12-02'), u('T3', '2026-12-04')];
  assert.deepEqual(L.homeInfo(list, T), { done: list[0], next: list[1] });                         // po zapisie: zrobiona + następna
  assert.equal(L.homeInfo([u('T1', T), list[1]], T), null);                                       // dziś do zrobienia: zwykły trening
  assert.equal(L.homeInfo([list[0], u('W1', T, { own: true })], T), null);                         // własny trening na dziś też
  assert.deepEqual(L.homeInfo(list.slice(1), T), { done: null, next: list[1] });                   // dzień wolny
  assert.deepEqual(L.homeInfo([list[0]], T), { done: list[0], next: null });                       // koniec planu
{ const z = u('T1', '2026-11-28', { done: true }), l1 = u('T2', '2026-11-26'), old = u('T3', '2026-10-01');       // koniec planu (30.12): ostatni zrobiony i zaległe z 14 dni
    assert.deepEqual(L.homeInfo([z], T), { done: null, next: null, last: z, late: [] });
    assert.deepEqual(L.homeInfo([z, l1, old], T), { done: null, next: null, last: z, late: [l1] }); }
  assert.equal(L.homeInfo([], T), null);
  // trening z trenerem, pominięte i własne nie są „następnym”; zaległa sprzed dziś nie blokuje ekranu
  const ex = [u('P1', '2026-12-01', { led: true }), u('T2', '2026-12-01', { skip: 'regeneracja' }), u('W2', '2026-12-01', { own: true }), u('T0', '2026-11-27'), u('T3', '2026-12-03')];
  assert.equal(L.homeInfo(ex, T).next.day, 'T3');
  assert.equal(L.homeInfo([u('P1', T, { led: true }), list[1]], T).next.day, 'T2');                // P1 dziś (trener zapisze) nie blokuje
  // okno tygodnia: niezrobiona w oknie bieżącego tygodnia = do zrobienia; w przyszłym tygodniu = następna
  assert.equal(L.homeInfo([list[0], u('T2', '', { win: '2026-11-30' })], T), null);
  assert.equal(L.homeInfo([list[0], u('T4', '', { week: 9, win: '2026-12-07' })], T).next.day, 'T4');
});

test('skipText / parseSkip i cutPlan: kolejność cięcia, serie_min, domyślnie B od końca', () => {
  const k = { to: 2, from: 4, why: 'brak czasu' };
  assert.equal(L.skipText(k), 'skrócone do 2 z 4 serii · brak czasu');
  assert.deepEqual(L.parseSkip(L.skipText(k)), k);
  assert.deepEqual(L.parseSkip('ból: kolano'), { to: 0, from: 0, why: 'ból: kolano' });
  const E = (order, prio, sets, x) => Object.assign({ order, name: 'E' + order, prio, sets, done: 0 }, x || {});
  // A 4 s × (45+120) = 11 min, B 3 × 135 s, K 2 × 105 s
  const unit = [E(1, 'A', 4), E(2, 'B', 3), E(3, 'B', 3), E(4, 'K', 2)];
  const def = L.cutPlan(unit, 22);                                              // razem 28 min
  assert.deepEqual(def.cuts.map(c => c.order + '→' + c.to), ['3→0']);              // B od końca, K i A nietknięte
  assert.equal(def.fits, true);
  assert.deepEqual(L.cutPlan(unit, 5).cuts.map(c => c.order + '→' + c.to), ['3→0', '2→0']);
  assert.equal(L.cutPlan(unit, 5).fits, false);
  // z planu: ciecie 1 = K (najpierw do serie_min 1, potem całe), potem A do 2 serii, potem do zrobionych
  const plan = [E(1, 'A', 4, { cut: 2, setsMin: 2, done: 1 }), E(2, 'B', 3), E(4, 'K', 2, { cut: 1, setsMin: 1 })];
  assert.deepEqual(L.cutPlan(plan, 17).cuts.map(c => c.order + '→' + c.to), ['4→1']);
  assert.deepEqual(L.cutPlan(plan, 14).cuts.map(c => c.order + '→' + c.to), ['4→0', '1→2']);
  assert.deepEqual(L.cutPlan(plan, 3).cuts.map(c => c.order + '→' + c.to), ['4→0', '1→1']);   // B bez „ciecie” zostaje
  assert.deepEqual(L.cutPlan(plan, 999).cuts, []);
});

test('keyPick: urządzenie trenera z „Mój trening” wraca do swojego planu, link klienta = widok bez nadpisania', () => {
  // klient (bez tr_dev): jak dotąd, link zapisuje klucz, bez linku klucz z pamięci
  assert.deepEqual(L.keyPick('kA', 'kB', '', false), { key: 'kA', store: true, view: false });
  assert.deepEqual(L.keyPick('', 'kB', '', false), { key: 'kB', store: false, view: false });
  // tr_own bez tr_dev (np. skopiowana pamięć) nic nie zmienia
  assert.deepEqual(L.keyPick('', 'kB', 'kT', false), { key: 'kB', store: false, view: false });
  // trener bez wybranego planu: jak dotąd
  assert.deepEqual(L.keyPick('kM', 'kT', '', true), { key: 'kM', store: true, view: false });
  // trener z planem: link Mikołaja = widok, pamięć nietknięta; bez linku i z własnym linkiem = własny plan
  assert.deepEqual(L.keyPick('kM', 'kM', 'kT', true), { key: 'kM', store: false, view: true });
  assert.deepEqual(L.keyPick('', 'kM', 'kT', true), { key: 'kT', store: true, view: false });
  assert.deepEqual(L.keyPick('kT', 'kM', 'kT', true), { key: 'kT', store: true, view: false });
});
test('urlNoKey: adres bez klucza klienta, reszta parametrów zostaje', () => {
  assert.equal(L.urlNoKey('/trening/', '?k=k0123456789a', ''), '/trening/');
  assert.equal(L.urlNoKey('/trening/', '?a=1&k=kabc&b=2', '#plan'), '/trening/?a=1&b=2#plan');
  assert.equal(L.urlNoKey('/trening/index.html', '?kk=1&k=', ''), '/trening/index.html?kk=1');
  assert.equal(L.urlNoKey('/trening/', '', ''), '/trening/');
});

test('keyFrom: klucz z linku albo samego kodu', () => {
  assert.equal(L.keyFrom('https://x.github.io/trening/?k=k0123456789a'), 'k0123456789a');
  assert.equal(L.keyFrom('  https://x/exec?a=1&k=kabc&b=2 '), 'kabc');
  assert.equal(L.keyFrom('k0123456789a'), 'k0123456789a');
  assert.equal(L.keyFrom('Twój kod: kABCDEF01234.'), 'kABCDEF01234');
  assert.equal(L.keyFrom('Link: https://x/trening/?k=k0123456789a.'), 'k0123456789a');        // wklejone ze zdania
  assert.equal(L.keyFrom('**https://x/trening/?k=k0123456789a**'), 'k0123456789a');
  assert.equal(L.keyFrom('(https://x/trening/?k=k0123456789a)”'), 'k0123456789a');
  assert.equal(L.keyFrom('https://x/trening/?k=k0123456789a%E2%80%9D'), 'k0123456789a');
  assert.equal(L.keyFrom('k0123'), '');
  // pole <input> usuwa końce linii: link z wiadomości „…?k=k0123456789a⏎Ten sam link tam wklej” wkleja się sklejony (4.12)
  assert.equal(L.keyFrom('https://x/trening/?k=k0123456789aTen sam link tam wklej'), 'k0123456789a');
  assert.equal(L.keyFrom('https://x/trening/?k=k0123456789a\nTen sam link'), 'k0123456789a');
  assert.equal(L.keyFrom('\u200e[10:24, 4.12.2026] Trener: https://x/trening/?k=k0123456789a'), 'k0123456789a');
  assert.equal(L.keyFrom('https://x/trening/'), '');
  assert.equal(L.keyFrom(''), '');
});

test('kompleks w nawiasie: cxTxt, repsDefault, cxOf, setReps, cxNames, cxWarm; historia i rekord niosą układ', () => {
  assert.deepEqual(['1+1', '(1+1+1)x3', '6-8', '5'].map(L.repsDefault), [2, 9, 6, 5]);
  assert.deepEqual(['1+1', '(1+1+1)x3', '6-8', '30 s', 8, ''].map(L.repsTxt), ['(1+1)', '(1+1+1)×3', '6-8', '30 s', '8', '']);
  assert.deepEqual([L.cxOf({ powt: 10, uklad: '(5+5)' }), L.cxOf({ powt: 8, uklad: '(5+5)' }), L.cxOf({ powt: 10 }), L.cxOf(null)], ['(5+5)', '', '', '']);
  assert.deepEqual(L.cxNames('Clean + Power Jerk', 2), ['Clean', 'Power Jerk']);
  assert.deepEqual(L.cxNames('Zarzut i podrzut', 2), ['Ćwiczenie 1', 'Ćwiczenie 2']);
  assert.deepEqual([5, 3, 2, 1].map(n => L.cxTxt(L.cxWarm('1+1', n))), ['(3+3)', '(2+2)', '(1+1)', '(1+1)']);
  assert.equal(L.cxWarm('5', 5), null);
  assert.ok(L.complexRepsOk('A + B + C', '(1+1+1)x3')); assert.ok(!L.complexRepsOk('A + B', '(1+1+1)x3'));
  assert.equal(L.ownJoin({ name: 'A + B', sets: 3, reps: '(1+2)x3', kg: '' }, { name: 'C', sets: 3, reps: '5', kg: '' }).reps, '(1+2+1)×3');
  assert.deepEqual(L.ownSplit({ name: 'A + B', sets: 3, reps: '(1+2)x3', kg: '' }).map(x => x.reps), ['3', '6']);
  const lg = (seria, kg, powt, uklad) => ({ tydzien: 1, jednostka: 'T1', data: '2026-12-01', nr_cw: 1, cwiczenie: 'A + B', seria, kg, powt, uklad, rpe: 8, wykonane: 'TAK', typ: '' });
  const h = L.exHistory([lg(1, 60, 2, '(1+1)'), lg(2, 60, 10)], 'A + B', 2, 'T1', 3, {})[0];
  assert.deepEqual([h.runs[0].reps, h.top.reps, h.top.rt], [['(1+1)', '10'], 10, undefined]);
});

test('ownJoin, ownSplit, complexRepsOk: kompleks we własnym treningu', () => {
  const a = { name: 'Hang Clean', sets: 4, reps: '10', kg: '50' }, b = { name: 'Push Press', sets: 3, reps: '8', kg: '' };
  const k = L.ownJoin(a, b);
  assert.deepEqual(k, { name: 'Hang Clean + Push Press', sets: 4, reps: '1+1', kg: '50', t: false });     // serie i kg z pierwszego, części po 1 powt.
  assert.deepEqual(L.ownJoin(Object.assign({}, k, { reps: '1 + 2' }), { name: 'Jerk', sets: 1, reps: '5', kg: '40' }),
    { name: 'Hang Clean + Push Press + Jerk', sets: 4, reps: '1+2+1', kg: '50', t: false });              // kompleks zachowuje swoje powtórzenia
  assert.equal(L.ownJoin({ name: 'A', sets: 2, reps: '5', kg: '' }, { name: 'B', sets: 2, reps: '5', kg: '20' }).kg, '20');
  assert.deepEqual(L.ownSplit(Object.assign({}, k, { reps: '1+2' })).map(e => [e.name, e.sets, e.reps, e.kg]), [['Hang Clean', 4, '1', '50'], ['Push Press', 4, '2', '50']]);
  assert.deepEqual(L.ownSplit(Object.assign({}, k, { reps: '6-8' })).map(e => e.reps), ['1', '1']);
  assert.equal(L.ownSplit(a), null);
  assert.deepEqual(['Hang Clean + Jerk', 'A+B', 'Przysiad', '+ nowe', ''].map(L.isComplex), [true, false, false, false, false]);
  assert.deepEqual([['A + B', '1+2'], ['A + B', '1 + 2'], ['A + B', '3'], ['A + B', '1+1+1'], ['A + B + C', '1+1+1'], ['A + B', '6-8'], ['A + B', '']].map(x => L.complexRepsOk(x[0], x[1])),
    [true, true, false, false, true, false, false]);
});

test('zegar obwodu: circuitOpt, circuitStep, circuitBreak (stała przerwa albo runda co n min)', () => {
  assert.deepEqual(L.circuitOpt(null), { mode: 'rest', rest: 90, every: 180 });
  assert.deepEqual(L.circuitOpt({ mode: 'x', rest: 5, every: '120' }), { mode: 'rest', rest: 90, every: 120 });   // śmieci z pamięci telefonu = domyślne
  assert.equal(L.circuitStep({ mode: 'rest' }, 1).rest, 105); assert.equal(L.circuitStep({ mode: 'rest', rest: 15 }, -1).rest, 15);
  assert.equal(L.circuitStep({ mode: 'every' }, -1).every, 150); assert.equal(L.circuitStep({ mode: 'every', every: 600 }, 1).every, 600);
  const e = { mode: 'every', every: 180 }, t = 1e6;
  assert.equal(L.circuitBreak({ mode: 'rest' }, t, t + 80000), 90);              // stała: bez względu na długość rundy
  assert.equal(L.circuitBreak(e, t, t + 80000), 100);                            // runda 1:20 → odpoczynek 1:40
  assert.equal(L.circuitBreak(e, t, t + 200000), 0);                             // runda dłuższa niż 3:00 → następna od razu
  assert.equal(L.circuitBreak(e, 0, t), 90);                                     // nieznany początek rundy → zwykła przerwa
});

test('circuitGroups, circuitState, circuitLetter, circuitTidy: obwód / superseria', () => {
  const E = (order, circuit, mode) => ({ order, circuit, mode });
  assert.deepEqual(L.circuitGroups([E(1), E(2, 'A'), E(3, 'A'), E(4, 'A'), E(5), E(6, 'B'), E(7, 'B')]), [{ id: 'A', orders: [2, 3, 4] }, { id: 'B', orders: [6, 7] }]);
  assert.deepEqual(L.circuitGroups([E(1, 'A'), E(2), E(3, 'A')]), []);            // nie po sobie = zwykłe ćwiczenia
  assert.deepEqual(L.circuitGroups([E(1, 'A'), E(2, 'A', 'EMOM'), E(3, 'A')]), []);   // EMOM przerywa obwód
  assert.deepEqual(L.circuitGroups([E(1, 'A'), E(2, 'A'), E(3), E(4, 'A'), E(5, 'A')]).map(g => g.orders), [[1, 2], [4, 5]]);
  const S = (...d) => L.circuitState(d.map((x, i) => ({ order: i + 1, sets: x[1], done: x[0] })));
  assert.equal(S([2, 2], [1, 2], [1, 2]).fresh, false);                          // ostatnia runda po A1: jeszcze bez przerwy (27.12)
  assert.equal(S([2, 2], [2, 4]).fresh, true);                                   // krótsze ćwiczenie skończone, runda zamknięta
  assert.deepEqual(S([0, 3], [0, 3], [0, 3]), { round: 1, rounds: 3, next: 1, after: 2, fresh: true, done: false });
  assert.deepEqual(S([1, 3], [0, 3], [0, 3]), { round: 1, rounds: 3, next: 2, after: 3, fresh: false, done: false });
  assert.deepEqual(S([1, 3], [1, 3], [0, 3]), { round: 1, rounds: 3, next: 3, after: null, fresh: false, done: false });
  assert.deepEqual(S([1, 3], [1, 3], [1, 3]), { round: 2, rounds: 3, next: 1, after: 2, fresh: true, done: false });   // runda zamknięta → przerwa
  assert.deepEqual(S([0, 3], [1, 3], [0, 3]), { round: 1, rounds: 3, next: 1, after: 3, fresh: false, done: false });  // zrobione nie po kolei
  assert.deepEqual(S([2, 2], [2, 3], [2, 3]), { round: 3, rounds: 3, next: 2, after: 3, fresh: true, done: false });   // ćwiczenie z mniejszą liczbą serii odpada
  assert.deepEqual(S([1, 3], [0, 0], [1, 3]), { round: 2, rounds: 3, next: 1, after: 3, fresh: true, done: false });   // pominięte ćwiczenie (0 serii)
  assert.deepEqual(S([3, 3], [3, 3]), { round: 3, rounds: 3, next: null, after: null, fresh: true, done: true });
  assert.equal(L.circuitLetter([]), 'A'); assert.equal(L.circuitLetter([{ c: 'A' }, { c: 'A' }, { c: '' }, { c: 'C' }]), 'B');
  const T = (c, sets, old) => ({ c, sets, old });
  assert.deepEqual(L.circuitTidy([T('A', 3), T('A', 5), T('', 2), T('B', 4), T('', 1), T('C', 2, true), T('C', 2, true)]).map(e => e.c + e.sets), ['A3', 'A3', '2', '4', '1', 'C2', 'C2']);
  assert.equal(L.CIRCUIT_REST, 90);
});

test('orderBlocks, orderMove: kolejność ćwiczeń, obwód jako jeden blok, zapisane stoją', () => {
  const P = s => s.split(' ').map(t => ({ n: t[0], c: /[a-z]/.test(t[0]) ? t[0].toUpperCase() : '', lock: t[1] === '!' }));
  const N = l => l ? l.map(e => e.n + (e.lock ? '!' : '')).join(' ') : null;
  const L1 = P('1 a a a 2 b b 3');                                          // a, b = obwody A i B
  assert.deepEqual(L.orderBlocks(L1), [[0], [1, 2, 3], [4], [5, 6], [7]]);
  assert.equal(N(L.orderMove(L1, 4, -1)), '1 2 a a a b b 3');                // pojedyncze przeskakuje cały obwód
  assert.equal(N(L.orderMove(L1, 4, 1)), '1 a a a b b 2 3');
  assert.equal(N(L.orderMove(L1, 0, -1)), null);                             // na górze
  assert.equal(N(L.orderMove(L1, 7, 1)), null);                              // na dole
  const A = [{ n: 'x', c: 'A' }, { n: 'y', c: 'A' }, { n: 'z', c: '' }];
  assert.deepEqual(L.orderMove(A, 1, -1).map(e => e.n), ['y', 'x', 'z']);   // w obwodzie: zamiana z sąsiadem z obwodu
  assert.equal(L.orderMove(A, 0, -1), null);                                 // brzeg obwodu: nie wychodzi
  assert.equal(L.orderMove(A, 1, 1), null);
  assert.deepEqual(L.orderMove(A, 0, 1, true).map(e => e.n), ['z', 'x', 'y']);   // cały obwód niżej
  assert.equal(N(L.orderMove(L1, 5, -1, true)), '1 a a a b b 2 3');          // cały obwód B wyżej (nad 2)
  const L2 = P('1! 2 3! 4 5');                                               // ! = zapisane serie
  assert.equal(L.orderMove(L2, 1, -1), null);                                // zapisanego nie przeskakuje
  assert.equal(L.orderMove(L2, 2, 1), null);                                 // zapisane nie rusza
  assert.equal(N(L.orderMove(L2, 4, -1)), '1! 2 3! 5 4');
  const L3 = [{ n: 'x', c: 'A', lock: true }, { n: 'y', c: 'A' }, { n: 'w', c: 'A' }, { n: 'z', c: '' }];
  assert.equal(L.orderMove(L3, 0, 1, true), null);                           // obwód z zapisanym stoi
  assert.equal(L.orderMove(L3, 1, -1), null);
  assert.deepEqual(L.orderMove(L3, 1, 1).map(e => e.n), ['x', 'w', 'y', 'z']);
  assert.equal(L.orderMove(L3, 3, -1), null);
  assert.equal(L.orderMove([], 0, 1), null);
});

test('unitSummary: okno „Trening zrobiony” – porównanie z poprzednią taką samą jednostką i rekordy', () => {
  const R = (week, day, order, name, reps, x) => Object.assign({ week, day, order, name, prio: 'A', sets: 3, reps, group: '' }, x || {});
  const plan = [R(1, 'T1', 1, 'Przysiad', '5'), R(1, 'T1', 2, 'Plank', '30 s', { prio: 'B' }), R(2, 'T1', 1, 'Przysiad', '5'), R(2, 'T1', 2, 'Plank', '30 s', { prio: 'B' }),
    R(2, 'T2', 1, 'Martwy ciąg', '3'), R(2, 'W1', 1, 'Przysiad', '5', { own: true })];
  const G = (week, nr, name, seria, kg, powt, x) => Object.assign({ tydzien: week, jednostka: 'T1', data: '2026-10-0' + (5 + week), nr_cw: nr, cwiczenie: name, seria, kg, powt, rpe: 8, wykonane: 'TAK', typ: '' }, x || {});
  const logs = [G(1, 1, 'Przysiad', 'R1', 60, 5), G(1, 1, 'Przysiad', 1, 100, 5), G(1, 1, 'Przysiad', 2, 100, 5), G(1, 1, 'Przysiad', 3, 100, 5), G(1, 2, 'Plank', 1, 10, 30),
    G(2, 1, 'Przysiad', 1, 140, 5)];                                               // wpis tej jednostki z serwera nie jest historią
  const sessions = [{ tydzien: 1, jednostka: 'T1', czas_min: 64 }];
  const S = (name, kg, reps, x) => Object.assign({ name, prio: 'A', group: '', kg, reps, rpe: 8, fail: false, timed: false }, x || {});
  const sets = [S('Przysiad', 105, 5), S('Przysiad', 105, 5), S('Przysiad', 130, 5, { fail: true }), S('Plank', 10, 30, { prio: 'B', timed: true })];
  const u = L.unitSummary({ week: 2, day: 'T1', plan, logs, sessions, dates: { '1|T1': '2026-10-07' }, stats: { done: 2, all: 6, ton: 1575 }, minutes: 58, sets });
  assert.deepEqual(u.prev, { week: 1, date: '2026-10-07', ton: 1500, min: 64 });      // bez rozgrzewki i planka na czas; dzień z Sesje.start
  assert.deepEqual([u.min, u.done, u.all, u.ton, u.dMin, u.dTon], [58, 2, 6, 1575, -6, 5]);
  assert.deepEqual(u.records, [{ name: 'Przysiad', v: 129.5, kg: 105, reps: 5, delta: 6.2, oly: false }]);   // 105 × (1 + 7/30) wobec 123,3; nieudana się nie liczy
  // pierwsza taka jednostka, inna jednostka i własny trening: bez porównania; pierwszy wynik ćwiczenia to nie rekord
  const first = L.unitSummary({ week: 1, day: 'T1', plan, logs, sessions, stats: { done: 3, all: 6, ton: 1500 }, minutes: '', sets: [S('Przysiad', 100, 5)] });
  assert.deepEqual([first.prev, first.dMin, first.dTon, first.min, first.records], [null, null, null, null, []]);
  assert.equal(L.unitSummary({ week: 2, day: 'T2', plan, logs, sessions, stats: {}, sets: [S('Martwy ciąg', 150, 3)] }).records.length, 0);
  assert.equal(L.unitSummary({ week: 2, day: 'W1', plan, logs: logs.concat([G(1, 1, 'Przysiad', 1, 90, 5, { jednostka: 'W1' })]), sessions, stats: { ton: 500 }, sets: [] }).prev, null);
  // boje: rekord = najcięższe zaliczone kg
  const oly = L.unitSummary({ week: 2, day: 'T1', plan, logs: [G(1, 1, 'Rwanie', 1, 70, 1)], sessions: [], stats: {}, sets: [S('Rwanie', 72, 1, { group: 'R', rpe: '' }), S('Rwanie', 75, 1, { group: 'R', fail: true })] });
  assert.deepEqual(oly.records, [{ name: 'Rwanie', v: 72, kg: 72, reps: 1, delta: 2, oly: true }]);
  assert.equal(oly.prev.min, null);
});

test('unitRecord: rekord w chwili zapisu – która seria i o ile, tylko ćwiczenia główne', () => {
  const R = (week, order, name, x) => Object.assign({ week, day: 'T1', order, name, prio: 'A', sets: 3, reps: '5', group: '' }, x || {});
  const plan = [R(1, 1, 'Przysiad'), R(2, 1, 'Przysiad'), R(1, 2, 'Rwanie', { group: 'R' }), R(2, 2, 'Rwanie', { group: 'R' })];
  const G = (week, nr, name, seria, kg, powt, x) => Object.assign({ tydzien: week, jednostka: 'T1', data: '2026-10-0' + (5 + week), nr_cw: nr, cwiczenie: name, seria, kg, powt, rpe: 8, wykonane: 'TAK', typ: '' }, x || {});
  const logs = [G(1, 1, 'Przysiad', 1, 100, 5), G(1, 2, 'Rwanie', 1, 70, 1), G(2, 1, 'Przysiad', 1, 200, 5)];   // wpis bieżącej jednostki to nie historia
  const S = (set, name, kg, reps, x) => Object.assign({ set: String(set), name, prio: 'A', group: '', kg, reps, rpe: 8, fail: false, timed: false }, x || {});
  const d = sets => ({ week: 2, day: 'T1', plan, logs, sets });
  // 100 × 5 @8 = 123,3; seria 2 (105 × 5 = 129,5) bije historię, seria 1 nie; remis = pierwsza z najlepszych
  assert.deepEqual(L.unitRecord(d([S(1, 'Przysiad', 100, 5), S(2, 'Przysiad', 105, 5), S(3, 'Przysiad', 105, 5)]), 'Przysiad'), { set: '2', v: 129.5, kg: 105, reps: 5, was: 123.3, oly: false });
  assert.equal(L.unitRecord(d([S(1, 'Przysiad', 100, 5)]), 'Przysiad'), null);                          // wyrównanie to nie rekord
  assert.equal(L.unitRecord(d([S(1, 'Przysiad', 140, 5, { fail: true })]), 'Przysiad'), null);          // nieudana
  assert.equal(L.unitRecord(d([S(1, 'Przysiad', 140, 5, { prio: 'B' })]), 'Przysiad'), null);           // tylko główne
  assert.equal(L.unitRecord(d([S(1, 'Przysiad', 140, 5, { timed: true })]), 'Przysiad'), null);         // na czas
  assert.deepEqual(L.unitRecord(d([S(1, 'Przysiad', 140, 5, { rpe: '' })]), 'Przysiad'), { set: '1', v: 163.3, kg: 140, reps: 5, was: 123.3, oly: false });   // bez RPE = jak RPE 10
  assert.equal(L.unitRecord(d([S(1, 'Przysiad', 105, 5, { rpe: '' })]), 'Przysiad'), null);             // 105 × 5 bez RPE = 122,5 < 123,3
  assert.deepEqual(L.unitRecord(d([S(1, 'Wiosłowanie', 60, 8)]), 'Wiosłowanie'), { set: '1', v: 80, kg: 60, reps: 8, was: 0, oly: false, first: true });   // 60 × (1 + 10/30); pierwszy raz = „★ Pierwszy wynik”
  // boje: najcięższe zaliczone kg, RPE niepotrzebne
  assert.deepEqual(L.unitRecord(d([S(1, 'Rwanie', 72, 1, { group: 'R', rpe: '' }), S(2, 'Rwanie', 75, 1, { group: 'R', fail: true })]), 'Rwanie'), { set: '1', v: 72, kg: 72, reps: 1, was: 70, oly: true });
});

test('setNames: „Ostatnio”, historia, siła, rekordy i kg do szablonu łączą nazwy z mapy serwera', () => {
  const g = (tydzien, cwiczenie, kg) => ({ tydzien, jednostka: 'T1', nr_cw: 1, cwiczenie, seria: 1, kg, powt: 1, rpe: 8, wykonane: 'TAK', data: '2026-10-0' + tydzien, zapisano: '2026-10-0' + tydzien + 'T10:00:00Z' });
  const logs = [g(1, 'Rwanie', 100), g(2, 'EMOM Snatch', 90), g(3, 'Snatch', 95)], plan = [1, 2, 3].map(week => ({ week, day: 'T1', order: 1, name: logs[week - 1].cwiczenie, prio: 'A', reps: '1', group: 'R' }));
  const all = () => [L.records(L.doneSets(logs, plan)).map(r => [r.name, r.best, r.n]), L.exHistory(logs, 'Snatch', 9, 'T1').length, (L.lastTop(logs.slice(0, 2), 'Snatch', 9, 'T1') || {}).kg, L.histKg(logs.slice(0, 2), 'Snatch')];
  try {
    assert.deepEqual(all(), [[['EMOM Snatch', 90, 1], ['Rwanie', 100, 1], ['Snatch', 95, 1]], 1, undefined, '']);
    L.setNames({ rwanie: 'Snatch', 'emom snatch': 'Snatch', snatch: 'Snatch' });
    assert.deepEqual(all(), [[['Snatch', 100, 3]], 3, 90, 90]);
    const now = { week: 9, day: 'T1', plan, logs, sets: [{ set: '1', name: 'Snatch', prio: 'A', group: 'R', kg: 98, reps: 1, rpe: 8 }] };
    assert.equal(L.unitRecord(now, 'Snatch'), null, '98 kg to nie rekord, bo było „Rwanie” 100 kg');
  } finally { L.setNames(null); }
});

test('exHistory: ostatnie jednostki z ćwiczeniem do okna „Historia”', () => {
  const G = (week, seria, kg, powt, x) => Object.assign({ tydzien: week, jednostka: 'T1', data: '2026-10-0' + week, zapisano: '2026-10-0' + week + 'T17:00:00Z', cwiczenie: 'Przysiad', seria, kg, powt, rpe: 8, wykonane: 'TAK', typ: '' }, x || {});
  const logs = [G(1, 'R1', 60, 5), G(1, 2, 100, 5), G(1, 1, 100, 5), G(1, 3, 105, 3, { rpe: 9 }), G(1, 4, 110, 1, { typ: 'FAIL' }), G(1, 'D1', 80, 8, { typ: 'DROP' }),
    G(2, 1, '102,5', 5), G(2, 2, '102,5', 4, { cwiczenie: ' przysiad ' }), G(2, 3, 100, 5, { wykonane: '' }),
    G(3, 1, 105, 5), G(2, 1, 60, 10, { cwiczenie: 'Wiosło' })];
  const h = L.exHistory(logs, 'Przysiad', 3, 'T1', 5, { '1|T1': '2026-10-02' });
  assert.deepEqual(h.map(u => [u.week, u.date]), [[2, '2026-10-02'], [1, '2026-10-02']]);   // od najnowszej; tydz. 1 z faktycznym dniem (dates), tydz. 2 z Logu
  // tydz. 2: dwie serie z tym samym ciężarem razem, niezapisana pominięta, nazwa bez wielkości liter
  assert.deepEqual(h[0].runs, [{ kg: 102.5, reps: ['5', '4'] }]);
  assert.deepEqual(h[0].top, { kg: 102.5, reps: 5, rpe: 8, ocena: '' });
  // tydz. 1: kolejność serii 1, 2, 3, 4, D1; bez rozgrzewki; nieudana jako ✕ i nie jest „najlepszą”
  assert.deepEqual(h[1].runs, [{ kg: 100, reps: ['5', '5'] }, { kg: 105, reps: ['3'] }, { kg: 110, reps: ['✕'] }, { kg: 80, reps: ['8'] }]);
  assert.deepEqual(h[1].top, { kg: 105, reps: 3, rpe: 9, ocena: '' });
  assert.equal(L.exHistory(logs, 'Przysiad', 9, 'T1', 2).length, 2);                 // limit n; bieżąca jednostka (tydz. 3) wtedy też jest historią
  assert.equal(L.exHistory(logs, 'Przysiad', 9, 'T1', 2)[0].week, 3);
  assert.deepEqual(L.exHistory(logs, 'Martwy', 3, 'T1'), []);
  assert.deepEqual(L.exHistory([G(1, 1, 'BW', 12)], 'Przysiad', 3, 'T1')[0].runs, [{ kg: 'BW', reps: ['12'] }]);
});

test('planEdit: zmiany w jednostce trenera w telefonie (dodaj, usuń, przywróć, zamień na stałe)', () => {
  const R = (week, day, order, name, x) => Object.assign({ week, day, title: 'Siła', date: '2026-11-0' + week, order, name, prio: 'A', sets: 3, reps: '5', kg: 100, block: week <= 3 ? 'B1' : 'B2', note: '' }, x || {});
  const plan = [R(1, 'T1', 1, 'Przysiad'), R(1, 'T1', 2, 'Suwnica'), R(2, 'T1', 1, 'Przysiad'), R(2, 'T1', 2, 'Suwnica'), R(2, 'T2', 1, 'Suwnica'),
    R(3, 'T1', 1, 'Suwnica', { note: 'wolno' }), R(3, 'T1', 2, 'Przysiad'), R(4, 'T1', 1, 'Suwnica')];
  const E = (e, pl, rm, done) => L.planEdit(pl || plan, rm || [], done || {}, e);
  // dodanie: tylko ten trening / na stałe (ten sam blok, bez zrobionego tygodnia), numer od 51, pola jak wiersz z getData
  let r = E({ op: 'add', week: 1, day: 'T1', name: ' Wykroki  z hantlami ', sets: '3', reps: 10, kg: '12,5', infos: [{ n: 'W', u: 'https://x' }], parts: ['pośladki'] });
  assert.equal(r.n, 1);
  const a = r.plan[r.plan.length - 1];
  assert.deepEqual([a.week, a.day, a.order, a.name, a.sets, a.reps, a.kg, a.added, a.block, a.title, a.date, a.prio, a.parts], [1, 'T1', 51, 'Wykroki z hantlami', 3, '10', 12.5, true, 'B1', 'Siła', '2026-11-01', 'A', ['pośladki']]);
  assert.equal(plan.length, 8);                                                     // dane wejściowe bez zmian
  assert.equal(L.planEdit(r.plan, [], {}, { op: 'add', week: 1, day: 'T1', name: 'wykroki z hantlami', sets: 3, reps: 10 }).n, 0);   // ta sama zmiana drugi raz (kolejka po ponownym otwarciu) nic nie dubluje
  // trener: priorytet i „połącz z poprzednim” (obwód z ostatnim ćwiczeniem; ta sama reguła co planEdit_ w Code.gs)
  r = E({ op: 'add', week: 1, day: 'T1', name: 'Plank', sets: 3, reps: '30 s', kg: 'BW', trainer: true, prio: 'A', link: true });
  assert.deepEqual(r.plan.filter(x => x.week === 1 && x.day === 'T1').map(x => [x.order, x.prio, x.circuit, !!x.coach]), [[1, 'A', undefined, false], [2, 'A', 'A', false], [3, 'A', 'A', true]]);
  assert.equal(plan[1].circuit, undefined);                                        // wejście bez zmian
  assert.deepEqual(['K', 'B'].map(pr => E({ op: 'add', week: 1, day: 'T1', name: 'Plank', sets: 3, reps: 10, trainer: true, prio: pr === 'B' ? 'X' : pr }).plan.pop().prio), ['K', 'B']);
  r = E({ op: 'add', week: 1, day: 'T1', name: 'Wykroki', sets: 3, reps: 10, forever: true }, null, null, { '2|T1': 1 });
  assert.deepEqual(r.plan.filter(x => x.added).map(x => x.week), [1, 3]);
  assert.deepEqual([E({ op: 'add', week: 1, day: 'T1', name: ' ', sets: 3, reps: 10 }).error, E({ op: 'add', week: 1, day: 'T1', name: 'X', sets: 41, reps: 10 }).error, E({ op: 'add', week: 7, day: 'T1', name: 'X', sets: 3, reps: 10 }).error],
    ['Podaj nazwę ćwiczenia.', 'Serie 1–40 i powtórzenia.', 'Nie ma takiej jednostki w planie.']);
  // usunięcie na stałe: po nazwie w kolejnych tygodniach tego bloku; wiersze trafiają do „usuniętych” razem z całą treścią
  r = E({ op: 'del', week: 1, day: 'T1', order: 2, forever: true });
  assert.equal(r.n, 3);
  assert.deepEqual(r.plan.map(x => x.week + x.day + x.order), ['1T11', '2T11', '2T21', '3T12', '4T11']);
  assert.deepEqual(r.removed.map(x => [x.week, x.order, x.name]), [[1, 2, 'Suwnica'], [2, 2, 'Suwnica'], [3, 1, 'Suwnica']]);
  // kolejne dodane ćwiczenie nie dostaje numeru usuniętego
  const del51 = L.planEdit(E({ op: 'add', week: 1, day: 'T1', name: 'A', sets: 1, reps: 1 }).plan, [], {}, { op: 'del', week: 1, day: 'T1', order: 51 });
  assert.equal(L.planEdit(del51.plan, del51.removed, {}, { op: 'add', week: 1, day: 'T1', name: 'B', sets: 1, reps: 1 }).plan.pop().order, 52);
  // przywrócenie: ta jednostka i kolejne tygodnie; wiersz znany tylko z serwera (bez treści) → partial = trzeba dociągnąć dane
  const back = L.planEdit(r.plan, r.removed, {}, { op: 'undel', week: 1, day: 'T1', order: 2 });
  assert.deepEqual([back.n, back.removed.length, back.plan.length, !!back.partial], [3, 0, 8, false]);
  const srv = L.planEdit(r.plan, [{ week: 1, day: 'T1', order: 2, name: 'Suwnica' }], {}, { op: 'undel', week: 1, day: 'T1', order: 2 });
  assert.deepEqual([srv.removed.length, srv.plan.length, srv.partial], [0, 5, true]);
  assert.equal(E({ op: 'undel', week: 1, day: 'T1', order: 1 }).error, 'To ćwiczenie nie jest usunięte.');
  // zamiana na stałe: tylko kolejne tygodnie (bieżąca jednostka idzie przez Log), ślad w uwagach
  r = E({ op: 'swap', week: 1, day: 'T1', order: 2, to: 'Przysiad bułgarski', forever: true });
  assert.deepEqual(r.plan.map(x => x.name), ['Przysiad', 'Suwnica', 'Przysiad', 'Przysiad bułgarski', 'Suwnica', 'Przysiad bułgarski', 'Przysiad', 'Suwnica']);
  assert.deepEqual([r.n, r.plan[3].note, r.plan[5].note], [2, 'zamiana klienta: Suwnica → Przysiad bułgarski', 'wolno · zamiana klienta: Suwnica → Przysiad bułgarski']);
  assert.equal(E({ op: 'swap', week: 1, day: 'T1', order: 2, to: 'suwnica' }).error, 'Podaj inne ćwiczenie.');
  assert.equal(E({ op: 'del', week: 1, day: 'T1', order: 9 }).error, 'Nie ma takiego ćwiczenia w jednostce.');
});

test('todayInfo: karta „dziś” – ile ćwiczeń, serii i minut, następne ćwiczenie, etykieta dnia', () => {
  const exs = [{ order: 1, name: 'Wyciskanie', prio: 'A', sets: 4, done: 0 }, { order: 2, name: 'Wiosłowanie', prio: 'B', sets: 3, done: 0 },
    { order: 3, name: 'Face pull', prio: 'K', sets: 3, done: 0 }, { order: 4, name: 'Pominięte', prio: 'B', sets: 0, done: 0 }];
  const t = L.todayInfo(exs, '2026-11-16', '2026-11-16', true);
  // 4 × (45 + 120) + 3 × (45 + 90) + 3 × (45 + 60) = 1380 s = 23 min → do 5 min
  assert.deepEqual([t.n, t.all, t.done, t.min, t.next.order, t.when], [3, 10, 0, 25, 1, 'today']);
  exs[0].done = 6; exs[1].done = 1;                               // serie dodatkowe nie liczą się ponad plan
  const m = L.todayInfo(exs, '2026-11-14', '2026-11-16', true);
  assert.deepEqual([m.done, m.min, m.next.name, m.when], [5, 10, 'Wiosłowanie', 'late']);
  exs[1].done = 3; exs[2].done = 3;
  const e = L.todayInfo(exs, '2026-11-18', '2026-11-16', false);
  assert.deepEqual([e.done, e.min, e.next, e.when], [10, 0, null, 'free']);
  assert.equal(L.todayInfo(exs, '2026-11-18', '2026-11-16', true).when, 'plan');
  assert.equal(L.todayInfo([{ order: 1, name: 'X', prio: 'K', sets: 1, done: 0 }], '', '2026-11-16', false).min, 5);   // nigdy „0 min” przy niezrobionej serii
});

test('nextTip: po kolei, pomija obejrzane i te, których elementu nie ma na ekranie', () => {
  const o = ['seria', 'wiecej', 'kamera', 'dzien'];
  assert.equal(L.nextTip(o, [], o), 'seria');
  assert.equal(L.nextTip(o, ['seria'], o), 'wiecej');
  assert.equal(L.nextTip(o, ['seria'], ['seria', 'kamera', 'dzien']), 'kamera');   // „⋯” nie ma na ekranie: czeka, nie jest odhaczone
  assert.equal(L.nextTip(o, o, o), '');
  assert.equal(L.nextTip(o, [], []), '');
  assert.equal(L.nextTip(o, null, null), '');
});

test('focusSteps / focusStart: tryb skupienia – obwód jako jeden krok, start od pierwszego niezrobionego', () => {
  const exs = [1, 2, 3, 4, 5].map(o => ({ order: o, circuit: o === 3 || o === 4 ? 'A' : '' }));
  const st = L.focusSteps(exs, L.circuitGroups(exs));
  assert.deepEqual(st, [{ orders: [1], grp: '' }, { orders: [2], grp: '' }, { orders: [3, 4], grp: 'A' }, { orders: [5], grp: '' }]);
  assert.equal(L.focusStart(st, []), 0);
  assert.equal(L.focusStart(st, [1, 2, 3]), 2);                   // obwód z jednym niezrobionym ćwiczeniem dalej jest bieżący
  assert.equal(L.focusStart(st, [1, 3, 4]), 1);                   // pominięte wcześniej ćwiczenie wraca jako pierwsze
  assert.equal(L.focusStart(st, [1, 2, 3, 4, 5]), 4);             // wszystko zrobione → podsumowanie
  assert.deepEqual(L.focusSteps([], []), []);
  assert.equal(L.focusStart([], null), 0);
});

test('blockReport: raport po bloku jak zakładka Bloki (wykonanie, tonaż, siła, odczucia, stan bloku, notatka trenera)', () => {
  const d = w => '2026-09-' + String(w * 7).padStart(2, '0');
  const plan = [], logs = [], sessions = [];
  [[1, 'B1', 100], [2, 'B1', 105], [3, 'B2', 110]].forEach(([w, block, kg]) => {
    plan.push({ week: w, day: 'T1', date: d(w), order: 1, name: 'Przysiad', prio: 'A', sets: 2, reps: '5', block },
      { week: w, day: 'T1', date: d(w), order: 2, name: 'Rwanie', prio: 'A', sets: 1, reps: '1', block, group: 'R' },
      { week: w, day: 'T1', date: d(w), order: 3, name: 'Face pull', prio: 'B', sets: 2, reps: '15', block },
      { week: w, day: 'T1', date: d(w), order: 4, name: 'Plank', prio: 'K', sets: 1, reps: '30 s', block });
    if (w === 3) return;                                                       // tydzień 3 jeszcze niezrobiony
    for (let s = 1; s <= 2; s++) logs.push({ tydzien: w, jednostka: 'T1', nr_cw: 1, cwiczenie: 'Przysiad', seria: s, kg, powt: 5, rpe: 8, wykonane: 'TAK' });
    logs.push({ tydzien: w, jednostka: 'T1', nr_cw: 1, cwiczenie: 'Przysiad', seria: 'R1', kg: 60, powt: 5, wykonane: 'TAK' },     // rozgrzewka się nie liczy
      { tydzien: w, jednostka: 'T1', nr_cw: 2, cwiczenie: 'Rwanie', seria: 1, kg: kg - 20, powt: 1, rpe: 8, wykonane: 'TAK' },
      { tydzien: w, jednostka: 'T1', nr_cw: 4, cwiczenie: 'Plank', seria: 1, kg: '', powt: 30, wykonane: 'TAK' });                 // na czas: bez tonażu
    if (w === 1) logs.push({ tydzien: 1, jednostka: 'T1', nr_cw: 3, cwiczenie: 'Face pull', seria: 0, typ: 'SKIP', uwagi: 'brak czasu', wykonane: '' });
    else for (let s = 1; s <= 2; s++) logs.push({ tydzien: w, jednostka: 'T1', nr_cw: 3, cwiczenie: 'Face pull', seria: s, kg: 10, powt: 15, rpe: 7, wykonane: 'TAK' });
    sessions.push({ tydzien: w, jednostka: 'T1', data: d(w), samopoczucie: w + 2, czas_min: 60, rpe_sesji: 6 + w, bol: w === 2 ? 'kolano:2; bark:1' : '' });
  });
  // własny trening w bloku: tonaż tak, jednostki i wykonanie nie
  plan.push({ week: 2, day: 'W1', date: d(2), order: 1, name: 'Wiosłowanie', prio: 'A', sets: 1, reps: '10', block: 'B1', own: true });
  logs.push({ tydzien: 2, jednostka: 'W1', nr_cw: 1, cwiczenie: 'Wiosłowanie', seria: 1, kg: 20, powt: 10, rpe: 8, wykonane: 'TAK' });
  const ready = [{ data: d(1), werdykt: 'Dobra dyspozycja' }, { data: d(2), werdykt: 'Uwaga' }, { data: d(3), werdykt: 'Zmęczenie' }];
  const rep = L.blockReport({ plan, logs, sessions, ready, dates: { '2|T1': '2026-09-15' }, notes: { B1: ' Dobry blok ' }, today: '2026-09-20' });
  assert.deepEqual(rep.map(b => b.block), ['B1', 'B2']);
  const [b1, b2] = rep;
  assert.deepEqual([b1.from, b1.to, b1.weeks, b1.nWeeks, b1.state], ['2026-09-07', '2026-09-15', [1, 2], 2, 'done']);   // faktyczny dzień z Sesji
  assert.deepEqual(b1.units, { plan: 2, done: 2 });
  assert.deepEqual(b1.sets, { plan: 2 + 1 + 1 + 2 * 2 + 1 + 1, done: 2 + 1 + 1 + 2 + 2 + 1 + 1 });  // pominięte B w tyg. 1 poza planem
  assert.equal(b1.pct, 100);
  assert.equal(b1.ton, 2 * 5 * 100 + 80 + 2 * 5 * 105 + 85 + 2 * 10 * 15 + 20 * 10);
  assert.deepEqual(b1.lifts, [{ name: 'Przysiad', oly: false, from: 123.3, to: 129.5, pct: 5 }, { name: 'Rwanie', oly: true, best: 85 }]);
  assert.deepEqual([b1.min, b1.minN, b1.rpe, b1.rpeAvg, b1.feel], [120, 2, [7, 8], 7.5, 3.5]);
  assert.deepEqual([b1.pain, b1.painN], [{ place: 'kolano', v: 2 }, 1]);
  assert.deepEqual(b1.ready, { ok: 1, warn: 1, bad: 0 });                       // dyspozycja tylko z dni bloku
  assert.equal(b1.note, 'Dobry blok');
  assert.deepEqual([b2.state, b2.units, b2.pct, b2.empty, b2.note, b2.lifts], ['next', { plan: 1, done: 0 }, 0, true, '', []]);
  assert.equal(L.blockReport({ plan, logs, sessions, today: '2026-09-21' })[1].state, 'now');
  assert.deepEqual(L.blockReport({ plan: [{ week: 1, day: 'T1', order: 1, sets: 3, block: '' }], today: '2026-09-21' }), []);   // plan bez bloków
});

test('animacja otwarcia: tempo boju (wolny pierwszy ciąg, najszybsze wybicie, zwolnienie na szczycie), sztanga się nie cofa', () => {
  const I = L.INTRO;
  assert.equal(L.introTempo(0), 0);
  assert.equal(L.introTempo(1), 1);
  assert.deepEqual([L.introTempo(-0.5), L.introTempo(2), L.introTempo('x')], [0, 1, 0]);       // poza zakresem = początek albo koniec toru
  I.TEMPO.forEach(([t, s]) => assert.ok(Math.abs(L.introTempo(t) - s) < 1e-9));                 // krzywa przechodzi przez punkty boju
  let prev = 0;
  for (let i = 1; i <= 1000; i++) { const s = L.introTempo(i / 1000); assert.ok(s >= prev, 'cofnięcie przy ' + i / 1000); prev = s; }
  const v = t => (L.introTempo(t + 0.005) - L.introTempo(t - 0.005)) / 0.01;                    // prędkość po torze
  let top = 0, fast = 0;
  for (let t = 0.01; t < 1; t += 0.005) if (v(t) > fast) { fast = v(t); top = t; }
  assert.ok(top > I.TEMPO[1][0] && top < I.TEMPO[2][0], 'najszybciej przy ' + top.toFixed(3)); // najszybszy moment wypada w wybiciu
  assert.ok(v(0.05) < v(0.3) && v(0.3) < v(0.5) && v(0.5) < fast);                              // pierwszy ciąg przyspiesza od zera, ale wolniej niż wybicie
  assert.ok(v(I.TEMPO[3][0]) < 0.25 * fast);                                                    // zawis na szczycie
  assert.ok(I.TEMPO[2][0] - I.TEMPO[1][0] < 0.1);                                               // wybicie to krótka chwila między pozycją mocy a końcem wyprostu
});

test('animacja otwarcia: czasy; cały napis zostaje na ekranie co najmniej 1,2 s i całość mieści się w 3,5 s', () => {
  const I = L.INTRO, t = L.introTimes(11);                                                      // „Siła z Ruchu” = 11 znaków z odstępem
  assert.deepEqual(t, { grab: 1500, text: 1200, full: 1780, fade: 2980, end: 3280 });
  assert.ok(t.fade - t.full >= 1200);                                                           // czas na przeczytanie (wersja z 0,3 s była za szybka)
  assert.ok(t.end <= 3500);
  assert.ok(t.text < t.grab && t.full > t.grab);                                                // napis zaczyna wchodzić tuż przed chwytem, kończy po nim
  assert.equal(L.introTimes(1).full, t.text + I.LETTER_IN);
  assert.equal(L.introTimes(0).full, t.text + I.LETTER_IN);
});

test('animacja otwarcia: linia tańca trzyma wysokość talerza, na szczycie robi łuk i kończy razem ze sztangą', () => {
  // linia tańca w 10 równych odcinkach: wznosi się ze 100 do 10 (szczyt w 9/10 długości), potem schodzi do 25; sztanga wznosi się ze 100 do 30
  const dy = [100, 90, 80, 70, 60, 50, 40, 30, 20, 10, 25], at = L.introDance(dy, 30), sApex = L.INTRO.TEMPO[3][1];
  assert.equal(at(0, 100), 0);                                                                  // start: oba punkty na pomoście
  assert.ok(Math.abs(at(0.4, 65) - 0.45) < 1e-9);                                               // sztanga w połowie drogi w górę → taniec w połowie swojej (wysokość 55)
  assert.ok(Math.abs(at(sApex - 1e-9, 30.0000001) - 0.9) < 1e-6);                               // tuż przed szczytem sztangi: szczyt linii tańca
  assert.equal(at(sApex, 30), 0.9);                                                             // bez skoku w chwili przejścia
  assert.equal(at(1, 43), 1);                                                                   // chwyt: koniec linii
  assert.ok(Math.abs(at((sApex + 1) / 2, 35) - 0.95) < 1e-9);                                   // zejście do chwytu równo ze sztangą
  let prev = -1;
  for (let i = 0; i <= 70; i++) { const f = at(0.9 * i / 70, 100 - i); assert.ok(f >= prev && f <= 0.9 + 1e-9); prev = f; }   // nigdy się nie cofa
  assert.equal(L.introDance([5, 5, 5], 5)(0.2, 5), 0);                                          // płaska linia: bez dzielenia przez zero
});

test('videoCodec: format obrazu z kawałków pliku (MP4 z telefonu: HEVC, 4K, 10 bitów, HDR; WebM)', () => {
  const u = b => new Uint8Array(b);
  assert.deepEqual(L.videoCodec(u(mp4Stsd('hvc1', 3840, 2160, 2, 18))), { codec: 'HEVC (H.265)', bits10: true, hdr: 'HLG', w: 3840, h: 2160 });
  assert.deepEqual(L.videoCodec(u(mp4Stsd('avc1', 1920, 1080))), { codec: 'H.264', bits10: false, hdr: '', w: 1920, h: 1080 });
  // opis ścieżek na końcu pliku: początek (ftyp + dane) nic nie mówi, koniec ma stsd; najpierw ścieżka dźwięku (mp4a) jest pomijana
  const head = u(Buffer.concat([Buffer.from('....ftypisomavc1mp41'), Buffer.alloc(2000)])), tail = u(Buffer.concat([Buffer.from('stsd\0\0\0\0\0\0\0\1\0\0\0\x20mp4a'), Buffer.alloc(40), mp4Stsd('hev1', 1920, 1080, 1, 1)]));
  assert.deepEqual(L.videoCodec(head, null, tail), { codec: 'HEVC (H.265)', bits10: false, hdr: '', w: 1920, h: 1080 });
  assert.equal(L.videoCodec(head).codec, '');                                   // samo „avc1” w ftyp to nie kodek
  assert.equal(L.videoCodec(u(require('fs').readFileSync(__dirname + '/fixtures/film.webm'))).codec, 'VP8');
});

test('warmupSets: rozgrzewka przed ciężarem roboczym (gryf, ~40/60/80%, 90% przy ciężkich seriach)', () => {
  const t = (w, r, o) => L.warmupSets(w, r, o).map(x => x.kg + '×' + x.reps).join(' ');
  assert.equal(t(100, 5), '20×8 40×5 60×3 80×2');
  assert.equal(t(140, 3), '20×8 55×5 82.5×3 110×2 125×1');           // ≤ 3 powt. i ≥ 100 kg: jeszcze 90% × 1
  assert.equal(t(60, 8), '20×8 35×3 47.5×2');                          // 40% = 22,5 za blisko gryfu → odpada
  assert.equal(t(80, 2, { oly: true }), '20×5 30×5 47.5×3 62.5×2');    // boje: gryf × 5
  assert.equal(t(100, 5, { bar: 15 }), '15×8 40×5 60×3 80×2');
  assert.equal(t(30, 10, { noBar: true }), '10×5 17.5×3 22.5×2');      // hantle / maszyna: bez kroku „gryf”
  assert.equal(t(25, 8), '');                                          // mniej niż gryf + 10 kg
  assert.equal(t('BW', 8), '');
  assert.equal(t(NaN, 5), '');
  assert.equal(L.warmupSets(100, 5)[0].bar, true);
  assert.ok(L.noBar('Wyciskanie hantli na ławce') && L.noBar('DB row') && !L.noBar('Przysiad ze sztangą'));
});

test('calTimes, icsFile, gcalUrl: „Dodaj do kalendarza” (czas lokalny, koniec po północy, znaki specjalne, długie linie, przypomnienie)', () => {
  assert.deepEqual(L.calTimes('2026-11-25', '18:00', 55), { s: '20261125T180000', e: '20261125T185500' });
  assert.deepEqual(L.calTimes('2026-11-30', '23:30', 60), { s: '20261130T233000', e: '20261201T003000' });
  assert.equal(L.calTimes('2026-11-25', '18:00', 10).e, '20261125T183000');            // najkrócej 30 min
  const ev = { uid: 'trening-12-T2@x', date: '2026-11-25', time: '07:05', min: 60, title: 'Trening · Góra, rwanie; A', desc: 'Blok B2\n1. Przysiad – 3×5 · 80 kg ' + 'ąę'.repeat(60), url: 'https://example.com/trening/', alarm: 60 };
  const f = L.icsFile([ev], new Date('2026-11-22T15:00:00Z'));
  assert.match(f, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  assert.match(f, /\r\nDTSTAMP:20261122T150000Z\r\n/);
  assert.match(f, /\r\nDTSTART:20261125T070500\r\nDTEND:20261125T080500\r\n/);
  assert.match(f, /\r\nSUMMARY:Trening · Góra\\, rwanie\\; A\r\n/);
  assert.match(f, /DESCRIPTION:Blok B2\\n1\. Przysiad/);
  assert.match(f, /BEGIN:VALARM\r\nACTION:DISPLAY\r\n[^]*TRIGGER:-PT60M\r\nEND:VALARM/);
  assert.ok(f.endsWith('END:VCALENDAR\r\n'));
  f.split('\r\n').forEach(l => assert.ok(Buffer.byteLength(l) <= 75, 'linia > 75 bajtów: ' + l));
  assert.equal(f.split('\r\n').map(l => l.startsWith(' ') ? l.slice(1) : '\n' + l).join('').includes('ąę'.repeat(60)), true);   // złożenie linii nie gubi znaków
  assert.doesNotMatch(L.icsFile([Object.assign({}, ev, { alarm: 0 })]), /VALARM/);
  const g = new URL(L.gcalUrl(ev));
  assert.equal(g.searchParams.get('dates'), '20261125T070500/20261125T080500');
  assert.equal(g.searchParams.get('text'), ev.title);
  assert.equal(g.searchParams.get('details'), ev.desc + '\n\n' + ev.url);
});

test('welPlatform / welInApp / keyManifest: ekran powitalny rozpoznaje telefon, komunikator i daje iPhone\'owi manifest z kluczem', () => {
  assert.equal(L.welPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari/604.1', 5), 'ios');
  assert.equal(L.welPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5), 'ios');   // iPad udaje Maca, ale ma dotyk
  assert.equal(L.welPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 0), 'other');
  assert.equal(L.welPlatform('Mozilla/5.0 (Linux; Android 15; Pixel 8) Chrome/131.0 Mobile', 5), 'android');
  assert.equal(L.welPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0', 0), 'other');
  assert.equal(L.welInApp('Mozilla/5.0 (iPhone) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/480.0]'), true);
  assert.equal(L.welInApp('Mozilla/5.0 (Linux; Android 15) Chrome/131.0 Instagram 350.0'), true);
  assert.equal(L.welInApp('Mozilla/5.0 (iPhone) Version/18.1 Mobile/15E148 Safari/604.1'), false);
  const m = L.keyManifest({ id: './', name: 'Siła z Ruchu', start_url: './', scope: './', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }, 'https://x.github.io/trening/', 'k0123456789a');
  assert.equal(m.start_url, 'https://x.github.io/trening/?k=k0123456789a');
  assert.equal(m.id, 'https://x.github.io/trening/');           // ta sama aplikacja co bez klucza
  assert.equal(m.scope, 'https://x.github.io/trening/');
  assert.equal(m.icons[0].src, 'https://x.github.io/trening/icons/icon-192.png');   // manifest z data: nie ma własnego adresu, więc adresy pełne
  assert.equal(m.name, 'Siła z Ruchu');
});

test('Prowadź trening: liveNoteRow, liveNextDay, planEdit trenera', () => {
  const R = (seria, p, k) => ({ seria: String(seria), notatka_trenera: p || '', komentarz_trenera: k || '' });
  assert.equal(L.liveNoteRow([R('R1'), R(2), R(1)]), 2);
  assert.equal(L.liveNoteRow([R(1), R(2, 'x')]), 1);
  assert.equal(L.liveNoteRow([R(0)]), -1);
  const plan = [{ week: 3, day: 'T1' }, { week: 3, day: 'T2' }, { week: 3, day: 'W4' }, { week: 4, day: 'T9' }];
  assert.equal(L.liveNextDay(plan), 'P1', 'nowa jednostka w Prowadź = trening prowadzony P (poza planem)');
  assert.equal(L.liveNextDay(plan.concat([{ week: 1, day: 'P2' }, { week: 4, day: 'P7' }])), 'P8', 'numeracja P ciągła u klienta');
  assert.ok(L.ledDay('P3') && !L.ledDay('T3'));
  const P = [{ week: 1, day: 'T1', title: 'Nogi', date: '2026-11-22', order: 1, name: 'Przysiad', prio: 'A', sets: 3, reps: '5', kg: 85, block: 'B2' }];
  let r = L.planEdit(P, [], {}, { op: 'add', week: 1, day: 'T1', name: 'Wykrok', sets: 3, reps: 10, trainer: true });
  const a = r.plan[1];
  assert.deepEqual([a.order, a.prio, a.coach, a.added], [2, 'B', true, undefined]);
  assert.equal(L.planEdit(r.plan, [], {}, { op: 'add', week: 1, day: 'T1', name: 'wykrok', sets: 3, reps: 10, trainer: true }).n, 0);
});

test('emomStart / emomAt: odliczanie, minuty, start od rundy, pauza, cooldown', () => {
  const at = (e, now) => { const v = L.emomAt(e, now); return [v.phase, v.m, v.left]; }, e = L.emomStart(1000, 1, 10);
  assert.deepEqual(at(e, 1000), ['prep', 1, 10]);
  assert.deepEqual(at(e, 11000), ['run', 1, 60]);
  assert.deepEqual(at(e, 11000 + 61000), ['run', 2, 59]);
  assert.deepEqual(at(L.emomStart(0, 8, 0), 0), ['run', 8, 60]);
  assert.deepEqual(at(L.emomStart(0, 8, 5), 2000), ['prep', 8, 3]);
  assert.deepEqual(at(Object.assign({}, e, { pause: 97000 }), 9e9), ['pause', 2, 23]);
  assert.deepEqual(at({ start: 0, m: 1 }, 5000), ['run', 1, 55]);                 // zegar zapisany przez starszą wersję
  assert.deepEqual(at({ cool: { end: 60000, total: 60000 } }, 15000), ['cool', 0, 45]);
  assert.equal(L.emomAt({ cool: { end: 60000, total: 60000 } }, 60000).phase, 'done');
});

test('emomSegs / emomKg: pasek rund EMOM i zakres ciężarów', () => {
  assert.deepEqual(Array.from(L.emomSegs([{ st: 'ok', rate: 'L' }, { st: 'ok', rpe: 8 }, { st: 'ok', rpe: '' }, { st: 'x' }, { st: 'ok', rate: 'W' }, { st: '' }, { st: '' }])),
    ['g', 'y', 'd', 'x', 'r', 'now', '']);
  assert.deepEqual(Array.from(L.emomSegs([])), []);
  assert.equal(L.emomKg([105, 107.5, 110, '']), '105–110 kg');
  assert.equal(L.emomKg([105, 105]), '105 kg');
  assert.equal(L.emomKg(['', 'BW']), '');
});

test('effHint: przy skali RIR podpis zaczyna się od RIR, przy RPE jak dotąd (23.11)', () => {
  assert.equal(L.effHint('L', false), L.EFF.L.hint);
  assert.match(L.effHint('L', true), /^RIR ≥ 3/);
  assert.match(L.effHint('S', true), /^RIR 2 /);
  assert.match(L.effHint('W', true), /^RIR 0–1/);
  assert.equal(L.effHint('X', true), L.EFF.X.hint);
  assert.equal(L.effHint('', true), '');
});

test('filmOk: telefon odrzuca film > 1 GB i plik, który nie jest filmem, tak samo jak serwer (filmOk_ w Kopia.gs)', () => {
  const C = require('./load-code.js')();
  const cases = [
    { size: 50e6, mimeType: 'video/mp4', fileName: 'a.mp4' }, { size: 1024 ** 3, mimeType: 'video/mp4' }, { size: 1.5 * 1024 ** 3, mimeType: 'video/mp4' },
    { size: 2e6, mimeType: 'image/jpeg', fileName: 'x.jpg' }, { size: 2e6, mimeType: 'application/octet-stream', fileName: 'x.mov' },
    { size: 2e6, mimeType: '', fileName: 'notatka.txt' }, { size: 0, mimeType: 'video/mp4' }, {}];
  for (const m of cases) assert.equal(L.filmOk(m), C.filmOk_(m), JSON.stringify(m));
  assert.equal(L.FILM_MAX, 1024 ** 3);
});

test('filmBig / filmSize / filmTime: karta przy dużym filmie (od 300 MB), ponad 1 GB = nie wyśle się', () => {
  const MB = 1048576;
  assert.equal(L.FILM_BIG, 300 * MB);
  assert.deepEqual([0, -1, NaN, undefined, 50 * MB, 300 * MB - 1].map(L.filmBig), ['', '', '', '', '', '']);
  assert.equal(L.filmBig(300 * MB), 'big');
  assert.equal(L.filmBig(1024 ** 3), 'big');                                        // dokładnie 1 GB jeszcze przechodzi (jak filmOk)
  assert.equal(L.filmBig(1024 ** 3 + 1), 'over');
  for (const n of [1024 ** 3, 1024 ** 3 + 1]) assert.equal(L.filmBig(n) === 'over', L.filmOk({ size: n, mimeType: 'video/mp4' }) !== '');   // ta sama granica
  assert.deepEqual([0.3 * MB, 640 * MB, 1023.4 * MB, 1.3 * 1024 ** 3].map(L.filmSize), ['1 MB', '640 MB', '1023 MB', '1,3 GB']);
  assert.deepEqual([72, 45, 125.4, 0, NaN, Infinity].map(L.filmTime), ['1:12 min', '0:45 min', '2:05 min', '', '', '']);
});

test('nextUnit: „Zaplanuj następną” po prowadzonym treningu (same 🟢 = +2,5 kg dla A i B, inaczej plan)', () => {
  const src = [{ order: 1, name: 'Back Squat', sets: 4, reps: '5', kg: 100, rpe: 8, prio: 'A' }, { order: 2, name: 'RDL', sets: 3, reps: '8', kg: 80, rpe: null, prio: 'B' },
    { order: 3, name: 'Plank', sets: 2, reps: '30 s', kg: 'BW', prio: 'K' }, { order: 4, name: 'Row', sets: 4, reps: '8', kg: 61, prio: 'B' }, { order: 5, name: 'Dip', sets: 3, reps: '8', kg: 'BW', prio: 'B' }];
  const g = kg => ({ kg, rpe: 7 }), done = { 1: [g(100), g(100), g(100), g(100)], 2: [g(80), { kg: 80, rpe: 8 }, { kg: 80, rpe: 9 }], 3: [{ kg: null, rpe: 7 }],
    4: [g(60), g(61), g(61), g(61)], 5: [{ kg: null, rpe: 7 }] };
  const r = L.nextUnit(src, done, null);
  assert.deepEqual(r.map(x => [x.name, x.kg, x.up]), [['Back Squat', 102.5, true], ['RDL', 80, false], ['Plank', 'BW', false], ['Row', 62.5, true], ['Dip', 'BW', false]]);
  assert.deepEqual(r[1].lights, ['L', 'S', 'W']);
  assert.deepEqual([r[0].sets, r[0].reps, r[0].rpe, r[0].was, r[0].today, r[0].torder], [4, '5', 8, 100, 100, null]);
  // nieudana seria albo seria bez oceny = bez podwyżki
  assert.equal(L.nextUnit([src[0]], { 1: [g(100), { kg: 100, rpe: null, fail: true }] }, null)[0].kg, 100);
  assert.equal(L.nextUnit([src[0]], { 1: [g(100), { kg: 100, rpe: null }] }, null)[0].kg, 100);
  assert.equal(L.nextUnit([src[0]], {}, null)[0].kg, 100);                                         // nic nie zrobione = plan
  // jednostka w tyg. + 1 już jest: jej serie i powt., kg wyższy z planu zostaje, dopasowanie po nazwie
  const target = [{ order: 1, name: 'Back Squat', sets: 5, reps: '3', kg: 105, rpe: 8.5 }, { order: 2, name: 'RDL', sets: 3, reps: '6', kg: 85 }, { order: 3, name: 'Row', sets: 4, reps: '8', kg: 60 }];
  const t = L.nextUnit([src[0], src[1], src[3]], done, target);
  assert.deepEqual(t.map(x => [x.name, x.torder, x.sets, x.reps, x.kg, x.was, x.up]), [['Back Squat', 1, 5, '3', 105, 105, false], ['RDL', 2, 3, '6', 85, 85, false], ['Row', 3, 4, '8', 62.5, 60, true]]);
});

// ---------- import historii z innej aplikacji (dane syntetyczne) ----------
const HEVY_CSV = ['"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
  '"Nogi","3 Mar 2026, 18:05","3 Mar 2026, 19:10","Mało snu, ""ale"" ok","Squat (Barbell)",,"kolano, lekko",0,"warmup",40,8,,,',
  '"Nogi","3 Mar 2026, 18:05","3 Mar 2026, 19:10","Mało snu, ""ale"" ok","Squat (Barbell)",,"kolano, lekko",1,"normal",100,5,,,8',
  '"Nogi","3 Mar 2026, 18:05","3 Mar 2026, 19:10","Mało snu, ""ale"" ok","Squat (Barbell)",,"kolano, lekko",2,"failure",100,4,,,',
  '"Nogi","3 Mar 2026, 18:05","3 Mar 2026, 19:10","Mało snu, ""ale"" ok","Leg Press",,,0,"normal",160,10,,,',
  '"Nogi","3 Mar 2026, 18:05","3 Mar 2026, 19:10","Mało snu, ""ale"" ok","Leg Press",,,1,"dropset",120,10,,,',
  '"Nogi","3 Mar 2026, 18:05","3 Mar 2026, 19:10","Mało snu, ""ale"" ok","Plank",,,0,"normal",,,,60,',
  '"Góra","3 Mar 2026, 07:00","3 Mar 2026, 07:40","","Bench Press (Dumbbell)",0,,0,"normal",26,10,,,7.5',
  '"Góra","3 Mar 2026, 07:00","3 Mar 2026, 07:40","","Lat Pulldown (Cable)",0,,0,"normal",55,10,,,',
  '"Góra","","","","Face Pull",,,0,"normal",20,15,,,'].join('\r\n');

test('importParse: eksport Hevy (cudzysłowy, rozgrzewka, drop set, do upadku, seria na czas, superseria, zły wiersz)', () => {
  const p = L.importParse(HEVY_CSV);
  assert.equal(p.fmt, 'hevy'); assert.equal(p.src, 'Hevy'); assert.equal(p.lbs, false);
  assert.deepEqual(p.bad, [10], 'wiersz bez daty pominięty z numerem linii');
  assert.equal(p.workouts.length, 2);
  const [g, n] = p.workouts;                                                     // od najwcześniejszego: Góra 7:00, Nogi 18:05
  assert.deepEqual([g.title, g.start, n.start, n.end, n.note], ['Góra', '2026-03-03T07:00', '2026-03-03T18:05', '2026-03-03T19:10', 'Mało snu, "ale" ok']);
  assert.deepEqual(g.ex.map(e => [e.name, e.sup]), [['Bench Press (Dumbbell)', '0'], ['Lat Pulldown (Cable)', '0']]);
  assert.equal(n.ex[0].note, 'kolano, lekko');
  assert.deepEqual(n.ex[0].sets.map(s => [s.t, s.kg, s.reps, s.rpe]), [['R', 40, 8, ''], ['W', 100, 5, 8], ['W', 100, 4, 10]], 'failure = zaliczona seria z RPE 10');
  assert.deepEqual(n.ex[1].sets.map(s => s.t), ['W', 'D']);
  assert.deepEqual([n.ex[2].sets[0].reps, n.ex[2].sets[0].sec], ['', 60]);
  const lb = L.importParse(HEVY_CSV.replace('weight_kg', 'weight_lbs'));
  assert.equal(lb.lbs, true); assert.equal(lb.workouts[1].ex[0].sets[1].kg, 45.4, '100 lb → 45,4 kg');
});

test('importParse: Strong (jednostka z pliku albo do wyboru, pomija przerwy, czas trwania) i szablon z Excela (średniki, przecinki)', () => {
  const st = 'Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE\n' +
    '2024-01-15 08:30:00;Push;1h 5m;Bench Press (Barbell);W;40;10;0;0;;;\n2024-01-15 08:30:00;Push;1h 5m;Bench Press (Barbell);1;80;5;0;0;;;8\n' +
    '2024-01-15 08:30:00;Push;1h 5m;Bench Press (Barbell);Rest Timer;;;;90;;;\n2024-01-15 08:30:00;Push;1h 5m;Bench Press (Barbell);F;80;3;0;0;;;\n';
  let p = L.importParse(st);
  assert.equal(p.fmt, 'strong'); assert.equal(p.unitAsk, true);
  assert.equal(p.workouts[0].end, '2024-01-15T09:35');
  assert.deepEqual(p.workouts[0].ex[0].sets.map(s => [s.t, s.kg, s.rpe]), [['R', 40, ''], ['W', 80, 8], ['W', 80, 10]]);
  assert.equal(L.importParse(st, { lbs: true }).workouts[0].ex[0].sets[1].kg, 36.3);
  p = L.importParse(st.replace('RPE\n', 'RPE;Weight Unit\n').replace(/;8\n/, ';8;lbs\n'));
  assert.equal(p.unitAsk, false); assert.equal(p.workouts[0].ex[0].sets[1].kg, 36.3, 'jednostka z kolumny');
  const sz = L.importParse('data;trening;cwiczenie;rodzaj;kg;powt;sek;rpe;uwagi\n14.03.2026;Nogi;Przysiad tylny;R;40;8;;;\n14.03.2026;Nogi;Przysiad tylny;;82,5;5;;8,5;ciężko\n14.03.2026;Nogi;Deska;;;;45;;\n');
  assert.equal(sz.fmt, 'szablon');
  assert.deepEqual(sz.workouts[0].ex.map(e => [e.name, e.sets.map(s => [s.t, s.kg, s.reps, s.sec, s.rpe])]),
    [['Przysiad tylny', [['R', 40, 8, '', ''], ['W', 82.5, 5, '', 8.5]]], ['Deska', [['W', '', '', 45, '']]]]);
  assert.equal(L.importParse(L.IMPORT_TEMPLATE).fmt, 'szablon', 'szablon z panelu czyta się sam');
  assert.match(L.importParse('a,b\n1,2').error, /Nie rozpoznaję/);
  assert.match(L.importParse('').error, /Pusty/);
});

test('importPick: okres, dni już w aplikacji, oznaczenie H<rrmmdd> z literą przy dwóch treningach dnia', () => {
  const p = L.importParse(HEVY_CSV);
  let k = L.importPick(p, {});
  assert.deepEqual(k.workouts.map(w => w.day), ['H260303', 'H260303b']);
  assert.deepEqual([k.n, k.all, k.dup, k.work, k.first, k.last], [2, 2, 0, 7, '2026-03-03', '2026-03-03']);
  assert.deepEqual(k.names[0], ['Bench Press (Dumbbell)', 1]);
  k = L.importPick(p, { taken: new Set(['2026-03-03']) });
  assert.deepEqual([k.n, k.dup], [0, 2]);
  assert.equal(L.importPick(p, { taken: new Set(['2026-03-03']), withTaken: true }).n, 2);
  assert.equal(L.importPick(p, { from: '2026-03-04' }).n, 0);
  assert.equal(p.workouts[0].day, undefined, 'importPick nie zmienia danych z pliku');
});

test('dayLabel / importDay: trening z importu w pasku tygodnia i nagłówku nazywa się źródłem, nie kodem H<rrmmdd>', () => {
  assert.equal(L.dayLabel('H260303b', 'Hevy · Nogi'), 'Hevy');
  assert.equal(L.dayLabel('H260303', ''), 'Import');
  assert.equal(L.dayLabel('W1', 'Własny · Ręce'), 'W1');
  assert.equal(L.dayLabel('H1', 'x'), 'H1', 'zwykły dzień H1 bez zmian');
  assert.ok(L.importDay('H260303') && !L.importDay('S1'));
  assert.equal(L.weekDays([{ week: 0, day: 'H261019', title: 'Hevy · Nogi', date: '2026-10-19', done: true }], '2026-10-19', '2026-10-21')[0].items[0].title, 'Hevy · Nogi');
});

test('likeLast / histKg / tplUnit: trening bez planu – „Jak ostatnio” i szablony z kg z historii', () => {
  const P = (week, day, order, name, o) => Object.assign({ week, day, order, name, title: 'Dół', sets: 3, reps: '5', kg: 80, circuit: '' }, o);
  const plan = [P(1, 'T1', 1, 'Back Squat'), P(1, 'T1', 2, 'RDL', { kg: 'guma' }), P(1, 'T2', 1, 'Bench', { title: 'Góra' }), P(1, 'W1', 1, 'Bieg', { own: true, title: 'Własny' })];
  const lg = (w, d, o, name, s, kg, at, x) => Object.assign({ tydzien: w, jednostka: d, nr_cw: o, cwiczenie: name, seria: s, kg, wykonane: 'TAK', typ: '', data: at.slice(0, 10), zapisano: at }, x);
  const logs = [lg(1, 'T1', 1, 'Back Squat', 1, 90, '2026-11-16T10:00'), lg(1, 'T1', 1, 'Back Squat', 2, 95, '2026-11-16T10:05'), lg(1, 'T1', 1, 'Back Squat', 'R1', 120, '2026-11-16T09:55'),
    lg(1, 'T1', 1, 'Back Squat', 3, 100, '2026-11-16T10:10', { typ: 'FAIL' }), lg(1, 'T2', 1, 'Bench', 1, 60, '2026-11-12T10:00'), lg(1, 'W1', 1, 'Bieg', 1, '', '2026-11-20T10:00')];
  const l = L.likeLast(plan, logs);                                      // własny trening (W1) później, ale się nie liczy
  assert.deepEqual([l.week, l.day, l.title, l.date], [1, 'T1', 'Dół', '2026-11-16']);
  assert.deepEqual(l.list, [{ name: 'Back Squat', sets: 2, reps: '5', kg: 95, c: '' }, { name: 'RDL', sets: 3, reps: '5', kg: 'guma', c: '' }]);
  assert.equal(L.likeLast(plan, []), null);
  assert.equal(L.histKg(logs, 'back squat'), 95);                        // bez rozgrzewki i nieudanej
  assert.equal(L.histKg(logs, 'Deadlift'), '');
  assert.deepEqual(L.tplUnit({ name: 'Full body A', ex: [{ name: 'Bench', sets: 4, reps: 8 }, { name: 'Plank', sets: 2, reps: '30 s', circuit: 'A' }] }, logs),
    { title: 'Full body A', list: [{ name: 'Bench', sets: 4, reps: '8', kg: 60, c: '', tempo: '' }, { name: 'Plank', sets: 2, reps: '30 s', kg: '', c: 'A', tempo: '' }] });
  assert.equal(L.tplUnit({ name: 'T', ex: [{ name: 'RDL', sets: 3, reps: 8, tempo: '3110' }] }, []).list[0].tempo, '3110', 'tempo z szablonu idzie do kreatora');
});

test('Ciało (punkt 15 przeglądu v80): cialoVal, cialoList, cialoApply / cialoDrop, cialoDelta', () => {
  assert.equal(L.cialoVal('masa', ' 72,45 '), 72.5); assert.equal(L.cialoVal('udo', ''), null); assert.equal(L.cialoVal('talia', null), null);
  assert.match(L.cialoVal('masa', '7'), /Masa ciała: 25–300 kg/); assert.match(L.cialoVal('ramie', 'abc'), /Ramię: 10–100 cm/);
  assert.deepEqual(L.CIALO.map(x => x[0]), ['masa', 'talia', 'biodra', 'klatka', 'ramie', 'udo']);
  const rows = [{ data: '2026-11-20', masa: '72,5', talia: 81 }, { data: '2026-09-01', masa: 75 }, { data: '2026-11-01', talia: '83', masa: '' }, { data: 'zła', masa: 70 }];
  const l = L.cialoList(rows);
  assert.deepEqual(l.map(o => [o.date, o.masa, o.talia, o.udo]), [['2026-09-01', 75, null, null], ['2026-11-01', null, 83, null], ['2026-11-20', 72.5, 81, null]]);
  assert.deepEqual(L.cialoDelta(l, 'masa', '2026-11-23'), { now: 72.5, date: '2026-11-20', from: 75, since: '2026-09-01', d: -2.5 });
  assert.deepEqual(L.cialoDelta(l, 'talia', '2026-11-23', 4), { now: 81, date: '2026-11-20', from: 83, since: '2026-11-01', d: -2 });
  assert.equal(L.cialoDelta(l, 'udo', '2026-11-23'), null);
  assert.equal(L.cialoDelta(l, 'masa', '2026-11-23', 1).since, '2026-11-20', 'tylko jeden pomiar w oknie = bez zmiany');
  const up = L.cialoApply(rows, { date: '2026-11-20', masa: 72, talia: '', biodra: '', klatka: '', ramie: '', udo: 50 }, 'T');
  assert.equal(up.length, 4); assert.deepEqual(L.cialoList(up).pop(), { date: '2026-11-20', masa: 72, talia: null, biodra: null, klatka: null, ramie: null, udo: 50 });
  assert.deepEqual(L.cialoList(L.cialoDrop(rows, '2026-09-01')).map(o => o.date), ['2026-11-01', '2026-11-20']);
});

test('agOpenApi / agInstrukcja: opis API dla bota klienta (te same akcje co serwer)', () => {
  const C = require('./load-code')();
  const o = L.agOpenApi('https://script.google.com/macros/s/X/exec/');
  assert.equal(o.openapi, '3.1.0');
  assert.equal(o.servers[0].url, 'https://script.google.com/macros/s/X/exec');
  assert.deepEqual(o.components.securitySchemes.klucz, { type: 'apiKey', in: 'query', name: 'api' });
  assert.deepEqual(Object.keys(o.paths).map(p => p.slice(1)).sort(), Object.keys(C.AGENT_FNS).sort());     // każda akcja serwera opisana
  assert.ok(o.paths['/plan'].get && o.paths['/zapiszSerie'].post);
  Object.keys(C.AGENT_FNS).forEach(k => assert.equal(!!C.AGENT_FNS[k], !!o.paths['/' + k].get, k));          // GET tylko dla odczytu
  assert.deepEqual(o.paths['/zglos'].post.requestBody.content['application/json'].schema.required, ['temat', 'opis']);
  const t = L.agInstrukcja('https://x/exec', 'Marcin');
  assert.match(t, /Klient: Marcin/); assert.match(t, /zaproponuj/); assert.match(t, /\?api=KLUCZ/);
  assert.ok(!/sz_[0-9a-f]{8}/.test(t));                                                                   // bez klucza
  assert.deepEqual(JSON.parse(JSON.stringify(C.AG_TOOLS)), L.AG_READ.concat(L.AG_WRITE));                       // czat w panelu ma te same akcje i opisy
});

test('sekcje jednostki: sectionOf i sectionRuns (bez sortowania, jedna sekcja = bez nagłówków, obwód w jednej sekcji)', () => {
  const E = (order, prio, section, x) => Object.assign({ order, prio, section }, x || {});
  assert.deepEqual([E(1, 'A', ''), E(2, 'K', ''), E(3, 'K', 'R'), E(4, 'B', 'g'), E(5, 'K', '', { own: true })].map(L.sectionOf), ['G', 'K', 'R', 'G', 'G']);
  assert.deepEqual(L.sectionRuns([E(1, 'A', ''), E(2, 'B', '')]), []);                           // stary plan: bez nagłówków
  assert.deepEqual(L.sectionRuns([E(1, 'K', 'K'), E(2, 'K', '')]), []);                          // jedna sekcja K: też bez
  assert.deepEqual(L.sectionRuns([E(1, 'K', ''), E(2, 'A', ''), E(3, 'K', '')]), []);            // stary plan z K bez pola sekcja: wygląda jak dotąd
  const r = L.sectionRuns([E(1, 'K', 'R'), E(2, 'K', 'R'), E(3, 'A', ''), E(4, 'K', ''), E(5, 'B', '')]);
  assert.deepEqual(r.map(x => [x.sec, x.name, x.orders]), [['R', 'Rozgrzewka', [1, 2]], ['G', 'Główne', [3]], ['K', 'Korekcyjne', [4]], ['G', 'Główne', [5]]]);   // kolejność planu, nagłówek przy zmianie
  const c = L.sectionRuns([E(1, 'K', 'R'), E(2, 'B', '', { circuit: 'A' }), E(3, 'K', '', { circuit: 'A' })]);
  assert.deepEqual(c.map(x => x.orders), [[1], [2, 3]]);                                           // obwód nie dzieli się na sekcje
});

test('sekcja Rozgrzewka poza tonażem w aplikacji: volLogs i unitStats', () => {
  const plan = [{ week: 1, day: 'T1', order: 1, section: 'R' }, { week: 1, day: 'T1', order: 2, section: '' }];
  const logs = [{ tydzien: 1, jednostka: 'T1', nr_cw: 1 }, { tydzien: 1, jednostka: 'T1', nr_cw: 2 }, { tydzien: 2, jednostka: 'T1', nr_cw: 1 }];
  assert.deepEqual(L.volLogs(plan, logs).map(l => l.tydzien + '/' + l.nr_cw), ['1/2', '2/1']);
  const S = { 1: { wykonane: 'TAK', kg: 20, powt: 10 } };
  const st = L.unitStats([{ order: 1, sets: 1, reps: '10', section: 'R', prio: 'K' }, { order: 2, sets: 1, reps: '10', prio: 'A' }], () => S);
  assert.equal(st.ton, 200); assert.equal(st.done, 2);                                  // seria się liczy, tonaż tylko z Głównych
});

test('tempo: zapis, fazy, TUT i zdanie dla trybu prostego', () => {
  assert.deepEqual(['6-0-1-0', '31x1', ' 2 0 2 0 ', 'X010', '', 30].map(v => L.tempoNorm(v).t), ['6010', '31X1', '2020', '', '', '0030']);
  assert.equal(L.tempoTxt('31X1'), '3-1-X-1');
  assert.equal(L.tempoSec('31X1'), 6);                                     // X = 1 s
  assert.deepEqual(['8', '6-8', '8/str', '1+1', '30 s', '', 'max'].map(L.tempoReps), [8, 8, 16, 2, 0, 0, 0]);
  assert.equal(L.tempoTut('6010', '8'), 56);
  assert.deepEqual(L.tempoPhases('31X1').map(f => f.v + ' ' + f.s), ['3 w dół', '1 pauza dół', 'X wybuchowo', '1 pauza góra']);
  assert.equal(L.tempoSay('6010'), 'Opuszczaj powoli, licząc do 6. W górę szybko i płynnie.');
  assert.equal(L.tempoSay('2020'), 'W dół w 2 s. W górę spokojnie, licząc do 2.');
  assert.equal(L.tutTxt(56), '56 s'); assert.equal(L.tutTxt(168), '2:48');
});

test('jednostka pominięta przez trenera: pasek tygodnia, domyślna jednostka, Tydzień, kalendarz miesiąca, raport bloku', () => {
  const list = [{ week: 12, day: 'T2', date: '2026-11-28', done: false, skip: 'regeneracja · przeniesiono do tyg. 12 T1 (29.11)' }, { week: 12, day: 'T1', date: '2026-11-29', done: false }];
  const d = L.weekDays(list, '2026-11-23', '2026-11-30');
  assert.deepEqual(d[5].items.map(i => [i.day, i.st, i.skip]), [['T2', 'skip', 'regeneracja · przeniesiono do tyg. 12 T1 (29.11)']]);   // nie „zaległa”
  assert.equal(d[6].items[0].st, 'late');
  assert.equal(L.pickUnit(list, '2026-11-28').day, 'T1');                          // dziś pominięta → następna
  assert.equal(L.pickUnit(list.slice(0, 1), '2026-11-28').day, 'T2');               // nic innego: i tak ją pokaż
  const w = L.weekSummary('2026-11-23', { units: list, plan: [{ week: 12, day: 'T2', sets: 3 }, { week: 12, day: 'T1', sets: 4 }], sets: [], sessions: [], ready: [], logs: [], notes: [], dates: {} });
  assert.deepEqual([w.units.plan, w.units.done, w.sets.plan], [1, 0, 4]);          // wypada z mianownika
  assert.deepEqual(w.units.skip, [{ day: 'T2', date: '2026-11-28', why: 'regeneracja · przeniesiono do tyg. 12 T1 (29.11)' }]);
  const m = L.monthSummary('2026-11', { units: list, sessions: [], sets: [], today: '2026-11-30' });
  const x = m.days.find(q => q.date === '2026-11-28');
  assert.equal(x.st, 'skip'); assert.equal(x.units[0].skip, list[0].skip); assert.equal(m.miss, 1);   // 29.11 niezrobiona, 28.11 nie
  const plan = [{ week: 12, day: 'T2', order: 1, name: 'Wyciskanie', prio: 'A', sets: 3, block: 'B3', date: '2026-11-28', uskip: 'regeneracja' },
    { week: 12, day: 'T1', order: 1, name: 'Przysiad', prio: 'A', sets: 4, block: 'B3', date: '2026-11-29' }];
  const b = L.blockReport({ plan, logs: [], sessions: [], ready: [], dates: {}, today: '2026-11-30' });
  assert.deepEqual([b[0].units, b[0].sets.plan, b[0].from], [{ plan: 1, done: 0 }, 4, '2026-11-29']);   // pominięta: poza jednostkami i seriami bloku
});

test('rpeCalc: PRO, kg na kolejną serię z RPE ostatniej serii i RPE z planu', () => {
  assert.deepEqual(L.rpeCalc(100, 5, 7, 8, 5, 100), { kg: 102.5, up: true });     // e1RM 126,7 → przy RPE 8 × 5: 102,7 → 102,5
  assert.deepEqual(L.rpeCalc(100, 5, 6, 8, 5, 100), { kg: 105, up: true });       // 107,7, ale najwyżej plan + 5% = 105
  assert.deepEqual(L.rpeCalc(50, 8, 9, 8, 8, 50), { kg: 47.5, up: false });       // za ciężko → lżej
  assert.equal(L.rpeCalc(100, 5, 8, 8, 5, 100), null);                            // trafione: bez podpowiedzi
  assert.equal(L.rpeCalc(100, 5, '', 8, 5, 100), null);                            // bez RPE nic (puste = brak danych)
  assert.equal(L.rpeCalc(100, 5, 7, '', 5, 100), null);                            // plan bez RPE
  assert.deepEqual(L.rpeCalc(100, 5, 7, 8, 5, 0), { kg: 102.5, up: true });       // plan bez kg: bez sufitu
});

test('okno tygodnia: pickUnit, winQueue, winInfo (kolejka, za mało dni, krótka i długa przerwa, powrót)', () => {
  const W = '2026-11-30', list = [{ week: 5, day: 'S1', title: 'A', date: '2026-12-01', done: true, win: W }, { week: 5, day: 'S3', title: 'C', date: '', win: W },
    { week: 5, day: 'S2', title: 'B', date: '', win: W }, { week: 6, day: 'S1', title: 'A', date: '', win: '2026-12-07' }, { week: 6, day: 'T1', title: 'Z trenerem', date: '2026-12-09' }];
  assert.deepEqual(L.winQueue(list, '2026-12-02').map(u => u.day), ['S2', 'S3']);                     // kolejność planu, nie wpisu
  assert.equal(L.pickUnit(list, '2026-12-02').day, 'S2');                                             // pierwsza niezrobiona z okna
  assert.deepEqual([L.pickUnit(list, '2026-12-08').week, L.pickUnit(list, '2026-12-08').day], [6, 'S1']);
  assert.equal(L.pickUnit(list, '2026-12-09').day, 'T1');                                             // stały dzień ma pierwszeństwo
  assert.deepEqual(L.winRange('2026-12-03'), { from: W, to: '2026-12-06' });
  assert.equal(L.winInfo(list, '2026-12-14'), null);
  const at = s => Date.parse(s), o = (last, now, a, b) => ({ last: at(last), lastDay: last.slice(0, 10), now: at(now), partsLast: a || [], partsNext: b || [] });
  let i = L.winInfo(list, '2026-12-02', o('2026-12-01T19:00', '2026-12-02T17:00', ['uda'], ['barki']));
  assert.deepEqual([i.n, i.done, i.left, i.days, i.next.day, i.items.map(x => x.day + (x.done ? '✓' : '') + (x.next ? '>' : ''))], [3, 1, 2, 5, 'S2', ['S1✓', 'S2>', 'S3']]);
  assert.equal(i.note, null);                                                                        // inne partie: bez uwagi o przerwie
  assert.deepEqual(L.winInfo(list, '2026-12-02', o('2026-12-01T19:00', '2026-12-02T17:00', ['uda'], ['uda', 'pośladki'])).note, { k: 'short', h: 22 });
  assert.deepEqual(L.winInfo(list, '2026-12-05', o('2026-12-01T19:00', '2026-12-05T10:00')).note, { k: 'few', left: 2, days: 2 });
  assert.deepEqual(L.winInfo(list.map(u => u.win === W ? Object.assign({}, u, { done: false, date: '' }) : u), '2026-12-03', o('2026-11-26T18:00', '2026-12-03T18:00')).note, { k: 'gap', d: 7 });
  assert.deepEqual(L.winInfo(list, '2026-12-02', o('2026-11-15T18:00', '2026-12-02T18:00')).note, { k: 'back', d: 17 });
});

// Sufit podpowiedzi ciężaru od kg z planu (29.11.2026): zgłoszenie Damiana, Push Press tyg. 12 T1 (plan 95 kg bez %, podpowiedź 95 → 97,5 → 100 → 102,5).
// Test odgrywa serie po kolei i sprawdza, co aplikacja proponuje po każdej ocenie.
const sugSeq = (sets, o) => sets.map((x, i) => {
  const rows = sets.slice(0, i + 1).map(([kg, rate, rpe]) => ({ kg, rate, done: true, rpe: rpe === undefined ? L.RATE[rate].rpe : rpe })).concat([{ kg: '', rate: '', done: false }]);
  const s = L.sugOly(rows, i, o); return s && s.kg;
});
const capO = (plan, c, x) => Object.assign({ cap: c.cap, kgMode: c.kg, noUp: c.plan, plan }, x || {});
test('sufitNorm i ceilOf: sufit zawsze od kg z planu', () => {
  assert.deepEqual(['', 'plan', 'P', '0', '+5', '5 kg', '2,5', 7.3, '25', 'abc', -1].map(v => L.sufitNorm(v).v === undefined ? 'err' : L.sufitNorm(v).v), ['', 'plan', 'plan', 'plan', 5, 5, 2.5, 7.5, 'err', 'err', 'err']);
  assert.deepEqual(L.ceilOf(95, { kg: 5, frac: 0.05 }), { cap: 100, kg: true, plan: false });            // sufit_kg ma pierwszeństwo
  assert.deepEqual(L.ceilOf(95, { frac: 0.05 }), { cap: 97.5, kg: false, plan: false });                // bez % i bez sufit_kg: plan × 1,05 (dawniej bez limitu)
  assert.equal(L.ceilOf(70, { pct: 0.7, frac: 0.05 }).cap, L.olyCap(70, 0.7, 0.05));                    // z %: jak dotąd
  assert.deepEqual(L.ceilOf(95, { kg: 5, row: 'plan' }), { cap: 95, kg: false, plan: true });           // Plan „sufit” = plan: bez dokładania
  assert.deepEqual(L.ceilOf(95, { kg: 5, row: '2,5' }), { cap: 97.5, kg: true, plan: false });          // liczba w Planie: tylko to ćwiczenie
  assert.equal(L.ceilOf(95, { kg: 5, weak: true }).cap, 95);                                            // słaba dyspozycja = plan
  assert.equal(L.ceilOf('BW', { kg: 5 }), null);
});
test('sugOly z sufitem: odtworzenie 29.11 i 19.11, klient z 5% bez zmian', () => {
  // 29.11, sufit_kg 5: po 95🟢 i 97,5🟢 +2,5, po 100🟢 dalej 100 (nie 102,5), seria ponad sufitem wraca do 100
  const c = L.ceilOf(95, { kg: 5, frac: 0.05 });
  assert.deepEqual(sugSeq([[95, 'L'], [97.5, 'L'], [100, 'L'], [102.5, 'L']], capO(95, c)), [97.5, 100, 100, 100]);
  // 19.11 (plan 92,5, sufit 97,5): 100🟢 ponad sufit → 97,5; po 105🟡 → plan 92,5
  const c2 = L.ceilOf(92.5, { kg: 5 });
  assert.deepEqual(sugSeq([[100, 'L'], [102.5, 'L'], [105, 'S']], capO(92.5, c2)), [97.5, 97.5, 92.5]);
  // bez sufit_kg i bez % (PRO, wariant b): zwykłe 🟢 zostaje na planie, dalej najwyżej 97,5
  const c0 = L.ceilOf(95, { frac: 0.05 });
  assert.deepEqual(sugSeq([[95, 'L'], [95, 'L', 6.5], [97.5, 'L', 6.5]], capO(95, c0)), [95, 97.5, 97.5]);
  // Plan „sufit” = plan: 🟢 nie dokłada
  const cp = L.ceilOf(95, { kg: 5, row: 'plan' });
  const s = L.sugOly([{ kg: 95, rate: 'L', done: true, rpe: 7 }, { kg: '', done: false }], 0, capO(95, cp));
  assert.equal(s.kg, 95); assert.match(s.txt, /bez dokładania/);
  // klient z sufit_oly 5% i % w planie (bez sufit_kg): jak przed zmianą
  const co = L.ceilOf(70, { pct: 0.7, frac: 0.05 });
  assert.deepEqual(sugSeq([[70, 'L', 6.5], [72.5, 'L', 6.5], [75, 'L', 6.5]], capO(70, co)), [72.5, 75, 75]);
  assert.deepEqual(sugSeq([[70, 'L', 6.5], [72.5, 'L', 6.5], [75, 'L', 6.5]], { cap: L.olyCap(70, 0.7, 0.05), plan: 70 }), [72.5, 75, 75]);
});
test('rpeCalc z sufitem dnia i ceilLocked', () => {
  assert.deepEqual(L.rpeCalc(100, 5, 6, 8, 5, 100, 102.5), { kg: 102.5, up: true });     // 107,7 → najwyżej sufit 102,5
  assert.equal(L.rpeCalc(100, 5, 6, 8, 5, 100, 100), null);                               // sufit = plan (po 🟡 albo „plan”): bez podpowiedzi w górę
  assert.deepEqual(L.rpeCalc(100, 5, 6, 8, 5, 100), { kg: 105, up: true });               // bez sufitu: dawne plan + 5%
  assert.equal(L.ceilLocked([{ done: true, rpe: 7 }, { done: true, rpe: 7 }]), false);
  assert.equal(L.ceilLocked([{ done: true, rpe: 7 }, { done: true, rpe: 8 }]), true);
  assert.equal(L.ceilLocked([{ done: true, fail: true, rpe: '' }]), true);
  assert.equal(L.ceilLocked([{ done: false, rpe: 9 }]), false);
});

test('byPos (Plan „kolejnosc”, 29.11): pos przed order, bez pos = order; „Skróć trening” tnie B od końca wg pozycji', () => {
  assert.deepEqual([{ order: 2 }, { order: 51, pos: 1 }, { order: 1, pos: 2 }, { order: 3 }].sort(L.byPos).map(r => r.order), [51, 1, 2, 3]);
  const ex = (order, pos, prio) => ({ order, pos, prio, sets: 3, done: 0, reps: '10', name: 'E' + order });
  const plan = L.cutPlan([ex(1, 2, 'B'), ex(2, 3, 'A'), ex(9, 1, 'B')], 1);
  assert.equal(plan.cuts[0].order, 1, 'ostatnie B na ekranie (nr 1, pozycja 2) tnie się pierwsze');
});

test('zakres powtórzeń, łatwiejsza wersja i rodzaj obciążenia (30.11.2026)', () => {
  // zakres: „8-12” / „8–12” → granice; liczba, kompleks, „/str”, czas i odwrócony zakres → null
  assert.deepEqual(L.repRange('8-12'), { lo: 8, hi: 12 });
  assert.deepEqual(L.repRange(' 6 – 8 '), { lo: 6, hi: 8 });
  ['8', '1+1', '8/str', '30 s', '12-8', '', null].forEach(v => assert.equal(L.repRange(v), null, String(v)));
  // podwójna progresja: +2,5 kg dopiero, gdy każda seria doszła do górnej granicy (światła bez znaczenia)
  const src = [{ order: 1, name: 'Wiosłowanie', sets: 3, reps: '8-12', kg: 22, prio: 'B' }];
  const s = (reps, rpe, x) => Object.assign({ kg: 22, reps, rpe }, x || {});
  assert.equal(L.nextUnit(src, { 1: [s(12, 9), s(12, 9), s(12, 8)] }, null)[0].kg, 22.5);
  assert.equal(L.nextUnit(src, { 1: [s(12, 7), s(11, 7), s(12, 7)] }, null)[0].kg, 22, 'jedna seria poniżej 12');
  assert.equal(L.nextUnit(src, { 1: [s(12, 7), s(12, null, { fail: true })] }, null)[0].kg, 22);
  assert.equal(L.nextUnit(src, { 1: [s(12, 7), s(12, 7, { easy: true })] }, null)[0].kg, 22, 'łatwiejsza wersja = bez podwyżki');
  assert.equal(L.nextUnit([Object.assign({}, src[0], { reps: '10' })], { 1: [s(10, 7, { easy: true })] }, null)[0].kg, 22);
  // łatwiejsza wersja: Log „A → B | łatwiej” od serii n; zwykła zamiana się nie liczy
  assert.ok(L.isEasySwap('Pompki → Pompki na kolanach | łatwiej'));
  assert.ok(!L.isEasySwap('Przysiad → Leg press | Ból'));
  const z = 'Pompki → Pompki na kolanach | łatwiej';
  assert.deepEqual(L.easyFromLogs({ 1: { zamiana: '' }, 3: { zamiana: z }, 4: { zamiana: z }, D1: { zamiana: z } }), { to: 'Pompki na kolanach', from: 3 });
  assert.equal(L.easyFromLogs({ 1: { zamiana: 'Pompki → Dipy | Sprzęt zajęty' } }), null);
  const e = { to: 'Pompki na kolanach', from: 3 };
  assert.deepEqual(['R1', 1, 2, 3, '4', 'D1'].map(k => L.easySet(e, k)), [false, false, false, true, true, true]);
  assert.equal(L.easySet(null, 3), false);
  // rodzaj obciążenia: kg / BW / guma (tekst, bez tonażu)
  assert.deepEqual([80, '80', 'BW', 'bw', 'guma', 'guma czerwona', 'Guma: zielona', ''].map(L.loadKind), ['kg', 'kg', 'bw', 'bw', 'band', 'band', 'band', 'kg']);
  assert.deepEqual(['guma czerwona', 'Guma: zielona', 'guma', 'BW'].map(L.bandOf), ['czerwona', 'zielona', '', '']);
  assert.equal(L.loadKg('bw', '80'), 'BW');
  assert.equal(L.loadKg('band', ' czerwona '), 'guma czerwona');
  assert.equal(L.loadKg('band', 'guma czerwona'), 'guma czerwona');
  assert.equal(L.loadKg('band', ''), 'guma');
  assert.equal(L.loadKg('kg', '22,5'), '22,5');
  assert.ok(L.loadKg('band', 'x'.repeat(40)).length <= L.KG_TXT);
  assert.equal(L.num('guma czerwona'), 'guma czerwona', 'tekst zostaje tekstem (bez tonażu)');
  // masa ciała w seriach (4.12): plan bez kg → BW z wyboru klienta albo z ostatniego razu
  assert.equal(L.bwPlan(80, true, true), 80, 'liczba z planu zostaje');
  assert.equal(L.bwPlan('guma czerwona', true), 'guma czerwona');
  assert.equal(L.bwPlan('', undefined, false), '');
  assert.equal(L.bwPlan('', undefined, true), 'BW', 'ostatnio BW');
  assert.equal(L.bwPlan('', true, false), 'BW', 'wybór klienta');
  assert.equal(L.bwPlan('', false, true), '', 'klient wybrał kg');
  assert.equal(L.bwPlan('BW', undefined, false), 'BW');
  assert.equal(L.bwPlan('BW', false), '', 'BW z planu, klient woli kg');
  assert.deepEqual(['', null, 'BW', 80, 'guma'].map(L.bwSwitch), [true, true, true, false, false]);
  // 5.12: plan bez kg i nic nie wiadomo → BW domyślnie (Bulgarian Split Squat); ostatnio liczba → kg
  assert.equal(L.bwPlan('', undefined, '', true), 'BW', 'bez historii → domyślnie BW');
  assert.equal(L.bwPlan('', undefined, 'kg', true), '', 'ostatnio z kg → kg');
  assert.equal(L.bwPlan('', undefined, 'bw', false), 'BW');
  assert.equal(L.bwPlan('', false, '', true), '', 'wybór klienta wygrywa');
  assert.equal(L.bwPlan(20, undefined, '', true), 20);
  assert.deepEqual([['B', '10/str'], ['A', '8'], ['K', '15'], ['B', '30 s'], ['B', '20 m'], ['B', '10 min']].map(([p, r]) => L.bwDefault(p, r)),
    [true, true, false, true, false, false]);
});

test('omówienie filmu głosem (8.12): omMime, omAdd (łączenie przewinięć, limit), omState (pozycja filmu w chwili głosu), omLabel, omParse', () => {
  assert.equal(L.omMime(m => m === 'audio/webm;codecs=opus'), 'audio/webm;codecs=opus');
  assert.equal(L.omMime(m => /mp4/.test(m)), 'audio/mp4');                                   // Safari: AAC w MP4 przed Opus
  assert.equal(L.omMime(() => { throw new Error('x'); }), '');
  assert.deepEqual(['audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg'].map(L.omExt), ['.m4a', '.webm', '.ogg']);
  const ev = [];
  L.omAdd(ev, { t: 0, k: 'rate', r: 1 }); L.omAdd(ev, { t: 0, k: 'pause', at: 1.234 });
  [0.5, 0.6, 0.7, 0.75].forEach((t, i) => L.omAdd(ev, { t, k: 'seek', at: 2 + i }));                  // suwak: jeden ruch co 0,3 s
  L.omAdd(ev, { t: 0.9, k: 'seek', at: 6 });
  assert.deepEqual(ev.filter(e => e.k === 'seek'), [{ t: 0.5, k: 'seek', at: 5 }, { t: 0.9, k: 'seek', at: 6 }]);
  assert.equal(ev[1].at, 1.23);
  L.omAdd(ev, { t: 1, k: 'play', at: 6, r: 0.5 });
  L.omAdd(ev, { t: 1.1, k: 'rate', r: 0.5 });                                                       // to samo tempo: bez nowego ruchu
  L.omAdd(ev, { t: 3, k: 'rate', r: 1 });
  L.omAdd(ev, { t: 4, k: 'draw', i: { k: 'line', c: 0, w: 4, t: 7.5, d: 1.5, p: [[0, 0], [1, 1]] } });
  L.omAdd(ev, { t: 5, k: 'pause', at: 8 });
  assert.deepEqual(ev.map(e => e.k), ['rate', 'pause', 'seek', 'seek', 'play', 'rate', 'draw', 'pause']);
  assert.deepEqual(L.omState(ev, 0.2), { at: 1.23, paused: true, r: 1, items: [] });
  assert.equal(L.omState(ev, 0.95).at, 6);
  assert.deepEqual(L.omState(ev, 2), { at: 6.5, paused: false, r: 0.5, items: [] });             // ½×: sekunda głosu = pół sekundy filmu
  assert.equal(L.omState(ev, 4).at, 8);                                                             // od 3 s tempo 1×: 7 + 1
  assert.equal(L.omState(ev, 4).items.length, 1);
  assert.deepEqual(L.omState(ev, 9), { at: 8, paused: true, r: 1, items: ev[6].i ? [ev[6].i] : [] });
  assert.equal(L.omState(ev, 4, 7.6).at, 7.6);                                                     // koniec filmu
  assert.ok(Math.abs(L.omState(ev, 4, 7.6, true).at - 0.4) < 1e-9);                                // pętla
  const und = ev.concat([{ t: 6, k: 'undo' }]), clr = ev.concat([{ t: 6, k: 'seek', at: 9.5 }, { t: 6.1, k: 'clear' }]);
  assert.equal(L.omState(und, 7).items.length, 0);
  assert.equal(L.omState(clr, 7).items.length, 1, 'rysunek z 7,5 s (widać 1,5 s) nie jest widoczny w 9,5 s, więc „usuń z tej chwili” go nie zdejmuje');
  const vis = ev.concat([{ t: 6, k: 'seek', at: 7.6 }, { t: 6.5, k: 'clear' }]);
  assert.equal(L.omState(vis, 7).items.length, 0);
  // limit ruchów
  const full = []; for (let i = 0; i < L.OM.ev; i++) assert.ok(L.omAdd(full, { t: i, k: i % 2 ? 'pause' : 'seek', at: i }));
  assert.equal(L.omAdd(full, { t: 1e4, k: 'pause', at: 1 }), false); assert.equal(full.length, L.OM.ev);
  assert.deepEqual(L.omLabel({ k: 'pause', at: 12.34 }), ['pause', 'pauza na 0:12,3']);
  assert.deepEqual(L.omLabel({ k: 'rate', r: 0.25 }), ['', 'tempo ¼×']);
  assert.deepEqual(L.omLabel({ k: 'draw', i: { k: 'text', s: 'kolana' } }), ['edit', 'rysunek: napis „kolana”']);
  assert.deepEqual(L.omLabel({ k: 'play', at: 61, r: 0.5 }), ['play', 'odtwarzanie od 1:01,0, ½×']);
  assert.equal(L.omParse(''), null); assert.equal(L.omParse('{zle'), null); assert.equal(L.omParse('{"f":"a","dur":0}'), null);
  assert.deepEqual(L.omParse('{"v":1,"f":"abc","dur":12.5,"mime":"audio/mp4","at":"2026-12-08T20:00:00Z","ev":[{"t":0,"k":"pause","at":1}]}'),
    { f: 'abc', dur: 12.5, mime: 'audio/mp4', at: '2026-12-08T20:00:00Z', ev: [{ t: 0, k: 'pause', at: 1 }] });
});

test('rysunki trenera (30.11): rysNorm, rysAt, kąty, prosta / okrąg z odręcznej kreski, linie w komentarzach', () => {
  const n = L.rysNorm(JSON.stringify({ v: 1, items: [{ k: 'vert', t: 2.04, p: [[0.5, 0.8], [0.6, 0.7], [0, 0]] }, { k: 'circle', t: 4, d: 0, p: [[0.5, 0.5], [0.6, 0.5]] }, { k: 'pen', p: [[0.1, 0.1]] }] })).items;
  assert.deepEqual(n.map(x => [x.k, x.t, x.d, x.p.length]), [['vert', 2, 1.5, 2], ['circle', 4, 0, 2]]);
  assert.deepEqual(L.rysNorm('zle').items, []); assert.equal(L.rysText(''), '');
  // widoczność: od chwili t przez d sekund, d = 0 do końca filmu
  assert.deepEqual(L.rysAt(n, 1.9).map(x => x.k), []);
  assert.deepEqual(L.rysAt(n, 2).map(x => x.k), ['vert']);
  assert.deepEqual(L.rysAt(n, 3.6).map(x => x.k), []);
  assert.deepEqual(L.rysAt(n, 99).map(x => x.k), ['circle']);
  assert.deepEqual(L.rysTimes(n.concat(n)), [2, 4]);
  assert.equal(L.rysAngle([0, -1], [0, 0], [1, 0]), 90);
  assert.equal(L.rysAngle([-1, 0], [0, 0], [1, 0]), 180);
  assert.equal(L.rysVert([0, 0], [1, -1]), 45);
  assert.equal(L.rysVert([0, 0], [0, -1]), 0);
  // narysuj i przytrzymaj: prawie prosta → linia, zamknięta pętla → okrąg, zygzak → bez zmiany
  const line = Array.from({ length: 20 }, (_, i) => [i * 10, i * 5 + (i % 2)]);
  assert.equal(L.rysSnap(line).k, 'line');
  const circ = Array.from({ length: 37 }, (_, i) => [100 + 50 * Math.cos(i / 36 * 2 * Math.PI), 100 + 50 * Math.sin(i / 36 * 2 * Math.PI)]);
  const c = L.rysSnap(circ); assert.equal(c.k, 'circle'); assert.ok(Math.abs(c.p[0][0] - 100) < 3 && Math.abs(Math.hypot(c.p[1][0] - c.p[0][0], c.p[1][1] - c.p[0][1]) - 50) < 3);
  assert.equal(L.rysSnap([[0, 0], [50, 50], [100, 0], [150, 50], [200, 0]]), null);
  assert.deepEqual(L.rysThumbs(10, 5), [1, 3, 5, 7, 9]); assert.deepEqual(L.rysThumbs(0, 5), []);
  assert.equal(L.rysTxt(72.34), '1:12,3');
  // komentarze: rysunek bez linii tekstu w tej chwili dostaje linię „✎ rysunek trenera”, sam rysunek też jest komentarzem
  const log = (seria, kom, rys) => ({ id: 'a|3|A|1|' + seria, tydzien: 3, jednostka: 'A', nr_cw: 1, cwiczenie: 'Przysiad', seria, data: '2026-11-30', komentarz_trenera: kom, film_link: 'https://drive.google.com/file/d/x', rysunki: rys });
  const r = JSON.stringify({ v: 1, items: [{ k: 'line', t: 1.2, p: [[0, 0], [1, 1]] }, { k: 'angle', t: 3, p: [[0, 0], [0.5, 0.5], [1, 0]] }] });
  const cn = L.coachNotes([log(1, '0:03,0 kolana na zewnątrz', r), log(2, '', r), log(3, 'Dobrze.', '')], []);
  const s1 = cn.find(x => x.set === '1'), s2 = cn.find(x => x.set === '2'), s3 = cn.find(x => x.set === '3');
  assert.deepEqual(s1.lines.map(l => [l.t, l.txt]), [['0:03,0', 'kolana na zewnątrz'], ['0:01,2', '✎ rysunek trenera']]);
  assert.equal(s1.rys.length, 2); assert.equal(s2.lines.length, 2); assert.ok(!s3.rys);
});

test('strony L/P („/str”): perSide, sidesOf, sidesTxt, tonReps, tonaż jednostki', () => {
  assert.deepEqual(['8/str', '30 s/str', '8 na stronę', '8', '6-8', ''].map(L.perSide), [true, true, true, false, false, false]);
  assert.deepEqual(L.sidesOf('L10 P8'), { l: 10, p: 8 }); assert.deepEqual(L.sidesOf('L 32,5 / P 30'), { l: 32.5, p: 30 }); assert.equal(L.sidesOf('10'), null);
  assert.equal(L.sidesTxt(10, '8'), 'L10 P8'); assert.equal(L.sidesTxt('32,5', 30), 'L32,5 P30'); assert.equal(L.sidesTxt('', 8), '');
  assert.equal(L.sidesShow('L10 P8'), 'L10 / P8'); assert.equal(L.sidesShow(''), '');
  assert.equal(L.tonReps({ powt: 8, strony: 'L10 P8' }, '10/str'), 18);   // L + P
  assert.equal(L.tonReps({ powt: 10 }, '10/str'), 20);                    // stary wpis przy „/str”: liczba na stronę
  assert.equal(L.tonReps({ powt: 5 }, '5'), 5);
  assert.equal(L.tonReps({ powt: 3, typ: 'FAIL' }, '3'), 0);              // ✖ poza tonażem (15.12)
  assert.equal(L.tonReps({ powt: 3, typ: 'DROP+FAIL' }, '3'), 0);
  const sets = L.doneSets([{ tydzien: 1, jednostka: 'T1', nr_cw: 1, seria: 1, kg: 20, powt: 8, strony: 'L10 P8', wykonane: 'TAK', data: '2026-11-30' }],
    [{ week: 1, day: 'T1', order: 1, name: 'Wykroki', reps: '10/str' }]);
  assert.equal(sets[0].reps, 8); assert.equal(sets[0].tr, 18);           // e1RM ze słabszej strony, tonaż z obu
  assert.equal(L.weeklyTonnage(sets, '2026-11-30', 1)[0].ton, 360);
});

test('dystans („20 m”, od 1.12): serie się liczą, metry nie wchodzą do tonażu, siły ani rekordów', () => {
  const plan = [{ week: 1, day: 'S1', order: 1, name: 'Single-Arm Farmer Carry', prio: 'A', reps: '20 m/str', kg: 28 },
    { week: 1, day: 'S1', order: 2, name: 'Przysiad', prio: 'A', reps: '5', kg: 100 }];
  const lg = (nr, s, kg, powt, cw, x) => Object.assign({ tydzien: 1, jednostka: 'S1', data: '2026-11-30', nr_cw: nr, cwiczenie: cw, seria: s, kg, powt, rpe: 8, wykonane: 'TAK', typ: '' }, x || {});
  const sets = L.doneSets([lg(1, 1, 28, '20', 'Single-Arm Farmer Carry', { strony: 'L20 P20' }), lg(2, 1, 100, '5', 'Przysiad')], plan);
  assert.equal(sets[0].timed, true); assert.equal(sets[1].timed, false);
  assert.equal(L.weeklyTonnage(sets, '2026-11-30', 1)[0].ton, 500, 'tylko przysiad');
  assert.deepEqual(L.strengthSeries(sets, 'Single-Arm Farmer Carry'), []);
  assert.deepEqual(L.records(sets).map(r => r.name), ['Przysiad']);
});

test('pkUrl / pkMsg: wiadomość z linkiem i stroną „Pierwsze kroki” (PR 7 przeglądu, 1.12)', () => {
  const link = 'https://example.com/trening/?k=kbbbbbbbbbb2';
  assert.equal(L.pkUrl(link), 'https://example.com/trening/pierwsze-kroki.html', 'strona bez klucza w adresie');
  assert.equal(L.pkUrl('https://example.com/trening/index.html?k=x#plan'), 'https://example.com/trening/pierwsze-kroki.html');
  assert.equal(L.pkUrl('to nie link'), '');
  const m = L.pkMsg('Bartek Nowak', link).split('\n');
  assert.equal(m[0], 'Cześć Bartek! Twój link do aplikacji treningowej:', 'tylko pierwsze imię');
  assert.equal(m[1], link);
  assert.match(m[3], /ekran główny.*serię.*film/);
  assert.equal(m[4], 'https://example.com/trening/pierwsze-kroki.html');
  assert.match(L.pkMsg('', link), /^Cześć! Twój link/);
  assert.doesNotMatch(m[4], /k=/, 'klucz tylko w linku klienta');
});

// Grafiki od Antigravity (AGENTS.md, sekcja 5, od 2.12): w web/img/ tylko SVG / WebP do 200 KB, SVG bez skryptów,
// a animowany SVG ma wersję dla „ogranicz ruch”. Folder może jeszcze nie istnieć, wtedy test nic nie sprawdza.
test('grafiki w web/img: format, rozmiar ≤ 200 KB, SVG bez skryptów, animacja z prefers-reduced-motion', () => {
  const fs = require('node:fs'), path = require('node:path'), dir = path.join(__dirname, '../web/img');
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir, { recursive: true })) {
    const p = path.join(dir, String(f));
    if (fs.statSync(p).isDirectory()) continue;
    assert.match(String(f), /^[a-z0-9\-/]+\.(svg|webp|mp4)$/, f + ': tylko .svg / .webp / .mp4, małe litery bez polskich znaków');
    if (/\.mp4$/.test(f)) assert.ok(fs.existsSync(p.replace(/mp4$/, 'webp')), f + ': film bez nieruchomego rysunku .webp o tej samej nazwie');
    assert.ok(fs.statSync(p).size <= 200 * 1024, f + ': więcej niż 200 KB');
    if (!/\.svg$/.test(f)) continue;
    const s = fs.readFileSync(p, 'utf8');
    assert.doesNotMatch(s, /<script|\son[a-z]+\s*=|javascript:/i, f + ': SVG bez skryptów');
    if (/@keyframes|<animate/i.test(s)) assert.match(s, /prefers-reduced-motion/, f + ': animacja bez prefers-reduced-motion');
  }
});

// szkielet ruchu (PR 4a): syntetyczna sylwetka z boku, punkty w ułamku obrazu 1000 × 1000
const poseLm = (knee, trunk, vis) => {               // biodro w (0,5; 0,5), udo poziomo w przód przy kolanie 90°
  const lm = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.1 }));
  const r = d => d * Math.PI / 180, hip = [0.5, 0.5], kneeP = [0.7, 0.5];
  const sh = [hip[0] + 0.3 * Math.sin(r(trunk)), hip[1] - 0.3 * Math.cos(r(trunk))];
  const a = r(knee), ank = [kneeP[0] - 0.2 * Math.cos(a), kneeP[1] + 0.2 * Math.sin(a)];   // kąt w kolanie między udem (w tył) i podudziem
  [[11, sh], [23, hip], [25, kneeP], [27, ank], [31, [ank[0] + 0.05, ank[1]]]].forEach(([i, q]) => { lm[i] = { x: q[0], y: q[1], z: -0.1, visibility: vis === undefined ? 0.95 : vis }; lm[i + 1] = { x: q[0], y: q[1], z: 0.1, visibility: 0.3 }; });
  return lm;
};
test('szkielet: punkty, strona bliżej kamery, kąty kolana i tułowia', () => {
  assert.equal(L.poseKeep([]), null);
  const p = L.poseKeep(poseLm(90, 30));
  assert.equal(p.length, 10);
  assert.deepEqual(p[2], [0.5, 0.5, 0.95, -0.1]);                      // biodro L
  assert.equal(L.poseSide([{ t: 0, p }]), 'L');
  const a = L.poseAngles(L.poseJoints(p, 'L'), 1000, 1000);
  assert.equal(Math.round(a.knee), 90); assert.equal(Math.round(a.trunk), 30);
  // strona P niewidoczna (widoczność 0,3) = bez kątów
  assert.deepEqual(L.poseAngles(L.poseJoints(p, 'P'), 1000, 1000), { knee: null, trunk: null });
  // poprawka rysikiem: biodro przesunięte wyżej → kąt kolana inny, punkt pewny
  const fx = L.poseAngles(L.poseJoints(p, 'P', { h: [0.5, 0.5], s: [0.5, 0.2], k: [0.7, 0.5], a: [0.7, 0.7] }), 1000, 1000);
  assert.deepEqual([Math.round(fx.knee), Math.round(fx.trunk)], [90, 0]);
  // kąty w pikselach: film 1920 × 1080, punkty w ułamku nie dają tego samego kąta co kwadrat
  const w = L.poseAngles({ h: [0, 0, 1], k: [0.1, 0, 1], a: [0.1, 0.1, 1], s: [0, -0.1, 1] }, 1920, 1080);
  assert.equal(Math.round(w.knee), 90);
  assert.equal(Math.round(L.poseAngles({ h: [0, 0, 1], k: [0, 0, 1], a: [0, 0, 1], s: [0.1, -0.1, 1] }, 1920, 1080).trunk), 61);
});
test('szkielet: seria, wygładzenie, najniższe pozycje, linia do komentarza', () => {
  const ks = [170, 168, 150, 120, 95, 80, 82, 100, 130, 160, 171, 150, 110, 70, 90, 140, 170];
  const fr = ks.map((k, i) => ({ t: i / 10, p: L.poseKeep(poseLm(k, 20 + (170 - k) / 4)) }));
  fr.push({ t: 1.7, p: null });
  const s = L.poseSeries(fr, 'L', 1000, 1000, { 5: { h: [0.5, 0.45] } });
  assert.equal(s.length, 18); assert.equal(s[17].knee, null); assert.equal(s[5].fix, true);
  assert.notEqual(Math.round(s[5].knee), 80);                          // biodro poprawione → inny kąt w tej klatce
  const sm = L.poseSmooth(s, 'knee');
  assert.equal(sm[5], s[5].knee);                                       // poprawiona klatka bez wygładzania
  assert.equal(Math.round(sm[2]), 150);
  const lows = L.poseLows(s.map(r => r.knee), s.map(r => r.t));
  assert.equal(lows.length, 2); assert.equal(lows[1].i, 13); assert.equal(Math.round(lows[1].v), 70);
  assert.equal(L.poseAt(fr, 0.52), 5); assert.equal(L.poseAt(fr, 0.56), 6); assert.equal(L.poseAt(fr, 9), -1); assert.equal(L.poseAt([], 0), -1);
  assert.equal(L.poseLine(3.24, 78.4, 41.2), '0:03,2 kolano 78°, tułów 41° od pionu (szkielet)');
  assert.equal(L.poseLine(3.24, 78.4, null, { set: 1, knee: 92 }), '0:03,2 kolano 78° (szkielet; seria 1 najniżej: kolano 92°)');
  assert.equal(L.poseLine(1, null, null), '');
});

// ---------- frekwencja i tydzień bloku (3.12.2026, karta klienta w panelu) ----------
const attD = () => {
  // dziś = środa 18.11; tygodnie planu 1–3 od 2.11 (T1 pn, T2 czw), blok B1; zrobione: tyg. 1 T1, T2, tyg. 2 T1, tyg. 3 T1; tyg. 2 T2 opuszczona
  const plan = [], logs = [], sessions = [];
  ['2026-11-02', '2026-11-09', '2026-11-16'].forEach((mon, i) => [['T1', 0], ['T2', 3]].forEach(([day, off]) => {
    const w = i + 1, date = L.addDays(mon, off);
    plan.push({ week: w, day, order: 1, prio: 'A', date, block: 'B1', title: day });
    if (date <= '2026-11-18' && !(w === 2 && day === 'T2')) { logs.push({ tydzien: w, jednostka: day, nr_cw: 1, seria: 1, wykonane: 'TAK', zapisano: date + 'T10:00:00Z' }); sessions.push({ tydzien: w, jednostka: day, start: date + 'T09:00:00Z' }); }
  }));
  return { plan, logs, sessions };
};
test('attendance: zrobione ÷ (zrobione + zaległe), jeszcze nie zaległa nie obniża', () => {
  const a = L.attendance(attD(), '2026-11-18', 4);
  assert.equal(a.weeks.length, 4); assert.equal(a.weeks[3].mon, '2026-11-16');
  assert.deepEqual(a.weeks.map(w => [w.done, w.miss, w.wait]), [[0, 0, 0], [2, 0, 0], [1, 1, 0], [1, 0, 1]]);
  assert.equal(a.done, 4); assert.equal(a.due, 5); assert.equal(a.pct, 80); assert.equal(L.attLv(a.pct), 'lv-ok');
  assert.equal(L.attLv(59), 'lv-bad'); assert.equal(L.attLv(null), '');
});
test('attendance: zrobiona później liczy się w tygodniu zrobienia (Sesje.start, bez niej pierwsza seria)', () => {
  const d = attD(); d.logs.push({ tydzien: 2, jednostka: 'T2', nr_cw: 1, seria: 1, wykonane: 'TAK', zapisano: '2026-11-17T10:00:00Z' });
  const a = L.attendance(d, '2026-11-18', 4);
  assert.deepEqual(a.weeks.map(w => [w.done, w.miss]), [[0, 0], [2, 0], [1, 0], [2, 0]]); assert.equal(a.pct, 100);
});
test('attendance: okno tygodnia zaległe dopiero po niedzieli; bez daty, pominięta i własne osobno', () => {
  const d = attD();
  d.plan.push({ week: 3, day: 'S1', order: 1, prio: 'A', date: '2026-11-16', win: true, block: 'B1' },
    { week: 2, day: 'S1', order: 1, prio: 'A', date: '2026-11-09', win: true, block: 'B1' },
    { week: 4, day: 'T1', order: 1, prio: 'A', date: '', block: 'B1' },
    { week: 3, day: 'T3', order: 1, prio: 'A', date: '2026-11-17', uskip: 'regeneracja', block: 'B1' },
    { week: 3, day: 'W1', order: 1, prio: 'A', date: '2026-11-17', own: true },
    { week: 3, day: 'P1', order: 1, prio: 'A', date: '2026-11-18', led: true },
    { week: 3, day: 'W2', order: 1, prio: 'A', date: '2026-11-18', own: true });          // niezrobiony własny = nic
  d.logs.push({ tydzien: 3, jednostka: 'W1', nr_cw: 1, seria: 1, wykonane: 'TAK', zapisano: '2026-11-17T10:00:00Z' }, { tydzien: 3, jednostka: 'P1', nr_cw: 1, seria: 1, wykonane: 'TAK', zapisano: '2026-11-18T10:00:00Z' });
  const a = L.attendance(d, '2026-11-18', 4), w = a.weeks[3];
  assert.deepEqual([w.done, w.miss, w.wait, w.extra], [1, 0, 2, 2]);
  assert.deepEqual([a.weeks[2].miss, a.undated, a.skip, a.due], [2, 1, 1, 6]);
});
test('attendance i blockWeek: dawne fillDates_ (niezrobione bez daty = dziś) liczą się jak bez daty poza najwcześniejszym tygodniem', () => {
  const plan = [1, 2, 3].map(w => ({ week: w, day: 'A', order: 1, prio: 'A', date: '2026-11-18', block: 'B1' }));
  const a = L.attendance({ plan, logs: [], sessions: [] }, '2026-11-18', 2);
  assert.deepEqual([a.weeks[1].wait, a.undated, a.pct], [1, 2, null]);
  assert.deepEqual(L.blockWeek({ plan, logs: [], sessions: [] }, '2026-11-18'), { block: 'B1', w: 1, n: 3, week: 1 });
  plan.forEach(r => { r.date = ''; });                                                      // po poprawce fillDates_
  assert.deepEqual(L.blockWeek({ plan, logs: [], sessions: [] }, '2026-11-18'), { block: 'B1', w: 1, n: 3, week: 1 });
});
test('blockWeek: bieżący tydzień, start następnego bloku, blok skończony', () => {
  const d = attD();
  assert.deepEqual(L.blockWeek(d, '2026-11-18'), { block: 'B1', w: 3, n: 3, week: 3 });
  assert.deepEqual(L.blockWeek(d, '2026-11-25'), { block: 'B1', w: 3, n: 3, week: 3, ended: true });
  d.plan.push({ week: 4, day: 'T1', order: 1, prio: 'A', date: '2026-12-01', block: 'B2' }, { week: 5, day: 'T1', order: 1, prio: 'A', date: '2026-12-08', block: 'B2' });
  assert.deepEqual(L.blockWeek(d, '2026-11-25'), { block: 'B2', w: 1, n: 2, week: 4, start: '2026-12-01' });
  assert.deepEqual(L.blockWeek(d, '2026-12-02'), { block: 'B2', w: 1, n: 2, week: 4 });
  assert.deepEqual(L.blockWeek({ plan: d.plan.slice(-1), logs: [], sessions: [] }, '2026-11-18'), { block: 'B2', w: 1, n: 1, week: 5, start: '2026-12-08' });
  assert.equal(L.blockWeek({ plan: [], logs: [], sessions: [] }, '2026-11-18'), null);
});

test('draftMerge, draftPrune, draftText: autozapis szkiców w panelu', () => {
  const s1 = L.draftMerge({}, { 'kd|a': { text: 'x' }, 'kf|f': null }, 100);
  assert.deepEqual(s1, { 'kd|a': { v: { text: 'x' }, at: 100 } });                     // null = brak szkicu
  const s2 = L.draftMerge(s1, { 'kd|a': { text: 'x' }, 'pn|g': { text: 'y' } }, 200);
  assert.equal(s2['kd|a'].at, 100);                                                      // bez zmian: chwila zostaje
  assert.equal(s2['pn|g'].at, 200);
  assert.equal(L.draftMerge(s2, { 'kd|a': { text: 'xy' } }, 300)['kd|a'].at, 300);       // zmiana: nowa chwila
  assert.deepEqual(L.draftMerge(s2, {}, 300), {});                                       // zapisane / anulowane znika
  const h = 36e5;
  assert.deepEqual(Object.keys(L.draftPrune({ a: { v: 1, at: 0 }, b: { v: 1, at: 20 * h }, c: 'zły', d: { at: 'x', v: 1 } }, 25 * h, 24)), ['b']);
  assert.deepEqual(L.draftPrune(null, 0, 24), {});
  assert.equal(L.draftText('  ', ''), null);
  assert.equal(L.draftText('Dobrze ', 'Dobrze'), null);                                   // to samo co zapisane
  assert.equal(L.draftText('Nowe', 'Stare'), 'Nowe');
  assert.equal(L.draftText(undefined, 'x'), null);
});

test('cmpCands, cmpRange, cmpDrift: porównanie dwóch filmów w panelu', () => {
  const V = (o) => Object.assign({ id: 'ania', ex: 'Przysiad tylny', file: 'f', set: '1', week: 13, day: 'T1', at: '2026-11-30' }, o);
  const cur = V({ file: 'c', set: '3' });
  const vids = [cur, V({ file: 'u1', set: '1' }), V({ file: 'p1', set: '3', week: 12, at: '2026-11-23' }), V({ file: 'p2', set: '2', week: 11, at: '2026-11-16' }),
    V({ file: 'x', ex: 'Martwy ciąg', week: 12, at: '2026-11-23' }), V({ file: 'o', id: 'ola', week: 12, at: '2026-11-23' }), V({ file: 'n', set: '1', week: 14, at: '2026-12-02' }),
    V({ file: 'c', set: '3' })];
  const r = L.cmpCands(vids, cur);
  assert.deepStrictEqual(r.map(x => x.v.file + ':' + x.tag), ['p1:poprzedni', 'p2:', 'u1:ta jednostka', 'n:później']);   // bez innego ćwiczenia, klienta i tego samego filmu
  assert.deepStrictEqual(L.cmpCands(vids, V({ ex: ' przysiad TYLNY ', file: 'z' })).length, 6);
  assert.deepStrictEqual(L.cmpCands([], cur), []); assert.deepStrictEqual(L.cmpCands(vids, null), []);
  assert.deepStrictEqual(L.cmpRange(1.2, 0.4, 5, 3), { lo: -0.4, hi: 2.6 });
  assert.deepStrictEqual(L.cmpRange(0, 0, 4, 6), { lo: -0, hi: 4 });
  assert.ok(Math.abs(L.cmpDrift(2, 1.3, 1, 0.4) - (-0.1)) < 1e-9);
});

test('Historia na stronę (28.12): stary wpis z planu „/str” ma side, równe strony jedną liczbą, różne L10/P8', () => {
  const l = (w, s, x) => Object.assign({ id: 'a|' + w + '|S2|1|' + s, zapisano: '2026-12-0' + w + 'T10:0' + s + ':00Z', cwiczenie: 'Bulgarian Split Squat', tydzien: w, jednostka: 'S2', nr_cw: 1, seria: s, kg: '', powt: 10, rpe: 7, wykonane: 'TAK', typ: '' }, x);
  const plan = [1, 2, 3, 4].map(w => ({ week: w, day: 'S2', order: 1, reps: w === 4 ? '10' : '10/str' }));
  const logs = [l(1, 1), l(1, 2), l(2, 1, { strony: 'L10 P10' }), l(2, 2, { strony: 'L10 P8', powt: 8 }), l(3, 1, { kg: 24, powt: 8, strony: 'L10 P8' }), l(4, 1)];
  const h = L.exHistory(logs, 'Bulgarian Split Squat', 9, 'S2', 5, {}, plan);
  assert.deepEqual(h.map(u => [u.week, u.runs[0].reps, u.top.side, u.top.rt]), [[4, ['10'], undefined, undefined], [3, ['L10/P8'], true, 'L10/P8'], [2, ['10', 'L10/P8'], true, undefined], [1, ['10', '10'], true, undefined]]);
  assert.equal(L.lastTop(logs.slice(0, 2), 'Bulgarian Split Squat', 9, 'S2', plan).side, true);
  assert.equal(L.lastTop(logs.slice(0, 2), 'Bulgarian Split Squat', 9, 'S2').side, undefined);      // bez planu i bez Log.strony nie wiadomo
  const same = L.histBars(L.exHistory(logs.slice(0, 3), 'Bulgarian Split Squat', 9, 'S2', 5, {}, plan)); assert.deepEqual([same.same, same.side, same.max], [true, true, 10]);
  const mix = L.histBars(L.exHistory([logs[0], logs[5]], 'Bulgarian Split Squat', 9, 'S2', 5, {}, plan)); assert.deepEqual([mix.same, mix.side], [false, undefined]);   // 10 na stronę ≠ 10 razem
});

test('histBars: słupki do okna „Historia” dla ćwiczeń bez ciężaru i na czas', () => {
  const U = (date, kg, reps, rpe) => ({ date, day: 'T1', top: { kg, reps, rpe, ocena: '' } });
  // od najnowszej (jak exHistory) → słupki od najstarszej, światło z RPE
  const b = L.histBars([U('2026-11-28', 'BW', 8, 8), U('2026-11-21', 'BW', 7, 9), U('2026-11-14', 'BW', '6', '')]);
  assert.deepEqual(b.pts.map(p => [p.date, p.v, p.q]), [['2026-11-14', 6, ''], ['2026-11-21', 7, 'W'], ['2026-11-28', 8, 'S']]);
  assert.equal(b.same, false); assert.equal(b.max, 8);
  assert.equal(L.histBars([U('2026-11-28', 'BW', 8, 7), U('2026-11-21', 'BW', 8, 7)]).same, true);
  assert.equal(L.histBars([U('2026-11-28', 100, 5, 8), U('2026-11-21', 'BW', 8, 7)]), null);   // z ciężarem: linia siły
  assert.equal(L.histBars([U('2026-11-28', 'BW', 8, 7), { date: '2026-11-21', day: 'T1', top: null }]), null);   // jeden punkt = bez wykresu
  assert.equal(L.histBars([]), null);
  // na czas / dystans z ciężarem (26.12): równy dystans = słupki kg, różny = słupki dystansu z kg, wszystko równe = zdanie
  const kgs = L.histBars([U('2026-11-28', 70, 20, 8), U('2026-11-21', 60, 20, 7)], 'm');
  assert.deepEqual([kgs.by, kgs.reps, kgs.max, kgs.same, kgs.pts.map(p => p.v)], ['kg', 20, 70, false, [60, 70]]);
  const ms = L.histBars([U('2026-11-28', 60, 30, 8), U('2026-11-21', 70, 20, 7)], 'm');
  assert.deepEqual([ms.by, ms.same, ms.pts.map(p => [p.v, p.kg])], [undefined, false, [[20, 70], [30, 60]]]);
  const eq = L.histBars([U('2026-11-28', 60, 20, 8), U('2026-11-21', 60, 20, 7)], 'm'); assert.deepEqual([eq.same, eq.kg, eq.max], [true, 60, 20]);
});

// --- talerz z jednego dotknięcia i koniec toru (15.12.2026) ---
/** obraz syntetyczny: tło w pasy, ciemny talerz (elipsa) z jasną piastą i napisem, opcjonalnie ciemna podłoga pod talerzem */
const plateImg = (E, floor) => {
  const w = 360, h = 480, g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = Math.floor(y / 10) % 2 ? 110 : 140; if (floor && y > E.cy + E.a * 0.6) v = 40 + (x * 3 + y * 5) % 17;
    if (L.inEllipse(E, x, y)) { v = 30; if (L.inEllipse(Object.assign({}, E, { a: E.a / 4, b: E.b / 4 }), x, y)) v = 200; if (Math.abs(y - E.cy) < 3 && Math.abs(x - E.cx) < E.b * 0.6) v = 180; }
    g[y * w + x] = v + (x * 7 + y * 13) % 5;
  }
  return { g, w, h };
};
test('ellipseFit / plateFind / plateView: talerz z jednego dotknięcia, okrąg i elipsa z ukosa, kąt kamery', () => {
  const E = { cx: 120.3, cy: 95.7, a: 60, b: 38, ang: 1.45 }, f = L.ellipseFit(L.ellipsePts(E, 30));
  assert.ok(Math.abs(f.cx - E.cx) < 1e-6 && Math.abs(f.a - 60) < 1e-6 && Math.abs(f.b - 38) < 1e-6);
  assert.ok(Math.abs(Math.cos(2 * (f.ang - E.ang)) - 1) < 1e-9, 'kierunek dłuższej osi');
  assert.equal(L.ellipseFit([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4]]), null);    // prosta to nie elipsa
  const cases = [[{ cx: 180, cy: 300, a: 60, b: 60, ang: 0 }, false, [185, 320]],          // dotknięcie obok piasty
    [{ cx: 180, cy: 300, a: 60, b: 30, ang: Math.PI / 2 }, false, [178, 290]],              // mocno z ukosa
    [{ cx: 180, cy: 300, a: 60, b: 40, ang: 1.3 }, true, [190, 300]],                       // ciemna podłoga pod talerzem
    [{ cx: 180, cy: 300, a: 40, b: 35, ang: 0.4 }, true, [170, 295]]];
  cases.forEach(([E, floor, [x, y]]) => {
    const { g, w, h } = plateImg(E, floor), r = L.plateFind(g, w, h, x, y, 240);
    assert.ok(r, 'znaleziony ' + JSON.stringify(E));
    assert.ok(Math.hypot(r.cx - E.cx, r.cy - E.cy) <= 3, 'środek ' + r.cx.toFixed(1) + ',' + r.cy.toFixed(1));
    assert.ok(Math.abs(r.a - E.a) <= 3 && Math.abs(r.b - E.b) <= 3, `osie ${r.a.toFixed(1)} / ${r.b.toFixed(1)} vs ${E.a} / ${E.b}`);
    assert.ok(r.fit >= 0.7, 'kontrast ' + r.fit);
  });
  const flat = new Float32Array(100 * 100).fill(90);
  assert.equal(L.plateFind(flat, 100, 100, 50, 50, 45), null);                  // bez krawędzi = ręcznie
  const v = L.plateView({ a: 50, b: 50 * Math.cos(Math.PI / 6) });
  assert.equal(v.deg, 30); assert.ok(Math.abs(v.fix - 1 / Math.cos(Math.PI / 6)) < 1e-9); assert.ok(Math.abs(v.mpp - 0.0045) < 1e-9);
  assert.equal(L.plateView({ a: 50, b: 48 }).fix, 1);                             // 16°: w granicy błędu dopasowania, bez poprawki
  assert.ok(L.plateView({ a: 50, b: 20 }).warn);                                 // ponad 60°: ostrzeżenie, bez poprawki
});

test('trackEnd / trackTrim: upuszczenie odcięte, koniec po bezruchu, start od pierwszego ruchu', () => {
  const online = pts => { for (let n = 8; n <= pts.length; n++) { const r = L.trackEnd(pts.slice(0, n)); if (r) return Object.assign({ n }, r); } return null; };
  // rwanie, wstanie, 0,5 s nad głową, upuszczenie z 1,65 m (spadek swobodny)
  const dropAt = T => T < 3.4 ? SY.snatchAt(Math.min(T, 2.9)) : { x: -0.025, y: Math.max(0, 1.65 - 4.905 * (T - 3.4) * (T - 3.4)) };
  const d = SY.sample(dropAt, 4.5), r = online(d);
  assert.equal(r.why, 'drop');
  assert.ok(d[r.n - 1].t < 3.8, 'wykryte po ' + d[r.n - 1].t.toFixed(2) + ' s');
  assert.ok(Math.abs(d[r.at].t - 3.4) <= 0.1, 'odcięte od ' + d[r.at].t.toFixed(2) + ' s');
  assert.equal(L.analyse(d.slice(0, r.at), 'R').reps.length, 1);
  // wejście pod sztangę w rwaniu, przysiad i wyciskanie to nie upuszczenie
  assert.equal(online(SY.snatch()), null); assert.equal(online(SY.squat()), null); assert.equal(online(SY.strength()), null);
  const st = SY.sample(T => SY.snatchAt(Math.min(T, 2.9)), 5), s = online(st);
  assert.equal(s.why, 'still'); assert.ok(st[s.n - 1].t <= 4.5 && st[s.at].t > 2.9);
  // 1 s bezruchu przed ciągiem: start toru 0,2 s przed ruchem, wynik jak bez bezruchu
  const pre = SY.sample(T => SY.snatchAt(Math.max(0, T - 1)), 3), tr = L.trackTrim(Object.assign(pre, { end: 'time', raw: pre.map(p => [p.x, p.y]) }));
  assert.ok(tr.skip >= 0.8 && tr.skip <= 1, 'start ' + tr.skip); assert.deepEqual(tr[0], { t: 0, x: 0, y: 0 });
  assert.equal(tr.end, 'time'); assert.equal(tr.raw.length, tr.length);
  const a = L.analyse(tr, 'R'); assert.equal(a.reps.length, 1); assert.ok(Math.abs(a.h - 96) <= 2);
  assert.equal(L.trackTrim(SY.snatch()).skip, 0);
});

test('omówienie u klienta (9.12): coachNotes z om (linia „🎙 Omówienie” zamiast tekstu, cichy bez linii, tylko przy filmie), notesMerge, omTime', () => {
  const F = 'https://drive.google.com/file/d/abcdefghijklmnopqrstuv/view', OM = JSON.stringify({ v: 1, f: 'glos123', dur: 83, mime: 'audio/mp4', ev: [{ t: 0, k: 'play', at: 0 }] });
  const lg = (s, o) => Object.assign({ id: 'anna|3|A|1|' + s, data: '2026-12-08', tydzien: 3, jednostka: 'A', nr_cw: 1, cwiczenie: 'Przysiad', seria: s, film_link: F }, o);
  assert.equal(L.omTime(83), '1:23'); assert.equal(L.omTime(0), '0:00'); assert.ok(L.omIs(' 🎙 Omówienie 1:23')); assert.ok(!L.omIs('Omówienie'));
  // z linią w komentarzu: linia znika z tekstu, zostaje przycisk (om), komentarz normalny (NOWE)
  const [a] = L.coachNotes([lg(1, { komentarz_trenera: '🎙 Omówienie 1:23\n0:05 Kolana na zewnątrz', omowienie: OM })], []);
  assert.equal(a.om.dur, 83); assert.equal(a.om.f, 'glos123'); assert.ok(!a.quiet);
  assert.deepEqual(a.lines.map(l => l.txt), ['Kolana na zewnątrz']);
  // bez linii (trener odznaczył „Też jako komentarz”): komentarz powstaje, ale cichy
  const [b] = L.coachNotes([lg(2, { omowienie: OM })], []);
  assert.ok(b.quiet); assert.deepEqual(b.lines, []); assert.equal(b.om.dur, 83);
  // bez filmu albo z zepsutym JSON: bez omówienia
  assert.deepEqual(L.coachNotes([lg(3, { film_link: '', omowienie: OM })], []), []);
  const [c] = L.coachNotes([lg(4, { komentarz_trenera: 'Dobrze', omowienie: '{zepsute' })], []);
  assert.equal(c.om, undefined); assert.deepEqual(c.lines.map(l => l.txt), ['Dobrze']);
  // ta sama uwaga przy kilku seriach: omówienie przy filmie swojej serii
  const m = L.notesMerge(L.coachNotes([lg(1, { komentarz_trenera: '🎙 Omówienie 1:23\nŁokcie wysoko.', omowienie: OM }), lg(2, { komentarz_trenera: 'Łokcie wysoko.' })], []));
  assert.equal(m.length, 1); assert.deepEqual(m[0].films.map(f => [f.set, f.om]), [[1, 83], [2, 0]]); assert.ok(!m[0].quiet);
});

test('skok z Biblioteki w podpowiedziach (22.12): sugOly, rpeCalc, nextUnit; bez skoku dalej 2,5 kg', () => {
  const rows = [{ kg: 50, rate: 'L', done: true, rpe: 6 }, { kg: 50, rate: '', done: false }];
  assert.equal(L.sugOly(rows, 0, { step: 1 }).kg, 51);
  assert.match(L.sugOly(rows, 0, { step: 1 }).txt, /dołożyć 1 kg/);
  assert.equal(L.sugOly(rows, 0, {}).kg, 52.5);
  assert.deepEqual([L.floorTo(51.9, 1), L.floorTo(51.9, 0.25), L.floorTo(51.9), L.floorTo(52.4, 1.25)], [51, 51.75, 50, 51.25]);
  const src = s => [{ order: 1, name: 'Curl', sets: 3, reps: '10', kg: 12, prio: 'B', ...(s ? { step: s } : {}) }], done = { 1: [{ kg: 12, reps: 10, rpe: 7 }] };
  assert.equal(L.nextUnit(src(1), done, null)[0].kg, 13);
  assert.equal(L.nextUnit(src(), done, null)[0].kg, 12.5);
  const c = L.rpeCalc(20, 8, 6, 8, 8, 20, 30, 1); assert.ok(c.kg > 20 && c.kg % 1 === 0 && c.kg % 2.5 !== 0, String(c.kg));
});

test('emomLogs (22.12): „Ostatnio” i historia nie mieszają EMOM ze zwykłymi seriami', () => {
  const plan = [{ week: 1, day: 'A', order: 1, name: 'Push Jerk', mode: 'EMOM' }, { week: 1, day: 'B', order: 1, name: 'Push Jerk', mode: '' }];
  const l = (d, kg) => ({ tydzien: 1, jednostka: d, nr_cw: 1, cwiczenie: 'Push Jerk', seria: 1, kg, powt: 1, wykonane: 'TAK', zapisano: '2026-12-2' + (d === 'A' ? 1 : 0) + 'T10:00:00Z' });
  const logs = [l('A', 50), l('B', 70)];
  assert.equal(L.lastTop(L.emomLogs(logs, plan, false), 'Push Jerk', 2, 'A').kg, 70);
  assert.equal(L.lastTop(L.emomLogs(logs, plan, true), 'Push Jerk', 2, 'A').kg, 50);
  assert.equal(L.emomLogs(logs, [], false), logs);
  assert.deepEqual(L.emomLogs(null, [], true), []);
});

test('petMoves: ruch zwierzaka z zapisanych serii (6 ruchów), bez rozgrzewki; korekcja dopiero ponad połowę', () => {
  const e = (parts, sets, o) => Object.assign({ name: 'x', prio: 'B', parts: [parts], sets }, o);
  assert.deepEqual(L.petMoves([]), ['przysiad']);
  assert.deepEqual(L.petMoves([e('klatka', 4), e('barki', 3), e('czworogłowe', 3)]), ['wyciskanie']);
  assert.deepEqual(L.petMoves([e('plecy', 3, { prio: 'A' }), e('pośladki', 4)]), ['wioslowanie', 'martwy-ciag']);   // 4,5 : 4
  assert.deepEqual(L.petMoves([e('czworogłowe', 6), e('barki', 5, { prio: 'K' }), e('barki', 9, { section: 'R' })]), ['przysiad']);
  assert.deepEqual(L.petMoves([e('czworogłowe', 3), e('barki', 4, { section: 'K' })]), ['guma']);
  assert.deepEqual(L.petMoves([e('', 4, { name: 'Rwanie', group: 'R' }), e('biceps', 2)]), ['przysiad']);
  assert.deepEqual(L.petMoves([e('', 4, { name: 'Ciąg rwaniowy', group: 'CR' })]), ['martwy-ciag']);
});
test('fullWeeks: cały tydzień planu; własne, z trenerem i pominięte poza nim, plan bez dat dopiero po ostatnim z tygodnia', () => {
  const u = (week, day, date, done, o) => Object.assign({ week, day, date, done }, o);
  assert.deepEqual(L.fullWeeks([u(1, 'T1', '2026-11-02', true), u(1, 'T2', '2026-11-05', true), u(1, 'T3', '2026-11-06', false, { skip: 'wyjazd' }), u(2, 'T1', '2026-11-09', true), u(2, 'T2', '2026-11-12', false),
    u(3, 'W1', '2026-11-16', true, { own: true }), u(3, 'P1', '2026-11-23', true, { led: true })]), ['2026-11-02']);
  assert.deepEqual(L.fullWeeks([u(1, 'T1', '2026-11-02', true), u(1, 'T2', '', false)]), []);
  assert.deepEqual(L.fullWeeks([u(1, 'T1', '2026-11-02', true), u(1, 'T2', '', false, { win: '2026-11-02' })]), []);
  assert.deepEqual(L.fullWeeks([u(1, 'T1', '2026-11-02', true), u(1, 'T2', '2026-11-04', true), u(2, 'T1', '', false)]), ['2026-11-02']);
});
test('petPoints: trening 100, tydzień 50, dzień z rekordem 50; bez importu, pierwszego wyniku i rekordu ponad sufit', () => {
  const plan = [1, 2, 3].map(w => ({ week: w, day: 'T1', order: 1, name: 'Przysiad', prio: 'A', sets: 1, reps: '5', kg: 100 }));
  const units = [['2026-11-02', 1], ['2026-11-09', 2], ['2026-11-16', 3]].map(([date, week]) => ({ week, day: 'T1', date, done: true }));
  const log = (w, date, kg, o) => Object.assign({ tydzien: w, jednostka: 'T1', nr_cw: 1, seria: 1, cwiczenie: 'Przysiad', data: date, kg, powt: 5, rpe: 8, wykonane: 'TAK', typ: '' }, o);
  const d = logs => ({ units, plan, logs, dates: {}, sessions: [], today: '2026-11-20', ceil: { kg: null, frac: .05 } });
  assert.deepEqual(L.petPoints(d([log(1, '2026-11-02', 100), log(2, '2026-11-09', 102.5), log(3, '2026-11-16', 102.5)])), { tr: 3, weeks: 3, rec: 1, pts: 500 });
  assert.equal(L.petPoints(d([log(1, '2026-11-02', 100), log(2, '2026-11-09', 120)])).rec, 0);                 // 120 przy planie 100: ponad sufit
  assert.equal(L.petPoints(d([log(1, '2026-11-02', 100), log(2, '2026-11-09', 105, { typ: 'FAIL' })])).rec, 0);
  assert.equal(L.petPoints(Object.assign(d([]), { units: [{ week: 0, day: 'H261101', date: '2026-11-01', done: true }] })).pts, 0);
});
test('petLevel / petForm: próg rośnie o 10 pkt, 100 poziomów, forma co 5', () => {
  assert.deepEqual([0, 99, 100, 209, 210].map(p => L.petLevel(p).level), [1, 1, 2, 2, 3]);
  assert.deepEqual(L.petLevel(130), { level: 2, have: 30, need: 110 });
  assert.equal(L.petLevel(58410).level, 100); assert.equal(L.petLevel(1e6).need, 0); assert.equal(L.petLevel(NaN).level, 1);
  assert.deepEqual([1, 4, 5, 24, 25, 50, 80].map(l => L.petForm(l).at), [1, 1, 5, 20, 25, 50, 50]);
  assert.equal(L.petForm(12).next, 15);
});
test('zwierzak: każda forma ma 6 ruchów (film ≤ 200 KB i rysunek o tej samej nazwie)', () => {
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../web/img');
  L.PET.forms.forEach(([n]) => ['przysiad', 'martwy-ciag', 'wyciskanie', 'wioslowanie', 'guma', 'taniec'].forEach(k => ['mp4', 'webp'].forEach(x => {
    const f = `mis-${String(n).padStart(3, '0')}-${k}.${x}`; assert.ok(fs.existsSync(path.join(dir, f)), f); assert.ok(fs.statSync(path.join(dir, f)).size <= 200 * 1024, f + ' > 200 KB'); })));
});
test('cmpMin / cmpTon: porównanie z poprzednim treningiem słowami', () => {
  assert.deepEqual([null, 0, -7, 12, -53].map(L.cmpMin), ['', 'tyle samo', '7 min krócej', '12 min dłużej', '']);
  assert.deepEqual([null, 3, -5, -19, 8].map(L.cmpTon), ['', 'podobnie', 'podobnie', '19% mniej', '8% więcej']);
});

// --- dowolny punkt zamiast talerza (17.12.2026): bez skali, czasy faz z dokładnością ok. 0,1 s ---
test('pointReps: ściąganie drążka → 6 powtórzeń, czasy faz, spadek prędkości', () => {
  const r = L.pointReps(SY.pulldown(), { first: L.pointFirst('Ściąganie drążka wyciągu') });
  assert.equal(r.first, 'con'); assert.ok(Math.abs(r.axis - 90) <= 3, 'oś ' + r.axis);
  assert.equal(r.reps.length, 6);
  r.reps.forEach((p, k) => {
    assert.ok(Math.abs(p.con - SY.PD_CON[k]) <= 0.15, `podnoszenie ${k + 1}: ${p.con} vs ${SY.PD_CON[k]}`);
    assert.ok(Math.abs(p.ecc - SY.PD_ECC) <= 0.15, `opuszczanie ${k + 1}: ${p.ecc}`);
    assert.ok(Math.abs(p.hold - SY.PD_HOLD) <= 0.15, `pauza ${k + 1}: ${p.hold}`);
  });
  assert.equal(r.reps[5].rest, null);
  const truth = Math.round((1 - SY.PD_CON[0] / SY.PD_CON[5]) * 100);           // 40%
  assert.ok(Math.abs(r.loss - truth) <= 8, `spadek ${r.loss} vs ${truth}`);
  assert.equal(Math.max(...r.reps.map(p => p.v)), 100);
});
test('pointReps: wiosłowanie w poziomie i z ukosa, ta sama liczba powtórzeń; za mały ruch = null', () => {
  for (const ang of [0, 35, 150]) { const r = L.pointReps(SY.pulldown(ang), { first: 'con' }); assert.equal(r.reps.length, 6, 'kąt ' + ang); assert.ok(Math.abs(r.axis - Math.abs(ang > 90 ? 180 - ang : ang)) <= 3, 'oś ' + r.axis); }
  assert.equal(L.pointReps(SY.pulldown().map(p => ({ t: p.t, x: 640 + (p.x - 640) / 40, y: 300 + (p.y - 300) / 40 }))), null);
  assert.equal(L.pointReps([]), null);
});
test('pointReps: first = ecc zamienia fazy, pointFirst rozpoznaje ciągnięcia', () => {
  const a = L.pointReps(SY.pulldown(), { first: 'con' }), b = L.pointReps(SY.pulldown(), { first: 'ecc' });
  assert.deepEqual(b.reps.map(p => p.con), a.reps.map(p => p.ecc));
  assert.equal(L.pointFirst('Wiosłowanie na wyciągu'), 'con'); assert.equal(L.pointFirst('Uginanie przedramion z hantlami'), 'con');
  assert.equal(L.pointFirst('Prostowanie ramion na wyciągu (triceps)'), 'con');
  assert.equal(L.pointFirst('Przysiad ze sztangą'), 'ecc'); assert.equal(L.pointFirst('Wyciskanie hantli na ławce'), 'ecc');
  assert.deepEqual(L.tempoParts('31X1'), { ecc: 3, p1: 1, con: 1, p2: 1 }); assert.equal(L.tempoParts(''), null);
});

test('fazy boju z toru sztangi: rwanie, podrzut (zarzut + bicie góry), samo bicie góry', () => {
  const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} zamiast ${b} ± ${e}`);
  const sn = L.analyse(SY.snatch(), 'R'), a = L.liftPhases(sn, 'R');
  assert.equal(a.title, 'Rwanie'); assert.equal(a.moves.length, 1);
  const m = a.moves[0];
  assert.deepEqual(m.phases.map(p => p.k), ['ciag', 'pod', 'dol', 'wstan']);
  assert.deepEqual(m.phases.map(p => p.n), ['Ciąg', 'Poderwanie i przejście pod sztangę', 'Przyjęcie sztangi', 'Wstanie'], 'nazwy faz wg AWF Poznań');
  near(m.m.hmax, 96, 2, 'wyniesienie');   // synth: ciąg do 96 cm
  near(m.m.drop, 17, 2, 'zejście');       // −17 cm pod sztangę
  near(m.m.fix, 0.23, 0.1, 'fiksacja');   // 0,95 → 1,18 s
  assert.ok(m.m.x1 < 0 && m.m.x2 > 0 && m.m.loop < 0, 'X1 do siebie, X2 od siebie, pętla wstecz');
  m.phases.forEach((p, i) => { assert.ok(p.b >= p.a); if (i) assert.equal(p.a, m.phases[i - 1].b); });
  const cj = L.liftPhases(L.analyse(SY.cleanJerk(), 'P'), 'P');
  assert.equal(cj.title, 'Podrzut'); assert.deepEqual(cj.moves.map(q => q.name), ['Zarzut', 'Bicie góry']);
  near(cj.moves[0].m.hmax, 105, 2, 'zarzut wyniesienie'); near(cj.moves[0].m.drop, 27, 2, 'zarzut zejście');
  assert.deepEqual(cj.moves[1].phases.map(p => p.k), ['dip', 'ciag', 'wyprost', 'pod', 'dol', 'wstan']);
  assert.deepEqual(cj.moves[1].phases.map(p => p.n).slice(0, 2), ['Zamach', 'Wybicie']);
  near(cj.moves[1].m.hmax, 50, 2, 'bicie góry od barków'); near(cj.moves[1].m.drop, 8, 2, 'nożyce');
  const j = L.liftPhases(L.analyse(SY.jerk(), 'P'), 'P');
  assert.equal(j.title, 'Bicie góry'); assert.equal(j.moves.length, 1); assert.equal(j.moves[0].kind, 'jerk');
  assert.equal(L.liftPhases(L.analyse(SY.strength(), 'PS'), 'PS'), null, 'poza bojami bez faz');
  assert.equal(L.liftPhases(sn, 'CR'), null, 'ciągi bez faz (nie ma łapania)');
  assert.match(L.liftTxt(cj), /^Zarzut: fiksacja 0,\d\d s · wyniesienie \d+ cm/);
  const h = L.liftHTML(sn, a);
  assert.match(h, /class="lift"/); assert.match(h, /czas fiksacji/); assert.doesNotMatch(h, /style="/);
  assert.doesNotMatch(L.liftHTML(L.analyse(SY.cleanJerk(), 'P'), cj), / (?:x|y|x1|x2|y1|y2|width|cx|cy)="[^"]*\d,\d/, 'liczby w atrybutach SVG z kropką');
  assert.equal((L.liftSVG(sn, m).match(/class="ph lf-/g) || []).length, 4);
});

test('fazy boju: pierwszy ciąg, minięcie kolan i drugi ciąg z kąta kolana ze szkieletu', () => {
  const res = L.analyse(SY.snatch(), 'R'); res.t0 = 2;                       // tor zaczyna się w 2. sekundzie filmu
  const m0 = L.liftPhases(res, 'R').moves[0], c = m0.phases[0], t = res.t;
  const at = cm => { let k = c.a; while (k < c.b && (res.y[k] - res.y[m0.base]) * 100 < cm) k++; return t[k]; };
  // kolano: start 85° → wyprost 150° (sztanga 30 cm) → ugięcie 132° (42 cm) → 172° przy v max → przysiad 58° → wstanie 175°
  const key = [[-1, 85], [t[c.a], 85], [at(30), 150], [at(42), 132], [t[c.b] + 0.03, 172], [t[c.b] + 0.4, 58], [9, 175]];
  const f = T => { for (let i = 1; i < key.length; i++) if (T <= key[i][0]) { const [a, va] = key[i - 1], [b, vb] = key[i], u = (T - a) / (b - a); return va + (vb - va) * u * u * (3 - 2 * u); } return 175; };
  const kn = { t: [], v: [] }; for (let T = 0; T < 6; T += 1 / 30) { kn.t.push(T + 2); kn.v.push(f(T)); }
  const m = L.liftPhases(res, 'R', kn).moves[0];
  assert.deepEqual(m.phases.map(p => p.k), ['c1', 'tr', 'c2', 'pod', 'dol', 'wstan']);
  assert.deepEqual(m.phases.slice(0, 3).map(p => p.n), ['Pierwszy ciąg', 'Minięcie kolan', 'Drugi ciąg']);
  assert.ok(Math.abs(m.knee.a1 - 150) <= 3 && Math.abs(m.knee.a2 - 132) <= 3, `kąty ${m.knee.a1} / ${m.knee.a2}`);
  assert.ok(Math.abs(t[m.phases[0].b] - at(30)) <= 0.07, 'koniec pierwszego ciągu przy wyproście kolan');
  assert.equal(m.phases[0].a, c.a); assert.equal(m.phases[2].b, c.b, 'drugi ciąg kończy się przy v max');
  assert.ok(m.phases[2].vmax > m.phases[0].vmax, 'prędkość szczytowa osobno dla obu ciągów');
  const h = L.liftHTML(res, { title: 'Rwanie', moves: [m] });
  assert.match(h, /Kąt kolana ze szkieletu/); assert.match(h, /minięcie kolan 0,\d\d s/); assert.doesNotMatch(h, /style="/);
  assert.doesNotMatch(h, / (?:x|y|x1|x2|y1|y2|width|cx|cy)="[^"]*\d,\d/, 'liczby w atrybutach SVG z kropką');
  // bez ponownego ugięcia kolan, z dziurami w szkielecie albo przy bicie góry: bez podziału
  const flat = { t: kn.t, v: kn.t.map(T => Math.min(172, 85 + (T - 2) * 200)) };
  assert.equal(L.liftPhases(res, 'R', flat).moves[0].phases[0].k, 'ciag');
  assert.equal(L.liftPhases(res, 'R', { t: kn.t, v: kn.v.map((q, i) => i % 2 ? null : null) }).moves[0].knee, null);
  const j = L.analyse(SY.jerk(), 'P'); j.t0 = 2;
  assert.equal(L.liftPhases(j, 'P', kn).moves[0].phases[0].k, 'dip');
});

test('fazy boju (przegląd PR 3): zarzut na wysokim łapaniu nie chowa bicia góry, opuszczenie przed rwaniem to dalej rwanie', () => {
  const ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
  // wstanie z łapania o „st” m (power clean), potem pauza na barkach i bicie góry jak w synth
  const power = st => { const lo = 1.42 - st, top = Math.max(1.05, lo + 0.05); return T => {
    const p = SY.cleanJerkAt(T);
    if (T < 0.9) return { x: p.x, y: p.y * top / 1.05 };
    if (T < 1.12) return { x: 0, y: top - (top - lo) * ss((T - 0.9) / 0.22) };
    if (T < 2.7) return { x: p.x, y: lo + st * ss((T - 1.5) / 1.2) };
    return p; }; };
  [0.3, 0.08, 0.05, 0.02].forEach(st => {
    const l = L.liftPhases(L.analyse(SY.sample(power(st), 7.2), 'P'), 'P');
    assert.deepEqual(l.moves.map(m => m.name), ['Zarzut', 'Bicie góry'], 'wstanie ' + st * 100 + ' cm');
    assert.ok(Math.abs(l.moves[1].m.hmax - 50) <= 2);
  });
  const dip = T => { if (T < 0.8) return { x: 0, y: -0.08 * ss(T / 0.8) }; const p = SY.snatchAt(T - 0.8); return { x: p.x, y: p.y - 0.08 * (1 - ss((T - 0.8) / 0.3)) }; };
  const r = L.liftPhases(L.analyse(SY.sample(dip, 3.9), 'R'), 'R');
  assert.equal(r.title, 'Rwanie'); assert.equal(r.moves[0].kind, 'pull');
  // długa pauza w głębokim siadzie (1 s) i wolne wstanie: jeden zarzut do końca
  const hole = T => SY.cleanJerkAt(T < 1.3 ? T : T < 2.3 ? 1.3 : Math.min(T - 1, 3.9));
  const c = L.liftPhases(L.analyse(SY.sample(hole, 5), 'P'), 'P');
  assert.equal(c.moves.length, 1); assert.ok(c.moves[0].phases[3].h1 > 135, 'wstanie do końca: ' + c.moves[0].phases[3].h1);
});
