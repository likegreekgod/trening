# 2.12.2026 · Stan projektu po 1–2.12 i lekcja „gdzie co jest”

## Zrobione

- `docs/stan.md`: nowy akapit „Stan na 2026-12-02” z PR-ami #196–#216 (zamknięty przegląd spójności, CSS w osobnych plikach, ikony, `AGENTS.md` i Antigravity, kolejka offline, serie po odświeżeniu), przegląd oznaczony jako zamknięty, w „Czeka na Damiana” decyzja o pilotażu recenzji Antigravity i zebrane próby na telefonie z 1–2.12.
- Nowa lekcja `docs/nauka/gdzie-co-jest.md`: mapa plików `web/` (`app.js`, `lib.js`, `tokens.css`, `app.css`, `ikony.js`, `sw.js` …) z warstwą (ramy / ekran / dane) i droga zapisu serii od ✓ do zakładki Log, z kolejką offline (`q_`) i listą wysłanych (`qs_`).
- `CLAUDE.md`, „Dokumenty”: odnośnik do lekcji.

## Ustalenia

- Lekcja leży w `docs/nauka/`, nie w `docs/zmiany/`: opisuje stan kodu, a nie jedną zmianę. Aktualizować ją, gdy zmienia się zapis serii albo podział plików.

## Do nauki

- Zmiana tylko w dokumentach: bez RAM, EKRANU i DANYCH, testy kodu jej nie dotyczą.
- `docs/stan.md` = gdzie jesteśmy dziś i co czeka; `docs/zmiany/` = co zmienił konkretny PR; `docs/nauka/` = jak działa całość. Trzy różne pytania, trzy miejsca.
- Dobra praktyka: lekcję o kodzie pisze się z kodu (tu `send`, `flush`, `qPass`, `useData` w `web/app.js` i `logSet` w `apps-script/Code.gs`), a nie z pamięci.
