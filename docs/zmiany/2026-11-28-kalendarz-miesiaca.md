# 2026-11-28 · Postęp → Miesiąc: kalendarz treningów i odznaki

## Zrobione

- Aplikacja klienta, Postęp: nowa zakładka „Miesiąc” (po „Tydzień”), tylko `web/`, bez zmian w arkuszu i API.
- Nawigacja ◀ miesiąc ▶ / Dziś (nie dalej niż bieżący, nie wcześniej niż pierwszy trening; stan `PMO`, dotknięty dzień `PMD`, tylko w pamięci strony).
- Kafle: treningi, czas, tonaż (PROSTY: dni z treningiem), z porównaniem do poprzedniego miesiąca.
- Siatka Pn–Nd: zrobiony dzień = pomarańczowy talerz, trening z trenerem (P) w kolorze `--primary`, historia z innej aplikacji (H, tydzień 0) blada, zaplanowany = obrys przerywany, niezrobiony z planu = szary (bez czerwieni), dwa treningi = „2”. Dotknięcie dnia → lista treningów z czasem i rodzajem → otwiera jednostkę na Treningu.
- Liczą się wszystkie zrobione jednostki (`unitList` + `sessDone`): z planu, własne W, z trenerem P, import H; dzień = Sesje.start, inaczej data z planu.
- Czas: Sesje `czas_min`, bez niego start–koniec; sesje < 5 min (`MONTH_MIN_OK`, zegar zatrzymany za wcześnie) i ≥ 10 h pomijane, z dopiskiem „bez czasu: n”.
- Passa: tygodnie (pn–nd) z rzędu z co najmniej jednym treningiem, najdłuższa, pasek 8 tygodni; bieżący tydzień bez treningu jeszcze nie przerywa passy.
- Odznaki z całej historii (lib `badges`, progi `BADGES`): treningi razem, treningi w miesiącu, passa, godziny, rekordy siły (jak w Tygodniu: pierwszy wynik to nie rekord), okrągłe kg w ćwiczeniu A (zaliczone serie, najwyższy próg na ćwiczenie). Na wierzchu najwyższa zdobyta w każdej kategorii (6), „Wszystkie zdobyte” zwinięte, „Następne” z paskiem postępu; zdobyta w oglądanym miesiącu = „nowa”.
- Ostatnie miesiące (do 6, od pierwszego treningu) i rekordy miesiąca.
- Czyste funkcje w `web/lib.js`: `trainings`, `trainKind`, `monthSummary`, `badges` (testy w `tests/lib.test.js`), test UI „Postęp → Miesiąc” (PRO jasny, PROSTY ciemny, zrzuty `miesiac-*.png`).
- Do sprawdzenia: u Marcina po wczytaniu historii z Hevy (Postęp → Miesiąc, ◀ do miesięcy z Hevy) i u siebie odznaki.

## Ustalenia

- Grywalizacja bez zawstydzania: niezrobione dni szare, bez czerwieni i bez „straconej passy”.
- Odznaki liczone w telefonie z historii, bez zapisu w arkuszu: zmiana progów nie wymaga migracji danych.
- Cel miesiąca ustawiany przez trenera: odłożony (wymaga kolumny w Klienci), do decyzji Damiana.
