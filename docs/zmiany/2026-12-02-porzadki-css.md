# 2.12 Porządki: style w osobnych plikach i skala warstw (PR 8 przeglądu po #195, K4 i K5)

## Zrobione

- Style przeniesione bez zmiany treści reguł z `<style>` do osobnych plików: `web/index.html` → `web/app.css` (ok. 120 KB), `web/trener.html` → `web/trener.css` (ok. 77 KB), `web/para.html` → `web/para.css`. Każda strona ładuje najpierw `tokens.css`, potem swój plik. `index.html` ma teraz ok. 6 KB, `trener.html` ok. 7 KB.
- `app.css` i `para.css` są w `SHELL` w `web/sw.js` (aplikacja i para działają bez sieci). `trener.css` nie, bo panel nie ma trybu offline.
- Skala warstw `--z-*` w `web/tokens.css` (11 poziomów, od przypiętego nagłówka karty do animacji otwarcia) zamiast 11 różnych liczb w aplikacji, 6 w panelu i 3 w parze. Kolejność warstw w aplikacji jest taka sama jak przedtem. W panelu i parze liczby są mniejsze, a kolejność się nie zmieniła tam, gdzie elementy mogą się nakładać.
- Nowy test „warstwy i pliki stylów”: strony bez `<style>`, `tokens.css` przed plikiem strony, `z-index` tylko przez `var(--z-…)`, skala rośnie od dołu. Test „skala liter” czyta teraz `app.css`, test „progi szerokości” obejmuje też pliki `.css`, a test CSP sprawdza `app.css` i `para.css` w `SHELL`.
- Sprawdzenie wyglądu: zrzuty „Pierwsze kroki” (`node tools/pk-zrzuty.js`) wyszły bajt w bajt takie same jak przed zmianą, a 293 zrzuty z `npm test` porównane piksel po pikselu z dwoma przebiegami wersji sprzed zmiany: różnice są tylko tam, gdzie dwa przebiegi starej wersji też się różnią (zegar, animacje, chwila zrzutu w trakcie zapisu).
- Opis: `docs/wyglad.md` (Tokeny, nowa sekcja „Warstwy”), `CLAUDE.md` (gdzie są style).

## Ustalenia

- Przedrostek klas panelu (druga część K5) pominięty: zmiana nazw setek klas w `trener.js` i testach to duże ryzyko pomyłki bez zysku dla Damiana. Wrócimy do niego, gdy przy jakiejś zmianie dwie klasy zaczną sobie przeszkadzać.
- `style-src 'unsafe-inline'` w CSP zostaje: `app.js` nadal ustawia część stylów w szablonach (`style="…"`). Usunięcie tego to osobna praca.
- Jeden zestaw ikon (W4) idzie osobno, po szkicu do akceptacji, bo zmienia wygląd.

## Do nauki

- Ta zmiana dotyka RAM (`web/tokens.css`, `docs/wyglad.md`), ale nie zmienia wyglądu, więc nie potrzebowała szkicu. Ikony zmienią wygląd, więc mają osobny szkic i PR.
- Gdzie co jest: wygląd ekranu klienta = `web/app.css`, panelu = `web/trener.css`, pary = `web/para.css`; kolory, litery, odstępy i warstwy = `web/tokens.css`; układ (HTML) = `index.html` / `trener.html` / `para.html`; zachowanie = pliki `.js`.
- Dlaczego osobne pliki: każdy PR z wyglądem dotykał wcześniej wielkiego `index.html`, więc równoległe PR-y miały konflikty. Teraz zmiana stylu i zmiana układu leżą w różnych plikach.
- Warstwa (`z-index`) mówi, co leży na czym: okno nad menu, komunikat nad oknem. Gdy każdy wpisuje swoją liczbę (20, 50, 100), łatwo o okno schowane pod paskiem. Nazwana skala rozwiązuje to raz.
