# 1.12.2026 · Wspólne części (PR 3 z 8 przeglądu po #195)

## Zrobione
- K3, jeden plik tokenów: `web/tokens.css` (kolory jasne i ciemne, czcionki, skala liter `--fs-1…7`, zaokrąglenia `--r-s` / `--r` / `--rc` / `--r-pill`, wysokości `--h` 44 px i `--h-main` 52 px, `--cta`) ładują aplikacja, panel i widok pary; trzy kopie tokenów i `@font-face` usunięte ze stron. Plik w `SHELL` w `sw.js`, testowe serwery podają `.css`, `tools/make-icons.js` czyta `--intro-*` z tego pliku. Widok pary ma teraz zaokrąglenie kart 18 px jak reszta (było 14).
- W1 + T4, cztery rodzaje przycisków w aplikacji klienta: główny (`.btn.p`, `.btn.go`, `.fx-nav .n`: kolor akcentu `--cta`, krój nagłówkowy 22 px wersalikami, 52 px), zwykły (`.btn`, `.pl`, `.tplan`, `.cn-fb`, `.cn-tb`: obrys, 15 px zdaniowo), cichy (`.ghost`, `.tr-more`, `.pk-more`, `.ow-new`, „Za trudno?”: tło `--surface-2`, bez przerywanej ramki), niszczący (`.btn.bad`, `.btn.x` „Usuń” odpowiedź: obrys i tekst `--bad`). Przełączniki (`.seg`, `.btn.tg`) i przyciski paska przerwy zdaniowo.
- W6, akcent tylko na akcji i znaczniku „teraz”: karta „Dziś” bez paska, „Od trenera”, „Trener skomentował”, „Następny”, notatka bloku, kolejka filmów i karta „Od trenera” na tablecie z paskiem `--ink-2`; „Film”, chwile filmu, „✎ zmień plan”, „+ Ćwiczenie” w trybie skupienia, ocena „Za trudno?” bez akcentu; pasek postępu dnia `--ok`; wybrane tempo filmu jak wybrana pigułka. W Planie przycisk główny „Przejdź do treningu” tylko przy dzisiejszym treningu, pozostałe zwykłe (`app.js`, klasa liczona raz w `cls`).
- W3, jedna wskazówka: `.tip`, `.wk-hint`, `.cn-s` krojem zwykłym 13 px w `--muted` (było mono 14 px i 12 px).
- D1: wolne dni w pasku tygodnia bez przezroczystości 55% (kolor `--muted` ma 5,4:1, problemem była przezroczystość); puste ✓ w `--olive` (4,0:1 jasny, 4,1:1 ciemny zamiast 1,5:1). Lista znanych wyjątków czytelności aplikacji (`A11Y_KNOWN_APP`) jest przez to pusta.
- W2: rozmiary połówkowe (12,5 / 13,5 / 14,5 px) i 11 px zamienione na skalę; test „skala liter” pilnuje, żeby rozmiarów spoza skali nie przybywało (147, `FONT_POZA_SKALA`, liczba tylko maleje).
- K2 + K6: `web/styl.html` (strona wzorów: 4 przyciski, pigułki, skala liter, kolory, zaokrąglenia, karta; bez skryptów) i `docs/wyglad.md` (jedyne źródło zasad wyglądu), odnośnik w `CLAUDE.md`. Test „styl.html = aplikacja” porównuje wygląd przycisku głównego, zwykłego i cichego ze stroną wzorów w obu motywach.

## Ustalenia
- Damian 1.12 wybrał wariant A szkicu: przycisk główny w kolorze akcentu (rdza w jasnym, bursztyn w ciemnym). Szkic: https://claude.ai/artifact/4QxhmKQn2ijrTsD9Ywc7ug, kopia `/mnt/project-files/przeglad-v195/pr3-szkic/` (poza repo).
- Reguły przycisków zostały w `web/index.html` na swoich miejscach (przeniesienie do osobnego pliku zmieniłoby kolejność reguł i wygląd kilkunastu miejsc); `styl.html` ma ich kopię pilnowaną testem. Osobne pliki CSS to PR 8 (K4).
- Pozostałe 147 rozmiarów spoza skali przenosimy przy zmianach ekranów, nie hurtem: hurtowa zamiana 14 → 15 px i 16 → 17 px zmieniłaby łamanie wierszy na wielu ekranach naraz (ryzyko jak B1).
- Panel trenera dostał tylko wspólny plik tokenów (bez zmiany wyglądu); przyciski panelu przechodzą na cztery rodzaje w PR 5.
- Numeracja serii „S1” (PRO) i „1” (PROSTY) bez zmian: to nie część wspólnych przycisków, wróci przy PR 6 (iPad klienta) albo na prośbę.
