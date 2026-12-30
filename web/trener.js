// Panel trenera (web/trener.html). Osobny plik, bo strona ma blokadę obcych skryptów (Content-Security-Policy bez 'unsafe-inline').
'use strict';
/* Panel trenera (docs/plan-panel.md). Dane tylko z serwera, nic o klientach nie zostaje w przeglądarce poza biletem logowania. */
const TL = window.TL, $ = s => document.querySelector(s);
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** element listy z ikoną: { ik: 'nazwa', t: 'tekst' } → ikona + tekst (ucieczka), zwykły napis → esc (np. [..].filter(Boolean).map(escI).join(' · ')) */
const escI = x => x && typeof x === 'object' ? ik(x.ik) + ' ' + esc(x.t) : esc(x);
const nf = v => { const x = Number(String(v === undefined || v === null ? '' : v).replace(',', '.').replace(/\s/g, '')); return v === '' || v === null || v === undefined || !isFinite(x) ? NaN : x; };
const pl = n => String(n).replace('.', ',');
const fmt1 = v => isFinite(v) ? pl(Math.round(v * 10) / 10) : '–';
const dm = d => d ? d.slice(8, 10) + '.' + d.slice(5, 7) : '';
const DOW = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];
const dowDm = d => d ? DOW[new Date(d + 'T12:00:00Z').getUTCDay()] + ' ' + dm(d) : '';
const TOKEN = 'tr_tok';
let PUL = null, PUL_T = 0, CUR = null, CID = '', VSEL = '', VALL = false;
scrollLockWatch('#kw, .pv.fs, .vids.open .vwin');   // strona pod oknem nie przewija się (okno.js)
let VWIN = false;               // Filmy od 768 px: lista na całą szerokość, film w oknie nad nią (tylko w pamięci strony)
const WIN_MQ = matchMedia('(min-width:768px)');
const CK = {};                  // karty klientów pobrane w tej sesji (tylko w pamięci strony)

/* ---------- logowanie: bilet Google (ID token) w localStorage do końca ważności ---------- */
function tokenGet(){
  try { const t = localStorage.getItem(TOKEN) || ''; const p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return p.exp * 1000 > Date.now() + 60e3 ? t : ''; } catch (e) { return ''; }
}
function tokenSet(t){ try { if (t) localStorage.setItem(TOKEN, t); else localStorage.removeItem(TOKEN); } catch (e) {} }
async function api(fn, ...args){
  const r = await fetch(window.API_URL, { method: 'POST', body: JSON.stringify({ fn, token: tokenGet(), args }) });
  const j = await r.json();
  if (!j.ok) { const e = new Error(j.error || 'Błąd serwera'); e.auth = /^Logowanie: /.test(j.error || ''); throw e; }
  return j.result;
}
let GCFG = null;
async function login(msg){
  $('#app').hidden = true; $('#login').hidden = false;
  if (msg) $('#login-msg').textContent = msg;
  try { GCFG = GCFG || await api('trConfig'); } catch (e) { $('#login-msg').textContent = 'Nie mogę połączyć się z serwerem: ' + e.message; return; }
  if (!GCFG.ready) { $('#login-msg').textContent = 'Panel nie jest jeszcze skonfigurowany: w arkuszu wybierz menu Trening → Ustaw panel trenera.'; return; }
  const go = () => {
    google.accounts.id.initialize({ client_id: GCFG.clientId, auto_select: true, callback: r => { tokenSet(r.credential); start(); } });
    google.accounts.id.renderButton($('#gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', locale: 'pl' });
    google.accounts.id.prompt();
  };
  if (window.google && google.accounts) return go();
  const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = go;
  s.onerror = () => { $('#login-msg').textContent = 'Nie udało się wczytać logowania Google. Sprawdź połączenie.'; };
  document.head.appendChild(s);
}
async function guard(p){
  $('#busy').hidden = false;
  try { return await p; }
  catch (e) { if (e.auth) { tokenSet(''); login(e.message.replace(/^Logowanie: /, '')); } throw e; }
  finally { $('#busy').hidden = true; }
}

/* ---------- start i nawigacja (#dzis, #kalendarz, #filmy, #bloki, #klienci[/nowy|/<id>], #k/<id>/<zakładka>) ---------- */
async function start(){
  if (!tokenGet()) return login();
  $('#login').hidden = true; $('#app').hidden = false;
  $('#av').textContent = meInit();   // inicjały od razu: bez nich w czasie ładowania był pusty biały krąg
  const v0 = (location.hash || '#dzis').slice(1).split('/')[0];
  ldShow($('#main'), !v0 || v0 === 'dzis' || v0 === 'pulpit' ? 'dzis' : v0 === 'k' ? 'karta' : 'lista');
  try { PUL = await guard(api('trPulpit')); PUL_T = Date.now(); } catch (e) { if (!e.auth) $('#main').innerHTML = errBox(e); return; }
  try { localStorage.setItem('tr_dev', '1'); } catch (e) {}   // to urządzenie trenera: aplikacja pokaże „Panel trenera” (zostaje po wylogowaniu)
  ownSync(PUL.ja);
  drLoad();
  route();
}
/** „Mój trening”: klucz własnego planu trenera na jego urządzeniu (tr_own; aplikacja wraca do niego zamiast do ostatnio otwartego linku klienta) */
function ownSync(ja){ try { if (ja && ja.key) localStorage.setItem('tr_own', ja.key); else localStorage.removeItem('tr_own'); } catch (e) {} }
/* ---------- ładowanie (18.12.2026, docs/zmiany/2026-12-18-ladowanie-panelu.md) ----------
   Zamiast „Ładowanie…” szkic ekranu ołówkiem: szare kreski w układzie ekranu, po których przesuwa się jaśniejszy pas (bez ruchu przy
   prefers-reduced-motion). Bez napisów (Damian 18.12); „Wczytuję dane” tylko dla czytnika ekranu. Po LD_STUCK sam przycisk „Odśwież stronę”. */
const LD_STUCK = 15000;
let LDN = 0;   // numer bieżącego ładowania: stary zegar nie dokłada przycisku na nowym ekranie
const skL = (c, n) => ('<i class="sk' + (c ? ' ' + c : '') + '"></i>').repeat(n || 1);   // długości kresek i obrót karteczek: nth-child w trener.css (bez style w szablonach)
const LD_KIND = {
  dzis: () => '<div class="ld-dz">' + skL('sk-d') + skL('sk-h1') + '<div class="sk-ps">' + skL('sk-p', 3) + '</div>' + skL('sk-h2') + '<div class="sk-cks">' + '<div class="sk-ck"><i class="sk sk-bx"></i><i class="sk"></i></div>'.repeat(4) + '</div></div>',
  lista: () => '<div class="card ld-ls">' + '<div class="sk-rw"><i class="sk sk-o"></i><div><i class="sk"></i><i class="sk sk-s"></i></div></div>'.repeat(6) + '</div>',
  karta: () => '<div class="ld-st">' + skL('sk-n', 4) + '</div>' + ('<div class="card ld-ls">' + skL('sk-h2') + skL('', 3) + '</div>').repeat(2),
  okno: () => '<div class="ld-ls">' + skL('', 3) + '</div>'
};
/** szkic ładowania w el (#main albo okno), kind = dzis | lista | karta | okno; top = to, co ma zostać nad szkicem (nagłówek ekranu) */
function ldShow(el, kind, top){
  const n = ++LDN;
  el.innerHTML = (top || '') + '<div class="pg ld" aria-busy="true"><span class="vh" role="status">Wczytuję dane</span>' + LD_KIND[kind]() + '<p class="ld-msg"></p></div>';
  setTimeout(() => { const m = n === LDN && el.querySelector('.ld-msg'); if (m) m.innerHTML = '<button type="button" class="b" data-reload>Odśwież stronę</button>'; }, LD_STUCK);
}
function errBox(e){ return '<div class="pg"><div class="card es"><b>Nie udało się wczytać danych</b><span class="err">' + esc(e.message) + '</span><p><button class="b" data-retry>Spróbuj ponownie</button></p></div></div>'; }
function route(){
  if (!PUL) return;
  document.body.classList.remove('pvfs');
  if ($('#kw')) { $('#kw').remove(); document.body.classList.remove('kwon'); } KW = null; KE = null; KMSG = null;   // okno jednostki (i szkic zmian) zamyka każda zmiana adresu
  let h = (location.hash || '#dzis').slice(1).split('/'), v = h[0];
  if (v === 'para') { location.replace(paraHref(h.slice(1).filter(Boolean).map(decodeURIComponent))); return; }   // para po ponownym zalogowaniu
  if (v === 'prowadz' && h[1]) {   // powrót z aplikacji po ponownym zalogowaniu; z Claude także jednostka: #prowadz/<id>/<tydzień>|<jednostka>
    const j = decodeURIComponent(h[2] || '').split('|');
    location.replace(j.length === 2 && j[0] && j[1] ? liveHref(decodeURIComponent(h[1]), j[0], j[1]) : liveHref(decodeURIComponent(h[1]))); return;
  }
  // stare adresy (v81–v102) → nowe miejsca (zakładki w przeglądarce, linki z alertu)
  const old = v === 'cwiczenia' ? '#biblioteka' : v === 'prowadzone' ? '#rozliczenia' + (h[1] ? '/' + h[1] : '')
    : v === 'klienci' && h[1] && h[1] !== 'nowy' ? kHref(decodeURIComponent(h[1]), 'ustawienia') : '';
  if (old) { location.replace(old); return; }
  if (v === 'pulpit' || !v) v = 'dzis';                          // stary adres pulpitu = ekran Dziś
  const kid = v === 'k' ? decodeURIComponent(h[1] || '') : '';
  const sec = v === 'k' ? 'klienci' : v;                         // karta klienta należy do „Klienci”
  document.querySelectorAll('#nav a, #nav2 a').forEach(a => a.setAttribute('aria-current', a.dataset.v === sec ? 'page' : 'false'));
  $('#set').setAttribute('aria-current', v === 'ustawienia' ? 'page' : 'false');
  $('#hlp').setAttribute('aria-current', v === 'pomoc' ? 'page' : 'false');
  document.querySelectorAll('#bnav a').forEach(a => a.setAttribute('aria-current', a.dataset.v === (WIECEJ.includes(v) ? 'wiecej' : sec) ? 'page' : 'false'));
  const nv = PUL.videos.filter(x => !x.kom).length || '';
  $('#n-filmy').textContent = nv; $('#n-filmy-m').textContent = nv;
  $('#main').classList.toggle('sx', v !== 'dzis');   // kajet: „Dziś” ma własny układ kartki, pozostałe ekrany wspólny (kajet.css .sheet.sx)
  const t = PUL.at ? new Date(PUL.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '';
  // dwie godziny (U13 przeglądu UX 3.12): kiedy panel ostatnio pobrał dane (samo odświeżanie co 60 s) i kiedy arkusz przeliczył podsumowania
  $('#at-r').textContent = PUL_T ? 'odświeżone ' + new Date(PUL_T).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '';
  $('#at').textContent = PUL.at ? 'podsumowania z ' + (PUL.at.slice(0, 10) === PUL.today ? '' : dowDm(PUL.at.slice(0, 10)) + ', ') + t : 'podsumowania jeszcze nie przeliczone';
  $('#at-m').textContent = PUL.at ? (PUL.at.slice(0, 10) === PUL.today ? t : dm(PUL.at.slice(0, 10))) : '–';
  $('#av').textContent = meInit();
  if (v === 'kalendarz') return renderKalendarz(h[1] || '', h[2] || '');
  if (v === 'k') return renderKlient(kid, h[2] || 'przeglad', decodeURIComponent(h[3] || ''));
  if (v === 'filmy') return h[1] === 'wgraj' ? renderWgraj(decodeURIComponent(h[2] || '')) : renderFilmy(h[1] || '');
  if (v === 'bloki') return renderBloki();
  if (v === 'ustawienia') return renderUstawienia(h[1] || '');
  if (v === 'klienci') return renderKlienci(decodeURIComponent(h[1] || ''));
  if (v === 'wiecej') return renderWiecej();
  if (v === 'pomoc') return renderPomoc(decodeURIComponent(h[1] || ''));
  if (v === 'rozliczenia') return h[1] === 'pakiety' ? renderPakiety() : renderProwadzone(decodeURIComponent(h[1] || ''));
  if (v === 'biblioteka') return h[1] === 'szablony' ? renderSzablony() : renderCwiczenia();
  renderDzis();
}
const WIECEJ = ['wiecej', 'bloki', 'ustawienia', 'rozliczenia', 'biblioteka', 'pomoc'];   // ekrany z „Więcej” na telefonie
/** inicjały zalogowanego trenera z biletu Google (imię i nazwisko, inaczej pierwsza litera adresu) */
function meInit(){
  try { const q = JSON.parse(decodeURIComponent(escape(atob(tokenGet().split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))));
    const n = String(q.name || '').trim().split(/\s+/).filter(Boolean);
    return (n.length ? n.slice(0, 2).map(x => x[0]).join('') : String(q.email || '?')[0]).toUpperCase(); } catch (e) { return '?'; }
}
window.addEventListener('hashchange', () => { route(); scrollLockSync(); window.scrollTo(0, 0); });   // najpierw zdjęta blokada zamkniętego okna, inaczej przywróci starą pozycję
// Bez powiększania dwoma palcami (26.11): Safari na iPhonie ignoruje user-scalable=no, a gest zatrzymuje dopiero gesturestart / gesturechange (tylko iOS).
// Własne powiększanie (np. odtwarzacz w panelu) działa na zdarzeniach pointer, więc tego nie dotyczy.
['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
document.addEventListener('click', e => {
  const r = e.target.closest('tr.row[data-k]'); if (r && !e.target.closest('a,button')) location.hash = '#k/' + encodeURIComponent(r.dataset.k);
  if (e.target.closest('[data-retry]')) start();
  if (e.target.closest('[data-reload]')) location.reload();
});
async function recalc(){ try { PUL = await guard(api('trPrzelicz')); PUL_T = Date.now(); if ('ja' in PUL) ownSync(PUL.ja); Object.keys(CK).forEach(k => delete CK[k]); Object.keys(KAL).forEach(k => delete KAL[k]); PKA = null; SZ = null; route(); } catch (e) { if (!e.auth) alertBox(e); } }
// Samo odświeżanie (3.12.2026, docs/zmiany/2026-12-03-odswiezanie.md): Dziś, Klienci i karta klienta co 60 s i po powrocie do karty
// przeglądarki, bez przeliczania podsumowań (to dalej „Przelicz”); tylko gdy nic nie robisz, bez nakładki #busy.
const TR_AR = 60000, TR_AR_IDLE = 10000;
let TR_TOUCH = 0, TR_AT = Date.now(), TR_RUN = false;
['pointerdown', 'keydown', 'input'].forEach(t => document.addEventListener(t, () => { TR_TOUCH = Date.now(); }, true));
/** widok, który da się przerysować bez straty (pusty = nie odświeżać): dzis | klienci | k */
function trArView(){
  const h = (location.hash || '#dzis').slice(1).split('/'), v = h[0] || 'dzis';
  if (v === 'dzis' || v === 'pulpit') return 'dzis';
  if (v === 'klienci' && !h[1]) return 'klienci';
  if (v === 'k' && h[1] && (h[2] || 'przeglad') !== 'ustawienia') return 'k';
  return '';
}
function trArBusy(){
  if (!PUL || TR_RUN || document.hidden || navigator.onLine === false || !$('#busy').hidden) return true;
  if (Date.now() - TR_TOUCH < TR_AR_IDLE) return true;
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return true;
  return !!($('#kw') || KE || document.querySelector('.pv, .vwin, [role="dialog"]:not([hidden])'));
}
async function trArGo(){
  const v = trArView(); if (!v || trArBusy()) return;
  TR_RUN = true; TR_AT = Date.now();
  const hash = location.hash, kid = v === 'k' ? decodeURIComponent(hash.split('/')[1] || '') : '';
  try {
    const [p, k] = await Promise.all([api('trPulpit'), kid ? api('trKlient', kid) : null]);
    TR_RUN = false;
    if (location.hash !== hash || trArBusy()) return;           // w międzyczasie zmiana widoku albo wpisywanie: następnym razem
    PUL = p; PUL_T = Date.now(); if (kid && k) CK[kid] = k;
    const y = window.scrollY; route(); if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
  } catch (e) { /* bez sieci albo wygasłe logowanie: zwykłe działania panelu to pokażą */ }
  finally { TR_RUN = false; }
}
setInterval(() => { if (Date.now() - TR_AT >= TR_AR) trArGo(); }, 5000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - TR_AT > 5000) { TR_TOUCH = 0; trArGo(); } });
function logout(){ drClear(); tokenSet(''); try { google.accounts.id.disableAutoSelect(); } catch (e) {} PUL = null; login('Wylogowano.'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && VWIN && !document.querySelector('.pv.fs') && document.querySelector('.vids.open')) { const x = document.querySelector('.vwh [data-vx]'); if (x) x.click(); } });
window.addEventListener('hashchange', () => { if (!location.hash.startsWith('#filmy')) VWIN = false; });
WIN_MQ.addEventListener('change', () => { if (location.hash.startsWith('#filmy')) route(); });
// chowanie menu (jak w Claude): wybór tylko tego urządzenia, bez danych klientów
const MZ = (() => { try { return localStorage.getItem('tr_menu') === '0'; } catch (e) { return false; } })();
function menuSet(off){ document.body.classList.toggle('mz', off); try { localStorage.setItem('tr_menu', off ? '0' : '1'); } catch (e) {} (off ? $('#mopen') : $('#mtg')).focus(); }
document.body.classList.toggle('mz', MZ);
$('#mtg').onclick = () => menuSet(true); $('#mopen').onclick = () => menuSet(false);
$('#recalc').onclick = recalc; $('#recalc-m').onclick = recalc; $('#logout').onclick = logout;
function alertBox(e){ const d = document.createElement('div'); d.className = 'card err'; d.textContent = e.message; $('#main').prepend(d); setTimeout(() => d.remove(), 6000); }

/* ---------- małe wykresy SVG ---------- */
function spark(vals, w = 72, h = 26){
  const v = vals.map(x => x === null || x === undefined ? NaN : x), ok = v.filter(isFinite);
  if (ok.length < 2) return '<span class="muted">–</span>';
  const mx = Math.max(...ok), mn = Math.min(...ok), pts = [];
  v.forEach((x, i) => { if (isFinite(x)) pts.push((i * w / (v.length - 1)).toFixed(1) + ',' + (h - 3 - (x - mn) / (mx - mn || 1) * (h - 6)).toFixed(1)); });
  return '<svg class="spk" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="var(--primary)" stroke-width="2" points="' + pts.join(' ') + '"/></svg>';
}
function line(pts, label){
  if (pts.length < 2) return '<p class="muted">Za mało wyników na wykres.</p>';
  const w = 360, h = 140, vs = pts.map(p => p.v), mx = Math.max(...vs), mn = Math.min(...vs);
  const X = i => 16 + i * (w - 32) / (pts.length - 1), Y = v => h - 24 - (v - mn) / (mx - mn || 1) * (h - 56);
  const last = pts[pts.length - 1];
  return '<svg class="ch" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(label) + '"><polyline fill="none" stroke="var(--primary)" stroke-width="2.5" points="' +
    pts.map((p, i) => X(i).toFixed(1) + ',' + Y(p.v).toFixed(1)).join(' ') + '"/>' +
    pts.map((p, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (p.pr ? 4 : 2.5) + '" fill="' + (p.pr ? 'var(--accent)' : 'var(--primary)') + '"/>').join('') +
    '<text x="' + (w - 16) + '" y="' + Math.max(12, Y(last.v) - 10).toFixed(1) + '" text-anchor="end">' + esc(fmt1(last.v)) + ' kg</text>' +
    '<text x="16" y="' + (h - 4) + '">' + esc(dm(pts[0].date)) + '</text><text x="' + (w - 16) + '" y="' + (h - 4) + '" text-anchor="end">' + esc(dm(last.date)) + '</text></svg>';
}
function bars(rows, label){
  const w = 360, h = 140, mx = Math.max(1, ...rows.map(r => r.v)), bw = (w - 32) / rows.length;
  return '<svg class="ch" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(label) + '">' + rows.map((r, i) => {
    const bh = r.v / mx * (h - 44); return '<rect x="' + (16 + i * bw + 3).toFixed(1) + '" y="' + (h - 20 - bh).toFixed(1) + '" width="' + (bw - 6).toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="3" fill="' + (i === rows.length - 1 ? 'var(--accent)' : 'var(--h2)') + '"/>'; }).join('') +
    '<text x="16" y="' + (h - 4) + '">' + esc(dm(rows[0].week)) + '</text><text x="' + (w - 16) + '" y="' + (h - 4) + '" text-anchor="end">ten tydz.</text>' +
    '<text x="' + (w - 16) + '" y="14" text-anchor="end">' + esc(fmt1(rows[rows.length - 1].v / 1000)) + ' t</text></svg>';
}

/* ---------- pulpit ---------- */
const lvOf = c => c.red > 0 ? 'lv-bad' : c.urg > 0 ? 'lv-warn' : 'lv-ok';
const agoTxt = c => c.ago === null || c.ago === undefined || c.ago === '' ? 'brak' : c.ago === 0 ? 'dziś' : c.ago === 1 ? 'wczoraj' : c.ago + ' dni temu';
const stLv = s => /dużo/.test(s) ? 'lv-bad' : /uwaga|lekko/.test(s) ? 'lv-warn' : /OK/.test(s) ? 'lv-ok' : '';
function frac(s){ const m = /^(\d+)\/(\d+)$/.exec(String(s || '')); return m ? [+m[1], +m[2]] : [0, 0]; }
function head(eb, title, tools){ return '<div class="top"><div><div class="eb">' + eb + '</div><h1>' + esc(title) + '</h1></div><div class="tools">' + (tools || '') + '</div></div>'; }
/** aplikacja klienta w trybie trenera („Prowadź trening”): ?prowadz=<klient_id>, opcjonalnie &j=<tydzień>|<jednostka> */
/** para: ?a=<klient>&b=<klient> (bez nich wybór), d = klienci z „Dziś trenują” na górze wyboru */
const paraHref = (ids, today) => './para.html?' + ['a', 'b'].map((k, i) => ids[i] ? k + '=' + encodeURIComponent(ids[i]) : '').concat(today && today.length ? ['d=' + today.map(encodeURIComponent).join(',')] : []).filter(Boolean).join('&');
const liveHref = (id, week, day) => './?prowadz=' + encodeURIComponent(id) + (week ? '&j=' + encodeURIComponent(week + '|' + day) : '');
const go = (href, t, cls) => '<a class="sb' + (cls ? ' ' + cls : '') + '" href="' + href + '">' + t + '</a>';
const kHref = (id, tab) => '#k/' + encodeURIComponent(id) + (tab ? '/' + tab : '');
const plN = (n, one, few, many) => n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many;
const DOWL = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
/** sygnał „zaległe: B (tydz. od 11.12), A 15.12” z Przeglądu → {n: ile treningów, weeks: poniedziałki (RRRR-MM-DD) od najstarszego} */
function lateWeeks(t, today){
  const ds = [...t.matchAll(/ (?:\(tydz\. od )?(\d\d)\.(\d\d)\)?(?=, |$)/g)].map(m => { const d = today.slice(0, 4) + '-' + m[2] + '-' + m[1]; return d > today ? (+today.slice(0, 4) - 1) + d.slice(4) : d; });   // sygnał nie ma roku
  return { n: ds.length, weeks: [...new Set(ds.map(TL.mondayOf))].sort() };
}
/** „Wymaga uwagi” na ekranie Dziś: czerwone sygnały, filmy bez komentarza, bloki do zamknięcia, koniec planu (odpowiedzi klientów: osobna karta pod spodem) */
function todoItems(){
  const out = [];
  const dy = PUL.dysk; if (dy && dy.low) out.push({ k: 'sig', o: 0, lv: 'lv-bad', t: 'Na Dysku zostało ' + gb(dy.free) + ' GB', d: 'pełny Dysk = filmy i kopie przestają się zapisywać', a: go('#ustawienia/dane', 'Sprawdź') });
  PUL.clients.forEach(c => c.signals.filter(s => s.lv === 'bad').forEach(s => out.push({ k: 'sig', o: 0, lv: 'lv-bad', id: c.id, t: c.name + ': ' + s.t, d: 'czerwony sygnał', a: go(kHref(c.id), 'Otwórz') })));
  // okno tygodnia (Plan.okno): za mało dni na resztę, długa przerwa, niezrobione po niedzieli → kalendarz tygodnia, tam Pomiń / przeciągnij
  PUL.clients.forEach(c => c.signals.filter(x => x.lv === 'warn' && /^okno tygodnia:|dni bez treningu \(okno|^zaległe:.*\(tydz\. od/.test(x.t)).forEach(x => {
    const late = /^zaległe:/.test(x.t), l = late ? lateWeeks(x.t, PUL.today) : null, gap = /^(\d+ dni bez treningu) \(okno (.+)\)$/.exec(x.t);
    out.push({ k: 'sig', o: 1, lv: 'lv-warn', id: c.id, t: c.name + ': ' + (late ? 'niezrobione z okna tygodnia' : x.t.replace(/^okno tygodnia: /, 'zostały ')),
      s: late ? l.n + ' ' + plN(l.n, 'niezrobiony trening', 'niezrobione treningi', 'niezrobionych treningów') : gap ? gap[1] : '',
      d: late ? (l.weeks.length === 1 ? 'tydzień od ' : 'tygodnie od ') + l.weeks.map(dm).join(', ') + ' · pomiń albo przenieś' : gap ? 'w tym tygodniu zrobione ' + gap[2] : 'do końca tego tygodnia',
      a: go(late ? '#kalendarz/' + l.weeks[0] : '#kalendarz', late ? 'Zdecyduj' : 'Kalendarz') }); }));
  const nv = {}; PUL.videos.filter(v => !v.kom).forEach(v => { (nv[v.id] = nv[v.id] || []).push(v); });
  PUL.clients.forEach(c => { const v = nv[c.id]; if (!v) return;
    const ex = [...new Set(v.map(x => x.ex))], od = v.map(x => x.at).sort()[0];
    out.push({ k: 'film', o: 1, lv: 'lv-warn', id: c.id, t: c.name + ': ' + v.length + ' ' + plN(v.length, 'film', 'filmy', 'filmów') + ' bez komentarza', d: ex.slice(0, 2).join(', ') + (ex.length > 2 ? ' i inne' : '') + ' · od ' + dowDm(od), a: go('#filmy/' + encodeURIComponent(c.id), 'Filmy') }); });
  PUL.clients.forEach(c => { const k = c.pkg; if (!k) return;   // pakiet treningów: kończy się, wygasa albo trening poza pakietem
    const ref = go(kHref(c.id), 'Pakiet'), info = 'kupiony ' + dm(k.from) + (k.to ? ' · ważny do ' + dm(k.to) : '');
    if (k.left < 0) out.push({ k: 'pkg', o: 0, lv: 'lv-bad', id: c.id, t: c.name + ': ' + -k.left + ' ' + plN(-k.left, 'trening', 'treningi', 'treningów') + ' poza pakietem', d: 'pakiet ' + k.n + ' wykorzystany · czas na nowy', a: ref });
    else if (k.left === 0) out.push({ k: 'pkg', o: 2, lv: 'lv-warn', id: c.id, t: c.name + ': pakiet wykorzystany', d: 'wszystkie ' + k.n + ' treningów · ' + info, a: ref });
    else if (k.to && k.to < PUL.today) out.push({ k: 'pkg', o: 2, lv: 'lv-warn', id: c.id, t: c.name + ': pakiet wygasł ' + dm(k.to), d: 'niewykorzystane: ' + k.left + ' z ' + k.n, a: ref });
    else if (k.left <= PKG_LOW) out.push({ k: 'pkg', o: 2, lv: 'lv-warn', id: c.id, t: c.name + ': ' + (k.left === 1 ? 'został 1 trening' : 'zostały ' + k.left + ' treningi') + ' z pakietu', d: info, a: ref });
    else if (k.to && k.to <= TL.addDays(PUL.today, PKG_DAYS)) out.push({ k: 'pkg', o: 2, lv: 'lv-warn', id: c.id, t: c.name + ': pakiet ważny do ' + dowDm(k.to), d: 'zostało ' + k.left + ' z ' + k.n + ' treningów', a: ref }); });
  (PUL.agent || []).filter(x => x.pilne).forEach(x => out.push({ k: 'sig', o: 0, lv: 'lv-bad', id: x.id, t: x.name + ': ' + (AG_TEMAT[x.typ] || 'zgłoszenie') + ' od asystenta AI',
    d: x.text + ' · ' + dowDm(x.at), a: '<button class="sb" type="button" data-asygo>Otwórz</button>' }));   // Agent.gs: czerwona flaga od bota; reszta spraw w karcie „Od asystenta AI” (asyCard)
  PUL.blocks.forEach(b => out.push({ k: 'blok', o: 3, lv: 'lv-warn', id: b.id, t: b.name + ': blok ' + b.block + ' do zamknięcia', d: (b.to < PUL.today ? 'skończył się ' : 'kończy się ') + dowDm(b.to) + ' · brak wniosków', a: go(kHref(b.id, 'bloki'), 'Zamknij') }));
  PUL.clients.forEach(c => { if ((c.signals || []).some(x => /^w kolejce bez daty/.test(x.t))) out.push({ k: 'blok', o: 4, lv: 'lv-warn', id: c.id, t: c.name + ': ' + (c.queue === 1 ? 'został 1 trening' : 'zostały ' + c.queue + ' treningi') + ' bez daty', d: 'plan bez dat kończy się · czas na kolejny blok', a: go(kHref(c.id, 'bloki'), 'Następny') }); });   // Code.gs PRZ.queue
  PUL.clients.forEach(c => { if (c.planLeft !== null && c.planLeft >= 0 && c.planLeft <= 7) out.push({ k: 'blok', o: 4, lv: 'lv-warn', id: c.id, t: c.name + ': plan kończy się ' + (c.planLeft === 0 ? 'dziś' : 'za ' + c.planLeft + ' ' + plN(c.planLeft, 'dzień', 'dni', 'dni')), d: 'czas na kolejny blok', a: go(kHref(c.id, 'bloki'), 'Następny') }); });
  return out.sort((a, b) => a.o - b.o);
}
/* ---------- Dziś w kajecie (4.12, docs/wyglad.md „Kajet”): post-ity „Dziś na sali”, „Do zrobienia” do odhaczenia, „Odpisali” na karteczkach ---------- */
/* odhaczone sprawy „Do zrobienia”: na serwerze (trPulpit.odhaczone, trOdhacz → właściwość TR_ODHACZ); CHKP = wysłane, jeszcze bez odpowiedzi */
const CHKP = {};
let CHKN = 0;
const chk = k => k in CHKP ? CHKP[k].on : !!(PUL && (PUL.odhaczone || []).includes(k));
async function chkSet(k, on){
  const n = ++CHKN; CHKP[k] = { on, n }; renderDzis();
  try { const r = await api('trOdhacz', k, on, dzNotes().map(x => x.key)); if (PUL && CHKP[k] && CHKP[k].n === n) PUL.odhaczone = (PUL.odhaczone || []).filter(x => x !== k).concat((r.odhaczone || []).includes(k) ? [k] : []); }   // tylko ta sprawa: odpowiedzi wracają w różnej kolejności
  catch (e) { if (e.auth) return guard(Promise.reject(e)).catch(() => {}); if ($('.todo2')) alertBox(new Error('Nie zapisałem odhaczenia: ' + e.message)); }
  finally { if (CHKP[k] && CHKP[k].n === n) delete CHKP[k]; }
  if ($('.todo2')) renderDzis();
}
const DZ_ICO = { Filmy: 'play', Pakiet: 'warn', 'Następny': 'cal', Bloki: 'folder', Sesja: 'reply', Film: 'play', Otwórz: 'list', Zamknij: 'folder', Kalendarz: 'cal', Zdecyduj: 'cal', Sprawdź: 'warn' };
/** akcja sprawy jako ikona w kółku z podpisem (link „sb” z todoItems / Odpisali) */
const dzIco = a => a.replace(/>([^<>]+)<\/(a|button)>$/, (m, t, tag) => DZ_ICO[t.trim()] ? '>' + ik(DZ_ICO[t.trim()]) + '<span>' + t + '</span></' + tag + '>' : m).replace('class="sb"', 'class="sb szic"');
/** „Do zrobienia”: sprawy z todoItems jako lista do odhaczenia, bloki do zamknięcia zebrane w jedną linię.
   key = zapisane odhaczenie na serwerze (z pełnego zdania t.t, nie zmieniaj); g / n = grupa (klient) i jej nagłówek; txt = zdanie bez imienia. */
function dzNotes(){
  const td = todoItems(), bl = td.filter(t => t.k === 'blok' && /do zamknięcia/.test(t.t)), up = s => s.charAt(0).toUpperCase() + s.slice(1);
  const nm = t => (/^([^:]+):/.exec(t.t) || [])[1] || '';
  const out = td.filter(t => !bl.includes(t)).map(t => { const n = nm(t);
    return { key: t.k + '|' + t.t, g: t.id ? 'k|' + t.id : 'dysk', n: n || 'Dysk', txt: up(t.s || (n ? t.t.slice(n.length + 2) : t.t)), d: t.d, a: t.a, bad: t.lv === 'lv-bad' }; });
  if (bl.length) { const cnt = {}; bl.forEach(t => { const n = nm(t); cnt[n] = (cnt[n] || 0) + 1; });
    out.push({ key: 'blok|' + bl.length, g: 'bloki', n: 'Bloki', txt: 'Zamknąć ' + bl.length + ' ' + plN(bl.length, 'blok', 'bloki', 'bloków'), d: Object.entries(cnt).map(([n, k]) => n + (k > 1 ? ' ×' + k : '')).join(', '), a: go('#bloki', 'Bloki') }); }
  return out;
}
/** sprawy zebrane po kliencie; grupa stoi tam, gdzie jej najpilniejsza sprawa (dzNotes jest już wg pilności) */
function dzGroups(ns){
  const g = new Map(); ns.forEach(n => { if (!g.has(n.g)) g.set(n.g, []); g.get(n.g).push(n); });
  return [...g.values()].map(a => '<div class="ckg"><h3>' + esc(a[0].n) + '</h3>' + a.map(dzRow).join('') + '</div>').join('');
}
function dzRow(n){
  const on = chk(n.key);
  return '<div class="ck' + (on ? ' on' : '') + (n.bad ? ' bad' : '') + '"><button type="button" class="box" data-ck="' + esc(n.key) + '" aria-pressed="' + on + '" aria-label="' + esc('Odhacz: ' + n.n + ', ' + n.txt) + '"></button><div class="tx"><span>' + esc(n.txt) + '</span><small>' + esc(n.d) + '</small></div>' + dzIco(n.a) + '</div>';
}
/** post-it „Dziś na sali” w kolorze klienta; główny „Prowadź” tylko przy pierwszej niezrobionej (w trakcie są na górze) */
function dzPost(u, lead){
  const i = String(u.title).indexOf(':'), h = i > 0 ? u.title.slice(0, i) : u.title, r = i > 0 ? u.title.slice(i + 1).trim() : '';
  const c = PUL.clients.find(x => x.id === u.id) || {};
  const st = [u.st === 'live' ? 'trwa · ' + u.done + ' z ' + u.sets + ' serii' : u.st === 'done' ? 'zrobione' + (u.min ? ', ' + pl(u.min) + ' min' : '') + (u.rpe !== null && u.rpe !== undefined ? ', RPE ' + pl(u.rpe) : '') : u.ex + ' ' + plN(u.ex, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń'),
    c.pkg ? 'pakiet ' + pkgLeft(c.pkg) : ''].filter(Boolean).join(' · ');
  const bar = u.st === 'live' && u.sets ? '<i class="pb"><i style="width:' + Math.min(100, Math.round(100 * u.done / u.sets)) + '%"></i></i>' : '';
  const act = u.st === 'done' ? go(kHref(u.id, 'sesje'), 'Sesja') : go(liveHref(u.id, u.week, u.day), ik('play') + ' Prowadź', lead ? 'acc' : '');
  return '<div class="r5 ' + u.st + '" data-dz="' + esc(u.id + '|' + u.week + '|' + u.day) + '" style="--c:' + kColor(u.id) + '"><i class="dec" aria-hidden="true"></i><b>' + esc(u.name) + '</b><strong>' + esc(h) + '</strong><small>' + esc(r || ' ') + '</small><span class="stc">' + st + bar + '</span>' + act + '</div>';
}
function renderDzis(){
  const ord = { live: 0, wait: 1, done: 2 }, dz = (PUL.dzis || []).slice().sort((a, b) => ord[a.st] - ord[b.st]);
  const wk = PUL.clients.reduce((a, c) => { const f = frac(c.week); return [a[0] + f[0], a[1] + f[1]]; }, [0, 0]);
  const d = new Date(PUL.today + 'T12:00:00Z'), lead = dz.findIndex(u => u.st !== 'done');
  const ids = [...new Set(dz.filter(u => u.st !== 'done').map(u => u.id))];   // para: dwóch klientów naraz w jednym oknie (para.html)
  const ns = dzNotes(), left = ns.filter(n => !chk(n.key)).length;
  const todo = '<section class="pgn todo2"><h2>Do zrobienia <small>zostało ' + left + ' z ' + ns.length + '</small></h2>' + (ns.length ? dzGroups(ns) +
    '<p class="leg"><i class="lb"></i> kliknij kwadrat, gdy sprawa jest załatwiona</p>' : '<p>Nic pilnego.</p>') + '</section>';
  const reps = (PUL.replies || []).slice(0, 4).map((r, i) => '<div class="post" style="--rot:' + (i % 2 ? 1.2 : -1) + 'deg"><b>' + esc(r.name) + '</b> odpisał' + (/a$/.test(r.name) ? 'a' : '') + ':<p>' + esc(r.text) + '</p><small>' + esc(dowDm(r.at)) + ' · ' + esc(r.title) + '</small>' +
    dzIco('<a class="sb" href="' + (r.film ? '#filmy/' + encodeURIComponent(r.id) : kHref(r.id, 'sesje')) + '"' + (r.film ? ' data-rvk="' + esc(r.file + '|' + r.set) + '"' : '') + '>' + (r.film ? 'Film' : 'Sesja') + '</a>') + '</div>').join('');
  $('#main').innerHTML = '<div class="date">' + DOWL[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MIESD[d.getUTCMonth()] + '</div>' +
    '<div class="stamp"><b>' + wk[0] + ' / ' + wk[1] + '</b><small>treningów w tym tygodniu</small></div>' +
    '<section class="pgn"><h1>Dziś na sali</h1>' + (dz.length ? '<div class="r5g">' + dz.map((u, i) => dzPost(u, i === lead)).join('') + '</div>' : '<p>Nikt nie ma dziś treningu w planie i nikt jeszcze nic nie zapisał.</p>') +
    (ids.length > 1 ? '<div class="para"><a class="b dz-para" href="' + paraHref([], ids) + '">' + ik('pair') + ' Prowadź parę</a></div>' : '') + '</section>' +
    '<div class="cols">' + todo + (reps ? '<section class="pgn rp"><h2>Odpisali</h2><div class="posts">' + reps + '</div></section>' : '') + '</div>' + asyCard();
  document.querySelectorAll('[data-ck]').forEach(b => b.onclick = () => chkSet(b.dataset.ck, !chk(b.dataset.ck)));
  document.querySelectorAll('[data-rvk]').forEach(a => a.onclick = () => { VALL = true; VSEL = a.dataset.rvk; VWIN = true; });   // skomentowany film: lista „Wszystkie”, od razu ten film
  document.querySelectorAll('[data-asygo]').forEach(b => b.onclick = () => { const c = document.getElementById('asy'); if (c) c.scrollIntoView({ behavior: calmT() ? 'auto' : 'smooth', block: 'start' }); });
  asyBind();
}
/* „Od asystenta AI” (Agent.gs trPropozycja): propozycje botów klientów do zatwierdzenia jednym kliknięciem, zgłoszenia do przeczytania.
   Stan pól (powód odmowy, „zapamiętaj”) tylko w pamięci strony: ASY[pid] = {rej, why, mem, busy, err}; ASYM = komunikat ostatniej decyzji. */
let ASY = {}, ASYM = '';
function asyItem(x){
  const st = ASY[x.pid] || {}, dis = st.busy ? ' disabled' : '', pid = esc(x.pid);
  const meta = [dowDm(x.at), x.week ? 'tydz. ' + x.week + ' · ' + x.day : '', x.date ? 'na ' + dowDm(x.date) : ''].filter(Boolean).join(' · ');
  const tag = '<span class="atag' + (x.pilne ? ' bad' : '') + '">' + esc(x.zgl ? (AG_TEMAT[x.typ] || 'zgłoszenie') : (AG_TYP[x.typ] || x.typ)) + '</span>';
  const mem = '<label class="amem"><input type="checkbox" data-asy-mem="' + pid + '"' + (st.mem ? ' checked' : '') + dis + '> Zapamiętaj jako zasadę dla tego klienta</label>';
  const what = x.typ === 'zamiana' ? '<b>' + esc(x.ex) + '</b> → <b>' + esc(x.to) + '</b> · tylko w tej jednostce' : esc(x.text);
  let act;
  if (x.zgl) act = '<div class="row2"><button class="b p" type="button" data-asy-read="' + pid + '"' + dis + '>' + (st.busy ? 'Zapisuję…' : '✓ Przeczytane') + '</button>' + go(kHref(x.id), 'Karta klienta') + '</div>';
  else if (st.rej) act = '<label class="legend" for="asy-why-' + pid + '">Powód odmowy (asystent przekaże klientowi)</label><textarea class="awhy" id="asy-why-' + pid + '" data-asy-why="' + pid + '" rows="2" maxlength="300"' + dis + '>' + esc(st.why || '') + '</textarea>' + mem +
    '<div class="row2"><button class="b p" type="button" data-asy-nogo="' + pid + '"' + dis + '>' + (st.busy ? 'Zapisuję…' : 'Odrzuć i wyślij powód') + '</button><button class="cp" type="button" data-asy-cancel="' + pid + '"' + dis + '>Anuluj</button></div>';
  else act = mem + '<div class="row2"><button class="b p" type="button" data-asy-ok="' + pid + '"' + dis + '>' + (st.busy ? 'Zapisuję…' : x.typ === 'trening' ? '✓ Zgoda' : '✓ Zatwierdź i zmień plan') + '</button>' +
    '<button class="cp" type="button" data-asy-no="' + pid + '"' + dis + '>Odrzuć…</button></div>' + (x.typ === 'trening' ? '<p class="legend">Plan bez zmian: klient zapisze ten trening sam, gdy go zrobi.</p>' : '');
  return '<div class="api" data-asy="' + pid + '"><div class="aph"><a href="' + kHref(x.id) + '"><b>' + esc(x.name) + '</b></a><span class="muted">' + esc(meta) + '</span>' + tag + '</div>' +
    '<p class="apw">' + what + '</p>' + (x.why ? '<p class="apr">Powód klienta: „' + esc(x.why) + '”</p>' : '') + act + (st.err ? '<p class="err" role="alert">' + esc(st.err) + '</p>' : '') + '</div>';
}
/** „Zrobił sam”: zmiana planu zrobiona przez bota bez czekania (Agent.gs skroc / zamien, status „auto”), z Cofnij (trPropozycja mode cofnij) */
function asyAutoItem(x){
  const st = ASY[x.pid] || {}, dis = st.busy ? ' disabled' : '', pid = esc(x.pid);
  const meta = [dowDm(x.at.slice(0, 10)) + (x.at.length > 10 ? ' ' + mailAt(x.at).split(' ').pop() : ''), x.week ? 'tydz. ' + x.week + ' · ' + x.day : ''].filter(Boolean).join(' · ');
  return '<div class="api" data-asy="' + pid + '"><div class="aph"><a href="' + kHref(x.id) + '"><b>' + esc(x.name) + '</b></a><span class="muted">' + esc(meta) + '</span><span class="atag">' + (x.typ === 'skrot' ? 'skrócony' : 'zamiana') + '</span></div>' +
    '<p class="apw">' + esc(x.text) + '</p>' + (x.why ? '<p class="apr">Powód klienta: „' + esc(x.why) + '”</p>' : '') +
    '<div class="row2"><button class="cp" type="button" data-asy-undo="' + pid + '"' + dis + '>' + (st.busy ? 'Cofam…' : st.sure ? 'Na pewno cofnąć?' : ik('undo') + ' Cofnij') + '</button></div>' +
    (st.err ? '<p class="err" role="alert">' + esc(st.err) + '</p>' : '') + '</div>';
}
function asyCard(){
  const list = PUL.agent || [], odrz = PUL.agentOdrz || [], auto = PUL.agentAuto || [];
  if (!list.length && !odrz.length && !auto.length && !ASYM) return '';
  return '<div class="card asy" id="asy"><h2>Od asystenta AI · ' + list.length + '</h2>' + (ASYM ? '<p class="saved" role="status">' + esc(ASYM) + '</p>' : '') +
    (list.length ? list.map(asyItem).join('') : '<p class="muted">Nic nie czeka na decyzję.</p>') +
    (auto.length ? '<div class="sec asec">Zrobił sam · 7 dni</div>' + auto.map(asyAutoItem).join('') : '') +
    (odrz.length ? '<details class="aodrz"><summary class="muted">Odrzucone przez serwer · ' + odrz.length + '</summary><ul>' + odrz.map(r => '<li><b>' + esc(r.name) + '</b>, ' + esc(dowDm(r.at)) + ': ' + esc(r.text) + (r.uwaga ? ' <span class="muted">· ' + esc(r.uwaga) + '</span>' : '') + '</li>').join('') + '</ul></details>' : '') +
    '<p class="legend">Bot dostaje Twoje ostatnie decyzje u klienta (z powodem), więc nie proponuje drugi raz tego samego. „Zapamiętaj” dopisuje decyzję do ograniczeń klienta.</p></div>';
}
function asyBind(){
  const re = () => { const el = document.getElementById('asy'), h = asyCard(); if (el) { if (h) el.outerHTML = h; else el.remove(); asyBind(); } };
  const st = pid => ASY[pid] = ASY[pid] || {};
  const send = async (pid, mode) => {
    const s = st(pid), x = (mode === 'cofnij' ? PUL.agentAuto || [] : PUL.agent || []).find(a => a.pid === pid); if (!x || s.busy) return;
    if (mode === 'nie' && !String(s.why || '').trim()) { s.err = 'Napisz powód: asystent przekaże go klientowi.'; return re(); }
    s.busy = true; s.err = ''; re();
    try {
      const r = await guard(api('trPropozycja', pid, { mode, why: mode === 'nie' ? s.why : '', zasada: !!s.mem && mode !== 'czytane' && mode !== 'cofnij' }));
      if (mode === 'cofnij') PUL.agentAuto = PUL.agentAuto.filter(a => a.pid !== pid); else PUL.agent = PUL.agent.filter(a => a.pid !== pid);
      delete ASY[pid];
      ASYM = x.name + ': ' + (mode === 'tak' ? (r.rows ? 'zatwierdzone, plan zmieniony' : 'zgoda zapisana') : mode === 'nie' ? 'odrzucone, powód pójdzie do klienta' : mode === 'cofnij' ? 'cofnięte, plan jak przed zmianą' : 'zgłoszenie przeczytane') +
        (r.memo ? ' · dopisane do ograniczeń' : '') + (r.memoErr ? ' · nie dopisano do ograniczeń: ' + r.memoErr : '') + '.';
      if (mode === 'czytane' && x.pilne) return renderDzis();   // czerwona flaga znika też z „Wymaga uwagi”
    } catch (e) { s.busy = false; s.sure = false; s.err = e.auth ? '' : e.message; }
    re();
  };
  document.querySelectorAll('[data-asy-undo]').forEach(b => b.onclick = () => { const s = st(b.dataset.asyUndo); if (!s.sure) { s.sure = true; s.err = ''; return re(); } send(b.dataset.asyUndo, 'cofnij'); });   // drugie dotknięcie
  document.querySelectorAll('[data-asy-ok]').forEach(b => b.onclick = () => send(b.dataset.asyOk, 'tak'));
  document.querySelectorAll('[data-asy-read]').forEach(b => b.onclick = () => send(b.dataset.asyRead, 'czytane'));
  document.querySelectorAll('[data-asy-nogo]').forEach(b => b.onclick = () => send(b.dataset.asyNogo, 'nie'));
  document.querySelectorAll('[data-asy-no]').forEach(b => b.onclick = () => { st(b.dataset.asyNo).rej = true; st(b.dataset.asyNo).err = ''; re(); const t = document.querySelector('[data-asy-why="' + b.dataset.asyNo + '"]'); if (t) t.focus(); });
  document.querySelectorAll('[data-asy-cancel]').forEach(b => b.onclick = () => { const s = st(b.dataset.asyCancel); s.rej = false; s.err = ''; re(); });
  document.querySelectorAll('[data-asy-why]').forEach(t => t.oninput = () => { st(t.dataset.asyWhy).why = t.value; });
  document.querySelectorAll('[data-asy-mem]').forEach(c => c.onchange = () => { st(c.dataset.asyMem).mem = c.checked; });
}
const BLOKI_ICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 10h16M10 10v10"/></svg>';
/** „Więcej” (telefon): bloki, ustawienia, mój trening, przeliczenie, wylogowanie */
function renderWiecej(){
  const ic = n => { const e = document.querySelector('aside a[data-v="' + n + '"] svg, #' + n + ' svg'); return e ? e.outerHTML : n === 'bloki' ? BLOKI_ICO : ''; };
  $('#main').innerHTML = head('Panel trenera', 'Więcej') + '<div class="pg"><div class="card mo">' +
    '<a href="#biblioteka">' + ic('biblioteka') + 'Biblioteka<small>ćwiczenia bez filmu, szablony</small></a>' +
    '<a href="#rozliczenia">' + ic('rozliczenia') + 'Rozliczenia<small>prowadzone treningi, pakiety</small></a>' +
    '<a href="#bloki">' + ic('bloki') + 'Bloki do zamknięcia<em>' + (PUL.blocks.length || '') + '</em></a>' +
    '<a href="#ustawienia">' + ic('set') + 'Ustawienia</a>' +
    '<a href="#pomoc">' + ic('hlp') + 'Pomoc<small>gesty, skróty, Prowadź, Claude</small></a>' +
    '<a href="./">' + ic('mine') + 'Mój trening ›</a>' +
    '<button type="button" id="recalc-w">' + $('#recalc-m svg').outerHTML + 'Przelicz dane teraz<small>' + esc($('#at').textContent) + '</small></button>' +
    '<button type="button" id="logout-w"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H6a2 2 0 00-2 2v10a2 2 0 002 2h4M15 8l4 4-4 4M19 12H9"/></svg>Wyloguj</button></div></div>';
  $('#recalc-w').onclick = recalc; $('#logout-w').onclick = logout;
}
/** odpowiedź klienta na komentarz trenera (Log / Sesje odpowiedz_klienta), pokazywana pod komentarzem */
const repBox = (text, at, name) => text ? '<div class="rep"><div class="eb">' + ik('reply') + ' ' + esc(name || 'Klient') + ' odpowiada' + (at ? ' · ' + esc(dowDm(String(at).slice(0, 10))) : '') + '</div><p>' + esc(text) + '</p></div>' : '';
/* ---------- filmy ---------- */
/* ---------- filmy: własny odtwarzacz (film z Drive API przez bilet trFilm) i komentarz z sekundą (trKomentarzFilm) ---------- */
const FPS = 30;                                  // krok „klatka” (filmy z telefonu: zwykle 30 kl./s)
const FT = { token: '', exp: 0 };                // bilet Google do pobrania filmu, tylko w pamięci strony
const FB = {};                                   // plik → {st: 'load'|'ok'|'err', mode: 'sw'|'blob', url, size, mime, pct, err}; pobrane w całości: najwyżej 4
const FBQ = [];
const KF = {};                                   // seria → szkic komentarza (tylko w pamięci strony)
const KEEP = {};                                 // seria skomentowana w tej sesji: zostaje na liście „Bez komentarza”
let VSPD = 1, VLOOP = true, RYSON = false;      // RYSON: tryb „✎ Rysuj” w odtwarzaczu (rysunki trenera, web/rys.js)
const vKey = v => v.file + '|' + v.set;
const tFmt = (s, tenth) => { s = Math.max(0, s || 0); if (tenth) s = Math.round(s * 10) / 10; const m = Math.floor(s / 60), x = s - m * 60; return m + ':' + (tenth ? (x < 10 ? '0' : '') + x.toFixed(1).replace('.', ',') : String(Math.floor(x)).padStart(2, '0')); };
const komTimes = t => String(t || '').split('\n').map(l => /^\s*(\d{1,2}):([0-5]\d)(?:[.,](\d))?\b/.exec(l)).filter(Boolean).map(m => Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 10 : 0));
async function filmToken(force){
  if (!force && FT.token && FT.exp > Date.now() + 60000) return FT.token;
  const r = await guard(api('trFilm')); FT.token = r.token; FT.exp = r.exp || Date.now() + 45 * 60000; return FT.token;
}
const DRV = (file, q) => 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file) + '?' + q;
// Dysk wydaje treść filmu tylko z biletem w nagłówku (bilet w adresie odrzuca), a <video> nagłówka nie wyśle.
// Dlatego: z service workerem <video> gra od razu z adresu na tej stronie, a sw.js dokłada nagłówek i przekazuje kawałki (Range);
// bez niego (pierwsze wejście) albo gdy strumień zawiedzie, film pobiera się w całości do pamięci strony.
const fswOk = () => !!(navigator.serviceWorker && navigator.serviceWorker.controller);
const filmUrl = file => { const f = FB[file] || {}; return f.mode === 'sw' ? 'film-strumien/' + encodeURIComponent(file) + '?t=' + encodeURIComponent(FT.token) : f.url || ''; };
async function filmGet(file, q, extra, signal){
  const go = async force => fetch(DRV(file, q), { headers: Object.assign({ Authorization: 'Bearer ' + await filmToken(force) }, extra || {}), signal });
  let r = await go(); if (r.status === 401) r = await go(true); return r;
}
async function filmWhy(r){                                   // powód odmowy Dysku słowami, z kodem do zgłoszenia
  let why = ''; try { const j = await r.json(); why = (((j.error || {}).errors || [])[0] || {}).reason || (j.error || {}).message || ''; } catch (e) {}
  return r.status === 404 ? 'Filmu nie ma już na Dysku.' : 'Dysk nie oddał filmu (' + r.status + (why ? ', ' + why : '') + ').';
}
async function filmLoad(file, redraw, blob){
  const f = FB[file];
  if (!blob && f && (f.st === 'ok' || f.st === 'load')) return;
  const prev = f || {};
  FB[file] = { st: 'load', pct: 0, size: prev.size || 0, mime: prev.mime || '' }; redraw();
  try {
    if (!prev.size) { const r = await filmGet(file, 'fields=size,mimeType'); if (!r.ok) throw new Error(await filmWhy(r));
      const m = await r.json().catch(() => ({})); FB[file].size = Number(m.size) || 0; FB[file].mime = m.mimeType || ''; }
    if (!blob && fswOk()) { FB[file] = Object.assign(FB[file], { st: 'ok', mode: 'sw' }); return redraw(); }
    const r = await filmGet(file, 'alt=media');
    if (!r.ok) throw new Error(await filmWhy(r));
    const len = Number(r.headers.get('Content-Length')) || FB[file].size, parts = [];
    if (r.body && r.body.getReader) { const rd = r.body.getReader(); let got = 0, last = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length;
        if (len && Date.now() - last > 150) { last = Date.now(); FB[file].pct = Math.round(got / len * 100); const b = document.querySelector('.pv[data-file="' + CSS.escape(file) + '"] .ld b'); if (b) b.style.width = FB[file].pct + '%'; } } }
    else parts.push(new Uint8Array(await r.arrayBuffer()));
    FB[file] = Object.assign(FB[file], { st: 'ok', mode: 'blob', url: URL.createObjectURL(new Blob(parts, { type: r.headers.get('Content-Type') || FB[file].mime || 'video/mp4' })) });
    FBQ.push(file); while (FBQ.length > 4) { const o = FBQ.shift(); if (o !== file && FB[o] && FB[o].url) { URL.revokeObjectURL(FB[o].url); delete FB[o]; } }
  } catch (e) { if (e.auth) { delete FB[file]; return; } FB[file] = { st: 'err', err: e instanceof TypeError ? 'Nie udało się połączyć z Dyskiem (' + e.message + '). Sprawdź internet i spróbuj ponownie.' : e.message || 'Nie udało się połączyć z Dyskiem.', size: FB[file] && FB[file].size }; }
  redraw();
}
/* Porównanie dwóch filmów obok siebie (3.12.2026, docs/zmiany/2026-12-03-porownanie-filmow.md): „Porównaj” w odtwarzaczu → wybór
 * innego filmu tego klienta i ćwiczenia (TL.cmpCands: domyślnie poprzedni trening) → dwa filmy obok siebie (iPad w pionie: jeden nad
 * drugim). Wspólna oś czasu liczona od startu każdego filmu (CMP.s, „Wyrównaj start”); mały pasek pod każdym filmem przesuwa tylko ten
 * film. Lewy film prowadzi, prawy jest poprawiany co klatkę (requestVideoFrameCallback), bo Safari rozjeżdża dwa filmy puszczone razem.
 * Nic nie zapisuje; stan tylko w pamięci strony. */
const CMP = { on: false, pick: false, a: '', b: '', flip: false, t: 0, s: {} };
const cmpLight = v => ({ L: '🟢 lekko', S: '🟡 średnio', W: '🔴 ciężko', X: '✖ nieudana' })[v.ocena && /^[LSWX]$/.test(v.ocena) ? v.ocena : TL.lightOf(v.rpe, v.typ)] || '–';
const cmpWhat = v => (v.kg !== '' ? pl(v.kg) + ' kg × ' : '') + esc(v.reps);
function cmpPickHtml(v){
  const c = TL.cmpCands(PUL.videos, v);
  return '<div class="cmpk" id="cmpk"><div class="row2"><h3>Porównaj z…</h3><span class="sp"></span><button class="b q" type="button" data-cmpx>Anuluj</button></div>' +
    '<div class="cmpl" role="radiogroup" aria-label="Drugi film">' + c.map(x => '<button class="cmpi" type="button" role="radio" data-cmpb="' + esc(vKey(x.v)) + '" aria-checked="' + (vKey(x.v) === CMP.b) + '"><b>' + esc(dowDm(x.v.at)) + ' · seria ' + esc(x.v.set) + ' · ' + cmpWhat(x.v) + '</b>' +
      '<span>' + cmpLight(x.v) + ' · tydz. ' + esc(x.v.week) + ' ' + esc(x.v.day) + (x.v.komT ? ' · Twoja uwaga: „' + esc(TL.komShared(x.v.komT).split('\n')[0].slice(0, 40)) + '”' : '') + '</span>' + (x.tag ? '<em>' + esc(x.tag) + '</em>' : '') + '</button>').join('') + '</div>' +
    '<p class="hint">Filmy tego klienta i ćwiczenia z ostatnich 14 dni.</p><p class="row2"><button class="b p" type="button" id="cmp-go"' + (CMP.b ? '' : ' disabled') + '>' + ik('side') + ' Porównaj obok siebie</button></p></div>';
}
function cmpPickBind(v, redraw){
  const k = $('#cmpk'); if (!k) return;
  k.querySelectorAll('[data-cmpb]').forEach(b => b.onclick = () => { CMP.b = b.dataset.cmpb; k.querySelectorAll('[data-cmpb]').forEach(x => x.setAttribute('aria-checked', x === b)); $('#cmp-go').disabled = false; });
  k.querySelector('[data-cmpx]').onclick = () => { CMP.pick = false; redraw(); };
  $('#cmp-go').onclick = () => { CMP.on = true; CMP.pick = false; CMP.t = 0; CMP.flip = false; RYSON = false; redraw(); };
}
function cmpHtml(a, b){
  const L = CMP.flip ? [b, a] : [a, b];
  const stage = (v, i) => { const f = FB[v.file] || { st: 'load' }, c = i ? 'cb' : 'ca';
    return '<div class="stage cst ' + c + '">' + (f.st === 'ok' ? '<video id="cv' + i + '" src="' + esc(filmUrl(v.file)) + '" playsinline muted preload="auto"></video>'
      : f.st === 'err' ? '<div class="pmsg"><b>' + esc(f.err) + '</b></div>' : '<div class="pmsg"><b>' + (f.pct ? 'Pobieram film…' : 'Łączę z Dyskiem…') + '</b><span class="ld"><b style="width:' + (f.pct || 0) + '%"></b></span></div>') +
      '<span class="ctag"><i class="' + c + '"></i>' + esc(dm(v.at)) + ' · seria ' + esc(v.set) + ' · ' + cmpWhat(v) + '</span></div>'; };
  const ok = L.every(v => FB[v.file] && FB[v.file].st === 'ok'), dis = ok ? '' : ' disabled';
  const small = (v, i) => '<div class="tl sm"><span class="cl"><i class="' + (i ? 'cb' : 'ca') + '"></i>' + esc(dm(v.at)) + '</span><div class="bar"><input type="range" id="cmr' + i + '" min="0" max="1" step="0.01" value="0" aria-label="Przesuń tylko film z ' + esc(dm(v.at)) + '"' + dis + '><span class="cst0" id="cms' + i + '"></span></div><span id="cmt' + i + '">–</span></div>';
  const row = (t, f) => '<tr><th scope="row">' + t + '</th>' + L.map(f).map(x => '<td>' + x + '</td>').join('') + '</tr>';
  const vbt = L.some(v => v.vbt !== undefined && v.vbt !== '');
  return '<div class="card cmpv"><div class="pv cmp"><div class="cmps">' + L.map(stage).join('') + '</div><div class="ctl">' +
    '<div class="tl"><span id="cmt">0:00,0</span><div class="bar"><input type="range" id="cmr" min="0" max="1" step="0.01" value="0" aria-label="Chwila obu filmów"' + dis + '></div><span id="cmd">–</span></div>' +
    L.map(small).join('') +
    '<div class="btns"><button class="ib" type="button" data-cm="back" aria-label="Klatka wstecz"' + dis + '>‹ klatka</button><button class="ib big" type="button" data-cm="play" aria-label="Odtwarzaj oba"' + dis + '>' + ik('play') + '</button><button class="ib" type="button" data-cm="fwd" aria-label="Klatka naprzód"' + dis + '>klatka ›</button>' +
    '<div class="spd" role="group" aria-label="Prędkość">' + [[0.25, '¼×'], [0.5, '½×'], [1, '1×']].map(x => '<button class="ib" type="button" data-spd="' + x[0] + '" aria-pressed="' + (VSPD === x[0]) + '"' + dis + '>' + x[1] + '</button>').join('') + '</div>' +
    '<button class="ib" type="button" data-cm="loop" aria-pressed="' + VLOOP + '" aria-label="Pętla" title="Pętla"' + dis + '>' + ik('again') + '</button><span class="sp"></span>' +
    '<button class="ib" type="button" data-cm="sync" title="Ustaw oba filmy małymi paskami na początku powtórzenia"' + dis + '>' + ik('prev2') + ' Wyrównaj start</button><button class="ib" type="button" data-cm="swap">' + ik('swap') + ' Zamień</button><button class="ib" type="button" data-cm="x">' + ik('close') + ' Zakończ</button></div>' +
    '<p class="hint" id="cmm" role="status">Ustaw oba filmy małymi paskami (albo klatkami) na początku powtórzenia i naciśnij „Wyrównaj start”. Wspólny pasek przesuwa wtedy oba filmy.</p></div></div>' +
    '<div class="cmpt"><table><thead><tr><td></td>' + L.map((v, i) => '<th scope="col"><i class="' + (i ? 'cb' : 'ca') + '"></i>' + esc(dowDm(v.at)) + '</th>').join('') + '</tr></thead><tbody>' +
    row('Seria', v => esc(v.set) + ' · tydz. ' + esc(v.week) + ' ' + esc(v.day)) + row('Ciężar', cmpWhat) + row('Wysiłek', cmpLight) +
    (vbt ? row('Prędkość', v => v.vbt !== undefined && v.vbt !== '' ? pl(v.vbt) + ' m/s' : '–') : '') +
    row('Twoja uwaga', v => v.komT ? esc(TL.komShared(v.komT).split('\n')[0].slice(0, 80)) : '–') + '</tbody></table></div></div>';
}
function cmpLoad(a, b, redraw){
  const L = CMP.flip ? [b, a] : [a, b];
  L.forEach(v => { if (!FB[v.file]) filmLoad(v.file, redraw); });
  if (L.every(v => FB[v.file] && FB[v.file].st === 'ok')) cmpBind(L, redraw);
  const box = document.querySelector('.pv.cmp');
  box.querySelector('[data-cm="x"]').onclick = () => { CMP.on = false; redraw(); };
  box.querySelector('[data-cm="swap"]').onclick = () => { CMP.flip = !CMP.flip; redraw(); };
}
function cmpBind(L, redraw){
  const box = document.querySelector('.pv.cmp'), V = [$('#cv0'), $('#cv1')], K = L.map(vKey), r = $('#cmr'), R = [$('#cmr0'), $('#cmr1')];
  const st = i => CMP.s[K[i]] || 0, dur = i => V[i].duration || 0;
  const rng = () => TL.cmpRange(st(0), st(1), dur(0), dur(1));
  const pct = (el, x, lo, hi) => el.style.setProperty('--p', ((x - lo) / ((hi - lo) || 1) * 100) + '%');
  const draw = () => { if (!V[0].isConnected) return; const g = rng();
    if (!V[0].paused) CMP.t = V[0].currentTime - st(0);
    $('#cmt').textContent = (CMP.t < -0.05 ? '−' : '') + tFmt(Math.abs(CMP.t), true); $('#cmd').textContent = tFmt(g.hi, true);
    r.min = g.lo; r.max = g.hi; r.value = CMP.t; pct(r, CMP.t, g.lo, g.hi);
    V.forEach((x, i) => { const d = dur(i); R[i].max = d; R[i].value = x.currentTime; pct(R[i], x.currentTime, 0, d); $('#cmt' + i).textContent = tFmt(x.currentTime, true);
      const m = $('#cms' + i); m.hidden = !st(i); if (d) m.style.left = 'calc(11px + (100% - 22px) * ' + (st(i) / d) + ')'; });
    const p = box.querySelector('[data-cm="play"]'); p.innerHTML = ik(V[0].paused ? 'play' : 'pause'); p.setAttribute('aria-label', V[0].paused ? 'Odtwarzaj oba' : 'Pauza'); };
  const seek = t => { const g = rng(); CMP.t = Math.min(g.hi, Math.max(g.lo, t)); V.forEach((x, i) => { x.currentTime = st(i) + CMP.t; }); draw(); };
  // lewy film prowadzi; prawy poprawiany, gdy odjedzie o więcej niż ok. 2 klatki
  let on = false;
  const frame = () => { if (!on || !V[0].isConnected) return; const g = rng(); CMP.t = V[0].currentTime - st(0);
    if (CMP.t >= g.hi - 0.03 || V[0].ended) { if (VLOOP) { seek(g.lo); V[1].play().catch(() => {}); } else { V[0].pause(); return; } }
    else if (Math.abs(TL.cmpDrift(V[0].currentTime, V[1].currentTime, st(0), st(1))) > 0.07) V[1].currentTime = st(1) + CMP.t;
    draw(); next(); };
  const next = () => V[0].requestVideoFrameCallback ? V[0].requestVideoFrameCallback(frame) : requestAnimationFrame(frame);
  // rozmiar obrazu wpisany w piksele jak w playerBind (fit): Edge i Chromium potrafią rozciągnąć film mimo object-fit
  const fit = x => { const sg = x.parentElement, vw = x.videoWidth, vh = x.videoHeight, sw = sg.clientWidth, sh = sg.clientHeight; if (!vw || !vh || !sw || !sh) return;
    let w = sw, h = sw * vh / vw; if (h > sh) { h = sh; w = sh * vw / vh; } x.style.width = Math.round(w) + 'px'; x.style.height = Math.round(h) + 'px'; };
  // dwa filmy pionowe (zwykle z telefonu) zawsze obok siebie, także na iPadzie w pionie
  const tall = () => box.querySelector('.cmps').classList.toggle('tall', V.every(y => y.videoHeight > y.videoWidth));
  V.forEach(x => { x.playbackRate = VSPD; if (window.ResizeObserver) new ResizeObserver(() => fit(x)).observe(x.parentElement);
    x.addEventListener('loadedmetadata', () => { fit(x); tall(); if (V.every(y => y.duration > 0)) seek(CMP.t); }); x.addEventListener('seeked', draw); });
  V[0].addEventListener('play', () => { on = true; const g = rng(); if (CMP.t >= g.hi - 0.03) seek(g.lo); V[1].currentTime = st(1) + CMP.t; V[1].play().catch(() => {}); next(); draw(); });
  V[0].addEventListener('pause', () => { on = false; V[1].pause(); seek(V[0].currentTime - st(0)); });
  V.forEach((x, i) => x.addEventListener('error', () => { const f = FB[L[i].file] || {}; if (f.mode === 'sw') filmLoad(L[i].file, redraw, true); }));
  const step = n => { V[0].pause(); seek(CMP.t + n / FPS); };
  r.oninput = () => { V[0].pause(); seek(Number(r.value)); };
  // mały pasek: przesuwa tylko ten film, czyli zmienia jego start względem wspólnej osi
  R.forEach((el, i) => el.oninput = () => { V[0].pause(); V[i].currentTime = Number(el.value); CMP.s[K[i]] = Math.max(0, Number(el.value) - CMP.t); draw(); });
  box.querySelectorAll('[data-cm]').forEach(b => { const k = b.dataset.cm; if (k === 'x' || k === 'swap') return; b.onclick = () => {
    if (k === 'play') V[0].paused ? V[0].play().catch(() => {}) : V[0].pause();
    if (k === 'back') step(-1); if (k === 'fwd') step(1);
    if (k === 'loop') { VLOOP = !VLOOP; b.setAttribute('aria-pressed', VLOOP); }
    if (k === 'sync') { V[0].pause(); V.forEach((x, i) => { CMP.s[K[i]] = x.currentTime; }); CMP.t = 0; draw();
      $('#cmm').textContent = 'Wyrównane: oba filmy startują razem (' + tFmt(st(0), true) + ' i ' + tFmt(st(1), true) + '). Klatki i wspólny pasek przesuwają teraz oba.'; } }; });
  box.querySelectorAll('[data-spd]').forEach(b => b.onclick = () => { VSPD = Number(b.dataset.spd); V.forEach(x => { x.playbackRate = VSPD; }); box.querySelectorAll('[data-spd]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  PVK.v = V[0]; PVK.step = step; PVK.fs = () => {};
  if (V.every(y => y.duration > 0)) seek(CMP.t); else draw();
}
function renderFilmy(who){
  document.body.classList.remove('pvfs'); PVK.v = null; PVK.rb = null; PVK.sk = null; OM_WHO = who;
  const all = PUL.videos.filter(v => !who || v.id === who), list = VALL ? all : all.filter(v => !v.kom || KEEP[vKey(v)]);
  const hasDr = v => DR['kf|' + vKey(v)] || DR['pn|' + vKey(v)];
  if (!list.some(v => vKey(v) === VSEL)) VSEL = list.length ? vKey(list.find(hasDr) || list[0]) : '';   // po odświeżeniu najpierw film z niezapisanym szkicem
  const ix = list.findIndex(v => vKey(v) === VSEL), cur = list[ix];
  if (OMX && (!cur || OMX.k !== vKey(cur) || (WIN_MQ.matches && !VWIN))) omStop(true);   // inny film albo zamknięte okno: nagranie kończy się i czeka na wysłanie
  if (!cur || CMP.a !== vKey(cur)) CMP.on = CMP.pick = false;
  const cmpB = CMP.on ? PUL.videos.find(x => vKey(x) === CMP.b) : null; if (!cmpB) CMP.on = false;
  const what = v => (v.kg !== '' ? pl(v.kg) + ' kg × ' : '') + esc(v.reps) + (v.ocena ? ' · ocena ' + esc(v.ocena) : v.rpe !== '' ? ' · RPE ' + pl(v.rpe) : '') + (/FAIL/.test(v.typ) ? ' · nieudana' : '');
  const badge = v => (v.kom ? '<span class="new done">✓ skomentowany</span>' : '<span class="new">bez komentarza</span>') + (hasDr(v) ? '<span class="new drf">' + ik('edit') + ' szkic</span>' : '');
  const items = list.map(v => '<button class="vi" type="button" data-vk="' + esc(vKey(v)) + '" aria-current="' + (vKey(v) === VSEL) + '" style="--c:' + kColor(v.id) + '"><b>' + esc(v.name) + ' · ' + esc(v.ex) + badge(v) + '</b>' +
    '<span class="d">' + esc(dowDm(v.at)) + ' · ' + esc(v.day) + ' · seria ' + esc(v.set) + ' · ' + what(v) + '</span></button>').join('');
  const win = WIN_MQ.matches && !!items;
  const who1 = who ? (PUL.clients.find(c => c.id === who) || {}).name || who : '';
  const sw = cur && list.length > 1 ? '<div class="vsw"><button class="ib" type="button" data-vgo="-1" aria-label="Poprzedni film"' + (ix ? '' : ' disabled') + '>‹</button><div class="t"><b>Film ' + (ix + 1) + ' z ' + list.length + (cur.kom ? '' : ' · bez komentarza') + '</b><span>' + esc(cur.name) + ' · ' + esc(cur.ex) + ' · seria ' + esc(cur.set) + '</span></div><button class="ib" type="button" data-vgo="1" aria-label="Następny film"' + (ix < list.length - 1 ? '' : ' disabled') + '>›</button></div>' : '';
  const view = cmpB ? cmpHtml(cur, cmpB) : cur ? '<div class="card">' + playerHtml(cur) + '<div id="pv-om"></div>' + (CMP.pick ? cmpPickHtml(cur) : '') +
    (FB[cur.file] && FB[cur.file].st === 'ok' ? '<details class="wgtor" id="pv-tor"><summary>Tor sztangi i prędkość</summary><div id="pv-torb"></div><p class="row2" id="pv-tors" hidden><button class="b p" type="button" id="pv-torsave">Zapisz tor przy serii</button><span class="hint" id="pv-torm" role="status"></span></p></details><div id="pv-rap"></div>' +
      '<details class="wgtor szkd" id="pv-szk"' + (SKL[cur.file] && (SKL[cur.file].res || SKL[cur.file].busy) ? ' open' : '') + '><summary>Szkielet: kąt kolana i tułowia</summary><div id="pv-szkb"></div></details>' : '') +
    '<h2 class="mt14">' + esc(cur.name) + ' · ' + esc(cur.ex) + '</h2><p class="muted">' + esc(dowDm(cur.at)) + ' · tydz. ' + esc(cur.week) + ' · ' + esc(cur.day) + ' · seria ' + esc(cur.set) + ' · ' + what(cur) + (FB[cur.file] && FB[cur.file].size ? ' · plik ' + pl((FB[cur.file].size / 1048576).toFixed(FB[cur.file].size < 10485760 ? 1 : 0)) + ' MB' : '') + '</p>' +
    (FB[cur.file] && FB[cur.file].st === 'ok' ? '<details class="pvh" id="pvh"><summary>Czarny obraz, a słychać dźwięk?</summary><div id="pvh-b" class="hint">Sprawdzam plik…</div></details>' : '') +
    (cur.swap && TL.parseSwap(cur.swap) ? '<p class="note">' + swapTxt(TL.parseSwap(cur.swap)) + '</p>' : '') +
    (cur.note ? '<div class="eb">Komentarz klienta</div><p class="note">' + esc(cur.note) + '</p>' : '') +
    (cur.komD ? '<div class="eb">Z komentarzy na Dysku</div><p class="kom">' + esc(cur.komD) + '</p>' : '') +
    '<div class="kfw" id="kfw"></div>' +
    '<p class="row2"><a class="b" target="_blank" rel="noopener" href="' + esc(cur.link) + '">Otwórz na Dysku</a> <a class="b" href="#k/' + encodeURIComponent(cur.id) + '/sesje">Karta klienta</a></p>' +
    '<p class="hint kbd">Klawiatura: spacja = start / pauza, ← → = klatka, 1 / 2 / 3 = ¼× ½× 1×, F = pełny ekran.</p></div>'
    : '<div class="card es"><b>' + (all.length ? 'Wszystkie filmy skomentowane' : 'Brak filmów z 14 dni') + '</b>' + (all.length ? 'Przełącz na „Wszystkie”, żeby obejrzeć skomentowane.' : '') + '</div>';
  $('#main').innerHTML = head('Ostatnie 14 dni' + (who1 ? ' · ' + esc(who1) : ''), 'Filmy', '<div class="chips"><button class="chip" type="button" data-vall="0" aria-pressed="' + !VALL + '">Bez komentarza</button><button class="chip" type="button" data-vall="1" aria-pressed="' + VALL + '">Wszystkie</button>' + (who ? '<a class="chip" href="#filmy">Wszyscy klienci</a>' : '') + '<a class="chip wgb" href="#filmy/wgraj' + (who ? '/' + encodeURIComponent(who) : '') + '">' + ik('upload') + ' Wgraj z komputera</a>' + '</div>') +
    '<div class="pg">' + (win ? '' : sw) + '<div class="vids' + (items ? '' : ' one') + (win ? ' win' + (VWIN && cur ? ' open' : '') : '') + '">' + (items ? '<div class="vlist">' + items + '</div>' : '') +
    (win && cur && !VWIN ? '' : win && cur ? '<div class="vbk" data-vx></div><div class="vwin" role="dialog" aria-modal="true" aria-label="Film"><div class="vwh"><button class="ib" type="button" data-vgo="-1" aria-label="Poprzedni film"' + (ix ? '' : ' disabled') + '>‹</button><div class="t">' + (cmpB ? '<b>Porównanie · obok siebie</b><span>' + esc(cur.name) + ' · ' + esc(cur.ex) + '</span>' : '<b>Film ' + (ix + 1) + ' z ' + list.length + '</b><span>' + esc(cur.name) + ' · ' + esc(cur.ex) + ' · seria ' + esc(cur.set) + '</span>') + '</div><button class="ib" type="button" data-vgo="1" aria-label="Następny film"' + (ix < list.length - 1 ? '' : ' disabled') + '>›</button><button class="ib vxb" type="button" data-vx aria-label="Zamknij film">' + ik('close') + '</button></div>' + view + '</div>' : view) + '</div></div>';
  const redraw = () => { if (location.hash.startsWith('#filmy')) renderFilmy(who); };
  document.querySelectorAll('[data-vk]').forEach(b => b.onclick = () => { VSEL = b.dataset.vk; VWIN = true; CMP.on = CMP.pick = false; redraw(); });
  document.querySelectorAll('[data-vx]').forEach(b => b.onclick = () => { VWIN = false; CMP.on = CMP.pick = false; redraw(); const c = document.querySelector('.vi[aria-current="true"]'); if (c) c.focus(); });
  document.querySelectorAll('[data-vgo]').forEach(b => b.onclick = () => { const n = list[ix + Number(b.dataset.vgo)]; if (n) { VSEL = vKey(n); CMP.on = CMP.pick = false; redraw(); if (!win) window.scrollTo(0, 0); } });
  document.querySelectorAll('[data-vall]').forEach(b => b.onclick = () => { VALL = b.dataset.vall === '1'; redraw(); });
  if (!cur || (win && !VWIN)) return;               // zamknięte okno: filmu nie pobieramy
  if (cmpB) return cmpLoad(cur, cmpB, redraw);
  cmpPickBind(cur, redraw);
  const f = FB[cur.file];
  if (!f) filmLoad(cur.file, redraw);
  else if (f.st === 'ok') playerBind(cur, redraw);
  else if (f.st === 'err') { const r = $('#pv-retry'); if (r) r.onclick = () => { delete FB[cur.file]; filmLoad(cur.file, redraw); }; }
  // pomoc: wymiary obrazu w przeglądarce i porady od razu, format pliku dopisywany, gdy się wczyta
  const ph = $('#pvh'); if (ph) ph.ontoggle = async () => { if (!ph.open) return;
    const draw = fmt => { const vid = $('#pvv'), b = $('#pvh-b'); if (!b) return; const hevc = fmt && /HEVC/.test(fmt.codec);
      b.innerHTML = '<p>Plik: ' + (fmt ? esc(fmtTxt(fmt) || (fmt.read ? 'formatu nie rozpoznano' : 'nie udało się odczytać formatu (Dysk nie odpowiedział)')) : 'sprawdzam format…') + '. ' +
        (vid && vid.videoWidth ? 'Przeglądarka widzi obraz ' + vid.videoWidth + '×' + vid.videoHeight + ', więc go dekoduje, a czarny ekran to zwykle grafika komputera.' : 'Przeglądarka nie widzi obrazu.') + '</p><ul>' +
        (hevc ? '<li>Film jest w HEVC (H.265). W Edge pomaga rozszerzenie „HEVC Video Extensions” ze Sklepu Microsoft.</li>' : '') + '<li>' + esc(VSRTIP) + '</li><li>' + esc(HWTIP) + '</li><li>„Otwórz na Dysku” zawsze pokaże film.</li></ul>'; };
    draw(null); draw(await filmFmt(cur.file, (FB[cur.file] || {}).size || 0)); };
  const pt = $('#pv-tor'); if (pt) pt.ontoggle = () => { if (!pt.open || pt.dataset.on) return; pt.dataset.on = '1'; let res = null;
    torBind($('#pv-torb'), $('#pvv'), { name: cur.ex, group: cur.group || '', knee: () => szkKnee(cur) }, null, r => { res = r; $('#pv-tors').hidden = !(r && r.reps.length); $('#pv-torm').textContent = ''; rapDraw(cur, who, r); });
    $('#pv-torsave').onclick = async () => { const o = res && TL.vbtOut(res); if (!o) return; const b = $('#pv-torsave'); b.disabled = true; $('#pv-torm').textContent = 'Zapisuję…';
      try { await guard(api('trFilmSeria', cur.id, { week: cur.week, day: cur.day, order: cur.order, set: cur.set, name: cur.ex, vbt: o.vbt, vbtPeak: o.vbtPeak, height: o.height, path: JSON.stringify(o.path) }));
        delete CK[cur.id]; $('#pv-torm').textContent = 'Zapisano: ' + torHead(res) + '. '; }
      catch (e) { if (!e.auth) $('#pv-torm').textContent = 'Nie udało się: ' + e.message; } b.disabled = false; }; };
  const sd = $('#pv-szk'); if (sd) { sd.ontoggle = () => { if (sd.open) szkBind(cur); }; if (sd.open) szkBind(cur); }
  komFilmDraw(cur, who);
  rapDraw(cur, who);                                  // raport z filmu policzony w tej wizycie zostaje po przerysowaniu
}
/* ---------- Raport z filmu (8.12.2026, docs/zmiany/2026-12-08-raport-z-filmu.md): po „Analizuj” w „Tor sztangi i prędkość” kontrole
 * powtórzenie po powtórzeniu (TL.filmReport: zejście wobec tempa z planu, spadek prędkości, zakres, tor), bez oceny w punktach.
 * „Szkic AI” (trRaportSzkic) pisze 3 rzeczy na następny trening do pola komentarza; „Wstaw do wniosków” dopisuje tabelę do Twoich wniosków.
 * Stan tylko w pamięci strony (RAPS), nic nie zapisuje się samo. */
const RAPS = {};
const RAP_ST = { ok: 'w porządku', warn: 'zwróć uwagę', bad: 'popraw', info: 'informacja' };
/** kąty ze szkieletu do raportu (17.12): undefined = bez wierszy (brak SZK albo chwili startu toru), null = „Nie policzone”, inaczej TL.repPose */
function rapPose(v, res){
  if (!window.SZK || !res || res.t0 === undefined) return undefined;
  const S = SKL[v.file]; return S && S.ser && S.res ? TL.repPose(res, S.ser, res.t0) : null;
}
/** raport od nowa po zmianie szkieletu (policzony, poprawiony punkt, inna strona) */
function rapRe(v){ const st = RAPS[vKey(v)]; if (st && st.res && VSEL === vKey(v)) rapDraw(v, st.who); const tb = $('#pv-torb'); if (tb && tb._re && VSEL === vKey(v)) tb._re(); }
function rapHtml(v, rep, st){
  const n = x => x === null ? '–' : pl(x), s1 = x => x === null ? '–' : pl(x.toFixed(1)), k = rep.kpi, dis = st.busy ? ' disabled' : '';
  const kp = (b, l, sm) => '<div class="kp"><b>' + b + '</b><span>' + l + '</span>' + (sm ? '<small>' + sm + '</small>' : '') + '</div>';
  return '<details class="rap" open><summary>Raport z filmu · ' + rep.n + ' ' + (rep.n === 1 ? 'powtórzenie' : rep.n < 5 ? 'powtórzenia' : 'powtórzeń') + '</summary>' +
    '<p class="hint">Z toru sztangi (talerz 450 mm = skala)' + (v.tempo ? ' i tempa z planu ' + esc(v.tempo) : ', w planie bez tempa') + '. Bez oceny w punktach. Klient nie widzi raportu, dopóki nie wstawisz go do komentarza i nie zapiszesz.</p>' +
    '<div class="kpis rapk">' + kp(n(k.mcv), 'MCV najlepsze', 'm/s, P' + (k.best + 1)) + kp(k.loss === null ? '–' : k.loss + '%', 'spadek prędkości', 'do ' + rep.n + '. powt.') +
      kp(k.down ? (k.down[0] === k.down[1] ? s1(k.down[0]) : s1(k.down[0]) + '–' + s1(k.down[1])) + ' s' : '–', 'zejście', k.tempoDown ? 'plan ' + k.tempoDown + ' s' : 'bez tempa w planie') + kp(k.path + ' cm', 'tor od pionu', 'najwięcej') + '</div>' +
    '<ul class="rck">' + rep.checks.map(c => '<li><div class="h"><b>' + esc(c.name) + '</b><span class="rs" data-st="' + c.st + '"><span class="vh">' + RAP_ST[c.st] + ': </span>' + esc(c.word) + '</span></div>' +
      '<div class="v">' + c.vals.map((x, i) => '<i' + (c.hi.indexOf(i) >= 0 && (c.st === 'warn' || c.st === 'bad') ? ' class="hl"' : '') + '><small>P' + (i + 1) + '</small>' + (c.k === 'down' ? s1(x) : n(x)) + '</i>').join('') + '</div>' +
      '<span class="why">' + esc(c.why) + '</span>' + (c.k === 'szk' ? '<div class="row2"><button class="b" type="button" data-rap="szk">' + ik('body') + ' Policz szkielet</button></div>' : '') + '</li>').join('') + '</ul>' +
    (st.text ? '<div class="rai"><div class="eb">' + SPARK + 'Szkic AI · do poprawienia</div><p class="rat">' + esc(st.text) + '</p>' +
      '<div class="row2"><button class="b p" type="button" data-rap="ins"' + dis + '>Wstaw do komentarza</button><button class="b" type="button" data-rap="short"' + dis + '>' + (st.busy ? 'Piszę…' : 'Krócej') + '</button><button class="b q" type="button" data-rap="drop"' + dis + '>Odrzuć</button></div>' +
      '<p class="hint">Liczby z tabeli i plan serii, bez imienia' + (st.cost ? ' · koszt ' + pl(st.cost) + ' USD' : '') + '. Klient zobaczy tekst dopiero po „Zapisz” w komentarzu.</p></div>'
      : '<div class="row2"><button class="b ai" type="button" data-rap="ai"' + dis + '>' + SPARK + (st.busy ? 'Piszę szkic…' : 'Szkic AI: 3 rzeczy na następny trening') + '</button></div>') +
    '<div class="row2"><button class="b" type="button" data-rap="pn">' + ik('lock') + ' Wstaw tabelę do wniosków</button>' + (st.msg ? '<span class="hint" role="status">' + esc(st.msg) + '</span>' : '') + '</div>' +
    (st.err ? '<p class="err" role="alert">' + esc(st.err) + '</p>' : '') + '</details>';
}
function rapDraw(v, who, res){
  const box = $('#pv-rap'), k = vKey(v); if (!box) return;
  if (res !== undefined) { const st = RAPS[k] = RAPS[k] || {}; st.res = res; st.oly = !!(res && res.kind === 'oly' && res.reps.length); }
  const st = RAPS[k] || {}; st.who = who;
  st.rep = st.res && TL.filmReport(st.res, { tempo: v.tempo, ex: v.ex, pose: rapPose(v, st.res) });   // co rysowanie: kąty ze szkieletu mogły się zmienić
  if (!st.rep) { box.innerHTML = st.oly ? '<p class="hint mt8">Raport z filmu jest na razie tylko dla ćwiczeń siłowych. W bojach zostają v max i uniesienie powyżej.</p>' : ''; return; }
  box.innerHTML = rapHtml(v, st.rep, st);
  const txt = () => TL.filmReportTxt(st.rep), again = () => { if (VSEL === k) rapDraw(v, who); };
  const ask = async tweak => { st.busy = true; st.err = st.msg = ''; again();
    try { const r = await guard(api('trRaportSzkic', v.id, v.week, v.day, v.order, v.set, txt(), ...(tweak ? [{ tweak, draft: st.text }] : []))); st.text = r.text; st.cost = r.cost; }
    catch (e) { if (!e.auth) st.err = e.message; }
    st.busy = false; again(); };
  box.querySelectorAll('[data-rap]').forEach(b => b.onclick = () => { const a = b.dataset.rap;
    if (a === 'ai') ask(); if (a === 'short') ask('krocej');
    if (a === 'szk') { const vid = $('#pvv'); if (vid && st.res && st.res.t0 !== undefined) vid.currentTime = st.res.t0; szkGo(v); }   // szkielet od chwili startu toru
    if (a === 'drop') { st.text = ''; st.msg = ''; again(); }
    if (a === 'ins') { const kf = KF[k] = KF[k] || {}, cur = String(kf.text !== undefined ? kf.text : v.komT || '').replace(/\s+$/, '');
      kf.text = cur ? cur + '\n' + st.text : st.text; kf.ok = false; komFilmDraw(v, who); st.msg = 'Wstawione do komentarza: popraw i kliknij „Zapisz”.'; again();
      const ta = $('#kf-txt'); if (ta) { ta.scrollIntoView({ block: 'center' }); ta.focus(); } }
    if (a === 'pn') { const p = PN[k] = PN[k] || {}, cur = String(p.text !== undefined ? p.text : v.pn || '').replace(/\s+$/, ''), add = 'Raport z filmu, seria ' + v.set + ':\n' + txt();
      p.text = cur ? cur + '\n\n' + add : add; p.ok = false; const pb = $('#kf-pn'); if (pb) { pb.outerHTML = pnBox(v); pnBind(v); }
      st.msg = 'Dopisane do Twoich wniosków: kliknij „Zapisz wnioski”.'; again(); } });
}
/** format obrazu z początku (256 KB) i końca (3 MB) pliku na Dysku: kodek, wymiary, 10 bitów, HDR (TL.videoCodec); pamięć na czas wizyty */
const FMT = {};
async function filmFmt(file, size){
  if (FMT[file]) return FMT[file];
  const head = 262144, tail = 3145728;
  // kawałek pliku: czytany strumieniem i ucinany po limicie (gdyby Dysk zignorował Range i oddał cały film), najwyżej 20 s;
  // koniec pliku tylko z odpowiedzi 206, bo 200 = początek, nie koniec
  const part = async (from, n, tailOnly) => {
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), 20000), buf = new Uint8Array(n); let got = 0;
    try {
      const r = await filmGet(file, 'alt=media', { Range: 'bytes=' + from + '-' + (from + n - 1) }, ac.signal);
      if (!r.ok || (tailOnly && r.status !== 206)) return null;
      const rd = r.body.getReader();
      while (got < n) { const { done, value } = await rd.read(); if (done) break; const k = Math.min(value.length, n - got); buf.set(value.subarray(0, k), got); got += k; }
      rd.cancel().catch(() => {});
      return buf.subarray(0, got);
    } catch (e) { return got ? buf.subarray(0, got) : null; } finally { clearTimeout(to); ac.abort(); }
  };
  const a = await part(0, Math.min(head, size || head)), b = size > head ? await part(Math.max(head, size - tail), Math.min(tail, size - head), true) : null;
  const fmt = TL.videoCodec(a, b); fmt.read = !!(a || b);
  if (fmt.read) FMT[file] = fmt;
  return fmt;
}
const fmtTxt = fmt => [fmt.codec, fmt.w && fmt.h ? fmt.w + '×' + fmt.h + (Math.max(fmt.w, fmt.h) >= 3840 ? ' (4K)' : '') : '', fmt.bits10 ? '10 bitów' : '', fmt.hdr ? 'HDR (' + fmt.hdr + ')' : ''].filter(Boolean).join(', ');
const VSRTIP = 'Edge: Ustawienia → System i wydajność → wyłącz „Rozszerz klipy wideo” i przeładuj panel. To najczęstsza przyczyna czarnego obrazu z dźwiękiem tylko na niektórych stronach.';
const HWTIP = 'Przyspieszenie sprzętowe: w Edge Ustawienia → System i wydajność → wyłącz przyspieszenie graficzne (sprzętowe), uruchom Edge ponownie i sprawdź film jeszcze raz. To częsta przyczyna czarnego obrazu z dźwiękiem.';
/** komunikat „dźwięk bez obrazu” z formatem filmu (TL.videoCodec) i podpowiedzią, co zrobić */
function picMsg(fmt){
  const ms = t => !!(window.MediaSource && MediaSource.isTypeSupported && MediaSource.isTypeSupported(t)), edge = /Edg\//.test(navigator.userAgent);
  const hevc = /HEVC/.test(fmt.codec), big = fmt.w * fmt.h > 2073600;
  const what = fmtTxt(fmt);
  const why = hevc ? (ms('video/mp4; codecs="hvc1.1.6.L93.B0"') ? (fmt.bits10 || fmt.hdr ? 'Ta przeglądarka zna HEVC, ale nie dekoduje wersji 10-bitowej / HDR.' : 'Ta przeglądarka zna HEVC, ale karta graficzna nie dekoduje tego filmu' + (big ? ' w tej rozdzielczości' : '') + '.')
        : 'Ta przeglądarka nie obsługuje HEVC.' + (edge ? ' W Edge pomaga rozszerzenie „HEVC Video Extensions” ze Sklepu Microsoft (potem uruchom Edge ponownie).' : ''))
    : fmt.codec ? 'Przeglądarka nie dekoduje obrazu tego filmu' + (big ? ' w tej rozdzielczości' : '') + (fmt.bits10 || fmt.hdr ? ' (10 bitów / HDR)' : '') + '.'
    : 'Nie udało się odczytać formatu pliku.';
  return { err: 'Słychać dźwięk, ale ta przeglądarka nie pokaże obrazu tego filmu.',
    more: [what ? 'Format: ' + what + '.' : '', why, hevc ? '' : HWTIP, 'Na Dysku film zagra: Dysk sam go przekonwertuje.',
      hevc || big || fmt.bits10 || fmt.hdr ? 'Na przyszłość: w aparacie telefonu klienta wideo 1080p, bez „wydajnego wideo” (HEVC) i bez HDR. Filmy będą mniejsze i zagrają wszędzie.' : ''].filter(Boolean) };
}
function playerHtml(v){
  const f = FB[v.file] || { st: 'load', pct: 0 };
  const stage = f.st === 'ok' ? '<video id="pvv" src="' + esc(filmUrl(v.file)) + '" playsinline preload="auto"' + (VLOOP ? ' loop' : '') + '></video><canvas class="szk" id="pvs" aria-hidden="true"></canvas><canvas class="rys" id="pvc" aria-hidden="true"></canvas><span class="zoom" hidden></span><span class="buf" hidden>Wczytuję…</span><span class="omrc" id="om-rc"' + (omRec(v) ? '' : ' hidden') + ' role="status">' + tFmt(omNow()) + '</span><button class="fsb" type="button" data-pv="fs" aria-label="Pełny ekran">' + ik('full') + '</button>'
    : f.st === 'err' ? '<div class="pmsg"><b>' + esc(f.err) + '</b>' + (f.more ? '<div class="more">' + f.more.map(x => '<span>' + esc(x) + '</span>').join('') + '</div>' : '') + '<span>' + (f.codec ? '' : '<button class="b" type="button" id="pv-retry">Spróbuj ponownie</button> ') + '<a class="b" target="_blank" rel="noopener" href="' + esc(v.link) + '">Otwórz na Dysku</a></span></div>'
    : '<div class="pmsg"><b>' + (f.pct ? 'Pobieram film…' : 'Łączę z Dyskiem…') + '</b><span class="ld"><b style="width:' + (f.pct || 0) + '%"></b></span></div>';
  const dis = f.st === 'ok' ? '' : ' disabled';
  return '<div class="pv' + (RYSON && f.st === 'ok' ? ' draw' : '') + '" data-file="' + esc(v.file) + '"><div class="stage">' + stage + '</div><div class="ctl">' +
    '<div class="fst" id="pvf" hidden></div><div class="tl"><span id="pvt">0:00,0</span><div class="bar"><input type="range" id="pvr" min="0" max="1" step="0.01" value="0" aria-label="Chwila filmu"' + dis + '><span class="mk" id="pvm"></span></div><span id="pvd">–</span></div>' +
    '<div class="btns"><button class="ib" type="button" data-pv="back" aria-label="Klatka wstecz"' + dis + '>‹ klatka</button><button class="ib big" type="button" data-pv="play" aria-label="Odtwarzaj"' + dis + '>' + ik('play') + '</button><button class="ib" type="button" data-pv="fwd" aria-label="Klatka naprzód"' + dis + '>klatka ›</button><span class="sp"></span>' +
    '<div class="spd" role="group" aria-label="Prędkość">' + [[0.25, '¼×'], [0.5, '½×'], [1, '1×']].map(x => '<button class="ib" type="button" data-spd="' + x[0] + '" aria-pressed="' + (VSPD === x[0]) + '"' + dis + '>' + x[1] + '</button>').join('') + '</div>' +
    '<button class="ib" type="button" data-pv="loop" aria-pressed="' + VLOOP + '" aria-label="Pętla" title="Pętla"' + dis + '>' + ik('again') + '</button><button class="ib rysb" type="button" data-pv="draw" aria-pressed="' + (RYSON && f.st === 'ok') + '" title="Rysuj po filmie: linie, kąty, napisy"' + dis + '>' + ik('edit') + ' Rysuj</button><button class="ib szkb" type="button" data-pv="szk" aria-pressed="' + !!(SKL[v.file] && SKL[v.file].res && SKL[v.file].on) + '" title="Szkielet ruchu: kąt kolana i tułowia, liczony na tym urządzeniu"' + dis + '>' + ik('body') + ' Szkielet</button>' + (OM_OK ? '<button class="ib omb" type="button" data-pv="om" aria-pressed="' + omRec(v) + '" title="Omówienie głosem: Twój głos i ruchy filmu dla klienta"' + dis + '>' + ik('mic') + (omRec(v) ? ' Nagrywam' : ' Omów') + '</button>' : '') + (TL.cmpCands(PUL.videos, v).length ? '<button class="ib cmpb" type="button" data-pv="cmp" aria-pressed="' + (CMP.pick && CMP.a === vKey(v)) + '" title="Porównaj z innym filmem tego ćwiczenia"' + dis + '>' + ik('side') + ' Porównaj</button>' : '') + hq('filmy', 'klawisze i gesty w odtwarzaczu') + '<button class="ib fsx" type="button" data-pv="fs" aria-label="Zamknij pełny ekran">' + ik('close') + '</button></div>' +
    '<div class="rtb" id="pvrt" hidden></div>' +
    '<div class="hint tch">Powiększ dwoma palcami, przesuń jednym. Dwa dotknięcia = z powrotem 1×.</div></div></div>';
}
function playerBind(v, redraw){
  const pv = document.querySelector('.pv'), vid = $('#pvv'), rng = $('#pvr'), st = pv.querySelector('.stage'), zl = pv.querySelector('.zoom'), cv = $('#pvc'), sk = $('#pvs');
  let rb = null;
  vid.playbackRate = VSPD;
  const Z = { s: 1, x: 0, y: 0 };
  const apply = () => { Z.s = Math.min(6, Math.max(1, Z.s)); if (Z.s === 1) { Z.x = 0; Z.y = 0; }
    const mx = (Z.s - 1) * st.clientWidth / 2, my = (Z.s - 1) * st.clientHeight / 2; Z.x = Math.min(mx, Math.max(-mx, Z.x)); Z.y = Math.min(my, Math.max(-my, Z.y));
    vid.style.transform = Z.s === 1 ? '' : 'translate(' + Z.x + 'px,' + Z.y + 'px) scale(' + Z.s + ')'; if (cv) cv.style.transform = vid.style.transform; if (sk) sk.style.transform = vid.style.transform;
    zl.hidden = Z.s === 1; zl.textContent = pl(Z.s.toFixed(1)) + '× · dotknij dwa razy, żeby wrócić'; };
  const tick = () => { if (!vid.isConnected || !$('#pvt')) return; const d = vid.duration || 0; $('#pvt').textContent = tFmt(vid.currentTime, true); if (d) { rng.max = d; rng.value = vid.currentTime; rng.style.setProperty('--p', (vid.currentTime / d * 100) + '%'); }
    pv.querySelector('[data-pv="play"]').innerHTML = ik(vid.paused ? 'play' : 'pause'); pv.querySelector('[data-pv="play"]').setAttribute('aria-label', vid.paused ? 'Odtwarzaj' : 'Pauza');
    const w = $('#kf-ins'); if (w) w.innerHTML = ik('timer') + ' Wstaw chwilę ' + tFmt(vid.currentTime, true); if (rb) rb.tick(); if (PVK.sk) PVK.sk(); };
  let raf = 0; const loop = () => { tick(); raf = vid.paused ? 0 : requestAnimationFrame(loop); };
  // rozmiar filmu liczony z jego wymiarów i wpisany w piksele: Edge potrafi zignorować object-fit i rozciągnąć obraz na całą scenę
  const fit = () => { const vw = vid.videoWidth, vh = vid.videoHeight, sw = st.clientWidth, sh = st.clientHeight;
    if (!vw || !vh || !sw || !sh) { vid.style.width = vid.style.height = ''; return; }
    let w = sw, h = sw * vh / vw; if (h > sh) { h = sh; w = sh * vw / vh; }
    vid.style.width = Math.round(w) + 'px'; vid.style.height = Math.round(h) + 'px'; if (cv && window.RYS) { RYS.size(cv, w, h); if (rb) rb.paint(); }
    if (sk && window.SZK) { SZK.size(sk, w, h); if (PVK.sk) PVK.sk(); } };
  if (window.ResizeObserver) new ResizeObserver(fit).observe(st);
  vid.addEventListener('resize', fit);
  vid.addEventListener('loadedmetadata', () => { if (!vid.isConnected || !$('#pvd')) return; $('#pvd').textContent = tFmt(vid.duration, true); fit(); marks(); tick(); noPic(); });
  vid.addEventListener('loadeddata', noPic);
  vid.addEventListener('play', () => { if (!raf) raf = requestAnimationFrame(loop); tick(); });
  vid.addEventListener('pause', tick); vid.addEventListener('seeked', tick);
  // strumień: „Wczytuję…” przy czekaniu na kawałek; zły bilet (po godzinie) = nowy bilet i ta sama chwila; inny błąd = komunikat
  const buf = pv.querySelector('.buf'); let bt = 0;
  vid.addEventListener('waiting', () => { clearTimeout(bt); bt = setTimeout(() => { buf.hidden = false; }, 300); });
  ['canplay', 'playing', 'seeked'].forEach(e => vid.addEventListener(e, () => { clearTimeout(bt); buf.hidden = true; }));
  // błąd odtwarzania: strumień → raz nowy bilet, potem pobranie w całości; pobrany plik też nie gra = format (z typem pliku)
  let again = false;
  vid.addEventListener('error', async () => {
    const f = FB[v.file] || {}, at = vid.currentTime, code = vid.error ? vid.error.code : 0;
    if (f.mode === 'sw' && !again) { again = true; try { await filmToken(true); } catch (e) { return; } vid.src = filmUrl(v.file); if (at) vid.currentTime = at; return; }
    if (f.mode === 'sw') return filmLoad(v.file, redraw, true);
    FB[v.file] = { st: 'err', size: f.size, err: 'Przeglądarka nie odtwarza tego filmu' + (f.mime ? ' (' + f.mime + ')' : '') + ', kod ' + code + '. Otwórz go na Dysku.' };
    redraw();
  });
  // dźwięk bez obrazu: przeglądarka nie ma dekodera ścieżki wideo (zwykle HEVC / 10 bitów / HDR z telefonu), wymiary obrazu = 0;
  // format odczytany z początku i końca pliku (TL.videoCodec), żeby komunikat mówił, co dokładnie nie gra
  let picChecked = false;
  async function noPic(){
    if (picChecked || vid.videoWidth || vid.videoHeight || !(vid.duration > 0) || !FB[v.file] || FB[v.file].st !== 'ok') return;
    picChecked = true; vid.pause();
    const f = FB[v.file], fmt = await filmFmt(v.file, f.size);
    FB[v.file] = Object.assign({ st: 'err', codec: true, size: f.size }, picMsg(fmt));
    if (location.hash.startsWith('#filmy')) redraw();
  }
  rng.oninput = () => { vid.pause(); vid.currentTime = Number(rng.value); tick(); };
  const step = n => { vid.pause(); vid.currentTime = Math.min(vid.duration || 0, Math.max(0, vid.currentTime + n / FPS)); };
  rb = rysBind(v, pv, vid, st);
  const fs = on => { pv.classList.toggle('fs', on === undefined ? !pv.classList.contains('fs') : on); document.body.classList.toggle('pvfs', pv.classList.contains('fs')); Z.s = 1; apply(); };
  pv.querySelectorAll('[data-pv]').forEach(b => b.onclick = () => { const k = b.dataset.pv;
    if (k === 'play') vid.paused ? vid.play() : vid.pause();
    if (k === 'back') step(-1); if (k === 'fwd') step(1);
    if (k === 'loop') { VLOOP = !VLOOP; vid.loop = VLOOP; b.setAttribute('aria-pressed', VLOOP); }
    if (k === 'fs') fs();
    if (k === 'draw' && rb) { rb.toggle(); if (RYSON) szkEdit(v, false); }
    if (k === 'szk') szkGo(v);
    if (k === 'om') omBtn(v, vid);
    if (k === 'cmp') { CMP.pick = !(CMP.pick && CMP.a === vKey(v)); CMP.a = vKey(v); const c = TL.cmpCands(PUL.videos, v); if (!c.some(x => vKey(x.v) === CMP.b)) CMP.b = c.length ? vKey(c[0].v) : ''; redraw(); } });
  pv.querySelectorAll('[data-spd]').forEach(b => b.onclick = () => { VSPD = Number(b.dataset.spd); vid.playbackRate = VSPD; pv.querySelectorAll('[data-spd]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  // powiększanie: dwa palce = skala, jeden palec przy powiększeniu = przesunięcie, dwa dotknięcia = 1×; na komputerze kółko myszy
  const P = new Map(); let g = null, lastTap = 0;
  const dist = () => { const a = [...P.values()]; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); };
  st.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; st.setPointerCapture(e.pointerId); P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g = P.size === 2 ? { d: dist(), s: Z.s } : { x: e.clientX, y: e.clientY, zx: Z.x, zy: Z.y, moved: false }; });
  st.addEventListener('pointermove', e => { if (!P.has(e.pointerId) || !g) return; P.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (P.size === 2 && g.d) { Z.s = g.s * dist() / g.d; apply(); }
    else if (P.size === 1 && g.zx !== undefined) { if (Math.abs(e.clientX - g.x) + Math.abs(e.clientY - g.y) > 6) g.moved = true; if (Z.s > 1) { Z.x = g.zx + e.clientX - g.x; Z.y = g.zy + e.clientY - g.y; apply(); } } });
  const up = e => { const was = g; P.delete(e.pointerId);
    if (!P.size && was && was.zx !== undefined && !was.moved) { const now = Date.now(); if (now - lastTap < 320) { Z.s = 1; apply(); lastTap = 0; } else lastTap = now; }
    g = P.size === 1 ? (() => { const a = [...P.values()][0]; return { x: a.x, y: a.y, zx: Z.x, zy: Z.y, moved: true }; })() : null; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  st.addEventListener('wheel', e => { e.preventDefault(); Z.s *= e.deltaY < 0 ? 1.15 : 1 / 1.15; apply(); }, { passive: false });
  PVK.v = vid; PVK.step = step; PVK.fs = fs; PVK.rb = rb;
  omBind(v, vid);
  tick();
}
/* Rysunki trenera na filmie (30.11.2026, docs/zmiany/2026-11-30-rysowanie-film.md): „✎ Rysuj” w odtwarzaczu Filmów.
 * Płótno #pvc leży na obrazie filmu (ten sam rozmiar i to samo powiększenie). Rysik rysuje, palec przewija i powiększa
 * (bez rysika rysuje mysz albo palec). Szkic w v.rysD (pamięć strony), zapis trRysunki → Log.rysunki; klient widzi rysunki
 * na swoim filmie, a film zatrzymuje się na chwili każdego rysunku (RYS.stopper, tu też poza trybem rysowania). */
const THB = {};                                   // miniatury klatek: plik → [{t, url}]
function rysBind(v, pv, vid, st){
  const cv = $('#pvc'), tbar = $('#pvrt'), strip = $('#pvf'); if (!cv || !tbar || !window.RYS) return null;
  if (!v.rysD) v.rysD = TL.rysNorm(v.rys).items;
  const SV = v.rysSt = v.rysSt || {};
  const saved = () => TL.rysText({ items: v.rysD }) === TL.rysText(v.rys);
  const stop = RYS.stopper(vid, () => v.rysD);
  const ed = RYS.editor(cv, { time: () => vid.currentTime, items: v.rysD, gest: st, paused: () => vid.paused, pause: () => vid.pause(),
    list: () => omRec(v) ? omSt(v).items : v.rysD, onOp: (k, it) => omOp(v, k, it),
    onChange: () => { if (!omRec(v)) { SV.ok = false; SV.err = ''; } tb(); marks(); },
    ask: put => { SV.ask = put; tb(); const i = $('#pvrx'); if (i) i.focus(); } });
  PVK.rys = () => v.rysD; PVK.ed = ed;
  const tb = () => { tbar.hidden = !RYSON; if (!RYSON) return;
    const n = v.rysD.length, dirty = !saved() && !omRec(v), om = omRec(v);
    const msg = om ? 'Nagrywasz omówienie: rysunki trafiają do nagrania (klient zobaczy je w tej chwili Twojego głosu), nie do stałych rysunków filmu.' : SV.err ? '<span class="err">' + esc(SV.err) + '</span>' : SV.busy ? 'Zapisuję…'
      : dirty ? pl(n) + ' ' + (n === 1 ? 'rysunek' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'rysunki' : 'rysunków') + ' · <b>niezapisane</b>'
      : SV.ok ? '✓ Zapisane. Klient zobaczy je na filmie, a film zatrzyma się na każdym.'
      : n ? pl(n) + ' zapisane · klient je widzi' : 'Wybierz narzędzie i rysuj po klatce.';
    const rx0 = $('#pvrx'), rxv = rx0 ? rx0.value : '';                  // przerysowanie paska nie gubi wpisanego napisu
    tbar.innerHTML = (SV.ask ? '<div class="rr rx"><label><span class="vh">Napis na filmie</span><input id="pvrx" maxlength="80" autocomplete="off" placeholder="Napis na filmie (do 80 znaków)"></label>' +
      '<button class="b" type="button" data-rx="ok">Wstaw</button><button class="b q" type="button" data-rx="no">Anuluj</button></div>' : '') +
      '<div class="rr"><div class="rt" role="group" aria-label="Narzędzie">' + RYS.TOOLS.map(x => '<button class="ib" type="button" data-rt="' + x[0] + '" aria-pressed="' + (ed.tool === x[0]) + '" title="' + esc(x[2]) + '" aria-label="' + esc(x[2]) + '">' + x[1] + '</button>').join('') + '</div>' +
      '<div class="rc" role="group" aria-label="Kolor">' + RYS.COLORS.map((c, i) => '<button type="button" data-rc="' + i + '" aria-pressed="' + (ed.color === i) + '" aria-label="' + RYS.NAMES[i] + '" title="' + RYS.NAMES[i] + '" style="--c:' + c + '"></button>').join('') + '</div></div>' +
      '<div class="rr"><div class="rd" role="group" aria-label="Jak długo widać rysunek"><button class="ib" type="button" data-rd="' + TL.RYS_D + '" aria-pressed="' + (ed.dur > 0) + '">' + pl(TL.RYS_D) + ' s</button><button class="ib" type="button" data-rd="0" aria-pressed="' + (ed.dur === 0) + '">do końca</button></div>' +
      '<button class="ib" type="button" data-ra="undo" aria-label="Cofnij" title="Cofnij (stuknij dwoma palcami)">' + ik('undo') + '</button><button class="ib" type="button" data-ra="redo" aria-label="Ponów" title="Ponów (stuknij trzema palcami)">' + ik('redo') + '</button>' +
      '<button class="ib" type="button" data-ra="clear" title="Usuwa rysunki widoczne w tej chwili filmu">Usuń z tej chwili</button><span class="sp"></span>' +
      '<button class="b p" type="button" data-ra="save"' + (dirty && !SV.busy ? '' : ' disabled') + '>Zapisz rysunki</button></div>' +
      '<p class="hint" id="pvrs" role="status">' + msg + '</p>' +
      '<p class="hint">' + (RYS.penSeen ? 'Rysik rysuje, palec przewija i powiększa. ' : 'Rysuj rysikiem, myszą albo palcem. ') + 'Dwa palce stuknięciem = cofnij, trzy = ponów. Narysuj i przytrzymaj = prosta albo okrąg. Kąt: stuknij 3 punkty (np. bark, biodro, kolano), „od pionu”: 2 punkty.</p>';
    const rx = ok => { const f = SV.ask, i = $('#pvrx'); SV.ask = null; if (ok && f && i) f(i.value); tb(); };
    tbar.querySelectorAll('[data-rx]').forEach(b => b.onclick = () => rx(b.dataset.rx === 'ok'));
    const rxi = $('#pvrx'); if (rxi && rxv) rxi.value = rxv; if (rxi) rxi.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); rx(true); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); rx(false); } };
    tbar.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { ed.tool = b.dataset.rt; tb(); });
    tbar.querySelectorAll('[data-rc]').forEach(b => b.onclick = () => { ed.color = +b.dataset.rc; tb(); });
    tbar.querySelectorAll('[data-rd]').forEach(b => b.onclick = () => { ed.dur = +b.dataset.rd; tb(); });
    tbar.querySelectorAll('[data-ra]').forEach(b => b.onclick = async () => { const a = b.dataset.ra;
      if (a === 'undo') ed.undo(); else if (a === 'redo') ed.redo(); else if (a === 'clear') ed.clearHere();
      else if (a === 'save') { SV.busy = true; SV.err = ''; tb();
        try { const r = await guard(api('trRysunki', v.id, v.week, v.day, v.order, v.set, { v: 1, items: v.rysD }));
          v.rys = r.rys; v.rysD.splice(0, v.rysD.length, ...TL.rysNorm(r.rys).items); SV.ok = true; }
        catch (e) { if (!e.auth) SV.err = e.message; }
        SV.busy = false; if (tbar.isConnected) { tb(); ed.draw(); marks(); } } });
  };
  // miniatury: dziesięć klatek z drugiego, ukrytego filmu (te same dane: blob albo strumień przez sw.js); dotknięcie = ta chwila
  const thumbs = async () => {
    strip.hidden = !RYSON; if (!RYSON || !(vid.duration > 0) || strip._on) return; strip._on = true;
    const ts = TL.rysThumbs(vid.duration, 10), have = THB[v.file] || [];
    strip.innerHTML = ts.map((t, i) => '<button type="button" data-ft="' + t + '" aria-label="Przejdź do ' + tFmt(t, true) + '"' + (have[i] ? ' style="background-image:url(' + have[i] + ')"' : '') + '><span>' + tFmt(t, true) + '</span></button>').join('');
    strip.querySelectorAll('[data-ft]').forEach(b => b.onclick = () => { vid.pause(); vid.currentTime = +b.dataset.ft; });
    if (have.length === ts.length) return;
    const hv = document.createElement('video'); hv.muted = true; hv.playsInline = true; hv.preload = 'auto'; hv.src = vid.currentSrc || vid.src;
    const wait = (ev, ms) => new Promise(r => { const t = setTimeout(r, ms); hv.addEventListener(ev, () => { clearTimeout(t); r(); }, { once: true }); });
    await wait('loadeddata', 8000);
    const c = document.createElement('canvas'), h = 90, out = [];
    for (let i = 0; i < ts.length; i++) {
      if (!strip.isConnected || !hv.videoWidth) break;
      hv.currentTime = ts[i]; await wait('seeked', 6000);
      c.height = h; c.width = Math.round(h * hv.videoWidth / hv.videoHeight);
      try { c.getContext('2d').drawImage(hv, 0, 0, c.width, c.height); out[i] = c.toDataURL('image/jpeg', 0.7); } catch (e) { break; }
      const b = strip.querySelectorAll('[data-ft]')[i]; if (b) b.style.backgroundImage = 'url(' + out[i] + ')';
    }
    if (out.length === ts.length) THB[v.file] = out;
    hv.removeAttribute('src'); hv.load();
  };
  vid.addEventListener('loadedmetadata', thumbs);
  const R = {
    paint: () => { if (!omSt(v).play) ed.draw(); },
    refresh(){ ed.reset(); tb(); },
    tick(){ if (omSt(v).play) return; if (!ed.on && !omRec(v)) stop(); ed.draw();
      if (!strip.hidden && vid.duration) { const bs = strip.querySelectorAll('[data-ft]'), w = vid.duration / (bs.length || 1);
        bs.forEach((b, i) => b.setAttribute('aria-current', vid.currentTime >= i * w && vid.currentTime < (i + 1) * w)); } },
    toggle(){ RYSON = !RYSON; pv.classList.toggle('draw', RYSON); ed.on = RYSON;
      pv.querySelector('[data-pv="draw"]').setAttribute('aria-pressed', RYSON); if (RYSON) vid.pause(); tb(); thumbs(); },
  };
  ed.on = RYSON; tb(); thumbs();
  PVK.rb = R;
  return R;
}
const PVK = {};                                   // klawiatura w widoku Filmy
document.addEventListener('keydown', e => {
  if (location.hash.startsWith('#filmy') && RYSON && PVK.ed && (e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z') && !e.target.closest('textarea,input,select')) { e.preventDefault(); e.shiftKey ? PVK.ed.redo() : PVK.ed.undo(); return; }
  if (!location.hash.startsWith('#filmy') || !PVK.v || !document.contains(PVK.v) || e.target.closest('textarea,input:not([type=range]),select') || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key, v = PVK.v;
  if (k === ' ') { e.preventDefault(); v.paused ? v.play() : v.pause(); }
  else if (k === 'ArrowLeft' || k === ',') { e.preventDefault(); PVK.step(-1); }
  else if (k === 'ArrowRight' || k === '.') { e.preventDefault(); PVK.step(1); }
  else if (k === '1' || k === '2' || k === '3') { const b = document.querySelector('[data-spd="' + ({ 1: 0.25, 2: 0.5, 3: 1 })[k] + '"]'); if (b) b.click(); }
  else if (k === 'f' || k === 'F') PVK.fs();
  else if (k === 'Escape' && document.querySelector('.pv.fs')) PVK.fs(false);
});
function marks(){
  const vid = $('#pvv'), m = $('#pvm'), t = $('#kf-txt'); if (!vid || !m || !vid.duration) { if (m) m.innerHTML = ''; return; }
  m.innerHTML = komTimes(t ? t.value : '').filter(s => s <= vid.duration).map(s => '<button type="button" style="left:' + (s / vid.duration * 100) + '%" data-seek="' + s + '" aria-label="Przejdź do ' + tFmt(s, true) + '" title="' + tFmt(s, true) + '"></button>').join('');
  m.innerHTML += TL.rysTimes(PVK.rys ? PVK.rys() : []).filter(s => s <= vid.duration).map(s => '<button class="rm" type="button" style="left:' + (s / vid.duration * 100) + '%" data-seek="' + s + '" aria-label="Rysunek ' + tFmt(s, true) + '" title="Rysunek ' + tFmt(s, true) + '"></button>').join('');
  m.querySelectorAll('[data-seek]').forEach(b => b.onclick = () => { vid.pause(); vid.currentTime = Number(b.dataset.seek); });
}
/* ---------- Omówienie filmu głosem (8.12.2026, część 2: nagrywanie w panelu; docs/zmiany/2026-12-08-omowienie-panel.md) ----------
 * „Omów” w odtwarzaczu: głos z mikrofonu (MediaRecorder: AAC w MP4 na iPadzie, Opus w Chrome / Edge) i scenariusz ruchów filmu
 * (TL.omAdd: odtwarzanie, pauza, przewinięcie, tempo, rysunki z „Rysuj” w czasie nagrania). Odsłuch = RYS.omPlay (zegarem głos,
 * jak u klienta). „Wyślij do klienta”: trOmowienieWgraj (sesja resumable w folderze serii) → plik → trOmowienie (Log.omowienie,
 * linia „🎙 Omówienie m:ss” w komentarzu). Stan tylko w pamięci strony: przeładowanie gubi niewysłane nagranie. */
const OM_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const OMS = {};                                   // vKey → {st: ask | rec | pause | stop | done | send | ok, ev, items, dur, blob, url, kom, err, pct, play, au}
const OMA = {};                                   // id pliku głosu → adres blob (zapisane omówienie pobrane z Dysku)
let OMX = null, OM_WHO = '';                      // OMX = trwające nagranie: {k, v, rec, stream, ac, an, acc, t0, timer}
const omSt = v => OMS[vKey(v)] || {};
const omRec = v => !!(OMX && OMX.k === vKey(v));                       // nagrywanie (także zatrzymane pauzą)
const omNow = () => OMX ? OMX.acc + (OMX.t0 ? (performance.now() - OMX.t0) / 1000 : 0) : 0;
const omMB = b => pl((b / 1048576).toFixed(b < 1048576 ? 2 : 1)) + ' MB';
/** ruch filmu w czasie nagrania (zdarzenia <video> i rysunki); w pauzie nagrania ruchy filmu nie wchodzą, rysunki tak (pokażą się po wznowieniu) */
function omAddEv(v, e, any){
  const s = omSt(v); if (!omRec(v) || (!any && s.st !== 'rec')) return;
  if (!TL.omAdd(s.ev, Object.assign({ t: omNow() }, e))) s.full = true;
  omList(v);
}
/** ruch na rysunkach; „usuń z tej chwili” w pauzie nagrania dostaje najpierw pozycję filmu, bo przewijania w pauzie nie zapisujemy */
const omOp = (v, k, it) => { const vid = $('#pvv'); if (k === 'clear' && vid && omRec(v) && omSt(v).st === 'pause') omAddEv(v, { k: 'seek', at: vid.currentTime }, true); omAddEv(v, k === 'draw' ? { k, i: it } : { k }, true); };
/** czy odtwarzacz na ekranie pokazuje ten film */
const pvOpen = v => { const p = document.querySelector('.pv'); return !!p && p.dataset.file === v.file; };
/** stan filmu na początku (i po wznowieniu): tempo, pozycja, odtwarzanie */
const omSnap = (v, vid) => { omAddEv(v, { k: 'rate', r: vid.playbackRate }); omAddEv(v, vid.paused ? { k: 'pause', at: vid.currentTime } : { k: 'play', at: vid.currentTime, r: vid.playbackRate }); };
function omBind(v, vid){
  const s = omSt(v);
  if (s.play) omPlayStop(v);                       // nowy odtwarzacz po przerysowaniu: odsłuch od nowa
  vid.addEventListener('play', () => omAddEv(v, { k: 'play', at: vid.currentTime, r: vid.playbackRate }));
  vid.addEventListener('pause', () => omAddEv(v, { k: 'pause', at: vid.currentTime }));
  vid.addEventListener('seeking', () => omAddEv(v, { k: 'seek', at: vid.currentTime }));
  vid.addEventListener('ratechange', () => omAddEv(v, { k: 'rate', r: vid.playbackRate }));
  omDraw(v);
}
function omBtn(v, vid){
  if (omRec(v)) return omStop(true);
  const s = omSt(v);
  if (s.st === 'done' || s.st === 'send') { const b = $('#pv-om'); if (b) b.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
  omStart(v, vid);
}
let OMASK = false;                                  // czekamy na zgodę na mikrofon
async function omStart(v, vid){
  if (OMX || OMASK) return;                        // drugie dotknięcie przed zgodą na mikrofon
  if (omSt(v).play) omPlayStop(v);
  const k = vKey(v), s = OMS[k] = { st: 'ask', ev: [], items: [], kom: true };
  omDraw(v);
  let stream; OMASK = true;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { s.st = ''; s.err = e && e.name === 'NotAllowedError' ? 'Brak zgody na mikrofon. Zezwól na mikrofon dla tej strony (Safari na iPadzie: „aA” w pasku adresu → Ustawienia witryny → Mikrofon) i spróbuj jeszcze raz.' : 'Mikrofon nie działa' + (e && e.message ? ': ' + e.message : '.'); return omDraw(v); }
  finally { OMASK = false; }
  if (!pvOpen(v)) { stream.getTracks().forEach(t => t.stop()); delete OMS[k]; return; }   // film zamknięty albo zmieniony, zanim przyszła zgoda
  vid = $('#pvv') || vid;                          // odtwarzacz mógł zostać narysowany od nowa
  const mime = TL.omMime(m => MediaRecorder.isTypeSupported(m));
  let rec;
  try { rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
  catch (e) { stream.getTracks().forEach(t => t.stop()); s.st = ''; s.err = 'Ta przeglądarka nie nagrywa dźwięku.'; return omDraw(v); }
  const chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    if (s.drop) return;
    const type = (rec.mimeType || mime || chunks[0] && chunks[0].type || 'audio/mp4');
    s.blob = new Blob(chunks, { type }); s.url = URL.createObjectURL(s.blob); s.st = s.blob.size ? 'done' : '';
    if (!s.blob.size) s.err = 'Nagranie jest puste. Sprawdź mikrofon i spróbuj jeszcze raz.';
    omDraw(v);
  };
  OMX = { k, v, rec, stream, acc: 0, t0: performance.now() };
  try { const AC = window.AudioContext || window.webkitAudioContext, ac = new AC(), an = ac.createAnalyser(); an.fftSize = 512; ac.createMediaStreamSource(stream).connect(an); if (ac.resume) ac.resume().catch(() => {}); OMX.ac = ac; OMX.an = an; } catch (e) {}
  rec.start(1000); s.st = 'rec';
  omSnap(v, vid);
  OMX.timer = setInterval(() => { if (omNow() >= TL.OM.max) omStop(true); else omTick(); }, 100);
  omUi(v);
}
/** pauza i wznowienie nagrania (po wznowieniu zapisuje się stan filmu, bo w pauzie mogłeś go przewinąć) */
function omPause(v){
  if (!omRec(v)) return; const s = omSt(v), r = OMX.rec;
  // zegar ruchów staje tylko razem z głosem: gdy przeglądarka nie zatrzymała nagrania, nagrywamy dalej
  if (s.st === 'rec') { try { r.pause(); } catch (e) {} if (r.state !== 'paused') { s.err = 'Ta przeglądarka nie zatrzymuje nagrania. Mów dalej albo zakończ.'; return omUi(v); } OMX.acc = omNow(); OMX.t0 = 0; s.err = ''; s.st = 'pause'; }
  else { try { r.resume(); } catch (e) {} if (r.state !== 'recording') { s.err = 'Nie udało się wznowić nagrania. Zakończ: to, co nagrane, zostaje.'; return omUi(v); } s.err = ''; OMX.t0 = performance.now(); s.st = 'rec'; const vid = $('#pvv'); if (vid) omSnap(v, vid); }
  omUi(v);
}
/** koniec nagrania: keep = zostaje do odsłuchu i wysłania, inaczej przepada */
function omStop(keep){
  const X = OMX; if (!X) return; OMX = null;
  const s = OMS[X.k] || {}, dur = Math.min(TL.OM.max, Math.round((X.acc + (X.t0 ? (performance.now() - X.t0) / 1000 : 0)) * 10) / 10);
  clearInterval(X.timer);
  if (keep) { s.dur = dur; s.ev = (s.ev || []).filter(e => e.t <= dur); s.st = 'stop'; } else { s.drop = true; delete OMS[X.k]; }
  try { X.rec.stop(); } catch (e) {}
  X.stream.getTracks().forEach(t => t.stop());
  if (X.ac) X.ac.close().catch(() => {});
  omUi(X.v);
}
/** po zmianie stanu nagrania: przycisk w odtwarzaczu, wskaźnik na filmie, narzędzia rysowania, pole omówienia */
function omUi(v){
  const b = document.querySelector('.pv [data-pv="om"]'), rc = $('#om-rc'), on = omRec(v);
  if (b && document.querySelector('.pv').dataset.file === v.file) { b.setAttribute('aria-pressed', on); b.innerHTML = ik('mic') + (on ? ' Nagrywam' : ' Omów'); }
  if (rc) { rc.hidden = !on; rc.classList.toggle('ps', omSt(v).st === 'pause'); }
  if (PVK.rb) PVK.rb.refresh();
  omDraw(v); omTick();
}
function omTick(){
  if (!OMX) return;
  const t = tFmt(omNow()), a = $('#om-t'), rc = $('#om-rc'), lv = $('#om-lv');
  if (a) a.textContent = t; if (rc) rc.textContent = t;
  if (lv && OMX.an) { const d = new Uint8Array(OMX.an.fftSize); OMX.an.getByteTimeDomainData(d); let q = 0; for (let i = 0; i < d.length; i++) q += (d[i] - 128) * (d[i] - 128);
    lv.style.width = (OMS[OMX.k] && OMS[OMX.k].st === 'rec' ? Math.min(100, Math.round(Math.sqrt(q / d.length) * 3)) : 0) + '%'; }
}
const omLis = ev => '<ol class="oml">' + ev.map(e => { const l = TL.omLabel(e); return '<li><span class="t">' + tFmt(e.t) + '</span><span class="i">' + (l[0] ? ik(l[0]) : '') + '</span><span>' + esc(l[1]) + '</span></li>'; }).join('') + '</ol>';
function omList(v){
  const s = omSt(v), l = $('#om-l'), n = $('#om-n'); if (!l || !s.ev) return;
  n.textContent = s.ev.length; l.innerHTML = omLis(s.ev.slice(-8).reverse());
  const f = $('#om-full'); if (f) f.hidden = !s.full;
}
function omHtml(v){
  const s = omSt(v), om = TL.omParse(v.om), err = s.err ? '<p class="err" role="alert">' + esc(s.err) + '</p>' : '';
  if (s.st === 'ask') return '<section class="om"><p class="hint" role="status">' + ik('mic') + ' Łączę z mikrofonem… Jeśli przeglądarka zapyta, zezwól.</p></section>';
  if (s.st === 'rec' || s.st === 'pause') return '<section class="om rec" aria-label="Omówienie dla klienta"><h3>Omówienie dla klienta</h3>' +
    '<div class="omh"><b class="omt" id="om-t">' + tFmt(omNow()) + '</b><span class="muted">z ' + tFmt(TL.OM.max) + '</span><span class="omlv" aria-hidden="true"><i id="om-lv"></i></span></div>' +
    '<p class="hint">' + (s.st === 'pause' ? 'Nagrywanie zatrzymane. Wznów, kiedy chcesz mówić dalej.' : 'Nagrywa się Twój głos i to, co robisz z filmem: pauzy, przewijanie, tempo i rysunki („Rysuj”). Twarzy nie nagrywamy.') + '</p>' +
    '<div class="row2">' + (OMX && OMX.rec.pause ? '<button class="b" type="button" data-om="pause">' + (s.st === 'pause' ? ik('mic') + ' Wznów' : ik('pause') + ' Pauza') + '</button>' : '') + '<span class="sp"></span><button class="b p" type="button" data-om="stop">' + ik('stop') + ' Zakończ</button></div>' + err +
    '<div class="eb mt8">Zapisane ruchy · <span id="om-n">' + s.ev.length + '</span></div><div id="om-l">' + omLis(s.ev.slice(-8).reverse()) + '</div>' +
    '<p class="err" id="om-full"' + (s.full ? '' : ' hidden') + '>Limit ' + TL.OM.ev + ' ruchów: dalsze ruchy filmu nie zapiszą się. Zakończ i nagraj resztę osobno.</p>' +
    '<button class="b q mt8" type="button" data-om="drop">' + ik('close') + (s.dropAsk ? ' Na pewno? Nagranie przepadnie' : ' Przerwij bez zapisu') + '</button></section>';
  if (s.st === 'stop') return '<section class="om"><p class="hint" role="status">Kończę nagranie…</p></section>';
  if (s.st === 'done' || s.st === 'send') { const dis = s.st === 'send' ? ' disabled' : '';
    return '<section class="om" aria-label="Omówienie dla klienta"><h3>Omówienie · ' + tFmt(s.dur) + '</h3>' +
      '<div class="row2"><button class="b" type="button" data-om="play"' + dis + '>' + (s.play ? ik('pause') + ' Zatrzymaj' : ik('play') + ' Odsłuchaj z ruchami') + '</button><span class="mono" id="om-pt">' + tFmt(s.play ? s.au.currentTime : 0) + ' / ' + tFmt(s.dur) + '</span></div>' +
      '<p class="hint">Tak zobaczy to klient: film z tymi samymi ruchami i rysunkami, w tej samej chwili Twojego głosu.</p>' +
      '<div class="eb mt8">Ruchy · ' + s.ev.length + '</div>' + omLis(s.ev) +
      '<p class="hint">Plik głosu: ' + omMB(s.blob.size) + ' (' + esc(String(s.blob.type || '').split(';')[0] || 'dźwięk') + ')</p>' +
      '<label class="pnx"><input type="checkbox" id="om-kom"' + (s.kom ? ' checked' : '') + dis + '><span><b>Też jako komentarz do serii ' + esc(v.set) + '</b> (linia „🎙 Omówienie ' + tFmt(s.dur) + '”: klient dostaje znacznik NOWE i mail wieczorem)</span></label>' +
      (s.st === 'send' ? '<div class="wgpg" role="status"><span class="ld"><b style="width:' + (s.pct || 0) + '%"></b></span>' + esc(s.msg || '') + '</div>' : '') + err +
      '<div class="row2"><button class="b" type="button" data-om="again"' + dis + '>' + ik('again') + ' Od nowa</button><span class="sp"></span><button class="b p" type="button" data-om="send"' + dis + '>' + (s.st === 'send' ? 'Wysyłam…' : 'Wyślij do klienta') + '</button></div></section>'; }
  const ok = s.st === 'ok' ? '<p class="saved" role="status">✓ Wysłane. Klient zobaczy omówienie przy tej serii' + (s.kom ? ', a w komentarzu linię „🎙 Omówienie”.' : '.') + '</p>' : '';
  if (!om) return ok || err ? '<section class="om">' + ok + err + '</section>' : '';
  return '<section class="om" aria-label="Zapisane omówienie"><div class="omh2"><b>' + ik('mic') + ' Omówienie ' + tFmt(om.dur) + '</b><span class="muted">' + om.ev.length + ' ' + (om.ev.length === 1 ? 'ruch' : om.ev.length % 10 >= 2 && om.ev.length % 10 <= 4 && (om.ev.length % 100 < 10 || om.ev.length % 100 >= 20) ? 'ruchy' : 'ruchów') + (om.at ? ' · ' + esc(dowDm(om.at.slice(0, 10))) : '') + '</span></div>' + ok +
    '<div class="row2"><button class="b" type="button" data-om="splay"' + (s.busy ? ' disabled' : '') + '>' + (s.play ? ik('pause') + ' Zatrzymaj' : s.busy ? 'Pobieram…' : ik('play') + ' Odsłuchaj z ruchami') + '</button><span class="mono" id="om-pt">' + (s.play ? tFmt(s.au.currentTime) + ' / ' + tFmt(om.dur) : '') + '</span><span class="sp"></span>' +
    '<button class="b q" type="button" data-om="del"' + (s.busy ? ' disabled' : '') + '>' + ik('trash') + (s.delAsk ? ' Na pewno usunąć?' : ' Usuń') + '</button></div>' + err +
    '<p class="hint">Nowe nagranie („Omów” przy filmie) zastąpi to, a stary plik głosu trafi do kosza Dysku.</p></section>';
}
function omDraw(v){
  const box = $('#pv-om'), pv = document.querySelector('.pv'); if (!box || !pv || pv.dataset.file !== v.file || VSEL !== vKey(v)) return;
  box.innerHTML = omHtml(v);
  const s = omSt(v), k = vKey(v);
  box.querySelectorAll('[data-om]').forEach(b => b.onclick = async () => { const a = b.dataset.om, vid = $('#pvv');
    if (a === 'pause') omPause(v);
    if (a === 'stop') omStop(true);
    if (a === 'drop') { if (s.dropAsk) omStop(false); else { s.dropAsk = true; omDraw(v); } }
    if (a === 'again') { if (s.play) omPlayStop(v); if (s.url) URL.revokeObjectURL(s.url); delete OMS[k]; if (vid) omStart(v, vid); }
    if (a === 'play') omPlayGo(v, s.url, s.ev, s.dur);
    if (a === 'send') omSend(v);
    if (a === 'splay') { const om = TL.omParse(v.om); if (!om) return; if (s.play) return omPlayStop(v);
      const S = OMS[k] = OMS[k] || {};
      if (!OMA[om.f]) { S.busy = true; S.err = ''; omDraw(v);
        try { const r = await filmGet(om.f, 'alt=media'); if (!r.ok) throw new Error(r.status === 404 ? 'Nagrania nie ma już na Dysku.' : 'Dysk nie oddał nagrania (' + r.status + ').'); OMA[om.f] = URL.createObjectURL(await r.blob()); }
        catch (e) { S.err = e.message; }
        S.busy = false; }
      if (OMA[om.f]) omPlayGo(v, OMA[om.f], om.ev, om.dur); else omDraw(v); }
    if (a === 'del') { if (!s.delAsk) { (OMS[k] = OMS[k] || {}).delAsk = true; return omDraw(v); }
      const S = OMS[k]; S.busy = true; S.delAsk = false; S.err = ''; omDraw(v);
      try { const r = await guard(api('trOmowienie', v.id, v.week, v.day, v.order, v.set, '')); v.om = r.om; omKomSet(v, r.kom); delete OMS[k]; }
      catch (e) { S.busy = false; if (!e.auth) S.err = e.message; }
      omDraw(v); } });
  const kb = $('#om-kom'); if (kb) kb.onchange = () => { s.kom = kb.checked; };
}
/** komentarz trenera po zapisie omówienia (serwer dopisał albo zdjął linię „🎙 Omówienie”) */
function omKomSet(v, kom){
  if (kom === null || kom === undefined) return;
  const k = vKey(v); v.komT = kom; v.kom = [v.komD, v.komT].filter(Boolean).join('\n'); if (kom) KEEP[k] = true;
  if (KF[k]) delete KF[k].text;
  if (VSEL === k && $('#kfw')) komFilmDraw(v, OM_WHO);
}
/** odsłuch z ruchami: głos gra, film i rysunki idą za scenariuszem (RYS.omPlay, to samo co u klienta) */
function omPlayGo(v, url, ev, dur){
  const vid = $('#pvv'), cv = $('#pvc'), s = OMS[vKey(v)] = OMS[vKey(v)] || {}; if (!vid || !url) return;
  if (s.play) return omPlayStop(v);
  const au = s.au && s.au._u === url ? s.au : new Audio(url); au._u = url; s.au = au;
  if (au.ended || au.currentTime >= dur - 0.05) au.currentTime = 0;
  vid.pause();
  s.play = RYS.omPlay(vid, au, cv, ev, { loop: VLOOP, onTick: t => { const p = $('#om-pt'); if (p) p.textContent = tFmt(t) + ' / ' + tFmt(dur); } });
  au.onended = () => omPlayStop(v, true);
  au.play().catch(e => { s.err = 'Nie mogę odtworzyć nagrania: ' + e.message; omPlayStop(v); });
  omDraw(v);
}
function omPlayStop(v, end){
  const s = omSt(v); if (!s.play) return;
  s.play.stop(); s.play = null; if (s.au) { s.au.pause(); if (end) s.au.currentTime = 0; }
  if (PVK.rb) PVK.rb.paint();
  omDraw(v);
}
async function omSend(v){
  const k = vKey(v), s = OMS[k]; if (!s || !s.blob) return;
  if (s.play) omPlayStop(v);
  const mime = s.blob.type || 'audio/mp4', om = f => ({ v: 1, f: f, dur: s.dur, mime: mime, at: new Date().toISOString(), ev: s.ev });
  if (JSON.stringify(om('x'.repeat(44))).length > TL.OM.len) { s.err = 'Omówienie ma za dużo rysunków odręcznych (limit ' + pl(TL.OM.len) + ' znaków). Nagraj je krócej albo z mniejszą liczbą kresek piórem.'; return omDraw(v); }
  Object.assign(s, { st: 'send', pct: 0, err: '', msg: 'Łączę z Dyskiem…' }); omDraw(v);
  const show = p => { s.pct = Math.round(p * 100); s.msg = 'Wysyłam nagranie na Dysk: ' + s.pct + '% z ' + omMB(s.blob.size); const b = document.querySelector('#pv-om .ld b'), t = document.querySelector('#pv-om .wgpg'); if (b) { b.style.width = s.pct + '%'; t.lastChild.textContent = s.msg; } };
  try {
    const up = await guard(api('trOmowienieWgraj', v.id, { fileName: 'omowienie' + TL.omExt(mime), mimeType: mime, size: s.blob.size, origin: location.origin,
      week: v.week, day: v.day, order: v.order, set: v.set, name: v.ex, date: v.at }));
    let from = 0, link = '';
    while (from < s.blob.size && !link) {
      const end = Math.min(from + WG_CHUNK, s.blob.size), a = from;
      const r = await vqPut(up.url, s.blob.slice(a, end), 'bytes ' + a + '-' + (end - 1) + '/' + s.blob.size, q => show((a + q * (end - a)) / s.blob.size));
      if (r.done) link = r.link; from = end;
    }
    const f = (/\/d\/([\w-]+)/.exec(link) || [])[1];
    if (!f) throw new Error('Dysk nie potwierdził zapisu nagrania.');
    s.msg = 'Zapisuję przy serii…'; omDraw(v);
    const r = await guard(api('trOmowienie', v.id, v.week, v.day, v.order, v.set, om(f), { kom: s.kom }));
    OMA[f] = s.url; v.om = r.om; omKomSet(v, r.kom);
    OMS[k] = { st: 'ok', kom: s.kom };
  } catch (e) { if (e.auth) { s.st = 'done'; return; } s.st = 'done'; s.err = 'Nie udało się: ' + e.message + ' Nagranie zostaje tutaj, możesz spróbować jeszcze raz.'; }
  omDraw(v);
}
window.addEventListener('hashchange', () => { if (OMX && !location.hash.startsWith('#filmy')) omStop(true); });   // poza Filmami mikrofon się wyłącza, nagranie czeka
/* Ta sama uwaga do kilku serii (29.11.2026, docs/zmiany/2026-11-29-ta-sama-uwaga-filmy.md): inne serie tego ćwiczenia z filmem
 * w tej jednostce (te same klient, tydzień, jednostka, numer ćwiczenia) jako pigułki; bez komentarza zaznaczone od razu.
 * Zapis: trKomentarzFilm z „also”: ta seria cały tekst, inne bez linii z chwilą (TL.komShared), dopisane pod istniejącym. */
const setN = s => /^\d+$/.test(s) ? +s : 1e3, setSort = a => a.slice().sort((x, y) => setN(x) - setN(y) || String(x).localeCompare(String(y)));
const komSibs = v => PUL.videos.filter(x => x !== v && x.id === v.id && String(x.week) === String(v.week) && String(x.day) === String(v.day) && String(x.order) === String(v.order) && String(x.set) !== String(v.set))
  .sort((a, b) => (/^\d+$/.test(a.set) ? +a.set : 1e3) - (/^\d+$/.test(b.set) ? +b.set : 1e3) || String(a.set).localeCompare(String(b.set)))
  .filter((x, i, a) => a.findIndex(y => String(y.set) === String(x.set)) === i);
/** „Jak w serii N”: komentarz najbliższej wcześniejszej serii (inaczej dowolnej) tego ćwiczenia w jednostce */
const komLike = (v, sibs) => { const n = s => /^\d+$/.test(s) ? +s : 1e3, w = sibs.filter(x => x.komT);
  return w.filter(x => n(x.set) < n(v.set)).pop() || w[0] || null; };
/** ostatnie uwagi do tego ćwiczenia (Twoje komentarze z 14 dni, każdy klient, bez linii z chwilą), najnowsze pierwsze, do 6 */
const komRecent = (v, text) => { const have = new Set(String(text || '').split('\n').map(l => l.trim())), out = [];
  PUL.videos.filter(x => x !== v && x.komT && String(x.ex).toLowerCase() === String(v.ex).toLowerCase()).sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .forEach(x => TL.komShared(x.komT).split('\n').map(l => l.trim()).filter(Boolean).forEach(l => { if (!have.has(l) && out.indexOf(l) < 0) out.push(l); }));
  return out.slice(0, 6); };
function komFilmDraw(v, who){
  const k = vKey(v); drSame(KF, k, x => x.text, v.komT);
  const st = KF[k] = KF[k] || {}, w = $('#kfw'); if (!w) return;
  const text = (st.text !== undefined ? st.text : v.komT) || '', dis = st.busy ? ' disabled' : '';
  const sibs = komSibs(v), like = komLike(v, sibs), recent = komRecent(v, text);
  if (!st.also) st.also = [];                                                     // nic z góry: zwykle kolejnych filmów jeszcze nie widziałeś
  const sel = sibs.filter(x => st.also.indexOf(vKey(x)) >= 0), shared = TL.komShared(text), n = shared ? sel.length : 0;
  const sameBox = sibs.length ? '<div class="same" id="kf-same"><div class="t">Zapisz też do innych serii<small>' + esc(v.ex) + ' · tydz. ' + esc(v.week) + ' · ' + esc(v.day) + '</small></div><div class="sl" role="group" aria-label="Inne serie tego ćwiczenia z filmem">' +
    '<button class="cur" type="button" disabled>Seria ' + esc(v.set) + ' · ten film</button>' +
    sibs.map(x => { const on = st.also.indexOf(vKey(x)) >= 0;
      return '<button type="button" data-kfa="' + esc(vKey(x)) + '" aria-pressed="' + on + '"' + dis + '>' + (on ? '✓ ' : '') + 'Seria ' + esc(x.set) + ' <small>' + (x.kom ? 'ma komentarz · dopisze' : 'bez komentarza') + '</small></button>'; }).join('') + '</div>' +
    '<p class="hint">' + (!sel.length ? 'Gdy już obejrzałeś inne serie i błąd jest ten sam, zaznacz je: jeden zapis trafi do wszystkich. Inaczej przy następnym filmie wystarczy „Jak w serii …”.' : !shared && text.trim() ? 'Zostały same linie z chwilą filmu, więc zapiszą się tylko przy tym filmie.' : 'Linie z chwilą (np. „0:01,2 …”) zostają tylko przy tym filmie, bo w innym filmie ta chwila wypada gdzie indziej. Reszta trafi do zaznaczonych serii, a klient zobaczy ją raz, jako „serie ' + esc(TL.setsRange(setSort([v.set].concat(sel.map(x => x.set))))) + '”.') + '</p></div>' : '';
  const likeBig = like && !text.trim();
  w.innerHTML = (likeBig ? '<div class="like" id="kf-likebox"><div class="t">Seria ' + esc(like.set) + ' ma już uwagę</div><p>' + esc(TL.komShared(like.komT) || like.komT) + '</p><button class="b p" type="button" id="kf-like"' + dis + '>' + ik('again') + ' Ten sam błąd: wstaw tę uwagę</button></div>' : '') +
    '<div class="eb" style="margin:14px 0 6px">Twój komentarz</div>' + drBan('kf|' + k, st, 'niezapisany komentarz do filmu') + '<textarea id="kf-txt" aria-label="Twój komentarz do filmu" placeholder="Np. 0:03,5 Łokcie wyżej przy wejściu pod sztangę."' + dis + '>' + esc(text) + '</textarea>' + drMark('kf|' + k) +
    (recent.length ? '<div class="kq" role="group" aria-label="Twoje ostatnie uwagi"><div class="eb">Twoje ostatnie uwagi do ' + esc(v.ex) + ' · dotknij, żeby dopisać</div>' + recent.map((t, i) => '<button type="button" data-kfq="' + i + '"' + dis + '>+ ' + esc(t) + '</button>').join('') + '</div>' : '') +
    sameBox +
    '<div class="row2"><button class="b" type="button" id="kf-ins"' + (FB[v.file] && FB[v.file].st === 'ok' ? '' : ' disabled') + '>' + ik('timer') + ' Wstaw chwilę 0:00,0</button>' +
    (like && !likeBig ? '<button class="b" type="button" id="kf-like"' + dis + ' title="' + esc(like.komT) + '">' + ik('again') + ' Jak w serii ' + esc(like.set) + '</button>' : '') + '<span class="sp"></span>' +
    (st.ok ? '<span class="saved" role="status">✓ Zapisano' + (st.okSets ? ' przy seriach ' + esc(st.okSets) : '') + '</span>' : '') + '<button class="b p" type="button" id="kf-save"' + dis + '>' + (st.busy ? 'Zapisuję…' : n ? 'Zapisz do ' + (n + 1) + ' filmów' : 'Zapisz') + '</button></div>' +
    (st.err ? '<p class="err" role="alert">' + esc(st.err) + '</p>' : '') + repBox(v.rep, v.repAt, v.name) +
    '<p class="hint mt8">Klient zobaczy komentarz przy tej serii w zakładce Trener. Linia zaczynająca się od „0:03,5” (albo „0:03”) to chwila filmu z dokładnością do 1/10 s: w panelu pokazuje się jako kreska na pasku, którą możesz kliknąć.</p>' +
    pnBox(v);
  const ta = $('#kf-txt');
  const label = () => { const sv = $('#kf-save'), sh = TL.komShared(ta.value), m = sh ? sibs.filter(x => st.also.indexOf(vKey(x)) >= 0).length : 0; if (sv && !st.busy) sv.textContent = m ? 'Zapisz do ' + (m + 1) + ' filmów' : 'Zapisz'; };
  ta.oninput = () => { st.text = ta.value; st.ok = false; marks(); label(); };
  const addLine = t => { const cur = ta.value.replace(/\s+$/, ''); ta.value = cur ? cur + '\n' + t : t; ta.oninput(); komFilmDraw(v, who); const a = $('#kf-txt'); a.focus(); a.setSelectionRange(a.value.length, a.value.length); };
  w.querySelectorAll('[data-kfq]').forEach(b => b.onclick = () => addLine(recent[+b.dataset.kfq]));
  const lk = $('#kf-like'); if (lk) lk.onclick = () => addLine(TL.komShared(like.komT) || like.komT);
  w.querySelectorAll('[data-kfa]').forEach(b => b.onclick = () => { const x = b.dataset.kfa, i = st.also.indexOf(x); if (i >= 0) st.also.splice(i, 1); else st.also.push(x); st.text = ta.value; komFilmDraw(v, who); });
  $('#kf-ins').onclick = () => { const vid = $('#pvv'); if (!vid) return; vid.pause();
    const tag = tFmt(vid.currentTime, true) + ' ', a = ta.selectionStart, pre = ta.value.slice(0, a), lineStart = pre.lastIndexOf('\n') + 1;
    const nl = pre.slice(lineStart).trim() ? '\n' : '';
    ta.value = pre + nl + tag + ta.value.slice(a); const pos = (pre + nl + tag).length; ta.focus(); ta.setSelectionRange(pos, pos); ta.oninput(); };
  $('#kf-save').onclick = async () => {
    st.busy = true; st.err = ''; st.text = ta.value;
    const others = TL.komShared(st.text) ? sibs.filter(x => st.also.indexOf(vKey(x)) >= 0) : [];
    komFilmDraw(v, who);
    try { const r = await guard(api('trKomentarzFilm', v.id, v.week, v.day, v.order, v.set, st.text, ...(others.length ? [others.map(x => ({ week: x.week, day: x.day, order: x.order, set: x.set }))] : [])));
      v.komT = r.text; v.kom = [v.komD, v.komT].filter(Boolean).join('\n'); KEEP[k] = true;
      (r.also || []).forEach(a => { const x = others.find(o => String(o.set) === String(a.set)); if (!x) return; x.komT = a.text; x.kom = [x.komD, x.komT].filter(Boolean).join('\n'); KEEP[vKey(x)] = true; delete KF[vKey(x)]; });
      KF[k] = { ok: true, okSets: others.length ? TL.setsRange(setSort([v.set].concat(others.map(x => x.set)))) : '', also: [] }; }
    catch (e) { st.busy = false; if (!e.auth) st.err = e.message; }
    if (location.hash.startsWith('#filmy') && VSEL === k) { komFilmDraw(v, who);
      [v].concat(others).forEach(x => document.querySelectorAll('[data-vk="' + CSS.escape(vKey(x)) + '"] b').forEach(b => { const n = b.querySelector('.new'); if (n && x.kom) { n.className = 'new done'; n.textContent = '✓ skomentowany'; } })); marks(); }
  };
  pnBind(v);
  marks();
}
/* Prywatne wnioski trenera przy serii (30.11.2026, docs/zmiany/2026-11-30-wnioski-trenera.md): Log.notatka_trenera,
 * ta sama kolumna co „🔒 tylko ja” w „Prowadź”. Klient jej nie dostaje (getData → liveView_). Zbiór: karta klienta → Bloki
 * („Twoje wnioski”, wnCard), szkic AI następnego bloku i Claude (narzędzie „wnioski”). Stan pola w PN, tylko w pamięci strony. */
const PN = {};
const pnRecent = (v, text) => { const have = new Set(String(text || '').split('\n').map(l => l.trim())), out = [];
  PUL.videos.filter(x => x !== v && x.pn && x.id === v.id && String(x.ex).toLowerCase() === String(v.ex).toLowerCase()).sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .forEach(x => String(x.pn).split('\n').map(l => l.trim()).filter(Boolean).forEach(l => { if (!have.has(l) && out.indexOf(l) < 0) out.push(l); }));
  return out.slice(0, 4); };
function pnBox(v){
  drSame(PN, vKey(v), x => x.text, v.pn);
  const st = PN[vKey(v)] = PN[vKey(v)] || {}, text = (st.text !== undefined ? st.text : v.pn) || '', dis = st.busy ? ' disabled' : '', rec = pnRecent(v, text);
  return '<div class="pn" id="kf-pn"><div class="t">' + ik('lock') + ' Twoje wnioski<small>tylko Ty · klient tego nie widzi</small></div>' + drBan('pn|' + vKey(v), st, 'niezapisane wnioski') +
    '<textarea id="kf-pn-txt" aria-label="Twoje wnioski, niewidoczne dla klienta" placeholder="Np. Łokcie opóźnione w 3 seriach z rzędu. W następnym bloku: high pull i tall snatch."' + dis + '>' + esc(text) + '</textarea>' + drMark('pn|' + vKey(v)) +
    (rec.length ? '<div class="kq" role="group" aria-label="Twoje wcześniejsze wnioski"><div class="eb">Wcześniej u ' + esc(v.name) + ' · ' + esc(v.ex) + '</div>' + rec.map((t, i) => '<button type="button" data-pnq="' + i + '"' + dis + '>+ ' + esc(t) + '</button>').join('') + '</div>' : '') +
    '<div class="row2"><span class="sp"></span>' + (st.ok ? '<span class="saved" role="status">✓ Zapisano wnioski</span>' : '') +
    '<button class="b" type="button" id="kf-pn-save"' + dis + '>' + (st.busy ? 'Zapisuję…' : 'Zapisz wnioski') + '</button></div>' +
    (st.err ? '<p class="err" role="alert">' + esc(st.err) + '</p>' : '') +
    '<p class="hint">Zbierają się w karcie klienta → Bloki („Twoje wnioski”), w szkicu AI następnego bloku i w Claude. Klient, jego aplikacja i jego asystent AI ich nie dostają.</p></div>';
}
function pnBind(v){
  const k = vKey(v), st = PN[k] = PN[k] || {}, ta = $('#kf-pn-txt'); if (!ta) return;
  const rec = pnRecent(v, ta.value), redraw = () => { const box = $('#kf-pn'); if (box) { box.outerHTML = pnBox(v); pnBind(v); } };
  ta.oninput = () => { st.text = ta.value; st.ok = false; const ok = $('#kf-pn .saved'); if (ok) ok.remove(); };
  document.querySelectorAll('[data-pnq]').forEach(b => b.onclick = () => { const cur = ta.value.replace(/\s+$/, ''); st.text = cur ? cur + '\n' + rec[+b.dataset.pnq] : rec[+b.dataset.pnq]; st.ok = false; redraw(); const a = $('#kf-pn-txt'); a.focus(); a.setSelectionRange(a.value.length, a.value.length); });
  $('#kf-pn-save').onclick = async () => {
    st.busy = true; st.err = ''; st.text = ta.value; redraw();
    try { const r = await guard(api('trWnioskiFilm', v.id, v.week, v.day, v.order, v.set, st.text)); v.pn = r.text; PN[k] = { ok: true }; if (CK[v.id]) delete CK[v.id]; }
    catch (e) { st.busy = false; if (!e.auth) st.err = e.message; }
    if (VSEL === k) redraw();
  };
}

/* ---------- bloki ---------- */
/* ---------- Pomoc trenera (1.12, PR 7 przeglądu, docs/zmiany/2026-12-01-pomoc-trenera.md): treść w web/pomoc-trener.json,
 * tematy jak w pomocy klienta (web/pomoc.json), #pomoc/<temat> otwiera temat; znak ? przy kartach z ukrytymi gestami = hq(temat) ---------- */
let TRH = null;   // wczytana pomoc (pamięć strony)
const hqTxt = x => esc(x).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<kbd>$1</kbd>');
/** znak ? przy karcie z gestami, których nie widać (przeciąganie, Shift, klawisze) */
const hq = (id, what) => '<a class="hq" href="#pomoc/' + id + '" aria-label="Pomoc: ' + esc(what) + '" title="Pomoc: ' + esc(what) + '">?</a>';
async function renderPomoc(open){
  if (!TRH) {
    $('#main').innerHTML = head('Panel trenera', 'Pomoc') + '<div class="pg"><div class="card es">Ładowanie…</div></div>';
    try { const r = await fetch('pomoc-trener.json'); if (!r.ok) throw new Error('HTTP ' + r.status); TRH = await r.json(); }
    catch (e) { $('#main').innerHTML = head('Panel trenera', 'Pomoc') + '<div class="pg"><div class="card es">Pomoc wczyta się, gdy będzie zasięg.</div></div>'; return; }
    if (!location.hash.startsWith('#pomoc')) return;
  }
  const low = x => String(x).toLowerCase();
  $('#main').innerHTML = head('Panel trenera', 'Pomoc') + '<div class="pg"><input type="search" id="hq-q" class="search hq-q" placeholder="Szukaj: przeciąganie, klawisze, pakiet…" aria-label="Szukaj w pomocy" autocomplete="off">' +
    '<div class="hqg" id="hq-l">' + TRH.grupy.map(g => '<section class="card hqc"><h2>' + esc(g.h) + '</h2>' + g.tematy.map(t =>
      '<details class="hqt" id="hq-' + esc(t.id) + '" data-k="' + esc(low([t.h, t.k || ''].concat(t.t).join(' '))) + '"' + (t.id === open ? ' open' : '') + '><summary>' + esc(t.h) + '</summary>' +
      t.t.map(x => '<p>' + hqTxt(x) + '</p>').join('') + '</details>').join('') + '</section>').join('') + '</div>' +
    '<p class="muted" id="hq-none" hidden>Nic nie znalazłem. Spróbuj innego słowa albo zapytaj w Claude.</p></div>';
  $('#hq-q').oninput = e => {
    const q = low(e.target.value).trim().split(/\s+/).filter(Boolean); let any = false;
    document.querySelectorAll('#hq-l details').forEach(d => { const ok = q.every(w => d.dataset.k.includes(w)); d.hidden = !ok; d.open = ok && q.length > 0 || (!q.length && d.id === 'hq-' + open); any = any || ok; });
    document.querySelectorAll('#hq-l .hqc').forEach(c => { c.hidden = !c.querySelector('details:not([hidden])'); });
    $('#hq-none').hidden = any;
  };
  const d = open && $('#hq-' + open); if (d) setTimeout(() => d.scrollIntoView({ block: 'start' }), 0);   // po scrollTo(0, 0) z hashchange
}
function renderBloki(){
  const rows = PUL.blocks.map(b => '<tr class="row" data-k="' + esc(b.id) + '"><td><a class="who" href="#k/' + encodeURIComponent(b.id) + '/bloki">' + esc(b.name) + '</a></td><td class="mono">' + esc(b.block) + '</td><td class="nw">' + esc(dm(b.from)) + '–' + esc(dm(b.to)) + '</td><td>' + (b.to < PUL.today ? 'skończony' : 'kończy się ' + esc(dm(b.to))) + '</td><td>' + (b.dlaKlienta ? 'jest' : '<span class="muted">brak</span>') + '</td><td class="nw"><a class="b" href="#k/' + encodeURIComponent(b.id) + '/bloki">Zamknij blok ›</a></td></tr>').join('');
  $('#main').innerHTML = head('Koniec w ciągu 7 dni albo już po, bez wniosków', 'Bloki do zamknięcia') + '<div class="pg"><div class="card">' +
    (rows ? '<div class="tw"><table><thead><tr><th>Klient</th><th>Blok</th><th>Daty</th><th>Stan</th><th>Dla klienta</th><th><span class="vh">Akcja</span></th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="legend">„Zamknij blok” otwiera kartę klienta: wnioski i notatkę „dla klienta” wpiszesz sam albo zaczniesz od szkicu AI.</p>'
      : '<div class="es"><b>Wszystkie bloki zamknięte</b>Wnioski są wpisane.</div>') + '</div></div>';
}

/* ---------- Warsztat: zakładki Biblioteki (Ćwiczenia / Szablony) i Rozliczeń (Prowadzone / Pakiety), v2 PR 5 ---------- */
const BIB_T = [['', 'Ćwiczenia'], ['szablony', 'Szablony']], ROZ_T = [['', 'Prowadzone'], ['pakiety', 'Pakiety']];
const subTabs = (base, T, cur, lbl) => '<nav class="tabs" aria-label="' + lbl + '">' + T.map(t => '<a href="#' + base + (t[0] ? '/' + t[0] : '') + '" aria-current="' + (t[0] === cur ? 'page' : 'false') + '">' + t[1] + '</a>').join('') + '</nav>';
const onCw = () => /^#biblioteka\/?$/.test(location.hash);
const onPrw = () => location.hash.startsWith('#rozliczenia') && !location.hash.startsWith('#rozliczenia/pakiety');

/* ---------- Więcej → Prowadzone (punkt 16 przeglądu v80): treningi z trybu „Prowadź” w miesiącu, CSV do rozliczeń (trProwadzone) ---------- */
const PRW = {};   // miesiąc → odpowiedź trProwadzone, tylko w pamięci strony
const hMin = m => m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') : m + ' min';
const MIES = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
const miesTxt = m => MIES[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
async function renderProwadzone(mies){
  const k = mies || '_';
  if (!PRW[k]) { ldShow($('#main'), 'lista', head('Panel trenera', 'Prowadzone treningi'));
    try { PRW[k] = await guard(api('trProwadzone', mies)); } catch (e) { if (!e.auth) $('#main').innerHTML = head('Panel trenera', 'Prowadzone treningi') + errBox(e); return; }
    if (!onPrw()) return; }
  const r = PRW[k];
  const rows = r.clients.map(c => '<tr class="row" data-k="' + esc(c.id) + '"><td><a class="who" href="#k/' + encodeURIComponent(c.id) + '/sesje">' + esc(c.name) + '</a></td><td class="mono">' + c.n + '</td><td class="nw">' + (c.min ? esc(hMin(c.min)) : '–') + '</td>' +
    '<td><div class="pw-d">' + c.items.map(i => '<span title="' + esc(i.title + ' · tydz. ' + i.week) + '">' + esc(dowDm(i.date)) + (i.min ? ' · ' + i.min + ' min' : '') + '</span>').join('') + '</div></td></tr>').join('');
  $('#main').innerHTML = head('Rozliczenia · treningi zapisane w trybie „Prowadź”', 'Prowadzone treningi') + subTabs('rozliczenia', ROZ_T, '', 'Rozliczenia') + '<div class="pg"><div class="card">' +
    '<div class="pw-f"><label>Miesiąc<select id="pw-m">' + r.months.map(m => '<option value="' + m + '"' + (m === r.mies ? ' selected' : '') + '>' + esc(miesTxt(m)) + '</option>').join('') + '</select></label>' +
    (r.n ? '<button class="b" type="button" id="pw-csv">Pobierz CSV</button>' : '') + '</div>' +
    (r.n ? '<p class="kstat" id="pw-sum"><b>' + r.n + ' ' + plN(r.n, 'trening', 'treningi', 'treningów') + '</b> · ' + esc(hMin(r.min)) + ' · ' + r.clients.length + ' ' + plN(r.clients.length, 'klient', 'klientów', 'klientów') + '</p>' +
      '<div class="tw"><table><thead><tr><th>Klient</th><th>Treningi</th><th>Czas</th><th>Daty</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="legend">Liczą się treningi zakończone w trybie „Prowadź” (Sesje: prowadził = trener), dzień według startu treningu. Czas to minuty zapisane w podsumowaniu jednostki.</p>'
      : '<div class="es"><b>Brak prowadzonych treningów</b>W ' + esc(miesTxt(r.mies)) + ' nie zakończyłeś żadnego treningu w trybie „Prowadź”.</div>') + '</div></div>';
  $('#pw-m').onchange = e => { location.hash = '#rozliczenia/' + e.target.value; };
  const cb = $('#pw-csv'); if (cb) cb.onclick = () => {
    const q = v => { const t = String(v); return /[;"\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const lines = [['klient', 'data', 'tydzien', 'jednostka', 'tytul', 'minuty']].concat(...r.clients.map(c => c.items.map(i => [c.name, i.date, i.week, i.day, i.title, i.min || ''])), [['RAZEM', r.mies, '', '', r.n + ' treningów', r.min]]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = 'prowadzone-' + r.mies + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
}

/* ---------- Ćwiczenia (punkt 7 przeglądu v80): ćwiczenia z planów bez filmu „Jak wykonać”, link trenera, martwe linki (apps-script/Instruktaz.gs) ---------- */
let CW = null, CWD = {}, CWM = { busy: '', ok: {}, err: {}, chk: false, chkErr: '' }, CWQ = '', CWS = { name: '', step: '1', busy: false, ok: '', err: '' };   // lista, szkice linków, stan zapisu; tylko w pamięci strony
const cwOkUrl = u => /^https?:\/\/[^\s"<>]+$/i.test(u) && u.length <= 500;
async function renderCwiczenia(){
  if (!CW) { ldShow($('#main'), 'lista', head('Panel trenera', 'Ćwiczenia'));
    try { CW = await guard(api('trCwiczenia')); } catch (e) { if (!e.auth) $('#main').innerHTML = head('Panel trenera', 'Ćwiczenia') + errBox(e); return; }
    if (!onCw()) return; }
  cwDraw();
}
function cwRow(x, k, dead){
  const d = CWD[k] !== undefined ? CWD[k] : '', bad = d.trim() && !cwOkUrl(d.trim()), busy = CWM.busy === k;
  const meta = dead ? (dead.why === 'brak' ? 'Film usunięty albo zły adres' : 'Film prywatny albo bez dostępu') + (x.n ? ' · ' + x.n + ' ' + plN(x.n, 'wiersz', 'wiersze', 'wierszy') + ' planu' : '')
    : x.clients + ' ' + plN(x.clients, 'klient', 'klientów', 'klientów') + ' · ' + x.n + ' ' + plN(x.n, 'wiersz', 'wiersze', 'wierszy') + ' planu' + (x.last ? ' · ostatnio ' + dowDm(x.last) : '');
  return '<li class="cwr" data-cwk="' + esc(k) + '"><div class="cwn"><b>' + esc(x.name) + '</b>' + (x.inBase === false ? '<span class="pill">nowe w bazie</span>' : '') +
    '<small>' + esc(meta) + (x.as && x.as.length ? ' · w planie: ' + esc(x.as.join(', ')) : '') + '</small>' +
    (dead ? '<a class="txl" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.url) + '</a>' : '') + '</div>' +
    (x.done ? '' : '<div class="cwf"><input type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://youtu.be/…" aria-label="Link do filmu: ' + esc(x.name) + '" data-cwu="' + esc(k) + '" value="' + esc(d) + '"' + (bad ? ' aria-invalid="true"' : '') + '>' +
    '<button class="b" type="button" data-cws="' + esc(k) + '"' + (busy || !d.trim() || bad ? ' disabled' : '') + '>' + (busy ? 'Zapisuję…' : 'Zapisz') + '</button></div>') +
    (CWM.ok[k] ? '<p class="saved" role="status">' + esc(CWM.ok[k]) + '</p>' : '') + (CWM.err[k] ? '<p class="err" role="alert">' + esc(CWM.err[k]) + '</p>' : '') +
    '<p class="err" data-cwbad="' + esc(k) + '"' + (bad ? '' : ' hidden') + '>Link musi zaczynać się od https://</p></li>';
}
/** Skok ciężaru ćwiczenia (22.12.2026, kolumna Ćwiczenia „skok”): przyciski − / + i podpowiedzi „dołóż” u klientów; bez wpisu 2,5 kg */
function cwStepCard(){
  const L = CW.steps || [], dis = CWS.busy ? ' disabled' : '';
  return '<div class="card" id="cw-step"><h2>Skok ciężaru</h2><p class="legend mt0">Domyślnie 2,5 kg. Tu ustawiasz inny skok przy ćwiczeniu: u klientów zmieni przyciski − / + i podpowiedzi „możesz dołożyć”.</p>' +
    (L.length ? '<ul class="cwl">' + L.map((x, i) => '<li class="cwr cwsr"><b>' + esc(x.name) + '</b><span class="mono">' + pl(x.step) + ' kg</span><button class="cp" type="button" data-cwsd="' + i + '" aria-label="Wróć do 2,5 kg: ' + esc(x.name) + '"' + dis + '>Wróć do 2,5</button></li>').join('') + '</ul>' : '') +
    '<div class="cwsf"><input class="inp" id="cws-n" list="cws-dl" autocomplete="off" placeholder="Ćwiczenie z bazy" aria-label="Ćwiczenie" value="' + esc(CWS.name) + '"' + dis + '><datalist id="cws-dl">' + szDl() + '</datalist>' +
    '<select class="inp" id="cws-k" aria-label="Skok ciężaru"' + dis + '>' + TL.STEPS.map(k => '<option value="' + k + '"' + (String(k) === CWS.step ? ' selected' : '') + '>' + pl(k) + ' kg</option>').join('') + '</select>' +
    '<button class="b" type="button" id="cws-go"' + (CWS.busy || !CWS.name.trim() ? ' disabled' : '') + '>' + (CWS.busy ? 'Zapisuję…' : 'Zapisz') + '</button></div>' +
    (CWS.ok ? '<p class="saved" role="status">' + esc(CWS.ok) + '</p>' : '') + (CWS.err ? '<p class="err" role="alert">' + esc(CWS.err) + '</p>' : '') + '</div>';
}
function cwStepBind(){
  if (!CWN) api('trCwNazwy').then(x => { CWN = x || []; const dl = $('#cws-dl'); if (dl) dl.innerHTML = szDl(); }).catch(() => { CWN = []; });
  const go = async (nazwa, skok) => {
    CWS.busy = true; CWS.ok = CWS.err = ''; cwDraw();
    try { const r = await guard(api('trCwZmien', { nazwa, skok })), L = (CW.steps || []).filter(x => x.name !== r.name);
      CW.steps = (skok === '' ? L : L.concat({ name: r.name, step: Number(skok) })).sort((a, b) => a.name.localeCompare(b.name, 'pl'));
      CWS.name = ''; CWS.ok = '✓ ' + r.name + ': ' + (skok === '' ? '2,5' : pl(Number(skok))) + ' kg. Klienci zobaczą przy następnym otwarciu aplikacji.';
    } catch (e) { if (e.auth) { CWS.busy = false; return; } CWS.err = e.message; }
    CWS.busy = false; if (onCw()) cwDraw();
  };
  const n = $('#cws-n'), b = $('#cws-go');
  n.oninput = () => { CWS.name = n.value; b.disabled = !n.value.trim(); };
  $('#cws-k').onchange = e => { CWS.step = e.target.value; };
  b.onclick = () => go(CWS.name.trim(), CWS.step);
  document.querySelectorAll('[data-cwsd]').forEach(x => x.onclick = () => go(CW.steps[+x.dataset.cwsd].name, ''));
}
function cwDraw(){
  const r = CW, q = CWQ.trim().toLowerCase(), fit = x => !q || (x.name + ' ' + (x.as || []).join(' ')).toLowerCase().includes(q);
  const miss = r.missing.filter(fit), dead = r.dead.filter(fit), nm = r.missing.filter(x => !x.done).length, nd = r.dead.filter(x => !x.done).length;
  const at = r.at ? dowDm(r.at.slice(0, 10)) + ', ' + new Date(r.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' }) : '';
  const chk = '<div class="fr"><div><b>Kontrola linków</b><small>' + (at ? 'Sprawdzone ' + esc(at) + ', ' + r.checked + ' ' + plN(r.checked, 'link', 'linki', 'linków') + '.' : 'Linki nie były jeszcze sprawdzane.') +
    (r.trigger === false ? ' Cotygodniowe sprawdzanie wyłączone.' : ' Samo sprawdza co poniedziałek ok. 4:00.') + '</small></div>' +
    '<button class="b" type="button" id="cw-chk"' + (CWM.chk ? ' disabled' : '') + '>' + (CWM.chk ? 'Sprawdzam… (do 2 min)' : 'Sprawdź teraz') + '</button></div>' +
    (CWM.chkErr ? '<p class="err" role="alert">' + esc(CWM.chkErr) + '</p>' : '');
  $('#main').innerHTML = head('Biblioteka · filmy „Jak wykonać” do ćwiczeń z planów', 'Ćwiczenia') + subTabs('biblioteka', BIB_T, '', 'Biblioteka') + '<div class="pg"><div class="stack w2">' +
    '<div class="card"><div class="pw-f"><label>Szukaj<input type="search" id="cw-q" value="' + esc(CWQ) + '" placeholder="nazwa ćwiczenia" autocomplete="off"></label></div>' +
    '<p id="cw-sum" style="margin:0 0 4px;font-size:15px"><b>' + nm + ' ' + plN(nm, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') + ' bez filmu</b> · ' + nd + ' ' + plN(nd, 'martwy link', 'martwe linki', 'martwych linków') + ' · ' + r.links + ' z filmem w bazie</p>' + chk + '</div>' +
    (r.dead.length ? '<div class="card" id="cw-dead"><h2>Martwe linki</h2><ul class="cwl">' + (dead.length ? dead.map(x => cwRow(x, 'd:' + x.name, x)).join('') : '<li class="legend">Nic nie pasuje do wyszukiwania.</li>') + '</ul>' +
      '<p class="legend">Klient widzi przy tych ćwiczeniach link, który nie działa. Wklej nowy albo popraw adres w zakładce Ćwiczenia w arkuszu.</p></div>' : '') +
    '<div class="card" id="cw-miss"><h2>Bez filmu</h2>' + (r.missing.length ? '<ul class="cwl">' + (miss.length ? miss.map(x => cwRow(x, 'm:' + x.name)).join('') : '<li class="legend">Nic nie pasuje do wyszukiwania.</li>') + '</ul>' +
      '<p class="legend">Ćwiczenia z planów aktywnych klientów, przy których klient nie ma Twojego filmu (części kompleksu osobno), od najczęściej używanych. Link trafia do zakładki Ćwiczenia (kolumna instruktaz); klient zobaczy go przy następnym otwarciu planu. Do czasu filmu aplikacja pokazuje zdjęcia i opis z bazy, jeśli są.</p>'
      : '<div class="es"><b>Wszystkie ćwiczenia z planów mają film</b>Nowe nazwy pojawią się tu po wczytaniu planu.</div>') + '</div>' + cwStepCard() + '</div></div>';
  cwStepBind();
  const qi = $('#cw-q'); qi.oninput = e => { CWQ = e.target.value; const p = e.target.selectionStart; cwDraw(); const n = $('#cw-q'); n.focus(); try { n.setSelectionRange(p, p); } catch (er) {} };
  document.querySelectorAll('[data-cwu]').forEach(i => i.oninput = () => {
    const k = i.dataset.cwu, v = i.value.trim(); CWD[k] = i.value; delete CWM.ok[k]; delete CWM.err[k];
    const b = document.querySelector('[data-cws="' + CSS.escape(k) + '"]'); if (b) b.disabled = !v || !cwOkUrl(v);
    i.setAttribute('aria-invalid', v && !cwOkUrl(v) ? 'true' : 'false'); });
  // zły link: komunikat po wyjściu z pola (bez przerysowania listy, żeby nie zgubić kliknięcia „Zapisz”)
  document.querySelectorAll('[data-cwu]').forEach(i => i.onchange = () => { const v = i.value.trim(), e = document.querySelector('[data-cwbad="' + CSS.escape(i.dataset.cwu) + '"]'); if (e) e.hidden = !v || cwOkUrl(v); });
  document.querySelectorAll('[data-cws]').forEach(b => b.onclick = () => cwSave(b.dataset.cws));
  $('#cw-chk').onclick = async () => {
    CWM.chk = true; CWM.chkErr = ''; cwDraw();
    try { CW = await guard(api('trCwSprawdz')); } catch (e) { if (e.auth) return; CWM.chkErr = e.message; }
    CWM.chk = false; if (onCw()) cwDraw();
  };
}
async function cwSave(k){
  const name = k.slice(2), url = String(CWD[k] || '').trim();
  if (!cwOkUrl(url) || CWM.busy) return;
  CWM.busy = k; cwDraw();
  try { const r = await guard(api('trCwFilm', name, url));
    const keep = k[0] === 'd' ? CW.dead.find(x => x.name === name) : CW.missing.find(x => x.name === name);   // zapisane zostaje na liście do odświeżenia
    CW = r; if (keep) { const L = k[0] === 'd' ? CW.dead : CW.missing; if (!L.some(x => x.name === name)) L.unshift(Object.assign({}, keep, { done: true })); }
    CWM.ok[k] = '✓ Zapisano. Klient zobaczy film przy następnym otwarciu planu.'; delete CWD[k];
  } catch (e) { if (e.auth) { CWM.busy = ''; return; } CWM.err[k] = e.message; }
  CWM.busy = ''; if (onCw()) cwDraw();
}

/* ---------- Biblioteka → Szablony (v2 PR 5): te same szablony co „⋯ → Zapisz jako szablon” w „Prowadź” (trSzablony, trSzablon) ----------
 * Szablon = nazwa i ćwiczenia (serie, powt., obwód), bez kg: w „Prowadź” → Nowa jednostka aplikacja dobiera ciężar z historii klienta.
 * Lista (SZ), szkic edycji (SZE) i stan (SZM) tylko w pamięci strony. */
let SZ = null, SZE = null, SZM = { busy: '', ok: '', err: '', del: '' };
const SZ_MAXEX = 20, szOn = () => location.hash.startsWith('#biblioteka/szablony');
const szRow = () => ({ name: '', sets: 3, reps: '8', circuit: '' });
async function renderSzablony(){
  if (!SZ) { ldShow($('#main'), 'lista', head('Biblioteka', 'Szablony') + subTabs('biblioteka', BIB_T, 'szablony', 'Biblioteka'));
    try { SZ = await guard(api('trSzablony')); } catch (e) { if (!e.auth) $('#main').innerHTML = head('Biblioteka', 'Szablony') + errBox(e); return; }
    if (!szOn()) return; }
  if (!CWN) api('trCwNazwy').then(x => { CWN = x || []; const dl = $('#sz-dl'); if (dl) dl.innerHTML = szDl(); }).catch(() => { CWN = []; });
  szDraw();
}
const szDl = () => (CWN || []).slice(0, 2000).map(x => '<option value="' + esc(Array.isArray(x) ? x[0] : x) + '">').join('');
const szLine = e => esc(e.name) + ' <span class="mono">' + e.sets + ' × ' + esc(TL.repsTxt(e.reps)) + '</span>' + (e.circuit ? ' <span class="pill">obwód ' + esc(e.circuit) + '</span>' : '') +
  (e.prio || e.rpe ? ' <small class="muted">' + [e.prio, nf(e.rpe) > 0 ? 'RPE ≤ ' + pl(e.rpe) : ''].filter(Boolean).join(' · ') + '</small>' : '');
/** Czysta (jak tplRows_): błąd szkicu albo '' */
function szBad(e, list){
  const name = String(e.name || '').replace(/\s+/g, ' ').trim(), ex = e.ex.filter(x => String(x.name || '').trim());
  if (!name || name.length > 40) return 'Nazwa szablonu: 1–40 znaków.';
  if ((list || []).some(t => t.name.toLowerCase() === name.toLowerCase() && t.name.toLowerCase() !== String(e.old || '').toLowerCase())) return 'Szablon „' + name + '” już jest. Zmień nazwę albo edytuj tamten.';
  if (!ex.length) return 'Dodaj co najmniej jedno ćwiczenie.';
  if (ex.some(x => !(Number(x.sets) >= 1 && Number(x.sets) <= 40 && Number.isInteger(Number(x.sets))))) return 'Serie: 1–40 przy każdym ćwiczeniu.';
  if (ex.some(x => !String(x.reps || '').trim())) return 'Powtórzenia przy każdym ćwiczeniu (np. 8, 6-8, 30 s).';
  return '';
}
function szForm(){
  const e = SZE, busy = SZM.busy === 'save', dis = busy ? ' disabled' : '';
  const rows = e.ex.map((x, i) => '<div class="szr" data-szi="' + i + '"><span class="szn">' + (i + 1) + '</span>' +
    '<input class="inp" list="sz-dl" data-szf="name" aria-label="Ćwiczenie ' + (i + 1) + '" placeholder="Ćwiczenie" value="' + esc(x.name) + '" autocomplete="off"' + dis + '>' +
    '<label class="szs"><span>serie</span><input class="inp" type="number" min="1" max="40" inputmode="numeric" data-szf="sets" value="' + esc(x.sets) + '"' + dis + '></label>' +
    '<label class="szs"><span>powt.</span><input class="inp" data-szf="reps" value="' + esc(x.reps) + '" placeholder="8" autocomplete="off"' + dis + '></label>' +
    '<label class="szs szc"><span>obwód</span><input class="inp" data-szf="circuit" maxlength="1" value="' + esc(x.circuit) + '" placeholder="–" autocomplete="off" title="Ta sama litera przy sąsiednich ćwiczeniach = robione na zmianę"' + dis + '></label>' +
    '<span class="szm"><button class="cp" type="button" data-szmv="-1" aria-label="W górę"' + (i ? '' : ' disabled') + dis + '>' + ik('up') + '</button><button class="cp" type="button" data-szmv="1" aria-label="W dół"' + (i < e.ex.length - 1 ? '' : ' disabled') + dis + '>' + ik('down') + '</button>' +
    '<button class="cp danger" type="button" data-szx aria-label="Usuń ćwiczenie"' + (e.ex.length > 1 ? '' : ' disabled') + dis + '>' + ik('trash') + '</button></span></div>').join('');
  return '<div class="card" id="sz-form"><h2>' + (e.old ? 'Edytuj szablon' : 'Nowy szablon') + '</h2>' +
    '<label class="szl">Nazwa<input class="inp" id="sz-name" maxlength="40" value="' + esc(e.name) + '" placeholder="np. Full body A" autocomplete="off"' + dis + '></label>' +
    '<div class="szrs">' + rows + '</div><datalist id="sz-dl">' + szDl() + '</datalist>' +
    '<button class="cp" type="button" id="sz-add"' + (e.ex.length >= SZ_MAXEX ? ' disabled' : '') + dis + '>+ Ćwiczenie</button>' +
    '<div class="row2 mt14"><button class="b p" type="button" id="sz-save"' + dis + '>' + (busy ? 'Zapisuję…' : 'Zapisz szablon') + '</button><button class="b" type="button" id="sz-cancel"' + dis + '>Anuluj</button></div>' +
    (SZM.err ? '<p class="err" role="alert">' + esc(SZM.err) + '</p>' : '') +
    '<p class="legend">Bez kg: w „Prowadź” → ⋯ → Nowa jednostka → szablon aplikacja wpisze ciężar z historii klienta. Nazwy ćwiczeń podpowiada baza.</p></div>';
}
function szDraw(){
  const L = SZ || [], m = SZM;
  const list = L.length ? '<ul class="szlst">' + L.map(t => '<li data-szt="' + esc(t.name) + '"><div class="szth"><b>' + esc(t.name) + '</b><small>' + t.ex.length + ' ' + plN(t.ex.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') + ' · ' + t.ex.reduce((a, x) => a + x.sets, 0) + ' serii</small>' +
      '<span class="szb"><button class="cp" type="button" data-szw' + (m.busy ? ' disabled' : '') + ' aria-expanded="' + !!(SZW && SZW.name === t.name) + '">' + ik('add') + ' Do planu klienta</button><button class="cp" type="button" data-szed' + (m.busy ? ' disabled' : '') + '>' + ik('edit') + ' Edytuj</button><button class="cp danger" type="button" data-szdel' + (m.busy ? ' disabled' : '') + '>' +
      (m.busy === 'del:' + t.name ? 'Usuwam…' : m.del === t.name ? 'Na pewno usunąć?' : 'Usuń') + '</button></span></div>' + (SZW && SZW.name === t.name ? szwHtml(t) : '') +
      '<ol class="szex">' + t.ex.map(e => '<li>' + szLine(e) + '</li>').join('') + '</ol></li>').join('') + '</ul>'
    : '<div class="es"><b>Nie masz jeszcze szablonów</b>Zapisz jednostkę w „Prowadź” (⋯ → Zapisz jako szablon) albo dodaj szablon tutaj.</div>';
  $('#main').innerHTML = head('Biblioteka · jednostki do planów klientów i „Prowadź”', 'Szablony', SZE ? '' : '<button class="b p" type="button" id="sz-new"' + (m.busy ? ' disabled' : '') + '>+ Nowy szablon</button>') +
    subTabs('biblioteka', BIB_T, 'szablony', 'Biblioteka') + '<div class="pg"><div class="stack w2">' + (SZE ? szForm() : '') +
    (m.ok ? '<p class="saved" role="status" id="sz-ok">' + esc(m.ok) + '</p>' : '') + (!SZE && m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '') +
    '<div class="card" id="sz-list"><h2>Twoje szablony' + (L.length ? ' · ' + L.length : '') + '</h2>' + list +
    '<p class="legend">Szablony są wspólne dla wszystkich klientów i nie mają imion ani kg. Ta sama nazwa zastępuje szablon (także zapis z „Prowadź” i z okna jednostki w Kalendarzu: „Zapisz jako szablon”). Najwyżej 100 szablonów.</p></div></div></div>';
  szBind();
}
function szBind(){
  const re = () => { if (szOn()) szDraw(); };
  const nw = $('#sz-new'); if (nw) nw.onclick = () => { SZE = { name: '', old: '', ex: [szRow()] }; SZM = { busy: '', ok: '', err: '', del: '' }; re(); const n = $('#sz-name'); if (n) n.focus(); };
  document.querySelectorAll('[data-szed]').forEach(b => b.onclick = () => { const t = SZ.find(x => x.name === b.closest('[data-szt]').dataset.szt); if (!t) return;
    SZE = { name: t.name, old: t.name, ex: t.ex.map(e => Object.assign({}, e)) };   /* 4.12: tempo, prio, RPE, uwagi i sekcja zostają po edycji */
    SZM = { busy: '', ok: '', err: '', del: '' }; re(); scrollTo(0, 0); });
  document.querySelectorAll('[data-szdel]').forEach(b => b.onclick = async () => { const name = b.closest('[data-szt]').dataset.szt;
    if (SZM.del !== name) { SZM = { busy: '', ok: '', err: '', del: name }; re(); return; }
    SZM = { busy: 'del:' + name, ok: '', err: '', del: '' }; re();
    try { SZ = await guard(api('trSzablon', { name, del: true })); SZM = { busy: '', ok: '✓ Usunięto szablon „' + name + '”.', err: '', del: '' }; }
    catch (e) { SZM = { busy: '', ok: '', err: e.auth ? '' : e.message, del: '' }; }
    re(); });
  szwBind();
  if (!SZE) return;
  const e = SZE;
  $('#sz-name').oninput = ev => { e.name = ev.target.value; };
  document.querySelectorAll('[data-szi] [data-szf]').forEach(i => i.oninput = () => { const x = e.ex[+i.closest('[data-szi]').dataset.szi], f = i.dataset.szf;
    x[f] = f === 'circuit' ? i.value.trim().toUpperCase().replace(/[^A-Z]/g, '') : i.value; if (f === 'circuit' && i.value !== x[f]) i.value = x[f]; });
  document.querySelectorAll('[data-szmv]').forEach(b => b.onclick = () => { const i = +b.closest('[data-szi]').dataset.szi, j = i + Number(b.dataset.szmv);
    if (j < 0 || j >= e.ex.length) return; [e.ex[i], e.ex[j]] = [e.ex[j], e.ex[i]]; re(); });
  document.querySelectorAll('[data-szx]').forEach(b => b.onclick = () => { if (e.ex.length > 1) { e.ex.splice(+b.closest('[data-szi]').dataset.szi, 1); re(); } });
  $('#sz-add').onclick = () => { if (e.ex.length < SZ_MAXEX) { const last = e.ex[e.ex.length - 1]; e.ex.push(Object.assign(szRow(), last ? { sets: last.sets, reps: last.reps } : {})); re();
    const ins = document.querySelectorAll('[data-szf="name"]'); if (ins.length) ins[ins.length - 1].focus(); } };
  $('#sz-cancel').onclick = () => { SZE = null; SZM = { busy: '', ok: '', err: '', del: '' }; re(); };
  $('#sz-save').onclick = async () => {
    const bad = szBad(e, SZ); if (bad) { SZM.err = bad; re(); return; }
    const t = { name: e.name.replace(/\s+/g, ' ').trim(), old: e.old, ex: e.ex.filter(x => String(x.name || '').trim()).map(x => Object.assign({}, x, { name: x.name.trim(), sets: Number(x.sets), reps: String(x.reps).trim(), circuit: x.circuit || '' })) };
    SZM = { busy: 'save', ok: '', err: '', del: '' }; re();
    try { SZ = await guard(api('trSzablon', t)); SZE = null; SZM = { busy: '', ok: '✓ Zapisano szablon „' + t.name + '”. W „Prowadź” jest od następnego otwarcia treningu.', err: '', del: '' }; }
    catch (er) { SZM = { busy: '', ok: '', err: er.auth ? '' : er.message, del: '' }; }
    re();
  };
}

/* „＋ Do planu klienta” (4.12.2026, docs/zmiany/2026-12-04-szablony-do-planu.md): szablon = nowa jednostka trenera T<n> w planie klienta
 * w wybranym dniu (trSzablonWstaw: podgląd z preview, potem zapis; tydzień z daty, blok z tygodnia, kg z historii klienta). Stan SZW tylko w pamięci strony. */
let SZW = null, SZWN = 0;
const szwClients = () => ((PUL && PUL.clients) || []).filter(c => c && c.id).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'pl'));
function szwHtml(t){
  const w = SZW, cs = szwClients(), p = w.prev, dis = w.busy ? ' disabled' : '';
  const opts = '<option value="">Wybierz klienta…</option>' + cs.map(c => '<option value="' + esc(c.id) + '"' + (c.id === w.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('');
  const lines = p ? '<div class="szwp">' + p.ex.map(x => '<div><b>' + esc(x.name) + ' <small class="muted">' + esc(x.prio) + '</small></b><span class="mono">' + x.sets + ' × ' + esc(TL.repsTxt(x.reps)) +
      (nf(x.kg) > 0 ? ' · ' + pl(x.kg) + ' kg <small class="muted">z historii' + (x.kgDate ? ' ' + esc(dm(x.kgDate)) : '') + '</small>' : '') + '</span></div>').join('') + '</div>' : '';
  return '<div class="szw" id="szw"><h3>Wstaw „' + esc(t.name) + '” do planu klienta</h3>' +
    '<div class="szwr"><label class="szl">Klient<select class="inp" id="szw-k"' + dis + '>' + opts + '</select></label>' +
    '<label class="szl">Dzień<input class="inp" type="date" id="szw-d" value="' + esc(w.date) + '"' + dis + '></label>' +
    '<p class="hint" id="szw-to">' + (w.load ? 'Sprawdzam plan klienta…' : p ? '→ tydz. ' + p.week + (p.block ? ' · blok ' + esc(p.block) : '') + ' · nowa jednostka ' + esc(p.day) + ' · ' + esc(dowDm(p.date)) : w.id ? '' : 'Wybierz klienta i dzień.') + '</p></div>' + lines +
    (p ? '<p class="legend">kg = najcięższa zaliczona seria robocza z ostatniego treningu klienta z tym ćwiczeniem; bez historii puste. Po wstawieniu zmienisz wszystko w oknie jednostki („Edytuj”).</p>' : '') +
    (w.err ? '<p class="err" role="alert">' + esc(w.err) + '</p>' : '') +
    (w.ok ? '<p class="saved" role="status">' + esc(w.ok) + ' <a class="txl" href="' + kHref(w.okId, 'plan') + '">Otwórz plan klienta ›</a></p>' : '') +
    '<div class="row2 mt14"><button class="b" type="button" data-szwx' + dis + '>' + (w.ok ? 'Zamknij' : 'Anuluj') + '</button>' +
    '<button class="b" type="button" data-szwgo' + (w.busy || !p || w.load ? ' disabled' : '') + '>' + (w.busy ? 'Wstawiam…' : 'Wstaw do planu') + '</button></div></div>';
}
async function szwPrev(){
  const w = SZW; if (!w) return;
  w.prev = null; w.err = ''; w.ok = '';
  if (!w.id || !w.date) { w.load = false; szDraw(); return; }
  const n = ++SZWN; w.load = true; szDraw();
  try { const r = await guard(api('trSzablonWstaw', w.id, { name: w.name, date: w.date, preview: true })); if (n !== SZWN || SZW !== w) return; w.prev = r; }
  catch (e) { if (n !== SZWN || SZW !== w) return; w.err = e.auth ? '' : e.message; }
  w.load = false; if (szOn()) szDraw();
}
function szwBind(){
  document.querySelectorAll('[data-szw]').forEach(b => b.onclick = () => { const name = b.closest('[data-szt]').dataset.szt;
    if (SZW && SZW.name === name) { SZW = null; szDraw(); return; }
    SZW = { name, id: '', date: (PUL && PUL.today) || '', prev: null, busy: false, load: false, err: '', ok: '' }; szDraw(); const k = $('#szw-k'); if (k) k.focus(); });
  if (!SZW) return;
  const k = $('#szw-k'), d = $('#szw-d');
  if (k) k.onchange = () => { SZW.id = k.value; szwPrev(); };
  if (d) d.onchange = () => { SZW.date = d.value; szwPrev(); };
  const x = document.querySelector('[data-szwx]'); if (x) x.onclick = () => { SZW = null; szDraw(); };
  const g = document.querySelector('[data-szwgo]'); if (g) g.onclick = async () => {
    const w = SZW; if (!w || !w.prev || w.busy) return;
    w.busy = true; w.err = ''; szDraw();
    try { const r = await guard(api('trSzablonWstaw', w.id, { name: w.name, date: w.date }));
      const c = szwClients().find(c => c.id === w.id) || {};
      delete CK[w.id]; Object.keys(KAL).forEach(q => delete KAL[q]);
      Object.assign(w, { ok: '✓ Wstawiono do planu: ' + (c.name || w.id) + ' · tydz. ' + r.week + ' · ' + r.day + ' · ' + dowDm(r.date) + '.', okId: w.id, prev: null }); }
    catch (e) { w.err = e.auth ? '' : e.message; }
    w.busy = false; if (szOn()) szDraw();
  };
}

/* ---------- Rozliczenia → Pakiety (v2 PR 5): pakiety wszystkich klientów (trPakiety, pkgList_), najmniej zostało na górze ---------- */
let PKA = null;   // odpowiedź trPakiety, tylko w pamięci strony
async function renderPakiety(){
  const top = head('Rozliczenia · pakiety treningów personalnych', 'Pakiety') + subTabs('rozliczenia', ROZ_T, 'pakiety', 'Rozliczenia');
  if (!PKA) { ldShow($('#main'), 'lista', top);
    try { PKA = await guard(api('trPakiety')); } catch (e) { if (!e.auth) $('#main').innerHTML = top + errBox(e); return; }
    if (!location.hash.startsWith('#rozliczenia/pakiety')) return; }
  const L = PKA.list || [], on = L.filter(x => x.on), warn = on.filter(x => pkgLv(x) !== 'lv-ok');
  const val = on.reduce((a, x) => a + (x.price && x.n ? x.price / x.n * Math.max(0, x.left) : 0), 0);
  const row = x => '<tr class="row' + (x.on ? '' : ' off') + '" data-pk="' + esc(x.id) + '"><td><a class="who" href="' + kHref(x.id, 'przeglad') + '">' + esc(x.name) + '</a>' + (x.on ? '' : ' <span class="muted">nieaktywny</span>') + '</td>' +
    '<td><span class="pill ' + pkgLv(x) + '">' + esc(pkgLeft(x)) + '</span></td>' +
    '<td class="mono">' + x.used + ' / ' + x.n + '</td>' +
    '<td class="nw">' + (x.to ? (x.to < PKA.today ? '<span class="bad">wygasł ' + esc(dm(x.to)) + '</span>' : esc(dm(x.to))) : '<span class="muted">bez terminu</span>') + '</td>' +
    '<td class="nw">' + (x.price ? esc(zl(x.price)) + '<small class="muted"> · ' + esc(zl(x.price / x.n)) + '/tr.</small>' : '–') + '</td>' +
    '<td class="nw">' + (x.last ? esc(dowDm(x.last)) : '–') + '</td><td class="nw muted">' + esc(dm(x.from)) + (x.show ? '' : ' · <span title="Klient nie widzi licznika w aplikacji">ukryty</span>') + '</td></tr>';
  $('#main').innerHTML = top + '<div class="pg"><div class="card" id="pk-all">' +
    (L.length ? '<p class="pks" id="pk-sum"><b>' + on.length + ' ' + plN(on.length, 'aktywny pakiet', 'aktywne pakiety', 'aktywnych pakietów') + '</b>' +
      (warn.length ? ' · <span class="warn">' + warn.length + ' do odnowienia</span>' : '') + (val ? ' · niewykorzystane ok. ' + esc(zl(Math.round(val))) : '') + '</p>' +
      '<div class="tw"><table class="pkt"><thead><tr><th>Klient</th><th>Zostało</th><th>Wykorzystane</th><th>Ważny do</th><th>Cena</th><th>Ostatni trening</th><th>Kupiony</th></tr></thead><tbody>' + L.map(row).join('') + '</tbody></table></div>' +
      '<p class="legend">Od ostatniego zakupu: trening zakończony w „Prowadź” z „Zdejmij z pakietu” albo korekta w karcie klienta zdejmuje 1 wejście. Pomarańczowe: zostały ' + PKG_LOW + ' lub mniej albo ważność kończy się w ' + PKG_DAYS + ' dni; czerwone: treningi poza pakietem. Nowy pakiet i korekty dodasz w karcie klienta (klik w imię).</p>'
      : '<div class="es"><b>Żaden klient nie ma pakietu</b>Pakiet dodasz w karcie klienta → Przegląd → „+ Nowy pakiet”.</div>') + '</div></div>';
}

/* ---------- ustawienia: klucz Claude API (trAI, trUstawAI); panel widzi tylko końcówkę klucza ---------- */
let AIS = null, AIM = { ok: '', err: '', busy: false, del: false };
/** Ustawienia panelu w sekcjach (#ustawienia/<ai|maile|dane>) */
const US = [['ai', 'Asystent AI', 'klucz Claude API i zasady'], ['ja', 'Mój trening', 'Twój plan w aplikacji'], ['maile', 'Maile', 'godzina i wyniki'], ['dane', 'Dane i kopie', 'Dysk, kopia arkusza']];
const usSec = () => { const s = location.hash.split('/')[1] || ''; return US.some(u => u[0] === s) ? s : 'ai'; };
const usNav = sec => '<nav class="snav" aria-label="Ustawienia panelu">' + US.map(u => '<a href="#ustawienia/' + u[0] + '" aria-current="' + (u[0] === sec ? 'page' : 'false') + '">' + u[1] + '<small>' + u[2] + '</small></a>').join('') + '</nav>';
async function renderUstawienia(){
  if (!AIS) { ldShow($('#main'), 'lista', head('Panel trenera', 'Ustawienia'));
    try { [AIS, MS, DY, ZS, MJ] = await Promise.all([guard(api('trAI')), guard(api('trMail')), guard(api('trDysk')), guard(api('trZasady')), guard(api('trMojTrening'))]); ZD = null; } catch (e) { if (!e.auth) $('#main').innerHTML = head('Panel trenera', 'Ustawienia') + errBox(e); return; }
    if (!location.hash.startsWith('#ustawienia')) return; }
  const a = AIS, m = AIM, dis = m.busy ? ' disabled' : '';
  const sec = usSec(), aiCard = '<div class="card w1" id="aikey-card"><h2>Szkic AI · klucz Claude API</h2>' +
    '<p class="kstat"><span class="dot' + (a.set ? ' on' : '') + '"></span>' + (a.set ? '<span>Klucz ustawiony <span class="mono">' + esc(a.end) + '</span> · dziś ' + a.n + ' z ' + a.limit + ' szkiców</span>' : '<span>Brak klucza: „Szkic AI” jest wyłączony.</span>') + '</p>' +
    '<div class="keyf"><label for="aikey">' + (a.set ? 'Nowy klucz (zastąpi obecny)' : 'Klucz') + '</label><input id="aikey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"' + dis + '></div>' +
    '<div class="row"><button class="b p" type="button" id="aikey-save"' + dis + '>' + (m.busy ? 'Sprawdzam klucz…' : 'Zapisz klucz') + '</button>' +
    (a.set ? '<button class="b" type="button" id="aikey-del"' + dis + '>' + (m.del ? 'Na pewno usunąć?' : 'Usuń klucz') + '</button>' : '') + '</div>' +
    (m.ok ? '<p class="saved" role="status">' + esc(m.ok) + '</p>' : '') + (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '') +
    '<p class="legend">Klucz założysz na <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a> → API Keys → Create Key. Przed zapisem sprawdzam go w Anthropic (bez opłaty). ' +
    'Klucz trafia do ustawień skryptu arkusza, nie do arkusza ani do tej strony: tutaj widać tylko 4 ostatnie znaki.</p></div>' + '';
  const body = sec === 'maile' ? mailCard() : sec === 'dane' ? dyskCard() : sec === 'ja' ? jaCard() : aiCard + zasadyCard();
  $('#main').innerHTML = head('Panel trenera', 'Ustawienia') + '<div class="pg"><div class="sgrid">' + usNav(sec) + '<div class="stack" id="us-' + sec + '">' + body + '</div></div></div>';
  const save = async key => {
    Object.assign(AIM, { busy: true, ok: '', err: '', del: false }); renderUstawienia();
    try { const r = await guard(api('trUstawAI', key)); AIS = r;
      AIM.ok = !key ? 'Klucz usunięty. Szkic AI jest wyłączony.' : r.checked ? '✓ Zapisano. Klucz działa, możesz robić szkice.' : 'Zapisano, ale Anthropic nie odpowiedział, więc klucza nie udało się sprawdzić. Spróbuj szkicu.'; }
    catch (e) { if (!e.auth) AIM.err = e.message; }
    AIM.busy = false; if (location.hash.startsWith('#ustawienia')) renderUstawienia();
  };
  if ($('#aikey-save')) $('#aikey-save').onclick = () => { const k = $('#aikey').value.trim(); if (!k) { Object.assign(AIM, { err: 'Wklej klucz.', ok: '' }); renderUstawienia(); return; } save(k); };
  const del = $('#aikey-del'); if (del) del.onclick = () => { if (!AIM.del) { Object.assign(AIM, { del: true, ok: '', err: '' }); renderUstawienia(); return; } save(''); };
  if (sec === 'ai') zasadyBind();
  if (sec === 'ja') jaBind();
  const kb = $('#kopia-go'); if (kb) kb.onclick = async () => {
    if (DYM.busy) return; DYM = { busy: true, ok: '', err: '' }; renderUstawienia();
    try { DY = await guard(api('trKopia')); DYM = { busy: false, ok: '✓ Kopia zapisana.', err: '' }; }
    catch (e) { DYM = { busy: false, ok: '', err: e.auth ? '' : e.message }; }
    if (location.hash.startsWith('#ustawienia')) renderUstawienia();
  };
  document.querySelectorAll('[data-hour]').forEach(b => b.onclick = async () => {
    const h = Number(b.dataset.hour); if (!MS || h === MS.hour || MH.busy) return;
    MH = { busy: true, ok: '', err: '' }; renderUstawienia();
    try { MS = await guard(api('trMailUstaw', h)); MH = { busy: false, ok: '✓ Zapisano. Mail wychodzi teraz ok. ' + h + ':00.', err: '' }; }
    catch (e) { MH = { busy: false, ok: '', err: e.auth ? '' : e.message }; }
    if (location.hash.startsWith('#ustawienia')) renderUstawienia();
  });
}
let MH = { busy: false, ok: '', err: '' };
/* ---------- „Mój trening” (trMojTrening): który klient to Ty; aplikacja na Twoich urządzeniach wraca do tego planu ---------- */
let MJ = null, MJM = { busy: false, ok: '', err: '' };   // {ja, opcje} i stan zapisu, tylko w pamięci strony
function jaCard(){
  const ja = MJ && MJ.ja, m = MJM, dis = m.busy ? ' disabled' : '', ops = (MJ && MJ.opcje) || [];
  return '<div class="card w1" id="ja-card"><h2>Mój trening</h2>' +
    '<p class="kstat"><span class="dot' + (ja ? ' on' : '') + '"></span><span>' + (ja ? 'Twój plan: <b>' + esc(ja.name) + '</b>' : 'Nie wskazano, który klient to Ty.') + '</span></p>' +
    '<div class="keyf"><label for="ja-sel">Twoje konto w zakładce Klienci</label><select id="ja-sel"' + dis + '><option value="">— nie trenuję w aplikacji —</option>' +
    ops.map(o => '<option value="' + esc(o.id) + '"' + (ja && ja.id === o.id ? ' selected' : '') + '>' + esc(o.name) + ' (' + esc(o.id) + ')</option>').join('') + '</select></div>' +
    '<div class="row"><button class="b p" type="button" id="ja-save"' + dis + '>' + (m.busy ? 'Zapisuję…' : 'Zapisz') + '</button></div>' +
    (m.ok ? '<p class="saved" role="status">' + esc(m.ok) + '</p>' : '') + (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '') +
    '<p class="legend">Na każdym urządzeniu, na którym logujesz się do panelu, „Mój trening ›” otwiera ten plan, a przycisk „Panel trenera” widać tylko w nim. ' +
    'Link klienta otwarty u Ciebie pokazuje pasek „Widok klienta” i nie zastępuje Twojego planu. Klienci niczego nie zauważą.</p></div>';
}
function jaBind(){
  const b = $('#ja-save'); if (!b) return;
  b.onclick = async () => {
    if (MJM.busy) return; const id = $('#ja-sel').value;
    MJM = { busy: true, ok: '', err: '' }; renderUstawienia();
    try { MJ = await guard(api('trMojTrening', id)); ownSync(MJ.ja); if (PUL) PUL.ja = MJ.ja;
      MJM = { busy: false, ok: MJ.ja ? '✓ Zapisano. „Mój trening” otwiera teraz plan: ' + MJ.ja.name + '.' : '✓ Zapisano. Nie wskazano planu.', err: '' }; }
    catch (e) { MJM = { busy: false, ok: '', err: e.auth ? '' : e.message }; }
    if (location.hash.startsWith('#ustawienia')) renderUstawienia();
  };
}
/* ---------- asystent AI klienta (Agent.gs): zasady trenera w Ustawieniach, klucz API i uprawnienia w ustawieniach klienta ---------- */
let ZS = null, ZD = null, ZM = { busy: false, ok: '', err: '' };      // zasady (trZasady), szkic, stan zapisu; tylko w pamięci strony
const AGS = {}, AGD = {};                                               // klient → ustawienia API (trAgent) i szkic zmian
let AGM = { id: '', busy: '', ok: '', err: '', sure: '', key: '', cp: '' };
const AG_LIM = { skok_kg: [0, 10, 2.5], zapisy: [10, 200, 10], propozycje: [0, 20, 1], zgloszenia: [1, 30, 1], limit: [10, 500, 10] };
const AG_TEMAT = { czerwona_flaga: 'czerwona flaga', bol: 'ból', plan: 'pytanie o plan', ciezar: 'pytanie o ciężar', status: 'sygnał w podsumowaniu', fail: 'nieudane serie', pominiete: 'pominięte treningi', dieta: 'dieta', cel: 'zmiana celu', zawody: 'zawody', inne: 'zgłoszenie' };
const AG_TYP = { zamiana: 'zamiana', ciezar: 'ciężar', serie: 'serie', trening: 'dodatkowy trening' };
const agNumH = (f, v, u) => { const [mn, mx, st] = AG_LIM[f]; return '<div class="num"><button type="button" data-agnum="' + f + '" data-d="-' + st + '"' + (v <= mn ? ' disabled' : '') + ' aria-label="mniej">−</button><output>' + pl(v) + (u || '') +
  '</output><button type="button" data-agnum="' + f + '" data-d="' + st + '"' + (v >= mx ? ' disabled' : '') + ' aria-label="więcej">+</button></div>'; };
const agSwH = (f, v, lbl) => '<button type="button" class="sw" role="switch" data-agsw="' + f + '" aria-checked="' + !!v + '" aria-label="' + esc(lbl) + '"></button>';
function agCtl(st, re){   // osobne atrybuty: na stronie klienta data-sw / data-num należą do formularza klienta (klCtl)
  document.querySelectorAll('[data-agsw]').forEach(b => b.onclick = () => { st[b.dataset.agsw] = !st[b.dataset.agsw]; re(); });
  document.querySelectorAll('[data-agnum]').forEach(b => b.onclick = () => { const f = b.dataset.agnum, l = AG_LIM[f]; st[f] = Math.min(l[1], Math.max(l[0], Math.round((st[f] + Number(b.dataset.d)) * 10) / 10)); re(); });
}
const zsCh = () => { const z = ZS || {}, d = ZD; return !!d && (d.t !== (z.tekst || '') || Object.keys(d.l).some(k => d.l[k] !== (z.limity || {})[k])); };
function zasadyCard(){
  const z = ZS || { tekst: '', limity: { skok_kg: 2.5, zapisy: 50, propozycje: 5, zgloszenia: 10 }, at: '' };
  const d = ZD = ZD || { t: z.tekst, l: Object.assign({}, z.limity) }, dis = ZM.busy ? ' disabled' : '';
  return '<div class="card w1" id="zasady-card"><h2>Asystent AI klienta · zasady trenera</h2>' +
    '<p class="kstat"><span class="dot' + (z.tekst ? ' on' : '') + '"></span><span>' + (z.tekst ? 'Zapisane ' + esc(mailAt(z.at)) + ' · ' + z.tekst.length + ' znaków' : 'Brak zasad: bot klienta zna tylko twarde reguły serwera.') + '</span></p>' +
    '<div class="agta"><label for="zs-t">Zasady z projektu trenera: sekcje 1–4 i 6</label><textarea id="zs-t" rows="10" spellcheck="false"' + dis + '>' + esc(d.t) + '</textarea></div>' +
    '<p class="legend">Ten tekst dostaje bot każdego klienta, więc bez imion i bez sekcji 5. Ograniczenia jednej osoby (zdrowie, kontuzje) wklejasz w jej ustawieniach: Klienci → Ustawienia → Asystent AI.</p>' +
    '<div class="frm">' +
    frH('Skok ciężaru', 'Najwyżej tyle kg ponad ciężar na dziś w propozycji bota (reguła 1.9).', agNumH('skok_kg', d.l.skok_kg, ' kg')) +
    frH('Zapisy dziennie', 'Serie i treningi zapisane przez bota jednego klienta.', agNumH('zapisy', d.l.zapisy)) +
    frH('Propozycje dziennie', 'Zmiany planu do Twojej akceptacji. 0 = bot nie proponuje.', agNumH('propozycje', d.l.propozycje)) +
    frH('Zgłoszenia dziennie', 'Ból, czerwone flagi i pytania do Ciebie.', agNumH('zgloszenia', d.l.zgloszenia)) + '</div>' +
    '<div class="row2 mt12"><button class="b p" type="button" id="zs-save"' + (zsCh() && !ZM.busy ? '' : ' disabled') + '>' + (ZM.busy ? 'Zapisuję…' : 'Zapisz zasady') + '</button>' +
    (ZM.ok ? '<span class="saved" role="status">' + esc(ZM.ok) + '</span>' : '') + '</div>' + (ZM.err ? '<p class="err" role="alert">' + esc(ZM.err) + '</p>' : '') + '</div>';
}
function zasadyBind(){
  const re = () => { ZM.ok = ''; if (location.hash.startsWith('#ustawienia')) renderUstawienia(); };
  agCtl(ZD.l, re);
  const t = $('#zs-t'); if (t) t.oninput = () => { ZD.t = t.value; const b = $('#zs-save'); if (b && !ZM.busy) b.disabled = !zsCh(); };
  const b = $('#zs-save'); if (b) b.onclick = async () => {
    ZM = { busy: true, ok: '', err: '' }; renderUstawienia();
    try { ZS = await guard(api('trZasadyUstaw', ZD.t, ZD.l)); ZD = null; ZM = { busy: false, ok: '✓ Zapisano. Boty klientów dostaną nowe zasady przy następnym pytaniu.', err: '' }; }
    catch (e) { ZM = { busy: false, ok: '', err: e.auth ? '' : e.message }; }
    if (location.hash.startsWith('#ustawienia')) renderUstawienia();
  };
}
const AG_F = ['read', 'write', 'prop', 'auto', 'limit', 'ogr'];
function agentCard(k){
  const a = AGS[k.id], m = AGM.id === k.id ? AGM : { busy: '', ok: '', err: '', sure: '', key: '', cp: '' }, dis = m.busy ? ' disabled' : '';
  const h = '<div class="card" id="agent"><h2>Asystent AI klienta (API)</h2>';
  if (!a) return h + (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '<p class="muted">Ładowanie…</p>') + '</div>';
  const d = AGD[k.id] = AGD[k.id] || { read: a.read, write: a.write, prop: a.prop, auto: !!a.auto, limit: a.limit, ogr: a.ogr }, ch = AG_F.some(f => d[f] !== a[f]);
  const stat = a.on ? 'Włączony · klucz …' + esc(a.end) + (a.at ? ' od ' + esc(dm(a.at.slice(0, 10))) : '') + ' · dziś ' + a.dzis + ' z ' + a.limit + ' zapytań' : 'Wyłączony: bot klienta nie ma dostępu.';
  const url = String(window.API_URL || '');
  return h + '<p class="kstat"><span class="dot' + (a.on ? ' on' : '') + '"></span><span>' + stat + '</span></p>' +
    (m.key ? '<div class="okbox" role="status"><b>Klucz dla bota ' + esc(k.name) + '</b>Pokazuję go tylko teraz. Klient wpisuje go w ustawieniach swojego bota (nie w czacie).' +
      '<div class="linkbox mono agkey" id="ag-key">' + esc(m.key) + '</div><button class="cp' + (m.cp === 'key' ? ' done' : '') + '" type="button" id="ag-cpkey">' + (m.cp === 'key' ? '✓ Skopiowano' : ik('copy') + ' Kopiuj klucz') + '</button></div>' : '') +
    '<div class="row2"><button class="' + (a.on ? 'cp' : 'b p') + '" type="button" id="ag-new"' + dis + '>' + (m.busy === 'nowy' ? 'Tworzę…' : m.sure === 'nowy' ? 'Na pewno? Stary klucz przestanie działać' : a.on ? 'Nowy klucz' : 'Utwórz klucz i włącz') + '</button>' +
    (a.has ? '<button class="cp danger" type="button" id="ag-off"' + dis + '>' + (m.busy === 'wylacz' ? 'Wyłączam…' : m.sure === 'wylacz' ? 'Na pewno wyłączyć?' : 'Wyłącz dostęp') + '</button>' : '') + '</div>' +
    (a.on ? '' : '<p class="agoffn" id="ag-offn">Zadziała po utworzeniu klucza. Bez klucza bot nie ma żadnego dostępu.</p>') +
    '<fieldset class="agset' + (a.on ? '' : ' off') + '"' + (a.on ? '' : ' disabled') + '><div class="frm">' +   // bez klucza wszystko wyszarzone: przełączniki to tylko ustawienia na potem
    frH('Odczyt', 'Zasady, plan, historia serii, ciężar na dziś. Bez bólu i dyspozycji.', agSwH('read', d.read, 'Odczyt')) +
    frH('Zapis', 'Serie z planu i własne treningi (jak w aplikacji).', agSwH('write', d.write, 'Zapis')) +
    frH('Propozycje zmian planu', 'Zamiana, ciężar, serie, dodatkowy trening: czekają na Ciebie, plan bez zmian.', agSwH('prop', d.prop, 'Propozycje zmian planu')) +
    frH('Sam skraca i zamienia', 'Bez czekania na Ciebie: skraca trening (najpierw B od końca, A i K zostają) i zamienia ćwiczenie w ramach ustawienia „Zamiana” (bez bojów). Widzisz to na ekranie Dziś w „Zrobił sam” z przyciskiem Cofnij.', agSwH('auto', d.auto, 'Sam skraca i zamienia')) +
    frH('Zapytania dziennie', 'Wszystkie akcje bota tego klienta razem.', agNumH('limit', d.limit)) + '</div>' +
    '<div class="agta"><label for="ag-ogr">Ograniczenia tego klienta (jego część sekcji 5)</label><textarea id="ag-ogr" rows="4"' + dis + '>' + esc(d.ogr) + '</textarea></div>' +
    '<p class="legend">To dane o zdrowiu: widzi je tylko bot tego klienta, zostają w arkuszu.</p>' +
    (a.on ? '<div class="row2 mt10"><button class="b p" type="button" id="ag-save"' + (ch && !m.busy ? '' : ' disabled') + '>' + (m.busy === 'save' ? 'Zapisuję…' : 'Zapisz') + '</button></div>' : '') + '</fieldset>' +
    (m.ok ? '<p class="saved" role="status">' + esc(m.ok) + '</p>' : '') + (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '') +
    '<div class="sec nob">Dla bota</div><div class="row2"><button class="cp' + (m.cp === 'ins' ? ' done' : '') + '" type="button" id="ag-ins">' + (m.cp === 'ins' ? '✓ Skopiowano' : ik('copy') + ' Kopiuj instrukcję dla bota') + '</button>' +
    '<a class="cp" id="ag-oapi" download="sila-z-ruchu-api.json" href="data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(TL.agOpenApi(url), null, 2)) + '">' + ik('download') + ' Opis API (OpenAPI)</a></div>' +
    '<p class="legend">Klucz idzie w adresie (?api=…), bo skrypt Google nie czyta nagłówków. Wystarczy to botom pisanym samodzielnie i automatyzacjom (Make, n8n). ChatGPT i Claude jako „narzędzie” dojdą w następnym kroku.</p>' +
    (a.dziennik && a.dziennik.length ? '<div class="sec nob">Ostatnie zapytania</div><ul class="aglog">' + a.dziennik.map(l => '<li><span class="mono">' + esc(mailAt(l.at)) + '</span> <b>' + esc(l.fn) + '</b> ' +
      (l.ok ? '<span class="saved">ok</span>' : '<span class="err">odmowa</span>' + (l.why ? ' · ' + esc(l.why) : '')) + '</li>').join('') + '</ul>' : '') + '</div>';
}
function agentBind(k, re){
  const id = k.id, set = x => { AGM = Object.assign({ id, busy: '', ok: '', err: '', sure: '', key: AGM.id === id ? AGM.key : '', cp: '' }, x); re(); };
  if (!AGS[id]) { if (AGM.id !== id || !AGM.busy) { AGM = { id, busy: 'load', ok: '', err: '', sure: '', key: '', cp: '' };
    guard(api('trAgent', id)).then(r => { AGS[id] = r; AGM.busy = ''; re(); }).catch(e => { AGM.busy = ''; AGM.err = e.auth ? '' : e.message; re(); }); } return; }
  const d = AGD[id];
  agCtl(d, () => { AGM.ok = ''; re(); });
  const t = $('#ag-ogr'); if (t) t.oninput = () => { d.ogr = t.value; const b = $('#ag-save'); if (b && !AGM.busy) b.disabled = !AG_F.some(f => d[f] !== AGS[id][f]); };
  const key = async mode => {
    if ((mode === 'wylacz' || AGS[id].has) && !(AGM.id === id && AGM.sure === mode)) return set({ sure: mode });   // drugie dotknięcie
    set({ busy: mode, key: '' });
    try { const r = await guard(api('trAgentKlucz', id, mode)); AGS[id] = r; delete AGD[id];
      const kk = (KL || []).find(x => x.id === id); if (kk) kk.ai = !!r.on;   // znacznik AI na liście klientów
      set({ key: r.key || '', ok: mode === 'wylacz' ? 'Dostęp wyłączony. Bot klienta dostaje teraz „Brak dostępu”.' : '' }); }
    catch (e) { set({ err: e.auth ? '' : e.message }); }
  };
  const nb = $('#ag-new'); if (nb) nb.onclick = () => key('nowy');
  const ob = $('#ag-off'); if (ob) ob.onclick = () => key('wylacz');
  const ck = $('#ag-cpkey'); if (ck) ck.onclick = async () => { if (await copyTxt(AGM.key)) { AGM.cp = 'key'; re(); } };
  const ci = $('#ag-ins'); if (ci) ci.onclick = async () => { if (await copyTxt(TL.agInstrukcja(String(window.API_URL || ''), k.name))) { AGM = Object.assign({}, AGM, { id, cp: 'ins' }); re(); } };
  const sv = $('#ag-save'); if (sv) sv.onclick = async () => {
    set({ busy: 'save' });
    try { AGS[id] = await guard(api('trAgentUstaw', id, d)); delete AGD[id]; set({ ok: '✓ Zapisano.' }); }
    catch (e) { set({ err: e.auth ? '' : e.message }); }
  };
}
/* czat „Wypróbuj asystenta” (trAsystent, apps-script/Agent.gs): trener pisze jako klient; rozmowa tylko w pamięci strony.
   Mikrofon: rozpoznawanie mowy przeglądarki (Web Speech API, pl-PL), bez nowych adresów; gdzie go nie ma, przycisku też nie ma. */
const SPEECH = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const MIC_ICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M9 21h6"/></svg>';
let MICR = null;
let ACH = { id: '', msgs: [], busy: false, err: '', real: false, draft: '', cost: 0 };
function agChatCard(k){
  const c = ACH.id === k.id ? ACH : { msgs: [], busy: false, err: '', real: false, draft: '', cost: 0 }, dis = c.busy ? ' disabled' : '';
  const steps = st => st && st.length ? '<ul class="acst">' + st.map(x => '<li class="' + (x.ok ? 'ok' : 'no') + '"><span class="mono">' + esc(x.fn) + '</span>' + (x.args ? ' <small>' + esc(x.args) + '</small>' : '') +
    (x.ok ? ' ✓' : ' ✕ ' + esc(x.info)) + '</li>').join('') + '</ul>' : '';
  const bub = m => '<div class="acm ' + (m.role === 'user' ? 'u' : 'a') + '"><div class="acb">' + esc(m.text).replace(/\n/g, '<br>') + '</div>' + steps(m.steps) + (m.cost ? '<small class="acx">ok. ' + esc(pl(Math.round(m.cost * 1000) / 1000)) + ' USD</small>' : '') + '</div>';
  const open = c.open || c.msgs.length || c.busy || c.draft;   // zwinięty do jednej linii, dopóki trener go nie otworzy (sprawdzenie po zmianie zasad)
  return '<details class="card achd" id="agchat"' + (open ? ' open' : '') + '><summary><h2>Wypróbuj asystenta</h2><span class="muted">po zmianie zasad</span></summary>' +
    '<p class="legend t2 mt0 lh">Piszesz jako ' + esc(k.name) + '. Asystent widzi plan, historię, Twoje zasady i ograniczenia tego klienta, tak jak bot klienta. Płacisz z klucza Claude API panelu (Ustawienia).</p>' +
    frH('Zapisuj naprawdę', c.real ? 'Serie, treningi, propozycje i zgłoszenia trafiają do arkusza.' : 'Wyłączone: serwer sprawdza zapisy regułami, ale nic nie zapisuje.',
      '<button class="sw" type="button" role="switch" id="ach-real" aria-label="Zapisuj naprawdę" aria-checked="' + !!c.real + '"' + dis + '></button>') +
    '<div class="acl" id="ach-list" aria-live="polite">' + (c.msgs.length ? c.msgs.map(bub).join('') : '<p class="muted">Napisz np. „Co mam dziś?”, „Zrobiłem 3×5 po 100 kg, ciężko” albo „Boli mnie kolano”.</p>') +
    (c.busy ? '<p class="muted acw">Asystent myśli…</p>' : '') + '</div>' +
    (c.err ? '<p class="err" role="alert">' + esc(c.err) + '</p>' : '') +
    '<div class="agta"><label for="ach-in">Wiadomość od klienta</label><div class="acin"><textarea id="ach-in" rows="3"' + dis + '>' + esc(c.draft) + '</textarea>' +
    (SPEECH ? '<button class="mic' + (c.mic ? ' on' : '') + '" type="button" id="ach-mic" aria-label="' + (c.mic ? 'Zatrzymaj dyktowanie' : 'Dyktuj') + '" aria-pressed="' + !!c.mic + '"' + dis + '>' + MIC_ICO + '</button>' : '') + '</div>' +
    (c.mic ? '<p class="legend acmic" role="status">● Słucham… mów, tekst wpisuje się sam</p>' : '') + '</div>' +
    '<div class="row2 mt10"><button class="b p" type="button" id="ach-go"' + (c.busy || !c.draft.trim() ? ' disabled' : '') + '>Wyślij</button>' +
    (c.msgs.length ? '<button class="cp" type="button" id="ach-clr"' + dis + '>Nowa rozmowa</button>' : '') +
    (c.cost ? '<span class="legend">Koszt rozmowy ok. ' + esc(pl(Math.round(c.cost * 100) / 100)) + ' USD</span>' : '') + '</div></details>';
}
function agChatBind(k, re){
  const id = k.id;
  if (ACH.id !== id) ACH = { id, msgs: [], busy: false, err: '', real: false, draft: '', cost: 0 };
  const dt = $('#agchat'); if (dt) dt.ontoggle = () => { ACH.open = dt.open; };
  const l = $('#ach-list'); if (l) l.scrollTop = l.scrollHeight;
  const t = $('#ach-in'); if (t) t.oninput = () => { ACH.draft = t.value; const b = $('#ach-go'); if (b) b.disabled = ACH.busy || !t.value.trim(); };
  const rl = $('#ach-real'); if (rl) rl.onclick = () => { ACH.real = !ACH.real; re(); };
  const mic = $('#ach-mic'); if (mic) mic.onclick = () => {
    if (MICR) { MICR.stop(); return; }
    const r = new SPEECH(), base = ACH.draft ? ACH.draft.replace(/\s*$/, ' ') : '';
    r.lang = 'pl-PL'; r.interimResults = true; r.continuous = false;
    r.onresult = ev => { let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript;
      ACH.draft = base + t.trim(); const ta = $('#ach-in'); if (ta) { ta.value = ACH.draft; const b = $('#ach-go'); if (b) b.disabled = ACH.busy || !ACH.draft.trim(); } };
    r.onerror = ev => { ACH.err = ev.error === 'not-allowed' ? 'Przeglądarka nie pozwoliła na mikrofon: zezwól w ustawieniach strony.' : ev.error === 'no-speech' ? '' : 'Dyktowanie nie zadziałało (' + ev.error + ').'; };
    r.onend = () => { MICR = null; ACH.mic = false; if (ACH.id === id) re(); };
    try { r.start(); MICR = r; ACH.mic = true; ACH.err = ''; re(); } catch (e) { MICR = null; ACH.err = 'Dyktowanie nie zadziałało.'; re(); }
  };
  const cl = $('#ach-clr'); if (cl) cl.onclick = () => { ACH = { id, msgs: [], busy: false, err: '', real: ACH.real, draft: '', cost: 0, open: true }; re(); };
  const go = $('#ach-go'); if (go) go.onclick = async () => {
    const txt = ACH.draft.trim(); if (!txt || ACH.busy) return;
    if (MICR) MICR.stop();
    ACH.msgs.push({ role: 'user', text: txt }); ACH.draft = ''; ACH.busy = true; ACH.err = ''; re();
    try {
      const r = await guard(api('trAsystent', id, ACH.msgs.map(m => ({ role: m.role, text: m.text, steps: m.steps })), { real: ACH.real }));
      if (ACH.id !== id) return;
      ACH.msgs.push({ role: 'assistant', text: r.text, steps: r.steps || [], cost: Number(r.cost) || 0 }); ACH.cost += Number(r.cost) || 0;
    } catch (e) { if (ACH.id !== id) return; ACH.msgs.pop(); ACH.draft = txt; ACH.err = e.auth ? '' : e.message; }
    ACH.busy = false; re();
  };
}
let DY = null, DYM = { busy: false, ok: '', err: '' };   // miejsce na Dysku i kopie arkusza (trDysk, trKopia; apps-script/Kopia.gs)
const gb = b => pl(Math.round(b / 1024 / 1024 / 102.4) / 10);
function dyskCard(){
  const d = DY || {}, s = d.dysk, k = d.kopie || [];
  const pct = s && s.limit ? Math.min(100, Math.round(s.used / s.limit * 100)) : 0;
  const space = !s ? '<p class="mstat">Google nie podał miejsca na Dysku.</p>' : !s.limit ? '<p class="mstat">Zajęte ' + gb(s.used) + ' GB, Dysk bez limitu.</p>'
    : '<div class="fr"><div><b>Miejsce na Dysku</b><small>Zajęte ' + gb(s.used) + ' z ' + gb(s.limit) + ' GB · wolne ' + gb(s.free) + ' GB</small></div></div>' +
      '<div class="dbar' + (s.low ? ' low' : '') + '" role="progressbar" aria-label="Zajęte miejsce na Dysku" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><i style="width:' + pct + '%"></i></div>' +
      (s.low ? '<p class="err">Zostało mniej niż 2 GB. Gdy Dysk się zapełni, filmy klientów i kopie przestaną się zapisywać: usuń stare filmy albo dokup miejsce.</p>' : '');
  const last = k[0] ? dm(k[0].at.slice(0, 10)) : '';
  return '<div class="card w1" id="dysk-card"><h2>Dysk i kopie arkusza</h2>' + space +
    '<div class="fr"><div><b>Kopia arkusza</b><small>' + (k.length ? 'Ostatnia ' + esc(last) + ' · ' + k.length + ' z ' + (d.ile || 8) + ' kopii w „Trening – Klienci/_kopie”' : 'Jeszcze nie ma kopii.') +
    (d.trigger === false ? ' · cotygodniowa kopia wyłączona' : ' · co niedzielę ok. 3:00') + '</small></div>' +
    '<button class="b" type="button" id="kopia-go"' + (DYM.busy ? ' disabled' : '') + '>' + (DYM.busy ? 'Kopiuję…' : 'Zrób kopię teraz') + '</button></div>' +
    (DYM.ok ? '<p class="saved" role="status">' + esc(DYM.ok) + '</p>' : '') + (DYM.err ? '<p class="err" role="alert">' + esc(DYM.err) + '</p>' : '') +
    '<p class="legend">Kopia to cały arkusz z jednego dnia. Starsze niż ' + (d.ile || 8) + ' ostatnich idą do kosza Dysku. Filmy nie są kopiowane, bo już leżą na Dysku. Klient nie wyśle filmu większego niż 1 GB ani pliku, który nie jest filmem.</p></div>';
}
function mailCard(){   // panel → Ustawienia: godzina porannego maila (trMailUstaw) i wynik ostatniej wysyłki
  const m = MS || { hour: 6, hours: [5, 6, 7, 8, 9] }, d = m.day;
  const names = d && d.names && d.names.length ? d.names.join(', ') : '';
  const stat = !d ? 'Jeszcze nic nie wysłano.' : (d.day === (PUL && PUL.today) ? 'Dziś' : dm(d.day)) + ' o ' + esc(mailAt(d.at).split(', ')[1] || '') + ': ' +
    (names ? 'wysłano ' + d.names.length + ' ' + (d.names.length === 1 ? 'mail' : d.names.length < 5 ? 'maile' : 'maili') + ' (' + esc(names) + ').' : 'nikt nie miał treningu z datą, nic nie wysłano.');
  return '<div class="card w1" id="mail-card"><h2>Poranny mail do klientów</h2>' +
    '<p class="legend t2 mt0 lh">Klient dostaje rano plan dnia i przycisk do aplikacji. Włączasz go osobno dla każdego klienta w <a href="#klienci">Klienci</a> → Ustawienia.</p>' +
    '<div class="fr"><div><b>Godzina</b><small>Google uruchamia wysyłkę w ciągu kwadransa od tej godziny.</small></div><div class="seg" role="group">' +
    m.hours.map(h => '<button type="button" data-hour="' + h + '" aria-pressed="' + (h === m.hour) + '"' + (MH.busy ? ' disabled' : '') + '>' + h + ':00</button>').join('') + '</div></div>' +
    (MH.ok ? '<p class="saved" role="status">' + esc(MH.ok) + '</p>' : '') + (MH.err ? '<p class="err" role="alert">' + esc(MH.err) + '</p>' : '') +
    (m.trigger === false ? '<p class="err">Wysyłka nie jest włączona: wybierz godzinę albo w arkuszu uruchom menu Trening → Ustawienia (raz) → Zainstaluj albo napraw wyzwalacze.</p>' : '') +
    '<div class="mstat">' + stat + (m.quota !== null && m.quota !== undefined ? ' Zostało dziś w limicie Google: ' + m.quota + ' adresów.' : '') + '</div></div>';
}

/* ---------- klienci: lista, ustawienia (trKlientUstaw), nowy klient (trKlientNowy), nowy link (trKlientLink) ----------
 * Flagi z zakładki Klienci w jednym miejscu (menu „Dodaj klienta” w arkuszu nie działa na telefonie). Usuwania nie ma: „Aktywny” wyłączony
 * zostawia historię. Lista i szkice ustawień żyją tylko w pamięci strony. */
let KL = null, KLD = {}, KLM = { ok: '', err: '', busy: false, rekey: '' }, KLC = '', NK = null;
let MS = null, MT = { id: '', busy: false, ok: '', err: '' };   // poranny mail: ustawienia (trMail) i mail próbny (trMailProba)
const mailAt = iso => { const d = new Date(iso); return isNaN(d) ? '' : DOW[d.getDay()] + ' ' + d.getDate() + '.' + String(d.getMonth() + 1).padStart(2, '0') + ', ' + d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
const mailHour = () => MS ? MS.hour : 6;
const slug = s => String(s || '').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const KL_F = ['on', 'mode', 'scale', 'swap', 'pain', 'masters', 'extra', 'oly', 'own', 'edit', 'email', 'mail', 'mailKom', 'body', 'snatch', 'cj', 'start', 'ceilKg'];
const klFlags = k => [k.mode === 'PROSTY' ? 'Prosty' : 'PRO', k.mode === 'PRO' && k.scale === 'RIR' ? 'RIR' : '', k.swap === 'DOWOLNA' ? 'zamiana dowolna' : k.swap === 'TRENER' ? 'zamiana od trenera' : '',
  k.edit ? 'zmiany w treningu' : '', k.masters ? 'masters' : '', k.pain ? 'ból zawsze' : '', k.extra ? '+' + k.extra + (k.extra === 1 ? ' seria' : ' serie') : '', k.own ? '' : 'bez własnych',
  k.ceilKg !== '' && k.ceilKg !== undefined ? 'sufit +' + pl(k.ceilKg) + ' kg' : k.oly !== 5 ? 'sufit ' + pl(k.oly) + '%' : '', k.mail ? 'mail rano' : '', k.mailKom ? 'mail po komentarzu' : '', k.body ? 'pomiary ciała' : '', k.start ? 'start ' + dm(k.start) : ''].filter(Boolean).join(' · ');
/** „ostatnio otwarta” (Klienci U/V, punkt 13 przeglądu v80): kiedy klient otworzył aplikację i na ilu telefonach (60 dni); 3+ = uwaga */
function seenTxt(k){
  if (!k.seen) return '<span class="muted">aplikacja: brak danych o otwarciu</span>';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(k.seen)) / 60000)), ago = m < 2 ? 'przed chwilą' : m < 60 ? m + ' min temu' : m < 1440 ? Math.round(m / 60) + ' h temu' : Math.round(m / 1440) === 1 ? 'wczoraj' : Math.round(m / 1440) + ' dni temu';
  const d = k.devs || 0, dev = d ? d + ' ' + plN(d, 'telefon', 'telefony', 'telefonów') : '';
  return 'otwarta ' + ago + (dev ? ' · ' + (d >= 3 ? '<b class="warn" title="Ten sam link na 3 lub więcej telefonach w 60 dni: może poszedł dalej? „Wygeneruj nowy link” w ustawieniach klienta.">' + ik('warn') + ' ' + dev + '</b>' : dev) : '');
}
// lista klientów: każde ustawienie osobno (na telefonie jako „pigułki”), kropki tylko na komputerze
const klFlagsH = k => (k.on ? [] : ['<b>nieaktywny</b>']).concat(klFlags(k).split(' · ').map(esc)).map(t => '<span class="fl">' + t + '</span>').join('<span class="sp"> · </span>');
async function copyTxt(t){
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', ''); a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} a.remove(); return ok;
}
const cpBtn = (k, cls) => k.link ? '<button class="cp' + (KLC === k.id ? ' done' : '') + (cls || '') + '" type="button" data-copy="' + esc(k.id) + '">' + (KLC === k.id ? '✓ Skopiowano' : ik('copy') + ' Kopiuj link') + '</button>' +
  (navigator.share ? '<button class="cp" type="button" data-share="' + esc(k.id) + '">' + ik('share') + ' Wyślij…</button>' : '') : '';
/** „Kopiuj z instrukcją”: link + strona „Pierwsze kroki” (lib pkMsg), w karcie linku i po dodaniu klienta */
const cpiBtn = k => k.link ? '<button class="cp' + (KLC === k.id + '|i' ? ' done' : '') + '" type="button" data-copyi="' + esc(k.id) + '">' + (KLC === k.id + '|i' ? '✓ Skopiowano' : ik('copy') + ' Kopiuj z instrukcją') + '</button>' +
  '<a class="cp" href="' + esc(TL.pkUrl(k.link)) + '" target="_blank" rel="noopener">Pierwsze kroki ›</a>' : '';
function klBind(redraw){
  redraw = redraw || (() => { if (location.hash.startsWith('#klienci')) renderKlienci(curSub()); });
  document.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => {
    const k = KL.find(x => x.id === b.dataset.copy); if (!k) return;
    if (await copyTxt(k.link)) { KLC = k.id; redraw(); setTimeout(() => { if (KLC === k.id) { KLC = ''; redraw(); } }, 2500); }
    else alertBox(new Error('Nie udało się skopiować. Zaznacz link i skopiuj ręcznie: ' + k.link));
  });
  document.querySelectorAll('[data-copyi]').forEach(b => b.onclick = async () => {
    const k = KL.find(x => x.id === b.dataset.copyi); if (!k) return; const t = TL.pkMsg(k.name, k.link), c = k.id + '|i';
    if (await copyTxt(t)) { KLC = c; redraw(); setTimeout(() => { if (KLC === c) { KLC = ''; redraw(); } }, 2500); }
    else alertBox(new Error('Nie udało się skopiować. Zaznacz tekst i skopiuj ręcznie: ' + t));
  });
  document.querySelectorAll('[data-share]').forEach(b => b.onclick = () => {
    const k = KL.find(x => x.id === b.dataset.share); if (!k) return;
    navigator.share({ title: 'Siła z Ruchu', text: TL.pkMsg(k.name, k.link) }).catch(() => {});   // z instrukcją „Pierwsze kroki”
  });
}
const curSub = () => decodeURIComponent((location.hash.split('/')[1]) || '');
/** sygnały klienta z Przeglądu jako pigułki (status tygodnia + do 3 sygnałów) */
function sigPills(c){
  const sg = (c.status && stLv(c.status) !== 'lv-ok' ? '<span class="pill ' + stLv(c.status) + '">' + esc(c.status) + '</span>' : '') +
    c.signals.slice(0, 3).map(s => '<span class="pill ' + (s.lv === 'bad' ? 'lv-bad' : 'lv-warn') + '">' + esc(s.t) + '</span>').join('') +
    (c.signals.length > 3 ? '<span class="pill">+' + (c.signals.length - 3) + '</span>' : '');
  return sg || '<span class="pill lv-ok">bez sygnałów</span>';
}
/** obciążenie 12 tygodni (sRPE tygodnia) każdego aktywnego klienta; pod listą klientów */
function heatCard(){
  const cl = PUL.clients;
  return '<details class="card heatc"><summary><h2>Obciążenie · 12 tygodni</h2></summary><div class="heat" role="img" aria-label="sRPE tygodnia każdego klienta w ostatnich 12 tygodniach">' + cl.map(c => {
    const mx = Math.max(0, ...c.load.map(x => x.srpe || 0));
    return '<span title="' + esc(c.name) + '">' + esc(c.name) + '</span>' + c.load.map(x => { const v = x.srpe || 0, lv = !mx || !v ? '' : 'h' + Math.min(4, Math.ceil(v / mx * 4));
      return '<i class="' + lv + '" title="' + esc(c.name + ' · tydz. od ' + dm(x.week) + ': ' + (x.srpe === null ? 'brak' : x.srpe + ' AU') + (x.status ? ' · ' + x.status : '')) + '"></i>'; }).join('');
  }).join('') + '</div><div class="legend">sRPE tygodnia względem najcięższego tygodnia tej osoby; puste = brak danych. Od ' + esc(dm(PUL.weeks[0])) + ' do ' + esc(dm(PUL.weeks[11])) + '.</div></details>';
}
async function renderKlienci(sub){
  if (!KL) { ldShow($('#main'), 'lista', head('Panel trenera', 'Klienci'));
    try { KL = await guard(api('trKlienci')); } catch (e) { if (!e.auth) $('#main').innerHTML = head('Panel trenera', 'Klienci') + errBox(e); return; }
    if (!location.hash.startsWith('#klienci')) return; }
  if (sub === 'nowy') return renderNowyKlient();
  if (sub) { location.replace(kHref(sub, 'ustawienia')); return; }
  const gone = KLM.gone ? KLM.ok : '';                                 // komunikat po usunięciu danych klienta (RODO)
  NK = null; KLD = {}; KLM = { ok: '', err: '', busy: false, rekey: '' };
  const on = KL.filter(k => k.on).length, off = KL.length - on;
  const urg = k => { const i = PUL.clients.findIndex(c => c.id === k.id); return i < 0 ? 999 : i; };   // aktywni: najpilniejsi na górze (kolejność Przeglądu)
  const rows = KL.slice().sort((a, b) => (b.on - a.on) || (a.on && urg(a) - urg(b)) || a.name.localeCompare(b.name, 'pl')).map(k => {
    const c = PUL.clients.find(x => x.id === k.id);
    return '<tr class="' + (k.on ? '' : 'off') + '"' + (k.on ? ' style="--c:' + kColor(k.id) + '"' : '') + '><td><a class="who" href="' + kHref(k.id, k.on ? '' : 'ustawienia') + '"><span class="dot ' + (k.on ? (c ? lvOf(c) : 'lv-ok') : '') + '"></span>' + esc(k.name) + (k.ai ? ' <span class="aitag" title="Asystent AI włączony: bot klienta ma klucz">' + SPARK + 'AI</span>' : '') + '</a><div class="flags mono">' + esc(k.id) + '</div>' + (k.on ? '<div class="seen">' + seenTxt(k) + '</div>' : '') +
      (k.on && c ? '<div class="kpl ksg">' + sigPills(c) + '</div>' : '') +
      (k.on ? '<div class="km">Ostatni trening: <b>' + (c ? agoTxt(c) : '–') + '</b>' + (c && c.week ? ' · ten tydzień <b>' + esc(c.week) + '</b>' : '') + (c && c.queue ? ' · w kolejce <b>' + c.queue + ' ' + plN(c.queue, 'trening', 'treningi', 'treningów') + '</b>' : c && c.planLeft !== null ? ' · plan ' + (c.planLeft < 0 ? '<b>skończony</b>' : 'jeszcze <b>' + c.planLeft + ' ' + plN(c.planLeft, 'dzień', 'dni', 'dni') + '</b>') : '') + '</div>' : '') + '</td>' +
      '<td class="flags">' + klFlagsH(k) + '</td>' +
      '<td class="nw hide-m">' + (c ? agoTxt(c) : '–') + '</td><td class="nw hide-m mono">' + (c && c.week ? esc(c.week) : '–') + '</td><td class="nw hide-m">' + (c && c.queue ? c.queue + ' ' + plN(c.queue, 'trening', 'treningi', 'treningów') + ' w kolejce' : !c || c.planLeft === null ? '–' : c.planLeft < 0 ? 'skończony' : 'za ' + c.planLeft + ' dni') + '</td>' +
      '<td class="nw"><span class="lk">' + (k.on ? cpBtn(k) : '') + '<a class="cp" href="' + kHref(k.id, 'ustawienia') + '">Ustawienia ›</a></span></td></tr>';
  }).join('');
  $('#main').innerHTML = head(on + ' ' + (on === 1 ? 'aktywny' : 'aktywnych') + (off ? ' · ' + off + ' ' + (off === 1 ? 'nieaktywny' : 'nieaktywnych') : ''), 'Klienci', '<a class="b p" href="#klienci/nowy">+ Nowy klient</a>') +
    '<div class="pg">' + (gone ? '<div class="card"><p class="saved m0" role="status" id="kl-gone">' + esc(gone) + '</p></div>' : '') + '<div class="card">' + (rows ? '<div class="tw"><table class="kl"><thead><tr><th>Klient</th><th>Ustawienia</th><th class="hide-m">Ostatni trening</th><th class="hide-m">Ten tydzień</th><th class="hide-m">Koniec planu</th><th><span class="vh">Akcje</span></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="legend">Imię otwiera kartę klienta (plan, sesje, bloki). „Kopiuj link” kopiuje link do aplikacji tej osoby, gotowy do wklejenia w SMS albo WhatsApp. Nieaktywny klient nie wejdzie do aplikacji, ale jego dane zostają.</p>'
      : '<div class="es"><b>Nie ma jeszcze klientów</b>Dodaj pierwszego przyciskiem „+ Nowy klient”.</div>') + '</div>' + (PUL.clients.length ? heatCard() : '') + '</div>';
  klBind();
}
const segH = (f, opts, v) => '<div class="seg" role="group">' + opts.map(([k, t]) => '<button type="button" data-seg="' + f + '" data-val="' + k + '" aria-pressed="' + (k === v) + '">' + t + '</button>').join('') + '</div>';
const swH = (f, v, lbl) => '<button type="button" class="sw" role="switch" data-sw="' + f + '" aria-checked="' + !!v + '" aria-label="' + esc(lbl) + '"></button>';
const numH = (f, v, mn, mx, st, u) => '<div class="num"><button type="button" data-num="' + f + '" data-d="-' + st + '"' + (v <= mn ? ' disabled' : '') + ' aria-label="mniej">−</button><output>' + pl(v) + (u || '') + '</output><button type="button" data-num="' + f + '" data-d="' + st + '"' + (v >= mx ? ' disabled' : '') + ' aria-label="więcej">+</button></div>';
const kgInH = (f, v, lbl, dis) => '<input class="inp kin" type="text" inputmode="decimal" autocomplete="off" data-kin="' + f + '" aria-label="' + esc(lbl) + '" placeholder="–" value="' + esc(v === '' || v === undefined || v === null ? '' : pl(v)) + '"' + (dis || '') + '>';
/** pole kg (Q–S): '' = puste, liczba = kg, inny tekst zostaje tekstem (serwer odpowie błędem) */
const kinVal = t => { t = String(t || '').trim().replace(',', '.'); return !t ? '' : isFinite(Number(t)) ? Number(t) : t; };
const frH = (t, d, ctl) => '<div class="fr"><div><b>' + t + '</b><small>' + d + '</small></div>' + ctl + '</div>';
const KL_LIM = { extra: [0, 5, 1], oly: [0, 20, 2.5] };
function klCtl(st, re){   // przełączniki formularza zmieniają stan st i rysują stronę od nowa
  document.querySelectorAll('[data-seg]').forEach(b => b.onclick = () => { st[b.dataset.seg] = b.dataset.val; re(); });
  document.querySelectorAll('[data-sw]').forEach(b => b.onclick = () => { st[b.dataset.sw] = !st[b.dataset.sw]; re(); });
  document.querySelectorAll('[data-num]').forEach(b => b.onclick = () => { const f = b.dataset.num, l = KL_LIM[f]; st[f] = Math.min(l[1], Math.max(l[0], Math.round((st[f] + Number(b.dataset.d)) * 10) / 10)); re(); });
}
function mailTestH(k, ch){   // „Wyślij próbny do mnie” (zapisany adres, bez niezapisanych zmian) + ostatnia wysyłka
  const t = MT.id === k.id ? MT : { busy: false, ok: '', err: '' }, last = MS && MS.log && MS.log[k.id];
  const why = ch ? 'Zapisz zmiany, potem wyślij próbę.' : !k.email ? 'Najpierw wpisz e-mail klienta i zapisz.' : 'Najbliższy trening ' + esc(k.name) + ' przyjdzie na Twój adres, klient nic nie dostanie.';
  return '<div class="fr fr1"><div class="mrow"><button class="cp" type="button" id="kl-mailtest"' + (!k.email || ch || t.busy ? ' disabled' : '') + '>' + (t.busy ? 'Wysyłam…' : ik('mail') + ' Wyślij próbny do mnie') + '</button>' +
    (t.ok ? '<span class="saved" role="status">' + esc(t.ok) + '</span>' : '<span class="hint">' + why + '</span>') + '</div>' +
    (t.err ? '<p class="err" role="alert">' + esc(t.err) + '</p>' : '') +
    (last ? '<div class="mstat">Ostatnio wysłany: <b>' + esc(mailAt(last.at)) + (last.title ? ' (' + esc(last.title) + ')' : '') + '</b></div>' : '') + '</div>';
}
/** ustawienia klienta = zakładka karty klienta (#k/<id>/ustawienia/<sekcja>); sekcje formularza (aplikacja, zmiany, maile) mają wspólny szkic KLD i jeden zapis */
const UST = [['aplikacja', 'Aplikacja klienta', 'Klient'], ['zmiany', 'Co klient może zmieniać', 'Klient'], ['maile', 'Maile', 'Klient'], ['link', 'Link i telefony', 'Klient'],
  ['asystent', 'Asystent AI', 'Zaawansowane'], ['import', 'Historia z innej aplikacji', 'Zaawansowane'], ['rodo', 'Dane klienta (RODO)', 'Zaawansowane']];
const UST_FORM = { aplikacja: ['on', 'mode', 'scale', 'pain', 'body', 'masters', 'oly', 'ceilKg', 'snatch', 'cj', 'start'], zmiany: ['swap', 'edit', 'own', 'extra'], maile: ['email', 'mail', 'mailKom'] };
const ustOn = id => location.hash.startsWith(kHref(id, 'ustawienia'));
const ustSec = () => { const s = decodeURIComponent(location.hash.split('/')[3] || ''); return UST.some(u => u[0] === s) ? s : 'aplikacja'; };
const ustSum = (k, s) => s === 'aplikacja' ? [k.on ? '' : 'nieaktywny', k.mode === 'PROSTY' ? 'Prosty' : 'PRO', k.mode === 'PRO' ? k.scale : ''].filter(Boolean).join(' · ')
  : s === 'zmiany' ? (k.swap === 'DOWOLNA' ? 'zamiana dowolna' : k.swap === 'TRENER' ? 'zamiana od trenera' : 'bez zamiany')
  : s === 'maile' ? (k.mail || k.mailKom ? [k.mail ? 'rano' : '', k.mailKom ? 'po komentarzu' : ''].filter(Boolean).join(' · ') : 'wyłączone')
  : s === 'link' && k.devs ? k.devs + ' ' + plN(k.devs, 'telefon', 'telefony', 'telefonów') : '';
async function renderKlientUst(id){
  if (!KL) { ldShow($('#main'), 'lista', khHtml(id, 'ustawienia'));
    try { KL = await guard(api('trKlienci')); } catch (e) { if (!e.auth) $('#main').innerHTML = khHtml(id, 'ustawienia') + errBox(e); return; }
    if (!ustOn(id)) return; }
  const k = KL.find(x => x.id === id), sec = ustSec();
  if (!k) { $('#main').innerHTML = head('Klienci', 'Nie ma klienta') + '<div class="pg"><div class="card es"><b>Nie ma klienta „' + esc(id) + '”</b><a href="#klienci">Wróć do listy</a></div></div>'; return; }
  const d = KLD[id] = KLD[id] || Object.assign({}, k), m = KLM, ch = KL_F.filter(f => d[f] !== k[f]).length, dis = m.busy ? ' disabled' : '';
  const chIn = s => KL_F.filter(f => d[f] !== k[f] && !(UST_FORM[s] || []).includes(f)).length;   // zmiany w innych sekcjach (zapis bierze cały szkic)
  const save = '<div class="row2 mt14"><button class="b p" type="button" id="kl-save"' + (ch && !m.busy ? '' : ' disabled') + '>' + (m.busy === 'save' ? 'Zapisuję…' : 'Zapisz zmiany') + '</button>' +
    (ch ? '<button class="b" type="button" id="kl-undo"' + dis + '>Cofnij</button><span class="hint">Zmienione: ' + ch + (chIn(sec) ? ' (też w innych sekcjach)' : '') + '</span>' : m.ok ? '<span class="saved" role="status">' + esc(m.ok) + '</span>' : '') + '</div>' +
    (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '');
  const form = (t, rows) => '<div class="card" id="kl-form"><h2>' + t + '</h2><div class="frm">' + rows + '</div>' + save + '</div>';
  let body = '';
  if (sec === 'aplikacja') body = form('Aplikacja klienta',
    frH('Aktywny', 'Wyłączony nie wejdzie do aplikacji. Dane i historia zostają.', swH('on', d.on, 'Aktywny')) +
    frH('Tryb', 'Prosty: słowa i duże przyciski, bez % i prędkości. PRO: liczby RPE, % i VBT.', segH('mode', [['PROSTY', 'Prosty'], ['PRO', 'PRO']], d.mode)) +
    frH('Skala wysiłku', 'Tylko widok w PRO. Arkusz zawsze zapisuje RPE.', segH('scale', [['RPE', 'RPE'], ['RIR', 'RIR']], d.scale)) +
    frH('Ból zawsze widoczny', 'Pytanie o ból przy każdym podsumowaniu treningu.', swH('pain', d.pain, 'Ból zawsze widoczny')) +
    frH('Pomiary ciała', 'Postęp → Ciało: masa i obwody (talia, biodra, klatka, ramię, udo) raz w tygodniu, z wykresem. Dla klientów sylwetkowych; widzisz je w karcie klienta.', swH('body', d.body, 'Pomiary ciała')) +
    '<div class="sec">Obciążenie</div>' +
    frH('Masters', 'Ostrzejsze progi „za dużo / uwaga” w podsumowaniu.', swH('masters', d.masters, 'Masters')) +
    frH('Sufit w bojach', 'O ile ponad plan (w % maksa) klient może pójść w rwaniu i podrzucie.', numH('oly', d.oly, 0, 20, 2.5, '%')) +
    frH('Sufit w kg', 'O ile kg ponad plan podpowiedź ciężaru może pójść w górę, po samych zielonych seriach (każde ćwiczenie z kg w planie). Ma pierwszeństwo przed sufitem w %. 0 = bez dokładania, puste = sufit w %.',
      kgInH('ceilKg', d.ceilKg, 'Sufit w kg ponad plan', dis)) +
    '<div class="sec">Ciężarowiec: maksy i zawody</div>' +
    frH('Max rwanie', 'kg. Z obu maksów arkusz liczy K-value w Podsumowanie_OLY. Puste = nie liczy.', kgInH('snatch', d.snatch, 'Max rwanie w kg', dis)) +
    frH('Max podrzut', 'kg (podrzut z dwoma ruchami, „clean &amp; jerk”).', kgInH('cj', d.cj, 'Max podrzut w kg', dis)) +
    frH('Start', 'Dzień zawodów (przy dwudniowych pierwszy). Na 28 dni przed startem arkusz pilnuje taperu: za ciężkie R/P to czerwony sygnał i uwaga przy imporcie planu.',
      '<input class="inp kin" id="kl-start" type="date" aria-label="Dzień startu" value="' + esc(d.start || '') + '"' + dis + '>') +
    (d.start && d.start < PUL.today ? '<p class="hint">Start już minął: wyczyść pole albo wpisz następne zawody.</p>' : ''));
  else if (sec === 'zmiany') body = form('Co klient może zmieniać',
    frH('Zamiana ćwiczenia', 'Od trenera: tylko zamienniki z planu i bazy. Dowolna: cała baza i własna nazwa.', segH('swap', [['NIE', 'Nie'], ['TRENER', 'Od trenera'], ['DOWOLNA', 'Dowolna']], d.swap)) +
    frH('Zmiany w treningu trenera', 'Dodanie i usunięcie ćwiczenia w Twojej jednostce, też na stałe.', swH('edit', d.edit, 'Zmiany w treningu trenera')) +
    frH('Własne treningi', 'Kreator własnego treningu poza planem.', swH('own', d.own, 'Własne treningi')) +
    frH('Dodatkowe serie', 'Ile serii ponad plan klient może dodać w ćwiczeniu (gdy plan nie mówi inaczej).', numH('extra', d.extra, 0, 5, 1)));
  else if (sec === 'maile') body = form('Maile do klienta',
    '<div class="fr fr1"><div><b>E-mail klienta</b><small>Tylko do maili z aplikacji (poranny, po komentarzu). Zostaje w arkuszu (zakładka Klienci), nie w aplikacji.</small></div>' +
    '<input class="inp" id="kl-email" type="email" autocomplete="off" spellcheck="false" placeholder="adres@przyklad.pl" value="' + esc(d.email || '') + '"' + dis + '></div>' +
    frH('Mail w dniu treningu', 'Ok. ' + mailHour() + ':00, gdy plan ma na dziś trening z datą, a klient go jeszcze nie zaczął. Bez daty w planie, w dni wolne i przy własnych treningach mail nie idzie.', swH('mail', d.mail, 'Mail w dniu treningu')) +
    mailTestH(k, ch) +
    frH('Mail po komentarzu', 'Ok. 20:00, gdy tego dnia skomentowałeś jego trening (sesja, ćwiczenie, film): pierwsze zdanie i przycisk do zakładki Trener. Najwyżej jeden dziennie.', swH('mailKom', d.mailKom, 'Mail po komentarzu')));
  else if (sec === 'link') body = '<div class="card" id="kl-linkc"><h2>Link do aplikacji</h2>' + (k.link ? '<div class="linkbox mono" id="kl-link">' + esc(k.link) + '</div><div class="row2">' + cpBtn(k) + cpiBtn(k) + '</div>' +
      '<p class="mstat" id="kl-seen">' + seenTxt(k) + '</p>' +
      '<p class="legend">„Wyślij…” (na telefonie) otwiera SMS, WhatsApp albo mail. Na iPhonie klient po dodaniu aplikacji do ekranu głównego wkleja ten link jeszcze raz.</p>'
      : '<p class="muted">Brak adresu aplikacji: ustaw właściwość skryptu PWA_URL.</p>') +
    '<div class="sec nob">Nowy link</div><p class="legend t2">Gdy link trafił do niewłaściwej osoby. Stary link przestaje działać, a klient musi dostać nowy. Treningi i historia zostają.</p>' +
    '<button class="cp danger" type="button" id="kl-rekey"' + dis + '>' + (m.busy === 'rekey' ? 'Generuję…' : m.rekey === id ? 'Na pewno? Stary link przestanie działać' : 'Wygeneruj nowy link') + '</button>' +
    (m.ok ? '<p class="saved" role="status">' + esc(m.ok) + '</p>' : '') + (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '') + '</div>' +
    '<div class="card"><h2>W planach JSON</h2><p class="legend t2 mt0">„klient”: <span class="mono">"' + esc(k.id) + '"</span></p></div>';
  else if (sec === 'asystent') body = agentCard(k) + agChatCard(k);
  else if (sec === 'import') body = importCard(k);
  else body = rodoCard(k);
  let g = '';
  const nav = '<nav class="snav" aria-label="Ustawienia klienta">' + UST.map(u => { const gh = u[2] !== g ? '<div class="g">' + (g = u[2]) + '</div>' : '', sm = ustSum(k, u[0]);
    return gh + '<a href="' + kHref(id, 'ustawienia') + '/' + u[0] + '" aria-current="' + (u[0] === sec ? 'page' : 'false') + '">' + u[1] + (sm ? '<small>' + esc(sm) + '</small>' : '') + '</a>'; }).join('') + '</nav>';
  $('#main').innerHTML = khHtml(id, 'ustawienia') + '<div class="pg"><div class="sgrid">' + nav + '<div class="stack" id="ust-' + sec + '">' + body + '</div></div></div>';
  const re = () => { KLM = { ok: '', err: '', busy: false, rekey: '' }; renderKlientUst(id); };
  klCtl(d, re); klBind(() => { if (ustOn(id)) renderKlientUst(id); });
  if (sec === 'import') importBind(k, () => { if (ustOn(id)) renderKlientUst(id); });
  if (sec === 'asystent') {
    const agRe = () => { const el = document.getElementById('agent'); if (!el || !ustOn(id)) return;   // tylko ta karta: czat obok zostaje
      el.outerHTML = agentCard(k); agentBind(k, agRe); };
    agentBind(k, agRe);
    const achRe = () => { const el = document.getElementById('agchat'); if (!el || !ustOn(id)) return;
      el.outerHTML = agChatCard(k); agChatBind(k, achRe); };
    agChatBind(k, achRe);
  }
  const chSave = () => { const n = KL_F.filter(f => d[f] !== k[f]).length, sv = $('#kl-save'); if (sv && !KLM.busy) sv.disabled = !n; };
  const em = $('#kl-email');
  if (em) em.oninput = () => { d.email = em.value.trim(); chSave(); };
  document.querySelectorAll('[data-kin]').forEach(i => i.oninput = () => { d[i.dataset.kin] = kinVal(i.value); chSave(); });
  const ks = $('#kl-start'); if (ks) ks.onchange = () => { d.start = ks.value; re(); };
  const mt = $('#kl-mailtest');
  if (mt) mt.onclick = async () => {
    MT = { id, busy: true, ok: '', err: '' }; renderKlientUst(id);
    try { const r = await guard(api('trMailProba', id)); MT = { id, busy: false, ok: '✓ Wysłano do Ciebie: ' + r.title + ' (' + dm(r.day) + ').', err: '' }; }
    catch (e) { MT = { id, busy: false, ok: '', err: e.auth ? '' : e.message }; }
    if (ustOn(id)) renderKlientUst(id);
  };
  if (!MS && sec === 'maile') guard(api('trMail')).then(r => { MS = r; if (ustOn(id)) renderKlientUst(id); }).catch(() => {});
  const u = $('#kl-undo'); if (u) u.onclick = () => { KLD[id] = Object.assign({}, k); re(); };
  const sv = $('#kl-save'); if (sv) sv.onclick = async () => {
    KLM = { ok: '', err: '', busy: 'save', rekey: '' }; renderKlientUst(id);
    try { const r = await guard(api('trKlientUstaw', id, d)); KL[KL.indexOf(k)] = r; KLD[id] = Object.assign({}, r); delete CK[id];
      KLM = { ok: '✓ Zapisano. Klient zobaczy zmiany przy następnym otwarciu aplikacji.', err: '', busy: false, rekey: '' }; }
    catch (e) { KLM = { ok: '', err: e.auth ? '' : e.message, busy: false, rekey: '' }; }
    if (ustOn(id)) renderKlientUst(id);
  };
  if (sec === 'rodo') rodoBind(k);
  const rk = $('#kl-rekey'); if (rk) rk.onclick = async () => {
    if (KLM.rekey !== id) { KLM = { ok: '', err: '', busy: false, rekey: id }; renderKlientUst(id); return; }
    KLM = { ok: '', err: '', busy: 'rekey', rekey: '' }; renderKlientUst(id);
    try { const r = await guard(api('trKlientLink', id)); KL[KL.findIndex(x => x.id === id)] = r; KLC = '';
      KLM = { ok: 'Nowy link gotowy. Stary już nie działa: wyślij klientowi ten wyżej.', err: '', busy: false, rekey: '' }; }
    catch (e) { KLM = { ok: '', err: e.auth ? '' : e.message, busy: false, rekey: '' }; }
    if (ustOn(id)) renderKlientUst(id);
  };
}
/* ---------- historia z innej aplikacji: plik CSV czytany w przeglądarce (lib importParse / importPick), dopasowanie do bazy i zapis w skrypcie (trImport) ---------- */
let HV = null;                                   // {id, file, text, P, from, lbs, withTaken, srv, busy, err, ok, sure}; tylko w pamięci strony
const HV_FROM = [['all', 'Cała historia'], ['12', '12 mies.'], ['6', '6 mies.']];
const dmy = d => d ? dm(d) + '.' + d.slice(0, 4) : '';
const hvFrom = f => { if (f === 'all') return ''; const d = new Date(); d.setMonth(d.getMonth() - Number(f)); return d.toISOString().slice(0, 10); };
const hvN = n => n + ' ' + plN(n, 'trening', 'treningi', 'treningów');
const hvPick = h => TL.importPick(h.P, { from: hvFrom(h.from || '12'), taken: new Set((h.srv && h.srv.taken) || []), withTaken: h.withTaken });
const HV_TPL = 'data:text/csv;charset=utf-8,' + encodeURIComponent('﻿' + TL.IMPORT_TEMPLATE);
function importCard(k){
  const h = HV && HV.id === k.id ? HV : { id: k.id }, srv = h.srv || {}, prev = srv.prev, pick = h.P && !h.P.error ? hvPick(h) : null;
  const top = '<div class="card hv" id="import"><h2>Historia z innej aplikacji</h2>';
  const prevH = prev ? '<div class="hvprev"><span>' + esc(prev.src || 'Import') + ' w aplikacji: <b>' + hvN(prev.n) + '</b>, ' + dmy(prev.first) + ' – ' + dmy(prev.last) + '</span>' +
    '<button class="cp danger" type="button" id="hv-undo"' + (h.busy ? ' disabled' : '') + '>' + (h.busy === 'undo' ? 'Usuwam…' : h.sure === 'undo' ? 'Na pewno? Usuń wczytaną historię' : 'Cofnij import') + '</button></div>' : '';
  const msg = (h.ok ? '<div class="okbox" role="status">' + h.ok + '</div>' : '') + (h.err ? '<p class="err" role="alert">' + esc(h.err) + '</p>' : '');
  if (!pick) return top + msg + prevH + '<p class="legend t2 mt0">' + esc(k.name) + ' eksportuje treningi i wysyła Ci plik CSV. Przed zapisem zobaczysz podgląd.</p>' +
    '<ul class="hvh"><li><b>Hevy:</b> Profil → ustawienia (koło zębate) → Export &amp; Import Data → Export Workouts</li><li><b>Strong:</b> Profil → ustawienia (koło zębate) → Export Strong Data</li>' +
    '<li><b>Inna aplikacja albo zeszyt:</b> <a href="' + HV_TPL + '" download="szablon-treningi.csv">szablon CSV</a> (jedna linia = jedna seria, otwiera się w Excelu)</li></ul>' +
    '<label class="cp hvf' + (h.busy ? ' dis' : '') + '">' + (h.busy === 'look' ? 'Czytam plik…' : ik('folder') + ' Wybierz plik CSV') + '<input type="file" id="hv-file" accept=".csv,text/csv"' + (h.busy ? ' disabled' : '') + ' hidden></label></div>';
  const M = srv.match || {}, miss = pick.names.filter(([n]) => !M[n]), hit = pick.names.filter(([n]) => M[n]);
  const exRow = ([n, c], m) => '<li><span class="hvn">' + esc(n) + '</span>' + (m ? '<span class="hva">→ ' + esc(m) + '</span>' : '<span class="hva no">zostaje pod tą nazwą</span>') + '<span class="hvc">' + c + '×</span></li>';
  return top + msg +
    '<div class="hvfile"><b>' + esc(h.file) + '</b><span>Rozpoznano: ' + esc(h.P.src) + ' · ' + hvN(pick.all) + ' w pliku' + (h.P.lbs && !h.P.unitAsk ? ' · funty przeliczone na kg' : '') + '</span></div>' +
    (h.P.bad.length ? '<p class="legend t2">Pominięte wiersze bez daty albo ćwiczenia: ' + h.P.bad.length + ' (np. linia ' + h.P.bad.slice(0, 3).join(', ') + ').</p>' : '') +
    (h.P.unitAsk ? '<div class="fr fr1"><div><b>Ciężar w pliku</b><small>Strong nie zapisuje jednostki. Sprawdź jedną serię: 80 kg czy 80 lb?</small></div><div class="seg">' +
      [[false, 'kg'], [true, 'funty (lb)']].map(([v, t]) => '<button type="button" data-hvlbs="' + v + '" aria-pressed="' + (!!h.lbs === v) + '">' + t + '</button>').join('') + '</div></div>' : '') +
    '<div class="fr fr1"><div><b>Od kiedy</b><small>Starsza historia też liczy się do rekordów, ale wydłuża ładowanie aplikacji klienta (ok. 0,5 MB na rok przy 3 treningach w tygodniu).</small></div>' +
      '<div class="seg">' + HV_FROM.map(([v, t]) => '<button type="button" data-hvfrom="' + v + '" aria-pressed="' + ((h.from || '12') === v) + '">' + t + '</button>').join('') + '</div></div>' +
    '<div class="hvst"><div><b>' + pick.n + '</b><span>' + plN(pick.n, 'trening', 'treningi', 'treningów') + '</span></div><div><b>' + pick.work.toLocaleString('pl-PL') + '</b><span>serii roboczych</span></div><div><b>' + pick.names.length + '</b><span>ćwiczeń</span></div></div>' +
    (pick.n ? '<p class="legend t2">Od ' + dmy(pick.first) + ' do ' + dmy(pick.last) + '</p>' : '<p class="legend t2">W tym okresie nie ma treningów do wczytania.</p>') +
    (pick.dup ? '<div class="fr"><div><b>' + pick.dup + ' ' + plN(pick.dup, 'dzień', 'dni', 'dni') + ' już w aplikacji</b><small>W tym dniu klient ma już trening w aplikacji, więc z pliku go pomijam, żeby nie liczyć dwa razy.</small></div>' + swH('hv-taken', !!h.withTaken, 'Wczytaj też te dni') + '</div>' : '') +
    '<div class="sec">Ćwiczenia</div>' +
    (miss.length ? '<p class="legend t2 mt0"><b>' + miss.length + ' bez odpowiednika w bazie.</b> Wczytają się pod nazwą z pliku. Gdy dopiszesz ją jako alias w zakładce Ćwiczenia i wczytasz plik jeszcze raz, połączy się z resztą historii.</p><ul class="hvl">' + miss.map(x => exRow(x, '')).join('') + '</ul>' : '') +
    (hit.length ? '<details class="hvd"' + (miss.length ? '' : ' open') + '><summary>Dopasowane do bazy: ' + hit.length + ' z ' + pick.names.length + '</summary><ul class="hvl">' + hit.map(x => exRow(x, M[x[0]])).join('') + '</ul></details>' : '') +
    '<p class="legend t2">Każdy trening wejdzie jako własny trening klienta z RPE i notatkami. Liczy się do rekordów, wykresu Siły i objętości, nie zmienia wykonania planu.' + (prev ? ' Ponowny import zastępuje poprzedni.' : '') + '</p>' +
    '<div class="row2"><button class="b p" type="button" id="hv-go"' + (pick.n && !h.busy ? '' : ' disabled') + '>' + (h.busy === 'go' ? 'Wczytuję…' : h.sure === 'go' ? 'Na pewno? Wczytaj ' + pick.n : 'Wczytaj ' + hvN(pick.n)) + '</button>' +
    '<button class="b" type="button" id="hv-x"' + (h.busy ? ' disabled' : '') + '>Anuluj</button></div></div>';
}
function importBind(k, re){
  const set = o => { HV = Object.assign({}, HV && HV.id === k.id ? HV : { id: k.id }, o); re(); };
  const isoOf = t => t ? new Date(t).toISOString() : '';            // czas z pliku = czas lokalny trenera
  const look = async (text, file, lbs) => {
    const P = TL.importParse(text, { lbs });
    if (P.error) return set({ P: null, err: P.error, ok: '', busy: '' });
    const names = [...new Set([].concat(...P.workouts.map(w => w.ex.map(e => e.name))))], dates = [...new Set(P.workouts.map(w => w.date))];
    set({ busy: 'look', err: '', ok: '', sure: '' });
    try { const r = await guard(api('trImport', k.id, { mode: 'podglad', names, dates })); set({ file, text, P, lbs, srv: r, busy: '' }); }
    catch (e) { set({ P: null, err: e.auth ? '' : e.message, busy: '' }); }
  };
  const f = $('#hv-file');
  if (f) f.onchange = async () => { const file = f.files && f.files[0]; if (!file) return; HV = Object.assign({}, HV, { from: '12', withTaken: false }); await look(await file.text(), file.name, false); };
  document.querySelectorAll('[data-hvfrom]').forEach(b => b.onclick = () => set({ from: b.dataset.hvfrom, sure: '' }));
  document.querySelectorAll('[data-hvlbs]').forEach(b => b.onclick = () => { const P = TL.importParse(HV.text, { lbs: b.dataset.hvlbs === 'true' }); if (!P.error) set({ P, lbs: b.dataset.hvlbs === 'true', sure: '' }); });
  const tk = document.querySelector('[data-sw="hv-taken"]'); if (tk) tk.onclick = () => set({ withTaken: !HV.withTaken, sure: '' });
  const x = $('#hv-x'); if (x) x.onclick = () => set({ P: null, text: '', file: '', sure: '', err: '' });
  const go = $('#hv-go');
  if (go) go.onclick = async () => {
    if (HV.sure !== 'go') return set({ sure: 'go' });
    const pick = hvPick(HV), src = HV.P.fmt;
    set({ busy: 'go', sure: '' });
    try { const r = await guard(api('trImport', k.id, { mode: 'wczytaj', src, workouts: pick.workouts.map(w => Object.assign({}, w, { start: isoOf(w.start), end: isoOf(w.end) })) }));
      delete CK[k.id];
      set({ busy: '', P: null, text: '', srv: { prev: r.prev }, ok: '<b>✓ Wczytano ' + hvN(r.units) + ' (' + r.sets.toLocaleString('pl-PL') + ' serii).</b> ' + esc(k.name) + ' zobaczy je w Postępie i w historii ćwiczeń przy następnym otwarciu aplikacji. Podsumowania w arkuszu policzą się przy najbliższym przeliczeniu.' }); }
    catch (e) { set({ busy: '', err: e.auth ? '' : e.message }); }
  };
  const u = $('#hv-undo');
  if (u) u.onclick = async () => {
    if (HV.sure !== 'undo') return set({ sure: 'undo' });
    set({ busy: 'undo', sure: '' });
    try { const r = await guard(api('trImport', k.id, { mode: 'cofnij' })); delete CK[k.id]; set({ busy: '', srv: { prev: null }, ok: '✓ Usunięto ' + hvN(r.units) + ' z importu.' }); }
    catch (e) { set({ busy: '', err: e.auth ? '' : e.message }); }
  };
  if (!HV || HV.id !== k.id) { HV = { id: k.id, srv: {} }; guard(api('trImport', k.id, { mode: 'stan' })).then(r => { if (HV.id === k.id && !HV.P) set({ srv: Object.assign({}, HV.srv, r) }); }).catch(() => {}); }
}
/* ---------- RODO (punkt 11 przeglądu v80): pobranie i usunięcie danych klienta (apps-script/Rodo.gs); stan tylko w pamięci strony ---------- */
let RD = { id: '', busy: '', ok: '', err: '', open: false, name: '' };
function rodoCard(k){
  const r = RD.id === k.id ? RD : { busy: '', ok: '', err: '', open: false, name: '' }, match = r.name.trim().toLowerCase() === k.name.trim().toLowerCase();
  return '<div class="card" id="rodo-card"><h2>Dane klienta (RODO)</h2>' +
    '<p class="legend t2 mt0">Na prośbę klienta: kopia jego danych w pliku ZIP (CSV z każdej zakładki arkusza i lista filmów) albo usunięcie wszystkiego.</p>' +
    '<div class="row2"><button class="b" type="button" id="rodo-dl"' + (r.busy ? ' disabled' : '') + '>' + (r.busy === 'dl' ? 'Przygotowuję plik…' : 'Pobierz dane (ZIP)') + '</button>' +
    (r.open ? '' : '<button class="cp danger" type="button" id="rodo-del"' + (r.busy ? ' disabled' : '') + '>Usuń dane klienta…</button>') + '</div>' +
    (r.open ? '<div class="rodo-x" role="group" aria-labelledby="rodo-h"><b id="rodo-h">Usunąć wszystkie dane: ' + esc(k.name) + '?</b>' +
      '<p class="legend t2">Znikną jego wiersze ze wszystkich zakładek arkusza (plan, serie, sesje, dyspozycja, ból, pomiary, podsumowania), wiersz w Klientach (link przestanie działać) i folder z filmami (do kosza Dysku, 30 dni). Nie da się tego cofnąć w panelu. Najpierw pobierz dane, jeśli klient o nie prosi. Cotygodniowe kopie arkusza zostają do ich wymiany (8 tygodni).</p>' +
      '<label class="lab" for="rodo-name">Wpisz imię klienta: ' + esc(k.name) + '</label><input class="inp" id="rodo-name" autocomplete="off" spellcheck="false" value="' + esc(r.name) + '"' + (r.busy ? ' disabled' : '') + '>' +
      '<div class="row2 mt10"><button class="cp danger" type="button" id="rodo-go"' + (match && !r.busy ? '' : ' disabled') + '>' + (r.busy === 'del' ? 'Usuwam…' : 'Usuń na zawsze') + '</button><button class="b" type="button" id="rodo-no"' + (r.busy ? ' disabled' : '') + '>Anuluj</button></div></div>' : '') +
    (r.ok ? '<p class="saved" role="status">' + esc(r.ok) + '</p>' : '') + (r.err ? '<p class="err" role="alert">' + esc(r.err) + '</p>' : '') + '</div>';
}
function rodoBind(k){
  const id = k.id, re = () => { if (ustOn(id)) renderKlientUst(id); };
  if (RD.id !== id) RD = { id, busy: '', ok: '', err: '', open: false, name: '' };
  $('#rodo-dl').onclick = async () => {
    Object.assign(RD, { busy: 'dl', ok: '', err: '' }); re();
    try { const r = await guard(api('trKlientEksport', id)), bin = atob(r.b64), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'application/zip' })); a.download = r.name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      const n = Object.keys(r.tabs).reduce((x, t) => x + r.tabs[t], 0);
      Object.assign(RD, { busy: '', ok: '✓ Pobrano ' + r.name + ': ' + n + ' ' + plN(n, 'wiersz', 'wiersze', 'wierszy') + ' z ' + Object.keys(r.tabs).length + ' ' + plN(Object.keys(r.tabs).length, 'zakładki', 'zakładek', 'zakładek') + ', ' + r.films + ' ' + plN(r.films, 'film', 'filmy', 'filmów') + ' na liście.' }); }
    catch (e) { Object.assign(RD, { busy: '', err: e.auth ? '' : e.message }); }
    re();
  };
  const del = $('#rodo-del'); if (del) del.onclick = () => { Object.assign(RD, { open: true, ok: '', err: '', name: '' }); re(); const i = $('#rodo-name'); if (i) i.focus(); };
  const no = $('#rodo-no'); if (no) no.onclick = () => { Object.assign(RD, { open: false, name: '' }); re(); };
  const nm = $('#rodo-name'); if (nm) nm.oninput = () => { RD.name = nm.value; const g = $('#rodo-go'); if (g) g.disabled = nm.value.trim().toLowerCase() !== k.name.trim().toLowerCase(); };
  const go = $('#rodo-go'); if (go) go.onclick = async () => {
    Object.assign(RD, { busy: 'del', err: '' }); re();
    try { const r = await guard(api('trKlientUsun', id, RD.name));
      KL = KL.filter(x => x.id !== id); delete KLD[id]; delete CK[id];
      RD = { id: '', busy: '', ok: '', err: '', open: false, name: '' };
      KLM = { ok: '✓ Usunięto dane: ' + r.name + ' (' + r.rows + ' ' + plN(r.rows, 'wiersz', 'wiersze', 'wierszy') + '; filmy: ' + (r.folder === 'kosz' ? 'folder w koszu Dysku' : r.folder === 'wspólny' ? 'folder zostaje, bo ma go też inny klient o tym imieniu: usuń filmy ręcznie' : 'brak folderu') + ').', err: '', busy: false, rekey: '', gone: true };
      PUL.clients = PUL.clients.filter(c => c.id !== id);
      location.hash = '#klienci'; return; }
    catch (e) { Object.assign(RD, { busy: '', err: e.auth ? '' : e.message }); }
    re();
  };
}
function renderNowyKlient(){
  const n = NK = NK || { imie: '', id: '', touched: false, mode: 'PROSTY', swap: 'TRENER', masters: false, err: '', busy: false, done: null };
  const top = head('<a class="ci" href="#klienci">Klienci</a>', 'Nowy klient');
  if (n.done) {
    const k = n.done;
    $('#main').innerHTML = top + '<div class="pg"><div class="card w1"><div class="okbox" role="status"><b>✓ Dodano: ' + esc(k.name) + '</b>W planach JSON: „klient”: <span class="mono">"' + esc(k.id) + '"</span>. Folder na filmy jest gotowy.</div>' +
      (k.link ? '<span class="lab">Link do aplikacji</span><div class="linkbox mono" id="kl-link">' + esc(k.link) + '</div><div class="row2">' + cpBtn(k) + cpiBtn(k) + '</div>' : '<p class="err">Brak adresu aplikacji: ustaw właściwość skryptu PWA_URL, potem link będzie w ustawieniach klienta.</p>') +
      '<div class="sec nob">Co dalej</div><ol class="steps"><li>Wyślij link (' + esc(k.name) + ' otwiera go na telefonie i dodaje aplikację do ekranu głównego).</li><li>Przygotuj plan z „klient”: "' + esc(k.id) + '".</li>' +
      '<li>Do czasu planu aplikacja pokazuje „Jeszcze nie masz planu”. Na pulpicie osoba pojawi się po „Przelicz teraz”.</li></ol>' +
      '<div class="row2 mt14"><a class="b" href="' + kHref(k.id, 'ustawienia') + '">Ustawienia: ' + esc(k.name) + ' ›</a><button class="b" type="button" id="kl-next">Dodaj kolejnego</button></div></div></div>';
    klBind(); $('#kl-next').onclick = () => { NK = null; renderNowyKlient(); };
    return;
  }
  const dis = n.busy ? ' disabled' : '';
  $('#main').innerHTML = top + '<div class="pg"><div class="card w1" id="kl-new">' +
    '<label class="lab mt0" for="kl-imie">Imię <span class="muted">(widzi je klient w aplikacji)</span></label><input class="inp" id="kl-imie" autocomplete="off" value="' + esc(n.imie) + '"' + dis + '>' +
    '<label class="lab" for="kl-id">ID w planach <span class="muted">(podpowiada się samo z imienia)</span></label><input class="inp mono" id="kl-id" autocomplete="off" autocapitalize="off" spellcheck="false" value="' + esc(n.id) + '"' + dis + '>' +
    '<div class="frm mt8">' +
    frH('Tryb', 'Prosty dla początkujących, PRO dla tych, którzy znają RPE.', segH('mode', [['PROSTY', 'Prosty'], ['PRO', 'PRO']], n.mode)) +
    frH('Zamiana ćwiczenia', 'Od trenera: zamienniki z planu i bazy. Dowolna: cała baza i własna nazwa.', segH('swap', [['NIE', 'Nie'], ['TRENER', 'Od trenera'], ['DOWOLNA', 'Dowolna']], n.swap)) +
    frH('Masters', 'Ostrzejsze progi obciążenia.', swH('masters', n.masters, 'Masters')) + '</div>' +
    '<p class="legend t2">Pozostałe ustawienia (skala, ból, dodatkowe serie, zmiany w treningu, sufit w bojach) mają wartości domyślne i zmienisz je po dodaniu.</p>' +
    '<div class="row2 mt12"><button class="b p" type="button" id="kl-add"' + dis + '>' + (n.busy ? 'Dodaję…' : 'Dodaj klienta') + '</button><a class="b" href="#klienci">Anuluj</a></div>' +
    (n.err ? '<p class="err" role="alert">' + esc(n.err) + '</p>' : '') + '</div></div>';
  $('#kl-imie').oninput = e => { n.imie = e.target.value; if (!n.touched) { n.id = slug(n.imie); $('#kl-id').value = n.id; } };
  $('#kl-id').oninput = e => { n.id = e.target.value; n.touched = !!n.id; };
  klCtl(n, () => { n.err = ''; renderNowyKlient(); });
  $('#kl-add').onclick = async () => {
    if (!n.imie.trim()) { n.err = 'Podaj imię.'; renderNowyKlient(); $('#kl-imie').focus(); return; }
    n.busy = true; n.err = ''; renderNowyKlient();
    try { const k = await guard(api('trKlientNowy', { imie: n.imie.trim(), id: n.id.trim(), mode: n.mode, swap: n.swap, masters: n.masters })); KL.push(k); n.done = k; }
    catch (e) { n.err = e.auth ? '' : e.message; }
    n.busy = false; if (location.hash === '#klienci/nowy') renderNowyKlient();
  };
}

/* ---------- Kalendarz (panel v2 PR 2, 27.11.2026): jednostki wszystkich aktywnych klientów (trKalendarz) i okno jednostki ----------
 * Trasy: #kalendarz (ten tydzień), #kalendarz/<RRRR-MM-DD> (tydzień z tym dniem), #kalendarz/m/<RRRR-MM> (miesiąc).
 * Kolor klienta = jego miejsce na liście alfabetycznej (--k0…--k7). Okno jednostki czyta kartę klienta (trKlient), tylko komentarz do sesji da się zapisać.
 * Dane, filtr i otwarte okno tylko w pamięci strony.
 */
const KAL = {};                 // od|do → wynik trKalendarz (recalc czyści)
let KFI = '';                    // filtr klienta ('' = wszyscy)
let KLIST = [], KW = null;      // jednostki w kolejności kalendarza (do ← →), otwarte okno {i}
const K_N = 8;
function kColor(id){
  const ids = PUL.clients.slice().sort((a, b) => a.name.localeCompare(b.name, 'pl')).map(c => c.id), i = ids.indexOf(id);
  return 'var(--k' + ((i < 0 ? ids.length : i) % K_N) + ')';
}
const kBadge = u => u.st === 'skip' ? '<i class="sk">⊘ pominięta</i>' : u.st === 'done' ? '<i class="ok">✓</i>' : u.st === 'live' ? '<i class="lv">● w trakcie</i>' : u.st === 'late' ? '<i class="la">! zaległa</i>' : u.date === PUL.today ? '<i class="td">dziś</i>' : '';
function kMeta(u){
  if (u.st === 'skip') return u.skip || 'pominięta';                 // pominięta przez trenera: powód zamiast serii
  const a = [u.ex + ' ćw.'].concat(u.prow ? ['poza planem'] : []);   // trening prowadzony P…
  if (u.st === 'done') a.push(u.done + ' serii', u.min ? u.min + ' min' : '', u.rpe !== null && u.rpe !== undefined ? 'RPE ' + pl(u.rpe) : '', u.led ? 'prowadzony' : '');
  else if (u.st === 'live') a.push(u.done + ' z ' + u.sets + ' serii');
  else a.push(u.sets + ' serii');
  if (u.plan && u.date && u.plan !== u.date) a.push((u.st === 'late' ? 'zaległa od ' : 'w planie ') + dowDm(u.plan));
  return a.filter(Boolean).join(' · ');
}
const kuHtml = (u, i, mini) => '<button type="button" class="ku st-' + u.st + (mini ? ' mini' : '') + '" data-ku="' + i + '"' + (kMovable(u) ? ' draggable="true"' : '') + ' style="--c:' + kColor(u.id) + '">' +
  '<span class="kt"><b>' + esc(u.name) + '</b>' + kBadge(u) + '</span>' + (mini ? '' : '<span class="kn">' + esc(u.day) + ' · ' + esc(u.title) + '</span><small>' + esc(kMeta(u)) + '</small>') + '</button>';
const kHash = (mode, a) => '#kalendarz' + (mode === 'm' ? '/m/' + a : a ? '/' + a : '');
const MIESD = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
function kRange(a, b){
  const m = +a.slice(5, 7) - 1, n = +b.slice(5, 7) - 1;
  return a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) + '–' + +b.slice(8) + ' ' + MIESD[m] + ' ' + a.slice(0, 4) : +a.slice(8) + ' ' + MIESD[m] + ' – ' + +b.slice(8) + ' ' + MIESD[n] + ' ' + b.slice(0, 4);
}
async function renderKalendarz(a, b){
  KARGS = [a, b]; KREDRAW = () => renderKalendarz(a, b);
  const today = PUL.today, month = a === 'm';
  let from, to, mm = '', anchor = today;
  if (month) {
    mm = /^\d{4}-\d{2}$/.test(b || '') ? b : today.slice(0, 7);
    const first = mm + '-01', last = TL.addDays(TL.addDays(first, 32).slice(0, 7) + '-01', -1);
    from = TL.mondayOf(first); to = TL.addDays(TL.mondayOf(last), 6);
  } else {
    if (/^\d{4}-\d{2}-\d{2}$/.test(a || '')) anchor = a;
    from = TL.mondayOf(anchor); to = TL.addDays(from, 6);
  }
  const key = from + '|' + to, hash = location.hash;
  if (!KAL[key]) {
    ldShow($('#main'), 'lista', head('Wszyscy klienci', 'Kalendarz'));
    try { KAL[key] = await guard(api('trKalendarz', from, to)); } catch (e) { if (!e.auth) $('#main').innerHTML = errBox(e); return; }
    if (location.hash !== hash) return;
  }
  const R = KAL[key], ids = [...new Set(R.units.concat(R.undated, (R.okno || []).map(w => ({ id: w.id, name: w.name }))).map(u => u.id))];
  const names = {}; R.units.concat(R.undated, (R.okno || []).map(w => ({ id: w.id, name: w.name }))).forEach(u => { names[u.id] = u.name; });
  if (KFI && !ids.includes(KFI)) KFI = '';
  const pick = u => !KFI || u.id === KFI, units = R.units.filter(pick), und = R.undated.filter(pick);
  KLIST = units.concat(und, (R.okno || []).filter(pick).flatMap(w => w.units));
  const idx = u => KLIST.indexOf(u);
  const days = []; for (let d = from; d <= to; d = TL.addDays(d, 1)) days.push(d);
  const by = {}; units.forEach(u => { (by[u.date] = by[u.date] || []).push(u); });
  const inM = month ? units.filter(u => u.date.slice(0, 7) === mm) : units, led = inM.filter(u => u.led).length;
  const seg = '<div class="seg" role="group" aria-label="Widok"><a href="' + kHash('w', month ? (today.slice(0, 7) === mm ? '' : mm + '-01') : a) + '"' + (month ? '' : ' aria-current="page"') + '>Tydzień</a>' +
    '<a href="' + kHash('m', (month ? mm : anchor.slice(0, 7))) + '"' + (month ? ' aria-current="page"' : '') + '>Miesiąc</a></div>';
  const prev = month ? kHash('m', TL.addDays(mm + '-01', -1).slice(0, 7)) : kHash('w', TL.addDays(from, -7)), next = month ? kHash('m', TL.addDays(mm + '-01', 32).slice(0, 7)) : kHash('w', TL.addDays(from, 7));
  const isNow = month ? mm === today.slice(0, 7) : from === TL.mondayOf(today);
  const label = month ? MIES[+mm.slice(5) - 1] + ' ' + mm.slice(0, 4) : kRange(from, to);
  const chips = ids.length > 1 ? '<div class="chips kf"><button class="chip" type="button" data-kf="" aria-pressed="' + !KFI + '">Wszyscy <small>' + ids.length + '</small></button>' +
    ids.slice().sort((x, y) => names[x].localeCompare(names[y], 'pl')).map(id => '<button class="chip" type="button" data-kf="' + esc(id) + '" aria-pressed="' + (KFI === id) + '" style="--c:' + kColor(id) + '"><i class="kdot"></i>' + esc(names[id]) + '</button>').join('') + '</div>' : '';
  // góra w kajecie (4.12, wariant B): „‹ data ›” jako tytuł, Dziś, Tydzień / Miesiąc; pod spodem filtr klientów jako fiszki
  const bar = '<div class="szh szh-B"><div class="szr2 big"><a class="sb kn2" href="' + prev + '" aria-label="' + (month ? 'Poprzedni miesiąc' : 'Poprzedni tydzień') + '">‹</a>' +
    '<h2 class="klab">' + label + '</h2><a class="sb kn2" href="' + next + '" aria-label="' + (month ? 'Następny miesiąc' : 'Następny tydzień') + '">›</a>' +
    (isNow ? '' : '<a class="sb" href="' + (month ? kHash('m', today.slice(0, 7)) : '#kalendarz') + '">Dziś</a>') + '<div class="tools">' + seg + hq('kalendarz', 'przeciąganie w kalendarzu') + '</div></div>' + chips + '</div>';
  let grid;
  if (month) {
    grid = '<div class="kalm" role="grid" aria-label="' + esc(label) + '">' + ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'].map(d => '<div class="kmh">' + d + '</div>').join('') +
      days.map(d => { const us = by[d] || [], wk = TL.mondayOf(d);
        return '<div class="kmd' + (d.slice(0, 7) !== mm ? ' out' : '') + (d === today ? ' t' : '') + '" data-kday="' + d + '"><a class="kmn" href="' + kHash('w', wk) + '" aria-label="Tydzień od ' + esc(dowDm(wk)) + '">' + +d.slice(8) + '</a>' +
          us.slice(0, 3).map(u => kuHtml(u, idx(u), true)).join('') + (us.length > 3 ? '<a class="kmore" href="' + kHash('w', wk) + '">+' + (us.length - 3) + ' więcej</a>' : '') + '</div>'; }).join('') + '</div>';
  } else {
    grid = '<div class="kal">' + days.map((d, i) => { const us = by[d] || [];
      return '<section class="kd' + (d === today ? ' t' : '') + (us.length ? '' : ' empty') + '" data-kday="' + d + '" aria-label="' + esc(DOWL[(i + 1) % 7] + ' ' + dm(d)) + '"><h3><b>' + +d.slice(8) + '</b><span>' + DOW[(i + 1) % 7] + (d === today ? ' · dziś' : '') + '</span><em>' + (us.length || '') + '</em></h3>' +
        us.map(u => kuHtml(u, idx(u))).join('') + '</section>'; }).join('') + '</div>';
  }
  const okn = (R.okno || []).filter(pick).filter(w => w.units.length || w.from <= today);
  const okH = okn.length && !month ? '<div class="card okc"><h2>Okno tygodnia <small>treningi bez stałego dnia · klient wybiera dzień</small></h2>' + okn.map(w => {
      const left = w.n - w.done, days = Math.round((Date.parse(w.to) - Date.parse(w.from > today ? w.from : today)) / 864e5) + 1, past = w.to < today;
      const warn = past && left ? 'tydzień minął: ' + left + ' bez treningu' : !past && left > 1 && left >= days ? 'zostały ' + left + ' na ' + days + ' ' + plN(days, 'dzień', 'dni', 'dni') : '';
      return '<div class="okr"><div class="nm"><b>' + esc(w.name) + '</b><small>' + w.done + ' z ' + w.n + (past ? '' : ' w tym tygodniu') + '</small>' + (warn ? '<small class="w">' + ik('warn') + ' ' + esc(warn) + '</small>' : '') + '</div>' +
        '<div class="okl">' + (w.units.length ? w.units.map(u => kuHtml(u, idx(u))).join('') : '<span class="hint">wszystkie zrobione ✓</span>') + '</div></div>'; }).join('') +
    '<p class="hint">Klient robi je w dowolne dni. Przeciągnij na dzień, żeby ustalić termin; zrobiony trafia sam na dzień, w którym klient zaczął.</p></div>' : '';
  const undH = und.length ? '<div class="card kund"><h2>Bez daty · ' + und.length + '</h2><div class="kul">' + und.map(u => kuHtml(u, idx(u))).join('') + '</div>' +
    '<p class="hint">Najbliższy tydzień planu bez wpisanego dnia. Przeciągnij jednostkę na dzień albo ustaw go w jej oknie.</p></div>' : '';
  const leg = '<p class="kleg hint"><span><i class="ok">✓</i> zrobiona</span><span><i class="lv">●</i> w trakcie</span><span><i class="la">!</i> zaległa</span><span><i class="sk">⊘</i> pominięta</span><span>kolor paska = klient</span></p>';
  const empty = !inM.length && !und.length && !okn.length ? '<div class="card es"><b>Pusto</b>' + (month ? 'W tym miesiącu' : 'W tym tygodniu') + ' nie ma jednostek z datą.</div>' : '';
  const dnd = !month || units.some(kMovable) ? '<span class="hide-m">przeciągnij niezrobioną jednostkę na inny dzień (inny tydzień: z potwierdzeniem)</span>' : '';
  $('#main').innerHTML = bar + '<div class="pg kpg"><div id="kmsg">' + kMsgHtml() + '</div>' + drKeHtml() + okH + grid + empty + undH + leg.replace('</p>', dnd + '</p>') + '</div>';
  document.querySelectorAll('[data-kf]').forEach(c => c.onclick = () => { KFI = c.dataset.kf; renderKalendarz(a, b); });
  if (KW) { const j = KW.k ? KLIST.findIndex(u => kKey(u) === KW.k) : KW.i; if (KLIST[j]) kwOpen(j); else kwClose(); }
}
/* okno jednostki: nad kalendarzem, ← → poprzednia / następna z kalendarza, Esc zamyka */
function kwClose(){ KW = null; KE = null; KZ = null; const o = $('#kw'); if (o) { o.remove(); document.body.classList.remove('kwon'); scrollLockSync(); } const f = KW_BACK; KW_BACK = null; if (f && document.contains(f)) f.focus(); }
let KW_BACK = null;
async function kwOpen(i){
  const u = KLIST[i]; if (!u) return;
  KW = { i, k: kKey(u) };
  if (KE && KE.k !== KW.k) KE = null;
  if (KZ && KZ.k !== KW.k) KZ = null;
  let o = $('#kw');
  if (!o) { KW_BACK = document.activeElement; o = document.createElement('div'); o.id = 'kw'; o.className = 'kwo'; document.body.append(o); document.body.classList.add('kwon'); }
  const near = j => KLIST[j] ? '<button type="button" class="b" data-kwgo="' + j + '">' + (j < i ? '‹ ' : '') + esc((KLIST[j].date ? DOW[new Date(KLIST[j].date + 'T12:00:00Z').getUTCDay()] + ': ' : '') + KLIST[j].name + ' · ' + KLIST[j].title) + (j > i ? ' ›' : '') + '</button>' : '<span></span>';
  const st = { done: 'zrobiona', live: 'w trakcie', late: 'zaległa', skip: 'pominięta', wait: u.date === PUL.today ? 'dziś' : 'zaplanowana' }[u.st];
  const eb = [u.name, u.block ? 'blok ' + u.block : '', u.week ? 'tydz. ' + u.week : '', u.day, st + (u.date ? ' ' + dowDm(u.date) : ' · bez daty'), u.led ? 'prowadzona przez Ciebie' : ''].filter(Boolean).map(esc).join(' · ');
  const shell = body => '<div class="kwd" role="dialog" aria-modal="true" aria-labelledby="kw-t" style="--c:' + kColor(u.id) + '"><header class="kwh"><div><div class="eb">' + eb + '</div><h2 id="kw-t">' + esc(u.title) + '</h2></div>' +
    hq('jednostka', 'okno jednostki i edycja') + '<a class="sb" href="' + kHref(u.id, u.st === 'done' ? 'sesje' : 'plan') + '">Karta klienta ›</a><button type="button" class="b kwx" data-kwx aria-label="Zamknij">' + ik('close') + '</button></header>' +
    '<div class="kwb">' + body + '</div><footer class="kwf">' + near(i - 1) + '<span class="hint hide-m">← → poprzednia / następna z kalendarza</span>' + near(i + 1) + '</footer></div>';
  if (!CK[u.id]) {
    o.innerHTML = shell('<div class="kwld"></div>'); ldShow(o.querySelector('.kwld'), 'okno');
    try { CK[u.id] = await guard(api('trKlient', u.id)); } catch (e) { if (KW && KW.i === i) o.innerHTML = shell(e.auth ? '' : '<p class="err">' + esc(e.message) + '</p>'); return; }
    if (!KW || KW.i !== i) return;
  }
  CUR = CK[u.id]; CID = u.id;               // komentarz do sesji (komBox) pracuje na bieżącym kliencie
  o.innerHTML = shell(KE ? '' : kwBody(u, CUR));
  if (KE) keDraw();
  kzDraw();
  const x = o.querySelector('[data-kwx]'); if (x && !o.contains(document.activeElement)) x.focus();
}
function kwBody(u, d){
  const key = uKey(u.week, u.day), rows = (d.plan || []).filter(r => uKey(r.week, r.day) === key).sort(TL.byPos);
  const s = (d.sessions || []).find(x => uKey(x.tydzien, x.jednostka) === key), ex = setsOf(d, key);
  const P = {}; rows.forEach(r => { P[r.order] = r; });
  const c = PUL.clients.find(x => x.id === u.id);
  let h = '';
  if (s) {
    const p = painOf(s), ton = ex.reduce((a, e) => a + (TL.timeUnit(e.reps) || e.section === 'R' ? 0 : e.sets.reduce((t, l) => t + (ticked(l) && nf(l.kg) > 0 && nf(l.powt) > 0 && !/FAIL/.test(l.typ || '') ? nf(l.kg) * (TL.tonReps(l, e.reps) || nf(l.powt)) : 0), 0)), 0);   // jak w podsumowaniu: tylko odhaczone, bez rozgrzewki z planu, ćwiczeń na czas i na dystans
    h += '<div class="card stats kws">' + [[s.czas_min ? s.czas_min + ' min' : '–', 'czas'], [nf(s.rpe_sesji) >= 0 ? pl(s.rpe_sesji) : '–', 'RPE sesji'], [nf(s.samopoczucie) > 0 ? s.samopoczucie + '/5' : '–', 'samopoczucie'],
      [u.done + '/' + u.sets, 'serii'], [ton ? Math.round(ton).toLocaleString('pl-PL') + ' kg' : '–', 'tonaż']].concat(isFinite(p[1]) && p[1] > 0 ? [[(p[0] ? p[0] + ' ' : '') + pl(p[1]) + '/10', 'ból']] : [])
      .map(x => '<div class="st"><b>' + esc(x[0]) + '</b><span>' + x[1] + '</span></div>').join('') + '</div>';
  }
  if (ex.length) h += '<div class="card"><h3>' + (s ? 'Wykonanie' : 'Zapisane serie') + '</h3><p class="saved kzok" role="status">' + (KZ && KZ.ok ? esc(KZ.ok) : '') + '</p>' + ex.map(e => { const r = Object.values(P).find(x => x.name === e.name || (e.swap && x.name === e.swap.from)) || {};
    return '<div class="kwe"><div><b>' + esc(e.name) + '</b> <span class="muted">' + esc(e.prio + (e.mode ? ' · ' + e.mode : '')) + '</span>' + (P[e.order] ? '<button type="button" class="sren" data-kzopen="' + e.order + '" aria-label="Zmień ćwiczenie: ' + esc(P[e.order].name) + '" title="Zmień ćwiczenie">' + ik('edit') + '</button>' : '') + (e.swap ? '<br>' + swapTxt(e.swap) : '') + (e.easy ? '<br>' + easyTxt(e) : '') + tmpTxt(e) + (e.note ? '<small>„' + esc(e.note) + '”</small>' : '') + '</div>' +
      '<span class="mono muted">' + esc(r.name ? [r.sets + ' × ' + TL.repsTxt(r.reps), nf(r.kg) > 0 ? pl(r.kg) + ' kg' : r.kg || '', r.rpe ? 'RPE ≤ ' + pl(r.rpe) : ''].filter(Boolean).join(' · ') : '') + '</span><span class="sets">' + setsShort(e.sets) + '</span><div class="kz" data-kz="' + e.order + '"></div></div>'; }).join('') + ndNote(ex) + '</div>';
  const left = rows.filter(r => !ex.some(e => e.name === r.name || (e.swap && e.swap.from === r.name)));
  if (!s && left.length) h += '<div class="card"><h3>' + (ex.length ? 'Jeszcze do zrobienia' : 'Plan') + '</h3>' + left.map(puLine).join('') + (rows[0] && rows[0].unote ? '<p class="note"><span class="eb">Notatka do jednostki</span><br>' + esc(rows[0].unote) + '</p>' : '') + '</div>';
  if (!rows.length && !ex.length) h += '<div class="card es">Brak ćwiczeń w planie tej jednostki.</div>';
  if (s && s.uwagi) h += '<div class="card"><p class="note m0"><span class="eb">Uwaga klienta</span><br>' + esc(s.uwagi) + '</p></div>';
  if (s) h += '<div class="card">' + komBox(s, ex.length) + '</div>';
  else if (c && u.st === 'skip') h += '<div class="card kwsk"><p class="note m0"><span class="eb">Pominięta · klient widzi powód i nie zapisuje w niej serii</span><br>' + esc(u.skip) + '</p>' +
    '<div class="row kwgo"><span class="sp"></span><button type="button" class="b" data-kwunskip>' + ik('undo') + ' Przywróć do planu</button></div><div class="kwmsg">' + kMsgHtml() + '</div></div>';
  else if (c && u.st !== 'done') h += '<div class="row kwgo">' + (kMovable(u) && rows.length ? '<label class="pc kwdt"><i class="lb">Dzień</i><input type="date" data-kwdate value="' + esc(u.date || '') + '" aria-label="Zmień dzień jednostki"></label>' : '') +
    '<span class="hint">' + (u.st === 'live' ? 'Klient jest w trakcie.' : u.own ? 'Własny trening klienta.' : u.prow ? 'Trening prowadzony, poza planem.' : u.win && !u.date ? 'Okno tygodnia: klient wybiera dzień. Ustaw dzień, żeby go przypisać.' : '') + '</span><span class="sp"></span>' +
    (kMovable(u) && rows.length && !u.win ? '<button type="button" class="b" data-kwwin title="Klient zrobi ją w dowolny dzień tego tygodnia">' + ik('swap') + ' Do okna tygodnia</button>' : '') +
    (kMovable(u) && rows.length && !u.done ? '<button type="button" class="b del" data-kwdel>Usuń z planu</button>' : '') +
    (kMovable(u) && rows.length && !u.done ? '<button type="button" class="b" data-kwskip aria-expanded="false">Pomiń…</button>' : '') +
    (kMovable(u) && rows.length ? '<button type="button" class="b" data-kwedit>' + ik('edit') + ' Edytuj</button>' : '') + go(liveHref(u.id, u.week, u.day), ik('play') + ' Prowadź', 'acc') + '</div>' +
    (kMovable(u) && rows.length && !u.done ? '<div class="row kwskf" hidden><label class="pc"><i class="lb">Powód (klient go zobaczy)</i><input data-kwwhy maxlength="120" placeholder="np. regeneracja, część przeniesiona do T1"></label>' +
      '<button type="button" class="b p" data-kwskipgo>Pomiń jednostkę</button></div>' : '') + '<div class="kwmsg">' + kMsgHtml() + '</div>';
  if (rows.length) h += kszHtml(u, rows);
  return h;
}
/* „Zapisz jako szablon” w oknie jednostki (4.12.2026, docs/zmiany/2026-12-04-szablony-do-planu.md): każda jednostka z ćwiczeniami, też własna i prowadzona.
 * Szablon bez kg i imienia klienta (trSzablon = tplSave_). Stan KSZ tylko w pamięci strony. */
let KSZ = null;
const kszEx = rows => rows.filter(r => !r.added || r.coach).map(r => ({ name: r.name, sets: r.sets, reps: String(r.reps || ''), circuit: r.circuit || '', ...(r.mode ? { mode: r.mode } : {}), tempo: r.tempo || '',
  prio: /^[ABK]$/.test(String(r.prio || '').toUpperCase()) ? String(r.prio).toUpperCase() : '', rpe: nf(r.rpe) >= 5 && nf(r.rpe) <= 10 ? nf(r.rpe) : '', note: r.note || '', section: r.section || '' })).filter(x => x.name && x.reps);
const KSZ_DUP = 'Szablon o tej nazwie już jest i zostanie zastąpiony.';
const kszDup = () => !!KSZ && (SZ || []).some(t => t.name.toLowerCase() === KSZ.name.replace(/\s+/g, ' ').trim().toLowerCase());
const kszHint = () => { const b = $('#ksz-dup'), t = kszDup() ? KSZ_DUP : ''; if (b && b.textContent !== t) b.textContent = t; };
function kszHtml(u, rows){
  const k = kKey(u); if (!KSZ || KSZ.k !== k) KSZ = { k, name: ownTitle(u.title || '').slice(0, 40), busy: false, ok: '', err: '' };
  const m = KSZ, n = kszEx(rows).length, dup = kszDup();
  if (!SZ && !m.ask) { m.ask = true; api('trSzablony').then(x => { SZ = SZ || x || []; kszHint(); }).catch(() => {}); }   // lista nazw do ostrzeżenia o zastąpieniu
  return '<div class="card" id="kw-sz"><h3>Zapisz jako szablon</h3><div class="kwsz"><label class="szl">Nazwa szablonu<input class="inp" id="ksz-n" maxlength="40" value="' + esc(m.name) + '" autocomplete="off"' + (m.busy ? ' disabled' : '') + '></label>' +
    '<p class="hint">' + n + ' ' + plN(n, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') + ' z serią, powtórzeniami, priorytetem, RPE max, tempem i uwagami. Bez kg i imienia klienta: szablon jest wspólny dla wszystkich.' +
    ' <b id="ksz-dup" role="status">' + (dup ? KSZ_DUP : '') + '</b></p>' +
    '<button type="button" class="b" data-kszgo' + (m.busy || !n ? ' disabled' : '') + '>' + (m.busy ? 'Zapisuję…' : 'Zapisz szablon') + '</button></div>' +
    (m.ok ? '<p class="saved" role="status">' + esc(m.ok) + ' <a class="txl" href="#biblioteka/szablony">Biblioteka → Szablony ›</a></p>' : '') + (m.err ? '<p class="err" role="alert">' + esc(m.err) + '</p>' : '') + '</div>';
}
function kszDraw(){
  const c = $('#kw-sz'), u = KW && KLIST[KW.i]; if (!c || !u || !CUR) return;
  const rows = (CUR.plan || []).filter(r => uKey(r.week, r.day) === uKey(u.week, u.day)).sort(TL.byPos);
  c.outerHTML = kszHtml(u, rows);
}
document.addEventListener('input', e => { if (e.target.id === 'ksz-n' && KSZ) { KSZ.name = e.target.value; KSZ.ok = ''; KSZ.err = ''; kszHint(); } });
document.addEventListener('click', async e => {
  if (!e.target.closest('[data-kszgo]') || !KSZ || KSZ.busy) return;
  const u = KW && KLIST[KW.i]; if (!u || !CUR) return;
  const rows = (CUR.plan || []).filter(r => uKey(r.week, r.day) === uKey(u.week, u.day)).sort(TL.byPos);
  const name = KSZ.name.replace(/\s+/g, ' ').trim();
  if (!name) { KSZ.err = 'Wpisz nazwę szablonu.'; kszDraw(); return; }
  Object.assign(KSZ, { busy: true, ok: '', err: '' }); kszDraw();
  try { SZ = await guard(api('trSzablon', { name, ex: kszEx(rows) })); Object.assign(KSZ, { name, ok: '✓ Zapisano szablon „' + name + '”.' }); }
  catch (er) { KSZ.err = er.auth ? '' : er.message; }
  KSZ.busy = false; kszDraw();
});
document.addEventListener('click', e => {
  const k = e.target.closest('[data-ku]'); if (k) { e.preventDefault(); kwOpen(+k.dataset.ku); return; }
  const g = e.target.closest('[data-kwgo]'); if (g) { kwOpen(+g.dataset.kwgo); return; }
  if (e.target.closest('[data-kwx]') || e.target.id === 'kw') { if (KE && keChanges() && !e.target.closest('[data-kwx]')) return; kwClose(); return; }
  if (e.target.closest('#kw a[href^="#"]')) kwClose();
});
document.addEventListener('keydown', e => {
  if (!KW || !$('#kw')) return;
  if (e.key === 'Escape' && KZ && !KZ.ok) { e.preventDefault(); kzClose(); return; }
  if (e.key === 'Escape') { e.preventDefault(); if (KE && keChanges()) { KE.err = 'Masz niezapisane zmiany: Zapisz albo Anuluj.'; keFoot(); return; } kwClose(); return; }
  if (KE) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable) return;
  if (e.key === 'ArrowLeft' && KLIST[KW.i - 1]) { e.preventDefault(); kwOpen(KW.i - 1); }
  if (e.key === 'ArrowRight' && KLIST[KW.i + 1]) { e.preventDefault(); kwOpen(KW.i + 1); }
});
/* ---------- „Zmień ćwiczenie” przy zapisanych seriach (27.12.2026, docs/zmiany/2026-12-27-zmiana-cwiczenia-po-treningu.md) ----------
 * ✎ w „Wykonanie”: szukaj w bazie → potwierdzenie → trPlan z samą nazwą (serwer: Plan + zapisane serie). Kg, serie i RPE bez zmian.
 * Stan KZ = {k, id, order, q, to, next, busy, err} albo {k, ok} tylko w pamięci strony. */
let KZ = null;
function kzOpen(order){
  const u = KW && KLIST[KW.i]; if (!u) return;
  KZ = KZ && KZ.order === order ? null : { k: KW.k, id: u.id, week: u.week, day: u.day, order, q: '', to: '', next: false, busy: false, err: '' };
  if (!CWN) api('trCwNazwy').then(x => { CWN = x || []; if (KZ) kzRes(); }).catch(() => { CWN = []; });
  kzDraw('#kz-q');
}
function kzClose(){ const n = KZ && KZ.order; KZ = null; kzDraw(); const b = $('#kw [data-kzopen="' + n + '"]'); if (b) b.focus(); }
function kzRes(){ const b = $('#kz-res'); if (b && KZ) b.innerHTML = KZ.q.trim() ? exResHtml(KZ.id, KZ.q.trim(), 'data-kzpick') : ''; }
function kzHtml(){
  const z = KZ, rows = (CUR.plan || []).filter(r => r.day === z.day), r = rows.find(x => x.week === z.week && x.order === z.order); if (!r) return '';
  if (!z.to) return '<div class="snm"><label class="eb" for="kz-q">Zmień ćwiczenie · teraz: ' + esc(r.name) + '</label>' +
    '<div class="keq"><input id="kz-q" type="search" autocomplete="off" placeholder="wpisz nazwę ćwiczenia" value="' + esc(z.q) + '"><div class="kes" id="kz-res" role="listbox"></div></div>' +
    '<div class="snr"><button type="button" class="b" data-kzx>Anuluj</button></div></div>';
  const done = TL.doneUnits(CUR.plan, CUR.sessions, CUR.logs), later = r.own || r.led ? [] : [...new Set(rows.filter(x => x.week > z.week && (x.block || '') === (r.block || '') && x.name === r.name && !x.own && !x.led && !x.uskip && !done[x.week + '|' + x.day]).map(x => x.week))];
  const L = (CUR.logs || []).filter(l => uKey(l.tydzien, l.jednostka) === uKey(z.week, z.day) && +l.nr_cw === z.order && logged(l)), sw = L.filter(l => sv(l.zamiana)).length, n = L.length - sw, dis = z.busy ? ' disabled' : '';
  return '<div class="snm"><span class="eb">Zmień ćwiczenie</span><p class="kzn"><s>' + esc(r.name) + '</s> → <b>' + esc(z.to) + '</b> <button type="button" class="txl" data-kzback' + dis + '>wybierz inne</button></p>' +
    '<p class="muted">Zmieni się nazwa w planie' + (n ? ' i w ' + n + ' ' + plN(n, 'zapisanej serii', 'zapisanych seriach', 'zapisanych seriach') + ', więc historia, rekordy i grupa ćwiczenia też' : '') + '. Kg, powtórzenia, RPE, filmy i komentarze zostają.' +
    (sw ? ' Serie z zamianą (' + sw + ') zostają bez zmian.' : '') + '</p>' +
    (later.length ? '<label class="pnx"><input type="checkbox" data-kznext' + (z.next ? ' checked' : '') + dis + '><span><b>Także kolejne tygodnie: ' + esc(z.day) + ' w tyg. ' + esc(later.join(', ')) + '</b> (niezrobione)</span></label>' : '') +
    (z.err ? '<p class="err" role="alert">' + esc(z.err) + '</p>' : '') +
    '<div class="snr"><button type="button" class="b p" data-kzgo' + dis + '>' + (z.busy ? 'Zapisuję…' : 'Zmień ćwiczenie') + '</button><button type="button" class="b" data-kzx' + dis + '>Anuluj</button></div></div>';
}
function kzDraw(focus){
  document.querySelectorAll('#kw .kz').forEach(b => { b.innerHTML = KZ && !KZ.ok && +b.dataset.kz === KZ.order ? kzHtml() : ''; });
  document.querySelectorAll('#kw [data-kzopen]').forEach(b => b.setAttribute('aria-expanded', String(!!KZ && !KZ.ok && +b.dataset.kzopen === KZ.order)));
  if (KZ && !KZ.ok) { const o = $('#kw .kzok'); if (o) o.textContent = ''; }
  kzRes(); const el = focus && $('#kw ' + focus); if (el) el.focus();
}
function kzPick(name){ KZ.to = String(name).trim().replace(/\s+/g, ' ').slice(0, 80); KZ.err = ''; if (KZ.to) kzDraw('[data-kzgo]'); }
async function kzSave(){
  const z = KZ; if (!z || !z.to || z.busy) return;
  z.busy = true; z.err = ''; kzDraw();
  try {
    const r = await guard(api('trPlan', z.id, { week: z.week, day: z.day, next: z.next, ex: [{ order: z.order, name: z.to }] })), x = (r.ren || [])[0];
    CK[z.id] = await guard(api('trKlient', z.id));
    Object.keys(KAL).forEach(k => delete KAL[k]);
    if (KZ === z) KZ = { k: z.k, ok: (x ? '✓ ' + x.from + ' → ' + x.to + ' · poprawione serie: ' + x.sets + (x.skipped ? ' · z zamianą bez zmian: ' + x.skipped : '') : '✓ Zapisano') +
      ((r.weeks || []).length > 1 ? ' · tyg. ' + r.weeks.join(', ') : '') + '. Podsumowania odświeżą się przy najbliższym przeliczeniu.' + ((r.warn || []).length ? ' Uwaga: ' + r.warn.join('; ') + '.' : '') };
    if (KW) KW.k = z.k;
    await KREDRAW();
  } catch (e) { z.busy = false; if (!e.auth) z.err = e.message; if (KZ === z) kzDraw(); }
}
document.addEventListener('input', e => { if (e.target.id === 'kz-q' && KZ) { KZ.q = e.target.value; kzRes(); } });
document.addEventListener('change', e => { if (e.target.matches('[data-kznext]') && KZ) KZ.next = e.target.checked; });
document.addEventListener('keydown', e => { if (e.target.id === 'kz-q' && KZ && e.key === 'Enter') { e.preventDefault(); const on = $('#kz-res .on'); if (on) kzPick(on.dataset.kzpick); } });
document.addEventListener('click', e => {
  const t = e.target.closest('#kw [data-kzopen], #kw [data-kzpick], #kw [data-kzback], #kw [data-kzx], #kw [data-kzgo]'); if (!t) return;
  if (t.dataset.kzopen) { if (!(KZ && KZ.busy)) kzOpen(+t.dataset.kzopen); }
  else if (!KZ) return;
  else if (t.dataset.kzpick) kzPick(t.dataset.kzpick);
  else if ('kzback' in t.dataset) { KZ.to = ''; kzDraw('#kz-q'); }
  else if ('kzx' in t.dataset) kzClose();
  else kzSave();
});
/* ---------- edycja w oknie jednostki i przeciąganie w kalendarzu (panel v2 PR 3, 27.11.2026) ----------
 * „✎ Edytuj” w oknie niezrobionej jednostki trenera: cała lista ćwiczeń (kolejność przez ⋮⋮, ↑ ↓ albo Alt + ↑ ↓, nowe z bazy, ✕, A/B/K,
 * serie, powt., kg, %, RPE, uwagi, obwód „⛓ Połącz zaznaczone”), notatka do jednostki, dzień, „także kolejne tygodnie” → trJednostka.
 * Przeciągnięcie jednostki na inny dzień kalendarza albo pole dnia w oknie → trPrzesun. Szkic (KE) i baza nazw (CWN) tylko w pamięci strony.
 */
let KE = null, CWN = null, KE_UID = 0, KDRAG = null, KEDRAG = null, KMSG = null, KARGS = [], KREDRAW = () => {};
const KE_F = [['sets', 'Serie'], ['reps', 'Powt.'], ['kg', 'kg'], ['pct', '%'], ['rpe', 'RPE ≤'], ['tempo', 'Tempo'], ['note', 'Uwagi']];
const kKey = u => u.id + '|' + uKey(u.week, u.day);
const kMovable = u => !u.own && !u.prow && (u.st === 'wait' || u.st === 'late');
function keStart(u){
  const d = CK[u.id], key = uKey(u.week, u.day);
  const rows = (d.plan || []).filter(r => uKey(r.week, r.day) === key).sort(TL.byPos);
  const logged = {}; (d.logs || []).forEach(l => { if (uKey(l.tydzien, l.jednostka) === key) logged[Number(l.nr_cw)] = 1; });
  const items = rows.map(r => ({ uid: ++KE_UID, order: r.order, name: r.name, prio: String(r.prio || 'B').toUpperCase(), sets: peTxt(r, 'sets'), reps: peTxt(r, 'reps'), kg: peTxt(r, 'kg'),
    pct: peTxt(r, 'pct'), rpe: peTxt(r, 'rpe'), tempo: peTxt(r, 'tempo'), note: peTxt(r, 'note'), circuit: r.circuit || '', mode: TL.isEmom(r) ? 'EMOM' : '', logged: !!logged[r.order], tag: r.appended ? 'dopisane przez Ciebie · poza planem' : r.added ? 'dodane przez klienta' : r.coach ? 'dodane przez Ciebie' : '' }));
  const unote = (rows.find(r => r.unote) || {}).unote || '', date = (rows.find(r => r.date) || {}).date || '';
  KE = { k: kKey(u), id: u.id, week: u.week, day: u.day, block: u.block, items, orig: JSON.parse(JSON.stringify(items)), date, date0: date, unote, unote0: unote, next: false, sel: {}, q: '', busy: false, err: '' };
  if (!CWN) api('trCwNazwy').then(x => { CWN = x || []; if (KE && KE.q) keRes(); }).catch(() => { CWN = []; });
}
const KE_FLD = ['name', 'prio', 'sets', 'reps', 'kg', 'pct', 'rpe', 'tempo', 'note', 'circuit', 'mode'];
function keChanges(){
  if (!KE) return 0;
  let n = 0;
  KE.items.forEach((it, i) => { const o = KE.orig.find(x => x.uid === it.uid);
    if (!o) { n++; return; }
    if (KE.orig.indexOf(o) !== i || KE_FLD.some(f => String(it[f]).trim() !== String(o[f]).trim())) n++; });
  n += KE.orig.filter(o => !KE.items.some(x => x.uid === o.uid)).length;
  if (KE.date !== KE.date0) n++;
  if (KE.unote.trim() !== KE.unote0.trim()) n++;
  return n;
}
/** błąd szkicu (ta sama reguła co trUnitEdit_) albo '' */
function keBad(){
  if (!KE.items.length) return 'Jednostka musi mieć co najmniej jedno ćwiczenie.';
  for (const it of KE.items) {
    if (!String(it.name).trim()) return 'Każde ćwiczenie musi mieć nazwę.';
    for (const f of KE_F) { const b = peBad(f[0], it[f[0]]); if (b) return it.name + ': ' + b; }
  }
  const seen = {};
  for (let k = 0; k < KE.items.length; k++) { const c = KE.items[k].circuit; if (!c) continue; if (seen[c] && KE.items[k - 1].circuit !== c) return 'Obwód ' + c + ' musi zostać razem: przesuń jego ćwiczenia obok siebie.'; seen[c] = 1; }
  return '';
}
const keLater = () => { if (!KE || !CK[KE.id]) return []; const units = planUnits(CK[KE.id], sesDates(CK[KE.id])), x = units.find(y => y.u === uKey(KE.week, KE.day)); return x ? peLater(units, x) : []; };
function keHtml(){
  const dis = KE.busy ? ' disabled' : '', it = KE.items, cnt = {};
  const rows = it.map((x, i) => {
    const o = KE.orig.find(y => y.uid === x.uid), c = x.circuit, first = c && (it[i - 1] || {}).circuit !== c, pair = c && ((it[i - 1] || {}).circuit === c || (it[i + 1] || {}).circuit === c);
    if (c) cnt[c] = (cnt[c] || 0) + 1;
    const tag = pair ? c + cnt[c] : String(i + 1);
    const cell = f => { const v = x[f[0]], was = o ? o[f[0]] : '', chg = o && String(v).trim() !== String(was).trim(), bad = peBad(f[0], v);
      return '<label class="pc kc-' + f[0] + (chg ? ' chg' : '') + (bad ? ' bad' : '') + '"><i class="lb">' + f[1] + '</i><input data-kef="' + f[0] + '" value="' + esc(v) + '"' +
        (f[0] === 'note' ? ' maxlength="300"' : ' inputmode="' + (f[0] === 'reps' || f[0] === 'kg' || f[0] === 'ceil' ? 'text' : 'decimal') + '"') + ' aria-label="' + esc(x.name + ': ' + f[1]) + '"' + (bad ? ' aria-invalid="true" title="' + esc(bad) + '"' : '') + dis + '>' +
        '<small class="was">' + (chg ? 'było ' + esc(was || '–') : '') + '</small></label>'; };
    const nameChg = o && x.name.trim() !== o.name.trim();
    return (first && pair ? '<div class="kecg">' + ik('link') + ' Obwód ' + esc(c) + ' · na zmianę, przerwa po rundzie</div>' : '') +
      '<div class="ke' + (o ? '' : ' kenew') + (pair ? ' cir' : '') + '" data-ke="' + i + '">' +
      '<button type="button" class="keg" draggable="true" data-kedrag aria-label="Przeciągnij: ' + esc(x.name) + ' (albo Alt + ↑ ↓)"' + dis + '>' + ik('grip') + '</button>' +
      '<input type="checkbox" class="kesel" data-kesel aria-label="Zaznacz: ' + esc(x.name) + '"' + (KE.sel[x.uid] ? ' checked' : '') + dis + '>' +
      '<div class="ken"><span class="ktag">' + esc(tag) + '</span><label class="pc' + (nameChg ? ' chg' : '') + '"><i class="lb">Ćwiczenie</i><input data-kef="name" value="' + esc(x.name) + '" maxlength="80" aria-label="Nazwa ćwiczenia ' + (i + 1) + '"' + dis + '></label>' +
      '<small>' + esc([x.mode ? 'EMOM · seria co minutę' : '', o && o.mode && !x.mode ? 'było: EMOM' : '', o ? '' : 'nowe', nameChg ? 'było ' + o.name : '', x.tag, x.logged ? 'ma zapisane serie' : ''].filter(Boolean).join(' · ')) + '</small></div>' +
      '<div class="seg kep" role="group" aria-label="Priorytet">' + ['A', 'B', 'K'].map(p => '<button type="button" data-keprio="' + p + '" aria-pressed="' + (x.prio === p) + '"' + dis + '>' + p + '</button>').join('') + '</div>' +
      KE_F.map(cell).join('') +
      '<div class="kebt"><button type="button" class="ib" data-kemv="-1" aria-label="Wyżej"' + (i ? '' : ' disabled') + dis + '>' + ik('up') + '</button><button type="button" class="ib" data-kemv="1" aria-label="Niżej"' + (i < it.length - 1 ? '' : ' disabled') + dis + '>' + ik('down') + '</button>' +
      '<button type="button" class="ib" data-kedel aria-label="Usuń: ' + esc(x.name) + '"' + (x.logged ? ' disabled title="Ma zapisane serie"' : '') + dis + '>' + ik('trash') + '</button></div></div>';
  }).join('');
  const gone = KE.orig.filter(o => !KE.items.some(x => x.uid === o.uid));
  const later = keLater(), n = keChanges(), bad = keBad(), nsel = Object.keys(KE.sel).filter(k => KE.sel[k]).length;
  return '<div class="card ked">' +
    '<div class="kedt"><label class="pc"><i class="lb">Dzień</i><input type="date" data-kef="date" value="' + esc(KE.date) + '"' + dis + '></label>' +
    '<label class="pun"><span class="eb">Od trenera · notatka do całej jednostki</span><textarea data-kef="unote" rows="2" maxlength="500" placeholder="np. dziś technika w wyciskaniu, pauza 1 s na klatce"' + dis + '>' + esc(KE.unote) + '</textarea></label></div>' +
    '<div class="ke keh" aria-hidden="true"><span></span><span></span><span>Ćwiczenie</span><span>Prio</span>' + KE_F.map(f => '<span>' + f[1] + '</span>').join('') + '<span></span></div>' + rows +
    (gone.length ? '<p class="kegone">Usunięte: ' + gone.map(o => '<button type="button" class="txl" data-keback="' + o.uid + '"' + dis + '>' + esc(o.name) + ' ' + ik('again') + '</button>').join(', ') + '</p>' : '') +
    '<div class="kea"><div class="keq"><input id="ke-q" type="search" autocomplete="off" placeholder="+ dodaj ćwiczenie: wpisz nazwę" aria-label="Dodaj ćwiczenie" value="' + esc(KE.q) + '"' + dis + '><div class="kes" id="ke-res" role="listbox"></div></div>' +
    '<button type="button" class="b" data-kelink' + (nsel >= 2 && !KE.busy ? '' : ' disabled') + '>' + ik('link') + ' Połącz zaznaczone</button><button type="button" class="b" data-keunlink' + (nsel && !KE.busy ? '' : ' disabled') + '>Rozłącz</button>' +
    '<button type="button" class="b" data-keemom' + (nsel && !KE.busy ? '' : ' disabled') + '>' + ik('timer') + ' EMOM</button>' +
    '<span class="hint hide-m">przeciągnij ' + ik('grip') + ' albo Alt + ↑ ↓</span></div></div>' +
    '<div class="kef">' + (later.length ? '<label class="pnx"><input type="checkbox" data-kef="next"' + (KE.next ? ' checked' : '') + dis + '><span><b>Także kolejne tygodnie: ' + esc(KE.day) + ' w tyg. ' + esc(later.length > 1 ? later[0] + '–' + later[later.length - 1] : later[0]) + (KE.block ? ' bloku ' + esc(KE.block) : '') + '</b> (niezrobione): kg i % o tę samą różnicę, nowe i usunięte ćwiczenia po nazwie.</span></label>' : '<span></span>') +
    '<div class="row">' + (KE.err ? '<span class="err" role="alert">' + esc(KE.err) + '</span>' : bad && n ? '<span class="err">' + esc(bad) + '</span>' : '<span class="muted">Zmienione: ' + n + '</span>') + '<span class="sp"></span>' +
    '<button type="button" class="b" data-kecancel' + dis + '>Anuluj</button><button type="button" class="b p" data-kesave' + (n && !bad && !KE.busy ? '' : ' disabled') + '>' + (KE.busy ? 'Zapisuję…' : 'Zapisz zmiany') + '</button></div></div>';
}
function keDraw(focus){
  const b = $('#kw .kwb'); if (!b || !KE) return;
  b.innerHTML = keHtml(); keRes();
  if (focus) { const el = b.querySelector(focus); if (el) { el.focus(); try { const n = el.value.length; el.setSelectionRange(n, n); } catch (e) {} } }
}
/** tylko licznik i przycisk zapisu: wpisywanie w pole nie przerysowuje okna (kursor, klawiatura telefonu) */
function keFoot(){
  const f = $('#kw .kef'); if (!f || !KE) return;
  const n = keChanges(), bad = keBad(), row = f.querySelector('.row');
  row.firstElementChild.outerHTML = KE.err ? '<span class="err" role="alert">' + esc(KE.err) + '</span>' : bad && n ? '<span class="err">' + esc(bad) + '</span>' : '<span class="muted">Zmienione: ' + n + '</span>';
  const s = f.querySelector('[data-kesave]'); if (s) s.disabled = !n || !!bad || KE.busy;
}
function keRes(){
  const box = $('#ke-res'); if (!box || !KE) return;
  const q = KE.q.trim(); if (!q) { box.innerHTML = ''; return; }
  box.innerHTML = exResHtml(KE.id, q, 'data-keadd');
}
/** wyniki wyszukiwarki ćwiczeń w oknie jednostki (dodawanie w „Edytuj” i „Zmień ćwiczenie”): plan klienta, potem baza, na końcu własna nazwa */
function exResHtml(id, q, attr){
  const mine = [...new Set((CK[id].plan || []).map(r => r.name))];
  const hits = TL.exSearch(mine, CWN || [], q, 7);
  return hits.map((h, i) => '<button type="button" role="option" ' + attr + '="' + esc(h.name) + '"' + (i ? '' : ' class="on"') + '><b>' + esc(h.name) + '</b>' + (h.film ? ' ' + ik('play') : '') + '<small>' + esc(h.mine ? 'z planu klienta' : h.alias ? h.alias : '') + '</small></button>').join('') +
    (hits.some(h => h.name.toLowerCase() === q.toLowerCase()) ? '' : '<button type="button" role="option" ' + attr + '="' + esc(q) + '"' + (hits.length ? '' : ' class="on"') + '>+ „' + esc(q) + '” <small>własna nazwa</small></button>') +
    (CWN ? '' : '<p class="hint">Wczytuję bazę ćwiczeń…</p>');
}
function keAdd(name){
  name = String(name).trim().replace(/\s+/g, ' ').slice(0, 80); if (!name) return;
  const last = KE.items[KE.items.length - 1];
  KE.items.push({ uid: ++KE_UID, name, prio: 'B', sets: '3', reps: '10', kg: '', pct: '', rpe: last && last.rpe ? last.rpe : '8', tempo: '', note: '', circuit: '', mode: '', logged: false, tag: '' });
  KE.q = ''; KE.err = ''; keDraw('#ke-q');
}
function keMove(i, d, focus){
  const j = i + d, a = KE.items; if (!a[i] || !a[j]) return;
  [a[i], a[j]] = [a[j], a[i]]; KE.err = '';
  keDraw(); const r = $('#kw [data-ke="' + j + '"] ' + (focus || '[data-kedrag]')); if (r) r.focus();
}
const keRow = el => { const r = el.closest('[data-ke]'); return r ? +r.dataset.ke : -1; };
document.addEventListener('input', e => {
  const t = e.target.closest('#kw [data-kef]'); if (t && KE) {
    const f = t.dataset.kef; KE.err = '';
    if (f === 'next') KE.next = t.checked;
    else if (f === 'unote') KE.unote = t.value;
    else if (f === 'date') KE.date = t.value;
    else { const i = keRow(t), x = KE.items[i]; if (!x) return; x[f] = t.value;
      const c = t.closest('.pc'), o = KE.orig.find(y => y.uid === x.uid);
      if (o && c) { const chg = String(t.value).trim() !== String(o[f]).trim(); c.classList.toggle('chg', chg); const w = c.querySelector('.was'); if (w) w.textContent = chg ? 'było ' + (o[f] || '–') : ''; }
      if (f !== 'name' && c) { const bad = peBad(f, t.value); c.classList.toggle('bad', !!bad); if (bad) { t.setAttribute('aria-invalid', 'true'); t.title = bad; } else { t.removeAttribute('aria-invalid'); t.removeAttribute('title'); } } }
    keFoot(); return;
  }
  if (e.target.id === 'ke-q' && KE) { KE.q = e.target.value; keRes(); }
});
document.addEventListener('change', e => {
  const s = e.target.closest('#kw [data-kesel]'); if (s && KE) { const x = KE.items[keRow(s)]; if (x) KE.sel[x.uid] = s.checked; const sel = Object.keys(KE.sel).filter(k => KE.sel[k]).length;
    const l = $('#kw [data-kelink]'), u = $('#kw [data-keunlink]'), em = $('#kw [data-keemom]'); if (l) l.disabled = sel < 2; if (u) u.disabled = !sel; if (em) em.disabled = !sel; return; }
  const d = e.target.closest('#kw [data-kwdate]'); if (d && KW) { const u = KLIST[KW.i]; if (u && d.value) kMove(u, d.value); }
});
document.addEventListener('click', async e => {
  if (!$('#kw')) return;
  const t = e.target;
  if (t.closest('[data-kwedit]')) { const u = KLIST[KW.i]; if (u && CK[u.id]) { keStart(u); keDraw('[data-kef="kg"]'); } return; }
  if (!KE) return;
  const pr = t.closest('[data-keprio]'); if (pr) { const x = KE.items[keRow(pr)]; if (x) { x.prio = pr.dataset.keprio; keDraw(); } return; }
  const mv = t.closest('[data-kemv]'); if (mv) { keMove(keRow(mv), +mv.dataset.kemv, '[data-kemv="' + mv.dataset.kemv + '"]'); return; }
  const dl = t.closest('[data-kedel]'); if (dl) { const i = keRow(dl), x = KE.items[i]; if (x) { KE.items.splice(i, 1); delete KE.sel[x.uid]; KE.err = ''; keDraw(); } return; }
  const bk = t.closest('[data-keback]'); if (bk) { const o = KE.orig.find(y => y.uid === +bk.dataset.keback); if (o) { const at = Math.min(KE.orig.indexOf(o), KE.items.length); KE.items.splice(at, 0, JSON.parse(JSON.stringify(o))); keDraw(); } return; }
  const ad = t.closest('[data-keadd]'); if (ad) { keAdd(ad.dataset.keadd); return; }
  if (t.closest('[data-kelink]')) {
    const ix = KE.items.map((x, i) => KE.sel[x.uid] ? i : -1).filter(i => i >= 0);
    if (ix.length < 2) return;
    if (ix.some(i => KE.items[i].mode)) { KE.err = 'EMOM nie łączy się w obwód. Najpierw wyłącz EMOM.'; keFoot(); return; }
    if (ix[ix.length - 1] - ix[0] !== ix.length - 1) { KE.err = 'Zaznacz ćwiczenia, które stoją obok siebie (przesuń je najpierw).'; keFoot(); return; }
    const used = new Set(KE.items.map(x => x.circuit).filter(Boolean)), own = KE.items[ix[0]].circuit;
    const c = own && ix.every(i => !KE.items[i].circuit || KE.items[i].circuit === own) ? own : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(l => !used.has(l)) || 'Z';
    ix.forEach(i => { KE.items[i].circuit = c; }); KE.sel = {}; KE.err = ''; keDraw(); return;
  }
  if (t.closest('[data-keunlink]')) { KE.items.forEach(x => { if (KE.sel[x.uid]) x.circuit = ''; }); KE.sel = {}; keDraw(); return; }
  if (t.closest('[data-keemom]')) {                                          // EMOM = tryb zaznaczonych ćwiczeń: wszystkie już mają = wyłącz
    const sel = KE.items.filter(x => KE.sel[x.uid]); if (!sel.length) return;
    const on = !sel.every(x => x.mode), bad = on && sel.find(x => x.circuit);
    if (bad) { KE.err = bad.name + ': EMOM nie łączy się w obwód. Najpierw „Rozłącz”.'; keFoot(); return; }
    sel.forEach(x => { x.mode = on ? 'EMOM' : ''; x.name = TL.emomName(x.name); }); KE.sel = {}; KE.err = ''; keDraw(); return;
  }
  if (t.closest('[data-kecancel]')) { KE = null; const u = KLIST[KW.i]; if (u) kwOpen(KW.i); return; }
  if (t.closest('[data-kesave]')) {
    const s = KE, bad = keBad(); if (bad || !keChanges() || s.busy) return;
    const req = { week: s.week, day: s.day, next: !!s.next, items: s.items.map(x => { const o = { name: x.name.trim(), prio: x.prio, sets: x.sets, reps: x.reps, kg: x.kg, pct: x.pct, rpe: x.rpe, tempo: x.tempo, note: x.note, circuit: x.circuit }, was = s.orig.find(y => y.uid === x.uid); if (!was || was.mode !== x.mode) o.mode = x.mode || ''; if (x.order !== undefined) o.order = x.order; return o; }) };
    if (s.date !== s.date0) req.date = s.date;
    if (s.unote.trim() !== s.unote0.trim()) req.unote = s.unote.trim();
    s.busy = true; s.err = ''; keDraw();
    try {
      const r = await guard(api('trJednostka', s.id, req));
      CK[s.id] = await guard(api('trKlient', s.id));
      Object.keys(KAL).forEach(k => delete KAL[k]);
      KMSG = { ok: '✓ Zapisano ' + r.n + ' ' + plN(r.n, 'zmianę', 'zmiany', 'zmian') + (r.weeks && r.weeks.length > 1 ? ' w tyg. ' + r.weeks.join(', ') : '') + ' · klient zobaczy je przy następnym otwarciu aplikacji' };
      if (KE === s) KE = null;
      if (KW) KW.k = s.k;
      await KREDRAW();
    } catch (err) { s.busy = false; if (!err.auth) s.err = err.message; if (KE === s) keDraw(); }
  }
});
document.addEventListener('keydown', e => {
  if (!KE || !$('#kw')) return;
  if (e.target.id === 'ke-q') {
    if (e.key === 'Enter') { e.preventDefault(); const on = $('#ke-res .on'); if (on) keAdd(on.dataset.keadd); else if (KE.q.trim()) keAdd(KE.q); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const bs = [...document.querySelectorAll('#ke-res [data-keadd]')]; if (!bs.length) return; e.preventDefault();
      let i = bs.findIndex(b => b.classList.contains('on')); bs.forEach(b => b.classList.remove('on')); i = (i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length; bs[i].classList.add('on'); return; }
    if (e.key === 'Escape' && KE.q) { e.preventDefault(); e.stopImmediatePropagation(); KE.q = ''; e.target.value = ''; keRes(); return; }
  }
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { const i = keRow(e.target); if (i >= 0) { e.preventDefault(); e.stopImmediatePropagation(); const f = e.target.dataset.kef ? '[data-kef="' + e.target.dataset.kef + '"]' : '[data-kedrag]'; keMove(i, e.key === 'ArrowUp' ? -1 : 1, f); } }
}, true);
/* przeciąganie: wiersz w oknie (⋮⋮) i jednostka w kalendarzu (na inny dzień) */
document.addEventListener('dragstart', e => {
  const h = e.target.closest && e.target.closest('#kw [data-kedrag]');
  if (h && KE) { KEDRAG = keRow(h); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'ke'); const r = h.closest('.ke'); r.classList.add('drag'); try { e.dataTransfer.setDragImage(r, 20, 20); } catch (x) {} return; }
  const k = e.target.closest && e.target.closest('[data-ku][draggable="true"]');
  if (k) { KDRAG = +k.dataset.ku; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', 'ku'); k.classList.add('drag'); }
});
document.addEventListener('dragover', e => {
  if (KEDRAG !== null) { const r = e.target.closest && e.target.closest('#kw .ke[data-ke]'); if (r) { e.preventDefault(); document.querySelectorAll('#kw .ke.over').forEach(x => x !== r && x.classList.remove('over')); r.classList.add('over'); } return; }
  if (KDRAG !== null) { const d = e.target.closest && e.target.closest('[data-kday]'); if (d) { e.preventDefault(); document.querySelectorAll('.kdrop').forEach(x => x !== d && x.classList.remove('kdrop')); d.classList.add('kdrop'); } }
});
document.addEventListener('drop', e => {
  if (KEDRAG !== null) { const r = e.target.closest && e.target.closest('#kw .ke[data-ke]'); const from = KEDRAG; KEDRAG = null;
    if (r && KE) { e.preventDefault(); const to = +r.dataset.ke; if (to !== from) { const [x] = KE.items.splice(from, 1); KE.items.splice(to, 0, x); KE.err = ''; } keDraw(); } return; }
  if (KDRAG !== null) { const d = e.target.closest && e.target.closest('[data-kday]'); const u = KLIST[KDRAG]; KDRAG = null;
    document.querySelectorAll('.kdrop,.ku.drag').forEach(x => x.classList.remove('kdrop', 'drag'));
    if (d && u) { e.preventDefault();
      if (d.dataset.kweek === undefined) kMove(u, d.dataset.kday);
      else if (e.shiftKey) pgCopy([u], +d.dataset.kweek, d.dataset.kday);
      else if (!kMovable(u)) { KMSG = { err: 'Zrobiona jednostka zostaje w swoim dniu (z Shift: kopia).' }; kMsgDraw(); }
      else kMove(u, d.dataset.kday); } }
});
document.addEventListener('dragend', () => { KEDRAG = null; KDRAG = null; document.querySelectorAll('.kdrop,.ku.drag,#kw .ke.drag,#kw .ke.over').forEach(x => x.classList.remove('kdrop', 'drag', 'over')); });
/** jednostka na inny dzień (trPrzesun); okno zostaje otwarte, jeśli jednostka dalej jest w widoku */
async function kMove(u, date, confirm, okno){
  if (!kMovable(u) || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || (date === u.date && !okno)) return;
  const lbl = u.name + ' · ' + u.day + (u.title ? ' ' + u.title : '');
  KMSG = { busy: (okno ? 'Do okna tygodnia: ' : 'Przenoszę: ') + lbl + '…' }; kMsgDraw();
  try {
    const r = await guard(api('trPrzesun', u.id, Object.assign({ week: u.week, day: u.day, date }, confirm ? { confirm: true } : {}, okno ? { okno: true } : {})));
    if (r && r.ask) { const q = r.ask;                          // inny tydzień kalendarza: numer tygodnia planu zmieni się, najpierw pytanie
      KMSG = { ask: lbl + ' → ' + dowDm(date) + ': to inny tydzień, więc jednostka przejdzie z tyg. ' + q.week + ' do tyg. ' + q.toWeek + (q.toDay !== q.day ? ' jako ' + q.toDay + ' (kod ' + q.day + ' jest tam zajęty)' : '') +
        (q.block !== q.fromBlock ? ', blok ' + (q.fromBlock || '–') + ' → ' + (q.block || '–') : '') + '.', u, date, okno }; kMsgDraw(); return; }
    delete CK[u.id]; Object.keys(KAL).forEach(k => delete KAL[k]);
    KMSG = { ok: '✓ ' + lbl + ' → ' + (okno ? 'okno tygodnia od ' + dowDm(r.date) : dowDm(date)) + (r && r.from ? ' (teraz tyg. ' + r.week + ' ' + r.day + ')' : '') + ' · klient zobaczy nowy dzień przy następnym otwarciu aplikacji' };
    if (KW && $('#kw')) KW.k = r && r.from ? u.id + '|' + uKey(r.week, r.day) : kKey(u);
    await KREDRAW();
  } catch (err) { KMSG = err.auth ? null : { err: lbl + ': ' + err.message }; kMsgDraw(); }
}
const kMsgHtml = () => !KMSG ? '' : KMSG.ask ? '<div class="kmsg ask" role="status"><span>' + esc(KMSG.ask) + '</span><button type="button" class="b acc" data-kmok>Przenieś</button><button type="button" class="b" data-kmno>Anuluj</button></div>'
  : '<p class="kmsg ' + (KMSG.err ? 'err' : KMSG.busy ? 'muted' : 'saved') + '" role="status">' + esc(KMSG.err || KMSG.busy || KMSG.ok) + '</p>';
function kMsgDraw(){ const m = $('#kmsg'); if (m) m.innerHTML = kMsgHtml(); const w = $('#kw .kwmsg'); if (w) w.innerHTML = kMsgHtml(); }
document.addEventListener('click', e => {
  if (e.target.closest('[data-kmok]') && KMSG && KMSG.ask) { const a = KMSG; kMove(a.u, a.date, true, a.okno); return; }
  const wn = e.target.closest('#kw [data-kwwin]'); if (wn && KW) { const u = KLIST[KW.i]; if (u) kMove(u, u.date || u.plan || PUL.today, false, true); return; }
  if (e.target.closest('[data-kmno]')) { KMSG = null; kMsgDraw(); return; }
  const dl = e.target.closest('#kw [data-kwdel]'); if (dl && KW) { const u = KLIST[KW.i]; if (!u) return;
    if (!dl.classList.contains('arm')) { dl.classList.add('arm'); dl.textContent = 'Na pewno? Dotknij jeszcze raz'; return; }
    kDel(u); }
  const sk = e.target.closest('#kw [data-kwskip]'); if (sk) { const f = $('#kw .kwskf'); if (f) { f.hidden = !f.hidden; sk.setAttribute('aria-expanded', String(!f.hidden)); if (!f.hidden) f.querySelector('input').focus(); } return; }
  const sg = e.target.closest('#kw [data-kwskipgo]'); if (sg && KW) { const u = KLIST[KW.i], w = $('#kw [data-kwwhy]'); if (!u || !w) return;
    if (!w.value.trim()) { KMSG = { err: 'Wpisz powód: klient zobaczy go zamiast treningu.' }; kMsgDraw(); w.focus(); return; }
    kSkip(u, w.value.trim()); return; }
  const us = e.target.closest('#kw [data-kwunskip]'); if (us && KW) { const u = KLIST[KW.i]; if (u) kSkip(u, '', true); }
});
/** pominięcie niezrobionej jednostki (trPomin) albo przywrócenie pominiętej z okna jednostki */
async function kSkip(u, why, undo){
  const lbl = u.name + ' · tydz. ' + u.week + ' ' + u.day + (u.title ? ' ' + u.title : '');
  KMSG = { busy: (undo ? 'Przywracam: ' : 'Pomijam: ') + lbl + '…' }; kMsgDraw();
  try {
    await guard(api('trPomin', u.id, undo ? { week: u.week, day: u.day, undo: true } : { week: u.week, day: u.day, why }));
    delete CK[u.id]; Object.keys(KAL).forEach(k => delete KAL[k]);
    KMSG = { ok: '✓ ' + (undo ? 'Przywrócono do planu: ' : 'Pominięta: ') + lbl + ' · klient zobaczy to przy następnym otwarciu aplikacji' };
    kwClose(); await KREDRAW();
  } catch (err) { KMSG = err.auth ? null : { err: lbl + ': ' + err.message }; kMsgDraw(); }
}
/** usunięcie niezrobionej jednostki bez wpisów (trUsunJednostke) z okna jednostki; drugie dotknięcie potwierdza */
async function kDel(u){
  const lbl = u.name + ' · tydz. ' + u.week + ' ' + u.day + (u.title ? ' ' + u.title : '');
  KMSG = { busy: 'Usuwam: ' + lbl + '…' }; kMsgDraw();
  try {
    await guard(api('trUsunJednostke', u.id, { week: u.week, day: u.day }));
    delete CK[u.id]; Object.keys(KAL).forEach(k => delete KAL[k]);
    KMSG = { ok: '✓ Usunięto z planu: ' + lbl };
    kwClose(); await KREDRAW();
  } catch (err) { KMSG = err.auth ? null : { err: lbl + ': ' + err.message }; kMsgDraw(); }
}
/* ---------- karta klienta (v87: nagłówek z sygnałami i „Prowadź trening”, przegląd jak na telefonie) ---------- */
/** faktyczny dzień jednostki z Sesje.start (klucz tydzień|jednostka) */
function sesDates(d){ const o = {}; (d.sessions || []).forEach(s => { if (/T/.test(String(s.start || ''))) o[uKey(s.tydzien, s.jednostka)] = TL.localDate(new Date(s.start)); }); return o; }
/** tydzień bloku w nagłówku i w karcie Frekwencja (lib blockWeek: jednostki bez daty i okno tygodnia liczone jak w Kalendarzu) */
function bwTxt(b){
  if (!b) return 'Bez planu';
  const nm = b.block ? 'Blok ' + esc(b.block) : 'Plan';
  return b.start ? nm + ' od ' + esc(dm(b.start)) : b.ended ? nm + ' zakończony' : nm + ' · tydz. ' + b.w + ' z ' + b.n;
}
/** Frekwencja (3.12.2026): zrobione z zaplanowanych w 8 tygodniach, tydzień po tygodniu (lib attendance) */
const ATT_ST = { done: ['d', 'zrobiony'], miss: ['m', 'opuszczony'], wait: ['w', 'zaplanowany'], extra: ['x', 'poza planem'] };
function attCard(d, today){
  const a = TL.attendance(d, today), lv = TL.attLv(a.pct), b = TL.blockWeek(d, today), now = TL.mondayOf(today);
  const any = a.weeks.some(w => w.units.length);
  const cols = a.weeks.map(w => {
    const plan = w.done + w.miss + w.wait, cur = w.mon === now;
    const dots = w.units.map(u => { const k = u.kind === 'extra' ? 'extra' : u.st, t = ATT_ST[k];
      return '<i class="' + t[0] + '" title="' + esc(u.day + (u.title && u.title !== u.day ? ' ' + u.title : '') + ' · ' + t[1] + (u.date ? ' ' + dm(u.date) : '')) + '">' + (k === 'miss' ? '×' : k === 'extra' ? '+' : '') + '</i>'; }).join('');
    const lbl = (cur ? 'ten tydzień' : 'tydzień od ' + dm(w.mon)) + ': ' + (plan ? w.done + ' z ' + plan + ' z planu' : 'bez planu') + (w.miss ? ', ' + w.miss + ' opuszczone' : '') + (w.extra ? ', ' + w.extra + ' poza planem' : '');
    return '<li class="' + (cur ? 'now' : '') + '" aria-label="' + esc(lbl) + '"><span class="atd">' + dots + '</span><b class="mono">' + (plan ? w.done + '/' + plan : '–') + '</b><small>' + (cur ? 'teraz' : esc(dm(w.mon))) + '</small></li>'; }).join('');
  const sub = a.due ? a.done + ' z ' + a.due + ' ' + plN(a.due, 'treningu', 'treningów', 'treningów') + ' z planu · ' + a.weeks.length + ' tyg.' : 'Brak treningów z planu do dziś w ' + a.weeks.length + ' tyg.';
  const w4 = a.w4.due ? 'ostatnie 4 tyg.: ' + a.w4.pct + '% (' + a.w4.done + ' z ' + a.w4.due + ')' : '';
  const notes = [a.undated ? a.undated + ' ' + plN(a.undated, 'trening', 'treningi', 'treningów') + ' bez daty ' + plN(a.undated, 'nie liczy', 'nie liczą', 'nie liczy') + ' się do frekwencji.' : '',
    a.skip ? a.skip + ' ' + plN(a.skip, 'pominięty', 'pominięte', 'pominiętych') + ' przez Ciebie poza frekwencją.' : ''].filter(Boolean).join(' ');
  return '<div class="card att ' + lv + '" id="att"><div class="hrow"><h2>Frekwencja</h2>' + hq('frekwencja', 'jak liczę frekwencję') + '<span class="atb">' + bwTxt(b) + '</span></div>' +
    '<div class="atn"><b>' + (a.pct === null ? '–' : a.pct + '%') + '</b><span>' + esc(sub) + (w4 ? '<br>' + esc(w4) : '') + '</span></div>' +
    (any ? '<ol class="atw" aria-label="Treningi tydzień po tygodniu">' + cols + '</ol>' +
      '<p class="legend atl"><i class="d"></i> zrobiony <i class="m">×</i> opuszczony <i class="w"></i> zaplanowany <i class="x">+</i> poza planem (własny, z Tobą)</p>' : '') +
    (notes ? '<p class="legend">' + esc(notes) + '</p>' : '') + '</div>';
}
/** nagłówek karty klienta z zakładkami; pełny po trKlient (CK), lekki z listy klientów (ustawienia bez wczytywania karty, też nieaktywny klient) */
function khHtml(id, tab){
  const c = PUL.clients.find(x => x.id === id), d = CK[id], k = KL && KL.find(x => x.id === id), today = PUL.today;
  let eb = '', pills = '', name = (d && d.cfg.name) || (k && k.name) || (c && c.name) || id;
  if (d) {
    eb = [bwTxt(TL.blockWeek(d, today)), d.cfg.simple ? 'Prosty' : 'PRO']
      .concat(!d.cfg.simple && d.cfg.scale === 'RIR' ? ['RIR'] : []).concat(d.cfg.masters ? ['masters'] : []).concat(d.cfg.active === false ? ['nieaktywny'] : []).join(' · ');
    // sygnały z Przeglądu + dyspozycja z ostatnich 3 dni, gdy nie „OK”
    const rd = (d.readiness || []).slice().sort((a, b) => String(a.data).localeCompare(String(b.data))).pop();
    const rdOn = rd && String(rd.data).slice(0, 10) >= TL.addDays(today, -2) && /uwaga|zmęcz/i.test(rd.werdykt || '');
    pills = ((c && c.signals) || []).map(s => '<span class="pill ' + (s.lv === 'bad' ? 'lv-bad' : 'lv-warn') + '">' + esc(s.t) + '</span>').join('') +
      (rdOn ? '<span class="pill ' + (/zmęcz/i.test(rd.werdykt) ? 'lv-bad' : 'lv-warn') + '">dyspozycja: ' + esc(String(rd.werdykt).toLowerCase()) + '</span>' : '') +
      (d.pkg ? '<a class="pill pkp ' + pkgLv(d.pkg) + '" href="#pakiet" data-pkgo>pakiet ' + pkgLeft(d.pkg) + '</a>' : '');
  } else {
    eb = k ? [k.mode === 'PROSTY' ? 'Prosty' : 'PRO', k.mode === 'PRO' && k.scale === 'RIR' ? 'RIR' : '', k.masters ? 'masters' : '', k.on ? '' : 'nieaktywny'].filter(Boolean).join(' · ') : 'Klient';
    pills = ((c && c.signals) || []).map(s => '<span class="pill ' + (s.lv === 'bad' ? 'lv-bad' : 'lv-warn') + '">' + esc(s.t) + '</span>').join('');
  }
  const on = !!c || !!(k && k.on), nv = PUL.videos.filter(v => v.id === id && !v.kom).length;
  // bez konkretnej jednostki: na treningu personalnym często robimy coś innego niż w planie (jednostkę z planu otwiera „▶ Prowadź” w zakładce Plan)
  const live = on ? '<a class="kgo" href="' + liveHref(id) + '"><span>' + ik('play') + ' Prowadź trening</span></a>' : '';
  const T = (on ? [['przeglad', 'Przegląd'], ['plan', 'Plan'], ['sesje', 'Sesje'], ['bloki', 'Bloki'], ['dyspozycja', 'Dyspozycja']] : []).concat([['ustawienia', 'Ustawienia']]);
  const tabs = '<nav class="tabs" aria-label="Karta klienta">' + T.map(t => '<a href="' + kHref(id, t[0]) + '" aria-current="' + (t[0] === tab ? 'page' : 'false') + '">' + t[1] + '</a>').join('') +
    (on ? '<a href="#filmy/' + encodeURIComponent(id) + '" data-kf aria-current="false">Filmy' + (nv ? ' · ' + nv : '') + '</a>' : '') + '</nav>';
  return '<div class="kh"><a class="kback" href="#klienci">‹ Klienci</a><div class="kht"><div class="eb">' + eb + '</div><h1>' + esc(name) + '</h1>' +
    (pills ? '<div class="kpl">' + pills + '</div>' : '') + '</div>' + (live ? '<div class="kha">' + live + '</div>' : '') + '</div>' + tabs;
}
async function renderKlient(id, tab){
  if (tab === 'ustawienia') return renderKlientUst(id);
  const c = PUL.clients.find(x => x.id === id) || { id, name: id, signals: [], load: [], week: '' };
  if (CID !== id || !CK[id]) {
    ldShow($('#main'), 'karta', head('Klient', c.name));
    try { CK[id] = await guard(api('trKlient', id)); } catch (e) { if (!e.auth) $('#main').innerHTML = errBox(e); return; }
    CID = id;
    if (!location.hash.startsWith('#k/' + encodeURIComponent(id))) return;
  }
  CUR = CK[id];
  const d = CUR, today = PUL.today, dates = sesDates(d);
  TL.setNames(d.names);
  const sets = TL.doneSets(d.logs || [], d.plan || [], dates);
  const rd = (d.readiness || []).slice().sort((a, b) => String(a.data).localeCompare(String(b.data))).pop();
  let body = '';
  if (tab === 'sesje') body = sesList(d, dates, 0);
  else if (tab === 'plan') body = planView(d, dates, today);
  else if (tab === 'bloki') body = blokList(d);
  else if (tab === 'dyspozycja') body = dyspList(d);
  else body = przeglad(d, c, sets, dates, today, rd);
  $('#main').innerHTML = khHtml(id, tab) + '<div class="pg">' + body + '</div>';
  pkgBind(id);
  if (tab === 'plan' && pgOn()) { KREDRAW = () => renderKlient(id, 'plan'); if (KW) { const j = KLIST.findIndex(u => kKey(u) === KW.k); if (KLIST[j]) kwOpen(j); else kwClose(); } }
}
/* ---------- pakiet treningów personalnych (apps-script/Pakiety.gs) ----------
 * Zakładka Pakiety = księga: zakup (+n), trening (−1, z sesji „Prowadź”), korekta (±1, trening poza aplikacją albo zwrot).
 * Zostało = suma od ostatniego zakupu (reszta poprzedniego pakietu przechodzi). trKlient → d.pkg, trPulpit → clients[].pkg.
 */
const PKG_LOW = 2, PKG_DAYS = 7;
const pkgLeft = k => k.left < 0 ? '0 z ' + k.n + ' (+' + -k.left + ' poza)' : k.left + ' z ' + k.n;
const pkgLv = k => k.left < 0 ? 'lv-bad' : k.left <= PKG_LOW || (k.to && k.to <= TL.addDays(PUL.today, PKG_DAYS)) ? 'lv-warn' : 'lv-ok';
const zl = v => pl(Math.round(v * 100) / 100) + ' zł';
let PKF = null;   // formularz: {id, mode: 'nowy' | 'korekta', …}, tylko w pamięci strony
function pkgForm(d){
  const f = PKF, k = d.pkg, today = PUL.today;
  if (f.mode === 'korekta') return '<div class="pkf"><div class="sec nob mt0">Trening poza aplikacją albo poprawka</div>' +
    frH('Co', '„Trening” zdejmuje 1 wejście z datą. „Oddaj” zwraca 1 wejście, np. za trening odwołany z winy trenera.', segH('pk-k', [['-1', 'Trening −1'], ['1', 'Oddaj +1']], f.k)) +
    '<div class="pk2"><label>Data<input class="inp" type="date" id="pk-date" value="' + esc(f.date || today) + '"></label><label>Notatka<input class="inp" id="pk-note" placeholder="np. trening w parku" value="' + esc(f.note || '') + '"></label></div>' +
    '<div class="row2"><button class="b p" type="button" id="pk-save">Zapisz</button><button class="b" type="button" id="pk-x">Anuluj</button></div></div>';
  const carry = k && k.left > 0 && !(k.to && k.to < today) ? k.left : 0;
  return '<div class="pkf"><div class="sec nob mt0">Nowy pakiet</div>' +
    frH('Liczba treningów', carry ? 'Niewykorzystane z obecnego (' + carry + ') przejdą do nowego: razem ' + (f.n + carry) + '.' : 'Każdy trening zakończony w „Prowadź” zdejmuje 1.', segH('pk-n', [['5', '5'], ['8', '8'], ['10', '10'], ['12', '12'], ['20', '20']], String(f.n))) +
    '<div class="pk2"><label>Kupiony<input class="inp" type="date" id="pk-from" value="' + esc(f.from || today) + '"></label>' +
    '<label>Ważny do <small>(opcjonalnie)</small><input class="inp" type="date" id="pk-to" value="' + esc(f.to || '') + '"></label>' +
    '<label>Cena <small>(opcjonalnie)</small><input class="inp" id="pk-price" inputmode="decimal" placeholder="zł" value="' + esc(f.price || '') + '"></label>' +
    '<label>Notatka<input class="inp" id="pk-note" placeholder="np. przelew 03.11" value="' + esc(f.note || '') + '"></label></div>' +
    '<div class="row2"><button class="b p" type="button" id="pk-save">Dodaj pakiet</button><button class="b" type="button" id="pk-x">Anuluj</button></div></div>';
}
function pkgCard(d){
  const k = d.pkg, id = d.cfg.id, f = PKF && PKF.id === id ? PKF : null;
  const btns = '<div class="row2 pkb"><button class="cp" type="button" data-pkf="nowy">+ Nowy pakiet</button>' + (k ? '<button class="cp" type="button" data-pkf="korekta">± Trening poza aplikacją</button>' : '') + '</div>';
  if (!k) return '<div class="card pkg" id="pakiet"><div class="hrow"><h2>Pakiet treningów</h2></div>' + (f ? pkgForm(d) : '<p class="muted">Klient nie ma pakietu. Gdy go dodasz, każdy trening zakończony w „Prowadź” zdejmie 1 wejście.</p>' + btns) + '</div>';
  const cells = Array.from({ length: Math.max(k.n, k.used) }, (_, i) => '<i class="' + (i < k.used ? (i >= k.n ? 'x' : 'u') : '') + '"></i>').join('');
  const meta = ['kupiony ' + dm(k.from), k.to ? (k.to < PUL.today ? 'wygasł ' : 'ważny do ') + dm(k.to) : 'bez terminu', k.price ? zl(k.price) + (k.n ? ' · ' + zl(k.price / k.n) + ' / trening' : '') : ''].filter(Boolean).join(' · ');
  const hist = (k.hist || []).slice(0, 6).map(h => '<li><span class="mono">' + esc(dm(h.date)) + '</span><span>' + esc(h.txt) + (h.over ? ' <b class="bad">poza pakietem</b>' : '') + '</span><b class="mono ' + (h.d > 0 ? 'plus' : '') + '">' + (h.d > 0 ? '+' : '−') + Math.abs(h.d) + '</b></li>').join('');
  return '<div class="card pkg ' + pkgLv(k) + '" id="pakiet"><div class="hrow"><h2>Pakiet treningów</h2><span class="pkv">Klient widzi licznik<button type="button" class="sw" role="switch" id="pk-show" aria-checked="' + !!k.show + '" aria-label="Klient widzi licznik pakietu w aplikacji"></button></span></div>' +
    '<div class="pkn"><b>' + Math.max(0, k.left) + '</b><span>z ' + k.n + ' zostało' + (k.left < 0 ? '<br><em class="bad">' + -k.left + ' ' + plN(-k.left, 'trening', 'treningi', 'treningów') + ' poza pakietem</em>' : '') + '</span></div>' +
    '<div class="pkc" aria-hidden="true">' + cells + '</div><p class="legend">' + esc(meta) + '</p>' +
    (f ? pkgForm(d) : btns) +
    (hist ? '<details class="pkh"' + (f ? '' : ' open') + '><summary>Historia</summary><ul>' + hist + '</ul></details>' : '') + '</div>';
}
function pkgBind(id){
  const re = () => renderKlient(id, 'przeglad');
  document.querySelectorAll('[data-pkf]').forEach(b => b.onclick = () => { PKF = { id, mode: b.dataset.pkf, n: 10, k: '-1' }; re(); });
  document.querySelectorAll('[data-pkgo]').forEach(a => a.onclick = e => { e.preventDefault(); const c = $('#pakiet'); if (c) c.scrollIntoView({ block: 'start', behavior: calmT() ? 'auto' : 'smooth' }); else location.hash = kHref(id); });
  const sh = $('#pk-show');   // licznik u klienta (zakładka Trener): kolumna „widoczny” w wierszu zakupu
  if (sh) sh.onclick = async () => { const on = sh.getAttribute('aria-checked') !== 'true'; sh.disabled = true;
    try { CK[id].pkg = await guard(api('trPakiet', id, { mode: 'widok', show: on })); PKA = null; re(); }
    catch (e) { sh.disabled = false; if (!e.auth) pkgErr(e); } };
  if (!PKF || PKF.id !== id) return;
  const keep = () => ['from', 'to', 'price', 'note', 'date'].forEach(f => { const el = $('#pk-' + f); if (el) PKF[f] = el.value; });
  document.querySelectorAll('[data-seg^="pk-"]').forEach(b => b.onclick = () => { keep(); PKF[b.dataset.seg.slice(3)] = b.dataset.val; if (b.dataset.seg === 'pk-n') PKF.n = +b.dataset.val; re(); });
  const x = $('#pk-x'); if (x) x.onclick = () => { PKF = null; re(); };
  const sv = $('#pk-save'); if (sv) sv.onclick = async () => { keep(); sv.disabled = true; sv.textContent = 'Zapisuję…';
    try { const r = await guard(api('trPakiet', id, Object.assign({}, PKF, { id: undefined }))); CK[id].pkg = r; PKF = null; PKA = null; re(); }
    catch (e) { sv.disabled = false; sv.textContent = 'Zapisz'; if (!e.auth) pkgErr(e); } };
}
const pkgErr = e => { const c = $('#pakiet'); if (c) c.insertAdjacentHTML('beforeend', '<p class="err" role="alert">' + esc(e.message) + '</p>'); };
function painOf(s){
  let top = ['', NaN];
  String(s.bol || '').split(';').forEach(x => { const q = x.split(':'), v = nf((q[1] || '').trim()); if (v > (isFinite(top[1]) ? top[1] : -1)) top = [(q[0] || '').trim(), v]; });
  if (!isFinite(top[1])) [['kolano', nf(s.bol_kolano)], ['bark', nf(s.bol_bark)], ['', nf(s.bol_max)]].forEach(q => { if (q[1] > (isFinite(top[1]) ? top[1] : -1)) top = q; });
  return top;
}
function sessRows(d, dates){
  const P = {}; (d.plan || []).forEach(r => { const k = uKey(r.week, r.day); P[k] = P[k] || r; });
  return (d.sessions || []).map(s => { const u = uKey(s.tydzien, s.jednostka); return { s, u, day: dates[u] || String(s.data || '').slice(0, 10), title: (P[u] || {}).title || '' }; })
    .sort((a, b) => b.day.localeCompare(a.day) || String(b.s.tydzien).localeCompare(String(a.s.tydzien)));
}
// seria robocza w Logu: odhaczona albo nagrana / wpisana bez ✓ (jak trLogged_ w Trener.gs); bez rozgrzewki i pominięć
const sv = v => v === undefined || v === null ? '' : String(v).trim();
const ticked = l => sv(l.wykonane).toUpperCase() === 'TAK';
const logged = l => { const se = sv(l.seria); return !!se && se !== '0' && !/^R/i.test(se) && !/SKIP/.test(sv(l.typ)) && (ticked(l) || sv(l.kg) !== '' || sv(l.powt) !== '' || sv(l.film_link) !== ''); };
const uKey = (w, j) => Number(w) + '|' + sv(j);
function setsOf(d, u){
  const P = {}; (d.plan || []).forEach(r => { P[uKey(r.week, r.day) + '|' + r.order] = r; });
  const by = {};
  (d.logs || []).filter(l => uKey(l.tydzien, l.jednostka) === u && logged(l)).forEach(l => {
    const k = l.nr_cw, r = P[u + '|' + k] || {}; const e = by[k] = by[k] || { order: +k, name: String(l.cwiczenie || r.name || ''), prio: r.prio || '', sets: [], note: String(l.uwagi || ''), swap: null, tempo: r.tempo || '', reps: r.reps || '', mode: r.mode || '', section: String(r.section || '').toUpperCase(), tmiss: false };
    e.sets.push(l); if (sv(l.tempo) === '-' && !/^R/i.test(sv(l.seria))) e.tmiss = true; const z = sv(l.zamiana) ? TL.parseSwap(l.zamiana) : null;
    if (z && z.why === TL.EASY_WHY) { const n = +sv(l.seria); if (n > 0 && (!e.easy || n < e.easy.from)) e.easy = { to: z.to, from: n }; }   // łatwiejsza wersja od serii n (nazwa ćwiczenia z planu zostaje)
    else if (!e.swap && z) { e.swap = z; e.name = z.to; } });
  const pos = k => { const r = P[u + '|' + k]; return r && r.pos ? r.pos : +k; };   // kolejność wyświetlania (Plan „kolejnosc”), bez niej nr
  return Object.keys(by).sort((a, b) => pos(a) - pos(b) || a - b).map(k => by[k]);
}
const setTxt = l => { const t = (nf(l.kg) > 0 ? pl(l.kg) + '×' : '') + esc(TL.sidesShow(l.strony) || TL.setReps(l)) + (l.ocena ? ' ' + esc(l.ocena) : nf(l.rpe) >= 0 ? ' @' + pl(l.rpe) : '') + (/FAIL/.test(l.typ || '') ? ' ✕' : '');
  return ticked(l) ? t + (l.film_link ? ' ' + ik('play') : '') : '<span class="nd" title="Seria nie odhaczona w aplikacji">' + (t || 's. ' + esc(sv(l.seria))) + (l.film_link ? ' ' + ik('play') : '') + '</span>'; };
/** serie w skrócie: ten sam ciężar i powtórzenia co poprzednia = sama ocena („84×5 @7,5 · @8 · @8,5”) */
const setsShort = ss => ss.map((l, i) => { const p = ss[i - 1];
  if (!p || sv(p.kg) !== sv(l.kg) || TL.setReps(p) !== TL.setReps(l) || !(l.ocena || nf(l.rpe) >= 0)) return setTxt(l);
  const t = (l.ocena ? esc(l.ocena) : '@' + pl(l.rpe)) + (/FAIL/.test(l.typ || '') ? ' ✕' : '') + (l.film_link ? ' ' + ik('play') : '');
  return ticked(l) ? t : '<span class="nd" title="Seria nie odhaczona w aplikacji">' + t + '</span>'; }).join(' · ');
/** tempo z planu w Sesjach: „⏱ 3-1-X-0”, „· nie wyszło”, gdy klient zaznaczył (Log tempo = „-”) */
const tmpTxt = e => e.tempo || e.tmiss ? '<br><span class="tmpt' + (e.tmiss ? ' no' : '') + '">' + ik('timer') + ' ' + esc(e.tempo ? TL.tempoTxt(e.tempo) : 'tempo') + (e.tmiss ? ' · nie wyszło' : '') + '</span>' : '';
/** czas pod napięciem serii z planu: „ · 40 s pod napięciem” (X = 1 s, szacunek) */
const tutPl = r => { const s = TL.tempoTut(r.tempo, r.reps); return s ? ' · ' + TL.tutTxt(s) + ' pod napięciem' : ''; };
/** zamiana ćwiczenia przez klienta (Log „zamiana” = „oryginał → zamiennik | powód”) */
const swapTxt = sw => sw ? '<span class="swp">' + ik('swap') + ' zamiast ' + esc(sw.from) + (sw.why ? ' · ' + esc(sw.why) : '') + '</span>' : '';
/** łatwiejsza wersja w trakcie (Log „A → B | łatwiej” od serii n): „⇣ łatwiej od s.3: Pompki na kolanach” */
const easyTxt = e => e.easy ? '<span class="swp">' + ik('easier') + ' łatwiej od s.' + e.easy.from + ': ' + esc(e.easy.to) + '</span>' : '';
const ndNote = ex => ex.some(e => e.sets.some(l => !ticked(l))) ? '<p class="hint" style="margin:6px 0 0"><span class="nd">szare</span> = klient nagrał albo wpisał serię, ale jej nie odhaczył w aplikacji.</p>' : '';
function przeglad(d, c, sets, dates, today, rd){
  const ss = sessRows(d, dates), wk = ss.filter(x => x.day >= TL.addDays(today, -6) && x.day <= today);
  let pain = ['', NaN, '']; wk.forEach(x => { const p = painOf(x.s); if (p[1] > (isFinite(pain[1]) ? pain[1] : -1)) pain = [p[0], p[1], x.s.jednostka]; });
  const sm = (d.summary || []).slice().sort((a, b) => String(a.week).localeCompare(String(b.week))).pop();
  const ton = TL.weeklyTonnage(sets, today, 12), tw = ton[11].ton, prev = ton.slice(7, 11).filter(x => x.ton > 0), avg = prev.length ? prev.reduce((a, x) => a + x.ton, 0) / prev.length : 0;
  const smSt = String(sm && sm.status || '').replace(/^[^\wąćęłńóśźż–]+/i, '');
  const st = (lv, v, t, title, extra) => '<div class="st ' + lv + (extra || '') + '"' + (title ? ' title="' + esc(title) + '"' : '') + '><b>' + v + '</b><span>' + t + '</span></div>';
  const stats = '<div class="stats" aria-label="Ten tydzień w liczbach">' +
    st('', esc(c.week || '–'), 'ten tydzień') +
    st(pain[1] > 3 ? 'lv-bad' : pain[1] > 0 ? 'lv-warn' : '', isFinite(pain[1]) ? pl(pain[1]) + '/10' : '–', isFinite(pain[1]) && pain[1] > 0 ? 'ból, ' + esc(pain[0] || pain[2]) : 'ból 7 dni', isFinite(pain[1]) && pain[1] > 0 ? 'Ból max 7 dni: ' + (pain[0] || 'bez miejsca') + ' · ' + pain[2] : '') +
    st(/dużo/.test(smSt) ? 'lv-bad' : /uwaga|lekko/.test(smSt) ? 'lv-warn' : '', sm && nf(sm.srpe) >= 0 ? Math.round(nf(sm.srpe)) : '–', 'sRPE' + (smSt ? ', ' + esc(smSt.toLowerCase()) : ''), sm ? (nf(sm.acwr) > 0 ? 'ACWR ' + fmt1(nf(sm.acwr)) + ' · ' : '') + 'tydzień od ' + dm(String(sm.week)) : '') +
    st('', tw ? fmt1(tw / 1000) + ' t' : '–', 'tonaż' + (avg && tw ? ' ' + (tw >= avg ? '+' : '−') + Math.abs(Math.round((tw / avg - 1) * 100)) + '%' : ''), avg ? 'względem średniej 4 poprzednich tygodni' : '') +
    st(rd && /zmęcz/i.test(rd.werdykt) ? 'lv-bad' : rd && /uwaga/i.test(rd.werdykt) ? 'lv-warn' : '', rd ? esc(rd.werdykt || '–') : '–', 'dyspozycja' + (rd ? ' ' + esc(dm(String(rd.data).slice(0, 10))) : ''), '', ' st5') + '</div>';
  const sesH = '<div class="card ksl"><div class="hrow"><h2>Ostatnie sesje</h2><a href="#k/' + encodeURIComponent(d.cfg.id) + '/sesje">Wszystkie ' + ss.length + ' ›</a></div>' + (ss.length ? ss.slice(0, 5).map(x => {
    const p = painOf(x.s), main = setsOf(d, x.u).filter(e => e.prio === 'A').slice(0, 3);
    const meta = [x.s.czas_min ? esc(x.s.czas_min) + ' min' : '', nf(x.s.rpe_sesji) >= 0 ? 'RPE ' + pl(x.s.rpe_sesji) : '',
      isFinite(p[1]) && p[1] > 0 ? '<span class="' + (p[1] > 3 ? 'bad' : 'warn') + '">ból ' + pl(p[1]) + (p[0] ? ' ' + esc(p[0]) : '') + '</span>' : 'bez bólu'].filter(Boolean).join(' · ');
    return '<a class="sr" href="#k/' + encodeURIComponent(d.cfg.id) + '/sesje"><b>' + esc(dowDm(x.day)) + ' · ' + esc(x.s.jednostka) + (x.title ? ' ' + esc(x.title) : '') + '</b><small>' + meta + '</small>' +
      main.map(e => '<span class="sx"><i>' + esc(e.name) + '</i> ' + setsShort(e.sets) + (e.swap ? ' ' + swapTxt(e.swap) : '') + (e.easy ? ' ' + easyTxt(e) : '') + '</span>').join('') +
      (x.s.uwagi ? '<q>' + esc(x.s.uwagi) + '</q>' : '') + '</a>'; }).join('') : '<p class="muted">Brak zapisanych sesji.</p>') + '</div>';
  const recs = TL.records(sets).slice(0, 4);
  const sila = '<div class="card"><h2>Siła · ' + (recs.some(r => !r.oly) ? 'szacowane maksimum' : 'najlepsze kg') + '</h2>' + (recs.length ? recs.map(r => {
    const ser = TL.strengthSeries(sets, r.name).slice(-12), f = ser[0], l = ser[ser.length - 1], dv = l.v - f.v;
    return '<div class="sg"><div><b>' + esc(r.name) + '</b><small>' + (ser.length > 1 ? 'od ' + esc(dm(f.date)) + ': ' + (dv >= 0 ? '+' : '−') + esc(fmt1(Math.abs(dv))) + ' kg' : 'jeden wynik') + (r.oly ? ' · najlepsze kg' : '') + '</small></div>' +
      spark(ser.map(p => p.v), 110, 32) + '<span class="mono">' + esc(fmt1(l.v)) + ' kg</span></div>'; }).join('') : '<p class="muted">Brak wyników ćwiczeń głównych (prio A).</p>') + '</div>';
  const tonC = '<div class="card"><h2>Tonaż tygodniowy</h2>' + bars(ton.map(x => ({ week: x.week, v: x.ton })), 'Tonaż w 12 tygodniach') + '</div>';
  return stats + '<div class="kov"><div class="stack">' + attCard(d, today) + pkgCard(d) + sesH + '</div><div class="stack">' + sila + tonC + cialoCard(d, today) + '</div></div>';
}
/** Ciało (punkt 15 przeglądu v80): masa z wykresem i obwody ze zmianą w 12 tygodniach; tylko klient z Klienci W „cialo” = TAK */
function cialoCard(d, today){
  if (!d.cfg || !d.cfg.body) return '';
  const list = TL.cialoList(d.cialo), ms = list.filter(o => o.masa !== null).map(o => ({ date: o.date, v: o.masa })).slice(-16);
  if (!list.length) return '<div class="card" id="k-cialo"><h2>Ciało</h2><p class="muted">Klient nie zapisał jeszcze pomiaru (aplikacja → Postęp → Ciało).</p></div>';
  const sg = x => (x > 0 ? '+' : x < 0 ? '−' : '±') + pl(Math.abs(x));
  const pills = TL.CIALO.map(([k, n, u]) => [n, u, TL.cialoDelta(list, k, today)]).filter(x => x[2])
    .map(([n, u, x]) => '<span class="pill">' + esc(n) + ' ' + pl(x.now) + ' ' + u + (x.since !== x.date ? ' · ' + sg(x.d) + ' od ' + esc(dm(x.since)) : '') + '</span>').join('');
  return '<div class="card" id="k-cialo"><h2>Ciało · ostatni pomiar ' + esc(dowDm(list[list.length - 1].date)) + '</h2>' + (ms.length > 1 ? line(ms, 'Masa ciała') : '') + '<div class="mt8">' + pills + '</div></div>';
}
function sesList(d, dates){
  const ss = sessRows(d, dates);
  if (!ss.length) return '<div class="card es"><b>Brak sesji</b>Klient nie zakończył jeszcze żadnej jednostki.</div>';
  return '<div class="card"><h2>Sesje (' + ss.length + ')</h2>' + ss.map((x, i) => {
    const p = painOf(x.s), ex = setsOf(d, x.u);
    return '<div class="sesw"><details class="ses"' + (i === 0 || TN[x.u] || DR['kd|' + CID + '|' + x.u] ? ' open' : '') + '><summary>' + sesHead(x) +
      '<span class="muted">' + [x.s.czas_min ? x.s.czas_min + ' min' : '', nf(x.s.rpe_sesji) >= 0 ? 'RPE ' + pl(x.s.rpe_sesji) : '', nf(x.s.samopoczucie) > 0 ? 'samopoczucie ' + x.s.samopoczucie + '/5' : '', isFinite(p[1]) && p[1] > 0 ? 'ból ' + pl(p[1]) + (p[0] ? ' ' + p[0] : '') : '', sv(x.s.odpowiedz_klienta) ? { ik: 'reply', t: 'odpowiedź klienta' } : ''].filter(Boolean).map(escI).join(' · ') + '</span></summary>' +
      snBox(x) +
      '<div class="tw"><table><tbody>' + ex.map(e => '<tr><td><b>' + esc(e.name) + '</b> <span class="muted">' + esc(e.prio + (e.mode ? ' · ' + e.mode : '')) + '</span>' + (e.swap ? '<br>' + swapTxt(e.swap) : '') + (e.easy ? '<br>' + easyTxt(e) : '') + tmpTxt(e) + '</td><td class="sets">' + e.sets.map(setTxt).join(', ') + '</td><td>' + esc(e.note) + '</td></tr>').join('') + '</tbody></table></div>' + ndNote(ex) +
      (x.s.uwagi ? '<p class="note"><span class="eb">Uwagi klienta</span><br>' + esc(x.s.uwagi) + '</p>' : '') +
      komBox(x.s, ex.length) + '</details>' + sesRen(x) + '</div>';
  }).join('') + '</div>';
}
/* ---------- nazwa sesji (trTytul → Plan.tytul całej jednostki; klient widzi ją w aplikacji); szkic tylko w pamięci strony ---------- */
const calmT = () => matchMedia('(prefers-reduced-motion: reduce)').matches;   // płynne przewijanie tylko bez „ogranicz ruch”
const TN = {};                  // tydzień|jednostka → {text, busy, err} (otwarte pole nazwy)
const TITLE_MAX = 40;
const ownTitle = t => String(t || '').replace(/^Własny( · )?/, '');
const sesHead = x => '<span class="sh"><b>' + esc(dowDm(x.day)) + ' · tydz. ' + esc(x.s.tydzien) + ' · ' + esc(x.s.jednostka) + (x.title ? ' · ' + esc(x.title) : '') + '</b></span>';
// ✎ obok <details>, nie w <summary>: przycisk w przycisku czytnik ekranu czyta jako jeden przycisk (axe nested-interactive)
const sesRen = x => '<button type="button" class="sren" data-sren="' + esc(x.u) + '" aria-label="Zmień nazwę sesji" title="Zmień nazwę sesji">' + ik('edit') + '</button>';
function snBox(x){
  const st = TN[x.u]; if (!st) return '';
  const r0 = (CUR.plan || []).find(r => uKey(r.week, r.day) === x.u) || {};
  return '<div class="snm" data-u="' + esc(x.u) + '"><label class="eb" for="sn-in">Nazwa sesji</label>' +
    '<div class="snr"><input id="sn-in" maxlength="' + TITLE_MAX + '" value="' + esc(st.text) + '" placeholder="' + esc(x.s.jednostka) + '"' + (st.busy ? ' disabled' : '') + '>' +
    '<button type="button" class="b p" data-sn="save"' + (st.busy ? ' disabled' : '') + '>' + (st.busy ? 'Zapisuję…' : 'Zapisz') + '</button><button type="button" class="b" data-sn="cancel"' + (st.busy ? ' disabled' : '') + '>Anuluj</button></div>' +
    '<p class="muted">Klient zobaczy nową nazwę w aplikacji (Trening, Plan, komentarze). ' + (r0.own ? 'To własny trening klienta: przed nazwą zostaje „Własny”. ' : '') + 'Tydzień i ' + esc(x.s.jednostka) + ' zostają.</p>' +
    (st.err ? '<p class="err" role="alert">' + esc(st.err) + '</p>' : '') + '</div>';
}
function snRedraw(u, focus){
  const d = CUR; if (!d) return;
  const b = document.querySelector('[data-sren="' + CSS.escape(u) + '"]'), el = b && b.closest('.sesw').querySelector('details.ses'); if (!el) return;
  const x = sessRows(d, sesDates(d)).find(y => y.u === u); if (!x) return;
  el.querySelector('summary > .sh').outerHTML = sesHead(x);
  const old = el.querySelector('.snm'), html = snBox(x);
  if (old) { if (html) old.outerHTML = html; else old.remove(); } else if (html) el.querySelector('summary').insertAdjacentHTML('afterend', html);
  if (focus) { const i = el.querySelector('#sn-in'); if (i) { i.focus(); i.select(); } }
}
async function snSave(u){
  const st = TN[u]; if (!st || st.busy) return;
  const [w, day] = [u.split('|')[0], u.split('|').slice(1).join('|')], cid = CID, text = String(st.text).replace(/\s+/g, ' ').trim();
  st.busy = true; st.err = ''; snRedraw(u);
  try {
    const r = await guard(api('trTytul', cid, { week: Number(w), day, title: text }));
    (CUR.plan || []).forEach(p => { if (uKey(p.week, p.day) === u) p.title = r.title; });
    delete TN[u];
    if (CID === cid) { snRedraw(u); const b = document.querySelector('[data-sren="' + CSS.escape(u) + '"]'); if (b) b.focus(); }
  } catch (err) { st.busy = false; if (!err.auth) st.err = err.message; if (CID === cid) snRedraw(u); }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sren]');
  if (b && CUR) {
    e.preventDefault(); e.stopPropagation();
    const u = b.dataset.sren, r0 = (CUR.plan || []).find(r => uKey(r.week, r.day) === u) || {};
    if (!TN[u]) TN[u] = { text: r0.own ? ownTitle(r0.title) : String(r0.title || '') };
    b.closest('.sesw').querySelector('details').open = true; snRedraw(u, true); return;
  }
  const s = e.target.closest('.snm [data-sn]'); if (!s) return;
  const u = s.closest('.snm').dataset.u;
  if (s.dataset.sn === 'cancel') { delete TN[u]; snRedraw(u); return; }
  snSave(u);
});
document.addEventListener('input', e => { const i = e.target.closest('.snm input'); if (i && TN[i.closest('.snm').dataset.u]) TN[i.closest('.snm').dataset.u].text = i.value; });
document.addEventListener('keydown', e => {
  const i = e.target.closest && e.target.closest('.snm input'); if (!i) return;
  const u = i.closest('.snm').dataset.u;
  if (e.key === 'Enter') { e.preventDefault(); snSave(u); }
  if (e.key === 'Escape') { e.preventDefault(); delete TN[u]; snRedraw(u); const b = document.querySelector('[data-sren="' + CSS.escape(u) + '"]'); if (b) b.focus(); }
});
/* ---------- komentarz do sesji: zapis (trKomentarz) i szkic AI (trSzkic); stan pola tylko w pamięci strony ---------- */
const KD = {};                  // klient|tydzień|jednostka → {text, edit, ai, busy, ok, err, cost, n, limit}
const SPARK = ik('ai');
const kdKey = s => CID + '|' + s.tydzien + '|' + s.jednostka;
function komBox(s, nSets){
  if (nSets === undefined) nSets = setsOf(CUR, uKey(s.tydzien, s.jednostka)).length;
  drSame(KD, kdKey(s), x => x.text, s.komentarz_trenera);
  const u = s.tydzien + '|' + s.jednostka, st = KD[kdKey(s)] || {}, saved = String(s.komentarz_trenera || '');
  const box = inner => '<div class="kedit" data-u="' + esc(u) + '"><div class="eb mb6">Twój komentarz do sesji</div>' + inner + (st.err ? '<p class="err" role="alert">' + esc(st.err) + (/Ustawienia/.test(st.err) ? ' <a href="#ustawienia">Otwórz Ustawienia</a>' : '') + '</p>' : '') + '</div>';
  const nm = (PUL && (PUL.clients.find(c => c.id === CID) || {}).name) || (CUR && CUR.cfg && CUR.cfg.name) || '', rp = repBox(s.odpowiedz_klienta, s.odpowiedz_at, nm);
  if (saved && !st.edit) return box('<p class="kom m0">' + esc(saved) + '</p>' + rp + '<div class="row">' +
    (st.ok ? '<span class="saved">✓ Zapisano · klient zobaczy komentarz w aplikacji, w zakładce Trener</span>' : '') + '<span class="sp"></span><button class="b" type="button" data-k="edit">Edytuj</button></div>');
  const text = st.text !== undefined ? st.text : saved, dis = st.busy ? ' disabled' : '';
  const flag = st.ai ? '<div class="aiflag">' + SPARK + '<div><b>Szkic AI. Przeczytaj i popraw przed zapisem.</b>Klient nie zobaczy niczego, dopóki nie klikniesz „Zapisz”.</div></div>' : '';
  const chips = st.ai ? '<div class="row"><span class="hint">Popraw szkic:</span><div class="chips">' +
    [['krocej', 'Krócej'], ['cieplej', 'Cieplej'], ['technicznie', 'Bardziej technicznie'], ['inny', 'Inny szkic']].map(c => '<button class="chip" type="button" data-k="ai" data-t="' + c[0] + '"' + dis + '>' + c[1] + '</button>').join('') + '</div></div>' : '';
  const hint = st.busy ? 'AI pisze szkic, to trwa kilka–kilkanaście sekund…' : st.ai && st.cost !== undefined ? 'koszt szkicu ' + pl(st.cost.toFixed(3)) + ' $ · dziś ' + st.n + ' z ' + st.limit : !nSets ? 'Brak zapisanych serii, więc bez szkicu AI. Klient zobaczy komentarz w zakładce Trener.' : 'Klient zobaczy komentarz w aplikacji, w zakładce Trener.';
  return box(rp + drBan('kd|' + kdKey(s), st, 'niezapisany komentarz') + flag + '<textarea aria-label="Komentarz do sesji ' + esc(u.replace('|', ' ')) + '" placeholder="Napisz klientowi, jak poszło…" data-k="txt"' + dis + '>' + esc(text) + '</textarea>' + drMark('kd|' + kdKey(s)) + chips +
    '<div class="row">' + (st.ai || !nSets ? '' : '<button class="b ai" type="button" data-k="ai"' + dis + '>' + SPARK + (st.busy ? 'Piszę szkic…' : 'Szkic AI') + '</button>') +
    '<span class="hint">' + hint + '</span><span class="sp"></span>' + (saved ? '<button class="b" type="button" data-k="cancel"' + dis + '>Anuluj</button>' : '') +
    '<button class="b p" type="button" data-k="save"' + dis + '>Zapisz</button></div>' +
    '<details class="ctx"><summary>Co dostaje AI (bez imienia klienta)</summary><ul><li>ta jednostka: plan i wykonane serie, RPE, czas, samopoczucie, ból, uwagi i komentarze klienta</li>' +
    '<li>3 poprzednie takie same jednostki do porównania</li><li>dyspozycja z dnia treningu i następna jednostka z planu</li><li>Twoje ostatnie komentarze do tej osoby, żeby pisało Twoim stylem</li></ul></details>');
}
function komDraw(s){
  const el = document.querySelector('.kedit[data-u="' + CSS.escape(s.tydzien + '|' + s.jednostka) + '"]'); if (!el) return;
  const focus = document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA';
  el.outerHTML = komBox(s);
  if (focus) { const t = document.querySelector('.kedit[data-u="' + CSS.escape(s.tydzien + '|' + s.jednostka) + '"] textarea'); if (t) t.focus(); }
}
const sesOf = el => { const u = el.closest('.kedit').dataset.u.split('|'); return (CUR.sessions || []).find(s => String(s.tydzien) === u[0] && String(s.jednostka) === u[1]); };
document.addEventListener('input', e => { const t = e.target.closest('.kedit:not(.bedit):not(.nbk) textarea'); if (!t || !CUR) return; const s = sesOf(t); (KD[kdKey(s)] = KD[kdKey(s)] || {}).text = t.value; });
document.addEventListener('click', async e => {
  const b = e.target.closest('.kedit:not(.bedit):not(.nbk) [data-k]'); if (!b || b.tagName === 'TEXTAREA' || !CUR) return;
  const s = sesOf(b), k = kdKey(s), st = KD[k] = KD[k] || {}, saved = String(s.komentarz_trenera || ''), cid = CID;
  const cur = () => st.text !== undefined ? st.text : saved;
  st.err = '';
  if (b.dataset.k === 'edit') { Object.assign(st, { edit: true, ok: false, text: saved, ai: false }); komDraw(s); return; }
  if (b.dataset.k === 'cancel') { KD[k] = {}; komDraw(s); return; }
  if (b.dataset.k === 'save') {
    st.busy = true; komDraw(s);
    try { const r = await guard(api('trKomentarz', cid, s.tydzien, s.jednostka, cur())); s.komentarz_trenera = r.text; KD[k] = r.text ? { ok: true } : {}; }
    catch (err) { st.busy = false; if (!err.auth) st.err = err.message; }
    if (CID === cid) komDraw(s);
    return;
  }
  if (b.dataset.k === 'ai') {
    const tweak = b.dataset.t || '';
    st.busy = true; komDraw(s);
    try { const r = await guard(api('trSzkic', cid, s.tydzien, s.jednostka, { tweak, draft: tweak ? cur() : '' }));
      Object.assign(st, { text: r.text, ai: true, edit: true, cost: r.cost, n: r.n, limit: r.limit }); }
    catch (err) { if (!err.auth) st.err = err.message; }
    finally { st.busy = false; }
    if (CID === cid) komDraw(s);
  }
});
/* „Twoje wnioski” (30.11.2026): Log.notatka_trenera klienta (wnioski z filmów i „🔒 tylko ja” z „Prowadź”) pogrupowane po
 * ćwiczeniu, najnowsze na górze; ten sam podział co wnioski_ w Trener.gs. Zakres: od początku ostatniego bloku albo wszystko (WNA). */
let WNA = false;
function wnGroups(logs, od){
  const by = {};
  (logs || []).forEach(l => { const t = sv(l.notatka_trenera).trim(); if (!t) return;
    const ex = TL.exName(sv(l.cwiczenie).trim()), dd = sv(l.data).slice(0, 10) || sv(l.zapisano).slice(0, 10); if (od && dd && dd < od) return;
    const g = by[ex.toLowerCase()] = by[ex.toLowerCase()] || { ex, last: '', items: [] };
    g.items.push({ dd, w: l.tydzien, day: sv(l.jednostka), set: sv(l.seria), kg: sv(l.kg), reps: TL.setReps(l), film: sv(l.film_link), t }); if (dd > g.last) g.last = dd; });
  return Object.values(by).map(g => (g.items.sort((a, b) => b.dd.localeCompare(a.dd) || a.set.localeCompare(b.set)), g)).sort((a, b) => b.last.localeCompare(a.last) || a.ex.localeCompare(b.ex));
}
function wnCard(d, b){
  const od = !WNA && b ? sv(b.od).slice(0, 10) : '', gs = wnGroups(d.logs, od), all = wnGroups(d.logs, '').reduce((n, g) => n + g.items.length, 0);
  const n = gs.reduce((s, g) => s + g.items.length, 0);
  return '<div class="card wn" id="wn"><h2>' + ik('lock') + ' Twoje wnioski</h2>' +
    (b ? '<div class="chips" role="group" aria-label="Zakres" style="margin:0 0 6px"><button class="chip" type="button" data-wna="0" aria-pressed="' + !WNA + '">Blok ' + esc(b.blok) + ' od ' + esc(dm(b.od)) + ' · ' + (WNA ? wnGroups(d.logs, sv(b.od).slice(0, 10)).reduce((s, g) => s + g.items.length, 0) : n) + '</button><button class="chip" type="button" data-wna="1" aria-pressed="' + WNA + '">Wszystkie · ' + all + '</button></div>' : '') +
    (gs.length ? gs.map(g => '<div class="wng"><b>' + esc(g.ex) + '<small>' + g.items.length + ' · ostatnio ' + esc(dm(g.last)) + '</small></b><ul>' +
      g.items.slice(0, 6).map(i => '<li><span class="d">' + esc(dm(i.dd)) + ' · s.' + esc(i.set) + (i.kg ? ' · ' + esc(i.kg) + (i.reps ? '×' + esc(i.reps) : '') : '') + '</span><p>' + esc(i.t) + '</p>' +
        (i.film ? '<a href="' + esc(i.film) + '" target="_blank" rel="noopener">' + ik('play') + ' film</a>' : '') + '</li>').join('') +
      (g.items.length > 6 ? '<li class="muted">… i ' + (g.items.length - 6) + ' starszych</li>' : '') + '</ul></div>').join('')
      : '<p class="muted" style="margin:4px 0">' + (all ? 'W tym bloku nie ma wniosków. Starsze są pod „Wszystkie”.' : 'Jeszcze nic. Wnioski wpisujesz przy filmie (Filmy → „Twoje wnioski”) albo w „Prowadź” jako notatkę „tylko ja”.') + '</p>') +
    '<p class="legend">Klient ich nie widzi. Bierze je pod uwagę „Szkic AI” następnego bloku, a w Claude pokazuje je narzędzie „wnioski”.</p></div>';
}
document.addEventListener('click', e => { const b = e.target.closest('[data-wna]'); if (!b || !CUR) return; WNA = b.dataset.wna === '1'; const el = $('#wn'); if (el) el.outerHTML = wnCard(CUR, blokLast(CUR)); });
function blokList(d){
  const bl = (d.blocks || []).filter(b => String(b.blok) !== '(bez bloku)').sort((a, b) => String(b.od).localeCompare(String(a.od)));
  if (!bl.length) return wnCard(d, null) + '<div class="card es"><b>Brak bloków</b>Zakładka Bloki w arkuszu nie ma jeszcze wierszy tego klienta (liczy je „Przelicz teraz”).</div>';
  const f = (k, v) => v === '' || v === null || v === undefined ? '' : '<div><span class="eb">' + k + '</span><br>' + esc(v) + '</div>';
  return wnCard(d, bl[0]) + nbCard(d, bl[0]) + bl.map(b => '<div class="card"><h2>Blok ' + esc(b.blok) + ' · ' + esc(dm(b.od)) + '–' + esc(dm(b.do)) + '</h2><div class="g3 t2">' +
    f('Tygodnie / jednostki', [b.tygodnie, b.jednostki].filter(x => x !== '').join(' / ')) + f('Wykonanie', b['wykonanie_%'] !== '' ? b['wykonanie_%'] + '%' : '') + f('Tonaż', nf(b.tonaz_kg) > 0 ? fmt1(nf(b.tonaz_kg) / 1000) + ' t' : '') +
    f('Zmiana e1RM', b.e1RM_zm) + f('Najlepsze boje', b.najlepsze_boje) + f('sRPE śr. / samopoczucie', [b.sRPE_sr, b.samopocz_sr].filter(x => x !== '').join(' / ')) +
    f('Dyspozycja', b.dyspozycja) + f('Ból max', b.bol_max) + f('Statusy', b.statusy) + '</div>' +
    blokBox(b) + '</div>').join('');
}
/* ---------- karta klienta → Bloki: szkic następnego bloku z AI (trBlokPlan) i wczytanie do planu (trBlokWczytaj) ----------
 * AI dostaje ostatni blok (plan i wykonanie tydzień po tygodniu, światła, nieudane, pominięte, ból, wnioski trenera) i zwraca
 * wiersze planu; serwer dokłada klienta, blok, tygodnie (ciągła numeracja), daty, sprawdza je validatePlan_ jak plik z Dysku.
 * Szkic (NB) tylko w pamięci strony; do arkusza trafia dopiero po „Wczytaj do planu” (plik w _plany/ i import od razu). */
const NB = {};                                   // klient → {weeks, start, hint, fix, busy, err, draft, sure, done}
const NB_FIX = [['lzej', 'Lżej'], ['ciezej', 'Ciężej'], ['mniej', 'Mniej serii'], ['inny', 'Inny szkic']];
function nbDefaults(d, b){
  const rows = (d.plan || []).filter(r => !r.own && String(r.block || '') === String(b.blok));
  const weeks = [...new Set(rows.map(r => r.week))], last = rows.map(r => r.date).filter(Boolean).sort().pop() || PUL.today;
  const from = last > PUL.today ? last : PUL.today, dow = (new Date(from + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return { weeks: Math.min(8, Math.max(1, weeks.length || 4)), start: TL.addDays(from, 7 - dow) };
}
function nbCell(r, w){
  const lb = '<i class="lb">Tydz. ' + esc(w) + '</i>';
  if (!r) return '<td class="nbe">' + lb + '–</td>';
  const kg = r.kg === '' || r.kg === undefined ? '' : typeof r.kg === 'number' ? pl(r.kg) + ' kg' : esc(r.kg);
  const pct = r.procent ? ' · ' + pl(Math.round(r.procent * 1000) / 10) + '%' : '';
  return '<td>' + lb + '<b>' + esc(r.serie) + '×' + esc(TL.repsTxt(r.powt)) + '</b>' + (kg || pct ? '<br>' + kg + pct : '') + (r.rpe_max ? '<br><span class="muted">RPE ' + pl(r.rpe_max) + '</span>' : '') + '</td>';
}
const LIGHT = { L: '🟢', S: '🟡', W: '🔴', X: '✖' };
function nbPrev(p){
  if (!p) return '<td class="nbp muted"><i class="lb">Ostatnio</i>nowe</td>';
  return '<td class="nbp"><i class="lb">Ostatnio</i>' + esc(p.sets) + '×' + esc(TL.repsTxt(p.reps)) + (p.kg !== '' && p.kg !== undefined ? ' · ' + (typeof p.kg === 'number' ? pl(p.kg) + ' kg' : esc(p.kg)) : '') +
    (p.lights ? '<br><span class="lt" aria-label="wysiłek serii">' + p.lights.split('').map(c => LIGHT[c] || '·').join('') + '</span>' : '') + '</td>';
}
function nbDiff(r, p){
  if (!p) return '<span class="dif new">nowe</span>';
  const a = typeof r.kg === 'number' ? r.kg : NaN, b = typeof p.kg === 'number' ? p.kg : NaN;
  if (isFinite(a) && isFinite(b) && a !== b) return '<span class="dif ' + (a > b ? 'up' : 'dn') + '">' + (a > b ? '+' : '−') + pl(Math.abs(Math.round((a - b) * 10) / 10)) + ' kg</span>';
  if (Number(r.serie) !== Number(p.sets)) return '<span class="dif">' + esc(p.sets) + '→' + esc(r.serie) + ' serii</span>';
  return '<span class="dif same">bez zmian</span>';
}
function nbDraft(st, b){
  const dr = st.draft, dis = st.busy ? ' disabled' : '';
  const units = {};
  dr.rows.forEach(r => { const u = units[r.jednostka] = units[r.jednostka] || { day: r.jednostka, title: r.tytul, first: r.data || '9', ex: {}, order: [], unote: {} };
    if (r.data && r.data < u.first) u.first = r.data; if (r.uwagi_jedn) u.unote[r.tydzien] = r.uwagi_jedn;
    if (!u.ex[r.cwiczenie]) { u.ex[r.cwiczenie] = { name: r.cwiczenie, prio: r.prio, nr: r.nr, uwagi: r.uwagi, w: {} }; u.order.push(r.cwiczenie); }
    u.ex[r.cwiczenie].w[r.tydzien] = r; });
  const W = dr.weeks;
  const tables = Object.values(units).sort((a, c) => a.first.localeCompare(c.first)).map(u => {
    const days = W.map(w => (dr.rows.find(r => r.jednostka === u.day && r.tydzien === w) || {}).data).filter(Boolean);
    const rows = u.order.map(n => u.ex[n]).sort((a, c) => a.nr - c.nr).map(e => { const p = (dr.prev || {})[u.day + '|' + e.name], f = e.w[W[0]];
      return '<tr><th scope="row"><span class="pp pp-' + esc(e.prio) + '">' + esc(e.prio) + '</span> ' + esc(e.name) + (f ? '<br>' + nbDiff(f, p) : '') + (e.uwagi ? '<br><span class="muted nbu">' + esc(e.uwagi) + '</span>' : '') + '</th>' +
        nbPrev(p) + W.map(w => nbCell(e.w[w], w)).join('') + '</tr>'; }).join('');
    return '<div class="nbu-c"><div class="eb">' + esc(u.day) + (days[0] ? ' · ' + esc(DOW[new Date(days[0] + 'T12:00:00Z').getUTCDay()]) + ' od ' + esc(dm(days[0])) : '') + '</div><h3>' + esc(u.title || u.day) + '</h3>' +
      Object.keys(u.unote).sort((a, c) => a - c).map(w => '<p class="note"><span class="eb">Od trenera · tydz. ' + esc(w) + '</span><br>' + esc(u.unote[w]) + '</p>').join('') +
      '<div class="nbt-w"><table class="nbt"><thead><tr><th scope="col">Ćwiczenie</th><th scope="col">Ostatnio · tydz. ' + esc(dr.prevWeek) + '</th>' + W.map((w, i) => '<th scope="col">Tydz. ' + w + (i === W.length - 1 && dr.deload === w ? ' · lżej' : '') + '</th>').join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }).join('');
  const nUnits = new Set(dr.rows.map(r => r.tydzien + '|' + r.jednostka)).size;
  const flag = '<div class="aiflag">' + SPARK + '<div><b>Szkic AI. Przejrzyj przed wczytaniem.</b>Klient nie zobaczy niczego, dopóki nie klikniesz „Wczytaj do planu”. Pojedyncze liczby poprawisz potem w zakładce Plan.</div></div>';
  const why = '<div class="nbwhy"><div class="eb">Dlaczego tak</div><p class="kom">' + esc(dr.why) + '</p></div>';
  const warn = (dr.warnings || []).length ? '<p class="note lv-warn">' + dr.warnings.map(esc).join('<br>') + '</p>' : '';
  const fix = '<div class="row"><span class="hint">Popraw szkic:</span><div class="chips">' + NB_FIX.map(c => '<button class="chip" type="button" data-nb="fix" data-t="' + c[0] + '"' + dis + '>' + c[1] + '</button>').join('') + '</div></div>' +
    '<div class="row nbfix"><input data-nbf="fix" value="' + esc(st.fix || '') + '" maxlength="300" placeholder="Własna poprawka, np. „przysiad 3 razy w tygodniu”, „bez rwania z zawieszenia”"' + dis + ' aria-label="Własna poprawka szkicu"><button class="b" type="button" data-nb="fixtxt"' + (st.fix && st.fix.trim() && !st.busy ? '' : ' disabled') + '>Popraw</button></div>';
  const go = st.sure
    ? '<span class="err">Wczytać blok ' + esc(dr.blok) + ' do planu? Klient zobaczy go w aplikacji od razu.</span><span class="sp"></span><button class="b" type="button" data-nb="nosure"' + dis + '>Nie</button><button class="b p" type="button" data-nb="load"' + dis + '>' + (st.busy ? 'Wczytuję…' : 'Tak, wczytaj') + '</button>'
    : '<span class="hint">' + (st.busy ? 'AI układa blok, to trwa do minuty…' : 'koszt szkicu ' + pl(dr.cost.toFixed(2)) + ' $ · dziś ' + dr.n + ' z ' + dr.limit) + '</span><span class="sp"></span>' +
      '<button class="b" type="button" data-nb="json"' + dis + '>Pobierz JSON</button><button class="b" type="button" data-nb="drop"' + dis + '>Odrzuć</button><button class="b p" type="button" data-nb="sure"' + dis + '>Wczytaj do planu</button>';
  return flag + '<h2 style="margin:6px 0 2px">Blok ' + esc(dr.blok) + ' · tyg. ' + W[0] + '–' + W[W.length - 1] + ' · od ' + esc(dowDm(dr.start)) + '</h2>' +
    '<p class="hint" style="margin:0 0 8px">' + nUnits + ' jednostek · ' + Object.keys(units).length + ' w tygodniu · ' + dr.rows.length + ' wierszy planu, sprawdzone jak plik z Dysku</p>' +
    why + warn + tables + fix + '<div class="row">' + go + '</div>';
}
function nbCard(d, b){
  const st = NB[CID] = NB[CID] || Object.assign({}, nbDefaults(d, b)), dis = st.busy ? ' disabled' : '';
  const err = st.err ? '<p class="err" role="alert">' + esc(st.err) + (/Ustawienia/.test(st.err) ? ' <a href="#ustawienia">Otwórz Ustawienia</a>' : '') + '</p>' : '';
  let inner;
  if (st.done) inner = '<p class="saved">✓ ' + esc(st.done) + '</p><div class="row"><a class="b" href="#k/' + encodeURIComponent(CID) + '/plan">Otwórz Plan ›</a></div>';
  else if (st.draft) inner = nbDraft(st, b);
  else inner = '<p class="hint" style="margin:0 0 10px">AI układa blok ' + esc(nextBlok(b.blok)) + ' na podstawie bloku ' + esc(b.blok) + ': co wyszło (światła, nieudane, pominięte), ból, Twoje wnioski. Te same jednostki i ćwiczenia, chyba że wpiszesz inaczej.</p>' +
    '<div class="nbform"><label><span class="eb">Tygodnie</span><input type="number" min="1" max="8" data-nbf="weeks" value="' + esc(st.weeks) + '"' + dis + '></label>' +
    '<label><span class="eb">Start (poniedziałek)</span><input type="date" data-nbf="start" value="' + esc(st.start) + '"' + dis + '></label>' +
    '<label class="nbh"><span class="eb">Wskazówki dla AI (opcjonalnie)</span><textarea data-nbf="hint" rows="2" maxlength="600" placeholder="np. więcej pracy nad rwaniem, ostatni tydzień lżejszy, bez martwego ciągu (plecy)"' + dis + '>' + esc(st.hint || '') + '</textarea></label></div>' +
    '<div class="row"><button class="b p ai" type="button" data-nb="go"' + dis + '>' + SPARK + (st.busy ? 'Układam blok…' : 'Szkic następnego bloku') + '</button><span class="hint">' + (st.busy ? 'to trwa do minuty…' : 'ok. 0,10–0,20 $ za szkic') + '</span></div>' +
    '<details class="ctx"><summary>Co dostaje AI (bez imienia klienta)</summary><ul><li>plan bloku ' + esc(b.blok) + ' tydzień po tygodniu i wykonanie: najlepsza seria, światła, nieudane, pominięte</li><li>ból z miejscem, dyspozycja, RPE sesji, komentarze klienta</li>' +
    '<li>Twoje wnioski po bloku i Twoje zasady: kg w dół do 2,5, po samych 🟢 +2,5 kg (małe ciężary: najpierw powtórzenia), rpe_max to sufit, K = korekcyjne, boje bez serii dodatkowych</li><li>tryb (Prosty / PRO), skala, masters, sufit w bojach</li></ul></details>';
  return '<div class="card nb" id="nb"><h2>Następny blok</h2><div class="kedit nbk bare">' + drBan('nb|' + CID, st, st.draft ? 'niezapisany szkic bloku' : 'niezapisane wskazówki') + inner + drMark('nb|' + CID) + err + '</div></div>';
}
function nextBlok(b){ const m = /^(.*?)(\d+)$/.exec(String(b || '')); return m ? m[1] + (Number(m[2]) + 1) : String(b || 'B') + '2'; }
function nbDraw(){ const el = document.getElementById('nb'); if (!el || !CUR) return; const b = blokLast(CUR); if (b) el.outerHTML = nbCard(CUR, b); }
const blokLast = d => (d.blocks || []).filter(b => String(b.blok) !== '(bez bloku)').sort((a, b) => String(b.od).localeCompare(String(a.od)))[0];
document.addEventListener('input', e => { const t = e.target.closest('#nb [data-nbf]'); if (!t || !CID) return; const st = NB[CID]; st[t.dataset.nbf] = t.dataset.nbf === 'weeks' ? Number(t.value) : t.value;
  if (t.dataset.nbf === 'fix') { const b = document.querySelector('#nb [data-nb="fixtxt"]'); if (b) b.disabled = !t.value.trim(); } });
document.addEventListener('click', async e => {
  const el = e.target.closest('#nb [data-nb]'); if (!el || !CUR) return;
  const k = el.dataset.nb, cid = CID, st = NB[cid], b = blokLast(CUR);
  st.err = '';
  if (k === 'sure') { st.sure = true; return nbDraw(); }
  if (k === 'nosure') { st.sure = false; return nbDraw(); }
  if (k === 'drop') { NB[cid] = Object.assign({}, nbDefaults(CUR, b), { weeks: st.weeks, start: st.start, hint: st.hint }); return nbDraw(); }
  if (k === 'json') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(st.draft.rows, null, 1)], { type: 'application/json' }));
    a.download = cid + '_' + st.draft.blok + '_szkic.json'; document.body.appendChild(a); a.click(); a.remove(); return;
  }
  if (k === 'go' || k === 'fix' || k === 'fixtxt') {
    if (k === 'go' && !(st.weeks >= 1 && st.weeks <= 8)) { st.err = 'Tygodnie: 1–8.'; return nbDraw(); }
    const opt = { blok: b.blok, weeks: st.weeks, start: st.start, hint: (st.hint || '').trim() };
    if (k !== 'go') { opt.tweak = k === 'fix' ? el.dataset.t : 'tekst'; opt.text = k === 'fixtxt' ? st.fix.trim() : ''; opt.draft = st.draft.rows; }
    st.busy = true; nbDraw();
    try { st.draft = await guard(api('trBlokPlan', cid, opt)); st.fix = ''; }
    catch (err) { if (!err.auth) st.err = err.message; }
    st.busy = false; if (CID === cid) nbDraw();
    return;
  }
  if (k === 'load') {
    st.busy = true; nbDraw();
    try { const r = await guard(api('trBlokWczytaj', cid, st.draft.rows)); NB[cid] = { done: r.text }; delete CK[cid]; }
    catch (err) { st.busy = false; st.sure = false; if (!err.auth) st.err = err.message; }
    if (CID === cid) nbDraw();
  }
});

/* ---------- zamknięcie bloku: wnioski (tylko trener) i „dla klienta” (Postęp → Blok w aplikacji), szkic AI obu naraz (trBlokSzkic), zapis trBlok ---------- */
const BD = {};                                   // klient|blok → {w, k, ai, busy, err, ok, edit, cost, n, limit}; tylko w pamięci strony
const bdKey = b => CID + '|' + b.blok;
function blokBox(b){
  drSame(BD, bdKey(b), x => [x.w, x.k], [b.wnioski, b.dla_klienta]);
  const st = BD[bdKey(b)] || {}, sw = String(b.wnioski || '').trim(), sk = String(b.dla_klienta || '').trim(), dis = st.busy ? ' disabled' : '';
  const box = inner => '<div class="kedit bedit" data-b="' + esc(b.blok) + '">' + inner + (st.err ? '<p class="err" role="alert">' + esc(st.err) + (/Ustawienia/.test(st.err) ? ' <a href="#ustawienia">Otwórz Ustawienia</a>' : '') + '</p>' : '') + '</div>';
  if ((sw || sk) && !st.edit) return box('<div class="eb">Wnioski (tylko Ty)</div>' + (sw ? '<p class="kom">' + esc(sw) + '</p>' : '<p class="muted">Brak.</p>') +
    '<div class="eb mt10">Dla klienta</div>' + (sk ? '<p class="kom">' + esc(sk) + '</p>' : '<p class="muted">Brak.</p>') +
    '<div class="row">' + (st.ok ? '<span class="saved">✓ Zapisano · klient zobaczy notatkę w aplikacji: Postęp → Blok</span>' : '') + '<span class="sp"></span><button class="b" type="button" data-k="edit">Edytuj</button></div>');
  const w = st.w !== undefined ? st.w : sw, k = st.k !== undefined ? st.k : sk;
  const flag = st.ai ? '<div class="aiflag">' + SPARK + '<div><b>Szkic AI. Przeczytaj i popraw przed zapisem.</b>Klient nie zobaczy niczego, dopóki nie klikniesz „Zapisz”.</div></div>' : '';
  const chips = st.ai ? '<div class="row"><span class="hint">Popraw szkic:</span><div class="chips">' +
    [['krocej', 'Krócej'], ['cieplej', 'Cieplej (dla klienta)'], ['inny', 'Inny szkic']].map(c => '<button class="chip" type="button" data-k="ai" data-t="' + c[0] + '"' + dis + '>' + c[1] + '</button>').join('') + '</div></div>' : '';
  const hint = st.busy ? 'AI pisze szkic, to trwa kilka–kilkanaście sekund…' : st.ai && st.cost !== undefined ? 'koszt szkicu ' + pl(st.cost.toFixed(3)) + ' $ · dziś ' + st.n + ' z ' + st.limit : 'Jeden szkic pisze oba pola.';
  return box(drBan('bd|' + bdKey(b), st, 'niezapisane wnioski do bloku') + flag + '<div class="eb mb6">Wnioski (tylko Ty)</div><textarea data-k="w" aria-label="Wnioski z bloku ' + esc(b.blok) + '" placeholder="Co zadziałało, co nie, co zmieniasz w następnym bloku…"' + dis + '>' + esc(w) + '</textarea>' +
    '<div class="eb" style="margin:10px 0 6px">Dla klienta <span class="muted plain">· zobaczy w aplikacji: Postęp → Blok</span></div><textarea data-k="k" aria-label="Notatka dla klienta do bloku ' + esc(b.blok) + '" placeholder="Kilka zdań do klienta o tym bloku…"' + dis + '>' + esc(k) + '</textarea>' + drMark('bd|' + bdKey(b)) + chips +
    '<div class="row">' + (st.ai ? '' : '<button class="b ai" type="button" data-k="ai"' + dis + '>' + SPARK + (st.busy ? 'Piszę szkic…' : 'Szkic AI') + '</button>') +
    '<span class="hint">' + hint + '</span><span class="sp"></span>' + (sw || sk ? '<button class="b" type="button" data-k="cancel"' + dis + '>Anuluj</button>' : '') +
    '<button class="b p" type="button" data-k="save"' + dis + '>Zapisz</button></div>' +
    '<details class="ctx"><summary>Co dostaje AI (bez imienia klienta)</summary><ul><li>liczby z tego bloku (jak w karcie wyżej) i z poprzedniego bloku do porównania</li>' +
    '<li>tydzień po tygodniu: wykonanie, tonaż, sRPE, samopoczucie, ból, dyspozycja</li><li>ćwiczenia A: e1RM na początku i na końcu, boje: najlepsze zaliczone i spalone</li><li>komentarze klienta i pominięte ćwiczenia, plan następnego bloku, jeśli już jest</li><li>Twoje wcześniejsze wnioski, żeby pisało Twoim stylem</li></ul></details>');
}
function blokDraw(blok){
  const b = ((CUR && CUR.blocks) || []).find(x => String(x.blok) === blok), el = document.querySelector('.bedit[data-b="' + CSS.escape(blok) + '"]'); if (!b || !el) return;
  el.outerHTML = blokBox(b);
}
document.addEventListener('input', e => { const t = e.target.closest('.bedit textarea'); if (!t || !CUR) return; const blok = t.closest('.bedit').dataset.b, b = CUR.blocks.find(x => String(x.blok) === blok);
  (BD[bdKey(b)] = BD[bdKey(b)] || {})[t.dataset.k] = t.value; });
document.addEventListener('click', async e => {
  const el = e.target.closest('.bedit [data-k]'); if (!el || el.tagName === 'TEXTAREA' || !CUR) return;
  const blok = el.closest('.bedit').dataset.b, b = CUR.blocks.find(x => String(x.blok) === blok), st = BD[bdKey(b)] = BD[bdKey(b)] || {}, cid = CID;
  const cur = f => st[f] !== undefined ? st[f] : String((f === 'w' ? b.wnioski : b.dla_klienta) || '');
  st.err = ''; st.ok = false;
  if (el.dataset.k === 'edit') { st.edit = true; return blokDraw(blok); }
  if (el.dataset.k === 'cancel') { BD[bdKey(b)] = {}; return blokDraw(blok); }
  if (el.dataset.k === 'save') {
    st.busy = true; blokDraw(blok);
    try { const r = await guard(api('trBlok', cid, blok, cur('w'), cur('k'))); b.wnioski = r.wnioski; b.dla_klienta = r.dla_klienta; BD[bdKey(b)] = { ok: true };
      const pb = PUL.blocks.find(x => x.id === cid && x.block === blok); if (pb && String(r.wnioski).trim()) PUL.blocks.splice(PUL.blocks.indexOf(pb), 1); }
    catch (err) { st.busy = false; if (!err.auth) st.err = err.message; }
    if (CID === cid) blokDraw(blok);
    return;
  }
  if (el.dataset.k === 'ai') {
    const tweak = el.dataset.t || '';
    st.busy = true; blokDraw(blok);
    try { const r = await guard(api('trBlokSzkic', cid, blok, { tweak, draft: tweak ? { w: cur('w'), k: cur('k') } : null }));
      Object.assign(st, { w: r.wnioski, k: r.dla_klienta, ai: true, edit: true, cost: r.cost, n: r.n, limit: r.limit }); }
    catch (err) { if (!err.auth) st.err = err.message; }
    finally { st.busy = false; }
    if (CID === cid) blokDraw(blok);
  }
});

/* ---------- karta klienta → Plan: szybka zmiana serii, powt., kg, %, RPE, uwag i notatki do jednostki (trPlan) ----------
 * Tylko niezrobione jednostki trenera (bez wpisu w Sesjach i bez serii w Logu); własne treningi klienta pominięte.
 * Szkic zmian (PD) tylko w pamięci strony; po zapisie wiersze CUR.plan dostają wartości potwierdzone przez serwer. */
const PD = {};                                  // klient|tydzień|jednostka → {edit, v: {nr: {pole: tekst}}, unote, next, busy, ok, err, all}
const PE_F = [['sets', 'Serie'], ['reps', 'Powt.'], ['kg', 'kg'], ['pct', '%'], ['rpe', 'RPE max'], ['tempo', 'Tempo'], ['ceil', 'Sufit'], ['note', 'Uwagi']];
const pdKey = u => CID + '|' + u;
const PE_OLD = 14;                              // zaległe starsze niż 14 dni nie są już pokazywane
const peTxt = (r, f) => { const v = r[f];
  if (v === null || v === undefined || v === '' || (typeof v === 'number' && !isFinite(v))) return '';
  if (f === 'pct') return pl(Math.round(Number(v) * 1000) / 10);
  return typeof v === 'number' ? pl(v) : String(v); };
const peNum = v => { const x = Number(String(v).replace(',', '.').trim()); return String(v).trim() !== '' && isFinite(x) ? x : NaN; };
// ta sama reguła co trPlanVal_ w Trener.gs (komunikat albo '')
function peBad(f, v){
  v = String(v === undefined || v === null ? '' : v).trim(); const x = peNum(v);
  if (f === 'sets') return Number.isInteger(x) && x >= 1 && x <= 40 ? '' : 'Serie: liczba 1–40.';
  if (f === 'reps') return v && v.length <= 12 ? '' : 'Powtórzenia: np. 5, 6-8, 8/str, 30 s.';
  if (f === 'kg') return !v || (isFinite(x) ? x >= 0 && x <= 500 : v.length <= 10) ? '' : 'kg: liczba 0–500 albo krótki tekst (BW, guma).';
  if (f === 'pct') return !v || (x > 0 && x <= 150) ? '' : '%: liczba 1–150 albo puste.';
  if (f === 'rpe') return !v || (x >= 5 && x <= 10 && Math.round(x * 2) === x * 2) ? '' : 'RPE: 5–10 co 0,5 albo puste.';
  if (f === 'note') return v.length <= 300 ? '' : 'Uwagi: najwyżej 300 znaków.';
  if (f === 'tempo') return !v || v === '-' ? '' : TL.tempoNorm(v).err || '';
  if (f === 'ceil') return TL.sufitNorm(v).err ? 'Sufit: „plan” (bez dokładania) albo kg ponad plan 0–20, puste = jak u klienta.' : '';
  return '';
}
function planUnits(d, dates){
  const done = TL.doneUnits(d.plan, d.sessions, d.logs);                     // Sesje albo seria A/B (jak unitsDone_ w Code.gs)
  const by = {};
  (d.plan || []).filter(r => !r.own && !r.led).forEach(r => { const u = uKey(r.week, r.day); (by[u] = by[u] || { u, week: r.week, day: r.day, title: r.title, block: r.block, date: dates[u] || r.date, rows: [] }).rows.push(r); });
  return Object.values(by).map(x => Object.assign(x, { done: !!done[x.u], skip: (x.rows.find(r => r.uskip) || {}).uskip || '', rows: x.rows.sort(TL.byPos), unote: (x.rows.find(r => r.unote) || {}).unote || '' }))
    .sort((a, b) => a.week - b.week || String(a.date || '9').localeCompare(String(b.date || '9')) || String(a.day).localeCompare(String(b.day)));
}
// kolejne tygodnie tej samej jednostki w tym samym bloku, niezrobione (jak w trPlanEdit_)
const peLater = (units, x) => units.filter(y => !y.done && !y.skip && y.day === x.day && y.week > x.week && String(y.block || '') === String(x.block || '')).map(y => y.week);
function peChanges(x, st){
  const out = [];
  x.rows.forEach(r => { const v = (st.v || {})[r.order] || {}; Object.keys(v).forEach(f => { if (String(v[f]).trim() !== peTxt(r, f)) out.push([r.order, f]); }); });
  return out;
}
/* ---------- karta klienta → Plan jako siatka bloku (panel v2 PR 4, 27.11.2026) ----------
 * Wiersz = tydzień bloku, kolumny Pn–Nd (+ „bez dnia”), jednostka = karta jak w kalendarzu: klik = okno jednostki (podgląd, edycja),
 * przeciągnięcie = nowy dzień (trPrzesun; inny tydzień po potwierdzeniu), z Shift = kopia (trKopiuj).
 * „+ Tydzień” kopiuje ostatni tydzień bloku do następnego numeru, „Kopiuj tydzień…” dowolny tydzień do wybranego.
 * Na telefonie lista (planList). Wybór widoku i bloku, formularz kopii tylko w pamięci strony.
 */
let PGV = 'siatka', PGC = null;
const PGB = {};                                   // klient → wybrany blok
const pgPhone = () => window.matchMedia('(max-width:767px)').matches;
const pgOn = () => PGV === 'siatka' && !pgPhone();
function pgUnits(d, dates, today){
  return planUnits(d, dates).map(x => { const s = (d.sessions || []).find(z => uKey(z.tydzien, z.jednostka) === x.u), sets = x.rows.reduce((a, r) => a + (Number(r.sets) || 0), 0);
    return { id: d.cfg.id, name: d.cfg.name, week: x.week, day: x.day, title: x.title || '', block: x.block || '', date: x.date || '', plan: (x.rows.find(r => r.date) || {}).date || '', own: false,
      led: !!s && s.prowadzil === 'trener', ex: x.rows.length, sets, done: x.done ? sets : 0, st: x.done ? 'done' : x.skip ? 'skip' : x.date && x.date < today ? 'late' : 'wait', skip: x.skip, rpe: s && s.rpe_sesji !== '' ? s.rpe_sesji : null, min: s ? s.czas_min : null }; });
}
function planView(d, dates, today){
  const seg = '<div class="seg pgv" role="group" aria-label="Widok planu"><button type="button" data-pgv="siatka" aria-pressed="' + (PGV === 'siatka') + '">Siatka</button><button type="button" data-pgv="lista" aria-pressed="' + (PGV === 'lista') + '">Lista</button></div>';
  if (!pgOn()) return (pgPhone() ? '' : '<div class="pgt"><span class="sp"></span>' + seg + '</div>') + planList(d, dates, today);
  const all = pgUnits(d, dates, today);
  if (!all.length) { KLIST = []; return '<div class="pgt"><span class="sp"></span>' + seg + '</div>' + planList(d, dates, today); }
  const blocks = [...new Set(all.map(u => u.block))];
  const cur = all.find(u => u.st === 'wait' || (u.st === 'late' && u.date >= TL.addDays(today, -PE_OLD))), id = d.cfg.id;
  let b = PGB[id] !== undefined && blocks.includes(PGB[id]) ? PGB[id] : cur ? cur.block : blocks[blocks.length - 1];
  const units = all.filter(u => u.block === b), weeks = [...new Set(units.map(u => u.week))].sort((x, y) => x - y);
  KLIST = units.slice().sort((x, y) => x.week - y.week || String(x.date || '9').localeCompare(String(y.date || '9')) || String(x.day).localeCompare(String(y.day)));
  const bl = x => { const us = all.filter(u => u.block === x), ws = [...new Set(us.map(u => u.week))], dn = us.filter(u => u.st === 'done').length;
    return (x || 'bez bloku') + ' · ' + (dn === us.length ? 'zrobiony' : ws.length + ' tyg. · ' + dn + ' z ' + us.length + ' zrobione'); };
  const chips = '<div class="chips">' + blocks.map(x => '<button class="chip" type="button" data-pgb="' + esc(x) + '" aria-pressed="' + (x === b) + '">' + esc(bl(x)) + '</button>').join('') + '</div>';
  const last = weeks[weeks.length - 1], usedNext = (d.plan || []).some(r => r.week === last + 1);
  const bar = '<div class="pgt">' + chips + '<span class="sp"></span>' +
    '<button class="b" type="button" data-pgadd' + (usedNext ? ' disabled title="Tydzień ' + (last + 1) + ' jest już w planie: użyj „Kopiuj tydzień…”"' : '') + '>+ Tydzień ' + (last + 1) + '</button>' +
    '<button class="b" type="button" data-pgcp>Kopiuj tydzień…</button>' + seg + hq('plan', 'siatka planu: przeciąganie i Shift') + '</div>';
  const maxW = Math.max(...(d.plan || []).map(r => r.week)), c = PGC && PGC.id === id ? PGC : null;
  const form = c ? '<div class="card pgf"><label>Kopiuj tydzień <select id="pg-from">' + weeks.map(w => '<option value="' + w + '"' + (w === c.from ? ' selected' : '') + '>' + w + '</option>').join('') + '</select></label>' +
    '<label>do tygodnia <input id="pg-to" type="number" min="1" max="200" inputmode="numeric" value="' + esc(c.to) + '"></label>' +
    '<span class="hint">Wszystkie jednostki trenera z tego tygodnia, daty o tyle tygodni dalej. Zajęty dzień (np. T1) dostaje następny numer.</span><span class="sp"></span>' +
    '<button class="b" type="button" data-pgcpx>Anuluj</button><button class="b p" type="button" data-pgcpgo' + (c.busy ? ' disabled' : '') + '>' + (c.busy ? 'Kopiuję…' : 'Kopiuj') + '</button></div>' : '';
  const hasUnd = units.some(u => !u.date), DN = ['pn', 'wt', 'śr', 'cz', 'pt', 'sb', 'nd'];
  let prevMon = '';
  const rows = weeks.map(w => {
    const us = units.filter(u => u.week === w), ds = us.map(u => u.date).filter(Boolean).sort();
    const mon = ds.length ? TL.mondayOf(ds[0]) : prevMon ? TL.addDays(prevMon, 7) : ''; prevMon = mon || prevMon;
    const dn = us.filter(u => u.st === 'done').length;
    const cell = (k, date) => { const here = us.filter(u => (date ? u.date === date : !u.date));
      return '<div class="pgc' + (date === today ? ' t' : '') + (here.length ? '' : ' empty') + '"' + (date ? ' data-kday="' + date + '" data-kweek="' + w + '"' : '') + (date ? ' role="group" aria-label="' + esc(DOWL[(k + 1) % 7] + ' ' + dm(date)) + '"' : '') + '>' +
        here.map(u => pgCard(u, KLIST.indexOf(u))).join('') + '</div>'; };
    return '<div class="pgw"><div class="pgl"><b>Tydz. ' + w + '</b><span>' + (mon ? 'od ' + dm(mon) : 'bez dat') + '</span><span>' + dn + ' z ' + us.length + '</span></div>' +
      DN.map((x, k) => cell(k, mon ? TL.addDays(mon, k) : '')).join('') + (hasUnd ? cell(7, '') : '') + '</div>';
  }).join('');
  const head = '<div class="pgw pgh"><span></span>' + DN.map(x => '<span>' + x + '</span>').join('') + (hasUnd ? '<span>bez dnia</span>' : '') + '</div>';
  return bar + '<div id="kmsg">' + kMsgHtml() + '</div>' + drKeHtml() + form + '<div class="card pgg' + (hasUnd ? ' und' : '') + '" style="--c:' + kColor(id) + ';--kc:' + kColor(id) + '">' + head + rows + '</div>' +
    '<p class="legend">Klik = okno jednostki (podgląd i „Edytuj”). Przeciągnij niezrobioną jednostkę na inny dzień, także do innego tygodnia (wtedy najpierw pytanie); z Shift = kopia. Zrobione jednostki stoją.</p>';
}
const pgCard = (u, i) => '<button type="button" class="ku st-' + u.st + '" data-ku="' + i + '" draggable="true"><span class="kt"><b>' + esc(pgDay(u.day)) + (u.title ? ' · ' + esc(u.title) : '') + '</b>' + kBadge(u) + '</span><small>' + esc(kMeta(u)) + '</small></button>';
const pgDay = d => TL.dayLabel(d);
async function pgCopy(us, toWeek, date){
  if (!us.length || !CID) return;
  const id = CID, lbl = us.length === 1 ? us[0].day + (us[0].title ? ' ' + us[0].title : '') : 'tydz. ' + us[0].week;
  KMSG = { busy: 'Kopiuję: ' + lbl + '…' }; kMsgDraw();
  try {
    const r = await guard(api('trKopiuj', id, Object.assign({ units: us.map(u => ({ week: u.week, day: u.day })), toWeek }, date ? { date } : {})));
    CK[id] = await guard(api('trKlient', id)); Object.keys(KAL).forEach(k => delete KAL[k]);
    KMSG = { ok: '✓ Skopiowano ' + lbl + ' → tydz. ' + toWeek + ': ' + r.made.map(m => m.day + (m.date ? ' ' + dowDm(m.date) : '')).join(', ') + ' · klient zobaczy je przy następnym otwarciu aplikacji' };
    PGC = null;
    if (CID === id) await KREDRAW();
  } catch (err) { KMSG = err.auth ? null : { err: lbl + ': ' + err.message }; if (PGC) PGC.busy = false; if (CID === id) { if (PGC) renderKlient(id, 'plan'); else kMsgDraw(); } }
}
document.addEventListener('click', e => {
  const t = e.target;
  const v = t.closest('[data-pgv]'); if (v) { PGV = v.dataset.pgv; KMSG = null; renderKlient(CID, 'plan'); return; }
  const b = t.closest('[data-pgb]'); if (b) { PGB[CID] = b.dataset.pgb; KMSG = null; renderKlient(CID, 'plan'); return; }
  if (t.closest('[data-pgadd]')) { const w = Math.max(...KLIST.map(u => u.week)); pgCopy(KLIST.filter(u => u.week === w), w + 1); return; }
  if (t.closest('[data-pgcp]')) { const ws = KLIST.map(u => u.week), mx = Math.max(...(CUR.plan || []).map(r => r.week)); PGC = { id: CID, from: Math.max(...ws), to: mx + 1 }; renderKlient(CID, 'plan'); return; }
  if (t.closest('[data-pgcpx]')) { PGC = null; renderKlient(CID, 'plan'); return; }
  if (t.closest('[data-pgcpgo]') && PGC) {
    const from = +$('#pg-from').value, to = Math.round(+$('#pg-to').value);
    if (!(to >= 1 && to <= 200) || to === from) { KMSG = { err: 'Podaj inny tydzień docelowy (1–200).' }; kMsgDraw(); return; }
    Object.assign(PGC, { from, to, busy: true }); renderKlient(CID, 'plan');
    pgCopy(KLIST.filter(u => u.week === from), to);
  }
});
function planList(d, dates, today){
  // niezrobione; opuszczone dawniej niż 14 dni temu pomijamy (już ich nikt nie zrobi); zrobione z tych samych tygodni jako jedna linia
  const units = planUnits(d, dates), open = units.filter(x => !x.done && !x.skip && !(x.date && x.date < TL.addDays(today, -PE_OLD)));
  if (!open.length) return '<div class="card es"><b>Brak niezrobionych jednostek</b>Wszystko z planu jest zrobione. Nowy blok przygotujesz w zakładce Bloki („Następny blok”) albo wczytasz plikiem planu (folder _plany na Dysku).</div>';
  const st0 = PD[pdKey('*')] || {}, w0 = open[0].week, show = st0.all ? open : open.filter(x => x.week < w0 + 2 || PD[pdKey(x.u)] && PD[pdKey(x.u)].edit);
  const rest = open.length - show.length, weeks = [...new Set(show.map(x => x.week))];
  const id = encodeURIComponent(d.cfg.id);
  return weeks.map(w => {
    const all = units.filter(x => x.week === w), ds = all.map(x => x.date).filter(Boolean).sort(), mon = ds.length ? TL.mondayOf(ds[0]) : '';
    const blk = (all.find(x => x.block) || {}).block, nDone = all.filter(x => x.done).length;
    const wh = '<div class="wkh"><h2>Tydzień ' + esc(w) + '</h2><span class="muted">' + [mon ? dm(mon) + '–' + dm(TL.addDays(mon, 6)) : '', blk ? 'blok ' + esc(blk) : '', nDone + ' z ' + all.length + ' zrobione'].filter(Boolean).join(' · ') + '</span></div>';
    const done = all.filter(x => x.done).map(x => '<a class="pdn" href="#k/' + id + '/sesje"><span class="ok">✓</span><b>' + esc(x.day) + (x.title ? ' · ' + esc(x.title) : '') + '</b><span class="muted">zrobiona' + (x.date ? ' ' + esc(dowDm(x.date)) : '') + '</span><span class="sp"></span><span class="muted">Sesja ›</span></a>').join('');
    const skp = all.filter(x => !x.done && x.skip).map(x => '<div class="pdn pskip"><span class="muted">⊘</span><b>' + esc(x.day) + (x.title ? ' · ' + esc(x.title) : '') + '</b><span class="muted">pominięta' + (x.date ? ' ' + esc(dowDm(x.date)) : '') + ' · ' + esc(x.skip) + '</span></div>').join('');
    return wh + done + skp + show.filter(x => x.week === w).map(x => '<div class="card pu" data-u="' + esc(x.u) + '">' + puInner(x, units, today) + '</div>').join('');
  }).join('') +
    (rest > 0 ? '<p><button class="b" type="button" data-pall>Pokaż dalsze jednostki (' + rest + ')</button></p>' : '') +
    '<p class="legend">Zmiana trafia od razu do arkusza; klient zobaczy ją przy następnym otwarciu aplikacji. Zrobione jednostki są zablokowane. Ponowny import pliku z tym samym blokiem nadpisze zmiany w niezrobionych jednostkach.</p>';
}
/** ćwiczenie w widoku (bez edycji): „3 × 5 · 47 kg · 75% · RPE ≤ 8” w jednej linii, uwagi pod spodem */
function puLine(r){
  const t = f => peTxt(r, f), sr = [t('sets'), TL.repsTxt(t('reps'))].filter(Boolean).join(' × ');
  const rx = [r.mode ? 'EMOM' : '', sr, t('kg') && t('kg') !== '0' ? t('kg') + (/^[\d,.]+$/.test(t('kg')) ? ' kg' : '') : '', t('pct') ? t('pct') + '%' : '', t('rpe') ? 'RPE ≤ ' + t('rpe') : '', r.tempo ? { ik: 'timer', t: TL.tempoTxt(r.tempo) + tutPl(r) } : '', r.ceil === 'plan' ? 'bez dokładania' : r.ceil ? 'sufit +' + pl(r.ceil) + ' kg' : ''].filter(Boolean).map(escI).join(' · ');
  return '<div class="pxl"><span class="pp pp-' + esc(String(r.prio || '').toUpperCase()) + '">' + esc(r.prio || '') + '</span><div class="pxt"><b>' + esc(r.name) + (r.appended ? ' <span class="muted">· dopisane przez Ciebie · poza planem</span>' : r.added ? ' <span class="muted">· dodane przez klienta</span>' : '') + (r.coach ? ' <span class="muted">· dodane przez Ciebie</span>' : '') + '</b>' +
    '<span class="mono">' + (rx || '–') + '</span>' + (t('note') ? '<small>' + esc(t('note')) + '</small>' : '') + '</div></div>';
}
function puInner(x, units, today){
  const st = PD[pdKey(x.u)] || {}, ed = !!st.edit, dis = st.busy ? ' disabled' : '';
  const pill = !x.date ? '<span class="pill">bez daty</span>' : x.date < today ? '<span class="pill lv-warn">zaległa</span>' : x.date === today ? '<span class="pill lv-ok">dziś</span>' : '';
  const eb = esc(x.date ? dowDm(x.date) : 'bez daty');            // tydzień i blok są w nagłówku tygodnia
  const hd = '<div class="puh"><div><div class="eb">' + eb + '</div><h2>' + esc(x.day) + (x.title ? ' · ' + esc(x.title) : '') + '</h2></div><span class="sp"></span>' + pill +
    (ed ? '' : go(liveHref(CID, x.week, x.day), ik('play') + ' Prowadź') + '<button class="b" type="button" data-pe="edit">Edytuj</button>')   /* główny jest w nagłówku karty klienta */ + '</div>';
  const un = ed ? '<label class="pun"><span class="eb">Od trenera · notatka do całej jednostki</span><textarea data-pf="unote" rows="2" maxlength="500" placeholder="np. Przysiad: pauza 2 s na dole, ostatnia seria bez walki."' + dis + '>' + esc(st.unote !== undefined ? st.unote : x.unote) + '</textarea></label>'
    : x.unote ? '<p class="note pun"><span class="eb">Od trenera</span><br>' + esc(x.unote) + '</p>' : '';
  const head = '<div class="per peh"><span></span><span>Ćwiczenie</span>' + PE_F.map(f => '<span>' + f[1] + '</span>').join('') + '</div>';
  if (!ed) return hd + un + '<div class="pxs">' + x.rows.map(puLine).join('') + '</div>' + puFoot(x, units, st);
  const rows = x.rows.map(r => {
    const v = (st.v || {})[r.order] || {};
    const cell = f => { const old = peTxt(r, f[0]);
      if (!ed) return '<span class="pv-' + f[0] + (old ? '' : ' muted') + '"><i class="lb">' + f[1] + '</i>' + (old ? esc(old) : '–') + '</span>';
      const val = v[f[0]] !== undefined ? v[f[0]] : old, chg = String(val).trim() !== old, bad = peBad(f[0], val);
      return '<label class="pc pv-' + f[0] + (chg ? ' chg' : '') + (bad ? ' bad' : '') + '"><i class="lb">' + f[1] + '</i><input data-pf="' + f[0] + '" data-o="' + r.order + '" value="' + esc(val) + '"' +
        (f[0] === 'note' ? ' maxlength="300"' : ' inputmode="' + (f[0] === 'reps' || f[0] === 'kg' ? 'text' : 'decimal') + '"') + ' aria-label="' + esc(r.name + ': ' + f[1]) + '"' + (bad ? ' aria-invalid="true" title="' + esc(bad) + '"' : '') + dis + '>' +
        '<small class="was">' + (chg ? 'było ' + esc(old || '–') : '') + '</small></label>'; };
    return '<div class="per"><span class="pp pp-' + esc(String(r.prio || '').toUpperCase()) + '">' + esc(r.prio || '') + '</span><b class="pnm">' + esc(r.name) + (r.appended ? ' <span class="muted">· dopisane przez Ciebie · poza planem</span>' : r.added ? ' <span class="muted">· dodane przez klienta</span>' : '') + '</b>' + PE_F.map(cell).join('') + '</div>';
  }).join('');
  return hd + drBan('pd|' + pdKey(x.u), st, 'niezapisane zmiany planu') + un + '<div class="pet' + (ed ? ' ed' : '') + '">' + head + rows + '</div>' + drMark('pd|' + pdKey(x.u)) + puFoot(x, units, st);
}
function puFoot(x, units, st){
  const ed = !!st.edit, dis = st.busy ? ' disabled' : '';
  let foot = '';
  if (ed) {
    const ch = peChanges(x, st), un = st.unote !== undefined && st.unote.trim() !== x.unote.trim(), n = ch.length + (un ? 1 : 0);
    const bad = x.rows.some(r => PE_F.some(f => { const v = ((st.v || {})[r.order] || {})[f[0]]; return v !== undefined && peBad(f[0], v); }));
    const later = peLater(units, x);
    foot = '<div class="pef">' + (later.length ? '<label class="pnx"><input type="checkbox" data-pf="next"' + (st.next ? ' checked' : '') + dis + '><span><b>Także kolejne tygodnie tej jednostki</b> (tydz. ' + esc(later.length > 1 ? later[0] + '–' + later[later.length - 1] : later[0]) + ', ten sam blok, niezrobione): kg i % o tę samą różnicę, serie, powt., RPE i uwagi tak samo.</span></label>' : '') +
      '<div class="row">' + (st.err ? '<span class="err" role="alert">' + esc(st.err) + '</span>' : bad ? '<span class="err">Popraw zaznaczone pola.</span>' : '') + '<span class="sp"></span>' +
      '<button class="b" type="button" data-pe="cancel"' + dis + '>Anuluj</button><button class="b p" type="button" data-pe="save"' + (n && !bad && !st.busy ? '' : ' disabled') + '>' + (st.busy ? 'Zapisuję…' : 'Zapisz zmiany' + (n ? ' (' + n + ')' : '')) + '</button></div></div>';
  } else if (st.ok) foot = '<p class="saved" style="margin:8px 0 0">✓ ' + esc(st.ok) + '</p>';
  return '<div class="pfw">' + foot + '</div>';
}
function puUnit(u){
  const units = planUnits(CUR, sesDates(CUR)), unit = units.find(y => y.u === u);
  return unit ? { unit, units } : null;
}
function puDraw(u, focus){
  const el = document.querySelector('.pu[data-u="' + CSS.escape(u) + '"]'); if (!el || !CUR) return;
  const x = puUnit(u); if (!x) return;
  el.innerHTML = puInner(x.unit, x.units, PUL.today);
  if (focus) { const i = el.querySelector(focus); if (i) { i.focus(); try { const n = i.value.length; i.setSelectionRange(n, n); } catch (e) {} } }
}
const puOf = el => { const c = el.closest('.pu'); return c && c.dataset.u; };
document.addEventListener('input', e => {
  const t = e.target.closest('.pu [data-pf]'); if (!t || !CUR) return;
  const u = puOf(t), st = PD[pdKey(u)] = PD[pdKey(u)] || {}, f = t.dataset.pf;
  st.err = '';
  if (f === 'next') { st.next = t.checked; return; }
  if (f === 'unote') st.unote = t.value; else ((st.v = st.v || {})[t.dataset.o] = st.v[t.dataset.o] || {})[f] = t.value;
  const x = puUnit(u); if (!x) return;
  if (f !== 'unote') {          // tylko ta komórka i stopka: bez przerysowania karty, żeby nie gubić kursora i klawiatury telefonu
    const r = x.unit.rows.find(y => String(y.order) === t.dataset.o), old = peTxt(r, f), chg = t.value.trim() !== old, bad = peBad(f, t.value), c = t.closest('.pc');
    c.classList.toggle('chg', chg); c.classList.toggle('bad', !!bad); c.querySelector('.was').textContent = chg ? 'było ' + (old || '–') : '';
    if (bad) { t.setAttribute('aria-invalid', 'true'); t.title = bad; } else { t.removeAttribute('aria-invalid'); t.removeAttribute('title'); }
  }
  t.closest('.pu').querySelector('.pfw').outerHTML = puFoot(x.unit, x.units, st);
});
document.addEventListener('click', async e => {
  if (e.target.closest('[data-pall]')) { PD[pdKey('*')] = { all: true }; route(); return; }
  const b = e.target.closest('.pu [data-pe]'); if (!b || !CUR) return;
  const u = puOf(b), k = pdKey(u), cid = CID, st = PD[k] = PD[k] || {};
  if (b.dataset.pe === 'edit') { PD[k] = { edit: true, v: {} }; puDraw(u, '[data-pf="kg"]'); return; }
  if (b.dataset.pe === 'cancel') { PD[k] = {}; puDraw(u); return; }
  if (b.dataset.pe !== 'save') return;
  const [week, day] = [Number(u.split('|')[0]), u.split('|').slice(1).join('|')];
  const rows = (CUR.plan || []).filter(r => uKey(r.week, r.day) === u);
  const ex = rows.map(r => { const v = (st.v || {})[r.order] || {}, o = { order: r.order };
    Object.keys(v).forEach(f => { if (String(v[f]).trim() !== peTxt(r, f)) o[f] = String(v[f]).trim(); }); return o; }).filter(o => Object.keys(o).length > 1);
  const unote0 = (rows.find(r => r.unote) || {}).unote || '';
  const req = { week, day, ex, next: !!st.next };
  if (st.unote !== undefined && st.unote.trim() !== unote0.trim()) req.unote = st.unote.trim();
  st.busy = true; st.err = ''; puDraw(u);
  try {
    const r = await guard(api('trPlan', cid, req));
    (r.rows || []).forEach(c => { const row = (CK[cid].plan || []).find(p => p.week === c.week && p.day === c.day && p.order === c.order); if (row) Object.assign(row, c.f); });
    PD[k] = { ok: 'Zapisano ' + r.n + (r.n === 1 ? ' zmianę' : r.n % 10 >= 2 && r.n % 10 <= 4 && (r.n % 100 < 12 || r.n % 100 > 14) ? ' zmiany' : ' zmian') + (r.weeks && r.weeks.length > 1 ? ' w tyg. ' + r.weeks.join(', ') : '') + ' · klient zobaczy je przy następnym otwarciu aplikacji' };
    if (CID === cid && r.weeks && r.weeks.length > 1) { route(); return; }
  } catch (err) { st.busy = false; if (!err.auth) st.err = err.message; }
  if (CID === cid) puDraw(u);
});

function dyspList(d){
  const rd = (d.readiness || []).slice().sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 30);
  if (!rd.length) return '<div class="card es"><b>Brak wpisów dyspozycji</b>Klient jeszcze nie zapisał dyspozycji dnia.</div>';
  return '<div class="card"><h2>Dyspozycja · ostatnie wpisy</h2><div class="tw"><table><thead><tr><th>Dzień</th><th>Werdykt</th><th>CMJ śr.</th><th>Hooper</th><th>Prędkość</th><th>Powody</th></tr></thead><tbody>' + rd.map(r =>
    '<tr><td class="nw">' + esc(dowDm(String(r.data).slice(0, 10))) + '</td><td><span class="pill ' + (/zmęcz/i.test(r.werdykt) ? 'lv-bad' : /uwaga/i.test(r.werdykt) ? 'lv-warn' : /ok/i.test(r.werdykt) ? 'lv-ok' : '') + '">' + esc(r.werdykt || '–') + '</span></td>' +
    '<td class="mono">' + (nf(r.cmj_sr) > 0 ? fmt1(nf(r.cmj_sr)) + ' cm' : '–') + '</td><td class="mono">' + esc(r.hooper_suma || '–') + '</td><td class="mono">' + (nf(r.vbt_test) > 0 ? pl(r.vbt_test) + ' m/s' : '–') + '</td><td>' + esc(r.powody || '') + '</td></tr>').join('') + '</tbody></table></div></div>';
}

start();
// service worker (ten sam co w aplikacji): filmy strumieniem z nagłówkiem biletu (film-strumien/ w sw.js)
// panel bez trybu offline: nowa wersja sw.js (strumień filmów) wchodzi od razu, bez paska „Jest nowa wersja” z aplikacji
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(reg => {
  const go = w => { if (w) w.postMessage({ t: 'skip' }); };
  go(reg.waiting);
  reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed') go(w); }); });
}).catch(() => {});

/* ---------- Filmy → Wgraj z komputera: film do serii, tor sztangi i prędkość, wnioski (27.11.2026) ----------
 * Trener (DJI, cięcie w DaVinci) wybiera plik, osobę (też siebie), trening, ćwiczenie i serię (albo nową serię z kg / powt. / RPE).
 * Tor sztangi liczy przeglądarka (track z vbt.js, TL.analyse, talerz 450 mm = kalibracja) i nic nie wysyła, dopóki trener nie zapisze.
 * Plik idzie prosto na Dysk do folderu klienta (trFilmWgraj → sesja resumable z adresem panelu), potem trFilmSeria zapisuje przy serii
 * link, wynik toru, wnioski (tylko trener) i komentarz dla klienta. Pod spodem postęp prędkości i toru tego ćwiczenia.
 * Szkic (WG) tylko w pamięci strony; plik zostaje w przeglądarce do wysłania.
 */
let WG = null;
const WG_CHUNK = 8 * 1024 * 1024;                 // wielokrotność 256 KB (wymóg sesji resumable)
const wgOly = ex => ['R', 'P', 'CR', 'CP'].indexOf(TL.groupOf(ex.group, ex.name)) >= 0;
/** jednostki klienta do wyboru: z planu i z Logu (też własne i import), dzień faktyczny z Sesji, najnowsze pierwsze, bez przyszłych */
function wgUnits(d){
  const dates = sesDates(d), by = {}, d10 = v => String(v || '').slice(0, 10);
  const unit = (w, j, title, date) => by[uKey(w, j)] = by[uKey(w, j)] || { u: uKey(w, j), week: Number(w), day: sv(j), title: sv(title), date: dates[uKey(w, j)] || d10(date), ex: {} };
  (d.plan || []).forEach(r => { const x = unit(r.week, r.day, r.title, r.date);
    x.ex[r.order] = x.ex[r.order] || { order: Number(r.order), name: sv(r.name), plan: sv(r.name), sets: Number(r.sets) || 0, kg: r.kg, reps: sv(r.reps), group: r.group || '' }; });
  (d.logs || []).forEach(l => { const x = unit(l.tydzien, l.jednostka, '', l.data), o = Number(l.nr_cw); if (!x.date) x.date = d10(l.data); if (!(o > 0)) return;
    const e = x.ex[o] = x.ex[o] || { order: o, name: sv(l.cwiczenie), plan: '', sets: 0, kg: '', reps: '', group: '' };
    if (sv(l.seria) !== '0' && sv(l.cwiczenie)) e.name = sv(l.cwiczenie); });   // po zamianie Log ma wykonane ćwiczenie
  const lim = TL.addDays(PUL.today, 1);
  return Object.values(by).filter(x => Object.keys(x.ex).length && (!x.date || x.date <= lim))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || b.week - a.week || String(b.day).localeCompare(String(a.day))).slice(0, 60);
}
/** serie ćwiczenia: z planu (1…n) i z Logu (też R / D), z wpisem, jeśli jest; „nowa” = następny numer */
function wgSets(d, x, e){
  const L = {}; (d.logs || []).forEach(l => { if (uKey(l.tydzien, l.jednostka) === x.u && Number(l.nr_cw) === e.order && sv(l.seria) !== '0') L[sv(l.seria).toUpperCase()] = l; });
  const nums = Object.keys(L).filter(k => /^\d+$/.test(k)).map(Number), mx = Math.max(e.sets || 0, ...nums, 0);
  const out = []; for (let i = 1; i <= mx; i++) out.push({ set: String(i), log: L[String(i)] || null });
  Object.keys(L).filter(k => !/^\d+$/.test(k)).sort().forEach(k => out.push({ set: k, log: L[k] }));
  return { list: out, next: String(mx + 1) };
}
const wgSetTxt = l => !l ? 'bez wpisu' : [(nf(l.kg) > 0 ? pl(l.kg) + ' kg' : sv(l.kg)) + (sv(l.powt) ? ' × ' + esc(TL.sidesShow(l.strony) || TL.setReps(l)) : ''), l.ocena ? esc(l.ocena) : nf(l.rpe) >= 0 ? 'RPE ' + pl(l.rpe) : '', /FAIL/.test(l.typ || '') ? 'nieudana' : ''].filter(Boolean).join(' · ') + (l.film_link ? ' ' + ik('play') : '') + (nf(l.vbt_ms) > 0 ? ' · ' + pl(l.vbt_ms) + ' m/s' : '');
const wgMB = n => pl((n / 1048576).toFixed(n < 104857600 ? 1 : 0)) + ' MB';
function renderWgraj(who){
  if (!WG) WG = { id: '', file: null, url: '', u: '', order: 0, set: '', nw: {}, res: null, note: '', fc: '', st: '', pct: 0, msg: '', kg: '' };
  if (who && WG.id !== who) Object.assign(WG, { id: who, u: '', order: 0, set: '', res: null });
  const people = PUL.clients.slice().sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  const d = WG.id ? CK[WG.id] : null;
  const back = '<a class="chip" href="#filmy">‹ Filmy</a>';
  if (WG.id && !d) {
    $('#main').innerHTML = head('Filmy', 'Wgraj z komputera', back) + '<div class="pg"><div class="card es">Wczytuję treningi…</div></div>';
    guard(api('trKlient', WG.id)).then(r => { CK[WG.id] = r; if (location.hash.startsWith('#filmy/wgraj')) renderWgraj(who); })
      .catch(e => { if (!e.auth) $('#main').innerHTML = errBox(e); });
    return;
  }
  const units = d ? wgUnits(d) : [], x = units.find(u => u.u === WG.u) || null, e = x && x.ex[WG.order] || null, sets = e ? wgSets(d, x, e) : null;
  const pick = sets && (sets.list.find(s => s.set === WG.set) || (WG.set === sets.next ? { set: sets.next, log: null, nw: true } : null));
  const busy = WG.st === 'send';
  const opt = (v, t, on) => '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>';
  const fileBox = WG.file
    ? '<video id="wgv" class="wgv" src="' + esc(WG.url) + '" controls playsinline preload="auto" muted></video><p class="hint">' + esc(WG.file.name) + ' · ' + wgMB(WG.file.size) + ' <button class="txl" type="button" id="wg-chg"' + (busy ? ' disabled' : '') + '>Zmień plik</button></p>'
    : '<label class="wgdrop" id="wg-drop"><b>Upuść tu film</b><span>albo kliknij, żeby wybrać plik (MP4, MOV; do 1 GB)</span><input type="file" accept="video/*" id="wg-file" hidden></label>';
  const torBox = WG.file && e ? '<details class="wgtor" id="wg-tor"' + (WG.res ? ' open' : '') + '><summary>Tor sztangi i prędkość' + (WG.res && WG.res.reps.length ? ' · ' + torHead(WG.res) : '') + '</summary><div id="wg-torb"></div></details>'
    : WG.file ? '<p class="hint">Tor sztangi policzysz po wybraniu ćwiczenia.</p>' : '';
  const setBtns = sets ? '<div class="wgsets">' + sets.list.map(s => '<button type="button" class="wgs" data-wgs="' + esc(s.set) + '" aria-pressed="' + (WG.set === s.set) + '"><b>' + (/^R/.test(s.set) ? 'Rozgrzewka ' + esc(s.set.slice(1)) : /^D/.test(s.set) ? 'Drop ' + esc(s.set.slice(1)) : 'Seria ' + esc(s.set)) + '</b><span>' + wgSetTxt(s.log) + '</span></button>').join('') +
    '<button type="button" class="wgs" data-wgs="' + esc(sets.next) + '" aria-pressed="' + (WG.set === sets.next) + '"><b>+ Nowa seria</b><span>seria ' + esc(sets.next) + '</span></button></div>' : '';
  const nw = pick && !pick.log ? '<div class="pk2 wgnw"><label>Ciężar (kg)<input id="wg-kg" inputmode="decimal" value="' + esc(WG.nw.kg || '') + '" placeholder="' + esc(e.kg !== '' && e.kg !== null && e.kg !== undefined ? pl(e.kg) : 'np. 70') + '"></label>' +
    '<label>Powtórzenia<input id="wg-reps" inputmode="numeric" value="' + esc(WG.nw.reps || '') + '" placeholder="' + esc(e.reps || 'np. 3') + '"></label>' +
    '<label>RPE (opcjonalnie)<input id="wg-rpe" inputmode="decimal" value="' + esc(WG.nw.rpe || '') + '" placeholder="7 / 8 / 9"></label></div><p class="hint">Tej serii nie ma jeszcze w zapisie: dopisze się jako zrobiona.</p>' : '';
  const film = pick && pick.log && pick.log.film_link ? '<p class="note">Ta seria ma już film. Nowy plik zastąpi link (stary zostaje na Dysku).</p>' : '';
  const ready = WG.file && pick && !busy && (pick.log || nf(WG.nw.kg) >= 0 || /^bw$/i.test(WG.nw.kg || '') || sv(WG.nw.reps));
  const stat = WG.st === 'send' ? '<div class="wgpg" role="status"><span class="ld"><b style="width:' + WG.pct + '%"></b></span>' + esc(WG.msg) + '</div>'
    : WG.st === 'err' ? '<p class="err" role="alert">' + esc(WG.msg) + '</p>'
    : WG.st === 'ok' ? '<div class="note wgok" role="status"><b>Zapisano.</b> ' + esc(WG.msg) + ' <a href="' + esc(WG.link) + '" target="_blank" rel="noopener">Otwórz na Dysku</a></div>' : '';
  const right = '<div class="card wgf"><h2>Do której serii</h2>' +
    '<div class="pw-f"><label>Osoba<select id="wg-who"' + (busy ? ' disabled' : '') + '>' + opt('', 'Wybierz…', !WG.id) + people.map(c => opt(c.id, c.name, c.id === WG.id)).join('') + '</select></label>' +
    (d ? '<label>Trening<select id="wg-u"' + (busy ? ' disabled' : '') + '>' + opt('', units.length ? 'Wybierz…' : 'Brak treningów', !x) + units.map(u => opt(u.u, (u.date ? dowDm(u.date) + ' · ' : '') + (TL.importDay(u.day) ? TL.dayLabel(u.day, u.title) : u.title || u.day) + ' · tydz. ' + u.week, u.u === WG.u)).join('') + '</select></label>' : '') +
    (x ? '<label>Ćwiczenie<select id="wg-ex"' + (busy ? ' disabled' : '') + '>' + opt('', 'Wybierz…', !e) + Object.values(x.ex).sort(TL.byPos).map(q => opt(q.order, q.order + '. ' + q.name, q.order === WG.order)).join('') + '</select></label>' : '') + '</div>' +
    setBtns + nw + film +
    (pick ? '<div class="agta"><label for="wg-note">Wnioski (tylko Ty)</label><textarea id="wg-note" placeholder="np. pętla na wysokości bioder, za wczesne ugięcie ramion">' + esc(WG.note) + '</textarea></div>' +
      '<div class="agta"><label for="wg-fc">Dla klienta (zobaczy w aplikacji, opcjonalnie)</label><textarea id="wg-fc" placeholder="Zostaw puste, jeśli to tylko dla Ciebie.">' + esc(WG.fc) + '</textarea></div>' : '') +
    '<p class="row2"><button class="b p" type="button" id="wg-go"' + (ready ? '' : ' disabled') + '>' + (WG.res && WG.res.reps.length ? 'Wyślij film i zapisz tor' : 'Wyślij film') + '</button>' + (WG.st === 'ok' ? ' <button class="b" type="button" id="wg-next">Wgraj następny</button>' : '') + '</p>' + stat +
    '</div>';
  // film i kadr toru zostają przy przerysowaniu (wybór serii, pola): nowy element zacząłby film od początku i zgubił talerz
  const lk = WG.url + '|' + WG.id + '|' + WG.u + '|' + WG.order, oldL = $('.wgl');
  $('#main').innerHTML = head('Filmy', 'Wgraj z komputera', back) +
    '<div class="pg"><div class="wg"><div class="card wgl" data-k="' + esc(lk) + '"><h2>Film</h2>' + fileBox + torBox + '</div>' + right + '</div>' + (d && e ? wgProgress(d, e, x) : '') + '</div>';
  const keepL = !!(oldL && oldL.dataset.k === lk && WG.file);
  if (keepL) $('.wgl').replaceWith(oldL);
  wgBind(d, units, x, e, sets, pick, who, keepL);
}
function wgBind(d, units, x, e, sets, pick, who, keepL){
  const redraw = () => { if (location.hash.startsWith('#filmy/wgraj')) renderWgraj(who); };
  const setFile = f => { if (!f) return; const bad = TL.filmOk({ size: f.size, mimeType: f.type, fileName: f.name }); if (bad) { WG.st = 'err'; WG.msg = bad; return redraw(); }
    if (WG.url) URL.revokeObjectURL(WG.url); Object.assign(WG, { file: f, url: URL.createObjectURL(f), res: null, st: '', msg: '' }); redraw(); };
  const fi = $('#wg-file'); if (fi) fi.onchange = () => setFile(fi.files[0]);
  const dz = $('#wg-drop'); if (dz) {
    dz.ondragover = ev => { ev.preventDefault(); dz.classList.add('on'); }; dz.ondragleave = () => dz.classList.remove('on');
    dz.ondrop = ev => { ev.preventDefault(); dz.classList.remove('on'); setFile(ev.dataTransfer.files[0]); };
  }
  const ch = $('#wg-chg'); if (ch) ch.onclick = () => { URL.revokeObjectURL(WG.url); Object.assign(WG, { file: null, url: '', res: null, st: '' }); redraw(); };
  const val = id => { const el = $(id); return el ? el.value : ''; };
  const keep = () => { if ($('#wg-note')) WG.note = val('#wg-note'); if ($('#wg-fc')) WG.fc = val('#wg-fc');
    if ($('#wg-kg')) WG.nw = { kg: val('#wg-kg').trim(), reps: val('#wg-reps').trim(), rpe: val('#wg-rpe').trim() }; };
  const sel = (id, f) => { const el = $(id); if (el) el.onchange = () => { keep(); f(el.value); WG.st = WG.st === 'send' ? WG.st : ''; redraw(); }; };
  sel('#wg-who', v => { Object.assign(WG, { id: v, u: '', order: 0, set: '', res: null }); });
  sel('#wg-u', v => { Object.assign(WG, { u: v, order: 0, set: '', res: null }); });
  sel('#wg-ex', v => { Object.assign(WG, { order: Number(v) || 0, set: '', res: null, kg: '' }); });
  document.querySelectorAll('[data-wgs]').forEach(b => b.onclick = () => { keep(); WG.set = b.dataset.wgs; if (WG.st !== 'send') WG.st = ''; redraw(); });
  ['#wg-kg', '#wg-reps', '#wg-rpe'].forEach(id => { const el = $(id); if (el) el.oninput = () => { keep(); const go = $('#wg-go'); if (go) go.disabled = !(WG.file && (nf(WG.nw.kg) >= 0 || /^bw$/i.test(WG.nw.kg) || WG.nw.reps)); }; });
  ['#wg-note', '#wg-fc'].forEach(id => { const el = $(id); if (el) el.oninput = keep; });
  document.querySelectorAll('[data-wgkg]').forEach(b => b.onclick = () => { WG.kg = b.dataset.wgkg; redraw(); });
  const nx = $('#wg-next'); if (nx) nx.onclick = () => { if (WG.url) URL.revokeObjectURL(WG.url);
    Object.assign(WG, { file: null, url: '', res: null, note: '', fc: '', st: '', nw: {}, set: sets && /^\d+$/.test(WG.set) ? String(Number(WG.set) + 1) : '' }); redraw(); };
  const tb = $('#wg-torb'), v = $('#wgv');
  if (tb && v && e && !keepL) torBind(tb, v, e, WG.res, res => { WG.res = res; const go = $('#wg-go'); if (go) go.textContent = res && res.reps.length ? 'Wyślij film i zapisz tor' : 'Wyślij film';
    const s = $('#wg-tor summary'); if (s) s.textContent = 'Tor sztangi i prędkość' + (res && res.reps.length ? ' · ' + torHead(res) : ''); });
  const go = $('#wg-go'); if (go) go.onclick = () => { keep(); wgSend(d, x, e, pick, redraw); };
}
async function wgSend(d, x, e, pick, redraw){
  const f = WG.file, id = WG.id, set = pick.set;
  const base = { week: x.week, day: x.day, date: x.date || PUL.today, order: e.order, set: set, name: e.name };
  Object.assign(WG, { st: 'send', pct: 0, msg: 'Łączę z Dyskiem…' }); redraw();
  const show = p => { WG.pct = Math.round(p * 100); WG.msg = 'Wysyłam film na Dysk: ' + WG.pct + '% z ' + wgMB(f.size); const b = document.querySelector('.wgpg .ld b'), t = document.querySelector('.wgpg'); if (b) { b.style.width = WG.pct + '%'; t.lastChild.textContent = WG.msg; } };
  try {
    const up = await guard(api('trFilmWgraj', id, Object.assign({ fileName: f.name, mimeType: f.type || 'video/mp4', size: f.size, origin: location.origin }, base)));
    let from = 0, link = '';
    while (from < f.size && !link) {
      const end = Math.min(from + WG_CHUNK, f.size), a = from;
      const r = await vqPut(up.url, f.slice(a, end), 'bytes ' + a + '-' + (end - 1) + '/' + f.size, q => show((a + q * (end - a)) / f.size));
      if (r.done) link = r.link; from = end;
    }
    if (!link) throw new Error('Dysk nie potwierdził zapisu filmu.');
    WG.msg = 'Zapisuję przy serii…'; redraw();
    const o = WG.res && WG.res.reps.length ? TL.vbtOut(WG.res) : null;
    const s = Object.assign({}, base, { link: link, note: WG.note, forClient: WG.fc }, pick.log ? {} : { kg: /^bw$/i.test(WG.nw.kg || '') ? 'BW' : WG.nw.kg, reps: WG.nw.reps, rpe: WG.nw.rpe },
      o ? { vbt: o.vbt, vbtPeak: o.vbtPeak, height: o.height, path: JSON.stringify(o.path) } : {});
    await guard(api('trFilmSeria', id, s));
    const fid = (/\/d\/([\w-]+)/.exec(link) || [])[1] || '', c = PUL.clients.find(q => q.id === id) || {}, l = pick.log || {};
    PUL.videos = PUL.videos.filter(q => !(q.id === id && Number(q.week) === x.week && q.day === x.day && Number(q.order) === e.order && q.set === set));
    if (fid) PUL.videos.unshift({ id: id, name: c.name || id, at: PUL.today, week: x.week, day: x.day, order: e.order, ex: e.name, set: set, kg: pick.log ? sv(l.kg) : s.kg || '', reps: pick.log ? TL.setReps(l) : s.reps || '',
      rpe: pick.log ? sv(l.rpe) : s.rpe || '', ocena: sv(l.ocena), typ: sv(l.typ), note: sv(l.uwagi), swap: sv(l.zamiana), file: fid, link: link,
      kom: [sv(l.komentarz_dysk), WG.fc.trim()].filter(Boolean).join('\n'), komT: WG.fc.trim(), komD: sv(l.komentarz_dysk), rep: '', repAt: '' });
    delete CK[id];
    Object.assign(WG, { st: 'ok', link: link, msg: e.name + ', seria ' + set + (o ? ', tor i prędkość' : '') + (WG.note.trim() ? ', wnioski' : '') + '.' });
    try { CK[id] = await guard(api('trKlient', id)); } catch (err) {}
  } catch (err) { if (err.auth) return; Object.assign(WG, { st: 'err', msg: 'Nie udało się: ' + err.message }); }
  redraw();
}
/** PUT kawałka pliku do sesji resumable Dysku (308 = dalej, 200/201 = koniec z linkiem) */
function vqPut(url, blob, range, prog){
  return new Promise((res, rej) => {
    const q = new XMLHttpRequest(); q.open('PUT', url); q.setRequestHeader('Content-Range', range);
    q.upload.onprogress = ev => { if (ev.lengthComputable) prog(ev.loaded / ev.total); };
    q.onload = () => {
      if (q.status === 308) return res({ done: false });
      if (q.status === 200 || q.status === 201) { try { const f = JSON.parse(q.responseText); return res({ done: true, link: f.webViewLink || 'https://drive.google.com/file/d/' + f.id + '/view' }); } catch (err) { return rej(new Error('odpowiedź Dysku nieczytelna')); } }
      rej(new Error('Dysk odpowiedział ' + q.status));
    };
    q.onerror = () => rej(new Error('brak połączenia z Dyskiem'));
    q.send(blob);
  });
}
/* ---------- tor sztangi w przeglądarce: kadr filmu, środek i krawędź talerza, analiza (wspólne: wgrywanie i film z listy) ---------- */
const torHead = res => res.kind === 'oly' ? 'v max ' + pl(Math.round(res.vmax * 100) / 100) + ' m/s · ' + res.h + ' cm' : 'MCV ' + pl(Math.round(res.mcv * 100) / 100) + ' m/s · ' + res.reps.length + ' powt.';
/* ---------- szkielet ruchu przy filmie (PR 4a, prototyp; docs/zmiany/2026-12-03-szkielet-prototyp.md) ----------
 * „Szkielet” w odtwarzaczu Filmów: MediaPipe Pose (web/szkielet.js, SZK) liczy punkty na tym urządzeniu, raz na film, od bieżącej chwili
 * najwyżej 10 s (krótszy film: cały). Wynik tylko w pamięci strony (SKL), nic nie idzie na serwer: punkty ciała to dane o zdrowiu (RODO).
 * Na filmie: bark–biodro–kolano–kostka strony bliżej kamery, pod filmem dwa wykresy (kąt kolana, tułów od pionu), dotknięcie = ta chwila.
 * „Przesuń punkt”: rysikiem / palcem / myszą punkt zatrzymanej klatki (np. biodro schowane za talerzem) → kąt w tej klatce od nowa.
 * „Wstaw do komentarza”: linia z chwilą do pola komentarza (TL.poseLine), zapis zwykłym „Zapisz”. Bez oceny „dobrze / źle”. */
const SKL = {};                                    // plik → {res, side, fix, on, edit, busy, pg, stage, err, msg, ser, at, meta, draw}
function szkCalc(S){
  const r = S.res, raw = TL.poseSeries(r.frames, S.side, r.W, r.H, S.fix), ts = raw.map(x => x.t);
  const knee = TL.poseSmooth(raw, 'knee'), trunk = TL.poseSmooth(raw, 'trunk');
  S.ser = { raw, knee, trunk, lows: TL.poseLows(knee, ts) };
}
/** inna seria tego klienta i ćwiczenia policzona w tej wizycie: najniższy kąt kolana do porównania */
function szkRef(v){
  let best = null;
  Object.keys(SKL).forEach(f => { const o = SKL[f]; if (f === v.file || !o.ser || !o.meta || o.meta.id !== v.id || o.meta.ex !== v.ex) return; if (!best || o.at > best.at) best = o; });
  if (!best) return null;
  const ks = (best.ser.lows.length ? best.ser.lows.map(l => l.v) : best.ser.knee).filter(x => x !== null);
  return ks.length ? { set: best.meta.set, knee: Math.min(...ks) } : null;
}
const SZC = { w: 600, h: 132, l: 40, r: 10, t: 10, b: 24 };
function szkChart(S, key, title){
  const r = S.res, vals = S.ser[key], ts = S.ser.raw.map(x => x.t), t0 = r.t0, t1 = Math.max(r.t1, t0 + 0.1), ok = vals.filter(v => v !== null);
  if (!ok.length) return '<div class="skc"><div class="skh"><b>' + title + '</b></div><p class="muted">Brak pewnych punktów w tym fragmencie.</p></div>';
  let lo = Math.floor(Math.min(...ok) / 10) * 10, hi = Math.ceil(Math.max(...ok) / 10) * 10; if (hi - lo < 40) { const m = (hi + lo) / 2; lo = Math.max(0, Math.floor((m - 20) / 10) * 10); hi = lo + 40; }
  const C = SZC, X = t => C.l + (t - t0) / (t1 - t0) * (C.w - C.l - C.r), Y = v => C.t + (hi - v) / (hi - lo) * (C.h - C.t - C.b);
  let d = '', pen = false; vals.forEach((v, i) => { if (v === null) { pen = false; return; } d += (pen ? 'L' : 'M') + X(ts[i]).toFixed(1) + ',' + Y(v).toFixed(1); pen = true; });
  const grid = [lo, (lo + hi) / 2, hi].map(g => '<line class="skgl" x1="' + C.l + '" x2="' + (C.w - C.r) + '" y1="' + Y(g).toFixed(1) + '" y2="' + Y(g).toFixed(1) + '"/><text x="' + (C.l - 6) + '" y="' + (Y(g) + 4).toFixed(1) + '" text-anchor="end">' + Math.round(g) + '°</text>').join('');
  const lows = key === 'knee' ? S.ser.lows.map(l => '<circle class="sklo" cx="' + X(l.t).toFixed(1) + '" cy="' + Y(l.v).toFixed(1) + '" r="4.5"/>').join('') : '';
  const fixed = S.ser.raw.map((x, i) => x.fix && vals[i] !== null ? '<circle class="skfx" cx="' + X(x.t).toFixed(1) + '" cy="' + Y(vals[i]).toFixed(1) + '" r="4"/>' : '').join('');
  return '<div class="skc"><div class="skh"><b>' + title + '</b><span class="muted" data-skn="' + key + '">–</span></div>' +
    '<svg class="skg" data-szk="' + key + '" viewBox="0 0 ' + C.w + ' ' + C.h + '" role="img" aria-label="' + title + ' w czasie filmu, od ' + tFmt(t0, true) + ' do ' + tFmt(t1, true) + '">' + grid +
    '<path class="skln" d="' + d + '"/>' + lows + fixed + '<line class="skph" x1="0" x2="0" y1="' + C.t + '" y2="' + (C.h - C.b) + '"/>' +
    '<text x="' + C.l + '" y="' + (C.h - 6) + '">' + tFmt(t0, true) + '</text><text x="' + (C.w - C.r) + '" y="' + (C.h - 6) + '" text-anchor="end">' + tFmt(t1, true) + '</text></svg></div>';
}
function szkEdit(v, on){ const S = SKL[v.file]; if (!S) return; S.edit = on; const pv = document.querySelector('.pv'); if (pv) pv.classList.toggle('szkfix', !!on); if (S.draw) S.draw(); if (PVK.sk) PVK.sk(); }
/** przycisk „Szkielet” w odtwarzaczu: pierwszy raz otwiera sekcję i liczy, potem pokazuje / chowa szkielet na filmie */
function szkGo(v){
  const S = SKL[v.file], d = $('#pv-szk'); if (!d) return;
  if (S && S.res) { S.on = !S.on; if (!S.on) szkEdit(v, false); if (S.draw) S.draw(); if (PVK.sk) PVK.sk(); return; }
  d.open = true; szkBind(v); if (!SKL[v.file].busy) SKL[v.file].run();
  d.scrollIntoView({ block: 'nearest' });
}
function szkBind(v){
  const box = $('#pv-szkb'), vid = $('#pvv'), cv = $('#pvs'); if (!box || !vid || !cv || !window.SZK) return;
  const S = SKL[v.file] = SKL[v.file] || { fix: {}, on: true };
  S.meta = { id: v.id, ex: v.ex, set: v.set };
  const msg = t => { S.msg = t; const m = box.querySelector('.skm'); if (m) m.textContent = t; };
  const at = () => S.res ? TL.poseAt(S.res.frames, ($('#pvv') || vid).currentTime) : -1;   // odtwarzacz mógł zostać narysowany od nowa (np. autozapis szkicu)
  const btnP = () => { const b = document.querySelector('[data-pv="szk"]'); if (b) b.setAttribute('aria-pressed', !!(S.res && S.on)); };
  const draw = S.draw = () => {
    if (!box.isConnected) return;
    btnP();
    const r = S.res, ref = r ? szkRef(v) : null;
    SZC.w = Math.max(300, Math.round(box.clientWidth || 600));                 // wykres w pikselach sekcji: napisy osi zawsze 12 px
    const intro = '<p class="hint">Liczy ta przeglądarka, film nigdzie nie wychodzi, a punkty zostają tylko na tym ekranie. Pierwszy raz pobiera model (ok. 24 MB). ' +
      'Najlepiej: kamera z boku, cała sylwetka w kadrze, 30–60 kl./s. Krótki film liczy się cały, dłuższy od bieżącej chwili, najwyżej ' + SZK.MAX_S + ' s.</p>';
    if (S.busy) { box.innerHTML = intro + '<p class="hint" aria-live="polite">' + esc(S.stage || '') + '</p><span class="ld sk-pg"><b style="width:' + Math.round((S.pg || 0) * 100) + '%"></b></span><p class="row2"><button class="b" type="button" data-sk="stop">Przerwij</button></p>'; }
    else if (!r) { box.innerHTML = intro + (S.err ? '<p class="err" role="alert">' + esc(S.err) + '</p>' : '') + '<p class="row2"><button class="b" type="button" data-sk="run">' + ik('body') + ' Policz szkielet</button></p>'; }
    else {
      const n = r.frames.length, share = n ? r.found / n : 0, lows = S.ser.lows;
      const auto = TL.poseSide(r.frames);
      box.innerHTML = (share < 0.5 ? '<p class="note">Sylwetkę znaleziono tylko w ' + r.found + ' z ' + n + ' klatek. Sprawdź, czy cała osoba jest w kadrze i czy kamera stoi z boku.</p>' : '') +
        '<div class="skr"><div class="chips" role="group" aria-label="Strona ciała">' + [['L', 'Lewa'], ['P', 'Prawa']].map(x => '<button class="chip" type="button" data-sks="' + x[0] + '" aria-pressed="' + (S.side === x[0]) + '">' + x[1] + (auto === x[0] ? ' · bliżej kamery' : '') + '</button>').join('') + '</div>' +
        '<button class="chip" type="button" data-sk="on" aria-pressed="' + !!S.on + '">Na filmie</button></div>' +
        szkChart(S, 'knee', 'Kąt kolana') + szkChart(S, 'trunk', 'Tułów od pionu') +
        (lows.length ? '<div class="skl" role="group" aria-label="Najniższe pozycje"><span class="eb">Najniżej</span>' + lows.map((l, k) => '<button class="chip" type="button" data-skt="' + l.t + '">Powt. ' + (k + 1) + ': ' + Math.round(l.v) + '° · ' + tFmt(l.t, true) + '</button>').join('') + '</div>' : '') +
        (ref ? '<p class="hint">Seria ' + esc(ref.set) + ' (policzona wcześniej w tej wizycie): najniżej kolano ' + Math.round(ref.knee) + '°.</p>' : '') +
        '<div class="row2"><button class="b" type="button" data-sk="edit" aria-pressed="' + !!S.edit + '">' + ik('edit') + ' Przesuń punkt</button>' +
        (Object.keys(S.fix).length ? '<button class="b q" type="button" data-sk="unfix">' + ik('undo') + ' Usuń poprawki (' + Object.keys(S.fix).length + ')</button>' : '') +
        '<span class="sp"></span><button class="b" type="button" data-sk="ins">' + ik('add') + ' Wstaw do komentarza</button></div>' +
        '<p class="hint skm" role="status">' + esc(S.msg || (S.edit ? 'Zatrzymaj film i przeciągnij punkt rysikiem (albo palcem, myszą). Kąt w tej klatce policzy się od nowa.' : '')) + '</p>' +
        '<p class="hint">Jedna kamera myli się o ok. 10–20°: porównuj serie nagrane z tego samego miejsca, nie liczby z różnych kadrów. ' +
        'Tułów: gdy talerz zasłania bark (przysiad, martwy ciąg z boku), model stawia bark za nisko i zaniża kąt. Sprawdź na filmie i w razie potrzeby przesuń bark. ' +
        'Liczenie: ' + n + ' klatek, ' + pl(r.ms) + ' ms na klatkę' + (SZK.loadMs ? ', model wczytany w ' + pl((SZK.loadMs / 1000).toFixed(1)) + ' s' : '') + '. <button class="txl" type="button" data-sk="run">Policz od nowa od tej chwili</button></p>';
    }
    box.querySelectorAll('[data-sk]').forEach(b => b.onclick = () => { const a = b.dataset.sk;
      if (a === 'run') S.run(); if (a === 'stop' && S.ab) S.ab.stop = true;
      if (a === 'on') { S.on = !S.on; if (!S.on) szkEdit(v, false); draw(); paint(); }
      if (a === 'edit') { const on = !S.edit; if (on) { vid.pause(); S.on = true; if (RYSON && PVK.rb) PVK.rb.toggle(); } S.msg = ''; szkEdit(v, on); }
      if (a === 'unfix') { S.fix = {}; szkCalc(S); S.msg = 'Poprawki usunięte.'; draw(); paint(); rapRe(v); }
      if (a === 'ins') ins(); });
    box.querySelectorAll('[data-sks]').forEach(b => b.onclick = () => { if (S.side === b.dataset.sks) return; S.side = b.dataset.sks; S.fix = {}; szkCalc(S); S.msg = ''; draw(); paint(); rapRe(v); });
    box.querySelectorAll('[data-skt]').forEach(b => b.onclick = () => { vid.pause(); vid.currentTime = +b.dataset.skt; });
    box.querySelectorAll('svg.skg').forEach(sv => { let down = false;
      const seek = e => { const rc = sv.getBoundingClientRect(), C = SZC, x = (e.clientX - rc.left) / rc.width * C.w, f = (x - C.l) / (C.w - C.l - C.r);
        vid.pause(); vid.currentTime = Math.max(0, Math.min(vid.duration || 0, S.res.t0 + Math.max(0, Math.min(1, f)) * (Math.max(S.res.t1, S.res.t0 + 0.1) - S.res.t0))); };
      sv.onpointerdown = e => { down = true; sv.setPointerCapture(e.pointerId); seek(e); };
      sv.onpointermove = e => { if (down) seek(e); };
      sv.onpointerup = sv.onpointercancel = () => { down = false; }; });
    paint();
  };
  const paint = () => {
    if (!cv.isConnected) return;
    const r = S.res, i = at();
    if (!r || !S.on || i < 0 || (!r.frames[i].p && !S.fix[i])) SZK.paint(cv, null);
    else SZK.paint(cv, TL.poseJoints(r.frames[i].p, S.side, S.fix[i]), { knee: S.ser.knee[i], trunk: S.ser.trunk[i] }, S.fix[i], S.edit);
    if (!r || !box.isConnected) return;
    const t = vid.currentTime, f = (t - r.t0) / (Math.max(r.t1, r.t0 + 0.1) - r.t0), x = SZC.l + f * (SZC.w - SZC.l - SZC.r);
    box.querySelectorAll('svg.skg .skph').forEach(l => { l.setAttribute('x1', x.toFixed(1)); l.setAttribute('x2', x.toFixed(1)); l.style.display = f < 0 || f > 1 ? 'none' : ''; });
    box.querySelectorAll('[data-skn]').forEach(s => { const val = i >= 0 ? S.ser[s.dataset.skn][i] : null; s.textContent = val === null || val === undefined ? (i < 0 ? 'poza policzonym fragmentem' : 'punkt niepewny') : 'teraz ' + Math.round(val) + '°'; });
  };
  PVK.sk = paint;
  const ins = () => {
    const i = at(), ta = $('#kf-txt');
    if (i < 0) return msg('Ta chwila jest poza policzonym fragmentem. Przewiń film na wykresie.');
    const line = TL.poseLine(S.res.frames[i].t, S.ser.knee[i], S.ser.trunk[i], szkRef(v));
    if (!line) return msg('W tej klatce punkty są niepewne. Przesuń punkt albo wybierz inną chwilę.');
    if (!ta) return;
    const cur = ta.value.replace(/\s+$/, ''); ta.value = cur ? cur + '\n' + line : line; ta.oninput();
    msg('Wstawione: „' + line + '”. Zapisz komentarz niżej, możesz go jeszcze zmienić.');
    ta.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // przesuwanie punktu: tylko w trybie „Przesuń punkt”, tylko punkt pod rysikiem / palcem; obok punktu gesty odtwarzacza działają jak zwykle
  let drag = null;
  cv.onpointerdown = e => {
    if (!S.edit || !S.res) return;
    const i = at(); if (i < 0) return msg('Zatrzymaj film na chwili z policzonym szkieletem (dotknij wykresu).');
    const rc = cv.getBoundingClientRect(), j = TL.poseJoints(S.res.frames[i].p, S.side, S.fix[i]);
    const k = SZK.hit(j, e.clientX - rc.left, e.clientY - rc.top, rc.width, rc.height, e.pointerType === 'touch' ? 44 : 30);
    if (!k) return;
    e.stopPropagation(); e.preventDefault(); vid.pause(); try { cv.setPointerCapture(e.pointerId); } catch (er) {} drag = { i, k, id: e.pointerId };
  };
  cv.onpointermove = e => { if (!drag || e.pointerId !== drag.id) return; e.stopPropagation();
    const rc = cv.getBoundingClientRect(), f = S.fix[drag.i] = S.fix[drag.i] || {};
    f[drag.k] = [+Math.max(0, Math.min(1, (e.clientX - rc.left) / rc.width)).toFixed(4), +Math.max(0, Math.min(1, (e.clientY - rc.top) / rc.height)).toFixed(4)];
    szkCalc(S); paint(); };
  cv.onpointerup = cv.onpointercancel = e => { if (!drag || e.pointerId !== drag.id) return; const d0 = drag; drag = null; szkCalc(S);
    const kn = S.ser.knee[d0.i], tr = S.ser.trunk[d0.i];
    S.msg = 'Poprawione: ' + TL.POSE_NAME[d0.k] + ' w ' + tFmt(S.res.frames[d0.i].t, true) + (kn !== null ? ', kolano ' + Math.round(kn) + '°' : '') + (tr !== null ? ', tułów ' + Math.round(tr) + '°' : '') + '.';
    draw(); rapRe(v); };
  S.run = async () => {
    if (S.busy) return;
    const ab = S.ab = { stop: false }; S.busy = true; S.err = ''; S.msg = ''; S.pg = 0; S.stage = 'Wczytuję model…'; szkEdit(v, false); (S.draw || draw)();
    try {
      vid.pause();
      const dur = vid.duration || 0, t0 = !(dur > SZK.MAX_S) || vid.currentTime >= dur - 0.5 ? 0 : vid.currentTime;
      const res = await SZK.run(vid.currentSrc || vid.src, t0, (p, i, n) => { if (!pvOpen(v)) ab.stop = ab.left = true; S.pg = p; S.stage = 'Liczę klatki: ' + i + ' z ' + n + '.'; const b = document.querySelector('#pv-szkb .ld b'); if (b) b.style.width = Math.round(p * 100) + '%'; const h = document.querySelector('#pv-szkb [aria-live]'); if (h) h.textContent = S.stage; }, ab);
      if (ab.left || !pvOpen(v)) { S.busy = false; return; }                    // inny film albo ekran: liczenie przerwane, wynik nieważny
      if (!res.frames.length) throw new Error('Nie policzono żadnej klatki.');
      S.res = res; S.side = TL.poseSide(res.frames); S.fix = {}; S.on = true; S.at = Date.now(); szkCalc(S);
      if (res.found < Math.max(3, res.frames.length * 0.1)) { S.res = null; throw new Error('Nie znalazłem sylwetki w tym fragmencie. Szkielet potrzebuje całej osoby w kadrze, najlepiej z boku.'); }
      if (vid.currentTime < res.t0 || vid.currentTime > res.t1) vid.currentTime = res.t0;
    } catch (e) { S.err = /Failed to fetch|import|404|fetch/i.test(e.message || '') ? 'Nie udało się wczytać modelu szkieletu (' + e.message + '). Sprawdź internet i spróbuj ponownie.' : e.message || String(e); }
    S.busy = false; (S.draw || draw)(); if (PVK.sk) PVK.sk(); rapRe(v);
  };
  if (box.dataset.on) { draw(); return; }
  box.dataset.on = '1'; draw();
}
/** grp R / P: pod torem fazy boju (TL.liftPhases, 25.12) */
/** kąt kolana ze szkieletu tego filmu do podziału ciągu (TL.liftPhases): {t, v} albo null */
function szkKnee(v){ const S = SKL[v.file]; return S && S.ser && S.res ? { t: S.ser.raw.map(x => x.t), v: S.ser.knee } : null; }
function torResHtml(res, grp, kn){
  if (!res.reps.length) return '<p class="hint">Nie wykryłem powtórzenia (ruch w górę ≥ 15 cm). Sprawdź, czy talerz był widoczny przez cały fragment i czy kliknięty był jego środek.</p>';
  const M = (l, v, u) => '<div class="kp"><b>' + v + '</b><span>' + l + (u ? ' (' + u + ')' : '') + '</span></div>', f2 = v => pl(Math.round(v * 100) / 100);
  const m = res.kind === 'oly' ? M('v max', f2(res.vmax), 'm/s') + M('uniesienie', res.h, 'cm') + M('powt.', res.reps.length)
    : M('MCV najlepsze', f2(res.mcv), 'm/s') + M('spadek', Math.round(res.loss), '%') + M('powt.', res.reps.length);
  return '<div class="kpis wgm">' + m + '</div>' + TL.pathSVG(TL.vbtOut(res).path) +
    '<div class="tw"><table><thead><tr><th>Powt.</th><th>MCV m/s</th><th>v peak m/s</th><th>Zakres cm</th></tr></thead><tbody>' +
    res.reps.map(r => '<tr><td>' + r.n + '</td><td>' + f2(r.mcv) + '</td><td>' + f2(r.peak) + '</td><td>' + Math.round(r.dy * 100) + '</td></tr>').join('') + '</tbody></table></div>' +
    TL.liftHTML(res, TL.liftPhases(res, grp, kn));
}
/** box: miejsce na kadr; video: odtwarzany film (ten sam element, analiza przewija go klatka po klatce); onRes(res) po analizie */
function torBind(box, video, ex, res0, onRes){
  const grp = TL.groupOf(ex.group, ex.name), st = { pl: null, ds: 1, busy: false, stop: false, done: !!res0 }, css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  box.innerHTML = '<p class="hint">Zatrzymaj film przed startem powtórzenia (nie musi być dokładnie) i kliknij talerz: brzeg znajdzie się sam, z ukosa jako elipsa (450 mm = skala, kształt = kąt kamery). Analiza w przeglądarce sama ustala start ruchu i kończy na upuszczeniu sztangi albo gdy sztanga stanie, najwyżej 20 s.</p>' +
    '<canvas class="torc" width="480" height="270" role="img" aria-label="Klatka filmu: kliknij talerz"></canvas>' +
    '<p class="hint tor-h" aria-live="polite"></p><span class="ld tor-pg" hidden><b style="width:0"></b></span>' +
    '<p class="row2"><button class="b" type="button" data-tor="reset">Od nowa</button><button class="b p" type="button" data-tor="go" disabled>Analizuj</button></p><div class="tor-res">' + (res0 ? torResHtml(res0, grp) : '') + '</div>';
  const kn = () => ex.knee ? ex.knee() : null;
  box._re = () => { if (st.res && !st.busy) box.querySelector('.tor-res').innerHTML = torResHtml(st.res, grp, kn()); };   // szkielet policzony po analizie
  const cv = box.querySelector('.torc'), cx = cv.getContext('2d'), hint = box.querySelector('.tor-h'), go = box.querySelector('[data-tor="go"]');
  const paint = () => { if (!video.videoWidth) return; st.ds = cv.width / video.videoWidth; const h = Math.round(video.videoHeight * st.ds); if (cv.height !== h) cv.height = h;
    cx.drawImage(video, 0, 0, cv.width, cv.height);
    if (st.pl && !st.pl.a) { cx.fillStyle = css('--accent'); cx.beginPath(); cx.arc(st.pl.cx * st.ds, st.pl.cy * st.ds, 4, 0, 7); cx.fill(); }
    else if (st.pl && !st.busy) plateDraw(cx, st.pl, st.ds, css('--accent'));
    if (st.trace && !st.busy) { cx.strokeStyle = css('--accent'); cx.lineWidth = 2.5; cx.beginPath(); st.trace.forEach((q, i) => i ? cx.lineTo(q[0] * st.ds, q[1] * st.ds) : cx.moveTo(q[0] * st.ds, q[1] * st.ds)); cx.stroke(); } };
  const tip = how => { hint.textContent = !video.videoWidth ? 'Wczytuję film…' : !st.pl ? 'Kliknij talerz na kadrze.'
    : !st.pl.a ? 'Nie widzę brzegu talerza. Kliknij jego krawędź albo kliknij talerz w innym miejscu.'
    : plateTxt(st.pl) + (how === 'find' ? ' Nie pasuje? Przeciągnij „+” albo brzeg.' : '') + ' Kliknij „Analizuj”.'; };
  const on = () => { if (!st.busy) { paint(); if (!st.trace) tip(); } };
  ['seeked', 'loadeddata', 'canplay', 'pause'].forEach(t => video.addEventListener(t, on));
  if (video.readyState < 2) video.addEventListener('loadedmetadata', () => { if (!video.currentTime) video.currentTime = 0.001; }, { once: true });   // pierwsza klatka na kadrze
  if (video.readyState >= 2) on(); else tip();
  cv.addEventListener('pointerdown', () => { if (!st.busy) video.pause(); });
  plateBind(cv, { video, ds: () => st.ds, busy: () => st.busy, get: () => st.pl,
    set: (e, how) => { st.pl = e; st.trace = null; go.disabled = !e.a; paint(); tip(how); } });
  box.querySelector('[data-tor="reset"]').onclick = () => { if (st.busy) return; st.pl = null; st.trace = null; st.res = null; go.disabled = true; box.querySelector('.tor-res').innerHTML = ''; onRes(null); paint(); tip(); };
  go.onclick = async () => {
    if (!st.pl || !st.pl.a) return;
    st.trace = null; st.busy = true; go.disabled = true; video.pause();
    const pg = box.querySelector('.tor-pg'), t0 = video.currentTime; pg.hidden = false; hint.textContent = 'Śledzę talerz…';
    try {
      await fixDuration(video); video.currentTime = t0;
      const raw = await track(videoSource(video), { x: st.pl.cx, y: st.pl.cy }, st.pl.b, (p, x, y) => { if (!box.isConnected) st.stop = true; pg.firstChild.style.width = Math.round(p * 100) + '%';
        paint(); cx.fillStyle = css('--light-amber'); cx.beginPath(); cx.arc(x * st.ds, y * st.ds, 4, 0, 7); cx.fill(); }, st, TL.plateView(st.pl));
      if (!box.isConnected) return;                                            // film zmieniony w trakcie
      const pts = TL.trackTrim(raw), res = TL.analyse(pts, grp); res.t0 = t0 + (pts.from || 0); st.res = res;   // ucięty początek: chwile toru liczą się od startu ruchu
      st.busy = false; st.trace = pts.raw; paint();
      hint.textContent = trackEndTxt(pts);
      box.querySelector('.tor-res').innerHTML = torResHtml(res, grp, kn()); onRes(res);
    } catch (err) { hint.textContent = 'Analiza przerwana: ' + err.message; }
    pg.hidden = true; st.busy = false; go.disabled = false;
  };
}
/* ---------- postęp prędkości i toru ćwiczenia (Log: vbt_ms, wysokosc_cm, sciezka) ---------- */
function wgProgress(d, e, x){
  TL.setNames(d.names);
  const name = TL.exKey(e.name), oly = wgOly(e);
  const rows = (d.logs || []).filter(l => TL.exKey(l.cwiczenie) === name && nf(l.vbt_ms) > 0)
    .map(l => ({ l, date: sv(l.data).slice(0, 10) || sv(l.zapisano).slice(0, 10), kg: nf(l.kg) > 0 ? nf(l.kg) : null }))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.l.seria).localeCompare(String(b.l.seria)));
  const what = oly ? 'v max' : 'MCV';
  if (!rows.length) return '<div class="card wgp"><h2>Postęp: ' + esc(e.name) + '</h2><p class="muted">Jeszcze nie ma zapisanej prędkości z filmu dla tego ćwiczenia. Pierwszy tor zacznie wykres.</p></div>';
  const kgs = [...new Set(rows.map(r => r.kg).filter(v => v !== null))].sort((a, b) => a - b);
  const sel = WG.kg !== '' && kgs.indexOf(nf(WG.kg)) >= 0 ? nf(WG.kg) : null, list = sel === null ? rows : rows.filter(r => r.kg === sel);
  const chips = kgs.length > 1 ? '<div class="chips"><button class="chip" type="button" data-wgkg="" aria-pressed="' + (sel === null) + '">Każdy ciężar</button>' + kgs.map(k => '<button class="chip" type="button" data-wgkg="' + k + '" aria-pressed="' + (sel === k) + '">' + pl(k) + ' kg</button>').join('') + '</div>' : '';
  const byDay = {}; list.forEach(r => { if (!byDay[r.date] || nf(r.l.vbt_ms) > nf(byDay[r.date].l.vbt_ms)) byDay[r.date] = r; });   // najlepsza seria dnia
  const pts = Object.keys(byDay).sort().map(k => ({ date: k, v: nf(byDay[k].l.vbt_ms) }));
  const paths = list.filter(r => sv(r.l.sciezka)).slice(-4).map(r => { let p = []; try { p = JSON.parse(r.l.sciezka); } catch (err) {} return { date: r.date, kg: r.kg, p }; }).filter(q => q.p.length > 1);
  return '<div class="card wgp"><div class="hrow"><h2>Postęp: ' + esc(e.name) + '</h2><span class="muted">' + what + ', najlepsza seria dnia' + (sel !== null ? ' · ' + pl(sel) + ' kg' : '') + '</span></div>' + chips +
    '<div class="wgpc"><div>' + speedChart(pts, what) + '</div><div>' + pathsSVG(paths) + '</div></div>' +
    '<div class="tw"><table><thead><tr><th>Dzień</th><th>Seria</th><th>Ciężar</th><th>' + what + ' m/s</th><th>v peak</th><th>' + (oly ? 'Uniesienie' : 'Zakres') + '</th><th><span class="vh">Akcja</span></th></tr></thead><tbody>' +
    list.slice().reverse().slice(0, 12).map(r => '<tr><td>' + esc(dowDm(r.date)) + '</td><td>' + esc(r.l.seria) + '</td><td>' + (r.kg !== null ? pl(r.kg) + ' kg' : esc(sv(r.l.kg))) + (sv(r.l.powt) ? ' × ' + esc(TL.setReps(r.l)) : '') + '</td><td><b>' + pl(r.l.vbt_ms) + '</b></td><td>' + (nf(r.l.vbt_peak) > 0 ? pl(r.l.vbt_peak) : '–') + '</td><td>' + (nf(r.l.wysokosc_cm) > 0 ? pl(r.l.wysokosc_cm) + ' cm' : '–') + '</td><td>' +
      (r.l.film_link ? '<a href="' + esc(r.l.film_link) + '" target="_blank" rel="noopener">film</a>' : '') + (sv(r.l.notatka_trenera) ? ' <span class="muted" title="' + esc(sv(r.l.notatka_trenera)) + '">' + ik('edit') + '</span>' : '') + '</td></tr>').join('') + '</tbody></table></div></div>';
}
function speedChart(pts, what){
  if (pts.length < 2) return '<p class="muted">' + (pts.length ? 'Jeden pomiar: ' + pl(pts[0].v) + ' m/s (' + esc(dm(pts[0].date)) + '). Wykres od drugiego.' : '') + '</p>';
  const w = 360, h = 150, vs = pts.map(p => p.v), mx = Math.max(...vs), mn = Math.min(...vs);
  const X = i => 20 + i * (w - 40) / (pts.length - 1), Y = v => h - 26 - (v - mn) / (mx - mn || 1) * (h - 60), last = pts[pts.length - 1];
  return '<svg class="ch" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(what) + ' w kolejnych dniach"><polyline fill="none" stroke="var(--primary)" stroke-width="2.5" points="' + pts.map((p, i) => X(i).toFixed(1) + ',' + Y(p.v).toFixed(1)).join(' ') + '"/>' +
    pts.map((p, i) => '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="3" fill="var(--primary)"/>').join('') +
    '<text x="' + (w - 20) + '" y="' + Math.max(12, Y(last.v) - 10).toFixed(1) + '" text-anchor="end">' + pl(last.v) + ' m/s</text>' +
    '<text x="20" y="' + (h - 6) + '">' + esc(dm(pts[0].date)) + '</text><text x="' + (w - 20) + '" y="' + (h - 6) + '" text-anchor="end">' + esc(dm(last.date)) + '</text></svg>';
}
/** kilka torów na jednym rysunku (cm od startu, poziom ×2 jak TL.pathSVG): najstarszy blady, najnowszy akcentem */
function pathsSVG(list){
  if (!list.length) return '<p class="muted">Tor pojawi się po pierwszej analizie z filmu.</p>';
  const all = [].concat(...list.map(q => q.p)), xs = all.map(p => p[0] * 2), ys = all.map(p => p[1]);
  const pad = 22, minx = Math.min(...xs, -10), maxx = Math.max(...xs, 10), miny = Math.min(...ys), maxy = Math.max(...ys), H = 240;
  const sc = (H - 2 * pad) / Math.max(1, maxy - miny), W = Math.max(200, Math.min(340, (maxx - minx) * sc + 2 * pad + 30)), cx = W / 2 - ((minx + maxx) / 2) * sc;
  const X = v => cx + v * sc, Y = v => H - pad - (v - miny) * sc;
  const tr = list.map((q, i) => { const last = i === list.length - 1;
    return '<path d="' + q.p.map((p, k) => (k ? 'L' : 'M') + X(p[0] * 2).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join('') + '" fill="none" stroke="' + (last ? 'var(--accent)' : 'var(--ink-2)') + '" stroke-opacity="' + (last ? 1 : (0.25 + 0.5 * i / Math.max(1, list.length - 1)).toFixed(2)) + '" stroke-width="' + (last ? 2.5 : 1.6) + '" stroke-linejoin="round" stroke-linecap="round"/>'; }).join('');
  return '<svg class="path" viewBox="0 0 ' + W.toFixed(0) + ' ' + H + '" role="img" aria-label="Tory sztangi z ' + list.length + ' ostatnich analiz" style="max-width:' + W.toFixed(0) + 'px">' +
    '<line class="plumb" x1="' + X(0).toFixed(1) + '" x2="' + X(0).toFixed(1) + '" y1="' + (pad - 6) + '" y2="' + (H - pad + 4) + '"/>' + tr +
    '<text class="axis" x="' + (X(0) + 4).toFixed(1) + '" y="' + (H - 6) + '">pion startu · poziom ×2</text></svg>' +
    '<p class="hint wgleg">' + list.map((q, i) => (i === list.length - 1 ? '<b>' : '') + esc(dm(q.date)) + (q.kg !== null ? ' ' + pl(q.kg) + ' kg' : '') + (i === list.length - 1 ? '</b>' : '')).join(' · ') + '</p>';
}

/* ---------- autozapis szkiców (3.12.2026, docs/zmiany/2026-12-03-autozapis-szkicow.md) ----------
 * Niezapisany tekst z pól panelu (komentarz sesji i filmu, wnioski, blok, „Edytuj” w Planie, następny blok, edytor jednostki)
 * leży w sessionStorage tej karty: przetrwa odświeżenie i wyrzucenie karty z pamięci iPada, znika po zamknięciu karty,
 * po zapisie, po „Anuluj” / „Odrzuć szkic” i przy wylogowaniu. localStorage zostaje bez danych klientów.
 * Stan pól dalej w obiektach w pamięci strony (KD, KF, PN, BD, PD, NB, KE); DR_KINDS mówi, co z nich zachować.
 * Zapis przy każdym wpisaniu (Safari na iPhonie i iPadzie nie zna pytania przed zamknięciem strony) i co 1,5 s (przyciski). */
const DR_KEY = 'tr_szkice', DR_H = 24;
let DR = {}, DRKE = null, DR_ON = false;
try { DR = TL.draftPrune(JSON.parse(sessionStorage.getItem(DR_KEY) || '{}'), Date.now(), DR_H); } catch (e) { DR = {}; }
const DR_KINDS = {
  kd: { o: KD, pick: st => !st.ok && TL.draftText(st.text, '') !== null ? { text: st.text } : null, put: v => ({ text: v.text, edit: true }) },
  kf: { o: KF, pick: st => !st.busy && TL.draftText(st.text, '') !== null ? { text: st.text } : null, put: v => ({ text: v.text }) },
  pn: { o: PN, pick: st => !st.busy && TL.draftText(st.text, '') !== null ? { text: st.text } : null, put: v => ({ text: v.text }) },
  bd: { o: BD, pick: st => !st.ok && (TL.draftText(st.w, '') !== null || TL.draftText(st.k, '') !== null) ? { w: st.w, k: st.k, ai: !!st.ai } : null, put: v => Object.assign({ edit: true }, v) },
  pd: { o: PD, pick: st => st.edit && (Object.keys(st.v || {}).some(n => Object.keys(st.v[n]).length) || st.unote !== undefined) ? { v: st.v, unote: st.unote, next: !!st.next } : null,
    put: v => Object.assign({ edit: true }, v) },
  nb: { o: NB, pick: st => !st.done && (st.draft || TL.draftText(st.hint, '') !== null) ? { weeks: st.weeks, start: st.start, hint: st.hint, draft: st.draft, fix: st.fix } : null, put: v => Object.assign({}, v) }
};
const drHm = at => { const d = new Date(at); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); };
/** szkic przywrócony po odświeżeniu, a jest już taki sam jak zapisany (np. zapis doszedł tuż przed odświeżeniem) = bez szkicu */
function drSame(o, k, txt, saved){
  const st = o[k]; if (!st || !st.rs) return;
  const a = [].concat(txt(st)), b = [].concat(saved);
  if (a.every((t, i) => t === undefined || TL.draftText(t, b[i]) === null)) delete o[k];
}
const drMark = id => '<p class="dft" data-dr="' + esc(id) + '">' + (DR[id] ? '✓ Szkic zachowany w tej karcie · ' + drHm(DR[id].at) : '') + '</p>';
const drBan = (id, st, what) => !st || !st.rs ? '' : '<div class="rst" role="status"><span class="t"><b>Przywrócono ' + esc(what) + '</b>z ' + drHm(st.rs) +
  ', sprzed odświeżenia strony. Klient nic nie widzi, dopóki nie zapiszesz.</span><button class="b q" type="button" data-drx="' + esc(id) + '">' + ik('trash') + ' Odrzuć szkic</button></div>';
function drCur(){
  const cur = {};
  Object.keys(DR_KINDS).forEach(n => { const d = DR_KINDS[n]; Object.keys(d.o).forEach(k => { const v = d.o[k] && d.pick(d.o[k]); if (v) cur[n + '|' + k] = v; }); });
  if (KE && keChanges()) cur['ke|' + KE.k] = Object.assign({}, KE, { busy: false, err: '', sel: {}, q: '' });
  else if (!KE && DRKE) cur[DRKE.id] = DRKE.v;
  return cur;
}
function drSync(){
  if (!DR_ON) return;
  const nx = TL.draftMerge(DR, drCur(), Date.now()), j = JSON.stringify(nx);
  if (j === JSON.stringify(DR)) return;
  DR = nx;
  try { if (Object.keys(DR).length) sessionStorage.setItem(DR_KEY, j); else sessionStorage.removeItem(DR_KEY); } catch (e) {}
  document.querySelectorAll('.dft[data-dr]').forEach(p => { const e = DR[p.dataset.dr], t = e ? '✓ Szkic zachowany w tej karcie · ' + drHm(e.at) : ''; if (p.textContent !== t) p.textContent = t; });
}
/** po zalogowaniu (raz na kartę): szkice z sessionStorage wracają do stanu pól, z oznaczeniem rs = chwila zapisu */
function drLoad(){
  if (DR_ON) return; DR_ON = true;
  Object.keys(DR).forEach(id => { const i = id.indexOf('|'), n = id.slice(0, i), k = id.slice(i + 1), e = DR[id];
    if (n === 'ke') { if (!DRKE || e.at > DRKE.at) DRKE = { id, k, v: e.v, at: e.at }; return; }
    const d = DR_KINDS[n]; if (d && !d.o[k]) d.o[k] = Object.assign(d.put(e.v), { rs: e.at }); });
}
function drClear(){
  Object.keys(DR_KINDS).forEach(n => { const o = DR_KINDS[n].o; Object.keys(o).forEach(k => delete o[k]); });
  KE = null; DRKE = null; DR = {};
  try { sessionStorage.removeItem(DR_KEY); } catch (e) {}
}
/** edytor jednostki: okno zamyka się przy odświeżeniu, więc w Kalendarzu i siatce Planu pasek „Wróć do edycji” */
function drKeHtml(){
  if (KE || !DRKE) return '';
  const j = KLIST.findIndex(u => kKey(u) === DRKE.k), u = KLIST[j]; if (!u) return '';
  return '<div class="kmsg ask drk" role="status"><span><b>Niezapisane zmiany jednostki</b> ' + esc(u.name + ' · ' + u.day + (u.title ? ' ' + u.title : '') + (u.date ? ' (' + dowDm(u.date) + ')' : '')) +
    ' z ' + drHm(DRKE.at) + ', sprzed odświeżenia strony.</span><button type="button" class="b p" data-drke="' + j + '">Wróć do edycji</button><button type="button" class="b q" data-drx="' + esc(DRKE.id) + '">Odrzuć</button></div>';
}
const drBare = items => JSON.stringify((items || []).map(x => { const o = Object.assign({}, x); delete o.uid; return o; }));
document.addEventListener('click', async e => {
  const x = e.target.closest('[data-drx]');
  if (x) {
    const id = x.dataset.drx, i = id.indexOf('|'), n = id.slice(0, i), k = id.slice(i + 1);
    if (n === 'ke') DRKE = null; else if (DR_KINDS[n]) delete DR_KINDS[n].o[k];
    drSync(); const y = window.scrollY; route(); window.scrollTo(0, y); return;
  }
  const g = e.target.closest('[data-drke]'); if (!g || !DRKE) return;
  const u = KLIST[+g.dataset.drke], d = DRKE; if (!u) return;
  await kwOpen(+g.dataset.drke); if (!KW || KW.k !== kKey(u) || !CK[u.id]) return;
  keStart(u);                                                     // plan zmienił się od szkicu (inne urządzenie, Claude) = szkicu nie wstawiamy
  if (drBare(KE.orig) !== drBare(d.v.orig) || KE.date0 !== d.v.date0 || KE.unote0 !== d.v.unote0) {
    DRKE = null; KMSG = { err: 'Plan tej jednostki zmienił się od szkicu, więc szkic odrzucony. Poniżej aktualny plan.' };
  } else {
    KE = Object.assign({}, d.v, { busy: false, err: '', sel: {}, q: '' }); DRKE = null;
    KE_UID = Math.max(KE_UID, ...KE.items.concat(KE.orig).map(it => it.uid || 0));
  }
  document.querySelectorAll('.drk').forEach(x => x.remove());
  keDraw(); kMsgDraw(); drSync();
});
document.addEventListener('input', () => drSync());
document.addEventListener('change', () => drSync());
document.addEventListener('click', () => setTimeout(drSync, 0));
document.addEventListener('visibilitychange', () => drSync());
window.addEventListener('pagehide', () => drSync());
setInterval(drSync, 1500);
