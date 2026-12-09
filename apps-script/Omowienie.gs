/* ---------- omówienie filmu głosem (8.12.2026, docs/zmiany/2026-12-08-omowienie-serwer.md) ----------
 * Trener w panelu nagrywa głos i to, co robi z filmem serii klienta (pauza, przewinięcie, tempo, rysunki). Plik głosu idzie
 * na Dysk do folderu serii klienta (uploadInit_ z kind 'glos', obok filmu), a scenariusz ruchów do Log.omowienie (JSON,
 * ostatnia kolumna). Klient odtwarza głos i te same ruchy na oryginalnym filmie (zegarem jest głos), plik czyta glosPart.
 * Log.omowienie = {v: 1, f: id pliku na Dysku, dur: sekundy, mime, at, ev: [{t, k, …}]}:
 *   t = chwila w nagraniu (s), k = 'play' {at, r} | 'pause' {at} | 'seek' {at} | 'rate' {r} | 'draw' {i: rysunek jak w Log.rysunki} | 'undo' | 'clear';
 *   at = chwila filmu (s), r = tempo ¼ / ½ / 1.
 * Szkic i ocena techniczna: /film-omowienie-szkic/ (2.12), strona testowa web/test/glos/ (4.12).
 */
const OM_MAX_S = 180;                             // najdłuższe omówienie (3:00)
const OM_MAX_ = { ev: 400, len: 40000, t: 36000 };
const OM_K_ = ['play', 'pause', 'seek', 'rate', 'draw', 'undo', 'clear'];
const OM_RATES_ = [0.25, 0.5, 1];
const GLOS_MAX = 25 * 1024 * 1024;               // 3 min AAC to ok. 1,5–3 MB; zapas na inne formaty
const GLOS_EXT = /\.(m4a|mp4|aac|webm|weba|ogg|oga|opus|mp3|wav)$/i;
const OM_KOM = '🎙 Omówienie';                    // linia w komentarz_trenera: znacznik NOWE, przeczytane i wieczorny mail bez zmian

/** Czysta: '' = plik głosu można wysłać, inaczej powód po polsku. meta: {size, mimeType, fileName} */
function glosOk_(meta) {
  const m = meta || {}, size = Number(m.size), type = String(m.mimeType || ''), name = String(m.fileName || '');
  if (!(size > 0)) return 'Puste nagranie.';
  if (size > GLOS_MAX) return 'Nagranie jest za duże (najwyżej 25 MB).';
  if (type && !/^audio\//i.test(type) && !(/octet-stream/i.test(type) && GLOS_EXT.test(name))) return 'To nie jest nagranie głosu (' + type + ').';
  if (!type && !GLOS_EXT.test(name)) return 'To nie jest nagranie głosu.';
  return '';
}

/** Czysta: m:ss z sekund (134 → „2:14”). */
function omCzas_(s) {
  s = Math.max(0, Math.round(Number(s) || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

/**
 * Czysta: dowolne wejście → tekst JSON do Log.omowienie albo '' (bez omówienia). Złe ruchy wypadają, kolejność po t.
 * Rysunek ruchu 'draw' przechodzi przez rysunkiNorm_ (ten sam format i limity co Log.rysunki).
 */
function omowienieNorm_(raw) {
  let o = raw;
  if (o === undefined || o === null) return '';
  if (typeof o === 'string') { const s = o.trim(); if (!s) return ''; try { o = JSON.parse(s); } catch (e) { throw new Error('Omówienie: zły format.'); } }
  if (!o || typeof o !== 'object') throw new Error('Omówienie: zły format.');
  const f = String(o.f || '').trim();
  if (!/^[\w-]{20,}$/.test(f)) throw new Error('Omówienie: brak pliku głosu na Dysku.');
  const dur = Math.round((Number(o.dur) || 0) * 10) / 10;
  if (!(dur > 0)) throw new Error('Omówienie: puste nagranie.');
  if (dur > OM_MAX_S + 5) throw new Error('Omówienie jest za długie (najwyżej ' + omCzas_(OM_MAX_S) + ').');
  const mime = String(o.mime || 'audio/mp4').slice(0, 60);
  if (!/^audio\/[\w.+-]+(;.*)?$/i.test(mime)) throw new Error('Omówienie: zły format nagrania.');
  const list = Array.isArray(o.ev) ? o.ev : [];
  if (list.length > OM_MAX_.ev) throw new Error('Za dużo ruchów w omówieniu (najwyżej ' + OM_MAX_.ev + ').');
  const r1 = v => Math.round(v * 100) / 100, sec = (v, hi) => Math.min(hi, Math.max(0, r1(Number(v) || 0)));
  const ev = [];
  list.forEach(e => {
    if (!e || OM_K_.indexOf(e.k) < 0 || !isFinite(Number(e.t))) return;
    const x = { t: sec(e.t, dur), k: e.k };
    if (e.k === 'play' || e.k === 'pause' || e.k === 'seek') { if (!isFinite(Number(e.at))) return; x.at = sec(e.at, OM_MAX_.t); }
    if (e.k === 'play' || e.k === 'rate') { const r = Number(e.r === undefined && e.k === 'play' ? 1 : e.r); if (OM_RATES_.indexOf(r) < 0) return; x.r = r; }
    if (e.k === 'draw') { const t = rysunkiNorm_({ items: [e.i] }); if (!t) return; x.i = JSON.parse(t).items[0]; }
    ev.push(x);
  });
  ev.sort((a, b) => a.t - b.t);                    // stabilne: ruchy w tej samej chwili zostają w kolejności nagrania
  const txt = JSON.stringify({ v: 1, f: f, dur: dur, mime: mime, at: String(o.at || '').slice(0, 30), ev: ev });
  if (txt.length > OM_MAX_.len) throw new Error('Omówienie jest za duże (najwyżej ' + OM_MAX_.len + ' znaków). Mniej rysunków odręcznych albo krótsze nagranie.');
  return txt;
}

/** Czysta: tekst JSON z Log.omowienie → {f, dur, n} albo null (puste albo zepsute). */
function omInfo_(txt) {
  const s = String(txt === undefined || txt === null ? '' : txt).trim(); if (!s) return null;
  try { const o = JSON.parse(s); return o && o.f && o.dur > 0 ? { f: String(o.f), dur: Number(o.dur), n: (o.ev || []).length } : null; } catch (e) { return null; }
}

/** Czysta: komentarz_trenera + długość omówienia (s, 0 = usunięte) → komentarz z linią „🎙 Omówienie m:ss” na górze (stara linia znika). */
function omKom_(text, dur) {
  const lines = String(text === undefined || text === null ? '' : text).split('\n').filter(l => l.trim().indexOf(OM_KOM) !== 0);
  while (lines.length && !lines[0].trim()) lines.shift();
  return (Number(dur) > 0 ? [OM_KOM + ' ' + omCzas_(dur)] : []).concat(lines).join('\n').trim();
}

/** Start wysyłki głosu z panelu do serii klienta → {url} sesji resumable (plik w folderze serii, obok filmu). */
function trOmowienieWgraj(id, meta) {
  id = String(id || '').trim().toLowerCase();
  meta = Object.assign({}, meta || {}, { kind: 'glos' });
  if (!/^https:\/\/[\w.-]+(:\d+)?$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(String(meta.origin || ''))) throw new Error('Brak adresu strony panelu.');
  const e = trFilmSeria_({ week: meta.week, day: meta.day, order: meta.order, set: meta.set, name: meta.name, date: meta.date });
  if (e.error) throw new Error(e.error);
  return { url: uploadInit_(clientOf_(trRow_(id)), meta) };
}

/**
 * Zapis omówienia serii (zastępuje poprzednie; om puste = usuń). opt.kom (domyślnie tak) = linia „🎙 Omówienie m:ss”
 * w komentarz_trenera, żeby klient dostał NOWE i mail. Poprzedni plik głosu, jeśli inny, idzie do kosza Dysku.
 */
function trOmowienie(id, week, day, order, set, om, opt) {
  id = String(id || '').trim().toLowerCase();
  opt = opt || {};
  const txt = omowienieNorm_(om), info = omInfo_(txt);
  trRow_(id);
  const lid = trLogId_(id, week, day, order, set);
  let old = null, kom = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const sh = sheet_('Log', LOG_HEADERS), head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const col = head.indexOf('omowienie') + 1, ck = head.indexOf('komentarz_trenera') + 1;
    const hit = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).createTextFinder(lid).matchEntireCell(true).findNext();
    if (!hit || col < 1) throw new Error('Nie ma tej serii w zakładce Log (' + lid + ').');
    old = omInfo_(sh.getRange(hit.getRow(), col).getValue());
    sh.getRange(hit.getRow(), col).setValue(plain_(txt));
    if (opt.kom !== false && ck > 0) {
      kom = omKom_(sh.getRange(hit.getRow(), ck).getValue(), info ? info.dur : 0);
      sh.getRange(hit.getRow(), ck).setValue(plain_(kom));
    }
  } finally { lock.releaseLock(); }
  if (old && (!info || old.f !== info.f)) { try { DriveApp.getFileById(old.f).setTrashed(true); } catch (e) {} }   // stare nagranie do kosza (30 dni)
  return { om: txt, dur: info ? info.dur : 0, n: info ? info.n : 0, kom: kom, at: new Date().toISOString() };
}

/** Głos omówienia dla klienta, kawałkami jak filmPart: {id wiersza Logu, start} → {b64, start, size, type}. Tylko seria tego klienta. */
function glosPart(key, r) {
  return drivePart_(mustClient_(key), r, 'glos');
}
