# 29.11.2026 · Dopisanie wykonanych ćwiczeń do jednostki planu (MCP `dopisz_wykonane`)

## Zrobione

- Nowe narzędzie Claude `dopisz_wykonane` → `trDopisz` (Prowadzony.gs, czysta `dopisz_` z testem): ćwiczenie z seriami do jednostki planu (S1, T1…), która jest w trakcie (seria w Logu) albo zrobiona (wpis w Sesjach). Parsowanie ćwiczenia i serii wspólne z `prowadzony_cwiczenie` (`ledExOne_`, `ledExRow_` wydzielone z `ledExRows_`): nazwy i aliasy z bazy, 3 propozycje dla nazwy spoza bazy, serie R/D, światła, „30 s”.
- `tryb` obowiązkowy:
  - **poprawka** (plan miał błąd, np. zła rozgrzewka): wiersz Planu `zrodlo` = trener, zwykła część planu (wykonanie planu tak; ciężar w planie = najcięższa seria robocza, więc bez „ciężaru ponad plan”). `usun_nr` = ćwiczenia bez zapisanych serii znikają z jednostki; `kolejne_tygodnie` = to samo (bez serii) w niezrobionych tygodniach tej jednostki w bloku przez `trExOps_` (tydzień zrobiony, z seriami albo pominięty jest pomijany z opisem w odpowiedzi).
  - **dodatek** (uzgodnione z trenerem ponad plan): `zrodlo` = `dopisane`, nr od 51. `added_` obejmuje `dopisane` (poza wykonaniem planu, Blokami, zaległymi i „ciężarem ponad plan”, import zachowuje), `getData` → `row.added` + `row.extra`; panel „dopisane przez Ciebie · poza planem”, Claude `dopisane_poza_planem`, podgląd „dopisane przez trenera poza planem”. Klient go nie usunie (`planEdit_`).
- Sekcja R jak dotąd (`warmEx_`): bez tonażu, serii twardych, e1RM i partii. Domyślne prio B (K przy sekcji K), żeby rozgrzewka nie dostawała „★ Rekord” i paska rozgrzewki.
- (Zastąpione tego samego dnia przez `2026-11-29-kolejnosc-wyswietlania.md`: kolumna `kolejnosc`, bez przenumerowania.) Kolejność `po_nr` (0 = na początek): w **zamkniętej** jednostce numery całej jednostki od nowa i id serii w Logu za nimi (`logRenum_`, jeden przebieg; jak `trZPlanu`); seria w Logu bez ćwiczenia w planie, która zderzyłaby się z nowym numerem = odmowa. W **niezamkniętej** nowe ćwiczenia stoją na końcu z ostrzeżeniem (klient może mieć jednostkę otwartą w telefonie, a jego kolejka zapisuje po numerze). Wstawienie w środek obwodu = błąd.
- Ten sam `nr` (dopisanego wcześniej ćwiczenia) + seria = poprawka; ponowienie bez nr z tą samą nazwą nie robi duplikatu. `nr` ćwiczenia z planu = błąd (serie planu: `zapisz_serie`).
- Serie dostają chwilę ostatniej serii jednostki (albo końca sesji), więc dopisanie po fakcie nie przenosi treningu na dziś w „Dziś trenują” i kalendarzu (`ledLogWrite_` z `when`).

Do sprawdzenia: tydz. 12 T1 (Damian), `dopisz_wykonane` z trybem poprawka, 3 ćwiczenia sekcji R, `po_nr: 0`; potem karta `jednostka`, aplikacja (nagłówek Rozgrzewka na górze) i tonaż tygodnia bez zmian. Uwagi przy nr 4 z opisem tych ćwiczeń warto potem wyczyścić (`zmien_plan`).

## Ustalenia

- Dwa tryby zamiast jednego „poza planem” (Damian 29.11): poprawka błędu w planie ma się liczyć jak plan, a dodatek uzgodniony z trenerem nie.
- Kolejność: przenumerowanie tylko zamkniętej jednostki (Damian wybrał spośród: przenumerowanie / kolumna `kolejnosc` / zawsze na końcu). Kolumna tylko do wyświetlania odrzucona na razie jako duży PR (wszystkie widoki sortują po `nr`).
- Skutek przenumerowania: zapamiętane w telefonie klienta stany po numerze ćwiczenia (np. zwinięcie karty, zamiana) tej jednej zamkniętej jednostki mogą wskazać inne ćwiczenie; zamiana i tak jest w Logu.
