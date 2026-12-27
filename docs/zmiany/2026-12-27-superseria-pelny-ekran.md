# 27.12.2026 · Superseria na pełnym ekranie, jak EMOM

## Zrobione

- W ramce superserii (i obwodu) przycisk „Prowadź superserię”. Pełny ekran pokazuje wszystkie ćwiczenia rundy, a bieżące jest podświetlone i ma przyciski kg i powtórzeń. Ocena zapisuje serię i przechodzi do następnego ćwiczenia.
- Zegar do wyboru: „Przerwa” (zawsze ten sam odpoczynek po rundzie, domyślnie 1:30, krok 15 s) albo „Runda co” (nowa runda równo co 1–10 min, domyślnie 3:00, krok 30 s). Wybór zostaje w telefonie i działa też na zwykłej liście.
- Poprawka w trakcie: dotknięcie zrobionego ćwiczenia albo kratki na pasku rund.
- Ćwiczenia na czas mają stoper, „/str” osobno lewą i prawą, zakres „8–12” wymaga ustawienia liczby powtórzeń.
- Błąd: w ostatniej rundzie przerwa ruszała już po pierwszym ćwiczeniu, zamiast po całej rundzie (też na zwykłej liście).
- Błąd: „A1” i „A2” dotykały ramki superserii.
- Błąd: wybrana zakładka dolnego menu zachodziła na cyfry przerwy.
- Do sprawdzenia na telefonie: cała superseria z „Przerwa” i z „Runda co 2:00”, sygnał na koniec przerwy, „Zmniejsz” i powrót.

## Ustalenia

- Zegar „Runda co” nie przeskakuje sam: runda dłuższa niż ustawiony czas kończy się dopiero oceną ostatniego ćwiczenia i następna rusza od razu, a zegar liczy od nowa.
- Gdy aplikacja nie zna początku rundy (np. po przeładowaniu w trakcie), po tej rundzie daje zwykłą przerwę.
- Odrzucone: sama nazwa ćwiczenia na środku ekranu (pusto) i EMOM na zmianę (minuta A1, minuta A2).
- Zapis serii i arkusz bez zmian. Zegara nie ma w planie trenera, to wybór w telefonie.
- Szkice: `/mnt/project-files/superseria-ekran/`.

## Do nauki

- Rusza **ekran** (`web/app.js`, `web/app.css`, `web/zeszyt.css`) i małą **logikę** w `web/lib.js` (`circuitOpt`, `circuitStep`, `circuitBreak`, `circuitState`). Bez arkusza i bez nowych tokenów.
- Oba zegary to ta sama przerwa, tylko inaczej policzona: stała liczba sekund albo „czas rundy minus to, co już minęło”. Dlatego nie ma drugiego licznika.
- Pełny ekran nie pamięta serii, tylko rysuje się z wierszy na karcie. Jedno źródło danych = nic się nie rozjedzie po „Zmniejsz”.
- Błąd przerwy w ostatniej rundzie znalazł nowy test, który przeszedł cały obwód krok po kroku. Stary sprawdzał tylko koniec.
