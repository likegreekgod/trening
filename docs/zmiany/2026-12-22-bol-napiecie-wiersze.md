# 22.12.2026 · Dyspozycja: „Ból / napięcie” w wierszach zamiast rozsypanych przycisków

## Zrobione

- Miejsca są listą: nazwa po lewej, po prawej dwie równe kolumny „Lewa” i „Prawa” (`.st-w`, nagłówek `.st-h`), na końcu „Inne miejsce · Wpisz”.
- Ocena otwiera się od razu pod swoim wierszem, a nie pod całą listą.
- Odstępy na ekranie Dyspozycja: opis nie klei się do tytułu sekcji ani do „Zapisz dyspozycję”, a skale 1–7 są równo z tekstem.

## Ustalenia

- Zapis bez zmian: te same miejsca, strony, klucze `data-st` i `saveStan`.
- Lista jest o ok. 170 px wyższa niż dawne przyciski (telefon 390 px), za to po wybraniu miejsca ocena jest bliżej i nie trzeba do niej przewijać.

## Do nauki

- Zmiana rusza **ekran**: `web/app.js` (`renderStan`), `web/app.css` (wiersze), `web/zeszyt.css` (odstępy kajetu). Bez nowych tokenów i bez zmian w danych.
- `flex-wrap` układa elementy według długości napisu, więc każdy rząd wychodził inaczej. `grid` ze stałymi kolumnami trzyma je w jednej linii.
