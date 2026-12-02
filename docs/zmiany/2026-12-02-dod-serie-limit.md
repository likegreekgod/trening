# 2.12.2026 – limit serii dodatkowych znów działa (SRV-01 z pilotażu Antigravity)

## Zrobione

- Błąd od 29.11 (PR #182, `dopisz_wykonane`): `clientData_` w `apps-script/Code.gs` miał w wierszu planu dwa klucze `extra`. Drugi (`zrodlo` = `dopisane`, prawda / fałsz) nadpisywał pierwszy (limit serii dodatkowych z `Plan.dod_serie`, pusto = domyślne klienta z Klienci H).
- Skutek: aplikacja (`allowedExtra`) dostawała `false` → limit 0, więc „+ seria” było wyłączone we wszystkich ćwiczeniach poza EMOM, także u klientów z `dod_serie` > 0. Ćwiczenie „dopisane” dostawało za to `true` → 1. To samo w asystencie AI (`agPlan_`, `agSet_`: „Najwyżej 0 seria dodatkowa”).
- Teraz dwa osobne pola: `extra` = limit z planu (null / liczba, jak przed 29.11), `appended` = ćwiczenie dopisane przez trenera poza planem. Odbiorcy znacznika przestawieni na `appended`: panel (`web/trener.js`, 3 miejsca: „dopisane przez Ciebie · poza planem”) i Claude (`mcp/src/tools.js`, `dopisane_poza_planem`, `dodane_przez_klienta`). Aplikacja i `Agent.gs` czytają `extra` bez zmian, więc same wracają do działania.
- Testy: `tests/code.test.js` woła prawdziwe `clientData_` na atrapie arkusza (dod_serie puste / 2 / 0, dopisane, dodane) i sprawdza bota (`agPlan_`, `agSet_`); `mcp/test/tools.test.js`: liczba w `extra` nie daje „dopisane_poza_planem”.

## Ustalenia

- Nowe pole w wierszu planu z `getData` zawsze pod nową nazwą; przed dopisaniem sprawdź, czy klucz już nie istnieje w literale (`clientData_` ma ich ponad 40).

## Do nauki

- Rusza **dane / logikę** (serwer `apps-script/Code.gs`), nie ramy ani wygląd. Panel i Claude zmieniają tylko nazwę czytanego pola.
- Pułapka JavaScriptu: w obiekcie `{ a: 1, a: 2 }` wygrywa ostatni klucz, bez żadnego błędu. Dlatego test sprawdza wynik funkcji, a nie sam kod.
- Jedno pole czyta kilku odbiorców (aplikacja, panel, bot, Claude): przy zmianie nazwy szukaj w `web/`, `apps-script/` i `mcp/` (`grep "\.extra"`).
