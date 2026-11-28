# 28.11.2026: superserie we własnym treningu i łączenie po fakcie

## Zrobione

- Kreator własnego treningu (`ownList`): „⛓ Połącz z poprzednim” łączy od razu w obwód, gdy jest tylko ta możliwość (np. ćwiczenie na czas albo poprzednie już w obwodzie); przy dwóch możliwościach dalej wybór „Kompleks / Obwód”, ale zapis z otwartym wyborem pokazuje komunikat „Wybierz, jak połączyć …” zamiast zapisać ćwiczenia osobno (przyczyna superserii zapisanej bez litery). Litera nadawana przed zapisem: poprzednie ma literę → nowe ją przejmuje, inaczej pierwsza wolna w jednostce.
- Przy dopisywaniu („+ ćwiczenie”) nowe ćwiczenie można połączyć z już zapisanym poprzednim; „Rozłącz” przy nowym ćwiczeniu w obwodzie, który zaczyna zapisane.
- Łączenie po fakcie na Treningu: „⋯ → Połącz z poprzednim / Rozłącz z poprzednim” (`circOpt`, `circSet`, `applyCirc`) tylko we własnym treningu klienta, niezakończonym (także w trakcie), nie przy pierwszym ćwiczeniu i nie przy EMOM. API `setObwod(key, {week, day, order, on})` (API_FNS i LIVE_FNS): czysta `obwodEdit_` (who = klient: wszystkie wiersze `zrodlo` = klient, bez wpisu w Sesjach), zmienia tylko `obwod`; offline przez kolejkę (`useData` → `applyCirc`).
- Wspólna reguła: lib `circuitLink` (telefon, też „✎ zmień plan” w „Prowadź” przez `linkChanges`) = `circuitLink_` w Code.gs (test pilnuje zgodności). Rozłączenie: od tego ćwiczenia w dół nowa litera; zostaje jedno = bez litery.
- Claude (MCP): `zmien_plan` ma pole `obwod` (litera = połącz, "" = rozłącz; litera bez sąsiada z tą samą literą czyści się sama); w jednostce zrobionej / w trakcie i we własnym treningu klienta `trPlanEdit_` przyjmuje tylko `obwod` i `uwagi` (reszta = czytelny błąd). Nowe narzędzie `polacz` {id, tydzien, jednostka, nr: [...], rozlacz?} → `trObwod` (TR_FNS, TR_MCP_ZAPIS / ZAPIS) → `obwodEdit_` (who = trener: każda jednostka, tylko sąsiednie nr, bez EMOM); odpowiedź: zmiany i obwody jednostki. `jednostka` zwraca `obwod` przy każdym ćwiczeniu (pusty = osobno).
- Do sprawdzenia na telefonie: własny trening → dwa ćwiczenia → „⛓ Połącz z poprzednim” → „Obwód / superseria” → zapis = ramka „Superseria A”; „⋯” przy drugim ćwiczeniu → „Rozłącz z poprzednim” i z powrotem. W Claude: „połącz 3 i 4 w W1 Marcina” na jednostce testowej.

## Ustalenia

- Zmiana obwodu w jednostce z pliku zmienia jej treść, więc ochrona importu (`z_pliku`, `unitChanged_`) zostawi ją przy kolejnym wczytaniu (tak samo jak inne zmiany z panelu i Claude).
- Trener we własnym treningu klienta zmienia przez Claude tylko obwód i uwagi (treść W… należy do klienta).
- VERSION w `web/sw.js` zostaje `'dev'`, a Apps Script i MCP wdrażają się z Actions po scaleniu (bez ręcznego `gas:push` / `gas:deploy`).
