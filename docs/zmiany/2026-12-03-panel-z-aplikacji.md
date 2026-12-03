# Przycisk „Panel trenera ›” także w aplikacji z ikony (3.12.2026)

## Zrobione

- Damian nie widział „Panel trenera ›” w zakładce Trener na iPadzie. Przycisk pokazywał się tylko przy `tr_dev` w pamięci przeglądarki, a ustawia go dopiero logowanie do panelu. Aplikacja z ikony na ekranie głównym ma osobną pamięć niż Safari (i iOS potrafi ją wyczyścić), więc tam przycisku nie było. Dzisiejsze PR-y (#217–#226) tego nie ruszały.
- `getData` (Code.gs) zwraca `cfg.coach = true`, gdy klucz należy do klienta z właściwości `TRENER_KLIENT` („Mój trening” z panelu → Ustawienia). Poza trybem „Prowadź”.
- `renderTrener` (app.js) pokazuje przycisk przy `tr_dev` **albo** `cfg.coach`; w „Widoku klienta” dalej bez przycisku.
- Test UI „Panel trenera tylko na urządzeniu trenera” dostał przypadek bez `tr_dev`, z `cfg.coach`.

## Ustalenia

- Klient nadal nie widzi przycisku: `cfg.coach` dostaje tylko klucz trenera. Gdyby nawet ktoś wszedł na `trener.html`, bez logowania Google trenera nic nie zobaczy.
- Wymaga wdrożenia Apps Script (robi je automat po scaleniu). Przed nim działa obejście: panel w Safari, `likegreekgod.github.io/trening/trener.html`.

## Do nauki

- To zmiana **DANYCH** (serwer dokłada jedną flagę w `cfg`) i małej części **EKRANU** (warunek w `renderTrener`), bez ruszania ram (`tokens.css`, `wyglad.md`).
- Lekcja: pamięć telefonu (`localStorage`) nie jest pewnym miejscem na „kim jestem”. Na iPhonie i iPadzie Safari i aplikacja z ikony mają osobne pamięci, dlatego to, co musi działać zawsze, lepiej brać z serwera (jak przeczytane komentarze w #208).
