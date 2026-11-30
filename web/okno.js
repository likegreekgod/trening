/* Blokada przewijania strony pod otwartym oknem (30.11, docs/zmiany/2026-11-30-blokada-przewijania.md), wspólna dla aplikacji i panelu.
   Objaw: przesuwanie palcem w oknie (albo obok niego, na przyciemnionym tle) przewijało też stronę pod spodem.
   iOS Safari, zwłaszcza aplikacja z ekranu głównego, nie zawsze respektuje overflow:hidden na <body>, a overscroll-behavior
   działa tylko w elemencie, który ma co przewijać. Dlatego sprawdzony wzorzec (body-scroll-lock, Webflow „iOS Safari fix”):
   <body> dostaje position:fixed z top = −scrollY, więc strona stoi w tym samym miejscu, a po zamknięciu ostatniego okna
   wraca na tę samą pozycję (scrollTo). Okna samo przewijają się dalej (overflow:auto + overscroll-behavior:contain w CSS).
   scrollLockWatch(sel) = które elementy są „otwartym oknem” na tej stronie; stan liczy scrollLockSync() z tego, co widać
   w dokumencie, więc nie ma licznika do rozjechania. Obserwator zmian w <body> to bezpiecznik dla miejsc, które nie wołają
   scrollLockSync() same; wołaj ją od razu, gdy zaraz potem przewijasz stronę (np. scrollTo po zmianie adresu). */
(() => {
  let SEL = '', Y = null;
  const open = () => !!SEL && [...document.querySelectorAll(SEL)].some(el => el.getClientRects().length > 0);
  function scrollLockSync(){
    const on = open(), b = document.body; if (!b || on === (Y !== null)) return;
    const h = document.documentElement;
    if (on) {
      Y = window.scrollY;
      h.classList.add('scroll-lock');
      Object.assign(b.style, { position: 'fixed', top: -Y + 'px', left: '0', right: '0', width: '100%' });
    } else {
      const y = Y; Y = null;
      Object.assign(b.style, { position: '', top: '', left: '', right: '', width: '' });
      h.classList.remove('scroll-lock');
      window.scrollTo(0, y);
    }
  }
  let queued = false;
  const later = () => { if (queued) return; queued = true; queueMicrotask(() => { queued = false; scrollLockSync(); }); };
  function scrollLockWatch(sel){
    SEL = sel;
    new MutationObserver(later).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    window.addEventListener('resize', later);   // okno filmów w panelu jest oknem tylko od 761 px
    scrollLockSync();
  }
  window.scrollLockSync = scrollLockSync;
  window.scrollLockWatch = scrollLockWatch;
  window.scrollLocked = () => Y !== null;
})();
