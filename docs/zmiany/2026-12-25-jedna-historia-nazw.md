# 25.12.2026 · Jedna historia ćwiczenia mimo różnych nazw

## Zrobione

- Ćwiczenie zapisane pod kilkoma nazwami („Rwanie”, „EMOM Snatch”, „Snatch”) ma jedną historię: „Ostatnio”, okno „Historia”, wykres siły, rekordy, raport bloku, „Jak ostatnio” i kg w szablonach.
- To samo w panelu (karta klienta, postęp toru sztangi), w Claude (`klient`, `tor`), u asystenta AI klienta i w podsumowaniach arkusza (e1RM, ćwiczenia, boje, bloki).
- Pokazujemy nazwę z ostatniego treningu klienta, bez „EMOM” z przodu.
- Naprawa: „Clean + Power Jerk” podpinało się pod „Power Clean & Jerk” (te same słowa, inne ćwiczenie). Teraz składa się z dwóch części: film i partie obu.
- Testy: 605 z 605.

## Ustalenia

- Zapisane serie w Logu zostają bez zmian. Nazwy łączy dopiero odczyt, więc da się to cofnąć i nie ma ryzyka dla danych.
- O tym, co jest tym samym ćwiczeniem, decyduje zakładka Ćwiczenia (nazwa, aliasy, te same słowa). Nowy alias w bazie łączy też starą historię.
- Wariant z pauzą, z deficytu, z podwyższenia, z kolan, izometryczny albo 1¼ ma własną historię, chyba że trener wpisze go jako dokładny alias.
- Nazwa spoza bazy łączy się tylko z identyczną nazwą (wielkość liter i „EMOM” z przodu bez znaczenia). Literówek aplikacja nie zgaduje.
- Odrzucone: przepisanie nazw w Logu (nieodwracalne, a kolejna inna nazwa i tak wróci).

## Do nauki

- Rusza **dane / logikę**: `apps-script/Code.gs` (`namesMap_`, `canonLog_`) i `web/lib.js` (`setNames`, `exKey`). Ramy i układ ekranów bez zmian.
- Serwer raz liczy małą mapę „nazwa → wspólna nazwa”, a wszystkie statystyki pytają o nią w jednym miejscu (`exKey`). Dzięki temu reguła nie jest powtórzona na każdym ekranie.
- Łączenie przy odczycie zamiast poprawiania zapisów to bezpieczniejszy wzorzec: błąd w regule poprawia się w kodzie, a nie w danych.
