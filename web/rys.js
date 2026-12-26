// Rysunki trenera na filmie (30.11.2026, docs/zmiany/2026-11-30-rysowanie-film.md): rysowanie (panel) i pokazywanie (panel i aplikacja klienta).
// Dane = lib rysNorm: punkty w ułamku obrazu filmu, każdy rysunek z chwilą filmu (t) i czasem widoczności (d, 0 = do końca).
// Pencil: rysik rysuje (nacisk = grubość), palec przewija i powiększa; bez rysika (komputer, telefon) rysuje mysz albo palec.
(function (root) {
  const R = {};
  R.COLORS = ['#e0a34a', '#4fc3f7', '#e3826b', '#f3f1e8'];
  R.NAMES = ['Pomarańczowy', 'Niebieski', 'Czerwony', 'Biały'];
  R.TOOLS = [
    ['pen', '✎', 'Pióro (nacisk = grubość; narysuj i przytrzymaj = prosta albo okrąg)'],
    ['hl', '▮', 'Zakreślacz'],
    ['line', '╱', 'Linia'],
    ['arrow', '➝', 'Strzałka'],
    ['angle', '∠', 'Kąt na stawach: 3 punkty, np. bark, biodro, kolano'],
    ['vert', '⟂', 'Od pionu: 2 punkty, np. biodro, potem bark'],
    ['circle', '◯', 'Okrąg: od środka'],
    ['text', 'T', 'Napis'],
  ];
  R.penSeen = false;
  const TL = root.TL;
  const px = (q, W, H) => [q[0] * W, q[1] * H];
  const fmt = v => String(v).replace('.', ',');

  /** pasek z napisem (kąt, tekst) z ciemnym tłem, żeby było go widać na każdym filmie */
  function label(ctx, x, y, txt, col, sc){
    const f = Math.max(12, Math.round(15 * sc));
    ctx.font = '700 ' + f + 'px "IBM Plex Mono", ui-monospace, monospace';
    const w = ctx.measureText(txt).width + f * 0.8, h = f * 1.6;
    ctx.fillStyle = 'rgba(0,0,0,.72)';
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y - h / 2, w, h, h / 4); ctx.fill(); } else ctx.fillRect(x, y - h / 2, w, h);
    ctx.fillStyle = col; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + f * 0.4, y + 1);
  }
  function dot(ctx, p, r, col){ ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill(); }

  /** jeden rysunek; draft = rysowany właśnie teraz (kąt z 1–2 punktami) */
  R.item = (ctx, it, W, H, draft) => {
    const sc = H / 400, col = R.COLORS[it.c] || R.COLORS[0], lw = Math.max(1.5, (it.w || 4) * sc), P = (it.p || []).map(q => px(q, W, H));
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = col; ctx.lineWidth = lw;
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 2 * sc;
    if (it.k === 'pen' || it.k === 'hl') {
      if (it.k === 'hl') { ctx.globalAlpha = 0.38; ctx.lineWidth = lw * 3.5; ctx.shadowBlur = 0; }
      for (let i = 1; i < P.length; i++) {
        const pr = it.p[i][2];
        if (it.k === 'pen' && pr !== undefined) ctx.lineWidth = lw * (0.35 + 1.3 * pr);
        ctx.beginPath(); ctx.moveTo(P[i - 1][0], P[i - 1][1]); ctx.lineTo(P[i][0], P[i][1]); ctx.stroke();
      }
      if (P.length === 1) dot(ctx, P[0], lw / 2, col);
    } else if (it.k === 'line' || it.k === 'arrow') {
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[1][0], P[1][1]); ctx.stroke();
      if (it.k === 'arrow') { const a = Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0]), L = Math.max(10, lw * 4);
        ctx.beginPath(); ctx.moveTo(P[1][0] - L * Math.cos(a - 0.45), P[1][1] - L * Math.sin(a - 0.45)); ctx.lineTo(P[1][0], P[1][1]);
        ctx.lineTo(P[1][0] - L * Math.cos(a + 0.45), P[1][1] - L * Math.sin(a + 0.45)); ctx.stroke(); }
    } else if (it.k === 'circle') {
      const r = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]);
      ctx.beginPath(); ctx.arc(P[0][0], P[0][1], r, 0, 7); ctx.stroke();
    } else if (it.k === 'angle') {
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); if (P[1]) ctx.lineTo(P[1][0], P[1][1]); if (P[2]) ctx.lineTo(P[2][0], P[2][1]); ctx.stroke();
      P.forEach(p => dot(ctx, p, lw * 1.2, col));
      if (P.length === 3) {
        const a1 = Math.atan2(P[0][1] - P[1][1], P[0][0] - P[1][0]), a2 = Math.atan2(P[2][1] - P[1][1], P[2][0] - P[1][0]);
        let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
        const r = Math.min(40 * sc, Math.hypot(P[0][0] - P[1][0], P[0][1] - P[1][1]) * 0.5, Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]) * 0.5);
        ctx.lineWidth = Math.max(1.5, lw * 0.6); ctx.beginPath(); ctx.arc(P[1][0], P[1][1], r, a1, a1 + d, d < 0); ctx.stroke();
        ctx.shadowBlur = 0; label(ctx, P[1][0] + 10 * sc, P[1][1] - 18 * sc, fmt(Math.round(TL.rysAngle(P[0], P[1], P[2]))) + '°', col, sc);
      }
    } else if (it.k === 'vert') {
      const len = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]), up = P[1][1] <= P[0][1] ? -1 : 1;
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[1][0], P[1][1]); ctx.stroke();
      ctx.save(); ctx.setLineDash([6 * sc, 5 * sc]); ctx.lineWidth = Math.max(1.5, lw * 0.6);
      ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); ctx.lineTo(P[0][0], P[0][1] + up * len); ctx.stroke(); ctx.restore();
      P.forEach(p => dot(ctx, p, lw * 1.2, col));
      if (len > 4) { ctx.shadowBlur = 0; label(ctx, P[0][0] + 10 * sc, P[0][1] + up * Math.min(len, 60 * sc) * 0.5, fmt(Math.round(TL.rysVert(P[0], P[1]))) + '° od pionu', col, sc); }
    } else if (it.k === 'text') {
      ctx.shadowBlur = 0; label(ctx, P[0][0], P[0][1], it.s || '', col, sc * 1.15);
    }
    if (draft && it.k === 'angle' && P.length < 3) P.forEach(p => dot(ctx, p, lw * 1.2, col));
    ctx.restore();
  };
  /** wszystkie rysunki widoczne w chwili t (opt.all = wszystkie, opt.draft = rysowany) */
  R.render = (cv, items, t, opt) => {
    opt = opt || {};
    const ctx = cv.getContext('2d'), d = cv._dpr || 1, W = cv.width / d, H = cv.height / d;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H);
    (opt.all ? items || [] : TL.rysAt(items, t)).forEach(it => R.item(ctx, it, W, H));
    if (opt.draft) R.item(ctx, opt.draft, W, H, true);
  };
  /** płótno na rozmiar w pikselach CSS (ostre na ekranach Retina) */
  R.size = (cv, w, h) => {
    const d = Math.min(3, root.devicePixelRatio || 1);
    cv.style.width = Math.round(w) + 'px'; cv.style.height = Math.round(h) + 'px';
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    cv._dpr = d;
  };

  /**
   * Rysowanie na płótnie leżącym dokładnie na obrazie filmu. o: {time() → chwila filmu, items (tablica, zmieniana w miejscu),
   * onChange(), paused() → bool, pause()}; opcjonalnie list() = inna tablica na teraz (omówienie: rysunki nagrania zamiast
   * zapisanych) i onOp(k, it) = każdy ruch: 'draw' z rysunkiem, 'undo', 'clear' (scenariusz omówienia, TL.omAdd). Zwraca sterowanie: {tool, color, dur, undo(), redo(), clearHere(), draw()}.
   */
  R.editor = (cv, o) => {
    const S = { tool: 'pen', color: 0, dur: TL.RYS_D, redo: [], draft: null, on: false };
    const rect = () => cv.getBoundingClientRect();
    const norm = e => { const r = rect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    const pxOf = q => { const r = rect(); return [q[0] * r.width, q[1] * r.height]; };
    const I = () => o.list ? o.list() : o.items, op = (k, it) => { if (o.onOp) o.onOp(k, it); };
    const draw = () => R.render(cv, I(), o.time(), { draft: S.draft });
    const commit = it => { if (!it) return; const n = TL.rysNorm({ items: [it] }).items[0] || it; I().push(n); S.redo = []; S.draft = null; draw(); op('draw', n); o.onChange(); };
    const fresh = (k, p) => ({ k, c: S.color, w: k === 'hl' ? 5 : 4, t: Math.round(o.time() * 10) / 10, d: S.dur, p });
    const drawing = e => S.on && (e.pointerType === 'pen' || e.pointerType === 'mouse' || (e.pointerType === 'touch' && !R.penSeen));
    let cur = null, hold = 0, snapped = false, last = null;
    // dwa palce stuk = cofnij, trzy = ponów (palce przy rysiku nie rysują, więc gest nie koliduje z kreską)
    // gest liczony na o.gest (scena odtwarzacza przejmuje palce do powiększania, więc palce nie docierają do płótna)
    const T = new Map(), G = o.gest || cv; let tapAt = 0, tapMax = 0, tapMoved = false;
    G.addEventListener('pointerdown', e => {
      if (e.pointerType === 'pen') R.penSeen = true;
      if (e.pointerType !== 'touch') return;
      if (!T.size) { tapAt = Date.now(); tapMax = 0; tapMoved = false; } T.set(e.pointerId, [e.clientX, e.clientY]); tapMax = Math.max(tapMax, T.size);
    }, true);
    G.addEventListener('pointermove', e => { if (T.has(e.pointerId)) { const a = T.get(e.pointerId); if (Math.hypot(e.clientX - a[0], e.clientY - a[1]) > 12) tapMoved = true; } }, true);
    const tapUp = e => { if (!T.has(e.pointerId)) return; T.delete(e.pointerId);
      if (!T.size && tapMax >= 2 && !tapMoved && Date.now() - tapAt < 350 && S.on) { if (tapMax === 2) ctl.undo(); else ctl.redo(); } };
    G.addEventListener('pointerup', tapUp, true); G.addEventListener('pointercancel', e => { T.delete(e.pointerId); tapMoved = true; }, true);
    cv.addEventListener('pointerdown', e => {
      if (!drawing(e) || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault(); e.stopPropagation(); try { cv.setPointerCapture(e.pointerId); } catch (x) {}
      if (!o.paused()) o.pause();
      const q = norm(e), pr = e.pointerType === 'pen' ? Math.round(e.pressure * 100) / 100 : undefined;
      if (S.tool === 'angle') {
        const d = S.draft && S.draft.k === 'angle' ? S.draft : (S.draft = fresh('angle', []));
        d.p.push(q); if (d.p.length === 3) commit(d); else draw(); return;
      }
      if (S.tool === 'text') {
        // napis (18.12): o.ask(put) = pole w pasku narzędzi panelu zamiast okienka przeglądarki; bez o.ask jak dawniej prompt
        const put = s => { s = String(s || '').trim(); if (s) commit(Object.assign(fresh('text', [q]), { s: s.slice(0, 80) })); };
        if (o.ask) o.ask(put); else put(root.prompt ? root.prompt('Napis na filmie (do 80 znaków):', '') : ''); return;
      }
      S.draft = null;
      cur = { id: e.pointerId, it: fresh(S.tool, S.tool === 'pen' || S.tool === 'hl' ? [pr === undefined ? q : q.concat(pr)] : [q, q]) };
      last = pxOf(q); snapped = false; draw();
    });
    cv.addEventListener('pointermove', e => {
      if (!cur || e.pointerId !== cur.id) return;
      e.preventDefault(); e.stopPropagation();
      if (snapped) return;
      const it = cur.it;
      if (it.k === 'pen' || it.k === 'hl') {
        const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
        (evs.length ? evs : [e]).forEach(c => { const q = norm(c), p = pxOf(q); if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 1.5) return;
          last = p; it.p.push(c.pointerType === 'pen' ? q.concat(Math.round(c.pressure * 100) / 100) : q); });
        if (it.p.length > TL.RYS_MAX.pts) it.p = it.p.filter((_, i) => i % 2 === 0 || i === it.p.length - 1);
        // narysuj i przytrzymaj (jak w Notatkach): prawie prosta kreska → linia, zamknięta → okrąg
        clearTimeout(hold); if (it.k === 'pen') hold = setTimeout(() => {
          if (!cur || cur.it !== it) return;
          const s = TL.rysSnap(it.p.map(pxOf)); if (!s) return;
          const r = rect(); cur.it = Object.assign(fresh(s.k, s.p.map(p => [p[0] / r.width, p[1] / r.height])), { t: it.t }); snapped = true;
          S.draft = cur.it; draw();
        }, 450);
      } else it.p[1] = norm(e);
      S.draft = cur.it; draw();
    });
    const up = e => {
      if (!cur || e.pointerId !== cur.id) return;
      clearTimeout(hold);
      const it = cur.it; cur = null;
      const P = it.p.map(pxOf), big = P.length > 1 && Math.hypot(P[P.length - 1][0] - P[0][0], P[P.length - 1][1] - P[0][1]) > 4;
      if ((it.k === 'pen' || it.k === 'hl') ? it.p.length > 1 : big) commit(it); else { S.draft = null; draw(); }
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const ctl = {
      get on(){ return S.on; }, set on(v){ S.on = !!v; S.draft = null; draw(); },
      get tool(){ return S.tool; }, set tool(v){ S.tool = v; S.draft = null; draw(); },
      get color(){ return S.color; }, set color(v){ S.color = v; },
      get dur(){ return S.dur; }, set dur(v){ S.dur = v; },
      undo(){ if (S.draft) { S.draft = null; draw(); return; } const it = I().pop(); if (it) { S.redo.push(it); draw(); op('undo'); o.onChange(); } },
      redo(){ const it = S.redo.pop(); if (it) { I().push(it); draw(); op('draw', it); o.onChange(); } },
      /** usuwa rysunki widoczne w tej chwili */
      clearHere(){ const L = I(), vis = TL.rysAt(L, o.time()); if (!vis.length) return 0; vis.forEach(it => L.splice(L.indexOf(it), 1)); S.redo = []; draw(); op('clear'); o.onChange(); return vis.length; },
      /** po zmianie listy (początek / koniec nagrania omówienia): bez szkicu i bez „ponów” z poprzedniej listy */
      reset(){ S.redo = []; S.draft = null; draw(); },
      draw,
    };
    return ctl;
  };
  /** zatrzymanie filmu na chwili rysunku, gdy odtwarzanie ją mija (klient ma czas zobaczyć rysunek) */
  R.stopper = (vid, items) => {
    let prev = vid.currentTime, skip = -1, own = false;
    // przewinięcie (suwak, chwila z komentarza) to nie odtwarzanie: rysunków po drodze nie zatrzymujemy, ten w miejscu docelowym tak
    vid.addEventListener('seeking', () => { if (own) { own = false; return; } prev = vid.currentTime - 0.05; skip = -1; });
    return () => {
      const now = vid.currentTime;
      if (!vid.paused && now > prev) { const t = TL.rysTimes(items()).find(s => s > prev + 0.001 && s <= now + 0.001 && s !== skip);
        if (t !== undefined) { vid.pause(); own = true; vid.currentTime = t; skip = t; prev = t; return t; } }
      if (now < prev - 0.2) skip = -1;
      prev = now; return null;
    };
  };
  /**
   * Odgrywanie omówienia (8.12.2026, docs/zmiany/2026-12-08-omowienie-panel.md): zegarem jest głos (audio), film i rysunki
   * idą za scenariuszem (TL.omState). Film wyciszony na czas odgrywania (słychać trenera), potem jak było.
   * opt: {loop, extra() → rysunki pokazywane zawsze (np. zapisane przy filmie), onTick(t)}. Zwraca {stop()}.
   */
  R.omPlay = (vid, au, cv, ev, opt) => {
    opt = opt || {};
    const muted = vid.muted, rate = vid.playbackRate; let raf = 0, on = true;
    const apply = () => {
      if (!on) return;
      const t = au.currentTime, s = TL.omState(ev, t, vid.duration || 0, !!opt.loop);
      if (vid.playbackRate !== s.r) vid.playbackRate = s.r;
      if (!vid.seeking) {
        if (s.paused || au.paused) { if (!vid.paused) vid.pause(); if (Math.abs(vid.currentTime - s.at) > 0.04) vid.currentTime = s.at; }
        else { if (Math.abs(vid.currentTime - s.at) > 0.25) vid.currentTime = s.at; if (vid.paused) vid.play().catch(() => {}); }
      }
      if (cv) R.render(cv, (opt.extra ? opt.extra() : []).concat(s.items), vid.currentTime);
      if (opt.onTick) opt.onTick(t);
      raf = requestAnimationFrame(apply);
    };
    vid.muted = true; raf = requestAnimationFrame(apply);
    return { stop(){ on = false; cancelAnimationFrame(raf); vid.pause(); vid.muted = muted; vid.playbackRate = rate; } };
  };
  root.RYS = R;
})(typeof window !== 'undefined' ? window : globalThis);
