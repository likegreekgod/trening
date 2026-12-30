# 30.12 Własny trening: tryb, liczba serii, powtórzenia i kg do zmiany w trakcie

## Zrobione
- „− seria” obok „+ seria” we własnym treningu: jedno dotknięcie zdejmuje ostatnią niezapisaną serię, także ustawioną na początku. Wpisane liczby w innych seriach zostają.
- „⋯ → Zmień serie, powt., kg…” we własnym treningu: to samo okno co „Zmień plan” w „Prowadź” (`openTPlan`), bez pól trenera. Oba mają teraz wybór „Tryb”: Zwykłe serie / EMOM.
- Po zamianie ćwiczenia we własnym treningu okno otwiera się samo („Ustaw nowe ćwiczenie”): kg z historii nowego ćwiczenia, bez powtórzeń kompleksu. „Cofnij zamianę” przywraca dawne liczby.
- „Zwykłe serie (bez EMOM)” / „Zrób z tego EMOM” nie znika już po zamianie. W superserii okno mówi, dlaczego trybu nie ma.
- Serwer: `editOwn` (czysta `ownExEdit_`), tylko własny trening przed „Zakończ i zapisz”; reguły pól z `trPlanEdit_`. Bez sieci przez kolejkę.

## Ustalenia
- Damian 30.12: po zamianie kompleksu EMOM na Barbell Shoulder Press zostało 20×(1+1), 115 kg i EMOM; nie dało się też zejść poniżej 4 serii ustawionych na początku (kosz był tylko w „⋯ → Popraw albo usuń serie”).
- Nie da się zejść poniżej najwyższej zapisanej serii. Najpierw trzeba usunąć jej zapis.
- Własny trening nie ma planu trenera, więc mniej serii to zmiana treningu, a nie pominięcie („skrócone do…”).

## Do nauki
- Warstwy: EKRAN (`web/app.js`) i DANE (`apps-script/Code.gs`). Ramy (`web/tokens.css`) bez zmian.
- Opcja, która znika bez słowa, wygląda jak błąd. Lepiej pokazać ją i napisać, dlaczego nie działa.
- Jedno okno (`openTPlan`) i jedna reguła na serwerze (`trPlanEdit_`) obsługują trenera i klienta, więc nie ma dwóch wersji tej samej logiki.
