# 3.12.2026 — „Serie twarde” i inne brakujące hasła w słowniczku

## Zrobione

- Klient zapytał, co znaczą „serie twarde” (Postęp → Objętość, karta „Serie twarde na partię”, w PROSTYM „Mocne serie na partię”), a słowniczka pod **?** tego nie było.
- Dopisane hasła w `web/pomoc.json` (`slowa`, oba tryby): Serie twarde (mocne serie), Seria dodatkowa, Kompleks, EMOM, Max dziś, Wykonanie, Passa, RPE sesji (tylko PRO, bo PROSTY nie pokazuje słowa RPE w pomocy).
- Definicja zgodna z kodem (`lib.js` `hardSetsByPart`, `doneSets`; arkusz `computeSummary_`, `computeParts_`): zrobiona seria robocza z RPE ≥ 7 (każde światło 🟢 / 🟡 / 🔴), FAIL albo drop; bez rozgrzewki i bez serii bez oceny.
- Panel trenera nie ma słowniczka (tylko tematy pomocy), więc tam bez zmian.

## Do nauki

- Zmiana tylko w **treści** (`web/pomoc.json`), bez ram (`tokens.css`, `wyglad.md`) i bez logiki: okno Pomocy (`openHelp` w `app.js`) samo czyta listę `slowa`.
- Hasło z `"pro": 1` widzi tylko PRO; bez tej flagi widzą oba tryby. Test „pomoc.json” pilnuje, żeby hasła się nie powtarzały.
- Zanim napiszesz definicję, sprawdź ją w kodzie: tu reguła „RPE ≥ 7” jest w `lib.js` (aplikacja) i `Code.gs` (arkusz), więc tekst mówi to samo co obliczenia.
- `VERSION` w `sw.js` zostaje `dev`: publikacja sama da telefonom nowy `pomoc.json`.
