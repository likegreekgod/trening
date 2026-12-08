# 8.12.2026 · Raport z filmu (panel, PR A)

Inspiracja: post na Instagramie „Claude jako trener ocenia każde powtórzenie” (MediaPipe + raport). Szkic zaakceptowany przez Damiana 8.12 (`/mnt/project-files/raport-filmu-szkic/`, poza repo), progi też.

## Zrobione

- Panel → Filmy → film → „Tor sztangi i prędkość” → „Analizuj”: pod spodem nowa sekcja **„Raport z filmu”** (`#pv-rap`, `rapDraw` / `rapHtml`, stan `RAPS` tylko w pamięci strony, zostaje po przerysowaniu okna). 4 kafle i kontrole powtórzenie po powtórzeniu: **zejście** wobec tempa z planu, **MCV i spadek prędkości**, **zakres ruchu**, **tor od pionu startu**. Status słowem i kolorem (w porządku / zwróć uwagę / popraw / informacja), pod spodem skąd wniosek. Bez oceny w punktach.
- Czyste funkcje w `web/lib.js`: `L.repDowns` (czas zejścia każdego powtórzenia: odcinki w dół ≥ 10 cm, przed powtórzeniem, gdy ruch zaczyna się od zejścia, np. przysiad, albo po nim, gdy od wejścia w górę, np. martwy ciąg), `L.repDrift` (odejście toru w cm), `L.filmReport(res, {tempo})`, `L.filmReportTxt`. Progi w jednym miejscu: `L.RAP` (spadek ≥ 20%, płycej o ≥ 3 cm niż P1, tor do 5 cm, zejście krótsze niż tempo − 0,6 s, bo pomiar kończy się na pauzie). Boje: bez raportu (dopisek).
- **„Szkic AI: 3 rzeczy na następny trening”** → `trRaportSzkic` (TR_FNS; czysta `trRaportCtx_` z testem: ćwiczenie, plan z tempem, seria, komentarz klienta i tekst raportu, bez imienia i linków; `AI_SYSTEM_RAPORT`; wspólne `aiPre_` / `aiCall_`, wiersz w zakładce AI „raport z filmu”). „Krócej” = ten sam szkic krócej. „Wstaw do komentarza” dopisuje szkic do pola komentarza (klient widzi po „Zapisz”), „Wstaw tabelę do wniosków” dopisuje raport do Twoich wniosków (zapis „Zapisz wnioski”). Nic nie zapisuje się samo.
- `trPulpit_` → `videos[].tempo`: inne tempo serii z Logu albo tempo z planu (Plan `nr`, `tempo`), „-” (tempo nie wyszło) = bez tempa.
- Testy: `tests/lib.test.js` (przysiad syntetyczny `SY.squat` w `tests/synth.js`), `tests/code.test.js` (`trRaportCtx_`, tempo w `trPulpit_`), `tests/trener.test.js` (sekcja, szkic AI, wstawianie, boje; zrzut `trener-raport-filmu-jasny.png`; pomocnik `callsOf`).

## Ustalenia

- Normy tylko z planu (tempo) albo porównanie powtórzeń w tym samym filmie. Bez norm kątów „z książki”: błąd jednej kamery jest większy niż różnice, które raport z posta wyróżniał (166° vs 168°).
- Progi są do sprawdzenia: zlecenie badawcze dla Antigravity (8.12) porównuje je z literaturą; zmiana = jedna linia w `L.RAP`.
- Wiersze ze szkieletu (kolano, tułów) dopiero w PR B, po teście i zgodzie na CSP w #224.
- Wymaga talerza w kadrze i filmu z boku, jak dotychczasowy tor.

## Do nauki

- **Dane / logika**: kontrole liczy `web/lib.js` (czyste funkcje, testy w Node na ruchu syntetycznym), więc ten sam raport dałoby się kiedyś pokazać w aplikacji klienta bez przepisywania.
- **Ekran**: `web/trener.js` tylko rysuje wynik (`rapHtml`) i wstawia tekst do istniejących pól (komentarz, wnioski), `web/trener.css` style `.rap`, `.rck`, `.rs`. Nowa część ma wpis w `docs/wyglad.md` i przykład w `web/styl.html`.
- **Serwer**: `apps-script/Trener.gs` dokłada tempo do listy filmów i jedną akcję AI; po scaleniu wdraża ją `apps-script.yml`.
- Klasa `.ck` była już zajęta w `web/kajet.css` (odhaczanie), dlatego lista kontroli ma nazwę `.rck`: przed nową klasą warto zrobić `grep` w CSS.
