# 28.12 „Nowe w aplikacji” i ostrzeżenia jako wpis z kreską

## Zrobione
- Karta „Nowe w aplikacji” (`.nw`, ekran Dziś i Pomoc) w stylu Dyspozycji: bez ramki, cienia i wersalików, kreska z lewej, tytuł kredą w ciemnym motywie, „Rozumiem” jako cichy przycisk. Wpis ma kreskę kartki nad sobą, więc nie styka się już z linią nad „Ten tydzień”.
- Ten sam wzór dla „Nie wszystko zapisane” (`.s-warn`), uwagi o Samsung Internet (`.sbnote`) i banera dyspozycji na Treningu (`.ready`, kreska w kolorze poziomu).
- `docs/wyglad.md` „Wpis z kreską”, przykład w `web/styl.html`.

## Ustalenia
- Damian 28.12: powiadomienia mają wyglądać jak reszta zeszytu (np. Dyspozycja), nie generycznie. Z trzech wariantów (A wpis z kreską, B sekcja z pieczątką „nowe”, C wklejka z rogiem) wybrał A. Szkic: `/mnt/project-files/nowe-w-aplikacji-szkic/`.

## Do nauki
- Warstwa: EKRAN (sam CSS), bez zmian w ramach (`web/tokens.css`) i bez logiki.
- Wszystko w `web/zeszyt.css` pod `body.zs`: zeszyt nakłada się na stary wygląd z `web/app.css`, więc stare reguły zostają dla miejsc poza zeszytem.
- Jedna reguła dla czterech klas zamiast czterech podobnych: tak samo wyglądające rzeczy mają jeden zapis, różni je tylko kolor kreski.
