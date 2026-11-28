# PROSTY bez żargonu (28.11.2026)

## Zrobione
- Postęp w trybie PROSTY: Siła = najcięższa zaliczona seria dnia („117,5 kg × 5”) zamiast e1RM i wzoru Epleya (lib `strengthSeries(sets, name, kgOnly)`, `records(sets, kgOnly)`; punkty i rekordy niosą `kg`, `reps` najlepszej serii, `setTxt`). Rekordy tygodnia, miesiąca, bloku i okna „Trening zrobiony” jako seria „kg × powt.” (wykrywanie rekordu bez zmian: e1RM). Okno „Historia” ćwiczenia: wykres najcięższej serii.
- Objętość PROSTY: bez kart „Strefy intensywności” (% 1RM); „Mocne serie na partię” z opisem słownym; kalendarz obciążenia bez „RPE sesji”.
- Podsumowanie treningu PROSTY: pod skalą 0–10 słowo z CR-10 (`SRPE_W`, `srpeWord`, `#srpe-w`); w arkuszu dalej liczba.
- Karta PROSTY: numer serii nie przełącza typu (drop / nieudana); „+ drop set” schowany (`dropHid`), w „⋯” karty „Dodaj drop set” (`data-mdrop`); widoczny, gdy plan ma drop sety albo drop już jest.
- Teksty: ściągawka PROSTEGO (ocena zapisuje serię, drop set pod „⋯”); szkic AI w `Trener.gs`: „nieudana” zamiast „max”.

## Ustalenia
- Analiza trybów: dokument z 28.11 (wątek „Przemyśl różnice trybów PRO i PROSTY”). Bez trzeciego trybu. Dalej: flaga „Dyspozycja” per klient, kalkulator kg z RPE w PRO.
- PRO bez zmian. Arkusz i Podsumowanie bez zmian (tylko widok).
