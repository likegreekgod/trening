# Testy: zawodne testy UI pod obciążeniem, daty po północy w Polsce i kontrakt nazw API (3.12.2026)

## Zrobione
- Przegląd testów w nocy 2/3.12: 5 zwykłych przebiegów `npm test` (wszystkie zielone), 5 z przesuniętym zegarem (północ, sylwester, +7 / +60 / +200 dni, zielone), przebiegi w strefie czasowej Polski i 2 × 3 przebiegi naraz (obciążony komputer, jak wolniejszy CI). Raport z listą poprawek: `/mnt/project-files/testy-przeglad/raport.md` (poza repo).
- Pod obciążeniem padło 5 testów UI (każdy raz na kilka przebiegów). We wszystkich ten sam powód: test sprawdzał wywołanie API zaraz po kliknięciu (albo po stałym `waitForTimeout`), a zapytanie dochodziło do atrapy chwilę później. Poprawione:
  - „Zmiany w jednostce (light / dark)”: `editPlan` przy zamianie na stałe,
  - „Czas treningu: przypadkowy start…”: `logSession`,
  - „Odpowiedź na komentarz trenera…”: `replyNote` przy usunięciu odpowiedzi,
  - „Film: kamera przy każdej serii…”: znacznik filmu `.cam` bez żółtego „pend”,
  - „Okno kamery: Film + ścieżka + VBT…”: zapis analizy (`logSet` ze ścieżką) po zamknięciu okna.
- W strefie czasowej Polski między 0:00 a 1:00 (latem do 2:00) padało 6 testów UI („Zmiany w jednostce” × 3, „Prowadź bez planu na dziś”, „Prowadź na tablecie”, „Prowadź parę”): dane testowe brały „dziś” z `toISOString()`, czyli datę UTC, która wtedy jest jeszcze wczorajsza, a aplikacja liczy dzień lokalnie. W CI (UTC) tego nie widać; u Damiana na komputerze po północy tak. Teraz wszystkie daty względne w `tests/ui.test.js` idą przez `dayRel(n)` / `isoLocal(d)` (data lokalna, jak w aplikacji). Aplikacja była w porządku.
- Nowy pomocnik w `tests/ui.test.js`: `callsOf(calls, fn, n)` czeka (do 5 s), aż atrapa dostanie n wywołań `fn`, i zwraca ich argumenty.
- Nowy test w `tests/code.test.js` „kontrakt API”: każda nazwa funkcji serwera wpisana w `web/app.js`, `web/trener.js` i `mcp/src/tools.js` jest na liście, przez którą `doPost` ją przepuści (`API_FNS` / `LIVE_FNS` / `TR_FNS`). Testy UI i MCP mają atrapy API, więc literówka albo zmiana nazwy po stronie serwera przechodziła w nich na zielono.

## Ustalenia
- Datę „dziś ± n dni” w testach UI licz przez `dayRel(n)`, nigdy `toISOString().slice(0, 10)` (data UTC).
- Wywołanie API w teście UI sprawdzaj przez `callsOf` (czeka na zapytanie), a nie po stałym `waitForTimeout`. Reszta takich miejsc (ok. 45) do przepisania stopniowo, przy okazji zmian w tych testach (lista w raporcie).

## Do nauki
- Zmiana tylko w testach (`tests/`), bez RAM, EKRANU i DANYCH; aplikacja działa tak samo.
- Lekcja: test „kliknij, odczekaj 100 ms, sprawdź” jest zakładem, że komputer zdąży. Na szybkim przechodzi zawsze, na obciążonym (CI, kilka rzeczy naraz) czasem nie. Lepiej czekać na sam warunek („przyszło zapytanie”) z limitem czasu.
- Lekcja 2: `toISOString()` zawsze podaje czas UTC. Polska jest o 1–2 h przed UTC, więc tuż po północy „dziś” według UTC to jeszcze wczoraj. Testy w chmurze (UTC) tego nie złapią, bo tam obie daty są równe.
- Lekcja 3: atrapa API sprawdza, co aplikacja wysyła, ale nie to, czy serwer zna tę nazwę. Do tego służy osobny test „kontraktu” między plikami.
