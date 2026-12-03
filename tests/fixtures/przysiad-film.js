// Syntetyczny film do testu szkieletu (tests/trener.test.js, „szkielet ruchu”): rysowana postać z boku robi 2 przysiady, 4,4 s, 30 kl./s, 720 × 1280.
// Bez prawdziwych ludzi (repo publiczne, RODO). Prawdziwe kąty: kolano 166° stojąc, 54° na dole; tułów 8° → 43° od pionu.
// Uruchomienie: node tests/fixtures/przysiad-film.js  (Playwright + ffmpeg z libvpx-vp9) → tests/fixtures/przysiad.webm
'use strict';
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const DRAW = `
const c = document.getElementById('c'), x = c.getContext('2d'), R = d => d * Math.PI / 180;
// syntetyczna postać z boku (zwrócona w prawo), przysiad: d = 0 stoi, 1 = dół
window.pose = d => {
  const A = [380, 1080], Ls = 215, Lt = 225, Lb = 270;
  const ps = R(6 + 30 * d), at = R(8 + 92 * d), b = R(8 + 38 * d);
  const K = [A[0] + Ls * Math.sin(ps), A[1] - Ls * Math.cos(ps)];
  const H = [K[0] - Lt * Math.sin(at), K[1] - Lt * Math.cos(at)];
  const S = [H[0] + Lb * Math.sin(b), H[1] - Lb * Math.cos(b)];
  return { A, K, H, S, b };
};
const lim = (p, q, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); };
window.frame = d => {
  // tło: ściana siłowni, podłoga, listwa
  let g = x.createLinearGradient(0, 0, 0, 1280); g.addColorStop(0, '#c9c4bb'); g.addColorStop(0.83, '#b5aea3'); g.addColorStop(0.831, '#6d5a48'); g.addColorStop(1, '#4e3f33');
  x.fillStyle = g; x.fillRect(0, 0, 720, 1280);
  x.fillStyle = '#8f877c'; x.fillRect(0, 300, 720, 14); x.fillStyle = '#9c958a'; for (let i = 0; i < 720; i += 180) x.fillRect(i, 0, 4, 1062);
  const { A, K, H, S, b } = pose(d), skin = '#c98f6d', skinD = '#a8704f', shirt = '#2f5a8a', shorts = '#232628';
  const E = [S[0] + 260, S[1] + 20], Eb = [S[0] + 125, S[1] + 25];             // ramiona wyciągnięte w przód
  const N = [S[0] + 22 * Math.sin(b), S[1] - 40], Hd = [N[0] + 14, N[1] - 62];
  const shoe = (a, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(a[0] - 40, a[1] - 20); x.quadraticCurveTo(a[0] - 46, a[1] + 30, a[0] - 30, a[1] + 34); x.lineTo(a[0] + 118, a[1] + 34); x.quadraticCurveTo(a[0] + 130, a[1] + 6, a[0] + 70, a[1] - 6); x.lineTo(a[0] + 20, a[1] - 30); x.closePath(); x.fill(); x.fillStyle = '#222'; x.fillRect(a[0] - 34, a[1] + 28, 152, 8); };
  // dalsza noga (ciemniej, lekko z tyłu)
  const o = [-18, -6], A2 = [A[0] + o[0], A[1]], K2 = [K[0] + o[0], K[1] + o[1]], H2 = [H[0] + o[0], H[1] + o[1]];
  shoe(A2, '#b9b6af'); lim(K2, A2, 56, '#15171b'); lim(H2, K2, 80, '#15171b'); lim(H2, [H2[0] + (K2[0] - H2[0]) * 0.55, H2[1] + (K2[1] - H2[1]) * 0.55], 90, '#16181a');
  // bliższa noga
  shoe(A, '#e8e6e1');
  lim(K, A, 66, '#1c1f24'); lim(K, A, 56, '#3a3f48');                                    // podudzie
     // kostka
  lim(H, K, 94, '#1c1f24'); lim(H, K, 84, '#3a3f48');                                    // udo
  x.fillStyle = '#454b55'; x.beginPath(); x.arc(K[0] + 8, K[1], 22, 0, 7); x.fill();   // rzepka
  // spodenki: górna połowa uda
  const mid = [H[0] + (K[0] - H[0]) * 0.55, H[1] + (K[1] - H[1]) * 0.55]; lim(H, mid, 98, shorts);
  x.fillStyle = shorts; x.beginPath(); x.arc(H[0], H[1], 56, 0, 7); x.fill();
  // tułów w koszulce
  lim(H, S, 120, '#244a73'); lim([H[0] + 6, H[1] - 6], [S[0] + 4, S[1] + 10], 108, shirt);
  lim(N, Hd, 46, skin);                                                         // szyja
  lim(S, Eb, 46, shirt); lim(Eb, E, 40, skin);                                   // ręka
  x.fillStyle = skin; x.beginPath(); x.arc(E[0], E[1], 26, 0, 7); x.fill();
  // głowa z profilu: twarz, nos, oko, ucho, włosy
  x.fillStyle = skin; x.beginPath(); x.ellipse(Hd[0], Hd[1], 62, 74, 0, 0, 7); x.fill();
  x.beginPath(); x.moveTo(Hd[0] + 56, Hd[1] - 12); x.lineTo(Hd[0] + 80, Hd[1] + 14); x.lineTo(Hd[0] + 56, Hd[1] + 20); x.fill();
  x.fillStyle = '#2a1a12'; x.beginPath(); x.ellipse(Hd[0] - 8, Hd[1] - 46, 66, 38, -0.15, Math.PI, 2.2 * Math.PI); x.fill();
  x.beginPath(); x.ellipse(Hd[0] - 40, Hd[1] - 20, 26, 46, 0.3, 0, 7); x.fill();
  x.fillStyle = '#fff'; x.beginPath(); x.ellipse(Hd[0] + 36, Hd[1] - 8, 9, 6, 0, 0, 7); x.fill();
  x.fillStyle = '#2b1d14'; x.beginPath(); x.arc(Hd[0] + 39, Hd[1] - 8, 4.5, 0, 7); x.fill();
  x.strokeStyle = '#2b1d14'; x.lineWidth = 4; x.beginPath(); x.moveTo(Hd[0] + 26, Hd[1] - 22); x.lineTo(Hd[0] + 48, Hd[1] - 24); x.stroke();
  x.fillStyle = skinD; x.beginPath(); x.ellipse(Hd[0] - 6, Hd[1] + 4, 12, 18, 0, 0, 7); x.fill();
  x.strokeStyle = '#7a3e2c'; x.lineWidth = 4; x.beginPath(); x.moveTo(Hd[0] + 40, Hd[1] + 38); x.lineTo(Hd[0] + 58, Hd[1] + 36); x.stroke();
  return c.toDataURL('image/png');
};
`;
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'przysiad-')), b = await chromium.launch(), p = await b.newPage();
  await p.setContent('<canvas id=c width=720 height=1280></canvas>'); await p.addScriptTag({ content: DRAW });
  for (let i = 0; i < 132; i++) {
    const t = i / 30, d = t < 0.4 ? 0 : (1 - Math.cos(2 * Math.PI * (t - 0.4) / 2)) / 2 * 0.92;   // 0,4 s stania, potem 2 powtórzenia po 2 s
    const u = await p.evaluate(d => frame(d), d);
    fs.writeFileSync(path.join(dir, 'f' + String(i).padStart(4, '0') + '.png'), Buffer.from(u.split(',')[1], 'base64'));
  }
  await b.close();
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', path.join(dir, 'f%04d.png'), '-c:v', 'libvpx-vp9', '-b:v', '1M', '-pix_fmt', 'yuv420p', path.join(__dirname, 'przysiad.webm')]);
  fs.rmSync(dir, { recursive: true });
})();
