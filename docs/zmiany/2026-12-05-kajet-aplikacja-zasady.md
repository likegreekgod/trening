# Kajet w aplikacji klienta: zasady (PR 1 z 4) · 5.12.2026

## Zrobione
- `docs/wyglad.md`: sekcja „Kajet (aplikacja klienta)”: zeszyt treningowy (11 zasad) i kolejność przejścia ekranów; w sekcji panelu odnośnik zamiast „aplikacja bez zmian”.
- `web/styl.html`: przykład strony zeszytu w jasnym i ciemnym motywie (ćwiczenie, karteczka trenera, linijki serii z kwadratem: zrobiona, w kolejce, pusta; menu z fiszek).

## Ustalenia
- Damian wybrał 5.12 kierunek 1 „Zeszyt treningowy” z trzech (2: kajet poza ekranem Trening, 3: same kolory). Szkic na prawdziwej aplikacji i plansze przed / po: `/mnt/project-files/aplikacja-kajet-szkic/`.
- Bez nowych tokenów: aplikacja używa tokenów kajetu z panelu (`--paper`, `--board`, `--note`, `--flag-a`, kreda).
- Kolejne PR-y: 2 Trening (z porządkiem menu „⋯” z przeglądu UX 3.12, plik `web/zeszyt.css`), 3 Dziś, Plan i Trener, 4 Postęp i Dyspozycja. „Prowadź” i para dostają kartkę razem z ekranem Trening, bez zmian układu.
- Kwadrat odhaczenia ma widoczne 32 px przy polu dotyku 44 px (w szkicu 30 px wyglądało za mało na sali).

## Do nauki
- To zmiana **RAM**: tylko zasady (`docs/wyglad.md`) i żywe przykłady (`web/styl.html`). Żaden ekran aplikacji się nie zmienia.
- Dlaczego osobno: najpierw spisujemy, jak ma wyglądać zeszyt (seria = linijka, uwaga trenera = karteczka), potem każdy ekran tylko te zasady stosuje, zamiast wymyślać wygląd od nowa w każdym PR.
- Wygląd ekranów wejdzie osobnym plikiem `web/zeszyt.css` ładowanym po `app.css`, tak jak w panelu `kajet.css` po `trener.css`: łatwo porównać i w razie czego cofnąć.
