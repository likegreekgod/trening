// Zrzuty do strony „Pierwsze kroki” (web/pierwsze-kroki.html, PR 7 przeglądu, 1.12): aplikacja klienta w trybie PROSTYM
// na danych przykładowych, telefon 390 px w ostrości 2×. Uruchom po zmianie wyglądu karty ćwiczenia, świateł, podsumowania
// albo ekranu powitalnego:  node tools/pk-zrzuty.js   (zapisuje web/pk/*.png; API podmienione atrapą jak w testach UI).
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');

const WEB = path.join(__dirname, '..', 'web'), OUT = path.join(WEB, 'pk');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const today = new Date().toISOString().slice(0, 10);
const ex = (order, name, prio, sets, reps, kg) => ({ week: 1, day: 'T1', title: 'Trening A', date: today, order, name, prio, sets, reps, pct: null, kg, rpe: 8, note: '', extra: 1, drop: 0 });
const DATA = {   // dane przykładowe: bez prawdziwych klientów
  cfg: { name: 'Ola', pain: false, simple: true, extra: 1 },
  plan: [ex(1, 'Przysiad ze sztangą', 'A', 3, '6', 50), ex(2, 'Wiosłowanie hantlem', 'B', 3, '10', 16)],
  logs: [], sessions: []
};

(async () => {
  const server = http.createServer((req, res) => {
    const p = path.join(WEB, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'text/plain' }); res.end(b); });
  }).listen(0);
  const base = 'http://localhost:' + server.address().port + '/';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce', colorScheme: 'light',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
  await ctx.route('**/macros/**', r => {
    const b = JSON.parse(r.request().postData() || '{}');
    r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true, result: b.fn === 'getData' ? DATA : { ok: true } }) });
  });
  await ctx.addInitScript(() => { try {   // bez animacji otwarcia, podpowiedzi, „Co nowego” i ekranu „Dziś”; ekran powitalny zostaje
    localStorage.setItem('intro', '4102444800000'); localStorage.setItem('dz_off', '1');
    localStorage.setItem('tip_kabc', '["seria","wiecej","kamera","dzien","pomoc","stoper","latwiej","skupienie","odpowiedz"]'); localStorage.setItem('nw_kabc', '["*"]');
  } catch (e) {} });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const shot = async (name, top, bottom, pad = 12) => {
    const a = await top.boundingBox(), b = await bottom.boundingBox();
    const y = Math.max(0, a.y - pad), h = b.y + b.height + pad - y;
    await p.screenshot({ path: path.join(OUT, name + '.png'), clip: { x: 0, y, width: 390, height: Math.min(h, 844 - y) } });
    console.log('web/pk/' + name + '.png', 780 + '×' + Math.round(Math.min(h, 844 - y) * 2));
  };

  // 1. ekran powitalny, krok „Dodaj na ekran główny” (iPhone)
  await p.goto(base + '?k=kabc'); await p.waitForSelector('#wel .wl-in');
  await p.click('#wel [data-wl="1"]'); await p.waitForSelector('#wel .wl-list');
  await shot('dodaj', await p.$('#wel .wl-dots'), await p.$('#wel .wl-box'));
  await p.click('#wl-skip'); await p.waitForSelector('#wel', { state: 'hidden' });

  // 2. karta ćwiczenia: pierwsza seria zrobiona i oceniona, reszta z planem w polach
  const r1 = '.set[data-o="1"][data-s="1"]', r2 = '.set[data-o="1"][data-s="2"]';
  await p.click(r1 + ' .ok'); await p.click(r1 + ' .ef'); await p.click('.efp [data-q="S"]'); await p.waitForTimeout(150);
  await p.addStyleTag({ content: '#rest{display:none!important}' });   // pasek przerwy na dole ekranu zasłaniałby trzecią serię
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(150);   // od góry strony: nagłówek karty nie jest przypięty pod paskiem
  await shot('seria', await p.$('.card:has(' + r1 + ')'), await p.$('.set[data-o="1"][data-s="3"]'));

  // 3. światła: okienko oceny pod drugą serią
  await p.click(r2 + ' .ef'); await p.waitForSelector(r2 + ' + .efp');
  await p.$eval(r2, el => { el.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(150);
  await shot('swiatla', await p.$(r2), await p.$(r2 + ' + .efp'));
  await p.click(r2 + ' .ef'); await p.waitForTimeout(150);

  // 4. podsumowanie treningu: ocena całości i samopoczucie
  await p.$eval('.card.sess', el => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }); await p.waitForTimeout(150);
  await p.click('#srpe [data-v="7"]'); await p.click('.card.sess .scale:not(#srpe) [data-v="4"]'); await p.waitForTimeout(150);
  const caps = await p.$$('.card.sess .cap');
  await shot('koniec', await p.$('.card.sess'), caps[1]);

  if (errs.length) { console.error('Błędy strony:', errs); process.exitCode = 1; }
  await browser.close(); server.close();
})();
