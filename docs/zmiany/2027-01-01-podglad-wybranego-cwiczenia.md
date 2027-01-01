# 1.01 „Dodaj ćwiczenie”: karta wybranego ćwiczenia

## Zrobione
- Po wyborze ćwiczenia w „Dodaj ćwiczenie” („Prowadź” i klient z edycją) zamiast małego „Wybrane: …” pod kaflami jest karta: nazwa, partie i „Obejrzyj film”. Bez filmu: dwa zdjęcia i opis. Kafle i wyszukiwarka znikają, „Zmień” je przywraca, wpisane serie i kg zostają.
- Kompleks „A + B” wpisany własną nazwą ma od razu filmy swoich części (dotąd tylko w kreatorze własnego treningu).

## Ustalenia
- Damian 1.01: wariant 1, film otwiera się w YouTube. Film w oknie aplikacji odrzucony: wymagałby wpuszczenia YouTube do blokady obcych stron (CSP).
- Kreator („Nowa jednostka”, „Własny trening”) i „Zamień” bez zmian.

## Do nauki
- Warstwa: EKRAN (`web/app.js`: `openAdd`, `selCard`; `web/app.css`: `.sel`). Kolory z `tokens.css` bez zmian, serwer bez zmian.
- Zdjęcia z opisem były wpisane w kodzie dwa razy, a film i partie szukane w dwóch kopiach. Teraz robią to jedna funkcja `fxHtml` i jedna `edDx`, więc poprawka w jednym miejscu działa wszędzie.
- `selDraw` rysuje kartę z jednej zmiennej `name`: pusta = lista, wpisana = karta. Dzięki temu ekran i przycisk „Dodaj” nie mogą się rozjechać.
