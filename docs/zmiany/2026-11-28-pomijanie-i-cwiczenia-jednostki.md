# 28.11.2026 – pominięcie jednostki, dodawanie i usuwanie ćwiczeń, łączenie jednostek

## Zrobione

- **Pominięcie jednostki** przez trenera: kolumna Planu `pominieta` (na końcu nagłówków) z powodem, np. „regeneracja · przeniesiono do tyg. 12 T1 (29.11)”. Ustawia ją narzędzie MCP `pomin_jednostke` albo panel (okno jednostki w Kalendarzu i siatce bloku: „Pomiń…” z powodem, „↶ Przywróć do planu”). Tylko niezrobiona jednostka trenera bez żadnego wpisu w Logu; cofnięcie (`cofnij: true`) czyści kolumnę.
- Pominięta jest wszędzie widoczna jako wyszarzona z powodem: kalendarz panelu (⊘, przekreślona), karty kalendarza i planu bloku w Claude, aplikacja klienta (pasek tygodnia ⊘, Plan z tagiem „pominięta”, Postęp → Tydzień i Miesiąc, karta „Trener pominął ten trening” w trybie tylko do odczytu).
- **Dodawanie i usuwanie ćwiczeń** w niezrobionej jednostce: `dodaj_cwiczenie` (domyślnie na koniec, `po_nr`, nazwa sprawdzana w bazie jak w `zmien_plan`, `tempo`, `sekcja`, kopia ćwiczenia `z_jednostki` z parametrami i uwagami) i `usun_cwiczenie` (lista `nr`), obie z `kolejne_tygodnie`.
- **Łączenie jednostek**: `polacz_jednostki` (zrodlo, cel, przenies, usun_w_celu, powod) = dodanie i usunięcie w celu + pominięcie źródła z „przeniesiono do …”.
- Instrukcja serwera MCP: ćwiczenia usuwamy i jednostki pomijamy narzędziami, a nie uwagami „POMIŃ” / „nie robić”.

Do sprawdzenia: po wdrożeniu pominąć jednostkę w panelu i zobaczyć ją u klienta (Trening, Plan, Postęp → Miesiąc); w Claude „pomiń T2 tydz. 12, powód regeneracja” i „usuń Face Pull z T1”.

## Ustalenia

- Pominięta wypada z mianownika wykonania tygodnia i bloku (jak zmiany klienta, `offPlan_`), nie jest zaległa, nie idzie do porannego maila ani „Dziś trenują”. Do tonażu, sRPE i ACWR i tak nie wchodzi, bo nie ma serii.
- Klient nie zapisuje serii w pominiętej (aplikacja tylko do odczytu); serwer tego nie blokuje, żeby offline'owa kolejka z wcześniejszych zapisów nie przepadła.
- Numeracja po usunięciu przesuwa się 1…n (jak „✎ Edytuj” w panelu, `trUnitEdit_`), bez luk. Dlatego dodawanie i usuwanie działa tylko w jednostce bez żadnego wpisu w Logu: seria zapisana pod numerem przypisałaby się do innego ćwiczenia.
- Osobne narzędzia zamiast nowych pól w `zmien_plan`: krótsze opisy dla Claude i mniej konfliktów z równoległymi zmianami.
- `kopiuj` kopiuje tylko całe jednostki, więc nie zastępuje łączenia.
- Import pliku nie nadpisuje pominiętej jednostki (`unitChanged_`: „pominięta przez trenera”).
