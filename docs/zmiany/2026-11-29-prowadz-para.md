# 2026-11-29 · Prowadzenie pary

## Zrobione

- Nowa strona `web/para.html` + `web/para.js` (adres `para.html?a=<klient>&b=<klient>`, opcjonalnie `ja` / `jb` = jednostka, `d` = klienci z „Dziś trenują”): pasek z dwiema zakładkami klientów, pod nim aplikacja w trybie „Prowadź” dla każdego klienta w osobnej ramce (`./?prowadz=<id>`). Pamięć, kolejka offline, zapisy i układ tabletu są takie same jak przy jednym kliencie; ramka nieaktywna jest niewidoczna (`visibility`), ale ma pełny rozmiar i działa dalej (zegar przerwy, sygnał).
- **Obok siebie** (domyślnie w poziomie, ≥ 1000 px, dwie osoby): obie ramki naraz, każda w połowie ekranu (układ jak na telefonie, światła od razu pod pierwszą niezapisaną serią jak na tablecie); przełącznik „▭ Zakładki” / „▥ Obok siebie” w pasku, wybór w `localStorage` `para_obok`. W pionie zawsze zakładki.
- Zakładka klienta: imię, przerwa z zegarem albo bieżące ćwiczenie i „zrobione / wszystkie serie”. Koniec przerwy klienta, którego nie ma na ekranie: zakładka miga, u góry dymek „… · koniec przerwy” z „Przełącz ›”.
- ✕ na zakładce zamyka jednego klienta (dwa dotknięcia; zapisy zostają), „+ Druga osoba” = lista aktywnych klientów z panelu (`trKlienci`; zapamiętane tylko id i imię), klienci z „Dziś trenują” na górze z dopiskiem „dziś”. „✕ Wyjdź” = panel. Ekran nie gaśnie (Wake Lock strony i ramek).
- Aplikacja w ramce pary (`EMB` w `web/app.js`, tylko ta sama strona i `para.html`): `embSay` zgłasza imię, przerwę (`embRest` w `startRest` / `stopRest` / −15 / +15 / koniec), postęp z `fxDraw` i wygaśnięcie logowania; „✕ Wyjdź” z paska aplikacji schowany (`body.emb`), link „Zaloguj się ›” prowadzi do `trener.html#para/<a>/<b>`, a panel przekierowuje to z powrotem na parę (`paraHref`).
- Wejścia: „⋯ → Prowadź parę” w „Prowadź” (bieżąca jednostka zostaje, `#u-para`) i „⇆ Prowadź parę” w karcie „Dziś trenują” w panelu, gdy dziś trenuje co najmniej dwóch klientów, którzy jeszcze nie skończyli.
- `sw.js`: `para.html`, `para.js` w pamięci. Test UI „Prowadź parę”, zrzuty `prowadz-para-*`.

## Ustalenia

- 29.11 Damian wybrał widok obok siebie w poziomie (do zakładek).
- 29.11 Damian: czasem prowadzi pary; kolejność PR-ów: 1 „Prowadź” na tablet (#177), 2 pary, 3 panel.
- Ramka na klienta zamiast dwóch klientów w jednej stronie aplikacji: aplikacja trzyma jednego klienta w zmiennych globalnych (dane, kolejka, pamięć `L_<id>`), więc przepisanie jej na dwóch byłoby dużą i ryzykowną zmianą. Ramki dają to samo bez zmian w logice zapisu.
- Do sprawdzenia na iPadzie: dźwięk końca przerwy z ramki w tle (Safari może wymagać dotknięcia w tej ramce po jej otwarciu), Wake Lock w ramce.
