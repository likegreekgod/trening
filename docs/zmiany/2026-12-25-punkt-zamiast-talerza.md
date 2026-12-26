# 25.12.2026 · Dowolny punkt zamiast talerza

## Zrobione

- Okno kamery (PRO, „Film + ścieżka + VBT”): przełącznik „Talerz / Inny punkt”. Domyślnie talerz przy sztandze i bojach, „Inny punkt” przy maszynach, wyciągach i hantlach.
- „Inny punkt”: klient dotyka na filmie dowolnego punktu (uchwyt, hantla, dłoń), aplikacja śledzi go tym samym `track()` co talerz (`o.rel`: piksele, bez skali i bez `trackEnd`).
- Wynik bez centymetrów: liczba powtórzeń, czasy opuszczania, pauzy i podnoszenia każdego powtórzenia (±0,2 s), prędkość w % najlepszego powtórzenia i spadek prędkości w %. Gdy plan ma tempo, pod spodem linia tempa z planu, a powtórzenie z opuszczaniem krótszym od planu jest wyróżnione.
- „Na filmie najpierw: Podnoszę / ciągnę albo Opuszczam”. Domyślne ustawienie wynika z nazwy ćwiczenia (lib `pointFirst`), np. ściąganie i uginanie to „Podnoszę”, przysiad i wyciskanie to „Opuszczam”.
- Analiza obejmuje najwyżej 60 s filmu. „Zapisz film przy serii” wysyła tylko film.

## Ustalenia

- 17.12 Damian: nie każde ćwiczenie ma talerz, więc wariant A: dowolny punkt, oś ruchu ustalana sama, progi względne. Odrzucone na teraz: skala z odcinka o znanej długości (m/s) i nadgarstek ze szkieletu.
- 22.12 Damian: przy serii zapisuje się tylko film, bez nowej kolumny w Logu. Arkusz zostaje bez zmian.
- Bez nowych bibliotek: śledzenie to dopasowanie wzorca, tak jak przy talerzu. Spadek prędkości liczy się jako stosunek, więc skala nie jest potrzebna (Sánchez-Medina, González-Badillo 2011, MSSE).
- Do sprawdzenia na telefonie: czas analizy. W przeglądarce bez ekranu 30 s filmu liczyło się ok. 3 min.

## Do nauki

- Warstwa: **ekran** (okno kamery w `web/app.js`, style w `web/app.css`) i **dane / logika** (`web/lib.js`). Ram (`tokens.css`) i arkusza zmiana nie rusza.
- Obliczenia są w `lib.js` jako czyste funkcje (`pointReps`, `pointFirst`, `tempoParts`), dlatego test w Node (`tests/lib.test.js`) sprawdza je na syntetycznym ściąganiu drążka z `tests/synth.js`, bez przeglądarki.
- `web/vbt.js` ma części wspólne dla aplikacji i panelu: tu doszło zaznaczanie punktu (`pointBind`, `pointDraw`), a `track()` dostał tryb bez skali. Panel może później użyć tych samych funkcji.
- Format serii i zapis się nie zmieniły, bo wynik nie trafia do arkusza. Dlatego nie trzeba nowej kolumny ani wdrożenia Apps Script.
