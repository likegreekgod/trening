# 28.12.2026 · Kompleksy jako osobna grupa w podsumowaniu bojów

## Zrobione

- Podsumowanie_OLY: kompleks z bojem albo ciągiem („Clean + Front Squat”, „Snatch Pull + Snatch”) ma cztery własne kolumny na końcu: `NL_kompleksy`, `int_kompleksy_%`, `NL_kompleksy>90`, `max_kompleks`.
- Kompleks nie wchodzi już do `NL_R` … `NL_I`, `int_*`, stref %, `NL>90`, `max_R` / `max_P` ani `NL_prob_R` / `NL_prob_P`.
- Bloki, „najlepsze boje”: najcięższy kompleks osobno, np. „P 90 kg (Clean); kompleks 95 kg (Clean + Front Squat)”.
- Zmiana obejmuje też starsze tygodnie, bo podsumowanie liczy się od nowa z całego Logu.

## Ustalenia

- Damian 28.12: Clean w kompleksie robi się inaczej niż sam Clean, więc nie sumujemy ich w jednej liczbie. Podział kompleksu na części odrzucony.
- Bez zmian: serie, tonaż, partie, `NL_razem`, rekordy (kompleks miał już własną historię).
- Ostrzeżenia dalej liczą kompleksy razem z bojami: spalone, skuteczność, skok NL > 90%, ciężar ponad plan, taper przed startem. `K_value` też bez zmian. Ciężki albo spalony Clean obciąża tak samo w kompleksie.
- „Clean & Jerk” (bez plusa) to cały podrzut, a nie kompleks. Grupa `I` albo `PS` wpisana w planie wygrywa, więc kompleks pomocniczy zostaje poza bojami.
- Suma powtórzeń w kompleksie jak w Catalyst Athletics (2(1+1) = 4 powtórzenia): https://catalystathletics.com/olympic-weightlifting-workouts/help/

## Do nauki

- Rusza tylko **dane** (`apps-script/Code.gs`: `cxLift_`, `computeSummary_`, `computeBlocks_`). Bez zmian w ekranach i w tokenach.
- Grupa do statystyk i grupa do ostrzeżeń to dwa różne pytania: „co ćwiczył” i „czy było za ciężko”. Dlatego kompleks jest osobno w liczbach, a razem w sygnałach.
- Zakładki wynikowe liczą się od nowa z Logu, więc zmiana reguły nie wymaga poprawiania starych danych.
