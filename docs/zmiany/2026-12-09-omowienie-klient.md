# 9.12.2026 · Omówienie filmu głosem, część 3: odtwarzanie u klienta

PR 3 z 3 (serwer #270 → panel #272 → **aplikacja klienta: odtwarzanie**). Wariant 1 „głos + ruchy filmu” wybrany przez Damiana 8.12.

## Zrobione
- Komentarz do serii z omówieniem (`Log.omowienie` przy serii z filmem) ma przycisk „🎙 Omówienie · 1:23” (`.cn-ob`, `cnOm`) obok „▶ Film”, na Treningu i w zakładce Trener; przy uwadze do kilku serii przy filmie swojej serii. Linia „🎙 Omówienie m:ss” nie jest już wypisywana jako tekst.
- Przycisk otwiera okno filmu (`openFilm(rk, sec, om)`) i od razu odtwarza głos: plik z Dysku kawałkami przez `glosPart` (wspólne `fvLoad` z filmem, pamięć strony `FVC` pod `om|<seria>`), zegarem jest głos, film i rysunki idą za scenariuszem (`RYS.omPlay` z części 2). Pole `.fv-om` (`fvOmHtml`, `fvOm`): „Posłuchaj omówienia” / „Pauza” / „Dalej”, suwak nagrania, zdanie stanu. „▶ Film” też pokazuje to pole, ale nie odtwarza samo.
- Lib: `coachNotes` dokłada `om` (`omParse`) i usuwa linię omówienia z tekstu, `notesMerge` przenosi `om` do `films`, nowe `OM_KOM`, `omIs`, `omTime`.
- Testy: `tests/lib.test.js` „omówienie u klienta”, `tests/ui.test.js` „Omówienie filmu głosem u klienta” (syntetyczny głos WAV 2,5 s), zrzuty `film-omowienie.png` i `film-omowienie-ciemny.png`.

## Ustalenia
- Na czas odsłuchu film nie ma własnych przycisków (`controls`), tempo jest wyszarzone, a zatrzymywanie na zapisanych rysunkach (`RYS.stopper`) wyłączone: film prowadzi trener. Po końcu wszystko wraca.
- iPhone odtwarza dźwięk tylko z dotknięcia: element `Audio` powstaje w dotknięciu przycisku i dostaje `play()` od razu, zanim plik się wczyta. Gdy telefon mimo to odmówi, zdanie prosi o dotknięcie „Posłuchaj omówienia”.
- Omówienie bez linii w komentarzu (trener odznaczył „Też jako komentarz”) tworzy komentarz cichy (`quiet`): widać go z przyciskiem, ale bez „NOWE”, kropki przy „Trener” i maila.
- Bez sieci: zdanie „posłuchasz go po połączeniu z internetem”; omówienie nie jest w trybie „Prowadź” (`glosPart` tylko w `API_FNS`).

## Do nauki
- Warstwy: **ekran** (`web/app.js` okno filmu i lista komentarzy, `web/app.css`, opis w `docs/wyglad.md` i przykład w `web/styl.html`) i **dane / logika** (`web/lib.js`: `coachNotes`, `notesMerge`, `omTime` z testem w Node). Ramy (`tokens.css`) bez zmian.
- Serwer bez zmian: `glosPart` dała część 1, odtwarzanie `RYS.omPlay` część 2. Ta część tylko łączy gotowe klocki w aplikacji klienta, dlatego plan był w trzech PR-ach.
