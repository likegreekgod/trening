/* Ryś klienta (23.12.2026, docs/wyglad.md „Ryś”): rysunek i krótka pętla ruchu w oknie „Trening zrobiony” i przy pierwszym ładowaniu.
   Najpierw zawsze nieruchomy rysunek (webp, w SHELL sw.js, działa bez sieci), potem w jego miejscu film mp4 bez dźwięku.
   Film nie rusza przy prefers-reduced-motion, bez sieci i gdy telefon nie pozwala na odtwarzanie (np. oszczędzanie baterii): zostaje rysunek.
   Pliki web/img/rys-<ruch>-<motyw>.webp / .mp4, ruch: dol (przysiad), gora (wyciskanie), taniec (świętowanie). */
(function (W) {
  'use strict';
  const q = s => { try { return matchMedia(s).matches; } catch (e) { return false; } };
  const LAP = 3500;                                    // po tylu ms kończy się bieżąca pętla i wchodzi następny ruch
  const src = (k, dark) => 'img/rys-' + k + '-' + (dark ? 'ciemny' : 'jasny');
  /** rysunek jako HTML; moves = ruchy po kolei, bez ruchu od razu świętowanie, jeśli jest */
  const html = moves => {
    const k = q('(prefers-reduced-motion: reduce)') && moves.includes('taniec') ? 'taniec' : moves[0];
    return `<span class="rys" data-rys="${moves.join(' ')}" aria-hidden="true"><picture><source media="(prefers-color-scheme: dark)" srcset="${src(k, true)}.webp"><img src="${src(k, false)}.webp" alt="" width="205" height="240"></picture></span>`;
  };
  /* film w całości jako blob: Safari pyta o film kawałkami (Range), a service worker oddaje z pamięci tylko cały plik */
  const clip = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.blob(); }).then(b => new Promise((res, rej) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto'; v.src = URL.createObjectURL(b);
    v.onloadeddata = () => res(v); v.onerror = () => { URL.revokeObjectURL(v.src); rej(new Error(u)); };
  }));
  /** podmienia rysunek w root na film (ruchy po kolei, ostatni w pętli); bez skutku, gdy film nie może grać */
  function play(root) {
    const el = root && root.querySelector('.rys'); if (!el || el.dataset.on || q('(prefers-reduced-motion: reduce)')) return;
    el.dataset.on = '1';
    const dark = q('(prefers-color-scheme: dark)'), free = v => { v.pause(); URL.revokeObjectURL(v.src); v.remove(); };
    Promise.all(el.dataset.rys.split(' ').map(k => clip(src(k, dark) + '.mp4'))).then(vs => {
      const show = i => {
        const v = vs[i]; if (!el.isConnected) return vs.forEach(free);
        v.loop = true; el.appendChild(v);
        return v.play().then(() => {
          el.classList.add('on'); if (i) free(vs[i - 1]);
          if (i + 1 < vs.length) { setTimeout(() => { v.loop = false; }, LAP); v.onended = () => show(i + 1); }
        });
      };
      return show(0);
    }).catch(() => { el.classList.remove('on'); el.querySelectorAll('video').forEach(free); });
  }
  W.RYSIEK = { html, play };
})(window);
