// Jeden zestaw ikon aplikacji, panelu trenera i widoku pary (PR 8 przeglądu po #195, W4; szkic zaakceptowany 2.12).
// Siatka 24 px, kreska 2 px, kwadratowe końce, kolor z tekstu (currentColor). ik('nazwa') = znacznik <svg class="ik">,
// rozmiar 1.2em (styl w app.css / trener.css / para.css), więc ikona rośnie z napisem obok. Ikona zawsze aria-hidden:
// znaczenie niesie napis albo aria-label przycisku. Nowa ikona tylko tutaj; test „ikony” pilnuje, żeby w szablonach
// nie wracały znaki, które ten zestaw zastąpił (✎ ⏱ ⛓ ⧉ ⇄ …). Zostają znakami: ✓ i ✕ stanu serii, światła, ▲ ▼ przy liczbach.
(function(){
  const F = '<g fill="currentColor" stroke="none">', G = '</g>';
  const P = {
    // akcje
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    more: F + '<circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/>' + G,
    kebab: F + '<circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/>' + G,
    grip: F + '<circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/>' + G,
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    addsq: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    skip: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>',
    swap: '<path d="M4 8h15M15 4l4 4-4 4"/><path d="M20 16H5M9 12l-4 4 4 4"/>',
    link: '<path d="M9.5 14.5l5-5"/><path d="M11 6.5l1.8-1.8a3.8 3.8 0 015.5 5.5L16.5 12"/><path d="M13 17.5l-1.8 1.8a3.8 3.8 0 01-5.5-5.5L7.5 12"/>',
    copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5"/><path d="M15.5 8.5V4H4v11.5h4.5"/>',
    share: '<path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
    again: '<path d="M4 4v6h6"/><path d="M5.6 15A7.5 7.5 0 107 7.5L4 10"/>',
    reply: '<path d="M10 6l-6 6 6 6"/><path d="M4 12h9a7 7 0 017 7"/>',
    order: '<path d="M8 20V4M4 8l4-4 4 4M16 4v16M12 16l4 4 4-4"/>',
    // trening
    how: '<circle cx="12" cy="12" r="9.5"/>' + F + '<path d="M10 8l6 4-6 4z"/>' + G,
    play: F + '<path d="M8 5v14l11-7z"/>' + G,
    pause: F + '<path d="M7 5h3v14H7zM14 5h3v14h-3z"/>' + G,
    stop: F + '<path d="M6 6h12v12H6z"/>' + G,
    timer: '<circle cx="12" cy="13" r="7.5"/><path d="M12 13V9M9.5 2.5h5M18.5 6.5l1.5-1.5"/>',
    easier: '<path d="M6 6l6 6 6-6M6 12l6 6 6-6"/>',
    star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
    cam: '<path d="M3 7h12v10H3zM15 10l6-3v10l-6-3"/>',
    lock: '<rect x="5" y="11" width="14" height="9"/><path d="M8 11V8a4 4 0 018 0v3"/>',
    eye: '<path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>',
    pair: '<circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="9" r="2.5"/><path d="M3 20a5.5 5.5 0 0111 0M14.5 20a4.5 4.5 0 016.5-4"/>',
    body: '<circle cx="12" cy="4.5" r="2"/><path d="M12 7v6M7 10h10M12 13l-4 7M12 13l4 7"/>',
    sound: '<path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21M9 21h6"/>',
    // poruszanie
    prev: '<path d="M15 5l-7 7 7 7"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    prev2: '<path d="M12 5l-7 7 7 7M19 5l-7 7 7 7"/>',
    next2: '<path d="M12 5l7 7-7 7M5 5l7 7-7 7"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    collapse: '<path d="M5 15l7-7 7 7"/>',
    list: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    focus: '<rect x="5" y="4" width="14" height="16"/><path d="M9 9h6M9 13h6"/>',
    full: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    side: '<rect x="3" y="5" width="8" height="14"/><rect x="13" y="5" width="8" height="14"/>',
    tabs: '<path d="M3 9h7V5h6v4h5v10H3z"/>',
    // pliki i reszta
    cal: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    caladd: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/>',
    chart: '<path d="M4 4v16h16"/><path d="M7 15l4-4 3 3 6-6"/>',
    photo: '<rect x="3" y="4.5" width="18" height="15"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="1.5"/>',
    upload: '<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
    download: '<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>',
    folder: '<path d="M3 5.5h6l2 2.5h10v11H3z"/>',
    mail: '<rect x="3" y="5" width="18" height="14"/><path d="M3 6l9 7 9-7"/>',
    warn: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5"/>' + F + '<circle cx="12" cy="17.3" r="1"/>' + G,
    ai: F + '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>' + G + '<path d="M18.5 16v4M16.5 18h4"/>'
  };
  const ik = (n, cls) => {
    if (!P[n]) throw new Error('ik: nie ma ikony „' + n + '”');
    return '<svg class="ik' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square" stroke-linejoin="miter">' + P[n] + '</svg>';
  };
  ik.names = Object.keys(P);
  if (typeof window !== 'undefined') window.ik = ik;
  if (typeof module !== 'undefined') module.exports = ik;
})();
