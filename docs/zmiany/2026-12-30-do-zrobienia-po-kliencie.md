# 30.12 „Do zrobienia” w panelu zebrane po kliencie

## Zrobione
- Panel → Dziś → „Do zrobienia”: imię klienta raz jako nagłówek, pod nim jego sprawy, linia między klientami (telefon, iPad i komputer). Najpilniejszy klient na górze.
- Telefon: podpis akcji pod ikoną, więc tekst nie łamie się co 2–3 słowa.
- Niezrobione z okna tygodnia krócej: „5 niezrobionych treningów · tygodnie od 26.10, 02.11, 09.11”.
- Poprawka: „tydz. od” w Przeglądzie to poniedziałek okna, nie data z planu (dwa treningi z jednego tygodnia wyglądały na dwa tygodnie).
- Poprawka: „Zdecyduj” otwiera Kalendarz na najstarszym tygodniu z niezrobionym treningiem, a nie zawsze na poprzednim.

## Ustalenia
- Damian 30.12: zadania zlewały się na telefonie. Z trzech wariantów (1 zebrane po kliencie, 2 osobno z liniami, 3 karteczki w kolorze klienta) wybrał 1. Szkic: `/mnt/project-files/dzis-panel-szkic/zadania-telefon/`.
- Klucz odhaczenia (`key` w `dzNotes`) zostaje z pełnego zdania, więc zapisane odhaczenia nie znikają po tej zmianie.

## Do nauki
- Warstwa: EKRAN (`web/trener.js`, `web/kajet.css`) i jedna linijka DANYCH (`apps-script/Code.gs`). Ramy (`web/tokens.css`) bez zmian.
- `todoItems` zbiera sprawy, `dzNotes` układa ich tekst, `dzGroups` rysuje grupy: osobno „co” i osobno „jak wygląda”.
- Telefon różni się od komputera tylko regułą `@media (max-width:767px)` w CSS; HTML jest ten sam.
