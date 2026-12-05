# Plan bez daty: koniec planu w treningach (5.12.2026)

## Zrobione
- Przegląd (`computeOverview_`): nowa kolumna na końcu `kolejka_bez_daty` = niezrobione jednostki bez daty. Gdy kolejka jest końcem planu (żadnej niezrobionej jednostki z datą od dziś), przy ≤ 2 treningach (`PRZ.queue`) sygnał „w kolejce bez daty: zostały n treningi”. `koniec_planu_dni` przy kolejce puste (dni nic tu nie mówią).
- Zrobiona jednostka bez daty liczy się dniem treningu (Sesje), więc plan bez dat po ostatnim treningu daje „plan skończony” jak plan z datami.
- Panel: `trPulpit.clients[].queue`; „Do zrobienia” „<Klient>: zostały 2 treningi bez daty” (czas na kolejny blok), lista klientów „n treningi w kolejce” zamiast „plan za n dni”. MCP `klienci`: `kolejka_bez_daty`.
- Sprawdzone: napis „dowolny termin” w karcie Planu już nie najeżdża na tekst (od kajetu klienta bez wersalików); w teście „plan bez daty” zrzut `bez-daty-plan-*.png`.

## Ustalenia
- Próg 2 treningi przy 1 treningu w tygodniu ≈ 2 tygodnie na nowy blok, jak „plan kończy się za ≤ 7 dni” z zapasem.
- Kolejka bez daty z dalszą jednostką z datą to nie koniec planu: bez sygnału.

## Do nauki
- Rusza DANE/logikę (Przegląd w `Code.gs`) i EKRAN panelu (`trener.js`), nie RAMY.
- Nowa kolumna Przeglądu idzie na koniec `PRZ_HEADERS` i równolegle na koniec wiersza w `computeOverview_`; `Trener.gs` czyta ją po nazwie nagłówka.
- Test logiki: `tests/code.test.js` „Przegląd: plan bez dat…”, panelu: `tests/trener.test.js` (atrapa z `queue: true`).
