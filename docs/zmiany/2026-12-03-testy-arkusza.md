# 3.12.2026 – testy odczytu i zapisu arkusza

## Zrobione

- Nowy plik `tests/arkusz.test.js` (8 testów, ok. 0,3 s, idzie w `npm test` i `npm run test:code`): prawdziwe funkcje API serwera na atrapie Arkuszy, a nie tylko ich czyste środki. Punkt 3 przeglądu testów (`/mnt/project-files/testy-przeglad/raport.md`).
  - `getData` klienta PRO: ustawienia z Klientów (ból, dod_serie, zamiana, skala RIR, edycja, ciało, sufit_kg, przeczytane komentarze), plan bez usuniętych ćwiczeń (te w `removed`), „6-8” zamienione przez Arkusze w datę wraca jako zakres, kg „BW” zostaje tekstem, film i partie z bazy ćwiczeń, notatka trenera wycięta, Bloki tylko „dla_klienta”.
  - `getData` PROSTY, zły / pusty / nieaktywny klucz = „Brak dostępu”, w danych jednego klienta nie ma nic od drugiego, „Mój trening” trenera dostaje `cfg.coach`.
  - `getData` w „Prowadź”: notatka trenera jest, cfg trenera, szablony.
  - `logSet` → `getData`: każda kolumna serii wraca, a pola, które telefon nakłada z `qs_` i kolejki (`useData` w `web/app.js`), są kolumnami Logu i mają te same wartości co z serwera. Test czyta to nakładanie wprost z `app.js`, więc zmiana nazwy kolumny po jednej stronie go wywróci.
  - Kolejka offline: ta sama seria i sesja wysłane drugi raz = jeden wiersz; poprawka serii nie kasuje komentarza ani notatki trenera; kolejność „dodaj → usuń → dodaj” daje jedną serię z ostatnim ciężarem; ponowne `deleteSet` nic nie psuje.
  - `deleteSet` usuwa tylko tę serię tego klienta; zapisy ze złym albo nieaktywnym kluczem nie zmieniają arkusza.
  - `editPlan` „zamień na stałe”: zrobiony i bieżący tydzień bez zmian, kolejny niezrobiony z nową nazwą i dopiskiem; klient bez „edycja” dostaje odmowę.
- Atrapa Arkuszy `fakeSheets` przeniesiona z `tests/code.test.js` do `tests/fake-sheets.js` (bez zmian w działaniu) razem z `wire()`, który podłącza do piaskownicy usługi Google (blokada, data lokalna, CacheService, PropertiesService).
- Bez zmian w aplikacji i na serwerze. Błędów nie znalazłem; sprawdziłem, że testy łapią celowo wprowadzone błędy (notatka trenera u klienta, seria dopisywana zamiast poprawiana, nieaktywny klient wpuszczony, rozjazd nakładania w telefonie).

## Ustalenia

- Testy „przez arkusz” w osobnym pliku zamiast w `code.test.js` (3 800 linii): `node --test` uruchamia pliki równolegle, a równoległe PR-y rzadziej zmieniają ten sam plik.
- Data w komórce w teście musi pochodzić z piaskownicy (`SDate`), bo `instanceof Date` w kodzie serwera nie rozpozna daty z Node.

## Do nauki

- Zmiana rusza tylko **testy** (`tests/`), nie ramy ani ekrany i nie logikę.
- Testy czystych funkcji sprawdzają „rachunek”, a testy przez atrapę arkusza sprawdzają „okablowanie”: która kolumna jest czytana, co trafia do którego wiersza. Błąd w okablowaniu (np. literówka w nazwie kolumny) przeszedłby testy czystych funkcji.
- Atrapa (`tests/fake-sheets.js`) udaje tylko te metody Arkuszy, których używa kod. Gdy nowa funkcja serwera woła inną metodę, test od razu to pokaże i atrapę trzeba uzupełnić.
