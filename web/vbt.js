/* Siła z Ruchu: śledzenie talerza na klatkach filmu (tor sztangi i prędkość), wspólne dla aplikacji klienta (app.js) i panelu trenera (trener.js).
 * Zwykły skrypt bez modułów: funkcje są globalne, ładowany po lib.js (TL.PLATE_M), przed app.js / trener.js. Analiza wyniku: TL.analyse, TL.vbtOut, TL.pathSVG. */
'use strict';
/* ---------- śledzenie talerza na klatkach filmu: dopasowanie wzorca (SAD) na zmniejszonym szarym obrazie, co 1/30 s ---------- */
/**
 * src: { w, h, t0, t1, draw(ctx, t, W, H) → Promise } – klatka z chwili t narysowana na ctx (film albo obraz testowy)
 * c0: środek talerza, r0: promień [px filmu] (przy elipsie krótsza półoś); talerz 450 mm kalibruje skalę.
 * o (opcjonalnie, z TL.plateView): {mpp: metry na piksel z dłuższej osi, fix: mnożnik przód–tył przy kamerze z ukosa}.
 * o.rel (dowolny punkt zamiast talerza, 17.12.2026): bez skali, wynik w px filmu, bez TL.trackEnd (progi w metrach); koniec: zgubiony, kadr, czas.
 * Wynik: [{t, x, y}] w metrach, y w górę, względem pierwszej klatki; pts.raw = [[x, y]] w px filmu (rysunek toru),
 * pts.end = powód końca: 'drop' (upuszczenie, odcięte, TL.trackEnd), 'still' (sztanga stoi), 'lost' (talerz zgubiony),
 * 'edge' (wyszedł z kadru), 'time' (koniec filmu albo 20 s), 'stop' (przerwane).
 */
async function track(src, c0, r0, onProg, abort, o){
  const k = Math.min(1, 28 / r0), rw = r0 * k, W = Math.round(src.w * k), H = Math.round(src.h * k);
  const wc = document.createElement('canvas'); wc.width = W; wc.height = H;
  const wx = wc.getContext('2d', { willReadFrequently: true });
  const th = Math.max(8, Math.round(rw * 0.75)), sr = Math.max(8, Math.round(rw * 0.7)), side = 2 * th + 1;
  const grey = img => { const d = img.data, g = new Float32Array(img.width * img.height); for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return g; };
  let cx = c0.x * k, cy = c0.y * k, tpl = null, end = 'time', ref = 0, nref = 0, bad = 0;
  const pts = [], dt = 1 / 30, mpp = (o && o.mpp) || TL.PLATE_M / (2 * r0), fix = (o && o.fix) || 1, rel = !!(o && o.rel), nsmp = Math.pow(Math.ceil(side / 2), 2);
  const metres = q => rel ? { t: q.t - pts[0].t, x: q.x - pts[0].x, y: -(q.y - pts[0].y) } : ({ t: q.t - pts[0].t, x: (q.x - pts[0].x) * mpp * fix, y: -(q.y - pts[0].y) * mpp });
  for (let t = src.t0; t <= src.t1 + 1e-6; t += dt) {
    if (abort && abort.stop) { end = 'stop'; break; }
    await src.draw(wx, t, W, H);
    const x0 = Math.max(0, Math.floor(cx - th - sr)), y0 = Math.max(0, Math.floor(cy - th - sr));
    const x1 = Math.min(W, Math.ceil(cx + th + sr + 1)), y1 = Math.min(H, Math.ceil(cy + th + sr + 1));
    const rg = x1 - x0, hg = y1 - y0;
    if (rg < side || hg < side) { end = 'edge'; break; }                       // talerz wyszedł z kadru
    const g = grey(wx.getImageData(x0, y0, rg, hg));
    if (!tpl) {
      tpl = new Float32Array(side * side);
      const ox = Math.round(cx - th) - x0, oy = Math.round(cy - th) - y0;
      for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) tpl[j * side + i] = g[(oy + j) * rg + ox + i];
      pts.push({ t, x: cx / k, y: cy / k });
      continue;
    }
    let best = Infinity, bx = 0, by = 0; const sc = {};
    for (let dy = -sr; dy <= sr; dy++) for (let dx = -sr; dx <= sr; dx++) {
      const ox = Math.round(cx - th + dx) - x0, oy = Math.round(cy - th + dy) - y0;
      if (ox < 0 || oy < 0 || ox + side > rg || oy + side > hg) continue;
      let s = 0;
      for (let j = 0; j < side && s < best; j += 2) { const ro = (oy + j) * rg + ox, to = j * side; for (let i = 0; i < side; i += 2) { const d = g[ro + i] - tpl[to + i]; s += d < 0 ? -d : d; } }
      sc[dx + ',' + dy] = s;
      if (s < best) { best = s; bx = dx; by = dy; }
    }
    // dokładność poniżej piksela: parabola przez sąsiednie wyniki
    const sub = (a, b, c) => { const den = a - 2 * b + c; return den > 0 ? 0.5 * (a - c) / den : 0; };
    const fx = sc[(bx - 1) + ',' + by] != null && sc[(bx + 1) + ',' + by] != null ? sub(sc[(bx - 1) + ',' + by], best, sc[(bx + 1) + ',' + by]) : 0;
    const fy = sc[bx + ',' + (by - 1)] != null && sc[bx + ',' + (by + 1)] != null ? sub(sc[bx + ',' + (by - 1)], best, sc[bx + ',' + (by + 1)]) : 0;
    cx = Math.round(cx) + bx + Math.max(-.5, Math.min(.5, fx)); cy = Math.round(cy) + by + Math.max(-.5, Math.min(.5, fy));
    // jakość dopasowania: średnia różnica jasności na piksel; pierwsze 8 klatek = wzorzec dobrego trafienia (15.12.2026)
    const q = best / nsmp, lim = Math.max(30, 3 * ref);
    if (nref < 8) { ref = (ref * nref + q) / (nref + 1); nref++; }
    if (nref >= 8 && q > lim) { if (++bad >= 3) { pts.splice(pts.length - 2); end = 'lost'; break; } } else bad = 0;
    const ox = Math.round(cx - th) - x0, oy = Math.round(cy - th) - y0;
    if (q <= Math.max(20, 2 * ref) && ox >= 0 && oy >= 0 && ox + side <= rg && oy + side <= hg)   // wzorzec nadąża za wyglądem talerza, ale nie za tłem
      for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { const z = j * side + i; tpl[z] = 0.85 * tpl[z] + 0.15 * g[(oy + j) * rg + ox + i]; }
    pts.push({ t, x: cx / k, y: cy / k });
    if (onProg) onProg((t - src.t0) / (src.t1 - src.t0), cx / k, cy / k);
    const fin = rel ? null : TL.trackEnd(pts.map(metres));                                    // upuszczenie albo koniec serii: dalej nie śledzimy
    if (fin) { pts.splice(fin.at); end = fin.why; break; }
  }
  if (!pts.length) return Object.assign([], { end, raw: [] });
  return Object.assign(pts.map(metres), { end, raw: pts.map(q => [q.x, q.y]) });
}
/** film jako źródło klatek: przewinięcie do t i rysunek; analiza najwyżej 20 s od wybranego startu (dowolny punkt: maxS = 60, cała seria) */
const videoSource = (v, maxS) => ({ w: v.videoWidth, h: v.videoHeight, t0: v.currentTime, t1: Math.min(v.duration, v.currentTime + (maxS || 20)),
  draw: (ctx, t, W, H) => new Promise(res => {
    let ok = false;
    const done = () => { if (ok) return; ok = true; v.removeEventListener('seeked', done); ctx.drawImage(v, 0, 0, W, H); res(); };
    v.addEventListener('seeked', done); v.currentTime = t; setTimeout(done, 1500);
  }) });
/** filmy nagrane w przeglądarce nie mają długości w nagłówku: przewinięcie na koniec ją ustala */
const fixDuration = v => new Promise(res => {
  if (isFinite(v.duration)) return res();
  const on = () => { if (isFinite(v.duration)) { v.removeEventListener('durationchange', on); res(); } };
  v.addEventListener('durationchange', on); v.currentTime = 1e101; setTimeout(res, 4000);
});
/* ---------- wybór talerza na klatce (15.12.2026): jedno dotknięcie → elipsa z TL.plateFind, „+” w środku, przeciąganie ----------
 * Wspólne dla aplikacji (vbtStage) i panelu (torBind). Elipsa w px filmu: {cx, cy, a, b, ang}; okrąg = a = b. */
/** elipsa talerza wokół dotkniętego punktu (px filmu) na obecnej klatce filmu albo null */
function plateAt(video, px, py){
  const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight)), W = Math.round(video.videoWidth * k), H = Math.round(video.videoHeight * k);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, 0, 0, W, H);
  const d = x.getImageData(0, 0, W, H).data, g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) g[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const e = TL.plateFind(g, W, H, px * k, py * k, Math.round(0.45 * Math.min(W, H)));
  return e && { cx: e.cx / k, cy: e.cy / k, a: e.a / k, b: e.b / k, ang: e.ang, fit: e.fit };
}
/** rysunek talerza: elipsa, „+” w środku (cała szerokość talerza) i uchwyt rozmiaru na końcu dłuższej osi */
function plateDraw(cx, e, ds, col){
  if (!e) return;
  const X = e.cx * ds, Y = e.cy * ds, c = Math.cos(e.ang), s = Math.sin(e.ang);
  cx.save(); cx.strokeStyle = cx.fillStyle = col; cx.lineWidth = 2;
  cx.beginPath(); cx.ellipse(X, Y, e.a * ds, e.b * ds, e.ang, 0, 2 * Math.PI); cx.stroke();
  cx.lineWidth = 1.5; cx.beginPath();
  cx.moveTo(X - c * e.a * ds, Y - s * e.a * ds); cx.lineTo(X + c * e.a * ds, Y + s * e.a * ds);
  cx.moveTo(X + s * e.b * ds, Y - c * e.b * ds); cx.lineTo(X - s * e.b * ds, Y + c * e.b * ds); cx.stroke();
  cx.beginPath(); cx.arc(X + c * e.a * ds, Y + s * e.a * ds, 5, 0, 7); cx.fill();
  cx.restore();
}
/**
 * dotknięcie i przeciąganie talerza na płótnie klatki. o = {video, ds: () => skala płótna, busy: () => bool, get: () => elipsa,
 * set(e, how): how = 'find' (znaleziona), 'none' (nie znaleziono: e = {cx, cy} bez rozmiaru), 'edge' (ręczny promień), 'move', 'size'}.
 * Przeciągnięcie „+” przesuwa talerz, uchwyt albo brzeg zmienia rozmiar; zwykłe dotknięcie obok = szukanie od nowa.
 */
function plateBind(cv, o){
  let drag = null;
  const at = ev => { const b = cv.getBoundingClientRect(), d = o.ds(); return { x: (ev.clientX - b.left) * cv.width / b.width / d, y: (ev.clientY - b.top) * cv.height / b.height / d, k: cv.width / b.width / d }; };
  cv.style.touchAction = 'none';
  cv.addEventListener('pointerdown', ev => {
    if (o.busy() || !o.video.videoWidth) return;
    const p = at(ev), e = o.get(), tol = 22 * p.k;                               // 22 px ekranu wokół palca
    drag = { p, e: e && Object.assign({}, e), moved: false, mode: null };
    if (e && e.a) {
      const hx = e.cx + Math.cos(e.ang) * e.a, hy = e.cy + Math.sin(e.ang) * e.a;
      // najbliższe z trzech: „+” = przesuwanie, uchwyt albo brzeg = rozmiar (mały talerz na ekranie: wygrywa bliższy, nie pierwszy)
      const dc = Math.hypot(p.x - e.cx, p.y - e.cy), dh = Math.hypot(p.x - hx, p.y - hy), de = TL.ellipseDist(e, p.x, p.y);
      if (dc <= Math.max(tol, 0.5 * e.b) && dc <= dh && dc <= de) drag.mode = 'move';
      else if (Math.min(dh, de) <= tol) drag.mode = 'size';
    }
    try { cv.setPointerCapture(ev.pointerId); } catch (err) {}
  });
  cv.addEventListener('pointermove', ev => {
    if (!drag || !drag.mode) return;
    const p = at(ev), e = drag.e; if (Math.hypot(p.x - drag.p.x, p.y - drag.p.y) > 3 * p.k) drag.moved = true;
    if (!drag.moved) return;
    if (drag.mode === 'move') o.set(Object.assign({}, e, { cx: e.cx + p.x - drag.p.x, cy: e.cy + p.y - drag.p.y }), 'move');
    else { const r0 = Math.hypot(drag.p.x - e.cx, drag.p.y - e.cy) || 1, f = Math.max(0.2, Math.hypot(p.x - e.cx, p.y - e.cy) / r0);
      o.set(Object.assign({}, e, { a: e.a * f, b: e.b * f }), 'size'); }
  });
  const up = ev => {
    if (!drag) return; const d = drag; drag = null;
    if (d.moved || o.busy()) return;
    const p = at(ev), e = o.get();
    if (e && !e.a) { const r = Math.hypot(p.x - e.cx, p.y - e.cy); if (r >= 6) o.set({ cx: e.cx, cy: e.cy, a: r, b: r, ang: 0, fit: 0 }, 'edge'); return; }   // ręcznie: krawędź
    if (d.mode) return;                                                           // dotknięcie „+” albo brzegu bez ruchu: nic
    const f = plateAt(o.video, p.x, p.y);
    o.set(f || { cx: p.x, cy: p.y }, f ? 'find' : 'none');
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', () => { drag = null; });
}
/** zdanie do podpowiedzi: skala, kąt kamery */
function plateTxt(e){
  if (!e || !e.a) return '';
  const v = TL.plateView(e);
  return 'Talerz ' + Math.round(2 * e.a) + ' px = 450 mm' + (v.deg >= 20 ? ' · kamera ok. ' + Math.round(v.deg / 5) * 5 + '° od boku' + (v.warn ? ' (za mocno z ukosa: przód–tył bez poprawki)' : ', przód–tył poprawione') : ' · kamera z boku') + '.';
}
/** powód końca toru (pts.end, TL.trackTrim skip) jako zdanie */
function trackEndTxt(pts){
  const t = pts.length ? pts[pts.length - 1].t : 0, s = v => String(Math.round(v * 10) / 10).replace('.', ',');
  const why = { drop: 'koniec przy upuszczeniu sztangi (spadanie odcięte)', still: 'koniec, gdy sztanga stanęła', lost: 'talerz zgubiony po ' + s(t) + ' s, tor do tej chwili',
    edge: 'talerz wyszedł z kadru', time: 'do końca filmu', stop: 'przerwane' }[pts.end] || '';
  return 'Gotowe: ' + pts.length + ' klatek' + (pts.skip ? ', start ruchu po ' + s(pts.skip) + ' s' : '') + (why ? ', ' + why : '') + '.';
}
/* ---------- dowolny punkt zamiast talerza (17.12.2026, szkic): uchwyt, hantla, dłoń; bez skali, liczy TL.pointReps ----------
 * Wspólne dla aplikacji (vbtStage) i panelu. Punkt w px filmu {x, y, r}: r = połowa śledzonego kwadratu (3,5% krótszego boku kadru). */
const POINT_R = (w, h) => Math.max(12, Math.round(0.035 * Math.min(w, h)));
/** rysunek punktu: kwadrat śledzonego fragmentu i krzyżyk w środku */
function pointDraw(cx, p, ds, col){
  if (!p) return;
  const X = p.x * ds, Y = p.y * ds, R = p.r * ds;
  cx.save(); cx.strokeStyle = col; cx.lineWidth = 2; cx.strokeRect(X - R, Y - R, 2 * R, 2 * R);
  cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(X - R * 0.5, Y); cx.lineTo(X + R * 0.5, Y); cx.moveTo(X, Y - R * 0.5); cx.lineTo(X, Y + R * 0.5); cx.stroke();
  cx.restore();
}
/** dotknięcie = punkt, przeciągnięcie = przesunięcie; o = {video, ds, busy, on: () => czy tryb punktu, get, set(p)} */
function pointBind(cv, o){
  let drag = null;
  const at = ev => { const b = cv.getBoundingClientRect(), d = o.ds(); return { x: (ev.clientX - b.left) * cv.width / b.width / d, y: (ev.clientY - b.top) * cv.height / b.height / d }; };
  cv.addEventListener('pointerdown', ev => { if (!o.on() || o.busy() || !o.video.videoWidth) return; drag = at(ev); try { cv.setPointerCapture(ev.pointerId); } catch (err) {} });
  cv.addEventListener('pointermove', ev => { if (!drag || !o.on()) return; const p = at(ev); o.set({ x: p.x, y: p.y, r: POINT_R(o.video.videoWidth, o.video.videoHeight) }); });
  const up = ev => { if (!drag || !o.on()) return; drag = null; const p = at(ev); o.set({ x: p.x, y: p.y, r: POINT_R(o.video.videoWidth, o.video.videoHeight) }); };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', () => { drag = null; });
}
