# 25.12.2026 · Jerk po polsku: „Bicie…”

## Zrobione

- Polskie nazwy odmian jerka według Damiana: Split Jerk = Bicie na nożyce, Power Jerk = Bicie na unik, Push Jerk = Bicie na unik bez rozbicia nóg, Squat Jerk = Bicie do siadu, Jerk From Blocks = Bicie góry z bloków. Odmiany zza karku, z pauzą i chwytem rwaniowym tak samo.
- „Bicie…” jest rozpoznawane jako bój (grupa P): światła, sufit dnia, fazy z toru sztangi i liczenie w arkuszu. Do tej pory trafiało do „Inne”.
- Samo „Bicie góry” wskazuje Split Jerk, tak jak „Jerk”.
- Zamiennik „Podrzut ze stojaków” to teraz „Bicie góry z bloków”.

## Ustalenia

- Zarzut = Clean, podrzut = Clean & Jerk (cały bój), bicie góry = Jerk. „Wybicie” zostaje tylko jako faza ruchu (Jerk Dip, Jerk Drive, tor sztangi).
- Push Jerk i Power Jerk to osobne ćwiczenia: w push jerk stopy zostają na podłodze, w power jerk przestawiają się do pozycji przysiadu ([Catalyst Athletics](https://catalystathletics.com/exercise/405/Push-Jerk)).
- Dawne „Wybicie nożycowe”, „Podrzut nożycowy” itd. są w `CW_WYCOFANE`. Po wdrożeniu trzeba raz kliknąć „Wczytaj bazę ćwiczeń”. W Planie i Logu nikt ich nie używał, więc historia się nie zmienia.
- „Podbicie” i „rozbicie” nie robią z ćwiczenia boju: słowo musi się zaczynać od „bicie”.

## Do nauki

- Rusza **dane / logikę**: nazwy w `apps-script/Cwiczenia.gs`, rozpoznawanie grupy w `groupOf_` (`apps-script/Code.gs`) i `groupOf` (`web/lib.js`). Ekrany i ramy bez zmian.
- Ta sama reguła jest w dwóch plikach, bo telefon musi działać bez sieci, a arkusz liczy po swojemu. Zmieniasz jedną, zmień drugą.
- Sama zmiana napisu może zepsuć zachowanie, gdy kod rozpoznaje coś po nazwie. Dlatego najpierw reguła, potem nazwy.
