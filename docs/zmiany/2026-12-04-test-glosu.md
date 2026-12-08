# 4.12.2026 · Strona testowa omówienia głosem

## Zrobione
- Nowa strona testowa `web/test/glos/` (po publikacji: `…/trening/test/glos/`). Na iPadzie nagrywa się głos i jednocześnie steruje filmem testowym (pauza, klatka, ±2 s, suwak, tempo, rysowanie). Potem strona odtwarza głos i te same ruchy filmu i liczy opóźnienia: przewinięcie, pokazanie klatki, rozjazd filmu z głosem, start głosu, a dla nagrania format, rozmiar, zdarzenie „stop” i przesunięcie głosu ze znaczników.
- Ta sama strona była artefaktem w Claude, ale tam Safari blokuje mikrofon (`NotAllowedError`), stąd wersja na GitHub Pages (https, mikrofon działa jak w panelu).
- Przeniesienie nagrania na inne urządzenie: „Pobierz plik” → AirDrop → „Wczytaj plik .json”. Najprościej: „Odtwórz tutaj” na tym samym iPadzie.
- Aplikacja, panel i `sw.js` bez zmian; strony nie ma w `SHELL`.

## Ustalenia
- Strona jest tylko do testu PR 3 z `/film-omowienie-szkic/ocena-techniczna.md` (wariant „głos + ruchy filmu”). Po decyzji o omówieniach można ją usunąć.
- Damian nie ma iPhone'a: iPad w Safari (ten sam WebKit) zastępuje test na iPhonie; ostatnie potwierdzenie dopiero u klienta z iPhone'em.
- Wyniki z 4.12 (bez mikrofonu, tykanie): iPad rozjazd 37 ms, przewinięcie 8 ms; Android (przeglądarka w aplikacji) rozjazd 6 ms. Brak jeszcze próby z wieloma przewinięciami.

## Do nauki
- Rusza tylko **nową stronę** w podfolderze `web/test/glos/`: ramy (`web/tokens.css`, `docs/wyglad.md`) i aplikacja bez zmian; strona tylko czyta `tokens.css` (kolory i czcionki).
- Podfolder, bo testy wyglądu (`progi szerokości`, `warstwy`) sprawdzają strony bezpośrednio w `web/`, a ta strona nie jest częścią aplikacji.
- `index.html` (wygląd) + `glos.js` (logika), bo blokada obcych skryptów (CSP) nie pozwala na skrypt wpisany w HTML.
- Główny pomysł: zegarem jest dźwięk (`audio.currentTime`), a film co klatkę porównuje się z tym, gdzie „powinien” być według zapisanych ruchów.
