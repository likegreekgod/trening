# Test „wnioski trenera przy filmie” bez wyścigu (3.12)

## Zrobione
- Test panelu „prywatne wnioski trenera przy filmie” czeka na wczytany film (`#kf-ins` aktywny), zanim wpisze komentarz.

## Ustalenia
- Raz padł przy pełnym `npm test` (pole komentarza puste). Przyczyna jak w #231: po wczytaniu filmu okno się przerysowuje i gubi wpisany tekst. Aplikacji nie zmieniamy, bo trener wpisuje komentarz po obejrzeniu filmu.

## Do nauki
- Rodzaj zmiany: tylko TEST (`tests/trener.test.js`), bez zmian w `web/`.
- Zasada: w teście okna filmu najpierw poczekaj, aż film się wczyta, potem wpisuj.
