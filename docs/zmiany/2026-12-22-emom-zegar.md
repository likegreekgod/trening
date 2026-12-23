# 22.12.2026 · EMOM: odliczanie, pauza, cooldown, poprawka rundy; wyłącznik wibracji

## Zrobione

- Karta EMOM: „Start za” 0 / 5 / 10 / 30 s (domyślnie 10 s, sygnał 3-2-1) i „Cooldown po” brak / 1 / 3 / 5 min (domyślnie brak). Wybór w telefonie (`emo_<klucz>`), widoczny tylko przed startem.
- Pełny ekran: „Pauza” zamiast „Zatrzymaj zegar”; „Wznów” rusza od tej samej sekundy, a po wybraniu innej rundy (− / +) daje jej pełną minutę. „Start minut” zaczyna od pierwszej niezapisanej rundy, nie od minuty 1.
- Poprawka zapisanej rundy w trakcie: strzałki ‹ › przy pasku rund albo dotknięcie kratki; zmiana kg i oceny zapisuje się od razu, zegar idzie dalej, po ocenie wraca bieżąca runda. W cooldownie można dopisać ocenę ostatniej rundy.
- Błąd: po przerysowaniu treningu (odświeżenie danych, powrót) niezrobione serie wracały do kg z planu. Teraz biorą kg i powt. z ostatniej zapisanej serii (`followSaved`), we wszystkich ćwiczeniach. Poprawka wcześniejszej serii nie zmienia propozycji następnych, gdy dalej są już zapisane (`followRow`).
- EMOM: ocena 🟡 / 🔴 / ✖ nad planem nie cofa ciężaru następnej rundy do planu (zostaje podpowiedź w tabeli). Zwykłe serie bojów bez zmian.
- Własny trening: „+ seria” zawsze dostępna (do 40 serii), bez liczby. Limit `dod_serie` dotyczy tylko planu trenera.
- „⋯” treningu → „Dźwięk i wibracje”: osobno wibracja sygnałów i wibracja przy dotknięciu (`SG.tap`; dawniej ✓ serii i przytrzymanie dnia wibrowały mimo wyłącznika).
- Do sprawdzenia na telefonie: cały EMOM z pauzą i cooldownem, sygnał przy zablokowanym ekranie, wyłącznik wibracji.

## Ustalenia

- EMOM nie jest osobnym ćwiczeniem, tylko trybem (kolumna Planu `tryb`). Przełącznik w aplikacji, panelu i Claude to osobny PR.
- Cooldown to sam zegar: nic nie zapisuje w arkuszu.
- iPhone nie obsługuje wibracji ze strony, więc oba przełączniki są tam wyszarzone.
- Szkice: `/mnt/project-files/emom-start-cooldown/`.

## Do nauki

- Rusza **ekran** (`web/app.js`, `web/app.css`) i małą **logikę** w `web/lib.js` (`emomStart`, `emomAt`), bez arkusza i bez nowych tokenów.
- Zegar nie odlicza sekund, tylko zapisuje chwilę startu i za każdym razem liczy różnicę do teraz. Dlatego przeżywa tło i przeładowanie, a pauza to po prostu zapamiętana różnica.
- Propozycja ciężaru żyła tylko na ekranie (w polu), więc znikała przy każdym rysowaniu od nowa. Stan, który ma przetrwać, trzeba odtwarzać z danych (z zapisanych serii).
