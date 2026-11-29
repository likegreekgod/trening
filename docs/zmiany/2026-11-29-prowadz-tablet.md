# 2026-11-29 · „Prowadź” na tablecie

## Zrobione

- Tryb „Prowadź” na tablecie (szerokość ≥ 768 px, tryb skupienia; telefon i aplikacja klienta bez zmian, `body.tl`, `tlDraw` w `web/app.js`):
  - **poziom (≥ 1000 px, np. iPad Air 11" 1180 px):** trzy kolumny. Po lewej lista ćwiczeń jednostki z postępem serii (dotknięcie = przejście do ćwiczenia, na dole „Podsumowanie”), w środku karta ćwiczenia, po prawej przerwa (licznik przeniesiony z dołu ekranu), historia bieżącego ćwiczenia (3 ostatnie treningi, najlepsza seria, szacowane maksimum, „Cała historia ›”) i sygnały klienta z ostatnich 3 dni (dyspozycja dnia, ból / napięcie z zakładki Stan). Pasek u góry w jednej linii i nie chowa się przy przewijaniu.
  - **pion (768–999 px, np. iPad w pionie albo Split View):** ćwiczenia jako pasek nad kartą, historia i sygnały pod kartą, przerwa jak na telefonie.
  - **ocena jednym dotknięciem:** pod pierwszą niezapisaną serią bieżącego ćwiczenia cztery światła są otwarte od razu (`tlLights`); wybór zapisuje serię z RPE (jak dotąd po „oceń”), światła przechodzą do następnej serii. ✓ bez światła działa jak dotąd (puste RPE). Boje (oceny sędziowskie) bez zmian.
- Obrót tabletu i Split View przełączają układ od razu (`matchMedia`).
- Test UI „Prowadź na tablecie” (1180 × 820, 820 × 1180, telefon, klient), zrzuty `prowadz-tablet-*`.

## Ustalenia

- 29.11 Damian: iPad Air 11" (M4), zwykle w poziomie, ale układ ma działać w każdym ułożeniu; klawiatura raczej nie przy prowadzeniu. Kolejność: 1) „Prowadź” na tablet, 2) pary (dwóch klientów naraz, przełącznik w pasku), 3) panel (wąskie menu, naprawa „Dziś trenują” w pionie). Szkic: `/mnt/project-files/tablet-trener-szkic/` (poza repo).
- Notatka trenera zostaje w karcie ćwiczenia (w szkicu była w prawej kolumnie): przeniesienie wymagałoby rysowania jej poza kartą, a w środkowej kolumnie mieści się pod seriami.
- Układ tylko w trybie trenera; klient z tabletem ma dotychczasowy widok (osobna decyzja, jeśli kiedyś).
