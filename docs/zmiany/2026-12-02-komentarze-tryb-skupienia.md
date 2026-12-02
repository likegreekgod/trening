# 2.12.2026 · Nowe komentarze trenera widać też w trybie skupienia

## Zrobione

- Pytanie Damiana „kiedy znika komentarz trenera”: w trybie skupienia (domyślny od 768 px, czyli na iPadzie) `fxDraw` chowała kartę „Trener skomentował” (`notesCard`) na każdym kroku. Klient z iPada widział nowe komentarze tylko na ekranie „Dziś” i jako kropkę na „Trener” w menu.
- `web/app.js` (`fxDraw`): karta zostaje widoczna na pierwszym kroku (jak „Od trenera” `#unote`) i na kroku, na którym klient wszedł, dopóki sam nie przejdzie dalej (`FXM`). „Przeczytane” chowa ją jak dotąd.
- `web/app.css`: usunięty `#cn-all{margin:12px 0 0}` (zostałość z czasu, gdy przycisk był sam). Przez ten margines „Przeczytane” było o 12 px wyższe niż „Wszystkie komentarze” w tym samym rzędzie (też na telefonie).
- Test UI „iPad klienta: nowe komentarze trenera w trybie skupienia” (820 × 1180, oba motywy; na starym kodzie nie przechodzi).
- Do sprawdzenia: iPad klienta z nowym komentarzem → Trening → karta nad ćwiczeniem; „Następne” → karta znika; „Przeczytane” → nie wraca.

## Ustalenia

- Kiedy komentarz przestaje być „nowy” (bez zmian): wejście w zakładkę Trener, „Przeczytane”, odpowiedź albo film z komentarza; przeczytane są na serwerze (Klienci AB, #208). Wraca jako nowy po zmianie treści (klucz = skrót tekstu, `coachNotes`). Z zakładki Trener nie znika nigdy, chyba że zniknie wiersz w arkuszu albo tekst.

## Do nauki

- Rusza tylko EKRAN (`web/app.js` `fxDraw`, `web/app.css`), bez ram wyglądu (`tokens.css`, `wyglad.md`) i bez danych.
- Tryb skupienia nie usuwa kart z DOM, tylko chowa klasą `fx-off`; o tym, co widać na kroku, decyduje jedna lista warunków w `fxDraw` (`keep`).
- Margines przycisku w rzędzie flex rozciąga sąsiada (`align-items: stretch`), więc nierówne przyciski to zwykle margines, nie wysokość.
