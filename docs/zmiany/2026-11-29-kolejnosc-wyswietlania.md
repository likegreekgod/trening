# 29.11.2026 · Kolejność wyświetlania ćwiczeń (Plan `kolejnosc`), pozycja w `dopisz_wykonane` w każdym stanie jednostki

## Zrobione

- Nowa kolumna Planu `kolejnosc` (na końcu `PLAN_HEADERS`, w `SIG_SKIP`, więc odciski `z_pliku` zostają ważne): pozycja ćwiczenia w jednostce tylko do wyświetlania. Puste = kolejność wg `nr` (wszystkie dotychczasowe plany wyglądają tak samo). Ustawiona = 1…n w całej jednostce; ćwiczenie dopisane później bez niej (nr > n) staje na końcu.
- Serwer: `posOf_`, `planPos_` (wiersze Planu), `rowPos_` (wiersze z getData). `getData` dokłada `row.pos` (tylko gdy kolumna jest ustawiona). Po kolejności sortują: poranny mail (`rannyUnits_`), podgląd dla Claude, asystent AI klienta (plan), „Zaplanuj następną”, kontekst szkicu AI.
- Aplikacja (lib `byPos`): lista, sekcje, obwody, tryb skupienia, „Skróć trening” (B od końca), Plan, „Jak ostatnio”, „Kolejność i nazwy” (`ORD.seq0` = kolejność na ekranie; `ordApply` przenosi `pos`). Panel: okno jednostki, Plan, Sesje (`setsOf`). Claude (MCP `byPos`): `jednostka`, kalendarz, plan bloku.
- `dopisz_wykonane` (`dopisz_`): `nr` i id serii w Logu nigdy się nie zmieniają (wycofane przenumerowanie i `logRenum_` z #182), pozycja przez `kolejnosc` w każdym stanie jednostki (w trakcie, zrobiona, zamknięta):
  - `po_nr` N = za ćwiczeniem nr N (0 = na początek), nowe `przed_nr` N = przed nim; oba naraz = błąd;
  - kilka ćwiczeń z tym samym `po_nr` / `przed_nr` albo z kolejnymi `po_nr` 0, 1, 2… = kolejność z listy (przypadek z 29.11);
  - bez pozycji: sekcja R = koniec Rozgrzewki (bez Rozgrzewki: początek), reszta = koniec jednostki;
  - `nr` + `po_nr` / `przed_nr` bez serii i nazwy = samo przeniesienie (każde ćwiczenie jednostki, serie bez zmian);
  - kolejność zgodna z `nr` = kolumna pusta; ostrzeżenie „stoją na końcu” usunięte; odpowiedź `jednostka_po_zmianie` w kolejności wyświetlania, `kolejnosc_zmieniona`;
  - obwód (superseria) zostaje w jednym ciągu: zwykłe ćwiczenie w środku albo wyjęcie członka obwodu = błąd, ćwiczenie z tą samą literą `obwod` dołącza do niego;
  - `kolejne_tygodnie`: nowe ćwiczenie staje w tamtym tygodniu za tym samym ćwiczeniem co tutaj (po nazwie), przeniesienia tylko w tej jednostce.
- Edycja całej jednostki: panel „Edytuj” / `dodaj_cwiczenie` (`trUnitEdit_`, `trExOps_`) sortują po kolejności; nr rozdane od nowa, a gdy ćwiczenie z wpisem w Logu stoi przed wcześniejszymi numerami, nr zostają i kolejność idzie do `kolejnosc` (zamiast dawnego błędu); zgodne = kolumna czyszczona. Aplikacja „Kolejność i nazwy” (`unitEdit_`): jednostka z `kolejnosc` albo przesunięte ćwiczenie z wpisem = nr bez zmian, kolejność w `kolejnosc` (`rows[].pos`). `trExOps_`: kolumny nowych wierszy (sekcja, tempo, kopia) przypisane w kolejności listy (wcześniej w kolejności podania, co przy `po_nr` mogło je zamienić).

Do sprawdzenia: Damian tydz. 12 T1: `dopisz_wykonane` tryb poprawka, `cwiczenia: [{nr: 12, przed_nr: 1}, {nr: 13, przed_nr: 1}, {nr: 14, przed_nr: 1}]` (numery z karty `jednostka`; nr 1 = Copenhagen Plank) → aplikacja (Rozgrzewka na górze po odświeżeniu), karta `jednostka`, tonaż tygodnia bez zmian.

## Ustalenia

- Damian 29.11 wieczorem: pozycja jako osobne pole kolejności wyświetlania, bez przenumerowania (zastępuje ustalenie z `2026-11-29-dopisz-wykonane.md`).
- Kolejne `po_nr` 0, 1, 2… w jednym wywołaniu = łańcuch (każde za poprzednim z listy), bo tak Claude podaje kolejność kilku ćwiczeń. Kto chce „za nr 1” i „za nr 2” osobno, robi dwa wywołania albo używa `przed_nr`.
- Import pliku planu nie zna kolumny: niezrobiona jednostka nadpisana z pliku wraca do kolejności z pliku (zrobionych import nie rusza).
- Telefon z otwartą jednostką pokazuje nową kolejność po najbliższym `getData` (odświeżenie, ponowne otwarcie); serie zapisuje po `nr`, więc nic się nie rozjeżdża.
