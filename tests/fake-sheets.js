// Atrapa Arkuszy Google dla testów serwera (tests/code.test.js, tests/arkusz.test.js) i podłączenie usług Google
// do piaskownicy z load-code.js. Dane wyłącznie syntetyczne.
// Atrapa Arkuszy: komórka przyjmuje wpis jak prawdziwy arkusz przy zapisie ze skryptu: „=…” (oraz „+…” / „-…”, które nie są liczbą)
// staje się formułą {f}, „'…” zwykłym tekstem bez apostrofu, reszta zostaje bez zmian. Tam, gdzie zachowania Arkuszy nie znamy,
// atrapa przyjmuje najgorszy przypadek: tablicę albo obiekt zamienia na tekst (jak String()), pomija z przodu wszystko, co nie jest
// widocznym znakiem ASCII ani literą (odstępy, znaki niewidoczne i sterujące, symbole spoza ASCII), a odmiany znaków
// (np. „＝” pełnej szerokości, minus typograficzny) traktuje jak zwykłe = + -.
function fakeSheets(tabs) {
  const sign = c => { const n = c.normalize('NFKC').replace(/^\u2212/, '-').charAt(0); return n === '=' || n === '+' || n === '-' ? n : ''; };
  const solid = (c, k) => (k > 32 && k < 127) || (k > 127 && c.toLowerCase() !== c.toUpperCase());
  const enter = v => {
    if (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean' || Object.prototype.toString.call(v) === '[object Date]') return v;
    if (typeof v !== 'string') { try { v = String(v); } catch (e) { v = '[object Object]'; } }
    if (v.charAt(0) === "'") return v.slice(1);
    let i = 0;
    while (i < v.length && !solid(v.charAt(i), v.charCodeAt(i)) && !sign(v.charAt(i))) i++;
    const g = i < v.length ? sign(v.charAt(i)) : '';
    if (!g) return v;                                                              // pierwszy jest zwykły znak: zwykły wpis
    return g === '=' || !/^[+-]\s*(?:(?:\d+(?:[.,]\d*)?|[.,]\d+)\s*%?)?\s*$/.test(g + v.slice(i + 1)) ? { f: v } : v;
  };
  const isF = c => !!c && typeof c === 'object' && !(c instanceof Date) && 'f' in c;
  const val = c => isF(c) ? '#WYNIK FORMUŁY' : (c === undefined ? '' : c);
  const sheets = {};
  const mk = (name, rows) => {
    const g = rows.map(r => r.slice());
    const width = () => g.reduce((m, r) => Math.max(m, r.length), 0);
    const cell = (r, c) => (g[r - 1] || [])[c - 1];
    const grid = (r, c, nr, nc, fn) => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => fn(cell(r + i, c + j))));
    const put = (r, c, x) => { while (g.length < r) g.push([]); g[r - 1][c - 1] = enter(x); };
    const range = (r, c, nr, nc) => ({
      getValues: () => grid(r, c, nr, nc, val), getFormulas: () => grid(r, c, nr, nc, x => isF(x) ? x.f : ''), getValue: () => val(cell(r, c)), getRow: () => r,
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => put(r + i, c + j, x))); return this; },
      setValue(x) { put(r, c, x); return this; },
      setNumberFormat() { return this; }, setFontWeight() { return this; }, clearContent() { return this; },
      createTextFinder: t => ({ matchEntireCell() { return this; }, findNext() { for (let i = 0; i < nr; i++) if (String(val(cell(r + i, c))) === String(t)) return { getRow: () => r + i }; return null; } })
    });
    return sheets[name] = { grid: g, getLastRow: () => g.length, getLastColumn: width, getMaxRows: () => 1000,
      getDataRange: () => range(1, 1, Math.max(g.length, 1), Math.max(width(), 1)),
      getRange: (r, c, nr, nc) => typeof r === 'string' ? { setNumberFormat() { return this; } } : range(r, c, nr || 1, nc || 1),
      appendRow(row) { g.push(row.map(enter)); return this; }, deleteRow(r) { g.splice(r - 1, 1); }, deleteRows(r, n) { g.splice(r - 1, n); },
      setFrozenRows() {}, clear() { g.length = 0; }, clearContents() { g.length = 0; }, activate() {} };
  };
  Object.keys(tabs).forEach(n => mk(n, tabs[n]));
  return { sheets, ss: { getSheetByName: n => sheets[n] || null, insertSheet: n => mk(n, []), getSheets: () => Object.values(sheets) },
    formulas: () => Object.keys(sheets).flatMap(n => sheets[n].grid.flatMap((r, i) => r.map((c, j) => isF(c) ? n + ' w' + (i + 1) + ' k' + (j + 1) + ': ' + c.f : '').filter(Boolean))) };
}

/** Podłącza atrapę arkusza i usługi Google (blokada, data, pamięć podręczna, właściwości) do piaskownicy S. */
function wire(S, F, props) {
  const cache = {}, P = Object.assign({}, props);
  const pad = n => String(n).padStart(2, '0');
  S.SpreadsheetApp = { getActive: () => F.ss };
  S.LockService = { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) };
  // data lokalna (jak strefa skryptu), nie toISOString (UTC): po północy w Polsce dałoby wczoraj
  S.Utilities = { formatDate: d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) };
  S.Session = { getScriptTimeZone: () => 'Europe/Warsaw' };
  S.CacheService = { getScriptCache: () => ({ get: k => cache[k] === undefined ? null : cache[k], getAll: ks => Object.fromEntries(ks.filter(k => k in cache).map(k => [k, cache[k]])),
    put(k, v) { cache[k] = String(v); }, putAll(o) { Object.assign(cache, o); }, remove(k) { delete cache[k]; } }) };
  S.PropertiesService = { getScriptProperties: () => ({ getProperty: k => P[k] === undefined ? null : P[k], setProperty(k, v) { P[k] = String(v); } }) };
  return S;
}

module.exports = { fakeSheets, wire };
