// Wspólne sprawdzenie czytelności ekranu dla testów aplikacji i panelu (1.12, przegląd po #195, D6):
// kontrast tekstu wg WCAG 2.2, 1.4.3 (zwykły tekst ≥ 4,5:1, duży ≥ 3:1; duży = ≥ 24 px albo ≥ 18,66 px pogrubiony),
// etykiety ≥ 12 px, cele dotyku ≥ 44 px (opcjonalnie), bez poziomego przewijania.
// Wynik: lista opisów „rodzaj: szczegóły”; test porównuje ją z listą znanych wyjątków (`known`), więc nowy problem przerywa test,
// a stary, który zniknął, trzeba skreślić z listy (lista tylko maleje).

/* funkcja wykonywana w przeglądarce: nie może korzystać z niczego spoza siebie */
const PROBE = o => {
  // kolor z getComputedStyle: „rgb(…)” / „rgba(…)”, a color-mix(in srgb, …) Chromium podaje jako „color(srgb 0.55 0.29 0.15 / 0.5)” (0–1)
  const rgb = s => { s = String(s); let m = s.match(/rgba?\(([^)]+)\)/), k = 1; if (!m) { m = s.match(/color\(srgb ([^)]+)\)/); k = 255; } if (!m) return null;
    const v = m[1].trim().split(/[ ,/]+/).map(Number); return { r: v[0] * k, g: v[1] * k, b: v[2] * k, a: v.length > 3 ? v[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const over = (a, b) => ({ r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 });
  // tło: nałożone półprzezroczyste tła przodków aż do pierwszego pełnego (obrazki i gradienty pomijane)
  const bgOf = e => { const st = []; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c && c.a > 0) { st.push(c); if (c.a >= 1) break; } }
    let b = rgb(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }; if (b.a < 1) b = over(b, { r: 255, g: 255, b: 255, a: 1 });
    for (let i = st.length - 1; i >= 0; i--) b = over(st[i], b); return b; };
  const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden], [aria-hidden="true"]') && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  const name = e => (e.id ? '#' + e.id : e.tagName.toLowerCase()) + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const txt = e => (e.textContent || e.value || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 20);
  const out = new Set();
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.classList.contains('sr') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const cs = getComputedStyle(e), fs = parseFloat(cs.fontSize);
    if (fs === 0) continue;                                   // tekst schowany przez font-size: 0 (np. separator w wąskim menu)
    if (fs < 12) out.add('czcionka ' + Math.round(fs * 10) / 10 + ' px: ' + name(e) + ' „' + txt(e) + '”');
    if (!o.contrast || e.closest(':disabled, [aria-disabled="true"]')) continue;
    let op = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) op *= parseFloat(getComputedStyle(n).opacity);
    const fg = rgb(cs.color); if (!fg || op <= 0) continue;
    const bg = bgOf(e), f = over(Object.assign({}, fg, { a: fg.a * op }), bg);
    const l1 = lum(f), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const big = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight, 10) >= 700), need = big ? 3 : 4.5;
    if (ratio < need - 0.05) out.add('kontrast < ' + need + ': ' + name(e) + ' „' + txt(e) + '”');
  }
  if (o.targets) for (const e of document.querySelectorAll('button, a.btn, select, input:not([type=file]):not([type=hidden]), textarea, label.btn, summary')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || (e.matches('button, a.btn') && r.width < 43.5)) out.add('cel dotyku < 44 px: ' + name(e) + ' „' + txt(e) + '”');
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.add('poziome przewijanie');
  return [...out];
};

/** problemy na ekranie: { contrast: true, targets: true } */
const probe = (p, o = {}) => p.evaluate(PROBE, Object.assign({ contrast: true, targets: true }, o));

/** problemy spoza listy znanych (wpis listy = początek opisu albo wyrażenie regularne) */
const unknown = (found, known = []) => found.filter(f => !known.some(k => k instanceof RegExp ? k.test(f) : f.startsWith(k)));

module.exports = { probe, unknown };
