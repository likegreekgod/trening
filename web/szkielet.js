/* Siła z Ruchu: szkielet ruchu z filmu w panelu trenera (PR 4a, prototyp; docs/zmiany/2026-12-03-szkielet-prototyp.md).
 * MediaPipe Pose Landmarker (full, delegat CPU, tryb VIDEO, 2D) liczy w przeglądarce: film nie wychodzi z urządzenia, punkty zostają w pamięci strony.
 * Pliki modelu i wasm leżą na tej stronie w web/mp/ (pobiera je tools/mp-pobierz.js przy publikacji), ładowane dopiero po „Szkielet”;
 * WebAssembly wymaga 'wasm-unsafe-eval' w CSP panelu (tylko trener.html, aplikacja klienta bez zmian).
 * Zwykły skrypt bez modułów: window.SZK. Liczby (kąty) liczą czyste funkcje TL.pose* z lib.js. */
'use strict';
(function (root) {
  const S = {}, TL = root.TL;
  S.MP = 'mp/';
  S.MODEL = 'pose_landmarker_full.task';   // względem S.MP
  S.STEP = 1 / 30;                 // co ile sekund klatka do analizy (film 60 kl./s: co druga klatka; czas liczenia jak dla 30 kl./s)
  S.MAX_S = 10;                    // najwyżej tyle sekund od wybranej chwili (nagrzewanie iPada, raport: wycinek 5–10 s)
  S.SIDE = 960;                    // dłuższy bok klatki podawanej do modelu
  let lm = null, loading = null, ts = 0;
  /** model raz na wizytę; kolejne filmy liczą się od razu */
  S.load = () => {
    if (lm) return Promise.resolve(lm);
    if (!loading) loading = (async () => {
      const base = new URL(S.MP, root.location.href).href, t0 = performance.now();
      const mp = await import(base + 'vision_bundle.mjs');
      const r = await mp.PoseLandmarker.createFromOptions({ wasmLoaderPath: base + 'vision_wasm_internal.js', wasmBinaryPath: base + 'vision_wasm_internal.wasm' },
        { baseOptions: { modelAssetPath: base + S.MODEL, delegate: 'CPU' }, runningMode: 'VIDEO', numPoses: 1 });
      S.loadMs = Math.round(performance.now() - t0);
      return r;
    })().then(r => (lm = r), e => { loading = null; throw e; });
    return loading;
  };
  const wait = (el, ev, ms) => new Promise(res => { let done = false; const f = () => { if (done) return; done = true; el.removeEventListener(ev, f); res(); };
    el.addEventListener(ev, f); setTimeout(f, ms); });
  /** analiza filmu (adres jak w odtwarzaczu) od chwili t0: {frames [{t, p}], W, H, t0, t1, ms (na klatkę), found}
   *  onProg(ułamek, klatka, z ilu); abort.stop = true przerywa. Osobny, ukryty film: odtwarzacz zostaje na swojej chwili. */
  S.run = async (src, t0, onProg, abort) => {
    const model = await S.load();
    // Safari na iPadzie nie wczytuje klatek filmu, którego nie ma na stronie i który nie ruszył: film leży niewidoczny na stronie,
    // a wyciszone play() → pause() budzi dekoder (wyciszony film może ruszyć bez dotknięcia)
    const hv = document.createElement('video'); hv.muted = true; hv.playsInline = true; hv.preload = 'auto'; hv.setAttribute('playsinline', ''); hv.setAttribute('aria-hidden', 'true');
    hv.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    document.body.appendChild(hv); hv.src = src;
    const frames = []; let W = 0, H = 0, t1 = 0, work = 0, found = 0;
    try {
      try { await hv.play(); hv.pause(); } catch (e) {}
      if (hv.readyState < 2) await wait(hv, 'loadeddata', 15000);
      if (!hv.videoWidth) throw new Error('Nie udało się odczytać klatek filmu.');
      W = hv.videoWidth; H = hv.videoHeight;
      if (typeof fixDuration === 'function') await fixDuration(hv);   // vbt.js: film nagrany w przeglądarce bez długości w nagłówku
      const dur = isFinite(hv.duration) ? hv.duration : 0;
      t0 = Math.max(0, Math.min(t0 || 0, Math.max(0, dur - 0.5)));
      t1 = Math.min(dur, t0 + S.MAX_S);
      const k = Math.min(1, S.SIDE / Math.max(W, H)), cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      const cx = cv.getContext('2d'), n = Math.max(1, Math.floor((t1 - t0) / S.STEP) + 1);
      const base = ts; ts += Math.ceil((t1 - t0 + 2) * 1000);         // znaczniki czasu dla modelu rosną między filmami (tryb VIDEO śledzi sylwetkę)
      for (let i = 0; i < n; i++) {
        if (abort && abort.stop) break;
        const t = t0 + i * S.STEP;
        hv.currentTime = t; await wait(hv, 'seeked', 2000);
        cx.drawImage(hv, 0, 0, cv.width, cv.height);
        const a = performance.now(), r = model.detectForVideo(cv, base + Math.round((t - t0) * 1000));
        work += performance.now() - a;
        const p = TL.poseKeep(r && r.landmarks && r.landmarks[0]); if (p) found++;
        frames.push({ t: Math.round(t * 1000) / 1000, p });
        if (onProg) onProg((i + 1) / n, i + 1, n);
      }
    } finally { hv.removeAttribute('src'); hv.load(); hv.remove(); }
    return { frames, W, H, t0, t1, ms: frames.length ? Math.round(work / frames.length) : 0, found };
  };
  /** płótno w rozmiarze obrazu filmu (piksele ekranu × gęstość) */
  S.size = (cv, w, h) => {
    const d = Math.min(3, root.devicePixelRatio || 1);
    cv.style.width = Math.round(w) + 'px'; cv.style.height = Math.round(h) + 'px';
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    cv._dpr = d;
  };
  const COL = { line: '#e0a34a', dot: '#f3f1e8', fix: '#4fc3f7', bad: '#e3826b' };
  /** liczby w lewym górnym rogu obrazu (przy stawach nachodziły na siebie w głębokim przysiadzie, gdy biodro i kolano są na jednej wysokości) */
  function board(ctx, rows, sc){
    const f = Math.max(13, Math.round(15 * sc)); ctx.font = '700 ' + f + 'px "IBM Plex Mono", ui-monospace, monospace';
    const w = Math.max(...rows.map(r => ctx.measureText(r[0]).width)) + f * 1.2, lh = f * 1.5, h = rows.length * lh + f * 0.6, x = 10, y = 10;
    ctx.fillStyle = 'rgba(0,0,0,.72)'; if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w, h, f / 2); ctx.fill(); } else ctx.fillRect(x, y, w, h);
    ctx.textBaseline = 'middle'; rows.forEach((r, i) => { ctx.fillStyle = r[1]; ctx.fillText(r[0], x + f * 0.6, y + f * 0.3 + lh * (i + 0.5)); });
  }
  /** szkielet jednej strony w klatce: bark–biodro–kolano–kostka–stopa, pion przez biodro, kąty przy kolanie i biodrze.
   *  j = TL.poseJoints, a = TL.poseAngles, fix = punkty poprawione rysikiem {h: …}, edit = tryb „Przesuń punkt” (większe kropki) */
  S.paint = (cv, j, a, fix, edit) => {
    const ctx = cv.getContext('2d'), d = cv._dpr || 1, W = cv.width / d, H = cv.height / d;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
    if (!j) return;
    const sc = H / 400, P = k => j[k] ? [j[k][0] * W, j[k][1] * H] : null, ok = k => j[k] && j[k][2] >= TL.POSE_VIS;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 2 * sc;
    const seg = (x, y) => { const p = P(x), q = P(y); if (!p || !q) return; ctx.strokeStyle = ok(x) && ok(y) ? COL.line : COL.bad; ctx.globalAlpha = ok(x) && ok(y) ? 1 : 0.55;
      ctx.lineWidth = Math.max(2.5, 4 * sc); ctx.setLineDash(ok(x) && ok(y) ? [] : [6 * sc, 5 * sc]); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); };
    seg('s', 'h'); seg('h', 'k'); seg('k', 'a'); seg('a', 'f');
    ctx.globalAlpha = 1; ctx.setLineDash([]);
    const h = P('h'), s = P('s');
    if (h && s && ok('h') && ok('s')) {                                 // pion przez biodro: do niego liczony jest tułów
      const len = Math.hypot(s[0] - h[0], s[1] - h[1]); ctx.strokeStyle = COL.dot; ctx.globalAlpha = 0.7; ctx.lineWidth = Math.max(1.5, 2 * sc);
      ctx.setLineDash([5 * sc, 5 * sc]); ctx.beginPath(); ctx.moveTo(h[0], h[1]); ctx.lineTo(h[0], h[1] - len); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    TL.POSE_J.forEach(k => { const p = P(k); if (!p) return; const f = fix && fix[k];
      ctx.fillStyle = f ? COL.fix : ok(k) ? COL.dot : COL.bad; ctx.beginPath(); ctx.arc(p[0], p[1], (edit ? 9 : 5) * Math.max(0.8, sc), 0, 7); ctx.fill();
      if (edit) { ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2; ctx.stroke(); } });
    ctx.shadowBlur = 0;
    const rows = [];
    if (a && a.knee !== null) rows.push(['kolano ' + Math.round(a.knee) + '°', COL.line]);
    if (a && a.trunk !== null) rows.push(['tułów ' + Math.round(a.trunk) + '° od pionu', COL.dot]);
    if (rows.length) board(ctx, rows, sc);
    ctx.restore();
  };
  /** najbliższy punkt pod palcem / rysikiem (ułamki obrazu), w promieniu r pikseli ekranu */
  S.hit = (j, x, y, W, H, r) => {
    let best = null, bd = r;
    TL.POSE_J.forEach(k => { if (!j[k]) return; const dd = Math.hypot(j[k][0] * W - x, j[k][1] * H - y); if (dd < bd) { bd = dd; best = k; } });
    return best;
  };
  root.SZK = S;
})(typeof window !== 'undefined' ? window : globalThis);
