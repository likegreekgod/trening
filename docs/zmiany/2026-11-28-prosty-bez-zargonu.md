# PRO i PROSTY wyraźniej (28.11.2026)

## Zrobione
- Postęp w trybie PROSTY: Siła = najcięższa zaliczona seria dnia („117,5 kg × 5”) zamiast e1RM i wzoru Epleya (lib `strengthSeries(sets, name, kgOnly)`, `records(sets, kgOnly)`; punkty i rekordy niosą `kg`, `reps` najlepszej serii, `setTxt`). Rekordy tygodnia, miesiąca, bloku i okna „Trening zrobiony” jako seria „kg × powt.” (wykrywanie rekordu bez zmian: e1RM). Okno „Historia” ćwiczenia: wykres najcięższej serii.
- Objętość PROSTY: bez kart „Strefy intensywności” (% 1RM); „Mocne serie na partię” z opisem słownym; kalendarz obciążenia bez „RPE sesji”.
- Podsumowanie treningu PROSTY: pod skalą 0–10 słowo z CR-10 (`SRPE_W`, `srpeWord`, `#srpe-w`); w arkuszu dalej liczba.
- Karta PROSTY: numer serii nie przełącza typu (drop / nieudana); „+ drop set” schowany (`dropHid`), w „⋯” karty „Dodaj drop set” (`data-mdrop`); widoczny, gdy plan ma drop sety albo drop już jest.
- Dyspozycja PROSTY: sama ankieta „Jak się dziś czujesz?”, skok CMJ i prędkość w zwiniętym „Skok i prędkość (dla chętnych)” (`lite`); pełny ekran, gdy klient już kiedyś mierzył skok albo prędkość. Werdykt bez zmian (działa na samej ankiecie).
- PRO: kalkulator ciężaru z RPE (lib `rpeCalc`, `RPE_CALC_UP` 5%; `rpeSug` / `rpeSugHtml` / `rpeSugBind`, wołane z `updateSug`): ćwiczenie A z RPE w planie, po zapisanej serii z liczbą RPE pasek `.sug` „RPE 9 przy 50 kg → na RPE 8: 47,5 kg” i „Ustaw” (propozycja jako placeholder w niezapisanych seriach); kg z e1RM serii na powt. z planu, w dół do 2,5 kg, najwyżej plan + 5% (dopisek „ponad plan”); bez RPE nic. Pasek poprawiany w miejscu, a po ustawieniu „✓ Ustawione” (stała wysokość, bez skoku układu pod palcem).
- Teksty: ściągawka PROSTEGO (ocena zapisuje serię, drop set pod „⋯”); szkic AI w `Trener.gs`: „nieudana” zamiast „max”.

## Ustalenia
- Analiza trybów: dokument z 28.11 (wątek „Przemyśl różnice trybów PRO i PROSTY”). Bez trzeciego trybu. Damian wybrał wariant „PR 1 + Dyspozycja + kalkulator”. Dalej do rozważenia: Postęp PROSTEGO bez Objętości i Bloku, podpowiedź podwójnej progresji, w PRO „e1RM dziś” i ostrzeżenie ponad RPE max.
- Kalkulator w PRO może dać kg ponad plan (do 5%) → w arkuszu `ponad_plan_%` (🟠 od 10% serii). Świadomie: to tylko propozycja.
- PRO bez zmian. Arkusz i Podsumowanie bez zmian (tylko widok).
