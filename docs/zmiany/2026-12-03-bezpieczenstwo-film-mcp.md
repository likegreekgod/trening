# 3.12.2026: bezpieczeństwo, „▶ Film” tylko z folderu klienta i powrót logowania MCP tylko do Claude

Punkty A i B z przeglądu bezpieczeństwa 3.12 (raport w plikach projektu: `bezpieczenstwo-przeglad/raport.md`).

## Zrobione

- **A. Film w aplikacji klienta** (`apps-script/Code.gs`): `filmPart` przed pierwszym kawałkiem pyta Dysk o `mimeType`, `name` i `parents`, wchodzi najwyżej 3 foldery w górę (`filmPrzodkowie_`) i oddaje plik tylko wtedy, gdy to film (`video/*` albo rozszerzenie z `FILM_EXT`) i leży w folderze „Trening – Klienci/<Imię>” tego klienta (`filmFoldery_`, czysta `filmWlasny_` z testem). Inaczej komunikat „Tego filmu nie ma w Twoim folderze na Dysku…”. Wcześniej klient mógł zapisać przy swojej serii link do dowolnego pliku z Dysku trenera i odczytać go przez „▶ Film”.
- Do tego link do filmu przy serii (`logSet` pole `video`, `logVideo`, `logReadyVideo`) musi mieć kształt z wysyłki: `https://drive.google.com/file/d/<id>…` (czysta `filmLink_` z testem). Pusty = bez filmu, jak dotąd.
- **B. Logowanie konektora MCP** (`mcp/src/powrot.js`, `mcp/src/index.js`): `GET` i `POST /authorize` przyjmują tylko adres powrotu `https://claude.ai/…` albo `https://claude.com/…` (`powrotOk`, `POWROT_HOSTY`); inny adres = strona „Ten konektor nie jest obsługiwany” (400), bez strony zgody i bez przekierowania. Test jednostkowy w `mcp/test/tools.test.js`, a `mcp/test/e2e.sh` rejestruje „klienta” z obcym powrotem i sprawdza odmowę.

## Ustalenia

- Folder filmów jest po imieniu klienta (`sessionFolder_`). Skutki: po zmianie imienia w zakładce Klienci stare filmy nie otworzą się klientowi w „▶ Film” (trener w panelu widzi je dalej); dwie osoby o tym samym imieniu dzielą folder, więc widzą nawzajem swoje filmy tylko wtedy, gdy znają id pliku (stary problem, poprawka go nie zmienia). Film wklejony ręcznie przez trenera do Logu spoza folderu klienta też się nie otworzy klientowi.
- Loopback (`http://localhost…`) nie jest na liście: konektor działa z claude.ai (przeglądarka, aplikacja na iPadzie i komputerze). Gdyby kiedyś był potrzebny Claude Code w terminalu, dopisać jego adres do `POWROT_HOSTY` świadomie.
- Punkt C (sekrety wdrożenia w środowisku „produkcja”) wymaga ustawień repozytorium: opis kliknięć w PR-ze, bez zmian w kodzie.

## Do nauki

- Zmiana rusza tylko **dane / logikę serwera** (Apps Script i pośrednik MCP), nie ramy ani ekrany: w aplikacji zmienia się najwyżej treść błędu.
- Zasada „nie ufaj temu, co przysyła telefon”: sprawdzenie stoi na serwerze w miejscu, które oddaje plik (`filmPart`), a sprawdzenie kształtu linku przy zapisie to druga, tańsza warstwa.
- Lista dozwolonych adresów (allowlist) zamiast listy zakazanych: łatwiej powiedzieć „tylko Claude”, niż przewidzieć wszystkie złe strony. Porównujemy cały host (`claude.ai`), nie „kończy się na claude.ai”, bo `evilclaude.ai` też się tak kończy.
- Czyste funkcje (`filmWlasny_`, `filmLink_`, `powrotOk`) dostają dane z zewnątrz w argumentach, więc da się je sprawdzić testem bez Dysku i bez Cloudflare.
