# 8.12.2026 · Omówienie filmu głosem, część 1: serwer

PR 1 z 3 (serwer → panel: nagrywanie → aplikacja klienta: odtwarzanie). Szkic i ocena techniczna: `/film-omowienie-szkic/` (2.12), wariant 1 „głos + ruchy filmu” wybrany przez Damiana 8.12. Strona testowa `web/test/glos/` (4.12): rozjazd głosu z filmem na iPadzie 37 ms.

## Zrobione
- Nowa kolumna Logu `omowienie` (na końcu, po `strony`): scenariusz omówienia, JSON `{v: 1, f: id pliku głosu, dur, mime, at, ev: [{t, k, …}]}`. Ruchy `k`: `play` (chwila filmu `at`, tempo `r`), `pause`, `seek`, `rate`, `draw` (jeden rysunek w formacie `Log.rysunki`), `undo`, `clear`; `t` = chwila w nagraniu.
- Nowy plik `apps-script/Omowienie.gs`: czyste `omowienieNorm_` (walidacja, kolejność po `t`, limity: 3:00, 400 ruchów, 40 000 znaków), `omInfo_`, `omKom_`, `omCzas_`, `glosOk_` (tylko `audio/*`, do 25 MB).
- Panel (TR_FNS): `trOmowienieWgraj(id, meta)` = sesja resumable na Dysku w folderze serii klienta (`uploadInit_` z `kind: 'glos'`, plik `<data>_<jednostka>_<ćwiczenie>_s<seria>_omowienie_<czas>.m4a`), `trOmowienie(id, week, day, order, set, om, {kom})` = zapis scenariusza (puste = usuń); domyślnie dopisuje na górze `komentarz_trenera` linię „🎙 Omówienie m:ss” (klient dostaje NOWE i wieczorny mail bez zmian w mailach); poprzedni plik głosu idzie do kosza Dysku.
- Klient (API_FNS): `glosPart` = plik głosu kawałkami jak `filmPart` (wspólne `drivePart_`), tylko seria tego klienta i tylko nagranie z jego folderu (`filmWlasny_` z rodzajem `glos`). Nie ma go w `LIVE_FNS`.
- `trPulpit` → `videos[].om` (scenariusz serii z filmem) dla panelu.

## Ustalenia
- Plik głosu leży obok filmu w folderze serii, więc eksport RODO (`filmy.csv`) i „Usuń dane klienta” obejmują go bez zmian.
- `filmWlasny_` / `glosOk_` przy znanym typie pliku patrzą tylko na typ (film `.mp4` nie przejdzie jako głos); rozszerzenie liczy się tylko przy pustym albo `octet-stream`.
- Aplikacja i panel bez zmian: przyciski przyjdą w PR 2 (panel) i PR 3 (klient).

## Do nauki
- Warstwa **dane / logika**: tylko `apps-script/` i testy, bez ekranu i bez ram (`tokens.css`).
- Nowa kolumna na **końcu** `LOG_HEADERS`, bo `logSet` zapisuje krótsze wiersze i nie skasuje omówienia; testy pozycji kolumn przesunięte o jeden.
- Nowy plik `.gs` trzeba dopisać do `tests/load-code.js`, inaczej testy go nie widzą (`clasp push` bierze wszystkie pliki sam).
- `filmPart` i `glosPart` to jedna funkcja `drivePart_` z rodzajem pliku: ta sama kontrola dostępu, bez kopiowania kodu.
