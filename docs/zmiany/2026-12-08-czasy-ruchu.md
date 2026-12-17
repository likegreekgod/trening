# 8.12.2026 · Czasy ruchu w tokens.css (post IG „Motion is not 1 second”)

## Zrobione
- `web/tokens.css`: cztery czasy ruchu `--t-1` 100 ms, `--t-2` 200 ms, `--t-3` 300 ms, `--t-4` 400 ms i krzywe `--e-out` (wejście), `--e-in` (wyjście), `--e-io`.
- Przełożenie kartki przy zmianie zakładki (`web/zeszyt.css`): 500 ms → 300 ms. Fiszki menu 380 → 400 ms.
- Górny pasek chowa się z krzywą wyjścia (`--e-in`), wraca z krzywą wejścia. Tło ikony w dolnym menu i przełącznik w panelu 150 → 100 ms; paski postępu w panelu 150 → 200 ms.
- Reszta (zwijanie karty, strzałka, paski postępu, karta w trybie skupienia 380 → 400 ms, powrót karty 220 → 200 ms) na zmiennych bez zmiany odczucia. W `app.js` czasy czytają `ms()` / `tok()`.
- `docs/wyglad.md` sekcja „Ruch”, przykład w `web/styl.html`, test „czasy ruchu” w `tests/ui.test.js`.
- Do sprawdzenia: zmiana zakładki na telefonie (kartka szybsza), chowanie nagłówka przy przewijaniu, przesuwanie kart w trybie skupienia.

## Ustalenia
- Bez zmian: animacja otwarcia (znak marki, `L.INTRO`), sygnały (mignięcie, pulsowanie zakładki w parze, pasek „Wczytuję” w panelu, drgnięcie okna, „pyknięcie” ✓, ponaglenie pola) i okno `#sheet` bez animacji (na treningu liczy się szybkość).
- Krzywa łuku kart w trybie skupienia zostaje własna (strojona do obrotu), czas z `--t-4`.

## Do nauki
- To zmiana **RAM** (`web/tokens.css`, `docs/wyglad.md`, `web/styl.html`), dlatego najpierw był szkic, potem osobny PR.
- Ekrany (`app.css`, `zeszyt.css`, `trener.css`, `app.js`) tylko odwołują się do zmiennych: zmiana czasu w przyszłości = jedna linia w `tokens.css`.
- JS nie widzi zmiennych CSS sam z siebie, więc `ms('--t-2', 200)` czyta je przez `getComputedStyle` (druga liczba to zapas, gdyby zmiennej nie było).
- Test „czasy ruchu” przerywa, gdy ktoś wpisze czas liczbą albo ruch dłuższy niż 500 ms: reguła pilnuje się sama.
