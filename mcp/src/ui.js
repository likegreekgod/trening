/**
 * Karty w Claude (MCP Apps, D2, 27.11.2026): HTML wyświetlany przez claude.ai w ramce obok wyniku narzędzia.
 * Karta „Dziś” = ekran Dziś panelu w skrócie: kto trenuje, decyzje o propozycjach asystentów AI (Zatwierdź / Odrzuć / Przeczytane / Cofnij)
 * i to, co wymaga uwagi. Bez bibliotek i bez sieci: dane przychodzą z wyniku narzędzia „dzis” (postMessage, protokół ui/* 2026-01-26),
 * a przyciski wołają narzędzie „decyzja_asystent” przez gospodarza (tools/call), więc idą tą samą drogą co zapis z czatu.
 */

export const UI_MIME = 'text/html;profile=mcp-app';
export const UI_DZIS = 'ui://sila-z-ruchu/dzis.html';
export const UI_KLIENT = 'ui://sila-z-ruchu/klient.html';
export const UI_FILM = 'ui://sila-z-ruchu/film.html';
export const UI_TOR = 'ui://sila-z-ruchu/tor.html';
export const UI_KAL = 'ui://sila-z-ruchu/kalendarz.html';
export const UI_PLAN = 'ui://sila-z-ruchu/plan-bloku.html';
export const PANEL = 'https://likegreekgod.github.io/trening/trener.html';   // panel trenera (GitHub Pages), linki z kart przez ui/open-link

// Kolory marki (--ac, --ok, --warn, --bad, KC) = tokeny aplikacji z web/tokens.css (test „kolory maila i kart w Claude = tokeny”);
// tło, tekst i ramki biorą kolory gospodarza (Claude), żeby karta pasowała do rozmowy.
const CSS = `
:root{color-scheme:light dark;
 --bg:var(--color-background-primary,#fff);--bg2:var(--color-background-secondary,#f4f2ee);--tx:var(--color-text-primary,#1d1b18);
 --tx2:var(--color-text-secondary,#6b665e);--bd:var(--color-border-tertiary,#e4e0d8);--ac:#a9542a;--on-ac:#ffffff;--ok:#296c45;--warn:#8f5d0e;--bad:#b5483b;
 --r:var(--border-radius-md,8px);--font:var(--font-sans,system-ui,-apple-system,"Segoe UI",sans-serif)}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:var(--color-background-primary,#1f1e1c);--bg2:var(--color-background-secondary,#2a2926);
 --tx:var(--color-text-primary,#f2efe9);--tx2:var(--color-text-secondary,#a9a39a);--bd:var(--color-border-tertiary,#3a3834);--ac:#e0a34a;--on-ac:#0f1612;--ok:#62b07a;--warn:#e0a34a;--bad:#e3826b}}
:root[data-theme=dark]{--bg:var(--color-background-primary,#1f1e1c);--bg2:var(--color-background-secondary,#2a2926);
 --tx:var(--color-text-primary,#f2efe9);--tx2:var(--color-text-secondary,#a9a39a);--bd:var(--color-border-tertiary,#3a3834);--ac:#e0a34a;--on-ac:#0f1612;--ok:#62b07a;--warn:#e0a34a;--bad:#e3826b}
*{box-sizing:border-box}
html,body{margin:0;background:transparent;color:var(--tx);font:14px/1.4 var(--font)}
#app{padding:12px 14px 14px}
.hd{display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin-bottom:10px}
.hd b{font-size:17px}.hd span{color:var(--tx2);font-size:12px}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:12px}
.st{background:var(--bg2);border-radius:var(--r);padding:7px 8px}.st b{display:block;font-size:18px}.st span{font-size:12px;color:var(--tx2)}
h3{font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--tx2);margin:14px 0 6px;font-weight:600}
.row{display:flex;align-items:center;gap:8px;padding:7px 0;border-top:1px solid var(--bd)}
.row:first-of-type{border-top:0}
.nm{font-weight:600;min-width:0}.sub{color:var(--tx2);font-size:12px}
.grow{flex:1;min-width:0}
.pill{font-size:12px;border-radius:999px;padding:2px 8px;white-space:nowrap;border:1px solid var(--bd)}
.p-wait{color:var(--tx2)}.p-live{color:var(--ac);border-color:var(--ac)}.p-done{color:var(--ok);border-color:var(--ok)}
.bar{height:4px;background:var(--bd);border-radius:2px;margin-top:4px;overflow:hidden}.bar i{display:block;height:100%;background:var(--ac)}
.card{background:var(--bg2);border-radius:var(--r);padding:9px 10px;margin-bottom:6px}
.card .co{margin:3px 0}.card .why{color:var(--tx2);font-size:12px}
.tag{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--tx2)}.tag.hot{color:var(--bad)}
.btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}
button{font:inherit;font-size:13px;min-height:32px;padding:4px 12px;border-radius:var(--r);border:1px solid var(--bd);background:var(--bg);color:var(--tx);cursor:pointer}
button.pri{background:var(--ac);border-color:var(--ac);color:var(--on-ac)}
button:disabled{opacity:.5;cursor:default}
textarea{width:100%;font:inherit;font-size:13px;border:1px solid var(--bd);border-radius:var(--r);background:var(--bg);color:var(--tx);padding:6px;margin-top:6px;min-height:54px;resize:vertical}
label.ck{display:flex;gap:6px;align-items:center;font-size:12px;color:var(--tx2);margin-top:4px}
.done{color:var(--ok);font-size:13px;margin-top:6px}.err{color:var(--bad);font-size:13px;margin-top:6px}
.sig{padding:5px 0;border-top:1px solid var(--bd)}.sig:first-of-type{border-top:0}
.sig .s{font-size:13px}
.empty{color:var(--tx2);font-size:13px;padding:4px 0}
.more{background:none;border:0;color:var(--ac);padding:4px 0;min-height:0}
@media (max-width:420px){.stats{grid-template-columns:repeat(2,1fr)}}
`;

/* Skrypt karty: wykonuje się w ramce gospodarza, bez dostępu do sieci. Treść z danych zawsze przez textContent. */
/* Wspólna część kart: protokół ui/* (postMessage do gospodarza), motyw, pomocnicze funkcje rysowania. Karta dokłada własne draw(). */
const JS_TOP = `
(function(){
var P = window.parent, N = 0, WAIT = {}, D = null, READY = false, OPEN = {}, MORE = false;
function send(m){ P.postMessage(m, '*'); }
function req(method, params){ return new Promise(function(ok, no){ var id = ++N; WAIT[id] = {ok: ok, no: no}; send({jsonrpc: '2.0', id: id, method: method, params: params || {}}); }); }
function note(method, params){ send({jsonrpc: '2.0', method: method, params: params || {}}); }
window.addEventListener('message', function(ev){
  var m = ev.data; if (!m || m.jsonrpc !== '2.0') return;
  if (m.id !== undefined && WAIT[m.id] && !m.method){ var w = WAIT[m.id]; delete WAIT[m.id]; if (m.error) w.no(new Error(m.error.message || 'błąd')); else w.ok(m.result); return; }
  if (m.method === 'ui/notifications/tool-result') { data(m.params); }
  else if (m.method === 'ui/notifications/host-context-changed') { ctx(m.params); }
  else if (m.method === 'ui/resource-teardown' && m.id !== undefined) { send({jsonrpc: '2.0', id: m.id, result: {}}); }
  else if (m.method === 'ping' && m.id !== undefined) { send({jsonrpc: '2.0', id: m.id, result: {}}); }
});
function ctx(c){
  if (!c) return;
  if (c.theme) document.documentElement.setAttribute('data-theme', c.theme);
  var v = c.styles && c.styles.variables; if (v) Object.keys(v).forEach(function(k){ if (v[k]) document.documentElement.style.setProperty(k, v[k]); });
}
function out(r){ if (!r) return null; if (r.structuredContent) return r.structuredContent; try { return JSON.parse(r.content[0].text); } catch (e) { return null; } }
function data(r){ var x = out(r); if (r && r.isError) { D = {blad: (r.content && r.content[0] && r.content[0].text) || 'Błąd'}; } else if (x) D = x; draw(); }
function el(t, cls, txt){ var e = document.createElement(t); if (cls) e.className = cls; if (txt !== undefined && txt !== null) e.textContent = String(txt); return e; }
function add(p){ for (var i = 1; i < arguments.length; i++) if (arguments[i]) p.appendChild(arguments[i]); return p; }
var DNI = ['niedziela','poniedziałek','wtorek','środa','czwartek','piątek','sobota'];
function dayTxt(d){ var m = /^(\\d{4})-(\\d\\d)-(\\d\\d)/.exec(d || ''); if (!m) return ''; var x = new Date(+m[1], +m[2] - 1, +m[3]); return DNI[x.getDay()] + ' ' + (+m[3]) + '.' + m[2]; }
function hm(iso){ var x = new Date(iso); return isNaN(x) ? '' : ('0' + x.getHours()).slice(-2) + ':' + ('0' + x.getMinutes()).slice(-2); }
var ST = {'czeka': 'p-wait', 'w trakcie': 'p-live', 'zrobione': 'p-done'};
function stat(n, t){ return add(el('div', 'st'), el('b', '', n), el('span', '', t)); }

`;

const JS_BOT = `var LH = 0;
function size(){ if (!READY) return; var h = Math.ceil(document.documentElement.getBoundingClientRect().height); if (h !== LH) { LH = h; note('ui/notifications/size-changed', {height: h}); } }
if (window.ResizeObserver) new ResizeObserver(size).observe(document.documentElement);
draw();
function start(n){
  req('ui/initialize', {protocolVersion: '2026-01-26', appInfo: {name: '@@NAME@@', version: '1.1.0'}, appCapabilities: {}}).then(function(r){
    ctx(r && r.hostContext); READY = true; note('ui/notifications/initialized', {}); size();
  }).catch(function(){ if (n < 4) setTimeout(function(){ start(n + 1); }, 300 * Math.pow(2, n)); else { D = {blad: 'Karta nie połączyła się z Claude. Zapytaj ponownie.'}; draw(); } });
}
start(0);
})();
`;

/* Karta „Dziś”. */
const JS_DZIS = `function decide(a, mode, box){
  var why = box.querySelector('textarea'), z = box.querySelector('input[type=checkbox]');
  var args = {pid: a.pid, decyzja: mode};
  if (why && why.value.trim()) args.powod = why.value.trim();
  if (z && z.checked) args.zasada = true;
  if (mode === 'nie' && !args.powod) { msg(box, 'Wpisz powód: bot klienta go dostanie.', true); return; }
  [].forEach.call(box.querySelectorAll('button'), function(b){ b.disabled = true; });
  req('tools/call', {name: 'decyzja_asystent', arguments: args}).then(function(r){
    if (r && r.isError) throw new Error((r.content && r.content[0] && r.content[0].text) || 'Nie udało się zapisać.');
    a._done = {tak: '✓ Zatwierdzone, plan zmieniony', nie: '✕ Odrzucone', czytane: '✓ Przeczytane', cofnij: '↶ Cofnięte'}[mode];
    draw();
  }).catch(function(e){ [].forEach.call(box.querySelectorAll('button'), function(b){ b.disabled = false; }); msg(box, e.message || String(e), true); });
}
function msg(box, t, bad){ var m = box.querySelector('.err,.done'); if (m) m.remove(); box.appendChild(el('div', bad ? 'err' : 'done', t)); size(); }

function agentCard(a, auto){
  var c = el('div', 'card');
  var tg = auto ? 'zrobił sam' + (a.kiedy ? ' · ' + dayTxt(a.kiedy) : '') : (a.rodzaj || 'propozycja') + (a.data ? ' · ' + dayTxt(a.data) : '');
  add(c, el('div', 'tag' + (a.pilne ? ' hot' : ''), a.klient + ' · ' + tg + (a.pilne ? ' · pilne' : '')), el('div', 'co', a.co), a.powod_klienta ? el('div', 'why', 'Klient: ' + a.powod_klienta) : null);
  if (a._done) { c.appendChild(el('div', 'done', a._done)); return c; }
  var b = el('div', 'btns');
  if (auto) { var u = el('button', '', '↶ Cofnij'); u.onclick = function(){ decide(a, 'cofnij', c); }; b.appendChild(u); }
  else if (a.rodzaj === 'zgłoszenie') { var r = el('button', 'pri', '✓ Przeczytane'); r.onclick = function(){ decide(a, 'czytane', c); }; b.appendChild(r); }
  else {
    var t = el('button', 'pri', '✓ Zatwierdź'); t.onclick = function(){ decide(a, 'tak', c); };
    var n = el('button', '', OPEN[a.pid] ? 'Odrzuć z powodem' : '✕ Odrzuć');
    n.onclick = function(){ if (!OPEN[a.pid]) { OPEN[a.pid] = 1; draw(); var x = document.querySelector('[data-pid="' + a.pid.replace(/"/g, '') + '"] textarea'); if (x) x.focus(); } else decide(a, 'nie', c); };
    add(b, t, n);
  }
  c.setAttribute('data-pid', a.pid);
  c.appendChild(b);
  if (OPEN[a.pid] && !auto) {
    var ta = el('textarea'); ta.placeholder = 'Powód (bot klienta go dostanie)';
    var lb = el('label', 'ck'); var z = el('input'); z.type = 'checkbox'; add(lb, z, el('span', '', 'Zapamiętaj jako stałą zasadę dla tego klienta'));
    add(c, ta, lb);
  }
  return c;
}

function draw(){
  var app = document.getElementById('app'); app.textContent = '';
  if (!D) { app.appendChild(el('div', 'empty', 'Wczytuję dane z panelu…')); size(); return; }
  if (D.blad) { app.appendChild(el('div', 'err', D.blad)); size(); return; }
  var tr = D.trenuja_dzis || [], sg = D.sygnaly || [], ag = D.asystent_czeka || [], au = D.asystent_zrobil_sam || [], fl = D.filmy_bez_komentarza || [];
  var films = fl.reduce(function(s, f){ return s + (f.ile || 0); }, 0);
  add(app, add(el('div', 'hd'), el('b', '', 'Dziś' + (D.dzien ? ' · ' + dayTxt(D.dzien) : '')), D.dane_przeliczone ? el('span', '', 'dane z ' + hm(D.dane_przeliczone)) : null));
  add(app, add(el('div', 'stats'), stat(tr.length, 'trenuje dziś'), stat(ag.filter(function(a){ return !a._done; }).length, 'od asystenta'),
    stat(sg.filter(function(c){ return c.sygnaly.some(function(s){ return s.indexOf('🔴') === 0; }); }).length, 'czerwone'), stat(films, 'filmy bez kom.')));

  app.appendChild(el('h3', '', 'Dziś trenują'));
  if (!tr.length) app.appendChild(el('div', 'empty', 'Nikt nie ma dziś treningu w planie.'));
  tr.forEach(function(u){
    var p = String(u.serie || '0/0').split('/'), pc = +p[1] ? Math.min(100, Math.round(+p[0] / +p[1] * 100)) : 0;
    var g = add(el('div', 'grow'), el('div', 'nm', u.klient), el('div', 'sub', u.jednostka + ' · ' + (u.tytul || '') + ' · serie ' + u.serie + (u.rpe_sesji !== undefined ? ' · RPE ' + u.rpe_sesji : '') + (u.min ? ' · ' + u.min + ' min' : '')));
    if (u.stan === 'w trakcie') { var b = el('div', 'bar'), i = el('i'); i.style.width = pc + '%'; g.appendChild(add(b, i)); }
    app.appendChild(add(el('div', 'row'), g, el('span', 'pill ' + (ST[u.stan] || ''), u.stan)));
  });

  if (ag.length || au.length) {
    app.appendChild(el('h3', '', 'Od asystenta AI'));
    ag.forEach(function(a){ app.appendChild(agentCard(a, false)); });
    au.forEach(function(a){ app.appendChild(agentCard(a, true)); });
  }

  var uw = [];
  sg.forEach(function(c){ c.sygnaly.forEach(function(s){ uw.push([s.indexOf('🔴') === 0 ? 0 : 1, c.klient, s]); }); });
  uw.sort(function(a, b){ return a[0] - b[0]; });
  fl.forEach(function(f){ uw.push([2, f.klient, '🎞 ' + f.ile + ' film' + (f.ile === 1 ? '' : (f.ile % 10 >= 2 && f.ile % 10 <= 4 && (f.ile % 100 < 10 || f.ile % 100 >= 20) ? 'y' : 'ów')) + ' bez komentarza']); });
  (D.bloki_do_zamkniecia || []).forEach(function(b){ uw.push([3, b.klient, '▣ blok ' + b.blok + ' do zamknięcia']); });
  if (D.dysk) uw.unshift([0, 'Dysk', '🔴 ' + D.dysk]);
  if (uw.length) {
    app.appendChild(el('h3', '', 'Wymaga uwagi'));
    var LIM = 6;
    uw.slice(0, MORE ? uw.length : LIM).forEach(function(x){ app.appendChild(add(el('div', 'sig'), el('div', 'nm', x[1]), el('div', 's', x[2]))); });
    if (uw.length > LIM) { var m = el('button', 'more', MORE ? 'Pokaż mniej' : 'Pokaż wszystkie (' + uw.length + ')'); m.onclick = function(){ MORE = !MORE; draw(); }; app.appendChild(m); }
  }
  var od = D.odpowiedzi_klientow || [];
  if (od.length) app.appendChild(el('div', 'sub', '↩ Odpowiedzi klientów na komentarze: ' + od.length + ' (zapytaj Claude, żeby je pokazał)'));
  size();
}
`;

const page = (title, name, css, js) => '<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
  + '<title>' + title + '</title><style>' + CSS + css + '</style></head><body><div id="app"></div><script>' + JS_TOP + js + JS_BOT.replace('@@NAME@@', name) + '</script></body></html>';

export const DZIS_HTML = page('Dziś', 'sila-z-ruchu-dzis', '', JS_DZIS);


/* Karta klienta (D3): jak przegląd w karcie klienta panelu. Linki do panelu otwiera gospodarz (ui/open-link), sama karta nie ma sieci. */
const CSS_KLIENT = `
.eb{font-size:12px;color:var(--tx2);text-transform:uppercase;letter-spacing:.05em}
.pills{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 10px}
.pl{font-size:12px;border-radius:999px;padding:2px 8px;border:1px solid var(--bd)}.pl.bad{color:var(--bad);border-color:var(--bad)}.pl.warn{color:var(--warn);border-color:var(--warn)}.pl.ok{color:var(--ok);border-color:var(--ok)}
.g2{display:grid;grid-template-columns:1fr 1fr;gap:4px 16px}
.sg{display:grid;grid-template-columns:1fr auto;gap:0 8px;align-items:center;padding:5px 0;border-top:1px solid var(--bd)}
.sg:first-of-type{border-top:0}.sg .v{font-weight:600;text-align:right}.sg .d{font-size:12px;text-align:right;color:var(--tx2)}.sg .d.up{color:var(--ok)}.sg .d.dn{color:var(--bad)}
.sg svg{width:100%;height:22px;color:var(--ac);display:block}
.ln{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.u{background:var(--bg2);border-radius:var(--r);padding:7px 9px;margin-bottom:6px}.u .t{display:flex;justify-content:space-between;gap:6px;align-items:baseline}
@media (max-width:520px){.g2{grid-template-columns:1fr}}
`;
const JS_KLIENT = `
var DN = ['nd.','pn.','wt.','śr.','czw.','pt.','sob.'];
function dShort(d){ var m = /^(\\d{4})-(\\d\\d)-(\\d\\d)/.exec(d || ''); if (!m) return ''; var x = new Date(+m[1], +m[2] - 1, +m[3]); return DN[x.getDay()] + ' ' + (+m[3]) + '.' + m[2]; }
function pl(n){ return String(n).replace('.', ','); }
function spark(p){
  var ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'); s.setAttribute('viewBox', '0 0 100 22'); s.setAttribute('preserveAspectRatio', 'none');
  if (!p || p.length < 2) return s;
  var lo = Math.min.apply(null, p), hi = Math.max.apply(null, p), r = hi - lo || 1;
  var l = document.createElementNS(ns, 'polyline'); l.setAttribute('fill', 'none'); l.setAttribute('stroke', 'currentColor'); l.setAttribute('stroke-width', '1.8'); l.setAttribute('vector-effect', 'non-scaling-stroke');
  l.setAttribute('points', p.map(function(v, i){ return (i / (p.length - 1) * 100).toFixed(1) + ',' + (19 - (v - lo) / r * 16).toFixed(1); }).join(' '));
  s.appendChild(l); return s;
}
function exLine(e){
  var t = e.cwiczenie, x = [];
  if (e.kg !== undefined && e.kg !== '') x.push(pl(e.kg) + (isNaN(+String(e.kg).replace(',', '.')) ? '' : ' kg'));
  if (e.procent) x.push(e.procent);
  t += ' ' + [x.join(' '), (e.serie || '?') + '×' + (e.powt || '?')].filter(Boolean).join(' · ');
  if (e.rpe_max) t += ' · RPE ≤ ' + pl(e.rpe_max);
  return t;
}
function link(path){ req('ui/open-link', {url: '` + PANEL + `' + path}).catch(function(){}); }
function draw(){
  var app = document.getElementById('app'); app.textContent = '';
  if (!D) { app.appendChild(el('div', 'empty', 'Wczytuję dane klienta…')); size(); return; }
  if (D.blad) { app.appendChild(el('div', 'err', D.blad)); size(); return; }
  var L = D.liczby || {};
  if (D.naglowek) app.appendChild(el('div', 'eb', D.naglowek));
  add(app, add(el('div', 'hd'), el('b', '', D.klient || D.id), D.aktywny === 'NIE' ? el('span', '', 'nieaktywny') : null));
  var ps = el('div', 'pills');
  (D.sygnaly || []).forEach(function(s){ ps.appendChild(el('span', 'pl ' + (s.indexOf('🔴') === 0 ? 'bad' : 'warn'), s.replace(/^\\S+\\s/, ''))); });
  if (D.pakiet && D.pakiet.zostalo !== undefined) ps.appendChild(el('span', 'pl' + (D.pakiet.zostalo <= 2 ? ' warn' : ''), 'pakiet: zostało ' + D.pakiet.zostalo));
  if (!ps.childNodes.length) ps.appendChild(el('span', 'pl ok', 'bez sygnałów'));
  app.appendChild(ps);
  add(app, add(el('div', 'stats'),
    stat(L.ten_tydzien || '–', 'ten tydzień'),
    stat(L.sr_rpe_sesji !== undefined ? pl(L.sr_rpe_sesji) : '–', 'śr. RPE sesji'),
    stat(L.tonaz_tydzien_t !== undefined ? pl(L.tonaz_tydzien_t) + ' t' : '–', 'tonaż tyg.' + (L.tonaz_zmiana_proc !== undefined ? ' (' + (L.tonaz_zmiana_proc > 0 ? '+' : '') + L.tonaz_zmiana_proc + '%)' : '')),
    stat(L.filmy_bez_komentarza_14dni || 0, 'filmy bez kom.')));
  var g = el('div', 'g2'), c1 = el('div'), c2 = el('div');
  c1.appendChild(el('h3', '', 'Siła (e1RM)'));
  var S = D.sila || [];
  if (!S.length) c1.appendChild(el('div', 'empty', 'Za mało serii w ćwiczeniach A.'));
  S.forEach(function(x){
    var z = x.zmiana_kg || 0, d = el('span', 'd' + (z > 0 ? ' up' : z < 0 ? ' dn' : ''), (z > 0 ? '+' : '') + pl(z) + ' kg · ' + x.punkty.length + ' tyg.');
    c1.appendChild(add(el('div', 'sg'), el('span', '', x.cwiczenie), el('span', 'v', pl(x.e1rm_kg) + ' kg'), spark(x.punkty), d));
  });
  c2.appendChild(el('h3', '', 'Ostatnie sesje'));
  var SS = (D.ostatnie_sesje || []).slice(0, 4);
  if (!SS.length) c2.appendChild(el('div', 'empty', 'Jeszcze bez zapisanych treningów.'));
  SS.forEach(function(x){
    var ex = (x.cwiczenia || []).slice(0, 2).map(function(e){ return e.cwiczenie + ' ' + (e.serie || ''); }).join(' · ');
    var u = x.uwagi_klienta ? ' · „' + x.uwagi_klienta + '”' : '';
    var g1 = add(el('div', 'grow'), el('div', 'nm', dShort(x.data) + ' · ' + (x.tytul || x.jednostka) + (x.rodzaj ? ' · z trenerem' : '')), el('div', 'sub ln', ex + u));
    c2.appendChild(add(el('div', 'row'), g1, x.rpe_sesji !== undefined ? el('span', 'sub', 'RPE ' + pl(x.rpe_sesji)) : null));
  });
  add(g, c1, c2); app.appendChild(g);
  var N = (D.nadchodzace_jednostki || []).slice(0, 3);
  app.appendChild(el('h3', '', 'Najbliższe w planie'));
  if (!N.length) app.appendChild(el('div', 'empty', 'Brak niezrobionych jednostek w planie.'));
  N.forEach(function(u){
    var exs = (u.cwiczenia || []).filter(function(e){ return e.sekcja !== 'Rozgrzewka'; }).map(exLine);
    var box = el('div', 'u');
    add(box, add(el('div', 't'), el('span', 'nm', (u.data ? dShort(u.data) : 'bez daty') + ' · ' + (u.tytul || u.jednostka)), el('span', 'sub', 'tydz. ' + u.tydzien + ' · ' + u.jednostka)),
      el('div', 'sub ln', exs.join(' · ')), u.notatka_do_jednostki ? el('div', 'sub', '✎ ' + u.notatka_do_jednostki) : null);
    app.appendChild(box);
  });
  var b = el('div', 'btns'), p1 = el('button', 'pri', '▶ Prowadź'), p2 = el('button', '', 'Otwórz w panelu ›');
  p1.onclick = function(){ link('#prowadz/' + encodeURIComponent(D.id)); };
  p2.onclick = function(){ link('#k/' + encodeURIComponent(D.id) + '/przeglad'); };
  if (D.id) { add(b, p1, p2); app.appendChild(b); }
  size();
}
`;

/* Karta filmu (D3 część 2): odtwarzacz z pliku przez pośrednika (bilet /film/<k>, 45 min), klatki z zaznaczonego fragmentu → klatki_zapisz → wiadomość do Claude, komentarz → komentarz_filmu. */
const CSS_FILM = `
.vw{position:relative;background:#141311;border-radius:var(--r);overflow:hidden}
video{display:block;width:100%;max-height:62vh;background:#141311}
.ctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:6px}
.ctl .tm{margin-left:auto;font-size:12px;color:var(--tx2);font-variant-numeric:tabular-nums}
button.on{border-color:var(--ac);color:var(--ac)}
.tl{position:relative;height:26px;background:var(--bg2);border-radius:6px;margin-top:8px;cursor:pointer;touch-action:none}
.tl .sel{position:absolute;top:0;bottom:0;background:color-mix(in srgb,var(--ac) 28%,transparent);border:2px solid var(--ac);border-radius:6px;pointer-events:none}
.tl .ph{position:absolute;top:-3px;bottom:-3px;width:2px;background:var(--tx);pointer-events:none}
.fr{display:grid;grid-template-columns:repeat(8,1fr);gap:4px;margin-top:8px}
.fr img{width:100%;border-radius:4px;display:block}
.fr div{position:relative}.fr span{position:absolute;left:3px;bottom:2px;font-size:10px;color:#fff;text-shadow:0 0 3px #000}
.mt{font-size:12px;color:var(--tx2);margin-top:6px}
@media (max-width:520px){.fr{grid-template-columns:repeat(4,1fr)}}
`;
const JS_FILM = `
var V = null, SEL = null, N_FR = 8, FR = [], BUSY = false, ST_MSG = null;
function mmss(t){ t = Math.max(0, t || 0); var m = Math.floor(t / 60), s = t - m * 60; return m + ':' + ('0' + Math.floor(s)).slice(-2) + ',' + Math.floor((s % 1) * 10); }
function ref(){ return D && D.ref; }
function grab(t){ return new Promise(function(ok, no){
  var done = function(){ V.removeEventListener('seeked', done); try {
    var k = Math.min(1, 768 / Math.max(V.videoWidth, V.videoHeight)), c = document.createElement('canvas');
    c.width = Math.round(V.videoWidth * k); c.height = Math.round(V.videoHeight * k); c.getContext('2d').drawImage(V, 0, 0, c.width, c.height);
    ok({t: Math.round(t * 100) / 100, url: c.toDataURL('image/jpeg', 0.72)});
  } catch (e) { no(e); } };
  V.addEventListener('seeked', done); V.currentTime = t;
}); }
function frames(){
  if (BUSY || !V || !V.duration) return;
  var a = SEL ? SEL[0] : 0, b = SEL ? SEL[1] : V.duration, n = N_FR, ts = [];
  for (var i = 0; i < n; i++) ts.push(a + (b - a) * i / (n - 1));
  BUSY = true; V.pause(); FR = []; ST_MSG = {t: 'Wycinam klatki…'}; draw();
  var chain = Promise.resolve();
  ts.forEach(function(t){ chain = chain.then(function(){ return grab(Math.min(t, V.duration - 0.05)).then(function(f){ FR.push(f); }); }); });
  chain.then(function(){
    status('Wysyłam ' + FR.length + ' klatek do Claude…');
    return req('tools/call', {name: 'klatki_zapisz', arguments: {ref: ref(), klatki: FR.map(function(f){ return {t: f.t, jpg: f.url.split(',')[1]}; })}});
  }).then(function(r){
    if (r && r.isError) throw new Error((r.content && r.content[0] && r.content[0].text) || 'Nie udało się zapisać klatek.');
    var x = (r && r.structuredContent) || {}; try { if (!x.klatki_id) x = JSON.parse(r.content[0].text); } catch (e) {}
    var txt = 'Oceń technikę na klatkach ' + x.klatki_id + ' (' + D.klient + ', ' + D.cwiczenie + ', seria ' + D.seria + ', fragment ' + mmss(ts[0]) + '–' + mmss(ts[ts.length - 1]) + ').';
    return req('ui/message', {role: 'user', content: {type: 'text', text: txt}}).then(function(){ status('✓ Klatki są u Claude, odpowiedź pojawi się w czacie.'); },
      function(){ status('Napisz w czacie: „' + txt + '”'); });
  }).catch(function(e){ status((e && e.message) || String(e), true); }).then(function(){ BUSY = false; draw(); });
}
function status(t, bad){ ST_MSG = {t: t, bad: bad}; var m = document.getElementById('st'); if (m) { m.className = bad ? 'err' : 'mt'; m.textContent = t; } size(); }
function saveKom(ta, box){
  var b = box.querySelector('button.pri'); b.disabled = true;
  req('tools/call', {name: 'komentarz_filmu', arguments: {ref: ref(), tekst: ta.value}}).then(function(r){
    if (r && r.isError) throw new Error((r.content && r.content[0] && r.content[0].text) || 'Nie udało się zapisać.');
    D.komentarz_trenera = ta.value.trim(); msg(box, ta.value.trim() ? '✓ Zapisane, klient zobaczy komentarz przy filmie.' : '✓ Komentarz usunięty.');
  }).catch(function(e){ msg(box, e.message || String(e), true); }).then(function(){ b.disabled = false; });
}
function msg(box, t, bad){ var m = box.querySelector('.err,.done'); if (m) m.remove(); box.appendChild(el('div', bad ? 'err' : 'done', t)); size(); }
function tl(){
  var bar = document.getElementById('tl'); if (!bar || !V) return;
  var d = V.duration || 0, sel = bar.querySelector('.sel'), ph = bar.querySelector('.ph');
  if (d && SEL) { sel.style.display = ''; sel.style.left = (SEL[0] / d * 100) + '%'; sel.style.width = ((SEL[1] - SEL[0]) / d * 100) + '%'; } else sel.style.display = 'none';
  ph.style.left = d ? (V.currentTime / d * 100) + '%' : '0';
  var tm = document.getElementById('tm'); if (tm) tm.textContent = mmss(V.currentTime) + ' / ' + mmss(d) + (SEL ? ' · zaznaczone ' + mmss(SEL[0]) + '–' + mmss(SEL[1]) : '');
}
function draw(){
  var app = document.getElementById('app');
  if (!D) { app.textContent = ''; app.appendChild(el('div', 'empty', 'Wczytuję film…')); size(); return; }
  if (D.blad) { app.textContent = ''; app.appendChild(el('div', 'err', D.blad)); size(); return; }
  if (!V) {
    app.textContent = '';
    add(app, add(el('div', 'hd'), el('b', '', D.klient + ' · ' + D.cwiczenie + ' · seria ' + D.seria), el('span', '', [D.data ? dayTxt(D.data) : '', D.wykonanie].filter(Boolean).join(' · '))));
    if (D.uwagi_klienta || D.zamiana) app.appendChild(el('div', 'sub', [D.zamiana ? '⇄ ' + D.zamiana : '', D.uwagi_klienta ? 'Klient: „' + D.uwagi_klienta + '”' : ''].filter(Boolean).join(' · ')));
    var vw = el('div', 'vw'); V = document.createElement('video'); V.crossOrigin = 'anonymous'; V.playsInline = true; V.preload = 'auto'; V.muted = true;
    V.src = (D._ui && D._ui.src) || ''; vw.appendChild(V); app.appendChild(vw);
    V.addEventListener('loadedmetadata', function(){ tl(); size(); });
    V.addEventListener('timeupdate', tl); V.addEventListener('seeked', tl);
    V.addEventListener('play', function(){ var p = document.getElementById('pp'); if (p) p.textContent = '❚❚'; });
    V.addEventListener('pause', function(){ var p = document.getElementById('pp'); if (p) p.textContent = '▶'; });
    V.addEventListener('error', function(){ status('Nie udało się wczytać filmu. Dostęp do filmu działa 45 minut: poproś Claude, żeby otworzył go jeszcze raz.', true); });
    var c = el('div', 'ctl'), b1 = el('button', '', '‹ klatka'), pp = el('button', '', '▶'), b2 = el('button', '', 'klatka ›');
    pp.id = 'pp';
    b1.onclick = function(){ V.pause(); V.currentTime = Math.max(0, V.currentTime - 1 / 30); };
    b2.onclick = function(){ V.pause(); V.currentTime = Math.min(V.duration || 0, V.currentTime + 1 / 30); };
    pp.onclick = function(){ if (V.paused) V.play(); else V.pause(); };
    add(c, b1, pp, b2);
    [['¼×', .25], ['½×', .5], ['1×', 1]].forEach(function(x){ var b = el('button', x[1] === 1 ? 'on' : '', x[0]); b.setAttribute('data-rate', x[1]);
      b.onclick = function(){ V.playbackRate = x[1]; [].forEach.call(c.querySelectorAll('[data-rate]'), function(y){ y.className = y === b ? 'on' : ''; }); }; c.appendChild(b); });
    var tm = el('span', 'tm'); tm.id = 'tm'; c.appendChild(tm); app.appendChild(c);
    var bar = el('div', 'tl'); bar.id = 'tl'; add(bar, el('span', 'sel'), el('span', 'ph'));
    bar.onpointerdown = function(e){ var r = bar.getBoundingClientRect(); if (V.duration) V.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * V.duration; };
    app.appendChild(bar);
    var c2 = el('div', 'ctl'), s1 = el('button', '', '⇤ Początek tu'), s2 = el('button', '', 'Koniec tu ⇥'), s3 = el('button', '', 'Cały film');
    s1.onclick = function(){ var t = V.currentTime; SEL = [t, SEL && SEL[1] > t ? SEL[1] : Math.min(V.duration, t + 2)]; tl(); };
    s2.onclick = function(){ var t = V.currentTime; SEL = [SEL && SEL[0] < t ? SEL[0] : Math.max(0, t - 2), t]; tl(); };
    s3.onclick = function(){ SEL = null; tl(); };
    add(app, add(c2, s1, s2, s3));
    var box0 = el('div'); box0.id = 'frbox'; app.appendChild(box0);
    var kb0 = el('div'); kb0.id = 'kombox'; app.appendChild(kb0);
  }
  var box = document.getElementById('frbox'); box.textContent = '';
  var bb = el('div', 'btns'), go = el('button', 'pri', BUSY ? 'Pracuję…' : 'Pokaż Claude\\u2019owi ' + N_FR + ' klatek'); go.disabled = BUSY;
  go.onclick = frames;
  bb.appendChild(go);
  [8, 16].forEach(function(n){ var b = el('button', N_FR === n ? 'on' : '', n + ' klatek'); b.onclick = function(){ N_FR = n; draw(); }; bb.appendChild(b); });
  box.appendChild(bb);
  var st = el('div', ST_MSG && ST_MSG.bad ? 'err' : 'mt', ST_MSG ? ST_MSG.t : 'Zaznacz fragment („Początek tu” / „Koniec tu”), np. jedno powtórzenie. Bez zaznaczenia klatki idą z całego filmu.'); st.id = 'st'; box.appendChild(st);
  if (FR.length) { var fr = el('div', 'fr'); FR.forEach(function(f){ var d = el('div'), i = el('img'); i.src = f.url; i.alt = 'klatka ' + f.t + ' s'; add(d, i, el('span', '', mmss(f.t))); fr.appendChild(d); }); box.appendChild(fr); }
  var kb = document.getElementById('kombox');
  if (!kb.childNodes.length) {
    kb.appendChild(el('h3', '', 'Komentarz dla klienta'));
    if (D.komentarz_z_dysku) kb.appendChild(el('div', 'sub', 'Z komentarzy na Dysku: ' + D.komentarz_z_dysku));
    var ta = el('textarea'); ta.value = D.komentarz_trenera || ''; ta.placeholder = '0:05,0 kolano ucieka do środka…'; ta.rows = 3; kb.appendChild(ta);
    var b3 = el('div', 'btns'), ins = el('button', '', '⏱ Wstaw chwilę'), sv = el('button', 'pri', 'Zapisz komentarz');
    ins.onclick = function(){ var p = ta.selectionStart || 0, v = ta.value, ls = v.lastIndexOf('\\n', p - 1) + 1, tx = mmss(V.currentTime) + ' ';
      ta.value = v.slice(0, ls) + tx + v.slice(ls); ta.focus(); ta.selectionStart = ta.selectionEnd = ls + tx.length; };
    sv.onclick = function(){ saveKom(ta, kb); };
    add(kb, add(b3, ins, sv));
    if (D.odpowiedz_klienta) kb.appendChild(el('div', 'sub', '↩ Klient odpowiedział: ' + D.odpowiedz_klienta));
  }
  tl(); size();
}
`;

/* Karta toru sztangi (część 3): wykres najlepszej prędkości dnia i do 4 nałożonych torów (najnowszy akcentem), tabela serii. Bez sieci. */
const CSS_TOR = `
.ch{width:100%;height:auto;display:block}.ch text{font:11px ui-monospace,monospace;fill:var(--tx2)}
.trs{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(0,1fr);gap:12px;align-items:center}
@media (max-width:520px){.trs{grid-template-columns:1fr}}
.leg{font-size:12px;color:var(--tx2);text-align:center}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:4px 6px;border-top:1px solid var(--bd);text-align:left}th{font-size:11px;color:var(--tx2);font-weight:600;border-top:0}
.nt{font-size:12px;color:var(--tx2)}
`;
const JS_TOR = `
var NS = 'http://www.w3.org/2000/svg';
function sv(t, a){ var e = document.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); return e; }
function pl(n){ return String(n).replace('.', ','); }
function dm(d){ var m = /^(\\d{4})-(\\d\\d)-(\\d\\d)/.exec(d || ''); return m ? (+m[3]) + '.' + m[2] : ''; }
function chart(dni){
  var w = 320, h = 140, s = sv('svg', {viewBox: '0 0 ' + w + ' ' + h, 'class': 'ch', role: 'img', 'aria-label': 'Prędkość w kolejnych dniach'});
  if (dni.length < 2) { var t = sv('text', {x: 10, y: 20}); t.textContent = dni.length ? 'Jeden pomiar: ' + pl(dni[0].v) + ' m/s' : ''; s.appendChild(t); return s; }
  var vs = dni.map(function(x){ return x.v; }), mx = Math.max.apply(null, vs), mn = Math.min.apply(null, vs);
  var X = function(i){ return 18 + i * (w - 36) / (dni.length - 1); }, Y = function(v){ return h - 24 - (v - mn) / (mx - mn || 1) * (h - 56); };
  s.appendChild(sv('polyline', {fill: 'none', stroke: 'var(--ac)', 'stroke-width': 2.5, points: dni.map(function(x, i){ return X(i).toFixed(1) + ',' + Y(x.v).toFixed(1); }).join(' ')}));
  dni.forEach(function(x, i){ s.appendChild(sv('circle', {cx: X(i).toFixed(1), cy: Y(x.v).toFixed(1), r: 3, fill: 'var(--ac)'})); });
  var l = dni[dni.length - 1], a = sv('text', {x: w - 18, y: Math.max(12, Y(l.v) - 9), 'text-anchor': 'end'}); a.textContent = pl(l.v) + ' m/s'; s.appendChild(a);
  var b = sv('text', {x: 18, y: h - 5}); b.textContent = dm(dni[0].data); s.appendChild(b);
  var c = sv('text', {x: w - 18, y: h - 5, 'text-anchor': 'end'}); c.textContent = dm(l.data); s.appendChild(c);
  return s;
}
function paths(tory){
  var all = [].concat.apply([], tory.map(function(t){ return t.p; })); if (!all.length) return el('div', 'nt', 'Bez zapisanego toru.');
  var xs = all.map(function(p){ return p[0] * 2; }), ys = all.map(function(p){ return p[1]; });
  var pad = 18, H = 220, minx = Math.min.apply(null, xs.concat(-10)), maxx = Math.max.apply(null, xs.concat(10)), miny = Math.min.apply(null, ys), maxy = Math.max.apply(null, ys);
  var sc = (H - 2 * pad) / Math.max(1, maxy - miny), W = Math.max(160, Math.min(300, (maxx - minx) * sc + 2 * pad + 20)), cx = W / 2 - ((minx + maxx) / 2) * sc;
  var X = function(v){ return cx + v * sc; }, Y = function(v){ return H - pad - (v - miny) * sc; };
  var s = sv('svg', {viewBox: '0 0 ' + W.toFixed(0) + ' ' + H, 'class': 'ch', role: 'img', 'aria-label': 'Tory sztangi'});
  s.style.maxWidth = W.toFixed(0) + 'px'; s.style.margin = '0 auto';
  s.appendChild(sv('line', {x1: X(0), x2: X(0), y1: pad - 6, y2: H - pad + 4, stroke: 'var(--tx2)', 'stroke-dasharray': '3 4'}));
  tory.forEach(function(t, i){ var last = i === tory.length - 1;
    s.appendChild(sv('path', {d: t.p.map(function(p, k){ return (k ? 'L' : 'M') + X(p[0] * 2).toFixed(1) + ',' + Y(p[1]).toFixed(1); }).join(''), fill: 'none',
      stroke: last ? 'var(--ac)' : 'var(--tx2)', 'stroke-opacity': last ? 1 : (0.3 + 0.5 * i / Math.max(1, tory.length - 1)).toFixed(2), 'stroke-width': last ? 2.5 : 1.5, 'stroke-linejoin': 'round'})); });
  var w = el('div'); w.appendChild(s);
  w.appendChild(el('div', 'leg', tory.map(function(t){ return dm(t.data) + (t.kg ? ' ' + pl(t.kg) + ' kg' : ''); }).join(' · ') + ' (najnowszy akcentem) · poziom ×2'));
  return w;
}
function draw(){
  var app = document.getElementById('app'); app.textContent = '';
  if (!D) { app.appendChild(el('div', 'empty', 'Wczytuję dane z panelu…')); size(); return; }
  if (D.blad) { app.appendChild(el('div', 'err', D.blad)); size(); return; }
  add(app, add(el('div', 'hd'), el('b', '', (D.klient ? D.klient + ' · ' : '') + (D.cwiczenie || 'Tor sztangi')), D.miara ? el('span', '', D.miara.split(',')[0]) : null));
  if (!D.serie || !D.serie.length) {
    app.appendChild(el('div', 'empty', D.uwaga || 'Brak analizy toru.'));
    (D.cwiczenia || []).forEach(function(c){ app.appendChild(el('div', 'row', c.cwiczenie + ' · ' + c.analiz + ' analiz · ostatnia ' + dm(c.ostatnia))); });
    size(); return;
  }
  var u = D._ui || {};
  app.appendChild(add(el('div', 'card trs'), add(el('div'), el('h3', '', 'Najlepsza seria dnia'), chart(u.dni || [])), add(el('div'), el('h3', '', 'Tory'), paths(u.tory || []))));
  var t = el('table'), hr = el('tr'); ['Dzień', 'Seria', 'Ciężar', 'm/s', u.oly ? 'Uniesienie' : 'Zakres', 'Od pionu'].forEach(function(x){ hr.appendChild(el('th', '', x)); }); t.appendChild(hr);
  D.serie.slice().reverse().slice(0, 10).forEach(function(r){ var tr = el('tr');
    [dm(r.data), r.seria, (r.kg !== undefined ? pl(r.kg) + ' kg' : '') + (r.powt ? ' × ' + r.powt : ''), r.predkosc_ms !== undefined ? pl(r.predkosc_ms) : '', r.uniesienie_cm !== undefined ? pl(r.uniesienie_cm) + ' cm' : '', r.odchylenie_toru_cm !== undefined ? pl(r.odchylenie_toru_cm) + ' cm' : ''].forEach(function(x){ tr.appendChild(el('td', '', x)); });
    t.appendChild(tr); if (r.wnioski_trenera) { var n = el('tr'), c = el('td', 'nt', '✎ ' + r.wnioski_trenera); c.colSpan = 6; n.appendChild(c); t.appendChild(n); } });
  app.appendChild(add(el('div', 'card'), t));
  size();
}
`;
export const TOR_HTML = page('Tor sztangi', 'sila-z-ruchu-tor', CSS_TOR, JS_TOR);

export const FILM_HTML = page('Film', 'sila-z-ruchu-film', CSS_FILM, JS_FILM);
export const KLIENT_HTML = page('Klient', 'sila-z-ruchu-klient', CSS_KLIENT, JS_KLIENT);

/* Kalendarz i plan bloku (28.11.2026): wspólne przesuwanie (przesun), kopiowanie (kopiuj), usuwanie (usun_jednostke), pytanie przy zmianie tygodnia planu i „Cofnij”.
 * Karta nie liczy niczego po swojemu: każdy zapis idzie narzędziem przez gospodarza (tools/call), a potem karta wczytuje swój widok od nowa. */
const CSS_PL = `
.hd{flex-wrap:wrap}.hd .tt{display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;min-width:0}
.tb{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:0 0 8px}
.seg{display:inline-flex;border:1px solid var(--bd);border-radius:var(--r);overflow:hidden}
.seg button{border:0;border-radius:0;border-left:1px solid var(--bd)}.seg button:first-child{border-left:0}.seg button.on{background:var(--ac);color:var(--on-ac)}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}
.chip{font-size:12px;min-height:28px;padding:2px 10px;border-radius:999px;display:inline-flex;align-items:center;gap:6px}.chip i{width:8px;height:8px;border-radius:50%;background:var(--k)}.chip.off{opacity:.45}
.wk{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.dh{font-size:12px;color:var(--tx2);padding:2px 4px 4px;border-bottom:2px solid var(--bd);cursor:pointer;background:none;border-radius:0;border-top:0;border-left:0;border-right:0;min-height:0;text-align:left}
.dh.td{color:var(--ac);font-weight:600;border-bottom-color:var(--ac)}
.dc{min-height:64px;border-radius:6px;padding:3px;min-width:0}
.wk .dc{background:var(--bg2);background:color-mix(in srgb,var(--bg2) 45%,transparent);min-height:90px}
.dc.over{outline:2px dashed var(--ac);outline-offset:-2px;background:rgba(217,98,43,.08)}
.u{display:block;width:100%;text-align:left;background:var(--bg2);border:0;border-left:3px solid var(--k);border-radius:6px;padding:4px 6px;margin:0 0 4px;font-size:12px;min-height:0;line-height:1.3;color:var(--tx)}
.u b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13px}
.u .m{color:var(--tx2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block}
.u.st-zrobiona{opacity:.6}.u.st-pominięta{opacity:.5;border-style:dashed}.u.st-pominięta .m{text-decoration:line-through}.u.st-zaległa .m{color:var(--bad)}.u.st-w-trakcie .m{color:var(--ac)}
.u.sel{outline:2px solid var(--ac);outline-offset:-1px}.u[draggable=true]{cursor:grab}.u.drag{opacity:.4}
.mo{display:grid;grid-template-columns:28px repeat(7,minmax(0,1fr));gap:4px}
.mo .wn{font-size:11px;color:var(--tx2);padding-top:5px;text-align:right}
.mo .dc{background:var(--bg2);background:color-mix(in srgb,var(--bg2) 55%,transparent);min-height:70px}
.mo .dn{display:block;font-size:12px;color:var(--tx2);background:none;border:0;padding:1px 3px;min-height:0;cursor:pointer}.mo .dn.td{color:var(--ac);font-weight:700}
.mo .dc.out .dn{opacity:.55}
.mo .u{padding:2px 5px;margin-bottom:3px}.mo .u b{font-size:12px;font-weight:500}
.mo .more{font-size:12px;padding:0 4px}
.dots{display:flex;gap:3px;justify-content:center;margin-top:3px;flex-wrap:wrap}.dots i{width:7px;height:7px;border-radius:50%;background:var(--k)}
.mo.ph{grid-template-columns:repeat(7,minmax(0,1fr))}.mo.ph .dc{min-height:46px;text-align:center;cursor:pointer}.mo.ph .dc.sel{outline:2px solid var(--ac);outline-offset:-2px}
.dl h3{margin:12px 0 4px}.dl h3.td{color:var(--ac)}.dl .u{padding:7px 10px}.dl .u b{font-size:14px}
.dy .u{padding:9px 12px;cursor:default}.dy .u b{font-size:15px}.dy .uh{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.dy .uh span{color:var(--tx2);font-size:12px}
.msg{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--bg2);border-radius:var(--r);padding:8px 10px;margin-top:8px;font-size:13px}
.msg.ask{border:1px solid var(--ac)}.msg.bad{color:var(--bad)}.msg .grow{min-width:180px}
.det{background:var(--bg2);border-radius:var(--r);padding:10px 12px;margin-top:8px}
.det .uh{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap}.det .uh span{color:var(--tx2);font-size:12px}
ol.cw{margin:6px 0;padding-left:22px}ol.cw li{margin:2px 0}ol.cw li span{color:var(--tx2)}
.days{display:flex;gap:5px;flex-wrap:wrap;margin:4px 0 6px;align-items:stretch}
.days button{min-width:48px;padding:3px 6px;line-height:1.15;font-size:12px}.days button small{display:block;color:var(--tx2)}
.days button.on{border-color:var(--ac);color:var(--ac);font-weight:600}.days .ar{min-width:32px}
.lbl{font-size:12px;color:var(--tx2);margin-top:6px}
.hint{font-size:12px;color:var(--tx2);margin-top:8px}
.arm{color:var(--bad);border-color:var(--bad)}
.pg{display:grid;grid-template-columns:70px repeat(7,minmax(0,1fr));gap:4px;align-items:stretch}
.pg .wl{font-size:12px;color:var(--tx2);padding:3px 2px}.pg .wl b{display:block;font-size:13px;color:var(--tx)}
.pg .dc{background:var(--bg2);background:color-mix(in srgb,var(--bg2) 55%,transparent);min-height:58px}
.pw{border-top:1px solid var(--bd);padding:8px 0 4px}.pw .wh{display:flex;justify-content:space-between;font-size:13px;margin-bottom:5px}.pw .wh span{color:var(--tx2);font-size:12px}
.pw .us{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:5px}.pw .u{margin:0;padding:6px 9px}
.bl{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 8px}.bl button{border-radius:999px;font-size:12px;min-height:28px}.bl button.on{border-color:var(--ac);color:var(--ac);font-weight:600}
.cpf{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px;font-size:13px}
select,input[type=number],input[type=date]{font:inherit;font-size:13px;min-height:32px;border:1px solid var(--bd);border-radius:var(--r);background:var(--bg);color:var(--tx);padding:2px 6px}
input[type=number]{width:70px}
`;

const JS_PL = `
var DN = ['nd.','pn.','wt.','śr.','czw.','pt.','sob.'], DH = ['pn','wt','śr','czw','pt','sob','nd'];
var DL = ['Niedziela','Poniedziałek','Wtorek','Środa','Czwartek','Piątek','Sobota'];
var MC = ['Styczeń','Luty','Marzec','Kwiecień','Maj','Czerwiec','Lipiec','Sierpień','Wrzesień','Październik','Listopad','Grudzień'];
var KC = ['#c0392b','#2a5ea8','#2f7d45','#b7791f','#7b4fb8','#c2477f','#1f7f86','#8a5a2b'];
var MSG = null, BUSY = false, SEL = null, ARM = null, MODE = 'mv', PW = null, LN = {}, DRAG = null, PH = false;
function pd(d){ var m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})/.exec(d || ''); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], 12)) : null; }
function iso(x){ return x.toISOString().slice(0, 10); }
function plus(d, n){ var x = pd(d); x.setUTCDate(x.getUTCDate() + n); return iso(x); }
function mon(d){ var x = pd(d); return plus(d, -((x.getUTCDay() + 6) % 7)); }
function dow(d){ return (pd(d).getUTCDay() + 6) % 7; }
function dm(d){ var x = pd(d); return x ? x.getUTCDate() + '.' + ('0' + (x.getUTCMonth() + 1)).slice(-2) : ''; }
function ds(d){ var x = pd(d); return x ? DN[x.getUTCDay()] + ' ' + dm(d) : 'bez daty'; }
function kc(id){ var h = 0; id = String(id || ''); for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0; return KC[h % KC.length]; }
function phone(){ return window.matchMedia ? window.matchMedia('(max-width: 560px)').matches : window.innerWidth <= 560; }
function call(name, args){ return req('tools/call', {name: name, arguments: args}).then(function(r){
  if (r && r.isError) throw new Error((r.content && r.content[0] && r.content[0].text) || 'Nie udało się.'); return out(r) || {}; }); }
function fail(e){ BUSY = false; MSG = {t: (e && e.message) || String(e), bad: true}; draw(); }
function lab(u){ return (u.klient ? u.klient + ' · ' : '') + u.jednostka + (u.tytul ? ' ' + u.tytul : ''); }
function uidOf(u){ return u.id || D.id; }
function ukey(u){ return uidOf(u) + '|' + u.tydzien + '|' + u.jednostka; }
function link(path){ req('ui/open-link', {url: '@@PANEL@@' + path}).catch(function(){}); }
function busy(t){ BUSY = true; MSG = {t: t || 'Zapisuję…'}; draw(); }
/** Przeniesienie: bez potwierdzenia → serwer pyta przy zmianie tygodnia planu; po zapisie „Cofnij” wraca na dawny dzień i dawny kod. */
function move(u, date, conf, kod, undo){
  if (BUSY || !date || date === u.data) return;
  busy();
  var a = {id: uidOf(u), tydzien: u.tydzien, jednostka: u.jednostka, data: date}; if (conf) a.potwierdz = true; if (kod) a.kod = kod;
  call('przesun', a).then(function(r){
    BUSY = false;
    if (r.wymaga_potwierdzenia) {
      var t = lab(u) + ' z ' + ds(u.data) + ' na ' + ds(date) + ': tydzień planu ' + u.tydzien + ' → ' + r.tydzien_docelowy
        + (r.jednostka_docelowa && r.jednostka_docelowa !== u.jednostka ? '. W tyg. ' + r.tydzien_docelowy + ' jest już ' + u.jednostka + ', więc ta dostanie kod ' + r.jednostka_docelowa : '')
        + (r.blok && r.blok !== (u.blok || D.blok || '') ? ' (blok ' + r.blok + ')' : '') + '.';
      MSG = {ask: t, ok: 'Przenieś', go: function(){ move(u, date, true, kod, undo); }}; draw(); return;
    }
    var nu = {id: uidOf(u), klient: u.klient, tytul: u.tytul, tydzien: r.tydzien || u.tydzien, jednostka: r.jednostka || u.jednostka, data: date, blok: r.blok};
    MSG = undo ? {t: '↶ Cofnięte: ' + undo} : {t: '✓ ' + lab(u) + (u.data ? ' przeniesiona z ' + ds(u.data) + ' na ' + ds(date) : ' dostała dzień ' + ds(date))
        + (r.tydzien && r.tydzien !== u.tydzien ? ' (teraz tyg. ' + r.tydzien + ' ' + r.jednostka + ')' : ''),
      undo: u.data ? function(){ move(nu, u.data, true, u.jednostka, lab(u) + ' znów ' + ds(u.data)); } : null};
    SEL = null; ARM = null; reload();
  }).catch(fail);
}
/** Kopia zawsze z potwierdzeniem (kopii nie widać od razu), po zapisie „Cofnij” usuwa powstałe jednostki. */
function copyAsk(list, toWeek, date, t){ if (BUSY) return; MSG = {ask: t, ok: 'Kopiuj', go: function(){ copy(list, toWeek, date); }}; draw(); }
function copy(list, toWeek, date){
  busy();
  var a = {id: uidOf(list[0]), jednostki: list.map(function(u){ return {tydzien: u.tydzien, jednostka: u.jednostka}; }), do_tygodnia: toWeek}; if (date) a.data = date;
  call('kopiuj', a).then(function(r){
    BUSY = false;
    var made = r.powstalo || [], id = uidOf(list[0]);
    MSG = {t: '✓ Skopiowano: ' + made.map(function(m){ return 'tyg. ' + m.tydzien + ' ' + m.jednostka + (m.data ? ' (' + ds(m.data) + ')' : ''); }).join(', '),
      undo: function(){ dropAll(id, made); }};
    SEL = null; reload();
  }).catch(fail);
}
function dropAll(id, made){
  busy('Usuwam kopie…');
  var p = Promise.resolve();
  made.forEach(function(m){ p = p.then(function(){ return call('usun_jednostke', {id: id, tydzien: m.tydzien, jednostka: m.jednostka}); }); });
  p.then(function(){ BUSY = false; MSG = {t: '↶ Kopie usunięte'}; reload(); }).catch(fail);
}
function del(u){
  busy('Usuwam…');
  call('usun_jednostke', {id: uidOf(u), tydzien: u.tydzien, jednostka: u.jednostka}).then(function(){
    BUSY = false; MSG = {t: '✓ Usunięto z planu: ' + lab(u) + (u.data ? ', ' + ds(u.data) : '')}; SEL = null; ARM = null; reload();
  }).catch(fail);
}
function msgBox(){
  if (!MSG) return null;
  var m = el('div', 'msg' + (MSG.ask ? ' ask' : '') + (MSG.bad ? ' bad' : ''));
  m.appendChild(el('div', 'grow', MSG.ask || MSG.t));
  if (MSG.ask) {
    var ok = el('button', 'pri', MSG.ok); ok.onclick = function(){ var g = MSG.go; MSG = null; g(); };
    var no = el('button', '', 'Anuluj'); no.onclick = function(){ MSG = null; draw(); };
    add(m, ok, no);
  } else if (MSG.undo && !BUSY) { var u = el('button', '', '↶ Cofnij'); u.onclick = function(){ var f = MSG.undo; MSG = null; f(); }; m.appendChild(u); }
  else if (!BUSY) { var x = el('button', '', '✕'); x.setAttribute('aria-label', 'Zamknij'); x.onclick = function(){ MSG = null; draw(); }; m.appendChild(x); }
  return m;
}
/** Kafelek jednostki: przeciąganie na komputerze (z Shift = kopia), dotknięcie = szczegóły. */
function chip(u, txt, sub, cls){
  var b = el('button', 'u st-' + String(u.stan || '').replace(' ', '-') + (cls ? ' ' + cls : '') + (SEL && ukey(SEL) === ukey(u) ? ' sel' : ''));
  b.style.setProperty('--k', u.id ? kc(u.id) : u.stan === 'zrobiona' ? 'var(--ok)' : 'var(--ac)');
  add(b, el('b', '', txt), sub !== null ? el('span', 'm', sub) : null);
  b.title = lab(u) + ' · tydz. ' + u.tydzien + (u.data ? ' · ' + ds(u.data) : '') + ' · ' + (u.stan || '');
  b.onclick = function(){ if (SEL && ukey(SEL) === ukey(u)) SEL = null; else { SEL = u; MODE = 'mv'; PW = mon(u.data || D.data || D.dzis); ARM = null; } draw(); };
  if (u.przesun && !PH) { b.draggable = true;
    b.addEventListener('dragstart', function(e){ DRAG = u; b.classList.add('drag'); try { e.dataTransfer.setData('text/plain', lab(u)); e.dataTransfer.effectAllowed = 'copyMove'; } catch (x) {} });
    b.addEventListener('dragend', function(){ DRAG = null; b.classList.remove('drag'); [].forEach.call(document.querySelectorAll('.over'), function(x){ x.classList.remove('over'); }); }); }
  return b;
}
/** Komórka dnia jako cel upuszczenia. */
function drop(c, date, week){
  c.addEventListener('dragover', function(e){ if (!DRAG) return; e.preventDefault(); try { e.dataTransfer.dropEffect = e.shiftKey ? 'copy' : 'move'; } catch (x) {} c.classList.add('over'); });
  c.addEventListener('dragleave', function(){ c.classList.remove('over'); });
  c.addEventListener('drop', function(e){ e.preventDefault(); c.classList.remove('over'); var u = DRAG; DRAG = null; if (!u) return;
    if (e.shiftKey) copyTo(u, date, week); else move(u, date); });
}
function weekOf(u, date, week){ if (week) return week; var w = weekFor(date); if (w) return w; return u.data ? u.tydzien + Math.round((pd(mon(date)) - pd(mon(u.data))) / 6048e5) : u.tydzien + 1; }
function copyTo(u, date, week){
  var w = weekOf(u, date, week), taken = codesIn(uidOf(u), w), code = taken[u.jednostka] ? nextCode(taken, u.jednostka) : '';
  copyAsk([u], w, date, 'Kopiować ' + lab(u) + ' z tyg. ' + u.tydzien + ' do tyg. ' + w + ', ' + ds(date) + '?' + (code ? ' W tyg. ' + w + ' jest już ' + u.jednostka + ', więc kopia dostanie kod ' + code + '.' : ''));
}
function nextCode(taken, d){ var m = /^([^0-9]*)([0-9]*)$/.exec(d) || ['', d, ''], pre = m[1] || 'T', n = m[2] ? +m[2] + 1 : 2;
  Object.keys(taken).forEach(function(k){ if (k.indexOf(pre) === 0 && /^[0-9]+$/.test(k.slice(pre.length))) n = Math.max(n, +k.slice(pre.length) + 1); }); return pre + n; }
/** Wybór dnia: tydzień kalendarza z ‹ ›. */
function dayPick(cur, onPick){
  var w = el('div', 'days'), pv = el('button', 'ar', '‹'), nx = el('button', 'ar', '›');
  pv.setAttribute('aria-label', 'Poprzedni tydzień'); nx.setAttribute('aria-label', 'Następny tydzień');
  pv.onclick = function(){ PW = plus(PW, -7); draw(); }; nx.onclick = function(){ PW = plus(PW, 7); draw(); };
  w.appendChild(pv);
  for (var i = 0; i < 7; i++) (function(d){ var b = el('button', d === cur ? 'on' : ''); add(b, el('span', '', DH[i]), el('small', '', dm(d))); b.onclick = function(){ onPick(d); }; w.appendChild(b); })(plus(PW, i));
  w.appendChild(nx);
  return w;
}
function cwList(lines){ var o = el('ol', 'cw'); (lines || []).forEach(function(t){ var p = String(t).split(' · '), li = el('li', '', p[0]); if (p.length > 1) li.appendChild(el('span', '', ' · ' + p.slice(1).join(' · '))); o.appendChild(li); }); return o; }
/** Szczegóły jednostki: ćwiczenia, Przenieś / Kopiuj na dzień, Zmień w Claude, Prowadź, panel, Usuń. */
function detBox(u, lines){
  var b = el('div', 'det'), done = u.stan === 'zrobiona';
  add(b, add(el('div', 'uh'), el('b', '', (u.klient ? u.klient + ' · ' : '') + 'Tydz. ' + u.tydzien + ' · ' + u.jednostka + (u.tytul ? ' ' + u.tytul : '') + ' · ' + ds(u.data)), el('span', '', u.stan || '')));
  if (u.pominieta) b.appendChild(el('div', 'lbl', 'Pominięta: ' + u.pominieta + '. Przywrócić ją może Claude („przywróć tę jednostkę”).'));
  if (lines && lines.length) b.appendChild(cwList(lines));
  else if (lines === null) { var sz = el('button', '', 'Ćwiczenia'); sz.onclick = function(){ loadLines(u); }; b.appendChild(add(el('div', 'btns'), sz)); }
  if (u.przesun) {
    var sg = el('div', 'seg'), m1 = el('button', MODE === 'mv' ? 'on' : '', 'Przenieś'), m2 = el('button', MODE === 'cp' ? 'on' : '', 'Kopiuj');
    m1.onclick = function(){ MODE = 'mv'; draw(); }; m2.onclick = function(){ MODE = 'cp'; draw(); };
    add(b, add(el('div', 'btns'), add(sg, m1, m2)), el('div', 'lbl', MODE === 'mv' ? 'Przenieś na dzień:' : 'Kopiuj na dzień (kopia dostaje tydzień z daty):'),
      dayPick(MODE === 'mv' ? u.data : '', function(d){ if (MODE === 'mv') move(u, d); else copyTo(u, d); }));
  } else if (!done && (u.wlasny || u.rodzaj)) b.appendChild(el('div', 'lbl', u.wlasny ? 'Własny trening klienta: dzień ustawia klient.' : 'Trening prowadzony: zostaje w dniu, w którym się odbył.'));
  else if (done) b.appendChild(el('div', 'lbl', 'Zrobiona: dzień bierze się z zapisu treningu.'));
  var bt = el('div', 'btns');
  if (!done && !u.wlasny && !u.rodzaj) { var ch = el('button', '', '✎ Zmień w Claude'); ch.onclick = function(){ ask(u); }; bt.appendChild(ch); }
  if (!done && !u.wlasny) { var pr = el('button', '', '▶ Prowadź'); pr.onclick = function(){ link('#prowadz/' + encodeURIComponent(uidOf(u)) + '/' + encodeURIComponent(u.tydzien + '|' + u.jednostka)); }; bt.appendChild(pr); }
  var op = el('button', '', 'Otwórz w panelu ↗'); op.onclick = function(){ link('#k/' + encodeURIComponent(uidOf(u)) + (done ? '/sesje' : '/plan')); }; bt.appendChild(op);
  if (u.przesun) { var dl = el('button', ARM === ukey(u) ? 'arm' : '', ARM === ukey(u) ? 'Na pewno? Dotknij jeszcze raz' : 'Usuń z planu');
    dl.onclick = function(){ if (ARM === ukey(u)) del(u); else { ARM = ukey(u); draw(); } }; bt.appendChild(dl); }
  b.appendChild(bt);
  return b;
}
function ask(u){
  var t = 'Chcę zmienić jednostkę ' + lab(u) + ' (klient ' + uidOf(u) + ', tydz. ' + u.tydzien + ', jednostka ' + u.jednostka + (u.data ? ', ' + ds(u.data) : '') + '). Pokaż jej ćwiczenia i zapytaj, co zmienić.';
  req('ui/message', {role: 'user', content: {type: 'text', text: t}}).then(function(){ MSG = {t: '✓ Napisałem do Claude, odpowiedź pojawi się w czacie.'}; draw(); },
    function(){ MSG = {t: 'Napisz w czacie: „' + t + '”'}; draw(); });
}
function loadLines(u){
  call('jednostka', {id: uidOf(u), tydzien: u.tydzien, jednostka: u.jednostka}).then(function(r){
    LN[ukey(u)] = (r.plan || []).map(function(e){ return [e.cwiczenie, e.prio === 'K' ? 'K' : '', e.kg ? (isNaN(e.kg) ? e.kg : String(e.kg).replace('.', ',') + ' kg') : '', e.procent || '',
      e.serie || e.powt ? (e.serie || '?') + '×' + (e.powt || '?') : '', e.rpe_max ? 'RPE ≤ ' + String(e.rpe_max).replace('.', ',') : ''].filter(Boolean).join(' · '); });
    draw();
  }).catch(fail);
}
var LW = null; window.addEventListener('resize', function(){ var p = phone(); if (p !== LW) { LW = p; draw(); } });
`;

/* Karta kalendarza: Dzień / Tydzień / Miesiąc, filtr klientów, przeciąganie, szczegóły. Widok zmienia narzędzie „kalendarz” (tools/call). */
const JS_KAL = `var FIL = {}, MSEL = null;
function weekFor(){ return 0; }
function codesIn(id, w){ var t = {}; all().forEach(function(u){ if (u.id === id && u.tydzien === w) t[u.jednostka] = 1; }); return t; }
function all(){ return (D.jednostki || []).concat(D.bez_daty || []); }
function vis(u){ return !FIL[u.id]; }
function nav(widok, data){
  if (BUSY) return; BUSY = true; SEL = null; MSEL = null;
  call('kalendarz', {widok: widok, data: data}).then(function(r){ BUSY = false; D = r; draw(); }).catch(fail);
}
function reload(){ nav(D.widok || 'tydzien', D.data || D.od); }
function shift(n){
  var w = D.widok || 'tydzien', d = D.data || D.od;
  if (w === 'dzien') return nav(w, plus(d, n));
  if (w === 'tydzien') return nav(w, plus(d, 7 * n));
  var x = pd(d); x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n); nav(w, iso(x));
}
function sub(u){ return u.stan === 'pominięta' ? 'pominięta' : u.stan === 'zrobiona' ? u.serie.split('/')[0] + ' serii ✓' : u.stan === 'w trakcie' ? 'w trakcie · ' + u.serie : (u.stan === 'zaległa' ? 'zaległa · ' : '') + (u.serie || '').split('/')[1] + ' serii'; }
function isoWeek(d){ var x = pd(plus(d, 3 - dow(d))), y = new Date(Date.UTC(x.getUTCFullYear(), 0, 4, 12)); return 1 + Math.round((x - y) / 6048e5 - (3 - (y.getUTCDay() + 6) % 7) / 7); }
function title(){
  var w = D.widok, us = (D.jednostki || []).filter(vis), dn = us.filter(function(u){ return u.stan === 'zrobiona'; }).length;
  if (w === 'dzien') { var x = pd(D.od), n = us.reduce(function(a, u){ return a + (+(u.serie || '').split('/')[1] || 0); }, 0);
    return [DL[x.getUTCDay()] + ' ' + dm(D.od), us.length + (us.length === 1 ? ' trening' : us.length < 5 && us.length ? ' treningi' : ' treningów') + (n ? ' · ' + n + ' serii' : '')]; }
  if (w === 'tydzien') return [(PH ? '' : 'Kalendarz · ') + dm(D.od) + ' – ' + dm(D.do), us.length + ' jedn., ' + dn + ' zrobione'];
  var m = pd(D.data || D.od); return [MC[m.getUTCMonth()] + ' ' + m.getUTCFullYear(), us.length + ' jednostek'];
}
function toolbar(){
  var tb = el('div', 'tb'), sg = el('div', 'seg');
  [['dzien', 'Dzień'], ['tydzien', 'Tydzień'], ['miesiac', 'Miesiąc']].forEach(function(v){ var b = el('button', D.widok === v[0] ? 'on' : '', v[1]);
    b.onclick = function(){ if (D.widok !== v[0]) nav(v[0], v[0] === 'dzien' && D.widok !== 'dzien' ? (D.od <= D.dzis && D.dzis <= D.do ? D.dzis : D.od) : D.data || D.od); }; sg.appendChild(b); });
  var pv = el('button', '', '‹'), td = el('button', '', 'Dziś'), nx = el('button', '', '›');
  pv.setAttribute('aria-label', 'Wcześniej'); nx.setAttribute('aria-label', 'Później');
  pv.onclick = function(){ shift(-1); }; nx.onclick = function(){ shift(1); }; td.onclick = function(){ nav(D.widok, D.dzis); };
  return add(tb, sg, pv, td, nx);
}
function chips(){
  var c = {}, w = el('div', 'chips');
  all().forEach(function(u){ c[u.id] = u.klient; });
  var ids = Object.keys(c).sort(function(a, b){ return String(c[a]).localeCompare(String(c[b]), 'pl'); });
  if (ids.length < 2) return null;
  ids.forEach(function(id){ var b = el('button', 'chip' + (FIL[id] ? ' off' : '')); b.style.setProperty('--k', kc(id)); add(b, el('i'), el('span', '', c[id]));
    b.setAttribute('aria-pressed', FIL[id] ? 'false' : 'true'); b.onclick = function(){ if (FIL[id]) delete FIL[id]; else FIL[id] = 1; draw(); }; w.appendChild(b); });
  return w;
}
function byDay(){ var m = {}; (D.jednostki || []).filter(vis).forEach(function(u){ (m[u.data] = m[u.data] || []).push(u); }); return m; }
function weekView(){
  var m = byDay(), box = el('div');
  if (PH) {
    var l = el('div', 'dl');
    for (var i = 0; i < 7; i++) { var d = plus(D.od, i), us = m[d] || [];
      if (!us.length && d !== D.dzis) continue;
      l.appendChild(el('h3', d === D.dzis ? 'td' : '', DN[pd(d).getUTCDay()] + ' ' + dm(d) + (d === D.dzis ? ' · dziś' : '')));
      if (!us.length) l.appendChild(el('div', 'empty', 'Nic zaplanowanego'));
      us.forEach(function(u){ l.appendChild(chip(u, u.klient + ' · ' + u.jednostka + (u.tytul ? ' ' + u.tytul : ''), sub(u))); }); }
    if (!l.childNodes.length) l.appendChild(el('div', 'empty', 'W tym tygodniu nic nie ma.'));
    return add(box, l);
  }
  var g = el('div', 'wk');
  for (var i = 0; i < 7; i++) (function(d){ var h = el('button', 'dh' + (d === D.dzis ? ' td' : ''), DN[pd(d).getUTCDay()] + ' ' + dm(d)); h.onclick = function(){ nav('dzien', d); }; g.appendChild(h); })(plus(D.od, i));
  for (var j = 0; j < 7; j++) (function(d){ var c = el('div', 'dc'); (m[d] || []).forEach(function(u){ c.appendChild(chip(u, u.klient + ' · ' + u.jednostka + (u.tytul ? ' ' + u.tytul : ''), sub(u))); }); drop(c, d); g.appendChild(c); })(plus(D.od, j));
  return add(box, g);
}
function monthView(){
  var m = byDay(), cur = pd(D.data || D.od).getUTCMonth(), g = el('div', 'mo' + (PH ? ' ph' : ''));
  if (!PH) g.appendChild(el('div'));
  DH.forEach(function(x){ g.appendChild(el('div', 'dh', x)); });
  for (var d = D.od; d <= D.do; d = plus(d, 1)) (function(d){
    if (!PH && dow(d) === 0) g.appendChild(el('div', 'wn', isoWeek(d)));
    var us = m[d] || [], out = pd(d).getUTCMonth() !== cur, c = el('div', 'dc' + (out ? ' out' : '') + (PH && MSEL === d ? ' sel' : ''));
    var n = el('button', 'dn' + (d === D.dzis ? ' td' : ''), pd(d).getUTCDate() === 1 || d === D.od ? dm(d) : pd(d).getUTCDate());
    n.onclick = function(e){ e.stopPropagation(); if (PH) { MSEL = MSEL === d ? null : d; SEL = null; draw(); } else nav('dzien', d); };
    c.appendChild(n);
    if (PH) { var dt = el('div', 'dots'); us.forEach(function(u){ var i = el('i'); i.style.setProperty('--k', kc(u.id)); dt.appendChild(i); }); c.appendChild(dt); c.onclick = function(){ MSEL = MSEL === d ? null : d; SEL = null; draw(); }; }
    else { us.slice(0, 3).forEach(function(u){ c.appendChild(chip(u, u.klient + ' · ' + u.jednostka, null)); });
      if (us.length > 3) { var mo = el('button', 'more', '+' + (us.length - 3) + ' więcej'); mo.onclick = function(){ nav('dzien', d); }; c.appendChild(mo); } }
    drop(c, d); g.appendChild(c);
  })(d);
  var box = add(el('div'), g);
  if (PH && MSEL) { var l = el('div', 'dl'); l.appendChild(el('h3', MSEL === D.dzis ? 'td' : '', DN[pd(MSEL).getUTCDay()] + ' ' + dm(MSEL)));
    (m[MSEL] || []).forEach(function(u){ l.appendChild(chip(u, u.klient + ' · ' + u.jednostka + (u.tytul ? ' ' + u.tytul : ''), sub(u))); });
    if (!(m[MSEL] || []).length) l.appendChild(el('div', 'empty', 'Nic zaplanowanego'));
    box.appendChild(l); }
  return box;
}
function dayView(){
  var us = (D.jednostki || []).filter(vis), box = el('div', 'dy');
  if (!us.length) box.appendChild(el('div', 'empty', 'Tego dnia nic nie ma.'));
  us.forEach(function(u){
    var c = el('div', 'u st-' + String(u.stan).replace(' ', '-')); c.style.setProperty('--k', kc(u.id));
    add(c, add(el('div', 'uh'), el('b', '', u.klient + ' · ' + u.jednostka + (u.tytul ? ' ' + u.tytul : '')), el('span', '', 'tydz. ' + u.tydzien + (u.blok ? ' · blok ' + u.blok : '') + ' · ' + sub(u))));
    if (u.plan) c.appendChild(cwList(u.plan));
    var bt = el('div', 'btns'), op = el('button', '', SEL && ukey(SEL) === ukey(u) ? 'Zwiń' : (u.przesun ? 'Przenieś / kopiuj…' : 'Więcej…'));
    op.onclick = function(){ if (SEL && ukey(SEL) === ukey(u)) SEL = null; else { SEL = u; MODE = 'mv'; PW = mon(u.data); ARM = null; } draw(); };
    bt.appendChild(op); c.appendChild(bt);
    if (SEL && ukey(SEL) === ukey(u)) c.appendChild(detBox(u, []));
    box.appendChild(c);
  });
  return box;
}
function draw(){
  var app = document.getElementById('app'); app.textContent = ''; PH = phone(); LW = PH;
  if (!D) { app.appendChild(el('div', 'empty', 'Wczytuję kalendarz…')); size(); return; }
  if (D.blad) { app.appendChild(el('div', 'err', D.blad)); size(); return; }
  if (!D.widok) D.widok = D.od === D.do ? 'dzien' : 'miesiac';
  var t = title();
  add(app, add(el('div', 'hd'), add(el('div', 'tt'), el('b', '', t[0]), el('span', '', t[1]))), toolbar(), chips());
  app.appendChild(D.widok === 'dzien' ? dayView() : D.widok === 'tydzien' ? weekView() : monthView());
  var nd = (D.bez_daty || []).filter(vis);
  if (nd.length && D.widok !== 'dzien') { app.appendChild(el('h3', '', 'Bez daty' + (PH ? ' (dotknij, żeby dać dzień)' : ' (przeciągnij na dzień)')));
    var w = el('div', 'chips'); nd.forEach(function(u){ var c = chip(u, u.klient + ' · ' + u.jednostka + (u.tytul ? ' ' + u.tytul : ''), 'tydz. ' + u.tydzien + ' · ' + (u.serie || '').split('/')[1] + ' serii'); c.style.width = 'auto'; c.style.minWidth = '150px'; w.appendChild(c); });
    app.appendChild(w); }
  var ok = (D.okno_tygodnia || []).filter(function(w){ return !FIL[w.id]; });
  if (ok.length && D.widok !== 'dzien') { app.appendChild(el('h3', '', 'Okno tygodnia (klient wybiera dzień)'));
    var ow = el('div', 'chips'); ok.forEach(function(w){ var c = el('div', 'hint', w.klient + ' · ' + w.zrobione + ' · ' + w.od.slice(8) + '.' + w.od.slice(5, 7) + '–' + w.do.slice(8) + '.' + w.do.slice(5, 7) + (w.do_zrobienia && w.do_zrobienia.length ? ': ' + w.do_zrobienia.map(function(x){ return x.jednostka + (x.tytul ? ' ' + x.tytul : ''); }).join(', ') : ' ✓')); ow.appendChild(c); });
    app.appendChild(ow); }
  if (SEL && D.widok !== 'dzien') { var s0 = all().filter(function(u){ return ukey(u) === ukey(SEL); })[0]; if (s0) app.appendChild(detBox(s0, s0.plan || LN[ukey(s0)] || null)); else SEL = null; }
  var mb = msgBox(); if (mb) app.appendChild(mb);
  app.appendChild(el('div', 'hint', PH ? 'Dotknij treningu, żeby go przenieść albo skopiować. Zrobionych, własnych treningów klienta i prowadzonych nie da się przesunąć.'
    : 'Przeciągnij niezrobiony trening na inny dzień (z Shift = kopia). Do innego tygodnia z potwierdzeniem, bo zmienia się numer tygodnia planu. Klik = szczegóły, klik w dzień = widok dnia.'));
  size();
}
`;

/* Karta planu bloku: tygodnie × pn–nd, inne bloki, przeciąganie (z Shift = kopia), + Tydzień, Kopiuj tydzień…, szczegóły. */
const JS_PLAN = `var CPW = null;
function weeks(){ return D.tygodnie || []; }
function units(){ var a = []; weeks().forEach(function(w){ a = a.concat(w.jednostki || []); }); return a.concat(D.bez_daty || []); }
function weekFor(date){ var w = weeks().filter(function(x){ return x.od && x.od <= date && date <= x.do; })[0]; return w ? w.tydzien : 0; }
function codesIn(id, w){ var t = {}; units().forEach(function(u){ if (u.tydzien === w) t[u.jednostka] = 1; }); return t; }
function reload(b){ if (b === undefined) b = D.blok; BUSY = true; call('plan_bloku', {id: D.id, blok: b || ''}).then(function(r){ BUSY = false; D = r; draw(); }).catch(fail); }
function lines(u){ return ((D._ui || {}).cw || {})[u.tydzien + '|' + u.jednostka] || []; }
function sub(u){ return u.stan === 'pominięta' ? 'pominięta' : u.stan === 'zrobiona' ? u.serie + ' serii ✓' : u.stan === 'w trakcie' ? u.zrobione_serie + '/' + u.serie : (u.stan === 'zaległa' ? 'zaległa · ' : '') + u.serie + ' serii'; }
function head(u){ return u.jednostka + (u.tytul ? ' ' + u.tytul : ''); }
function addWeek(){
  var ws = weeks(), last = ws[ws.length - 1]; if (!last) return;
  var list = units().filter(function(u){ return u.tydzien === last.tydzien; });
  copyAsk(list, D.nastepny_tydzien, '', 'Dodać tydzień ' + D.nastepny_tydzien + ' jako kopię tyg. ' + last.tydzien + ' (' + list.map(head).join(', ') + ')? Daty + 7 dni.');
}
function cpForm(){
  var f = el('div', 'cpf'), sel = el('select'), to = el('input'), go = el('button', 'pri', 'Kopiuj…'), no = el('button', '', 'Anuluj');
  weeks().forEach(function(w){ var o = el('option', '', 'tyg. ' + w.tydzien); o.value = w.tydzien; sel.appendChild(o); });
  sel.value = CPW.from; to.type = 'number'; to.min = 1; to.max = 200; to.value = CPW.to;
  sel.setAttribute('aria-label', 'Z tygodnia'); to.setAttribute('aria-label', 'Do tygodnia');
  sel.onchange = function(){ CPW.from = +sel.value; }; to.oninput = function(){ CPW.to = +to.value; };
  go.onclick = function(){ var w = +CPW.from, t = +CPW.to, list = units().filter(function(u){ return u.tydzien === w; });
    if (!(t >= 1 && t <= 200)) { MSG = {t: 'Podaj tydzień docelowy (1–200).', bad: true}; draw(); return; }
    var dd = (weeks().filter(function(x){ return x.tydzien === t; })[0] || {}).od, src = (weeks().filter(function(x){ return x.tydzien === w; })[0] || {}).od;
    CPW = null; copyAsk(list, t, '', 'Kopiować tydzień ' + w + ' (' + list.map(head).join(', ') + ') do tyg. ' + t + '?' + (Object.keys(codesIn(D.id, t)).length ? ' W tyg. ' + t + ' są już jednostki, więc zajęte kody dostaną kolejny numer.' : '') + ' Daty o ' + (t - w) * 7 + ' dni.'); };
  no.onclick = function(){ CPW = null; draw(); };
  return add(f, el('span', '', 'Z'), sel, el('span', '', 'do tygodnia'), to, go, no);
}
function grid(){
  var g = el('div', 'pg'); g.appendChild(el('div'));
  DH.forEach(function(x){ g.appendChild(el('div', 'dh', x)); });
  weeks().forEach(function(w){
    var wl = el('div', 'wl'); add(wl, el('b', '', 'Tydz. ' + w.tydzien), w.od ? el('span', '', dm(w.od) + '–' + dm(w.do)) : null); g.appendChild(wl);
    for (var i = 0; i < 7; i++) (function(i){ var c = el('div', 'dc'), d = w.od ? plus(w.od, i) : '';
      (w.jednostki || []).filter(function(u){ return u.dzien_tyg === i; }).forEach(function(u){ c.appendChild(chip(u, head(u), sub(u))); });
      if (d) drop(c, d, w.tydzien); g.appendChild(c); })(i);
  });
  return g;
}
function list(){
  var box = el('div');
  weeks().forEach(function(w){
    var p = el('div', 'pw'), us = el('div', 'us');
    add(p, add(el('div', 'wh'), el('b', '', 'Tydz. ' + w.tydzien), el('span', '', w.od ? dm(w.od) + '–' + dm(w.do) : '')));
    (w.jednostki || []).forEach(function(u){ us.appendChild(chip(u, head(u) + ' · ' + DH[u.dzien_tyg], sub(u))); });
    if (!(w.jednostki || []).length) us.appendChild(el('div', 'empty', 'Jednostki bez daty'));
    box.appendChild(add(p, us));
  });
  return box;
}
function draw(){
  var app = document.getElementById('app'); app.textContent = ''; PH = phone(); LW = PH;
  if (!D) { app.appendChild(el('div', 'empty', 'Wczytuję plan…')); size(); return; }
  if (D.blad) { app.appendChild(el('div', 'err', D.blad)); size(); return; }
  var op = el('button', '', 'Otwórz w panelu ↗'); op.onclick = function(){ link('#k/' + encodeURIComponent(D.id) + '/plan'); };
  add(app, add(el('div', 'hd'), add(el('div', 'tt'), el('b', '', (D.klient || '') + ' · plan bloku'), el('span', '', [D.tryb, D.naglowek].filter(Boolean).join(' · '))), PH ? null : op));
  if (D.uwaga) app.appendChild(el('div', 'empty', D.uwaga));
  if ((D.bloki || []).length > 1) { var bl = el('div', 'bl');
    D.bloki.forEach(function(b){ var x = el('button', b.blok === D.blok ? 'on' : '', (b.blok || 'bez bloku') + ' · ' + b.zrobione); x.onclick = function(){ if (b.blok !== D.blok && !BUSY) { SEL = null; reload(b.blok); } }; bl.appendChild(x); });
    app.appendChild(bl); }
  if (!weeks().length && !(D.bez_daty || []).length) { size(); return; }
  app.appendChild(PH ? list() : grid());
  if ((D.bez_daty || []).length) { app.appendChild(el('h3', '', 'Bez daty' + (PH ? ' (dotknij, żeby dać dzień)' : ' (przeciągnij na dzień)')));
    var w = el('div', 'chips'); D.bez_daty.forEach(function(u){ var c = chip(u, 'Tydz. ' + u.tydzien + ' · ' + head(u), sub(u)); c.style.width = 'auto'; c.style.minWidth = '150px'; w.appendChild(c); }); app.appendChild(w); }
  if (SEL) { var s0 = units().filter(function(u){ return ukey(u) === ukey(SEL); })[0]; if (s0) app.appendChild(detBox(s0, lines(s0))); else SEL = null; }
  var mb = msgBox(); if (mb) app.appendChild(mb);
  var bt = el('div', 'btns'), aw = el('button', '', '+ Tydzień ' + D.nastepny_tydzien + ' (kopia tyg. ' + (weeks().length ? weeks()[weeks().length - 1].tydzien : '') + ')'), cw = el('button', '', 'Kopiuj tydzień…');
  aw.onclick = addWeek; cw.onclick = function(){ var ws = weeks(); CPW = {from: ws.length ? ws[ws.length - 1].tydzien : 1, to: D.nastepny_tydzien}; draw(); };
  if (weeks().length) add(bt, aw, cw); if (PH) bt.appendChild(op);
  app.appendChild(bt);
  if (CPW) app.appendChild(cpForm());
  app.appendChild(el('div', 'hint', PH ? 'Dotknij jednostki: Przenieś albo Kopiuj na dzień. Kopię i nowy tydzień potwierdzasz; „Cofnij” usuwa kopie.'
    : 'Przeciągnij na inny dzień (do innego tygodnia z potwierdzeniem). Z Shift = kopia. Kopię i nowy tydzień potwierdzasz; „Cofnij” usuwa kopie.'));
  size();
}
`;

export const KAL_HTML = page('Kalendarz', 'sila-z-ruchu-kalendarz', CSS_PL, JS_PL.replace('@@PANEL@@', PANEL) + JS_KAL);
export const PLAN_HTML = page('Plan bloku', 'sila-z-ruchu-plan-bloku', CSS_PL, JS_PL.replace('@@PANEL@@', PANEL) + JS_PLAN);

/** Zasoby ui:// (resources/list i resources/read). */
export const RESOURCES = [
  { uri: UI_DZIS, name: 'karta-dzis', title: 'Dziś w panelu', description: 'Karta ekranu Dziś: kto trenuje, decyzje o propozycjach asystentów AI, co wymaga uwagi.', mimeType: UI_MIME },
  { uri: UI_FILM, name: 'karta-film', title: 'Film serii', description: 'Odtwarzacz filmu serii (¼× / ½×, klatka po klatce), klatki dla Claude, komentarz dla klienta.', mimeType: UI_MIME },
  { uri: UI_TOR, name: 'karta-tor', title: 'Tor sztangi', description: 'Postęp prędkości i toru sztangi w ćwiczeniu: wykres najlepszej serii dnia, nałożone tory, serie z wnioskami.', mimeType: UI_MIME },
  { uri: UI_KAL, name: 'karta-kalendarz', title: 'Kalendarz', description: 'Kalendarz jednostek klientów: Dzień / Tydzień / Miesiąc, przeciąganie na inny dzień, kopiowanie, usuwanie.', mimeType: UI_MIME },
  { uri: UI_PLAN, name: 'karta-plan-bloku', title: 'Plan bloku', description: 'Siatka bloku klienta: tygodnie × dni, przesuwanie, kopiowanie, nowy tydzień, usuwanie.', mimeType: UI_MIME },
  { uri: UI_KLIENT, name: 'karta-klient', title: 'Karta klienta', description: 'Karta klienta: sygnały, liczby tygodnia, siła, ostatnie sesje, najbliższe jednostki.', mimeType: UI_MIME },
];
const META = { ui: { prefersBorder: true, csp: { connectDomains: [], resourceDomains: [], frameDomains: [], baseUriDomains: [] } } };

/** CSP karty filmu: film idzie z adresu pośrednika (origin zapytania). */
const metaFilm = origin => ({ ui: { prefersBorder: true, csp: { connectDomains: origin ? [origin] : [], resourceDomains: origin ? [origin] : [], frameDomains: [], baseUriDomains: [] } } });

export function readResource(uri, origin) {
  if (uri === UI_FILM) return { contents: [{ uri: UI_FILM, mimeType: UI_MIME, text: FILM_HTML, _meta: metaFilm(origin) }] };
  if (uri === UI_DZIS) return { contents: [{ uri: UI_DZIS, mimeType: UI_MIME, text: DZIS_HTML, _meta: META }] };
  if (uri === UI_TOR) return { contents: [{ uri: UI_TOR, mimeType: UI_MIME, text: TOR_HTML, _meta: META }] };
  if (uri === UI_KAL) return { contents: [{ uri: UI_KAL, mimeType: UI_MIME, text: KAL_HTML, _meta: META }] };
  if (uri === UI_PLAN) return { contents: [{ uri: UI_PLAN, mimeType: UI_MIME, text: PLAN_HTML, _meta: META }] };
  if (uri === UI_KLIENT) return { contents: [{ uri: UI_KLIENT, mimeType: UI_MIME, text: KLIENT_HTML, _meta: META }] };
  return null;
}
