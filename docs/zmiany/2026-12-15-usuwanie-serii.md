# 15.12.2026 · Usuwanie i pomijanie serii, ✖ poza tonażem, poprawki w trakcie przez Claude

Zgłoszenie Damiana: ćwiczenie miało w planie 5 serii, zrobione były 4 (zmiana w trakcie treningu). Piątej serii nie dało się usunąć, więc została oznaczona ✖, co zaśmieca statystyki. Plan zaakceptowany 15.12 („Tak, cały plan”), szkic: `/mnt/project-files/usuwanie-serii-szkic/`.

## Zrobione

- **Aplikacja: „⋯ → Popraw albo usuń serie”** (dawniej „Popraw zapisane serie”). W trybie poprawek każda zapisana seria z planu i ostatnia seria z planu mają w komórce numeru kosz (`.del.fdel`, `fixDel`), który działa na dwa dotknięcia („usuń?”).
  - Ostatnia seria: wpis znika z Logu (`deleteSet`), a ćwiczenie skraca się o jedną serię. Zapis idzie przez `saveSkip` jako „skrócone do 4 z 5 serii”, czyli w formacie pominięcia, którego aplikacja i arkusz już używają (Log seria 0, SKIP). Żadna kolumna nie dochodzi.
  - Wcześniejsza seria: znika tylko wpis, a wiersz zostaje pusty do ponownego zapisu.
  - Po przerysowaniu tryb poprawek zostaje włączony (`fixDrop`). EMOM i ćwiczenie z jedną serią nie skracają się koszem: do tego służy „Pomiń…”.
- **✖ poza tonażem**: `tonReps_` (Code.gs) i lib `tonReps` zwracają 0 dla FAIL. Dzięki temu seria nieudana wypada z tonażu w Podsumowaniu, Podsumowaniu_cw, partiach, Blokach, Postępie (tydzień, miesiąc, kalendarz obciążenia, blok), karcie „Trening zrobiony”, nagłówku jednostki, Sesjach w panelu i danych dla szkicu AI bloku. e1RM, trend siły, rekordy i sygnał e1RM pomijały ✖ już wcześniej. Seria twarda, „blisko upadku”, % FAIL i „ciężar ponad plan” liczą się bez zmian.
- **Claude**:
  - `zapisz_serie` przyjmuje `usun: true` przy serii. Seria 0 cofa pominięcie. Odpowiedź ma pole `usunietych`. Kod: czysta `trSerieRows_` → `dels`, zapis `ledLogDelete_`.
  - `zmien_plan` przyjmuje `w_trakcie: true` (`trPlanEdit_` → `started`). Pozwala zmienić kg, serie i inne pola w zaczętej jednostce, ale tylko bez Sesji. Liczba serii nie może spaść poniżej numeru zapisanej serii roboczej; ta sama blokada obowiązuje w „Prowadź” (`live`).
- Pomoc: wpis w „Co nowego” i zdanie w „Jak zapisać serię”. Opis w `docs/wyglad.md`, przykład w `web/styl.html`.
- Testy:
  - UI „Popraw albo usuń serie” (PRO jasny i PROSTY ciemny, zrzuty `usun-serie-*`);
  - `trSerieRows_` z `usun`;
  - `trPlanEdit_` z `started`;
  - arkusz „zapisz_serie z usun”;
  - MCP `zapisz_serie` / `zmien_plan`;
  - tonaż bez FAIL (`tonReps`, `computeParts_`, `weeklyTonnage`, `weekSummary`).

## Ustalenia

- Seria pominięta przez klienta to „skrócone do n z m serii”. W ćwiczeniu A/K obniża to wykonanie planu (4 z 5), a w B nie, tak jak dotąd przy „Pomiń…”. Gdy liczbę serii w trakcie zmienia trener (`zmien_plan` z `w_trakcie`), plan ma mniej serii i wykonanie wynosi 100%.
- Skutek uboczny wyłączenia ✖ z tonażu: seria naprawdę nieudana, np. 2 z 3 powtórzeń oznaczone ✖, też wypada z tonażu w całości. Damian zaakceptował to 15.12 razem z planem.
- Seria ✖ dalej podnosi „ciężar ponad plan”, bo podejście ponad planem jest sygnałem także wtedy, gdy nie wyszło.

## Do nauki

- Zmiana dotyka **EKRANU** i **DANYCH**, ale nie ram. Kosz korzysta z istniejącej klasy `.del`, więc `web/tokens.css` zostaje bez zmian.
- Ekran: `web/app.js` (`fixDel`, `fixDrop`, wpis w „⋯”), `web/pomoc.json` (teksty).
- Dane: jedna funkcja `tonReps_` w `apps-script/Code.gs` i jej bliźniak `tonReps` w `web/lib.js` zmieniają tonaż w kilkunastu miejscach naraz. To zysk z trzymania reguły w jednej funkcji zamiast kopiowania jej po kodzie.
- Pominięcie serii nie dostało nowego formatu w arkuszu: aplikacja korzysta z tego, który już był („skrócone do n z m serii”), więc arkusz, podsumowanie i panel działają bez zmian.
- Claude: `mcp/src/tools.js` (opis i pola narzędzi) oraz `apps-script/Prowadzony.gs` i `Trener.gs` (serwer). Po scaleniu zmiany wdraża Actions: Apps Script i Worker MCP.
