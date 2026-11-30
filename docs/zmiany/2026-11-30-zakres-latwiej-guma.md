# 30.11.2026 Zakres powtórzeń, łatwiejsza wersja, masa ciała i guma

## Zrobione

- **Zakres powtórzeń** (`powt` „8-12”): w polu powtórzeń podpowiedź „8–12” (lib `repRange`, `data-rr`), klient wpisuje, ile zrobił. ✓ przy pustym polu nie zapisuje dolnej granicy po cichu, tylko obwodzi pole (`.reps.need`) i prosi o liczbę. W PROSTYM przy zakresie nie ma „✓ Wszystko jak w planie”.
- **Podwójna progresja** w „Zaplanuj następną” (lib `nextUnit`): przy zakresie +2,5 kg dopiero, gdy wszystkie serie doszły do górnej granicy; przy łatwiejszej wersji bez podnoszenia.
- **Łatwiejsza wersja** (np. Pompki → Pompki na kolanach): nowa kolumna Planu `latwiej` (na końcu, w `SIG_OPT`, limit 80 znaków `LATWIEJ_MAX`) i kolumna `latwiej` w bazie Ćwiczeń (domyślna regresja; plan ma pierwszeństwo, `row.easy`). W karcie „⇣ Za trudno? B” (`easyLine`, `easySet0`): od następnej niezapisanej serii zapis pod nazwą B z `Log.zamiana` = „A → B | łatwiej” (lib `EASY_WHY`, `isEasySwap`, `easyFromLogs`, `easySet`); zapisane serie zostają jako A. „↶ Wróć” zapisuje serie B jeszcze raz pod A. Stan w telefonie `ez_<klucz>`, na innym telefonie odtwarzany z Logu. Bez nowej kolumny Logu.
- **Rodzaj obciążenia** w „+ Ćwiczenie” / „✎ zmień plan” (`LOAD_SEG`, `kindSeg`, `bindKind`): Z ciężarem / Masa ciała / Guma (pomoc), kolor gumy zamiast kg („guma czerwona”, lib `loadKind`, `bandOf`, `loadKg`). W kreatorze własnego treningu przycisk przy ćwiczeniu przełącza „z ciężarem → masa ciała → z gumą” (`OWN_LK`). Tekst w `kg` do 24 znaków (`KG_TXT` / `KG_TXT_MAX`). Tekst w kg = bez tonażu i e1RM (jak dotąd BW).
- Panel: w Sesjach i Filmach „⇣ łatwiej od s.N: B” (`easyTxt`), seria łatwiejsza nie wygląda jak zamiana. „Edytuj” ma pole `easy` (`TR_PLAN_F`, `trPlanVal_`), kopie jednostek przenoszą `latwiej`.
- Claude (MCP): `zmien_plan` z `latwiej`, `jednostka` zwraca `latwiej`, `cwiczenie_zmien` i `cwiczenie_dodaj` ustawiają domyślną łatwiejszą wersję w bazie (ta sama nazwa / alias tego samego ćwiczenia = błąd, spoza bazy = ostrzeżenie).

Do sprawdzenia: plan z „8-12” w aplikacji (✓ bez liczby), „Za trudno?” przy ćwiczeniu z `latwiej`, „+ Ćwiczenie” → Guma → „czerwona”, kreator własnego treningu → „masa ciała”; w Claude „ustaw łatwiejszą wersję pompek: pompki na kolanach”.

## Ustalenia

- Regresja od następnej serii, nie całe ćwiczenie: dawna zamiana przepisywała zrobione serie na nową nazwę.
- Pomoc gumy jako tekst, nie ujemne kg (ujemny tonaż). Import Hevy „Pull Up (Assisted)” z kg pomocy liczy dziś tonaż [DO POTWIERDZENIA, poza tym PR].
- Podwójna progresja: Plotkin i in. 2022, PeerJ 10:e14142.
