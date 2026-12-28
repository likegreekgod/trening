// Testy pośrednika MCP (czyste funkcje, dane syntetyczne): node --test mcp/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOOLS, run, d10, dzis, klient, jednostka, tutS, kalendarz, kalZakres, kalWidok, planBloku, cwLine, setTxt, light, ZAPIS, klientNowy, karta, e1rm, filmy, filmRef, refParse, tor, przesunTxt, wnioski, cwSzukajTxt } from '../src/tools.js';
import { handle, handleBody, VERSIONS, rec } from '../src/mcp.js';
import { powrotOk, POWROT_HOSTY } from '../src/powrot.js';
import { UI_DZIS, UI_KLIENT, UI_FILM, UI_TOR, UI_KAL, UI_PLAN, KLIENT_HTML, FILM_HTML, TOR_HTML, KAL_HTML, PLAN_HTML } from '../src/ui.js';

const PULPIT = {
  today: '2026-11-27', at: '2026-11-27T06:00:00Z',
  clients: [
    { id: 'ania', name: 'Ania', urg: 4, signals: [{ lv: 'bad', t: 'ból kolana 5/10' }, { lv: 'warn', t: 'FAIL' }], last: '2026-11-26', week: '2/3', late: 0, planLeft: 12, status: 'OK', note: '', filmsNew: 2, pkg: { left: 3 } },
    { id: 'olek', name: 'Olek', urg: 0, signals: [], last: '2026-11-20', week: '0/3', late: 1, planLeft: 40, status: '', note: 'kolano', filmsNew: 0 },
  ],
  dzis: [{ id: 'ania', name: 'Ania', week: 3, day: 'B', title: 'Dół', st: 'live', sets: 16, done: 5, rpe: null, min: null }],
  agent: [{ pid: 'ania|p|1', name: 'Ania', at: '2026-11-27', zgl: false, pilne: false, text: 'ciężar Przysiad: 80 → 82,5 kg', why: 'same 🟢' }],
  agentAuto: [{ pid: 'ania|a|9', name: 'Ania', at: '2026-11-26T18:00:00Z', text: 'skrócony trening Dół: Wykroki pominięte', why: 'brak czasu' }],
  blocks: [{ id: 'olek', name: 'Olek', block: 'B1', to: '2026-11-25' }],
  replies: [{ id: 'ania', name: 'Ania', at: '2026-11-26', title: 'Przysiad · seria 2', kom: 'Kolana na zewnątrz', text: 'ok' }],
  dysk: { free: 1.5e9, low: true },
  videos: [{ link: 'https://drive.google.com/file/d/x' }],
};

const KLIENT = {
  cfg: { id: 'ania', name: 'Ania', simple: false, scale: 'RPE', swap: 'TRENER' },
  plan: [
    { week: 3, day: 'A', title: 'Góra', date: '2026-11-25', order: 1, name: 'Wyciskanie', prio: 'A', sets: 3, reps: '5', kg: 50, pct: null, rpe: 8, note: '' },
    { week: 3, day: 'B', title: 'Dół', date: '2026-11-27', order: 1, name: 'Przysiad', prio: 'A', sets: 4, reps: '5', kg: 80, pct: 0.75, rpe: 8, note: '', unote: 'Spokojnie' },
    { week: 3, day: 'B', title: 'Dół', date: '2026-11-27', order: 2, name: 'Wykroki', prio: 'B', sets: 3, reps: '8/str', kg: 'BW', pct: null, rpe: null, note: '', section: 'G' },
    { week: 4, day: 'A', title: 'Góra', date: '', order: 1, name: 'Wyciskanie', prio: 'A', sets: 3, reps: '5', kg: 52.5, pct: null, rpe: 8, note: '' },
    { week: 3, day: 'W1', title: 'Własny', date: '2026-11-24', order: 1, name: 'Bieg', prio: 'A', sets: 1, reps: '20 s', own: true },
  ],
  logs: [
    { tydzien: 3, jednostka: 'A', nr_cw: 1, cwiczenie: 'Wyciskanie', seria: 'R1', kg: 20, powt: 8, wykonane: 'TAK' },
    { tydzien: 3, jednostka: 'A', nr_cw: 1, cwiczenie: 'Wyciskanie', seria: '1', kg: 50, powt: 5, rpe: 7, wykonane: 'TAK', uwagi: 'lekko' },
    { tydzien: 3, jednostka: 'A', nr_cw: 1, cwiczenie: 'Wyciskanie', seria: '2', kg: 50, powt: 5, rpe: 9, wykonane: 'TAK', uwagi: 'lekko' },
    { tydzien: 3, jednostka: 'A', nr_cw: 1, cwiczenie: 'Wyciskanie', seria: '3', kg: 50, powt: 3, rpe: '', typ: 'FAIL', wykonane: '', uwagi: 'lekko', komentarz_trenera: 'Łokcie niżej' },
  ],
  sessions: [{ tydzien: 3, jednostka: 'A', start: '2026-11-25T17:00:00Z', rpe_sesji: 8, samopoczucie: 4, czas_min: 55, bol: 'bark:2', uwagi: '', komentarz_trenera: '' }],
  summary: [{ week: '2026-11-23', status: 'OK', why: '', done: 0.8, ton: 4200 }],
  blocks: [{ blok: 'B2', od: '2026-11-09', do: '2026-12-06', wnioski: '', dla_klienta: '' }],
  pkg: { n: 10, left: 3, to: '2026-12-31' },
};

test('światła i serie w skrócie', () => {
  assert.equal(light(7), '🟢'); assert.equal(light(8.5), '🟡'); assert.equal(light(9), '🔴'); assert.equal(light('', 'FAIL'), '✖'); assert.equal(light(''), '');
  assert.equal(setTxt({ seria: '1', kg: 80, powt: 5, rpe: 8, wykonane: 'TAK' }), '80×5 🟡');
  assert.equal(setTxt({ seria: '2', kg: '', powt: 10, wykonane: '' }), '10 (nieodhaczona)');
  assert.equal(setTxt({ seria: 'D1', kg: 60, powt: 8, typ: 'DROP', wykonane: 'TAK' }), '60×8 drop');
  assert.equal(setTxt({ seria: '1', kg: 20, powt: 8, strony: 'L10 P8', rpe: 8, wykonane: 'TAK' }), '20×L10/P8 🟡');   // strony L/P
  assert.equal(setTxt({ seria: '1', kg: 60, powt: 9, uklad: '(1+1+1)×3', rpe: 8, wykonane: 'TAK' }), '60×(1+1+1)×3 🟡');   // kompleks
  assert.equal(setTxt({ seria: '1', kg: 60, powt: 8, uklad: '(5+5)', rpe: 8, wykonane: 'TAK' }), '60×8 🟡');
  assert.equal(setTxt({ seria: '0', uwagi: 'brak czasu' }), 'pominięte (brak czasu)');
});

test('dzis: kto trenuje, sygnały, asystent, bez linków', () => {
  const d = dzis(PULPIT);
  assert.deepEqual(d.trenuja_dzis, [{ klient: 'Ania', id: 'ania', tydzien: 3, jednostka: 'B', tytul: 'Dół', stan: 'w trakcie', serie: '5/16' }]);
  assert.deepEqual(d.sygnaly[0].sygnaly, ['🔴 ból kolana 5/10', '🟠 FAIL']);
  assert.equal(d.sygnaly.length, 1);
  assert.equal(d.asystent_czeka[0].pid, 'ania|p|1');
  assert.equal(d.asystent_zrobil_sam[0].kiedy, '2026-11-26');
  assert.deepEqual(d.filmy_bez_komentarza, [{ klient: 'Ania', id: 'ania', ile: 2 }]);
  assert.match(d.dysk, /1,5|1\.5/);
  assert.ok(!JSON.stringify(d).includes('drive.google.com'), 'bez linków do filmów');
});

test('klient: nadchodzące niezrobione jednostki, ostatnie sesje bez rozgrzewki', () => {
  const k = klient(KLIENT, { today: '2026-11-27' });
  assert.deepEqual(k.nadchodzace_jednostki.map(u => u.tydzien + u.jednostka), ['3B', '4A'], 'bez zrobionej 3A i bez własnego W1');
  assert.equal(k.nadchodzace_jednostki[0].notatka_do_jednostki, 'Spokojnie');
  assert.equal(k.nadchodzace_jednostki[0].cwiczenia[1].sekcja, 'Główne');
  assert.deepEqual(k.nadchodzace_jednostki[0].cwiczenia[0], { nr: 1, cwiczenie: 'Przysiad', prio: 'A', serie: 4, powt: '5', kg: 80, procent: '75%', rpe_max: 8 });
  const s = k.ostatnie_sesje[0];
  assert.equal(s.tytul, 'Góra'); assert.equal(s.data, '2026-11-25'); assert.equal(s.bol, 'bark:2');
  assert.deepEqual(s.cwiczenia, [{ nr: 1, cwiczenie: 'Wyciskanie', serie: '50×5 🟢, 50×5 🔴, 50×3 ✖', uwagi_klienta: 'lekko', komentarz_trenera: 'Łokcie niżej' }]);
  assert.deepEqual(k.pakiet, { kupione: 10, zostalo: 3, waznosc: '2026-12-31' });
});

test('jednostka i kalendarz', () => {
  const j = jednostka(KLIENT, 3, 'A');
  assert.equal(j.zrobiona, 'tak'); assert.equal(j.sesja.rpe_sesji, 8); assert.equal(j.plan.length, 1);
  assert.equal(jednostka(KLIENT, 3, 'B').zrobiona, 'nie');
  assert.match(jednostka(KLIENT, 9, 'Z').blad, /Nie ma jednostki/);
  const k = kalendarz({ from: '2026-11-23', to: '2026-11-29', today: '2026-11-27', units: [{ date: '2026-11-25', name: 'Ania', id: 'ania', week: 3, day: 'A', title: 'Góra', st: 'late', ex: 1, done: 0, sets: 3, rpe: null }], undated: [] });
  assert.equal(k.jednostki[0].stan, 'zaległa');
  assert.equal(k.bez_daty, undefined);
});

test('data sesji w strefie trenera (Europe/Warsaw), nie UTC', () => {
  assert.equal(d10('2026-11-26T23:00:00.000Z'), '2026-11-27', 'północ w Polsce = 23:00 UTC dnia wcześniej');
  assert.equal(d10('2026-11-27T22:30:00.000Z'), '2026-11-27', '23:30 w Polsce zostaje tym samym dniem');
  assert.equal(d10('2026-06-30T22:30:00.000Z'), '2026-07-01', 'czas letni: UTC+2');
  assert.equal(d10('2026-11-27'), '2026-11-27', 'data bez godziny bez zmian');
  assert.equal(d10(''), ''); assert.equal(d10(null), '');
  // Maciek, tydz. 1, S1: sesja zamknięta bez startu, data z arkusza jako północ → klient i jednostka pokazują 27.11
  const d = Object.assign({}, KLIENT, { sessions: [{ tydzien: 3, jednostka: 'A', start: '', data: '2026-11-26T23:00:00.000Z', rpe_sesji: 8 }] });
  assert.equal(jednostka(d, 3, 'A').sesja.data, '2026-11-27');
  assert.equal(klient(d, { today: '2026-11-28' }).ostatnie_sesje[0].data, '2026-11-27');
  d.sessions = [{ tydzien: 3, jednostka: 'A', start: '2026-11-26T23:00:00.000Z', data: '2026-11-25' }];
  assert.equal(jednostka(d, 3, 'A').sesja.data, '2026-11-27', 'start ma pierwszeństwo przed datą z planu');
});

test('run: zapisy przekładają się na funkcje panelu', async () => {
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]); return fn === 'trPrzesun' ? { date: args[1].date, n: 3 } : fn === 'trPlan' ? { n: 2, weeks: [3] } : {}; };
  assert.deepEqual(await run('przesun', { id: 'Ania', tydzien: 3, jednostka: 'B', data: '2026-11-28' }, api), { zapisano: true, nowa_data: '2026-11-28', wierszy: 3 });
  await run('zmien_plan', { id: 'ania', tydzien: 3, jednostka: 'B', zmiany: [{ nr: 1, kg: '82.5', sekcja: 'Rozgrzewka' }, { nr: 2, serie: 2, uwagi: '' }], kolejne_tygodnie: true }, api);
  await run('decyzja_asystent', { pid: 'ania|a|9', decyzja: 'cofnij', zasada: true }, api);
  await run('komentarz_sesji', { id: 'ania', tydzien: 3, jednostka: 'A', tekst: 'Dobra robota' }, api);
  assert.deepEqual(calls, [
    ['trPrzesun', 'ania', { week: 3, day: 'B', date: '2026-11-28' }],
    ['trPlan', 'ania', { week: 3, day: 'B', ex: [{ order: 1, kg: '82.5', section: 'Rozgrzewka' }, { order: 2, sets: '2', note: '' }], next: true }],
    ['trPropozycja', 'ania|a|9', { mode: 'cofnij', why: '', zasada: false }],
    ['trKomentarz', 'ania', 3, 'A', 'Dobra robota'],
  ]);
  await assert.rejects(run('decyzja_asystent', { pid: 'x', decyzja: 'nie' }, api), /powód/);
  await assert.rejects(run('zmien_plan', { id: 'ania', tydzien: 3, jednostka: 'B' }, api), /Nie ma czego zmienić/);
  await run('zmien_plan', { id: 'ania', tydzien: 15, jednostka: 'S1', zmiany: [{ nr: 1, serie: 4, kg: '140' }], w_trakcie: true }, api);   // zaczęta jednostka (15.12)
  await run('zmien_plan', { id: 'ania', tydzien: 3, jednostka: 'B', zmiany: [{ nr: 1, emom: true }, { nr: 2, emom: false }] }, api);
  assert.deepEqual(calls.pop()[2].ex, [{ order: 1, mode: 'EMOM' }, { order: 2, mode: '' }]);
  assert.deepEqual(calls.pop(), ['trPlan', 'ania', { week: 15, day: 'S1', ex: [{ order: 1, sets: '4', kg: '140' }], started: true }]);
  await assert.rejects(run('przesun', { id: 'ania', tydzien: 3, jednostka: 'B' }, api), /data/);
  // każde narzędzie zapisujące woła funkcję z listy ZAPIS (serwer wpisuje ją do zakładki API)
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
});

test('MCP: initialize, tools/list, tools/call, błędy jako wynik', async () => {
  const api = async fn => { if (fn === 'trPrzesun') throw new Error('Ta jednostka jest już zrobiona – dzień bierze się z jej zapisu.'); return PULPIT; };
  const ctx = { api, today: '2026-11-27' };
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't' } } }, ctx);
  assert.equal(init.result.protocolVersion, '2025-06-18');
  assert.ok(init.result.capabilities.tools);
  const odd = await handle({ jsonrpc: '2.0', id: 2, method: 'initialize', params: { protocolVersion: '1999-01-01' } }, ctx);
  assert.equal(odd.result.protocolVersion, VERSIONS[0]);
  assert.equal(await handle({ jsonrpc: '2.0', method: 'notifications/initialized' }, ctx), null);
  const list = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/list' }, ctx);
  assert.deepEqual(list.result.tools.map(t => t.name), TOOLS.map(t => t.name));
  list.result.tools.forEach(t => { assert.equal(t.inputSchema.type, 'object'); assert.ok(t.description.length > 30, t.name); });
  const call = await handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'dzis', arguments: {} } }, ctx);
  assert.equal(call.result.structuredContent.trenuja_dzis[0].klient, 'Ania');
  assert.equal(JSON.parse(call.result.content[0].text).dzien, '2026-11-27');
  const bad = await handle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'przesun', arguments: { id: 'ania', tydzien: 3, jednostka: 'A', data: '2026-11-28' } } }, ctx);
  assert.equal(bad.result.isError, true); assert.match(bad.result.content[0].text, /zrobiona/);
  assert.equal((await handle({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'nie_ma' } }, ctx)).error.code, -32602);
  assert.equal((await handle({ jsonrpc: '2.0', id: 7, method: 'resources/nie_ma' }, ctx)).error.code, -32601);
  assert.equal((await handle({ id: 8 }, ctx)).error.code, -32600);
  const batch = await handleBody([{ jsonrpc: '2.0', id: 9, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }], ctx);
  assert.deepEqual(batch, [{ jsonrpc: '2.0', id: 9, result: {} }]);
  // błąd logowania nie jest zwykłym wynikiem: index.js odpowiada wtedy 401
  const auth = Object.assign(new Error('Logowanie: bilet wygasł'), { auth: true });
  await assert.rejects(handle({ jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: 'dzis' } }, { api: async () => { throw auth; } }), /Logowanie/);
});

test('structuredContent zawsze jest obiektem: „klienci” jako { klienci: [...] }, tablica z innego narzędzia → { wynik }', async () => {
  const ctx = { api: async () => PULPIT, today: '2026-11-27' };
  const r = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'klienci', arguments: {} } }, ctx);
  const sc = r.result.structuredContent;
  assert.ok(sc && typeof sc === 'object' && !Array.isArray(sc), 'klient MCP odrzuca tablicę („expected record, received array”)');
  assert.deepEqual(sc.klienci.map(k => k.id), ['ania', 'olek']);
  assert.equal(sc.klienci[0].sygnaly[0], '🔴 ból kolana 5/10');
  assert.deepEqual(JSON.parse(r.result.content[0].text), sc, 'tekst = to samo co structuredContent');
  for (const name of ['dzis', 'klienci', 'filmy']) {                // narzędzia czytające sam pulpit
    const x = (await handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: {} } }, ctx)).result.structuredContent;
    assert.ok(x && typeof x === 'object' && !Array.isArray(x), name);
  }
  assert.deepEqual(rec([1, 2]), { wynik: [1, 2] }); assert.deepEqual(rec(null), { wynik: null }); assert.deepEqual(rec('ok'), { wynik: 'ok' });
  const o = { a: 1 }; assert.equal(rec(o), o);
});

test('karty MCP Apps: zasób ui:// z kartą Dziś, narzędzie „dzis” wskazuje kartę', async () => {
  const ctx = { api: async () => PULPIT, today: '2026-11-27' };
  const init = await handle({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } }, ctx);
  assert.ok(init.result.capabilities.resources);
  const list = await handle({ jsonrpc: '2.0', id: 2, method: 'resources/list' }, ctx);
  assert.deepEqual(list.result.resources.map(r => [r.uri, r.mimeType]), [[UI_DZIS, 'text/html;profile=mcp-app'], [UI_FILM, 'text/html;profile=mcp-app'], [UI_TOR, 'text/html;profile=mcp-app'], [UI_KAL, 'text/html;profile=mcp-app'], [UI_PLAN, 'text/html;profile=mcp-app'], [UI_KLIENT, 'text/html;profile=mcp-app']]);
  const read = await handle({ jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri: UI_DZIS } }, ctx);
  const c = read.result.contents[0];
  assert.equal(c.mimeType, 'text/html;profile=mcp-app');
  assert.match(c.text, /^<!doctype html>/); assert.match(c.text, /ui\/initialize/); assert.match(c.text, /decyzja_asystent/);
  assert.doesNotMatch(c.text, /https?:\/\/(?!www\.w3)/, 'karta nie sięga do sieci');
  assert.deepEqual(c._meta.ui.csp.connectDomains, []);
  assert.equal((await handle({ jsonrpc: '2.0', id: 4, method: 'resources/read', params: { uri: 'ui://nie/ma' } }, ctx)).error.code, -32002);
  const tools = (await handle({ jsonrpc: '2.0', id: 5, method: 'tools/list' }, ctx)).result.tools;
  assert.equal(tools.find(t => t.name === 'dzis')._meta.ui.resourceUri, UI_DZIS);
  // skrypt karty da się przetworzyć (bez błędu składni)
  new Function(c.text.match(/<script>([\s\S]*)<\/script>/)[1]);
  // wszystkie decyzje z karty są dozwolone w narzędziu
  const enumD = TOOLS.find(t => t.name === 'decyzja_asystent').inputSchema.properties.decyzja.enum;
  ['tak', 'nie', 'czytane', 'cofnij'].forEach(d => { assert.ok(enumD.includes(d)); assert.match(c.text, new RegExp("'" + d + "'")); });
});

test('karta klienta: sygnały, liczby tygodnia, siła z e1RM ćwiczeń A', () => {
  assert.equal(e1rm(100, 5, 8), 100 * (1 + 7 / 30));
  assert.equal(e1rm(100, 1, 10), 100);
  assert.equal(e1rm(100, 5, ''), 100 * (1 + 5 / 30), 'bez RPE = RPE 10, jak w aplikacji');
  assert.equal(e1rm(100, 15, 8), null);
  const L = (w, kg, rpe, extra) => Object.assign({ tydzien: w, jednostka: 'A', nr_cw: 1, cwiczenie: 'Przysiad', seria: '1', kg, powt: 5, rpe, wykonane: 'TAK', data: '2026-11-' + String(w + 10).padStart(2, '0') }, extra);
  const d = {
    cfg: { id: 'ola', name: 'Ola', simple: false },
    plan: [
      { week: 9, day: 'A', order: 1, name: 'Przysiad', prio: 'A', block: 'B3', date: '2026-11-25' },
      { week: 9, day: 'B', order: 1, name: 'Martwy ciąg', prio: 'A', block: 'B3', date: '2026-11-28' },
      { week: 12, day: 'A', order: 1, name: 'Przysiad', prio: 'A', block: 'B3', date: '2026-12-16' },
      { week: 9, day: 'R', order: 1, name: 'Rozgrzewka', prio: 'A', section: 'R', block: 'B3', date: '2026-11-25' },
    ],
    logs: [L(7, 90, 8), L(8, 92.5, 8), L(9, 95, 9, { film_link: 'https://x', data: '2026-11-25' }), L(9, 95, '', { typ: 'FAIL', wykonane: '', seria: '2' }), L(9, 40, 7, { seria: 'R1' })],
    sessions: [{ tydzien: 9, jednostka: 'A', start: '2026-11-25T17:00:00', rpe_sesji: 8, bol_max: 4, bol: 'kolano:4' }, { tydzien: 8, jednostka: 'A', start: '2026-11-18T17:00:00', rpe_sesji: 7 }],
    readiness: [{ data: '2026-11-26', werdykt: 'Uwaga' }, { data: '2026-11-10', werdykt: 'Zmęczenie' }],
    stan: [{ data: '2026-11-20', miejsce: 'Bark', strona: 'P', ocena: 2 }],
    summary: [{ week: '2026-11-17', ton: 12000, status: '🟢 OK' }, { week: '2026-11-24', ton: 13200, status: '🟠 uwaga', why: 'skok obciążenia' }],
  };
  const k = klient(d, { today: '2026-11-27' });
  assert.equal(k.naglowek, 'Blok B3 · tydz. 9 z 12 · PRO');
  assert.deepEqual(k.sygnaly, ['🟠 tydzień: uwaga (skok obciążenia)', '🟠 ból kolano 4/10 (25.11)', '🟠 dyspozycja: uwaga']);
  assert.deepEqual(k.liczby, { ten_tydzien: '1/3', sr_rpe_sesji: 7.5, tonaz_tydzien_t: 13.2, tonaz_zmiana_proc: 10, filmy_bez_komentarza_14dni: 1 });
  assert.equal(k.sila.length, 1, 'Martwy bez serii w Logu, rozgrzewka (sekcja R) poza siłą');
  assert.deepEqual(k.sila[0].tygodnie, [7, 8, 9]);
  assert.equal(k.sila[0].e1rm_kg, Math.round(95 * (1 + 6 / 30) * 2) / 2, 'FAIL i rozgrzewka R1 pominięte');
  assert.equal(k.sila[0].zmiana_kg, Math.round((k.sila[0].e1rm_kg - k.sila[0].punkty[0]) * 10) / 10);
  // karta bez danych: bez wyjątku
  assert.deepEqual(karta({ cfg: {} }, '2026-11-27', [], {}).sygnaly, []);
  // narzędzie wskazuje kartę, karta nie sięga do sieci poza linkiem do panelu przez gospodarza
  assert.equal(TOOLS.find(t => t.name === 'klient')._meta.ui.resourceUri, UI_KLIENT);
  assert.match(KLIENT_HTML, /ui\/open-link/);
  assert.deepEqual(KLIENT_HTML.match(/https?:\/\/[^'"\s]+/g).filter(u => !/www\.w3\.org/.test(u)), ['https://likegreekgod.github.io/trening/trener.html']);
  new Function(KLIENT_HTML.match(/<script>([\s\S]*)<\/script>/)[1]);
});

test('filmy: lista bez linków, karta filmu z biletem tylko dla karty, klatki jako zdjęcia, komentarz', async () => {
  const V = { id: 'ola', name: 'Ola', at: '2026-11-25', week: 9, day: 'A', order: 1, ex: 'Przysiad', set: '4', kg: 95, reps: '5', rpe: 9, typ: '', note: 'kolano', swap: '',
    file: 'FILE_abcdefghijklmnopqrstuv', link: 'https://drive.google.com/file/d/FILE_abcdefghijklmnopqrstuv/view', kom: '', komT: '', komD: '', rep: '' };
  const V2 = Object.assign({}, V, { set: '3', kom: 'ok', komT: 'ok' }), P = { videos: [V, V2, Object.assign({}, V, { id: 'ewa', name: 'Ewa' })] };
  const f = filmy(P, 'ola');
  assert.deepEqual(f, { filmy: [{ ref: 'ola|9|A|1|4', klient: 'Ola', data: '2026-11-25', cwiczenie: 'Przysiad', seria: '4', wykonanie: '95×5 🔴', uwagi_klienta: 'kolano' }], razem: 1 });
  assert.equal(filmy(P, '', true).razem, 3);
  assert.doesNotMatch(JSON.stringify(filmy(P, '', true)), /drive|FILE_/);
  assert.deepEqual(refParse('ola|9|A|1|4'), { id: 'ola', week: 9, day: 'A', order: 1, set: '4' });
  assert.throws(() => refParse('ola|9|A'), /Zły identyfikator/);
  assert.equal(filmRef(V), 'ola|9|A|1|4');
  // film: bilet przez o.ticket, w treści dla Claude bez adresu
  const calls = [], api = async (fn, ...a) => { calls.push([fn, ...a]); return fn === 'trPulpit' ? P : fn === 'trFilm' ? { token: 'TOK' } : { text: a[5] }; };
  const store = {}, ctx = { api, today: '2026-11-27', origin: 'https://p.example', ticket: async (file, tok) => 'https://p.example/film/' + file + '/' + tok,
    store: async x => { store.k = x; return 'a'.repeat(32); }, load: async k => (k === 'a'.repeat(32) ? store.k : null) };
  const r = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'film', arguments: { ref: 'ola|9|A|1|4' } } }, ctx);
  assert.equal(r.result.structuredContent._ui.src, 'https://p.example/film/FILE_abcdefghijklmnopqrstuv/TOK');
  assert.doesNotMatch(r.result.content[0].text, /p\.example|TOK|FILE_/);
  assert.match((await handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'film', arguments: { ref: 'ola|1|A|1|1' } } }, ctx)).result.content[0].text, /Nie ma filmu/);
  // klatki: zapis (tylko karta) → odczyt jako zdjęcia
  const jpg = Buffer.from('jpeg').toString('base64');
  const z = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'klatki_zapisz', arguments: { ref: 'ola|9|A|1|4', klatki: [{ t: 4.234, jpg }, { t: 5, jpg }] } } }, ctx);
  assert.equal(z.result.structuredContent.klatki_id, 'a'.repeat(32));
  assert.match((await handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'klatki_zapisz', arguments: { ref: 'ola|9|A|1|4', klatki: [{ t: 1, jpg: '<script>' }] } } }, ctx)).result.content[0].text, /base64/);
  const k = await handle({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'klatki', arguments: { klatki_id: 'a'.repeat(32) } } }, ctx);
  const imgs = k.result.content.filter(c => c.type === 'image');
  assert.equal(imgs.length, 2); assert.equal(imgs[0].mimeType, 'image/jpeg'); assert.equal(imgs[0].data, jpg);
  assert.match(k.result.content[0].text, /Przysiad/); assert.deepEqual(k.result.structuredContent.chwile_s, [4.23, 5]);
  assert.match((await handle({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'klatki', arguments: { klatki_id: 'b'.repeat(32) } } }, ctx)).result.content[0].text, /wygasły/);
  // komentarz → trKomentarzFilm (zapis w dzienniku API)
  await handle({ jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'komentarz_filmu', arguments: { ref: 'ola|9|A|1|4', tekst: '0:05,0 kolano' } } }, ctx);
  assert.deepEqual(calls[calls.length - 1], ['trKomentarzFilm', 'ola', 9, 'A', 1, '4', '0:05,0 kolano']);
  // ta sama uwaga do kilku filmów: refy → „also” (tylko ten sam klient)
  await handle({ jsonrpc: '2.0', id: 71, method: 'tools/call', params: { name: 'komentarz_filmu', arguments: { ref: 'ola|9|A|1|2', tekst: 'łokcie wyżej', refy: ['ola|9|A|1|1', 'ola|9|A|1|3'] } } }, ctx);
  assert.deepEqual(calls[calls.length - 1], ['trKomentarzFilm', 'ola', 9, 'A', 1, '2', 'łokcie wyżej', [{ week: 9, day: 'A', order: 1, set: '1' }, { week: 9, day: 'A', order: 1, set: '3' }]]);
  const zly = await handle({ jsonrpc: '2.0', id: 72, method: 'tools/call', params: { name: 'komentarz_filmu', arguments: { ref: 'ola|9|A|1|2', tekst: 'x', refy: ['ala|9|A|1|1'] } } }, ctx);
  assert.match(JSON.stringify(zly), /tego samego klienta/);
  assert.ok(ZAPIS.includes('trKomentarzFilm'));
  // narzędzia i karta
  const T = n => TOOLS.find(t => t.name === n);
  assert.equal(T('film')._meta.ui.resourceUri, UI_FILM);
  assert.deepEqual(T('klatki_zapisz')._meta.ui.visibility, ['app']);
  const rr = await handle({ jsonrpc: '2.0', id: 8, method: 'resources/read', params: { uri: UI_FILM } }, ctx);
  assert.deepEqual(rr.result.contents[0]._meta.ui.csp.resourceDomains, ['https://p.example']);
  assert.match(FILM_HTML, /klatki_zapisz/); assert.match(FILM_HTML, /ui\/message/); assert.match(FILM_HTML, /komentarz_filmu/);
  assert.doesNotMatch(FILM_HTML, /https?:\/\/(?!www\.w3)/);
  new Function(FILM_HTML.match(/<script>([\s\S]*)<\/script>/)[1]);
});

test('tor: postęp prędkości i toru ćwiczenia (liczby dla Claude, tory tylko dla karty)', async () => {
  const L = (data, seria, kg, v, x, note) => ({ tydzien: 1, jednostka: 'T1', data, nr_cw: 1, cwiczenie: 'Przysiad tylny', seria, kg, powt: 5, vbt_ms: v, vbt_peak: v + 0.4, wysokosc_cm: 58,
    sciezka: JSON.stringify([[0, 0], [x, 30], [x / 2, 58]]), notatka_trenera: note || '', film_link: 'https://drive.google.com/file/d/a/view' });
  const d = { cfg: { name: 'Ania' }, logs: [L('2026-11-03', 2, 80, 0.55, 3), L('2026-11-03', 3, 80, 0.5, 4), L('2026-11-10', 2, 82, 0.58, 2.5, 'kolana lepiej'),
    { cwiczenie: 'Przysiad tylny', seria: 1, data: '2026-11-10', vbt_ms: '' }, { cwiczenie: 'Rwanie', seria: 1, data: '2026-11-12', vbt_ms: 1.7, kg: 60 }] };
  const a = tor(d, '');
  assert.deepEqual(a.cwiczenia.map(c => [c.cwiczenie, c.analiz]), [['Rwanie', 1], ['Przysiad tylny', 3]]);
  const b = tor(d, 'przysiad tylny');
  assert.equal(b.cwiczenie, 'Przysiad tylny'); assert.match(b.miara, /^MCV/);
  assert.deepEqual(b.najlepsza_dnia, [{ data: '2026-11-03', predkosc_ms: 0.55, kg: 80 }, { data: '2026-11-10', predkosc_ms: 0.58, kg: 82 }]);
  assert.deepEqual(b.serie.map(x => [x.seria, x.odchylenie_toru_cm]), [['2', 3], ['3', 4], ['2', 2.5]]);
  assert.equal(b.serie[2].wnioski_trenera, 'kolana lepiej');
  assert.equal(b._ui.tory.length, 3); assert.equal(b._ui.oly, false);
  assert.match(tor(d, 'Rwanie').miara, /^v max/);
  // ta sama reguła co panel: grupa z planu, potem nazwa („Push press” = bój, „Podrzut … RDL” nie)
  const o = (n, group) => tor({ cfg: {}, plan: group ? [{ name: n, group }] : [], logs: [{ cwiczenie: n, seria: 1, data: '2026-11-12', vbt_ms: 1.2, kg: 60 }] }, n)._ui.oly;
  assert.deepEqual([o('Push press'), o('Clean RDL'), o('Ciąg rwaniowy'), o('Kompleks Oli'), o('Kompleks Oli', 'P'), o('Snatch grip', 'I')], [true, false, true, false, true, false]);
  assert.match(tor(d, 'Martwy ciąg').uwaga, /Brak analizy/);
  // names z serwera (25.12): kilka zapisów nazwy = jedno ćwiczenie
  const j = tor(Object.assign({}, d, { logs: d.logs.concat(Object.assign(L('2026-11-17', 1, 85, 0.5, 2), { cwiczenie: 'Back Squat' })), names: { 'back squat': 'Back Squat', 'przysiad tylny': 'Back Squat' } }), 'przysiad tylny');
  assert.equal(j.cwiczenie, 'Back Squat'); assert.equal(j.serie.length, 4);
  const out = await run('tor', { id: 'Ania', cwiczenie: 'Przysiad tylny' }, async (fn, id) => { assert.equal(fn, 'trKlient'); assert.equal(id, 'ania'); return d; });
  assert.equal(out.serie.length, 3);
  assert.equal(TOOLS.find(t => t.name === 'tor')._meta.ui.resourceUri, UI_TOR);
  assert.doesNotMatch(TOR_HTML, /https?:\/\/(?!www\.w3)/);
  new Function(TOR_HTML.match(/<script>([\s\S]*)<\/script>/)[1]);
});

test('dodaj_klienta: domyślnie PROSTY, flagi do trKlientNowy, odpowiedź z id, linkiem i flagami', async () => {
  const calls = [];
  const api = async (fn, ...a) => { calls.push([fn, ...a]); const f = a[0];
    return { id: 'ola-k', name: 'Ola K.', on: true, mode: f.mode, scale: f.scale || 'RPE', swap: f.swap || 'NIE', masters: f.masters, extra: f.extra || 0, pain: !!f.pain,
      oly: f.oly === undefined ? 5 : f.oly, own: f.own !== false, edit: !!f.edit, link: 'https://x/?k=kabcdef12345' }; };
  const r = await run('dodaj_klienta', { imie: ' Ola K. ' }, api);
  assert.deepEqual(calls[0], ['trKlientNowy', { imie: 'Ola K.', mode: 'PROSTY', masters: false }]);
  assert.equal(r.klient_id, 'ola-k'); assert.equal(r.link, 'https://x/?k=kabcdef12345');
  assert.deepEqual(r.flagi, { tryb: 'PROSTY', dod_serie: 0, masters: false, zamiana: 'NIE', skala: 'RPE', bol: false, sufit_oly: 5, wlasne: true, edycja: false, aktywny: true });
  await run('dodaj_klienta', { imie: 'Jan', klient_id: 'jan-2', tryb: 'pro', dod_serie: 2, masters: true, zamiana: 'DOWOLNA', skala: 'RIR', bol: true, sufit_oly: 0, wlasne: false, edycja: true }, api);
  assert.deepEqual(calls[1], ['trKlientNowy', { imie: 'Jan', id: 'jan-2', mode: 'PRO', extra: 2, masters: true, swap: 'DOWOLNA', scale: 'RIR', pain: true, oly: 0, own: false, edit: true }]);
  await assert.rejects(run('dodaj_klienta', {}, api), /imie/);
  await assert.rejects(run('dodaj_klienta', { imie: 'A', zamiana: 'TAK' }, api), /Zamiana/);
  await assert.rejects(run('dodaj_klienta', { imie: 'A', dod_serie: 9 }, api), /Dodatkowe serie/);
  await assert.rejects(run('dodaj_klienta', { imie: 'A', sufit_oly: -1 }, api), /Sufit/);
  assert.equal(calls.length, 2, 'błędne dane nie idą do serwera');
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
  assert.ok(TOOLS.find(t => t.name === 'dodaj_klienta').inputSchema.required.includes('imie'));
});

test('pakiet: dodaj (domyślnie) / ustaw przez trPakiet, ile zostało, walidacja', async () => {
  const calls = [];
  const api = async (fn, ...a) => { calls.push([fn, ...a]); if (a[0] === 'nikt') throw new Error('Nie ma klienta „nikt”.');
    return { n: 10, left: 6, used: 4, from: '2026-11-01', to: '2026-12-31', prev: a[1].mode === 'ustaw' ? 4 : null }; };
  const r = await run('pakiet', { id: 'Maciek', treningi: 2 }, api);
  assert.deepEqual(calls[0], ['trPakiet', 'maciek', { mode: 'dodaj', n: 2 }]);
  assert.equal(r.zostalo, 6); assert.equal(r.bylo, undefined, 'bez pakietu przed = brak „bylo”');
  const u = await run('pakiet', { id: 'maciek', treningi: 6, tryb: 'ustaw', notatka: 'gotówka', data: '2026-11-27' }, api);
  assert.deepEqual(calls[1], ['trPakiet', 'maciek', { mode: 'ustaw', n: 6, note: 'gotówka', date: '2026-11-27' }]);
  assert.equal(u.bylo, 4); assert.equal(u.zostalo, 6); assert.equal(u.klient_widzi, 'nie');
  await run('pakiet', { id: 'maciek', treningi: 2, widoczny: true }, api);
  assert.deepEqual(calls[2], ['trPakiet', 'maciek', { mode: 'dodaj', n: 2, show: true }]);
  for (const t of [0, -2, 1.5]) await assert.rejects(run('pakiet', { id: 'maciek', treningi: t }, api), /Liczba treningów/);
  await assert.rejects(run('pakiet', { id: 'maciek', treningi: 1, tryb: 'zabierz' }, api), /Tryb/);
  await assert.rejects(run('pakiet', { id: 'nikt', treningi: 1 }, api), /Nie ma klienta/);
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
});

test('trening prowadzony: start, ćwiczenie (drabinka), serie w planie, zakończenie, przeniesienie; P oznaczone w kalendarzu, karcie i jednostce', async () => {
  const calls = [];
  const api = async (fn, ...a) => { calls.push([fn, ...a]);
    if (fn === 'trProwadzonyStart') return { week: 3, day: 'P2', date: '2026-11-27', title: 'Trening z trenerem', made: !!a[1].ex, name: 'Maciek', cwiczenia: a[1].ex ? ['1 Z-Press: 30×12'] : undefined, ostrzezenia: [] };
    if (fn === 'trProwadzonyCw') return { week: 3, day: 'P2', cwiczenia: ['2 Front Squat: 30×9, 30×8', '3 Push-Up: 1, 2'], ostrzezenia: ['Pompki X: nie ma w bazie ćwiczeń, więc brak filmu i partii'] };
    if (fn === 'trSerie') return { n: 4, cwiczenia: ['1 Przysiad: 80×5 🟢, 80×5 🟢'] };
    if (fn === 'trZakoncz') return { week: 3, day: 'P2', name: 'Maciek', led: true, feel: 4, rpe: 9, minutes: 50, pain: '', pkg: { before: 1, after: 0, on: true }, warn: [] };
    if (fn === 'trZPlanu') return { week: 1, from: 'S1', day: 'P1', rows: 3, closed: true, pkg: { before: 2, after: 1 }, name: 'Maciek' };
  };
  const st = await run('prowadzony_start', { id: 'Maciek' }, api);
  assert.deepEqual(calls[0], ['trProwadzonyStart', 'maciek', {}]);
  assert.equal(st.jednostka, 'P2'); assert.equal(st.tydzien, 3); assert.match(st.nowa, /otwarta/); assert.match(st.podglad, /#k\/maciek\/sesje$/);
  const st2 = await run('prowadzony_start', { id: 'maciek', cwiczenia: [{ cwiczenie: 'Z-Press', serie: [{ kg: '30', powt: '12' }] }] }, api);
  assert.deepEqual(calls[1][2].ex, [{ cwiczenie: 'Z-Press', serie: [{ kg: '30', powt: '12' }] }]); assert.equal(st2.nowa, 'tak');
  const lad = [9, 8].map(p => ({ kg: 30, powt: p })), pu = [1, 2].map(p => ({ powt: p, swiatlo: 'lekko' }));
  const cw = await run('prowadzony_cwiczenie', { id: 'maciek', tydzien: 3, jednostka: 'P2', cwiczenia: [{ cwiczenie: 'Front Squat', obwod: 'A', serie: lad }, { cwiczenie: 'Push-Up', obwod: 'A', serie: pu }] }, api);
  assert.deepEqual(calls[2], ['trProwadzonyCw', 'maciek', { week: 3, day: 'P2', ex: [
    { cwiczenie: 'Front Squat', obwod: 'A', serie: [{ kg: '30', powt: '9' }, { kg: '30', powt: '8' }] },
    { cwiczenie: 'Push-Up', obwod: 'A', serie: [{ powt: '1', swiatlo: 'lekko' }, { powt: '2', swiatlo: 'lekko' }] }] }]);
  assert.equal(cw.cwiczenia.length, 2); assert.equal(cw.ostrzezenia.length, 1);
  await assert.rejects(run('zapisz_serie', { id: 'maciek', tydzien: 3, jednostka: 'S1' }, api), /serie/);
  const zs = await run('zapisz_serie', { id: 'maciek', tydzien: 3, jednostka: 'S1', wszystkie_wg_planu: true, serie: [{ nr: 1, seria: '2', swiatlo: 'ciezko' }] }, api);
  assert.deepEqual(calls[3], ['trSerie', 'maciek', { week: 3, day: 'S1', sets: [{ nr: 1, seria: '2', swiatlo: 'ciezko' }], all: true }]); assert.equal(zs.serii, 4);
  const zd = await run('zapisz_serie', { id: 'maciek', tydzien: 3, jednostka: 'S1', serie: [{ nr: 1, seria: '5', usun: true, kg: '157.5' }] }, api);   // usun: tylko nr i seria
  assert.deepEqual(calls.pop(), ['trSerie', 'maciek', { week: 3, day: 'S1', sets: [{ nr: 1, seria: '5', usun: true }], all: false }]); assert.equal(zd.zapisano, true);
  const z = await run('zakoncz_jednostke', { id: 'maciek', tydzien: 3, jednostka: 'P2', samopoczucie: 4, rpe_sesji: 9 }, api);
  assert.deepEqual(calls[4], ['trZakoncz', 'maciek', { week: 3, day: 'P2', samopoczucie: 4, rpe_sesji: 9 }], 'bez zdejmij_z_pakietu: serwer bierze domyślne (tak)');
  assert.equal(z.pakiet, 'było 1 → zostało 0'); assert.match(z.rodzaj, /prowadzony/);
  await run('zakoncz_jednostke', { id: 'maciek', tydzien: 3, jednostka: 'S1', zdejmij_z_pakietu: false }, api);
  assert.equal(calls[5][2].pkg, false);
  const m = await run('prowadzony_z_planu', { id: 'maciek', tydzien: 1, jednostka: 'S1' }, api);
  assert.equal(m.jest, 'P1'); assert.equal(m.pakiet, 'było 2 → zostało 1');
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
  ['prowadzony_start', 'prowadzony_cwiczenie', 'zapisz_serie', 'zakoncz_jednostke', 'prowadzony_z_planu'].forEach(n => {
    const t = TOOLS.find(x => x.name === n); assert.ok(t, n); assert.match(t.description, /wyraźną prośbę trenera/);
    assert.equal(t.annotations.readOnlyHint, false); assert.equal(t.annotations.destructiveHint, false);
  });
  ['prowadzony_cwiczenie', 'zapisz_serie'].forEach(n => assert.equal(TOOLS.find(x => x.name === n).annotations.idempotentHint, true));
  // oznaczenie P: kalendarz, jednostka, karta (nie w „nadchodzących” planu)
  const kal = kalendarz({ from: '2026-11-24', to: '2026-11-30', units: [{ date: '2026-11-27', name: 'Maciek', id: 'maciek', week: 3, day: 'P2', st: 'done', prow: true, led: true, ex: 2, done: 10, sets: 10 }] });
  assert.match(kal.jednostki[0].rodzaj, /prowadzony/);
  const d = { cfg: { id: 'maciek', name: 'Maciek' }, plan: [{ week: 3, day: 'P2', order: 1, name: 'Z-Press', sets: 4, reps: '12,12,9,8', date: '2026-11-28', led: true, title: 'Trening z trenerem' }], logs: [], sessions: [] };
  assert.match(jednostka(d, 3, 'P2').rodzaj, /prowadzony/);
  assert.equal(klient(d, { today: '2026-11-27' }).nadchodzace_jednostki, undefined, 'P nie jest nadchodzącą jednostką planu');
});

test('wczytaj_plan: domyślnie podgląd (trPlanPodglad), zapis tylko z zapisz: true (trWczytajPlan)', async () => {
  const calls = [], api = async (fn, ...args) => { calls.push([fn, args]);
    return fn === 'trPlanPodglad' ? { ok: true, klienci: ['ola'], jednostki: [{ klient: 'ola', tydzien: 7, jednostka: 'A', tytul: 'Dół', data: '2026-12-07', blok: 'B2', cwiczen: 4 }], bledy: [], uwagi: ['ola tyg. 3 A: zmieniona po wczytaniu …'], notatki: [], usunieto: [] }
      : { status: 'OK (uwagi)', klienci: ['ola'], wierszy: 4, usunieto: 0, notatki: ['zostawiono 1 jedn. zmienionych po wczytaniu'], uwagi: ['x'] }; };
  const w = [{ klient: 'ola', tydzien: 7, jednostka: 'A', nr: 1, cwiczenie: 'Przysiad', serie: 3, powt: '5' }];
  let r = await run('wczytaj_plan', { wiersze: w }, api);
  assert.equal(r.podglad, true); assert.equal(r.mozna_wczytac, 'tak'); assert.equal(r.jednostki[0].cwiczen, 4);
  r = await run('wczytaj_plan', { wiersze: w, zapisz: true }, api);
  assert.equal(r.zapisano, true); assert.equal(r.status, 'OK (uwagi)');
  assert.deepEqual(calls.map(c => c[0]), ['trPlanPodglad', 'trWczytajPlan']);
  assert.deepEqual(calls[1][1], [w]);
  await assert.rejects(run('wczytaj_plan', { wiersze: [] }, api), /Brak wierszy/);
  assert.ok(ZAPIS.includes('trWczytajPlan') && !ZAPIS.includes('trPlanPodglad'));
});

test('przesun z potwierdzeniem zmiany tygodnia, kopiuj, usun_jednostke', async () => {
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]); const m = args[1];
    if (fn === 'trPrzesun') return m.confirm ? { date: m.date, n: 2, week: 4, day: 'A2', block: 'B1', from: '3|A' } : { ask: { week: 3, day: 'A', toWeek: 4, toDay: 'A2', block: 'B1', fromBlock: 'B1', date: m.date } };
    if (fn === 'trKopiuj') return { made: [{ week: 5, day: 'A2', from: '4|A', date: '2026-12-14' }], n: 4 };
    return { n: 3, week: 4, day: 'B', title: 'Góra', date: '2026-12-09' }; };
  let r = await run('przesun', { id: 'Ola', tydzien: 3, jednostka: 'A', data: '2026-12-08' }, api);
  assert.equal(r.zapisano, false); assert.match(r.wymaga_potwierdzenia, /tyg\. 3 przejdzie do tyg\. 4 jako A2.*potwierdz: true/);
  r = await run('przesun', { id: 'ola', tydzien: 3, jednostka: 'A', data: '2026-12-08', potwierdz: true }, api);
  assert.deepEqual(r, { zapisano: true, nowa_data: '2026-12-08', tydzien: 4, jednostka: 'A2', blok: 'B1', z: 'tyg. 3 A', wierszy: 2 });
  assert.deepEqual(calls[1], ['trPrzesun', 'ola', { week: 3, day: 'A', date: '2026-12-08', confirm: true }]);
  r = await run('kopiuj', { id: 'ola', jednostki: [{ tydzien: 4, jednostka: 'A' }], do_tygodnia: 5 }, api);
  assert.deepEqual(r.powstalo, [{ tydzien: 5, jednostka: 'A2', data: '2026-12-14', z: 'tyg. 4 A' }]);
  assert.deepEqual(calls[2], ['trKopiuj', 'ola', { units: [{ week: 4, day: 'A' }], toWeek: 5 }]);
  r = await run('usun_jednostke', { id: 'ola', tydzien: 4, jednostka: 'B' }, api);
  assert.equal(r.usunieto, true); assert.deepEqual(calls[3], ['trUsunJednostke', 'ola', { week: 4, day: 'B' }]);
  assert.ok(ZAPIS.includes('trKopiuj') && ZAPIS.includes('trUsunJednostke'));
  await run('przesun', { id: 'ola', tydzien: 4, jednostka: 'A2', data: '2026-12-01', potwierdz: true, kod: 'A' }, api);   // cofnięcie z dawnym kodem
  assert.deepEqual(calls[4], ['trPrzesun', 'ola', { week: 4, day: 'A2', date: '2026-12-01', confirm: true, as: 'A' }]);
});

test('kalendarz Dzień / Tydzień / Miesiąc (zakres, ćwiczenia w widoku dnia), plan_bloku (siatka tygodni, bloki, bez daty), karty', async () => {
  assert.deepEqual(kalZakres('', '', '2026-12-02'), { widok: 'tydzien', data: '2026-12-02', od: '2026-11-30', do: '2026-12-06' });
  assert.deepEqual(kalZakres('dzień', '2026-12-03', '2026-12-02'), { widok: 'dzien', data: '2026-12-03', od: '2026-12-03', do: '2026-12-03' });
  assert.deepEqual(kalZakres('miesiac', '2026-12-15', 'x'), { widok: 'miesiac', data: '2026-12-15', od: '2026-11-30', do: '2027-01-03' });
  assert.deepEqual(kalZakres('miesiac', '2026-02-10', 'x'), { widok: 'miesiac', data: '2026-02-10', od: '2026-01-26', do: '2026-03-01' });
  assert.deepEqual([kalWidok('2026-12-03', '2026-12-03'), kalWidok('2026-11-30', '2026-12-06'), kalWidok('2026-12-01', '2026-12-14')], ['dzien', 'tydzien', 'miesiac']);
  const U = (o) => Object.assign({ date: '2026-12-03', name: 'Kuba', id: 'kuba', week: 6, day: 'S2', title: 'Rwanie', block: 'B3', st: 'wait', ex: 2, done: 0, sets: 10 }, o);
  const KD = { cfg: { id: 'kuba', name: 'Kuba' }, plan: [{ week: 6, day: 'S2', order: 2, name: 'Plank boczny', prio: 'K', sets: 3, reps: '30 s' }, { week: 6, day: 'S2', order: 1, name: 'Rwanie', prio: 'A', sets: 6, reps: '2', pct: 0.75, rpe: 8 }] };
  const calls = [], api = async (fn, ...a) => { calls.push([fn, ...a]); return fn === 'trKlient' ? KD : { from: a[0], to: a[1], today: '2026-12-02', units: [U(), U({ id: 'ewa', name: 'Ewa', day: 'C', st: 'done', done: 10 })], undated: [] }; };
  let r = await run('kalendarz', { widok: 'dzien', data: '2026-12-03' }, api, { today: '2026-12-02' });
  assert.deepEqual(calls.map(c => c[0]), ['trKalendarz', 'trKlient', 'trKlient']);
  assert.equal(r.widok, 'dzien'); assert.deepEqual(r.jednostki[0].plan, ['Rwanie · 75% · 6×2 · RPE ≤ 8', 'Plank boczny · K · 3×30 s']);
  assert.equal(r.jednostki[0].przesun, true); assert.equal(r.jednostki[1].przesun, undefined, 'zrobionej nie przesuwa');
  calls.length = 0; r = await run('kalendarz', {}, api, { today: '2026-12-02' });
  assert.deepEqual(calls, [['trKalendarz', '2026-11-30', '2026-12-06']]); assert.equal(r.widok, 'tydzien'); assert.equal(r.jednostki[0].plan, undefined);
  calls.length = 0; r = await run('kalendarz', { od: '2026-12-01', do: '2026-12-14' }, api, { today: '2026-12-02' });
  assert.deepEqual(calls, [['trKalendarz', '2026-12-01', '2026-12-14']]); assert.equal(r.widok, 'miesiac');
  await assert.rejects(run('kalendarz', { od: '2026-12-01' }, api), /do/);
  assert.equal(cwLine({ name: 'Przysiad', kg: 102.5, sets: 4, reps: '5', added: true }), '+ Przysiad · 102,5 kg · 4×5');
  assert.equal(cwLine({ name: 'Pompki', kg: 'BW', sets: 3, reps: '10' }), 'Pompki · BW · 3×10');
  // plan bloku
  const P = (w, d, date, o) => Object.assign({ week: w, day: d, order: 1, name: 'X ' + d, sets: 4, reps: '5', date, title: d === 'A' ? 'Dół' : 'Góra', block: w > 2 ? 'B2' : 'B1' }, o);
  const AD = { cfg: { id: 'ania', name: 'Ania' }, plan: [P(1, 'A', '2026-11-09'), P(2, 'A', '2026-11-16'), P(3, 'A', '2026-11-23'), P(3, 'B', '2026-11-26'), P(3, 'B', '2026-11-26', { order: 2, name: 'Y', sets: 3 }),
    P(4, 'A', '2026-11-30'), P(4, 'B', ''), P(5, 'A', ''), P(4, 'W1', '2026-12-01', { own: true }), P(4, 'P1', '2026-12-02', { led: true }), P(4, 'A', '2026-11-30', { order: 51, added: true, name: 'Plank' })],
    logs: [{ tydzien: 3, jednostka: 'A', seria: '1', wykonane: 'TAK' }, { tydzien: 3, jednostka: 'B', seria: '1', wykonane: 'TAK' }], sessions: [{ tydzien: 3, jednostka: 'A' }] };
  const pb = planBloku(AD, '', '2026-11-26');
  assert.equal(pb.blok, 'B2'); assert.deepEqual(pb.bloki, [{ blok: 'B1', od_tygodnia: 1, zrobione: '0/2' }, { blok: 'B2', od_tygodnia: 3, zrobione: '1/5' }]);
  assert.equal(pb.naglowek, 'Blok B2 · tydz. 3 z 5');
  assert.deepEqual(pb.tygodnie.map(w => [w.tydzien, w.od, w.do, (w.jednostki || []).map(u => u.jednostka + u.dzien_tyg + ':' + u.stan)]),
    [[3, '2026-11-23', '2026-11-29', ['A0:zrobiona', 'B3:w trakcie']], [4, '2026-11-30', '2026-12-06', ['A0:zaplanowana']], [5, '2026-12-07', '2026-12-13', []]]);
  assert.deepEqual(pb.bez_daty.map(u => u.tydzien + u.jednostka), ['4B', '5A']);
  assert.equal(pb.tygodnie[0].jednostki[1].serie, 7); assert.equal(pb.tygodnie[1].jednostki[0].serie, 4, 'dopisane przez klienta poza seriami planu');
  assert.deepEqual(pb._ui.cw['4|A'], ['X A · 4×5', '+ Plank · 4×5']);
  assert.equal(pb.nastepny_tydzien, 6); assert.equal(pb.tygodnie[1].jednostki[0].przesun, true); assert.equal(pb.tygodnie[0].jednostki[0].przesun, undefined);
  assert.equal(planBloku(AD, 'b1', '2026-11-26').blok, 'B1');
  assert.match(planBloku(AD, 'B9', '2026-11-26').blad, /nie ma bloku „B9”.*B1, B2/);
  assert.match(planBloku({ cfg: {}, plan: [] }, '', '2026-11-26').uwaga, /nie ma planu/);
  const pr = await run('plan_bloku', { id: 'Ania', blok: 'B1' }, async (fn, id) => { assert.deepEqual([fn, id], ['trKlient', 'ania']); return AD; }, { today: '2026-11-26' });
  assert.equal(pr.blok, 'B1');
  // karty: narzędzia wskazują zasoby, skrypty bez błędu składni, tylko narzędzia z listy
  assert.equal(TOOLS.find(t => t.name === 'kalendarz')._meta.ui.resourceUri, UI_KAL);
  assert.equal(TOOLS.find(t => t.name === 'plan_bloku')._meta.ui.resourceUri, UI_PLAN);
  assert.equal(TOOLS.find(t => t.name === 'kalendarz').inputSchema.required, undefined);
  for (const h of [KAL_HTML, PLAN_HTML]) {
    new Function(h.match(/<script>([\s\S]*)<\/script>/)[1]);
    const used = [...h.matchAll(/call\('([a-z_]+)'/g)].map(m => m[1]);
    used.forEach(n => assert.ok(TOOLS.find(t => t.name === n), 'karta woła nieznane narzędzie ' + n));
    assert.doesNotMatch(h, /https?:\/\/(?!www\.w3|likegreekgod\.github\.io\/trening\/trener\.html)/, 'karta nie sięga do sieci');
  }
});

test('cwiczenia: szukanie (odczyt), alias i nowe ćwiczenie (zapisy), propozycje w ostrzeżeniach', async () => {
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]);
    if (fn === 'trCwSzukaj') return { q: args[0], razem: 2, cwiczenia: [{ nazwa: 'Press', aliasy: ['OHP'], grupa: 'I', grupa_z_nazwy: true, partie: [], film: true, wynik: 1, trafienie: 'OHP' },
      { nazwa: 'Push Press', aliasy: [], grupa: 'P', partie: ['barki'], film: false, wynik: 0.6 }] };
    if (fn === 'trCwAlias') return { name: 'Press', alias: args[1], same: false, aliases: ['OHP', args[1]], note: '' };
    if (fn === 'trCwZmien') return { name: args[0].nazwa, zmiany: ['partie: dwugłowe → dwugłowe uda; pośladki'], warn: [], row: { aliasy: '', grupa: '', partia: 'dwugłowe uda; pośladki', instruktaz: '' } };
    if (fn === 'trCwDodaj') return { name: 'Landmine Press', row: { aliasy: 'Wyciskanie landmine', grupa: '', partia: 'barki', instruktaz: '' }, filled: false, warn: [] };
    if (fn === 'trPlan') return { n: 1, weeks: [3], warn: ['wyciskanie stjąc: nie ma w bazie ćwiczeń, więc brak filmu i partii; najbliższe w bazie: Press'], unknown: [{ cwiczenie: 'wyciskanie stjąc', propozycje: [{ nazwa: 'Press', alias: 'Wyciskanie sztangi nad głowę stojąc' }] }] };
    if (fn === 'trProwadzonyCw') return { week: 3, day: 'P1', cwiczenia: ['1 X: 40×5'], ostrzezenia: ['X: nie ma w bazie'], nie_w_bazie: [{ cwiczenie: 'X', propozycje: [{ nazwa: 'Press' }] }, { cwiczenie: 'Y', propozycje: [] }] };
    return {}; };
  const r = await run('cwiczenia', { q: 'OHP', limit: 5 }, api);
  assert.deepEqual(calls[0], ['trCwSzukaj', 'OHP', { limit: 5 }]);
  assert.deepEqual(r.cwiczenia[0], { nazwa: 'Press', aliasy: ['OHP'], grupa: 'I', grupa_z_nazwy: true, film: 'tak', wynik: 1, trafienie: 'OHP' });
  assert.equal(r.cwiczenia[1].film, 'nie');
  assert.deepEqual(cwSzukajTxt({ q: 'Clean + X', razem: 0, cwiczenia: [], kompleks: true, rozpoznany: false, partie: ['czworogłowe'],
    skladowe: [{ czesc: 'Clean', nazwa: 'Clean', wynik: 1, film: true, partie: [], grupa: 'P' }, { czesc: 'X', w_bazie: false, propozycje: [{ nazwa: 'Press' }] }] }),
  { q: 'Clean + X', razem: 0, cwiczenia: [], kompleks: 'tak', rozpoznany: 'nie', partie: ['czworogłowe'],
    skladowe: [{ czesc: 'Clean', nazwa: 'Clean', wynik: 1, film: 'tak', grupa: 'P' }, { czesc: 'X', w_bazie: 'nie', propozycje: [{ nazwa: 'Press' }] }] });
  await run('cwiczenia', { strona: 2 }, api);
  assert.deepEqual(calls[1], ['trCwSzukaj', '', { strona: 2 }]);
  assert.deepEqual(await run('cwiczenie_alias', { nazwa: 'Press', alias: 'Wyciskanie stojąc' }, api),
    { zapisano: true, cwiczenie: 'Press', alias: 'Wyciskanie stojąc', aliasy: ['OHP', 'Wyciskanie stojąc'] });
  const d = await run('cwiczenie_dodaj', { nazwa: 'Landmine Press', aliasy: ['Wyciskanie landmine'], partie: ['barki'], grupa: '' }, api);
  assert.deepEqual(calls[3], ['trCwDodaj', { nazwa: 'Landmine Press', aliasy: ['Wyciskanie landmine'], partie: ['barki'] }]);
  assert.equal(d.film, 'nie');
  await assert.rejects(run('cwiczenie_alias', { nazwa: 'Press' }, api), /alias/);
  const zc = await run('cwiczenie_zmien', { nazwa: 'Dumbbell Romanian Deadlift', partie: ['dwugłowe uda', 'pośladki'] }, api);
  assert.deepEqual(calls[calls.length - 1], ['trCwZmien', { nazwa: 'Dumbbell Romanian Deadlift', partie: ['dwugłowe uda', 'pośladki'] }]);
  assert.deepEqual(zc, { zapisano: true, cwiczenie: 'Dumbbell Romanian Deadlift', zmiany: ['partie: dwugłowe → dwugłowe uda; pośladki'], partie: 'dwugłowe uda; pośladki', film: 'nie' });
  await run('cwiczenie_zmien', { nazwa: 'Press', film: '', usun_aliasy: ['OHP'] }, api);
  assert.deepEqual(calls[calls.length - 1], ['trCwZmien', { nazwa: 'Press', film: '', usun_aliasy: ['OHP'] }]);
  // zmien_plan: nowa nazwa ćwiczenia i propozycje dla nazwy spoza bazy
  const z = await run('zmien_plan', { id: 'ania', tydzien: 3, jednostka: 'B', zmiany: [{ nr: 1, cwiczenie: 'wyciskanie stjąc' }] }, api);
  assert.deepEqual(calls[calls.length - 1], ['trPlan', 'ania', { week: 3, day: 'B', ex: [{ order: 1, name: 'wyciskanie stjąc' }] }]);
  assert.equal(z.nie_w_bazie[0].propozycje[0].nazwa, 'Press');
  // inne ćwiczenie w zrobionym treningu (27.12): było → jest, liczba serii, serie z zamianą
  const zr = await run('zmien_plan', { id: 'ania', tydzien: 15, jednostka: 'P1', zmiany: [{ nr: 7, cwiczenie: 'Snatch High-Pull' }] },
    async () => ({ n: 1, weeks: [15], rows: [], ren: [{ order: 7, from: 'Clean High-Pull', to: 'Snatch High-Pull', sets: 2, skipped: 1 }], warn: [], unknown: [] }));
  assert.deepEqual(zr.zmienione_cwiczenia, [{ nr: 7, bylo: 'Clean High-Pull', jest: 'Snatch High-Pull', poprawione_serie: 2 }]);
  assert.match(zr.uwaga, /przeliczeniu/); assert.match(zr.ostrzezenia[0], /nr 7: serie z zamianą zostały bez zmian \(1\)/);
  assert.match(TOOLS.find(x => x.name === 'zmien_plan').description, /W jednostce zrobionej \(też zamkniętej P…\).*cwiczenie, obwod, emom i uwagi/);
  const pc = await run('prowadzony_cwiczenie', { id: 'ania', tydzien: 3, jednostka: 'P1', cwiczenia: [{ cwiczenie: 'X', serie: [{ powt: '5' }] }] }, api);
  assert.deepEqual(pc.nie_w_bazie, [{ cwiczenie: 'X', propozycje: [{ nazwa: 'Press' }] }]);
  calls.filter(c => c[0] !== 'trCwSzukaj').forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
  assert.ok(!ZAPIS.includes('trCwSzukaj'));
  const t = TOOLS.find(x => x.name === 'cwiczenia');
  assert.equal(t.annotations.readOnlyHint, true);
  ['cwiczenie_alias', 'cwiczenie_dodaj', 'cwiczenie_zmien'].forEach(n => assert.match(TOOLS.find(x => x.name === n).description, /Zapis tylko na wyraźną prośbę trenera; po zapisie powiedz, co zapisałeś/));
});

test('tempo: w planie jednostki z czasem pod napięciem, wyjątki klienta, zmien_plan i trening prowadzony', async () => {
  assert.equal(tutS('3010', '8'), 32); assert.equal(tutS('31X0', '6-8'), 40); assert.equal(tutS('2020', '8/str'), 64);
  assert.equal(tutS('3010', '30 s'), '', 'na czas: bez TUT'); assert.equal(tutS('', '8'), '');
  const d = JSON.parse(JSON.stringify(KLIENT));
  d.plan.find(r => r.week === 3 && r.day === 'A').tempo = '31X0';
  d.logs.filter(l => Number(l.tydzien) === 3 && l.jednostka === 'A' && /^\d+$/.test(String(l.seria))).forEach(l => { l.tempo = '-'; });
  const j = jednostka(d, 3, 'A');
  assert.equal(j.plan[0].tempo, '3-1-X-0'); assert.equal(j.plan[0].tut_s, 25);
  assert.equal(j.wykonanie[0].tempo_klient, 'tempo nie wyszło');
  assert.equal(jednostka(KLIENT, 3, 'B').plan[0].tempo, undefined, 'bez tempa: pole pomijane');
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]); return fn === 'trPlan' ? { n: 1, weeks: [3] } : { cwiczenia: [] }; };
  await run('zmien_plan', { id: 'ania', tydzien: 3, jednostka: 'B', zmiany: [{ nr: 1, tempo: '3-0-1-0' }, { nr: 2, tempo: '' }] }, api);
  await run('prowadzony_cwiczenie', { id: 'ania', tydzien: 3, jednostka: 'P1', cwiczenia: [{ cwiczenie: 'RDL', tempo: '3110', serie: [{ kg: 60, powt: 8 }] }] }, api);
  assert.deepEqual(calls[0][2].ex, [{ order: 1, tempo: '3-0-1-0' }, { order: 2, tempo: '' }]);
  assert.equal(calls[1][2].ex[0].tempo, '3110');
  for (const n of ['zmien_plan', 'prowadzony_start', 'prowadzony_cwiczenie']) assert.match(JSON.stringify(TOOLS.find(t => t.name === n).inputSchema), /tempo/, n);
});

test('superserie (28.11): zmien_plan z obwodem, narzędzie „polacz”, obwód w „jednostka”', async () => {
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]);
    if (fn === 'trPlan') return { n: 2, weeks: [2] };
    if (fn === 'trObwod') return args[1].off ? { ch: [], unit: [{ nr: 1, cwiczenie: 'Przysiad', obwod: '' }] }
      : { ch: [{ nr: 3, cwiczenie: 'Lat Pulldown', obwod: 'A', bylo: '' }, { nr: 4, cwiczenie: 'Hanging Leg Raise', obwod: 'A', bylo: '' }],
        unit: [{ nr: 1, cwiczenie: 'Przysiad', obwod: '' }, { nr: 3, cwiczenie: 'Lat Pulldown', obwod: 'A' }, { nr: 4, cwiczenie: 'Hanging Leg Raise', obwod: 'A' }] };
    return {}; };
  await run('zmien_plan', { id: 'marcin', tydzien: 2, jednostka: 'W1', zmiany: [{ nr: 3, obwod: 'a' }, { nr: 4, obwod: 'A', uwagi: 'bez bujania' }, { nr: 5, obwod: '' }] }, api);
  assert.deepEqual(calls[0], ['trPlan', 'marcin', { week: 2, day: 'W1', ex: [{ order: 3, circuit: 'A' }, { order: 4, note: 'bez bujania', circuit: 'A' }, { order: 5, circuit: '' }] }]);
  const r = await run('polacz', { id: 'Marcin', tydzien: 2, jednostka: 'W1', nr: [3, 4] }, api);
  assert.deepEqual(calls[1], ['trObwod', 'marcin', { week: 2, day: 'W1', nrs: [3, 4], off: false }]);
  assert.equal(r.zapisano, true);
  assert.deepEqual(r.obwody, [{ obwod: 'A', rodzaj: 'superseria', cwiczenia: ['3. Lat Pulldown', '4. Hanging Leg Raise'] }]);
  assert.deepEqual(r.zmiany[0], { nr: 3, cwiczenie: 'Lat Pulldown', obwod: 'A', bylo: '(osobno)' });
  const off = await run('polacz', { id: 'marcin', tydzien: 2, jednostka: 'W1', nr: [1], rozlacz: true }, api);
  assert.equal(off.zapisano, false); assert.match(off.info, /nie były w obwodzie/);
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
  const t = TOOLS.find(x => x.name === 'polacz');
  assert.match(t.description, /wyraźną prośbę trenera/);
  assert.deepEqual(t.inputSchema.required, ['id', 'tydzien', 'jednostka', 'nr']);
  assert.ok(TOOLS.find(x => x.name === 'zmien_plan').inputSchema.properties.zmiany.items.properties.obwod);
  // jednostka: obwód przy każdym ćwiczeniu (pusty = osobno)
  const d = { cfg: { name: 'Marcin' }, logs: [], sessions: [], plan: [
    { week: 2, day: 'W1', order: 1, name: 'Muscle Snatch', sets: 2, reps: '5', circuit: '' },
    { week: 2, day: 'W1', order: 3, name: 'Lat Pulldown', sets: 3, reps: '12', circuit: 'A' }] };
  assert.deepEqual(jednostka(d, 2, 'W1').plan.map(x => x.obwod), ['', 'A']);
});

test('pomin_jednostke (i cofnij), usun_cwiczenie, dodaj_cwiczenie (z_jednostki, po_nr), polacz_jednostki; pominięta w kalendarzu, jednostce i siatce', async () => {
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]); const m = args[1];
    if (fn === 'trPomin') return m.undo ? { week: 12, day: 'T2', title: 'Góra', date: '2026-11-28', skip: '', prev: 'regeneracja', n: 8 } : { week: 12, day: 'T2', title: 'Góra', date: '2026-11-28', skip: m.why + (m.to ? ' · przeniesiono do ' + m.to : ''), prev: '', n: 8 };
    if (fn === 'trPolacz') return { n: 2, weeks: [12], unit: [{ nr: 1, name: 'Przysiad' }, { nr: 2, name: 'Wiosłowanie hantlą' }], removed: ['Face Pull'], added: [{ nr: 2, name: 'Wiosłowanie hantlą' }], skip: 'regeneracja · przeniesiono do tyg. 12 T1 (29.11)', from: { week: 12, day: 'T2', title: 'Góra' } };
    return { n: 1, weeks: [12], unit: [{ nr: 1, name: 'Przysiad' }, { nr: 2, name: 'Hip Thrust' }], removed: m.del ? ['Face Pull'] : [], added: m.add ? [{ nr: 2, name: 'Hip Thrust' }] : [], warn: [], unknown: [] }; };
  let r = await run('pomin_jednostke', { id: 'Damian', tydzien: 12, jednostka: 'T2', powod: 'regeneracja', przeniesiono_do: 'tyg. 12 T1 (29.11)' }, api);
  assert.deepEqual(calls[0], ['trPomin', 'damian', { week: 12, day: 'T2', why: 'regeneracja', to: 'tyg. 12 T1 (29.11)' }]);
  assert.equal(r.zmiana, 'pominięta'); assert.equal(r.pominieta, 'regeneracja · przeniesiono do tyg. 12 T1 (29.11)');
  await assert.rejects(run('pomin_jednostke', { id: 'damian', tydzien: 12, jednostka: 'T2' }, api), /Podaj powód/);
  r = await run('pomin_jednostke', { id: 'damian', tydzien: 12, jednostka: 'T2', cofnij: true }, api);
  assert.deepEqual(calls[1], ['trPomin', 'damian', { week: 12, day: 'T2', undo: true }]); assert.match(r.zmiana, /przywrócona.*regeneracja/); assert.equal(r.pominieta, undefined);
  r = await run('usun_cwiczenie', { id: 'damian', tydzien: 12, jednostka: 'T1', nr: [12], kolejne_tygodnie: true }, api);
  assert.deepEqual(calls[2], ['trJednCw', 'damian', { week: 12, day: 'T1', del: [12], next: true }]);
  assert.deepEqual([r.usunieto, r.jednostka_teraz], [['Face Pull'], ['1. Przysiad', '2. Hip Thrust']]);
  await assert.rejects(run('usun_cwiczenie', { id: 'damian', tydzien: 12, jednostka: 'T1', nr: [] }, api), /numery/);
  r = await run('dodaj_cwiczenie', { id: 'damian', tydzien: 12, jednostka: 'T1', cwiczenia: [{ cwiczenie: ' Hip Thrust ', serie: 4, powt: '8', kg: '60', po_nr: 1, sekcja: 'Główne', tempo: '2011', sufit: 'plan', latwiej: 'Glute Bridge' },
    { z_jednostki: { tydzien: 12, jednostka: 'T2', nr: 8 }, uwagi: 'lżej' }] }, api);
  assert.deepEqual(calls[3], ['trJednCw', 'damian', { week: 12, day: 'T1', add: [{ after: 1, name: 'Hip Thrust', sets: 4, reps: '8', kg: '60', section: 'Główne', tempo: '2011', ceil: 'plan', easy: 'Glute Bridge' }, { from: { week: 12, day: 'T2', order: 8 }, note: 'lżej' }] }]);
  assert.deepEqual(r.dodano, ['2. Hip Thrust']);
  await assert.rejects(run('dodaj_cwiczenie', { id: 'damian', tydzien: 12, jednostka: 'T1', cwiczenia: [{ cwiczenie: 'X' }] }, api), /serie.*powt/);
  r = await run('polacz_jednostki', { id: 'damian', zrodlo: { tydzien: 12, jednostka: 'T2' }, cel: { tydzien: 12, jednostka: 'T1' }, przenies: [8], usun_w_celu: [12], powod: 'regeneracja' }, api);
  assert.deepEqual(calls[4], ['trPolacz', 'damian', { from: { week: 12, day: 'T2' }, to: { week: 12, day: 'T1' }, move: [8], del: [12], why: 'regeneracja' }]);
  assert.deepEqual(r.zrodlo, { tydzien: 12, jednostka: 'T2', tytul: 'Góra', pominieta: 'regeneracja · przeniesiono do tyg. 12 T1 (29.11)' }); assert.deepEqual(r.usunieto, ['Face Pull']);
  await assert.rejects(run('polacz_jednostki', { id: 'damian', zrodlo: { tydzien: 12, jednostka: 'T2' }, cel: { tydzien: 12, jednostka: 'T1' }, przenies: [8] }, api), /powód/);
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
  ['pomin_jednostke', 'usun_cwiczenie', 'dodaj_cwiczenie', 'polacz_jednostki'].forEach(n => assert.ok(TOOLS.find(t => t.name === n), n));
  // widok: kalendarz, jednostka, siatka bloku
  const k = kalendarz({ from: '2026-11-23', to: '2026-11-29', today: '2026-11-30', units: [{ date: '2026-11-28', name: 'Damian', id: 'damian', week: 12, day: 'T2', title: 'Góra', st: 'skip', skip: 'regeneracja', ex: 8, done: 0, sets: 24 }], undated: [] });
  assert.equal(k.jednostki[0].stan, 'pominięta'); assert.equal(k.jednostki[0].pominieta, 'regeneracja'); assert.equal(k.jednostki[0].przesun, undefined);
  const D = { cfg: { id: 'damian', name: 'Damian' }, plan: [{ week: 12, day: 'T2', order: 1, name: 'Wyciskanie', sets: 3, reps: '5', date: '2026-11-28', block: 'B3', uskip: 'regeneracja' }, { week: 12, day: 'T1', order: 1, name: 'Przysiad', sets: 3, reps: '5', date: '2026-11-29', block: 'B3' }], logs: [], sessions: [] };
  assert.equal(jednostka(D, 12, 'T2').pominieta, 'regeneracja');
  const pb = planBloku(D, 'B3', '2026-11-30');
  assert.match(JSON.stringify(pb), /"stan":"pominięta"/);
});

test('okno tygodnia: kalendarz pokazuje treningi bez stałego dnia, przesun z okno', () => {
  const U = (day, title) => ({ id: 'ania', name: 'Ania', week: 5, day, title, date: '', plan: '2026-11-30', win: '2026-11-30', st: 'wait', ex: 4, done: 0, sets: 12 });
  const k = kalendarz({ from: '2026-11-30', to: '2026-12-06', today: '2026-12-02', units: [], undated: [],
    okno: [{ id: 'ania', name: 'Ania', from: '2026-11-30', to: '2026-12-06', n: 3, done: 1, units: [U('S2', 'Góra'), U('S3', 'Całe ciało')] }] });
  assert.deepEqual(k.okno_tygodnia, [{ klient: 'Ania', id: 'ania', od: '2026-11-30', do: '2026-12-06', zrobione: '1/3',
    do_zrobienia: [{ tydzien: 5, jednostka: 'S2', tytul: 'Góra', stan: 'zaplanowana' }, { tydzien: 5, jednostka: 'S3', tytul: 'Całe ciało', stan: 'zaplanowana' }] }]);
  assert.deepEqual(przesunTxt({ date: '2026-11-30', week: 5, day: 'S2', block: 'B1', from: '', n: 4, okno: true }),
    { zapisano: true, okno_tygodnia: 'dowolny dzień tygodnia od 2026-11-30', tydzien: 5, jednostka: 'S2', blok: 'B1', wierszy: 4 });
});

test('dopisz_wykonane: tryb obowiązkowy, po_nr, usun_nr, kolejne tygodnie; dopisane oznaczone w jednostce', async () => {
  const calls = [];
  const api = async (fn, ...a) => { calls.push([fn, ...a]);
    return { week: 12, day: 'T1', name: 'Damian', mode: a[1].mode, cwiczenia: ['1 Front Rack Rotation: 10, 10'], ostrzezenia: [], nie_w_bazie: [{ cwiczenie: 'Przenoszenie', propozycje: [{ nazwa: 'Snatch' }] }],
      unit: [{ nr: 4, name: 'Front Rack Rotation' }, { nr: 2, name: 'Snatch' }], moved: true, removed: 1, later: [13], skipped: [] }; };
  await assert.rejects(run('dopisz_wykonane', { id: 'damian', tydzien: 12, jednostka: 'T1', cwiczenia: [{ cwiczenie: 'X', serie: [{ powt: '5' }] }] }, api), /tryb/);
  await assert.rejects(run('dopisz_wykonane', { id: 'damian', tydzien: 12, jednostka: 'T1', tryb: 'poprawka' }, api), /cwiczenia/);
  const r = await run('dopisz_wykonane', { id: 'Damian', tydzien: 12, jednostka: 'T1', tryb: 'poprawka', usun_nr: [1], kolejne_tygodnie: true,
    cwiczenia: [{ cwiczenie: 'front rack z rotacją', sekcja: 'R', po_nr: 0, serie: [{ powt: 10 }, { powt: 10 }] }] }, api);
  assert.deepEqual(calls[0], ['trDopisz', 'damian', { week: 12, day: 'T1', mode: 'poprawka', ex: [{ cwiczenie: 'front rack z rotacją', sekcja: 'R', serie: [{ powt: '10' }, { powt: '10' }], po_nr: 0 }], del: [1], later: true }]);
  assert.equal(r.tryb, 'poprawka planu'); assert.deepEqual(r.jednostka_po_zmianie, ['4. Front Rack Rotation', '2. Snatch']);
  assert.match(r.kolejnosc_zmieniona, /nr i serie bez zmian/); assert.deepEqual(r.kolejne_tygodnie, [13]); assert.equal(r.nie_w_bazie.length, 1);
  const d = await run('dopisz_wykonane', { id: 'damian', tydzien: 12, jednostka: 'T1', tryb: 'dodatek', cwiczenia: [{ cwiczenie: 'Przenoszenie', serie: [{ kg: 20, powt: 5 }] }] }, api);
  assert.deepEqual(calls[1][2], { week: 12, day: 'T1', mode: 'dodatek', ex: [{ cwiczenie: 'Przenoszenie', serie: [{ kg: '20', powt: '5' }] }] });
  assert.match(d.tryb, /poza planem/);
  // przeniesienie: nr + przed_nr, bez serii i nazwy
  await run('dopisz_wykonane', { id: 'damian', tydzien: 12, jednostka: 'T1', tryb: 'poprawka', cwiczenia: [{ nr: 12, przed_nr: 1 }, { nr: 13, przed_nr: 1 }] }, api);
  assert.deepEqual(calls[2][2].ex, [{ nr: 12, przed_nr: 1 }, { nr: 13, przed_nr: 1 }]);
  calls.forEach(c => assert.ok(ZAPIS.includes(c[0]), c[0]));
  const t = TOOLS.find(x => x.name === 'dopisz_wykonane'); assert.match(t.description, /wyraźną prośbę trenera/); assert.deepEqual(t.inputSchema.required, ['id', 'tydzien', 'jednostka', 'tryb']);
  const dd = { cfg: { id: 'damian', name: 'Damian' }, plan: [{ week: 12, day: 'T1', order: 51, name: 'Przenoszenie', sets: 1, reps: '5', added: true, appended: true, extra: null }], logs: [], sessions: [] };
  assert.equal(JSON.stringify(jednostka(dd, 12, 'T1')).includes('dopisane_poza_planem'), true);
  // extra = limit serii dodatkowych z planu (dod_serie), nie znacznik „dopisane”
  const dz = { cfg: dd.cfg, logs: [], sessions: [], plan: [{ week: 12, day: 'T1', order: 1, name: 'Przysiad', sets: 3, reps: '5', added: false, appended: false, extra: 2 }] };
  assert.equal(JSON.stringify(jednostka(dz, 12, 'T1')).includes('dopisane_poza_planem'), false);
  // kolejność wyświetlania: pos (Plan „kolejnosc”) przed nr
  const dp = { cfg: dd.cfg, logs: [], sessions: [], plan: [1, 2, 12].map((o, k) => ({ week: 12, day: 'T1', order: o, pos: [2, 3, 1][k], name: 'E' + o, sets: 1, reps: '5' })) };
  assert.deepEqual(JSON.stringify(jednostka(dp, 12, 'T1').plan.map(x => x.nr)), JSON.stringify([12, 1, 2]));
});

test('sufit podpowiedzi ciężaru (29.11): w planie jednostki i w zmien_plan', async () => {
  const d = JSON.parse(JSON.stringify(KLIENT));
  d.plan.find(r => r.week === 3 && r.day === 'A').ceil = 'plan';
  assert.equal(jednostka(d, 3, 'A').plan[0].sufit, 'plan (bez dokładania)');
  d.plan.find(r => r.week === 3 && r.day === 'A').ceil = 5;
  assert.equal(jednostka(d, 3, 'A').plan[0].sufit, '+5 kg');
  assert.equal(jednostka(KLIENT, 3, 'B').plan[0].sufit, undefined, 'bez sufitu: pole pomijane');
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]); return { n: 1, weeks: [3] }; };
  await run('zmien_plan', { id: 'ania', tydzien: 3, jednostka: 'B', zmiany: [{ nr: 1, sufit: 'plan' }, { nr: 2, sufit: '' }] }, api);
  assert.deepEqual(calls[0][2].ex, [{ order: 1, ceil: 'plan' }, { order: 2, ceil: '' }]);
});

test('wnioski trenera: od początku bloku, „wszystko”, zapis przy filmie (prywatne, w ZAPIS)', async () => {
  const calls = [], api = async (fn, ...a) => { calls.push([fn, ...a]);
    if (fn === 'trKlient') return { blocks: [{ blok: 'B1', od: '2026-08-31' }, { blok: 'B2', od: '2026-10-12' }, { blok: '(bez bloku)', od: '2026-12-01' }] };
    if (fn === 'trWnioski') return { name: 'Ola', groups: [{ ex: 'Rwanie', last: '2026-11-22', items: [{ date: '2026-11-22', week: 5, day: 'D4', set: '2', kg: 77.5, reps: '1', film: true, text: 'To był podrzut, nie rwanie.' }] }] };
    if (fn === 'trWnioskiFilm') return { text: String(a[5]).trim() };
    return {}; };
  const r = await run('wnioski', { id: 'Ola' }, api);
  assert.deepEqual(calls.find(c => c[0] === 'trWnioski'), ['trWnioski', 'ola', { od: '2026-10-12' }]);       // bieżący blok, bez „(bez bloku)”
  assert.deepEqual(r, { klient: 'Ola', od: '2026-10-12', cwiczenia: [{ cwiczenie: 'Rwanie', ostatnio: '2026-11-22', wpisy: [{ data: '2026-11-22', tydzien: 5, jednostka: 'D4', seria: '2', wykonanie: '77.5×1', film: 'tak', tekst: 'To był podrzut, nie rwanie.' }] }], razem: 1 });
  calls.length = 0; await run('wnioski', { id: 'ola', od: 'wszystko', cwiczenie: 'Rwanie' }, api);
  assert.deepEqual(calls, [['trWnioski', 'ola', { cwiczenie: 'Rwanie' }]]);
  assert.match(wnioski({ name: 'Ola', groups: [] }, '2026-10-12').uwaga, /wszystko/);
  assert.deepEqual(await run('wnioski_filmu', { ref: 'ola|5|D4|1|2', tekst: ' Podrzut. ' }, api), { zapisano: true, wnioski: 'Podrzut.', widzi_klient: false });
  assert.deepEqual(calls.pop(), ['trWnioskiFilm', 'ola', 5, 'D4', 1, '2', ' Podrzut. ']);
  assert.ok(ZAPIS.includes('trWnioskiFilm') && !ZAPIS.includes('trWnioski'));
  // „filmy” pokazuje wniosek przy filmie
  assert.equal(filmy({ videos: [{ id: 'ola', name: 'Ola', at: '2026-11-22', week: 5, day: 'D4', order: 1, ex: 'Rwanie', set: '2', kom: 'x', pn: 'Podrzut.' }] }, '', true).filmy[0].wnioski_trenera, 'Podrzut.');
});

test('powrót logowania tylko do claude.ai i claude.com (punkt B przeglądu bezpieczeństwa 3.12)', () => {
  assert.deepEqual(POWROT_HOSTY, ['claude.ai', 'claude.com']);
  for (const ok of ['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback', 'https://CLAUDE.AI/api/mcp/auth_callback?x=1'])
    assert.ok(powrotOk(ok), ok);
  for (const no of ['', undefined, 'nie-adres', 'http://claude.ai/api/mcp/auth_callback', 'https://evil.example/cb', 'https://claude.ai.evil.example/cb',
    'https://evilclaude.ai/cb', 'https://www.claude.ai/cb', 'https://claude.ai:8443/cb', 'https://x@claude.ai/cb', 'https://claude.ai@evil.example/cb',
    'http://localhost:3000/callback', 'http://127.0.0.1/cb', 'javascript:alert(1)', 'claude.ai/cb'])
    assert.ok(!powrotOk(no), String(no));
});

test('szablony (lista, jeden po nazwie, brak) i szablon_wstaw (podgląd, zapis, nieznany szablon)', async () => {
  const L = [{ name: 'Full body A', ex: [{ name: 'Przysiad tylny', sets: 3, reps: '5', circuit: '', tempo: '', prio: 'A', rpe: 8, note: '', section: 'G' }, { name: 'Plank', sets: 2, reps: '30 s', circuit: '', tempo: '', prio: '', rpe: '', note: 'napięty brzuch', section: 'K' }] },
    { name: 'Rozruch', ex: [{ name: 'Goblet Squat', sets: 2, reps: '10', circuit: 'A', tempo: '3010', prio: '', rpe: '', note: '', section: '' }] }];
  const calls = [], api = async (fn, ...args) => { calls.push([fn, ...args]);
    if (fn === 'trSzablony') return L;
    if (fn === 'trSzablonWstaw') { if (args[1].name === 'Nic') throw new Error('Nie ma takiego szablonu.');
      return { week: 13, day: 'T3', block: 'B2', date: '2026-12-10', title: 'Full body A', ex: [{ name: 'Przysiad tylny', sets: 3, reps: '5', kg: 85, kgDate: '2026-12-01', prio: 'A' }, { name: 'Plank', sets: 2, reps: '30 s', kg: '', kgDate: '', prio: 'K' }] }; } };
  let r = await run('szablony', {}, api);
  assert.equal(r.szablony.length, 2);
  assert.deepEqual(r.szablony[0].cwiczenia[1], { nr: 2, cwiczenie: 'Plank', serie: 2, powt: '30 s', sekcja: 'Korekcyjne', uwagi: 'napięty brzuch' });
  assert.deepEqual(r.szablony[1].cwiczenia[0], { nr: 1, cwiczenie: 'Goblet Squat', serie: 2, powt: '10', tempo: '3010', obwod: 'A' });
  r = await run('szablony', { nazwa: 'rozruch' }, api);
  assert.deepEqual(r.szablony.map(t => t.nazwa), ['Rozruch']);
  r = await run('szablony', { nazwa: 'X' }, api);
  assert.deepEqual(r.dostepne, ['Full body A', 'Rozruch']);
  r = await run('szablon_wstaw', { id: 'Ania', szablon: 'Full body A', data: '2026-12-10', podglad: true }, api);
  assert.deepEqual(calls[calls.length - 1], ['trSzablonWstaw', 'ania', { name: 'Full body A', date: '2026-12-10', preview: true }]);
  assert.equal(r.zapisano, false); assert.equal(r.podglad, true); assert.equal(r.dzien_tyg, 'czwartek');
  assert.deepEqual(r.cwiczenia, [{ nr: 1, cwiczenie: 'Przysiad tylny', serie: 3, powt: '5', prio: 'A', kg: 85, kg_z: 'z historii 2026-12-01' }, { nr: 2, cwiczenie: 'Plank', serie: 2, powt: '30 s', prio: 'K', kg_z: 'bez historii' }]);
  r = await run('szablon_wstaw', { id: 'ania', szablon: 'Full body A', data: '2026-12-10' }, api);
  assert.equal(r.zapisano, true); assert.equal(r.podglad, undefined); assert.equal(r.jednostka, 'T3'); assert.equal(r.blok, 'B2');
  assert.deepEqual(calls[calls.length - 1][2], { name: 'Full body A', date: '2026-12-10' });
  await assert.rejects(run('szablon_wstaw', { id: 'ania', szablon: 'Nic', data: '2026-12-10' }, api), /Nie ma szablonu „Nic”\. Szablony: Full body A, Rozruch\./);
  await assert.rejects(run('szablon_wstaw', { id: 'ania', szablon: 'Full body A' }, api), /Brak pola „data”/);
  assert.ok(ZAPIS.includes('trSzablonWstaw') && !ZAPIS.includes('trSzablony'));
});
