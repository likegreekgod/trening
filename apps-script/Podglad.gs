/**
 * Podgląd dla Claude: osobny, mały plik „Trening – podgląd dla Claude” (folder „Trening – Klienci”)
 * z jedną zakładką „Ostatnie sesje”: 5 ostatnich jednostek każdej osoby (aktywni klienci i trener),
 * osoby alfabetycznie po imieniu, w obrębie osoby od najnowszej. Nieaktywni (Klienci D = NIE) pominięci.
 * Jedna sesja = wiersz „— sesja —” (RPE sesji, samopoczucie, czas, uwagi) + wiersz na każde ćwiczenie
 * (plan: kg, serie×powt., RPE; wykonanie: kg, serie×powt., RPE, serie; notatki).
 * Ból z Sesje.bol w notatkach wiersza „— sesja —” („ból: kolano 3/10; bark 2/10”; od 18.11.2026 na prośbę trenera).
 * Druga zakładka „Stan ciała”: wpisy z zakładki Stan (ból / napięcie poza sesją) z ostatnich 28 dni, wszyscy klienci, od najnowszych.
 * Bez komentarzy trenera.
 *
 * Tylko czyta arkusz z danymi i pisze do osobnego pliku; nie zmienia żadnej zakładki ani funkcji z Code.gs.
 * Odświeżanie: wyzwalacz co PODGLAD_CO (30) min (`podgladWyzwalacz_`, instaluje go `instalujWyzwalacze`); plik przepisywany tylko po zmianie.
 * ID pliku: właściwość skryptu PODGLAD_ID (nie wpisuj go do repo).
 */

const PODGLAD_NAZWA = 'Trening – podgląd dla Claude';
const PODGLAD_ZAKLADKA = 'Ostatnie sesje';
const PODGLAD_SESJE = 5;   // na osobę
const PODGLAD_HEADERS = ['data', 'klient', 'sesja', 'cwiczenie', 'plan_kg', 'plan_serie_x_powt', 'plan_rpe',
  'wyk_kg', 'wyk_serie_x_powt', 'wyk_rpe', 'wyk_serie', 'notatki', 'plan_tempo'];   // plan_tempo na końcu (28.11): kolejność starszych kolumn bez zmian
const PODGLAD_STAN = 'Stan ciała';
const PODGLAD_STAN_DNI = 28;
const PODGLAD_STAN_HEADERS = ['data', 'klient', 'miejsce', 'strona', 'ocena', 'kontekst', 'cwiczenie', 'notatka'];
const PG_LOG_COLS = ['zapisano', 'klient', 'tydzien', 'jednostka', 'data', 'nr_cw', 'cwiczenie', 'seria', 'kg', 'powt',
  'rpe', 'wykonane', 'uwagi', 'typ', 'zamiana', 'tempo', 'strony', 'uklad'];   // bez „sciezka” (duży JSON)

/** Czysta funkcja: wiersze widoku (bez nagłówka). opts: { localDay, limit (sesji na osobę) }. */
function podglad_(plan, log, ses, klienci, opts) {
  opts = opts || {};
  const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  const s_ = v => blank_(v) ? '' : String(v).trim();
  const num = v => { const x = n_(v); return isFinite(x) ? String(Math.round(x * 100) / 100).replace('.', ',') : s_(v); };
  const ts = v => { const t = v instanceof Date ? v.getTime() : Date.parse(String(v || '')); return isFinite(t) ? t : 0; };
  const dayOf = v => { if (blank_(v)) return ''; const d = day_(v); return isNaN(d) ? '' : iso_(d); };
  const key = r => [lc(r.klient), s_(r.tydzien), s_(r.jednostka)].join('|');
  const imie = {}, off = {};
  (klienci || []).forEach(k => {
    if (blank_(k.klient_id)) return;
    imie[lc(k.klient_id)] = s_(k.imie) || s_(k.klient_id);
    if (String(k.aktywny).trim().toUpperCase() === 'NIE') off[lc(k.klient_id)] = true;
  });
  const AD = unitDates_(ses || [], opts.localDay);

  const U = {};   // sesja: klient|tydzien|jednostka
  const unit = r => { const k = key(r); return U[k] || (U[k] = { k, klient: lc(r.klient), tydzien: s_(r.tydzien), jednostka: s_(r.jednostka), plan: [], log: [], ses: null, last: 0, logDay: '' }); };
  (log || []).forEach(l => {
    if (!lc(l.klient)) return;
    const u = unit(l); u.log.push(l);
    u.last = Math.max(u.last, ts(l.zapisano));
    const d = dayOf(l.data); if (d > u.logDay) u.logDay = d;
  });
  (ses || []).forEach(s => { if (!lc(s.klient)) return; const u = unit(s); u.ses = s; u.last = Math.max(u.last, ts(s.zapisano)); });
  (plan || []).forEach(p => { const u = U[key(p)]; if (u) u.plan.push(p); });

  const units = Object.keys(U).map(k => U[k]).filter(u => !off[u.klient]);
  units.forEach(u => { u.date = AD[u.k] || u.logDay || (u.ses ? dayOf(u.ses.data) : '') || (u.plan[0] ? dayOf(u.plan[0].data) : ''); });
  const who = u => imie[u.klient] || u.klient;
  units.sort((a, b) => who(a).localeCompare(who(b), 'pl') || a.klient.localeCompare(b.klient)
    || (b.date > a.date ? 1 : b.date < a.date ? -1 : b.last - a.last));
  const per = {}, lim = opts.limit || PODGLAD_SESJE;

  const out = [];
  units.filter(u => (per[u.klient] = (per[u.klient] || 0) + 1) <= lim).forEach(u => {
    const p0 = u.plan[0] || {};
    const name = [s_(p0.blok), 'tydz. ' + u.tydzien, u.jednostka, s_(p0.tytul)].filter(Boolean).join(' · ') + (own_(p0) ? ' (własny)' : led_(p0) ? ' (z trenerem)' : '');
    const head = [u.date, who(u), name];
    const s = u.ses, sn = [];
    if (s) {
      if (!blank_(s.rpe_sesji)) sn.push('RPE sesji ' + num(s.rpe_sesji));
      if (!blank_(s.samopoczucie)) sn.push('samopoczucie ' + num(s.samopoczucie) + '/5');
      if (!blank_(s.czas_min)) sn.push(num(s.czas_min) + ' min');
      if (s_(s.uwagi)) sn.push('uwagi: ' + s_(s.uwagi));
      const bol = pgBol_(s.bol);
      if (bol) sn.push('ból: ' + bol);
    } else sn.push('niezakończona (brak wpisu w Sesjach)');
    out.push(head.concat(['— sesja —', '', '', '', '', '', '', '', sn.join(' · '), '']));

    const byNr = {};
    u.plan.forEach(p => { byNr[s_(p.nr)] = { nr: s_(p.nr), p, l: [] }; });
    u.log.forEach(l => { const n = s_(l.nr_cw); (byNr[n] || (byNr[n] = { nr: n, p: null, l: [] })).l.push(l); });
    Object.keys(byNr).map(n => byNr[n]).sort((a, b) => ((a.p ? posOf_(a.p) : n_(a.nr)) - (b.p ? posOf_(b.p) : n_(b.nr))) || (n_(a.nr) - n_(b.nr)) || (a.nr > b.nr ? 1 : -1)).forEach(e => {
      const p = e.p || {}, notes = [];
      if (zr_(p) === 'dopisane') notes.push('dopisane przez trenera poza planem'); else if (added_(p)) notes.push('dodane przez klienta'); else if (removed_(p)) notes.push('usunięte przez klienta');
      const skip = e.l.filter(l => /SKIP/.test(String(l.typ || '')));
      const sets = e.l.filter(l => String(l.wykonane).toUpperCase() === 'TAK' && !/^R/i.test(s_(l.seria)) && s_(l.seria) !== '0')
        .sort((a, b) => { const o = x => /^D/i.test(s_(x.seria)) ? 1000 + (parseInt(s_(x.seria).slice(1), 10) || 0) : (n_(x.seria) || 0); return o(a) - o(b); });
      const swap = (e.l.find(l => s_(l.zamiana)) || {}).zamiana;
      const done = sets[0] || e.l.find(l => !/SKIP/.test(String(l.typ || ''))) || {};
      const ex = s_(done.cwiczenie) || s_(p.cwiczenie) || (e.l[0] ? s_(e.l[0].cwiczenie) : '');
      // plan
      let pkg = s_(p.kg);
      if (!pkg && !blank_(p.procent)) { const x = n_(p.procent); pkg = isFinite(x) ? Math.round(x <= 1.5 ? x * 100 : x) + '%' : s_(p.procent); }
      else pkg = num(pkg);
      const pser = e.p ? s_(p.serie) + '×' + txt_(p.powt) : '';
      const prpe = blank_(p.rpe_max) ? '' : '≤' + num(p.rpe_max);
      // wykonanie
      const kgs = sets.map(l => n_(l.kg)).filter(isFinite);
      const wkg = kgs.length ? num(Math.max.apply(null, kgs)) : (sets[0] ? s_(sets[0].kg) : '');
      const reps = sets.map(l => setReps_({ powt: txt_(l.powt), uklad: l.uklad }));
      const wser = !sets.length ? '' : reps.every(r => r === reps[0]) ? sets.length + '×' + reps[0] : reps.join(', ');
      const rpes = sets.map(l => n_(l.rpe)).filter(isFinite);
      const lo = Math.min.apply(null, rpes), hi = Math.max.apply(null, rpes);
      const wrpe = !rpes.length ? '' : lo === hi ? num(lo) : num(lo) + '–' + num(hi);
      const det = sets.map(l => {
        const t = String(l.typ || ''), d = /^D/i.test(s_(l.seria)) || /DROP/.test(t);
        return (d ? 'D ' : '') + num(l.kg) + '×' + setReps_(Object.assign({}, l, { powt: txt_(l.powt) })) + (/FAIL/.test(t) ? ' FAIL' : !blank_(l.rpe) ? ' @' + num(l.rpe) : '');
      }).join('; ');
      // notatki
      const note = (e.l.find(l => !/SKIP/.test(String(l.typ || '')) && s_(l.uwagi)) || {}).uwagi;
      if (note) notes.push('klient: ' + s_(note));
      if (swap) notes.push('zamiana: ' + s_(swap));
      if (skip.length) notes.push((sets.length ? 'skrócone' : 'pominięte') + (s_(skip[0].uwagi) ? ': ' + s_(skip[0].uwagi) : ''));
      else if (!sets.length && e.p) notes.push('brak wykonanych serii');
      if (!e.p) notes.push('poza planem');
      if (s_(p.uwagi)) notes.push('plan: ' + s_(p.uwagi));
      // tempo: wyjątki z Logu (puste = jak w planie)
      const ptempo = tempoOf_(p.tempo);
      if (emomRow_({ mode: p.tryb })) notes.push('EMOM');
      if (sets.some(l => s_(l.tempo) === '-')) notes.push('tempo nie wyszło');
      sets.forEach(l => { const t = s_(l.tempo) === '-' ? '' : tempoOf_(l.tempo); if (t && t !== ptempo) notes.push('seria ' + s_(l.seria) + ' tempo ' + t); });
      out.push(head.concat([ex, pkg, pser, prpe, wkg, wser, wrpe, det, notes.join(' · '), ptempo]));
    });
  });
  return out;
}

/** Czysta funkcja: Sesje.bol „kolano:3; bark:2” → „kolano 3/10; bark 2/10” (puste oceny pominięte). */
function pgBol_(v) {
  return String(v === undefined || v === null ? '' : v).split(';').map(x => {
    const i = x.lastIndexOf(':'), m = (i < 0 ? x : x.slice(0, i)).trim(), o = i < 0 ? '' : x.slice(i + 1).trim();
    return m && o !== '' ? m + ' ' + o.replace('.', ',') + '/10' : '';
  }).filter(Boolean).join('; ');
}

/**
 * Czysta funkcja: zakładka „Stan ciała” (bez nagłówka): wpisy Stanu z ostatnich `days` dni (licząc dziś), wszyscy klienci,
 * od najnowszych (data, potem chwila zapisu); klient = imię z Klientów. today = 'RRRR-MM-DD'.
 */
function podgladStan_(stan, klienci, today, days) {
  const s_ = v => blank_(v) ? '' : String(v).trim(), lc = v => s_(v).toLowerCase();
  const dayOf = v => { if (blank_(v)) return ''; const d = day_(v); return isNaN(d) ? '' : iso_(d); };
  const ts = v => { const t = v instanceof Date ? v.getTime() : Date.parse(String(v || '')); return isFinite(t) ? t : 0; };
  const from = iso_(new Date(day_(today).getTime() - ((days || PODGLAD_STAN_DNI) - 1) * 864e5));
  const imie = {};
  (klienci || []).forEach(k => { if (!blank_(k.klient_id)) imie[lc(k.klient_id)] = s_(k.imie) || s_(k.klient_id); });
  return (stan || []).map(r => ({ r, d: dayOf(r.data), t: ts(r.zapisano) }))
    .filter(x => lc(x.r.klient) && x.d && x.d >= from && x.d <= today)
    .sort((a, b) => (b.d > a.d ? 1 : b.d < a.d ? -1 : b.t - a.t))
    .map(({ r, d }) => [d, imie[lc(r.klient)] || s_(r.klient), s_(r.miejsce), s_(r.strona), s_(r.ocena), s_(r.kontekst), s_(r.cwiczenie), s_(r.notatka)]);
}

/** Odczyt wybranych kolumn zakładki (ciągłe odcinki), żeby nie czytać dużych kolumn (ścieżki VBT). */
function pgTable_(name, cols) {
  const sh = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  const h = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String), n = sh.getLastRow() - 1;
  const idx = cols.map(c => h.indexOf(c)).filter(i => i >= 0).sort((a, b) => a - b);
  const rows = Array.from({ length: n }, () => ({}));
  for (let i = 0; i < idx.length;) {
    let j = i; while (j + 1 < idx.length && idx[j + 1] === idx[j] + 1) j++;
    const v = sh.getRange(2, idx[i] + 1, n, idx[j] - idx[i] + 1).getValues();
    v.forEach((r, ri) => r.forEach((x, ci) => { rows[ri][h[idx[i] + ci]] = x; }));
    i = j + 1;
  }
  return rows;
}

/** Plik podglądu: z właściwości PODGLAD_ID, a gdy go nie ma (albo usunięty) — nowy w folderze „Trening – Klienci”. */
function podgladPlik_() {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('PODGLAD_ID');
  if (id) {
    try { const f = DriveApp.getFileById(id); if (!f.isTrashed()) return SpreadsheetApp.openById(id); } catch (e) { /* utworzymy nowy */ }
  }
  const ss = SpreadsheetApp.create(PODGLAD_NAZWA);
  DriveApp.getFileById(ss.getId()).moveTo(rootFolder_());
  ss.getSheets()[0].setName(PODGLAD_ZAKLADKA);
  props.setProperty('PODGLAD_ID', ss.getId());
  props.deleteProperty('PODGLAD_SIG');
  return ss;
}

/** Wyzwalacz co PODGLAD_CO min (i ręcznie z edytora): przelicza widok i zapisuje go tylko po zmianie. */
function odswiezPodglad() {
  const localDay = t => Utilities.formatDate(new Date(t), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const klienci = tableOf_('Klienci');
  const rows = podglad_(tableOf_('Plan'), pgTable_('Log', PG_LOG_COLS), tableOf_('Sesje'), klienci, { localDay });
  const stan = podgladStan_(tableOf_('Stan'), klienci, localDay(Date.now()), PODGLAD_STAN_DNI);
  const props = PropertiesService.getScriptProperties();
  const sig = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify([rows, stan])));
  if (sig === props.getProperty('PODGLAD_SIG') && props.getProperty('PODGLAD_ID')) return;
  const ss = podgladPlik_();
  const put = (name, headers, data) => {
    const sh = ss.getSheetByName(name) || ss.insertSheet(name);
    sh.clear();
    const all = [headers].concat(data);
    sh.getRange(1, 1, all.length, headers.length).setNumberFormat('@').setValues(plainRows_(all));
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  };
  put(PODGLAD_ZAKLADKA, PODGLAD_HEADERS, rows);
  put(PODGLAD_STAN, PODGLAD_STAN_HEADERS, stan);
  props.setProperty('PODGLAD_SIG', sig);
  Logger.log('Podgląd: ' + rows.length + ' wierszy, stan ciała: ' + stan.length + ' → ' + ss.getUrl());
}

/** Wyzwalacz odswiezPodglad co PODGLAD_CO min (Arkusz.gs); instaluje go też instalujWyzwalacze. */
function podgladWyzwalacz_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'odswiezPodglad').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('odswiezPodglad').timeBased().everyMinutes(PODGLAD_CO).create();
}
/** Z edytora: sam wyzwalacz podglądu (inne bez zmian) i pierwsze odświeżenie. */
function instalujPodglad() {
  podgladWyzwalacz_();
  odswiezPodglad();
}
