# Wersja aplikacji w zakładce Błędy (4.12.2026)

## Zrobione
- `reportErr` (`web/app.js`) wysyła do `logError` także `ver` = numer wersji z `sw.js` (`swVer`), więc kolumna „wersja” w zakładce Błędy nie jest już pusta. Serwer przyjmował to pole od dawna (`errRow_`).
- Test UI „Błędy aplikacji” czeka na zgłoszenie przez `callsOf` (zgłoszenie idzie teraz po odpowiedzi `sw.js`) i sprawdza pole `ver`.

## Ustalenia
- Diagnoza błędów u Mikołaja 1–3.12 (`scrollLockWatch`, `#help-b`, `ik`): każdy w dniu wyjścia nowego pliku. Dawny `sw.js` („najpierw sieć, bez sieci z pamięci” dla każdego pliku osobno) przy słabym zasięgu podawał starą stronę `index.html` z pamięci i nowy `app.js` z sieci. Jedno otwarcie stawało, treningi zapisały się normalnie. Od #222 (3.12, pliki z jednej pamięci wersji) to się nie miesza; po 3.12 5:47 nie ma nowych wpisów.
- Wersja w zgłoszeniu to wersja `sw.js`, który obsługuje telefon. Starsza niż ostatnia publikacja = telefon jeszcze na starych plikach.

## Do nauki
- Rusza tylko DANE / logikę (jedno pole w zgłoszeniu błędu), bez ram (`tokens.css`, `wyglad.md`) i bez ekranu.
- Pliki: `web/app.js` (`reportErr`), `tests/ui.test.js`. Serwer bez zmian, bo `logError` już zapisywał `ver`.
- Lekcja: zgłoszenie błędu warto zawsze wysyłać z numerem wersji. Bez niego nie dało się od razu powiedzieć, czy telefon miał stare pliki, i trzeba było wnioskować z dat.
