// Ruch syntetyczny do testów analizy ścieżki i VBT (metry, y w górę od startu, 30 kl/s). Szum deterministyczny ±1 mm.
const ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u);
const noise = k => (((k * 9301 + 49297) % 233280) / 233280 - 0.5) * 0.002;

/** rwanie z przysiadem: ciąg do 96 cm, wejście pod sztangę (−17 cm), pauza, wstanie */
function snatchAt(T) {
  if (T < 0.95) { const u = T / 0.95; return { y: 0.96 * (1 - Math.cos(Math.PI * Math.pow(u, 1.6))) / 2, x: -0.035 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + 0.05 * ss((u - 0.62) / 0.38) }; }
  if (T < 1.18) { const u = (T - 0.95) / 0.23; return { y: 0.96 - 0.17 * ss(u), x: 0.05 - 0.09 * ss(u) }; }
  if (T < 1.6) return { y: 0.79, x: -0.04 };
  const u = Math.min(1, (T - 1.6) / 1.3); return { y: 0.79 + 0.86 * ss(u), x: -0.04 + 0.015 * ss(u) };
}
/** przysiad / wyciskanie: 3 powtórzenia po 50 cm, coraz wolniej (0,6 / 0,7 / 0,8 s w górę) */
const UP = [0.6, 0.7, 0.8], ROM = 0.5, HOLD = 0.3, DOWN = 0.8;
function strengthAt(T) {
  let t = T - 0.3;                                   // 0,3 s bezruchu na początku
  if (t < 0) return { x: 0, y: 0 };
  for (const up of UP) {
    if (t < up) return { x: 0.01 * Math.sin(Math.PI * t / up), y: ROM * ss(t / up) };
    t -= up; if (t < HOLD) return { x: 0, y: ROM };
    t -= HOLD; if (t < DOWN) return { x: 0, y: ROM * (1 - ss(t / DOWN)) };
    t -= DOWN; if (t < HOLD) return { x: 0, y: 0 };
    t -= HOLD;
  }
  return { x: 0, y: 0 };
}
const sample = (at, dur, fps = 30) => Array.from({ length: Math.round(dur * fps) + 1 }, (_, k) => {
  const T = k / fps, p = at(T); return { t: T, x: p.x + noise(k), y: p.y + noise(k + 7) };
});
/** prawdziwa szczytowa prędkość pionowa (gęste próbkowanie) */
const trueVmax = (at, dur) => { let m = 0; for (let T = 0; T < dur; T += 0.001) m = Math.max(m, (at(T + 0.001).y - at(T).y) / 0.001); return m; };

/** przysiad od góry: zejście 1,8 / 1,4 / 1,0 s, pauza 0,3 s, w górę 0,7 s, 55 cm; tor odjeżdża 2 / 4 / 7 cm w powtórzeniu */
const SQ_DOWN = [1.8, 1.4, 1.0], SQ_DRIFT = [0.02, 0.04, 0.07], SQ_ROM = [0.55, 0.55, 0.5];
function squatAt(T) {
  let t = T - 0.3, top = 0;
  if (t < 0) return { x: 0, y: 0 };
  for (let i = 0; i < 3; i++) {
    const d = SQ_DOWN[i], r = SQ_ROM[i], w = SQ_DRIFT[i];
    if (t < d) return { x: w * ss(t / d), y: top - r * ss(t / d) }; t -= d;
    if (t < 0.3) return { x: w, y: top - r }; t -= 0.3;
    if (t < 0.7) return { x: w * (1 - ss(t / 0.7)), y: top - r + r * ss(t / 0.7) }; t -= 0.7;
    if (t < 0.6) return { x: 0, y: top }; t -= 0.6;
  }
  return { x: 0, y: 0 };
}
/** dowolny punkt w px filmu (17.12.2026): ściąganie drążka wyciągu, 6 powtórzeń; uchwyt w dół o 200 px (y obrazu rośnie w dół),
 *  ruch w dół (koncentryka) coraz wolniej, pauza 0,4 s, powrót 2,5 s, pauza 0,6 s; ang = kierunek ruchu (90° = pion, 0° = poziom) */
const PD_CON = [0.9, 1.0, 1.0, 1.1, 1.3, 1.5], PD_HOLD = 0.4, PD_ECC = 2.5, PD_REST = 0.6;
function pulldownAt(T, ang = 90) {
  const c = Math.cos(ang * Math.PI / 180), s = Math.sin(ang * Math.PI / 180), at = d => ({ x: 640 + 200 * d * c, y: 300 + 200 * d * s });
  let t = T - 0.5; if (t < 0) return at(0);
  for (const con of PD_CON) {
    if (t < con) return at(ss(t / con)); t -= con;
    if (t < PD_HOLD) return at(1); t -= PD_HOLD;
    if (t < PD_ECC) return at(1 - ss(t / PD_ECC)); t -= PD_ECC;
    if (t < PD_REST) return at(0); t -= PD_REST;
  }
  return at(0);
}
const pxNoise = k => Math.sin(k * 1.7) * 0.8;
const pulldown = (ang = 90) => Array.from({ length: 30 * 30 + 1 }, (_, k) => { const p = pulldownAt(k / 30, ang); return { t: k / 30, x: p.x + pxNoise(k), y: p.y + pxNoise(k + 5) }; });
/** podrzut (25.12.2026): zarzut do 1,05 m, łapanie 0,78, wstanie 1,42, pauza na barkach 1,3 s, bicie góry: ugięcie 12 cm, wybicie do 1,92,
 *  nożyce 1,84, pauza, powrót 1,98 (m, y w górę od startu); zarzut = clean, bicie góry = jerk */
function cleanJerkAt(T) {
  if (T < 0.9) { const u = T / 0.9; return { y: 1.05 * (1 - Math.cos(Math.PI * Math.pow(u, 1.6))) / 2, x: -0.03 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + 0.045 * ss((u - 0.62) / 0.38) }; }
  if (T < 1.12) { const u = (T - 0.9) / 0.22; return { y: 1.05 - 0.27 * ss(u), x: 0.045 - 0.075 * ss(u) }; }
  if (T < 1.5) return { y: 0.78, x: -0.03 };
  if (T < 2.7) { const u = (T - 1.5) / 1.2; return { y: 0.78 + 0.64 * ss(u), x: -0.03 + 0.02 * ss(u) }; }
  if (T < 4.0) return { y: 1.42, x: -0.01 };
  if (T < 4.35) { const u = (T - 4.0) / 0.35; return { y: 1.42 - 0.12 * ss(u), x: -0.01 }; }
  if (T < 4.75) { const u = (T - 4.35) / 0.4; return { y: 1.30 + 0.62 * Math.sin(Math.PI / 2 * u), x: -0.01 + 0.025 * u }; }
  if (T < 4.92) { const u = (T - 4.75) / 0.17; return { y: 1.92 - 0.08 * ss(u), x: 0.015 - 0.02 * ss(u) }; }
  if (T < 5.5) return { y: 1.84, x: -0.005 };
  if (T < 6.4) { const u = (T - 5.5) / 0.9; return { y: 1.84 + 0.14 * ss(u), x: -0.005 }; }
  return { y: 1.98, x: -0.005 };
}
/** samo bicie góry ze stojaków: 0,3 s bezruchu na barkach, potem jak w podrzucie (y od barków) */
const jerkAt = T => { const p = cleanJerkAt(T + 3.7); return { x: p.x + 0.01, y: p.y - 1.42 }; };
module.exports = { cleanJerkAt, jerkAt, cleanJerk: () => sample(cleanJerkAt, 7.2), jerk: () => sample(jerkAt, 3.4), pulldown, pulldownAt, PD_CON, PD_HOLD, PD_ECC, PD_REST, squat: () => sample(squatAt, 9.5), SQ_DOWN, SQ_DRIFT, SQ_ROM,
  snatchAt, strengthAt, sample, trueVmax, UP, ROM,
  snatch: () => sample(snatchAt, 3.1), strength: () => sample(strengthAt, 0.3 + UP.reduce((s, u) => s + u + HOLD + DOWN + HOLD, 0))
};
