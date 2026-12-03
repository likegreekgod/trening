# 3.12.2026 · Plan bez daty: „w dowolnym terminie” zamiast „dziś”

## Zrobione

- Jednostka planu bez `data` nie dostaje już dzisiejszej daty przy odczycie. Import (`wczytaj_plan`, plik z `_plany/`) nigdy jej nie wpisywał: datę dokładał w locie `fillDates_` w `clientData_`, więc aplikacja klienta, karta klienta w panelu i `plan_bloku` pokazywały wszystkie jednostki bez daty jako „dziś” (np. A i B naraz). Teraz `fillDates_` wpisuje tylko dzień z Sesji (zrobiona jednostka), niezrobiona zostaje bez daty, więc panel i `plan_bloku` pokazują ją w „Bez daty”.
- Aplikacja klienta: niezrobione jednostki bez daty to kolejka (lib `freeQueue`: tydzień, potem kod jednostki; bez własnych, prowadzonych, pominiętych i okna tygodnia). Klient widzi tylko pierwszą: karta „dziś” z etykietą „Dowolny termin”, wiersz „W dowolnym terminie:” pod paskiem dni (`wkFree`), w Planie karta z „—” i „dowolny termin”, bez „Zmień dzień” (dzień nadaje trener). Nigdy „zaległa” ani „dziś” na czerwono.
- Rotacja A/B: po zapisaniu A przychodzi B. Ekran „Dziś” w dniu treningu pokazuje „Trening zrobiony” i „Następny · dowolny termin” (B), nie wpycha drugiego treningu na ten sam dzień (`homeInfo`). Kolejność wyboru przy starcie (`pickUnit`): z datą na dziś → okno tygodnia → kolejka bez daty → przyszłe z datą.
- Podgląd `wczytaj_plan`: przy jednostce `bez_daty: true` i uwaga „klient: n jedn. bez daty (…)” (`trUndatedNote_`).
- Do sprawdzenia: klient z planem A/B bez dat na iPhonie: jeden trening „Dowolny termin”, po zapisie A widać B; panel → karta klienta → Plan: pigułka „bez daty”.

## Ustalenia

- Wariant 1 (Damian „Ok” 3.12): po zrobionym dziś treningu następny z kolejki bez daty nie jest „na dziś”, tylko „Następny · dowolny termin”.
- Klient nie zmienia dnia jednostki bez daty; dzień nadaje trener (`przesun`, kalendarz, siatka planu), jak dotąd.
- Bez migracji danych: w arkuszu daty były puste, zmienia się tylko odczyt.

## Do nauki

- Rusza DANE / logikę, nie ramy wyglądu: `apps-script/Code.gs` (`fillDates_`, odczyt planu), `apps-script/Trener.gs` (raport podglądu), `web/lib.js` (czyste reguły kolejki, testy w `tests/lib.test.js`).
- Ekran w `web/app.js` korzysta z istniejących klas okna tygodnia (`.wk-ok`, `.unit.okno`), więc bez nowego CSS i bez wpisu w `docs/wyglad.md`.
- Lekcja: objaw („import wpisał datę”) był gdzie indziej niż przyczyna (odczyt dopisywał datę). Najpierw sprawdź dane u źródła (arkusz przez `kalendarz`), potem kod.
