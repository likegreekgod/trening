# 30.11.2026 – „Mój trening” połączony z panelem trenera

## Zrobione

- Panel → Ustawienia → sekcja „Mój trening” (`#ustawienia/ja`, `jaCard` / `jaBind`, stan `MJ` / `MJM` w pamięci strony): trener wybiera, który klient z zakładki Klienci to on → `trMojTrening(id)` (Trener.gs, `TR_FNS`; `''` usuwa) zapisuje `klient_id` we właściwości skryptu `TRENER_KLIENT`. Czysta `trJa_(klienci, id)` z testem: tylko aktywny klient z kluczem.
- `trPulpit` (i `trPrzelicz`) zwraca `ja` = {id, name, key}. Panel po wczytaniu pulpitu zapisuje klucz w `localStorage` „tr_own” (`ownSync`; brak wyboru = usuwa). To własny klucz trenera na jego urządzeniu, nie dane klienta.
- Aplikacja (lib `keyPick`, test w `tests/lib.test.js`): na urządzeniu trenera (`tr_dev`) z `tr_own`:
  - wejście bez `?k=` (np. „Mój trening ›” w panelu) zawsze otwiera plan trenera, a nie ostatnio otwarty link klienta;
  - link innego klienta = „Widok klienta” (`VIEW`, `body.view`): pasek w kolorze `--warn`, „Widok klienta · imię”, „✕ Mój trening” (`#live-back` → `./`), toast „zapisy idą na konto …”; klucz klienta zostaje w adresie (przeładowanie = dalej jego widok), pamięć „key” zostaje przy planie trenera; w zakładce Trener bez „Panel trenera ›”.
  - Bez wyboru w panelu wszystko działa jak dotąd. „Brak dostępu.” dla `tr_own` usuwa go (panel ustawi nowy przy kolejnym logowaniu).
- Testy: `tests/code.test.js` (`trJa_`, lista funkcji), `tests/lib.test.js` (`keyPick`), `tests/ui.test.js` („Mój trening … link klienta na urządzeniu trenera”, zrzuty `widok-klienta-*.png`), `tests/trener.test.js` (Ustawienia → Mój trening, zrzut `trener-moj-trening-jasny.png`).

Powód: Damian otworzył na komputerze link klienta (Mikołaja); link nadpisał zapamiętany klucz, więc „Mój trening ›” w panelu otwierał plan Mikołaja, a przycisk „Panel trenera” był w jego planie (`tr_dev` jest znacznikiem urządzenia, nie osoby).

Do sprawdzenia: panel → Ustawienia → Mój trening → wybrać siebie; potem otworzyć link klienta na komputerze (pasek „Widok klienta”), „✕ Mój trening” i „Mój trening ›” w panelu = własny plan.

## Ustalenia

- Bezpieczeństwo bez zmian: przycisk „Panel trenera” to tylko link; panel wpuszcza wyłącznie konto Google z `TRENER_EMAIL` (`trAuth_`). Klient nie ma `tr_dev` w swojej przeglądarce, bo nie zaloguje się do panelu.
- Wybór na serwerze (wariant wybrany przez Damiana 30.11), a nie per urządzenie: działa na komputerze, iPadzie i telefonie po zalogowaniu do panelu. iPhone: aplikacja z ekranu głównego ma osobną pamięć, więc tam działa jak dotąd (klucz z linku).
