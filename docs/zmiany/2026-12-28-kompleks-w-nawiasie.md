# 28.12.2026 · Kompleks w nawiasie: (5+5) zamiast 10

## Zrobione

- W kompleksie („Clean + Power Jerk”) seria pokazuje powtórzenia każdego ćwiczenia: „(5+5)”, a nie sumę 10. Działa dla dowolnej liczby ćwiczeń i dla rund bez odkładania w jednej serii: „(1+1+1)×3”.
- Dotknięcie nawiasu otwiera pod serią okienko z − / + dla każdego ćwiczenia i „Rundy w serii”. Tak samo w superserii na pełnym ekranie.
- Nawias jest też w recepcie, „Ostatnio”, Historii, rekordach, w panelu, w Claude, w porannym mailu i w podglądzie dla Claude. Propozycja rozgrzewki w kompleksie też ma układ.
- Plan i własny trening przyjmują „(1+1+1)x3”. Do tej pory taki zapis był źle liczony.
- Claude: `zapisz_serie`, `prowadzony_start`, `prowadzony_cwiczenie` i `dopisz_wykonane` przyjmują `powt` „5+5” i „(1+1+1)x3”.
- Do sprawdzenia na telefonie: (5+5) w kompleksie, zmiana na rundy, stara seria „10” i „Gotowe”.

## Ustalenia

- Log ma nową kolumnę na końcu: `uklad`. `powt` dalej trzyma sumę, więc tonaż, e1RM i rekordy się nie zmieniają.
- Stare serie: układ znamy na pewno tylko wtedy, gdy suma równa się planowi (2 przy „1+1”). Inna suma zostaje liczbą, bo 10 to (5+5) albo (1+1)×5. Dotknięcie proponuje podział po równo, zapis dopiero po „Gotowe” albo − / +.
- Gdy ktoś zmieni samą liczbę (np. stara wersja aplikacji), układ przestaje się zgadzać z sumą i aplikacja pokazuje liczbę.
- Zapisana seria zapisuje się raz po kilku dotknięciach (0,7 s przerwy albo „Gotowe”).
- Odrzucone: wpisywanie „5+5” z klawiatury (na telefonie nie ma plusa na klawiaturze z cyframi).
- Szkic i zrzuty: `/mnt/project-files/kompleks-szkic/`.

## Do nauki

- Rusza **ekran** (`web/app.js`, `web/app.css`) i **dane** (`apps-script/Code.gs`: kolumna `uklad`, `web/lib.js`: `cxParse`, `setReps`). Bez nowych tokenów.
- Dlaczego osobna kolumna, a nie „(5+5)” w `powt`: wszystkie obliczenia czytają `powt` jako liczbę. Suma zostaje tam, gdzie była, a obok leży to, co ma zobaczyć człowiek.
- Nowa kolumna zawsze na końcu, bo skrypt pisze do arkusza po numerach kolumn. Wstawiona w środek przesunęłaby stare wiersze.
- Zanim pokażemy układ, sprawdzamy, czy jego suma zgadza się z `powt`. Dwie informacje o tym samym mogą się rozjechać, więc jedna z nich (liczba) zawsze wygrywa.
