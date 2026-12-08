# 3.12.2026 – testy MCP w wymaganym sprawdzeniu „testy”

## Zrobione

- `npm test` uruchamia też testy narzędzi pośrednika MCP (`mcp/test/tools.test.js`, 27 testów, ułamek sekundy, bez instalowania zależności `mcp/`). Nowe polecenie `npm run test:mcp` uruchamia tylko je.
- Wymagane sprawdzenie „testy” (`.github/workflows/testy.yml`) łapie więc rozjazd między serwerem a Claude także w PR-ach, które zmieniają tylko `apps-script/` albo `web/`. Wcześniej testy MCP szły tylko przy zmianie w `mcp/` (`mcp.yml`), a ich wynik nie blokował scalenia.
- Po scaleniu do `main` „Testy” ruszają też przy zmianie w `mcp/`.
- Pełny łańcuch MCP (`mcp/test/e2e.sh`: logowanie, wrangler, atrapa Google) zostaje w `mcp.yml` przed wdrożeniem, bo potrzebuje `npm ci` w `mcp/` i ok. minuty.
- Źródło: przegląd testów 3.12, punkt 2 listy poprawek.

## Ustalenia

- Nazwa sprawdzenia „testy” bez zmian (ochrona gałęzi `main` wymaga właśnie tej nazwy), więc nie trzeba ruszać ustawień repozytorium. Odrzucone: osobne zadanie „mcp” w `testy.yml` (nie byłoby wymagane bez zmiany reguł) i e2e w „testy” (wolniejsze, potrzebuje wrangler).

## Do nauki

- Rodzaj zmiany: ani RAMY, ani EKRAN, ani DANE — to „bramka” jakości: co musi przejść, zanim PR wolno scalić.
- `package.json` (skrypt `test`): jedno miejsce, które mówi, jakie testy są „pełne”; dopisanie pliku tutaj działa i lokalnie, i w GitHub Actions.
- `.github/workflows/testy.yml`: kiedy GitHub uruchamia testy; dopisane `mcp/**` do ścieżek po scaleniu.
- Wymagane sprawdzenie w GitHub to nazwa zadania (`testy`), nie pliku: dokładasz kroki do istniejącego zadania, zamiast tworzyć nowe.
