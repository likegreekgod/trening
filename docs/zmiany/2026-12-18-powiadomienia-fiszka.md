# 18.12.2026 · Powiadomienia jako fiszka przy menu, łagodniejszy koniec przerwy

## Zrobione

- Krótkie komunikaty (`toast()`, np. „Zapisano ✓ · tylko dla Ciebie.”) to fiszka w kolorze zakładek, przyklejona do dolnego menu, zamiast ciemnego dymka z bursztynową kreską. Dotyk przechodzi pod spód, więc komunikat nie blokuje „+ Ćwiczenie” ani „Dalej”.
- Koniec przerwy: zamiast komunikatu „Koniec przerwy.” pasek przerwy zostaje na 3 s z napisem „Koniec przerwy” i następną serią („Seria 3 · 110 kg × 5”; po ostatniej serii „Dalej: …”, w obwodzie „Runda n”).
- Mignięcie ekranu przy końcu przerwy, EMOM i stoperze: jedno łagodne rozjaśnienie (do 25%, 1,2 s) zamiast trzech błysków; przy ograniczeniu ruchu w telefonie bez rozjaśnienia (dźwięk i wibracja bez zmian).
- Pasek „Jest nowa wersja” i baner końca przerwy w parze w tym samym stylu fiszki.
- Panel: napis na filmie (narzędzie „Napis” w rysowaniu) wpisuje się w polu paska narzędzi, bez okienka przeglądarki (Enter = wstaw, Esc = anuluj).
- Do sprawdzenia: koniec przerwy na telefonie (pasek 3 s, łagodne rozjaśnienie), komunikat po zapisie notatki w „Prowadź”, napis na filmie w panelu.

## Ustalenia

- Wariant C z trzech (A karteczka kremowa, B pasek okładki, C fiszka przy menu); szkic `/mnt/project-files/powiadomienia-szkic/`. Karteczki zostają dla treningów i uwag trenera, więc komunikat ich nie udaje.
- Mignięcie: dawniej 3 błyski po 0,5 s (2 błyski/s) na cały ekran przy kryciu 75%. Mieściło się w WCAG 2.3.1 (najwyżej 3 błyski na sekundę), ale cały ekran i duża zmiana jasności (zwłaszcza na ciemnej tablicy) to najbardziej ryzykowny rodzaj błysku. Teraz jedna zmiana jasności na 1,2 s, czyli poniżej 1 błysku na sekundę, i nic przy `prefers-reduced-motion`.
- Powiadomienie systemowe w tle zostaje (wygląd zależy od telefonu).

## Do nauki

- Zmiana rusza **ekran** (`web/app.css`, `web/app.js`, `web/para.css`, `web/trener.js`, `web/trener.css`, `web/rys.js`) i opis części w ramach (`docs/wyglad.md` „Powiadomienia”, `web/styl.html`), ale bez nowych tokenów: fiszka używa istniejących `--flag-a` / `--flag-ink`.
- Jedna funkcja `toast()` obsługuje ok. 70 komunikatów, więc wystarczyła zmiana jednej reguły CSS `#toast`, bez ruszania wywołań.
- `pointer-events: none` w CSS sprawia, że element widać, ale dotknięcie trafia w to, co pod nim.
- Koniec przerwy to nowa funkcja `restDone` obok `stopRest`: ten sam pasek `#rest` dostaje klasę `done`, a `restNow` szuka pierwszej niezapisanej serii ćwiczenia.
