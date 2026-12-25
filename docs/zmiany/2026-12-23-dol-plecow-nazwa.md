# 23.12.2026 · „Ból / napięcie”: „Dół pleców (czworoboczny)”

## Zrobione

- Klient widzi „Dół pleców (czworoboczny)” zamiast „Czworoboczny lędźwi”: na liście miejsc, w „Jak dziś?”, przy ocenie, w zapisanych wpisach i dla czytnika ekranu.
- W arkuszu i w podglądzie dla Claude zostaje „Czworoboczny lędźwi”, więc dawne wpisy pasują do nowych.
- Do sprawdzenia: telefon → Dyspozycja → „+ Dodaj miejsce” → „Dół pleców (czworoboczny)”.

## Ustalenia

- Zgoda Damiana 23.12. Nazwa miejsca jest częścią `id` wpisu (`klient|data|miejsce`), dlatego zmienia się tylko napis, nie dane.

## Do nauki

- Zmiana rusza **ekran** (`web/app.js`, `renderStan`) i jedną małą funkcję w `web/lib.js` (`stanName`). Ramy i arkusz bez zmian.
- Nazwa w danych i nazwa na ekranie to dwie różne rzeczy: dane zostają stałe, a napis można poprawiać, kiedy się chce.
