/**
 * Narzędzia MCP „Siła z Ruchu – trener” (D1, 27.11.2026): definicje dla Claude i przekład na funkcje panelu (TR_FNS w Apps Script).
 * Czyste funkcje bez Cloudflare: testy w test/tools.test.js. `api(fn, ...args)` woła /exec z biletem trenera (src/index.js).
 * Odpowiedzi są skracane (bez linków z kluczami klientów, bez ścieżek VBT), żeby Claude dostawał tylko to, co potrzebne do decyzji.
 */

import { UI_DZIS, UI_KLIENT, UI_FILM, UI_TOR, UI_KAL, UI_PLAN, PANEL } from './ui.js';

const ST_DZIS = { wait: 'czeka', live: 'w trakcie', done: 'zrobione' };
const SEKCJA = { R: 'Rozgrzewka', G: 'Główne', K: 'Korekcyjne' };   // kolumna Planu `sekcja` (litera), jak SEKCJE w Code.gs
const ST_KAL = { wait: 'zaplanowana', live: 'w trakcie', done: 'zrobiona', late: 'zaległa', skip: 'pominięta' };
/** kolejność wyświetlania ćwiczeń jednostki (= lib byPos): Plan „kolejnosc” (pos), bez niej nr (order) */
export const byPos = (a, b) => ((a.pos || a.order) - (b.pos || b.order)) || (a.order - b.order);
export const ZAPIS = ['trCwAlias', 'trCwDodaj', 'trCwZmien', 'trDopisz', 'trJednCw', 'trJednostka', 'trKlientNowy', 'trKomentarz', 'trKomentarzFilm', 'trKopiuj', 'trObwod', 'trPakiet', 'trPlan', 'trPolacz', 'trPomin', 'trPropozycja', 'trProwadzonyCw', 'trProwadzonyStart', 'trPrzesun', 'trSerie', 'trSzablonWstaw', 'trUsunJednostke', 'trWczytajPlan', 'trWnioskiFilm', 'trZakoncz', 'trZPlanu'];

const s = v => (v === undefined || v === null ? '' : String(v)).trim();
const num = v => { const x = typeof v === 'number' ? v : parseFloat(s(v).replace(',', '.')); return isFinite(x) ? x : null; };
/**
 * Dzień RRRR-MM-DD w strefie trenera (Europe/Warsaw). Znacznik czasu z Apps Script przychodzi jako ISO w UTC
 * („2026-11-26T23:00:00.000Z” = 27.11, 0:00 w Polsce; tak wraca też data z arkusza zamieniona w datę), więc samo slice(0, 10)
 * dawało dzień wcześniej. Wartość bez godziny („2026-11-27”) przechodzi bez zmian.
 */
const DAY_PL = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
export const d10 = v => { const t = s(v); if (!/^\d{4}-\d\d-\d\dT\d/.test(t)) return t.slice(0, 10); const ms = Date.parse(t); return isNaN(ms) ? t.slice(0, 10) : DAY_PL.format(ms); };
const LATWIEJ_D = 'łatwiejsza wersja ćwiczenia do szybkiej zmiany w aplikacji w trakcie serii (np. Pompki → „Pompki na kolanach”); serie od zmiany liczą się do łatwiejszego ćwiczenia; pusty = z bazy (albo brak); najwyżej 80 znaków (dłuższa = błąd)';
const SUFIT_D = 'sufit podpowiedzi ciężaru w aplikacji: „plan” = bez dokładania ponad kg z planu (np. lżejszy tydzień), liczba = do plan + tyle kg (np. „5”), pusty = jak w ustawieniach klienta';
const SKOK_D = 'domyślny skok ciężaru tego ćwiczenia w kg: przyciski − / + i podpowiedzi „możesz dołożyć” u klientów; pusty = 2,5 kg';
const EMOM_D = 'true = EMOM (seria co minutę, zegar w aplikacji): tryb zwykłego ćwiczenia, więc nazwa bez „EMOM”; serie = liczba rund; false = zwykłe serie; nie w obwodzie';
const TEMPO_D = 'tempo 4 znaki: w dół, pauza na dole, w górę, pauza na górze (s), np. „3010”, „31X1”; X = wybuchowo, tylko na 3. miejscu; myślniki wolno';
const nz = o => { Object.keys(o).forEach(k => { const v = o[k]; if (v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length)) delete o[k]; }); return o; };

/** Światło z RPE (jak w aplikacji, lib `lightOf`): ≤ 7,5 🟢, 8–8,5 🟡, ≥ 9 🔴, FAIL ✖, puste = bez oceny. */
export function light(rpe, typ) {
  if (/FAIL/.test(s(typ))) return '✖';
  const r = num(rpe);
  if (r === null) return '';
  return r <= 7.5 ? '🟢' : r < 9 ? '🟡' : '🔴';
}

/** układ kompleksu z Logu („(5+5)”, „(1+1+1)×3”), gdy jego suma = powt; inaczej '' (= lib cxOf w web/) */
function cxOk(l) {
  const m = /^\((\d+(?:\+\d+)+)\)(?:×(\d+))?$/.exec(s(l.uklad));
  return m && m[1].split('+').reduce((a, b) => a + Number(b), 0) * (Number(m[2]) || 1) === Number(l.powt) ? m[0] : '';
}
/** Seria w skrócie: „80×5 🟢”, „BW×10”, „pominięte (powód)”. */
export function setTxt(l) {
  if (s(l.seria) === '0') return 'pominięte' + (s(l.uwagi) ? ' (' + s(l.uwagi) + ')' : '');
  const kg = s(l.kg), sd = /^L\s*([\d.,]+)\s*P\s*([\d.,]+)$/i.exec(s(l.strony)), reps = sd ? 'L' + sd[1] + '/P' + sd[2] : cxOk(l) || s(l.powt), done = s(l.wykonane) === 'TAK' || /FAIL/.test(s(l.typ));
  const base = (kg ? kg + '×' : '') + (reps || '?');
  const tag = /^D/.test(s(l.seria)) || /DROP/.test(s(l.typ)) ? ' drop' : '';
  return (base + tag + (light(l.rpe, l.typ) ? ' ' + light(l.rpe, l.typ) : '') + (done ? '' : ' (nieodhaczona)')).trim();
}

/** Ekran Dziś: kto trenuje, skrzynka, asystent AI. p = wynik trPulpit. */
export function dzis(p) {
  p = p || {};
  const clients = p.clients || [];
  return nz({
    dzien: p.today, dane_przeliczone: p.at,
    trenuja_dzis: (p.dzis || []).map(u => nz({ klient: u.name, id: u.id, tydzien: u.week, jednostka: u.day, tytul: u.title, stan: ST_DZIS[u.st] || u.st,
      serie: u.done + '/' + u.sets, rpe_sesji: u.rpe, min: u.min })),
    sygnaly: clients.filter(c => (c.signals || []).length).map(c => ({ klient: c.name, id: c.id,
      sygnaly: c.signals.map(x => (x.lv === 'bad' ? '🔴 ' : '🟠 ') + x.t) })),
    asystent_czeka: (p.agent || []).map(a => nz({ pid: a.pid, klient: a.name, data: a.at, rodzaj: a.zgl ? 'zgłoszenie' : 'propozycja', pilne: a.pilne || '',
      co: a.text, powod_klienta: a.why })),
    asystent_zrobil_sam: (p.agentAuto || []).map(a => nz({ pid: a.pid, klient: a.name, kiedy: d10(a.at), co: a.text, powod_klienta: a.why })),
    filmy_bez_komentarza: clients.filter(c => c.filmsNew > 0).map(c => ({ klient: c.name, id: c.id, ile: c.filmsNew })),
    bloki_do_zamkniecia: (p.blocks || []).map(b => ({ klient: b.name, id: b.id, blok: b.block, koniec: b.to })),
    odpowiedzi_klientow: (p.replies || []).slice(0, 10).map(r => nz({ klient: r.name, id: r.id, data: r.at, do: r.title, komentarz_trenera: r.kom, odpowiedz: r.text })),
    dysk: p.dysk && p.dysk.low ? 'Mało miejsca na Dysku: ' + Math.round((p.dysk.free || 0) / 1e9 * 10) / 10 + ' GB wolnego' : '',
  });
}

/** Lista aktywnych klientów z sygnałami (z Przeglądu). Obiekt, nie tablica: structuredContent MCP musi być obiektem. */
export function klienci(p) {
  return { klienci: ((p && p.clients) || []).map(c => nz({ id: c.id, klient: c.name, pilnosc: c.urg, sygnaly: (c.signals || []).map(x => (x.lv === 'bad' ? '🔴 ' : '🟠 ') + x.t),
    ostatni_trening: c.last, ten_tydzien: c.week, zalegle: c.late, koniec_planu_dni: c.planLeft, kolejka_bez_daty: c.queue || undefined, status_tygodnia: c.status, uwagi_klienta: c.note,
    filmy_bez_komentarza: c.filmsNew, pakiet_zostalo: c.pkg ? c.pkg.left : null })) };
}

/** Kalendarz: jednostki aktywnych klientów w zakresie dat. k = wynik trKalendarz. */
export function kalendarz(k, o) {
  o = o || {};
  const cw = o.cw || {};
  const u = x => nz({ data: x.date, klient: x.name, id: x.id, tydzien: x.week, jednostka: x.day, tytul: x.title, blok: x.block, stan: ST_KAL[x.st] || x.st,
    wlasny: x.own || '', rodzaj: x.prow ? 'prowadzony (poza planem)' : '', prowadzona: x.led || '', cwiczenia: x.ex, serie: x.done + '/' + x.sets, rpe_sesji: x.rpe, min: x.min,
    pominieta: x.skip || '', przesun: (x.st === 'wait' || x.st === 'late') && !x.own && !x.prow || '', plan: cw[s(x.id) + '|' + key(x.week, x.day)] || '' });
  const okno = (k.okno || []).map(w => nz({ klient: w.name, id: w.id, od: w.from, do: w.to, zrobione: w.done + '/' + w.n,
    do_zrobienia: w.units.map(x => nz({ tydzien: x.week, jednostka: x.day, tytul: x.title, stan: ST_KAL[x.st] || x.st, plan: cw[s(x.id) + '|' + key(x.week, x.day)] || '' })) }));
  return nz({ widok: o.widok || '', data: o.data || '', od: k.from, do: k.to, dzis: k.today, jednostki: (k.units || []).map(u), bez_daty: (k.undated || []).map(u), okno_tygodnia: okno });
}

const key = (w, d) => Number(w) + '|' + s(d);
/** Trening prowadzony (P…, Plan.zrodlo = prowadzony): oznaczenie w odpowiedziach. */
const ledOf = rows => (rows || []).some(r => r.led) ? { rodzaj: 'prowadzony (poza planem)' } : {};
/** Jednostki zrobione: wpis w Sesjach albo seria robocza z ✓ / FAIL (przybliżenie reguły `unitsDone_` bez rozróżnienia priorytetów). */
function doneSet(d) {
  const out = {};
  (d.sessions || []).forEach(x => { out[key(x.tydzien, x.jednostka)] = 1; });
  (d.logs || []).forEach(l => { if (/^\d+$/.test(s(l.seria)) && s(l.seria) !== '0' && (s(l.wykonane) === 'TAK' || /FAIL/.test(s(l.typ)))) out[key(l.tydzien, l.jednostka)] = 1; });
  return out;
}
/** Tempo „3010” → „3-0-1-0”; czas pod napięciem serii z planu w sekundach (X = 1 s; zakres „6-8” = górna; „8/str” ×2; na czas = brak). */
const tempoTxt = t => /^[0-9X]{4}$/.test(s(t)) ? s(t).split('').join('-') : '';
export function tutS(t, reps) {
  if (!/^[0-9X]{4}$/.test(s(t))) return '';
  const sec = s(t).split('').reduce((a, c) => a + (c === 'X' ? 1 : +c), 0), r = s(reps);
  if (/\d\s*s(ek)?\.?$/i.test(r)) return '';
  const n = /\+/.test(r) ? r.split('+').reduce((a, x) => a + (parseInt(x, 10) || 0), 0) : Math.max(0, ...(r.match(/\d+/g) || ['0']).map(Number)) * (/\/\s*str/i.test(r) ? 2 : 1);
  return n && sec ? sec * n : '';
}
const exRow = r => nz({ nr: r.order, cwiczenie: r.name, prio: r.prio, serie: r.sets, powt: r.reps, kg: r.kg, procent: r.pct !== null && r.pct !== undefined ? Math.round(r.pct * 1000) / 10 + '%' : '',
  rpe_max: r.rpe, tempo: tempoTxt(r.tempo), tut_s: tutS(r.tempo, r.reps), sufit: r.ceil === 'plan' ? 'plan (bez dokładania)' : r.ceil ? '+' + r.ceil + ' kg' : '', latwiej: r.easy || '', uwagi: r.note, sekcja: SEKCJA[r.section] || '', obwod: r.circuit, tryb: r.mode, od_trenera_na_zywo: r.coach || '', dodane_przez_klienta: (r.added && !r.appended) || '', dopisane_poza_planem: r.appended || '' });

/** Wykonanie jednostki z Logu: ćwiczenia po numerze, serie w skrócie (bez rozgrzewki). */
function doneEx(logs) {
  const by = {};
  logs.filter(l => !/^R/.test(s(l.seria))).forEach(l => { (by[Number(l.nr_cw)] = by[Number(l.nr_cw)] || []).push(l); });
  return Object.keys(by).map(Number).sort((a, b) => a - b).map(n => {
    const ls = by[n].sort((a, b) => s(a.seria).localeCompare(s(b.seria), 'pl', { numeric: true })), f = ls[0];
    const any = k => (ls.find(l => s(l[k])) || {})[k];
    const tw = ls.filter(l => /^[0-9X]{4}$/.test(s(l.tempo))).map(l => 'seria ' + s(l.seria) + ': ' + tempoTxt(l.tempo));
    return nz({ nr: n, cwiczenie: s(f.cwiczenie), serie: ls.map(setTxt).join(', '), zamiana: s(any('zamiana')), uwagi_klienta: s(any('uwagi')),
      tempo_klient: ls.some(l => s(l.tempo) === '-') ? 'tempo nie wyszło' : tw.join('; '),
      komentarz_trenera: [s(any('komentarz_trenera')), s(any('komentarz_dysk'))].filter(Boolean).join(' | ') });
  });
}
const sesTxt = x => nz({ data: d10(x.start) || d10(x.data), rpe_sesji: num(x.rpe_sesji), samopoczucie: num(x.samopoczucie), czas_min: num(x.czas_min),
  bol: s(x.bol), uwagi_klienta: s(x.uwagi), komentarz_trenera: s(x.komentarz_trenera), odpowiedz_klienta: s(x.odpowiedz_klienta), prowadzil_trener: s(x.prowadzil) === 'trener' || '' });

/** Karta klienta. d = wynik trKlient; o = {today, units (ile nadchodzących jednostek), sessions (ile ostatnich sesji)}. */
export function klient(d, o) {
  o = Object.assign({ units: 6, sessions: 5 }, o);
  const done = doneSet(d), U = {};
  (d.plan || []).forEach(r => { const k = key(r.week, r.day); (U[k] = U[k] || []).push(r); });
  const from = o.today ? new Date(Date.parse(o.today) - 14 * 864e5).toISOString().slice(0, 10) : '';
  const next = Object.keys(U).filter(k => !done[k] && !U[k].some(r => r.own || r.led) && Number(U[k][0].week) > 0)
    .map(k => U[k].sort(byPos))
    .filter(rs => !rs[0].date || rs[0].date >= from)
    .sort((a, b) => (a[0].date || '9999').localeCompare(b[0].date || '9999') || a[0].week - b[0].week || s(a[0].day).localeCompare(s(b[0].day)))
    .slice(0, o.units)
    .map(rs => nz({ tydzien: rs[0].week, jednostka: rs[0].day, tytul: rs[0].title, data: rs[0].date, blok: rs[0].block, pominieta: (rs.find(r => r.uskip) || {}).uskip, notatka_do_jednostki: (rs.find(r => r.unote) || {}).unote,
      cwiczenia: rs.map(exRow) }));
  const title = (w, dd) => ((U[key(w, dd)] || [])[0] || {}).title || '';
  const ses = (d.sessions || []).slice().sort((a, b) => (s(b.start) || s(b.data)).localeCompare(s(a.start) || s(a.data))).slice(0, o.sessions)
    .map(x => Object.assign({ tydzien: Number(x.tydzien), jednostka: s(x.jednostka), tytul: title(x.tydzien, x.jednostka) }, ledOf(U[key(x.tydzien, x.jednostka)]), sesTxt(x),
      { cwiczenia: doneEx((d.logs || []).filter(l => key(l.tydzien, l.jednostka) === key(x.tydzien, x.jednostka))) }));
  const c = d.cfg || {};
  const k = karta(d, o.today, next, done);
  return nz({
    id: c.id, klient: c.name, naglowek: k.naglowek, sygnaly: k.sygnaly, liczby: k.liczby, sila: k.sila, tryb: c.simple ? 'PROSTY' : 'PRO', skala: c.scale, zamiana: c.swap || 'NIE', aktywny: c.active === false ? 'NIE' : '', masters: c.masters || '',
    nadchodzace_jednostki: next, ostatnie_sesje: ses,
    tygodnie: (d.summary || []).slice(-4).map(w => nz({ od: d10(w.week), status: w.status, powody: w.why, wykonanie: w.done, tonaz_kg: w.ton, sRPE: w.srpe, ACWR: w.acwr, serie_twarde: w.hard })),
    bloki: (d.blocks || []).slice(-3).map(b => nz({ blok: s(b.blok), od: b.od, do: b.do, wnioski_trenera: s(b.wnioski), dla_klienta: s(b.dla_klienta) })),
    pakiet: d.pkg ? nz({ kupione: d.pkg.n, zostalo: d.pkg.left, waznosc: d.pkg.to }) : '',
  });
}

/* ---------- karta klienta (D3): nagłówek, sygnały, liczby i siła, liczone z danych trKlient ---------- */

const addDays = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const monday = iso => { const x = new Date(iso + 'T12:00:00Z'), w = (x.getUTCDay() + 6) % 7; return addDays(iso, -w); };
const r1 = x => Math.round(x * 10) / 10;

/** e1RM jak w aplikacji (wykres Siły): Epley z RIR = 10 − RPE, seria bez RPE liczona jak RPE 10, FAIL i ponad 12 powt. pominięte. */
export function e1rm(kg, reps, rpe) {
  kg = num(kg); reps = num(reps);
  if (!kg || !reps || reps < 1 || reps > 12) return null;
  const r = num(rpe), rir = r === null ? 0 : Math.max(0, 10 - r);
  return reps + rir <= 1 ? kg : kg * (1 + (reps + rir) / 30);
}

/** Sygnały, liczby i siła do karty klienta. today = RRRR-MM-DD (strefa trenera). */
export function karta(d, today, next, done) {
  today = today || DAY_PL.format(new Date());
  const logs = d.logs || [], ses = d.sessions || [], plan = d.plan || [];
  const work = l => /^\d+$/.test(s(l.seria)) && s(l.seria) !== '0' && s(l.wykonane) === 'TAK' && !/FAIL/.test(s(l.typ));
  const sygnaly = [];
  const sum = (d.summary || []).slice(-1)[0];
  if (sum && /🔴|🟠|za dużo|uwaga/i.test(sum.status)) sygnaly.push({ lv: /🔴|za dużo/i.test(sum.status) ? 'bad' : 'warn', t: ('tydzień: ' + sum.status.replace(/^[^\p{L}]+/u, '') + (sum.why ? ' (' + sum.why + ')' : '')).slice(0, 90) });
  const from14 = addDays(today, -14), from3 = addDays(today, -3);
  const pain = [];
  ses.forEach(x => { const day = d10(x.start) || d10(x.data); if (day >= from14 && num(x.bol_max) > 3) pain.push([num(x.bol_max), s(x.bol).split(';')[0].replace(/:\s*\d+.*/, ''), day]); });
  (d.stan || []).forEach(x => { if (d10(x.data) >= from14 && num(x.ocena) > 3) pain.push([num(x.ocena), (s(x.miejsce) + ' ' + s(x.strona)).trim(), d10(x.data)]); });
  pain.sort((a, b) => b[0] - a[0] || b[2].localeCompare(a[2]));
  if (pain.length) sygnaly.push({ lv: pain[0][0] >= 6 ? 'bad' : 'warn', t: 'ból ' + (pain[0][1] ? pain[0][1] + ' ' : '') + pain[0][0] + '/10 (' + pain[0][2].slice(8, 10) + '.' + pain[0][2].slice(5, 7) + ')' });
  const rd = (d.readiness || []).filter(x => d10(x.data) >= from3 && /uwaga|zm[eę]czenie/i.test(s(x.werdykt))).sort((a, b) => d10(b.data).localeCompare(d10(a.data)))[0];
  if (rd) sygnaly.push({ lv: /zm[eę]czenie/i.test(s(rd.werdykt)) ? 'bad' : 'warn', t: 'dyspozycja: ' + s(rd.werdykt).toLowerCase() });
  const mon = monday(today), sun = addDays(mon, 6), U = {};
  plan.forEach(r => { if (!r.own && !r.led && Number(r.week) > 0 && r.date >= mon && r.date <= sun) U[key(r.week, r.day)] = 1; });
  const wk = Object.keys(U), wkDone = wk.filter(x => done[x]).length;
  const last = ses.slice().sort((a, b) => (s(b.start) || s(b.data)).localeCompare(s(a.start) || s(a.data))).slice(0, 5).map(x => num(x.rpe_sesji)).filter(x => x !== null);
  const films = logs.filter(l => s(l.film_link) && !s(l.komentarz_trenera) && !s(l.komentarz_dysk) && (d10(l.data) || d10(l.zapisano)) >= addDays(today, -14)).length;
  const sm = (d.summary || []).filter(w => num(w.ton) !== null);
  const tonNow = sm.length ? num(sm[sm.length - 1].ton) : null, tonPrev = sm.length > 1 ? num(sm[sm.length - 2].ton) : null;
  const liczby = nz({ ten_tydzien: wk.length ? wkDone + '/' + wk.length : '', sr_rpe_sesji: last.length ? r1(last.reduce((a, b) => a + b, 0) / last.length) : null,
    tonaz_tydzien_t: tonNow !== null ? r1(tonNow / 1000) : null, tonaz_zmiana_proc: tonNow !== null && tonPrev ? Math.round((tonNow / tonPrev - 1) * 100) : null,
    filmy_bez_komentarza_14dni: films });
  // siła: ćwiczenia A z planu (najczęstsze w Logu), najlepsze e1RM w każdym tygodniu, 8 ostatnich punktów
  const A = {};
  plan.forEach(r => { if (s(r.prio) === 'A' && r.section !== 'R') { const n = wspolna(d, r.name); A[n.toLowerCase()] = n; } });
  const by = {};
  logs.filter(work).forEach(l => {
    const n = wspolna(d, l.cwiczenie).toLowerCase(); if (!A[n]) return;
    const e = e1rm(l.kg, l.powt, l.rpe); if (e === null) return;
    const w = Number(l.tydzien); (by[n] = by[n] || { n: 0, w: {} }).n++; by[n].w[w] = Math.max(by[n].w[w] || 0, e);
  });
  const sila = Object.keys(by).sort((a, b) => by[b].n - by[a].n).slice(0, 4).map(n => {
    const ws = Object.keys(by[n].w).map(Number).sort((a, b) => a - b).slice(-8), pts = ws.map(w => Math.round(by[n].w[w] * 2) / 2);
    return { cwiczenie: A[n], e1rm_kg: pts[pts.length - 1], zmiana_kg: r1(pts[pts.length - 1] - pts[0]), tygodnie: ws, punkty: pts };
  });
  const n0 = (next || [])[0], blk = n0 && n0.blok;
  const wMax = blk ? Math.max.apply(null, plan.filter(r => r.block === blk).map(r => Number(r.week)).concat([0])) : 0;
  const c = d.cfg || {};
  const naglowek = [blk ? 'Blok ' + blk : '', n0 ? 'tydz. ' + n0.tydzien + (wMax ? ' z ' + wMax : '') : '', c.simple ? 'PROSTY' : 'PRO'].filter(Boolean).join(' · ');
  return { naglowek, sygnaly: sygnaly.map(x => (x.lv === 'bad' ? '🔴 ' : '🟠 ') + x.t), liczby, sila };
}

/** Jedna jednostka klienta: plan i (jeśli była) wykonanie z Logu i Sesji. */
export function jednostka(d, week, day) {
  const k = key(week, day), rows = (d.plan || []).filter(r => key(r.week, r.day) === k).sort(byPos);
  const logs = (d.logs || []).filter(l => key(l.tydzien, l.jednostka) === k), x = (d.sessions || []).find(y => key(y.tydzien, y.jednostka) === k);
  if (!rows.length && !logs.length) return { blad: 'Nie ma jednostki tydz. ' + week + ' „' + day + '” u tego klienta.' };
  const r0 = rows[0] || {};
  return nz({ klient: (d.cfg || {}).name, tydzien: Number(week), jednostka: s(day), ...ledOf(rows), tytul: r0.title, data: r0.date, blok: r0.block,
    zrobiona: doneSet(d)[k] ? 'tak' : 'nie', pominieta: (rows.find(r => r.uskip) || {}).uskip, notatka_do_jednostki: (rows.find(r => r.unote) || {}).unote,
    plan: rows.map(r => Object.assign(exRow(r), { obwod: s(r.circuit) })), wykonanie: doneEx(logs), sesja: x ? sesTxt(x) : '' });
}

/* ---------- filmy (D3 część 2): lista, karta z odtwarzaczem, klatki dla Claude, komentarz ---------- */

/** Ref filmu = id wiersza Logu (klient|tydzień|jednostka|nr|seria). */
export const filmRef = v => [s(v.id).toLowerCase(), Number(v.week), s(v.day), Number(v.order), s(v.set)].join('|');
export function refParse(ref) {
  const p = s(ref).split('|');
  if (p.length !== 5 || !p[0] || !isFinite(Number(p[1])) || !p[2] || !isFinite(Number(p[3])) || !p[4]) throw new Error('Zły identyfikator filmu „' + s(ref) + '” (klient|tydzień|jednostka|nr|seria, z narzędzia „filmy”).');
  return { id: p[0], week: Number(p[1]), day: p[2], order: Number(p[3]), set: p[4] };
}
const filmTxt = v => nz({ ref: filmRef(v), klient: v.name, data: v.at, cwiczenie: v.ex, seria: v.set,
  wykonanie: setTxt({ seria: v.set, kg: v.kg, powt: v.reps, rpe: v.rpe, typ: v.typ, wykonane: 'TAK' }), zamiana: v.swap, uwagi_klienta: v.note,
  komentarz_trenera: v.komT, komentarz_z_dysku: v.komD, odpowiedz_klienta: v.rep, wnioski_trenera: v.pn });

/** Filmy z 14 dni (trPulpit.videos), bez linków. id = jeden klient; wszystkie = też skomentowane. */
export function filmy(p, id, wszystkie) {
  const v = ((p && p.videos) || []).filter(x => (!id || x.id === s(id).toLowerCase()) && (wszystkie || !x.kom));
  return { filmy: v.slice(0, 40).map(filmTxt), razem: v.length };
}

/* ---------- definicje narzędzi ---------- */

const ID = { type: 'string', description: 'klient_id (małe litery, z narzędzia „klienci” albo „dzis”)' };
const WEEK = { type: 'integer', description: 'numer tygodnia planu' };
const DAY = { type: 'string', description: 'jednostka, np. „A”, „B”, „W1”, „T2”, „P1” (prowadzony)' };
const RO = { readOnlyHint: true, openWorldHint: false };
const RW = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  { name: 'dzis', title: 'Dziś',
    description: 'Ekran Dziś panelu trenera: kto dziś trenuje (czeka / w trakcie / zrobione), czerwone i pomarańczowe sygnały klientów, propozycje i zgłoszenia asystentów AI klientów (z pid do decyzji), zmiany zrobione samodzielnie przez boty, filmy bez komentarza, bloki do zamknięcia, odpowiedzi klientów. Zacznij od tego, gdy trener pyta „co dziś?” albo „kto dziś trenuje?”. Trener widzi wynik jako kartę z przyciskami Zatwierdź / Odrzuć przy propozycjach asystentów, więc nie powtarzaj całej listy: podsumuj w 2–3 zdaniach, co najważniejsze.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: RO, _meta: { ui: { resourceUri: UI_DZIS } } },
  { name: 'klienci', title: 'Klienci',
    description: 'Aktywni klienci z identyfikatorami (id do innych narzędzi), sygnałami, ostatnim treningiem, wykonaniem tygodnia i końcem planu. Najpilniejsi pierwsi.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: RO },
  { name: 'kalendarz', title: 'Kalendarz',
    description: 'Kalendarz jednostek wszystkich aktywnych klientów jako karta z widokiem Dzień / Tydzień / Miesiąc (jak w Outlooku): dzień, stan (zaplanowana / w trakcie / zrobiona / zaległa), serie, najbliższe jednostki bez daty; w widoku dnia też ćwiczenia („plan”). '
      + 'Domyślnie bieżący tydzień. „co mam w czwartek?” = widok dzien z datą, „pokaż grudzień” = miesiac. Trener przeciąga jednostki w karcie (to samo co „przesun”), więc nie przepisuj karty: podsumuj w 1–2 zdaniach, co ważne (zaległe, bez daty, okno tygodnia: treningi bez stałego dnia, ile zrobione).',
    inputSchema: { type: 'object', properties: { widok: { type: 'string', enum: ['dzien', 'tydzien', 'miesiac'], description: 'domyślnie tydzien' },
      data: { type: 'string', description: 'RRRR-MM-DD: dzień w widoku (dzień, tydzień, miesiąc, który pokazać); domyślnie dziś' },
      od: { type: 'string', description: 'RRRR-MM-DD, zamiast widoku: własny zakres (z „do”, najwyżej 62 dni)' }, do: { type: 'string', description: 'RRRR-MM-DD' } }, additionalProperties: false },
    annotations: RO, _meta: { ui: { resourceUri: UI_KAL } } },
  { name: 'klient', title: 'Karta klienta',
    description: 'Karta klienta: ustawienia, najbliższe niezrobione jednostki z ćwiczeniami (serie, powt., kg, %, RPE max), ostatnie sesje z wykonaniem (seria jako „kg×powt. światło”: 🟢 lekko RPE 7, 🟡 średnio 8, 🔴 ciężko 9, ✖ nieudana), tygodnie z Podsumowania, bloki, pakiet, sygnały (ból, dyspozycja, status tygodnia), liczby tygodnia i siła (e1RM ćwiczeń A tydzień po tygodniu). Użyj, gdy trener mówi „pokaż Olę” albo pyta o konkretnego klienta. Trener widzi wynik jako kartę klienta, więc nie przepisuj jej: odpowiedz na pytanie trenera i wskaż, co z danych za tym stoi.',
    inputSchema: { type: 'object', properties: { id: ID }, required: ['id'], additionalProperties: false }, annotations: RO, _meta: { ui: { resourceUri: UI_KLIENT } } },
  { name: 'jednostka', title: 'Jednostka',
    description: 'Jedna jednostka klienta: plan ćwiczeń z numerami (nr do „zmien_plan”) i, jeśli zrobiona, wykonanie serii, sesja (RPE sesji, samopoczucie, ból, uwagi) i komentarze.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY }, required: ['id', 'tydzien', 'jednostka'], additionalProperties: false }, annotations: RO },
  { name: 'przesun', title: 'Przesuń trening',
    description: 'Przenosi niezrobioną jednostkę trenera na inny dzień (to samo co przeciągnięcie w kalendarzu panelu). Zrobionej, własnego treningu klienta i prowadzonej (P…) nie da się przesunąć. '
      + 'Dzień w innym tygodniu kalendarza zmienia też numer tygodnia planu (tydzień wynika z daty; zajęty kod → np. A2, blok z tygodnia docelowego) i wymaga potwierdz: true: bez niego narzędzie nic nie zapisuje i zwraca „wymaga_potwierdzenia” z opisem; pokaż go trenerowi. Jednostka z zapisanymi seriami zostaje w swoim tygodniu. '
      + 'okno: true = okno tygodnia (klient robi ją w dowolny dzień tygodnia z data, data zapisze się jako poniedziałek); przesunięcie bez okno na konkretny dzień zdejmuje okno.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY, data: { type: 'string', description: 'nowy dzień RRRR-MM-DD' },
      potwierdz: { type: 'boolean', description: 'true = trener zgodził się na zmianę tygodnia planu' },
      kod: { type: 'string', description: 'kod jednostki w tygodniu docelowym, jeśli wolny (przy cofaniu przeniesienia: dawny kod, np. A zamiast A2)' },
      okno: { type: 'boolean', description: 'true = okno tygodnia: dowolny dzień tygodnia z data (klient wybiera)' } }, required: ['id', 'tydzien', 'jednostka', 'data'], additionalProperties: false },
    annotations: RW },
  { name: 'zmien_plan', title: 'Zmień plan jednostki',
    description: 'Zmienia ćwiczenia w jednostce (jak „Edytuj” w zakładce Plan panelu): ćwiczenie (inna nazwa), serie, powt., kg, % maksa, RPE max, tempo, sufit (podpowiedź ciężaru: „plan” = bez dokładania, liczba = plan + n kg), latwiej (łatwiejsza wersja na „Za trudno?”), uwagi, sekcja (Rozgrzewka / Główne / Korekcyjne; Rozgrzewka nie liczy się do tonażu), obwod (superseria); opcjonalnie notatka do całej jednostki i to samo w kolejnych tygodniach tej jednostki w bloku (kg i % o tę samą różnicę). Puste pole = bez zmian. '
      + 'W jednostce zrobionej (też zamkniętej P…) albo w trakcie i we własnym treningu klienta (W…) można zmienić tylko cwiczenie, obwod, emom i uwagi. Nowe cwiczenie poprawia też nazwę w zapisanych seriach (kg, powtórzenia, RPE, filmy i komentarze zostają; serie z zamianą bez zmian): tak poprawiaj ćwiczenie zapisane pod złą nazwą. Wyjątek: w_trakcie: true = jednostka zaczęta, ale jeszcze nie zakończona (trener zmienia plan w czasie treningu, np. kg albo mniej serii); serii nie mniej niż zapisanych (zbędne najpierw usuń „zapisz_serie” z usun). Konwencje trenera: kg w dół do 2,5 kg, RPE max to sufit.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY,
      zmiany: { type: 'array', items: { type: 'object', properties: { nr: { type: 'integer' },
        cwiczenie: { type: 'string', description: 'inne ćwiczenie pod tym numerem (nazwa jak w bazie; sprawdź „cwiczenia”); grupa i zamienniki z planu się czyszczą, zapisane serie dostają nową nazwę; działa też w zrobionej jednostce' }, serie: { type: 'integer' }, powt: { type: 'string' }, kg: { type: 'string', description: 'liczba albo BW / guma' },
        procent: { type: 'number', description: '% maksa, np. 75' }, rpe_max: { type: 'number' }, uwagi: { type: 'string' },
        tempo: { type: 'string', description: TEMPO_D + '; pusty = bez tempa' },
        sufit: { type: 'string', description: SUFIT_D },
        latwiej: { type: 'string', description: LATWIEJ_D },
        emom: { type: 'boolean', description: EMOM_D },
        sekcja: { type: 'string', enum: ['Rozgrzewka', 'Główne', 'Korekcyjne', ''], description: 'sekcja w jednostce (nagłówek grupy w aplikacji); pusta = bez sekcji' },
        obwod: { type: 'string', description: 'litera A–Z = superseria / obwód z sąsiednimi ćwiczeniami o tej samej literze (podaj wszystkie w jednym wywołaniu), "" = rozłącz; litera bez sąsiada z tą samą literą sama się czyści. Prościej: narzędzie „polacz”' } }, required: ['nr'], additionalProperties: false } },
      notatka_do_jednostki: { type: 'string' }, kolejne_tygodnie: { type: 'boolean' },
      w_trakcie: { type: 'boolean', description: 'true = zmiana w zaczętej, niezakończonej jednostce (w czasie treningu)' } }, required: ['id', 'tydzien', 'jednostka'], additionalProperties: false },
    annotations: RW },
  { name: 'polacz', title: 'Połącz ćwiczenia w superserię',
    description: 'Łączy sąsiednie ćwiczenia jednostki w superserię / obwód (na zmianę, przerwa po rundzie) albo je rozłącza. Literę dobiera samo: jeśli któreś już jest w obwodzie, reszta dołącza do niego, inaczej pierwsza wolna litera w jednostce. '
      + 'Działa w każdej jednostce: niezrobionej, w trakcie, zrobionej, we własnym treningu klienta (W…) i prowadzonej (P…); zmienia tylko obwód. nr = numery z „jednostka”, kolejne w jednostce (inaczej najpierw zmień kolejność). rozlacz = wyjmij te ćwiczenia z obwodu (zostaje jedno = bez litery). EMOM nie łączy się. Zapis tylko na wyraźną prośbę trenera; po zapisie powiedz, co zapisałeś.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY,
      nr: { type: 'array', minItems: 1, maxItems: 26, items: { type: 'integer' }, description: 'numery ćwiczeń (co najmniej 2 do połączenia)' },
      rozlacz: { type: 'boolean', description: 'true = rozłącz zamiast łączyć' } }, required: ['id', 'tydzien', 'jednostka', 'nr'], additionalProperties: false },
    annotations: RW },
  { name: 'decyzja_asystent', title: 'Decyzja o propozycji asystenta',
    description: 'Decyzja trenera o wpisie od asystenta AI klienta (pid z „dzis”): „tak” = zatwierdź (plan zmienia się sam), „nie” = odrzuć z powodem (bot go dostanie), „czytane” = zgłoszenie przeczytane, „cofnij” = cofnij zmianę zrobioną samodzielnie przez bota. zasada = dopisz powód jako stałą zasadę dla tego klienta.',
    inputSchema: { type: 'object', properties: { pid: { type: 'string' }, decyzja: { type: 'string', enum: ['tak', 'nie', 'czytane', 'cofnij'] }, powod: { type: 'string' }, zasada: { type: 'boolean' } },
      required: ['pid', 'decyzja'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
  { name: 'komentarz_sesji', title: 'Komentarz do sesji',
    description: 'Zapisuje komentarz trenera do zrobionej jednostki (klient zobaczy go w aplikacji, w zakładce Trener). Pusty tekst usuwa komentarz. Przed zapisem pokaż trenerowi tekst, jeśli sam go nie podyktował.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY, tekst: { type: 'string' } }, required: ['id', 'tydzien', 'jednostka', 'tekst'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } },
];

TOOLS.push(
  { name: 'filmy', title: 'Filmy',
    description: 'Filmy serii z ostatnich 14 dni (domyślnie tylko bez komentarza trenera): ref do narzędzia „film”, klient, ćwiczenie, wykonanie serii ze światłem, uwaga klienta. Bez linków.',
    inputSchema: { type: 'object', properties: { id: Object.assign({}, ID, { description: 'klient_id; puste = wszyscy' }), wszystkie: { type: 'boolean', description: 'także skomentowane' } }, additionalProperties: false },
    annotations: RO },
  { name: 'film', title: 'Film serii',
    description: 'Otwiera film serii w karcie z odtwarzaczem (¼× / ½×, klatka po klatce). Trener zaznacza fragment i wysyła klatki do Ciebie: przyjdą jako wiadomość z „klatki_id”, wtedy wołasz „klatki”. Sam filmu nie widzisz, dopóki nie dostaniesz klatek. Komentarz trener zapisuje w karcie albo przez „komentarz_filmu”.',
    inputSchema: { type: 'object', properties: { ref: { type: 'string', description: 'ref z narzędzia „filmy” (klient|tydzień|jednostka|nr|seria)' } }, required: ['ref'], additionalProperties: false },
    annotations: RO, _meta: { ui: { resourceUri: UI_FILM } } },
  { name: 'klatki', title: 'Klatki filmu',
    description: 'Klatki wycięte przez trenera z filmu (zdjęcia w kolejności czasu, z chwilą w sekundach) i dane serii. Oceń technikę na tym, co widać (pozycja kolan, pleców, tor sztangi), i powiedz, na których klatkach. Klatki wygasają po godzinie.',
    inputSchema: { type: 'object', properties: { klatki_id: { type: 'string' } }, required: ['klatki_id'], additionalProperties: false }, annotations: RO },
  { name: 'klatki_zapisz', title: 'Zapisz klatki (karta filmu)',
    description: 'Tylko dla karty filmu: zapisuje klatki na godzinę i zwraca klatki_id.',
    inputSchema: { type: 'object', properties: { ref: { type: 'string' }, klatki: { type: 'array', maxItems: 24, items: { type: 'object', properties: { t: { type: 'number' }, jpg: { type: 'string', description: 'JPEG w base64' } }, required: ['t', 'jpg'], additionalProperties: false } } },
      required: ['ref', 'klatki'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }, _meta: { ui: { visibility: ['app'] } } },
  { name: 'komentarz_filmu', title: 'Komentarz do filmu serii',
    description: 'Zapisuje komentarz trenera do serii z filmem (klient zobaczy go w aplikacji przy filmie; „m:ss,d” na początku linii = chwila w filmie). Pusty tekst usuwa komentarz. Ta sama uwaga do kilku filmów tego klienta: „ref” = film, przy którym zostaje cały tekst, „refy” = pozostałe filmy; dostaną tekst bez linii z chwilą (chwila dotyczy jednego filmu), dopisany pod ich dotychczasowym komentarzem, a klient zobaczy jedną uwagę „serie 1–3”. Przed zapisem pokaż trenerowi tekst, jeśli sam go nie podyktował.',
    inputSchema: { type: 'object', properties: { ref: { type: 'string' }, tekst: { type: 'string' }, refy: { type: 'array', maxItems: 40, items: { type: 'string' }, description: 'inne filmy tego samego klienta (ref z „filmy”), do których idzie ta sama uwaga' } }, required: ['ref', 'tekst'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } },
);

TOOLS.push(
  { name: 'wnioski', title: 'Wnioski trenera',
    description: 'Prywatne wnioski trenera o kliencie (przy filmach i notatki „🔒 tylko ja” z prowadzonych treningów), pogrupowane po ćwiczeniu, najnowsze pierwsze: data, seria, kg×powt., tekst. Klient ich nie widzi. Użyj przed planowaniem następnego bloku albo gdy trener pyta „co zanotowałem u …”. Domyślnie od początku bieżącego bloku.',
    inputSchema: { type: 'object', properties: { id: ID, cwiczenie: { type: 'string', description: 'tylko to ćwiczenie (nazwa jak w planie)' }, od: { type: 'string', description: 'RRRR-MM-DD; „wszystko” = cała historia; puste = od początku bieżącego bloku' } }, required: ['id'], additionalProperties: false },
    annotations: RO },
  { name: 'wnioski_filmu', title: 'Wniosek trenera przy filmie',
    description: 'Zapisuje prywatny wniosek trenera przy serii z filmem (ref z „filmy”). Klient go NIE widzi (w odróżnieniu od „komentarz_filmu”). Pusty tekst usuwa wniosek. Zastępuje dotychczasowy wniosek tej serii, więc dopisując, podaj cały tekst.',
    inputSchema: { type: 'object', properties: { ref: { type: 'string' }, tekst: { type: 'string' } }, required: ['ref', 'tekst'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } },
);

/** Czysta: odpowiedź trWnioski → zwięzła lista dla Claude. */
export function wnioski(r, od) {
  const g = ((r && r.groups) || []).map(x => ({ cwiczenie: x.ex, ostatnio: x.last,
    wpisy: (x.items || []).map(i => nz({ data: i.date, tydzien: i.week, jednostka: i.day, seria: i.set, wykonanie: s(i.kg) ? s(i.kg) + (s(i.reps) ? '×' + s(i.reps) : '') : '', film: i.film ? 'tak' : '', tekst: i.text })) }));
  return nz({ klient: s(r && r.name), od: od || 'cała historia', cwiczenia: g, razem: g.reduce((n, x) => n + x.wpisy.length, 0),
    uwaga: g.length ? undefined : 'Brak wniosków w tym okresie' + (od ? ' (spróbuj od: „wszystko”).' : '.') });
}

TOOLS.push(
  { name: 'tor', title: 'Tor sztangi i prędkość',
    description: 'Postęp prędkości i toru sztangi w jednym ćwiczeniu klienta (z analiz filmów w aplikacji i w panelu): dzień, seria, ciężar, prędkość (MCV albo v max w bojach), uniesienie, odchylenie toru od pionu startu, wnioski trenera. Karta rysuje wykres prędkości i nałożone tory. Bez nazwy ćwiczenia: lista ćwiczeń z analizą.',
    inputSchema: { type: 'object', properties: { id: ID, cwiczenie: { type: 'string', description: 'nazwa jak w planie; puste = lista ćwiczeń z analizą toru' } }, required: ['id'], additionalProperties: false },
    annotations: RO, _meta: { ui: { resourceUri: UI_TOR } } },
);

/** nazwa wspólna ćwiczenia (trKlient.names z serwera): „Rwanie” i „EMOM Snatch” liczą się razem ze „Snatch” */
const wspolna = (d, n) => s((d.names || {})[s(n).toLowerCase()] || n);
/** czy v max zamiast MCV: ta sama reguła co panel (boje i ich ciągi: R, P, CR, CP); grupa z planu ma pierwszeństwo, bez niej nazwa (groupOf_ w Code.gs) */
const OLY_G = ['R', 'P', 'CR', 'CP'];
function bojNazwa(n) {
  if (/(ciąg|pull).*(rwan|snatch|podrzut|zarzut|clean)|(rwan|snatch|zarzut|clean).*(ciąg|pull)|high pull/.test(n)) return true;
  if (/martwy|rdl|rumuń|romanian|good ?morning|wyciskan|bench|sots|dip/.test(n)) return false;
  return /rwan|snatch|podrzut|zarzut|jerk|clean|wybicie|(^|[^a-ząćęłńóśźż])bicie|push press/.test(n);
}
const boj = (d, key) => { const g = (d.plan || []).filter(r => s(r.group) && wspolna(d, r.name).toLowerCase() === key).map(r => s(r.group).toUpperCase()).pop(); return g ? OLY_G.includes(g) : bojNazwa(key); };
/** Czysta: Log klienta (trKlient) → postęp prędkości i toru ćwiczenia. Tory (cm, co 2 klatki) tylko w _ui dla karty, Claude dostaje liczby. */
export function tor(d, nazwa) {
  const logs = (d.logs || []).filter(l => num(l.vbt_ms) > 0 && s(l.seria) !== '0');
  const by = {}; logs.forEach(l => { const n = wspolna(d, l.cwiczenie); (by[n.toLowerCase()] = by[n.toLowerCase()] || { n, ile: 0, ost: '' }).ile++; const dd = d10(l.data); if (dd > by[n.toLowerCase()].ost) by[n.toLowerCase()].ost = dd; });
  const lista = Object.values(by).sort((a, b) => b.ost.localeCompare(a.ost)).map(x => ({ cwiczenie: x.n, analiz: x.ile, ostatnia: x.ost }));
  const head = { klient: s(d.cfg && d.cfg.name) };
  if (!s(nazwa)) return Object.assign(head, { cwiczenia: lista, uwaga: lista.length ? 'Podaj „cwiczenie”, żeby zobaczyć postęp.' : 'Klient nie ma jeszcze analizy toru z filmu.' });
  const key = wspolna(d, nazwa).toLowerCase(), oly = boj(d, key);
  const rows = logs.filter(l => wspolna(d, l.cwiczenie).toLowerCase() === key).map(l => {
    let p = []; try { p = JSON.parse(s(l.sciezka) || '[]'); } catch (e) { p = []; }
    p = Array.isArray(p) ? p.filter(q => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])) : [];
    const dev = p.length ? Math.max(...p.map(q => Math.abs(q[0]))) : null;
    return { l, p, dev, data: d10(l.data) || d10(l.zapisano) };
  }).sort((a, b) => a.data.localeCompare(b.data) || s(a.l.seria).localeCompare(s(b.l.seria)));
  if (!rows.length) return Object.assign(head, { cwiczenie: s(nazwa), serie: [], uwaga: 'Brak analizy toru dla tego ćwiczenia.', cwiczenia: lista });
  const serie = rows.map(r => nz({ data: r.data, tydzien: r.l.tydzien, jednostka: s(r.l.jednostka), seria: s(r.l.seria), kg: num(r.l.kg) === null ? s(r.l.kg) : num(r.l.kg), powt: cxOk(r.l) || s(r.l.powt),
    predkosc_ms: num(r.l.vbt_ms), szczyt_ms: num(r.l.vbt_peak), uniesienie_cm: num(r.l.wysokosc_cm), odchylenie_toru_cm: r.dev === null ? '' : Math.round(r.dev * 10) / 10,
    wnioski_trenera: s(r.l.notatka_trenera), film: s(r.l.film_link) ? 'tak' : '' }));
  const byDay = {}; rows.forEach(r => { const v = num(r.l.vbt_ms); if (!byDay[r.data] || v > byDay[r.data].v) byDay[r.data] = { data: r.data, v, kg: num(r.l.kg) }; });
  const dni = Object.values(byDay).sort((a, b) => a.data.localeCompare(b.data));
  const tory = rows.filter(r => r.p.length > 1).slice(-4).map(r => ({ data: r.data, kg: num(r.l.kg), p: r.p.filter((q, i) => i % Math.ceil(r.p.length / 60) === 0) }));
  return Object.assign(head, { cwiczenie: wspolna(d, rows[rows.length - 1].l.cwiczenie), miara: oly ? 'v max (m/s), boje: szczytowa prędkość ciągu' : 'MCV (m/s), średnia prędkość koncentryczna',
    serie: serie.slice(-20), najlepsza_dnia: dni.slice(-12).map(x => nz({ data: x.data, predkosc_ms: x.v, kg: x.kg })),
    _ui: { tory, dni: dni.slice(-12), oly } });
}

TOOLS.push(
  { name: 'dodaj_klienta', title: 'Dodaj klienta',
    description: 'Dodaje nowego klienta (to samo co „Nowy klient” w panelu i menu Trening → Dodaj klienta w arkuszu): wiersz w zakładce Klienci, nowy klucz, link do aplikacji, aktywny = TAK, folder na filmy. Bez planu. klient_id domyślnie z imienia (małe litery, bez polskich znaków, spacje → „-”); zajęte ID = błąd z wolnym ID w podpowiedzi, istniejącego klienta nie nadpisuje. Zwraca klient_id, link (z kluczem: przekaż go tylko trenerowi) i ustawione flagi. Zapis tylko na wyraźną prośbę trenera; po zapisie powiedz, z jakimi ustawieniami dodałeś.',
    inputSchema: { type: 'object', properties: {
      imie: { type: 'string', description: 'imię widoczne w aplikacji, np. „Ola” albo „Ola K.”' },
      klient_id: { type: 'string', description: 'opcjonalnie; puste = z imienia' },
      tryb: { type: 'string', enum: ['PROSTY', 'PRO'], description: 'PROSTY = słowa zamiast RPE (domyślnie), PRO = RPE / RIR, VBT, %' },
      dod_serie: { type: 'integer', minimum: 0, maximum: 5, description: 'ile serii dodatkowych klient może dołożyć (domyślnie 0)' },
      masters: { type: 'boolean', description: 'ostrzejsze progi obciążenia (domyślnie nie)' },
      zamiana: { type: 'string', enum: ['NIE', 'TRENER', 'DOWOLNA'], description: 'zamiana ćwiczeń przez klienta: NIE (domyślnie), TRENER = tylko zamienniki od trenera, DOWOLNA = cała baza' },
      skala: { type: 'string', enum: ['RPE', 'RIR'], description: 'skala wysiłku w PRO (domyślnie RPE)' },
      bol: { type: 'boolean', description: 'pytanie o ból zawsze widoczne (domyślnie nie)' },
      sufit_oly: { type: 'number', minimum: 0, maximum: 20, description: 'sufit w bojach: % maksa ponad plan (domyślnie 5)' },
      wlasne: { type: 'boolean', description: 'klient może dodawać własne treningi (domyślnie tak)' },
      edycja: { type: 'boolean', description: 'klient może zmieniać jednostki trenera: dodać / usunąć ćwiczenie (domyślnie nie)' } },
      required: ['imie'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
  { name: 'pakiet', title: 'Pakiet treningów',
    description: 'Zmienia pakiet treningów personalnych klienta (zakładka Pakiety, ta sama co w panelu; stąd „pakiet_zostalo” w „klienci” i „pakiet” w „klient”). tryb „dodaj” (domyślnie): +treningi do obecnego pakietu (korekta; data zakupu i ważność bez zmian); „ustaw”: zostanie dokładnie tyle treningów (korekta o różnicę). Bez pakietu albo po jego wygaśnięciu oba tryby zapisują nowy zakup. Zwraca, ile treningów zostało po zmianie. Zapis tylko na wyraźną prośbę trenera; po zapisie powiedz, ile było i ile zostało.',
    inputSchema: { type: 'object', properties: { id: ID,
      treningi: { type: 'integer', minimum: 1, maximum: 100, description: 'liczba treningów (> 0)' },
      tryb: { type: 'string', enum: ['dodaj', 'ustaw'], description: 'dodaj (domyślnie) albo ustaw' },
      notatka: { type: 'string', description: 'opcjonalnie, do historii pakietu' },
      widoczny: { type: 'boolean', description: 'opcjonalnie: klient widzi w aplikacji licznik i historię pakietu (karta „Twój pakiet”); domyślnie bez zmian, nowy pakiet niewidoczny' },
      data: { type: 'string', description: 'opcjonalnie RRRR-MM-DD; domyślnie dziś' } },
      required: ['id', 'treningi'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
);

const ZAP = 'Zapis tylko na wyraźną prośbę trenera; po zapisie powiedz, co zapisałeś.';
const SERIA = { type: 'object', properties: {
  seria: { type: 'string', description: 'domyślnie 1, 2, … (robocze); „R1”… rozgrzewka, „D1”… drop set' },
  kg: { type: 'string', description: 'liczba albo „BW”; puste = bez ciężaru' },
  powt: { type: 'string', description: 'powtórzenia tej serii (liczba), kompleks „5+5” albo „(1+1+1)x3”, na czas „30 s”' },
  swiatlo: { type: 'string', enum: ['lekko', 'srednio', 'ciezko', 'nieudana'], description: 'lekko = RPE 7, srednio = 8, ciezko = 9, nieudana = FAIL (jak w aplikacji)' },
  rpe: { type: 'number', description: 'RPE liczbą (tylko klienci PRO; u PROSTYCH zaokrąglone do światła)' },
  typ: { type: 'string', enum: ['DROP', 'FAIL', 'DROP+FAIL'] } }, required: ['powt'], additionalProperties: false };
const CW = { type: 'object', properties: {
  nr: { type: 'integer', description: 'numer ćwiczenia w jednostce; domyślnie następny wolny; ten sam nr = poprawka tego ćwiczenia' },
  cwiczenie: { type: 'string', description: 'nazwa jak w bazie (polskie nazwy i aliasy działają jak w aplikacji); niepewną sprawdź najpierw narzędziem „cwiczenia”' },
  uwagi: { type: 'string' }, grupa: { type: 'string', description: 'R / P / CR / CP / PS / I (boje), zwykle puste' },
  obwod: { type: 'string', description: 'litera A–Z: superseria / drabinka, ta sama litera przy sąsiednich ćwiczeniach' },
  sekcja: { type: 'string', enum: ['R', 'G', 'K'], description: 'R rozgrzewka (bez tonażu), G główne, K korekcyjne' },
  tempo: { type: 'string', description: TEMPO_D },
  emom: { type: 'boolean', description: EMOM_D },
  serie: { type: 'array', minItems: 1, maxItems: 40, items: SERIA, description: 'wykonane serie, każda z własnym powt (drabinka: 9, 8, … 1)' } },
  required: ['cwiczenie', 'serie'], additionalProperties: false };
const P_DAY = { type: 'string', description: 'kod jednostki prowadzonej, np. „P2” (z „prowadzony_start”)' };
const WR = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

TOOLS.push(
  { name: 'prowadzony_start', title: 'Trening prowadzony: start',
    description: 'Zaczyna trening prowadzony przez trenera poza planem: nowa jednostka P1, P2… u klienta (nie liczy się do wykonania planu ani Bloków, liczy się do tonażu i Postępu; przy zamknięciu zdejmuje 1 trening z pakietu). Ponowne wywołanie tego samego dnia zwraca niezamkniętą jednostkę zamiast tworzyć nową. Ćwiczenia można podać od razu. ' + ZAP,
    inputSchema: { type: 'object', properties: { id: ID, data: { type: 'string', description: 'RRRR-MM-DD, domyślnie dziś' }, tytul: { type: 'string', description: 'domyślnie „Trening z trenerem”' },
      cwiczenia: { type: 'array', maxItems: 30, items: CW } }, required: ['id'], additionalProperties: false },
    annotations: WR },
  { name: 'prowadzony_cwiczenie', title: 'Trening prowadzony: ćwiczenie z seriami',
    description: 'Dopisuje ćwiczenie (albo kilka) z wykonanymi seriami do otwartej jednostki prowadzonej P…: wiersz w Planie i serie w Logu (zrobione). Ten sam nr i seria nadpisują. Drabinka: każda seria z własnym powt, oba ćwiczenia z tą samą literą obwod. Zamknięta jednostka = błąd. ' + ZAP,
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: P_DAY, cwiczenia: { type: 'array', minItems: 1, maxItems: 30, items: CW } },
      required: ['id', 'tydzien', 'jednostka', 'cwiczenia'], additionalProperties: false },
    annotations: RW },
  { name: 'zapisz_serie', title: 'Zapisz serie w jednostce planu',
    description: 'Zapisuje serie w jednostce planu trenera (S1, T2…), gdy klient robi plan z trenerem obok (jak zapis serii w aplikacji). wszystkie_wg_planu = wszystkie serie robocze z kg i powt z planu, podane serie nadpisują (ten sam nr i seria = poprawka kg / powt. / oceny). Zakres („6-8”) w planie wymaga podania powt. '
      + 'usun: true = usuń zapisaną serię (np. zbędną albo omyłkowo oznaczoną ✖; seria 0 = cofnij pominięcie ćwiczenia); żeby jednostka miała mniej serii w planie, potem „zmien_plan” z w_trakcie i serie. Do treningu poza planem użyj „prowadzony_start”. ' + ZAP,
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY, wszystkie_wg_planu: { type: 'boolean' },
      serie: { type: 'array', maxItems: 200, items: { type: 'object', properties: Object.assign({ nr: { type: 'integer', description: 'nr ćwiczenia (z „jednostka”)' }, uwagi: { type: 'string' } }, SERIA.properties,
        { seria: { type: 'string', description: '1, 2, … robocza; R1… rozgrzewka; D1… drop; 0 tylko z usun (pominięcie ćwiczenia)' }, powt: { type: 'string', description: 'puste = z planu (gdy plan ma jedną liczbę albo kompleks); kompleks „A + B”: powtórzenia każdej części, „5+5”, a rundy bez odkładania w jednej serii „(1+1+1)x3”' },
          usun: { type: 'boolean', description: 'true = usuń tę serię z zapisu (pozostałe pola pomijane)' },
          strony: { type: 'string', description: 'ćwiczenie „/str”: lewa i prawa osobno, np. „L10 P8” (powt. albo sekundy); powt = słabsza strona' } }),
        required: ['nr', 'seria'], additionalProperties: false } } },
      required: ['id', 'tydzien', 'jednostka'], additionalProperties: false },
    annotations: RW },
  { name: 'dopisz_wykonane', title: 'Dopisz wykonane ćwiczenie do jednostki planu',
    description: 'Dopisuje ćwiczenie (albo kilka) z wykonanymi seriami do jednostki planu (S1, T2…), która jest w trakcie albo już zrobiona: wiersz w Planie i serie w Logu (zrobione). Niezaczęta jednostka: „dodaj_cwiczenie”, trening prowadzony P…: „prowadzony_cwiczenie”. ' +
      'tryb (zapytaj trenera, jeśli nie powiedział): „poprawka” = plan miał błąd (np. zła rozgrzewka), ćwiczenie staje się zwykłą częścią planu; „dodatek” = uzgodnione ponad plan, oznaczone „poza planem” (bez wykonania planu i „ciężaru ponad plan”). ' +
      'sekcja R (rozgrzewka) nie liczy się do tonażu ani serii twardych. Domyślnie prio B. Pozycja (w każdym stanie jednostki; numery ćwiczeń i serie się nie zmieniają, zmienia się tylko kolejność wyświetlania): ' +
      'po_nr = za ćwiczeniem nr N (0 = na początek) albo przed_nr = przed nim, nie oba; kilka ćwiczeń z tym samym po_nr / przed_nr albo z kolejnymi po_nr 0, 1, 2… staje w kolejności z listy; ' +
      'bez pozycji: sekcja R na końcu Rozgrzewki (bez niej na początku), reszta na końcu. Przeniesienie bez serii: nr + po_nr / przed_nr (bez cwiczenie i serie), działa dla każdego ćwiczenia jednostki. ' +
      'Superseria (obwod) zostaje w jednym ciągu: żeby dołączyć ćwiczenie w jej środku, podaj tę samą literę obwod. ' +
      'Ten sam nr (z odpowiedzi) i seria = poprawka serii. poprawka: usun_nr = ćwiczenia bez serii do usunięcia, kolejne_tygodnie = te same zmiany w niezrobionych tygodniach tej jednostki w bloku. Nazwa spoza bazy zapisze się, odpowiedź daje propozycje. ' + ZAP,
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY, tryb: { type: 'string', enum: ['poprawka', 'dodatek'] },
      cwiczenia: { type: 'array', maxItems: 30, items: Object.assign({}, CW, { properties: Object.assign({}, CW.properties, {
        nr: { type: 'integer', description: 'poprawka ćwiczenia dopisanego wcześniej (nr z odpowiedzi) albo, z po_nr / przed_nr i bez serii, przeniesienie dowolnego ćwiczenia jednostki; nowe ćwiczenie bez nr' },
        po_nr: { type: 'integer', minimum: 0, description: 'nr ćwiczenia, za którym pokazać; 0 = na początek; brak = na końcu (sekcja R: koniec Rozgrzewki)' },
        przed_nr: { type: 'integer', minimum: 1, description: 'nr ćwiczenia, przed którym pokazać (zamiast po_nr)' } }), required: [] }) },
      usun_nr: { type: 'array', items: { type: 'integer' }, description: 'tylko tryb poprawka: ćwiczenia bez zapisanych serii, które znikają z jednostki' },
      kolejne_tygodnie: { type: 'boolean', description: 'tylko tryb poprawka: te same zmiany (bez serii) w niezrobionych tygodniach tej jednostki w bloku' } },
      required: ['id', 'tydzien', 'jednostka', 'tryb'], additionalProperties: false },
    annotations: RW },
  { name: 'zakoncz_jednostke', title: 'Zakończ jednostkę',
    description: 'Zamyka jednostkę (prowadzoną P… albo planu): wpis w Sesjach jak „Zakończ i zapisz” w aplikacji, prowadził = trener. Pakiet: domyślnie zdejmuje 1 trening (zdejmij_z_pakietu: false = nie zdejmuj, np. trening gratis; ponowne zamknięcie z false oddaje trening). ' + ZAP,
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY,
      samopoczucie: { type: 'integer', minimum: 1, maximum: 5 }, rpe_sesji: { type: 'integer', minimum: 0, maximum: 10 }, czas_min: { type: 'integer', minimum: 1, maximum: 600 },
      start: { type: 'string', description: 'ISO data i godzina; domyślnie koniec − czas_min albo pierwsza seria' }, koniec: { type: 'string', description: 'ISO; domyślnie teraz' },
      bol: { type: 'array', items: { type: 'object', properties: { miejsce: { type: 'string' }, ocena: { type: 'integer', minimum: 0, maximum: 10 } }, required: ['miejsce', 'ocena'], additionalProperties: false } },
      uwagi: { type: 'string' }, zdejmij_z_pakietu: { type: 'boolean', description: 'domyślnie tak' } },
      required: ['id', 'tydzien', 'jednostka'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'prowadzony_z_planu', title: 'Przenieś jednostkę planu do prowadzonych',
    description: 'Przenosi jednostkę, która trafiła do planu, a była treningiem prowadzonym, do P… (poza plan i Bloki), razem z seriami z Logu, sesją i wpisem w pakiecie; zamknięta jednostka bez wpisu w pakiecie zdejmuje 1 trening. ' + ZAP,
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY }, required: ['id', 'tydzien', 'jednostka'], additionalProperties: false },
    annotations: WR },
);

TOOLS.push(
  { name: 'plan_bloku', title: 'Plan bloku',
    description: 'Plan bloku klienta jako karta-siatka: tygodnie × pn–nd, stan jednostek (zaplanowana / w trakcie / zrobiona / zaległa), serie, jednostki bez daty, inne bloki. Domyślnie blok najbliższej niezrobionej jednostki. '
      + 'W karcie trener przeciąga jednostki (przesun), z Shift kopiuje (kopiuj), dodaje tydzień, usuwa niezrobione. Użyj, gdy trener mówi „pokaż plan bloku Ani”. Nie przepisuj siatki: powiedz w 1–2 zdaniach, co widać (postęp, zaległe, deload).',
    inputSchema: { type: 'object', properties: { id: ID, blok: { type: 'string', description: 'np. B2; puste = bieżący blok' } }, required: ['id'], additionalProperties: false },
    annotations: RO, _meta: { ui: { resourceUri: UI_PLAN } } },
  { name: 'kopiuj', title: 'Kopiuj jednostki planu',
    description: 'Kopiuje jednostki trenera do innego tygodnia planu (jak Shift + przeciągnięcie, „+ Tydzień” i „Kopiuj tydzień…” w siatce bloku panelu): wszystkie ćwiczenia bez zmian kg, bez zmian klienta i własnych treningów. Zajęty kod dnia w tygodniu docelowym = następny numer (A → A2). '
      + 'Jedna jednostka może dostać konkretną datę; inaczej daty przesuwają się o tyle tygodni, o ile różnią się numery. Kopii nie da się cofnąć inaczej niż „usun_jednostke”, więc rób ją tylko na wyraźną prośbę trenera i powiedz, co powstało.',
    inputSchema: { type: 'object', properties: { id: ID,
      jednostki: { type: 'array', minItems: 1, maxItems: 14, items: { type: 'object', properties: { tydzien: WEEK, jednostka: DAY }, required: ['tydzien', 'jednostka'], additionalProperties: false } },
      do_tygodnia: { type: 'integer', minimum: 1, maximum: 200 }, data: { type: 'string', description: 'RRRR-MM-DD, tylko przy jednej jednostce' } },
      required: ['id', 'jednostki', 'do_tygodnia'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
  { name: 'usun_jednostke', title: 'Usuń jednostkę z planu',
    description: 'Usuwa z planu niezrobioną jednostkę trenera bez żadnych zapisanych serii (np. zbędną kopię albo trening, który wypada). Zrobionych, zaczętych, własnych treningów klienta i prowadzonych nie usuwa. Nie da się tego cofnąć: najpierw pokaż trenerowi, którą jednostkę usuniesz, i zrób to dopiero na jego „usuń”.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY }, required: ['id', 'tydzien', 'jednostka'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } },
  { name: 'pomin_jednostke', title: 'Pomiń jednostkę',
    description: 'Oznacza niezrobioną jednostkę trenera bez zapisanych serii jako pominiętą (trener ją odpuścił, np. regeneracja albo część przeniesiona do innej jednostki). Jednostka zostaje w planie, ale wyszarzona z powodem: nie jest zaległa, '
      + 'wypada z wykonania planu (tydzień, blok), nie idzie do porannego maila ani „Dziś trenują”; klient widzi powód i nie zapisuje w niej serii. cofnij: true przywraca ją do planu. '
      + 'Zapisuj tylko na wyraźną prośbę trenera i powiedz, co zmieniłeś. Część ćwiczeń przenosisz do innej jednostki? Użyj „polacz_jednostki”.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY,
      powod: { type: 'string', description: 'powód (klient go zobaczy), np. „regeneracja”; wymagany przy pominięciu' },
      przeniesiono_do: { type: 'string', description: 'opcjonalnie, dokąd przeszły ćwiczenia, np. „tyg. 12 T1 (29.11)”' },
      cofnij: { type: 'boolean', description: 'true = przywróć pominiętą jednostkę' } }, required: ['id', 'tydzien', 'jednostka'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'usun_cwiczenie', title: 'Usuń ćwiczenia z jednostki',
    description: 'Usuwa ćwiczenia (numery nr z „jednostka”) z niezaczętej jednostki trenera; pozostałe dostają numery od nowa 1…n (jak „✎ Edytuj” w panelu). Zrobionej jednostki, jednostki z zapisanymi seriami, pominiętej, własnego i prowadzonego treningu nie zmienia. '
      + 'kolejne_tygodnie = to samo ćwiczenie (po nazwie) także w kolejnych niezrobionych tygodniach tej jednostki w bloku. Usuniętego wiersza nie da się przywrócić inaczej niż „dodaj_cwiczenie”, więc rób to tylko na wyraźną prośbę trenera i powiedz, co usunąłeś i jak wygląda jednostka.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY,
      nr: { type: 'array', minItems: 1, maxItems: 30, items: { type: 'integer' }, description: 'numery ćwiczeń do usunięcia' },
      kolejne_tygodnie: { type: 'boolean' } }, required: ['id', 'tydzien', 'jednostka', 'nr'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } },
  { name: 'dodaj_cwiczenie', title: 'Dodaj ćwiczenia do jednostki',
    description: 'Dopisuje ćwiczenia do niezaczętej jednostki trenera: domyślnie na koniec, po_nr = za ćwiczeniem o tym numerze (0 = na początek); dalsze ćwiczenia dostają kolejne numery. Nie w środek obwodu (superserii). '
      + 'Każde ćwiczenie: albo cwiczenie + serie + powt (+ prio, kg / procent, rpe_max, uwagi, sekcja, tempo, sufit, latwiej), albo z_jednostki = kopia ćwiczenia nr N z innej jednostki tego klienta ze wszystkimi parametrami, uwagami, sekcją i tempem (pola podane obok nadpisują kopię). '
      + 'Nazwę sprawdź najpierw w „cwiczenia”; spoza bazy zapisze się bez filmu, a odpowiedź poda propozycje z bazy. kolejne_tygodnie = też w kolejnych niezrobionych tygodniach tej jednostki w bloku (na końcu). Zapis tylko na wyraźną prośbę trenera; powiedz, co dodałeś.',
    inputSchema: { type: 'object', properties: { id: ID, tydzien: WEEK, jednostka: DAY,
      cwiczenia: { type: 'array', minItems: 1, maxItems: 15, items: { type: 'object', properties: {
        cwiczenie: { type: 'string', description: 'nazwa jak w bazie' }, po_nr: { type: 'integer', minimum: 0, description: 'wstaw za ćwiczeniem nr (0 = na początek); brak = na koniec' },
        prio: { type: 'string', enum: ['A', 'B', 'K'] }, serie: { type: 'integer', minimum: 1, maximum: 40 }, powt: { type: 'string', description: 'np. 8, 6-8, 8/str, 30 s' },
        kg: { type: 'string', description: 'liczba albo BW / guma' }, procent: { type: 'number', description: '% maksa, np. 75' }, rpe_max: { type: 'number' }, uwagi: { type: 'string' },
        sekcja: { type: 'string', enum: ['Rozgrzewka', 'Główne', 'Korekcyjne', ''] }, tempo: { type: 'string', description: '4 znaki, np. 3010 albo 31X1' },
        sufit: { type: 'string', description: SUFIT_D }, latwiej: { type: 'string', description: 'łatwiejsza wersja ćwiczenia do „Za trudno?” w aplikacji; pusty = z bazy; najwyżej 80 znaków (dłuższa = błąd)' },
        emom: { type: 'boolean', description: EMOM_D },
        z_jednostki: { type: 'object', properties: { tydzien: WEEK, jednostka: DAY, nr: { type: 'integer' } }, required: ['tydzien', 'jednostka', 'nr'], additionalProperties: false,
          description: 'kopia ćwiczenia z innej jednostki klienta' } }, additionalProperties: false } },
      kolejne_tygodnie: { type: 'boolean' } }, required: ['id', 'tydzien', 'jednostka', 'cwiczenia'], additionalProperties: false },
    annotations: WR },
  { name: 'polacz_jednostki', title: 'Połącz jednostki',
    description: 'Łączy dwie jednostki jednym zapisem: wybrane ćwiczenia źródła (przenies, numery ze źródła) trafiają na koniec celu jako kopie ze wszystkimi parametrami, wybrane ćwiczenia celu (usun_w_celu) znikają, a źródło zostaje pominięte z powodem i dopiskiem „przeniesiono do tyg. … …”. '
      + 'Obie jednostki muszą być niezaczęte (źródło bez serii, cel bez serii). Pokaż trenerowi, co przeniesiesz i co usuniesz, i zapisz dopiero na jego zgodę. Kolejność w celu zmienisz potem w panelu albo przez „usun_cwiczenie” + „dodaj_cwiczenie” z po_nr.',
    inputSchema: { type: 'object', properties: { id: ID,
      zrodlo: { type: 'object', properties: { tydzien: WEEK, jednostka: DAY }, required: ['tydzien', 'jednostka'], additionalProperties: false },
      cel: { type: 'object', properties: { tydzien: WEEK, jednostka: DAY }, required: ['tydzien', 'jednostka'], additionalProperties: false },
      przenies: { type: 'array', minItems: 1, maxItems: 15, items: { type: 'integer' } },
      usun_w_celu: { type: 'array', maxItems: 30, items: { type: 'integer' } },
      powod: { type: 'string', description: 'powód pominięcia źródła (klient go zobaczy)' } }, required: ['id', 'zrodlo', 'cel', 'przenies', 'powod'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } },
  { name: 'wczytaj_plan', title: 'Wczytaj plan do arkusza',
    description: 'Wczytuje plan (blok albo poprawkę) prosto do zakładki Plan, tym samym importem co plik JSON w „Trening – Klienci/_plany/” (plik i tak zostaje w „_plany/wczytane”, wynik w zakładce Import). '
      + 'wiersze = ta sama lista co w pliku planu: klient, tydzien, jednostka, tytul, data (RRRR-MM-DD; pusta = jednostka bez daty: klient robi takie po jednej, po kolei, w dowolnym terminie, bez „zaległa”; podgląd pokazuje bez_daty), nr, cwiczenie, prio (A/B/K), serie, powt (tekst), procent (ułamek), kg, rpe_max, uwagi, dod_serie, drop, grupa, zamienniki, blok, tryb, ciecie, serie_min, obwod, uwagi_jedn, sekcja, tempo, sufit („plan” = bez dokładania ponad kg z planu, liczba = plan + n kg; puste = jak u klienta), latwiej (łatwiejsza wersja ćwiczenia, np. „Pompki na kolanach”; puste = z bazy), okno („T” = okno tygodnia: dowolny dzień tygodnia z data, zwykle poniedziałek; we wszystkich wierszach jednostki); opcjonalnie zastepuje (blok do zamknięcia) i nadpisz. '
      + 'Plik podmienia tylko swoje bloki; zrobione jednostki, własne treningi klienta i prowadzone (P…) zostają. Jednostki zmienione po wczytaniu (panel, Claude, przesunięte do innego tygodnia, kopie, od trenera) też zostają z uwagą; nadpisz: true w wierszu klienta zastępuje je jak dawniej. '
      + 'Kompleks wpisuj jako „A + B” ze składowymi z bazy (sprawdź „cwiczenia”); podgląd ostrzega o nazwach i składowych spoza bazy. Tygodnie numeruj ciągle między blokami; nie używaj jednostek P1, P2… Najpierw zawsze zapisz: false (podgląd: błędy, uwagi, co zniknie), pokaż trenerowi wynik, a zapisz: true dopiero na jego wyraźne „wczytaj”. Po zapisie powiedz, co wczytano i jakie były uwagi.',
    inputSchema: { type: 'object', properties: {
      wiersze: { type: 'array', minItems: 1, maxItems: 3000, items: { type: 'object' }, description: 'wiersze planu (jak w pliku JSON)' },
      zapisz: { type: 'boolean', description: 'false (domyślnie) = podgląd bez zapisu; true = zapis do arkusza' } },
      required: ['wiersze'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false } },
);

/** Wynik trPrzesun → krótko; {ask} = zmiana tygodnia czeka na potwierdzenie. */
export function przesunTxt(r) {
  if (r.ask) { const q = r.ask;
    return { zapisano: false, wymaga_potwierdzenia: 'Dzień ' + q.date + ' jest w innym tygodniu: jednostka ' + q.day + ' z tyg. ' + q.week + ' przejdzie do tyg. ' + q.toWeek
      + (q.toDay !== q.day ? ' jako ' + q.toDay + ' (kod ' + q.day + ' jest tam zajęty)' : '') + (q.block !== q.fromBlock ? ', blok ' + (q.fromBlock || '–') + ' → ' + (q.block || '–') : '') + '. Wywołaj ponownie z potwierdz: true.',
      tydzien_docelowy: q.toWeek, jednostka_docelowa: q.toDay, blok: q.block }; }
  return nz({ zapisano: true, nowa_data: r.okno ? '' : r.date, okno_tygodnia: r.okno ? 'dowolny dzień tygodnia od ' + r.date : '', tydzien: r.week, jednostka: r.day, blok: r.block, z: r.from ? 'tyg. ' + r.from.replace('|', ' ') : '', wierszy: r.n });
}

/** Podgląd albo wynik wczytania planu → krótko. */
export function planTxt(r, zapis) {
  if (zapis) return nz({ zapisano: true, status: r.status, klienci: r.klienci, wierszy: r.wierszy, usunieto_jednostek: r.usunieto, notatki: r.notatki, uwagi: (r.uwagi || []).slice(0, 15) });
  return nz({ podglad: true, mozna_wczytac: r.ok ? 'tak' : 'nie', bledy: (r.bledy || []).slice(0, 20), klienci: r.klienci,
    jednostki: (r.jednostki || []).map(u => nz({ klient: u.klient, tydzien: u.tydzien, jednostka: u.jednostka, tytul: u.tytul, data: u.data, blok: u.blok, cwiczen: u.cwiczen })),
    zniknie: r.usunieto, notatki: r.notatki, uwagi: (r.uwagi || []).slice(0, 20) });
}

const sesLink = id => PANEL + '#k/' + encodeURIComponent(id) + '/sesje';
/** Ćwiczenie z MCP → postać dla serwera (te same nazwy pól: serwer sprawdza i liczy). */
const cwOut = c => nz({ nr: c.nr, cwiczenie: s(c.cwiczenie), uwagi: c.uwagi, grupa: c.grupa, obwod: c.obwod, sekcja: c.sekcja, prio: c.prio, tempo: c.tempo, emom: c.emom,
  serie: (c.serie || []).map(x => nz({ seria: x.seria, kg: x.kg === undefined ? '' : String(x.kg), powt: x.powt === undefined ? '' : String(x.powt), swiatlo: x.swiatlo, rpe: x.rpe, typ: x.typ })) });
/** Odpowiedź serwera po zapisie ćwiczeń → krótko. */
export const cwTxt = r => nz({ cwiczenia: r.cwiczenia || [], ostrzezenia: r.ostrzezenia || [], nie_w_bazie: (r.nie_w_bazie || []).filter(x => x.propozycje && x.propozycje.length) });
/** Wynik trZakoncz → krótko: zapisano, samopoczucie, RPE, czas, ból, pakiet było → zostało. */
export function zakonczTxt(r) {
  const p = r.pkg;
  return nz({ zapisano: true, klient: r.name, tydzien: r.week, jednostka: r.day, rodzaj: r.led ? 'prowadzony (poza planem)' : '', samopoczucie: r.feel, rpe_sesji: r.rpe, czas_min: r.minutes,
    bol: r.pain, pakiet: p ? (p.on ? 'było ' + p.before + ' → zostało ' + p.after : 'nie zdjęto (zostało ' + p.after + ')') : 'klient nie ma pakietu', ostrzezenia: r.warn || [] });
}

const ENUM = (v, list, nm) => { const x = s(v).toUpperCase(); if (x && list.indexOf(x) < 0) throw new Error(nm + ': ' + list.join(' / ') + '.'); return x; };
const BOOL = v => (v === undefined || v === null || v === '' ? undefined : !!v);
/** Wynik trObwod → co połączono / rozłączono i obwody całej jednostki. */
export function polaczTxt(r, off) {
  const ch = (r && r.ch) || [], unit = (r && r.unit) || [];
  const grp = {}; unit.forEach(x => { if (x.obwod) (grp[x.obwod] = grp[x.obwod] || []).push(x.nr + '. ' + x.cwiczenie); });
  return { zapisano: ch.length > 0, ...(ch.length ? {} : { info: off ? 'Te ćwiczenia nie były w obwodzie – nic się nie zmieniło.' : 'Te ćwiczenia już są w jednym obwodzie – nic się nie zmieniło.' }),
    zmiany: ch.map(c => ({ nr: c.nr, cwiczenie: c.cwiczenie, obwod: c.obwod || '(osobno)', bylo: c.bylo || '(osobno)' })),
    obwody: Object.keys(grp).sort().map(k => ({ obwod: k, rodzaj: grp[k].length === 2 ? 'superseria' : 'obwód', cwiczenia: grp[k] })) };
}
/** Nowy klient z panelu (trKlientOf_) → odpowiedź: id, link i ustawione flagi. */
export const klientNowy = k => ({ zapisano: true, klient_id: k.id, imie: k.name, link: k.link || '',
  flagi: { tryb: k.mode, dod_serie: k.extra, masters: !!k.masters, zamiana: k.swap, skala: k.scale, bol: !!k.pain, sufit_oly: k.oly, wlasne: !!k.own, edycja: !!k.edit, aktywny: k.on !== false } });
/** Stan pakietu (pkgOf_) przed i po → krótka odpowiedź. */
export const pakietTxt = (p, przed) => nz({ zapisano: true, zostalo: p ? p.left : null, bylo: przed === undefined ? '' : przed, kupione: p ? p.n : '', waznosc: p ? p.to : '', od: p ? p.from : '', klient_widzi: p ? (p.show ? 'tak' : 'nie') : '' });

export const KLATKI_MAX = 24, KLATKA_MAX = 400000;   // klatek w paczce, znaków base64 na klatkę (~300 kB)

const need = (a, k) => { if (a[k] === undefined || a[k] === null || s(a[k]) === '') throw new Error('Brak pola „' + k + '”.'); return a[k]; };
const cid = a => s(need(a, 'id')).toLowerCase();

/** Wykonuje narzędzie. api(fn, ...args) → wynik funkcji panelu; o = {today}. Zwraca obiekt do pokazania Claude. */
/** dodaj_cwiczenie: pozycja od Claude → pozycja trJednCw (pola jak w panelu; z_jednostki = kopia). */
function addOf(z) {
  z = z || {};
  const f = z.z_jednostki ? { from: { week: Number(need(z.z_jednostki, 'tydzien')), day: s(need(z.z_jednostki, 'jednostka')), order: Number(need(z.z_jednostki, 'nr')) } } : {};
  if (!f.from && (!s(z.cwiczenie) || z.serie === undefined || !s(z.powt))) throw new Error('Każde ćwiczenie potrzebuje „cwiczenie”, „serie” i „powt” (albo „z_jednostki”).');
  const o = Object.assign(f, z.po_nr === undefined || z.po_nr === null ? {} : { after: Number(z.po_nr) });
  [['cwiczenie', 'name'], ['prio', 'prio'], ['serie', 'sets'], ['powt', 'reps'], ['kg', 'kg'], ['procent', 'pct'], ['rpe_max', 'rpe'], ['uwagi', 'note'], ['sekcja', 'section'], ['tempo', 'tempo'], ['sufit', 'ceil'], ['latwiej', 'easy']]
    .forEach(([k, t]) => { if (z[k] !== undefined && z[k] !== null && !(k === 'cwiczenie' && !s(z[k]))) o[t] = typeof z[k] === 'string' ? z[k].trim() : z[k]; });
  if (z.emom !== undefined && z.emom !== null) o.mode = z.emom === true ? 'EMOM' : '';
  return o;
}
/** Wynik trJednCw / trPolacz → odpowiedź: co zmieniono i jak wygląda jednostka. */
const opsTxt = r => nz({ zapisano: true, zmienionych: r.n, tygodnie: r.weeks, usunieto: r.removed, dodano: (r.added || []).map(x => x.nr + '. ' + x.name),
  jednostka_teraz: (r.unit || []).map(x => x.nr + '. ' + x.name), ostrzezenia: r.warn || [], nie_w_bazie: r.unknown || [] });

TOOLS.push(
  { name: 'szablony', title: 'Szablony treningów',
    description: 'Szablony treningów trenera (panel → Biblioteka → Szablony; zapisane też z „Prowadź” i z okna jednostki w Kalendarzu): nazwa i ćwiczenia z seriami, powtórzeniami, priorytetem, RPE max, tempem, obwodem, sekcją i uwagami. Szablony nie mają kg ani imion klientów. '
      + 'nazwa = jeden szablon (bez wielkości liter); puste = wszystkie. Użyj, gdy trener mówi „wstaw Full body A Ani na czwartek” albo pyta, jakie ma szablony; potem „szablon_wstaw”.',
    inputSchema: { type: 'object', properties: { nazwa: { type: 'string', description: 'nazwa szablonu; puste = wszystkie' } }, additionalProperties: false },
    annotations: RO },
  { name: 'szablon_wstaw', title: 'Wstaw szablon do planu klienta',
    description: 'Wstawia szablon jako nową jednostkę trenera w planie klienta w wybranym dniu (jak „Do planu klienta” w Bibliotece panelu): tydzień planu z daty (dzień po końcu planu = następny tydzień), blok z tego tygodnia, kod pierwszy wolny T1, T2…; '
      + 'kg każdego ćwiczenia = najcięższa zaliczona seria robocza z ostatniego treningu klienta z tym ćwiczeniem (bez historii puste). Jednostka ma źródło „trener”, więc import pliku planu jej nie skasuje. '
      + 'Najpierw wywołaj z podglad: true i pokaż trenerowi tydzień, kod i kg; zapis (bez podglad) dopiero na jego zgodę. Zmiany kg, serii i ćwiczeń potem przez „zmien_plan”, „dodaj_cwiczenie”, „usun_cwiczenie”; cofnięcie = „usun_jednostke”.',
    inputSchema: { type: 'object', properties: { id: ID, szablon: { type: 'string', description: 'nazwa szablonu z „szablony”' },
      data: { type: 'string', description: 'RRRR-MM-DD, dzień treningu' }, podglad: { type: 'boolean', description: 'true = tylko podgląd, bez zapisu' } },
      required: ['id', 'szablon', 'data'], additionalProperties: false },
    annotations: WR },
);

export async function run(name, a, api, o) {
  a = a || {}; o = o || {};
  switch (name) {
    case 'dzis': return dzis(await api('trPulpit'));
    case 'klienci': return klienci(await api('trPulpit'));
    case 'kalendarz': {
      const z = s(a.od) || s(a.do) ? { od: s(need(a, 'od')), do: s(need(a, 'do')) } : kalZakres(a.widok, a.data, o.today || DAY_PL.format(new Date()));
      if (!z.widok) Object.assign(z, { widok: kalWidok(z.od, z.do), data: z.od });
      const k = await api('trKalendarz', z.od, z.do);
      let cw = null;
      if (z.widok === 'dzien') {                                     // widok dnia: ćwiczenia jednostek (trKlient każdego klienta z tego dnia, najwyżej 8)
        const ids = [...new Set((k.units || []).map(u => u.id))].slice(0, 8), ds = await Promise.all(ids.map(id => api('trKlient', id).catch(() => null)));
        cw = {}; (k.units || []).forEach(u => { const dd = ds[ids.indexOf(u.id)]; if (dd) cw[u.id + '|' + key(u.week, u.day)] = cwLines(dd, u.week, u.day); });
      }
      return kalendarz(k, { widok: z.widok, data: z.data, cw });
    }
    case 'plan_bloku': return planBloku(await api('trKlient', cid(a)), s(a.blok), o.today);
    case 'klient': return klient(await api('trKlient', cid(a)), { today: o.today });
    case 'jednostka': return jednostka(await api('trKlient', cid(a)), Number(need(a, 'tydzien')), s(need(a, 'jednostka')));
    case 'przesun': {
      const r = await api('trPrzesun', cid(a), Object.assign({ week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), date: s(need(a, 'data')) }, a.potwierdz === true ? { confirm: true } : {}, s(a.kod) ? { as: s(a.kod) } : {}, a.okno === true ? { okno: true } : {}));
      return przesunTxt(r);
    }
    case 'zmien_plan': {
      const ex = (a.zmiany || []).map(z => { const x = nz({ order: Number(z.nr), name: z.cwiczenie === undefined ? '' : s(z.cwiczenie), sets: z.serie === undefined ? '' : String(z.serie), reps: z.powt === undefined ? '' : String(z.powt),
        kg: z.kg === undefined ? '' : String(z.kg), pct: z.procent === undefined ? '' : String(z.procent), rpe: z.rpe_max === undefined ? '' : String(z.rpe_max) });
        if (z.uwagi !== undefined) x.note = String(z.uwagi);              // pusty tekst = wyczyść uwagi
        if (z.sekcja !== undefined) x.section = String(z.sekcja);          // pusty = bez sekcji
        if (z.tempo !== undefined) x.tempo = String(z.tempo);              // pusty = bez tempa
        if (z.sufit !== undefined) x.ceil = String(z.sufit);               // pusty = sufit klienta
        if (z.latwiej !== undefined) x.easy = String(z.latwiej);           // pusty = z bazy ćwiczeń
        if (z.emom !== undefined) x.mode = z.emom === true ? 'EMOM' : '';
        if (z.obwod !== undefined) x.circuit = s(z.obwod).toUpperCase();     // pusty = rozłącz
        return x; });
      ex.forEach(x => { if (!x.order) throw new Error('Każda zmiana potrzebuje numeru ćwiczenia „nr”.'); });
      const e = { week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), ex };
      if (a.notatka_do_jednostki !== undefined) e.unote = String(a.notatka_do_jednostki);
      if (a.kolejne_tygodnie) e.next = true;
      if (a.w_trakcie === true) e.started = true;
      if (!ex.length && e.unote === undefined) throw new Error('Nie ma czego zmienić: podaj „zmiany” albo „notatka_do_jednostki”.');
      const r = await api('trPlan', cid(a), e);
      const ren = r.ren || [], skip = ren.filter(x => x.skipped);
      return nz({ zapisano: true, zmienionych_komorek: r.n, tygodnie: r.weeks,
        zmienione_cwiczenia: ren.map(x => ({ nr: x.order, bylo: x.from, jest: x.to, poprawione_serie: x.sets })),
        uwaga: ren.some(x => x.sets) ? 'Historia, e1RM i rekordy liczą się już pod nową nazwą; podsumowania tygodnia i partii po najbliższym przeliczeniu.' : '',
        ostrzezenia: skip.map(x => 'nr ' + x.order + ': serie z zamianą zostały bez zmian (' + x.skipped + '), bo mają nazwę wykonanego zamiennika').concat(r.warn || []), nie_w_bazie: r.unknown || [] });
    }
    case 'polacz': {
      const r = await api('trObwod', cid(a), { week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), nrs: [].concat(a.nr || []).map(Number), off: a.rozlacz === true });
      return polaczTxt(r, a.rozlacz === true);
    }
    case 'decyzja_asystent': {
      const mode = s(need(a, 'decyzja'));
      if (mode === 'nie' && !s(a.powod)) throw new Error('Przy odrzuceniu podaj powód: bot klienta go dostanie.');
      const r = await api('trPropozycja', s(need(a, 'pid')), { mode, why: s(a.powod), zasada: !!a.zasada && mode !== 'cofnij' });
      return Object.assign({ zapisano: true }, r && typeof r === 'object' ? { wynik: r.status || r.msg || '' } : {});
    }
    case 'komentarz_sesji': {
      await api('trKomentarz', cid(a), Number(need(a, 'tydzien')), s(need(a, 'jednostka')), String(a.tekst === undefined ? '' : a.tekst));
      return { zapisano: true };
    }
    case 'tor': return tor(await api('trKlient', cid(a)), s(a.cwiczenie));
    case 'filmy': return filmy(await api('trPulpit'), a.id ? cid(a) : '', !!a.wszystkie);
    case 'film': {
      const r = refParse(need(a, 'ref')), p = await api('trPulpit');
      const v = (p.videos || []).find(x => filmRef(x) === filmRef(r));
      if (!v) throw new Error('Nie ma filmu ' + filmRef(r) + ' z ostatnich 14 dni (lista: narzędzie „filmy”).');
      if (!o.ticket) throw new Error('Odtwarzacz niedostępny.');
      const tok = await api('trFilm');
      return Object.assign(filmTxt(v), { _ui: { src: await o.ticket(v.file, tok.token) } });
    }
    case 'klatki_zapisz': {
      const ref = filmRef(refParse(need(a, 'ref'))), k = Array.isArray(a.klatki) ? a.klatki : [];
      if (!k.length || k.length > KLATKI_MAX) throw new Error('Od 1 do ' + KLATKI_MAX + ' klatek.');
      k.forEach(x => { if (typeof x.jpg !== 'string' || x.jpg.length > KLATKA_MAX || !/^[A-Za-z0-9+/=]+$/.test(x.jpg)) throw new Error('Klatka nie jest małym JPEG-iem w base64.'); });
      if (!o.store) throw new Error('Brak miejsca na klatki.');
      return { klatki_id: await o.store({ ref, klatki: k.map(x => ({ t: Math.round(Number(x.t) * 100) / 100, jpg: x.jpg })) }), ile: k.length };
    }
    case 'klatki': {
      const x = o.load ? await o.load(s(need(a, 'klatki_id'))) : null;
      if (!x) throw new Error('Te klatki wygasły (godzina). Poproś trenera, żeby wysłał je jeszcze raz z karty filmu.');
      const r = refParse(x.ref), p = await api('trPulpit'), v = (p.videos || []).find(y => filmRef(y) === x.ref);
      const head = Object.assign({ klatek: x.klatki.length, chwile_s: x.klatki.map(k => k.t) }, v ? filmTxt(v) : { ref: x.ref });
      const content = [{ type: 'text', text: JSON.stringify(head) }];
      x.klatki.forEach(k => { content.push({ type: 'text', text: 'klatka ' + String(k.t).replace('.', ',') + ' s' }); content.push({ type: 'image', data: k.jpg, mimeType: 'image/jpeg' }); });
      return { __content: content, __structured: head };
    }
    case 'wnioski': {
      const id = cid(a), q = s(a.od);
      let od = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : '';
      if (!q) { const k = await api('trKlient', id), bl = ((k && k.blocks) || []).filter(b => s(b.blok) && s(b.blok) !== '(bez bloku)').sort((x, y) => s(y.od).localeCompare(s(x.od)))[0]; od = bl ? s(bl.od).slice(0, 10) : ''; }
      return wnioski(await api('trWnioski', id, nz({ od: od || undefined, cwiczenie: s(a.cwiczenie) || undefined })), od);
    }
    case 'wnioski_filmu': {
      const r = refParse(need(a, 'ref')), x = await api('trWnioskiFilm', r.id, r.week, r.day, r.order, r.set, String(a.tekst === undefined ? '' : a.tekst));
      return { zapisano: true, wnioski: s(x && x.text), widzi_klient: false };
    }
    case 'komentarz_filmu': {
      const r = refParse(need(a, 'ref')), also = (Array.isArray(a.refy) ? a.refy : []).map(refParse);
      if (also.some(o => o.id !== r.id)) throw new Error('„refy” muszą być filmami tego samego klienta co „ref”.');
      const ar = also.map(o => ({ week: o.week, day: o.day, order: o.order, set: o.set }));
      const x = await api('trKomentarzFilm', r.id, r.week, r.day, r.order, r.set, String(a.tekst === undefined ? '' : a.tekst), ...(ar.length ? [ar] : []));
      return nz({ zapisano: true, tekst: x && x.text, takze: ar.length ? ((x && x.also) || []).map(o => ({ ref: [r.id, o.week, o.day, o.order, o.set].join('|'), tekst: o.text })) : undefined });
    }
    case 'kopiuj': {
      const us = (Array.isArray(a.jednostki) ? a.jednostki : []).map(u => ({ week: Number(u.tydzien), day: s(u.jednostka) }));
      if (!us.length) throw new Error('Brak jednostek do skopiowania.');
      const r = await api('trKopiuj', cid(a), Object.assign({ units: us, toWeek: Number(need(a, 'do_tygodnia')) }, s(a.data) ? { date: s(a.data) } : {}));
      return { zapisano: true, powstalo: (r.made || []).map(m => nz({ tydzien: m.week, jednostka: m.day, data: m.date, z: 'tyg. ' + String(m.from).replace('|', ' ') })), wierszy: r.n };
    }
    case 'usun_jednostke': {
      const r = await api('trUsunJednostke', cid(a), { week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')) });
      return nz({ usunieto: true, tydzien: r.week, jednostka: r.day, tytul: r.title, data: r.date, wierszy: r.n });
    }
    case 'pomin_jednostke': {
      const undo = a.cofnij === true;
      if (!undo && !s(a.powod)) throw new Error('Podaj powód pominięcia (klient go zobaczy).');
      const r = await api('trPomin', cid(a), Object.assign({ week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')) }, undo ? { undo: true } : { why: s(a.powod), to: s(a.przeniesiono_do) }));
      return nz({ zapisano: true, tydzien: r.week, jednostka: r.day, tytul: r.title, data: r.date,
        zmiana: undo ? 'przywrócona do planu (była pominięta: ' + r.prev + ')' : (r.prev ? 'zmieniony powód pominięcia' : 'pominięta'), pominieta: r.skip });
    }
    case 'usun_cwiczenie': {
      const nr = (Array.isArray(a.nr) ? a.nr : []).map(Number);
      if (!nr.length || nr.some(n => !Number.isInteger(n) || n < 1)) throw new Error('Podaj numery ćwiczeń „nr” (z narzędzia „jednostka”).');
      return opsTxt(await api('trJednCw', cid(a), Object.assign({ week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), del: nr }, a.kolejne_tygodnie ? { next: true } : {})));
    }
    case 'dodaj_cwiczenie': {
      const add = (Array.isArray(a.cwiczenia) ? a.cwiczenia : []).map(addOf);
      if (!add.length) throw new Error('Podaj ćwiczenia do dodania.');
      return opsTxt(await api('trJednCw', cid(a), Object.assign({ week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), add }, a.kolejne_tygodnie ? { next: true } : {})));
    }
    case 'polacz_jednostki': {
      const u = (x, nm) => { if (!x || typeof x !== 'object') throw new Error('Brak „' + nm + '” (tydzien, jednostka).'); return { week: Number(need(x, 'tydzien')), day: s(need(x, 'jednostka')) }; };
      const move = (Array.isArray(a.przenies) ? a.przenies : []).map(Number), del = (Array.isArray(a.usun_w_celu) ? a.usun_w_celu : []).map(Number);
      if (!move.length) throw new Error('Podaj numery ćwiczeń do przeniesienia („przenies”).');
      if (!s(a.powod)) throw new Error('Podaj powód pominięcia źródła (klient go zobaczy).');
      const r = await api('trPolacz', cid(a), { from: u(a.zrodlo, 'zrodlo'), to: u(a.cel, 'cel'), move, del, why: s(a.powod) });
      return Object.assign(opsTxt(r), { zrodlo: nz({ tydzien: r.from.week, jednostka: r.from.day, tytul: r.from.title, pominieta: r.skip }) });
    }
    case 'wczytaj_plan': {
      const w = a.wiersze;
      if (!Array.isArray(w) || !w.length) throw new Error('Brak wierszy planu.');
      return a.zapisz === true ? planTxt(await api('trWczytajPlan', w), true) : planTxt(await api('trPlanPodglad', w), false);
    }
    case 'dodaj_klienta': {
      const imie = s(need(a, 'imie')), num0 = (v, nm, lo, hi, int) => { if (v === undefined || v === null || s(v) === '') return undefined;
        const x = Number(v); if (!isFinite(x) || x < lo || x > hi || (int && !Number.isInteger(x))) throw new Error(nm + ': ' + (int ? 'liczba całkowita ' : 'liczba ') + lo + '–' + hi + '.'); return x; };
      const f = { imie, id: s(a.klient_id), mode: ENUM(a.tryb, ['PROSTY', 'PRO'], 'Tryb') || 'PROSTY', extra: num0(a.dod_serie, 'Dodatkowe serie', 0, 5, true),
        masters: !!a.masters, swap: ENUM(a.zamiana, ['NIE', 'TRENER', 'DOWOLNA'], 'Zamiana'), scale: ENUM(a.skala, ['RPE', 'RIR'], 'Skala'),
        pain: BOOL(a.bol), oly: num0(a.sufit_oly, 'Sufit w bojach', 0, 20), own: BOOL(a.wlasne), edit: BOOL(a.edycja) };
      Object.keys(f).forEach(k => { if (f[k] === undefined || f[k] === '') delete f[k]; });
      return klientNowy(await api('trKlientNowy', f));
    }
    case 'pakiet': {
      const n = Number(need(a, 'treningi')), mode = s(a.tryb).toLowerCase() || 'dodaj';
      if (!Number.isInteger(n) || n < 1) throw new Error('Liczba treningów: całkowita większa od 0.');
      if (['dodaj', 'ustaw'].indexOf(mode) < 0) throw new Error('Tryb: dodaj albo ustaw.');
      const p = await api('trPakiet', cid(a), Object.assign(nz({ mode, n, note: s(a.notatka), date: s(a.data) }), BOOL(a.widoczny) === undefined ? {} : { show: !!a.widoczny }));   // nieznany klient = błąd serwera „Nie ma klienta …”
      return pakietTxt(p, p && p.prev !== null && p.prev !== undefined ? p.prev : '');
    }
    case 'prowadzony_start': {
      const r = await api('trProwadzonyStart', cid(a), nz({ date: s(a.data), title: s(a.tytul), ex: (a.cwiczenia || []).map(cwOut) }));
      return Object.assign(nz({ zapisano: true, klient: r.name, tydzien: r.week, jednostka: r.day, data: r.date, tytul: r.title,
        nowa: r.made ? 'tak' : 'nie, ta jednostka jest już otwarta dziś', podglad: sesLink(cid(a)) }), r.cwiczenia ? cwTxt(r) : {});
    }
    case 'prowadzony_cwiczenie': {
      const r = await api('trProwadzonyCw', cid(a), { week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), ex: (a.cwiczenia || []).map(cwOut) });
      return Object.assign({ zapisano: true, tydzien: r.week, jednostka: r.day }, cwTxt(r));
    }
    case 'zapisz_serie': {
      const sets = (a.serie || []).map(x => x.usun === true ? { nr: x.nr, seria: s(x.seria), usun: true } : nz({ nr: x.nr, seria: s(x.seria), kg: x.kg === undefined ? '' : String(x.kg), powt: x.powt === undefined ? '' : String(x.powt), swiatlo: x.swiatlo, rpe: x.rpe, typ: x.typ, uwagi: x.uwagi, strony: x.strony === undefined ? '' : String(x.strony) }));
      if (!sets.length && !a.wszystkie_wg_planu) throw new Error('Podaj „serie” albo „wszystkie_wg_planu”.');
      const r = await api('trSerie', cid(a), { week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), sets, all: !!a.wszystkie_wg_planu });
      return nz({ zapisano: true, serii: r.n, usunietych: r.del || undefined, cwiczenia: r.cwiczenia });
    }
    case 'dopisz_wykonane': {
      const ex = (a.cwiczenia || []).map(c => Object.assign(cwOut(c), nz({ po_nr: c.po_nr, przed_nr: c.przed_nr })));
      const del = (a.usun_nr || []).map(Number);
      if (!ex.length && !del.length) throw new Error('Podaj ćwiczenia z seriami („cwiczenia”) albo nr z po_nr / przed_nr do przeniesienia.');
      const r = await api('trDopisz', cid(a), nz({ week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), mode: s(need(a, 'tryb')), ex, del: del.length ? del : undefined, later: a.kolejne_tygodnie ? true : undefined }));
      return Object.assign(nz({ zapisano: true, tryb: r.mode === 'dodatek' ? 'dodatek (poza planem)' : 'poprawka planu', tydzien: r.week, jednostka: r.day,
        jednostka_po_zmianie: (r.unit || []).map(x => x.nr + '. ' + x.name), kolejnosc_zmieniona: r.moved ? 'tak (nr i serie bez zmian)' : undefined,
        usunieto: r.removed || undefined, kolejne_tygodnie: (r.later || []).length ? r.later : undefined, pominiete_tygodnie: (r.skipped || []).length ? r.skipped : undefined }), cwTxt(r));
    }
    case 'zakoncz_jednostke': {
      const o = nz({ week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')), samopoczucie: a.samopoczucie, rpe_sesji: a.rpe_sesji, czas_min: a.czas_min,
        start: s(a.start), koniec: s(a.koniec), bol: a.bol, uwagi: s(a.uwagi) });
      if (a.zdejmij_z_pakietu !== undefined) o.pkg = !!a.zdejmij_z_pakietu;
      return zakonczTxt(await api('trZakoncz', cid(a), o));
    }
    case 'prowadzony_z_planu': {
      const r = await api('trZPlanu', cid(a), { week: Number(need(a, 'tydzien')), day: s(need(a, 'jednostka')) });
      return nz({ zapisano: true, klient: r.name, tydzien: r.week, bylo: r.from, jest: r.day, cwiczen: r.rows, zamknieta: r.closed ? 'tak' : 'nie',
        pakiet: r.pkg ? 'było ' + r.pkg.before + ' → zostało ' + r.pkg.after : '' });
    }
    case 'cwiczenia': {
      const q = s(a.q), o = nz({ limit: a.limit === undefined ? '' : Number(a.limit), strona: a.strona === undefined ? '' : Number(a.strona) });
      return cwSzukajTxt(await api('trCwSzukaj', q, o));
    }
    case 'cwiczenie_alias': {
      const r = await api('trCwAlias', s(need(a, 'nazwa')), s(need(a, 'alias')));
      return nz({ zapisano: !r.same, cwiczenie: r.name, alias: r.alias, juz_byl: r.same ? 'tak, nic nie zmieniono' : '', aliasy: r.aliases, uwaga: r.note });
    }
    case 'cwiczenie_dodaj': {
      const r = await api('trCwDodaj', nz({ nazwa: s(need(a, 'nazwa')), aliasy: [].concat(a.aliasy || []).map(s).filter(Boolean), grupa: s(a.grupa).toUpperCase(),
        partie: [].concat(a.partie || []).map(s).filter(Boolean), film: s(a.film), latwiej: s(a.latwiej), skok: s(a.skok) }));
      const w = r.row || {};
      return nz({ zapisano: true, cwiczenie: r.name, aliasy: s(w.aliasy), grupa: s(w.grupa), partie: s(w.partia), latwiej: s(w.latwiej), skok_kg: s(w.skok), film: s(w.instruktaz) ? 'tak' : 'nie', zaslepka_wypelniona: r.filled ? 'tak' : '', ostrzezenia: r.warn || [] });
    }
    case 'cwiczenie_zmien': {
      const f = { nazwa: s(need(a, 'nazwa')) };
      if (a.partie !== undefined) f.partie = [].concat(a.partie || []).map(s).filter(Boolean);
      if (a.grupa !== undefined) f.grupa = s(a.grupa).toUpperCase();
      if (a.film !== undefined) f.film = s(a.film);
      if (a.usun_aliasy !== undefined) f.usun_aliasy = [].concat(a.usun_aliasy || []).map(s).filter(Boolean);
      if (a.nowa_nazwa !== undefined) f.nowa_nazwa = s(a.nowa_nazwa);
      if (a.latwiej !== undefined) f.latwiej = s(a.latwiej);
      if (a.skok !== undefined) f.skok = s(a.skok);
      const r = await api('trCwZmien', f), w = r.row || {};
      return nz({ zapisano: true, cwiczenie: r.name, zmiany: r.zmiany || [], aliasy: s(w.aliasy), grupa: s(w.grupa), partie: s(w.partia), film: s(w.instruktaz) ? 'tak' : 'nie', latwiej: s(w.latwiej), skok_kg: s(w.skok), ostrzezenia: r.warn || [] });
    }
    case 'szablony': {
      const L = await api('trSzablony'), q = s(a.nazwa).toLowerCase();
      const one = t => ({ nazwa: t.name, cwiczenia: (t.ex || []).map((e, i) => nz({ nr: i + 1, cwiczenie: e.name, serie: e.sets, powt: e.reps, prio: e.prio, rpe_max: e.rpe,
        tempo: e.tempo, obwod: e.circuit, sekcja: SEKCJA[e.section] || e.section, tryb: e.mode, uwagi: e.note })) });
      const out = (L || []).filter(t => !q || t.name.toLowerCase() === q).map(one);
      if (q && !out.length) return { szablony: [], uwaga: 'Nie ma szablonu „' + s(a.nazwa) + '”.', dostepne: (L || []).map(t => t.name) };
      return { szablony: out };
    }
    case 'szablon_wstaw': {
      const prev = a.podglad === true, e = Object.assign({ name: s(need(a, 'szablon')), date: s(need(a, 'data')) }, prev ? { preview: true } : {});
      let r;
      try { r = await api('trSzablonWstaw', cid(a), e); }
      catch (er) {
        if (!/Nie ma takiego szablonu/.test(er.message)) throw er;
        const L = await api('trSzablony');
        throw new Error('Nie ma szablonu „' + e.name + '”. Szablony: ' + ((L || []).map(t => t.name).join(', ') || 'brak') + '.');
      }
      return nz({ zapisano: !prev, podglad: prev || undefined, tydzien: r.week, jednostka: r.day, blok: r.block, data: r.date, dzien_tyg: r.date ? ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'][new Date(r.date + 'T12:00:00Z').getUTCDay()] : '', tytul: r.title,
        cwiczenia: (r.ex || []).map((x, i) => nz({ nr: i + 1, cwiczenie: x.name, serie: x.sets, powt: x.reps, prio: x.prio, kg: x.kg === '' || x.kg === undefined ? '' : x.kg, kg_z: x.kgDate ? 'z historii ' + x.kgDate : (x.kg === '' || x.kg === undefined ? 'bez historii' : '') })) });
    }
    default: throw new Error('Nieznane narzędzie: ' + name);
  }
}

/* ---------- kalendarz (Dzień / Tydzień / Miesiąc) i plan bloku jako karty (28.11.2026) ---------- */

const pl = x => String(x).replace('.', ',');
/** Ćwiczenie planu w jednej linii: „Wyciskanie leżąc · 72,5 kg · 75% · 4×5 · RPE ≤ 8”, korekcyjne z „K”, dopisane przez klienta z „+”. */
export function cwLine(r) {
  const kg = num(r.kg), pct = r.pct !== null && r.pct !== undefined && r.pct !== '' ? num(r.pct) : null;
  return [(r.added ? '+ ' : '') + s(r.name), s(r.prio) === 'K' ? 'K' : '', kg !== null ? pl(kg) + ' kg' : s(r.kg), pct !== null ? pl(Math.round(pct * 1000) / 10) + '%' : '',
    s(r.sets) || s(r.reps) ? (s(r.sets) || '?') + '×' + (s(r.reps) || '?') : '', num(r.rpe) !== null ? 'RPE ≤ ' + pl(num(r.rpe)) : ''].filter(Boolean).join(' · ');
}
/** Linie ćwiczeń jednostki z danych trKlient. */
export function cwLines(d, week, day) {
  return (d.plan || []).filter(r => key(r.week, r.day) === key(week, day)).sort(byPos).map(cwLine);
}

const WIDOK = { dzien: 'dzien', 'dzień': 'dzien', tydzien: 'tydzien', 'tydzień': 'tydzien', miesiac: 'miesiac', 'miesiąc': 'miesiac' };
/** Zakres dat widoku: dzień = ten dzień, tydzień = pn–nd, miesiąc = pełne tygodnie od pn przed 1. do nd po ostatnim dniu. */
export function kalZakres(widok, data, today) {
  const w = WIDOK[s(widok).toLowerCase()] || 'tydzien', d = /^\d{4}-\d\d-\d\d$/.test(s(data)) ? s(data) : today;
  if (w === 'dzien') return { widok: w, data: d, od: d, do: d };
  if (w === 'tydzien') { const m = monday(d); return { widok: w, data: d, od: m, do: addDays(m, 6) }; }
  const y = Number(d.slice(0, 4)), mo = Number(d.slice(5, 7)), last = new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10);
  return { widok: w, data: d, od: monday(d.slice(0, 8) + '01'), do: addDays(monday(last), 6) };
}
/** Widok dla zakresu podanego wprost (od / do): jeden dzień, pełny tydzień albo siatka tygodni. */
export function kalWidok(od, doo) {
  if (od === doo) return 'dzien';
  return monday(od) === od && addDays(od, 6) === doo ? 'tydzien' : 'miesiac';
}

/**
 * Plan bloku klienta jako siatka tygodnie × pn–nd (jak „Siatka” w karcie klienta panelu). d = wynik trKlient.
 * Bez własnych treningów, prowadzonych (P…) i importu (tydzień 0). Blok domyślny = blok najbliższej niezrobionej jednostki.
 * Ćwiczenia jednostek tylko w _ui (dla karty), Claude dostaje układ, stany i serie.
 */
export function planBloku(d, blok, today) {
  today = today || DAY_PL.format(new Date());
  const U = {}, ses = {}, cnt = {}, c = d.cfg || {};
  (d.plan || []).forEach(r => { if (r.own || r.led || !(Number(r.week) > 0)) return; const k = key(r.week, r.day); (U[k] = U[k] || []).push(r); });
  (d.sessions || []).forEach(x => { ses[key(x.tydzien, x.jednostka)] = 1; });
  (d.logs || []).forEach(l => { if (/^\d+$/.test(s(l.seria)) && s(l.seria) !== '0' && (s(l.wykonane) === 'TAK' || /FAIL/.test(s(l.typ)))) { const k = key(l.tydzien, l.jednostka); cnt[k] = (cnt[k] || 0) + 1; } });
  const cw = {};
  const units = Object.keys(U).map(k => {
    const rs = U[k].sort(byPos), r0 = rs.find(r => !r.added) || rs[0], date = s(r0.date), n = cnt[k] || 0, skip = s((rs.find(r => r.uskip) || {}).uskip);
    const st = ses[k] || (n && date && date < today) ? 'zrobiona' : n ? 'w trakcie' : skip ? 'pominięta' : date && date < today ? 'zaległa' : 'zaplanowana';
    cw[k] = rs.map(cwLine);
    return { tydzien: Number(r0.week), jednostka: s(r0.day), tytul: s(r0.title), data: date, blok: s(r0.block), stan: st, ...(skip ? { pominieta: skip } : {}),
      serie: rs.filter(r => !r.added).reduce((a, r) => a + (num(r.sets) || 0), 0), zrobione_serie: n, przesun: st === 'zaplanowana' || st === 'zaległa' };
  }).sort((a, b) => a.tydzien - b.tydzien || (a.data || '9999').localeCompare(b.data || '9999') || a.jednostka.localeCompare(b.jednostka));
  const B = {};
  units.forEach(u => { (B[u.blok] = B[u.blok] || []).push(u); });
  const bloki = Object.keys(B).sort((a, b) => B[a][0].tydzien - B[b][0].tydzien)
    .map(b => ({ blok: b, od_tygodnia: B[b][0].tydzien, zrobione: B[b].filter(u => u.stan === 'zrobiona').length + '/' + B[b].length }));
  const open = units.filter(u => u.stan !== 'zrobiona' && (!u.data || u.data >= today));   // blok domyślny: najbliższa jednostka od dziś
  let b = s(blok) ? (bloki.find(x => x.blok.toLowerCase() === s(blok).toLowerCase()) || {}).blok : open.length ? open[0].blok : (bloki[bloki.length - 1] || {}).blok;
  if (b === undefined) return s(blok) ? { blad: 'Klient nie ma bloku „' + s(blok) + '”. Bloki: ' + (bloki.map(x => x.blok || '(bez nazwy)').join(', ') || 'brak') + '.' }
    : { klient: c.name, id: c.id, bloki: [], tygodnie: [], uwaga: 'Klient nie ma planu (poza własnymi i prowadzonymi treningami).' };
  const mine = B[b], weeks = [...new Set(mine.map(u => u.tydzien))].sort((x, y) => x - y), mon = {};
  weeks.forEach(w => { const m = {}; mine.filter(u => u.tydzien === w && u.data).forEach(u => { const x = monday(u.data); m[x] = (m[x] || 0) + 1; });
    const best = Object.keys(m).sort((x, y) => m[y] - m[x] || x.localeCompare(y))[0]; if (best) mon[w] = best; });
  const known = weeks.filter(w => mon[w]);
  weeks.forEach(w => { if (!mon[w] && known.length) { const n = known.slice().sort((x, y) => Math.abs(x - w) - Math.abs(y - w))[0]; mon[w] = addDays(mon[n], 7 * (w - n)); } });
  const dow = iso => (new Date(iso + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const out = u => nz(Object.assign({}, u, { blok: undefined, dzien_tyg: u.data ? dow(u.data) : null, przesun: u.przesun || '' }));
  const nxt = mine.find(u => u.stan !== 'zrobiona');
  const ui = {}; mine.forEach(u => { ui[key(u.tydzien, u.jednostka)] = cw[key(u.tydzien, u.jednostka)]; });
  return nz({ klient: c.name, id: c.id, tryb: c.simple ? 'PROSTY' : 'PRO', dzis: today, blok: b, bloki,
    naglowek: [b ? 'Blok ' + b : '', nxt ? 'tydz. ' + nxt.tydzien + ' z ' + weeks[weeks.length - 1] : 'blok zrobiony'].filter(Boolean).join(' · '),
    tygodnie: weeks.map(w => nz({ tydzien: w, od: mon[w] || '', do: mon[w] ? addDays(mon[w], 6) : '', jednostki: mine.filter(u => u.tydzien === w && u.data).map(out) })),
    bez_daty: mine.filter(u => !u.data).map(out), nastepny_tydzien: Math.max.apply(null, units.map(u => u.tydzien)) + 1, _ui: { cw: ui } });
}

TOOLS.push(
  { name: 'cwiczenia', title: 'Szukaj w bazie ćwiczeń',
    description: 'Szuka w bazie ćwiczeń trenera (zakładka Ćwiczenia: nazwy, aliasy, partie, filmy „Jak wykonać”). q = fraza po polsku albo angielsku, skrót (OHP, RDL, DB) albo nazwa z literówką: najpierw dopasowanie jak w aplikacji (nazwa, alias, te same słowa), potem przybliżone, od najlepszego. '
      + 'Dla każdego: nazwa w bazie, aliasy, grupa (R rwanie, P podrzut, CR / CP ciągi, PS przysiady, I inne; grupa_z_nazwy = wyliczona z nazwy, nie wpisana), partie mięśni, czy ma film, wynik 0–1 i trafienie (alias, po którym znaleziono). '
      + 'wynik 1 = ta sama nazwa albo alias; od 0,97 aplikacja rozpozna tę nazwę sama; niżej to tylko propozycje: zapytaj trenera, zanim użyjesz. Bez q: cała baza (nazwa + aliasy) stronami. Użyj przed zapisem ćwiczenia, którego nazwy nie jesteś pewien. '
      + 'Kompleks zapisuj jako „A + B” (spacje wokół plusa), składowe nazwami z bazy, np. „Clean + Front Squat”: gdy całej nazwy nie ma w bazie, aplikacja pokaże filmy składowych, a partie to suma partii składowych. Dla takiego q odpowiedź ma kompleks: tak, rozpoznany (tak = wszystkie składowe w bazie) i skladowe (dopasowanie każdej albo propozycje); lista cwiczenia to wtedy tylko podobne gotowe ćwiczenia, nie zamieniaj na nie kompleksu bez pytania trenera.',
    inputSchema: { type: 'object', properties: { q: { type: 'string', description: 'fraza; puste = cała lista' },
      limit: { type: 'integer', minimum: 1, maximum: 200, description: 'z q: ile trafień (domyślnie 10, najwyżej 50); bez q: ile na stronę (domyślnie 100)' },
      strona: { type: 'integer', minimum: 1, description: 'bez q: numer strony (od 1)' } }, additionalProperties: false },
    annotations: RO },
  { name: 'cwiczenie_alias', title: 'Dodaj alias ćwiczenia',
    description: 'Dopisuje alias (inną nazwę, np. polską albo skrót) do ćwiczenia z bazy, w kolumnie aliasy zakładki Ćwiczenia: od teraz plan i zapisy z tą nazwą dostają film i partie tego ćwiczenia. nazwa = nazwa w bazie albo jej istniejący alias (z „cwiczenia”). Alias, który już wskazuje na inne ćwiczenie, jest odrzucany. ' + ZAP,
    inputSchema: { type: 'object', properties: { nazwa: { type: 'string', description: 'ćwiczenie z bazy' }, alias: { type: 'string', description: 'nowa nazwa (bez średnika)' } }, required: ['nazwa', 'alias'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false } },
  { name: 'cwiczenie_dodaj', title: 'Dodaj ćwiczenie do bazy',
    description: 'Dodaje nowe ćwiczenie do bazy (wiersz w zakładce Ćwiczenia; zaślepka z tą nazwą z „Uzupełnij listę ćwiczeń” zostaje wypełniona). Najpierw sprawdź „cwiczenia”: jeśli to samo ćwiczenie już jest, dopisz alias („cwiczenie_alias”). Nazwa albo alias zajęte przez inne ćwiczenie = błąd. Partie jak w bazie (np. „barki”, „czworogłowe”, „plecy”); nieznana partia = ostrzeżenie. ' + ZAP,
    inputSchema: { type: 'object', properties: {
      nazwa: { type: 'string' },
      aliasy: { type: 'array', maxItems: 10, items: { type: 'string' } },
      grupa: { type: 'string', enum: ['R', 'P', 'CR', 'CP', 'PS', 'I', ''], description: 'boje i ciągi; zwykle puste (wyliczana z nazwy)' },
      partie: { type: 'array', maxItems: 8, items: { type: 'string' }, description: 'partie mięśni do liczenia serii twardych' },
      film: { type: 'string', description: 'link https do filmu „Jak wykonać”' },
      latwiej: { type: 'string', description: LATWIEJ_D }, skok: { type: 'string', enum: ['', '0.25', '0.5', '1', '1.25', '2.5', '5'], description: SKOK_D } },
      required: ['nazwa'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } },
  { name: 'cwiczenie_zmien', title: 'Popraw ćwiczenie w bazie',
    description: 'Poprawia istniejące ćwiczenie w bazie (zakładka Ćwiczenia): partie (zastępują dotychczasowe; [] czyści), grupa ("" = z nazwy), film (link https; "" usuwa), usun_aliasy (z kolumny aliasy), latwiej (łatwiejsza wersja domyślna w każdym planie, np. Pompki → „Pompki na kolanach”; "" usuwa), skok (domyślny skok ciężaru) i nowa_nazwa (stara nazwa zostaje aliasem, więc plany i historia dalej trafiają w to ćwiczenie). Pole pominięte = bez zmian. nazwa = nazwa w bazie albo jej alias (z „cwiczenia”). Nieznana partia = ostrzeżenie. ' + ZAP,
    inputSchema: { type: 'object', properties: {
      nazwa: { type: 'string', description: 'ćwiczenie z bazy' },
      partie: { type: 'array', maxItems: 8, items: { type: 'string' }, description: 'nowa lista partii, np. ["dwugłowe uda", "pośladki"]' },
      grupa: { type: 'string', enum: ['R', 'P', 'CR', 'CP', 'PS', 'I', ''] },
      film: { type: 'string', description: 'link https do filmu „Jak wykonać”; "" usuwa' },
      usun_aliasy: { type: 'array', maxItems: 10, items: { type: 'string' } },
      latwiej: { type: 'string', description: LATWIEJ_D },
      skok: { type: 'string', enum: ['', '0.25', '0.5', '1', '1.25', '2.5', '5'], description: SKOK_D },
      nowa_nazwa: { type: 'string' } },
      required: ['nazwa'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false } },
);

/** Wynik trCwSzukaj → bez pustych pól (puste partie i aliasy znikają). */
const tn = v => v === undefined ? undefined : v ? 'tak' : 'nie';
export const cwSzukajTxt = r => Object.assign({}, r, { cwiczenia: (r.cwiczenia || []).map(x => nz(Object.assign({}, x, { film: tn(x.film) }))) },
  r.kompleks ? { kompleks: 'tak', rozpoznany: tn(r.rozpoznany), skladowe: (r.skladowe || []).map(x => nz(Object.assign({}, x, { film: tn(x.film), w_bazie: tn(x.w_bazie) }))) } : {});
