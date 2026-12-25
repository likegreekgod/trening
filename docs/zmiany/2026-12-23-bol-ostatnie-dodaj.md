# 23.12.2026 · Dyspozycja: „Ból / napięcie” krótko, z pytaniem „Jak dziś?”

## Zrobione

- Bez bólu sekcja to jeden przycisk „+ Dodaj miejsce”. Pod nim lista: miejsce w wierszu, strony w kolumnach „Lewa” i „Prawa”, na końcu „Inne miejsce”. Ocena otwiera się od razu pod wybranym wierszem.
- „Jak dziś?”: miejsce, które bolało w ostatnich 14 dniach, ma przyciski „Nie boli” (zapis 0/10), „Tak samo” (ta sama ocena i okoliczność) i „Zmień” (ocena z poprzednimi wartościami do poprawy). Najwyżej 4 miejsca, najnowsze na górze.
- „Zapisane dziś” widać od razu, starsze wpisy są zwinięte w „Ostatnie 14 dni · n wpisów”.
- Odstępy na ekranie Dyspozycja: opis nie klei się do tytułu sekcji ani do „Zapisz dyspozycję”, skale 1–7 są równo z tekstem.
- Pomoc pod ? i „Co nowego”.
- Do sprawdzenia: na telefonie zapisać ból, następnego dnia dotknąć „Tak samo” i „Nie boli”.

## Ustalenia

- Wariant 4 z czterech (1 lista, 2 kafelki, 3 sylwetka), wybór Damiana 23.12; szkice `/mnt/project-files/bol-napiecie-szkic/`.
- Pytanie znika, gdy miejsce ma dziś wpis albo ostatnio miało 0/10.
- „Nie boli” i „Tak samo” zapisują od razu, bez „Zapisz”. Pomyłkę cofa kosz w „Zapisane dziś”.
- Arkusz i API bez zmian: te same `saveStan` / `deleteStan`.
- Ból wpisany na końcu treningu (`Sesje.bol`) nie trafia do „Jak dziś?”, bo to osobne dane.

## Do nauki

- Zmiana rusza **ekran** (`web/app.js` `renderStan`, `web/app.css`, `web/zeszyt.css`) i małą **logikę** w `web/lib.js` (`stanAsk`). Bez nowych tokenów.
- Decyzja „o co zapytać” to czysta funkcja: dostaje wpisy i datę, zwraca listę. Dlatego da się ją sprawdzić testem bez przeglądarki.
- Dawne przyciski układał `flex-wrap` według długości napisu, więc każdy rząd wychodził inaczej. `grid` ze stałymi kolumnami trzyma je w jednej linii.
