# 5.12.2026 · BW domyślnie przy ćwiczeniu bez kg w planie

Zgłoszenie Damiana (zrzut, Bulgarian Split Squat „3×10/str · RIR ≥2”, plan bez kg): „Nie wskoczyło na BW”. Pole kg podpowiadało „kg”, „Ostatnio: × 10 · RIR 3” też bez BW.

## Przyczyna

- PR #248 (4.12) podpowiadał „BW” tylko wtedy, gdy w tej jednostce albo ostatnim razem seria miała „BW” (albo klient wybrał „⋯ → Masa ciała”). Tu ostatni raz zapisał się z pustym kg (sprzed #248), więc nie było skąd wziąć BW i aplikacja zostawała przy „kg”. Błędne koło: puste kg dawało znowu puste kg.

## Zrobione

- **Domyślnie BW** (lib `bwPlan` z parametrem `dflt`, nowa `bwDefault`): plan bez kg i brak wiedzy o ciężarze (puste kg w historii = „nic nie wiadomo”) → puste pola serii podpowiadają „BW”, a ✓ zapisuje „BW”.
- **Ostatnio z kg → kg** (`bwSeen` zwraca teraz 'bw' / 'kg' / ''): gdy klient ostatnio wpisał liczbę (np. hantle, kamizelka), zostaje podpowiedź „kg”. Wybór z „⋯” dalej ma pierwszeństwo.
- Bez domyślnego BW: ćwiczenia korekcyjne K (gumy, rozciąganie), na minuty i metry, boje, EMOM.
- Testy: `tests/lib.test.js` (`bwPlan` z `dflt`, `bwDefault`), UI „Masa ciała (4.12)” z nowymi przypadkami (Bulgarian bez historii → BW, K → kg, ostatnio 10 kg → kg), UI „Obwód”: plank bez kg zapisuje się teraz jako „BW”.

Do sprawdzenia na telefonie: Bulgarian Split Squat w kolejnym treningu podpowiada „BW”. Seria 1 z dzisiejszego zrzutu zostaje z pustym kg; „⋯ → Masa ciała (BW)” ją przepisze.

## Ustalenia

- Baza ćwiczeń nie wie, czy ćwiczenie jest z masą ciała (z free-exercise-db mamy tylko nazwę i partię), więc decyduje plan: puste kg u Damiana zwykle znaczy masę ciała. Gdy ma być ciężar do wyboru klienta, klient wpisuje liczbę, a od następnego razu aplikacja podpowiada „kg”.
- Lepiej nadal, żeby plan od Claude miał „BW” wprost (skill trenera).

## Do nauki

- Zmiana **DANYCH/logiki** w jednej czystej funkcji i jej wywołaniu, bez RAM (tokeny, `docs/wyglad.md`) i bez zmian w arkuszu: `web/lib.js` (`bwPlan`, `bwDefault`: reguła „BW czy kg” testowana w Node), `web/app.js` (`bwSeen`, `planKg`: skąd brać historię).
- Lekcja: „brak danych” ≠ „wartość pusta”. Stara wersja traktowała puste kg jak informację „bez BW” i sama się utrwalała. Teraz `bwSeen` mówi trzema stanami: 'bw', 'kg' albo '' (nie wiadomo).
