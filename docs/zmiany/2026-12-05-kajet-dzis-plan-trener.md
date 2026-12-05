# Kajet w aplikacji klienta: Dziś, Plan, Trener (PR 3 z 4, 5.12.2026)

## Zrobione
- Zakładki na kartce zeszytu wybiera jedna lista `ZS_TABS` w `app.js` (`render` ustawia `body.zs`): Trening z ekranem „Dziś”, Plan, Trener. Postęp i Dyspozycja dojdą w PR 4.
- Dziś: sekcje bez białych kart, oddzielone linią na kartce. „Trening zrobiony” ma pieczątkę ✓ zamiast zielonego kółka, a tytuły są pisane bez wersalików.
- Plan: każdy trening to karteczka z rogiem, tak jak w siatce planu w panelu. Dzisiejszy trening ma kolor fiszki „praca”, a zrobiony kolor fiszki „warsztat”. Karteczka jest jasna w obu motywach.
- Plan: tydzień i blok są tylko w pasku dni. W nagłówku zostaje „Plan” z imieniem, a stała podpowiedź „Dotknij dnia…” zniknęła, bo jest w Pomocy.
- Trener: tygodnie są sekcjami na kartce, a każdy komentarz trenera to żółta karteczka. Nowy komentarz ma rdzawy pasek z lewej.

## Ustalenia
- Kolory karteczek pochodzą z lokalnych zmiennych `--zs-card*` w `web/zeszyt.css`. Karteczka nadpisuje u siebie `--ink`, `--muted` i `--line`, więc tekst w środku jest czytelny także na tablicy.
- Plan przy `prefers-reduced-motion` nie przechyla karteczek.

## Do nauki
- To zmiana EKRANU: rusza tylko `web/zeszyt.css` i dwie linie w `web/app.js`. Ramy (`tokens.css`, `docs/wyglad.md`) zostają bez zmian, bo zasady 5–7 kajetu już opisują karteczki i pieczątkę.
- Przełącznik kajetu dla zakładki jest w jednym miejscu (`ZS_TABS`). Dzięki temu kolejny ekran przenosi się, dopisując jego nazwę i reguły pod `body.zs`.
- Róg karteczki robi `clip-path` (ścina prawy dolny róg), tak samo jak w panelu (`web/kajet.css`). `clip-path` ucina też cień, więc karteczka planu jest bez cienia, a od kartki odróżnia ją kolor.
