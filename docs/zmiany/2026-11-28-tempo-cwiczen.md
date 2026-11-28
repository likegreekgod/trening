# 2026-11-28 · Tempo ćwiczeń 4-cyfrowe (PR 1: dane, aplikacja, podgląd)

## Zrobione

- Plan: nowa kolumna `tempo` (na końcu, format `@`). Zapis 4 znaki: w dół, pauza na dole, w górę, pauza na górze, w sekundach, np. „6010”, „31X1”. Myślniki, spacje, kropki i ukośniki są usuwane („6-0-1-0” → „6010”). Liczba z arkusza dostaje zera z przodu (30 → „0030”).
- Walidacja pliku planu (`validatePlan_`, `tempoNorm_`): cyfry 0–9, „X” tylko na 3. pozycji (wybuchowo w górę). Inna długość albo X gdzie indziej = błąd z numerem wiersza. 3 znaki („301”) = dopisane 0 na końcu i ostrzeżenie w Import.
- Ostrzeżenia w Import (`tempoWarnings_`): „tempo” w nazwie ćwiczenia (np. „RDL, tempo 3-1-X”, dzieli historię ćwiczenia, przenieś do kolumny `tempo`), tempo w bojach (R/P), w ćwiczeniu na czas i w EMOM.
- Puste tempo nie zmienia odcisku `z_pliku` (`SIG_OPT`), więc jednostki wczytane przed tą zmianą nie wyglądają na zmienione.
- Log: nowa kolumna `tempo` (na końcu) tylko na wyjątki: puste = tempo jak w planie, „-” = klient nie trzymał tempa, 4 znaki = inne tempo w tej serii. Zapis przez `logSet` (`logTempo_`) w tym samym wierszu, bez kasowania komentarzy trenera.
- Kopie jednostek (`trKopiuj`, „Zaplanuj następną”) przenoszą tempo z planu.
- Aplikacja klienta: plakietka „⏱ 6-0-1-0” w recepcie ćwiczenia. Dotknięcie rozwija cztery kafle (w dół / pauza dół / w górę / pauza góra, X = „wybuchowo” w kolorze akcentu). PRO: „Jedno powtórzenie ok. 7 s · seria ok. 56 s pod napięciem”. PROSTY: zdanie „Opuszczaj powoli, licząc do 6. W górę szybko i płynnie.”
- „⋯ → Tempo nie wyszło”: zaznacza „-” w zapisanych seriach roboczych (bez rozgrzewki), pod kaflami „⏱ Tempo nie wyszło” z „Cofnij”. Kolejne serie zapisują się z tym znakiem, dopóki klient nie cofnie. Działa offline przez kolejkę.
- Podgląd dla Claude: kolumna `plan_tempo` na końcu zakładki „Ostatnie sesje”; w notatkach „tempo nie wyszło” albo „seria 2 tempo 4010”.
- Czyste funkcje w `web/lib.js`: `tempoNorm` (ta sama reguła co serwer, test zgodności), `tempoTxt`, `tempoPhases`, `tempoTut`, `tempoSay`, `tutTxt`.
- Do sprawdzenia: po wdrożeniu w pliku planu u siebie `"tempo": "6-0-1-0"` przy jednym ćwiczeniu, wczytać, w aplikacji dotknąć plakietkę, zapisać serię, „⋯ → Tempo nie wyszło”; w Logu kolumna `tempo` z „-”.

## Ustalenia

- Wariant B z analizy (decyzja Damiana 28.11): tempo w Planie, w Logu tylko wyjątki. Odrzucone: tempo w `uwagi` albo w nazwie ćwiczenia (dzieli historię, nie da się liczyć), osobna zakładka.
- X tylko na 3. pozycji: X na 1. (wybuchowe opuszczanie) w siłowni prawie nie występuje i myli się z błędem.
- TUT (czas pod napięciem) tylko w podglądzie (PRO, panel, Claude), nie w Podsumowaniu: X liczony jako 1 s to szacunek.
- Bez metronomu w PR 1.
- PR 2: panel trenera (tempo i TUT w oknie jednostki, Planie, Sesjach, edycja), „Prowadź” (zmień plan, + Ćwiczenie), szablony, MCP (`prowadzony_*`, `zapisz_serie`, `zmien_plan`, `wczytaj_plan`, tempo w `jednostka` / `klient`), szkic AI.
- Skill trenera (poza repo): `make_plan_gs.py` i SKILL.md dostają pole `tempo` po scaleniu.
