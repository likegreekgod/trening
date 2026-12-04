# 4.12.2026 · Masa ciała (BW) w seriach ćwiczenia bez kg w planie

Zgłoszenie Damiana (Mój trening, „Dips – Chest Version”): „Ostatnio: BW × 8”, a w seriach puste „kg” i nie da się przełączyć na masę ciała.

## Przyczyna

- W planie (tydz. 13–14, T1) dipy nie mają nic w kolumnie `kg`, więc pola kg w seriach podpowiadają „kg”, a ✓ zapisuje puste kg (Log „10 🟢” zamiast „BW×10”). W tyg. 12 plan miał „BW”, stąd „Ostatnio: BW × 8”.
- Przełącznik „Z ciężarem / Masa ciała / Guma” (PR #192) jest tylko w oknach „+ Ćwiczenie” i „Zmień plan…”, a „Zmień plan…” działa tylko w „Prowadź”. Wpisać „BW” ręcznie też się nie da: pole kg ma klawiaturę liczbową (`inputmode="decimal"`).

## Zrobione

- **Podpowiedź „BW” bez wpisu w planie** (`planKg`, `bwSeen`, lib `bwPlan`): gdy plan nie ma kg (albo ma „BW”), puste pola serii roboczych podpowiadają „BW”, jeśli w tej jednostce albo ostatnim razem seria tego ćwiczenia miała BW. ✓ na pustym polu zapisuje wtedy „BW” jak przy „BW” w planie. Liczba i guma z planu bez zmian, boje i EMOM bez zmian.
- **„⋯ → Masa ciała (BW)” / „Z ciężarem (kg)”** (`bwOpt`, `bwSet`, lib `bwSwitch`): w ćwiczeniu bez liczby w planie, dla klienta i w „Prowadź”. Zmienia podpowiedzi pustych serii, a zapisane serie przepisuje od razu (puste kg → „BW” albo „BW” → puste). Wybór zapamiętany po nazwie ćwiczenia w `localStorage` `bw_<klucz>`, więc działa też w kolejnych tygodniach na tym telefonie. Plan w arkuszu bez zmian.
- Testy: `tests/lib.test.js` (`bwPlan`, `bwSwitch`), UI „Masa ciała (4.12) …”.

Do sprawdzenia na telefonie: dipy w T1 tyg. 14 podpowiadają „BW”; „⋯ → Z ciężarem (kg)” i z powrotem.

## Ustalenia

- Rozwiązanie po stronie telefonu, bez zmian na serwerze: kolumna `kg` w Logu już przyjmuje „BW” (tak zapisują się ćwiczenia z „BW” w planie), więc arkusz, tonaż (BW = bez tonażu) i panel liczą jak dotąd.
- Klawiatury nie zmieniamy na tekstową: liczby to 99% wpisów, a „BW” wybiera się raz w „⋯”. Wzorzec „podpowiedź w placeholderze, ✓ ją wpisuje” jest już w aplikacji (`setPh`, `fv`).
- Lepiej, żeby plan od Claude miał „BW” przy ćwiczeniach z masą ciała: to zgłoszę osobno przy skillu trenera.

## Do nauki

- To zmiana **EKRANU** i małej czystej funkcji, bez RAM (tokeny, `docs/wyglad.md`) i bez DANYCH w arkuszu: `web/lib.js` (`bwPlan`, `bwSwitch`: decyzja „BW czy kg” bez DOM, więc da się ją testować w Node), `web/app.js` (podpowiedź w `rowHtml`, pozycja w `openMore`, zapis w `bwSet`).
- Zapisane serie przepisuje zwykła ścieżka „zmiana pola = zapis” (`change` → `save` → `logSet`), bez nowej akcji API.
- Tryb (BW / kg) nie jest osobnym polem: to po prostu wartość „BW” w kolumnie `kg`, dlatego wystarczyło dać do niej dostęp.
