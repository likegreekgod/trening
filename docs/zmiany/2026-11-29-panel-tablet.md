# Panel trenera na tablecie (29.11.2026)

Trzecia część „interfejs trenera na tablet” (po #177 Prowadź na tablet i #178 Prowadzenie pary).

## Zrobione

- `web/trener.html`: przy szerokości 761–1100 px (np. iPad Air 11" w pionie, 820 px) menu po lewej ma 96 px: ikona nad podpisem, licznik filmów w rogu ikony, bez nagłówków „Warsztat” i „Klienci” i bez listy klientów (`#rail-kl`; klienci są na ekranie Klienci), „dane z … · przelicz” w dwóch liniach.
- Ekran Dziś w tym zakresie ma jedną kolumnę: „Dziś trenują” na całą szerokość (wcześniej ok. 200 px, tekst łamał się słowo po słowie), pod nią Skrzynka, Odpowiedzi klientów i reszta (`.dz .stack{display:contents}` + `order`).
- W poziomie (1180 px) i na komputerze bez zmian: menu 240 px z listą klientów.
- Menu chowane jak w Claude (od 761 px): przycisk `#mtg` przy nazwie w menu, potem pływający `#mopen` w lewym górnym rogu; `body.mz`, wybór tego urządzenia w `localStorage` „tr_menu” (bez danych klientów).
- Filmy od 761 px (komputer i tablet): lista na całą szerokość (siatka), dotknięcie filmu otwiera okno nad panelem (`.vids.win.open`, `.vbk`, `.vwin`, nagłówek `.vwh` z ‹ › i ✕; Esc, klik obok). W poziomie film po lewej, komentarz i szczegóły po prawej; do 1100 px komentarz pod filmem. Zamknięte okno = film się nie pobiera. Stan `VWIN` tylko w pamięci strony, zerowany po wyjściu z Filmów; „Film ›” w Odpowiedziach klientów otwiera okno od razu. Telefon bez zmian (przełącznik ‹ ›).
- Test `panel na tablecie …` w `tests/trener.test.js` (820×1180, oba motywy, zrzuty `trener-tablet-pion-*`).

## Ustalenia

- Damian (29.11, zrzut z iPada): „chować jak w Claude” przy menu i „żeby się otwierało jako okno na komp i tablecie” przy filmie.
- Damian prowadzi zwykle z iPada w poziomie, ale panel ma działać w każdej orientacji; telefon (≤ 760 px) zostaje z paskiem u góry i menu na dole.
