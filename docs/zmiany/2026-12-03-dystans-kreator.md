# Dystans (m) w kreatorze i w „+ Ćwiczenie” (3.12)

## Zrobione
- Kreator własnego treningu: przycisk przy ćwiczeniu przełącza po kolei „powtórzenia” → „na czas” → „dystans (m)” (domyślnie 10 powt. / 30 s / 20 m); zapis „20 m”, jak dystans z #203 (bez tonażu, bez stopera).
- „Prowadź” → „+ Ćwiczenie” i „✎ zmień plan”: trzeci przycisk „Dystans (m)” obok „Powtórzenia” / „Na czas”, pole „Metry”.
- Przełącznik `data-ktm` ma wartości `0` / `s` / `m` (było `0` / `1`).

## Ustalenia
- Zgłoszenie Damiana: „Carry nie ma metrów” (Zercher Carry w kreatorze na Androidzie). Arkusz i serwer już znały „m” (`timeUnit`, `unitOf_`), brakowało tylko wyboru w oknach.

## Do nauki
- Rodzaj zmiany: EKRAN (tylko `web/app.js`), bez ram (`tokens.css`, `wyglad.md`) i bez danych: format „20 m” w `Plan.powt` istniał od #203.
- Wspólna funkcja `tmOf(powt)` zamienia zapis z planu na stan przełącznika, więc kreator, „+ Ćwiczenie” i „zmień plan” czytają go tak samo.
- Test: `tests/ui.test.js` („Własny trening: Plan → …” i „Prowadź: ćwiczenie z masą ciała i na czas”).

## Przy okazji
- Test panelu „prywatne wnioski trenera przy filmie” raz padł po wciągnięciu main (pole komentarza puste): ta sama przyczyna co w #231, przerysowanie okna po wczytaniu filmu. Test czeka teraz na wczytany film (`#kf-ins` aktywny), zanim wpisze tekst.
