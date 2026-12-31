# 31.12.2026 · Dzisiejszy trening zamiast wczorajszego na start

## Zrobione

- Błąd po #305: telefon miał plan bez dzisiejszego treningu, więc na start był ekran „Dziś”. Gdy dzisiejszy trening doszedł z serwera, „Dziś” znikało, a pod nim zostawał ostatni zrobiony trening. Teraz otwiera się dzisiejszy.
- Ekran „Dziś” nie zapisuje już zrobionego treningu jako „ostatnio otwarty” (`cu_<klucz>`), więc nie wraca on przy następnym otwarciu.
- Drugie dotknięcie „Trening” w menu przechodzi ze zrobionego treningu do dzisiejszego niezrobionego.
- Powrót z tła innego dnia wybiera ekran od nowa także bez sieci (z danych w telefonie, jak przy uruchomieniu).
- Bez zmian w arkuszu i API.

## Ustalenia

- „Ostatnio otwarty trening wraca po zamknięciu aplikacji” (v96, nadrabianie planu) działa u klienta tylko dla niezrobionego treningu. Zrobiony nie wygrywa z dzisiejszym. „Prowadź” bez zmian.

## Do nauki

- To zmiana **logiki** ekranu, ramy (`web/tokens.css`) i dane bez zmian.
- `web/app.js`: `pickDefault` wybiera, co otworzyć, `renderTrening` rysuje, `curKeep` zapamiętuje ostatni trening w telefonie.
- Aplikacja rysuje ekran dwa razy: najpierw z danych w telefonie, potem ze świeżych z serwera. Błąd był w przejściu między nimi, dlatego test zaczyna od starego planu w telefonie.
