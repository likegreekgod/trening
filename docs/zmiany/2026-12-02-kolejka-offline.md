# 2.12.2026 · Kolejka offline: serie nie znikają (P01 przeglądu Antigravity)

## Zrobione

- Naprawiony błąd, przez który seria zapisana bez sieci mogła przepaść: gdy telefon wysyłał zaległe zapisy, a klient w tym czasie zapisał kolejną serię, kolejka po wysyłce była nadpisywana starą listą i nowa seria znikała (odtworzone: serie 1–3 wysłane, 4 przepadała).
- Wysyła tylko jedna wysyłka naraz (`flush` w `web/app.js`, `QRUN`); drugie wywołanie (start aplikacji, powrót sieci, odświeżenie) zamawia jeszcze jedno przejście zamiast wysyłać to samo drugi raz.
- Każdy zapis w kolejce ma `id`; schodzi z kolejki dopiero po udanym zapisie na serwerze, po ponownym odczycie kolejki. Kolejka zapisana przez starszą wersję (bez `id`) dostaje je przy pierwszej wysyłce.
- Kolejność FIFO: brak sieci przy jednej pozycji zatrzymuje wysyłkę (dalsze czekają za nią). Nowy zapis przy niepustej kolejce idzie na jej koniec, więc starsze 80 kg nie nadpisze nowszych 85 kg. Pozycja odrzucona przez serwer zostaje w kolejce, a reszta idzie dalej (jak dotąd, zgłoszenie po dobie).
- Test UI „kolejka offline” (`tests/ui.test.js`): zapis w trakcie wysyłki, dwa `flush()` naraz, przerwa sieci w środku, poprawka tej samej serii, odrzucona pozycja, stara kolejka bez `id`. Na starym kodzie test nie przechodzi.
- Do sprawdzenia: telefon bez sieci, 3 serie, włączyć sieć i od razu odhaczyć 4. serię → w arkuszu są 4 serie.

## Ustalenia

- Wzorzec „outbox” (kolejka zapisów wysyłana po kolei przez jednego wysyłającego). Blokada między kartami przeglądarki (Web Locks API, `navigator.locks`) pominięta: aplikacja klienta zwykle jest otwarta raz, a zapisy serii są nadpisywane po id (upsert), więc podwójne wysłanie z dwóch kart nie psuje danych. Do dodania, gdyby zdarzały się dwie karty.
- Zapis z `send()` nie ponawia w tej wizycie pozycji odrzuconej przez serwer (`QBAD`), żeby każda seria nie robiła dodatkowego zapytania; ponawiają ją start aplikacji, powrót sieci i odświeżenie.

## Do nauki

- Rusza tylko logikę zapisu w telefonie (`web/app.js`, część „kolejka offline”), bez ram wyglądu i bez serwera.
- Pułapka „przeczytaj, poczekaj, zapisz”: kto czyta listę, czeka (`await`) i zapisuje całą listę z powrotem, kasuje to, co ktoś inny dopisał w międzyczasie. Lekarstwo: po czekaniu przeczytać jeszcze raz i usunąć tylko swoją pozycję (po `id`).
- Jedna wysyłka naraz = trzymana obietnica (`QRUN`): kolejne wywołanie dostaje tę samą obietnicę zamiast startować drugą pętlę.
