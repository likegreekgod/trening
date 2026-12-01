# Wygląd: zasady i części

Jedyne źródło zasad wyglądu aplikacji klienta (`web/index.html`), panelu trenera (`web/trener.html`) i widoku pary (`web/para.html`).
Żywe przykłady: `web/styl.html` (otwórz w przeglądarce, jasny i ciemny motyw telefonu). Tokeny: `web/tokens.css`.
Ustalone 1.12.2026 (przegląd po #195, PR 3, wariant A). Panel przechodzi na te same przyciski w PR 5.

## Zasada ogólna

Nowy ekran składa się z części opisanych niżej. Nowa część (inny przycisk, rozmiar, kolor, zaokrąglenie) wymaga uzasadnienia w opisie PR-a i dopisania tutaj oraz do `web/styl.html`.

## Tokeny (`web/tokens.css`)

- Jeden plik dla trzech stron, ładowany przed `<style>` strony (`<link rel="stylesheet" href="tokens.css">`), w `SHELL` w `sw.js`. Strona tokenów nie nadpisuje.
- Kolory tylko przez zmienne. Jasny motyw w `:root`, ciemny w `@media (prefers-color-scheme: dark)`.
- Tokeny marki `--intro-*` czyta też `tools/make-icons.js` (ikony).
- Czcionki (`@font-face`, OFL, `web/fonts/`) też są w tym pliku.

## Przyciski: cztery rodzaje

| Rodzaj | Wygląd | Klasy | Kiedy |
| --- | --- | --- | --- |
| Główny | wypełniony `--cta` (akcent: rdza w jasnym, bursztyn w ciemnym), krój nagłówkowy 22 px, wersaliki, 52 px | `.btn.p`, `.btn.go`, `.fx-nav .n` | Najważniejsza akcja ekranu. **Jeden na ekranie**: w Planie tylko przy dzisiejszym treningu. |
| Zwykły | obrys `--ink-2`, krój zwykły 15 px, zdaniowo, 44 px | `.btn`, `.pl`, `.tplan`, `.cn-fb`, `.cn-tb` | Pozostałe akcje. |
| Cichy | tło `--surface-2`, bez ramki, 15 px | `.ghost`, `.tr-more`, `.pk-more`, `.ow-new` | Dokładanie (+ seria, + rozgrzewka, + własny trening) i „pokaż więcej”. |
| Niszczący | obrys i tekst `--bad` | `.btn.bad` (cała szerokość), `.btn.x` (w rzędzie) | Usuwanie, czyszczenie; zawsze drugie dotknięcie. |

- Wersaliki tylko w przycisku głównym i w tytułach. Przełączniki (`.seg`, `.btn.tg`, `.sc`) zdaniowo, 13 px.
- Wysokość: `--h` 44 px (cel dotyku), `--h-main` 52 px (główny i pasek „‹ / Następne” trybu skupienia).
- Pełny ekran zegara (EMOM, stoper, oceny) ma własne duże przyciski na ciemnym tle `--panel`: to wyjątek, nie wzór.

## Kolor akcentu

Akcent (`--accent`, w przyciskach `--cta`) tylko na:
1. akcji głównej ekranu,
2. znaczniku „teraz”: dziś w pasku tygodnia, dzisiejszy trening w Planie, wybrana zakładka, wybrana pozycja (`.on`), nowy komentarz.

Notatki i karty informacyjne („Od trenera”, „Trener skomentował”, „Następny”, notatka bloku) mają pasek w kolorze `--ink-2`, nie akcent. Pasek postępu dnia jest `--ok`.

## Litery

| Token | px | Rola |
| --- | --- | --- |
| `--fs-7` | 40 | duża liczba (wynik, kg) |
| `--fs-6` | 28 | tytuł ekranu |
| `--fs-5` | 22 | tytuł karty, przycisk główny |
| `--fs-4` | 17 | tekst ważny (notatka trenera) |
| `--fs-3` | 15 | tekst zwykły, przyciski |
| `--fs-2` | 13 | wskazówka, tekst podrzędny |
| `--fs-1` | 12 | etykieta (wersaliki z odstępem) |

- Krój nagłówkowy (`--f-display`): tytuły, duże liczby, przycisk główny. Zwykły (`--f-body`): tekst i przyciski. Mono (`--f-mono`): liczby w tabelach i etykiety techniczne, nie wskazówki.
- Wskazówka („Dotknij dnia…”): klasa `.tip` (albo `.wk-hint`, `.cn-s`), krój zwykły 13 px, `--muted`.
- Nic poniżej 12 px (wyjątek: kłódka 🔒 przy serii trenera). Zegary (stoper, EMOM, przerwa) są większe i nie należą do skali.
- Nowe style tylko z tokenów `--fs-*`. Starsze rozmiary spoza skali (147 miejsc 1.12) przenosimy przy zmianach ekranów; test „skala liter” pilnuje, żeby ich nie przybywało (`FONT_POZA_SKALA`, liczba tylko maleje).

## Zaokrąglenia i odstępy

`--r-s` 6 px (drobne: plakietki), `--r` 10 px (kontrolki), `--rc` 18 px (karty), `--r-pill` (pigułki). Odstęp między kartami `--gap` 14 px.

## Słowa

- Klient widzi „trening”, trener (panel, „Prowadź”, arkusz) „jednostka”: `unitWord(klient, trener)` w `app.js`.
- Tryby: w aplikacji i dokumentach PROSTY / PRO.
- Koniec treningu: „Zakończ i zapisz trening”.

## Szerokości

Telefon do 767 px, tablet 768–999 px (tryb skupienia w 2 kolumnach), szeroki od 1000 px (3 kolumny, Postęp → Pulpit). Panel: telefon do 760 px, tablet 761–1100 px.

## Czytelność (testy)

Kontrast WCAG 2.2, 1.4.3 (tekst ≥ 4,5:1, duży ≥ 3:1), litery ≥ 12 px, cele ≥ 44 px, bez poziomego przewijania: `tests/a11y.js`, testy „Czytelność aplikacji” i „panel: czytelność”. Znane wyjątki w `A11Y_KNOWN_APP` / `A11Y_KNOWN_PANEL` tylko maleją.
