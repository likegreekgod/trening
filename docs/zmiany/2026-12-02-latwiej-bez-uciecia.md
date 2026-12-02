# 2.12.2026 · Za długa „łatwiejsza wersja” = błąd, nie ciche ucięcie

## Zrobione

- Znalezione przy PR #209: w Claude `dodaj_cwiczenie` pole `latwiej` dłuższe niż 80 znaków zapisywało się po cichu ucięte (Claude i trener myśleli, że zapisała się cała nazwa). To samo robiły `cwiczenie_dodaj` i `cwiczenie_zmien` (baza ćwiczeń).
- Teraz wszystkie trzy zwracają błąd „Łatwiejsza wersja: nazwa do 80 znaków albo puste.” (przy `dodaj_cwiczenie` z nazwą ćwiczenia z przodu, jak błędy sekcji, tempa i sufitu) i niczego nie zapisują. Tak samo działały już `zmien_plan`, „Edytuj” w panelu (`trPlanVal_`) i plik planu (`validatePlan_`).
- Wspólne sprawdzenie w jednym miejscu: `latwiejErr_` w `apps-script/Code.gs` obok `latwiej_`; używają go `trExOps_`, `trPlanVal_`, `validatePlan_` (Trener.gs, Code.gs) i `cwDodaj_` / `cwZmien_` (Instruktaz.gs).
- Opisy pól `latwiej` w narzędziach MCP mówią o limicie 80 znaków, więc Claude zwykle nie wyśle za długiej nazwy.
- Testy w `tests/code.test.js` (za długa = błąd, równo 80 znaków z odstępami do ujednolicenia przechodzi).
- Wymaga wdrożenia Apps Script (robi to sam `.github/workflows/apps-script.yml` po scaleniu) i Workera MCP (`.github/workflows/mcp.yml`, tylko opis pól).

## Ustalenia

- Błąd zamiast ostrzeżenia: w tej aplikacji każde inne pole planu z limitem (uwagi 300, kg tekstem 24, tempo, sufit) odrzuca za długą wartość, a ostrzeżenia są tylko dla rzeczy, które da się zapisać w całości (np. nazwa spoza bazy). Ucięta nazwa ćwiczenia byłaby innym ćwiczeniem, więc „zapisz i ostrzeż” nie ma sensu.
- Liczy się długość po ujednoliceniu odstępów, czyli to, co faktycznie trafi do arkusza.

## Do nauki

- Rusza tylko DANE / logikę serwera (`apps-script/`) i opis narzędzi Claude (`mcp/src/tools.js`); bez ram wyglądu i bez ekranów aplikacji.
- Wzorzec „fail loudly”: walidacja przed zapisem zwraca błąd, a funkcja porządkująca (`latwiej_`) już tylko ujednolica tekst. Ciche ucinanie ukrywa błąd przed tym, kto pisze.
- Jedna funkcja sprawdzająca w jednym miejscu zamiast pięciu kopii warunku: gdy limit się zmieni, zmienia się jedna linia.
