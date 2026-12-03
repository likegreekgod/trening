# Samo odświeżanie danych i zmiana planu we własnym treningu w „Prowadź” (3.12.2026)

## Zrobione

- W trakcie treningu z parą Damian nie widział serii, które klienci wpisywali na swoich telefonach. Klientka nie widziała zmian trenera, dopóki nie zamknęła aplikacji. Przyczyna: aplikacja i panel pobierały dane tylko przy starcie. Aplikacja z ikony na iPhonie nie ma przy tym ani przycisku odświeżania, ani pociągnięcia w dół. To nie był błąd z dzisiejszych zmian, tylko brak funkcji.
- Aplikacja (`app.js`, `arBusy`, `arOn`, `arGo`):
  - „Prowadź” pobiera świeże dane co 20 s;
  - klient w zaczętym, niezakończonym treningu co 30 s;
  - po powrocie z tła zawsze;
  - nowa pozycja „⋯ → Odśwież dane” (`#u-ref`).
  - Odświeża tylko wtedy, gdy nic się nie dzieje: nikt nie dotykał ekranu od 10 s, nie ma kursora w polu ani otwartego okna (`#sheet`, stoper, EMOM), okienka świateł, uzbrojonego ✕ ani dotkniętego podsumowania. Nie ma też niezapisanego wiersza, czyli dodanego R / x / D albo z wpisaną liczbą.
  - Gdy wpisywanie zaczęło się w trakcie pobierania, wynik jest odrzucany bez śladu (`refreshData(skip)`). Pozycja przewinięcia zostaje.
- Panel (`trener.js`, `trArGo`): Dziś, lista Klienci i karta klienta (bez Ustawień) co 60 s i po powrocie do karty przeglądarki. Pobiera `trPulpit` i `trKlient` bez przeliczania podsumowań (to dalej „Przelicz”) i bez nakładki „busy”. Nie odświeża przy otwartym oknie jednostki, edycji, filmie, kursorze w polu ani dotyku w ostatnich 10 s.
- „✎ zmień plan” oraz „− / + seria” w „Prowadź” także we własnym treningu klienta (W…), bez „Także kolejne tygodnie”. Serwer: `trPlanEdit_` przepuszcza własny trening, gdy `live` (tylko z „Prowadź”, akcja `trPlan` jest w `TR_FNS`, więc wymaga logowania trenera).

## Ustalenia

- Klient sam dalej nie zmienia planu we własnym treningu inaczej niż dotąd. Claude / MCP bez `live` dalej zmienia w nim tylko obwód i uwagi.
- Okresy: 20 s w „Prowadź”, 30 s u klienta (tylko w trakcie treningu i tylko na ekranie), 60 s w panelu. To ok. 3 zapytania na minutę na prowadzoną osobę.

## Do nauki

- Zmiana **DANYCH / logiki** (kiedy pobierać dane) i jednej reguły serwera, bez ram (`tokens.css`, `wyglad.md`). Pliki: `web/app.js` (aplikacja i „Prowadź”), `web/trener.js` (panel), `apps-script/Trener.gs` (`trPlanEdit_`).
- Lekcja: ekran, który „sam się przerysowuje”, może skasować to, co człowiek właśnie wpisuje. Dlatego najpierw lista warunków „teraz nie wolno”, potem dopiero odświeżanie.
- Dwa urządzenia na jeden trening (trener i klient) potrzebują wspólnego, świeżego stanu. Bez odświeżania każde żyje swoją kopią.
