# 1.12.2026 · Pomoc klienta (PR 4 z 8 przeglądu po #195)

## Zrobione
- I1 + N6, ekran „Pomoc”: przycisk ? w górnym pasku na każdej zakładce (`#help-b`, bez „Prowadź” i ramki pary), „Pomoc i słowniczek” na dole zakładki Trener zamiast „Jak zacząć · ekran główny”, w PROSTYM „Jak to działa?” pod podsumowaniem jednostki zamiast długiej ściągawki. Okno `openHelp`: wyszukiwarka, 17 tematów w 5 grupach (zapis serii, ocena, rozgrzewka, przerwa, stoper, film, za trudno / zamiana / pominięcie, tryb skupienia, koniec treningu, dzień, własny trening, ból, dyspozycja, komentarze, postęp, ekran główny, bez zasięgu), treść wg trybu (PRO: RPE, RIR, e1RM; PROSTY bez nich). Dawna ściągawka poprawiona (drop set jest teraz pod seriami, nie pod „⋯”).
- Treść w jednym pliku `web/pomoc.json` (w `SHELL` w `sw.js`, działa bez sieci): nowy temat, nowość albo pojęcie = wpis w pliku, bez zmian w kodzie. Test pilnuje, że każdy temat ma treść w obu trybach, a dopiski PROSTEGO nie używają pojęć tylko z PRO.
- I3, „Co nowego”: kropka na ? i jedna karta na ekranie „Dziś” („Zobacz” otwiera pomoc, „Rozumiem” chowa), najnowsza nowość też na górze pomocy; przeczytane w `nw_<klucz>`. Nowy klient (bez obejrzanych podpowiedzi i ekranu powitalnego) nie dostaje dawnych nowości.
- I2, dymki: ? pomocy, stoper, „Za trudno?”, tryb skupienia (przy „⋯”) i „↩ Odpowiedz” na zakładce Trener (`TIPS` z polem `tab`). Licznik „n z m” liczy tylko dymki dostępne na ekranie (wcześniej wszystkie niewidziane). Dymek przy ? stoi nad paskiem (`#tip.hd`).
- I6, puste stany: Trener bez komentarzy ma „Jak nagrać film” (temat pomocy), Postęp → „Ile pracy” w PROSTYM ma własny opis; `[data-help]` otwiera pomoc na temacie z dowolnego miejsca.
- T3, PROSTY bez żargonu: „Podniesione” zamiast „Tonaż” (nagłówek, kafle, Tydzień, Blok, „Trening zrobiony”), zakładka „Ile pracy” zamiast „Objętość”, „Podniesione kg w tygodniu”, „Skok w górę” zamiast „Skok CMJ” (Dyspozycja, Postęp, okno filmu skoku). Słowniczek: 10 pojęć w PROSTYM, 14 w PRO.
- T5: stałe nazwy akcji w `docs/wyglad.md` („Słowa”), tam też zasady pomocy („Pomoc klienta”) i ikona w pasku; ? i karta „Co nowego” w `web/styl.html`.
- Poprawka: Postęp → Tydzień mówił klientowi „Brak jednostek”, teraz „Brak treningów” (`unitWord`).

## Ustalenia
- Szkic: https://claude.ai/artifact/4EivGmMR481LQfSNrpEhnp, kopia `/mnt/project-files/przeglad-v195/pr4-szkic/` (poza repo).
- Pomoc to okno (`#sheet`), nie osobna zakładka: dolne menu ma już 5 pozycji.
- „Blok” w PROSTYM zostaje: tak nazywa się raport po bloku i uwagi trenera „dla klienta”; pojęcie jest w słowniczku.
- Kolejna nowość = nowy wpis na górze `nowe` w `web/pomoc.json` z nowym `id` (np. data); starego `id` nie zmieniamy, bo telefon pamięta przeczytane po nim.
