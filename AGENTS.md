# AGENTS.md: wspólne zasady dla agentów (Claude Code i Google Antigravity)

Jedno źródło zasad współpracy dla każdego agenta, który pracuje w tym repozytorium. Claude Code wczytuje ten plik przez `CLAUDE.md`, Antigravity / Gemini przez `GEMINI.md` (oba tylko odsyłają tutaj). Zasady zmieniamy **tylko w tym pliku**.

Szczegółowa mapa kodu (kolumny arkusza, nazwy funkcji, ekrany) jest w `CLAUDE.md`. Przed zmianą kodu przeczytaj tam sekcję dotyczącą zmienianego miejsca, a potem `docs/stan.md` („Jak pracujemy”).

Rozmawiaj z Damianem po polsku, zwięźle. Interfejs aplikacji jest po polsku.

## 1. Architektura w pięciu zdaniach

- `web/` to PWA bez frameworka i bez bundlera: czysty HTML, CSS i JavaScript (`index.html`, `app.js`, `lib.js` …), publikowana na GitHub Pages po scaleniu do `main`.
- Serwer to Google Apps Script (`apps-script/*.gs`) przy Arkuszu Google; aplikacja rozmawia z nim tylko przez `call(fn, ...args)` (POST text/plain).
- Aplikacja działa offline: pliki strony trzyma `web/sw.js` (lista `SHELL`).
- Blokada obcych skryptów (CSP w `web/index.html` i `web/trener.html`): skrypty tylko z tej strony, bez skryptów w HTML i bez `onclick=`; obrazy tylko z tej strony, `data:` i `blob:`.
- **Zero nowych bibliotek i zależności**: nie instaluj paczek npm, nie dodawaj React, GSAP, Framer Motion, Lottie, CDN ani Google Fonts. Czcionki są lokalnie w `web/fonts/`.

## 2. Ramy, ekran, dane

Każda zmiana należy do jednej z trzech warstw. Napisz w opisie PR-a, do której.

| Warstwa | Pliki | Zasada |
|---|---|---|
| **Ramy** (wygląd całej aplikacji) | `web/tokens.css`, `docs/wyglad.md`, `web/styl.html` | Osobny szkic do akceptacji Damiana i osobny PR. Kolory, kroje, rozmiary i zaokrąglenia tylko przez zmienne z `tokens.css`. |
| **Ekran** (jeden widok) | `web/index.html`, `web/app.js`, `web/trener.html`, `web/trener.js` | Najpierw szkic wyglądu do akceptacji, potem kod. Używa tylko części opisanych w `docs/wyglad.md`. |
| **Dane / logika** | `web/lib.js`, `apps-script/*.gs`, `mcp/` | Czyste funkcje z testem; format `id` w arkuszu się nie zmienia, nowe kolumny tylko na końcu. |

## 3. Zasady przeciw konfliktom

1. **Jedna gałąź = jeden agent.** Dwóch agentów nigdy nie robi `push` na tę samą gałąź. Claude: `claude/…`. Antigravity: `agy/<temat>` (kod) albo `assets/<nazwa>` (grafiki).
2. **`VERSION` w `web/sw.js` zostaje `'dev'`.** Publikacja sama nadaje numer. Nie podbijaj jej w PR-ze.
3. **Jeden plik na PR w `docs/zmiany/`** (`RRRR-MM-DD-temat.md`, sekcje „Zrobione”, „Ustalenia”, „Do nauki”; zasady w `docs/zmiany/README.md`). Nie dopisuj wpisów na górze `docs/stan.md` ani `docs/decyzje.md`.
4. **„Do nauki” w każdym PR-ze:** 3–5 linijek, czy zmiana rusza ramy, ekran czy dane, które pliki i dlaczego (Damian uczy się na tych PR-ach).
5. **Listy nazw jedna w linii, alfabetycznie:** `API_FNS` w `apps-script/Code.gs`, `TR_FNS` w `apps-script/Trener.gs`. Wtedy dwa PR-y dopisują różne linie.
6. **`npm test` zielone przed każdym commitem.** Check „testy” jest wymagany do scalenia `main`. Nie wyłączaj ani nie pomijaj testów, żeby było zielono.
7. **PR dopiero po zgodzie Damiana.** Scala zawsze Damian.
8. **Repozytorium jest publiczne:** bez danych klientów, kluczy, identyfikatorów arkusza i folderów Drive, bez prawdziwych zdjęć i filmów klientów. W testach i zrzutach tylko dane syntetyczne.

## 4. Role: Autor i Sprawdzający

- **Autor** robi zmianę na swojej gałęzi, uruchamia `npm test` i otwiera PR.
- **Sprawdzający** pobiera gałąź do siebie, czyta `git diff main...` pod kątem tego pliku, uruchamia testy i aplikację (`npm run serve`, telefon 390 px i komputer, jasny i ciemny motyw, PROSTY i PRO).
- **Sprawdzający nigdy nie pushuje na gałąź Autora.** Poprawki robi Autor.
- Werdykt to **komentarz pod PR-em** (`gh pr comment` albo `gh api repos/likegreekgod/trening/issues/<nr>/comments -f body=…`). Nie recenzja GitHuba: oba agenty działają z konta Damiana, a GitHub nie pozwala zatwierdzić własnego PR-a. Wzór:

```markdown
## Recenzja: <Antigravity | Claude>
**Werdykt: APPROVED** albo **Werdykt: CHANGES_REQUESTED**

| Plik | Linia | Problem | Oczekiwana zmiana |
|---|---|---|---|
| web/app.js | 1234 | … | … |

Sprawdzone: npm test (wynik), przeglądarka (szerokości, motywy, tryby).

---
_Recenzja agenta <nazwa>_
```

- Role się odwracają: gdy Antigravity jest Autorem, Claude jest Sprawdzającym i też tylko komentuje.

## 5. Grafiki i animacje (Claude zleca, Antigravity robi)

1. Claude opisuje zlecenie szablonem `ANIMATION_REQUEST` (niżej) w wątku albo w opisie PR-a.
2. Antigravity robi grafikę na gałęzi `assets/<nazwa>` i otwiera PR z **samymi plikami w `web/img/`** (bez zmian w `sw.js`, `app.js`, `index.html` i CSS strony). Raport `ANIMATION_RESULT` idzie do opisu PR-a.
3. Claude sprawdza PR (sekcja 4). Po scaleniu Claude w swoim PR-ze dopisuje plik do `SHELL` w `web/sw.js` i wstawia go do ekranu. Dzięki temu `sw.js`, który zmieniamy najczęściej, ma jednego autora i nie ma konfliktów.

Wymagania techniczne grafik:

- Formaty: **SVG** (rysunki, animacje CSS w środku pliku) albo **WebP** (zdjęcia, animacje rastrowe). Bez GIF, Lottie, JS i `<script>` w SVG. Ruch malowanej postaci (zwierzak klienta) to MP4 (H.264, bez dźwięku, ≤ 200 KB; górna połowa kadru = kolor, dolna = maska przezroczystości) z przezroczystym rysunkiem WebP o tej samej nazwie, odtwarzany tylko przez `web/zwierzak.js`: animowany WebP w tej samej jakości ważył ok. 5 razy więcej.
- **Kolory z `web/tokens.css`.** Plik SVG wstawiany przez `<img>` nie widzi zmiennych CSS strony, więc wpisz wartości z `tokens.css` z komentarzem, z którego tokenu są (np. `/* --accent */ #a9542a`). Ciemny motyw: `@media (prefers-color-scheme: dark)` w `<style>` pliku SVG z wartościami z ciemnej części `tokens.css`.
- **Ruch:** `@media (prefers-reduced-motion: reduce)` w pliku SVG zatrzymuje albo upraszcza animację. Animowany WebP ma obok statyczną wersję `<nazwa>-static.webp`.
- **Rozmiar:** najwyżej 200 KB na plik (im mniej, tym lepiej, bo plik trafia do pamięci telefonu offline).
- Nazwy plików: małe litery, bez polskich znaków, z myślnikami (`talerz-ladowanie.svg`).
- Bez napisów w grafice, chyba że zlecenie mówi inaczej (napisy są w HTML, po polsku, dostępne dla czytników ekranu).

### Szablon zlecenia: `ANIMATION_REQUEST`

```markdown
## ANIMATION_REQUEST
- Cel i opis: [co przedstawia, gdzie w aplikacji, ekran / komponent]
- Format: [SVG z animacją CSS / SVG statyczny / WebP]
- Plik: web/img/[nazwa].[svg|webp]
- Wymiary: [np. 120 × 120 px w widoku, skalowalny]
- Kolory: tokeny [np. --accent, --ink, --surface] z web/tokens.css, jasny i ciemny motyw
- Ruch: [czas, pętla tak / nie]; prefers-reduced-motion: [stop / wersja statyczna]
- Limit: ≤ 200 KB
- sw.js: dopisuje Claude po scaleniu
- Odbiór: brak nowych zależności, podgląd w przeglądarce (390 px i komputer, jasny i ciemny), waga ≤ 200 KB
```

### Raport zwrotny: `ANIMATION_RESULT`

```markdown
## ANIMATION_RESULT
- Pliki: web/img/[nazwa] — [n] KB
- Kolory: [lista tokenów i wpisanych wartości]
- Ciemny motyw: [jak]
- prefers-reduced-motion: [co się dzieje]
- sw.js: niezmieniony (dopisuje Claude)
- Sprawdzone w przeglądarce: [przeglądarka, szerokości, motywy]
```
