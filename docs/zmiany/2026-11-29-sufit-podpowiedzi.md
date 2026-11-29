# 29.11.2026 · Sufit podpowiedzi ciężaru od kg z planu

Zgłoszenie Damiana: tydz. 12 T1 (29.11), Push Press 4×6 @95 kg. Wszystkie serie 🟢, a aplikacja podpowiadała kolejno 97,5, 100 i 102,5 kg. 19.11 (tydz. 11 T1, plan 92,5 kg) było podobnie. Reguła Damiana: sufit = plan + 5 kg i tylko po samych 🟢.

Przyczyna: Push Press bez % w planie. Aplikacja traktuje go jak bój (grupa P po nazwie), a sufit dnia (`olyCap`) bez % był „brak sufitu”. `sugOly` po każdym Łatwo dokładało więc 2,5 kg od poprzedniej serii i nie miało żadnego limitu. Squat Jerk z % działał poprawnie.

## Zrobione

- `web/lib.js`: wspólny sufit `ceilOf(planKg, {pct, row, kg, frac, weak})`, liczony zawsze od kg z planu: słaba dyspozycja (tylko boje) albo Plan `sufit` = „plan” → plan; liczba w Planie → plan + n kg; Klienci `sufit_kg` → plan + n kg; % w planie → 1RM × (% + `sufit_oly`) jak dotąd; bez % → plan × (1 + `sufit_oly`) (dawniej brak limitu). W dół do 2,5 kg, nie niżej niż plan. `sufitNorm` (= `sufitPlan_` w Code.gs), `ceilLocked` (seria z RPE ≥ 8 albo nieudana).
- `sugOly`: podejście ponad sufitem (np. wpisane ręcznie) dostaje „Ponad sufit dnia: wróć do X” zamiast „+2,5”. Przy sufit w kg (`kgMode`) każde zwykłe 🟢 dokłada 2,5 kg do sufitu, a ostatni krok dochodzi dokładnie do sufitu. Bez sufit w kg zostaje wariant b z 22.11 (ponad plan tylko po „Dokładniej” RPE ≤ 6,5). Plan `sufit` = „plan” → „Łatwo, ale dziś bez dokładania”, w recepcie „· bez dokładania” zamiast „max dziś”. Blokada po 🟡 / 🔴 / ✖ bez zmian (sufit = plan).
- Kalkulator PRO z RPE (`rpeCalc`, ćwiczenia A z RPE w planie, nie boje): ten sam sufit dnia zamiast stałego plan + 5%; po serii z RPE ≥ 8 albo nieudanej sufitem jest kg z planu.
- Arkusz:
  - Klienci AA `sufit_kg` (`KL_EXTRA`, `KL_SUFIT_KG`): kg ponad plan, 0–20 co 0,5; puste = sufit w % (`sufit_oly`); 0 = bez dokładania. `clientOf_` → `ceilKg_`, `getData` → `cfg.ceilKg`.
  - Plan `sufit` (na końcu `PLAN_HEADERS`, w `SIG_OPT`, więc puste nie zmienia odcisku `z_pliku`): „plan” (albo 0) = bez dokładania, liczba = plan + n kg tylko w tym ćwiczeniu; „+5”, „5 kg”, „2,5” też przechodzą. `validatePlan_` odrzuca inne wartości, import zapisuje postać znormalizowaną, `getData` → `row.ceil`, kopie (`TR_COPY_COLS`) przenoszą kolumnę.
- Panel: ustawienia klienta → Aplikacja → „Sufit w kg” (pole `ceilKg`, `trKlientVals_` zapisuje AA tylko, gdy panel przysłał pole), lista klientów „sufit +5 kg”; Plan → Edytuj ma kolumnę „Sufit” (`trPlanVal_('ceil')` → kolumna `sufit`), w linii jednostki „bez dokładania” / „sufit +n kg”.
- Claude (MCP): `zmien_plan` z polem `sufit`, `jednostka` pokazuje `sufit`, `wczytaj_plan` opisuje kolumnę.
- Asystent AI klienta (`agCiezar_`): w bojach ten sam porządek sufitu (Plan `sufit` → `sufit_kg` → `sufit_oly` z %).
- Testy: odtworzenie 29.11 (sufit_kg 5: po 95🟢 i 97,5🟢 +2,5, po 100🟢 dalej 100, 102,5 → 100) i 19.11 (100🟢 → 97,5, po 105🟡 → 92,5), klient z 5% i % w planie bez zmian, flaga „plan”, `rpeCalc` z sufitem, normalizacja serwer = telefon, walidacja, odcisk, panel, MCP.

Do sprawdzenia: panel → Klienci → Damian → Ustawienia → Aplikacja → „Sufit w kg” = 5; trening z Push Press bez % (podpowiedzi do 100 kg); jednostka z `sufit: "plan"` (w recepcie „bez dokładania”).

## Ustalenia

- Decyzja Damiana 29.11: przy `sufit_kg` zwykłe 🟢 (RPE 7) otwiera dokładanie do sufitu; klienci bez `sufit_kg` zostają przy wariancie b.
- `sufit_kg` dotyczy każdego ćwiczenia, które ma podpowiedź (boje i kalkulator PRO z RPE). Ćwiczenia bez RPE w planie, które nie są bojami, dalej nie mają podpowiedzi w górę, więc nie przekraczają sufitu. Ręczny pasek +2,5 / +5 zostaje bez limitu.
- Uwaga w jednostce typu „bez dokładania” nie jest czytana z tekstu: do tego służy Plan `sufit` = „plan” (flaga ćwiczenia; całą jednostkę = w każdym wierszu).
