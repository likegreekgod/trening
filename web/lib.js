// Czyste funkcje aplikacji (bez DOM i sieci): index.html ładuje je jako window.TL, testy Node przez require (tests/lib.test.js).
(function (root) {
  const L = {};

  L.blank = v => v === '' || v === null || v === undefined;
  L.isNum = v => typeof v === 'number' && !isNaN(v);
  /** liczba z „97,5” / „97.5”; tekst (BW, guma) zostaje tekstem */
  L.num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? String(v || '') : n; };
  /** 97.5 → „97,5”; tekst bez zmian; puste → '' */
  L.fmtKg = v => L.blank(v) ? '' : (typeof v === 'number' ? String(v).replace('.', ',') : String(v));
  L.esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  L.plural = (n, one, few, many) => n === 1 ? one : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? few : many;
  /** kg w dół do 2,5 kg */
  L.floor25 = v => Math.floor(v / 2.5) * 2.5;
  /** w dół do skoku ćwiczenia (Ćwiczenia „skok”, 22.12.2026); bez skoku 2,5 kg */
  L.floorTo = (v, step) => !step || step === 2.5 ? L.floor25(v) : Math.round(Math.floor(v / step + 1e-9) * step * 100) / 100;
  /** numer serii: „3” → 3, „R1” / „D2” bez zmian */
  L.setKey = s => /^\d+$/.test(String(s)) ? +s : String(s);
  /** kompleks „2+1” = 3 podniesienia; „8/str”, „10 m”, „6-8” → pierwsza liczba */
  L.repsDefault = v => { const c = L.cxParse(v); return c ? L.cxSum(c) : parseInt(String(v).trim()); };
  /* ---------- kompleks (28.12): układ serii „(5+5)”, „(1+1+1)×3” = 3 rundy bez odkładania; Log.uklad, a Log.powt = suma ---------- */
  /** „1+1”, „(5+5)”, „(1+1+1)x3” → {p: [1, 1, 1], n: 3}; inaczej null (= cxParse_ w Code.gs) */
  L.cxParse = v => { const m = /^\(?\s*(\d{1,3}(?:\s*\+\s*\d{1,3})+)\s*\)?(?:\s*[x×*]\s*(\d{1,2}))?$/i.exec(String(v === undefined || v === null ? '' : v).trim());
    if (!m) return null;
    const p = m[1].split('+').map(Number), n = m[2] ? +m[2] : 1;
    return n > 0 && p.some(x => x > 0) ? { p, n } : null; };
  L.cxSum = c => c.p.reduce((a, b) => a + b, 0) * c.n;
  L.cxTxt = c => '(' + c.p.join('+') + ')' + (c.n > 1 ? '×' + c.n : '');
  /** powtórzenia z planu do pokazania: „1+1” → „(1+1)”, reszta bez zmian */
  L.repsTxt = v => { const c = L.cxParse(v); return c ? L.cxTxt(c) : String(v === undefined || v === null ? '' : v); };
  /** układ serii z Logu, tylko gdy zgadza się z powt (układ po poprawce samej liczby jest nieaktualny); inaczej '' */
  L.cxOf = l => { const c = L.cxParse(l && l.uklad); return c && L.cxSum(c) === nf(l.powt) ? L.cxTxt(c) : ''; };
  /** powtórzenia serii z Logu do pokazania: „L10/P8”, „(5+5)” albo liczba (= setReps_ w Code.gs) */
  L.setReps = l => L.sidesShow(l && l.strony).replace(' / ', '/') || L.cxOf(l) || String(!l || l.powt === undefined || l.powt === null ? '' : l.powt);
  /** nazwy części kompleksu: „Clean + Jerk” → ['Clean', 'Jerk']; nazwa bez podziału na n części → „Ćwiczenie 1”, … */
  L.cxNames = (name, n) => { const a = String(name || '').split(/\s+\+\s+/); return a.length === n ? a : Array.from({ length: n }, (_, i) => 'Ćwiczenie ' + (i + 1)); };
  /** ćwiczenie na czas: „30 s”, „45 sek” → 's', „2 min” → 'min', inaczej '' (wtedy w polu serii zamiast powtórzeń wpisuje się czas) */
  // jednostka ćwiczenia bez powtórzeń: „30 s” → 's', „2 min” → 'min', „20 m” (dystans, od 1.12) → 'm'; '' = powtórzenia.
  // Każda niepusta = bez tonażu, e1RM, wykresu siły i rekordu (serie liczą się normalnie); stoper tylko przy 's'.
  L.timeUnit = v => { const m = /^\s*\d+(?:[.,]\d+)?\s*(sekund|sek|sec|s|min|m)(?![a-ząćęłńóśźż])/i.exec(String(v === undefined || v === null ? '' : v)); return !m ? '' : /^min/i.test(m[1]) ? 'min' : /^m$/i.test(m[1]) ? 'm' : 's'; };
  /** zakres powtórzeń z planu: „8-12”, „8–12” → {lo: 8, hi: 12}; liczba, kompleks, „/str”, czas → null (klient wpisuje, ile zrobił) */
  L.repRange = v => { const m = /^\s*(\d+)\s*[-–]\s*(\d+)\s*$/.exec(String(v === undefined || v === null ? '' : v)); return m && +m[2] > +m[1] ? { lo: +m[1], hi: +m[2] } : null; };
  /* ---------- rodzaj obciążenia (30.11): ciężar w kg, masa ciała „BW”, guma z pomocą „guma czerwona” (tekst: bez tonażu i e1RM) ---------- */
  L.KG_TXT = 24;                                                        // najdłuższy tekst w kg (= KG_TXT_MAX w Code.gs)
  /** kg z planu / Logu → 'bw' | 'band' | 'kg' */
  L.loadKind = v => { const t = String(v === undefined || v === null ? '' : v).trim(); return /^bw$/i.test(t) ? 'bw' : /^guma\b/i.test(t) ? 'band' : 'kg'; };
  /** „guma czerwona” → „czerwona”, „guma” → '' */
  L.bandOf = v => L.loadKind(v) === 'band' ? String(v).trim().replace(/^guma\b[\s:·-]*/i, '').trim() : '';
  /** rodzaj + pole → wartość kg do zapisu: bw → „BW”, band → „guma” + kolor, kg → pole bez zmian */
  L.loadKg = (kind, v) => { const t = String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim();
    return kind === 'bw' ? 'BW' : kind === 'band' ? ('guma ' + t.replace(/^guma\b[\s:·-]*/i, '')).trim().slice(0, L.KG_TXT) : t; };
  /** ciężar z planu do pustych pól serii (4.12): liczba i guma z planu zostają; pusty albo „BW” → „BW” albo '' (kg).
   *  pref = wybór klienta dla ćwiczenia („⋯ → Masa ciała” / „Z ciężarem”: true / false, brak = undefined);
   *  bez wyboru: „BW” z planu; seen = co było w tej jednostce albo ostatnio: 'bw' (albo true) → „BW”, 'kg' → '';
   *  nic nie wiadomo → dflt (5.12: plan bez kg zwykle znaczy masę ciała, np. wykroki bułgarskie) */
  L.bwPlan = (planKg, pref, seen, dflt) => {
    const bw = L.loadKind(planKg) === 'bw';
    if (!L.blank(planKg) && String(planKg).trim() !== '' && !bw) return planKg;
    if (pref !== undefined) return pref ? 'BW' : '';
    if (bw || seen === true || seen === 'bw') return 'BW';
    return seen === 'kg' ? '' : dflt ? 'BW' : '';
  };
  /** czy BW ma być domyślne przy pustym kg w planie (5.12): nie w korekcyjnych K (gumy, rozciąganie) i nie na minuty / metry */
  L.bwDefault = (prio, reps) => String(prio || '').toUpperCase() !== 'K' && !/^(min|m)$/.test(L.timeUnit(reps));
  /** czy ćwiczenie może przełączać masa ciała ↔ kg: plan bez liczby i bez gumy */
  L.bwSwitch = planKg => L.blank(planKg) || String(planKg).trim() === '' || L.loadKind(planKg) === 'bw';
  L.repsLabel = v => ({ s: 'sek.', min: 'min', m: 'metry' }[L.timeUnit(v)] || 'powt.');
  /* ---------- strony L/P (1.12): seria „/str” = lewa i prawa osobno; Log.strony „L10 P8”, Log.powt = słabsza strona ---------- */
  /** plan „8/str”, „30 s/str”, „8 na stronę”, „8 każda” → true (= perSide_ w Code.gs) */
  L.perSide = v => /\/\s*str|na\s+stron|każd/i.test(String(v === undefined || v === null ? '' : v));
  const sideNum = v => { const t = String(v === undefined || v === null ? '' : v).trim().replace(',', '.'); const n = t === '' ? NaN : Number(t); return isFinite(n) && n >= 0 && n <= 9999 ? n : NaN; };
  /** „L10 P8”, „L 32,5 P 30” → {l: 10, p: 8}; inaczej null (= sidesOf_ w Code.gs) */
  L.sidesOf = v => { const m = /^\s*L\s*([\d.,]+)\s*[·/;,]?\s*P\s*([\d.,]+)\s*$/i.exec(String(v === undefined || v === null ? '' : v)); if (!m) return null;
    const l = sideNum(m[1]), p = sideNum(m[2]); return isNaN(l) || isNaN(p) ? null : { l, p }; };
  /** dwie wartości → „L10 P8” (przecinek dziesiętny); któraś pusta albo zła = '' (= sidesNorm_ w Code.gs dla {l, p}) */
  L.sidesTxt = (l, p) => { const a = sideNum(l), b = sideNum(p); return isNaN(a) || isNaN(b) ? '' : 'L' + String(a).replace('.', ',') + ' P' + String(b).replace('.', ','); };
  /** widok „L10 / P8” albo '' */
  L.sidesShow = v => { const s = L.sidesOf(v); return s ? 'L' + String(s.l).replace('.', ',') + ' / P' + String(s.p).replace('.', ',') : ''; };
  /** równe strony → jedna liczba „10”; różne albo bez stron → '' */
  const sideEq = l => { const s = L.sidesOf(l && l.strony); return s && s.l === s.p ? String(s.l).replace('.', ',') : ''; };
  /** wiersze planu „/str” → funkcja: czy powt tej serii jest na stronę (Log.strony albo plan tamtej jednostki; ta sama reguła co L.tonReps) */
  const sideRows = plan => { const K = {}; (plan || []).forEach(r => { if (L.perSide(r.reps)) K[r.week + '|' + r.day + '|' + r.order] = true; });
    return l => !!L.sidesOf(l.strony) || !!K[l.tydzien + '|' + l.jednostka + '|' + l.nr_cw]; };
  /** pola najlepszej serii do „Ostatnio” i Historii: rt = gotowy zapis („(5+5)” albo „L10/P8” przy różnych stronach), side = powt na stronę */
  const topReps = (l, side) => { const rt = L.cxOf(l) || (L.sidesOf(l.strony) && !sideEq(l) ? L.setReps(l) : ''); return { ...(rt ? { rt } : {}), ...(side(l) ? { side: true } : {}) }; };
  /** powtórzenia do tonażu: strony z Logu = L + P; plan „/str” bez stron (stare wpisy) = 2 × powt; inaczej powt (= tonReps_ w Code.gs) */
  // seria nieudana (FAIL) = 0: ✖ poza tonażem (15.12.2026, = tonReps_ w Code.gs)
  L.tonReps = (l, planReps) => { if (/FAIL/.test(String(l && l.typ || ''))) return 0; const s = L.sidesOf(l && l.strony); if (s) return s.l + s.p;
    const r = sideNum(l && l.powt); return isNaN(r) ? NaN : L.perSide(planReps) ? 2 * r : r; };
  /* ---------- stoper serii na czas (29.11): cel z planu, przygotowanie, odliczanie, dalej na plusie, strony L/P ---------- */
  L.STW_PREP = 5;                                                       // s na przygotowanie przed startem (pomijalne)
  /** cel stopera z planu: „45 s” → {sec: 45, sides: false}, „30 s/str” → {sec: 30, sides: true}; minuty, zakres i powtórzenia → null */
  L.stwGoal = v => {
    const t = String(v === undefined || v === null ? '' : v);
    if (L.timeUnit(t) !== 's') return null;
    const sec = Math.round(parseFloat(t.replace(',', '.')));
    return sec > 0 ? { sec, sides: L.perSide(t) } : null;
  };
  /** stan stopera w chwili now (ms): s = {prep: koniec przygotowania (ms) | 0, t0: start biegu (ms) | 0, acc: sekundy sprzed pauzy, run: czy biegnie}
   *  → {phase: 'prep' | 'run' | 'pause' | 'idle', prep: ile s przygotowania zostało, sec: sekundy biegu, left: do celu, over: ponad cel} */
  L.stwAt = (s, goal, now) => {
    if (!s) return { phase: 'idle', prep: 0, sec: 0, left: goal, over: 0 };
    if (s.prep && now < s.prep) return { phase: 'prep', prep: (s.prep - now) / 1000, sec: 0, left: goal, over: 0 };
    const t0 = s.t0 || s.prep || now;
    const sec = (s.acc || 0) + (s.run ? Math.max(0, now - t0) / 1000 : 0);
    return { phase: s.run ? 'run' : 'pause', prep: 0, sec, left: Math.max(0, goal - sec), over: Math.max(0, sec - goal) };
  };
  /** sygnały przekroczone między a i b (sekundy biegu): 'tick' 3, 2, 1 s przed celem, 'goal' na celu */
  L.stwCues = (goal, a, b) => {
    const out = [];
    [[goal - 3, 'tick'], [goal - 2, 'tick'], [goal - 1, 'tick'], [goal, 'goal']].forEach(([t, k]) => { if (t > 0 && a < t && b >= t) out.push(k); });
    return out;
  };
  /** wynik serii: pełne sekundy; strony L/P = krótsza (seria trwa tyle, ile słabsza strona) */
  L.stwResult = times => { const xs = (times || []).filter(x => x > 0); return xs.length ? Math.round(Math.min.apply(null, xs)) : 0; };
  /** drop set: ~80% ostatniego ciężaru (albo z planu), w dół do 2,5 kg */
  L.dropDefault = (planKg, fromKg) => {
    const base = L.isNum(fromKg) ? fromKg : (L.isNum(planKg) ? planKg : null);
    return { kg: base === null ? '' : L.floor25(base * 0.8), reps: '' };
  };
  /** ćwiczenie bez gryfu (hantle, kettle, maszyna, wyciąg): rozgrzewka bez kroku „sam gryf” */
  L.noBar = name => /hantl|\bdb\b|kettl|\bkb\b|maszyn|wyciąg|lin(ka|ki|ce)|cable|machine|dumbbell/i.test(String(name || ''));
  /**
   * proponowana rozgrzewka przed ciężarem roboczym: sam gryf × 8 (boje × 5), potem ok. 40 / 60 / 80% × 5 / 3 / 2,
   * przy ciężkich seriach (≤ 3 powt., ≥ 100 kg) jeszcze 90% × 1; kg w dół do 2,5; krok bliżej niż 5 kg od poprzedniego
   * albo od ciężaru roboczego odpada. Bez liczby w planie albo poniżej
   * gryf + 10 kg = brak propozycji. o: { bar (kg gryfu, domyślnie 20), oly, noBar }. Zwraca [{ kg, reps, bar }].
   */
  L.warmupSets = (work, reps, o) => {
    o = o || {};
    const W = typeof work === 'number' ? work : NaN, bar = o.noBar ? 2.5 : L.isNum(o.bar) ? o.bar : 20;
    if (!(W > 0) || W < (o.noBar ? 10 : bar + 10)) return [];
    const r = parseInt(reps) > 0 ? parseInt(reps) : 5, out = [];
    const add = (kg, n, isBar) => {
      const prev = out.length ? out[out.length - 1].kg : 0;
      if (kg < bar || kg < prev + 5 || kg > W - 5) return;
      out.push({ kg, reps: n, bar: !!isBar });
    };
    if (!o.noBar) add(bar, o.oly ? 5 : 8, true);
    [[0.4, 5], [0.6, 3], [0.8, 2]].forEach(([p, n]) => add(L.floor25(W * p), n));
    if (r <= 3 && W >= 100) add(L.floor25(W * 0.9), 1);
    return out;
  };
  /** krok rozgrzewki w kompleksie: n powtórzeń → układ z planu powiększony tak, żeby łącznie wyszło ok. n („1+1”, 5 → (3+3)); inaczej null */
  L.cxWarm = (planReps, n) => { const c = L.cxParse(planReps); if (!c) return null;
    const k = Math.max(1, Math.round(n / L.cxSum({ p: c.p, n: 1 }))); return { p: c.p.map(x => x * k), n: 1 }; };
  /**
   * Jedna skala wysiłku serii w całej aplikacji (17.11.2026): światło = widok liczby RPE z Logu.
   * Lekko 7 · Średnio 8 · Ciężko 9 · Nieudana = FAIL bez RPE. Brak światła = puste RPE (brak danych, nigdy 7).
   * Boje (RATE) mają te same stopnie i te same RPE, tylko inne słowa i światła sędziowskie.
   */
  L.EFF = {
    L: { rpe: 7, label: 'Lekko', hint: 'Szybko, czysto, zapas ≥ 3', c: 'g' },
    S: { rpe: 8, label: 'Średnio', hint: 'Wolniej albo z poprawką, zapas 2', c: 'y' },
    W: { rpe: 9, label: 'Ciężko', hint: 'Walka, zapas 0–1', c: 'r' },
    X: { rpe: '', label: 'Nieudana', hint: 'Seria nie wyszła', c: 'x' }
  };
  /** dokładne RPE przy świetle (korekta w PRO): zakres światła i krok w stronę sąsiedniego */
  L.EFF_FINE = { L: [6, 6.5, 7, 7.5, 8], S: [7.5, 8, 8.5, 9], W: [8.5, 9, 9.5, 10] };
  /**
   * wartości „Dokładniej” (PRO): ćwiczenia A i boje mają przy 🟢 pełny dół skali co 0,5 (5–7,5), żeby odróżnić „bardzo lekko”
   * od zwykłego „lekko” (w bojach RPE ≤ L.EASY_RPE otwiera „max dziś”; 22.11.2026, wariant b). Pozostałe: EFF_FINE.
   */
  L.EASY_RPE = 6.5;
  /** film przed kolejką: '' = można wysłać, inaczej powód (ta sama reguła co filmOk_ w apps-script/Kopia.gs: do 1 GB, tylko wideo) */
  L.FILM_MAX = 1024 * 1024 * 1024;
  L.filmOk = m => {
    const size = Number(m && m.size), type = String(m && m.mimeType || ''), name = String(m && m.fileName || ''), ext = /\.(mp4|m4v|mov|qt|webm|3gp|3g2|mkv|avi|hevc)$/i;
    if (!(size > 0)) return 'Pusty plik filmu.';
    if (size > L.FILM_MAX) return 'Film ma ' + (Math.round(size / 1024 / 1024 / 102.4) / 10).toString().replace('.', ',') + ' GB, a limit to 1 GB. Nagraj krótszy albo w niższej jakości (np. 1080p zamiast 4K).';
    if (type && !/^video\//i.test(type) && !ext.test(name)) return 'To nie jest film (' + type + '). Wybierz nagranie wideo.';
    if (!type && name && !ext.test(name)) return 'To nie jest film (' + name + '). Wybierz nagranie wideo.';
    return '';
  };
  /**
   * duży film (3.12.2026, pomysł z przeglądu rynku): od L.FILM_BIG aplikacja pokazuje kartę z rozmiarem, długością i „Jak przyciąć film”
   * przed wysyłką (wybór Damiana: 300 MB, karta decyzji 3.12). 'over' = ponad limit 1 GB (nie wyśle się), 'big' = można wysłać, '' = bez karty.
   */
  L.FILM_BIG = 300 * 1024 * 1024;
  L.filmBig = size => { const n = Number(size); return !(n > 0) ? '' : n > L.FILM_MAX ? 'over' : n >= L.FILM_BIG ? 'big' : ''; };
  /** rozmiar filmu po polsku: „640 MB”, „1,3 GB” (MB bez części ułamkowej, GB z jedną) */
  L.filmSize = size => { const mb = Number(size) / 1048576; if (!(mb >= 0)) return '';
    return mb >= 1024 ? String(Math.round(mb / 102.4) / 10).replace('.', ',') + ' GB' : Math.max(1, Math.round(mb)) + ' MB'; };
  /** długość filmu „1:12 min”, „0:45 min”; brak / zero / nieskończoność = '' */
  L.filmTime = sec => { const s = Math.round(Number(sec)); if (!(s > 0) || !isFinite(s)) return '';
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' min'; };
  /** podpis światła: przy skali RIR (PRO) liczba RIR na początku zamiast „zapas …” (23.11.2026); zapis bez zmian */
  L.EFF_RIR = { L: 'RIR ≥ 3 · szybko, czysto', S: 'RIR 2 · wolniej albo z poprawką', W: 'RIR 0–1 · walka', X: 'Seria nie wyszła' };
  /**
   * „Zaplanuj następną” (prowadzony trening, punkt 3c przeglądu v80, 23.11.2026): ta sama jednostka w następnym tygodniu.
   * src = ćwiczenia dzisiejszej jednostki z planu [{order, name, sets, reps, kg, rpe, prio}], done = {order: [{kg, rpe, fail}]} (serie robocze
   * i dodatkowe zapisane dziś, bez rozgrzewki i drop setów), target = ta jednostka w tyg. + 1, jeśli już jest w planie (te same pola) albo null.
   * Same 🟢 (każda seria ≤ RPE 7,5, bez nieudanej) w A i B z liczbą kg → najcięższa dzisiejsza + skok ćwiczenia (src[].step, domyślnie 2,5 kg, w dół do skoku); inaczej kg z planu.
   * Plan z wyższym ciężarem niż propozycja zostaje. K, ćwiczenia na czas i kg słowem (BW, guma) bez zmian.
   * → [{order, torder, name, sets, reps, rpe, kg, was, today, lights, up}]
   */
  L.nextUnit = (src, done, target) => {
    const lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase(), num = v => typeof v === 'number' ? v : NaN;
    return (src || []).map(e => {
      const t = target ? target.find(x => lc(x.name) === lc(e.name)) || target.find(x => x.order === e.order && !(src || []).some(y => lc(y.name) === lc(x.name))) || null : null;
      const sets = (done && done[e.order]) || [], lights = sets.map(x => L.lightOf(x.rpe, x.fail ? 'FAIL' : ''));
      const kgs = sets.filter(x => !x.fail && typeof x.kg === 'number' && x.kg > 0).map(x => x.kg), today = kgs.length ? Math.max(...kgs) : NaN;
      const base = t ? t : e, planKg = base.kg;
      // zakres („8-12”): podwójna progresja = +2,5 kg dopiero, gdy każda seria doszła do górnej granicy; inaczej same 🟢
      const rr = L.repRange(base.reps), top = rr && sets.length > 0 && sets.every(x => !x.fail && +x.reps >= rr.hi);
      const up = /^[AB]$/.test(e.prio || '') && (rr ? top : lights.length > 0 && lights.every(q => q === 'L')) && !sets.some(x => x.easy) && isFinite(today) && !L.timeUnit(e.reps)
        && (typeof planKg === 'number' || planKg === '' || planKg === null || planKg === undefined);
      const prop = up ? L.floorTo(today + (e.step || 2.5), e.step) : NaN;
      const kg = up && !(num(planKg) >= prop) ? prop : planKg;
      return { order: e.order, torder: t ? t.order : null, name: e.name, sets: base.sets, reps: base.reps, rpe: base.rpe === undefined ? null : base.rpe,
        kg: kg === undefined ? '' : kg, was: planKg === undefined ? '' : planKg, today, lights, up: up && kg === prop && kg !== planKg };
    });
  };
  L.effHint = (q, rir) => (rir && L.EFF_RIR[q]) || (L.EFF[q] ? L.EFF[q].hint : '');
  L.effFine = (q, wide) => wide && q === 'L' ? [5, 5.5, 6, 6.5, 7, 7.5] : L.EFF_FINE[q] || [];
  /** RPE (i typ) → światło: ≤ 7,5 Lekko, 8–8,5 Średnio, ≥ 9 Ciężko, FAIL Nieudana; puste = '' (także stare wpisy) */
  L.lightOf = (r, typ) => {
    if (/FAIL/.test(typ || '')) return 'X';
    if (L.blank(r)) return '';
    const n = parseFloat(String(r).replace(',', '.'));
    if (isNaN(n)) return '';
    return n <= 7.5 ? 'L' : n < 9 ? 'S' : 'W';
  };

  /* RPE ↔ RIR (Zourdos i in. 2016): RIR = 10 − RPE. Arkusz zawsze zapisuje RPE. */
  /** opcje RIR w aplikacji: 0, 1, 2, 3, 4, 5+ (5+ = RPE 5) */
  L.RIR_OPTS = [0, 1, 2, 3, 4, 5];
  L.rirOfRpe = rpe => { const n = parseFloat(String(rpe).replace(',', '.')); return isNaN(n) ? '' : Math.min(5, Math.max(0, 10 - n)); };
  L.rpeOfRir = rir => { const n = parseFloat(String(rir).replace('+', '')); return isNaN(n) ? '' : 10 - Math.min(5, Math.max(0, n)); };
  /** recepta: „RPE ≤ 8” → „RIR ≥ 2” (ceil, żeby nie przekroczyć sufitu) */
  L.rirMin = rpeMax => { const n = parseFloat(String(rpeMax).replace(',', '.')); return isNaN(n) ? '' : Math.max(0, Math.ceil(10 - n - 1e-9)); };

  /** kolor talerza wg % 1RM: ≤60 biały, 61–70 zielony, 71–80 żółty, 81–90 niebieski, >90 czerwony (tokeny --p5…--p25) */
  L.plateZone = pct => {
    if (!(pct > 0)) return '';
    const p = Math.round(pct * 1000) / 10;
    return p <= 60 ? 'p5' : p <= 70 ? 'p10' : p <= 80 ? 'p15' : p <= 90 ? 'p20' : 'p25';
  };

  /** dzisiejsza data w strefie telefonu (nie UTC), RRRR-MM-DD */
  L.localDate = (d = new Date()) => {
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  };

  /* ---------- daty jednostek (RRRR-MM-DD, liczone w UTC, bez stref) ---------- */

  /* ---------- stan ciała: ból / napięcie w dowolny dzień (zakładka Stan; id = klient|data|miejsce ze stroną) ---------- */
  L.STAN_PLACES = ['Kolano', 'Biodro', 'Czworoboczny lędźwi', 'Bark', 'Łokieć', 'Nadgarstek'];
  /** nazwa miejsca dla klienta; w arkuszu (i w id wpisu) zostaje nazwa z STAN_PLACES */
  const STAN_NAMES = { 'Czworoboczny lędźwi': 'Dół pleców (czworoboczny)' };
  L.stanName = place => STAN_NAMES[place] || String(place || '');
  L.STAN_CTX = ['spoczynek', 'przy rozciąganiu', 'w ćwiczeniu', 'po treningu'];
  /** klucz wpisu jak w arkuszu (bez klienta): „2026-11-18|Kolano L” */
  L.stanKey = (date, place, side) => [date, String(place || '').replace(/\s+/g, ' ').trim() + (side ? ' ' + side : '')].join('|');
  /** dzień wpisu: tekst RRRR-MM-DD albo ISO z arkusza (data zamieniona przez Arkusze) w strefie telefonu */
  L.stanDay = v => /T/.test(String(v || '')) ? L.localDate(new Date(v)) : String(v || '').slice(0, 10);
  /** wpisy z ostatnich `days` dni (licząc dziś), od najnowszych (dzień, potem chwila zapisu) */
  L.stanRecent = (rows, today, days = 14) => {
    const from = new Date(utc(today) - (days - 1) * 864e5).toISOString().slice(0, 10), t = v => Date.parse(String(v || '')) || 0;
    return (rows || []).map(r => Object.assign({}, r, { day: L.stanDay(r.data) })).filter(r => r.day && r.day >= from && r.day <= today)
      .sort((a, b) => (b.day > a.day ? 1 : b.day < a.day ? -1 : t(b.zapisano) - t(a.zapisano)));
  };
  /** „Jak dziś?”: miejsca, które ostatnio bolały i nie mają dziś wpisu (najnowszy wpis miejsca > 0), z `recent` = stanRecent; ago = ile dni temu */
  L.stanAsk = (recent, today, max = 4) => {
    const seen = {};
    return (recent || []).filter(r => { const k = L.stanKey('', r.miejsce, r.strona); return seen[k] ? false : (seen[k] = true); })
      .filter(r => r.day < today && Number(r.ocena) > 0).slice(0, max)
      .map(r => ({ place: r.miejsce, side: r.strona || '', score: Number(r.ocena), ctx: r.kontekst || '', ex: r.cwiczenie || '', ago: L.dayDiff(r.day, today) }));
  };
  /** zapisane wpisy (z aplikacji, także czekające w kolejce) nadpisują te same dzień + miejsce + stronę */
  L.stanApply = (rows, list, at) => {
    const add = [].concat(list || []).map(e => ({ id: 'local|' + L.stanKey(e.date, e.place, e.side), zapisano: at || '', data: e.date, miejsce: String(e.place || '').replace(/\s+/g, ' ').trim(),
      strona: e.side || '', ocena: e.score, kontekst: e.context || '', cwiczenie: e.context === 'w ćwiczeniu' ? e.exercise || '' : '', notatka: e.note || '' }));
    const keys = add.map(r => L.stanKey(r.data, r.miejsce, r.strona));
    return (rows || []).filter(r => keys.indexOf(L.stanKey(L.stanDay(r.data), r.miejsce, r.strona)) < 0).concat(add);
  };
  /** Ciało (punkt 15 przeglądu v80): masa i obwody, jeden wpis dziennie; [klucz, nazwa, jednostka, najmniej, najwięcej] jak CIALO_ZAKRES w Code.gs */
  L.CIALO = [['masa', 'Masa ciała', 'kg', 25, 300], ['talia', 'Talia', 'cm', 30, 250], ['biodra', 'Biodra', 'cm', 30, 250], ['klatka', 'Klatka', 'cm', 30, 250], ['ramie', 'Ramię', 'cm', 10, 100], ['udo', 'Udo', 'cm', 20, 150]];
  const cNum = v => { const t = String(v === undefined || v === null ? '' : v).trim().replace(',', '.'); if (!t) return null; const n = Number(t); return isFinite(n) ? n : NaN; };
  /** pole formularza → null (puste), liczba albo komunikat błędu */
  L.cialoVal = (k, v) => { const n = cNum(v), z = L.CIALO.find(x => x[0] === k); if (n === null) return null; return isNaN(n) || n < z[3] || n > z[4] ? z[1] + ': ' + z[3] + '–' + z[4] + ' ' + z[2] : Math.round(n * 10) / 10; };
  /** wiersze zakładki Ciało → [{date, masa, talia, …}] od najstarszego; puste pola = null */
  L.cialoList = rows => (rows || []).map(r => { const o = { date: L.stanDay(r.data) }; L.CIALO.forEach(([k]) => { const n = cNum(r[k]); o[k] = n === null || isNaN(n) ? null : n; }); return o; })
    .filter(o => /^\d{4}-\d{2}-\d{2}$/.test(o.date)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  /** zapis z aplikacji (też czekający w kolejce) zastępuje wpis z tego dnia */
  L.cialoApply = (rows, e, at) => (rows || []).filter(r => L.stanDay(r.data) !== e.date)
    .concat([Object.assign({ id: 'local|' + e.date, zapisano: at || '', data: e.date }, ...L.CIALO.map(([k]) => ({ [k]: e[k] === null || e[k] === undefined ? '' : e[k] })))]);
  L.cialoDrop = (rows, date) => (rows || []).filter(r => L.stanDay(r.data) !== date);
  /** zmiana pomiaru k w ostatnich `weeks` tygodniach: {now, from, d, date (ostatni), since (pierwszy w oknie)} albo null */
  L.cialoDelta = (list, k, today, weeks = 12) => {
    const from = L.addDays(today, -7 * weeks), xs = (list || []).filter(o => o[k] !== null && o.date <= today);
    if (!xs.length) return null;
    const last = xs[xs.length - 1], first = xs.find(o => o.date >= from) || last;
    return { now: last[k], date: last.date, from: first[k], since: first.date, d: Math.round((last[k] - first[k]) * 10) / 10 };
  };

  /** usunięcie wpisu: e = {date, place, side} */
  L.stanDrop = (rows, e) => (rows || []).filter(r => L.stanKey(L.stanDay(r.data), r.miejsce, r.strona) !== L.stanKey(e.date, e.place, e.side));

  const utc = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  L.addDays = (s, n) => new Date(utc(s) + n * 864e5).toISOString().slice(0, 10);
  L.dayDiff = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  /** „06.10” */
  L.ddmm = s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) : '';
  L.weekday = s => s ? ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'][new Date(utc(s)).getUTCDay()] : '';
  L.monthShort = s => s ? ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'][+s.slice(5, 7) - 1] : '';

  /** jednostki planu: [{week, day, date, title, block, rows}] posortowane po dacie */
  L.units = plan => {
    const m = new Map();
    plan.forEach(r => {
      const k = r.week + '|' + r.day;
      if (!m.has(k)) m.set(k, { week: r.week, day: r.day, date: r.date || '', title: r.title || '', block: r.block || '', rows: [] });
      m.get(k).rows.push(r);
    });
    return [...m.values()].sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.week - b.week || String(a.day).localeCompare(String(b.day)));
  };

  /** tygodnie lżejsze z planu (deload): planowany tonaż ≤ 75% średniej z maks. 3 poprzednich (jak w podsumowaniu) */
  L.lightWeeks = plan => {
    const ton = {};
    plan.forEach(r => {
      if (r.own || r.led) return;                                              // własny i prowadzony trening nie zmieniają obrazu planu
      const kg = typeof r.kg === 'number' ? r.kg : NaN, reps = L.repsDefault(r.reps);
      ton[r.week] = (ton[r.week] || 0) + (kg > 0 && reps > 0 ? (Number(r.sets) || 0) * reps * kg : 0);
    });
    const ws = Object.keys(ton).map(Number).sort((a, b) => a - b), out = new Set();
    ws.forEach((w, i) => {
      const prev = ws.slice(Math.max(0, i - 3), i).map(x => ton[x]).filter(v => v > 0);
      if (prev.length && ton[w] > 0 && ton[w] <= 0.75 * prev.reduce((s, v) => s + v, 0) / prev.length) out.add(w);
    });
    return out;
  };

  /** „Blok B2 · tydz. 1”: numer tygodnia liczony od pierwszego tygodnia bloku; bez kolumny blok → null */
  /* ---------- własny trening klienta ---------- */
  /** tydzień planu dla daty: ostatni tydzień, którego pierwsza jednostka trenera wypada nie później niż ta data (inaczej pierwszy) */
  L.ownWeek = (plan, date) => {
    const first = {};
    plan.forEach(r => { if (r.own || r.led || !r.date) return; if (!first[r.week] || r.date < first[r.week]) first[r.week] = r.date; });
    const ws = Object.keys(first).map(Number).sort((a, b) => a - b);
    if (!ws.length) return Math.max(1, ...plan.map(r => Number(r.week) || 1));
    return ws.filter(w => first[w] <= date).pop() || ws[0];
  };
  /** kompleks we własnym treningu = jedno ćwiczenie „A + B” z powt. „1+1” (tak samo jak w planach trenera) */
  L.isComplex = name => /\S\s+\+\s+\S/.test(String(name || ''));
  /** połączenie dwóch pozycji kreatora: serie i kg z pierwszej, każda nowa część 1 powt. (część będąca już kompleksem zachowuje swoje) */
  L.ownJoin = (a, b) => {
    const c = e => L.isComplex(e.name) && L.cxParse(e.reps) || { p: [1], n: 1 }, x = c(a), y = c(b), n = Math.max(x.n, y.n), t = x.p.concat(y.p);
    return { name: a.name + ' + ' + b.name, sets: a.sets, reps: n > 1 ? L.cxTxt({ p: t, n }) : t.join('+'), kg: a.kg || b.kg || '', t: false };
  };
  /** rozłączenie kompleksu na osobne ćwiczenia (serie i kg wspólne, powt. z części); null, gdy to nie kompleks */
  L.ownSplit = e => {
    if (!L.isComplex(e.name)) return null;
    const n = String(e.name).split(/\s+\+\s+/), c = L.cxParse(e.reps), r = c ? c.p.map(x => x * c.n) : [];
    return n.map((name, i) => ({ name, sets: e.sets, reps: n.length === r.length ? String(r[i]) : '1', kg: e.kg, t: false }));
  };
  /** powtórzenia kompleksu: liczba na każdą część („1+2”, „(1+2)x3” dla dwóch części) */
  L.complexRepsOk = (name, reps) => { const c = L.cxParse(reps); return !!c && c.p.length === String(name).split(/\s+\+\s+/).length; };
  /* ---------- obwód / superseria: sąsiednie ćwiczenia z tą samą literą (Plan.obwod), robione na zmianę ---------- */
  L.CIRCUIT_REST = 90;                                                           // przerwa po całej rundzie [s]
  /** grupy obwodów w jednostce: [{id: 'A', orders: [2, 3, 4]}]; sama litera przy jednym ćwiczeniu albo EMOM = zwykłe ćwiczenie */
  /**
   * Sekcje jednostki (Plan `sekcja`, w getData `section`): R Rozgrzewka, G Główne, K Korekcyjne. Tylko do wyświetlania.
   * Puste: prio K → K, reszta → G; własny trening zawsze G. Obwód zostaje w sekcji pierwszego ćwiczenia (walidator i tak go pilnuje).
   */
  L.SECTION_NAMES = { R: 'Rozgrzewka', G: 'Główne', K: 'Korekcyjne' };
  /** kolejność wyświetlania ćwiczeń jednostki: pos (Plan „kolejnosc”, 29.11.2026), bez niej order (nr); nr i id serii się nie zmieniają */
  L.byPos = (a, b) => ((a.pos || a.order) - (b.pos || b.order)) || (a.order - b.order);
  L.sectionOf = ex => {
    if (!ex || ex.own) return 'G';
    const s = String(ex.section || '').toUpperCase();
    return /^[RGK]$/.test(s) ? s : String(ex.prio || '').toUpperCase() === 'K' ? 'K' : 'G';
  };
  /**
   * → [{i, sec, name, orders}] po kolei wg planu; nagłówek tam, gdzie sekcja się zmienia. Bez nagłówków ([]), gdy żadne ćwiczenie
   * nie ma wpisanej sekcji (stary plan, także z K między innymi) albo jednostka ma jedną sekcję.
   */
  L.sectionRuns = exs => {
    if (!(exs || []).some(ex => !ex.own && /^[RGK]$/i.test(String(ex.section || '')))) return [];
    const out = []; let prev = null;
    (exs || []).forEach(ex => {
      const c = /^EMOM$/i.test(String(ex.mode || '')) ? '' : String(ex.circuit || '');
      const sec = prev && c && prev.c === c ? prev.sec : L.sectionOf(ex);
      if (!out.length || out[out.length - 1].sec !== sec) out.push({ i: out.length, sec, name: L.SECTION_NAMES[sec], orders: [] });
      out[out.length - 1].orders.push(ex.order); prev = { c, sec };
    });
    return new Set(out.map(r => r.sec)).size > 1 ? out : [];
  };
  /** logi bez ćwiczeń z sekcji Rozgrzewka (jawne `section` R): poza tonażem i objętością w Postępie i podsumowaniu (decyzja 27.11) */
  L.volLogs = (plan, logs) => {
    const W = {}; (plan || []).forEach(r => { if (String(r.section || '').toUpperCase() === 'R' && !r.own) W[r.week + '|' + r.day + '|' + r.order] = 1; });
    return Object.keys(W).length ? (logs || []).filter(l => !W[l.tydzien + '|' + l.jednostka + '|' + l.nr_cw]) : (logs || []);
  };
  L.circuitGroups = exs => {
    const out = []; let g = null;
    (exs || []).forEach(ex => {
      const c = /^EMOM$/i.test(String(ex.mode || '')) ? '' : String(ex.circuit || '');
      if (c && g && g.id === c) g.orders.push(ex.order); else { g = c ? { id: c, orders: [ex.order] } : null; if (g) out.push(g); }
    });
    return out.filter(x => x.orders.length > 1);
  };
  /**
   * Stan obwodu z liczby zrobionych serii: members [{order, sets, done}] w kolejności ćwiczeń.
   * → {round, rounds, next, after, fresh, done}: next = ćwiczenie do zrobienia teraz, after = następne w tej rundzie,
   * fresh = nikt nie jest dalej niż next (runda właśnie się zamknęła albo jeszcze się nie zaczęła) → pora na przerwę;
   * liczą się też ćwiczenia już skończone, inaczej w ostatniej rundzie przerwa ruszała po A1 (błąd do 27.12.2026).
   */
  L.circuitState = members => {
    const rounds = Math.max(0, ...members.map(m => m.sets)), act = members.filter(m => m.done < m.sets);
    if (!act.length) return { round: rounds, rounds, next: null, after: null, fresh: true, done: true };
    const min = Math.min(...act.map(m => m.done)), now = act.filter(m => m.done === min);
    return { round: min + 1, rounds, next: now[0].order, after: now[1] ? now[1].order : null, fresh: members.every(m => m.done <= min), done: false };
  };
  /**
   * Zegar obwodu (27.12.2026): o = {mode: 'rest' | 'every', rest, every} [s]. „rest” = stała przerwa po rundzie, „every” = nowa runda co `every` s.
   * circuitOpt porządkuje zapis z pamięci telefonu; circuitStep przesuwa czas bieżącego trybu o jeden krok (d = ±1).
   */
  L.CIRCUIT_LIM = { rest: { step: 15, min: 15, max: 300, def: L.CIRCUIT_REST }, every: { step: 30, min: 60, max: 600, def: 180 } };
  L.circuitOpt = o => {
    const v = k => { const l = L.CIRCUIT_LIM[k], n = Number((o || {})[k]); return n >= l.min && n <= l.max ? n : l.def; };
    return { mode: (o || {}).mode === 'every' ? 'every' : 'rest', rest: v('rest'), every: v('every') };
  };
  L.circuitStep = (o, d) => { const c = L.circuitOpt(o), l = L.CIRCUIT_LIM[c.mode]; return Object.assign(c, { [c.mode]: Math.max(l.min, Math.min(l.max, c[c.mode] + d * l.step)) }); };
  /** odpoczynek po rundzie [s]: t0 = początek rundy (ms, 0 = nieznany → zwykła przerwa); runda dłuższa niż `every` = 0, czyli następna od razu */
  L.circuitBreak = (o, t0, now) => { const c = L.circuitOpt(o); return c.mode === 'every' && t0 ? Math.max(0, Math.round((t0 + c.every * 1000 - now) / 1000)) : c.rest; };
  /** kreator: następna wolna litera obwodu */
  L.circuitLetter = list => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(c => !(list || []).some(e => e.c === c)) || 'Z';
  /** kreator: litera zostaje tylko przy sąsiadach z tą samą literą; rundy (serie) wspólne = z pierwszego ćwiczenia obwodu */
  L.circuitTidy = list => (list || []).map((e, i, a) => {
    if (!e.c) return e;
    const same = j => !!a[j] && a[j].c === e.c;
    if (!same(i - 1) && !same(i + 1)) return Object.assign({}, e, { c: '' });
    let j = i; while (same(j - 1)) j--;
    return e.old ? e : Object.assign({}, e, { sets: a[j].sets });
  });
  /**
   * Połącz ćwiczenie z poprzednim (on) albo rozłącz je od poprzedniego, po fakcie (28.11.2026; ta sama reguła w Code.gs `circuitLink_`).
   * exs = [{order, circuit, mode?, name?}] w kolejności jednostki → [{order, circuit}] tylko zmienione.
   * Połącz: poprzednie ma literę → to ćwiczenie (i jego dotychczasowy obwód) ją przejmuje; nie ma → oba pierwsza wolna litera.
   * Rozłącz: od tego ćwiczenia w dół obwodu nowa litera; zostaje jedno ćwiczenie = bez litery. EMOM nigdy w obwodzie.
   */
  L.circuitLink = (exs, order, on) => {
    const a = (exs || []).map(x => ({ order: x.order, c: L.isEmom(x) ? '' : String(x.circuit || ''), old: true })), i = a.findIndex(x => x.order === order);
    if (i < 1 || (on && (L.isEmom(exs[i]) || L.isEmom(exs[i - 1])))) return [];
    const was = a.map(x => x.c), fresh = () => L.circuitLetter(a);
    if (on) {
      const A = a[i - 1].c || a[i].c || fresh(), M = a[i].c;
      a[i - 1].c = A; for (let j = i; j < a.length && (j === i || (M && was[j] === M)); j++) a[j].c = A;
    } else if (a[i].c && a[i].c === a[i - 1].c) {
      const M = a[i].c, N = fresh();
      for (let j = i; j < a.length && was[j] === M; j++) a[j].c = N;
    }
    return L.circuitTidy(a).map((x, j) => ({ order: x.order, circuit: x.c, was: was[j] })).filter(x => x.circuit !== x.was).map(x => ({ order: x.order, circuit: x.circuit }));
  };
  /* ---------- kolejność ćwiczeń (kreator i „Kolejność i nazwy”, 26.11.2026) ---------- */
  /** bloki listy: sąsiednie pozycje z tą samą literą obwodu (c) = jeden blok, reszta po jednej → [[indeksy]] */
  L.orderBlocks = list => {
    const out = [];
    (list || []).forEach((e, i) => { const c = (e && e.c) || '', b = out[out.length - 1]; if (c && b && ((list[b[0]] || {}).c || '') === c) b.push(i); else out.push([i]); });
    return out;
  };
  /**
   * przesunięcie o jedno miejsce (d = −1 wyżej, +1 niżej); pozycja = {c: litera obwodu, lock: stoi w miejscu (zapisane serie)}.
   * grp = false: ćwiczenie w obwodzie zamienia się z sąsiadem w tym obwodzie (na brzegu obwodu nie wychodzi: od tego jest „Rozłącz”),
   *   pojedyncze przeskakuje sąsiedni blok (ćwiczenie albo cały obwód); grp = true: cały obwód z i przeskakuje sąsiedni blok.
   * Zablokowanych nikt nie przesuwa ani nie przeskakuje. Zwraca nową tablicę (te same obiekty) albo null, gdy się nie da.
   */
  L.orderMove = (list, i, d, grp) => {
    list = list || []; d = d < 0 ? -1 : 1;
    if (!list[i]) return null;
    const B = L.orderBlocks(list), bi = B.findIndex(b => b.indexOf(i) >= 0), lk = b => b.some(j => list[j].lock);
    if (B[bi].length > 1 && !grp) {
      const j = i + d;
      if (B[bi].indexOf(j) < 0 || list[i].lock || list[j].lock) return null;
      const out = list.slice(); out[i] = list[j]; out[j] = list[i]; return out;
    }
    const bj = bi + d;
    if (!B[bj] || lk(B[bi]) || lk(B[bj])) return null;
    const o = B.slice(); o[bi] = B[bj]; o[bj] = B[bi];
    return [].concat(...o).map(j => list[j]);
  };

  /** następna wolna nazwa własnej jednostki w tygodniu: W1, W2… */
  /** nowa jednostka trenera z prowadzonego treningu: T<n> po najwyższym numerze jednostki w tym tygodniu (dowolny przedrostek) */
  /* ---------- jedna historia mimo różnych nazw (25.12.2026): „Rwanie”, „EMOM Snatch” i „Snatch” to jedno ćwiczenie ----------
   * Mapę {nazwa małymi literami → nazwa wspólna} liczy serwer z bazy ćwiczeń (namesMap_, getData.names); tu tylko do porównań i statystyk,
   * karta ćwiczenia, plan i zapis serii zostają przy swojej nazwie. Ustawiana przy każdych nowych danych (jeden klient naraz). */
  let NAMES = {};
  L.setNames = map => { NAMES = map || {}; };
  L.exName = n => { const t = String(n === undefined || n === null ? '' : n); return NAMES[t.trim().toLowerCase()] || t; };
  L.exKey = n => L.exName(n).trim().toLowerCase();
  /* ---------- trening bez planu (prowadzony trening, punkt 17 przeglądu v80, 23.11.2026): „Jak ostatnio” i szablony ---------- */
  const workDone_ = l => l.wykonane === 'TAK' && /^\d+$/.test(String(l.seria)) && +l.seria > 0 && !/FAIL/.test(l.typ || '');
  const logAt_ = l => String(l.data || '').slice(0, 10) + String(l.zapisano || '');
  /** najcięższa zaliczona seria robocza ćwiczenia z ostatniego treningu, w którym było (po nazwie) → liczba albo '' */
  L.histKg = (logs, name) => {
    const nm = L.exKey(name), U = {};
    (logs || []).forEach(l => { if (!workDone_(l) || L.exKey(l.cwiczenie) !== nm) return; const k = l.tydzien + '|' + l.jednostka;
      const u = U[k] = U[k] || { at: '', kg: [] }; if (logAt_(l) > u.at) u.at = logAt_(l); const kg = parseFloat(String(l.kg).replace(',', '.')); if (kg > 0) u.kg.push(kg); });
    const u = Object.keys(U).map(k => U[k]).filter(x => x.kg.length).sort((a, b) => b.at < a.at ? -1 : 1)[0];
    return u ? Math.max(...u.kg) : '';
  };
  /** „Jak ostatnio”: ostatnia jednostka klienta z zaliczoną serią (bez własnych) → {week, day, title, date, list: [{name, sets, reps, kg, c}]} albo null */
  L.likeLast = (plan, logs) => {
    const own = {}; (plan || []).forEach(r => { if (r.own) own[r.week + '|' + r.day] = 1; });
    const U = {}; (logs || []).forEach(l => { const k = l.tydzien + '|' + l.jednostka; if (!workDone_(l) || own[k]) return; if (!U[k] || logAt_(l) > U[k]) U[k] = logAt_(l); });
    const k = Object.keys(U).sort((a, b) => U[b] < U[a] ? -1 : 1)[0]; if (!k) return null;
    const [w, ...d] = k.split('|'), week = +w, day = d.join('|');
    const rows = (plan || []).filter(r => r.week === week && r.day === day && !r.own).sort(L.byPos); if (!rows.length) return null;
    const ls = (logs || []).filter(l => +l.tydzien === week && l.jednostka === day && workDone_(l));
    return { week, day, title: rows[0].title || day, date: U[k].slice(0, 10), list: rows.map(r => {
      const mine = ls.filter(l => +l.nr_cw === r.order), kgs = mine.map(l => parseFloat(String(l.kg).replace(',', '.'))).filter(x => x > 0);
      return { name: r.name, sets: mine.length || r.sets, reps: String(r.reps), kg: kgs.length ? Math.max(...kgs) : r.kg === null || r.kg === undefined ? '' : r.kg, c: r.circuit || '', ...(r.mode ? { mode: r.mode } : {}) };
    }) };
  };
  /** szablon trenera {name, ex: [{name, sets, reps, circuit}]} → lista do kreatora z kg z historii klienta */
  L.tplUnit = (tpl, logs) => ({ title: tpl.name, list: (tpl.ex || []).map(e => ({ name: e.name, sets: e.sets, reps: String(e.reps), kg: L.histKg(logs, e.name), c: e.circuit || '', tempo: e.tempo || '', ...(e.mode ? { mode: e.mode } : {}) })) });
  /** nowa jednostka w „Prowadź” = trening prowadzony P<n> (poza planem, numeracja ciągła u klienta, jak ledNextDay_ w Prowadzony.gs) */
  L.liveNextDay = plan => {
    const n = plan.map(r => (/^P(\d{1,3})$/.exec(String(r.day)) || [])[1]).filter(Boolean).map(Number);
    return 'P' + ((n.length ? Math.max(...n) : 0) + 1);
  };
  L.ledDay = d => /^P\d{1,3}$/.test(String(d || ''));
  /**
   * notatka trenera do ćwiczenia (prowadzony trening): wiersz serii, w którym siedzi (jak liveNoteRow_ w Code.gs).
   * rows = [{seria, notatka_trenera, komentarz_trenera}] → indeks albo -1: wiersz z notatką lub komentarzem (pierwszy wg serii),
   * inaczej najniższa seria robocza, inaczej pierwszy; bez pominięć (seria 0).
   */
  L.liveNoteRow = rows => {
    const ord = s => { const n = Number(s); return isFinite(n) && String(s).trim() !== '' ? n : 1e6; };
    const ix = (rows || []).map((r, i) => i).filter(i => String(rows[i].seria).trim() !== '0')
      .sort((a, b) => ord(rows[a].seria) - ord(rows[b].seria) || String(rows[a].seria).localeCompare(String(rows[b].seria)));
    const has = i => String(rows[i].notatka_trenera || '').trim() || String(rows[i].komentarz_trenera || '').trim();
    const pick = ix.find(has);
    if (pick !== undefined) return pick;
    const work = ix.find(i => ord(rows[i].seria) >= 1 && ord(rows[i].seria) < 1e6);
    return work !== undefined ? work : ix.length ? ix[0] : -1;
  };
  L.ownNextDay = (plan, week) => {
    const n = plan.filter(r => r.week === week && /^W\d+$/.test(r.day)).map(r => +r.day.slice(1));
    return 'W' + ((n.length ? Math.max(...n) : 0) + 1);
  };
  /**
   * wyszukiwarka ćwiczeń: najpierw ćwiczenia z planu klienta, potem baza [[nazwa, film, „partia; partia”, „alias; alias”]]; wszystkie
   * słowa zapytania muszą wystąpić w nazwie (bez wielkości liter i polskich znaków), a w bazie także w jednym z aliasów
   * (np. „wiosłowanie sztangą” → „Bent Row”; najpierw trafienia po nazwie). → [{name, film, mine, alias}] (alias = trafiony alias)
   * part = partia mięśniowa: tylko ćwiczenia z tą partią, także bez wpisanego zapytania.
   */
  L.exSearch = (planNames, base, q, limit = 12, part = '') => {
    const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
    const film = {}, pt = {}, P = fold(part).trim(); (base || []).forEach(b => { film[fold(b[0])] = !!b[1]; pt[fold(b[0])] = fold(b[2] || '').split(';').map(s => s.trim()); });
    const words = fold(q).split(/\s+/).filter(Boolean), has = n => words.every(w => fold(n).includes(w)), inPart = n => !P || (pt[fold(n)] || []).includes(P);
    const hit = n => has(n) && inPart(n), seen = {}, out = [];
    (planNames || []).forEach(n => { const k = fold(n); if (!seen[k] && hit(n)) { seen[k] = 1; out.push({ name: n, film: !!film[k], mine: true }); } });
    if (words.length || P) (base || []).forEach(b => { const k = fold(b[0]); if (!seen[k] && hit(b[0])) { seen[k] = 1; out.push({ name: b[0], film: !!b[1], mine: false }); } });
    if (words.length) (base || []).forEach(b => {
      const k = fold(b[0]); if (seen[k] || !inPart(b[0])) return;
      const a = String(b[3] || '').split(';').map(x => x.trim()).filter(Boolean).find(has);
      if (a) { seen[k] = 1; out.push({ name: b[0], film: !!b[1], mine: false, alias: a }); }
    });
    return out.slice(0, limit);
  };
  /**
   * zrobione jednostki (ta sama reguła co unitsDone_ w Code.gs, 23.11.2026): Sesje albo seria (nie R, nie 0) z ✓ lub FAIL
   * w ćwiczeniu innym niż K; jednostka z samymi K (albo seria spoza planu) liczy się po serii K. Wyzerowana seria i sam film nie.
   * plan: wiersze z getData {week, day, order, prio}; sessions / logs: wiersze arkusza → {'tydzień|jednostka': 1}
   */
  L.doneUnits = (plan, sessions, logs) => {
    const t = v => String(v === undefined || v === null ? '' : v).trim(), key = (w, d) => Number(w) + '|' + t(d);
    const prio = {}, notK = {}, out = {};
    (plan || []).forEach(r => { const u = key(r.week, r.day), p = t(r.prio).toUpperCase(); prio[u + '|' + Number(r.order)] = p; if (p !== 'K') notK[u] = 1; });
    (sessions || []).forEach(x => { out[key(x.tydzien, x.jednostka)] = 1; });
    (logs || []).forEach(l => {
      const se = t(l.seria); if (!se || se === '0' || /^R/i.test(se)) return;
      if (t(l.wykonane).toUpperCase() !== 'TAK' && !/FAIL/i.test(t(l.typ))) return;
      const u = key(l.tydzien, l.jednostka);
      if (prio[u + '|' + Number(l.nr_cw)] !== 'K' || !notK[u]) out[u] = 1;
    });
    return out;
  };
  /** partie mięśniowe z bazy [[nazwa, film, „partia; partia”]], alfabetycznie */
  L.exParts = base => [...new Set([].concat(...(base || []).map(b => String(b[2] || '').split(';').map(s => s.trim()).filter(Boolean))))].sort((a, b) => a.localeCompare(b, 'pl'));
  /**
   * przeglądanie bazy po partii (26.11.2026): kafle regionów → partie regionu. Boje = ćwiczenia bez partii rozpoznane jako
   * rwanie / podrzut / ich ciągi (groupOf), Inne = reszta bez partii (mobilność, technika) i szyja.
   * part: partie z bazy; skrót = podpis na pigułce.
   */
  L.EX_REGIONS = [
    { id: 'nogi', name: 'Nogi', parts: ['czworogłowe', 'pośladki', 'dwugłowe uda', 'łydki', 'przywodziciele', 'odwodziciele'] },
    { id: 'plecy', name: 'Plecy', parts: ['plecy', 'prostowniki grzbietu', 'kapturowe'] },
    { id: 'klatka', name: 'Klatka', parts: ['klatka'] },
    { id: 'barki', name: 'Barki', parts: ['barki'] },
    { id: 'ramiona', name: 'Ramiona', parts: ['biceps', 'triceps', 'przedramiona'] },
    { id: 'brzuch', name: 'Brzuch', parts: ['brzuch', 'skośne brzucha'] },
    { id: 'boje', name: 'Boje', parts: [] },
    { id: 'inne', name: 'Inne', parts: ['szyja'] }
  ];
  L.EX_PART_SHORT = { 'prostowniki grzbietu': 'prostowniki', 'skośne brzucha': 'skośne', 'dwugłowe uda': 'tył uda' };
  const exPs = b => String(b[2] || '').split(';').map(s => s.trim()).filter(Boolean);
  /** regiony ćwiczenia z bazy [nazwa, film, „partie”, „aliasy”] → ['plecy', 'nogi'] */
  L.exRegionsOf = b => {
    const ps = exPs(b);
    if (!ps.length) { const g = L.groupOf('', b[0]); return [g === 'R' || g === 'P' || g === 'CR' || g === 'CP' ? 'boje' : 'inne']; }
    const out = L.EX_REGIONS.filter(r => r.parts.some(p => ps.indexOf(p) >= 0)).map(r => r.id);
    return out.length ? out : ['inne'];
  };
  /** kafle: regiony z liczbą ćwiczeń (n) i z filmem (f), bez pustych */
  L.exRegions = base => L.EX_REGIONS.map(r => {
    const l = (base || []).filter(b => L.exRegionsOf(b).indexOf(r.id) >= 0);
    return { id: r.id, name: r.name, n: l.length, f: l.filter(b => !!b[1]).length };
  }).filter(r => r.n);
  /** polska nazwa z aliasów: pierwszy z polską literą albo polskim słowem łączącym („Wiosłowanie sztangą w opadzie”) */
  L.exPl = aliases => String(aliases || '').split(';').map(s => s.trim()).filter(Boolean)
    .find(a => /[ąćęłńóśźż]/i.test(a) || /(^|\s)(z|ze|na|w|do|od|przy|bez|nad|pod)(\s|$)/i.test(a)) || '';
  /**
   * lista regionu: o = {region, part, q, film}; planNames = ćwiczenia z planu klienta (najpierw).
   * → {mine: [it], rest: [it] (najpierw z filmem, potem alfabetycznie po polskiej nazwie), total (cały region), parts: [[partia, n]]}
   * it = {name, film, pl, parts: []}; q = wszystkie słowa w nazwie albo aliasach (bez wielkości liter i polskich znaków).
   */
  L.exBrowse = (planNames, base, o) => {
    o = o || {};
    const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');
    const reg = L.EX_REGIONS.find(r => r.id === o.region), inReg = (base || []).filter(b => L.exRegionsOf(b).indexOf(o.region) >= 0);
    const parts = reg ? reg.parts.map(p => [p, inReg.filter(b => exPs(b).indexOf(p) >= 0).length]).filter(x => x[1]) : [];
    const words = fold(o.q || '').split(/\s+/).filter(Boolean);
    const ok = b => (!o.part || exPs(b).indexOf(o.part) >= 0) && (!o.film || !!b[1]) && words.every(w => fold(b[0] + ' ' + (b[3] || '')).indexOf(w) >= 0);
    const it = b => ({ name: b[0], film: !!b[1], pl: L.exPl(b[3]), parts: exPs(b) });
    const byName = {}; inReg.forEach(b => { byName[fold(b[0])] = b; });
    const seen = {}, mine = [];
    (planNames || []).forEach(n => { const b = byName[fold(n)]; if (b && !seen[fold(n)] && ok(b)) { seen[fold(n)] = 1; mine.push(it(b)); } });
    const rest = inReg.filter(b => !seen[fold(b[0])] && ok(b)).map(it)
      .sort((a, b) => (b.film - a.film) || (a.pl || a.name).localeCompare(b.pl || b.name, 'pl'));
    return { mine, rest, total: inReg.length, parts };
  };
  L.blockInfo = (plan, week) => {
    const r = plan.find(x => x.week === week && x.block);
    if (!r) return null;
    const first = Math.min(...plan.filter(x => x.block === r.block).map(x => x.week));
    return { block: r.block, n: week - first + 1 };
  };

  /** serie robocze zrobione / zaplanowane i tonaż jednostki (bez rozgrzewki) z wpisów Logu {seria: log} per ćwiczenie */
  L.unitStats = (exs, logsOf) => {
    let done = 0, all = 0, ton = 0;
    exs.forEach(ex => {
      const L2 = logsOf(ex) || {};
      all += Number(ex.sets) || 0;
      Object.keys(L2).forEach(s => {
        const l = L2[s];
        if (l.wykonane !== 'TAK' || /^R/i.test(s)) return;
        if (/^\d+$/.test(s) && +s <= ex.sets) done++;
        const kg = parseFloat(String(l.kg).replace(',', '.')), reps = L.tonReps(l, ex.reps);
        if (kg > 0 && reps > 0 && !L.timeUnit(ex.reps) && L.sectionOf(ex) !== 'R') ton += kg * reps;   // na czas i sekcja Rozgrzewka: bez tonażu
      });
    });
    return { done, all, ton: Math.round(ton) };
  };

  /**
   * „Ostatnio”: najcięższa zaliczona seria robocza z ostatniej INNEJ jednostki z tym ćwiczeniem (po nazwie, bez wielkości liter).
   * logs = wpisy Logu z serwera (cwiczenie, tydzien, jednostka, seria, kg, powt, rpe, typ, wykonane, zapisano).
   */
  L.lastTop = (logs, name, week, day, plan) => {
    const nm = L.exKey(name), by = {};
    logs.forEach(l => {
      if (L.exKey(l.cwiczenie) !== nm || l.wykonane !== 'TAK') return;
      if (String(l.tydzien) === String(week) && String(l.jednostka) === String(day)) return;
      if (/^R/i.test(String(l.seria)) || /FAIL/.test(l.typ || '')) return;
      const k = l.tydzien + '|' + l.jednostka, t = Date.parse(l.zapisano) || 0;
      (by[k] = by[k] || { t: 0, rows: [] }).rows.push(l);
      by[k].t = Math.max(by[k].t, t);
    });
    const last = Object.values(by).sort((a, b) => b.t - a.t)[0];
    if (!last) return null;
    const kgOf = l => parseFloat(String(l.kg).replace(',', '.'));
    const top = last.rows.slice().sort((a, b) => (kgOf(b) || 0) - (kgOf(a) || 0) || (+b.powt || 0) - (+a.powt || 0))[0];
    return { kg: isNaN(kgOf(top)) ? String(top.kg) : kgOf(top), reps: top.powt, ...topReps(top, sideRows(plan)), rpe: top.rpe, ocena: String(top.ocena || '').toUpperCase() };
  };

  /* ---------- przerwa i talerze ---------- */
  /** przerwa po serii wg priorytetu (docelowo kolumna planu): A 2:00, B 1:30, K 1:00 */
  L.restSec = prio => ({ A: 120, B: 90, K: 60 })[String(prio).toUpperCase()] || 90;
  /** 95 → „1:35”, ujemne → „0:00” */
  L.fmtClock = sec => { const s = Math.max(0, Math.ceil(sec)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  /** talerze na stronę (zachłannie): gryf 20/15 kg, zamki 2 × 2,5 kg; reszta = czego nie da się ułożyć */
  L.PLATES = [25, 20, 15, 10, 5, 2.5, 1.25, 1, 0.5, 0.25];
  /** skoki ciężaru do wyboru przy ćwiczeniu (kg łącznie na sztandze); domyślny 2,5 */
  L.STEPS = [0.25, 0.5, 1, 1.25, 2.5, 5];
  L.stepOf = v => L.STEPS.indexOf(+v) >= 0 ? +v : 2.5;
  /** skok z zapisanych wyborów: własny ćwiczenia (po nazwie) → domyślny („*”) → 2,5 */
  L.stepPick = (all, name, base) => L.stepOf(name && all[name] !== undefined ? all[name] : base || all['*']);
  /** ciężar po skoku: bez ułamków z dodawania, nigdy poniżej 0 */
  L.stepKg = (kg, d) => Math.max(0, Math.round((+kg + +d) * 100) / 100);
  L.plates = (total, bar = 20, collars = 5) => {
    const t = parseFloat(String(total).replace(',', '.'));
    if (!(t > 0)) return { side: [], rest: 0, under: false };
    let left = Math.round((t - bar - collars) / 2 * 100) / 100;
    if (left < 0) return { side: [], rest: 0, under: true };
    const side = [];
    L.PLATES.forEach(p => { while (left >= p - 1e-9) { side.push(p); left = Math.round((left - p) * 100) / 100; } });
    return { side, rest: left * 2, under: false };
  };

  /* ---------- boje (rwanie R, podrzut P): ocena podejścia światłami i propozycja ciężaru ---------- */
  /** grupa ćwiczenia: kolumna planu „grupa”, a bez niej rozpoznanie po nazwie (jak groupOf_ w Code.gs) */
  L.groupOf = (g, name) => {
    const G = String(g || '').trim().toUpperCase();
    if (['R', 'P', 'CR', 'CP', 'PS', 'I'].indexOf(G) >= 0) return G;
    const n = String(name || '').toLowerCase();
    if (/(ciąg|pull).*(rwan|snatch)|(rwan|snatch).*(ciąg|pull)|high pull/.test(n)) return 'CR';
    if (/(ciąg|pull).*(podrzut|zarzut|clean)|(zarzut|clean).*(ciąg|pull)/.test(n)) return 'CP';
    if (/martwy|rdl|rumuń|romanian|good ?morning|wyciskan|bench|sots|dip/.test(n)) return 'I';
    if (/rwan|snatch/.test(n)) return 'R';
    if (/podrzut|zarzut|jerk|clean|wybicie|(^|[^a-ząćęłńóśźż])bicie|push press/.test(n)) return 'P';
    if (/przysiad|squat/.test(n)) return 'PS';
    return 'I';
  };
  L.isOly = ex => { const g = L.groupOf(ex.group, ex.name); return g === 'R' || g === 'P'; };
  /** ocena boju → zapis jak L.EFF: Łatwo rpe 7, Średnio 8, Walka 9, Spalone = FAIL bez rpe; światła: w = białe, r = czerwone */
  L.RATE = {
    L: { rpe: L.EFF.L.rpe, label: 'Łatwo', lights: 'www' }, S: { rpe: L.EFF.S.rpe, label: 'Średnio', lights: 'wwr' },
    W: { rpe: L.EFF.W.rpe, label: 'Walka', lights: 'wrr' }, X: { rpe: '', label: 'Spalone', lights: 'rrr' }
  };
  /** ocena zapisanego podejścia; starsze wpisy bez „ocena” → z typu FAIL albo RPE */
  L.rateOf = l => {
    if (!l || l.wykonane !== 'TAK') return '';
    const o = String(l.ocena || '').toUpperCase();
    if (L.RATE[o]) return o;
    return L.lightOf(l.rpe, l.typ);
  };
  /** sufit dnia = floor_2,5(1RM × (procent + sufit_oly)); słaba dyspozycja (uwaga / zmęczenie) → ciężar z planu; bez % → null */
  L.olyCap = (planKg, pct, ceil, weak) => {
    if (!(pct > 0) || !(planKg > 0)) return weak && planKg > 0 ? planKg : null;
    return weak ? planKg : L.floor25(planKg / pct * (pct + (ceil >= 0 ? ceil : 0.05)));
  };
  /**
   * Plan „sufit” (29.11.2026, jak sufitPlan_ w Code.gs): '' = sufit klienta, „plan” (albo 0) = bez dokładania ponad plan, liczba = plan + n kg.
   * Dopuszcza „+5”, „5 kg”, „2,5”. → {v: '' | 'plan' | liczba} albo {err}.
   */
  L.SUFIT_MAX = 20;
  L.sufitNorm = v => {
    const t = String(v === undefined || v === null ? '' : v).trim().toLowerCase().replace(/\s*kg$/, '').replace(/^\+\s*/, '').replace(',', '.');
    if (!t) return { v: '' };
    if (t === 'plan' || t === 'p') return { v: 'plan' };
    const x = Number(t);
    if (!isFinite(x) || x < 0 || x > L.SUFIT_MAX) return { err: 'sufit: „plan” albo liczba kg 0–' + L.SUFIT_MAX + ' ponad plan' };
    return { v: x === 0 ? 'plan' : Math.round(x * 2) / 2 };
  };
  /**
   * Sufit ciężaru na dziś, liczony zawsze od kg z planu, nigdy od poprzedniej serii (29.11.2026).
   * o = {pct, row: Plan „sufit” ('' | 'plan' | kg), kg: Klienci „sufit_kg” (liczba albo null), frac: Klienci „sufit_oly” (ułamek), weak: słaba dyspozycja dnia}.
   * Kolejność: słaba dyspozycja albo „plan” → plan; liczba w Planie → plan + n; sufit_kg → plan + n; % w planie → 1RM × (% + sufit_oly);
   * bez % → plan × (1 + sufit_oly); wszystko w dół do 2,5 kg, nie niżej niż plan.
   * → {cap, kg: sufit w kg (każde 🟢 dokłada do sufitu), plan: bez dokładania} albo null (plan bez liczby kg).
   */
  L.ceilOf = (planKg, o = {}) => {
    if (!(planKg > 0)) return null;
    const row = L.sufitNorm(o.row).v || '', frac = o.frac >= 0 ? Number(o.frac) : 0.05, keep = c => Math.max(planKg, L.floor25(c + 1e-9));
    if (o.weak) return { cap: planKg, kg: false, plan: false, weak: true };
    if (row === 'plan') return { cap: planKg, kg: false, plan: true };
    if (typeof row === 'number') return { cap: keep(planKg + row), kg: true, plan: false };
    if (o.kg !== null && o.kg !== undefined && o.kg !== '' && Number(o.kg) >= 0) return { cap: keep(planKg + Number(o.kg)), kg: true, plan: Number(o.kg) === 0 };
    if (o.pct > 0) return { cap: keep(planKg / o.pct * (o.pct + frac)), kg: false, plan: false };
    return { cap: keep(planKg * (1 + frac)), kg: false, plan: false };
  };
  /** czy dotychczasowe serie robocze ćwiczenia blokują dokładanie: jest 🟡 / 🔴 albo nieudana (RPE ≥ 8 albo FAIL; tylko zrobione z oceną) */
  L.ceilLocked = rows => (rows || []).some(x => x && x.done && (x.fail || (L.isNum(x.rpe) && x.rpe >= 8)));
  /** sufit dnia zablokowany: jest już zaliczone podejście robocze 🟡 / 🔴 / ✖ (Średnio, Walka, Spalone) → od teraz sufit = kg z planu */
  L.olyLocked = rows => (rows || []).some(x => x && x.done && /^[SWX]$/.test(x.rate || ''));
  /** kolor oceny do komunikatu: Średnio 🟡, Walka i Spalone 🔴 */
  const olyMark = q => q === 'S' ? '🟡' : q === 'W' || q === 'X' ? '🔴' : '🟢';
  /**
   * Propozycja pod ostatnio ocenionym podejściem.
   * rows: podejścia robocze (bez rozgrzewki i drop setów) w kolejności [{kg, rate, done, rpe}], i: indeks ocenionego;
   * o: {cap, one, weak, why, plan (kg z planu), simple (PROSTY: zwykłe Łatwo otwiera sufit), kgMode (sufit w kg: zwykłe Łatwo też otwiera, 29.11.2026),
   *     noUp (Plan „sufit” = plan: bez dokładania)} → {lvl: up|stay|down|drop, kg, txt, lock?, drop?} albo null.
   * Sufit (o.cap) liczy L.ceilOf od kg z planu; propozycja nigdy go nie przekracza, a podejście ponad sufitem dostaje „wróć do sufitu”.
   * Zejście (18.11.2026): pierwsze 🟡 / 🔴 / ✖ blokuje „max dziś”; kolejne serie wracają do kg z planu
   * (poniżej planu dalej działają zejścia po drugiej walce i dwóch spalonych). 🔴 / ✖ na ostatniej serii → „+ drop set” −10%.
   */
  L.sugOly = (rows, i, o = {}) => {
    const r = rows[i], S = o.step || 2.5;                                        // skok ćwiczenia z Biblioteki (22.12.2026)
    if (!r || !r.done || !r.rate) return null;
    if (rows.some((x, j) => j > i && x.done)) return null;                       // tylko ostatnie ocenione
    const kg = r.kg, f = v => L.fmtKg(v) + ' kg', cap = o.cap, plan = o.plan > 0 ? o.plan : null;
    if (!rows.some((x, j) => j > i && !x.done)) {                                // brak serii do zrobienia: po 🔴 / ✖ podpowiedź drop setu
      if ((r.rate === 'W' || r.rate === 'X') && kg > 0) { const k = Math.max(2.5, L.floor25(kg * 0.9)); return { lvl: 'drop', kg: k, drop: true, txt: `🔴 → serie z planu zrobione. Jeśli chcesz dołożyć: + drop set ${f(k)} (−10%).` }; }
      return null;
    }
    const prev = rows.slice(0, i).reverse().find(x => x.done);
    const base = () => {
      if (r.rate === 'L') {
        const has = cap !== null && cap !== undefined;
        if (has && kg > cap && !L.olyLocked(rows.slice(0, i + 1)))                // ponad sufit (np. wpisane ręcznie): wróć do sufitu, nie +2,5 od tej serii
          return { lvl: 'down', kg: cap, txt: o.noUp ? `Dziś bez dokładania: wróć do planu (${f(cap)}).` : `Ponad sufit dnia: wróć do ${f(cap)}.` };
        // wariant b (22.11.2026): w PRO „max dziś” otwiera tylko Łatwo z RPE ≤ 6,5 (Dokładniej); zwykłe Łatwo (7) dokłada do planu.
        // Sufit w kg (Klienci „sufit_kg” albo liczba w Planie „sufit”, 29.11.2026): każde Łatwo dokłada do sufitu.
        const easy = o.simple || o.kgMode || !plan || L.isNum(r.rpe) && r.rpe <= L.EASY_RPE;
        if (!easy && cap > plan && kg + S > plan && kg + S <= cap && !L.olyLocked(rows.slice(0, i + 1)))     // po blokadzie: niżej
          return kg < plan ? { lvl: 'up', kg: plan, txt: `Łatwo: możesz wrócić do planu (${f(plan)}). Wyżej (do ${f(cap)}) tylko po bardzo łatwym: Dokładniej, RPE ≤ 6,5.` }
            : { lvl: 'stay', kg, txt: `Łatwo: zostań przy ${f(kg)}. Do ${f(cap)} dokładasz tylko po bardzo łatwym: Dokładniej, RPE ≤ 6,5.` };
        if (!has || kg + S <= cap)
          return { lvl: 'up', kg: kg + S, txt: 'Łatwo: możesz dołożyć ' + f(S) + '.' + (cap ? ' Sufit dziś ' + f(cap) + '.' : '') };
        if (kg < cap) return { lvl: 'up', kg: cap, txt: `Łatwo: możesz dojść do ${f(cap)}. To sufit dnia.` };
        return { lvl: 'stay', kg, txt: o.weak ? `Łatwo, ale dyspozycja dnia: ${o.why || 'uwaga'}. Zostań przy ${f(kg)}.`
          : o.noUp ? `Łatwo, ale dziś bez dokładania: zostań przy ${f(kg)}.` : `Łatwo, ale to sufit dnia (${f(cap)}). Zostań.` };
      }
      if (r.rate === 'S') return { lvl: 'stay', kg, txt: `Średnio: zostań przy ${f(kg)}.` };
      if (r.rate === 'W') {
        if (prev && prev.rate === 'W') { const k = Math.max(S, kg - S); return { lvl: 'down', kg: k, txt: `Druga walka z rzędu: zejdź do ${f(k)}.` }; }
        return { lvl: 'stay', kg, txt: `Walka: nie dokładaj, zostań przy ${f(kg)}.` };
      }
      if (r.rate === 'X') {
        let miss = 0;
        for (let j = i; j >= 0; j--) { const x = rows[j]; if (!x.done) continue; if (x.rate === 'X' && x.kg === kg) miss++; else break; }
        if (miss >= 2 && o.one > 0) { const k = Math.max(2.5, L.floor25(kg - o.one * 0.05)); return { lvl: 'down', kg: k, txt: `Dwie spalone na ${f(kg)}: zejdź o ok. 5% 1RM do ${f(k)}.` }; }
        if (miss >= 2) { const k = Math.max(2.5, L.floor25(kg * 0.95)); return { lvl: 'down', kg: k, txt: `Dwie spalone na ${f(kg)}: zejdź do ${f(k)}.` }; }
        return { lvl: 'stay', kg, txt: `Spalone: powtórz ${f(kg)}. Po drugiej spalonej zejdziesz o 5%.` };
      }
      return null;
    };
    const s = base();
    if (!s || plan === null || !L.olyLocked(rows.slice(0, i + 1))) return s;
    // zablokowany sufit: nad planem → plan; Łatwo nie podnosi ponad plan; zejścia poniżej planu bez zmian
    const stop = rows.slice(0, i + 1).find(x => x.done && /^[SWX]$/.test(x.rate || ''));
    const mark = olyMark(r.rate === 'L' ? stop.rate : r.rate);
    if (kg > plan) return { lvl: 'down', kg: plan, lock: true, txt: `${mark} → wracasz do planu (${f(plan)}).` };
    if (s.lvl === 'up') {
      const k = Math.min(s.kg, plan);
      return k > kg ? { lvl: 'up', kg: k, lock: true, txt: `Łatwo: możesz wrócić do planu (${f(k)}). Wyżej nie, po ${mark} sufit to plan.` }
        : { lvl: 'stay', kg, lock: true, txt: `Łatwo, ale po ${mark} sufit to plan: zostań przy ${f(kg)}.` };
    }
    if (r.rate === 'S' && kg === plan) return { lvl: 'stay', kg, lock: true, txt: `🟡 → zostajesz przy planie (${f(plan)}).` };
    return Object.assign(s, { lock: true });
  };

  /* ---------- zamiana ćwiczenia ---------- */
  L.SWAP_WHY = ['Sprzęt zajęty', 'Ból', 'Brak sprzętu', 'Inny powód'];
  // zamienniki wg wzorca ruchu, gdy plan nie ma kolumny „zamienniki” (kolejność = pierwszy pasujący wzorzec)
  const SWAP_BY = [
    [/ciąg.*(rwan|zarzut)|(snatch|clean) pull/, ['Ciąg z zawisu', 'Ciąg z bloków', 'Wysokie przyciąganie (high pull)']],
    [/rwan|snatch/, ['Rwanie z zawisu', 'Rwanie siłowe (power snatch)', 'Rwanie z bloków']],
    [/zarzut|podrzut|clean|jerk|(^|[^a-ząćęłńóśźż])bicie/, ['Zarzut z zawisu', 'Zarzut siłowy (power clean)', 'Bicie góry z bloków']],
    [/martwy|rdl|rumuń|good ?morning|hip thrust/, ['Martwy ciąg rumuński z hantlami', 'Hip thrust', 'Przyciąganie linki między nogami']],
    [/przysiad|squat|wykrok|split/, ['Goblet squat', 'Wypychanie nogami (leg press)', 'Bułgarski przysiad', 'Przysiad na suwnicy (hack)']],
    // wiosłowania przed wyciskaniem: „Dumbbell Incline Bench Row” to wiosłowanie, nie wyciskanie (22.11.2026)
    [/wiosł|\brows?\b|podciąg|ściąg|pull/, ['Wiosłowanie hantlem', 'Wiosłowanie na wyciągu', 'Ściąganie drążka wyciągu']],
    [/wyciskan.*(leż|ław)|bench|pomp/, ['Wyciskanie hantli na ławce', 'Pompki', 'Wyciskanie na maszynie']],
    [/wyciskan|press/, ['Wyciskanie hantli siedząc', 'Wyciskanie landmine', 'Wyciskanie na maszynie nad głowę']]
  ];
  /** czy zamienniki są dobrane automatycznie (wzorzec ruchu), a nie z planu / bazy trenera */
  L.swapAuto = ex => !(ex.swaps || []).some(s => String(s).trim());
  /** zamienniki: kolumna planu (ex.swaps) albo lista dla wzorca ruchu; bez oryginału i powtórzeń */
  L.swapOptions = ex => {
    const own = (ex.swaps || []).map(s => String(s).trim()).filter(Boolean);
    const n = String(ex.name || '').toLowerCase(), hit = SWAP_BY.find(([re]) => re.test(n));
    const list = own.length ? own : hit ? hit[1] : [];
    return [...new Set(list)].filter(s => s.toLowerCase() !== n);
  };
  /** „Przysiad → Leg press | Ból” ↔ {from, to, why} (kolumna Log „zamiana”) */
  L.swapText = s => s && s.to ? `${s.from} → ${s.to} | ${s.why}` : '';
  /** łatwiejsza wersja ćwiczenia (regresja w trakcie): w Logu zamiana „A → B | łatwiej” w seriach od wybranej; nie jest zamianą całego ćwiczenia */
  L.EASY_WHY = 'łatwiej';
  L.isEasySwap = t => { const s = L.parseSwap(t); return !!s && s.why === L.EASY_WHY; };
  /** wpisy Logu ćwiczenia {seria: log} → {to, from: pierwsza seria robocza z łatwiejszą wersją} albo null */
  L.easyFromLogs = logs => {
    let r = null;
    Object.keys(logs || {}).forEach(k => { const l = logs[k], s = l && L.parseSwap(l.zamiana);
      if (s && s.why === L.EASY_WHY && /^\d+$/.test(k) && +k > 0 && (!r || +k < r.from)) r = { to: s.to, from: +k }; });
    return r;
  };
  /** czy seria idzie jako łatwiejsza wersja: robocze / dodatkowe od e.from i drop sety; rozgrzewka nie */
  L.easySet = (e, set) => !!e && (/^\d+$/.test(String(set)) ? +set >= e.from : /^D/i.test(String(set)));
  L.parseSwap = t => { const m = /^(.+?) → (.+?)(?: \| (.*))?$/.exec(String(t || '').trim()); return m ? { from: m[1], to: m[2], why: m[3] || '' } : null; };

  /* ---------- ścieżka sztangi i VBT z filmu (wczesna wersja; walidacja z czujnikiem – patrz docs/ui-v2-spec.md) ---------- */
  L.PLATE_M = 0.45;   // talerz 450 mm = kalibracja
  L.smooth = (a, w) => { const h = Math.floor(w / 2); return a.map((_, i) => { let s = 0, n = 0; for (let j = i - h; j <= i + h; j++) if (j >= 0 && j < a.length) { s += a[j]; n++; } return s / n; }); };
  /**
   * pts: [{t [s], x, y [m]}], y w górę, względem startu. Powtórzenie = ruch w górę ≥ 15 cm.
   * Boje i ciągi (R/P/CR/CP): v max [m/s], uniesienie [cm], ścieżka przycięta do wejścia pod sztangę.
   * Pozostałe: najlepsze MCV [m/s], spadek prędkości w serii [%].
   */
  L.analyse = (pts, grp) => {
    const t = pts.map(p => p.t), y = L.smooth(pts.map(p => p.y), 3), x = L.smooth(pts.map(p => p.x), 5);
    const v = y.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(y.length - 1, i + 1); return b > a ? (y[b] - y[a]) / (t[b] - t[a]) : 0; });
    const segs = []; let i = 0;
    while (i < v.length) {
      if (v[i] > 0.1) {
        let s = i; while (s > 0 && v[s - 1] > 0.05) s--;
        let e = i; while (e < v.length - 1 && v[e + 1] > 0.05) e++;
        const dy = y[e] - y[s];
        if (dy >= 0.15) { let pk = 0; for (let k = s; k <= e; k++) pk = Math.max(pk, v[k]); segs.push({ s, e, dy, dur: t[e] - t[s], mcv: dy / (t[e] - t[s]), peak: pk, top: y[e] }); }
        i = e + 1;
      } else i++;
    }
    const ymin = y.length ? Math.min(...y) : 0, oly = ['R', 'P', 'CR', 'CP'].indexOf(grp) >= 0;
    let reps = segs;
    if (oly) { const pulls = segs.filter(s => s.peak >= 1.2); if (pulls.length) reps = pulls; }
    reps = reps.map((s, k) => Object.assign({}, s, { n: k + 1, h: s.top - ymin }));
    const res = { kind: oly ? 'oly' : 'str', reps, x, y, t, v };
    if (!reps.length) return res;
    res.peak = Math.max(...reps.map(r => r.peak));
    if (oly) {
      res.vmax = res.peak; res.h = Math.round(Math.max(...reps.map(r => r.h)) * 100);
      const last = reps[reps.length - 1]; let lo = last.e;
      for (let k = last.e; k < y.length && t[k] - t[last.e] <= 0.7; k++) if (y[k] < y[lo]) lo = k;
      res.crop = [Math.max(0, reps[0].s - 3), Math.min(y.length - 1, lo + 3)];
    } else {
      const best = Math.max(...reps.map(r => r.mcv)), lastM = reps[reps.length - 1].mcv;
      res.mcv = best; res.loss = (best - lastM) / best * 100;
      res.h = Math.round(reps.find(r => r.mcv === best).dy * 100);
    }
    return res;
  };
  /** zapis do Log: vbt_ms (MCV albo v max), vbt_peak, wysokosc_cm, sciezka = punkty co 2 klatki w cm [[x, y], …] */
  L.vbtOut = res => {
    if (!res || !res.reps.length) return null;
    const c = res.crop || [0, res.x.length - 1], path = [], r1 = v => Math.round(v * 10) / 10;
    for (let k = c[0]; k <= c[1]; k += 2) path.push([r1(res.x[k] * 100), r1(res.y[k] * 100)]);
    const r2 = v => Math.round(v * 100) / 100;
    return { vbt: r2(res.kind === 'oly' ? res.vmax : res.mcv), vbtPeak: r2(res.peak), height: res.h, path };
  };
  /* ---------- raport z filmu (8.12.2026, docs/zmiany/2026-12-08-raport-z-filmu.md): kontrole powtórzenie po powtórzeniu z toru talerza
   * i tempa z planu, tylko dla trenera (panel → Filmy). Bez oceny w punktach i bez norm „z książki”: progi z planu albo porównanie
   * powtórzeń w tym samym filmie. Progi uzgodnione z Damianem 8.12 (szkic raport-filmu), poprawione po badaniu 8.12: zakres 5 cm
   * (błąd zakresu z jednej kamery ok. ±5 cm, Trowell i in. 2024, doi 10.7717/peerj.17789), zapas zejścia 1 s, wyciskanie leżąc bez
   * reguły pionu (tor „J” 8,6–13 cm, Król i Gołaś 2017, doi 10.1519/JSC.0000000000001816). */
  L.RAP = { loss: 20, depth: 5, path: 5, slack: 1, downMin: 0.1, pose: 8, poseWin: 0.3 };
  /** wyciskanie leżąc i pokrewne: tor po łuku „J” od klatki nad barki jest normą, więc bez progu „od pionu” */
  L.rapArc = ex => /wyciskani[ea].*(le[żz]|ław|law|skos|podłog|podlog)|bench|floor press|larsen|spoto/i.test(String(ex || ''));
  /** czas zejścia każdego powtórzenia [s] albo null: odcinki w dół ≥ 10 cm; ruch zaczęty od zejścia (przysiad) = zejście przed
   *  powtórzeniem, od wejścia w górę (martwy ciąg) = opuszczanie po nim. Pomiar kończy się na pauzie, więc zaniża o ok. 0,3–0,5 s. */
  L.repDowns = res => {
    if (!res || !res.reps || !res.reps.length) return [];
    const { t, y, v } = res, segs = []; let i = 0;
    while (i < v.length) {
      if (v[i] < -0.1) {
        let s = i; while (s > 0 && v[s - 1] < -0.05) s--;
        let e = i; while (e < v.length - 1 && v[e + 1] < -0.05) e++;
        if (y[s] - y[e] >= L.RAP.downMin) segs.push({ s, e, dur: t[e] - t[s], dy: y[s] - y[e] });
        i = e + 1;
      } else i++;
    }
    const first = res.reps[0], downFirst = segs.some(d => d.e <= first.s);
    return res.reps.map((r, k) => {
      const prev = res.reps[k - 1], next = res.reps[k + 1];
      const d = downFirst ? segs.filter(x => x.e <= r.s && (!prev || x.s >= prev.e)).pop()
        : segs.find(x => x.s >= r.e && (!next || x.e <= next.s));
      return d ? Math.round(d.dur * 10) / 10 : null;
    });
  };
  /** największe odejście toru od pionu startu w każdym powtórzeniu [cm], razem z jego zejściem */
  L.repDrift = res => (res && res.reps || []).map(r => {
    let m = 0; for (let k = r.s; k <= r.e; k++) m = Math.max(m, Math.abs(res.x[k]));
    return Math.round(m * 100);
  });
  /* ---------- dowolny punkt zamiast talerza (17.12.2026, szkic): powtórzenia, czasy faz i spadek prędkości bez skali w cm ----------
   * Śledzony punkt (uchwyt, hantla, dłoń) nie ma znanego rozmiaru, więc wszystko liczy się względem zakresu ruchu w tym filmie:
   * oś ruchu = kierunek największego rozrzutu punktów (PCA), progi = ułamki zakresu, prędkość = zakres ÷ czas w procentach najlepszego
   * powtórzenia. Spadek prędkości to stosunek, więc skala nie jest potrzebna (Sánchez-Medina, González-Badillo 2011, MSSE). */
  L.PT = { lo: 0.1, hi: 0.9, arm: 0.3, still: 0.05, minRange: 8, minRep: 0.5 };
  /** czy pierwszy ruch z pozycji startowej to podnoszenie (koncentryka): ciągnięcia, uginania, wznosy, maszyny od zgięcia */
  L.pointFirst = name => /wiosł|\brows?\b|ściąg|sciag|podciąg|podciag|pull|przyciąg|przyciag|uginan|curl|wznos|raise|face|triceps|prostowan|wyprost|extension|rozpięt|rozpiet|fly|odwodz|przywodz|abdukc|addukc|pec/i.test(String(name || '')) ? 'con' : 'ecc';
  /**
   * pts = [{t, x, y}] w dowolnych jednostkach (px filmu), o = {first: 'con' | 'ecc'} → null (za mały ruch) albo
   * {axis: kąt osi w stopniach (0 = poziomo, 90 = pionowo), range, reps: [{n, out, back, hold, rest, con, ecc, v}], loss, first}
   * out = czas ruchu od startu (10–90% zakresu), back = powrót, hold = pauza na końcu ruchu, rest = pauza przed następnym;
   * con / ecc = out / back przestawione wg first; v = prędkość podnoszenia w % najlepszego powtórzenia.
   */
  L.pointReps = (pts, o) => {
    o = o || {};
    if (!pts || pts.length < 10) return null;
    const t = pts.map(p => p.t), xs = L.smooth(pts.map(p => p.x), 5), ys = L.smooth(pts.map(p => p.y), 5), n = t.length;
    const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ux = Math.cos(ang), uy = Math.sin(ang);
    let s = xs.map((x, i) => (x - xs[0]) * ux + (ys[i] - ys[0]) * uy);
    const lo0 = Math.min(...s), hi0 = Math.max(...s);
    if (Math.abs(lo0) > Math.abs(hi0)) s = s.map(v => -v);                       // od startu w stronę dodatnią
    const min = Math.min(...s), range = Math.max(...s) - min;
    if (range < L.PT.minRange) return null;
    const z = s.map(v => (v - min) / range), P = L.PT, reps = [];
    const vz = L.smooth(z.map((_, k) => { const a = Math.max(0, k - 1), c = Math.min(n - 1, k + 1); return c > a ? (z[c] - z[a]) / (t[c] - t[a]) : 0; }), 5);
    let i = 0;
    while (i < n) {
      let a = i; while (a < n && z[a] < P.arm) a++;                              // wyjście z pozycji startowej
      if (a >= n) break;
      let f = a; while (f < n && z[f] < P.hi) f++;                               // dojście na koniec ruchu
      if (f >= n) break;
      let s0 = a; while (s0 > i && z[s0 - 1] > P.lo) s0--;                       // początek ruchu (10%)
      let h = f; while (h < n - 1 && z[h + 1] >= P.hi) h++;                       // koniec pauzy na końcu ruchu
      let b = h; while (b < n && z[b] > P.lo) b++;                               // powrót (do 10%)
      if (b >= n) break;
      let r = b; while (r < n - 1 && z[r + 1] <= P.lo && vz[r + 1] <= P.still) r++;   // pauza w pozycji startowej (do kolejnego ruchu)
      let f0 = f; while (f0 > s0 && z[f0 - 1] >= P.hi) f0--;
      // granice faz od progów 10/90% do miejsca, gdzie punkt naprawdę stanął (prędkość < P.still zakresu na sekundę)
      while (s0 > i && vz[s0 - 1] > P.still) s0--;
      while (f0 < h && vz[f0] > P.still) f0++;
      while (h > f0 && vz[h] < -P.still) h--;
      while (b < n - 1 && vz[b] < -P.still) b++;
      if (r < b) r = b; else while (r < n - 1 && z[r + 1] <= P.lo && vz[r + 1] <= P.still) r++;
      const out = t[f0] - t[s0], back = t[b] - t[h], hold = t[h] - t[f0];
      if (out + back >= P.minRep) reps.push({ out, back, hold, rest: t[r] - t[b] });
      i = r + 1;
    }
    if (!reps.length) return { axis: Math.round(Math.abs(ang) * 180 / Math.PI), range, reps: [], first: o.first || 'ecc' };
    reps[reps.length - 1].rest = null;
    const first = o.first === 'con' ? 'con' : 'ecc', r1 = v => v == null ? null : Math.round(v * 10) / 10;
    const con = r => first === 'con' ? r.out : r.back, ecc = r => first === 'con' ? r.back : r.out;
    const sp = reps.map(r => 0.8 / Math.max(con(r), 1e-3)), best = Math.max(...sp);
    const out = reps.map((r, k) => ({ n: k + 1, out: r1(r.out), back: r1(r.back), hold: r1(r.hold), rest: r1(r.rest),
      con: r1(con(r)), ecc: r1(ecc(r)), v: Math.round(sp[k] / best * 100) }));
    return { axis: Math.round(Math.abs(ang) * 180 / Math.PI), range, reps: out, first,
      loss: Math.round((best - sp[sp.length - 1]) / best * 100) };
  };
  /** czasy z planu: „3010” → {ecc: 3, p1: 0, con: 1, p2: 0} (X = 1 s); puste / błędne = null */
  L.tempoParts = t => /^[0-9X]{4}$/.test(String(t || '')) ? (a => ({ ecc: a[0], p1: a[1], con: a[2], p2: a[3] }))(String(t).split('').map(c => c === 'X' ? 1 : +c)) : null;
  /** kolano i tułów ze szkieletu w dole każdego powtórzenia (17.12, docs/zmiany/2026-12-17-raport-katy-szkielet.md): dół = początek ruchu w górę
   *  z toru talerza (res.t liczone od t0 = chwila filmu, od której śledzono talerz); w oknie ±RAP.poseWin s najmniejszy wygładzony kąt kolana,
   *  tułów w tej samej klatce. ser = {raw: [{t, fix}], knee, trunk} z poseSeries + poseSmooth. → {knee: [], trunk: [], fix: n poprawionych klatek w dołach} */
  L.repPose = (res, ser, t0) => {
    const out = { knee: [], trunk: [], fix: 0 };
    if (!res || !res.reps || !ser || !ser.raw) return out;
    res.reps.forEach(r => {
      const tb = (+t0 || 0) + res.t[r.s]; let b = -1;
      ser.raw.forEach((x, i) => { if (Math.abs(x.t - tb) > L.RAP.poseWin || ser.knee[i] === null) return; if (b < 0 || ser.knee[i] < ser.knee[b]) b = i; });
      const tr = b >= 0 ? ser.trunk[b] : null;
      out.knee.push(b >= 0 ? Math.round(ser.knee[b]) : null); out.trunk.push(tr === null || tr === undefined ? null : Math.round(tr));
      if (b >= 0 && ser.raw[b].fix) out.fix++;
    });
    return out;
  };
  /** dwa wiersze raportu z kątów (repPose): więcej stopni niż P1 o RAP.pose = płycej (kolano) / bardziej pochylony (tułów); same porównania w tym filmie */
  L.rapPose = pose => {
    const R = L.RAP, P = i => 'P' + (i + 1), out = [];
    const row = (k, name, vals, bad, ok, why) => {
      const i0 = vals.findIndex(v => v !== null), n = vals.filter(v => v !== null).length;
      const hi = i0 < 0 ? [] : vals.map((v, i) => i > i0 && v !== null && v - vals[i0] >= R.pose ? i : -1).filter(i => i >= 0);
      const most = hi.length ? Math.max(...hi.map(i => vals[i] - vals[i0])) : 0;
      out.push({ k, name, vals, hi, st: n < 2 ? 'info' : hi.length ? 'warn' : 'ok',
        word: !n ? 'Brak pewnych punktów' : n < 2 ? 'Jedno powtórzenie' : hi.length ? bad + ': ' + hi.map(P).join(', ') : ok,
        why: (hi.length ? 'o ' + most + '° więcej niż ' + P(i0) + ' (zwróć uwagę od ' + R.pose + '°); ' : n < 2 ? '' : 'porównanie z ' + P(i0) + ', zwróć uwagę od ' + R.pose + '°; ') + why });
    };
    row('knee', 'Kolano najniżej (°, szkielet)', pose.knee, 'Płycej', 'Równo', '180° = prosta noga. Jedna kamera myli się o 10–20°, więc tylko porównanie powtórzeń w tym filmie');
    row('trunk', 'Tułów od pionu najniżej (°, szkielet)', pose.trunk, 'Pochyla się', 'Równo',
      (pose.fix ? pose.fix + (pose.fix === 1 ? ' klatka poprawiona' : ' klatki poprawione') + ' rysikiem. ' : '') + 'Talerz zasłania bark? Przesuń bark na filmie');
    return out;
  };
  /** raport: res z L.analyse (tylko siłowe, nie boje), o = {tempo: „3010”, ex: nazwa ćwiczenia} → null albo {n, kpi, checks: [{k, name, vals, hi, st, word, why}]};
   *  st: ok | warn | bad | info; hi = indeksy powtórzeń do wyróżnienia */
  L.filmReport = (res, o) => {
    if (!res || res.kind !== 'str' || !res.reps || !res.reps.length) return null;
    o = o || {}; const R = L.RAP, reps = res.reps, n = reps.length, f1 = v => Math.round(v * 10) / 10, f2 = v => Math.round(v * 100) / 100;
    const P = i => 'P' + (i + 1), list = a => a.map(P).join(', '), num = v => String(v).replace('.', ',');
    const checks = [], tempo = L.tempoNorm(o.tempo).t, eDown = tempo ? +tempo[0] : 0;
    const downs = L.repDowns(res), dv = downs.filter(x => x !== null);
    if (dv.length) {
      const lim = f1(eDown - R.slack), hi = eDown ? downs.map((x, i) => x !== null && x < lim ? i : -1).filter(i => i >= 0) : [];
      checks.push({ k: 'down', name: 'Zejście (s)', vals: downs, hi, st: !eDown ? 'info' : hi.length ? 'bad' : 'ok',
        word: !eDown ? 'Bez tempa w planie' : hi.length ? 'Za szybko' : 'Zgodnie z tempem',
        why: eDown ? 'plan ' + eDown + ' s w dół (tempo ' + tempo + '); pomiar zaniża ok. 0,5 s, więc alarm poniżej ' + num(lim) + ' s' : 'od góry do dołu, bez pauzy' });
    }
    const mcv = reps.map(r => f2(r.mcv)), bi = mcv.indexOf(Math.max(...mcv)), loss = n > 1 ? Math.round(res.loss) : 0;
    checks.push({ k: 'speed', name: 'W górę, MCV (m/s)', vals: mcv, hi: n > 1 && loss >= R.loss ? [n - 1] : [], st: n < 2 ? 'info' : loss >= R.loss ? 'warn' : 'ok',
      word: n < 2 ? 'Jedno powtórzenie' : 'Spadek ' + loss + '%', why: n < 2 ? 'spadek liczy się od dwóch powtórzeń' : 'od najlepszego (' + P(bi) + ') do ostatniego; zwróć uwagę od ' + R.loss + '%' });
    const rom = reps.map(r => Math.round(r.dy * 100)), hiR = rom.map((v, i) => i && rom[0] - v >= R.depth ? i : -1).filter(i => i >= 0);
    checks.push({ k: 'depth', name: 'Zakres ruchu (cm)', vals: rom, hi: hiR, st: n < 2 ? 'info' : hiR.length ? 'warn' : 'ok',
      word: n < 2 ? 'Zakres' : hiR.length ? 'Płycej: ' + list(hiR) : 'Równo', why: hiR.length ? 'najwięcej ' + Math.max(...hiR.map(i => rom[0] - rom[i])) + ' cm mniej niż ' + P(0) + '; sprawdź głębokość na filmie' : 'droga sztangi w górę; płycej = ' + R.depth + ' cm mniej niż ' + P(0) });
    const arc = L.rapArc(o.ex), dr = L.repDrift(res), hiP = arc ? [] : dr.map((v, i) => v > R.path ? i : -1).filter(i => i >= 0), mx = Math.max(...dr);
    checks.push({ k: 'path', name: 'Tor od pionu startu (cm)', vals: dr, hi: hiP, st: arc ? 'info' : hiP.length ? 'warn' : 'ok',
      word: arc ? 'Łuk „J”' : hiP.length ? 'Ucieka od pionu' : 'W porządku',
      why: arc ? 'najwięcej ' + mx + ' cm; w wyciskaniu leżąc sztanga idzie po łuku od klatki nad barki, porównaj powtórzenia między sobą' : 'najwięcej ' + mx + ' cm; w porządku do ' + R.path + ' cm' });
    if (o.pose) checks.push(...L.rapPose(o.pose));
    else if (o.pose === null) checks.push({ k: 'szk', name: 'Kolano i tułów (szkielet)', vals: [], hi: [], st: 'info', word: 'Nie policzone', why: 'kąt kolana i tułowia w dole każdego powtórzenia, liczony w tej przeglądarce' });
    return { n, checks, kpi: { mcv: Math.max(...mcv), best: bi, loss: n > 1 ? loss : null, down: dv.length ? [Math.min(...dv), Math.max(...dv)] : null, tempoDown: eDown || null, path: mx } };
  };
  /** raport jako tekst (szkic AI, wnioski trenera): „Zejście (s): 1,9 · 1,7 → Za szybko (plan 3 s…)” */
  L.filmReportTxt = rep => !rep ? '' : rep.checks.filter(c => c.k !== 'szk').map(c => c.name + ': ' + c.vals.map(v => v === null ? '–' : String(v).replace('.', ',')).join(' · ') + ' → ' + c.word + ' (' + c.why + ')').join('\n');
  /* ---------- talerz z jednego dotknięcia i koniec toru (15.12.2026, docs/zmiany/2026-12-15-tor-talerz-elipsa.md) ----------
   * Talerz na filmie z ukosa to elipsa: dłuższa oś = 450 mm (skala), krótsza ÷ dłuższa = cos kąta kamery.
   * Elipsa: promienie z dotkniętego punktu, krawędzie na każdym promieniu, RANSAC + dopasowanie stożkowej najmniejszymi
   * kwadratami z warunkiem A + C = 1 (bez bibliotek; ta sama idea co Fitzgibbon i in. 1999, „Direct least square fitting of ellipses”). */
  /** stożkowa A x² + B xy + C y² + D x + E y + F = 0 z punktów [[x, y], …] (A + C = 1) → elipsa {cx, cy, a, b, ang} (a ≥ b, ang w rad) albo null */
  L.ellipseFit = P => {
    if (!P || P.length < 5) return null;
    const mx = P.reduce((s, p) => s + p[0], 0) / P.length, my = P.reduce((s, p) => s + p[1], 0) / P.length;
    const N = Array.from({ length: 5 }, () => new Array(6).fill(0));
    P.forEach(p => { const x = p[0] - mx, y = p[1] - my, r = [x * x - y * y, x * y, x, y, 1], z = -y * y;
      for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) N[i][j] += r[i] * r[j]; N[i][5] += r[i] * z; } });
    for (let c = 0; c < 5; c++) {                                                  // eliminacja Gaussa z wyborem elementu
      let m = c; for (let r = c + 1; r < 5; r++) if (Math.abs(N[r][c]) > Math.abs(N[m][c])) m = r;
      if (Math.abs(N[m][c]) < 1e-12) return null;
      [N[c], N[m]] = [N[m], N[c]];
      for (let r = 0; r < 5; r++) if (r !== c) { const f = N[r][c] / N[c][c]; for (let k = c; k < 6; k++) N[r][k] -= f * N[c][k]; }
    }
    const [A, B, D, E, F] = N.map((r, i) => r[5] / r[i]), C = 1 - A, det = 4 * A * C - B * B;
    if (!(det > 0)) return null;
    const x0 = (B * E - 2 * C * D) / det, y0 = (B * D - 2 * A * E) / det;
    const F0 = A * x0 * x0 + B * x0 * y0 + C * y0 * y0 + D * x0 + E * y0 + F;
    const s = Math.sqrt((A - C) * (A - C) + B * B), l1 = (A + C - s) / 2, l2 = (A + C + s) / 2;   // l1 ≤ l2
    if (!(-F0 / l1 > 0 && -F0 / l2 > 0)) return null;
    const a = Math.sqrt(-F0 / l1), b = Math.sqrt(-F0 / l2);
    const ang = Math.abs(B) < 1e-12 ? (A <= C ? 0 : Math.PI / 2) : Math.atan2(l1 - A, B / 2);   // kierunek dłuższej osi
    return { cx: x0 + mx, cy: y0 + my, a, b, ang };
  };
  /** odległość punktu od elipsy (w przybliżeniu, px): promień punktu wobec promienia elipsy w tym kierunku */
  L.ellipseDist = (e, x, y) => {
    const dx = x - e.cx, dy = y - e.cy, c = Math.cos(e.ang), s = Math.sin(e.ang), u = dx * c + dy * s, v = -dx * s + dy * c, r = Math.hypot(u, v);
    if (!r) return Math.min(e.a, e.b);
    const re = 1 / Math.sqrt((u / r) * (u / r) / (e.a * e.a) + (v / r) * (v / r) / (e.b * e.b));
    return Math.abs(r - re);
  };
  /** punkty na elipsie (do rysowania i testów) */
  L.ellipsePts = (e, n) => Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * i / n, c = Math.cos(e.ang), s = Math.sin(e.ang), u = e.a * Math.cos(t), v = e.b * Math.sin(t);
    return [e.cx + u * c - v * s, e.cy + u * s + v * c]; });
  L.PLATE_RAYS = 48;
  /**
   * talerz z jednego dotknięcia: g = jasność (Float32Array w × h), (px, py) = dotknięty środek talerza (z zapasem 40% krótszej półosi), rmax = największy promień [px].
   * Wynik {cx, cy, a, b, ang, fit: udział promieni zgodnych z elipsą} albo null. Ten sam wynik przy tym samym obrazie (stałe losowanie).
   */
  L.plateFind = (g, w, h, px, py, rmax) => {
    const at = (x, y) => { x = Math.round(x); y = Math.round(y); return x < 0 || y < 0 || x >= w || y >= h ? null : g[y * w + x]; };
    const rays = [], NR = L.PLATE_RAYS, rmin = Math.max(4, Math.round(0.04 * Math.min(w, h)));   // talerz mniejszy niż 4% kadru = piasta albo napis
    for (let k = 0; k < NR; k++) {
      const an = 2 * Math.PI * k / NR, c = Math.cos(an), s = Math.sin(an), I = [];
      for (let r = 0; r <= rmax; r++) { const v = at(px + c * r, py + s * r); if (v === null) break; I.push(v); }
      const S = I.map((_, i) => (I[Math.max(0, i - 1)] + 2 * I[i] + I[Math.min(I.length - 1, i + 1)]) / 4), cand = [];
      for (let r = Math.max(2, rmin); r < S.length - 2; r++) {
        const d = Math.abs(S[r + 2] - S[r - 2]), dl = r >= 3 ? Math.abs(S[r + 1] - S[r - 3]) : 0, dr = r + 3 < S.length ? Math.abs(S[r + 3] - S[r - 1]) : 0;
        if (d >= 14 && d >= dl && d >= dr) cand.push({ x: px + c * r, y: py + s * r, d, r });
      }
      cand.sort((p, q) => q.d - p.d); const keep = []; cand.forEach(q => { if (keep.length < 3 && keep.every(z => Math.abs(z.r - q.r) > 3)) keep.push(q); }); rays.push(keep);
    }
    const live = rays.map((c, i) => i).filter(i => rays[i].length);
    if (live.length < 8) return null;
    let seed = 12345; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    const ok = e => !!e && e.b >= rmin && e.a <= rmax * 1.1 && e.b / e.a >= 0.3 && Math.hypot(px - e.cx, py - e.cy) <= 0.4 * e.b + 6;   // dotknięcie blisko środka
    const support = e => { const tol = 1.5 + 0.04 * e.a, ins = []; rays.forEach(c => { const p = c.find(q => L.ellipseDist(e, q.x, q.y) <= tol); if (p) ins.push([p.x, p.y]); }); return ins; };
    const hyps = [];
    for (let it = 0; it < 3000; it++) {
      const pick = new Set(); while (pick.size < 5) pick.add(live[rnd(live.length)]);
      const P = [...pick].map(i => { const c = rays[i][rnd(rays[i].length)]; return [c.x, c.y]; });
      const e = L.ellipseFit(P); if (!ok(e)) continue;
      const ins = support(e); if (ins.length >= 8) hyps.push({ e, ins });
    }
    // kontrast na obwodzie (0–1): talerz odcina się od tła dookoła, przypadkowa elipsa z krawędzi tła tylko miejscami
    const edge = (e, wq) => { let n = 0; const c = Math.cos(e.ang), s = Math.sin(e.ang), q = Math.max(2, (wq || 0.08) * e.b);
      for (let i = 0; i < 72; i++) { const t = 2 * Math.PI * i / 72, u = Math.cos(t), v = Math.sin(t);
        const rr = 1 / Math.sqrt(u * u / (e.a * e.a) + v * v / (e.b * e.b)), pt = k => [e.cx + (u * c - v * s) * k, e.cy + (u * s + v * c) * k];
        const [xi, yi] = pt(rr - q), [xo, yo] = pt(rr + q), a = at(xi, yi), b = at(xo, yo);
        if (a !== null && b !== null) n += Math.min(60, Math.abs(a - b)); }
      return n / 72 / 60; };
    // ziarna: okręgi wokół dotknięcia z najczęstszych odległości krawędzi + najlepsze elipsy z losowania, potem wspinaczka po kontraście
    const bins = {}; rays.forEach(c => c.forEach(q => { const k = Math.round(q.r / 4); bins[k] = (bins[k] || 0) + 1; }));
    const seeds = Object.keys(bins).sort((p, q) => bins[q] - bins[p]).slice(0, 5).map(k => ({ cx: px, cy: py, a: k * 4, b: k * 4 * 0.98, ang: 0 }))
      .concat(hyps.sort((p, q) => q.ins.length - p.ins.length).slice(0, 10).map(q => q.e)).filter(ok);
    const climb = (e0, wq) => { let e = Object.assign({}, e0), f = edge(e, wq), st = [0.15 * e.b, 0.15 * e.b, 0.15 * e.b, 0.15 * e.b, 0.2];
      const keys = ['cx', 'cy', 'a', 'b', 'ang'];
      for (let it = 0; it < 60 && st[0] > 0.4; it++) {
        let moved = false;
        keys.forEach((k, i) => [1, -1].forEach(sg => { const n = Object.assign({}, e); n[k] += sg * st[i];
          if (n.a < n.b) { const z = n.a; n.a = n.b; n.b = z; n.ang += Math.PI / 2; }
          if (!ok(n)) return; const fn = edge(n, wq); if (fn > f + 1e-4) { e = n; f = fn; moved = true; } }));
        if (!moved) st = st.map(v => v / 2);
      }
      return { e, c: f }; };
    const sol = seeds.map(e => climb(climb(e, 0.25).e)).map(q => ({ e: q.e, c: edge(q.e) }));
    if (!sol.length) return null;
    const best = Math.max(...sol.map(q => q.c));
    if (best < 0.3) return null;
    // brzeg talerza = największa elipsa z prawie najlepszym kontrastem (piasta i napisy dają mniejsze elipsy w środku)
    const e = sol.filter(q => q.c >= best - 0.08).sort((p, q) => q.e.a * q.e.b - p.e.a * p.e.b)[0];
    e.e.ang = ((e.e.ang % Math.PI) + Math.PI) % Math.PI;
    return Object.assign({}, e.e, { fit: Math.round(e.c * 100) / 100 });
  };
  L.inEllipse = (e, x, y) => { const dx = x - e.cx, dy = y - e.cy, c = Math.cos(e.ang), s = Math.sin(e.ang), u = dx * c + dy * s, v = -dx * s + dy * c;
    return u * u / (e.a * e.a) + v * v / (e.b * e.b) <= 1; };
  /** skala i kąt kamery z elipsy talerza: mpp = metry na piksel (dłuższa oś = 450 mm), cos = b / a, deg = kąt od widoku z boku;
   *  przód–tył dzielimy przez cos od 20° do 60°: poniżej błąd dopasowania (±1 px) daje pozorne 10–15°, powyżej szum ×2 i więcej (ostrzeżenie) */
  L.plateView = e => {
    const cos = Math.min(1, e.b / e.a), deg = Math.round(Math.acos(cos) * 180 / Math.PI);
    return { mpp: L.PLATE_M / (2 * e.a), cos, deg, fix: deg >= 20 && deg <= 60 ? 1 / cos : 1, warn: deg > 60 };
  };
  /**
   * koniec toru w trakcie śledzenia: pts jak z track (t, x, y w m, y w górę), sprawdzane co klatkę.
   * 'drop' = sztanga leci w dół szybciej niż 2 m/s z przyspieszeniem bliskim swobodnego spadku po ruchu w górę ≥ 30 cm
   * (upuszczenie; wejście pod sztangę w rwaniu jest wolniejsze); wynik {why, at: indeks pierwszej klatki do odcięcia} albo null.
   * 'still' = po ruchu ≥ 15 cm sztanga stoi 1,5 s (koniec serii).
   */
  L.TRACK_END = { drop: -2, acc: -6, up: 0.3, still: 1.5, band: 0.015 };
  L.trackEnd = pts => {
    const n = pts.length, T = L.TRACK_END; if (n < 8) return null;
    const ys = pts.map(p => p.y), lo0 = Math.min(...ys), y = L.smooth(ys, 3);
    const v = i => (y[i] - y[i - 2]) / (pts[i].t - pts[i - 2].t), k = n - 1, q = k - 1;   // ostatnia klatka bez pełnego wygładzenia
    const hiBefore = Math.max(...y.slice(0, k - 4));
    if (hiBefore - lo0 >= T.up && v(q) <= T.drop && v(q - 1) <= T.drop * 0.6 && (v(q) - v(q - 3)) / (pts[q].t - pts[q - 3].t) <= T.acc) {
      let s = q - 2; while (s > 2 && v(s) < -0.3) s--;
      return { why: 'drop', at: s + 1 };
    }
    if (hiBefore - lo0 >= 0.15) {
      let j = k; while (j > 0 && pts[k].t - pts[j].t < T.still) j--;
      if (pts[k].t - pts[j].t >= T.still) { const w = ys.slice(j), xs = pts.slice(j).map(p => p.x);
        if (Math.max(...w) - Math.min(...w) <= T.band && Math.max(...xs) - Math.min(...xs) <= T.band) return { why: 'still', at: j + Math.round((k - j) / 3) }; }
    }
    return null;
  };
  /** początek toru: pierwsza klatka ruchu (≥ 2 cm od startu) minus 0,2 s; wynik = punkty od tej chwili, x i y od nowa od zera */
  L.trackTrim = pts => {
    if (!pts || pts.length < 3) return pts || [];
    const i = pts.findIndex(p => Math.hypot(p.x - pts[0].x, p.y - pts[0].y) >= 0.02);
    if (i <= 0) { pts.skip = 0; return pts; }
    let s = i; while (s > 0 && pts[i].t - pts[s - 1].t <= 0.2) s--;
    const p0 = pts[s], out = pts.slice(s).map(p => ({ t: p.t - p0.t, x: p.x - p0.x, y: p.y - p0.y }));
    out.end = pts.end; out.raw = pts.raw ? pts.raw.slice(s) : undefined; out.skip = Math.round(p0.t * 10) / 10; out.from = p0.t; return out;   // skip = do napisu, from = dokładnie (chwile toru w filmie)
  };
  /** rysunek ścieżki z punktów w cm (poziom ×2, żeby było widać odchylenie od pionu startu) */
  L.pathSVG = pts => {
    if (!pts || pts.length < 2) return '';
    const xs = pts.map(p => p[0] * 2), ys = pts.map(p => p[1]);
    const pad = 24, minx = Math.min(...xs, -10), maxx = Math.max(...xs, 10), miny = Math.min(...ys), maxy = Math.max(...ys);
    const H = 240, sc = (H - 2 * pad) / Math.max(1, maxy - miny), W = Math.max(200, Math.min(340, (maxx - minx) * sc + 2 * pad + 30));
    const cx = W / 2 - ((minx + maxx) / 2) * sc, X = v => cx + v * sc, Y = v => H - pad - (v - miny) * sc;
    const d = xs.map((v, i) => (i ? 'L' : 'M') + X(v).toFixed(1) + ',' + Y(ys[i]).toFixed(1)).join('');
    let grid = '';
    for (let g = Math.ceil(miny / 20) * 20; g <= maxy; g += 20)
      grid += `<line class="grid" x1="0" x2="${W.toFixed(0)}" y1="${Y(g).toFixed(1)}" y2="${Y(g).toFixed(1)}"/><text class="axis" x="2" y="${(Y(g) - 3).toFixed(1)}">${Math.round(g - miny)} cm</text>`;
    return `<svg class="path" viewBox="0 0 ${W.toFixed(0)} ${H}" role="img" aria-label="Ścieżka sztangi" style="max-width:${W.toFixed(0)}px">${grid}` +
      `<line class="plumb" x1="${X(0).toFixed(1)}" x2="${X(0).toFixed(1)}" y1="${pad - 6}" y2="${H - pad + 4}"/>` +
      `<path class="trace" d="${d}"/><circle class="start" cx="${X(xs[0]).toFixed(1)}" cy="${Y(ys[0]).toFixed(1)}" r="5"/>` +
      `<text class="axis" x="${(X(0) + 4).toFixed(1)}" y="${H - 6}">pion startu · poziom ×2</text></svg>`;
  };

  /* ---------- fazy boju z toru sztangi (25.12.2026, docs/zmiany/2026-12-25-fazy-boju.md): tylko z toru talerza (m), model z grupy planu
   * (R = rwanie, P = zarzut i bicie góry, bez rozpoznawania ćwiczenia z filmu). Nazwy: zarzut = clean, bicie góry = jerk, podrzut = całość.
   * Odchylenia od pionu X1 / X2 / pętla jak w badaniach toru rwania (Garhammer; przegląd: PMC7552656). Czas fiksacji = od najwyższego
   * punktu do zatrzymania sztangi w dole. Pierwszy i drugi ciąg tylko z kolanem ze szkieletu (kn, niżej). */
  L.LIFT = { pause: 0.6, still: 0.05, up: 0.1, pull: 1.0, lo: 0.8, top: 0.6, max: 4 };
  L.LIFT_PH = {
    pull: [['ciag', 'Ciąg'], ['pod', 'Poderwanie i przejście pod sztangę'], ['dol', 'Przyjęcie sztangi'], ['wstan', 'Wstanie']],
    jerk: [['dip', 'Zamach'], ['ciag', 'Wybicie'], ['wyprost', 'Unoszenie'], ['pod', 'Pozycja w nożycach'], ['dol', 'Pozycja końcowa'], ['wstan', 'Powrót z nożyc']],
    knee: [['c1', 'Pierwszy ciąg'], ['tr', 'Minięcie kolan'], ['c2', 'Drugi ciąg']]
  };
  /* ciąg dzielony kątem kolana ze szkieletu (26.12, docs/zmiany/2026-12-25-fazy-kolano-nazwy.md): pierwszy wyprost kolan (wzrost ≥ rise° od startu),
   * ponowne ugięcie (spadek ≥ dip°) = minięcie kolan, potem drugi ciąg do v max. Nazwy faz jak w programie AWF Poznań (podnoszenie ciężarów). */
  L.LIFT_KNEE = { rise: 15, dip: 5, gap: 0.1, cover: 0.6 };
  /** kąt kolana (°) w chwili filmu T z serii {t, v} (null = brak w ±gap s) */
  const kneeAt = (kn, T) => { let b = -1; for (let i = 0; i < kn.t.length; i++) if (kn.v[i] !== null && kn.v[i] !== undefined && Math.abs(kn.t[i] - T) <= L.LIFT_KNEE.gap && (b < 0 || Math.abs(kn.t[i] - T) < Math.abs(kn.t[b] - T))) b = i; return b < 0 ? null : kn.v[b]; };
  /** podział ciągu [a, b] (indeksy toru) wg kolana: {k1, k2, a1, a2} albo null (za mało punktów, bez wyprostu albo bez ugięcia) */
  const kneeSplit = (res, kn, a, b) => {
    const Z = L.LIFT_KNEE, t0 = +res.t0 || 0, ang = []; let ok = 0;
    for (let k = a; k <= b; k++) { const q = kneeAt(kn, t0 + res.t[k]); ang.push(q); if (q !== null) ok++; }
    if (b - a < 4 || ok < (b - a + 1) * Z.cover) return null;
    let s0 = null, k1 = -1, k2 = -1;
    for (let i = 0; i < ang.length; i++) { const q = ang[i]; if (q === null) continue; if (s0 === null) s0 = q;
      if (k2 < 0) { if (k1 < 0 || q >= ang[k1]) k1 = i; else if (ang[k1] - q >= Z.dip && ang[k1] - s0 >= Z.rise) k2 = i; }
      else if (q < ang[k2]) k2 = i; else if (q - ang[k2] >= Z.dip) break; }
    if (k1 < 1 || k2 < 0 || k2 >= ang.length - 1) return null;
    return { k1: a + k1, k2: a + k2, a1: ang[k1], a2: ang[k2] };
  };
  /** koniec ruchu bez wyraźnego wstania (wysokie łapanie, wstanie < 10 cm): bezruch ≥ pause od łapania, po którym tor się kończy
   *  albo zaczyna się wybicie (w dół i zaraz w górę ≥ pull). Długa pauza w głębokim siadzie nim nie jest: po niej wstanie jest wolne. → indeks albo end */
  const liftHold = (t, v, lo, end) => {
    const Z = L.LIFT;
    for (let i = lo; i < end; i++) {
      if (Math.abs(v[i]) >= Z.still) continue;
      let j = i; while (j < end && Math.abs(v[j]) < Z.still) j++;
      if (t[j] - t[i] >= Z.pause) {
        if (j >= end) return i;
        let hit = false; if (v[j] < 0) for (let k = j; k < end && t[k] - t[j] < 1; k++) if (v[k] >= Z.pull) hit = true;
        if (hit) return i;
      }
      i = j;
    }
    return end;
  };
  /** jeden ruch od indeksu s (start ruchu w górę) do end: {pk, top, lo, back, fin} albo null (bez szybkiego ciągu) */
  const liftOne = (t, y, v, s, end) => {
    const Z = L.LIFT; let pk = s; while (pk < end && v[pk] < Z.up) pk++;
    if (pk >= end) return null;
    for (let k = pk; k < end && v[k] > 0; k++) if (v[k] > v[pk]) pk = k;
    if (v[pk] < Z.pull) return null;
    let top = pk; for (let k = pk; k < end && t[k] - t[pk] < Z.top; k++) if (y[k] > y[top]) top = k;
    let lo = top, fell = false;
    for (let k = top; k < end && t[k] - t[top] < Z.lo; k++) { if (v[k] < -Z.up) fell = true; if (y[k] < y[lo]) lo = k; if (fell && v[k] > -0.03) break; }
    const hold = liftHold(t, v, lo, end);
    let up = lo; while (up < hold && v[up] < Z.up) up++;
    let back = up; while (back > lo && v[back - 1] > 0.03) back--;
    let fin = up; while (fin < hold && !(Math.abs(v[fin]) < 0.03 && y[fin] > y[lo] + 0.1)) fin++;
    return { pk, top, lo, back, fin };
  };
  /** res z L.analyse, grp R/P, kn (opcjonalnie) = kąt kolana ze szkieletu {t: [s filmu], v: [° albo null]}, res.t0 = start toru w filmie →
   *  {title, moves: [{kind, name, base, phases: [{k, n, a, b, dur, h1, vmax}], m: {x1, x2, loop, hmax, hcat, drop, fix, i1, i2, top, lo}, knee?}]} albo null */
  L.liftPhases = (res, grp, kn) => {
    if (!res || res.kind !== 'oly' || !res.reps.length || (grp !== 'R' && grp !== 'P')) return null;
    const { t, y, v, x } = res, n = y.length, Z = L.LIFT, moves = [];
    let s = res.reps[0].s, kind = 'pull';
    { let k = 0; while (k < s && Math.abs(y[k] - y[0]) < 0.05) k++; if (grp === 'P' && k < s && y[k] < y[0]) { kind = 'jerk'; s = 0; } }   // start z barków: najpierw w dół (w rwaniu to tylko opuszczenie sztangi przed ciągiem)
    while (moves.length < Z.max && s < n - 2) {
      let base = s, a = s, bot = s;
      if (kind === 'jerk') { while (a < n - 1 && v[a] > -Z.still) a++; bot = a; while (bot < n - 1 && v[bot + 1] < 0) bot++; }
      else { while (a > 0 && v[a - 1] > Z.still) a--; base = a; bot = a; }
      const p = liftOne(t, y, v, bot, n - 1); if (!p) break;
      const keys = L.LIFT_PH[kind], cuts = kind === 'jerk' ? [a, bot, p.pk, p.top, p.lo, p.back, p.fin] : [bot, p.pk, p.lo, p.back, p.fin];
      const xr = k => (x[k] - x[base]) * 100, hr = k => (y[k] - y[base]) * 100;
      let i1 = base; for (let k = base; k <= p.pk; k++) if (xr(k) < xr(i1)) i1 = k;
      let i2 = i1; for (let k = i1; k <= p.top; k++) if (xr(k) > xr(i2)) i2 = k;
      const ph = (k, nm, a1, b1) => { let vm = 0; for (let j = a1; j <= b1; j++) vm = Math.max(vm, Math.abs(v[j]));
        return { k, n: nm, a: a1, b: b1, dur: t[b1] - t[a1], h1: hr(b1), vmax: vm }; };
      let phases = keys.map(([k, nm], i) => ph(k, nm, cuts[i], cuts[i + 1]));
      const ks = kind === 'pull' && kn && kn.t && kn.v ? kneeSplit(res, kn, cuts[0], cuts[1]) : null;
      if (ks) { const K = L.LIFT_PH.knee; phases = [ph(K[0][0], K[0][1], cuts[0], ks.k1), ph(K[1][0], K[1][1], ks.k1, ks.k2), ph(K[2][0], K[2][1], ks.k2, cuts[1])].concat(phases.slice(1)); }
      const hmax = hr(p.top), hcat = hr(p.lo);
      moves.push({ kind, name: kind === 'jerk' ? 'Bicie góry' : grp === 'R' ? 'Rwanie' : 'Zarzut', base, phases,
        m: { x1: xr(i1), x2: xr(i2) - xr(i1), loop: xr(p.lo) - xr(i2), hmax, hcat, drop: hmax - hcat, fix: t[p.lo] - t[p.top], i1, i2, top: p.top, lo: p.lo },
        knee: ks ? Object.assign(ks, { pts: Array.from({ length: cuts[cuts.length - 1] - cuts[0] + 1 }, (_, j) => [cuts[0] + j, kneeAt(kn, (+res.t0 || 0) + t[cuts[0] + j])]) }) : null });
      // następny ruch: po bezruchu ≥ 0,6 s; wysoko (na barkach) = bicie góry, przy starcie = kolejny ciąg
      let k = p.fin; while (k < n - 1 && Math.abs(v[k]) < Z.still) k++;
      if (k >= n - 2 || t[k] - t[p.fin] < Z.pause) break;
      if (grp === 'P' && y[k] - y[base] > 0.5 && v[k] < 0) { kind = 'jerk'; s = p.fin; }
      else if (y[k] - y[moves[0].base] < 0.2 && v[k] > 0) { kind = 'pull'; s = k; }
      else break;
    }
    if (!moves.length) return null;
    const title = grp === 'P' && moves.some(m => m.kind === 'jerk') && moves.some(m => m.kind === 'pull') ? 'Podrzut' : moves[0].name;
    return { title, moves };
  };
  /** opis fazy do tekstu (raport, komentarz): „Zarzut: fiksacja 0,27 s · wyniesienie 104 cm · zejście 26 cm · X1 −1,3 · X2 +6,9 · pętla −7,0 cm” */
  const lf1 = v => (v > 0.05 ? '+' : v < -0.05 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ',');
  L.liftTxt = lf => !lf ? '' : lf.moves.map(m => `${m.name}: fiksacja ${m.m.fix.toFixed(2).replace('.', ',')} s · wyniesienie ${Math.round(m.m.hmax)} cm · zejście ${Math.round(m.m.drop)} cm · X1 ${lf1(m.m.x1)} · X2 ${lf1(m.m.x2)} · pętla ${lf1(m.m.loop)} cm`).join('\n');
  /** tor jednego ruchu w kolorach faz: SVG (cm od startu ruchu, poziom ×2 jak L.pathSVG), linie „najwyżej” / „łapanie”, kreski X1 / X2 */
  L.liftSVG = (res, mv) => {
    const a = mv.phases[0].a, b = mv.phases[mv.phases.length - 1].b, base = mv.base;
    const xs = res.x.map(q => (q - res.x[base]) * 200), ys = res.y.map(q => (q - res.y[base]) * 100);
    const yl = ys.slice(a, b + 1), miny = Math.min(...yl, 0), maxy = Math.max(...yl, miny + 20);
    const H = 300, pad = 26, W = 260, sc = (H - 2 * pad) / (maxy - miny), F = q => q.toFixed(1), X = q => W / 2 - 10 + q * sc, Y = q => H - pad - (q - miny) * sc;
    let g = '', segs = '', dots = '', last = null;
    for (let q = Math.ceil(miny / 20) * 20; q <= maxy + 1; q += 20) g += `<line class="grid" x1="34" x2="${W}" y1="${F(Y(q))}" y2="${F(Y(q))}"/><text class="axis" x="0" y="${F(Y(q) + 4)}">${q}</text>`;
    mv.phases.forEach((p, i) => {
      let d = ''; for (let k = p.a; k <= p.b; k++) d += (k === p.a ? 'M' : 'L') + F(X(xs[k])) + ',' + F(Y(ys[k]));
      segs += `<path class="ph lf-${p.k}" d="${d}"/>`;
      const px = X(xs[p.a]), py = Y(ys[p.a]);
      if (last && Math.hypot(px - last[0], py - last[1]) < 12) dots = dots.replace(new RegExp('>' + i + '</text>$'), '>' + i + '·' + (i + 1) + '</text>');
      else { dots += `<circle class="lf-${p.k}" cx="${F(px)}" cy="${F(py)}" r="5.5"/><text class="num" x="${F(px + 9)}" y="${F(py + 5)}">${i + 1}</text>`; last = [px, py]; }
    });
    const m = mv.m, ht = (k, txt, dy) => `<line class="hl" x1="34" x2="${W}" y1="${F(Y(ys[k]))}" y2="${F(Y(ys[k]))}"/><text class="hlt" x="${W}" y="${F(Y(ys[k]) + dy)}" text-anchor="end">${txt}</text>`;
    const dx = (k, txt, left) => `<line class="dx" x1="${F(X(0))}" x2="${F(X(xs[k]))}" y1="${F(Y(ys[k]))}" y2="${F(Y(ys[k]))}"/><text class="dxt" x="${F(X(xs[k]) + (left ? -6 : 7))}" y="${F(Y(ys[k]) + (left ? 4 : 16))}"${left ? ' text-anchor="end"' : ''}>${txt}</text>`;
    const mk = ht(m.top, 'najwyżej ' + Math.round(m.hmax), -6) + ht(m.lo, 'łapanie ' + Math.round(m.hcat), 17) + (Math.abs(m.x1) >= 0.5 ? dx(m.i1, 'X1', true) : '') + (Math.abs(m.x2) >= 0.5 ? dx(m.i2, 'X2', false) : '');
    return `<svg class="path lfp" viewBox="0 0 ${W} ${H}" role="img" aria-label="Tor sztangi w fazach: ${mv.name}"><text class="axis" x="0" y="12">cm</text>${g}` +
      `<line class="plumb" x1="${F(X(0))}" x2="${F(X(0))}" y1="${pad - 8}" y2="${H - pad + 6}"/>${mk}${segs}${dots}</svg>`;
  };
  /** cały widok faz (panel i aplikacja): pasek ruchów, przy każdym ruchu tor, trzy karteczki, oś czasu i lista faz */
  L.liftHTML = (res, lf) => {
    if (!lf) return '';
    const f = (q, k = 2) => q.toFixed(k).replace('.', ','), A = q => q.toFixed(1), t = res.t, ms = lf.moves;
    // kąt kolana pod osią czasu (ta sama skala czasu); podpisy w HTML, bo SVG jest rozciągnięte (preserveAspectRatio none)
    const kneeHTML = (m, a, D) => { const K = m.knee; if (!K) return '';
      const X = k => (t[k] - t[a]) / D * 1000, Y = q => 70 - (Math.max(40, Math.min(190, q)) - 40) / 150 * 64; let d = '', pen = false;
      K.pts.forEach(([k, q]) => { if (q === null) { pen = false; return; } d += (pen ? 'L' : 'M') + A(X(k)) + ',' + A(Y(q)); pen = true; });
      const mk = k => `<line class="kn-m" x1="${A(X(k))}" x2="${A(X(k))}" y1="2" y2="72"/>`;
      return `<div class="kn"><p class="kn-h">Kąt kolana ze szkieletu</p><svg class="kn-s" viewBox="0 0 1000 74" preserveAspectRatio="none" role="img" aria-label="Kąt kolana w czasie">` +
        `<line class="kn-g" x1="0" x2="1000" y1="${A(Y(180))}" y2="${A(Y(180))}"/>${mk(K.k1)}${mk(K.k2)}<path class="kn-l" d="${d}"/></svg>` +
        `<div class="lftl"><span>wyprost ${Math.round(K.a1)}° → ugięcie ${Math.round(K.a2)}°</span><span>minięcie kolan ${f(t[K.k2] - t[K.k1])} s</span></div></div>`; };
    const span = (i, j) => t[j] - t[i], T = span(ms[0].phases[0].a, ms[ms.length - 1].phases[ms[ms.length - 1].phases.length - 1].b);
    let strip = '';
    if (ms.length > 1) {
      let x = 0, leg = []; const W = 1000, box = (d, cls, txt) => { const w = d / T * W; strip += `<rect class="${cls}" x="${A(x)}" y="0" width="${A(Math.max(w - 6, 4))}" height="12" rx="4"/>`; x += w; leg.push(`<span class="${cls}t">${txt} ${f(d, 1)} s</span>`); };
      ms.forEach((m, i) => { const e = m.phases[m.phases.length - 1].b;
        box(span(m.phases[0].a, e), 'lfm', (i + 1) + '. ' + m.name);
        if (i < ms.length - 1) box(span(e, ms[i + 1].phases[0].a), 'lfw', 'pauza'); });
      strip = `<svg class="lfs" viewBox="0 0 1000 12" preserveAspectRatio="none" role="img" aria-label="Ruchy w czasie">${strip}</svg><p class="lfsl">${leg.join(' · ')}</p>`;
    }
    const card = (m, i) => {
      const a = m.phases[0].a, D = span(a, m.phases[m.phases.length - 1].b);
      let x = 0; const bar = m.phases.map(p => { const w = p.dur / D * 1000, r = `<rect class="lf-${p.k}" x="${A(x)}" y="0" width="${A(Math.max(w - 4, 2))}" height="10"/>`; x += w; return r; }).join('');
      const post = (b, s) => `<div class="lfpost"><b>${b}</b><span>${s}</span></div>`;
      return `<section class="lfmv"><h3><em>${i + 1}</em>${m.name}</h3><div class="lfb">${L.liftSVG(res, m)}<div class="lfi">` +
        `<div class="lfposts">${post(f(m.m.fix) + ' s', 'czas fiksacji')}${post(Math.round(m.m.hmax) + ' cm', 'wyniesienie')}${post(Math.round(m.m.drop) + ' cm', 'zejście · ' + Math.round(m.m.drop / Math.max(1, m.m.hmax) * 100) + '%')}</div>` +
        `<svg class="lft" viewBox="0 0 1000 10" preserveAspectRatio="none" role="img" aria-label="Fazy w czasie">${bar}</svg><div class="lftl"><span>0 s</span><span>${f(D, 1)} s</span></div>` + kneeHTML(m, a, D) +
        `<p class="lfd">od pionu: <b>X1 ${lf1(m.m.x1)}</b> · <b>X2 ${lf1(m.m.x2)}</b> · <b>pętla ${lf1(m.m.loop)} cm</b></p></div></div>` +
        `<table class="lfl"><thead><tr><th>Faza</th><th>czas s</th><th>do cm</th><th>v max m/s</th></tr></thead><tbody>` +
        m.phases.map((p, k) => `<tr><td><i class="lf-${p.k}"></i>${k + 1}. ${p.n}</td><td>${f(p.dur)}</td><td>${Math.round(p.h1)}</td><td>${f(p.vmax)}</td></tr>`).join('') + '</tbody></table></section>';
    };
    return `<div class="lift"><h3 class="lfh">${lf.title} · fazy</h3>${strip}<div class="lfw2">${ms.map(card).join('')}</div>` +
      `<p class="lfn">${ms.some(m => m.knee) ? 'Tor talerza i kąt kolana ze szkieletu (film z boku, przybliżenie).' : 'Z samego toru talerza.'} Wysokości od startu ruchu${ms.some(m => m.kind === 'jerk') ? ' (bicie góry od barków)' : ''}, pion = linia startu, poziom na rysunku ×2. X1 do siebie, X2 od siebie, pętla = cofnięcie przy łapaniu. Czas fiksacji: od najwyższego punktu do zatrzymania w dole.</p></div>`;
  };

  /* ---------- dyspozycja dnia: ankieta Hoopera, CMJ, prędkość na rozgrzewce ---------- */
  const nf = v => parseFloat(String(v === null || v === undefined ? '' : v).replace(',', '.'));
  L.mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
  /** wysokość skoku z czasu lotu: h = g·t²/8 = 1,22625·t² [m] → cm */
  L.cmjHeight = tFlight => tFlight > 0 ? 1.22625 * tFlight * tFlight * 100 : NaN;
  /** jak nagrano film ze skokiem: [id, opis, krok klatki s, mnożnik czasu pliku → czas rzeczywisty] */
  L.CMJ_PRESETS = [['s240', 'Slow-mo 240 kl/s', 1 / 240, 1], ['s120', 'Slow-mo 120 kl/s', 1 / 120, 1],
    ['x8', 'Slow-mo zapisane ×8 (plik 30 kl/s)', 1 / 30, 1 / 8], ['x4', 'Slow-mo zapisane ×4 (plik 30 kl/s)', 1 / 30, 1 / 4], ['n60', 'Zwykły film 60 kl/s', 1 / 60, 1]];
  /** ankieta Hoopera: [pole, nazwa, opis, odwrócony widok]; zapis zawsze 1 = dobrze, sen pokazujemy odwrotnie (7 = bardzo dobry) */
  L.HOOPER = [['sen', 'Sen', '1 = bardzo zły, 7 = bardzo dobry', true], ['stres', 'Stres', '1 = brak'], ['zmeczenie', 'Zmęczenie', '1 = brak'], ['bolesnosc', 'Bolesność mięśni', '1 = brak']];
  /** średnie z historii (zakładka Dyspozycja) bez dzisiejszego wpisu: Hooper z 7 ostatnich, CMJ i prędkość z 5 */
  L.readyBase = (rows, today) => {
    const day = r => String(r.data instanceof Date ? r.data.toISOString() : r.data || '').slice(0, 10);
    const past = (rows || []).filter(r => day(r) && day(r) !== today).sort((a, b) => day(a).localeCompare(day(b)));
    const last = (key, n) => past.map(r => nf(r[key])).filter(v => isFinite(v) && v > 0).slice(-n);
    return { hooper: L.mean(last('hooper_suma', 7)), cmj: L.mean(last('cmj_sr', 5)), vbt: L.mean(last('vbt_test', 5)) };
  };
  L.READY_TITLE = { ok: 'Dobra dyspozycja', warn: 'Uwaga', bad: 'Zmęczenie', none: 'Brak pomiaru' };
  L.READY_ADVICE = { ok: 'Trening według planu.', warn: 'Trening według planu, bez dokładania ponad plan i bez serii dodatkowych.',
    bad: 'Napisz do trenera przed treningiem. Na razie: ciężary −10% i bez serii dodatkowych.', none: 'Wypełnij ankietę, wpisz skoki albo prędkość z rozgrzewki.' };
  /**
   * cur: {cmj: [cm…], hooper: {sen, stres, zmeczenie, bolesnosc} 1–7, vbt m/s}; base: readyBase
   * Progi: Hooper +4 uwaga / +7 czerwony; CMJ −5% / −10%; prędkość −0,05 / −0,10 m/s.
   * ≥2 czerwone albo czerwony + pomarańczowy → Zmęczenie; 1 sygnał → Uwaga; brak → Dobra dyspozycja.
   */
  L.verdict = (cur, base = {}) => {
    const out = []; let red = 0, amb = 0, n = 0;
    const f1 = v => L.fmtKg(Math.round(v * 10) / 10), f2 = v => L.fmtKg(Math.round(v * 100) / 100), sg = v => (v > 0 ? '+' : '') ;
    const jumps = (cur.cmj || []).map(nf).filter(v => isFinite(v) && v > 0), cmjAvg = L.mean(jumps);
    if (jumps.length) {
      n++;
      if (isFinite(base.cmj)) {
        const d = (cmjAvg - base.cmj) / base.cmj * 100, t = 'CMJ ' + sg(d) + f1(d) + '% vs Twoja średnia (' + f1(cmjAvg) + ' vs ' + f1(base.cmj) + ' cm)';
        if (d <= -10) { red++; out.push(['bad', t]); } else if (d <= -5) { amb++; out.push(['warn', t]); } else out.push(['ok', t]);
      } else out.push(['ok', 'CMJ ' + f1(cmjAvg) + ' cm (pierwsze testy budują Twoją średnią)']);
    }
    const h = cur.hooper || {}, hv = L.HOOPER.map(q => nf(h[q[0]])), hs = hv.every(v => v >= 1 && v <= 7) ? hv.reduce((s, v) => s + v, 0) : NaN;
    if (isFinite(hs)) {
      n++;
      if (isFinite(base.hooper)) {
        const d = hs - base.hooper, t = 'Ankieta ' + hs + ' (średnio ' + Math.round(base.hooper) + ')';
        if (d >= 7) { red++; out.push(['bad', t]); } else if (d >= 4) { amb++; out.push(['warn', t]); } else out.push(['ok', t]);
      } else out.push(['ok', 'Ankieta ' + hs + ' (pierwsze ankiety budują Twoją średnią)']);
    }
    const vb = nf(cur.vbt);
    if (isFinite(vb) && vb > 0) {
      n++;
      if (isFinite(base.vbt)) {
        const d = vb - base.vbt, t = 'Prędkość ' + sg(d) + f2(d) + ' m/s vs średnia';
        if (d <= -0.10 + 1e-9) { red++; out.push(['bad', t]); } else if (d <= -0.05 + 1e-9) { amb++; out.push(['warn', t]); } else out.push(['ok', t]);
      } else out.push(['ok', 'Prędkość ' + f2(vb) + ' m/s (pierwsze pomiary budują Twoją średnią)']);
    }
    const lvl = !n ? 'none' : red >= 2 || (red && amb) ? 'bad' : red || amb ? 'warn' : 'ok';
    return { lvl, title: L.READY_TITLE[lvl], advice: L.READY_ADVICE[lvl], out, cmjAvg, hs };
  };

  /**
   * zmiana klienta w jednostce trenera, naniesiona na dane w telefonie (ta sama reguła co planEdit_ w Code.gs).
   * plan = wiersze getData, removed = [{week, day, order, name, row?}] (usunięte ćwiczenia), done = {tydzień|jednostka: 1} (zrobione).
   * e = {op: add | del | undel | swap, week, day, forever, order, name, sets, reps, kg, to, infos, parts}.
   * „Na stałe” (forever) = także kolejne tygodnie tej samej jednostki w tym samym bloku, niezrobione; ćwiczenie szukane po nazwie.
   * Zwraca {plan, removed, n} (nowe tablice; n = liczba zmienionych wierszy) albo {error}.
   */
  L.EDIT_NR = 50;
  L.planEdit = (plan, removed, done, e) => {
    plan = plan || []; removed = removed || []; done = done || {};
    const week = Number(e.week), day = String(e.day), lc = v => String(v === undefined || v === null ? '' : v).trim().toLowerCase();
    const inU = (r, w) => Number(r.week) === w && String(r.day) === day;
    const cur = plan.filter(r => inU(r, week));
    if (!cur.length && e.op !== 'undel') return { error: 'Nie ma takiej jednostki w planie.' };
    const base = cur[0] || removed.map(x => x.row).find(r => r && inU(r, week)) || {};
    const block = lc(base.block);
    const later = [...new Set(plan.filter(r => Number(r.week) > week && String(r.day) === day && lc(r.block) === block && !r.own && !done[r.week + '|' + day]).map(r => Number(r.week)))].sort((a, b) => a - b);
    const weeks = [week].concat(e.forever ? later : []);
    let out = plan.slice(), rem = removed.slice(), n = 0;
    if (e.op === 'add') {
      const name = String(e.name || '').trim().replace(/\s+/g, ' ').slice(0, 80), sets = Math.round(Number(e.sets)), reps = String(e.reps === undefined || e.reps === null ? '' : e.reps).trim().slice(0, 12);
      if (!name) return { error: 'Podaj nazwę ćwiczenia.' };
      if (!(sets >= 1 && sets <= L.SETS_MAX) || !reps) return { error: 'Serie 1–' + L.SETS_MAX + ' i powtórzenia.' };
      const kv = String(e.kg === undefined || e.kg === null ? '' : e.kg).trim(), kn = parseFloat(kv.replace(',', '.'));
      const kg = kv === '' ? '' : isFinite(Number(kv.replace(',', '.'))) ? kn : kv.slice(0, L.KG_TXT);
      weeks.forEach(w => {
        const rows = plan.filter(r => inU(r, w));
        // już jest: w kolejnych tygodniach dowolne ćwiczenie o tej nazwie, w tej jednostce wcześniej dodane (ponowne naniesienie tej samej zmiany nic nie dubluje)
        // trener (prowadzony trening): zwykłe ćwiczenie planu (coach, prio B, nr po ostatnim), ta sama nazwa dodana przez trenera = już jest
        if (!rows.length || rows.some(r => lc(r.name) === lc(name) && (w !== week || r.added || (e.trainer && r.coach)))) return;
        const order = Math.max(e.trainer ? 0 : L.EDIT_NR, ...rows.map(r => Number(r.order) || 0), ...removed.filter(x => inU(x, w)).map(x => Number(x.order) || 0)) + 1, b = rows[0];
        // trener: priorytet z okna, „połącz z poprzednim” = obwód z ostatnim ćwiczeniem jednostki (ta sama reguła co planEdit_)
        let circuit = '';
        if (e.trainer && e.link) {
          const last = rows.slice().sort((a, c) => (Number(c.order) || 0) - (Number(a.order) || 0))[0];
          if (last && !/EMOM/i.test(String(last.mode || ''))) {
            circuit = last.circuit || 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').find(c => !rows.some(r => r.circuit === c)) || 'Z';
            if (!last.circuit) out = out.map(r => r === last ? Object.assign({}, r, { circuit }) : r);
          }
        }
        out.push({ week: w, day, title: b.title, date: b.date, order, name, prio: e.trainer ? (/^[ABK]$/.test(String(e.prio || '')) ? String(e.prio) : 'B') : 'A', sets, reps, pct: null, kg, rpe: '', note: '', extra: null, drop: 0,
          group: '', block: b.block || '', swaps: [], infos: e.infos || [], parts: e.parts || [], circuit, ...(e.trainer ? { coach: true } : { added: true }) });
        n++;
      });
      return { plan: out, removed: rem, n };
    }
    if (e.op === 'undel') {
      const hit = removed.find(x => inU(x, week) && Number(x.order) === Number(e.order));
      if (!hit) return { error: 'To ćwiczenie nie jest usunięte.' };
      const back = removed.filter(x => String(x.day) === day && lc(x.name) === lc(hit.name) && (x === hit || later.indexOf(Number(x.week)) >= 0 || (Number(x.week) > week && !plan.some(r => inU(r, Number(x.week))))));
      rem = removed.filter(x => back.indexOf(x) < 0);
      back.forEach(x => { if (x.row) out.push(x.row); n++; });
      return { plan: out, removed: rem, n, partial: back.some(x => !x.row) };
    }
    const hit = cur.find(r => Number(r.order) === Number(e.order));
    if (!hit) return { error: 'Nie ma takiego ćwiczenia w jednostce.' };
    const same = w => w === week ? [hit] : plan.filter(r => inU(r, w) && lc(r.name) === lc(hit.name));
    if (e.op === 'del') {
      const gone = [].concat(...weeks.map(same));
      out = plan.filter(r => gone.indexOf(r) < 0);
      rem = rem.concat(gone.map(r => ({ week: r.week, day: r.day, order: r.order, name: r.name, row: r })));
      return { plan: out, removed: rem, n: gone.length };
    }
    if (e.op === 'swap') {
      const to = String(e.to || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      if (!to || lc(to) === lc(hit.name)) return { error: 'Podaj inne ćwiczenie.' };
      const ch = [].concat(...later.map(same));
      out = plan.map(r => ch.indexOf(r) < 0 ? r : Object.assign({}, r, { name: to, infos: e.infos || [], parts: e.parts || [], swaps: [],
        note: ((String(r.note || '').trim() ? String(r.note).trim() + ' · ' : '') + 'zamiana klienta: ' + hit.name + ' → ' + to).slice(0, 300) }));
      return { plan: out, removed: rem, n: ch.length };
    }
    return { error: 'Nieznana zmiana.' };
  };
  /**
   * historia ćwiczenia do okna „Historia”: ostatnie n INNYCH jednostek z tym ćwiczeniem (po nazwie wykonanej, bez wielkości liter),
   * od najnowszej (kolejność jak w lastTop: po czasie zapisu, więc pierwsza pozycja = „Ostatnio”).
   * Każda: { week, day, date, top (najcięższa zaliczona seria, jak lastTop), runs: [{kg, reps: [..]}] – kolejne serie z tym samym
   * ciężarem zebrane razem; nieudana seria ma reps „✕”, równe strony jedną liczbę „10”, różne „L10/P8” }. Bez rozgrzewki.
   * dates: {tydzień|jednostka → faktyczny dzień}; plan: wiersze planu, z nich top.side (seria na stronę) także dla wpisów sprzed Log.strony.
   */
  L.exHistory = (logs, name, week, day, n = 5, dates = {}, plan = []) => {
    const nm = L.exKey(name), by = {}, side = sideRows(plan);
    (logs || []).forEach(l => {
      if (L.exKey(l.cwiczenie) !== nm || l.wykonane !== 'TAK' || /^R/i.test(String(l.seria))) return;
      if (String(l.tydzien) === String(week) && String(l.jednostka) === String(day)) return;
      const k = l.tydzien + '|' + l.jednostka;
      const u = by[k] = by[k] || { week: l.tydzien, day: String(l.jednostka), date: dates[k] || String(l.data || '').slice(0, 10), t: 0, rows: [] };
      u.rows.push(l); u.t = Math.max(u.t, Date.parse(l.zapisano) || 0);
    });
    const kgOf = l => { const v = nf(l.kg); return isNaN(v) ? String(l.kg === undefined || l.kg === null ? '' : l.kg) : v; };
    const ord = s => /^D/i.test(String(s)) ? 1000 + (parseInt(String(s).slice(1)) || 0) : parseInt(s) || 0;
    return Object.values(by).sort((a, b) => b.t - a.t || String(b.date).localeCompare(String(a.date))).slice(0, n).map(u => {
      const rows = u.rows.slice().sort((a, b) => ord(a.seria) - ord(b.seria)), ok = rows.filter(l => !/FAIL/.test(l.typ || ''));
      const t = ok.slice().sort((a, b) => (nf(b.kg) || 0) - (nf(a.kg) || 0) || (nf(b.powt) || 0) - (nf(a.powt) || 0))[0];
      const runs = [];
      rows.forEach(l => { const kg = kgOf(l), last = runs[runs.length - 1], r = /FAIL/.test(l.typ || '') ? '✕' : sideEq(l) || L.setReps(l);
        if (last && last.kg === kg) last.reps.push(r); else runs.push({ kg, reps: [r] }); });
      return { week: u.week, day: u.day, date: u.date, runs,
        top: t ? { kg: kgOf(t), reps: t.powt, ...topReps(t, side), rpe: t.rpe, ocena: String(t.ocena || '').toUpperCase() } : null };
    });
  };
  /**
   * słupki do okna „Historia” dla ćwiczeń bez ciężaru (BW, guma) i na czas / dystans (5.12.2026): z L.exHistory (od najnowszej)
   * robi [{date, day, v, q}] od najstarszej: v = powt. (sekundy, metry) najlepszej zaliczonej serii, q = światło (L.lightOf).
   * Ćwiczenie z ciężarem (top.kg > 0 w którejś jednostce) = null, bo ma linię siły. Mniej niż 2 jednostki z liczbą = null.
   * same: true, gdy wszystkie v równe (okno pokazuje wtedy jedno zdanie zamiast słupków).
   * unit ('s' | 'm' | 'min', 26.12.2026): ćwiczenie na czas / dystans może mieć ciężar (Farmer Carry 60 kg × 20 m), bo nie ma linii siły.
   * Równy czas / dystans i różny ciężar = słupki kg (by: 'kg', reps = ten dystans); różny dystans = słupki dystansu z kg pod datą (pts[].kg).
   */
  L.histBars = (hist, unit) => {
    const h = (hist || []).filter(u => u.top), kgOf = u => typeof u.top.kg === 'number' && u.top.kg > 0 ? u.top.kg : 0;
    if (!unit && h.some(kgOf)) return null;
    let pts = h.map(u => Object.assign({ date: u.date, day: u.day, v: nf(u.top.reps), q: L.lightOf(u.top.rpe) }, u.top.side ? { side: true } : {}, kgOf(u) ? { kg: kgOf(u) } : {})).filter(p => p.v > 0).reverse();
    if (pts.length < 2) return null;
    const eq = f => pts.every(p => f(p) === f(pts[0])), sameV = eq(p => p.v), sameKg = eq(p => p.kg), sameSide = eq(p => !!p.side), reps = pts[0].v;
    if (sameV && !sameKg && pts.every(p => p.kg)) {
      pts = pts.map(p => ({ date: p.date, day: p.day, v: p.kg, q: p.q }));
      return { pts, same: false, max: Math.max(...pts.map(p => p.v)), by: 'kg', reps };
    }
    return Object.assign({ pts, same: sameV && sameKg && sameSide, max: Math.max(...pts.map(p => p.v)) }, sameSide && pts[0].side ? { side: true } : {}, sameKg && pts[0].kg ? { kg: pts[0].kg } : {});
  };
  /* ---------- postęp: siła, objętość, obciążenie (cała historia z Logu) ---------- */
  const mondayOf = d => L.addDays(d, -((new Date(utc(d)).getUTCDay() + 6) % 7));
  /** e1RM = kg × (1 + (powt. + RIR) / 30), RIR = 10 − RPE; jak w podsumowaniu: tylko serie z RPE ≥ 5; powt. + RIR ≤ 1 → sam ciężar */
  // seria bez RPE (puste pole) liczy się jak RPE 10: ostrożnie, najniższe szacowane maks. (ustalenie 17.11); RPE < 5 dalej pomijane
  /**
   * PRO, kalkulator ciężaru z RPE (28.11.2026): po zapisanej serii z liczbą RPE e1RM tej serii → kg na kolejną serię przy RPE z planu
   * (powt. z planu), w dół do 2,5 kg; najwyżej sufit dnia `cap` (L.ceilOf, 29.11.2026; bez niego kg z planu + RPE_CALC_UP = 5%, też w dół do 2,5).
   * Bez RPE (puste) nic: puste = brak danych.
   * Zwraca {kg, up} (up: true = ciężej niż dziś, false = lżej) albo null, gdy różnica < 2,5 kg albo brak danych.
   */
  L.RPE_CALC_UP = 0.05;
  L.rpeCalc = (kg, reps, rpe, target, planReps, planKg, cap, step) => {
    const r = Number(rpe), t = Number(target), n = Number(planReps) || Number(reps);
    if (rpe === '' || rpe === null || !(r >= 6 && r <= 10) || !(t >= 6 && t <= 10) || !(kg > 0 && reps > 0 && n > 0)) return null;
    const e = L.e1rm(kg, reps, r);
    if (!(e > 0)) return null;
    let next = L.floorTo(e / (1 + (n + 10 - t) / 30), step);
    if (L.isNum(cap) && cap > 0) next = Math.min(next, cap);                    // sufit dnia (L.ceilOf, 29.11.2026)
    else if (planKg > 0) next = Math.min(next, L.floorTo(planKg * (1 + L.RPE_CALC_UP), step));
    if (!(next > 0) || Math.abs(next - kg) < (step || 2.5)) return null;
    return { kg: next, up: next > kg };
  };
  L.e1rm = (kg, reps, rpe) => {
    const r = rpe === '' || rpe === null || rpe === undefined || (typeof rpe === 'number' && isNaN(rpe)) ? 10 : Number(rpe);
    if (!(kg > 0 && reps > 0 && r >= 5)) return NaN;
    const n = reps + (10 - r);
    return n <= 1 ? kg : kg * (1 + n / 30);                                    // singiel do upadku = sam ciężar (24.11.2026; e1rm_ w Code.gs)
  };
  /**
   * Serie z Logu z kontekstem planu. plan: wiersze getData (week, day, order, prio, group, pct, kg, block);
   * dates: {tydzień|jednostka → faktyczny dzień}. Bez rozgrzewki, tylko wykonane.
   */
  L.doneSets = (logs, plan, dates = {}) => {
    const P = {}; plan.forEach(r => { P[r.week + '|' + r.day + '|' + r.order] = r; });
    return logs.filter(l => l.wykonane === 'TAK' && !/^R/i.test(String(l.seria))).map(l => {
      const p = P[l.tydzien + '|' + l.jednostka + '|' + l.nr_cw] || {}, kg = nf(l.kg), reps = nf(l.powt), rpe = nf(l.rpe);
      const name = L.exName(l.cwiczenie || p.name || ''), date = dates[l.tydzien + '|' + l.jednostka] || String(l.data || '').slice(0, 10);
      const one = p.pct > 0 && typeof p.kg === 'number' && p.kg > 0 ? p.kg / p.pct : NaN;
      return { name, date, week: +l.tydzien, block: p.block || '', prio: p.prio || '', grp: L.groupOf(p.group, name), kg, reps, rpe, tr: L.tonReps(l, p.reps), timed: !!L.timeUnit(p.reps), ...(L.cxOf(l) ? { rt: L.cxOf(l) } : {}),
        fail: /FAIL/.test(l.typ || ''), drop: /DROP/.test(l.typ || '') || /^D/i.test(String(l.seria)), plan: String(p.name || ''),
        rel: kg > 0 && one > 0 ? kg / one : NaN };
    }).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s.date));
  };
  /** siła w czasie dla ćwiczenia: boje (R/P) = najlepsze zaliczone kg dnia, pozostałe = najlepsze e1RM dnia; pr = rekord do tego dnia */
  const rt = x => x.rt ? { rt: x.rt } : {};                          // układ kompleksu („(1+1)”) idzie razem z powtórzeniami
  L.strengthSeries = (sets, name, kgOnly) => {   // kgOnly: najcięższy zaliczony ciężar dnia (tryb PROSTY, jak w bojach)
    const by = {}, nm = L.exKey(name);
    sets.filter(s => L.exKey(s.name) === nm && !s.fail && !s.timed).forEach(s => {   // na czas / dystans: bez siły
      const v = kgOnly || s.grp === 'R' || s.grp === 'P' ? s.kg : L.e1rm(s.kg, s.reps, s.rpe);
      if (!(v > 0)) return;
      if (!by[s.date] || v > by[s.date].v || (v === by[s.date].v && s.reps > by[s.date].reps)) by[s.date] = { date: s.date, v, block: s.block, kg: s.kg, reps: s.reps, ...rt(s) };
    });
    let best = 0;
    return Object.values(by).sort((a, b) => a.date.localeCompare(b.date)).map(p => { const pr = p.v > best; if (pr) best = p.v; return Object.assign(p, { v: Math.round(p.v * 10) / 10, pr }); });
  };
  /** ćwiczenia główne (prio A) z co najmniej jednym wynikiem: [{name, oly, best, date, n}] od najczęściej robionych */
  L.records = (sets, kgOnly) => {
    const names = [...new Set(sets.filter(s => s.prio === 'A').map(s => s.name))];
    return names.map(name => {
      const ser = L.strengthSeries(sets, name, kgOnly), top = ser.filter(p => p.pr).pop();
      return top ? { name, oly: sets.some(s => s.name === name && (s.grp === 'R' || s.grp === 'P')), best: top.v, date: top.date, n: ser.length, kg: top.kg, reps: top.reps, ...rt(top) } : null;
    }).filter(Boolean).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
  };
  /** tonaż tygodniowy (pon–niedz), ostatnie n tygodni do tygodnia z dziś włącznie, tygodnie bez treningu = 0 */
  L.weeklyTonnage = (sets, today, n = 12) => {
    const t = {}; sets.forEach(s => { if (s.kg > 0 && s.reps > 0 && !s.timed && !s.fail) { const w = mondayOf(s.date); t[w] = (t[w] || 0) + s.kg * (s.tr || s.reps); } });
    const end = mondayOf(today), out = [];
    for (let i = n - 1; i >= 0; i--) { const w = L.addDays(end, -7 * i); out.push({ week: w, ton: Math.round(t[w] || 0) }); }
    return out;
  };
  /** powtórzenia zaliczone w strefach % 1RM dla bojów, ciągów i przysiadów (bez grupy I): ≤60, 61–70, 71–80, 81–90, >90 */
  L.ZONES = [['p5', '≤60%'], ['p10', '61–70%'], ['p15', '71–80%'], ['p20', '81–90%'], ['p25', '>90%']];
  L.zoneReps = sets => {
    const z = { p5: 0, p10: 0, p15: 0, p20: 0, p25: 0 };
    sets.forEach(s => { if (s.grp !== 'I' && !s.fail && s.rel > 0 && s.reps > 0) z[L.plateZone(s.rel)] += s.reps; });
    return z;
  };
  /**
   * kalendarz obciążenia: 12 tygodni × 7 dni do końca bieżącego tygodnia. Obciążenie dnia = RPE sesji × minuty (sRPE),
   * a bez nich tonaż dnia / 100. level 0–4: 0 = brak, 1–4 = ćwiartki względem najcięższego dnia w okresie.
   */
  L.loadCalendar = (sessions, sets, today, weeks = 12) => {
    const load = {}, ton = {};
    sets.forEach(s => { if (s.kg > 0 && s.reps > 0 && !s.timed && !s.fail) ton[s.date] = (ton[s.date] || 0) + s.kg * (s.tr || s.reps); });
    sessions.forEach(s => { const r = nf(s.rpe), m = nf(s.min); if (s.date && r >= 0 && m > 0) load[s.date] = (load[s.date] || 0) + r * m; });
    Object.keys(ton).forEach(d => { if (!(load[d] > 0)) load[d] = ton[d] / 100; });
    const start = L.addDays(mondayOf(today), -7 * (weeks - 1)), days = [];
    for (let i = 0; i < weeks * 7; i++) { const d = L.addDays(start, i); days.push({ date: d, load: Math.round(load[d] || 0), future: d > today }); }
    const max = Math.max(0, ...days.map(d => d.load));
    days.forEach(d => { d.level = d.load > 0 ? Math.max(1, Math.ceil(4 * d.load / max)) : 0; });
    return days;
  };
  /**
   * serie twarde (RPE ≥ 7, FAIL albo drop) na partię mięśniową: bieżący tydzień i średnia z 4 poprzednich.
   * parts: {nazwa ćwiczenia małymi literami → [partie]} z zakładki Ćwiczenia (ćwiczenie liczy się do każdej swojej partii);
   * po zamianie liczy się wykonane ćwiczenie.
   * → [{part, now, all, avg}] od największej liczby serii twardych
   */
  L.hardSetsByPart = (sets, parts, today) => {
    const k = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase(), ws = mondayOf(today), by = {};
    sets.forEach(x => {
      const ps = [].concat((parts || {})[k(x.name)] || (parts || {})[k(x.plan)] || []); if (!ps.length) return;
      const back = Math.round(L.dayDiff(mondayOf(x.date), ws) / 7);              // 0 = ten tydzień, 1…4 = poprzednie
      if (back < 0 || back > 4) return;
      const hard = x.fail || x.drop || x.rpe >= 7;
      ps.forEach(part => { const b = by[part] || (by[part] = { part, now: 0, all: 0, prev: 0 }); if (back === 0) { b.all++; if (hard) b.now++; } else if (hard) b.prev++; });
    });
    return Object.values(by).map(b => ({ part: b.part, now: b.now, all: b.all, avg: Math.round(b.prev / 4 * 10) / 10 }))
      .sort((a, b) => b.now - a.now || b.avg - a.avg || a.part.localeCompare(b.part, 'pl'));
  };
  /**
   * komentarze trenera: Log.komentarz_trenera (ręczny) i Log.komentarz_dysk (z komentarzy do filmu na Dysku, „0:15 treść”)
   * oraz Sesje.komentarz_trenera → [{key, date, title, lines: [{t, txt}], kind: 'L'|'S', id, rep, repAt}] od najnowszych; key zmienia się
   * razem z treścią trenera (nie z odpowiedzią klienta), więc poprawiony komentarz znów jest „nowy”. rep = odpowiedź klienta (odpowiedz_klienta)
   */
  /** chwila filmu z komentarza („0:23”, „0:23,5”, „1:02.4”) → sekundy; zła = -1 */
  L.filmSec = v => { const m = /^(\d{1,3}):(\d{2})(?:[,.](\d))?$/.exec(String(v || '').trim()); return m && +m[2] < 60 ? +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 10 : 0) : -1; };
  /** ta sama uwaga do kilku serii (29.11.2026): tekst bez linii z chwilą filmu (= komWspolna_ w Trener.gs) */
  L.komShared = text => String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(l => !/^\s*\d{1,3}:[0-5]\d(?:[.,]\d)?(?=\s|$)/.test(l)).join('\n').replace(/^\n+|\n+$/g, '').replace(/\n{3,}/g, '\n\n').trim();
  /** serie w skrócie: [1, 2, 3] → „1–3”, [1, 3, 'R1'] → „1, 3, R1” */
  L.setsRange = sets => { const a = (sets || []).map(String), n = a.map(Number);
    return a.length > 2 && n.every((x, i) => Number.isInteger(x) && (!i || x === n[i - 1] + 1)) ? a[0] + '–' + a[a.length - 1] : a.join(', '); };
  /**
   * komentarze z coachNotes scalone dla klienta: ta sama uwaga (bez linii z chwilą) przy kilku seriach jednego ćwiczenia
   * w tej samej jednostce = jedna pozycja „Ćwiczenie · serie 1–3”: linie z chwilą każdej serii (z numerem serii i filmem tej
   * serii), potem wspólny tekst; films = [{set, rk}] filmów do obejrzenia, keys = klucze „nowy” wszystkich scalonych,
   * kind / id = pierwsza seria (tam idzie odpowiedź klienta). Reszta bez zmian, kolejność zachowana.
   */
  L.notesMerge = notes => {
    const G = {}, out = [];
    (notes || []).forEach(n => {
      const sh = n.kind === 'L' ? L.komShared(n.lines.filter(l => !l.t).map(l => l.txt).join('\n')) : '';
      const k = sh && [n.week, n.unit, n.ord[0], n.ex, sh].join('\u0001');
      if (!k) return out.push(n);
      if (!G[k]) { G[k] = []; out.push(G[k]); }
      G[k].push(n);
    });
    return out.map(x => {
      if (!Array.isArray(x)) return x;
      if (x.length === 1) return x[0];
      const sn = v => /^\d+$/.test(v) ? +v : 1e3; x = x.slice().sort((a, b) => sn(a.set) - sn(b.set) || String(a.set).localeCompare(String(b.set)));
      const f = x[0], sets = x.map(n => n.set);
      return Object.assign({}, f, { title: f.ex + ' · serie ' + L.setsRange(sets), merged: true, keys: x.map(n => n.key),
        lines: x.flatMap(n => n.lines.filter(l => l.t).map(l => Object.assign({ set: n.set, rk: n.kind + '|' + n.id, video: n.video }, l))).concat(f.lines.filter(l => !l.t)),
        films: x.filter(n => n.video).map(n => ({ set: n.set, rk: n.kind + '|' + n.id, om: n.om ? n.om.dur : 0 })), video: x.some(n => n.video), om: null, quiet: x.every(n => n.quiet) });
    });
  };

  /* ---------- rysunki trenera na filmie (30.11, docs/zmiany/2026-11-30-rysowanie-film.md) ----------
   * Log.rysunki = JSON {v: 1, items: [{k, c, w, t, d, p: [[x, y, nacisk]…], s}]}: k narzędzie (RYS_K), c kolor 0–3, w grubość,
   * t chwila filmu (s, 0,1), d ile widać (s; 0 = do końca filmu), p punkty w ułamku obrazu filmu (0–1), s napis (tekst).
   * Ta sama walidacja w Trener.gs (rysunkiNorm_). Rysuje web/rys.js (panel i aplikacja klienta). */
  L.RYS_K = ['pen', 'hl', 'line', 'arrow', 'angle', 'vert', 'circle', 'text'];
  L.RYS_MAX = { items: 60, pts: 400, txt: 80, len: 40000, d: 600, t: 36000 };
  L.RYS_D = 1.5;                                                        // domyślnie rysunek widać 1,5 s od swojej chwili
  /** dowolne wejście (tekst JSON, tablica, obiekt) → {items} po walidacji; złe elementy wypadają, nadmiar przycięty */
  L.rysNorm = raw => {
    let o = raw; if (typeof o === 'string') { const t = o.trim(); if (!t) return { items: [] }; try { o = JSON.parse(t); } catch (e) { return { items: [] }; } }
    const list = Array.isArray(o) ? o : o && Array.isArray(o.items) ? o.items : [], M = L.RYS_MAX, r = (v, k) => Math.round(v * k) / k;
    const need = { pen: 2, hl: 2, line: 2, arrow: 2, angle: 3, vert: 2, circle: 2, text: 1 };
    const items = [];
    list.slice(0, M.items).forEach(it => {
      if (!it || L.RYS_K.indexOf(it.k) < 0) return;
      const pts = (Array.isArray(it.p) ? it.p : []).slice(0, M.pts).map(q => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])
        ? [r(Math.min(1.5, Math.max(-0.5, +q[0])), 1e4), r(Math.min(1.5, Math.max(-0.5, +q[1])), 1e4)].concat(isFinite(q[2]) && q[2] !== null && q[2] !== '' ? [r(Math.min(1, Math.max(0, +q[2])), 100)] : []) : null).filter(Boolean);
      if (pts.length < need[it.k]) return;
      const s = it.k === 'text' ? String(it.s === undefined || it.s === null ? '' : it.s).replace(/\s+/g, ' ').trim().slice(0, M.txt) : '';
      if (it.k === 'text' && !s) return;
      const out = { k: it.k, c: Math.min(3, Math.max(0, Math.round(+it.c) || 0)), w: Math.min(30, Math.max(1, r(+it.w || 4, 10))),
        t: Math.min(M.t, Math.max(0, r(+it.t || 0, 10))), d: Math.min(M.d, Math.max(0, r(it.d === undefined || it.d === null || it.d === '' ? L.RYS_D : +it.d || 0, 10))), p: it.k === 'angle' || it.k === 'vert' || it.k === 'line' || it.k === 'arrow' || it.k === 'circle' || it.k === 'text' ? pts.slice(0, need[it.k] === 3 ? 3 : it.k === 'text' ? 1 : 2) : pts };
      if (s) out.s = s;
      items.push(out);
    });
    while (items.length && JSON.stringify({ v: 1, items }).length > M.len) items.pop();
    return { items };
  };
  /** do zapisu w Log.rysunki: tekst JSON albo '' bez rysunków */
  L.rysText = raw => { const n = L.rysNorm(raw); return n.items.length ? JSON.stringify({ v: 1, items: n.items }) : ''; };
  /** rysunki widoczne w chwili t (d = 0: do końca filmu); mała tolerancja, bo klatka po zatrzymaniu bywa o setne wcześniej */
  L.rysAt = (items, t) => (items || []).filter(it => t >= it.t - 0.04 && (!it.d || t < it.t + it.d - 0.001));
  /** chwile rysunków (bez powtórzeń, rosnąco) — znaczniki na pasku, przyciski u klienta i zatrzymanie filmu */
  L.rysTimes = items => [...new Set((items || []).map(it => it.t))].sort((a, b) => a - b);
  /** kąt w wierzchołku b (stopnie, 0–180) z punktów w pikselach */
  L.rysAngle = (a, b, c) => { const v1 = [a[0] - b[0], a[1] - b[1]], v2 = [c[0] - b[0], c[1] - b[1]];
    const n = Math.hypot(...v1) * Math.hypot(...v2); if (!n) return 0;
    return Math.round(Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1]) / n))) * 1800 / Math.PI) / 10; };
  /** odchylenie odcinka a→b od pionu (stopnie, 0–90), np. tułów: a = biodro, b = bark */
  L.rysVert = (a, b) => { const dx = Math.abs(b[0] - a[0]), dy = Math.abs(b[1] - a[1]); return dx || dy ? Math.round(Math.atan2(dx, dy) * 1800 / Math.PI) / 10 : 0; };
  /** „narysuj i przytrzymaj”: krzywa kreska w pikselach → {k: 'line', p} gdy prawie prosta, {k: 'circle', p: [środek, punkt na obwodzie]} gdy zamknięta, inaczej null */
  L.rysSnap = pts => {
    if (!pts || pts.length < 3) return null;
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (len < 20) return null;
    const a = pts[0], b = pts[pts.length - 1], ch = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (ch / len > 0.9) return { k: 'line', p: [a.slice(0, 2), b.slice(0, 2)] };
    if (ch < len * 0.2) {
      const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length;
      const rs = pts.map(q => Math.hypot(q[0] - cx, q[1] - cy)), rm = rs.reduce((s, x) => s + x, 0) / rs.length;
      if (rm > 5 && rs.every(x => Math.abs(x - rm) < rm * 0.45)) return { k: 'circle', p: [[cx, cy], [cx + rm, cy]] };
    }
    return null;
  };
  /** n chwil miniatur na pasku pod filmem (środki równych odcinków) */
  L.rysThumbs = (dur, n) => !(dur > 0) || !(n > 0) ? [] : Array.from({ length: n }, (_, i) => Math.round((i + 0.5) * dur / n * 100) / 100);
  /* ---------- szkielet ruchu z filmu (panel, PR 4a; docs/zmiany/2026-12-03-szkielet-prototyp.md) ----------
   * Punkty MediaPipe Pose (33, x i y w ułamku obrazu, visibility 0–1). Trzymamy tylko 10 potrzebnych: bark, biodro, kolano, kostka, palce stopy,
   * lewa i prawa strona. Kąty liczone w pikselach filmu (W × H), bo ułamki szerokości i wysokości mają różną skalę. Liczby z jednej kamery
   * mają błąd rzędu 10–20° (raport szkielet-badanie): służą do porównania seria vs seria z tego samego kadru, nie do ocen bezwzględnych. */
  L.POSE_IDX = [11, 12, 23, 24, 25, 26, 27, 28, 31, 32];               // kolejność w klatce: bark L, bark P, biodro L, P, kolano L, P, kostka L, P, palce L, P
  L.POSE_J = ['s', 'h', 'k', 'a', 'f'];                                  // bark (shoulder), biodro, kolano, kostka (ankle), stopa (foot)
  L.POSE_NAME = { s: 'bark', h: 'biodro', k: 'kolano', a: 'kostka', f: 'stopa' };
  L.POSE_VIS = 0.5;                                                      // poniżej: punkt niepewny (zasłonięty), kąta w tej klatce nie liczymy
  /** wynik MediaPipe (landmarks jednej osoby) → klatka: 10 punktów [x, y, widoczność, z] w ułamku obrazu */
  L.poseKeep = lm => !lm || lm.length < 33 ? null : L.POSE_IDX.map(i => { const q = lm[i] || {}; return [+(+q.x || 0).toFixed(4), +(+q.y || 0).toFixed(4), +(+(q.visibility === undefined ? 1 : q.visibility) || 0).toFixed(2), +(+q.z || 0).toFixed(3)]; });
  /** strona bliżej kamery: większa widoczność biodra, kolana i kostki; remis = mniejsze z (bliżej) */
  L.poseSide = frames => {
    let l = 0, p = 0, zl = 0, zp = 0, n = 0;
    (frames || []).forEach(f => { if (!f || !f.p) return; n++; [2, 4, 6].forEach(i => { l += f.p[i][2]; p += f.p[i + 1][2]; zl += f.p[i][3]; zp += f.p[i + 1][3]; }); });
    if (!n) return 'L';
    return Math.abs(l - p) > n * 0.15 ? (l > p ? 'L' : 'P') : (zl <= zp ? 'L' : 'P');
  };
  /** punkty jednej strony {s, h, k, a, f}: [x, y, widoczność] w ułamku; poprawka trenera (fix {h: [x, y]}) ma widoczność 1 */
  L.poseJoints = (p, side, fix) => { const o = side === 'P' ? 1 : 0, out = {};
    L.POSE_J.forEach((j, i) => { const f = fix && fix[j]; out[j] = f ? [f[0], f[1], 1] : p ? [p[2 * i + o][0], p[2 * i + o][1], p[2 * i + o][2]] : null; });
    return out; };
  /** kąt kolana (biodro–kolano–kostka, 180° = prosta noga) i tułów od pionu (biodro → bark); null, gdy któryś punkt niepewny */
  L.poseAngles = (j, W, H) => {
    const px = q => q && q[2] >= L.POSE_VIS ? [q[0] * W, q[1] * H] : null, s = px(j.s), h = px(j.h), k = px(j.k), a = px(j.a);
    return { knee: h && k && a ? L.rysAngle(h, k, a) : null, trunk: h && s ? L.rysVert(h, s) : null };
  };
  /** cała seria: frames [{t, p}] → [{t, knee, trunk, fix}] (fix = klatka poprawiona rysikiem); fixes {indeks klatki → {h: [x, y]}} */
  L.poseSeries = (frames, side, W, H, fixes) => (frames || []).map((f, i) => {
    const fx = fixes && fixes[i], a = f && f.p ? L.poseAngles(L.poseJoints(f.p, side, fx), W, H) : { knee: null, trunk: null };
    return { t: f ? f.t : 0, knee: a.knee, trunk: a.trunk, fix: !!fx };
  });
  /** wygładzenie drgań modelu: mediana z 5 sąsiednich klatek (bez pustych); klatka poprawiona rysikiem zostaje, jak jest */
  L.poseSmooth = (series, key) => series.map((r, i) => {
    if (r[key] === null || r.fix) return r[key];
    const w = series.slice(Math.max(0, i - 2), i + 3).map(x => x[key]).filter(v => v !== null).sort((a, b) => a - b);
    return w.length ? w[Math.floor(w.length / 2)] : null;
  });
  /** najniższe pozycje (minima kąta kolana) z histerezą: zejście i powrót o co najmniej `drop` stopni = jedno powtórzenie */
  L.poseLows = (vals, times, drop) => {
    drop = drop || 25; const out = []; let hi = -Infinity, lo = null, down = false;
    vals.forEach((v, i) => { if (v === null) return;
      if (!down) { if (v > hi) hi = v; if (hi - v >= drop) { down = true; lo = { i, v }; } }
      else { if (v < lo.v) lo = { i, v }; if (v - lo.v >= drop) { out.push({ i: lo.i, t: times[lo.i], v: lo.v }); down = false; hi = v; } } });
    return out;
  };
  /** indeks klatki najbliżej chwili t (najwyżej pół odstępu między klatkami + mały zapas), inaczej -1 */
  L.poseAt = (frames, t) => {
    if (!frames || !frames.length) return -1;
    let lo = 0, hi = frames.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (frames[m].t < t) lo = m + 1; else hi = m; }
    const i = lo > 0 && Math.abs(frames[lo - 1].t - t) <= Math.abs(frames[lo].t - t) ? lo - 1 : lo;
    const gap = frames.length > 1 ? (frames[frames.length - 1].t - frames[0].t) / (frames.length - 1) : 0.05;
    return Math.abs(frames[i].t - t) <= gap / 2 + 0.02 ? i : -1;
  };
  /** linia do komentarza: „0:03,2 kolano 78°, tułów 41° od pionu (szkielet)”, z porównaniem do innej serii, gdy jest */
  L.poseLine = (t, knee, trunk, ref) => {
    const n = v => String(Math.round(v)), parts = [];
    if (knee !== null && knee !== undefined) parts.push('kolano ' + n(knee) + '°');
    if (trunk !== null && trunk !== undefined) parts.push('tułów ' + n(trunk) + '° od pionu');
    if (!parts.length) return '';
    const cmp = ref && ref.knee !== null && ref.knee !== undefined ? '; seria ' + ref.set + ' najniżej: kolano ' + n(ref.knee) + '°' : '';
    return L.rysTxt(t) + ' ' + parts.join(', ') + ' (szkielet' + cmp + ')';
  };
  /** chwila filmu w zapisie komentarza: 12,34 → „0:12,3” */
  L.rysTxt = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0') + ',' + Math.floor(Math.round(s * 10) % 10);
  L.coachNotes = (logs, sessions) => {
    const t = v => String(v === undefined || v === null ? '' : v).trim(), out = [];
    const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
    const lines = txt => txt.split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => { const m = /^(\d{1,3}:[0-5]\d(?:[,.]\d)?)\s+(.*)$/.exec(x); return m ? { t: m[1], s: L.filmSec(m[1]), txt: m[2] } : { t: '', s: -1, txt: x }; });
    const add = (kind, r, title, txt, ord) => { if (txt) out.push({ key: kind + '|' + r.id + '|' + hash(txt), date: String(r.data || '').slice(0, 10), title, lines: lines(txt),
      week: t(r.tydzien), unit: t(r.jednostka), ord, kind, id: t(r.id), ex: kind === 'L' ? t(r.cwiczenie) : '', set: kind === 'L' ? t(r.seria) : '', rep: t(r.odpowiedz_klienta), repAt: t(r.odpowiedz_at).slice(0, 10), video: kind === 'L' && /^https:\/\/drive\.google\.com\//.test(t(r.film_link)) }); };
    (logs || []).forEach(l => { const rys = L.rysNorm(l.rysunki).items, om = /^https:\/\/drive\.google\.com\//.test(t(l.film_link)) ? L.omParse(t(l.omowienie)) : null;
      let txt = [t(l.komentarz_trenera), t(l.komentarz_dysk)].filter(Boolean).join('\n');
      // omówienie głosem (9.12): linia „🎙 Omówienie m:ss” nie idzie do tekstu (zamiast niej przycisk), bez niej (trener odznaczył
      // „Też jako komentarz”) komentarz i tak powstaje, ale cichy: bez znacznika NOWE (quiet)
      const quiet = !!om && !txt.trim();
      if (om) txt = txt || L.OM_KOM + ' ' + L.omTime(om.dur);
      // rysunek trenera bez linii tekstu w tej chwili = osobna linia „✎ rysunek” (klient przewija do niej film)
      const have = new Set(lines(txt).filter(x => x.s >= 0).map(x => Math.round(x.s * 10))), extra = L.rysTimes(rys).filter(s => !have.has(Math.round(s * 10))).map(s => L.rysTxt(s) + ' ✎ rysunek trenera');
      add('L', l, t(l.cwiczenie) + ' · seria ' + t(l.seria), [txt].concat(extra).filter(Boolean).join('\n'), [nf(l.nr_cw) || 0, t(l.seria)]);
      const last = out.length && out[out.length - 1].id === t(l.id) ? out[out.length - 1] : null;
      if (last && rys.length) last.rys = rys;
      if (last && om) { last.om = om; last.lines = last.lines.filter(x => !L.omIs(x.txt)); if (quiet) last.quiet = true; } });
    (sessions || []).forEach(s => add('S', s, 'Trening ' + t(s.jednostka), t(s.komentarz_trenera), [-1, '']));
    return out.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'pl'));
  };
  /**
   * komentarze trenera pogrupowane do zakładki Trener: tydzień (najnowszy na górze) → jednostka (wg dnia) → komentarze
   * (najpierw do całego treningu, potem wg kolejności ćwiczeń i serii). dates: {tydzień|jednostka → faktyczny dzień}.
   * → [{week, from, to, units: [{unit, date, notes}]}]
   */
  /**
   * archiwum w zakładce Trener (5.12.2026, docs/zmiany/2026-12-05-archiwum-komentarzy.md): komentarz (też scalony z notesMerge)
   * przeczytany (fresh = false) i z odpowiedzią klienta albo starszy niż CN_ARCH_D dni. Przeczytany bez odpowiedzi czeka na górze.
   */
  L.CN_ARCH_D = 14;
  L.noteArch = (n, fresh, today) => !fresh && (!!String(n.rep || '').trim() || (!!n.date && n.date < L.addDays(today, -L.CN_ARCH_D)));
  L.notesByWeek = (notes, dates = {}) => {
    const W = {}, sn = v => { const n = parseFloat(String(v).replace(/^\D+/, '')); return isNaN(n) ? 0 : n; };
    (notes || []).forEach(n => {
      const w = W[n.week] || (W[n.week] = { week: n.week, units: {} }), d = dates[n.week + '|' + n.unit] || n.date;
      const u = w.units[n.unit] || (w.units[n.unit] = { unit: n.unit, date: d, notes: [] });
      if (d && (!u.date || d < u.date)) u.date = d;
      u.notes.push(n);
    });
    const ord = (a, b) => a.ord[0] - b.ord[0] || /^\d/.test(b.ord[1]) - /^\d/.test(a.ord[1]) || sn(a.ord[1]) - sn(b.ord[1]) || String(a.ord[1]).localeCompare(String(b.ord[1]));
    return Object.values(W).map(w => {
      const units = Object.values(w.units).sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.unit.localeCompare(b.unit, 'pl'));
      units.forEach(u => u.notes.sort(ord));
      const ds = units.map(u => u.date).filter(Boolean).sort();
      return { week: w.week, from: ds[0] || '', to: ds[ds.length - 1] || '', units };
    }).sort((a, b) => (nf(b.week) || 0) - (nf(a.week) || 0) || String(b.from).localeCompare(String(a.from)));
  };
  /**
   * podsumowanie tygodnia kalendarzowego (pon–niedz) do Postęp → Tydzień. d:
   *   units [{week, day, date, done, own}] (date = faktyczny dzień zrobionej albo z planu), plan (wiersze getData),
   *   sets (doneSets), sessions (Sesje), ready (Dyspozycja: data, werdykt), logs (Log: pominięte), notes (coachNotes),
   *   dates {tydzień|jednostka → faktyczny dzień}.
   * Własne treningi liczą się osobno (own) i nie wchodzą do „zrobione z planu”.
   */
  L.weekSummary = (mon, d) => {
    const end = L.addDays(mon, 6), inW = x => !!x && x >= mon && x <= end, D = d.dates || {};
    const ud = (w, j, fb) => D[w + '|' + j] || String(fb || '').slice(0, 10);
    const us = (d.units || []).filter(u => inW(u.date || (u.win && !u.done ? u.win : ''))), plan = us.filter(u => !u.own && !u.led && !(u.skip && !u.done));   // pominięta przez trenera: poza wykonaniem
    const pk = {}; plan.forEach(u => { pk[u.week + '|' + u.day] = 1; });
    const planSets = (d.plan || []).reduce((n, r) => n + (pk[r.week + '|' + r.day] ? Number(r.sets) || 0 : 0), 0);
    const sets = (d.sets || []).filter(x => inW(x.date)), tonOf = xs => Math.round(xs.reduce((t, x) => t + (x.kg > 0 && x.reps > 0 && !x.timed && !x.fail ? x.kg * (x.tr || x.reps) : 0), 0));
    const prev = [1, 2, 3, 4].map(i => { const m = L.addDays(mon, -7 * i), e = L.addDays(m, 6); return tonOf((d.sets || []).filter(x => x.date >= m && x.date <= e)); }).filter(t => t > 0);
    // rekordy: najlepszy wynik w tym tygodniu lepszy od wszystkiego wcześniej (pierwszy wynik w historii to jeszcze nie rekord)
    const names = [...new Set((d.sets || []).filter(x => x.prio === 'A').map(x => x.name))], recs = [];
    names.forEach(name => {
      const ser = L.strengthSeries(d.sets || [], name), before = ser.filter(p => p.date < mon), now = ser.filter(p => inW(p.date) && p.pr);
      if (!before.length || !now.length) return;
      const top = now[now.length - 1], was = Math.max(...before.map(p => p.v));
      recs.push({ name, v: top.v, kg: top.kg, reps: top.reps, ...rt(top), delta: Math.round((top.v - was) * 10) / 10, date: top.date, oly: (d.sets || []).some(x => x.name === name && (x.grp === 'R' || x.grp === 'P')) });
    });
    // sesje: RPE, samopoczucie, czas, ból (najwyższy w tygodniu z miejscem)
    const ses = (d.sessions || []).map(x => ({ x, date: ud(x.tydzien, x.jednostka, x.data) })).filter(o => inW(o.date)).sort((a, b) => a.date.localeCompare(b.date));
    const vals = k => ses.map(o => nf(o.x[k])).filter(v => v >= 0);
    let pain = null;
    ses.forEach(o => {
      String(o.x.bol || '').split(';').forEach(q => { const m = q.split(':'), v = nf((m[1] || '').trim()); if (v >= 0 && (!pain || v > pain.v)) pain = { place: (m[0] || '').trim(), v, date: o.date }; });
      const bm = nf(o.x.bol_max); if (bm >= 0 && (!pain || bm > pain.v)) pain = { place: '', v: bm, date: o.date };
    });
    const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;
    const ready = { ok: 0, warn: 0, bad: 0 };
    (d.ready || []).forEach(r => { if (!inW(String(r.data || '').slice(0, 10)) || !r.werdykt) return; ready[/zmęcz/i.test(r.werdykt) ? 'bad' : /uwaga/i.test(r.werdykt) ? 'warn' : 'ok']++; });
    const skips = (d.logs || []).filter(l => /SKIP/.test(l.typ || '') && inW(ud(l.tydzien, l.jednostka, l.data)))
      .map(l => ({ name: String(l.cwiczenie || ''), why: String(l.uwagi || '').trim(), unit: String(l.jednostka) }));
    const notes = (d.notes || []).filter(n => inW(ud(n.week, n.unit, n.date))).length;
    return {
      mon, end, week: plan.length ? plan[0].week : us.length ? us[0].week : null,
      units: { plan: plan.length, done: plan.filter(u => u.done).length, list: plan.map(u => ({ day: u.day, date: u.date, done: !!u.done })), own: us.filter(u => u.own && u.done).length, led: us.filter(u => u.led && u.done).length, skip: us.filter(u => u.skip && !u.done).map(u => ({ day: u.day, date: u.date, why: u.skip })) },
      sets: { done: sets.length, plan: planSets }, ton: tonOf(sets), tonAvg: prev.length ? Math.round(prev.reduce((a, b) => a + b, 0) / prev.length) : null,
      min: vals('czas_min').reduce((a, b) => a + b, 0), rpe: vals('rpe_sesji'), rpeAvg: avg(vals('rpe_sesji')), feel: avg(vals('samopoczucie').filter(v => v > 0)),
      pain, ready, records: recs.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'pl')),
      skips, fails: sets.filter(x => x.fail && x.grp !== 'R' && x.grp !== 'P').length, notes,
      empty: !sets.length && !ses.length && !skips.length
    };
  };
  /**
   * Miesiąc kalendarzowy do Postęp → Miesiąc (kalendarz treningów). month = 'RRRR-MM'. d:
   *   units [{week, day, title, date, done, own, led}] (date = faktyczny dzień zrobionej albo z planu), sessions (Sesje),
   *   sets (doneSets), dates {tydzień|jednostka → faktyczny dzień}, today.
   * Liczą się wszystkie zrobione jednostki: z planu, własne (W), z trenerem (P) i historia z innej aplikacji (H…, tydzień 0).
   * Czas jednostki = Sesje.czas_min, a bez niego start–koniec; poniżej MONTH_MIN_OK minut = brak czasu (zegar źle zatrzymany).
   * days: dzień → {date, units: [{week, day, title, kind: plan|own|led|imp, done, min}], st: done|plan|miss|''}.
   * Passa = tygodnie (pn–nd) z rzędu z co najmniej jednym treningiem; bieżący tydzień bez treningu jeszcze jej nie przerywa.
   */
  L.MONTH_MIN_OK = 5;
  /** zrobione jednostki z dniem, rodzajem (plan / own / led / imp) i czasem w minutach (Sesje.czas_min, inaczej start–koniec; < MONTH_MIN_OK = null), od najstarszej */
  L.trainKind = u => L.importDay(u.day) ? 'imp' : u.led ? 'led' : u.own ? 'own' : 'plan';
  L.trainings = d => {
    const S = {}; (d.sessions || []).forEach(s => { S[s.tydzien + '|' + s.jednostka] = s; });
    const minOf = u => {
      const s = S[u.week + '|' + u.day]; if (!s) return null;
      let v = nf(s.czas_min);
      if (!(v > 0) && /T/.test(String(s.start || '')) && /T/.test(String(s.koniec || ''))) v = (new Date(s.koniec) - new Date(s.start)) / 6e4;
      return v >= L.MONTH_MIN_OK && v < 600 ? Math.round(v) : null;
    };
    return (d.units || []).filter(u => u.done && u.date).map(u => Object.assign({}, u, { kind: L.trainKind(u), min: minOf(u) }))
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.day).localeCompare(String(b.day)));
  };
  /**
   * Dni kalendarza od–do (Postęp → Miesiąc i „Ostatnie 4 tygodnie” na ekranie „Dziś”): {data: {date, units, st}};
   * st: done (coś zrobione), plan (przed nami), miss (niezrobione), skip (pominięte przez trenera), '' (bez treningu). d jak w monthSummary.
   */
  L.dayGrid = (from, to, d, done = L.trainings(d)) => {
    const D = {}, kind = L.trainKind;
    for (let dt = from; dt <= to; dt = L.addDays(dt, 1)) D[dt] = { date: dt, units: [], st: '' };
    done.forEach(u => { if (D[u.date]) D[u.date].units.push({ week: u.week, day: u.day, title: u.title, kind: u.kind, done: true, min: u.min }); });
    (d.units || []).forEach(u => { if (!u.done && !u.own && D[u.date]) D[u.date].units.push({ week: u.week, day: u.day, title: u.title, kind: kind(u), done: false, min: null, skip: u.skip || '' }); });
    Object.values(D).forEach(x => { x.st = x.units.some(u => u.done) ? 'done' : !x.units.length ? '' : x.units.every(u => u.skip) ? 'skip' : x.date >= d.today ? 'plan' : 'miss'; });
    return D;
  };
  /**
   * Odznaki (Postęp → Miesiąc), liczone z całej historii w telefonie; d jak w monthSummary. Kategorie:
   *   tr (treningi razem), mies (treningi w jednym miesiącu), passa (tygodnie z rzędu), godz (godziny treningu),
   *   rek (rekordy ćwiczeń A, jak w Tygodniu: pierwszy wynik to nie rekord), kg (okrągły ciężar zaliczony w ćwiczeniu A, bez nieudanych).
   * Zwraca [{id, cat, name, sub, got: dzień zdobycia albo '', have, goal}]: zdobyte + najbliższa niezdobyta w każdej kategorii
   * (kg: najwyższy próg na ćwiczenie, bez niezdobytych).
   */
  L.BADGES = { tr: [1, 10, 25, 50, 100, 200, 365, 500], mies: [8, 12, 16, 20], passa: [4, 8, 12, 26, 52], godz: [10, 25, 50, 100, 250], rek: [1, 5, 10, 25, 50], kg: [40, 60, 80, 100, 120, 140, 160, 180, 200, 250] };
  L.badges = d => {
    const B = L.BADGES, out = [], done = L.trainings(d), sets = d.sets || [];
    const ladder = (cat, events, name, sub) => {   // events: dni kolejnych „punktów”, rosnąco
      let next = null;
      B[cat].forEach(n => { if (events.length >= n) out.push({ id: cat + n, cat, name: name(n), sub: sub(n), got: events[n - 1], have: n, goal: n });
        else if (!next) next = { id: cat + n, cat, name: name(n), sub: sub(n), got: '', have: events.length, goal: n }; });
      if (next) out.push(next);
    };
    ladder('tr', done.map(u => u.date), n => n === 1 ? 'Pierwszy trening' : n + ' treningów', () => 'razem');
    // miesiąc: dzień, w którym któryś miesiąc doszedł do n treningów (najwcześniejszy)
    const per = {}, mEv = [];
    done.forEach(u => { const m = u.date.slice(0, 7); per[m] = (per[m] || 0) + 1; mEv.push([per[m], u.date]); });
    let nx = null;
    B.mies.forEach(n => { const e = mEv.find(x => x[0] === n), best = Math.max(0, ...Object.values(per));
      if (e) out.push({ id: 'mies' + n, cat: 'mies', name: n + ' w miesiącu', sub: 'treningów', got: e[1], have: n, goal: n });
      else if (!nx) { const cur = per[(d.today || '').slice(0, 7)] || 0; nx = { id: 'mies' + n, cat: 'mies', name: n + ' w miesiącu', sub: 'treningów', got: '', have: Math.max(cur, 0), goal: n, best }; } });
    if (nx) out.push(nx);
    // passa tygodni: dzień (poniedziałek tygodnia), w którym passa pierwszy raz doszła do n
    const W = {}; done.forEach(u => { const w = L.mondayOf(u.date); W[w] = W[w] || u.date; });
    const wks = Object.keys(W).sort(), pEv = []; let run = 0, prev = null, top = 0;
    wks.forEach(w => { run = prev && L.addDays(prev, 7) === w ? run + 1 : 1; prev = w; if (run > top) { top = run; pEv.push(W[w]); } });
    let now = 0, w = L.mondayOf(d.today || ''); if (d.today) { if (!W[w]) w = L.addDays(w, -7); while (W[w]) { now++; w = L.addDays(w, -7); } }
    ladder('passa', pEv, n => n + ' tyg. z rzędu', () => 'passa');
    const pn = out[out.length - 1]; if (pn.cat === 'passa' && !pn.got) pn.have = now;
    // godziny
    const hEv = []; let acc = 0;
    done.forEach(u => { if (!u.min) return; const before = Math.floor(acc / 60); acc += u.min; for (let h = before + 1; h <= Math.floor(acc / 60); h++) hEv.push(u.date); });
    ladder('godz', hEv, n => n + ' godzin', () => 'treningu');
    // rekordy
    const rEv = [];
    [...new Set(sets.filter(x => x.prio === 'A').map(x => x.name))].forEach(name => L.strengthSeries(sets, name).forEach((p, i) => { if (i && p.pr) rEv.push(p.date); }));
    rEv.sort();
    ladder('rek', rEv, n => n === 1 ? 'Pierwszy rekord' : n + ' rekordów', () => 'siły');
    // okrągłe kg w ćwiczeniu A
    const K = {};
    sets.filter(x => x.prio === 'A' && !x.fail && x.kg > 0 && x.reps > 0).forEach(x => { const k = K[x.name] = K[x.name] || {};
      B.kg.forEach(t => { if (x.kg >= t && (!k[t] || x.date < k[t])) k[t] = x.date; }); });
    Object.keys(K).forEach(name => { const ts = Object.keys(K[name]).map(Number); if (!ts.length) return; const t = Math.max(...ts);
      out.push({ id: 'kg' + t + '|' + name, cat: 'kg', name: t + ' kg', sub: name, got: K[name][t], have: t, goal: t }); });
    return out;
  };
  L.monthSummary = (month, d) => {
    const today = d.today, first = month + '-01', y = +month.slice(0, 4), m = +month.slice(5, 7);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate(), last = month + '-' + String(days).padStart(2, '0');
    const shift = k => { const t = new Date(Date.UTC(y, m - 1 + k, 1)); return t.toISOString().slice(0, 7); };
    const kind = L.trainKind, done = L.trainings(d);
    const inM = (x, mm) => !!x && x.slice(0, 7) === mm;
    const tonOf = xs => Math.round(xs.reduce((t, x) => t + (x.kg > 0 && x.reps > 0 && !x.timed && !x.fail ? x.kg * (x.tr || x.reps) : 0), 0));
    const sum = mm => {
      const us = done.filter(u => inM(u.date, mm)), withMin = us.filter(u => u.min);
      const sets = (d.sets || []).filter(x => inM(x.date, mm));
      return { n: us.length, active: new Set(us.map(u => u.date)).size, min: withMin.reduce((a, u) => a + u.min, 0), minN: withMin.length,
        sets: sets.length, ton: tonOf(sets) };
    };
    const D = L.dayGrid(first, last, d, done);
    // passa tygodni
    const W = {}; done.forEach(u => { W[L.mondayOf(u.date)] = 1; });
    const wk = Object.keys(W).sort();
    let best = 0, run = 0, prev = null;
    wk.forEach(w => { run = prev && L.addDays(prev, 7) === w ? run + 1 : 1; best = Math.max(best, run); prev = w; });
    let now = 0, w = L.mondayOf(today);
    if (!W[w]) w = L.addDays(w, -7);
    while (W[w]) { now++; w = L.addDays(w, -7); }
    // rekordy miesiąca (jak w Tygodniu: wynik lepszy od całej wcześniejszej historii, pierwszy wynik to nie rekord)
    const all = d.sets || [], recs = [];
    [...new Set(all.filter(x => x.prio === 'A').map(x => x.name))].forEach(name => {
      const ser = L.strengthSeries(all, name), before = ser.filter(p => p.date < first), now = ser.filter(p => inM(p.date, month) && p.pr);
      if (!before.length || !now.length) return;
      const top = now[now.length - 1], was = Math.max(...before.map(p => p.v));
      recs.push({ name, v: top.v, kg: top.kg, reps: top.reps, ...rt(top), delta: Math.round((top.v - was) * 10) / 10, date: top.date, oly: all.some(x => x.name === name && (x.grp === 'R' || x.grp === 'P')) });
    });
    const cur = sum(month), pm = shift(-1);
    return { month, first, last, lead: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, days: Object.values(D),
      ...cur, prev: Object.assign({ month: pm }, sum(pm)),
      kinds: ['plan', 'own', 'led', 'imp'].reduce((o, k) => (o[k] = done.filter(u => inM(u.date, month) && u.kind === k).length, o), {}),
      miss: Object.values(D).filter(x => x.st === 'miss').length,
      streak: { now, best }, records: recs.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'pl')),
      months: [5, 4, 3, 2, 1, 0].map(k => { const mm = shift(-k); return { month: mm, n: done.filter(u => inM(u.date, mm)).length }; }),
      firstEver: done.length ? done.map(u => u.date).sort()[0] : '' };
  };
  /**
   * podsumowanie zakończonej jednostki do okna „Trening zrobiony”. d:
   *   week, day, plan (wiersze getData), logs (Log z serwera), sessions (Sesje), dates {tydzień|jednostka → faktyczny dzień},
   *   stats (unitStats bieżącej jednostki), minutes, sets: serie tej jednostki [{name, prio, group, kg, reps, rpe, fail, timed}]
   *   (zaliczone i nieudane, bez rozgrzewki; name = ćwiczenie wykonane, także po zamianie).
   * prev = poprzednia taka sama jednostka: ten sam `day` w najbliższym wcześniejszym tygodniu z zapisanymi seriami
   * (własny trening nie ma poprzedniej). Rekord = wynik lepszy od całej wcześniejszej historii ćwiczenia głównego (A),
   * liczony jak w Postępie; pierwszy wynik w historii to jeszcze nie rekord.
   */
  /**
   * Rekord ćwiczenia głównego (prio A) w bieżącej jednostce: najlepsza zaliczona seria (e1RM, w bojach kg), jeśli bije całą
   * wcześniejszą historię (bez tej jednostki). d jak w unitSummary; sets: [{set, name, prio, group, kg, reps, rpe, fail, timed}].
   * Zwraca {set, v, was, oly} albo null (przy remisie pierwsza z najlepszych serii); bez historii {set, v, was: 0, oly, first: true}
   * = „★ Pierwszy wynik” (to nie rekord: unitSummary go pomija).
   */
  L.unitRecord = (d, name) => {
    const week = Number(d.week), day = String(d.day);
    const now = (d.sets || []).filter(x => x.name === name && x.prio === 'A' && !x.fail && !x.timed).map(x => Object.assign({}, x, { grp: L.groupOf(x.group, x.name) }));
    if (!now.length) return null;
    const hist = L.doneSets((d.logs || []).filter(l => !(Number(l.tydzien) === week && String(l.jednostka) === day)), d.plan || [], d.dates || {});
    const was = Math.max(0, ...L.strengthSeries(hist, name).map(p => p.v));
    const oly = now.some(x => x.grp === 'R' || x.grp === 'P');
    let top = null;
    now.forEach(x => { const v = oly ? x.kg : L.e1rm(x.kg, x.reps, x.rpe); if (v > 0 && (!top || v > top.v)) top = { set: x.set, v, kg: x.kg, reps: x.reps, ...rt(x) }; });
    if (!top) return null;
    const v = Math.round(top.v * 10) / 10;
    if (!(was > 0)) return { set: top.set, v, kg: top.kg, reps: top.reps, ...rt(top), was: 0, oly, first: true };   // pierwszy wynik w tym ćwiczeniu (ustalenie 17.11)
    return v > was ? { set: top.set, v, kg: top.kg, reps: top.reps, ...rt(top), was, oly } : null;
  };
  L.unitSummary = d => {
    const plan = d.plan || [], logs = d.logs || [], st = d.stats || {}, week = Number(d.week), day = String(d.day);
    const mine = l => Number(l.tydzien) === week && String(l.jednostka) === day;
    const ok = l => l.wykonane === 'TAK' && !/^R/i.test(String(l.seria));
    const own = plan.some(r => r.week === d.week && String(r.day) === day && r.own);
    let prev = null;
    const pw = own ? [] : logs.filter(l => ok(l) && String(l.jednostka) === day && Number(l.tydzien) < week).map(l => Number(l.tydzien));
    if (pw.length) {
      const w = Math.max(...pw), P = {}; plan.forEach(r => { if (r.week === w && String(r.day) === day) P[r.order] = r; });
      let ton = 0, date = '';
      logs.forEach(l => {
        if (!ok(l) || Number(l.tydzien) !== w || String(l.jednostka) !== day) return;
        const kg = nf(l.kg), reps = L.tonReps(l, (P[l.nr_cw] || {}).reps);
        if (kg > 0 && reps > 0 && !L.timeUnit((P[l.nr_cw] || {}).reps)) ton += kg * reps;
        if (!date) date = String(l.data || '').slice(0, 10);
      });
      const ses = (d.sessions || []).find(x => Number(x.tydzien) === w && String(x.jednostka) === day), min = ses ? nf(ses.czas_min) : NaN;
      prev = { week: w, date: (d.dates || {})[w + '|' + day] || date, ton: Math.round(ton), min: min > 0 ? Math.round(min) : null };
    }
    const recs = [...new Set((d.sets || []).filter(x => x.prio === 'A').map(x => x.name))].map(name => {
      const r = L.unitRecord(d, name);
      return r && !r.first && { name, v: r.v, kg: r.kg, reps: r.reps, ...rt(r), delta: Math.round((r.v - r.was) * 10) / 10, oly: r.oly };
    }).filter(Boolean);
    const min = nf(d.minutes) > 0 ? Math.round(nf(d.minutes)) : null, ton = Number(st.ton) || 0;
    return { min, done: Number(st.done) || 0, all: Number(st.all) || 0, ton, prev,
      dMin: prev && prev.min && min ? min - prev.min : null,
      dTon: prev && prev.ton > 0 && ton > 0 ? Math.round(100 * (ton / prev.ton - 1)) : null,
      records: recs.sort((a, b) => a.name.localeCompare(b.name, 'pl')) };
  };
  /**
   * Zwierzak klienta: ruchy po treningu z zapisanych serii [{name, prio, group, section, parts, sets}] → 1–2 ruchy, główny pierwszy
   * (drugi, gdy główny ma mniej niż 60% pracy). Ćwiczenie A liczy się 1,5×, rozgrzewka R wcale; korekcyjne K dają gumę dopiero,
   * gdy są ponad połową serii. Boje = przysiad, ciągi = martwy ciąg, reszta wg pierwszej partii z bazy; nic pewnego = przysiad.
   */
  const PET_PARTS = {
    'przysiad': ['czworogłowe', 'łydki', 'przywodziciele'], 'martwy-ciag': ['dwugłowe uda', 'pośladki', 'odwodziciele', 'prostowniki grzbietu'],
    'wyciskanie': ['klatka', 'barki', 'triceps'], 'wioslowanie': ['plecy', 'biceps', 'przedramiona', 'kapturowe'] };
  L.petMoves = list => {
    const w = {}; let kor = 0, all = 0;
    (list || []).forEach(e => {
      const n = Number(e.sets) || 0, pr = String(e.prio || '').toUpperCase(); if (e.section === 'R') return;
      all += n; if (pr === 'K' || e.section === 'K') { kor += n; return; }
      const g = L.groupOf(e.group, e.name), p = String((e.parts || [])[0] || '');
      const m = /^(R|P)$/.test(g) ? 'przysiad' : /^(CR|CP)$/.test(g) ? 'martwy-ciag' : Object.keys(PET_PARTS).find(k => PET_PARTS[k].includes(p));
      if (m) w[m] = (w[m] || 0) + (pr === 'A' ? 1.5 : 1) * n;
    });
    if (kor > all / 2) return ['guma'];
    const top = Object.keys(w).filter(k => w[k] > 0).sort((a, b) => w[b] - w[a]), sum = top.reduce((t, k) => t + w[k], 0);
    return !top.length ? ['przysiad'] : top.slice(0, w[top[0]] / sum >= .6 ? 1 : 2);
  };
  /**
   * Punkty zwierzaka: tylko za regularność i postęp w planie, nigdy za kilogramy, serie ani RPE (żeby nikt nie dokładał dla punktów).
   * Trening 100 (plan, własny, z trenerem; bez wczytanych z innej aplikacji), cały tydzień planu 50, dzień z rekordem ćwiczenia A 50
   * (raz na dzień; rekord ponad sufit z planu się nie liczy). d jak w monthSummary + logs, plan, ceil {kg, frac}.
   * → {pts, tr, weeks, rec}
   */
  L.PET = { tr: 100, week: 50, rec: 50, forms: [[1, 'Maluch'], [5, 'Brzdąc'], [10, 'Uczeń'], [15, 'Adept'], [20, 'Zawodnik'], [25, 'Sportowiec'],
    [30, 'Siłacz'], [35, 'Kapitan'], [40, 'Finalista'], [45, 'Medalista'], [50, 'Mistrz']] };   // formy z gotowym ruchem; 55–100 dojdą
  /** poniedziałki tygodni, w których zrobiony jest cały plan; plan bez dat: dopiero, gdy nie ma niezrobionych z tego samego tygodnia planu */
  L.fullWeeks = units => {
    const W = {}, free = {};
    (units || []).forEach(u => {
      if (u.own || u.led || L.importDay(u.day) || (u.skip && !u.done)) return;
      const day = u.date || u.win; if (!day) { if (!u.done) free[u.week] = 1; return; }
      const m = L.mondayOf(day), w = W[m] || (W[m] = { left: 0, weeks: {} }); w.weeks[u.week] = 1; if (!u.done) w.left++;
    });
    return Object.keys(W).filter(m => !W[m].left && !Object.keys(W[m].weeks).some(k => free[k])).sort();
  };
  L.petPoints = d => {
    const tr = L.trainings(d).filter(u => u.kind !== 'imp'), days = {}, P = {}, c = d.ceil || {}; tr.forEach(u => { days[u.date] = 1; });
    (d.plan || []).forEach(r => { P[r.week + '|' + r.day + '|' + r.order] = r; });
    const over = l => { const r = P[l.tydzien + '|' + l.jednostka + '|' + l.nr_cw], t = r && !l.zamiana && typeof r.kg === 'number' ? L.ceilOf(r.kg, { pct: r.pct, row: r.ceil, kg: c.kg, frac: c.frac }) : null;
      return !!t && nf(l.kg) > t.cap; };
    const sets = L.doneSets((d.logs || []).filter(l => !over(l)), d.plan || [], d.dates).filter(x => x.prio === 'A'), rec = {};
    [...new Set(sets.map(x => x.name))].forEach(n => L.strengthSeries(sets, n).forEach((p, i) => { if (i && p.pr && days[p.date]) rec[p.date] = 1; }));   // pierwszy wynik to nie rekord
    const o = { tr: tr.length, weeks: L.fullWeeks(d.units).length, rec: Object.keys(rec).length };
    return Object.assign(o, { pts: o.tr * L.PET.tr + o.weeks * L.PET.week + o.rec * L.PET.rec });
  };
  /** poziom z punktów: następny kosztuje 100, 110, 120 … pkt, najwyższy 100 → {level, have, need} (need 0 = najwyższy) */
  L.petLevel = pts => {
    let level = 1, have = Math.max(0, Number(pts) || 0);
    while (level < 100 && have >= 90 + 10 * level) { have -= 90 + 10 * level; level++; }
    return { level, have, need: level < 100 ? 90 + 10 * level : 0 };
  };
  /** forma na poziomie: najwyższy osiągnięty próg z PET.forms → {at, name, next: następny próg albo 0} */
  L.petForm = level => { const F = L.PET.forms, i = F.reduce((k, f, j) => f[0] <= level ? j : k, 0); return { at: F[i][0], name: F[i][1], next: F[i + 1] ? F[i + 1][0] : 0 }; };
  /** porównanie z poprzednim takim samym treningiem słowami: czas (ponad 30 min różnicy = inny trening, bez porównania) i tonaż (do 5% = podobnie) */
  L.cmpMin = d => d === null || d === undefined || Math.abs(d) > 30 ? '' : d === 0 ? 'tyle samo' : Math.abs(d) + ' min ' + (d < 0 ? 'krócej' : 'dłużej');
  L.cmpTon = d => d === null || d === undefined ? '' : Math.abs(d) <= 5 ? 'podobnie' : Math.abs(d) + '% ' + (d < 0 ? 'mniej' : 'więcej');
  /** pomiary dyspozycji w czasie: [{date, v}] dla klucza (cmj_sr, vbt_test) */
  /**
   * Raport po bloku (Postęp → Blok), liczony w telefonie jak zakładka Bloki w arkuszu (computeBlocks_). d:
   *   plan (wiersze getData z block, own, added), logs, sessions, ready (Dyspozycja), dates {tydzień|jednostka → faktyczny dzień},
   *   notes {blok → tekst trenera „dla_klienta”}, today.
   * Na blok: od–do (daty wszystkich jednostek bloku), tygodnie, jednostki z planu zrobione / wszystkie, serie z planu zrobione /
   * zaplanowane (pominięte B poza planem), wykonanie %, tonaż (z własnymi, bez rozgrzewki i ćwiczeń na czas), czas, siła ćwiczeń
   * głównych (A: e1RM pierwszego i ostatniego tygodnia z wynikiem; boje: najcięższe zaliczone), RPE sesji, samopoczucie, ból, dyspozycja.
   * state: done (po ostatnim dniu albo wszystko zrobione) / now / next (przed pierwszym dniem). Kolejność od najstarszego.
   */
  L.blockReport = d => {
    const P = {}, B = {}, today = d.today || '', D = d.dates || {}, SK = {};
    (d.logs || []).forEach(l => { if (/SKIP/.test(l.typ || '') || String(l.seria) === '0') SK[l.tydzien + '|' + l.jednostka + '|' + l.nr_cw] = 1; });
    const sesK = {}; (d.sessions || []).forEach(x => { sesK[x.tydzien + '|' + x.jednostka] = x; });
    (d.plan || []).forEach(r => {
      const name = String(r.block || '').trim(); if (!name) return;
      const u = r.week + '|' + r.day, b = B[name] || (B[name] = { block: name, units: {}, dates: [], weeks: {}, sets: { plan: 0, done: 0 }, ton: 0, e1: {}, oly: {}, min: 0, sess: [] });
      P[u + '|' + r.order] = r; P['u|' + u] = b;
      if (!(u in b.units) && !r.own && !r.uskip) { const dt = D[u] || String(r.date || '').slice(0, 10); if (dt) b.dates.push(dt); }
      if (r.own || r.added || (r.uskip && !sesK[u])) return;                    // pominięta przez trenera: poza wykonaniem bloku
      if (!(u in b.units)) { b.units[u] = !!sesK[u]; b.weeks[r.week] = 1; }
      if (!(String(r.prio).toUpperCase() === 'B' && SK[u + '|' + r.order])) b.sets.plan += Number(r.sets) || 0;
    });
    (d.logs || []).forEach(l => {
      if (l.wykonane !== 'TAK') return;
      const u = l.tydzien + '|' + l.jednostka, b = P['u|' + u], s = String(l.seria); if (!b || /^R/i.test(s)) return;
      const r = P[u + '|' + l.nr_cw] || {}, kg = nf(l.kg), reps = L.timeUnit(r.reps) ? 0 : nf(l.powt), rpe = nf(l.rpe), fail = /FAIL/.test(l.typ || '');
      if (!r.own && !r.added && !(String(r.prio).toUpperCase() === 'B' && SK[u + '|' + l.nr_cw]) && /^\d+$/.test(s) && +s >= 1 && +s <= (Number(r.sets) || 0)) b.sets.done++;
      if (kg > 0 && reps > 0) b.ton += kg * L.tonReps(l, r.reps);
      if (fail || String(r.prio).toUpperCase() !== 'A' || !(kg > 0)) return;
      const name = L.exName(l.cwiczenie || r.name || ''), g = L.groupOf(r.group, name);
      if (g === 'R' || g === 'P') { b.oly[name] = Math.max(b.oly[name] || 0, kg); return; }
      const e = L.e1rm(kg, reps, rpe); if (!(e > 0)) return;
      const m = b.e1[name] || (b.e1[name] = {}); m[l.tydzien] = Math.max(m[l.tydzien] || 0, e);
    });
    (d.sessions || []).forEach(x => { const u = x.tydzien + '|' + x.jednostka, b = P['u|' + u]; if (b) b.sess.push({ x, date: D[u] || String(x.data || '').slice(0, 10) }); });
    const avg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null, r1 = v => Math.round(v * 10) / 10;
    return Object.values(B).map(b => {
      const ds = b.dates.slice().sort(), from = ds[0] || '', to = ds[ds.length - 1] || '', u = Object.values(b.units);
      const ses = b.sess.sort((a, c) => a.date.localeCompare(c.date)), vals = k => ses.map(o => nf(o.x[k])).filter(v => v >= 0);
      let pain = null, painN = 0;
      ses.forEach(o => {
        let m0 = 0;
        String(o.x.bol || '').split(';').forEach(q => { const m = q.split(':'), v = nf((m[1] || '').trim()); if (v >= 0) { m0 = Math.max(m0, v); if (!pain || v > pain.v) pain = { place: (m[0] || '').trim(), v }; } });
        const bm = nf(o.x.bol_max); if (bm >= 0) { m0 = Math.max(m0, bm); if (!pain || bm > pain.v) pain = { place: '', v: bm }; }
        if (m0 > 0) painN++;
      });
      const ready = { ok: 0, warn: 0, bad: 0 };
      (d.ready || []).forEach(r => { const t = String(r.data || '').slice(0, 10); if (!from || t < from || t > to || !r.werdykt) return; ready[/zmęcz/i.test(r.werdykt) ? 'bad' : /uwaga/i.test(r.werdykt) ? 'warn' : 'ok']++; });
      const lifts = Object.keys(b.e1).map(name => { const w = Object.keys(b.e1[name]).map(Number).sort((a, c) => a - c);
          return w.length < 2 ? null : { name, oly: false, from: r1(b.e1[name][w[0]]), to: r1(b.e1[name][w[w.length - 1]]), pct: r1(100 * (b.e1[name][w[w.length - 1]] / b.e1[name][w[0]] - 1)) }; }).filter(Boolean)
        .concat(Object.keys(b.oly).map(name => ({ name, oly: true, best: b.oly[name] })))
        .sort((a, c) => a.oly - c.oly || a.name.localeCompare(c.name, 'pl'));
      const wk = Object.keys(b.weeks).map(Number).filter(w => w > 0), done = u.filter(Boolean).length, mins = vals('czas_min');
      return {
        block: b.block, from, to, weeks: wk.length ? [Math.min(...wk), Math.max(...wk)] : null, nWeeks: wk.length,
        state: from && today < from ? 'next' : (to && today > to) || (u.length && done === u.length) ? 'done' : 'now',
        units: { plan: u.length, done }, sets: b.sets, pct: b.sets.plan ? Math.round(100 * b.sets.done / b.sets.plan) : null,
        ton: Math.round(b.ton), min: mins.reduce((x, y) => x + y, 0), minN: mins.length, lifts,
        rpe: vals('rpe_sesji'), rpeAvg: avg(vals('rpe_sesji')), feel: avg(vals('samopoczucie').filter(v => v > 0)),
        pain, painN, ready, note: String((d.notes || {})[b.block] || '').trim(), empty: !done && !b.ton
      };
    }).sort((a, c) => (a.from || '9').localeCompare(c.from || '9') || a.block.localeCompare(c.block));
  };
  L.readySeries = (rows, key) => (rows || []).map(r => ({ date: String(r.data || '').slice(0, 10), v: nf(r[key]) }))
    .filter(p => p.v > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.date)).sort((a, b) => a.date.localeCompare(b.date));

  /* ---------- 17.10: EMOM, CMJ (rozrzut, klatkaż), pasek tygodnia, skracanie treningu ---------- */
  /** EMOM: kolumna planu „tryb” = EMOM albo nazwa zaczynająca się od „EMOM” */
  L.isEmom = ex => String(ex && ex.mode || '').trim().toUpperCase() === 'EMOM' || /^\s*EMOM\b/i.test(String(ex && ex.name || ''));
  /** nazwa bez „EMOM” z przodu (EMOM to tryb ćwiczenia, nie osobne ćwiczenie); = emomName_ w Code.gs */
  L.emomName = n => { const t = String(n || '').trim(); return t.replace(/^EMOM\b[\s:·–-]*/i, '').trim() || t; };
  /** wpisy Logu tylko z EMOM (emom = true) albo tylko ze zwykłych serii: „Ostatnio” i historia nie mieszają obu (Log nie ma trybu, więc z wierszy planu) */
  L.emomLogs = (logs, plan, emom) => {
    const K = {}; let any = false; (plan || []).forEach(r => { if (L.isEmom(r)) { K[r.week + '|' + r.day + '|' + r.order] = any = true; } });
    if (!any && !emom) return logs || [];
    return (logs || []).filter(l => !!K[l.tydzien + '|' + l.jednostka + '|' + l.nr_cw] === !!emom);
  };
  L.SETS_MAX = 40;   // najwięcej serii jednego ćwiczenia (jak SETS_MAX w Code.gs)
  /** EMOM: pasek rund z wierszy serii roboczych [{st, rate, rpe}] → klasy odcinków: g / y / r (ocena albo światło z RPE), x (nieudana), d (zrobiona bez oceny), now (następna), '' (czeka) */
  L.emomSegs = rows => {
    const C = { L: 'g', S: 'y', W: 'r', X: 'x' };
    let now = false;
    return rows.map(r => {
      if (!r.st) { if (now) return ''; now = true; return 'now'; }
      if (r.st === 'x') return 'x';
      return C[String(r.rate || '').toUpperCase()] || C[L.lightOf(r.rpe)] || 'd';
    });
  };
  /** EMOM: zakres ciężarów zrobionych rund („105–110 kg”, „105 kg”, '' bez liczb) */
  L.emomKg = kgs => {
    const n = kgs.map(Number).filter(v => v > 0);
    if (!n.length) return '';
    const lo = Math.min(...n), hi = Math.max(...n);
    return (lo === hi ? L.fmtKg(lo) : L.fmtKg(lo) + '–' + L.fmtKg(hi)) + ' kg';
  };

  /* zegar EMOM (22.12.2026): odliczanie przed startem, minuty, pauza, cooldown; wszystko z różnicy zegara, więc przeżywa tło i przeładowanie */
  L.EMOM_PREP = [0, 5, 10, 30];                                         // s przed pierwszą minutą
  L.EMOM_COOL = [0, 1, 3, 5];                                           // min spokojnego ruchu po ostatniej rundzie
  /** nowy zegar: runda r (od 1) rusza za prep sekund; start = umowny początek minuty 1 (przy r > 1 w przeszłości), go = chwila ruszenia */
  L.emomStart = (now, r, prep) => { const go = now + (prep || 0) * 1000; return { start: go - ((r || 1) - 1) * 60000, go, from: r || 1 }; };
  /** stan zegara w chwili now: e = {start, go?, pause?: ms biegu w chwili pauzy, cool?: {end, total} (ms)} → {phase: 'prep' | 'run' | 'pause' | 'cool' | 'done', m: minuta, left: s, part: 0–1} */
  L.emomAt = (e, now) => {
    if (e.cool) { const left = (e.cool.end - now) / 1000; return { phase: left > 0 ? 'cool' : 'done', m: 0, left: Math.max(0, Math.ceil(left)), part: Math.min(1, Math.max(0, 1 - left * 1000 / e.cool.total)) }; }
    const run = e.pause === undefined || e.pause === null;
    if (run && e.go && now < e.go) return { phase: 'prep', m: e.from || 1, left: Math.ceil((e.go - now) / 1000), part: 0 };
    const t = Math.max(0, run ? now - e.start : e.pause), s = Math.floor(t / 1000) % 60;
    return { phase: run ? 'run' : 'pause', m: Math.floor(t / 60000) + 1, left: 60 - s, part: s / 60 };
  };

  /** wzór CMJ: h = g·t²/8 (Balsalobre-Fernández i in. 2015); t w s → cm */
  L.CMJ_G = 9.81;
  L.CMJ_FPS = [30, 60, 120, 200, 240];
  /**
   * Rozrzut skoków: mediana z wpisanych, odstające > 8% od mediany (Claudino i in. 2017: miarą główną zostaje średnia).
   * jumps: [cm|''] × 3, excl: [bool] × 3 → {median, out: [indeksy odstających], avg (bez wykluczonych), n}
   */
  L.CMJ_OUT = 0.08;
  L.cmjSpread = (jumps, excl = []) => {
    const v = (jumps || []).map((x, i) => [nf(x), i]).filter(q => isFinite(q[0]) && q[0] > 0);
    const s = v.map(q => q[0]).sort((a, b) => a - b), m = s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : NaN;
    const out = v.length >= 3 ? v.filter(q => Math.abs(q[0] - m) / m > L.CMJ_OUT).map(q => q[1]) : [];
    const used = v.filter(q => !excl[q[1]]).map(q => q[0]);
    return { median: m, out, avg: L.mean(used), n: used.length };
  };
  /**
   * Klatkaż z pudełka moov pliku MP4/MOV (Uint8Array): ścieżka wideo → fps = timescale ÷ najczęstszy czas próbki (stts);
   * Android zapisuje faktyczny klatkaż slow-motion w meta „com.android.capture.fps”. → {fps, capture} (NaN = brak)
   */
  L.mp4Fps = u8 => {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), str = (o, n) => String.fromCharCode(...u8.subarray(o, o + n));
    let fps = NaN, capture = NaN;
    const boxes = (from, to) => { const out = []; let o = from;
      while (o + 8 <= to) { let sz = dv.getUint32(o), h = 8; const t = str(o + 4, 4);
        if (sz === 1) { sz = Number(dv.getBigUint64(o + 8)); h = 16; } else if (sz === 0) sz = to - o;
        if (sz < h || o + sz > to) break; out.push({ t, o, s: o + h, e: o + sz }); o += sz; }
      return out; };
    const find = (list, t) => list.find(b => b.t === t);
    const top = boxes(0, u8.length), moov = find(top, 'moov') || { s: 0, e: u8.length };
    const kids = boxes(moov.s, moov.e);
    kids.filter(b => b.t === 'trak').forEach(tr => {
      const mdia = find(boxes(tr.s, tr.e), 'mdia'); if (!mdia || isFinite(fps)) return;
      const mb = boxes(mdia.s, mdia.e), hdlr = find(mb, 'hdlr'), mdhd = find(mb, 'mdhd'), minf = find(mb, 'minf');
      if (!hdlr || str(hdlr.s + 8, 4) !== 'vide' || !mdhd || !minf) return;
      const v1 = u8[mdhd.s] === 1, scale = dv.getUint32(mdhd.s + (v1 ? 20 : 12));
      const stbl = find(boxes(minf.s, minf.e), 'stbl'), stts = stbl && find(boxes(stbl.s, stbl.e), 'stts');
      if (!stts || !scale) return;
      let best = [0, 0]; const n = dv.getUint32(stts.s + 4);
      for (let i = 0; i < n && stts.s + 16 + 8 * i <= stts.e; i++) { const c = dv.getUint32(stts.s + 8 + 8 * i), d = dv.getUint32(stts.s + 12 + 8 * i); if (c > best[0] && d > 0) best = [c, d]; }
      if (best[1]) fps = Math.round(100 * scale / best[1]) / 100;
    });
    // meta (QuickTime: keys + ilst), w moov albo w udta
    const metas = []; kids.forEach(b => { if (b.t === 'meta') metas.push(b); if (b.t === 'udta') boxes(b.s, b.e).forEach(x => { if (x.t === 'meta') metas.push(x); }); });
    metas.forEach(m => {
      let mk = boxes(m.s, m.e); if (!find(mk, 'keys') && !find(mk, 'ilst')) mk = boxes(m.s + 4, m.e);       // ISO: FullBox z wersją
      const keys = find(mk, 'keys'), ilst = find(mk, 'ilst'); if (!keys || !ilst) return;
      const names = []; let o = keys.s + 8;
      for (let i = 0, n = dv.getUint32(keys.s + 4); i < n && o + 8 <= keys.e; i++) { const sz = dv.getUint32(o); names.push(str(o + 8, sz - 8)); o += sz; }
      boxes(ilst.s, ilst.e).forEach(it => {
        const ix = dv.getUint32(it.o + 4), name = names[ix - 1]; if (name !== 'com.android.capture.fps') return;
        const data = find(boxes(it.s, it.e), 'data'); if (!data) return;
        const type = dv.getUint32(data.s) & 0xffffff, v = data.s + 8;
        const x = type === 23 ? dv.getFloat32(v) : type === 24 ? dv.getFloat64(v) : type === 67 || type === 21 ? dv.getInt32(v) : NaN;
        if (x > 0) capture = Math.round(x * 100) / 100;
      });
    });
    return { fps, capture };
  };
  /** plik wygląda na slow-motion (DJI Mimo, Android), a deklaruje ≤ 30 kl./s → czas lotu byłby zawyżony kilkukrotnie */
  L.slowNameLowFps = (name, fileFps) => fileFps > 0 && fileFps <= 30.5 && /slow|slo-?mo/i.test(String(name || ''));
  /** czas lotu: znaczniki w sekundach pliku × (kl./s pliku ÷ kl./s nagrania); bez kl./s pliku = czas pliku */
  L.cmjFlight = (tTake, tLand, fileFps, realFps) => tLand > tTake ? (tLand - tTake) * (fileFps > 0 && realFps > 0 ? fileFps / realFps : 1) : NaN;

  /* pasek tygodnia (Pn–Nd): jednostka w dniu faktycznym (zrobiona) albo z planu / przesunięta */
  L.mondayOf = d => L.addDays(d, -((new Date(utc(d)).getUTCDay() + 6) % 7));
  /**
   * list: [{week, day, date, done}] (date = faktyczny dzień zrobionej albo data z planu) → 7 dni od poniedziałku
   * [{date, items: [{week, day, title, st, skip}]}], st: done ✓ / skip ⊘ (pominięta przez trenera, skip = powód) / late ! (po terminie, bez sesji) / today ● / plan
   */
  L.weekDays = (list, monday, today) => Array.from({ length: 7 }, (_, i) => {
    const date = L.addDays(monday, i);
    return { date, items: (list || []).filter(u => u.date === date)
      .map(u => ({ week: u.week, day: u.day, title: u.title, st: u.done ? 'done' : u.skip ? 'skip' : date < today ? 'late' : date === today ? 'today' : 'plan', skip: u.done ? '' : u.skip || '' })) };
  });
  /**
   * taśma dni paska tygodnia: pełne tygodnie od poniedziałku do niedzieli, które obejmują daty jednostek (nie dalej niż STRIP_BACK dni wstecz),
   * dziś ± 2 tygodnie i oglądany tydzień (mon); zwraca poniedziałki kolejnych tygodni
   */
  L.STRIP_BACK = 182;
  L.stripWeeks = (dates, today, mon) => {
    const ds = (dates || []).filter(Boolean).filter(d => d >= L.addDays(today, -L.STRIP_BACK)).sort();
    let lo = [ds[0] || today, L.addDays(today, -14), mon || today].sort()[0], hi = [ds[ds.length - 1] || today, L.addDays(today, 14), mon || today].sort().pop();
    const out = []; for (let m = L.mondayOf(lo); m <= L.mondayOf(hi); m = L.addDays(m, 7)) out.push(m);
    return out;
  };
  /**
   * domyślna jednostka: dzisiejsza niezrobiona, potem pierwsza niezrobiona z okna tygodnia z dzisiejszym dniem, potem najbliższa następna
   * niezrobiona, potem ostatnia (pominięte przez trenera tylko na końcu). Okno tygodnia: u.win = poniedziałek okna, u.date = '' do zrobienia.
   */
  L.pickUnit = (list, today) => {
    const dk = u => u.date || u.win || '';
    const s = (list || []).slice().sort((a, b) => dk(a).localeCompare(dk(b)) || L.dayCmp(a, b)), a = s.filter(u => !u.skip);
    const wq = L.winQueue(a, today), fq = L.freeQueue(a);
    return a.find(u => u.date === today && !u.done) || wq[0] || fq[0] || a.find(u => dk(u) >= today && !u.done) || a.find(u => dk(u) >= today) || a[a.length - 1] || s[s.length - 1] || null;
  };
  /**
   * Kolejka „w dowolnym terminie” (3.12.2026): niezrobione jednostki planu bez daty i bez okna tygodnia (bez własnych, prowadzonych
   * i pominiętych) po kolei: tydzień, potem kod jednostki. Klient widzi tylko pierwszą (rotacja A/B: po zrobieniu A przychodzi B);
   * bez daty nie ma stanu „zaległa” ani „dziś”. list jak w pickUnit (date = '' u niezrobionej bez daty).
   */
  L.freeQueue = list => (list || []).filter(u => !u.date && !u.win && !u.done && !u.skip && !u.own && !u.led).sort(L.dayCmp);

  /* ---------- okno tygodnia (29.11.2026, Plan.okno): treningi w dowolne dni tygodnia, klient bierze następny z kolejki ---------- */
  L.WIN_GAP_H = 48;          // krótka przerwa: < 48 h przy tych samych partiach (ACSM 2009, ta sama grupa mięśni)
  L.WIN_BACK_D = 14;         // powrót po dłuższej przerwie: od 14 dni bez treningu dopisek „zacznij lżej”
  /** kolejność jednostek w tygodniu: tydzień, potem kod dnia z liczbami po kolei (S2 przed S10) */
  L.dayCmp = (a, b) => (a.week - b.week) || String(a.day).localeCompare(String(b.day), 'pl', { numeric: true });
  /** {from: poniedziałek, to: niedziela} tygodnia z dniem d */
  L.winRange = d => { const from = L.mondayOf(d); return { from, to: L.addDays(from, 6) }; };
  /** niezrobione, niepominięte jednostki okna z dniem today, w kolejności planu */
  L.winQueue = (list, today) => { const mon = L.mondayOf(today);
    return (list || []).filter(u => u.win === mon && !u.done && !u.skip).sort(L.dayCmp); };
  /**
   * Stan okna tygodnia dla karty „Ten tydzień”. list: [{week, day, title, date, done, skip, win}], today, o = {last (ms ostatniego treningu),
   * lastDay (jego dzień RRRR-MM-DD), now (ms), partsLast [partie ćwiczeń A ostatniego treningu], partsNext [partie ćwiczeń A następnego]}.
   * → null bez okna; {from, to, n, done, left, days, queue, next, items: [{week, day, title, date, done, next}], note: {k, ...} | null}
   * note.k: back (≥ 14 dni przerwy), short (< 48 h i te same partie), few (zostało ≥ tyle co dni, co najmniej 2), gap (dni bez treningu > 7/n + 1).
   */
  L.winInfo = (list, today, o) => {
    o = o || {};
    const mon = L.mondayOf(today), all = (list || []).filter(u => u.win === mon && !u.skip).sort(L.dayCmp);
    if (!all.length) return null;
    const r = L.winRange(today), queue = all.filter(u => !u.done), n = all.length, done = n - queue.length, left = queue.length;
    const days = Math.round((utc(r.to) - utc(today)) / 864e5) + 1, next = queue[0] || null;
    const items = all.map(u => ({ week: u.week, day: u.day, title: u.title, date: u.done ? u.date : '', done: !!u.done, next: !!next && u === next }));
    let note = null;
    if (left && o.last > 0 && o.now >= o.last) {
      const h = (o.now - o.last) / 36e5, d = o.lastDay ? Math.round((utc(today) - utc(o.lastDay)) / 864e5) : 0;
      const lim = Math.ceil(7 / n) + 1, same = (o.partsLast || []).some(p => (o.partsNext || []).indexOf(p) >= 0);
      if (d >= L.WIN_BACK_D) note = { k: 'back', d };
      else if (h < L.WIN_GAP_H && same) note = { k: 'short', h: Math.round(h) };
      else if (left > 1 && left >= days) note = { k: 'few', left, days };
      else if (d > lim) note = { k: 'gap', d };
    } else if (left > 1 && left >= days) note = { k: 'few', left, days };
    return { from: r.from, to: r.to, n, done, left, days, queue, next, items, note };
  };
  /* ---------- frekwencja i tydzień bloku (3.12.2026, karta klienta w panelu) ----------
   * Jednostka planu = wiersze Planu trenera (bez własnych W / historii H, prowadzonych P i samych dopisanych przez klienta).
   * Zrobiona = doneUnits (ta sama reguła co unitsDone_). Dzień zrobionej = Sesje.start, bez niego pierwsza zaliczona seria, potem data z planu
   * (tak jak Kalendarz w panelu, trKalendarz_). Niezrobiona: data z planu; okno tygodnia (Plan „okno”) jest zaległe dopiero po niedzieli.
   * Bez daty = nie liczy się do frekwencji (osobny licznik). Pominięta przez trenera (Plan „pominieta”) = poza frekwencją.
   * Serwer (fillDates_) wpisywał niezrobionym jednostkom bez daty dzisiejszy dzień: z kilku tygodni z niezrobionymi jednostkami „na dziś”
   * zostaje tylko najwcześniejszy, reszta liczy się jak bez daty.
   */
  L.ATT_WEEKS = 8;
  L.ATT_OK = 80;            // frekwencja ≥ 80% = zielona, ≥ 60% = uwaga, niżej = czerwona [do ustalenia z trenerem]
  L.ATT_WARN = 60;
  /** jednostki planu klienta z datą i stanem: [{week, day, title, block, date, st: done | miss | wait | undated | skip, kind: plan | extra, win}] */
  L.attUnits = (d, today) => {
    const t = v => String(v === undefined || v === null ? '' : v).trim(), key = (w, j) => Number(w) + '|' + t(j);
    const U = {}, order = [];
    (d.plan || []).forEach(r => {
      const k = key(r.week, r.day); if (!t(r.day)) return;
      const u = U[k] || (U[k] = { week: Number(r.week), day: t(r.day), title: '', block: '', date: '', own: false, led: false, rows: 0, skip: false, win: false });
      if (!order.includes(k)) order.push(k);
      if (r.own) u.own = true; if (r.led) u.led = true; if (r.uskip) u.skip = true; if (r.win) u.win = true;
      if (r.added && !r.coach) return;               // ćwiczenie dopisane przez klienta nie robi z jednostki planu
      u.rows++; u.title = u.title || t(r.title); u.block = u.block || t(r.block);
      const dt = t(r.date).slice(0, 10); if (/^\d{4}-\d{2}-\d{2}$/.test(dt) && (!u.date || dt < u.date)) u.date = dt;
    });
    const done = L.doneUnits(d.plan, d.sessions, d.logs), real = {};
    (d.logs || []).forEach(l => { const se = t(l.seria); if (!se || se === '0' || /^R/i.test(se)) return;
      if (t(l.wykonane).toUpperCase() !== 'TAK' && !/FAIL/i.test(t(l.typ))) return;
      const k = key(l.tydzien, l.jednostka), dy = l.zapisano ? L.stanDay(l.zapisano) : ''; if (dy && (!real[k] || dy < real[k])) real[k] = dy; });
    (d.sessions || []).forEach(s => { if (/T/.test(t(s.start))) real[key(s.tydzien, s.jednostka)] = L.stanDay(s.start); });
    const out = order.map(k => { const u = U[k], extra = u.own || u.led;
      if (!u.rows && !extra) return null;
      const o = { week: u.week, day: u.day, title: u.title, block: u.block, date: u.date, win: u.win, kind: extra ? 'extra' : 'plan', st: '' };
      if (done[k]) { o.st = 'done'; o.date = real[k] || u.date; }
      else if (extra) return null;                   // niezrobiony własny / prowadzony nie jest zaległością
      else if (u.skip) o.st = 'skip';
      else if (!u.date) o.st = 'undated';
      return o; }).filter(Boolean);
    // dawne fillDates_: niezrobione „na dziś” z kilku tygodni = jednostki bez daty, poza najwcześniejszym tygodniem
    const tw = out.filter(o => !o.st && !o.win && o.kind === 'plan' && o.date === today).map(o => o.week), low = tw.length ? Math.min(...tw) : null;
    out.forEach(o => { if (o.st) return; if (low !== null && !o.win && o.date === today && o.week !== low) { o.st = 'undated'; o.date = ''; return; }
      o.st = (o.win ? L.winRange(o.date).to : o.date) < today ? 'miss' : 'wait'; });
    return out;
  };
  /**
   * Frekwencja z ostatnich n tygodni (pn–nd, z bieżącym): d = {plan, sessions, logs} jak w getData / trKlient.
   * → {weeks: [{mon, done, miss, wait, extra, units}], done, due, pct, w4: {done, due, pct}, undated, skip}; pct = zrobione ÷ (zrobione + zaległe), null bez zaległych i zrobionych.
   * Zrobiona liczy się w tygodniu, w którym ją zrobiono; jeszcze nie zaległa (wait) nie obniża frekwencji.
   */
  L.attendance = (d, today, n) => {
    n = n || L.ATT_WEEKS;
    const all = L.attUnits(d, today), mon = L.mondayOf(today), from = L.addDays(mon, -7 * (n - 1)), to = L.addDays(mon, 6);
    const weeks = Array.from({ length: n }, (_, i) => ({ mon: L.addDays(from, 7 * i), done: 0, miss: 0, wait: 0, extra: 0, units: [] }));
    all.forEach(u => { if (!u.date || u.date < from || u.date > to || u.st === 'undated' || u.st === 'skip') return;
      const w = weeks[Math.floor(L.dayDiff(from, u.date) / 7)];
      w.units.push(u); if (u.kind === 'extra') w.extra++; else w[u.st]++; });
    weeks.forEach(w => w.units.sort((a, b) => a.date.localeCompare(b.date) || L.dayCmp(a, b)));
    const pc = (a, b) => b ? Math.round(a / b * 100) : null, sum = (ws, f) => ws.reduce((s, w) => s + w[f], 0);
    const W4 = weeks.slice(-4), done = sum(weeks, 'done'), due = done + sum(weeks, 'miss'), d4 = sum(W4, 'done'), u4 = d4 + sum(W4, 'miss');
    return { weeks, done, due, pct: pc(done, due), w4: { done: d4, due: u4, pct: pc(d4, u4) },
      undated: all.filter(u => u.st === 'undated').length, skip: all.filter(u => u.st === 'skip' && u.date >= from && u.date <= to).length };
  };
  /** poziom frekwencji: lv-ok / lv-warn / lv-bad, '' bez danych */
  L.attLv = p => p === null || p === undefined ? '' : p >= L.ATT_OK ? 'lv-ok' : p >= L.ATT_WARN ? 'lv-warn' : 'lv-bad';
  /**
   * Bieżący tydzień bloku: ostatni (najwyższy) tydzień planu z jednostką zrobioną albo z datą do dziś; tydzień bloku = miejsce wśród tygodni tego bloku.
   * → {block, w, n, week} | + ended: true (blok skończony, dalej nic) | + start: dzień (ten tydzień bloku zacznie się później, np. nowy blok) | null bez planu
   * Plan bez dat (sam „undated”): pierwszy tydzień z niezrobioną jednostką.
   */
  L.blockWeek = (d, today) => {
    const all = L.attUnits(d, today).filter(u => u.kind === 'plan' && u.st !== 'skip');
    if (!all.length) return null;
    const at = all.filter(u => u.st === 'done' || (u.date && u.date <= today)).sort((a, b) => a.week - b.week).pop()
      || all.filter(u => u.st === 'undated').sort((a, b) => a.week - b.week)[0];
    if (!at) { const nx = all.filter(u => u.date).sort((a, b) => a.date.localeCompare(b.date))[0]; return { block: nx.block, w: 1, n: [...new Set(all.filter(x => x.block === nx.block).map(x => x.week))].length, week: nx.week, start: nx.date }; }
    const pos = u => { const ws = [...new Set(all.filter(x => x.block === u.block).map(x => x.week))].sort((a, b) => a - b); return { block: u.block, w: ws.indexOf(u.week) + 1, n: ws.length, week: u.week }; };
    const mon = L.mondayOf(today), endOf = u => u.win ? L.winRange(u.date).to : u.date;
    const last = all.filter(u => u.week === at.week && u.date).map(endOf).sort().pop();
    if (!last || L.mondayOf(last) >= mon || all.some(u => u.week === at.week && u.st === 'wait')) return pos(at);
    // tydzień planu już za nami: następny z datą (w tym tygodniu = bieżący, później = start), bez daty = bieżący, nic = blok skończony
    const nx = all.filter(u => u.week > at.week && u.date).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (nx) return L.mondayOf(nx.date) <= mon ? pos(nx) : Object.assign(pos(nx), { start: nx.date });
    const un = all.filter(u => u.week > at.week && u.st === 'undated').sort((a, b) => a.week - b.week)[0];
    return un ? pos(un) : Object.assign(pos(at), { ended: true });
  };
  /**
   * Ostatnio otwarta jednostka po ponownym uruchomieniu aplikacji (system zamknął ją w tle).
   * saved = {w, d, t (dzień RRRR-MM-DD), at (ms)} z pamięci telefonu; wraca do niej tego samego dnia albo do KEEP_UNIT_H godzin
   * po zamknięciu (trening po północy), o ile jednostka dalej jest w planie; inaczej null (= pickUnit, czyli dziś).
   */
  L.KEEP_UNIT_H = 6;
  L.keepUnit = (saved, list, today, now) => {
    if (!saved || saved.d == null) return null;
    const fresh = saved.t === today || (+saved.at > 0 && now - saved.at >= 0 && now - saved.at < L.KEEP_UNIT_H * 3600e3);
    return fresh ? (list || []).find(u => u.week === saved.w && u.day === saved.d) || null : null;
  };

  /**
   * Ekran „Dziś” na zakładce Trening (30.11.2026): pokazuje się, gdy na dziś nie ma już nic do zrobienia, żeby po
   * „Zakończ i zapisz” klient nie zostawał na tym samym treningu. list = [{week, day, title, date, done, own, led, skip, win}]
   * (unitList: date = faktyczny dzień zrobionej), today = dziś.
   * → null, gdy dziś jest coś do zrobienia (niezrobiona jednostka z dzisiejszą datą, też własna, albo kolejka okna tygodnia)
   *   albo nie ma ani zrobionej dziś, ani następnej; inaczej {done, next}:
   *   done = ostatnia zrobiona dziś jednostka (każdego rodzaju) albo null (dzień wolny),
   *   next = najbliższa niezrobiona jednostka planu od jutra (bez treningu z trenerem, własnych i pominiętych) albo null.
   * Kolejka bez daty (freeQueue, 3.12): bez zrobionego dziś = null (trening do zrobienia); po zrobionym dziś next = pierwsza z kolejki
   * („Następny · dowolny termin”, nie wpycha drugiego treningu na ten sam dzień).
   */
  L.HOME_LATE_D = 14;
  L.homeInfo = (list, today) => {
    const a = (list || []).filter(u => u.done || !u.skip), dk = u => u.date || u.win || '';
    if (a.some(u => !u.done && !u.led && u.date === today) || L.winQueue(a.filter(u => !u.led), today).length) return null;
    const done = a.filter(u => u.done && u.date === today).sort(L.dayCmp).pop() || null, fq = L.freeQueue(a);
    if (fq.length && !done) return null;                 // „w dowolnym terminie” czeka, a dziś jeszcze nic: zwykły trening
    const by = (x, y) => dk(x).localeCompare(dk(y)) || L.dayCmp(x, y), todo = a.filter(u => !u.done && !u.led).sort(by), ahead = todo.filter(u => dk(u) > today);
    const next = fq[0] || ahead.find(u => !u.own) || ahead[0] || null;
    if (done || next) return { done, next };
    // koniec planu: ostatni zrobiony i zaległe z LATE_DAYS dni (najstarszy pierwszy)
    const last = a.filter(u => u.done).sort(by).pop() || null, late = todo.filter(u => !u.own && dk(u) && dk(u) >= L.addDays(today, -L.HOME_LATE_D));
    return last || late.length ? { done, next, last, late } : null;
  };

  /**
   * Karta „dziś” na górze Treningu. exs: [{order, name, prio, sets, done}] (done = zrobione serie z planu; sets 0 = pominięte),
   * date = dzień jednostki, today = dziś, hasToday = czy na dziś jest w planie jakaś jednostka.
   * → {n, all, done, min (ile zostało, do 5 min, szacunek jak w cutPlan), next: {order, name} | null, when: today | late | free | plan}
   */
  L.todayInfo = (exs, date, today, hasToday) => {
    const live = (exs || []).filter(ex => ex.sets > 0), dn = ex => Math.min(ex.sets, Math.max(0, ex.done || 0));
    const sec = live.reduce((a, ex) => a + (ex.sets - dn(ex)) * (L.SET_SEC + L.restSec(ex.prio)), 0);
    const nx = live.find(ex => dn(ex) < ex.sets);
    return { n: live.length, all: live.reduce((a, ex) => a + ex.sets, 0), done: live.reduce((a, ex) => a + dn(ex), 0),
      min: sec ? Math.max(5, Math.round(sec / 300) * 5) : 0, next: nx ? { order: nx.order, name: nx.name } : null,
      when: !date || date === today ? 'today' : date < today ? 'late' : hasToday ? 'plan' : 'free' };
  };

  /* ---------- pominięte / skrócone ćwiczenie: Log seria 0, typ SKIP, uwagi = ten tekst ---------- */
  L.SKIP_WHY = ['brak czasu', 'ból', 'sprzęt', 'inne'];
  /** {to, from, why} → „skrócone do 2 z 4 serii · brak czasu” (to > 0) albo sam powód (całe pominięte) */
  L.skipText = k => k && k.to > 0 ? 'skrócone do ' + k.to + ' z ' + k.from + ' serii' + (k.why ? ' · ' + k.why : '') : String(k && k.why || '');
  L.parseSkip = t => { const m = /^skrócone do (\d+) z (\d+) serii(?: · (.*))?$/.exec(String(t || '').trim()); return m ? { to: +m[1], from: +m[2], why: m[3] || '' } : { to: 0, from: 0, why: String(t || '').trim() }; };

  /* ---------- „Skróć trening”: cięcia wg planu (ciecie, serie_min) ---------- */
  L.SET_SEC = 45;   // szacunek czasu jednej serii bez przerwy
  /**
   * exs: [{order, name, prio, sets, done, cut, setsMin, skip}] (done = zrobione serie robocze), minutes = ile zostało czasu.
   * Kolejność: rosnąco po „ciecie”; bez „ciecie” w całej jednostce: B od końca. A i K bez „ciecie” nie są cięte.
   * Ćwiczenie: najpierw do serie_min, potem całe (zostają zrobione). → {need, left, cuts: [{order, name, to, from}], fits}
   */
  L.cutPlan = (exs, minutes) => {
    const sec = ex => Math.max(0, ex.sets - ex.done) * (L.SET_SEC + L.restSec(ex.prio));
    const live = (exs || []).filter(ex => !ex.skip);
    let need = live.reduce((a, ex) => a + sec(ex), 0);
    const goal = Math.max(0, minutes) * 60, start = need, cuts = [];
    const any = live.some(ex => ex.cut > 0);
    const order = any ? live.filter(ex => ex.cut > 0).sort((a, b) => a.cut - b.cut || L.byPos(a, b))
      : live.filter(ex => String(ex.prio).toUpperCase() === 'B').sort((a, b) => L.byPos(b, a));
    const per = ex => L.SET_SEC + L.restSec(ex.prio);
    order.forEach(ex => {
      if (need <= goal) return;
      let to = ex.sets;
      const min = ex.setsMin > 0 ? Math.max(ex.setsMin, ex.done) : null;
      if (min !== null && min < to) { need -= (to - min) * per(ex); to = min; }
      if (need > goal && to > ex.done) { need -= (to - ex.done) * per(ex); to = ex.done; }
      if (to < ex.sets) cuts.push({ order: ex.order, name: ex.name, from: ex.sets, to });
    });
    return { need: Math.ceil(start / 60), left: Math.ceil(need / 60), cuts, fits: need <= goal };
  };

  /* ---------- tryb skupienia: jedno ćwiczenie (albo cały obwód) na ekranie ---------- */
  /** kroki jednostki: [{orders: [3, 4], grp: 'A'}]; obwód to jeden krok, zwykłe ćwiczenie ma grp '' */
  L.focusSteps = (exs, groups) => {
    const out = [];
    (exs || []).forEach(ex => {
      const g = (groups || []).find(x => x.orders.includes(ex.order));
      if (!g) out.push({ orders: [ex.order], grp: '' });
      else if (g.orders[0] === ex.order) out.push({ orders: g.orders.slice(), grp: g.id });
    });
    return out;
  };
  /** od którego kroku zacząć: pierwszy z niezrobionym ćwiczeniem; wszystko zrobione = liczba kroków (podsumowanie) */
  L.focusStart = (steps, done) => { const i = (steps || []).findIndex(s => s.orders.some(o => !(done || []).includes(o))); return i < 0 ? (steps || []).length : i; };

  /** podpowiedzi po kolei: pierwsza nieobejrzana, której element jest teraz na ekranie; '' gdy nie ma czego pokazać */
  L.nextTip = (order, seen, avail) => (order || []).find(id => !(seen || []).includes(id) && (avail || []).includes(id)) || '';

  /** klucz klienta z wklejonego linku (…?k=k…) albo samego kodu „k” + 11 znaków hex; '' gdy nie rozpoznano */
  /** Adres strony bez parametru k (klucza klienta); reszta parametrów i # zostają. */
  /** Który klucz otworzyć (30.11): na urządzeniu trenera (dev = tr_dev) z wybranym „Mój trening” (own = tr_own) link innego klienta
   *  to „Widok klienta” (view, klucz nie trafia do pamięci), a wejście bez linku wraca do planu trenera; inaczej jak dotąd.
   *  → {key, store: zapisać w localStorage „key”, view} */
  L.keyPick = (k, stored, own, dev) => {
    k = String(k || ''); own = dev ? String(own || '') : '';
    if (own) return k && k !== own ? { key: k, store: false, view: true } : { key: own, store: true, view: false };
    return { key: k || String(stored || ''), store: !!k, view: false };
  };
  L.urlNoKey = (path, search, hash) => {
    const q = String(search || '').replace(/^\?/, '').split('&').filter(x => x && !/^k(=|$)/.test(x)).join('&');
    return String(path || '') + (q ? '?' + q : '') + String(hash || '');
  };
  L.keyFrom = v => {
    const t = String(v || '').trim();
    const m = t.match(/[?&#]k=([^&#\s]+)/);
    if (m) { let v = m[1]; try { v = decodeURIComponent(v); } catch (e) {}   // klucz to litery i cyfry: kropka, nawias, gwiazdki, cudzysłów z wklejonego zdania odpadają
      // klucz ma zawsze k + 11 znaków hex: pole <input> usuwa końce linii, więc „…?k=k26b…510⏎Ten sam link” wkleja się jako
      // „…510Ten”; bez tego przycięcia telefon wysyłał zły klucz i dostawał „Brak dostępu” (4.12, docs/zmiany/2026-12-04-wklejanie-linku.md)
      const c = v.match(/^k[0-9a-f]{11}/i) || v.match(/^[0-9a-z]+/i); return c ? c[0] : ''; }
    const c = t.match(/(?:^|[^0-9a-z])(k[0-9a-f]{11})(?![0-9a-z])/i);
    return c ? c[1] : '';
  };

  /* ---------- animacja otwarcia „Siła z Ruchu” (index.html: #intro, introRun) ----------
     Pomarańczowa linia to tor sztangi w rwaniu, jasna linia to taniec wokół talerza; na koniec napis litera po literze.
     Czasy w ms. PRE: talerz stoi na pomoście; T: ruch sztangi do chwytu; TXT_LEAD: o tyle przed chwytem wchodzi pierwsza litera;
     LETTER: odstęp między literami; LETTER_IN: wejście litery; READ: tyle cały napis zostaje, żeby dało się go przeczytać;
     OUT: zgaszenie; SKIP: zgaszenie po dotknięciu.
     TEMPO: [ułamek czasu, ułamek długości toru, prędkość] = oderwanie, pozycja mocy (sztanga najbliżej zawodnika),
     koniec wybicia (najszybciej), najwyższy punkt, chwyt w przysiadzie. */
  L.INTRO = { PRE: 150, T: 1350, TXT_LEAD: 300, LETTER: 28, LETTER_IN: 300, READ: 1200, OUT: 300, SKIP: 180,
    TEMPO: [[0, 0, 0], [.55, .4784, 1.35], [.615, .6101, 1.95], [.885, .9314, .4], [1, 1, .85]] };
  /** jaka część toru jest za sztangą po ułamku k czasu ruchu (0…1): płynna krzywa Hermite'a przez punkty TEMPO, bez cofania */
  L.introTempo = k => {
    const t = Math.max(0, Math.min(1, Number(k) || 0)), P = L.INTRO.TEMPO;
    for (let i = 1; i < P.length; i++) if (t <= P[i][0]) {
      const a = P[i - 1], b = P[i], h = b[0] - a[0], u = (t - a[0]) / h, u2 = u * u, u3 = u2 * u;
      return (2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * h * a[2] + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * h * b[2];
    }
    return 1;
  };
  /** chwile animacji [ms od startu] dla napisu o n literach: grab = chwyt, text = pierwsza litera, full = cały napis na ekranie, fade = początek zgaszenia, end = koniec */
  L.introTimes = n => {
    const I = L.INTRO, grab = I.PRE + I.T, text = grab - I.TXT_LEAD, full = text + Math.max(0, n - 1) * I.LETTER + I.LETTER_IN, fade = full + I.READ;
    return { grab, text, full, fade, end: fade + I.OUT };
  };
  /**
   * Linia tańca trzyma wysokość talerza (krąży wokół niego), nad najwyższym punktem sztangi robi łuk i schodzi do chwytu razem z nią.
   * dy: wysokości linii tańca co równy kawałek jej długości (y ekranu: mniejsze = wyżej), yApex: y sztangi w najwyższym punkcie toru.
   * Zwraca funkcję (sb, yb) → ułamek długości linii tańca dla sztangi po ułamku sb toru, na wysokości yb.
   */
  L.introDance = (dy, yApex) => {
    const n = dy.length - 1, y0 = dy[0], top = dy.indexOf(Math.min.apply(null, dy)), sApex = L.INTRO.TEMPO[3][1], lead = (y0 - dy[top]) / ((y0 - yApex) || 1);
    return (sb, yb) => {
      if (sb >= sApex) return (top + (n - top) * Math.min(1, (sb - sApex) / (1 - sApex))) / n;
      const y = y0 - (y0 - yb) * lead;
      let i = 0; while (i < top - 1 && dy[i + 1] > y) i++;
      return (i + Math.min(1, Math.max(0, (dy[i] - y) / ((dy[i] - dy[i + 1]) || 1)))) / n;
    };
  };

  /**
   * Format obrazu z kawałków pliku filmu (początek i koniec: MP4 z telefonu ma opis ścieżek „moov” często na końcu).
   * Szuka wpisu ścieżki wideo (hvc1/hev1/dvh1 = HEVC, avc1 = H.264, av01, vp09; w WebM V_VP8/V_VP9/V_AV1),
   * przy HEVC profilu z hvcC (2 = Main 10 → 10 bitów) i krzywej z „colr nclx” (16 = PQ / HDR10, 18 = HLG).
   * → { codec: 'HEVC (H.265)' | 'H.264' | 'AV1' | 'VP9' | 'VP8' | '', bits10, hdr: 'HDR10' | 'HLG' | '', w, h (MP4: wymiary z wpisu ścieżki, inaczej 0) }
   */
  L.videoCodec = (...parts) => {
    const out = { codec: '', bits10: false, hdr: '', w: 0, h: 0 };
    const NAMES = [['hvc1', 'HEVC (H.265)'], ['hev1', 'HEVC (H.265)'], ['dvh1', 'HEVC (H.265)'], ['dvhe', 'HEVC (H.265)'], ['avc1', 'H.264'], ['avc3', 'H.264'], ['av01', 'AV1'], ['vp09', 'VP9'],
      ['V_MPEGH/ISO/HEVC', 'HEVC (H.265)'], ['V_MPEG4/ISO/AVC', 'H.264'], ['V_AV1', 'AV1'], ['V_VP9', 'VP9'], ['V_VP8', 'VP8']];
    const find = (b, s, from) => { const n = s.length; outer: for (let i = from || 0; i + n <= b.length; i++) { for (let j = 0; j < n; j++) if (b[i + j] !== s.charCodeAt(j)) continue outer; return i; } return -1; };
    for (const b of parts) {
      if (!b || !b.length) continue;
      // MP4: każda tabela „stsd” ścieżki (wideo i dźwięk), fourcc pierwszego wpisu leży 16 bajtów za nią, wymiary 44 bajty za nią; WebM: identyfikator kodeka w nagłówku
      for (let st = find(b, 'stsd'); st >= 0 && st + 20 <= b.length; st = find(b, 'stsd', st + 4)) {
        const cc = String.fromCharCode(b[st + 16], b[st + 17], b[st + 18], b[st + 19]), hit = NAMES.find(x => x[0] === cc);
        if (!hit) continue;
        if (!out.codec) { out.codec = hit[1]; if (st + 48 <= b.length) { out.w = (b[st + 44] << 8) | b[st + 45]; out.h = (b[st + 46] << 8) | b[st + 47]; } }
        const box = b.subarray(st, Math.min(b.length, st + 1024));
        const h = find(box, 'hvcC'); if (h >= 0 && h + 6 < box.length && (box[h + 5] & 0x1f) === 2) out.bits10 = true;
        const c = find(box, 'colrnclx'); if (c >= 0 && c + 12 <= box.length) { const tr = (box[c + 10] << 8) | box[c + 11]; if (tr === 16) out.hdr = 'HDR10'; if (tr === 18) out.hdr = 'HLG'; }
      }
      if (!out.codec && (find(b, 'webm') >= 0 || find(b, 'matroska') >= 0)) NAMES.filter(x => x[0].startsWith('V_')).some(([k, name]) => find(b, k) >= 0 && (out.codec = out.codec || name));
    }
    return out;
  };

  /* ---------- „Dodaj do kalendarza”: wydarzenie w czasie lokalnym telefonu (bez strefy), plik .ics albo link Kalendarza Google ---------- */
  L.CAL_MIN = 30;   // najkrótsze wydarzenie (min)
  /** date „RRRR-MM-DD”, time „GG:MM”, min → { s, e } jako „RRRRMMDDTGGMMSS” (koniec może wypaść następnego dnia) */
  L.calTimes = (date, time, min) => {
    const [y, mo, d] = String(date).split('-').map(Number), [h, mi] = String(time || '18:00').split(':').map(Number);
    const f = t => { const x = new Date(Date.UTC(y, mo - 1, d, h, mi + t)), p = n => String(n).padStart(2, '0');
      return x.getUTCFullYear() + p(x.getUTCMonth() + 1) + p(x.getUTCDate()) + 'T' + p(x.getUTCHours()) + p(x.getUTCMinutes()) + '00'; };
    return { s: f(0), e: f(Math.max(L.CAL_MIN, Math.round(+min || 0))) };
  };
  const icsEsc = v => String(v == null ? '' : v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  /** linia .ics najwyżej 75 bajtów UTF-8, dalej kontynuacja od spacji (bez cięcia znaku w środku) */
  const icsFold = line => {
    const out = []; let cur = '', n = 0;
    for (const ch of line) {
      const b = unescape(encodeURIComponent(ch)).length;
      if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  };
  /**
   * events: [{ uid, date, time, min, title, desc, url, alarm (min przed; 0 = bez) }], stamp = Date (DTSTAMP, UTC).
   * Ten sam uid przy ponownym dodaniu = ten sam wpis (Apple / Outlook podmieniają go zamiast dublować).
   */
  L.icsFile = (events, stamp) => {
    const at = stamp || new Date(), st = at.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    const L2 = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Sila z Ruchu//Trening//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
    (events || []).forEach(ev => {
      const t = L.calTimes(ev.date, ev.time, ev.min);
      L2.push('BEGIN:VEVENT', 'UID:' + icsEsc(ev.uid), 'DTSTAMP:' + st, 'SEQUENCE:' + Math.max(0, Math.floor(at.getTime() / 1000) - 1.7e9),   // nowsze dodanie = wyższy numer
        'DTSTART:' + t.s, 'DTEND:' + t.e, 'SUMMARY:' + icsEsc(ev.title));
      if (ev.desc || ev.url) L2.push('DESCRIPTION:' + icsEsc([ev.desc, ev.url].filter(Boolean).join('\n\n')));
      if (ev.url) L2.push('URL:' + ev.url);
      if (+ev.alarm > 0) L2.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(ev.title), 'TRIGGER:-PT' + Math.round(+ev.alarm) + 'M', 'END:VALARM');
      L2.push('END:VEVENT');
    });
    L2.push('END:VCALENDAR');
    return L2.map(icsFold).join('\r\n') + '\r\n';
  };
  /** jedno wydarzenie → link „dodaj wydarzenie” Kalendarza Google (czas bez strefy = strefa kalendarza; przypomnienie wg ustawień kalendarza) */
  L.gcalUrl = ev => {
    const t = L.calTimes(ev.date, ev.time, ev.min);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(ev.title || '') +
      '&dates=' + t.s + '/' + t.e + '&details=' + encodeURIComponent([ev.desc, ev.url].filter(Boolean).join('\n\n'));
  };

  /* ---------- ekran powitalny (v80): system telefonu, przeglądarka w aplikacji, manifest z kluczem dla iPhone'a ---------- */
  /** 'ios' | 'android' | 'other'; iPad z iPadOS 13+ podaje się jako Mac, więc rozpoznajemy go po dotyku */
  L.welPlatform = (ua, touch) => {
    const u = String(ua || '');
    if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && +touch > 1)) return 'ios';
    if (/Android/.test(u)) return 'android';
    return 'other';
  };
  /** przeglądarka wbudowana w komunikator (Messenger, Instagram, Facebook, TikTok, LINE): z niej nie da się dodać aplikacji do ekranu */
  L.welInApp = ua => /FBAN|FBAV|FB_IAB|Instagram|Messenger|musical_ly|TikTok|BytedanceWebview|\bLine\//.test(String(ua || ''));
  /**
   * manifest z kluczem w start_url: iPhone otwiera aplikację z ekranu początkowego pod start_url i z osobną pamięcią,
   * więc bez klucza w adresie pytałby o link. base = adres katalogu aplikacji (z / na końcu), m = treść manifest.json.
   */
  L.keyManifest = (m, base, key) => {
    const abs = u => new URL(u, base).href;
    return Object.assign({}, m, {
      id: abs(m.id || './'), scope: abs(m.scope || './'),
      start_url: abs((m.start_url || './').split('?')[0]) + '?k=' + encodeURIComponent(key),
      icons: (m.icons || []).map(i => Object.assign({}, i, { src: abs(i.src) }))
    });
  };

  /* ---------- import historii z innej aplikacji: wspólna postać + adapter na format (Hevy, Strong, szablon) ---------- */
  /** CSV → tablica wierszy (cudzysłowy, "" w środku, separator w polu, CRLF, BOM); separator „,” albo „;” (polski Excel) wg pierwszej linii */
  L.csvRows = text => {
    const s = String(text || '').replace(/^﻿/, ''), out = [], head = s.split(/\r?\n/, 1)[0];
    const sep = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';' : ',';
    let row = [], f = '', q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"') q = true;
      else if (c === sep) { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(f); f = ''; if (row.length > 1 || row[0] !== '') out.push(row); row = []; }
      else f += c;
    }
    if (f !== '' || row.length) { row.push(f); out.push(row); }
    return out;
  };
  const MON = { jan: 1, sty: 1, feb: 2, lut: 2, mar: 3, apr: 4, kwi: 4, may: 5, maj: 5, jun: 6, cze: 6, jul: 7, lip: 7, aug: 8, sie: 8, sep: 9, wrz: 9, oct: 10, paz: 10, 'paź': 10, nov: 11, lis: 11, dec: 12, gru: 12 };
  /** „14 Mar 2025, 18:05” (Hevy), „2025-03-14 18:05[:ss]” (Strong), „14.03.2025[ 18:05]” albo „2025-03-14” (szablon) → „2025-03-14T18:05”; inaczej '' */
  L.importTime = v => {
    const t = String(v || '').trim(), p = n => String(n).padStart(2, '0');
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(t);
    if (m) return m[1] + '-' + p(m[2]) + '-' + p(m[3]) + 'T' + p(m[4] || 12) + ':' + (m[5] || '00');
    m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?/.exec(t);
    if (m) return m[3] + '-' + p(m[2]) + '-' + p(m[1]) + 'T' + p(m[4] || 12) + ':' + (m[5] || '00');
    m = /^(\d{1,2})\s+([A-Za-zżźćńółęąś]{3})[a-zżźćńółęąś.]*\s+(\d{4}),?\s+(\d{1,2}):(\d{2})/.exec(t);
    const mo = m && MON[m[2].toLowerCase()];
    return mo ? m[3] + '-' + p(mo) + '-' + p(m[1]) + 'T' + p(m[4]) + ':' + m[5] : '';
  };
  const inum = v => { const x = parseFloat(String(v === undefined || v === null ? '' : v).replace(/\s/g, '').replace(',', '.')); return isFinite(x) ? x : null; };
  const LB = 0.45359237;
  /** szablon do pobrania z panelu: jedna linia = jedna seria (rodzaj: puste = robocza, R = rozgrzewka, D = drop set) */
  L.IMPORT_TEMPLATE = 'data;trening;cwiczenie;rodzaj;kg;powt;sek;rpe;uwagi\n2026-03-02;Nogi;Przysiad tylny;R;40;8;;;\n2026-03-02;Nogi;Przysiad tylny;;80;5;;8;\n2026-03-02;Nogi;Deska;;;;45;;\n';
  /**
   * Formaty plików. Każdy: test(nagłówek) i row(g) → {start, end, title, note, name, sup, exNote, t: W|R|D, kg, reps, sec, rpe}
   * (g(nazwa kolumny) = tekst komórki). „failure” w Hevy i „F” w Strongu = seria do upadku, zaliczona: RPE 10, gdy puste.
   */
  L.IMPORT_FMT = {
    hevy: { name: 'Hevy', test: h => h.indexOf('exercise_title') >= 0 && h.indexOf('set_type') >= 0 && h.indexOf('start_time') >= 0,
      lbs: h => h.indexOf('weight_kg') < 0 && h.indexOf('weight_lbs') >= 0,
      row: (g, lbs) => { const ty = g('set_type').toLowerCase(), rpe = inum(g('rpe'));
        return { start: g('start_time'), end: g('end_time'), title: g('title'), note: g('description'), name: g('exercise_title'), sup: g('superset_id'), exNote: g('exercise_notes'),
          t: ty === 'warmup' ? 'R' : ty === 'dropset' ? 'D' : 'W', kg: inum(g(lbs ? 'weight_lbs' : 'weight_kg')), reps: inum(g('reps')), sec: inum(g('duration_seconds')), rpe: ty === 'failure' && rpe === null ? 10 : rpe }; } },
    strong: { name: 'Strong', test: h => h.indexOf('exercise name') >= 0 && h.indexOf('set order') >= 0 && h.indexOf('date') >= 0,
      lbs: h => h.indexOf('weight unit') < 0 ? null : false,
      row: (g, lbs) => { const so = g('set order').toUpperCase(), rpe = inum(g('rpe')), unit = g('weight unit').toLowerCase(), kg = inum(g('weight'));
        if (/REST/.test(so)) return null;
        return { start: g('date'), end: '', min: g('duration'), title: g('workout name'), note: g('workout notes'), name: g('exercise name'), sup: '', exNote: g('notes'),
          t: so === 'W' ? 'R' : so === 'D' ? 'D' : 'W', kg: kg !== null && (/lb/.test(unit) || (!unit && lbs)) ? kg * LB : kg, reps: inum(g('reps')), sec: inum(g('seconds')), rpe: so === 'F' && rpe === null ? 10 : rpe }; } },
    szablon: { name: 'szablon', test: h => h.indexOf('data') >= 0 && (h.indexOf('cwiczenie') >= 0 || h.indexOf('ćwiczenie') >= 0),
      lbs: () => false,
      row: g => { const r = g('rodzaj').toUpperCase();
        return { start: g('data'), end: '', title: g('trening'), note: '', name: g('cwiczenie') || g('ćwiczenie'), sup: '', exNote: g('uwagi'),
          t: r === 'R' ? 'R' : r === 'D' ? 'D' : 'W', kg: inum(g('kg')), reps: inum(g('powt')), sec: inum(g('sek')), rpe: inum(g('rpe')) }; } }
  };
  /** Strong „1h 5m” / „65m” / „3900” (s) → minuty */
  const durMin = v => { const t = String(v || ''), h = /(\d+)\s*h/.exec(t), m = /(\d+)\s*m(?!s)/.exec(t); if (h || m) return (h ? +h[1] * 60 : 0) + (m ? +m[1] : 0); const s = inum(t); return s ? Math.round(s / 60) : 0; };
  const addMin = (start, min) => { const d = new Date(Date.UTC(+start.slice(0, 4), +start.slice(5, 7) - 1, +start.slice(8, 10), +start.slice(11, 13), +start.slice(14, 16) + min)); return d.toISOString().slice(0, 16); };
  /**
   * Plik CSV z innej aplikacji → {fmt, src, workouts, sets, bad, lbs, unitAsk} albo {error}. Format rozpoznany po nagłówku.
   * o.lbs: true / false wymusza jednostkę, gdy plik jej nie podaje (Strong bez kolumny „Weight Unit” → unitAsk, domyślnie kg).
   * Trening = ten sam start i tytuł; ćwiczenie = kolejne wiersze z tą samą nazwą (i supersetem). Funty → kg (0,1 kg).
   * Seria bez powtórzeń, a z czasem = seria na czas (sec).
   */
  L.importParse = (text, o) => {
    o = o || {};
    const rows = L.csvRows(text);
    if (!rows.length) return { error: 'Pusty plik.' };
    const h = rows[0].map(x => x.trim().toLowerCase()), fmt = Object.keys(L.IMPORT_FMT).find(k => L.IMPORT_FMT[k].test(h));
    if (!fmt) return { error: 'Nie rozpoznaję tego pliku. Obsługuję eksport z Hevy i ze Stronga oraz szablon CSV z panelu.' };
    const F = L.IMPORT_FMT[fmt], fl = F.lbs(h), unitAsk = fl === null && fmt === 'strong', lbs = typeof o.lbs === 'boolean' && (fl === null || unitAsk) ? o.lbs : !!fl;
    const W = [], by = {}, bad = [];
    let sets = 0;
    rows.slice(1).forEach((r, i) => {
      const g = n => { const j = h.indexOf(n); return j < 0 ? '' : String(r[j] === undefined ? '' : r[j]).trim(); };
      const x = F.row(g, lbs); if (x === null) return;
      const start = L.importTime(x.start), name = String(x.name || '').replace(/\s+/g, ' ').trim();
      if (!start || !name) { bad.push(i + 2); return; }
      const k = start + '|' + x.title;
      let w = by[k];
      if (!w) { const e = L.importTime(x.end), mn = x.min ? durMin(x.min) : 0; w = by[k] = { date: start.slice(0, 10), start, end: e || (mn ? addMin(start, mn) : ''), title: x.title || 'Trening', note: x.note || '', ex: [] }; W.push(w); }
      const sup = String(x.sup || ''), last = w.ex[w.ex.length - 1];
      let e = last && last.name === name && last.sup === sup ? last : null;
      if (!e) { e = { name, sup, note: x.exNote || '', sets: [] }; w.ex.push(e); }
      const kg = x.kg === null ? '' : lbs && fmt === 'hevy' ? Math.round(x.kg * LB * 10) / 10 : Math.round(x.kg * 10) / 10;
      e.sets.push({ t: x.t, kg, reps: x.reps === null ? '' : x.reps, sec: x.reps === null && x.sec ? x.sec : '', rpe: x.rpe === null || x.rpe > 10 ? '' : x.rpe });
      sets++;
    });
    if (!W.length) return { error: 'W pliku nie ma żadnego treningu.' };
    W.sort((a, b) => a.start.localeCompare(b.start));
    return { fmt, src: F.name, workouts: W, sets, bad, lbs, unitAsk };
  };
  /** zgodność ze szkicem: sam Hevy */
  L.hevyParse = text => L.importParse(text);
  /**
   * Podgląd importu: treningi od daty `from` (RRRR-MM-DD albo ''), bez dni, w których klient ma już coś w aplikacji (`taken` = Set dat),
   * chyba że `withTaken`. Zwraca liczby, zakres dat, ćwiczenia (nazwa → w ilu treningach) i dzień jednostki H<rrmmdd>[b, c…].
   */
  L.importPick = (parsed, o) => {
    o = o || {};
    const taken = o.taken || new Set(), all = (parsed && parsed.workouts) || [], inR = all.filter(w => !o.from || w.date >= o.from);
    const dup = inR.filter(w => taken.has(w.date)), pick = o.withTaken ? inR : inR.filter(w => !taken.has(w.date));
    const ex = {}, seen = {};
    const out = pick.map(w => { const base = 'H' + w.date.slice(2).replace(/-/g, ''); seen[base] = (seen[base] || 0) + 1;
      w.ex.forEach(e => { ex[e.name] = (ex[e.name] || 0) + 1; });
      return Object.assign({}, w, { day: base + (seen[base] > 1 ? 'abcdefgh'[seen[base] - 1] || '' : '') }); }).filter(w => /^H\d{6}[a-h]?$/.test(w.day));
    const work = out.reduce((a, w) => a + w.ex.reduce((b, e) => b + e.sets.filter(s => s.t !== 'R').length, 0), 0);
    return { workouts: out, n: out.length, all: all.length, dup: dup.length, work,
      first: out.length ? out[0].date : '', last: out.length ? out[out.length - 1].date : '',
      names: Object.keys(ex).sort((a, b) => ex[b] - ex[a] || a.localeCompare(b)).map(n => [n, ex[n]]) };
  };
  L.hevyPick = L.importPick;
  /** jednostka z importu historii (tydzień 0, dzień H<rrmmdd>[b…]) i jej nazwa w aplikacji: źródło z tytułu („Hevy · Nogi” → „Hevy”) */
  L.importDay = d => /^H\d{6}[a-h]?$/.test(String(d || ''));
  L.dayLabel = (day, title) => L.importDay(day) ? (String(title || '').split(' · ')[0].trim() || 'Import') : String(day === undefined || day === null ? '' : day);
  L.LED_TAG = 'z trenerem';   // etykieta treningu prowadzonego (P…) w aplikacji klienta

  /* ---------- Agent AI klienta (panel → ustawienia klienta; Agent.gs): opis API dla bota ---------- */
  L.AG_READ = [
    ['zasady', 'Zasady trenera, ograniczenia tego klienta i limity. Pobierz na początku rozmowy.', {}],
    ['plan', 'Plan na najbliższe dni: jednostki, ćwiczenia, serie, kg, RPE max, notatki trenera dla klienta.', { dni: ['integer', 'Ile dni do przodu (1–31, domyślnie 14)'] }],
    ['historia', 'Zapisane serie z ostatnich dni (bez bólu i dyspozycji).', { dni: ['integer', 'Ile dni wstecz (1–90, domyślnie 30)'] }],
    ['ciezarNaDzis', 'Ciężar i sufit na dziś wg zasad trenera (reguła 1.9, sufit w bojach). Nie licz ciężaru sam.', { tydzien: ['integer', 'Tydzień z planu (puste = najbliższa jednostka)'], jednostka: ['string', 'Jednostka z planu'] }],
    ['cwiczenia', 'Szukaj ćwiczenia w bazie trenera (nazwy do zapisu i propozycji).', { q: ['string', 'Nazwa albo jej część'] }]
  ];
  L.AG_WRITE = [
    ['zapiszSerie', 'Zapisz jedną serię ćwiczenia z planu.', { tydzien: ['integer'], jednostka: ['string'], nr: ['integer', 'Numer ćwiczenia z planu'], seria: ['string', '1, 2… robocze, R1… rozgrzewka, D1… drop set'],
      kg: ['number'], powt: ['integer', 'Powtórzenia (sekundy przy ćwiczeniu na czas)'], swiatlo: ['string', 'zielone / żółte / czerwone / nieudana albo RPE 5–10; puste = bez oceny'] }, ['tydzien', 'jednostka', 'nr', 'seria']],
    ['zapiszTrening', 'Zapisz własny trening klienta poza planem (dziś albo do 7 dni wstecz, ćwiczenia tylko z bazy).', { data: ['string', 'RRRR-MM-DD'], tytul: ['string'], rpe_sesji: ['number'], czas_min: ['integer'], uwagi: ['string'],
      cwiczenia: ['array', 'Lista {nazwa, serie: [{kg, powt, swiatlo}]}'] }, ['cwiczenia']],
    ['zaproponuj', 'Propozycja zmiany planu do akceptacji trenera. Do decyzji plan zostaje bez zmian.', { typ: ['string', 'zamiana / ciezar / serie / trening'], tydzien: ['integer'], jednostka: ['string'], nr: ['integer'],
      na: ['string', 'Zamiennik (typ zamiana)'], kg: ['number', 'Nowy ciężar (typ ciezar)'], serie: ['integer', 'Nowa liczba serii (typ serie)'], data: ['string', 'Dzień dodatkowego treningu (typ trening)'], opis: ['string'], powod: ['string', 'Powód od klienta'] }, ['typ', 'powod']],
    ['skroc', 'Skróć niezrobiony trening sam (tylko gdy w zasadach sam_skraca_i_zamienia = true): mniej serii albo pominięcie ćwiczeń B, od ostatniego B; A i K zostają. Trener widzi zmianę i może ją cofnąć.', { tydzien: ['integer'], jednostka: ['string'],
      zmiany: ['array', 'Lista {nr, serie}: nowa liczba serii, 0 = pomiń ćwiczenie'], powod: ['string', 'Powód od klienta'] }, ['tydzien', 'jednostka', 'zmiany', 'powod']],
    ['zamien', 'Zamień ćwiczenie w niezrobionym treningu sam (tylko gdy sam_skraca_i_zamienia = true), tylko w tym treningu, bez bojów, zamiennik z bazy. Trener może cofnąć.', { tydzien: ['integer'], jednostka: ['string'], nr: ['integer'],
      na: ['string', 'Zamiennik z bazy'], powod: ['string', 'Powód od klienta'] }, ['tydzien', 'jednostka', 'nr', 'na', 'powod']],
    ['zglos', 'Zgłoszenie do trenera (ból, czerwona flaga, pytanie o plan, dietę, cel…).', { temat: ['string', 'czerwona_flaga / bol / plan / ciezar / status / fail / pominiete / dieta / cel / zawody / inne'], opis: ['string'],
      miejsce: ['string', 'Przy bólu: miejsce'], strona: ['string', 'L / P'], ocena: ['integer', 'Przy bólu: 0–10'] }, ['temat', 'opis']]
  ];
  /** Czysta: OpenAPI 3.1 dla bota klienta. Klucz idzie w adresie (?api=…), bo Apps Script nie czyta nagłówków. */
  L.agOpenApi = url => {
    const sch = (t, d) => Object.assign(t === 'array' ? { type: 'array', items: { type: 'object' } } : { type: t }, d ? { description: d } : {});
    const res = { 200: { description: '{ok: true, result} albo {ok: false, error}: błąd mówi, którą regułę trenera złamano.', content: { 'application/json': { schema: { type: 'object' } } } } };
    const paths = {};
    L.AG_READ.forEach(([n, d, p]) => { paths['/' + n] = { get: { operationId: n, summary: d, parameters: Object.keys(p).map(k => ({ name: k, in: 'query', required: false, schema: sch(p[k][0], p[k][1]) })), responses: res } }; });
    L.AG_WRITE.forEach(([n, d, p, req]) => { const props = {}; Object.keys(p).forEach(k => { props[k] = sch(p[k][0], p[k][1]); });
      paths['/' + n] = { post: { operationId: n, summary: d, requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: req, properties: props } } } }, responses: res } }; });
    return { openapi: '3.1.0', info: { title: 'Siła z Ruchu: API dla asystenta AI klienta', version: '1',
      description: 'Plan i zapis treningu u trenera. Zasady trenera pobierz akcją zasady. Ciężary i zmiany planu pilnuje serwer.' },
      servers: [{ url: String(url || '').replace(/\/+$/, '') }], security: [{ klucz: [] }],
      components: { securitySchemes: { klucz: { type: 'apiKey', in: 'query', name: 'api' } } }, paths: paths };
  };
  /** Czysta: instrukcja dla bota (do wklejenia w ustawienia bota klienta); bez klucza, klucz klient wpisuje osobno. */
  L.agInstrukcja = (url, name) => [
    'Jesteś asystentem treningowym w aplikacji trenera Damiana (Siła z Ruchu)' + (name ? '. Klient: ' + name : '') + '. Mówisz jak trener: krótko, po polsku, konkretnie.',
    'Dostęp: POST ' + String(url || '') + '?api=KLUCZ z treścią {"fn": "<akcja>", "args": [{…}]} (albo /exec/<akcja>?api=KLUCZ). Odpowiedź: {ok, result} albo {ok: false, error}.',
    'Na początku każdej rozmowy wywołaj „zasady” i trzymaj się ich. Plan sprawdzaj akcją „plan”, ciężar na dziś akcją „ciezarNaDzis” (nie licz go sam).',
    'Akcje: ' + L.AG_READ.concat(L.AG_WRITE).map(a => a[0]).join(', ') + '.',
    'Planu nie zmieniasz: zmiany idą przez „zaproponuj” i czekają na trenera. Wyjątek: gdy w „zasady” jest sam_skraca_i_zamienia = true, sam skracasz trening („skroc”, ćwiczenia B od końca) i zamieniasz ćwiczenie w tym treningu („zamien”). Ból, czerwone flagi i sprawy, o których decyduje trener, zgłaszasz akcją „zglos”.',
    'Każdą serię oceniaj światłem (zielone / żółte / czerwone / nieudana). Bez oceny zapytaj klienta, nie zgaduj.',
    'Gdy serwer odmówi, powiedz klientowi powód (numer reguły) i nie próbuj obejść go inną akcją.',
    'Nie diagnozujesz i nie leczysz. Przy czerwonej fladze: przerwij trening, zgłoś („zglos”, temat czerwona_flaga) i odeślij do specjalisty.'
  ].join('\n');

  /* ---------- tempo 4-cyfrowe (28.11.2026): ekscentryka · pauza na dole · koncentryka · pauza na górze, w sekundach; X = w górę wybuchowo
     (tylko 3. miejsce). Te same reguły co tempoNorm_ w Code.gs (test porównuje obie). ---------- */
  const TEMPO_ERR = 'tempo jako 4 znaki 0–9 albo X, np. 3010 albo 31X1';
  /** Czysta: wpis tempa → {t: „6010” | ''} albo {t: '', err}; „6-0-1-0”, „6 0 1 0”, „31x1” → „6010”, „31X1”; 3 znaki → dopisane 0 z `warn`. */
  L.tempoNorm = v => {
    if (v === undefined || v === null) return { t: '' };
    if (typeof v === 'number') {                                   // arkusz bez formatu @ oddaje „0310” jako 310
      if (!(Number.isInteger(v) && v >= 0 && v <= 9999)) return { t: '', err: TEMPO_ERR };
      v = ('000' + v).slice(-4);
    }
    let s = String(v).trim().toUpperCase().replace(/[\s.,/:–—-]+/g, ''), warn = '';
    if (!s) return { t: '' };
    if (/^[0-9X]{3}$/.test(s)) { s += '0'; warn = 'tempo z 3 znaków: dopisano 0 (pauza na górze)'; }
    if (!/^[0-9X]{4}$/.test(s)) return { t: '', err: TEMPO_ERR };
    if (/X/.test(s[0] + s[1] + s[3])) return { t: '', err: 'tempo: X tylko na 3. miejscu (w górę wybuchowo); szybkie opuszczenie wpisz jako 1' };
    return warn ? { t: s, warn: warn } : { t: s };
  };
  /** „6010” → „6-0-1-0” (widok) */
  L.tempoTxt = t => String(t || '').split('').join('-');
  /** sekundy jednego powtórzenia (X = 1 s); błędne tempo = 0 */
  L.tempoSec = t => /^[0-9X]{4}$/.test(String(t || '')) ? String(t).split('').reduce((a, c) => a + (c === 'X' ? 1 : +c), 0) : 0;
  /** powtórzenia do TUT: „8” → 8, „6-8” → 8 (górna), „8/str” → 16, „1+1” → 2; na czas („30 s”) i bez liczby = 0 */
  L.tempoReps = r => {
    const s = String(r === undefined || r === null ? '' : r).trim().toLowerCase();
    if (!s || /\d\s*(s|sek|min)\b|^\d+\s*s$/.test(s)) return 0;
    const side = /\/\s*str|na stron/.test(s) ? 2 : 1;
    const n = s.split('+').reduce((a, p) => { const m = p.match(/\d+(?:\s*[-–]\s*(\d+))?/); return a + (m ? +(m[1] || m[0]) : 0); }, 0);
    return n * side;
  };
  /** TUT serii w sekundach (tempo × powtórzenia) */
  L.tempoTut = (t, reps) => L.tempoSec(t) * L.tempoReps(reps);
  /** fazy do rozwinięcia: [{v: '6' | 'X', s: 'w dół' …}] */
  L.tempoPhases = t => /^[0-9X]{4}$/.test(String(t || '')) ? String(t).split('').map((c, i) => ({ v: c, s: c === 'X' ? 'wybuchowo' : ['w dół', 'pauza dół', 'w górę', 'pauza góra'][i] })) : [];
  /** PROSTY: tempo jednym zdaniem po ludzku */
  L.tempoSay = t => {
    const p = L.tempoPhases(t).map(x => x.v); if (!p.length) return '';
    const n = c => +c, out = [];
    const e = n(p[0]), b = n(p[1]), c = p[2], g = n(p[3]);
    if (e >= 3) out.push('Opuszczaj powoli, licząc do ' + e + '.'); else if (e > 0) out.push('W dół w ' + e + ' s.');
    if (b > 0) out.push('Zatrzymaj się na dole na ' + b + ' s.');
    out.push(c === 'X' ? 'W górę z całej siły, jak najszybciej.' : n(c) >= 2 ? 'W górę spokojnie, licząc do ' + n(c) + '.' : n(c) === 1 ? 'W górę szybko i płynnie.' : '');
    if (g > 0) out.push('Na górze ' + g + ' s przerwy.');
    return out.filter(Boolean).join(' ');
  };
  /** „m:ss” albo „n s” dla TUT */
  L.tutTxt = s => s >= 60 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : s + ' s';

  /** „Kopiuj z instrukcją” w panelu (1.12, PR 7): wiadomość dla nowego klienta z jego linkiem i stroną „Pierwsze kroki”
   *  (pierwsze-kroki.html obok aplikacji, ten sam adres strony co link); bez klucza w adresie instrukcji */
  L.pkUrl = link => { try { const u = new URL('pierwsze-kroki.html', link); return u.origin + u.pathname; } catch (e) { return ''; } };
  L.pkMsg = (name, link) => {
    const n = String(name || '').trim().split(/\s+/)[0], pk = L.pkUrl(link);
    return [(n ? 'Cześć ' + n + '!' : 'Cześć!') + ' Twój link do aplikacji treningowej:', link, '',
      'Jak zacząć (2 minuty): dodaj aplikację na ekran główny, zapisz pierwszą serię i nagraj film.', pk].join('\n');
  };

  /** Autozapis szkiców w panelu (3.12, docs/zmiany/2026-12-03-autozapis-szkicow.md): magazyn {id: {v, at}} w sessionStorage karty.
   *  draftMerge: bieżące szkice {id: v} (null / brak = usunięty) → nowy magazyn; niezmieniony szkic zachowuje chwilę zapisu `at`.
   *  draftPrune: bez wpisów starszych niż maxH godzin i bez uszkodzonych. */
  L.draftMerge = (store, cur, now) => {
    const out = {};
    Object.keys(cur || {}).forEach(id => { const v = cur[id]; if (v === null || v === undefined) return;
      const old = (store || {})[id], j = JSON.stringify(v);
      out[id] = old && JSON.stringify(old.v) === j ? old : { v: JSON.parse(j), at: now }; });
    return out;
  };
  L.draftPrune = (store, now, maxH) => {
    const out = {};
    Object.keys(store && typeof store === 'object' ? store : {}).forEach(id => { const e = store[id];
      if (e && typeof e === 'object' && typeof e.at === 'number' && e.v !== undefined && now - e.at <= maxH * 36e5) out[id] = e; });
    return out;
  };
  /** szkic tekstu: niepusty tekst, który różni się od zapisanego */
  L.draftText = (text, saved) => text !== undefined && text !== null && String(text).trim() !== '' && String(text).trim() !== String(saved || '').trim() ? String(text) : null;

  /** Porównanie dwóch filmów w panelu (3.12, docs/zmiany/2026-12-03-porownanie-filmow.md).
   *  cmpCands: filmy tego samego klienta i ćwiczenia (nazwa bez wielkości liter) poza samym filmem v; najpierw wcześniejsze
   *  treningi od najnowszego (pierwszy = „poprzedni”), potem inne serie tej jednostki („ta jednostka”), na końcu późniejsze.
   *  Film = obiekt z trPulpit.videos ({id, ex, file, set, week, day, at}). */
  L.cmpCands = (videos, v) => {
    if (!v) return [];
    const ex = s => String(s || '').trim().toLowerCase(), same = x => String(x.week) === String(v.week) && String(x.day) === String(v.day);
    const sn = s => /^\d+$/.test(s) ? +s : 1e3;
    const all = (videos || []).filter(x => x !== v && x.id === v.id && ex(x.ex) === ex(v.ex) && !(x.file === v.file && String(x.set) === String(v.set)));
    const byNew = (a, b) => String(b.at).localeCompare(String(a.at)) || sn(a.set) - sn(b.set);
    const before = all.filter(x => !same(x) && String(x.at) <= String(v.at)).sort(byNew);
    const unit = all.filter(same).sort((a, b) => sn(a.set) - sn(b.set) || String(a.set).localeCompare(String(b.set)));
    const after = all.filter(x => !same(x) && String(x.at) > String(v.at)).sort(byNew);
    return before.map((x, i) => ({ v: x, tag: i ? '' : 'poprzedni' })).concat(unit.map(x => ({ v: x, tag: 'ta jednostka' })), after.map(x => ({ v: x, tag: 'później' })));
  };
  /** wspólna oś czasu: t = 0 w chwili startu obu filmów (sa, sb = start w sekundach filmu, da, db = długości) */
  L.cmpRange = (sa, sb, da, db) => ({ lo: -Math.min(sa, sb), hi: Math.max(0, Math.min(da - sa, db - sb)) });
  /** o ile drugi film odjechał od pierwszego (s): dodatnie = drugi jest dalej */
  L.cmpDrift = (ta, tb, sa, sb) => tb - (sb + ta - sa);

  /* ---------- Omówienie filmu głosem (8.12.2026, docs/zmiany/2026-12-08-omowienie-panel.md) ----------
   * Scenariusz ruchów = Log.omowienie.ev (format: apps-script/Omowienie.gs): t = chwila w nagraniu (s), k = play {at, r} | pause {at} |
   * seek {at} | rate {r} | draw {i: rysunek jak w Log.rysunki} | undo | clear; at = chwila filmu. Nagrywa panel (trener.js), odgrywa
   * RYS.omPlay (rys.js) w panelu (podgląd) i u klienta; tu czyste części: format nagrania, dopisywanie ruchu, stan filmu w chwili t. */
  L.OM = { max: 180, ev: 400, len: 40000, gap: 0.3, rates: [0.25, 0.5, 1] };
  /** format nagrania, który przeglądarka umie zapisać: najpierw AAC w MP4 (Safari na iPadzie / iPhonie), potem Opus (Chrome, Edge, Android) */
  L.omMime = ok => ['audio/mp4', 'audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus']
    .find(m => { try { return !!ok(m); } catch (e) { return false; } }) || '';
  L.omExt = mime => /webm/i.test(mime) ? '.webm' : /ogg/i.test(mime) ? '.ogg' : '.m4a';
  const omR = v => Math.round(Math.max(0, +v || 0) * 100) / 100;
  /**
   * Dopisuje ruch do scenariusza (zmienia listę). Przewijanie suwakiem daje dziesiątki „seek”: kolejne w odstępie < OM.gap
   * łączą się w jeden (ostatnia pozycja), więc klient widzi przewijanie co ok. 0,3 s, a lista mieści się w limicie.
   * Zwraca false, gdy limit ruchów (OM.ev) jest pełny.
   */
  L.omAdd = (ev, e) => {
    const x = { t: omR(e.t), k: e.k }, last = ev[ev.length - 1];
    if (e.at !== undefined) x.at = omR(e.at);
    if (e.r !== undefined) x.r = L.OM.rates.indexOf(+e.r) >= 0 ? +e.r : 1;
    if (e.i) x.i = e.i;
    if (x.k === 'seek' && last && last.k === 'seek' && x.t - last.t < L.OM.gap) { last.at = x.at; return true; }
    if (x.k === 'rate') { const lr = ev.slice().reverse().find(q => q.r !== undefined); if (lr && lr.r === x.r) return true;   // to samo tempo (przeglądarka zgłasza je też bez zmiany)
      if (last && last.k === 'rate' && last.t === x.t) { last.r = x.r; return true; } }
    if (ev.length >= L.OM.ev) return false;
    ev.push(x); return true;
  };
  /**
   * Stan filmu w chwili t nagrania: {at: chwila filmu, paused, r: tempo, items: rysunki narysowane do tej chwili}.
   * dur = długość filmu (bez niej chwila nie jest przycinana), loop = film w pętli (po końcu od początku).
   */
  L.omState = (ev, t, dur, loop) => {
    const S = { at: 0, paused: true, r: 1, items: [] }; let base = 0;
    const pos = tt => { let a = S.paused ? S.at : S.at + (tt - base) * S.r;
      if (dur > 0) a = loop ? a % dur : Math.min(dur, a); return Math.max(0, a); };
    (ev || []).forEach(e => {
      if (!(e.t <= t + 1e-6)) return;
      if (e.k === 'seek') { S.at = +e.at || 0; base = e.t; }
      else if (e.k === 'pause') { S.at = +e.at || 0; S.paused = true; base = e.t; }
      else if (e.k === 'play') { S.at = +e.at || 0; S.paused = false; S.r = +e.r || 1; base = e.t; }
      else if (e.k === 'rate') { S.at = pos(e.t); base = e.t; S.r = +e.r || 1; }
      else if (e.k === 'draw' && e.i) S.items.push(e.i);
      else if (e.k === 'undo') S.items.pop();
      else if (e.k === 'clear') { const vis = L.rysAt(S.items, pos(e.t)); S.items = S.items.filter(it => vis.indexOf(it) < 0); }
    });
    return { at: pos(t), paused: S.paused, r: S.r, items: S.items };
  };
  /** krótki opis ruchu do listy w panelu: [nazwa ikony z ikony.js albo '', tekst] */
  L.omLabel = e => {
    const tm = s => { s = +s || 0; const m = Math.floor(s / 60), r = s - m * 60; return m + ':' + (r < 10 ? '0' : '') + r.toFixed(1).replace('.', ','); };
    const rt = r => r === 0.25 ? '¼×' : r === 0.5 ? '½×' : '1×', dr = { pen: 'pióro', hl: 'zakreślacz', line: 'linia', arrow: 'strzałka', angle: 'kąt', vert: 'od pionu', circle: 'okrąg', text: 'napis' };
    if (e.k === 'play') return ['play', 'odtwarzanie od ' + tm(e.at) + (e.r && e.r !== 1 ? ', ' + rt(e.r) : '')];
    if (e.k === 'pause') return ['pause', 'pauza na ' + tm(e.at)];
    if (e.k === 'seek') return ['swap', 'przewinięcie do ' + tm(e.at)];
    if (e.k === 'rate') return ['', 'tempo ' + rt(e.r)];
    if (e.k === 'draw') return ['edit', 'rysunek: ' + (dr[e.i && e.i.k] || 'rysunek') + (e.i && e.i.k === 'text' && e.i.s ? ' „' + e.i.s + '”' : '')];
    if (e.k === 'undo') return ['undo', 'cofnięty rysunek'];
    if (e.k === 'clear') return ['trash', 'usunięte rysunki z tej chwili'];
    return ['', e.k];
  };
  /** linia omówienia w komentarzu (OM_KOM w Omowienie.gs) i długość nagrania „m:ss” jak omCzas_ */
  L.OM_KOM = '🎙 Omówienie';
  L.omIs = x => String(x || '').trim().indexOf(L.OM_KOM) === 0;
  L.omTime = s => { s = Math.round(+s || 0); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  /** omówienie z Log.omowienie (tekst JSON) → obiekt {f, dur, mime, at, ev} albo null */
  L.omParse = txt => { if (!txt) return null; let o = txt; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { return null; } }
    return o && o.f && o.dur > 0 ? { f: String(o.f), dur: +o.dur, mime: String(o.mime || 'audio/mp4'), at: String(o.at || ''), ev: Array.isArray(o.ev) ? o.ev : [] } : null; };

  root.TL = L;
  if (typeof module !== 'undefined' && module.exports) module.exports = L;
})(typeof window !== 'undefined' ? window : globalThis);
