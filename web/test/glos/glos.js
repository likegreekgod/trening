// Strona testowa omówienia głosem (docs/zmiany/2026-12-04-test-glosu.md): nie jest częścią aplikacji ani panelu
// i nie ma jej w SHELL w sw.js. Zegarem odtwarzania jest głos, ruchy filmu idą za nim.
{
const $ = id => document.getElementById(id);
const V = $('v'), CV = $('cv'), STAGE = $('stage'), X = CV.getContext('2d');
const now = () => performance.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const fmtS = s => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return m + ':' + String(Math.floor(s % 60)).padStart(2, '0'); };
const fmtF = s => (s || 0).toFixed(2).replace('.', ',') + ' s';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const note = (el, txt, k) => { el.innerHTML = txt ? '<p class="note ' + (k || '') + '">' + esc(txt) + '</p>' : ''; };
const FPS = 30, MAX_REC = 180;
const COLORS = ['#f0b54f', '#ee5a4a', '#62b07a'];

/* ---------- capabilities (strona działa też bez nich) ---------- */
let DB = null, AS = null, DL = null;
const cap = n => (window.claude && window.claude.use) ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
cap('db').then(d => { DB = d; listRecs(); listRes(); $('w-saved').hidden = !d; if (!d) { $('r-save').hidden = true; $('w-info').textContent = 'Wyniki pojawią się po nagraniu albo po odtworzeniu omówienia. Skopiuj je i wklej w wątku.'; } });
cap('assets').then(a => { AS = a; });
cap('downloads').then(d => { DL = d; });

/* ---------- urządzenie ---------- */
const UA = navigator.userAgent;
const dev = () => {
  const ipad = /iPad/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
  const ios = (UA.match(/OS (\d+)_(\d+)/) || []).slice(1).join('.');
  const saf = (UA.match(/Version\/([\d.]+)/) || [])[1];
  const and = /Android/.test(UA), wv = and && (/; wv\)/.test(UA) || /Version\/[\d.]+ Chrome/.test(UA));
  const br = wv ? ' · przeglądarka w aplikacji' : /CriOS\/(\d+)|Chrome\/(\d+)/.test(UA) ? ' · Chrome ' + (RegExp.$1 || RegExp.$2) : saf ? ' · Safari ' + saf : '';
  return (ipad ? 'iPad' : /iPhone/.test(UA) ? 'iPhone' : and ? 'Android' : 'komputer') + (ios ? ' iOS ' + ios : '') + br;
};

/* ---------- film ---------- */
let FILM = { name: 'film-testowy', size: 0 }, SRC = 'blob', filmUrl = null;
async function loadFilm(mode) {
  SRC = mode; $('load').hidden = false;
  if (filmUrl) { URL.revokeObjectURL(filmUrl); filmUrl = null; }
  if (mode === 'url') { V.src = 'film.mp4'; FILM = { name: 'film-testowy', size: 0 }; }
  else {
    try {
      const r = await fetch('film.mp4');
      const tot = +r.headers.get('content-length') || 0; const rd = r.body.getReader(); const parts = []; let got = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; $('load').textContent = 'Wczytuję film… ' + Math.round(got / 1024) + (tot ? ' z ' + Math.round(tot / 1024) : '') + ' KB'; }
      const b = new Blob(parts, { type: 'video/mp4' }); filmUrl = URL.createObjectURL(b); V.src = filmUrl; FILM = { name: 'film-testowy', size: b.size };
    } catch (e) { V.src = 'film.mp4'; SRC = 'url'; }
  }
  V.load();
}
V.addEventListener('loadeddata', () => { $('load').hidden = true; $('c-sc').max = V.duration || 24; });
V.addEventListener('error', () => { $('load').hidden = false; $('load').textContent = 'Film się nie wczytał (' + (V.error && V.error.code) + ')'; });
loadFilm('blob');
$('f-own').onchange = e => { const f = e.target.files[0]; if (!f) return; if (filmUrl) URL.revokeObjectURL(filmUrl); filmUrl = URL.createObjectURL(f); V.src = filmUrl; FILM = { name: f.name, size: f.size }; SRC = 'blob'; V.load(); };
$('f-def').onclick = () => loadFilm('blob');

/* ---------- rysowanie ---------- */
let strokes = [];          // {c, w, p:[[x,y,dt]], n (ile punktów widać)}
let drawOn = false, cur = null;
function fit() { const r = STAGE.getBoundingClientRect(), d = devicePixelRatio || 1; CV.width = Math.round(r.width * d); CV.height = Math.round(r.height * d); redraw(); }
const roStage = new ResizeObserver(fit); roStage.observe(STAGE);
function redraw() {
  X.clearRect(0, 0, CV.width, CV.height); X.lineCap = X.lineJoin = 'round';
  for (const s of strokes) {
    const n = s.n == null ? s.p.length : s.n; if (n < 1) continue;
    X.strokeStyle = s.c; X.lineWidth = s.w * CV.width; X.beginPath();
    for (let i = 0; i < n; i++) { const [x, y] = s.p[i]; i ? X.lineTo(x * CV.width, y * CV.height) : X.moveTo(x * CV.width, y * CV.height); }
    if (n === 1) X.lineTo(s.p[0][0] * CV.width + .5, s.p[0][1] * CV.height);
    X.stroke();
  }
}
const ptOf = e => { const r = CV.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; };
CV.addEventListener('pointerdown', e => {
  if (!drawOn || PLAY) return; e.preventDefault(); CV.setPointerCapture(e.pointerId);
  cur = { t0: now(), t: REC ? clock() : 0, at: V.currentTime, c: COLORS[strokes.length % COLORS.length], w: 0.006, p: [[...ptOf(e), 0]] };
  strokes.push(cur); redraw();
});
CV.addEventListener('pointermove', e => {
  if (!cur) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
  for (const q of evs) cur.p.push([...ptOf(q), +((now() - cur.t0) / 1000).toFixed(3)]);
  redraw();
});
const endStroke = () => { if (!cur) return; if (REC) log({ t: cur.t, k: 'line', at: +cur.at.toFixed(3), c: cur.c, w: cur.w, p: cur.p }); delete cur.t0; cur = null; };
CV.addEventListener('pointerup', endStroke); CV.addEventListener('pointercancel', endStroke);

/* ---------- sterowanie filmem (te same ruchy idą do scenariusza) ---------- */
const rnd = x => +(+x).toFixed(3);
function act(k, a) {
  if (PLAY) return;
  if (k === 'play') { V.play().catch(() => {}); log({ k, at: rnd(V.currentTime), r: V.playbackRate }); }
  if (k === 'pause') { V.pause(); log({ k, at: rnd(V.currentTime) }); }
  if (k === 'seek') { const to = Math.min(Math.max(0, a), (V.duration || 24) - 0.01); V.currentTime = to; log({ k, at: rnd(to) }); }
  if (k === 'rate') { V.playbackRate = a; log({ k, r: a, at: rnd(V.currentTime) }); setRateBtns(a); }
  if (k === 'clear') { strokes = []; redraw(); log({ k }); }
}
function setRateBtns(r) { for (const b of $('c-rate').children) b.classList.toggle('on', +b.dataset.r === r); }
$('c-play').onclick = () => act(V.paused ? 'play' : 'pause');
$('c-fb').onclick = () => { if (!V.paused) act('pause'); act('seek', V.currentTime - 1 / FPS); };
$('c-ff').onclick = () => { if (!V.paused) act('pause'); act('seek', V.currentTime + 1 / FPS); };
$('c-b2').onclick = () => act('seek', V.currentTime - 2);
$('c-f2').onclick = () => act('seek', V.currentTime + 2);
for (const b of $('c-rate').children) b.onclick = () => act('rate', +b.dataset.r);
$('c-draw').onclick = () => { drawOn = !drawOn; $('c-draw').classList.toggle('on', drawOn); STAGE.classList.toggle('draw', drawOn); };
$('c-clr').onclick = () => act('clear');
let scT = 0;
$('c-sc').addEventListener('input', e => { if (PLAY) return; const t = now(); if (t - scT > 120) { scT = t; act('seek', +e.target.value); } });
$('c-sc').addEventListener('change', e => act('seek', +e.target.value));
V.addEventListener('play', () => { $('c-play').textContent = '❚❚'; });
V.addEventListener('pause', () => {
  $('c-play').textContent = '▶';
  if (REC && V.ended && !PLAY) log({ k: 'pause', at: rnd(V.currentTime) }); // film doszedł do końca sam
});
V.addEventListener('timeupdate', () => { if (!PLAY && document.activeElement !== $('c-sc')) $('c-sc').value = V.currentTime; });
(function badge() { $('b-film').textContent = fmtF(V.currentTime); requestAnimationFrame(badge); })();

/* ---------- nagrywanie ---------- */
let REC = null, LAST = null;
const clock = () => REC ? (now() - REC.t0) / 1000 : 0;
function log(e) {
  if (!REC) return;
  if (e.t == null) e.t = clock();
  e.t = rnd(e.t); REC.ev.push(e);
  const li = document.createElement('li');
  li.textContent = fmtF(e.t).padStart(8) + '  ' + ({ play: '▶ start', pause: '❚❚ stop', seek: '↦ przewiń', rate: 'tempo', line: '✎ rysunek', clear: 'wyczyść', mark: '◆ znacznik', sync: '' }[e.k] || e.k) + (e.at != null ? ' @ ' + fmtF(e.at) : '') + (e.r != null ? ' ' + e.r + '×' : '');
  if (e.k !== 'sync') { $('r-evl').prepend(li); }
}
function pickMime() {
  if (!window.MediaRecorder) return null;
  for (const m of ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm']) if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) return m;
  return '';
}
$('r-go').onclick = () => REC ? stopRec() : startRec();
async function startRec() {
  if (PLAY) return;
  const R = REC = { t0: now(), ev: [], chunks: [], mic: false, m: { ua: dev() } };
  strokes = []; redraw(); $('r-evl').innerHTML = ''; note($('r-msg'), ''); $('r-done').hidden = true;
  const call = now();
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: true });
    R.m.micMs = Math.round(now() - call);
    const mime = pickMime();
    if (mime === null) throw Object.assign(new Error('brak MediaRecorder'), { name: 'NoMediaRecorder' });
    const mr = new MediaRecorder(st, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : {});
    R.st = st; R.mr = mr; R.mic = true; R.m.mimeAsk = mime || '(domyślny)';
    mr.ondataavailable = e => { if (e.data && e.data.size) { R.chunks.push(e.data); if (R.m.firstChunkMs == null) R.m.firstChunkMs = Math.round(now() - R.t0); } };
    mr.onstart = () => { R.m.startEvtMs = Math.round(now() - R.t0); };
    mr.onerror = e => { R.m.err = (e.error && e.error.name) || 'error'; };
    R.t0 = now(); mr.start(1000);
    meterOn(st);
  } catch (e) {
    R.mic = false; R.t0 = now(); R.m.micErr = e.name + (e.message ? ': ' + e.message : '');
    note($('r-msg'), 'Mikrofon niedostępny (' + R.m.micErr + '). Nagrywam same ruchy filmu, a zamiast głosu będzie tykanie co 1 s, więc zgranie na iPhonie da się sprawdzić i tak.', 'bad');
  }
  log({ t: 0, k: 'state', at: rnd(V.currentTime), r: V.playbackRate, play: !V.paused });
  R.sync = setInterval(() => { if (!V.paused && !V.seeking) log({ k: 'sync', at: rnd(V.currentTime) }); }, 1000);
  $('r-go').textContent = '■ Zakończ'; $('r-go').classList.remove('rec'); $('r-mark').disabled = false;
  $('badge').insertAdjacentHTML('afterbegin', '<span class="dot" id="b-dot"></span>');
  R.tick = setInterval(() => { $('r-clock').textContent = fmtS(clock()); if (clock() >= MAX_REC) stopRec(); }, 200);
}
$('r-mark').addEventListener('pointerdown', () => { if (!REC) return; log({ k: 'mark' }); flash(); });
let meterCtx = null;
function meterOn(st) {
  try {
    meterCtx = new (window.AudioContext || window.webkitAudioContext)();
    const an = meterCtx.createAnalyser(); an.fftSize = 512; meterCtx.createMediaStreamSource(st).connect(an);
    const buf = new Float32Array(an.fftSize);
    (function f() { if (!REC) { $('r-lvl').style.width = '0'; return; } an.getFloatTimeDomainData(buf); let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x)); $('r-lvl').style.width = Math.min(100, m * 140) + '%'; requestAnimationFrame(f); })();
  } catch (e) { }
}
async function stopRec() {
  const R = REC; if (!R) return;
  clearInterval(R.sync); clearInterval(R.tick);
  R.m.wall = rnd(clock()); REC = null;
  $('r-go').textContent = '● Nagrywaj'; $('r-go').classList.add('rec'); $('r-mark').disabled = true;
  const dot = $('b-dot'); if (dot) dot.remove();
  note($('r-msg'), 'Zamykam nagranie…', 'ok');
  let blob;
  if (R.mic) {
    const t = now(); let fired = false;
    const stopped = new Promise(res => { R.mr.addEventListener('stop', () => { fired = true; res(); }, { once: true }); });
    try { R.mr.stop(); } catch (e) { }
    await Promise.race([stopped, sleep(2000)]);
    R.m.stopFired = fired; R.m.stopMs = Math.round(now() - t);
    R.st.getTracks().forEach(x => x.stop());
    if (meterCtx) { meterCtx.close().catch(() => {}); meterCtx = null; }
    blob = new Blob(R.chunks, { type: (R.mr.mimeType || R.m.mimeAsk || 'audio/mp4').split(';')[0] });
    R.m.chunks = R.chunks.length;
  } else blob = ticks(R.m.wall + 0.5);
  R.m.adur = rnd(await durOf(blob));
  if (R.mic) R.m.offsets = await markOffsets(blob, R.ev);
  LAST = { v: 1, id: 'n' + Date.now().toString(36), at: new Date().toISOString(), film: { ...FILM, dur: rnd(V.duration || 0) }, mic: R.mic, mime: blob.type, size: blob.size, ev: R.ev, m: R.m };
  LAST.blob = blob;
  note($('r-msg'), '');
  showRecSummary();
}
function showRecSummary() {
  const L = LAST, m = L.m, offs = (m.offsets || []).filter(x => x != null);
  const kv = [
    ['Urządzenie', m.ua],
    ['Głos', L.mic ? 'mikrofon' : 'brak (tykanie) · ' + (m.micErr || '')],
    ['Format', L.mime + (L.mic ? ' (prośba: ' + m.mimeAsk + ')' : '')],
    ['Rozmiar', Math.round(L.size / 1024) + ' KB · ' + (L.size / 1024 / Math.max(1, m.adur) * 60 / 1024).toFixed(2).replace('.', ',') + ' MB/min'],
    ['Długość: zegar / plik', fmtF(m.wall) + ' / ' + fmtF(m.adur) + ' (różnica ' + Math.round((m.adur - m.wall) * 1000) + ' ms)'],
    ['Ruchy filmu', L.ev.filter(e => e.k !== 'sync').length + ' (+ ' + L.ev.filter(e => e.k === 'sync').length + ' kontrolnych)'],
  ];
  if (L.mic) kv.push(['Zgoda na mikrofon', m.micMs + ' ms'], ['Zdarzenie start', m.startEvtMs != null ? m.startEvtMs + ' ms' : 'nie przyszło'], ['Pierwszy kawałek', m.firstChunkMs != null ? m.firstChunkMs + ' ms' : '–'], ['Zdarzenie stop', m.stopFired ? 'tak, po ' + m.stopMs + ' ms' : 'NIE przyszło (złożone z kawałków)'], ['Znaczniki: głos później o', offs.length ? offs.map(x => Math.round(x * 1000) + ' ms').join(', ') : 'brak znaczników albo nie słychać stuknięcia']);
  $('r-kv').innerHTML = kv.map(([a, b]) => '<dt>' + esc(a) + '</dt><dd>' + esc(b) + '</dd>').join('');
  $('r-done').hidden = false; note($('r-smsg'), '');
  setResults(recText(L));
}
function recText(L) {
  const m = L.m, offs = (m.offsets || []).filter(x => x != null);
  return ['NAGRANIE ' + L.at, 'urządzenie: ' + m.ua, 'głos: ' + (L.mic ? 'mikrofon' : 'brak, tykanie (' + (m.micErr || '') + ')'), 'format: ' + L.mime + ' · ' + Math.round(L.size / 1024) + ' KB', 'zegar ' + fmtF(m.wall) + ' / plik ' + fmtF(m.adur) + ' (różnica ' + Math.round((m.adur - m.wall) * 1000) + ' ms)', 'start: zgoda ' + (m.micMs ?? '–') + ' ms, zdarzenie start ' + (m.startEvtMs ?? '–') + ' ms, 1. kawałek ' + (m.firstChunkMs ?? '–') + ' ms', 'stop: ' + (m.stopFired ? 'przyszło po ' + m.stopMs + ' ms' : (L.mic ? 'NIE przyszło' : '–')), 'znaczniki (głos później o): ' + (offs.length ? offs.map(x => Math.round(x * 1000) + ' ms').join(', ') : '–'), 'ruchy: ' + L.ev.filter(e => e.k !== 'sync').length + ', film ' + L.film.name].join('\n');
}
function durOf(blob) {
  return new Promise(res => {
    const a = new Audio(); let done = false; const fin = d => { if (!done) { done = true; URL.revokeObjectURL(a.src); res(d); } };
    a.preload = 'metadata'; a.src = URL.createObjectURL(blob);
    a.onloadedmetadata = () => { if (isFinite(a.duration)) fin(a.duration); else { a.currentTime = 1e7; a.ondurationchange = () => { if (isFinite(a.duration)) fin(a.duration); }; } };
    a.onerror = () => fin(NaN); setTimeout(() => fin(NaN), 5000);
  });
}
async function decode(blob) {
  const C = window.AudioContext || window.webkitAudioContext; const c = new C();
  try { const ab = await blob.arrayBuffer(); return await new Promise((res, rej) => { const p = c.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); }); }
  finally { c.close && c.close().catch(() => {}); }
}
// Stuknięcie w przycisk „Znacznik” słychać w mikrofonie: szukamy tego trzasku w nagraniu i liczymy, o ile głos jest przesunięty wobec zegara ruchów.
async function markOffsets(blob, ev) {
  const marks = ev.filter(e => e.k === 'mark'); if (!marks.length) return [];
  let buf; try { buf = await decode(blob); } catch (e) { return marks.map(() => null); }
  const d = buf.getChannelData(0), sr = buf.sampleRate;
  return marks.map(mk => {
    const a = Math.max(0, Math.floor((mk.t - 0.3) * sr)), b = Math.min(d.length, Math.floor((mk.t + 0.8) * sr)); if (b - a < sr * 0.2) return null;
    let mx = 0, sum = 0; for (let i = a; i < b; i++) { const v = Math.abs(d[i]); mx = Math.max(mx, v); sum += v * v; }
    const rms = Math.sqrt(sum / (b - a)); if (mx < 3 * rms || mx < 0.02) return null;
    for (let i = a; i < b; i++) if (Math.abs(d[i]) >= mx * 0.5) return rnd(i / sr - mk.t);
    return null;
  });
}
function ticks(dur) {   // WAV 8 kHz z tyknięciem co 1 s (co 5 s wyższe), gdy nie ma mikrofonu
  const sr = 8000, n = Math.ceil(dur * sr), b = new ArrayBuffer(44 + n * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const t = i / sr, s = Math.floor(t), ph = t - s, f = s % 5 ? 1000 : 1600; v.setInt16(44 + i * 2, ph < 0.05 ? Math.sin(2 * Math.PI * f * t) * 12000 : 0, true); }
  return new Blob([b], { type: 'audio/wav' });
}
function flash() { const f = $('flash'); f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 120); }

/* ---------- zapis i wczytanie nagrania ---------- */
const b64Of = blob => new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
const blobOf = (b64, type) => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return new Blob([u], { type }); };
async function packJson(L) { const { blob, ...rest } = L; return JSON.stringify({ ...rest, audio: await b64Of(blob) }); }
$('r-save').onclick = async () => {
  if (!LAST) return;
  if (!DB || !AS) { note($('r-smsg'), 'Ta strona nie ma tu dostępu do zapisu. Użyj „Pobierz plik” i przenieś go na iPhone’a (AirDrop), potem „Wczytaj plik .json”.', 'bad'); return; }
  $('r-save').disabled = true; note($('r-smsg'), 'Zapisuję…', 'ok');
  try {
    const json = await packJson(LAST);
    const up = await AS.upload(new Blob([json], { type: 'application/json' }), { type: 'application/json' });
    await DB.collection('nagrania').doc(LAST.id).set({ asset: up.id, at: LAST.at, dur: LAST.m.wall, mic: LAST.mic, mime: LAST.mime, size: LAST.size, ruchy: LAST.ev.filter(e => e.k !== 'sync').length, film: LAST.film.name, ua: LAST.m.ua, nagranie: recText(LAST) });
    note($('r-smsg'), 'Zapisane. Otwórz tę stronę na iPhonie, zakładka „2 · Odtwórz”.', 'ok'); listRecs();
  } catch (e) { note($('r-smsg'), 'Nie udało się zapisać (' + (e.code || e.message) + '). Zostaje „Pobierz plik”.', 'bad'); }
  $('r-save').disabled = false;
};
$('r-dl').onclick = async () => {
  if (!LAST) return; const json = await packJson(LAST), fn = 'omowienie-' + LAST.id + '.json';
  if (DL) { try { await DL.save({ filename: fn, data: json }); return; } catch (e) { if (e.code === 'cancelled' || e.code === 'declined') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = fn; a.click();
  note($('r-smsg'), 'Jeśli plik się nie pobrał, ta przeglądarka blokuje pobieranie w tym widoku.', '');
};
$('r-here').onclick = () => { if (!LAST) return; useRec(LAST); tab('play'); };
async function listRecs() {
  const ul = $('l-list');
  if (!DB) { ul.innerHTML = '<li class="muted">Lista zapisanych nagrań działa po otwarciu strony w Claude. Możesz wczytać plik.</li>'; return; }
  try {
    const s = await DB.collection('nagrania').orderBy('at', 'desc').limit(20).get();
    if (!s.docs.length) { ul.innerHTML = '<li class="muted">Jeszcze nic nie zapisano. Nagraj na iPadzie i dotknij „Zapisz dla iPhone\'a”.</li>'; return; }
    ul.innerHTML = s.docs.map(d => { const x = d.data(); return '<li><span><b>' + esc(new Date(x.at).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</b> · ' + esc(fmtS(x.dur)) + ' · ' + esc(x.ruchy) + ' ruchów<br><span class="muted">' + esc(x.ua || '') + (x.mic ? '' : ' · bez mikrofonu') + '</span></span><button class="btn" data-a="' + esc(x.asset) + '">Wybierz</button></li>'; }).join('');
    for (const b of ul.querySelectorAll('[data-a]')) b.onclick = () => fetchRec(b.dataset.a, b);
  } catch (e) { ul.innerHTML = '<li class="muted">Nie mogę odczytać listy (' + esc(e.code || e.message) + ').</li>'; }
}
$('l-ref').onclick = listRecs;
async function fetchRec(id, b) {
  b.disabled = true; b.textContent = 'Pobieram…';
  try { const r = await fetch('/_blob/' + id); if (!r.ok) throw new Error('HTTP ' + r.status); fromJson(await r.text()); b.textContent = 'Wybrane'; }
  catch (e) { b.textContent = 'Błąd'; note($('p-msg'), 'Nie pobrałem nagrania: ' + e.message, 'bad'); b.disabled = false; }
}
$('l-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { fromJson(await f.text()); } catch (er) { note($('p-msg'), 'To nie jest plik z tej strony.', 'bad'); } };
function fromJson(txt) { const o = JSON.parse(txt); if (!o.ev || !o.audio) throw new Error('zły plik'); o.blob = blobOf(o.audio, o.mime || 'audio/mp4'); delete o.audio; useRec(o); }

/* ---------- odtwarzanie ---------- */
const AU = new Audio(); AU.preload = 'auto'; AU.setAttribute('playsinline', '');
let SEL = null, PLAY = null, auUrl = null;
function useRec(L) {
  SEL = L; if (auUrl) URL.revokeObjectURL(auUrl); auUrl = URL.createObjectURL(L.blob); AU.src = auUrl; AU.load();
  const off = (L.m.offsets || []).filter(x => x != null);
  $('l-cur').textContent = 'Wybrane: ' + new Date(L.at).toLocaleString('pl-PL') + ' · ' + fmtS(L.m.wall) + ' · ' + L.ev.filter(e => e.k !== 'sync').length + ' ruchów' + (off.length ? ' · przesunięcie głosu ' + Math.round(med(off) * 1000) + ' ms' : '');
  $('p-go').disabled = false;
  note($('p-msg'), L.film.name !== FILM.name ? 'Nagranie było na filmie „' + L.film.name + '”, a teraz jest wczytany „' + FILM.name + '”. Wybierz ten sam film (zakładka 1, „Inny film”).' : '', 'bad');
  const s0 = L.ev[0]; V.pause(); V.currentTime = s0.at; V.playbackRate = s0.r || 1; strokes = []; redraw();
}
const med = a => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
const pct = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
for (const b of $('o-src').children) b.onclick = async () => { if (PLAY) return; for (const x of $('o-src').children) x.classList.toggle('on', x === b); await loadFilm(b.dataset.s); if (SEL) V.addEventListener('loadeddata', () => useRec(SEL), { once: true }); };

$('p-go').onclick = () => {
  if (!SEL || PLAY) return;
  const L = SEL, ev = L.ev, s0 = ev[0];
  const offs = (L.m.offsets || []).filter(x => x != null);
  const P = PLAY = { L, i: 1, lead: +$('o-lead').value / 1000, fix: $('o-fix').checked, off: $('o-off').checked && offs.length && Math.abs(med(offs)) < 0.6 ? med(offs) : 0,
    M: { at: s0.at, t: 0, play: s0.play, r: s0.r || 1 }, seeks: [], drift: [], model: [], late: [], fixes: 0, aSteps: [], lastA: -1, lastAT: 0, tap: now(), pend: null, strokesShown: 0 };
  strokes = []; redraw(); drawOn = false; STAGE.classList.remove('draw'); $('c-draw').classList.remove('on');
  lockCtl(true); $('p-go').disabled = true; $('p-stop').disabled = false; note($('p-msg'), '');
  AU.currentTime = 0;
  AU.addEventListener('playing', () => { P.audioStartMs = Math.round(now() - P.tap); }, { once: true });
  AU.play().catch(e => { note($('p-msg'), 'Głos nie ruszył: ' + e.name + '. Dotknij jeszcze raz.', 'bad'); finish(false); });
  V.playbackRate = P.M.r;
  if (P.M.play) V.play().catch(() => {});
  AU.onended = () => finish(true);
  requestAnimationFrame(tick);
};
$('p-stop').onclick = () => finish(true);
function lockCtl(on) { for (const b of $('ctl').querySelectorAll('button,input')) b.disabled = on; $('c-lock').hidden = !on; }
const expected = (M, c) => M.play ? M.at + (c - M.t) * M.r : M.at;
function doSeek(P, to, why) {
  to = Math.min(Math.max(0, to), (V.duration || 24) - 0.01);
  const s = { why, to, t0: now(), ms: null, frameMs: null, err: null };
  P.seeks.push(s); P.pend = s; V.currentTime = to;
  if (V.requestVideoFrameCallback) V.requestVideoFrameCallback((t, meta) => { s.frameMs = Math.round(now() - s.t0); if (V.paused) s.err = Math.round((meta.mediaTime - to) * 1000); });   // w trakcie grania film poszedł już dalej: trafienie liczymy tylko na stojącym
}
V.addEventListener('seeked', () => { const P = PLAY; if (!P || !P.pend) return; P.pend.ms = Math.round(now() - P.pend.t0); P.pend.got = V.currentTime; P.pend = null; });
function aClock(P) {   // zegar = głos; między odczytami currentTime dokładamy czas z performance.now()
  const a = AU.currentTime, t = now();
  if (a !== P.lastA) { if (P.lastA >= 0 && !AU.paused) P.aSteps.push(t - P.lastAT); P.lastA = a; P.lastAT = t; return a; }
  return AU.paused ? a : a + (t - P.lastAT) / 1000;
}
function tick() {
  const P = PLAY; if (!P) return;
  const a = aClock(P), c = a - P.off, ev = P.L.ev;
  while (P.i < ev.length) {
    const e = ev[P.i], seekLike = e.k === 'seek' || e.k === 'pause';
    if (c < e.t - (seekLike ? P.lead : 0)) break;
    P.i++;
    if (e.k !== 'line' && e.k !== 'sync') P.late.push(Math.round((c - e.t) * 1000));
    if (e.k === 'play') { P.M = { at: e.at, t: e.t, play: true, r: e.r || P.M.r }; V.playbackRate = P.M.r; if (Math.abs(V.currentTime - e.at) > 0.08) doSeek(P, e.at, 'play'); V.play().catch(() => {}); }
    else if (e.k === 'pause') { V.pause(); P.M = { at: e.at, t: e.t, play: false, r: P.M.r }; if (Math.abs(V.currentTime - e.at) > 0.5 / FPS) doSeek(P, e.at, 'pauza'); }
    else if (e.k === 'seek') { P.M = { at: e.at, t: e.t, play: P.M.play, r: P.M.r }; doSeek(P, e.at, 'przewiń'); }
    else if (e.k === 'rate') { P.M = { at: expected(P.M, e.t), t: e.t, play: P.M.play, r: e.r }; V.playbackRate = e.r; }
    else if (e.k === 'line') { strokes.push({ c: e.c, w: e.w, p: e.p, t: e.t, n: 0 }); }
    else if (e.k === 'clear') { strokes = []; redraw(); }
    else if (e.k === 'mark') flash();
    else if (e.k === 'sync') P.model.push(Math.round((e.at - expected(P.M, e.t)) * 1000));
  }
  let ch = false;
  for (const s of strokes) if (s.t != null) { let n = s.n; while (n < s.p.length && s.t + s.p[n][2] <= c) n++; if (n !== s.n) { s.n = n; ch = true; } }
  if (ch) redraw();
  let d = null;
  if (P.M.play && !V.seeking && !P.pend && c - P.M.t > 0.4 && !V.ended) {
    d = (V.currentTime - expected(P.M, c)) * 1000; P.drift.push(d);
    if (P.fix && Math.abs(d) > 150) { P.fixes++; doSeek(P, expected(P.M, c) + P.lead * P.M.r, 'korekta'); }
  } else if (!P.M.play && !V.seeking && !P.pend) d = (V.currentTime - P.M.at) * 1000;
  $('m-a').textContent = fmtS(a);
  if (d != null) $('m-d').textContent = (d >= 0 ? '+' : '−') + Math.abs(Math.round(d)) + ' ms';
  $('m-s').textContent = P.seeks.length + ' / ' + P.fixes;
  requestAnimationFrame(tick);
}
function finish(save) {
  const P = PLAY; if (!P) return; PLAY = null;
  AU.pause(); AU.onended = null; V.pause();
  for (const s of strokes) s.n = null; redraw();
  lockCtl(false); $('p-go').disabled = false; $('p-stop').disabled = true;
  const txt = playText(P); setResults(txt); tab('res');
  if (save && DB) DB.collection('wyniki').doc('w' + Date.now().toString(36)).set({ at: new Date().toISOString(), ua: dev(), nagranie: P.L.id, tekst: txt, liczby: P.sum }).then(() => { $('w-info').textContent = 'Wyniki zapisane. Claude może je odczytać; możesz też skopiować tekst.'; listRes(); }).catch(() => {});
}
const st3 = a => a.length ? Math.round(med(a)) + ' / ' + Math.round(pct(a, 0.9)) + ' / ' + Math.round(Math.max(...a)) + ' ms' : '–';
function playText(P) {
  const ok = P.seeks.filter(s => s.ms != null), abs = a => a.map(Math.abs);
  P.sum = { audioStartMs: P.audioStartMs ?? null, aStepMed: Math.round(med(P.aSteps)) || null, seeks: P.seeks.length, seekMed: Math.round(med(ok.map(s => s.ms))) || null, seekP90: Math.round(pct(ok.map(s => s.ms), .9)) || null, frameMed: Math.round(med(P.seeks.filter(s => s.frameMs != null).map(s => s.frameMs))) || null, driftMed: Math.round(med(abs(P.drift))) || 0, driftP90: Math.round(pct(abs(P.drift), .9)) || 0, driftMax: P.drift.length ? Math.round(Math.max(...abs(P.drift))) : 0, fixes: P.fixes, lead: P.lead * 1000, fix: P.fix, off: Math.round(P.off * 1000), src: SRC };
  return ['ODTWORZENIE ' + new Date().toLocaleString('pl-PL'),
    'urządzenie: ' + dev(),
    'ustawienia: film ' + (SRC === 'blob' ? 'wczytany w całości' : 'strumieniowo') + ', wyprzedzenie ' + P.lead * 1000 + ' ms, doganianie ' + (P.fix ? 'tak' : 'nie') + ', przesunięcie głosu ' + Math.round(P.off * 1000) + ' ms',
    'start głosu po dotknięciu: ' + (P.audioStartMs ?? '–') + ' ms',
    'krok zegara audio.currentTime (mediana): ' + (P.aSteps.length ? Math.round(med(P.aSteps)) + ' ms' : '–'),
    'przewinięcia: ' + P.seeks.length + ' (w tym korekt ' + P.fixes + ')',
    '  do zdarzenia seeked (med / p90 / max): ' + st3(ok.map(s => s.ms)),
    '  do klatki na ekranie (med / p90 / max): ' + st3(P.seeks.filter(s => s.frameMs != null).map(s => s.frameMs)),
    '  trafienie klatki, |błąd| (med / p90 / max): ' + st3(abs(P.seeks.filter(s => s.err != null).map(s => s.err))),
    'rozjazd filmu w trakcie grania, |ms| (med / p90 / max): ' + st3(abs(P.drift)) + ' z ' + P.drift.length + ' próbek',
    'model ruchów a film na iPadzie (|ms| med / p90 / max): ' + st3(abs(P.model)),
    'ruch wykonany względem głosu, ujemne = celowo wcześniej (med / p90): ' + (P.late.length ? Math.round(med(P.late)) + ' / ' + Math.round(pct(P.late, .9)) + ' ms' : '–'),
    '', recText(P.L)].join('\n');
}
function setResults(t) { $('w-txt').value = t; }
$('w-copy').onclick = async () => { try { await navigator.clipboard.writeText($('w-txt').value); $('w-cmsg').textContent = 'Skopiowane.'; } catch (e) { $('w-txt').select(); $('w-cmsg').textContent = 'Zaznaczone: skopiuj ręcznie.'; } };
async function listRes() {
  if (!DB) return;
  try {
    const s = await DB.collection('wyniki').orderBy('at', 'desc').limit(20).get(); if (!s.docs.length) return;
    $('w-list').innerHTML = s.docs.map(d => { const x = d.data(), n = x.liczby || {}; return '<li><span><b>' + esc(new Date(x.at).toLocaleString('pl-PL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })) + '</b> · ' + esc(x.ua) + '<br><span class="muted">rozjazd med ' + esc(n.driftMed) + ' ms, max ' + esc(n.driftMax) + ' ms · przewinięcie med ' + esc(n.seekMed ?? '–') + ' ms</span></span><button class="btn" data-w="' + esc(d.id) + '">Pokaż</button></li>'; }).join('');
    for (const b of $('w-list').querySelectorAll('[data-w]')) b.onclick = () => { const d = s.docs.find(x => x.id === b.dataset.w); if (d) setResults(d.data().tekst); };
  } catch (e) { }
}

/* ---------- zakładki ---------- */
function tab(k) {
  for (const [t, p] of [['rec', 'p-rec'], ['play', 'p-play'], ['res', 'p-res']]) { $('t-' + t).setAttribute('aria-selected', String(t === k)); $(p).hidden = t !== k; }
  $('ctl').hidden = k === 'play';
  if (k === 'play') listRecs();
}
$('t-rec').onclick = () => tab('rec'); $('t-play').onclick = () => tab('play'); $('t-res').onclick = () => tab('res');
if (/iPhone/.test(UA)) tab('play');
}
