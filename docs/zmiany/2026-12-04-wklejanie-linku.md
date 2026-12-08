# 4.12.2026 · Wklejanie linku od trenera na ekranie „Połącz aplikację”

Zgłoszenie: klientka z ikoną na ekranie głównym iPhone'a (osobna pamięć, start bez `?k=`, więc ekran `askKey`) dostała link w WhatsAppie, wkleiła go i napisała „Coś nie działa”. Serwer pokazuje, że ten sam klucz działał chwilę wcześniej w drugiej przeglądarce i kilkanaście minut później w drugiej pamięci (Klienci V `urzadzenia`), więc sam link i konto są dobre; w zakładce Błędy nic od niej nie ma.

## Zrobione

- **Link z kilku linii** (`TL.keyFrom`): pole `<input>` usuwa końce linii, więc skopiowany tekst „…?k=k0123456789a⏎Ten sam link tam wklej” trafiał do pola jako „…?k=k0123456789aTen sam…”, a `keyFrom` brał „k0123456789aTen” → serwer „Brak dostępu” → „Ten link nie działa”. Teraz po `k=` bierze najpierw dokładny wzór klucza (k + 11 znaków hex), a „Wklej skopiowany link” i wklejenie w pole (`onpaste`) czytają klucz z tekstu ze schowka przed włożeniem go do pola (`go(raw)`).
- **iPhone: dymek „Wklej”**: po „Wklej skopiowany link” Safari pokazuje mały dymek nad przyciskiem i czeka; bez dotknięcia nic się nie dzieje. Pod przyciskiem od razu „Dotknij „Wklej” w małym dymku nad przyciskiem”.
- **Pusty schowek / puste pole**: osobne komunikaty („Schowek jest pusty. Najpierw … Kopiuj …”, „Pole jest puste …”) zamiast „Nie rozpoznaję linku”.
- **Link tylko jako adres w schowku**: gdy `readText` nie daje klucza, druga próba `clipboard.read()` z `text/uri-list` i `text/plain` (tam, gdzie przeglądarka to ma).
- **Wklejenie w pole otwiera od razu** (`insertFromPaste` / `paste`), bez szukania przycisku „Otwórz aplikację”.
- Testy: `keyFrom` z tekstem sklejonym z linii i z wiadomością skopiowaną z WhatsAppa (`tests/lib.test.js`), UI „bez klucza: „Wklej skopiowany link” …” (pusty schowek, wiadomość z kilku linii, wklejenie w pole).

## Ustalenia

- Klucz klienta ma zawsze postać `k` + 11 znaków hex (`klientNowy_`); dłuższy ciąg liter po kluczu to sklejony tekst, nie część klucza.
- Nie pokazujemy treści schowka w komunikacie (to może być coś prywatnego), tylko co zrobić.

## Do nauki

- Zmiana **EKRANU** i jednej czystej funkcji, bez serwera i arkusza: `web/lib.js` (`keyFrom`, testowana w Node), `web/app.js` (`askKey`: przycisk, pole, komunikaty).
- Pułapka do zapamiętania: `<input>` (jednoliniowe pole) po cichu usuwa końce linii z wklejonego tekstu, więc dwa wiersze zlewają się w jeden. Tekst ze schowka warto przeczytać, zanim trafi do pola.
- Diagnoza bez zgłoszenia błędu: kolumny Klienci U `otwarta` i V `urzadzenia` mówią, czy i z ilu pamięci telefonu klucz zadziałał.
