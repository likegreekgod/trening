# 4.12.2026 – „Do zrobienia”: odhaczenia zapisane na serwerze (PR 3 kajetu)

## Zrobione

- Kwadrat przy sprawie w „Do zrobienia” (panel → Dziś) zapisuje odhaczenie na serwerze: `trOdhacz(klucz, on, alive)` w `apps-script/Trener.gs`, właściwość skryptu `TR_ODHACZ` (JSON {klucz: chwila}). `trPulpit` zwraca `odhaczone`, więc odhaczenie widać po odświeżeniu, po samym odświeżaniu panelu i na innym urządzeniu.
- Panel zaznacza od razu (`CHKP` = wysłane, jeszcze bez odpowiedzi), błąd zapisu cofa zaznaczenie z komunikatem.
- Testy: `odhSet_` w `tests/code.test.js`, w `tests/trener.test.js` odhaczenie → wywołanie → odświeżenie strony → dalej odhaczone → drugie dotknięcie cofa.

## Ustalenia

- Klucz sprawy = rodzaj i tekst sprawy (`dzNotes`), jak w PR 2. Panel przy każdym odhaczeniu wysyła klucze spraw z obecnej listy; odhaczenie sprawy, której już nie ma, serwer usuwa. Gdy ta sama sprawa wróci (np. znowu filmy bez komentarza), jest znowu do zrobienia. Inny tekst (np. „3 filmy” zamiast „2 filmy”) = nowa sprawa.
- Bez nowej zakładki w arkuszu: to stan panelu, nie dane klientów. Limit właściwości skryptu ok. 9 KB, więc najstarsze odhaczenia ponad 8 KB odpadają.
- Wygląd bez zmian.

## Do nauki

- Rusza **DANE/logikę**, nie RAMY ani wygląd: `apps-script/Trener.gs` (zapis i odczyt, lista `TR_FNS`), `web/trener.js` (kliknięcie kwadratu), testy i Pomoc trenera.
- Wzorzec „zapis od razu na ekranie, potem serwer”: ekran nie czeka na odpowiedź (kilka sekund w Apps Script), a gdy serwer odmówi, wraca do poprzedniego stanu.
- Małe ustawienia panelu (jak „Mój trening”) trzymamy we właściwościach skryptu, a dane klientów w zakładkach arkusza.
- Zmiana w `apps-script/` wdraża się sama po scaleniu (`.github/workflows/apps-script.yml`).
