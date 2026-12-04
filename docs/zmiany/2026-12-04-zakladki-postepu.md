# 4.12.2026 · Zakładki Postępu znów reagują na telefonie

## Zrobione

- Błąd z nagrania z Androida (Chrome): w Postępie dotknięcie zakładek Tydzień / Miesiąc / Blok / Siła nic nie zmieniało, a reszta aplikacji działała.
- Przyczyna: przewinięty w bok pasek zakładek dostawał klasę `fl` (zanikanie z lewej strony). Ta sama nazwa `.fl` to w `app.css` etykieta pola z `display:grid`, więc pasek zamieniał się z rzędu w siatkę. Wtedy przestawał się przewijać, gubił `fl`, wracał do rzędu i tak w kółko. Zakładki skakały pod palcem i dotknięcie trafiało w nic. Na komputerze pasek mieści się w całości i się nie przewija, więc błędu tam nie było.
- Poprawka: zanikanie ma własne klasy `fdl` / `fdr` (`renderPostep` w `web/app.js`, `.tabs.fdl` / `.tabs.fdr` w `web/app.css`). Wygląd bez zmian.
- Test UI „Postęp: przewinięty pasek zakładek zostaje w rzędzie i reaguje na dotknięcie” (ekran dotykowy). Na starym kodzie nie przechodzi.

## Ustalenia

- Nazwy klas stanu (zanikanie, zaznaczenie) nie mogą się pokrywać z klasami części (`.fl`, `.fr` w panelu, `.ok`). Krótka nazwa ze stylami w innym miejscu pliku potrafi po cichu zmienić układ.

## Do nauki

- Zmiana rusza tylko jeden ekran (Postęp), a nie ramy (`tokens.css`, `wyglad.md`) ani dane.
- CSS stosuje wszystkie reguły pasujące do elementu. `.row{display:flex}` i późniejsza `.fl{display:grid}` mają tę samą wagę, więc wygrywa ta niżej w pliku. Dlatego klasa dodana „tylko do maski” zmieniła cały układ.
- Pętla: JS na przewinięciu dodaje klasę → klasa zmienia układ → układ cofa przewinięcie → JS zdejmuje klasę. Takie sprzężenia najłatwiej złapać testem, który sprawdza stan po przewinięciu (`getComputedStyle(...).display`).
