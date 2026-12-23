# 23.12.2026: koniec treningu z rysiem, widoczny zapis i stare dane

## Zrobione

- Okno „Trening zrobiony” otwiera się od razu po „Zakończ i zapisz” i pokazuje, czy trener już ma trening („Wysyłam do trenera…” → „Trener ma Twój trening · 17:31”, bez sieci „czeka w telefonie”). Drugie dotknięcie przycisku nic nie robi. W „Prowadź” i przy poprawce zapisanego treningu przycisk mówi „Zapisuję…”.
- W oknie jest ryś: robi przysiad po treningu nóg, wyciskanie po treningu góry, a przy rekordzie albo całym tygodniu planu potem tańczy. Obok fakty: tydzień planu, rekord, passa tygodni. W „Prowadź” rysia nie ma.
- Ten sam ryś przy pierwszym wczytywaniu planu (bez danych w telefonie).
- Porównanie z poprzednim razem słowami zamiast „▼ 53 min”.
- Stare dane: pasek ruchu pod nagłówkiem i fiszka „Pokazuję dane z wczoraj, 21:40”, potem „Dane są już aktualne”.
- Do sprawdzenia na prawdziwym iPhonie i Androidzie: płynność rysia, ryś bez sieci, brak prostokąta wokół rysunku w obu motywach.

## Ustalenia

- „Żywa poza” (Damian 23.12): oryginalny rysunek i ruch o kilka stopni. Duże zgięcia z jednego płaskiego rysunku psują kształt nóg. Pełny ruch z modelu wideo sprawdzany osobno; gdyby wyszedł, podmienia się same pliki `rys-*.mp4`.
- MP4, nie animowany WebP: przy tej samej jakości ok. 5 razy mniej. Film idzie do odtwarzacza jako blob, bo Safari pyta o film kawałkami, a service worker oddaje z pamięci tylko cały plik. Rysunki są w `SHELL`, filmy dochodzą do pamięci po pierwszym odtworzeniu.
- Bez poziomów i wyboru zwierzaka: czekają na kolejne zaakceptowane formy (100 poziomów, nowa forma co 5).
- `AGENTS.md` sekcja 5: w `web/img/` dopuszczony MP4 z rysunkiem WebP o tej samej nazwie.

## Do nauki

- Ekran i trochę danych, bez ram: `tokens.css` się nie zmienia, nowe części opisuje `docs/wyglad.md`.
- `web/rysiek.js` tylko pokazuje rysunek i film. Co pokazać, liczy czysta funkcja `petMoves` w `web/lib.js`, więc regułę da się sprawdzić testem bez przeglądarki.
- Okno przed odpowiedzią serwera to „optymistyczny interfejs”: zapis i tak czeka bezpiecznie w kolejce, więc nie trzeba trzymać klienta przed pustym ekranem. Ważne, żeby napis mówił prawdę: „Trener ma” dopiero po odpowiedzi.
