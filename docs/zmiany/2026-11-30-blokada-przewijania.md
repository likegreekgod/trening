# 30.11.2026 – strona pod okienkiem już się nie przewija

## Zrobione

- Zgłoszenie Damiana: przesuwanie palcem w okienku (albo obok niego, na przyciemnionym tle) przewijało też stronę pod spodem. Dotyczyło aplikacji klienta i panelu, najbardziej iPhone / iPad w Safari i aplikacji z ekranu głównego.
- Jedna wspólna funkcja w nowym pliku `web/okno.js` (aplikacja i panel, w `SHELL` `sw.js`): `scrollLockWatch(sel)` mówi, co na danej stronie jest okienkiem, `scrollLockSync()` sprawdza, czy któreś jest widoczne, i wtedy `<body>` dostaje `position: fixed` z `top = −scrollY` (strona stoi w tym samym miejscu), a po zamknięciu ostatniego okienka wraca na tę samą pozycję. Bezpiecznik: obserwator zmian w `<body>` (okno otwarte w miejscu, które nie woła funkcji samo).
  - Aplikacja: `#sheet` (wszystkie okna od dołu), EMOM `#emfs`, stoper `#stfs`, ekran powitalny `#wel`.
  - Panel: okno jednostki `#kw`, film w oknie (`.vids.open .vwin`, od 761 px), odtwarzacz na pełnym ekranie `.pv.fs`.
  - CSS: `overscroll-behavior: contain` na okienkach i tle, żeby przewinięcie do końca okienka nie przechodziło dalej.
  - Nagłówek aplikacji nie przełącza się przy otwarciu i zamknięciu okienka (`scrollLocked()` w nasłuchu przewijania), panel po zmianie adresu najpierw zdejmuje blokadę, potem przewija na górę.
- Testy: `okno: strona pod spodem stoi…` (`tests/ui.test.js`), blokada przy oknie jednostki w teście kalendarza panelu.
- Do sprawdzenia przez Damiana: iPhone z ikony na ekranie głównym → Trening → „⋯” albo Talerze, przesunięcie palcem w okienku i na tle; po zamknięciu strona w tym samym miejscu. iPad: panel → Kalendarz → okno jednostki.

## Ustalenia

- Wzorzec `position: fixed` + `top: −scrollY` (body-scroll-lock, Webflow „iOS Safari fix”) zamiast samego `overflow: hidden` na `<body>`, bo iOS w aplikacji z ekranu głównego nie zawsze go respektuje, a `overscroll-behavior` działa tylko w elemencie, który ma co przewijać (np. krótkie okienko albo tło). Poradnik Chrome odradza blokowanie `<body>`, ale nie obejmuje iOS; skutek uboczny: przypięte elementy pod przyciemnionym tłem (nagłówek, przypięta nazwa ćwiczenia) chowają się na czas otwarcia okienka.
- Bez zmiany zachowania zapisu: dotknięcie obok okienka dalej je zamyka bez zapisu (decyzja Damiana w toku, osobna zmiana).
