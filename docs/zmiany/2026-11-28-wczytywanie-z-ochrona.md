# 2026-11-28 · Wczytywanie planów z ochroną zmian i `wczytaj_plan` w Claude

## Zrobione

- Plan: nowa kolumna `z_pliku` (na końcu). Import zapisuje w każdej jednostce z pliku odcisk „tydzień|jednostka|data|skrót treści” (`planSig_`).
- Ponowne wczytanie pliku z tym samym blokiem nie rusza jednostek zmienionych po wczytaniu (`unitChanged_`): inna treść (panel, Claude, asystent AI, klient „na stałe”), inny tydzień albo kod (przeniesiona, kopia), ćwiczenie albo jednostka od trenera (`zrodlo` = trener). Takie jednostki nie znikają też, gdy nie ma ich w pliku. W Import: uwaga przy każdej i „zostawiono n jedn. zmienionych po wczytaniu”.
- Sama zmiana daty (klient albo trener przesunął w tygodniu): treść z pliku, data zostaje („zachowano n przesuniętych dat”), o ile plik ma tę samą datę co przy wczytaniu.
- `nadpisz: true` w wierszu pliku = dla tego klienta jak dawniej (plik zastępuje wszystko w swoich blokach).
- Jednostki wczytane przed tą zmianą dostają odcisk z wyzwalacza `wczytajPlany` (`sigFill_`, co 15 min): od tej chwili ich zmiany w panelu są chronione.
- `trKopiuj` zapisuje w kopii odcisk źródła, więc kopia jest chroniona, a źródło dalej aktualizuje się z pliku.
- Claude: narzędzie `wczytaj_plan` (wiersze jak w pliku). `zapisz: false` = podgląd (`trPlanPodglad`: błędy, jednostki, co zniknie, uwagi o taperze i pseudo-ćwiczeniach), `zapisz: true` = `trWczytajPlan` (plik w `_plany`, ten sam `importPlanFile_`, plik ląduje w `wczytane`, wiersz w Import i w zakładce API „claude: trWczytajPlan”).
- Do sprawdzenia: po wdrożeniu odczekać 15 min (albo Trening → Wczytaj plany) i zobaczyć kolumnę `z_pliku` w Planie; zmienić kg w panelu w jednostce klienta testowego, wczytać ponownie jego plik: jednostka zostaje, w Import uwaga; to samo z `nadpisz: true` zastępuje. W Claude: „wczytaj ten plan” → podgląd, potem „wczytaj”.

## Ustalenia

- Wariant B (decyzja Damiana 28.11): plik nadal poprawia blok, ale nie kasuje zmian zrobionych po wczytaniu. Odrzucone: „plik tylko dodaje” i „arkusz jedynym źródłem, plik tylko raz”.
- Odcisk bez daty w treści: przesunięcie w tygodniu nie blokuje poprawek z pliku. Ćwiczenia dodane i usunięte przez klienta nie zmieniają odcisku (mają własne zasady w `mergePlan_`).
- `zastepuje` dalej zamyka niezrobione jednostki starego bloku, także zmienione (to jawna decyzja w pliku).
