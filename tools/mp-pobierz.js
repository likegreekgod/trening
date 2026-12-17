#!/usr/bin/env node
/* Szkielet ruchu w panelu trenera (PR 4a analizy filmu): pliki MediaPipe Pose do web/mp/.
 * Pliki są duże (model 9,4 MB, wasm 14,7 MB), więc nie leżą w repozytorium: pobiera je publikacja (.github/workflows/pages.yml),
 * testy (.github/workflows/testy.yml, tests/trener.test.js) i ręcznie `npm run mp`. Każdy plik ma przypiętą wersję i skrót SHA-256:
 * inny plik pod tym samym adresem przerywa pobieranie, zamiast trafić na stronę.
 * Licencja: Apache 2.0 (@mediapipe/tasks-vision i model Pose Landmarker), web/mp/README.md.
 * Bez zależności: paczka npm to tar.gz, rozpakowany tu kilkoma liniami (zlib + nagłówki tar po 512 B). */
'use strict';
const fs = require('fs'), path = require('path'), https = require('https'), zlib = require('zlib'), crypto = require('crypto');

const DIR = path.join(__dirname, '..', 'web', 'mp');
const PKG = 'https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-1.2.3.tgz';   // pilnowane są skróty plików wyjętych z paczki (niżej)
const FILES = {
  'vision_bundle.mjs': { from: 'package/vision_bundle.mjs', sha: 'fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5' },
  'vision_wasm_internal.js': { from: 'package/wasm/vision_wasm_internal.js', sha: '2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309' },
  'vision_wasm_internal.wasm': { from: 'package/wasm/vision_wasm_internal.wasm', sha: '225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf' },
};
const MODEL = { name: 'pose_landmarker_full.task', url: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task',
  sha: '5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1' };

const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const ok = (name, want) => { const f = path.join(DIR, name); return fs.existsSync(f) && (!want || sha(fs.readFileSync(f)) === want); };
function get(url, n = 0){
  return new Promise((res, rej) => https.get(url, r => {
    if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && n < 5) { r.resume(); return res(get(new URL(r.headers.location, url).href, n + 1)); }
    if (r.statusCode !== 200) { r.resume(); return rej(new Error(url + ': HTTP ' + r.statusCode)); }
    const parts = []; r.on('data', d => parts.push(d)); r.on('end', () => res(Buffer.concat(parts))); r.on('error', rej);
  }).on('error', rej));
}
/** pliki z archiwum tar: {ścieżka → Buffer} (tylko zwykłe pliki, ścieżki do 100 znaków + prefix ustar) */
function untar(buf){
  const out = {};
  for (let o = 0; o + 512 <= buf.length;) {
    const h = buf.subarray(o, o + 512); if (!h[0]) break;
    const str = (a, b) => h.subarray(a, b).toString('utf8').replace(/\0.*$/s, '');
    const name = (str(345, 500) ? str(345, 500) + '/' : '') + str(0, 100), size = parseInt(str(124, 136).trim() || '0', 8), type = String.fromCharCode(h[156] || 48);
    if (type === '0') out[name] = buf.subarray(o + 512, o + 512 + size);
    o += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}
async function main(){
  fs.mkdirSync(DIR, { recursive: true });
  const need = Object.keys(FILES).filter(n => !ok(n, FILES[n].sha));
  if (need.length) {
    const tar = untar(zlib.gunzipSync(await get(PKG)));
    for (const n of need) {
      const b = tar[FILES[n].from]; if (!b) throw new Error('W paczce brak ' + FILES[n].from);
      if (FILES[n].sha && sha(b) !== FILES[n].sha) throw new Error(n + ': inny skrót SHA-256 niż przypięty (' + sha(b) + ')');
      fs.writeFileSync(path.join(DIR, n), b); console.log('mp: ' + n + ' (' + (b.length / 1048576).toFixed(1) + ' MB)');
    }
  }
  if (!ok(MODEL.name, MODEL.sha)) {
    const b = await get(MODEL.url);
    if (sha(b) !== MODEL.sha) throw new Error(MODEL.name + ': inny skrót SHA-256 niż przypięty (' + sha(b) + ')');
    fs.writeFileSync(path.join(DIR, MODEL.name), b); console.log('mp: ' + MODEL.name + ' (' + (b.length / 1048576).toFixed(1) + ' MB)');
  }
  if (!need.length && ok(MODEL.name, MODEL.sha)) console.log('mp: pliki MediaPipe są już w web/mp/');
}
module.exports = { DIR, FILES, MODEL, untar };
if (require.main === module) main().catch(e => { console.error('mp: ' + e.message); process.exit(1); });
