# 17.12.2026 Kąty kolana i tułowia ze szkieletu w Raporcie z filmu

## Zrobione

- Raport z filmu (panel → Filmy → „Tor sztangi i prędkość” → „Analizuj”) ma dwa nowe wiersze, gdy szkielet tego filmu jest policzony: „Kolano najniżej (°, szkielet)” i „Tułów od pionu najniżej (°, szkielet)”, powtórzenie po powtórzeniu (P1…Pn).
- Dół powtórzenia bierzemy z toru talerza (początek ruchu w górę). W oknie ±0,3 s wokół tej chwili szukamy najmniejszego wygładzonego kąta kolana, a tułów odczytujemy w tej samej klatce. Poprawki rysikiem („Przesuń punkt”) się liczą, a w opisie tułowia jest napisane, ile klatek poprawiono.
- Próg: 8° więcej niż pierwsze pewne powtórzenie = „Płycej: P5” (kolano) albo „Pochyla się: P5” (tułów), status „zwróć uwagę”. Gdy pewne jest tylko jedno powtórzenie, wiersz ma status informacji. Brak pewnych punktów = „–”.
- Szkielet niepoliczony: jeden wiersz „Kolano i tułów (szkielet) · Nie policzone” z przyciskiem „Policz szkielet”. Przycisk przewija film do chwili, od której śledzono talerz, i liczy szkielet od tego miejsca (okno do 10 s). Po policzeniu, poprawce punktu albo zmianie strony raport przelicza się sam.
- Wiersze kolana i tułowia trafiają też do „Szkicu AI” i do „Wstaw tabelę do wniosków” (`filmReportTxt`). Wiersz „Nie policzone” tam nie trafia.

## Ustalenia

- Szkic zaakceptowany przez Damiana 17.12 („Ok”), opis w `/mnt/project-files/szkielet-raport-szkic/` (poza repo).
- Próg 8° to ten sam rząd co w szkicu raportu z 8.12. Jedna kamera myli się o 10–20°, więc liczby służą tylko do porównania powtórzeń w tym samym filmie, bez norm „z książki”. Opis w wierszu to mówi.
- Talerz zasłania bark w przysiadzie z boku, a wtedy model zaniża tułów. Opis wiersza podpowiada, żeby przesunąć bark na filmie.
- Nic nie zapisuje się samo, punkty szkieletu nie idą na serwer (jak dotąd).
- Wątek toru sztangi dopisze `poseKneeY` (wysokość kolana w czasie) w swoim PR, obok `poseSeries`. Ten PR jej nie dodaje.

## Do nauki

- Zmiana DANYCH / logiki i EKRANU, bez ram: `web/lib.js` (czyste `repPose` i `rapPose`, progi `RAP.pose` i `RAP.poseWin`, `filmReport` z opcją `pose`) oraz `web/trener.js` (`rapPose`, `rapRe`, przycisk „Policz szkielet” w raporcie, chwila startu toru `res.t0`).
- Lekcja: raport liczy się teraz przy każdym rysowaniu z zapisanych danych toru (`RAPS[...].res`), a nie raz po „Analizuj”. Dzięki temu dwie niezależne części (tor i szkielet) mogą się policzyć w dowolnej kolejności, a wynik jest zawsze aktualny.
- Testy: `tests/lib.test.js` „kolano i tułów ze szkieletu w dole powtórzeń” (syntetyczny przysiad), `tests/trener.test.js` „Raport z filmu” (wiersz „Nie policzone”, potem kąty P3 płycej i bardziej pochylone). `docs/wyglad.md` „Raport z filmu”.
