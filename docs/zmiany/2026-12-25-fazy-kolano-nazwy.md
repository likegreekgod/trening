# Fazy boju: polskie nazwy i ciąg dzielony kątem kolana (25.12.2026)

## Zrobione

- Nowe nazwy faz według programu AWF Poznań (podnoszenie ciężarów) i Akademii Dwuboju:
  - rwanie i zarzut: Ciąg, Poderwanie i przejście pod sztangę, Przyjęcie sztangi, Wstanie (dawne „Wyprost i unoszenie” i „Wejście pod sztangę” to teraz jedna faza);
  - bicie góry: Zamach, Wybicie, Unoszenie, Pozycja w nożycach, Pozycja końcowa, Powrót z nożyc.
- Panel → Filmy → „Tor sztangi i prędkość”: gdy szkielet filmu jest policzony, „Ciąg” dzieli się na trzy fazy:
  - Pierwszy ciąg: od startu do pierwszego wyprostu kolan (wzrost o co najmniej 15°);
  - Minięcie kolan: ponowne ugięcie o co najmniej 5°;
  - Drugi ciąg: do największej prędkości sztangi.
- W tabeli faz prędkość szczytowa jest osobno dla pierwszego i drugiego ciągu.
- Pod osią czasu jest wykres „Kąt kolana ze szkieletu” w tej samej skali czasu.
- Szkielet policzony po analizie toru przerysowuje fazy sam (`rapRe` → `box._re`).
- Bez szkieletu, z dziurami w szkielecie (poniżej 60% klatek) albo bez ponownego ugięcia kolan zostaje sam „Ciąg”.
- Poprawka po przeglądzie: „Analizuj” w panelu kończył się „Analiza przerwana: kn is not defined”, bo pomocnik `kn` w `torBind` nie trafił do kodu. Na main był też błąd `r.t0 = t0` poza zasięgiem `t0` w Filmach, przez który nie pokazywał się Raport z filmu. Teraz `torBind` sam ustawia `res.t0`. Nowy test UI klika „Analizuj” z podstawionym `track`; wcześniejsze testy wołały `rapDraw` wprost albo przyjmowały „przerwana” jako wynik.
- Aplikacja klienta szkieletu nie liczy, więc ma tylko nowe nazwy.

## Ustalenia

- Damian zaakceptował nazwy z tabeli (AWF Poznań) oraz prędkości osobno dla obu ciągów.
- Podział liczony jest z kąta kolana, a nie z wysokości sztangi: ta sama chwila ugięcia kolan wypada u różnych osób na różnej wysokości. Wynik jest przybliżeniem, bo film z jednej kamery z boku daje błąd kątów rzędu 10–20°.
- Progi `LIFT_KNEE` (15°, 5°) czekają na strojenie na prawdziwym filmie [DO POTWIERDZENIA].
- Prędkość opadania i wysokość przyjęcia w % odłożone.
- Źródło parametrów toru: Hsieh i in., PMC6628121. Udane i nieudane rwania tym samym ciężarem różniły się mniejszym zejściem i ruchem sztangi w poziomie, a nie wysokością ani prędkością.

## Do nauki

- Zmiana rusza **dane / logikę** (`web/lib.js`: `LIFT_PH`, `LIFT_KNEE`, `kneeSplit`, `liftPhases(res, grp, kn)`, wykres w `liftHTML`) z testem w `tests/lib.test.js`.
- Rusza też **ekran** panelu: `web/trener.js` (`szkKnee`, `torBind` z `ex.knee`) i `web/trener.css` (`.kn`, `lf-c1`, `lf-tr`, `lf-c2`).
- Ramy bez zmian: kolory z istniejących tokenów `--k0`, `--k1`, `--k5`. Wpis jest w `docs/wyglad.md` i `web/styl.html`.
- Szkielet i tor sztangi mają różne zegary. Łączy je `res.t0` (chwila startu toru w filmie) plus `res.t[k]`, tak jak w raporcie z filmu (`repPose`).
