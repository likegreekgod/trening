# 1.12.2026 · Sufit i łatwiejsza wersja przy dodawaniu ćwiczenia przez Claude

## Zrobione

- MCP `dodaj_cwiczenie` przyjmuje przy każdym ćwiczeniu `sufit` („plan” = bez dokładania ponad kg z planu, liczba albo „+5 kg” = plan + tyle kg, puste = jak u klienta) i `latwiej` (łatwiejsza wersja na „Za trudno?”). Dotąd miał je tylko `zmien_plan`, więc ćwiczenie dopisane przez Claude zawsze dostawało sufit klienta.
- Serwer: `trExOps_` sprawdza sufit tą samą `sufitPlan_` co plik planu i panel (zły zapis, np. „+5%”, = błąd z nazwą ćwiczenia) i zapisuje kolumny `sufit` / `latwiej` nowego wiersza, także w kolejnych tygodniach.
- Sprawdzone przy okazji (bez zmian w kodzie): odtworzenie 29.11 i 19.11 ze zgłoszenia o sufit (PR #183) przechodzi w teście „sugOly z sufitem”.

## Ustalenia

- Sufit w % („+X%”) celowo nie: sufit w Planie jest w kg, a „% ponad plan” zostaje ustawieniem klienta (`sufit_oly`). Drugi rodzaj wartości w tej samej kolumnie oznaczałby zmiany w aplikacji, panelu, asystencie AI i walidacji planu dla przypadku, którego nikt jeszcze nie potrzebował.

## Do nauki

- Rusza tylko DANE / logikę, bez ekranu i bez ram (tokeny, `docs/wyglad.md` bez zmian).
- `mcp/src/tools.js`: opis narzędzia dla Claude (schemat `inputSchema`) i tłumaczenie pól z polskich nazw na pola panelu (`addOf`: `sufit` → `ceil`, `latwiej` → `easy`).
- `apps-script/Trener.gs` (`trExOps_`): serwer sprawdza wartość i dopisuje ją do nowego wiersza Planu. Walidacja jest jedna (`sufitPlan_`), więc Claude, panel i plik planu przyjmują te same zapisy.
- Testy: `mcp/test/tools.test.js` (czy pola idą dalej) i `tests/code.test.js` (czy serwer je zapisuje i odrzuca „+5%”).
