/* Zwierzak klienta (26.12.2026, docs/wyglad.md „Zwierzak”): rysunek i krótka pętla ruchu w oknie „Trening zrobiony” i przy pierwszym ładowaniu.
   Najpierw zawsze nieruchomy rysunek (webp), potem w jego miejscu film mp4 bez dźwięku.
   Film nie rusza przy prefers-reduced-motion, bez sieci i gdy telefon nie pozwala na odtwarzanie (np. oszczędzanie baterii): zostaje rysunek.
   Film jest dwa razy wyższy niż obraz: górna połowa to kolor, dolna to maska (jasne = widać), bo mp4 nie zna przezroczystości,
   a iPhone i Android nie mają wspólnego formatu filmu z przezroczystością. Klatki składa płótno, więc zwierzak nie ma tła w żadnym motywie.
   Pliki web/img/<zwierzak>-<forma 3 cyfry>-<ruch>.webp / .mp4. Formę i ruchy liczy lib (petForm, petMoves).
   sw.js trzyma je w osobnej pamięci, która zostaje po nowej wersji aplikacji (raz pobrany plik się nie zmienia). */
(function (W) {
  'use strict';
  const q = s => { try { return matchMedia(s).matches; } catch (e) { return false; } };
  const LAP = 4000;                                    // po tylu ms kończy się bieżąca pętla i wchodzi następny ruch
  const MOVES = ['przysiad', 'martwy-ciag', 'wyciskanie', 'wioslowanie', 'guma', 'taniec'];
  const src = (form, k) => 'img/mis-' + String(form).padStart(3, '0') + '-' + k;
  /** rysunek jako HTML; form = próg formy (1, 5, 10 …), moves = ruchy po kolei, bez ruchu od razu taniec, jeśli jest */
  const html = (form, moves) => {
    const k = q('(prefers-reduced-motion: reduce)') && moves.includes('taniec') ? 'taniec' : moves[0];
    return `<span class="zwk" data-form="${form}" data-moves="${moves.join(' ')}" aria-hidden="true"><img src="${src(form, k)}.webp" alt="" width="240" height="255"></span>`;
  };
  /* film w całości jako blob: Safari pyta o film kawałkami (Range), a service worker oddaje z pamięci tylko cały plik */
  const clip = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.blob(); }).then(b => new Promise((res, rej) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = URL.createObjectURL(b);
    v.onloadeddata = () => res(v); v.onerror = () => { URL.revokeObjectURL(v.src); rej(new Error(u)); };
  }));
  /** rysuje klatki filmu na płótnie: kolor z górnej połowy, przezroczystość z dolnej; koniec, gdy film się zatrzyma */
  function paint(v, cv) {
    const w = cv.width = v.videoWidth, h = cv.height = v.videoHeight >> 1, out = cv.getContext('2d');
    const buf = document.createElement('canvas'); buf.width = w; buf.height = h * 2;
    const b = buf.getContext('2d', { willReadFrequently: true }), next = f => v.requestVideoFrameCallback ? v.requestVideoFrameCallback(f) : requestAnimationFrame(f);
    const frame = () => {
      if (!v.isConnected) return;
      b.drawImage(v, 0, 0, w, h * 2);
      const img = b.getImageData(0, 0, w, h), px = img.data, m = b.getImageData(0, h, w, h).data;
      for (let i = 0; i < px.length; i += 4) { const a = m[i]; px[i + 3] = a < 8 ? 0 : a > 247 ? 255 : a; }   // kompresja nie oddaje czystej czerni i bieli
      out.putImageData(img, 0, 0);
      next(frame);
    };
    frame();
  }
  /** podmienia rysunek w root na film (ruchy po kolei, ostatni w pętli); bez skutku, gdy film nie może grać */
  function play(root) {
    const el = root && root.querySelector('.zwk'); if (!el || el.dataset.on) return;
    el.dataset.on = '1';
    const img = el.querySelector('img'), gone = () => { el.hidden = true; };   // rysunku nie ma w pamięci ani w sieci: puste miejsce zamiast ikony błędu
    if (img.complete && !img.naturalWidth) gone(); else img.onerror = gone;
    if (q('(prefers-reduced-motion: reduce)')) return;
    const cv = document.createElement('canvas'), free = v => { v.pause(); URL.revokeObjectURL(v.src); v.remove(); };
    Promise.all(el.dataset.moves.split(' ').map(k => clip(src(el.dataset.form, k) + '.mp4'))).then(vs => {
      const show = i => {
        const v = vs[i]; if (!el.isConnected) return vs.forEach(free);
        v.loop = true; el.appendChild(v);
        return v.play().then(() => {
          if (!cv.isConnected) el.appendChild(cv);
          paint(v, cv); el.hidden = false; el.classList.add('on'); if (i) free(vs[i - 1]);
          if (i + 1 < vs.length) { setTimeout(() => { v.loop = false; }, LAP); v.onended = () => show(i + 1); }
        });
      };
      return show(0);
    }).catch(() => { el.classList.remove('on'); cv.remove(); el.querySelectorAll('video').forEach(free); });
  }
  const WARM = {};
  /** rysunki formy do pamięci telefonu, żeby okno po treningu miało zwierzaka także bez sieci (raz na otwarcie aplikacji) */
  const warm = form => { if (WARM[form]) return; WARM[form] = 1; MOVES.forEach(k => fetch(src(form, k) + '.webp').catch(() => { WARM[form] = 0; })); };
  W.ZWIERZAK = { html, play, warm };
})(window);
