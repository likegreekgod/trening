# 30.11.2026 · Rysowanie po filmie (Apple Pencil), kąty na stawach, rysunki u klienta

PR 1 z planu „analiza techniki z filmu jak OnForm” (szkic i research w plikach projektu `film-ipad-szkic/`). Dalej: PR 2 porównanie dwóch filmów, PR 3 omówienie z głosem i twarzą, PR 4 szkielet z poprawianiem punktów.

## Zrobione

- Panel → Filmy, odtwarzacz: przycisk „✎ Rysuj” (`data-pv="draw"`, stan `RYSON`). Na obrazie filmu leży płótno `#pvc` (ten sam rozmiar w `fit()` i to samo powiększenie w `apply()`). Pod filmem pasek 10 miniatur klatek `#pvf` (drugi, ukryty film; pamięć `THB`), dotknięcie = ta chwila.
- Narzędzia (`#pvrt`, `rysBind`): pióro (nacisk rysika = grubość), zakreślacz, linia, strzałka, kąt na stawach (3 stuknięcia: np. bark, biodro, kolano → „X°”), od pionu (2 stuknięcia → „X° od pionu”), okrąg, napis; 4 kolory; czas widoczności „1,5 s” albo „do końca”; ↶ / ↷; „Usuń z tej chwili”; „Zapisz rysunki”.
- Gesty iPada: rysik rysuje, palec przewija i powiększa jak dotąd; bez rysika rysuje mysz albo palec. Stuknięcie dwoma palcami = cofnij, trzema = ponów. Narysuj i przytrzymaj 0,45 s = prosta albo okrąg (lib `rysSnap`). Punkty pośrednie rysika (`getCoalescedEvents`). Na komputerze Ctrl+Z / Ctrl+Shift+Z.
- Rysunek jest przypięty do chwili filmu (`t`) i widać go przez `d` sekund. Na pasku czasu kropka w kolorze akcentu przy każdej chwili z rysunkiem (`marks`).
- Zapis: `trRysunki(id, tydzień, jednostka, nr, seria, {items})` (TR_FNS; czysta `rysunkiNorm_` = lib `rysNorm`) → nowa kolumna `Log.rysunki` na końcu nagłówków (30., za `autor` z #189), JSON `{v: 1, items: [{k, c, w, t, d, p, s}]}`, współrzędne w ułamku obrazu filmu. Limity `RYS_MAX`: 60 rysunków, 400 punktów na kreskę, 40 000 znaków. `trPulpit.videos[].rys`.
- Aplikacja klienta: `getData` oddaje kolumnę w `logs`, lib `coachNotes` dokłada `rys` i linię „m:ss,d ✎ rysunek trenera” dla chwili bez tekstu (sam rysunek też jest komentarzem). W oknie filmu (`openFilm` → `fvRys`) płótno `#fv-c` na obrazie, rysunki we właściwej chwili, a film zatrzymuje się na chwili każdego rysunku (`RYS.stopper`; przewinięcie nie zatrzymuje po drodze).
- Wspólny kod rysowania i pokazywania: `web/rys.js` (`window.RYS`: `item`, `render`, `size`, `editor`, `stopper`), w `SHELL` `sw.js`.
- Testy: `code.test.js` (norma, zapis, tekst zamiast formuły, tylko panel), `lib.test.js` (widoczność, kąty, prosta / okrąg, linie komentarzy), `trener.test.js` (linia myszą, kąt 90°, cofnij / ponów, zapis, miniatury; zrzut `trener-filmy-rysuj.png`), `ui.test.js` (rysunek na filmie klienta i pauza; zrzut `film-rysunki-trenera.png`).
- Do sprawdzenia przez Damiana: iPad → panel → Filmy → film → „✎ Rysuj”: Pencil rysuje, palec przewija, kąt na kolanie, „Zapisz rysunki”; potem u klienta zakładka Trener → „▶ Film”.

## Ustalenia

- Rysunki jako wektory w Logu zamiast obrazków klatek: mało miejsca, ostre na każdym ekranie, klient widzi je na swoim filmie we właściwej chwili. To pokrywa „klatkę z rysunkiem do komentarza”.
- Kąt liczony w pikselach obrazu filmu (nie w ułamkach), więc zgadza się przy każdych proporcjach filmu. To kąt na płaszczyźnie ekranu: przy filmie z ukosa różni się od kąta w stawie.
- Pencil Pro: podwójne stuknięcie, ściśnięcie i obrót rysika nie docierają do strony w Safari, więc cofanie jest pod dwoma palcami. Zawis rysika (iPad M4) przeglądarka zgłasza, ale tu go nie używamy.
- Film u klienta w pełnym ekranie systemowym (iPhone) pokazuje się bez rysunków (przeglądarka nie nakłada nic na systemowy odtwarzacz); film i tak staje na chwili rysunku, a w oknie aplikacji rysunki są.
- Film z samymi rysunkami (bez tekstu komentarza) zostaje w panelu na liście „Bez komentarza”.
- Asystent AI klienta i Claude (MCP) rysunków nie czytają.
