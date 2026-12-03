# 3.12.2026 · Frekwencja i tydzień bloku w karcie klienta

## Zrobione

- Pomysł nr 2 z oceny MoveBuddy (`/mnt/project-files/movebuddy-ocena/ocena.md`): panel → karta klienta → Przegląd, nowa karta „Frekwencja” na górze lewej kolumny (`attCard` w `web/trener.js`, style `.att` / `.atn` / `.atw` w `web/trener.css`, kolory tylko z `web/tokens.css`).
- Karta: procent z 8 tygodni (pn–nd, z bieżącym), „x z y treningów z planu”, osobno ostatnie 4 tygodnie, 8 kolumn tygodni z kwadratem na każdą jednostkę (zrobiony / opuszczony × / zaplanowany / + poza planem) i licznikiem „zrobione/plan”, legenda, dopisek o jednostkach bez daty i pominiętych. Poziom: ≥ 80% zielony, ≥ 60% uwaga, niżej czerwony (`TL.ATT_OK`, `TL.ATT_WARN`) [do ustalenia z Damianem].
- „Blok X · tydz. N z M” w nagłówku karty klienta i w karcie Frekwencja liczy teraz wspólna funkcja `TL.blockWeek` (dawniej osobny kod w `khHtml`). Nowe stany: „Blok B3 od 8.12” (blok jeszcze się nie zaczął), „Blok B2 zakończony” (nic dalej w planie), „Bez planu”.
- `web/lib.js`: czyste `attUnits`, `attendance`, `attLv`, `blockWeek` z 5 testami w `tests/lib.test.js`; test UI w „panel: karta klienta”.
- Pomoc trenera: temat `frekwencja` w `web/pomoc-trener.json`.
- Zrzuty przed / po (komputer 1440, iPad 820, jasny i ciemny) i karta z różnymi przypadkami: `/mnt/project-files/frekwencja-szkic/` (`zrzuty.js przed|po`).

## Ustalenia

- Te same reguły co reszta systemu: zrobiona = `doneUnits` (= `unitsDone_`); dzień zrobionej = Sesje.start, bez niej pierwsza zaliczona seria, potem data z planu (jak Kalendarz, `trKalendarz_`). Zrobiona później liczy się w tygodniu zrobienia.
- Procent = zrobione ÷ (zrobione + opuszczone). Opuszczona = niezrobiona, a jej dzień minął; okno tygodnia (Plan `okno`) dopiero po niedzieli. Zaplanowana na później w tym tygodniu nie obniża procentu.
- Poza procentem: jednostki bez daty, pominięte przez trenera (`pominieta`), własne (W, H) i prowadzone (P); zrobione W / P są w kolumnie jako „+ poza planem”. Ćwiczenia dopisane przez klienta nie robią z jednostki jednostki planu.
- Jednostki bez daty: serwer (`fillDates_`) wpisuje dziś niezrobionym bez daty. Osobny wątek to poprawia (data tylko z Sesji), więc tu nie ruszam serwera. Do tego czasu `attUnits` z kilku tygodni z niezrobionymi „na dziś” zostawia tylko najwcześniejszy, resztę liczy jak bez daty, więc procent i „tydz. X z Y” nie skaczą na koniec bloku. Po poprawce działa bez zmian (test obu wariantów).
- Bez zmian na serwerze i w arkuszu: wszystko z danych `trKlient`, które panel już ma. Lista klientów i MCP (Claude) frekwencji jeszcze nie pokazują.

## Do nauki

- Rusza EKRAN panelu (`web/trener.js` + `web/trener.css`) i DANE liczone w przeglądarce (`web/lib.js`), bez RAM wyglądu (tokeny bez zmian) i bez serwera.
- Liczenie jest w `web/lib.js`, a nie w `trener.js`, bo czystą funkcję (dane → wynik, bez strony) da się sprawdzić testem w Node w ułamku sekundy; ekran tylko ją rysuje.
- Jedna funkcja dla nagłówka i karty (`blockWeek`) zamiast dwóch kopii: poprawka w jednym miejscu działa wszędzie.
