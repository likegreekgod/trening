# 29.11.2026 – poprawianie ćwiczenia w bazie z Claude

## Zrobione

- Nowe narzędzie `cwiczenie_zmien` w konektorze → `trCwZmien` (`apps-script/Instruktaz.gs`, czysta `cwZmien_` z testem). Poprawia istniejący wiersz zakładki Ćwiczenia:
  - `partie`: nowa lista zastępuje dotychczasową, `[]` czyści; nieznana partia = ostrzeżenie (jak w `cwiczenie_dodaj`);
  - `grupa`: R / P / CR / CP / PS / I albo puste (wtedy z nazwy);
  - `film`: link https albo puste (usuwa);
  - `usun_aliasy`: tylko z kolumny aliasy tego ćwiczenia; alias innego ćwiczenia = błąd z jego nazwą;
  - `nowa_nazwa`: stara nazwa przechodzi do aliasów, więc plany, Log i wiersze z `glowna` dalej trafiają w to ćwiczenie; nazwa zajęta przez inne ćwiczenie = błąd.
- Pole pominięte = bez zmian; bez żadnego pola = błąd „Nic do zmiany”.
- Zapis trafia do zakładki API jako „claude: trCwZmien” (`TR_MCP_ZAPIS` = `ZAPIS`).

Powód: przy dodawaniu ćwiczeń z importu Hevy (Marcin) partia „dwugłowe” zamiast „dwugłowe uda” nie dała się poprawić z Claude.

Do sprawdzenia: w Claude „popraw partie Dumbbell Romanian Deadlift na dwugłowe uda i pośladki”, potem w arkuszu kolumna partia.

## Ustalenia

- Zamienniki (`zamienniki`) i `glowna` zostają do poprawiania w arkuszu: rzadkie i łatwo nimi zepsuć dopasowanie.
