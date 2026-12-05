# Kajet w aplikacji klienta: Postęp i Dyspozycja (PR 4 z 4, 5.12.2026)

## Zrobione
- Do `ZS_TABS` w `app.js` doszły `dysp` i `postep`. Od teraz cała aplikacja klienta jest na kartce zeszytu: jasna kartka w kropki, a w ciemnym motywie tablica.
- Postęp i Dyspozycja: karty są teraz sekcjami na kartce, oddzielonymi linią.
  - Tytuły, zakładki, podpisy pól, ankiety i wykresów są pisane bez wersalików. Wersalikami zostaje tylko przycisk główny.
  - Kafle liczb (Pulpit) rozdzielają kreski zamiast białych kart.
  - W ciemnym motywie tytuły są bursztynową kredą, a liczby miętową.
- Dyspozycja:
  - werdykt to pasek w kolorze poziomu z lewej;
  - „Brak pomiaru” jest mniejszy i szary, bo to brak wpisu, a nie błąd (punkt 6 przeglądu kajetu).

## Ustalenia
- Wykresy i ich kolory bez zmian (te same tokeny), zmienia się tylko tło pod nimi.
- „▼ … wobec śr. 4 tyg.” zostaje: w bieżącym tygodniu ma już dopisek „(tydzień trwa)”.

## Do nauki
- To zmiana EKRANU: `web/zeszyt.css` i jedna linia w `web/app.js` (`ZS_TABS`). Ramy (`tokens.css`, `docs/wyglad.md`) bez zmian.
- Reguła „bez wersalików” dla całego ekranu to jeden selektor z `:not(.btn)`. Dzięki temu przycisk główny zostaje wersalikami, tak jak mówi `docs/wyglad.md`.
