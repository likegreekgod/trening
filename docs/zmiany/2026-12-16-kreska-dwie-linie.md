# 16.12.2026 Kreska pod nazwą ćwiczenia w dwóch liniach

## Zrobione

- Otwarte ćwiczenie w zeszycie: nazwa w dwóch liniach (np. „Dumbbell Incline Bench Press”) ma linie dalej od siebie (odstęp 1,32 zamiast 1,02), a kreska stoi 5 px pod tekstem, więc kreska pod pierwszą linią nie wchodzi już na litery drugiej. Nazwa w jednej linii wygląda jak dotąd.
- Sprawdzić na telefonie: ćwiczenie z długą nazwą, jasny i ciemny motyw.

## Ustalenia

- Damian wybrał wariant 2 z trzech (szkic `/mnt/project-files/podkreslenie-nazwy-szkic/v2-warianty-*.png`: 1 jedna kreska pod całą nazwą, 2 pod każdą linią luźniej, 3 krótka kreska).

## Do nauki

- Zmiana EKRANU, jedna reguła w `web/zeszyt.css` (plus zasada 12 w `docs/wyglad.md`).
- `line-height` to wysokość linii tekstu; podkreślenie (`text-decoration`) rysuje się pod każdą linią z odstępem `text-underline-offset`. Gdy odstęp jest większy niż przerwa między liniami, kreska wchodzi na następną linię.
