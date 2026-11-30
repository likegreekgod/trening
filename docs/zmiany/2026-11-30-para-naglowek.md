# 30.11.2026 · Para na iPadzie bez dublowania, nazwa z zamianą, klient dopisuje serie w treningu z trenerem

## Zrobione

- **Para obok siebie** (`para.html`, ramka węższa niż 768 px, `body.emb`): nagłówek klienta w jednej linii (tytuł · czas · serie · tonaż · ⋯), bez „Prowadzisz · imię” (imię jest na zakładce pary) i bez „gotowe” (`#sync.quiet`; widać tylko problem, np. „offline – w kolejce”). Przełącznik RPE / RIR raz na pasku pary (`.psc`, `setScale`): ramka zgłasza `scale` (`embSay`), strona pary wysyła `{scale}` do obu ramek (nasłuch `message` w `app.js`, zapis `sc_<klucz>`).
- **Obok siebie bez zakładek** (`para.js` `sideSync` → ramka `{side}` → `body.pside`): bez paska u góry: pływający przycisk ⋯ na kresce między osobami (`#p-fab`, `FAB`) rozwija RPE / RIR, Zakładki i Wyjdź (`#pb.rail.open`), dotknięcie obok zwija, imię osoby na początku jej nagłówka (`#eyebrow` = imię), niższe dolne menu (44 px, ikona obok podpisu) i „Ćwiczenie n z m” w jednej linii; cała wysokość ekranu dla treningu. Tryb zakładek bez zmian.
- **„Zamień” w treningu bez planu (P) w „Prowadź”** = „Zmień ćwiczenie” na stałe w tej jednostce (`swRename` → `editUnit` z `names`, bez powodu; dawna zamiana z serii zdjęta przez `resaveSwap(…, null)`); dostępne też po wcześniejszej zamianie.
- **Nazwa z dzisiejszą zamianą** (`swName` = `withSwap(ex).name`): zakładka pary, „Następne: …” w trybie skupienia i karta „dziś” pokazują zamiennik zamiast nazwy z planu (wcześniej np. „3/4 Sit-Up” mimo zamiany na Goblet Squat).
- **Trening z trenerem (P) u klienta**: klient dopisuje swoje serie (niezrobione i „+ seria”), serie zapisane przez trenera są zablokowane (`.set.lk`, 🔒, bez ✕). Serwer: Log `autor` (nowa kolumna na końcu) = „klient” przy zapisie klienta w P; `ledSetErr_` (czysta, z testem) odrzuca zmianę i usunięcie wiersza bez tego znacznika (przed 30.11 klient nie pisał w P, więc stare wiersze = trenera); `logSession` klienta w P nie nadpisuje sesji zamkniętej przez trenera (`kept`). Aplikacja: `#main.ledc` (bez „⋯”, Zamień / Pomiń, „zmień plan”), `#main.ledd` chowa „Zakończ i zapisz”, gdy sesję zamknął trener. Plan P dalej zmienia tylko trener (`ledGuard_`).

- Obok siebie bez dolnego menu na Treningu (`body.ontr`, ustawia `render`): Plan i Postęp w „⋯” jednostki ramki (`#u-plan`, `#u-post`); na Planie / Postępie menu wraca, żeby wrócić do Treningu. Przerwa `#rest` przy dolnej krawędzi.

Do sprawdzenia: para na iPadzie w poziomie (jeden RPE / RIR), u Kasi w P2 dopisanie serii i 🔒 przy seriach trenera.

## Ustalenia

- 30.11 Damian: dolny pasek w widoku obok siebie niepotrzebny → Plan i Postęp w „⋯”.
- 30.11 Damian (karta decyzji): „Zamień” w P zmienia nazwę na stałe (odrzucone: zostaje zamiana na dziś).
- 30.11 Damian: obok siebie z zakładkami u góry „mało czytelne”, w poziomie brakuje wysokości → pływający przycisk ⋯ zamiast paska (Damian: „coś pływającego, co rozwija opcje”).
- 30.11 Damian (karta decyzji): w treningu prowadzonym klient „tylko dopisuje, Twoje stoją” (odrzucone: pełna edycja jak w planie, sam podgląd).
