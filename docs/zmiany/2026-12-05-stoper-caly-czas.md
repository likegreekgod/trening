# 5.12.2026: stoper na plusie pokazuje cały czas serii

## Zrobione

- Stoper serii na czas po przekroczeniu celu pokazywał dużymi cyframi tylko nadwyżkę („+1:19”), choć do serii zapisywał się cały czas (cel + nadwyżka, np. 45 + 79 = 124 s). Wyglądało to tak, jakby aplikacja zapisała samo „na plusie”.
- Teraz duże cyfry na plusie to cały czas serii („2:04”, ten sam, który pójdzie do zapisu), a nadwyżka jest w podpisie: „cel 45 s ✓ · +1:19 ponad cel”. Kolor `.over`, sygnały i zapis bez zmian.
- Sprawdzone: strony L/P, pauza na plusie, zamknięcie i przeładowanie w trakcie: zapis zawsze = cały czas.

## Do nauki

- Zmiana tylko jednego **ekranu** (pełny ekran stopera `#stfs`), bez ram (`tokens.css`, `wyglad.md`) i bez danych: arkusz, `Log.powt` i `Log.strony` bez zmian.
- Plik: `web/app.js`, funkcja `stwTick` (rysuje cyfry co 200 ms). Czas liczy czysta `stwAt` w `web/lib.js` (`sec` = cały czas, `over` = nadwyżka): poprawka tylko wybiera, którą z tych liczb pokazać, więc logika się nie dubluje.
- Test: `tests/ui.test.js`, „Stoper…”: na plusie sprawdza cyfry 0:50 i podpis „+0:05 ponad cel”.
