'use strict';
/* Prowadzenie pary (docs/zmiany/2026-11-29-prowadz-para.md): para.html?a=<klient>&b=<klient>[&ja=<tydzień>|<jednostka>&jb=…][&d=<klienci z dziś>].
   Każdy klient = osobna ramka z aplikacją w trybie „Prowadź” (./?prowadz=<id>), więc pamięć, kolejka offline i zapisy są takie jak przy jednym kliencie.
   Ramka zgłasza przez postMessage: name, scale (RPE / RIR, '' = PROSTY), rest {end, total, name} | null, end (koniec przerwy), sets [zrobione, wszystkie], ex, auth = false.
   Pasek: zakładka na klienta (imię, przerwa albo bieżące ćwiczenie), „+ Druga osoba” (wybór z trKlienci), „✕ Wyjdź”.
   Koniec przerwy klienta w tle = zakładka miga i dymek „… · koniec przerwy” z „Przełącz”. Panel trenera nie trzyma danych klientów, tu też nie. */
const $ = s => document.querySelector(s);
const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ID = v => { v = String(v || '').trim().toLowerCase(); return /^[\w.-]{1,40}$/.test(v) ? v : ''; };
const Q = new URLSearchParams(location.search);
const TODAY = (Q.get('d') || '').split(',').map(ID).filter(Boolean);
const P = [];          // [{id, j, name, rest, due, sets, ex, auth, f: ramka}]
let ACT = 0, ASK = -1, CLI = null, FAB = false;   // FAB = rozwinięty pływający przycisk (obok siebie)
/* „Obok siebie” (poziom, ≥ 1024 px, dwie osoby): obie ramki naraz, każda w połowie ekranu (układ jak na telefonie); wybór w localStorage para_obok */
const SIDE_MQ = matchMedia('(min-width: 1024px)');
let SIDE_ON = (() => { try { return localStorage.getItem('para_obok') !== '0'; } catch (e) { return true; } })();
const side = () => SIDE_ON && SIDE_MQ.matches && P.length === 2;   // ACT = widoczny klient, ASK = zakładka czekająca na drugie dotknięcie ✕, CLI = lista klientów do wyboru

/** bilet trenera z panelu (tr_tok), ważny jeszcze co najmniej minutę (jak liveTok w app.js) */
function tok(){
  try { const t = localStorage.getItem('tr_tok') || '', p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return p.exp * 1000 > Date.now() + 60e3 ? t : ''; } catch (e) { return ''; }
}
const loginHref = () => 'trener.html#para/' + P.map(p => encodeURIComponent(p.id)).join('/');
const fmt = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

function add(id, j){
  if (!id || P.some(p => p.id === id) || P.length >= 2) return;
  const f = document.createElement('iframe');
  f.src = './?prowadz=' + encodeURIComponent(id) + (j ? '&j=' + encodeURIComponent(j) : '');
  f.title = 'Prowadzisz · ' + id;
  f.setAttribute('allow', 'screen-wake-lock; autoplay');
  $('#pf').appendChild(f);
  P.push({ id, j, name: '', rest: null, due: false, sets: null, ex: '', auth: true, scale: '', f });
  url();
}
function drop(i){
  const p = P[i]; if (!p) return;
  p.f.remove(); P.splice(i, 1); ASK = -1;
  ACT = Math.min(ACT, P.length - 1);
  if (!P.length) { location.href = 'trener.html#dzis'; return; }
  url(); show(ACT);
}
/** adres = obecny skład pary (odświeżenie strony i powrót po logowaniu wracają do tych samych osób) */
function url(){
  const q = P.map((p, i) => ['a', 'b'][i] + '=' + encodeURIComponent(p.id)).concat(TODAY.length ? ['d=' + TODAY.map(encodeURIComponent).join(',')] : []);
  try { history.replaceState(null, '', 'para.html' + (q.length ? '?' + q.join('&') : '')); } catch (e) {}
}
function show(i){
  ACT = i; ASK = -1;
  const sd = side(); document.body.classList.toggle('side', sd);
  P.forEach((p, k) => { const on = sd || k === i; p.f.classList.toggle('off', !on); if (on) p.f.removeAttribute('inert'); else p.f.setAttribute('inert', ''); });
  if (P[i]) { P[i].due = false; try { P[i].f.focus(); } catch (e) {} }
  sideSync(); draw();
}
/** obok siebie: ramki dostają {side} (zwarty układ z imieniem w nagłówku), a pasek pary staje się wąskim paskiem z boku bez zakładek */
function sideSync(){
  const sd = side();
  P.forEach(p => { if (p.sd === sd) return; try { p.f.contentWindow.postMessage({ side: sd }, location.origin); p.sd = sd; } catch (e) {} });
}

function sub(p){
  if (!p.auth) return { t: 'zaloguj się ponownie', c: '' };
  if (p.due) return { t: 'koniec przerwy', c: 'teraz' };
  if (p.rest) { const left = (p.rest.end - Date.now()) / 1000; if (left > 0) return { t: 'przerwa · ' + (p.rest.name || ''), c: fmt(left) }; }
  return { t: [p.ex, p.sets ? p.sets[0] + '/' + p.sets[1] + ' serii' : ''].filter(Boolean).join(' · ') || 'wczytuję…', c: '' };
}
function draw(){
  const bar = $('#pb');
  if (!side()) FAB = false;
  bar.innerHTML = (side() ? `<button type="button" class="pfab" id="p-fab" aria-expanded="${FAB}" aria-label="${FAB ? 'Zwiń opcje' : 'Opcje: skala, zakładki, wyjście'}">${ik(FAB ? 'close' : 'more')}</button>` : '') + P.map((p, i) => { const s = sub(p), rest = p.rest && p.rest.end > Date.now();
    return `<div class="pt ${i === ACT || side() ? 'on' : ''} ${rest ? 'rest' : ''} ${p.due ? 'due' : ''} ${ASK === i ? 'ask' : ''}" data-i="${i}" role="tab" tabindex="0" aria-selected="${i === ACT}">
      <span class="tx"><b>${esc(p.name || p.id)}</b><small>${esc(s.t)}</small></span>${s.c ? `<span class="clk">${esc(s.c)}</span>` : ''}
      ${P.length > 1 ? `<button type="button" class="x" data-x="${i}" aria-label="${ASK === i ? 'Potwierdź: zamknij' : 'Zamknij'} ${esc(p.name || p.id)}">${ASK === i ? 'Zamknąć?' : ik('close')}</button>` : ''}</div>`; }).join('') +
    (side() && SC() ? `<span class="psc" role="group" aria-label="Skala wysiłku u obu osób">${['RPE', 'RIR'].map(k => `<button type="button" data-sc="${k}" aria-pressed="${SC() === k}">${k}</button>`).join('')}</span>` : '') +
    (P.length < 2 ? '<button type="button" class="pa" id="p-add">' + ik('add') + ' <span>Druga osoba</span></button>' : '') +
    (P.length === 2 && SIDE_MQ.matches ? `<button type="button" class="pq" id="p-side" aria-pressed="${SIDE_ON}" aria-label="${SIDE_ON ? 'Pokaż jako zakładki' : 'Pokaż obok siebie'}">${SIDE_ON ? '<i aria-hidden="true">' + ik('tabs') + '</i> <span>Zakładki</span>' : '<i aria-hidden="true">' + ik('side') + '</i> <span>Obok siebie</span>'}</button>` : '') +
    '<a class="pq" id="p-out" href="trener.html#dzis" aria-label="Wyjdź z prowadzenia pary do panelu"><i aria-hidden="true">' + ik('close') + '</i> <span>Wyjdź</span></a>';
  bar.setAttribute('role', side() ? 'toolbar' : 'tablist'); bar.classList.toggle('rail', side()); bar.classList.toggle('open', side() && FAB);
  const due = P.findIndex((p, i) => p.due && i !== ACT), ban = $('#pban');
  ban.hidden = due < 0;
  if (due >= 0) { ban.innerHTML = `<span>${esc(P[due].name || P[due].id)} · koniec przerwy</span><button type="button" data-go="${due}">Przełącz ›</button>`; }
}
/** skala wysiłku obok siebie: jeden przełącznik dla obu ramek (ramki chowają własny, index.html body.emb); stan = pierwsza ramka, która ją zgłosiła */
const SC = () => (P.find(p => p.scale) || {}).scale || '';
function setScale(k){ P.forEach(p => { if (p.scale) { p.scale = k; try { p.f.contentWindow.postMessage({ scale: k }, location.origin); } catch (e) {} } }); draw(); }
/* zegar zakładek liczy się z chwili końca przerwy podanej przez ramkę (bez taktów ramki) */
setInterval(() => { if (P.some(p => p.rest)) draw(); }, 500);
SIDE_MQ.addEventListener('change', () => show(ACT));

document.addEventListener('click', e => {
  const x = e.target.closest('[data-x]');
  if (x) { const i = +x.dataset.x; if (ASK === i) drop(i); else { ASK = i; draw(); } return; }
  const g = e.target.closest('[data-go]'); if (g) return show(+g.dataset.go);
  const t = e.target.closest('.pt'); if (t) return show(+t.dataset.i);
  if (e.target.closest('#p-fab')) { FAB = !FAB; return draw(); }
  if (FAB && !e.target.closest('#pb')) { FAB = false; draw(); }
  const sc = e.target.closest('[data-sc]'); if (sc) return setScale(sc.dataset.sc);
  if (e.target.closest('#p-add')) return pick();
  if (e.target.closest('#p-side')) { FAB = false; SIDE_ON = !SIDE_ON; try { localStorage.setItem('para_obok', SIDE_ON ? '1' : '0'); } catch (x) {} return show(ACT); }
});
document.addEventListener('keydown', e => { const t = e.target.closest && e.target.closest('.pt'); if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); show(+t.dataset.i); } });

window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
  const i = P.findIndex(p => p.f.contentWindow === e.source && p.id === e.data.para); if (i < 0) return;
  const p = P[i], d = e.data;
  if (typeof d.name === 'string' && d.name) { p.name = d.name; p.f.title = 'Prowadzisz · ' + d.name; p.sd = undefined; sideSync(); }   // ramka gotowa: powtórz układ
  if ('rest' in d) { p.rest = d.rest && d.rest.end ? d.rest : null; if (p.rest) p.due = false; }
  if (d.end && i !== ACT && !side()) p.due = true;   // obok siebie: koniec przerwy widać i słychać w jego połowie
  if (Array.isArray(d.sets)) p.sets = d.sets;
  if (typeof d.ex === 'string') p.ex = d.ex;
  if (d.auth === false) p.auth = false;
  if (typeof d.scale === 'string') { const was = SC(); p.scale = d.scale; if (was && d.scale && d.scale !== was && side()) setScale(was); }   // druga ramka dostaje skalę z pierwszej
  draw();
});

/* wybór drugiej osoby: aktywni klienci z panelu (trKlienci), z „Dziś trenują” na górze */
async function pick(){
  const box = document.createElement('div'); box.id = 'pick'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'pick-t');
  box.innerHTML = '<div class="bx"><h2 id="pick-t">Druga osoba</h2><p>Ładuję listę klientów…</p><button type="button" class="cl" data-cl>Anuluj</button></div>';
  document.body.appendChild(box);
  const close = () => box.remove();
  box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-cl]')) { close(); if (!P.length) location.href = 'trener.html#dzis'; } });
  const t = tok();
  if (!t) { box.querySelector('p').innerHTML = 'Logowanie wygasło. <a href="' + esc(loginHref()) + '">Zaloguj się w panelu ›</a>'; return; }
  try {
    if (!CLI) {
      const r = await fetch(window.API_URL, { method: 'POST', redirect: 'follow', body: JSON.stringify({ fn: 'trKlienci', token: t, args: [] }) });
      const j = await r.json(); if (!j.ok) throw new Error(j.error || 'błąd serwera');
      CLI = (j.result || []).filter(c => c.on).map(c => ({ id: ID(c.id), name: String(c.name || c.id) })).filter(c => c.id);   // tylko id i imię: link z kluczem nie zostaje w pamięci strony
    }
    const ls = CLI.filter(c => !P.some(p => p.id === c.id)).sort((a, b) => (TODAY.includes(b.id) - TODAY.includes(a.id)) || a.name.localeCompare(b.name, 'pl'));
    box.querySelector('p').textContent = ls.length ? 'Kogo prowadzisz razem z ' + (P[0] ? P[0].name || P[0].id : '') + '?' : 'Nie ma innych aktywnych klientów.';
    box.querySelector('p').insertAdjacentHTML('afterend', '<div class="ls">' + ls.map(c => `<button type="button" data-pk="${esc(c.id)}">${esc(c.name)}${TODAY.includes(c.id) ? '<i>dziś</i>' : ''}</button>`).join('') + '</div>');
    box.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { close(); add(b.dataset.pk, ''); show(P.length - 1); });
    const f = box.querySelector('[data-pk]'); if (f) f.focus();
  } catch (e) {
    const m = String(e.message || e);
    box.querySelector('p').innerHTML = /^Logowanie: /.test(m) ? 'Logowanie wygasło. <a href="' + esc(loginHref()) + '">Zaloguj się w panelu ›</a>' : '<span class="err">Nie udało się wczytać klientów: ' + esc(m) + '</span>';
  }
}

/* ekran nie gaśnie, póki para jest otwarta (ramki też proszą, gdy przeglądarka pozwala) */
let WL = null;
function wake(){ if (WL || !navigator.wakeLock || document.hidden) return; navigator.wakeLock.request('screen').then(l => { WL = l; l.addEventListener('release', () => { WL = null; }); }).catch(() => {}); }
document.addEventListener('pointerdown', wake, { passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
document.addEventListener('gesturestart', e => e.preventDefault());

add(ID(Q.get('a')), Q.get('ja') || '');
add(ID(Q.get('b')), Q.get('jb') || '');
show(0);
if (!P.length) pick();
