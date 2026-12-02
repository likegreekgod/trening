# 2.12.2026 · Serie zapisane z siecią nie znikają po odświeżeniu bez sieci

## Zrobione

- Błąd z nagrania Damiana (test kolejki po #215): serie zapisane z siecią, potem sieć wyłączona i strona odświeżona → „offline – ostatnie dane” i licznik 1/26 zamiast 6/26 (odhaczenia zniknęły; po powrocie sieci wracały, serwer miał wszystko). Przyczyna: bez sieci `load()` rysuje kopię `d_<klucz>` z ostatniego `getData` i dokłada tylko kolejkę; seria wysłana od razu była tylko w pamięci strony. Błąd sprzed #215.
- Skutek dla klienta: puste serie odhaczone drugi raz zapisują propozycję z planu i mogą nadpisać prawdziwe kg / powtórzenia.
- `web/app.js`: lista „wysłane od ostatniego getData” w `qs_<klucz>` (`qsGet`, `qsAdd`, `qsTrim`, `QS_FNS` = logSet, deleteSet, logNote; najwyżej `QS_MAX` 400). Wpis dopisuje udany zapis z `send()` i z wysyłki kolejki (`qPass`). `useData` nakłada najpierw tę listę, potem kolejkę (ta sama pętla, bez nowej logiki). Udane `getData` (`load`, `refreshData`) zostawia tylko zapisy nowsze niż chwila wysłania zapytania.
- Test UI „Serie: zapisane z siecią zostają po odświeżeniu bez sieci; usunięcie też” (na starym kodzie nie przechodzi).
- Do sprawdzenia: z siecią 2–3 serie, tryb samolotowy, pociągnąć stronę w dół → serie dalej odhaczone (nie żółte), licznik bez zmian.

## Ustalenia

- Pozostałe zapisy (dyspozycja, ból, ciało, przesunięcia, zmiany planu) już po udanym zapisie poprawiają kopię `d_` same (`apply…(p, true)`), więc nie trafiają na listę: drugie nałożenie mogłoby je zdublować.
- Wzorzec: „optimistic UI” z trwałym dziennikiem zapisów (outbox + sent log) nakładanym na ostatni zrzut z serwera, aż serwer odda świeże dane.

## Do nauki

- Rusza tylko DANE w telefonie (`web/app.js`: część „kolejka offline” i `useData` / `load`), bez ram wyglądu i bez serwera.
- Pamięć strony (zmienne JS) znika przy odświeżeniu; trwałe jest tylko to, co trafi do `localStorage`. Każdy stan, który ma przetrwać odświeżenie bez sieci, musi tam być.
- Czyszczenie po świeżych danych z „znacznikiem czasu”: usuwamy tylko wpisy starsze niż wysłanie zapytania, bo zapis zrobiony w trakcie pobierania może jeszcze nie być w odpowiedzi.
