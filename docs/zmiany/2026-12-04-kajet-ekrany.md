# Kajet: ekrany panelu (PR 2 z 3) · 4.12.2026

## Zrobione
- `web/kajet.css` (nowy, ładowany po `trener.css`): wygląd kajetu ze szkicu zatwierdzonego przez Damiana na wszystkich ekranach panelu. Kartka `#main.sheet` na zielonej okładce, menu jako fiszki (bursztyn = praca, szałwia = warsztat), na telefonie dolne menu jako fiszki, ciemny motyw = zielona tablica z kredą wg roli. Reguły tylko pod `.app`, kolory z tokenów z PR 1.
- „Dziś” od nowa (`renderDzis`, `dzPost`, `dzNotes`, `dzIco`): „Dziś na sali” jako post-ity w kolorze klienta (`kColor`, ten sam co w Kalendarzu), „Do zrobienia” z kwadratem do odhaczenia i akcją w kółku, „Odpisali” jako żółte karteczki. Usunięte: pasek liczb, „Skrzynka” z filtrami (`SK`, `SKF`), `dzisRow`, `repliesCard`.
- Lista klientów zniknęła z menu po lewej (`#rail-kl`, `railDraw`; decyzja Damiana 4.12). Klienta otwiera się z Klientów albo z karteczki na „Dziś”.
- Kalendarz: u góry tylko „‹ data ›”, Tydzień / Miesiąc i filtr klientów jako fiszki (`.szh`), bez podpisu nad tytułem.
- Kolor klienta (`--c`) na karteczkach w Kalendarzu, Klientach, Filmach i siatce Planu.
- Czytelność: kwadrat odhaczenia i fiszki filtra mają pole dotyku 44 px, pasek filmu (`.pv .bar`) 44 px wysokości, kontrast tekstu na karteczkach i aktywnej fiszce w ciemnym motywie ≥ 4,5.
- Pomoc trenera, temat „Dziś”: nowy opis ekranu.
- Testy panelu przepisane na nowy „Dziś” (`.r5`, `.todo2`, `.rp .post`), Kalendarz (`.szh`) i brak `#rail-kl`; test „panel = aplikacja” sprawdza na karteczkach krój, wersaliki i kolory, bez kształtu.

## Ustalenia
- Odhaczenie w „Do zrobienia” trzyma się tylko do odświeżenia strony (`CHK` w pamięci). Zapis na serwerze w PR 3 (decyzja Damiana: „Ekrany teraz, odhaczanie osobno”).
- Na karteczce „Dziś na sali” zostały informacje ze starej listy: czas i RPE zrobionego treningu oraz stan pakietu („pakiet 2 z 10”).
- Nazwa w menu zostaje „Trening · trener” (CLAUDE.md: panel trenera zostaje „Trening”); szkic miał tam „Siła z Ruchu”.
- Odpowiedź klienta jest pokazywana jako tekst (`esc`), także gdy zawiera znaczniki HTML.

## Do nauki
- To zmiana **EKRANU**: `web/kajet.css`, `web/trener.html` (link do arkusza stylów, kartka), `web/trener.js` (nowy „Dziś”, przełącznik `.sx` w `route`). Dane i serwer bez zmian, więc nie trzeba wdrażać Apps Script.
- Dlaczego osobny plik CSS: kajet to „skórka” nałożona na istniejące części panelu. Gdy inny trener będzie chciał inny wygląd, podmienia się jeden plik i tokeny, a nie setki reguł w `trener.css`.
- Kaskada CSS: przy tym samym selektorze wygrywa reguła późniejsza. Szkic powstawał warstwami (każda poprawka dopisana na końcu), więc przed PR-em skrypt usunął 189 nadpisanych deklaracji, a `!important` zostało 16 z 76. Wygląd sprawdzony zrzutami (60 widoków, różnica ≤ 0,06%).
