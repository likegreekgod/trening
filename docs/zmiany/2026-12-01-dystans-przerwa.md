# 1.12.2026 · Dystans „20 m” bez tonażu i e1RM, przerwa „Dalej: …”

## Zrobione
- Dystans w `powt` („20 m”, „20 m/str”) to nie powtórzenia: lib `timeUnit` zwraca `'m'` (Code.gs `timed_` i nowe `unitOf_` tak samo), więc metry nie wchodzą do tonażu, e1RM, NL, wykresu siły, rekordu ani podpowiedzi rozgrzewki; serie liczą się normalnie. Nagłówek kolumny „metry”, „Ostatnio: 24 kg × 20 m”, historia z „m”, stopera brak (tylko sekundy). „/str” daje pola L i P (#202).
- Pre-existing: `doneSets` nie wiedział, że ćwiczenie jest na czas, więc Postęp (Siła, rekordy, tonaż tygodnia, kalendarz obciążenia, tydzień) liczył sekundy jak powtórzenia. Teraz `doneSets` zwraca `timed`, a `strengthSeries`, `weeklyTonnage`, `loadCalendar` i `weekSummary` je pomijają (na czas i dystans).
- Panel → okno jednostki: tonaż sesji bez ćwiczeń na czas i dystans (`setsOf` → `reps`).
- MCP `zapisz_serie` z `strony` przy „20 m/str”: powt. z jednostką „m” (`unitOf_` w `trSerieRows_`).
- Przerwa po ostatniej serii ćwiczenia: napis „Dalej: <następne niezrobione>” zamiast nazwy zrobionego ćwiczenia (`REST.next` w `startRest`); w trakcie ćwiczenia i w obwodzie bez zmian.

## Ustalenia
- Damian 1.12 (zrzut z iPada, Single-Arm Farmer Carry 4×20 m, „Przerwa · Pull-up” na 10. ćwiczeniu): wybrał „Plan /str + PR dystans i przerwa”. Plan H2 tydz. 14–15 zmieniony w Claude na 2 × 20 m/str, kg = hantla w jednej ręce.
- Tonaż z historii spada o dawne kg × metry (był zawyżony).
- Zrzuty z kodu (poza repo): `/mnt/project-files/dystans-szkic/pr/`.

## Do nauki
- Rodzaj zmiany: **dane i logika** (jak liczymy tonaż, siłę i rekordy) plus mała zmiana na ekranie (napis przerwy). Ramy aplikacji (zapis, kolejka offline, arkusz) bez zmian.
- `web/lib.js`: jedno miejsce decyduje, czy `powt` to powtórzenia, czy jednostka (`timeUnit`: s / min / m); reszta kodu pyta tę funkcję, więc dopisanie „m” wyłącza tonaż i e1RM wszędzie naraz. `doneSets` dostał znacznik `timed`, żeby Postęp też to wiedział.
- `apps-script/Code.gs`: ta sama reguła po stronie arkusza (`timed_`, `unitOf_`), bo arkusz liczy podsumowania sam, niezależnie od telefonu.
- `web/app.js`: napis przerwy (`startRest` → `REST.next`) i „Ostatnio … m”; `web/trener.js`: tonaż sesji w panelu.
- Testy: `tests/lib.test.js`, `tests/code.test.js`, `tests/ui.test.js` pilnują, żeby metry i sekundy nie wróciły do tonażu.
