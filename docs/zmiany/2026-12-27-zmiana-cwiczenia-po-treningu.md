# 27.12.2026 · Inne ćwiczenie w zrobionym treningu

## Zrobione

- Claude: `zmien_plan` z polem `cwiczenie` działa też w treningu zrobionym i zamkniętym: z planu, prowadzonym (P…) i własnym klienta (W…). Odpowiedź mówi, co było, co jest i ile serii poprawiono.
- Panel: w oknie zrobionego treningu ✎ przy ćwiczeniu, wyszukiwarka bazy i potwierdzenie. Opcja „Także kolejne tygodnie” zmienia tylko niezrobione.
- Zmienia się nazwa w Planie i w zapisanych seriach. Numer, id serii, kg, powtórzenia, RPE, filmy, komentarze, czas i pakiet zostają.
- Grupa i zamienniki dawnego ćwiczenia czyszczą się wszędzie, gdzie trener zmienia ćwiczenie (dotąd zostawały w „Prowadź” i w „Edytuj” w panelu).
- Błąd: zmiana ćwiczenia przez Claude w trakcie treningu (`w_trakcie`) zostawiała zapisane serie pod starą nazwą.
- Błąd: seria wysłana z telefonu po zmianie, jeszcze ze starą nazwą, trafia teraz pod nową.
- „Prowadź”: polska nazwa z aliasu zamienia się na nazwę z bazy, jak w Claude.

## Ustalenia

- Damian: trener zmienia ćwiczenie także we własnym treningu klienta (W…), tak samo z Claude i z panelu.
- Serie, powtórzenia, kg i % planu w zrobionym treningu dalej są zablokowane. Klient nie dostał nowych możliwości.
- Seria z zamianą zostaje bez zmian, bo ma nazwę tego, co klient naprawdę zrobił. Odpowiedź o tym mówi.
- Historia, e1RM i rekordy zmieniają się od razu. Podsumowania tygodnia i partii po najbliższym przeliczeniu.
- Bez nowych kolumn w arkuszu.

## Do nauki

- Rusza **dane / logikę** (`apps-script/Code.gs`, `apps-script/Trener.gs`, `mcp/src/tools.js`) i jeden **ekran** (`web/trener.js`, `web/trener.css`). Ramy bez zmian.
- Seria ma w id numer ćwiczenia, a nie nazwę. Dlatego można zmienić nazwę i nic się nie rozjeżdża.
- Zmiana nazwy była w trzech miejscach i w dwóch zapominała o grupie. Teraz robi to jedna funkcja `exRename_`, więc następna poprawka będzie w jednym miejscu.
- Telefon może wysłać dane sprzed zmiany (kolejka offline). Serwer musi to przewidzieć: `lateName_`.
