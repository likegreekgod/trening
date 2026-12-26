# Przegląd 25.12, PR 3: panel i liczby (26.12.2026)

## Zrobione

**Liczby**
- **Fazy boju:** rwanie ze zwisu nie jest już „Biciem góry” (start w dół oznacza bicie góry tylko w grupie P), a podrzut z zarzutem bez głębokiego siadu pokazuje obie części. Ruch kończy bezruch o długości pauzy (`liftHold`).
- **Statystyki:** próba FAIL nie wchodzi do NL w Podsumowanie_cw. Tonaż w szkicu bloku AI i w oknie jednostki liczy się jak w podsumowaniu (bez nieodhaczonych, sekcji R i serii na czas).
- **EMOM:** zmiana trybu w panelu i w Claude zdejmuje dawne „EMOM …” z nazwy, też w zapisanych seriach. `dopisz_wykonane` pilnuje reguł EMOM i przenosi tryb na kolejne tygodnie.
- **Wspólne nazwy:** partie i wnioski trenera łączą nazwy tak samo jak historia. Tor w Claude bierze grupę boju z planu i bazy, nie z samej nazwy (`videos[].group`).

**Panel**
- **Filmy:** zmiana filmu przerywa śledzenie talerza i szkielet. Raport trafia w dobrą chwilę, gdy początek toru był ucięty (`trackTrim` → `from`). Film dłuższy niż 10 s liczy szkielet od bieżącej chwili. Skomentowany film ma ✓ na liście „Wszystkie”.
- **Omówienie głosem:** drugie „Omów” nie pyta drugi raz o mikrofon, zgoda po zamknięciu filmu go nie zostawia włączonego, a zegar ruchów staje tylko razem z nagraniem. Po odsłuchu wraca dawne tempo filmu.
- **Dziś:** dwa szybkie odhaczenia zostają oba. **Szablon** o tej samej nazwie ostrzega przed zastąpieniem. **Tonaż** na początku tygodnia bez „−100%”.
- **Wygląd:** przyciski przy błędzie filmu czytelne na czarnym tle, pigułki serii w ciemnym motywie, fazy boju mieszczą się w kolumnie, przyciski szablonu obok nazwy, nazwa ćwiczenia w „Edytuj” bez ramki.

**Aplikacja klienta:** „Dyspozycja” mieści się w menu na 320 px, kosz nie nachodzi na „fail”, komunikat od 768 px pokazuje się pod oknem.

Do sprawdzenia: panel → Filmy → rwanie ze zwisu → „Analizuj” → fazy „Rwanie”; w połowie liczenia przejść na inny film.

## Ustalenia

- Na telefonie komunikat dalej może zasłonić dół okna: okno sięga krawędzi ekranu. Dotyk przechodzi przez komunikat, który sam znika.
- Fazy sprawdzone tylko na torach syntetycznych. Progi do potwierdzenia na prawdziwych filmach.
- Dawne serie pod nazwą „EMOM …” zostają w arkuszu, dopóki trener nie zmieni trybu ćwiczenia. Statystyki łączą je i tak.

## Do nauki

- Zmiana rusza **DANE** (`apps-script/`, `web/lib.js`, `mcp/`) i **EKRAN** (`web/trener.js`, CSS). Ram (`tokens.css`) nie.
- Trzy uwagi miały jedną przyczynę: ta sama klasa CSS w dwóch miejscach (`.szh` w Kalendarzu i Szablonach, `.pn` w Planie i Wnioskach). Nowa część dostaje własną klasę.
- Długa praca w tle (śledzenie, szkielet, mikrofon) musi po każdym czekaniu sprawdzić, czy ekran, dla którego powstała, jeszcze istnieje.
