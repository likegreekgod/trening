# Kajet w aplikacji klienta: ekran Trening (PR 2 z 4) · 5.12.2026

## Zrobione
- `web/zeszyt.css` (nowy, po `app.css`, w `SHELL` w `sw.js`): zeszyt treningowy wg `docs/wyglad.md` „Kajet (aplikacja klienta)”.
  - Ramy na wszystkich ekranach: górny pasek bez wersalików, dolne menu z fiszek (wybrana wyższa, `--flag-a`).
  - Ekran Trening (`body.zs`, ustawia `renderTrening`; ekran „Dziś” i pozostałe zakładki jeszcze bez kartki): kartka w kropki / tablica, ćwiczenie jako strona zeszytu (bez karty), seria jako linijka, odhaczenie jako kwadrat 32 px (pole 44 px) z ptaszkiem, ✕ albo przerywanym brzegiem (w kolejce), uwaga do treningu i komentarze trenera jako żółte karteczki, obłe przyciski zwykłe, bez etykiet wersalikami.
- `web/app.js`:
  - komentarze trenera na Treningu zwinięte do jednej linii („Trener skomentował · n nowe”) także w trakcie treningu, dopóki klient ich nie rozwinie (`notesCard(open)`; wcześniej po pierwszej serii karta zasłaniała ćwiczenie);
  - menu „⋯” jednostki w trzech grupach z cienką linią (`optGroups`, `.osep`): ten trening · dalej · koniec (PR 3 przeglądu UX 3.12: U5, U6, U17). „Wyczyść trening” na samym dole z ikoną kosza (wcześniej ta sama ↻ co „Odśwież dane”), „Nowa jednostka” z inną ikoną niż „Dodaj ćwiczenie”, „Dodaj do kalendarza” nie w „Prowadź”, „Tryb skupienia” w menu tylko przy liście (z trybu skupienia wychodzi się „☰ Cała lista” w pasku kroków).
- `tests/ui.test.js`: wyjście z trybu skupienia przez `#fx-list` zamiast „⋯ → Cała lista”.

## Ustalenia
- Kierunek „Zeszyt treningowy” wybrany przez Damiana 5.12; szkic i plansze `/mnt/project-files/aplikacja-kajet-szkic/`.
- Dziś, Plan i Trener w PR 3, Postęp i Dyspozycja w PR 4. Do tego czasu te ekrany mają dawne karty, ale już menu z fiszek.
- „Prowadź” i para dostają kartkę razem z Treningiem; układ bez zmian (PR 4 przeglądu UX robi osobny wątek).

## Do nauki
- To zmiana **EKRANU**: nowy plik stylów `web/zeszyt.css` ładowany po `app.css`, więc jego reguły wygrywają bez `!important`. Dawny wygląd zostaje w `app.css`; cofnięcie = usunięcie jednej linii w `index.html`.
- Klasa `zs` na `<body>` mówi „ten ekran jest już w kajecie”. Kolejne PR-y tylko ją rozszerzają (np. na Plan), zamiast pisać nowe reguły od zera.
- Ciemny motyw to te same reguły z innymi tokenami (`--paper` = tablica, kreda wg roli): kolory nadal tylko z `web/tokens.css`.
- Menu „⋯” to zmiana w `app.js` (kolejność i grupy), a nie w stylu: puste grupy znikają same (`optGroups`).
