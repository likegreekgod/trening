# 1.12.2026 · Testy przy każdym PR i sprawdzanie czytelności (PR 2 z 8 po przeglądzie)

## Zrobione
- `.github/workflows/testy.yml`: pełne `npm test` (serwer, lib, aplikacja i panel w Playwright) przy każdym PR zmieniającym `web/`, `apps-script/`, `tests/`, `tools/` albo zależności, i po scaleniu do `main`. Dotąd przy PR-ach nie biegł żaden test UI, a po scaleniu tylko testy serwera (`apps-script.yml`), więc błąd w wyglądzie wychodził dopiero na telefonie. Przy błędzie zrzuty z `tests/screens/` są w artefakcie „zrzuty”.
- `tests/a11y.js` (`probe`, `unknown`): jedno sprawdzenie ekranu dla aplikacji i panelu: kontrast tekstu wg WCAG 2.2, 1.4.3 (zwykły tekst ≥ 4,5:1, duży ≥ 3:1), czcionki ≥ 12 px, cele dotyku ≥ 44 px, bez poziomego przewijania.
- Aplikacja: test „Czytelność aplikacji” (Trening, Dyspozycja, Plan, Postęp, Trener × PROSTY / PRO × jasny / ciemny × telefon / iPad). Dotychczasowe `a11y(p)` w testach zostaje (czcionki i cele na wielu ekranach), nowy test dokłada kontrast i iPada.
- Panel: test „panel: czytelność” (Dziś, Kalendarz, Klienci, karta klienta: Przegląd / Plan / Sesje, Filmy, Ustawienia × telefon / iPad / komputer × jasny / ciemny; cele dotyku tylko na telefonie i iPadzie). Dotąd panel nie miał żadnego takiego sprawdzenia; z tym testem błąd „Wyloguj” z 27.11 (B2) wyszedłby od razu (sprawdzone: cofnięcie poprawki z #196 przerywa test).
- `A11Y_DUMP=plik` przy uruchomieniu tych testów zapisuje pełną listę problemów.

## Ustalenia
- Znane problemy z przeglądu są na listach `A11Y_KNOWN_APP` (`tests/ui.test.js`) i `A11Y_KNOWN_PANEL` (`tests/trener.test.js`) z opisem, skąd są. Nowy problem przerywa test; poprawiony trzeba skreślić z listy. Lista tylko maleje: PR 3 (wspólne części) i PR 5 (panel) mają ją wyczyścić.
- Żeby czerwony test blokował scalenie, Damian może w GitHubie włączyć ochronę gałęzi `main` z wymaganym sprawdzeniem „testy” (Settings → Branches). Bez tego test tylko ostrzega.
- 1.12 Damian wybrał ochronę gałęzi `main` z wymaganym sprawdzeniem „testy” (bez wymogu recenzji, admin dalej scala sam). Dlatego workflow biegnie przy każdym PR, bez filtra ścieżek: PR tylko z `docs/` albo `mcp/` czekałby inaczej bez końca na brakujące sprawdzenie. Ochronę włącza Damian w GitHubie (pośrednik sesji Claude nie ma dostępu do tych ustawień).
