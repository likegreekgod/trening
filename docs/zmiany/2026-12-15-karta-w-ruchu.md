# 15.12.2026 Karta w ruchu jak kartka i nowe podkreślenie nazwy ćwiczenia

## Zrobione

- Tryb skupienia, przesunięcie palcem w bok: sąsiednie ćwiczenie, które wychyla się spod spodu, i stara karta odjeżdżająca po „Następne” wyglądają teraz jak kartka zeszytu w spoczynku (bez zaokrąglonych rogów i ramki starej karty). Kopia karty siedzi w ramce `.fx-gl`, a style zeszytu w `web/zeszyt.css` obejmują `:is(#main, .fx-gl)`.
- Kopia jest pod bieżącą kartą (z-index −2 / −1). Wcześniej wychodziła nad nią, bo `#main` ma `view-transition-name` (animacja kartki przy zmianie zakładki), a to robi z niego osobną warstwę.
- Kartka w ruchu jest nieprzezroczysta (tło kartki poszerzone cieniem w bok i w dół, z lekkim cieniem pod spodem), więc sąsiednia nie prześwituje. Pasek kroków `#fx` i przyciski `#fx-nav` mają to samo tło w kropki i zostają nad kartkami.
- Nazwa otwartego ćwiczenia: kreska akcentu 3 px tylko pod tekstem nazwy (przy dwóch liniach pod każdą), bez czerwonego paska z lewej i bez linii przez całą szerokość. Ciemny motyw: kreda `--chalk-title`.
- Przy okazji: `web/trener.css` pasek głośności omówienia (`.om .omlv i`) na `var(--t-1)`: #269 (tokeny ruchu) i #272 (omówienie) scalone razem dawały czerwony test „czasy ruchu” na `main`.
- Sprawdzić na telefonie: Trening w trybie skupienia, przesunięcie w bok powoli (sąsiednia karta pod spodem) i do końca, jasny i ciemny motyw.

## Ustalenia

- Damian wybrał wariant 1 z trzech (szkic `/mnt/project-files/podkreslenie-nazwy-szkic/`: 1 kreska pod samą nazwą, 2 podwójnie, 3 cienka szara linia). Dawny czerwony margines tworzył z linią narożnik i nie pasował.

## Do nauki

- Zmiana EKRANU (Trening w trybie skupienia) w stylach zeszytu `web/zeszyt.css` i w jednej funkcji `fxGhost` w `web/app.js`; ram (`tokens.css`) nie rusza, poza komentarzem o warstwach kopii.
- Lekcja: selektor `#main .card` działa tylko na elementy w środku `#main`. Kopia wstawiona do `body` go nie łapie, dlatego wyglądała inaczej. Rozwiązanie: ramka z klasą i `:is(#main, .fx-gl)` zamiast kopiowania reguł.
- Druga lekcja: `z-index` porównuje się tylko w tej samej „warstwie” (stacking context). `view-transition-name`, `transform` czy `opacity < 1` tworzą nową warstwę, więc `z-index: 3` w środku `#main` nie wygra z `z-index: 1` poza nim.
- `docs/wyglad.md` zasada 12 opisuje nowe podkreślenie.
