# Sekrety wdrożenia tylko dla main (6.12.2026)

Punkt C z przeglądu bezpieczeństwa 3.12 (`/mnt/project-files/bezpieczenstwo-przeglad/raport.md`).

## Zrobione
- `apps-script.yml`: zadanie `deploy` w środowisku `produkcja`.
- `mcp.yml`: testy osobno (zadanie `testy`, też w PR-ach), wdrożenie w zadaniu `deploy` tylko po scaleniu, w środowisku `produkcja`.

## Ustalenia
- Sekrety (`CLASPRC_JSON`, `SCRIPT_ID`, `DEPLOYMENT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TRENER_EMAIL`) leżą w środowisku `produkcja` z regułą „tylko gałąź main”, a nie w sekretach repozytorium. Bieg z gałęzi PR-u (także zmieniony plik workflow) ich nie dostanie.
- Dopóki sekrety repozytorium nie są usunięte, nic się nie zmienia w działaniu (środowisko widzi też sekrety repozytorium).

## Do nauki
- To zmiana **RAM wdrożenia** (`.github/workflows/`), nie ekranu ani danych: aplikacja i arkusz bez zmian.
- Sekret repozytorium widzi każdy bieg Actions z gałęzi tego repo; sekret środowiska tylko bieg, który środowisko wpuści (tu: `main`).
- Dlatego testy i wdrożenie MCP to dwa zadania: testy mają działać w PR-ach, wdrożenie nie.
