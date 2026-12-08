# 4.12.2026 · Szablony do planów klientów

## Zrobione

- Okno jednostki w Kalendarzu i w siatce Planu ma na dole kartę „Zapisz jako szablon”: nazwa (podpowiada tytuł jednostki) i „Zapisz szablon”. Działa dla każdej jednostki: planu, własnego treningu klienta (W) i prowadzonej (P). Szablon zapisuje ćwiczenia z seriami, powtórzeniami, priorytetem, RPE max, tempem, obwodem, sekcją i uwagami, bez kg i bez imienia klienta. Ta sama nazwa = szablon zostaje zastąpiony (jest o tym zdanie przed zapisem).
- Biblioteka → Szablony: przy każdym szablonie „Do planu klienta”. Wybierasz klienta i dzień, panel od razu pokazuje „→ tydz. 13 · blok B2 · nowa jednostka T3 · wt 17.11” i ćwiczenia z kg z historii tego klienta („85 kg z historii 14.11”). „Wstaw do planu” dopisuje nową jednostkę trenera (`zrodlo` = trener, więc import pliku jej nie skasuje), potem link „Otwórz plan klienta ›”, gdzie zmienisz resztę w „✎ Edytuj”.
- Limit szablonów 30 → 100. Edycja szablonu w Bibliotece nie gubi już tempa (ani nowych pól).
- Do sprawdzenia: zapisać jednostkę klienta jako szablon z okna w Kalendarzu, potem w Bibliotece wstawić ją innemu klientowi na przyszły dzień i otworzyć jego plan.

## Ustalenia

- Wybór Damiana 3.12: szablony do budowania planów różnych klientów (nie kopia własnego treningu W w planie tego samego klienta). Dwa PR-y: ten (panel) i potem narzędzia Claude (`szablony`, `szablon_wstaw`).
- kg = najcięższa zaliczona seria robocza (✓, bez DROP i FAIL) z ostatniego treningu klienta z tym ćwiczeniem; bez historii puste. Bez przeliczania % i bez „+2,5 kg”, bo to decyzja trenera w edycji.
- Tydzień planu z dnia: tydzień, w który dzień wpada; dzień po końcu planu = następny tydzień po ostatnim; dzień przed początkiem planu = błąd. Kod jednostki: pierwszy wolny T<n> w tym tygodniu.
- Z okna szkicu odpadło „Wstaw i edytuj”: po wstawieniu jest link do planu klienta, edycja w oknie jednostki jak zawsze (mniej nowego kodu).
- Stare szablony z „Prowadź” mają puste prio (wstawiają się jako B, K przy sekcji K), RPE i uwagi.

## Do nauki

- Rusza DANE i dwa EKRANY panelu, bez ram (`web/tokens.css` bez zmian; nowe części opisane w `docs/wyglad.md` i `web/styl.html`).
- Serwer: `apps-script/Code.gs` (nowe kolumny szablonu na końcu `SZ_HEADERS`, czysta `tplExtra_`), `apps-script/Trener.gs` (czyste `tplHistKg_`, `tplPlan_` liczą tydzień, kod i kg; `trSzablonWstaw` tylko zapisuje). Czyste funkcje = test w Node (`tests/code.test.js`) bez arkusza.
- Panel: `web/trener.js` (karta w oknie jednostki `kszHtml`, ramka w Bibliotece `szwHtml`; podgląd to to samo wywołanie z `preview`, więc panel nie liczy tygodni drugi raz), `web/trener.css`; test „szablony do planu” w `tests/trener.test.js`.
- Zmiana w `apps-script/` = po scaleniu sam deploy skryptu (GitHub Actions).
