# 3.12.2026 · Szybki start aplikacji przy słabym zasięgu

## Zrobione

- Punkt W1 przeglądu dostępności i wydajności: `web/sw.js` brał każdy plik aplikacji najpierw z sieci i dopiero po błędzie z pamięci telefonu. Przy sieci, która odpowiada, ale bardzo wolno (siłownia w piwnicy), start trwał w pomiarze 72 s. Teraz pliki z listy `SHELL` są od razu z pamięci telefonu, a sieć jest potrzebna tylko do danych (API, jak dotąd z kolejką offline z #215 i #216).
- Nowa wersja dalej dociera: każda publikacja zmienia `VERSION` w `sw.js` (`pages.yml`), przeglądarka sama sprawdza `sw.js` przy otwarciu, nowa wersja pobiera komplet plików do nowej pamięci (z pominięciem pamięci HTTP, `cache: 'reload'`), a starą usuwa. Klient widzi nową wersję przy kolejnym otwarciu aplikacji, tak jak dotąd w praktyce.
- Bez publikacji (`VERSION` = `dev`, `npm run serve`) plik z pamięci i odświeżenie w tle, więc zmiana jest widoczna po drugim wczytaniu.
- Panel trenera bez zmian: jego pliki i wspólne pliki (`tokens.css`, `ikony.js` …) wczytane przez `trener.html` idą dalej z sieci (panel nie ma trybu offline, a świeży `trener.js` ze starymi wspólnymi plikami mógłby się rozjechać).
- Przy okazji: do pamięci trafia tylko udana odpowiedź 200 (wcześniej także 404), a adres z kluczem klienta (`?k=…`) nie jest już osobnym wpisem w pamięci telefonu.
- Panel → Kalendarz: „! zaległa” i „5 ćw. · 14 serii” na karcie zaległej jednostki miały za niski kontrast (3,8:1, wymagane 4,5:1). Słabsze tło karty (5% zamiast 9% `--bad`) i ciemniejszy napis `i.la` (`web/trener.css`).
- `tests/a11y.js` czyta też kolory z `color-mix()` (Chromium podaje je jako `color(srgb …)`). Wcześniej test je pomijał i dlatego przepuścił błąd w Kalendarzu; teraz go łapał, a po poprawce przechodzi bez wyjątków.
- Testy UI: „słaby zasięg” (każdy plik odpowiada po 8 s, aplikacja ma plan w < 3 s i nie pyta sieci o pliki; na starym `sw.js` nie przechodzi) i „nowa publikacja dociera” (nowa `VERSION` → nowe pliki, stara pamięć usunięta).
- Do sprawdzenia: na siłowni ze słabym zasięgiem otworzyć aplikację z ikony → plan od razu; po publikacji zmiany otworzyć aplikację dwa razy → nowa wersja.

## Ustalenia

- Wybrany wzorzec „cache-first z wersjonowaniem” (pamięć najpierw, świeżość przez nową `VERSION`), a nie „stale-while-revalidate” przy każdym otwarciu: ten drugi pobierałby w tle cały komplet plików (ok. 1,3 MB) przy każdym starcie, także na słabej sieci i limicie danych. Źródła: [web.dev Offline Cookbook](https://web.dev/articles/offline-cookbook), [MDN: PWA caching](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching).
- Pierwsze otwarcie po publikacji pokazuje jeszcze poprzednią wersję (nowa instaluje się w tle). Celowo bez samoczynnego przeładowania strony, bo mogłoby przerwać trening.
- Czytanie na głos (punkt z raportu) pominięte na prośbę Damiana.

## Do nauki

- Rusza LOGIKĘ (`web/sw.js`: skąd telefon bierze pliki) i jeden EKRAN panelu (`web/trener.css`, Kalendarz); ram wyglądu (`tokens.css`) nie.
- Service worker to „pośrednik” między stroną a siecią: każde zapytanie strony przechodzi przez jego `fetch` i to on decyduje, czy odpowiedź da pamięć, czy sieć.
- Pamięć najpierw działa tylko razem z wersją: bez zmiany `VERSION` telefon nigdy nie dostałby nowych plików. Dlatego `VERSION` w repo zostaje `dev`, a numer nadaje publikacja.
- Test, który nie widzi części przypadków (tu kolorów z `color-mix`), daje fałszywe poczucie bezpieczeństwa: najpierw poprawić test, potem to, co znajdzie.
