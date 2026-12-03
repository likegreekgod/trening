# 2.12.2026 · Test „ta sama uwaga do kilku serii” czeka na stan, nie na szczęście

## Zrobione

- Test panelu „ta sama uwaga do kilku serii, „Jak w serii N” …” raz nie przeszedł w GitHub CI (2.12, przy PR #214, pierwsze podejście: `waitForSelector('#kf-likebox')` 30 s, potem ponowienie przeszło). Kod aplikacji bez zmian, poprawka tylko w `tests/trener.test.js`.
- Przyczyna: po zmianie filmu strzałką ‹ › `filmLoad` przerysowuje całe okno jeszcze raz, gdy Dysk odpowie (rozmiar, potem plik). Test klikał ‹ i od razu ›; jeśli przerysowanie wypadło między wciśnięciem a puszczeniem przycisku, przeglądarka nie zgłasza kliknięcia (wciśnięty stary przycisk, puszczony nowy), więc okno zostawało przy serii 3 i karta „Seria 3 ma już uwagę” nigdy się nie pojawiała. Na szybkim komputerze Dysk z atrapy odpowiada przed kliknięciem, na wolniejszym CI nie zawsze.
- Nowe pomocnicze `vReady(p, seria)` i `vGo(p, ±1, seria)`: przed kliknięciem strzałki czekają, aż film jest wczytany (`#pvv`, nic już nie przerysuje okna), a po kliknięciu, aż nagłówek okna pokaże właściwą serię z jej filmem. Tak samo na początku testu, zanim test kliknie „Zapisz też do innych serii”.

## Ustalenia

- Bez dodawania `waitForTimeout` ani dłuższych limitów: test czeka na warunek w stronie (wzorzec Playwright „web-first”: czekaj na stan, nie na czas; dokumentacja Playwright „Auto-waiting” i „Actionability”).
- Klient tego nie odczuje: człowiek nie klika dwa razy w ciągu kilku milisekund, a po zgubionym kliknięciu po prostu klika jeszcze raz. Dlatego bez zmian w `web/trener.js`.

## Do nauki

- Rusza tylko TESTY (`tests/trener.test.js`), ani ram wyglądu, ani ekranu, ani danych.
- „Zawodny test” (flaky) to zwykle wyścig: test robi krok, zanim strona skończyła poprzedni. Lekarstwo to czekanie na widoczny skutek poprzedniego kroku, a nie `sleep`.
- Kliknięcie to dwa zdarzenia (wciśnięcie i puszczenie). Jeśli w międzyczasie strona podmieni przycisk na nowy, kliknięcia nie ma, choć Playwright zgłosi, że kliknął.
