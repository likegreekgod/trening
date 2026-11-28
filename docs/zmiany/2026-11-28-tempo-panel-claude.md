# 2026-11-28 · Tempo ćwiczeń (PR 2: panel, Prowadź, szablony, Claude)

## Zrobione

- Panel → karta klienta → Plan → „Edytuj” i okno jednostki → „✎ Edytuj”: kolumna „Tempo” (np. „3-1-X-0”, puste = bez tempa), ta sama walidacja co plik planu (`trPlanVal_` pole `tempo`, w panelu `peBad` przez lib `tempoNorm`). „Także kolejne tygodnie” przenosi tempo jak pozostałe pola (`TR_PLAN_F`, `TR_UNIT_F`, nowe ćwiczenie z tempem w `trUnitEdit_`).
- Panel, widok jednostki (`puLine`): „⏱ 3-1-X-0 · 40 s pod napięciem” (`tutPl`, X = 1 s, szacunek). Sesje i okno zrobionej jednostki: „⏱ 3-1-X-0” pod nazwą ćwiczenia, „· nie wyszło” na pomarańczowo, gdy klient zaznaczył (`tmpTxt`, `setsOf` → `tempo`, `tmiss`).
- Prowadź → „✎ zmień plan”: pole „Tempo” (`#tp-tempo`, zapis przez `trPlan`, `tpApply` z `tempo`).
- Szablony: kolumna `tempo` na końcu zakładki Szablony (`SZ_HEADERS`, format `@`), `tplRows_` / `tplList_`, „⋯ → Zapisz jako szablon” zapisuje tempo, „Trening bez planu” z szablonu przenosi je do kreatora (lib `tplUnit`), nowa jednostka (`ownRows_`) zapisuje `Plan.tempo`. Złe tempo w szablonie albo jednostce = błąd z nazwą ćwiczenia.
- Claude (MCP): `jednostka` / `klient` zwracają przy ćwiczeniu planu `tempo` („3-1-X-0”) i `tut_s` (czas pod napięciem serii, `tutS`), w wykonaniu `tempo_klient` („tempo nie wyszło” albo „seria 2: 4-0-1-0”). `zmien_plan` ma pole `tempo` (pusty = bez tempa), `prowadzony_start` / `prowadzony_cwiczenie` też (`ledExRows_` zapisuje `Plan.tempo`).
- Szkic AI do sesji (`trSzkicCtx_`): „tempo 3-1-X-0” w planie ćwiczenia, „klient: tempo nie wyszło” albo inne tempo serii.
- Do sprawdzenia: panel → klient testowy → Plan → Edytuj → Tempo „3-1-X-0”, zapisz; w aplikacji plakietka ⏱. W Claude: „ustaw tempo 3010 w RDL w czwartek” (`zmien_plan`).

## Ustalenia

- „+ Ćwiczenie” w Prowadź bez pola tempa (dodane ćwiczenie można od razu zmienić przez „✎ zmień plan”).
- `zapisz_serie` w Claude bez tempa na serię: „tempo nie wyszło” zaznacza klient w aplikacji.
- TUT tylko w widoku (panel, Claude), nie w Podsumowaniu.
