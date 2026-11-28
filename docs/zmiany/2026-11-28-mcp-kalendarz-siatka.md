# 2026-11-28 · Kalendarz (Dzień / Tydzień / Miesiąc) i plan bloku jako karty w Claude

## Zrobione

- Narzędzie `kalendarz` ma kartę `ui://sila-z-ruchu/kalendarz.html` (`UI_KAL`, `KAL_HTML`): przełącznik Dzień / Tydzień / Miesiąc, ‹ Dziś ›, filtr klientów (kolor stały od `klient_id`), „Bez daty”. Wejście `widok` + `data` (domyślnie bieżący tydzień; `kalZakres`: miesiąc = pełne tygodnie od pn przed 1. do nd po ostatnim dniu) albo jak dotąd `od` / `do` (`kalWidok`). W widoku dnia ćwiczenia jednostek (`plan`, `cwLines` z `trKlient` każdego klienta tego dnia, najwyżej 8). Każda jednostka ma `przesun` (zaplanowana / zaległa, bez własnych i prowadzonych).
- Nowe narzędzie `plan_bloku` {id, blok} → `trKlient` → czysta `planBloku`: siatka tygodnie × pn–nd (poniedziałek tygodnia = najczęstszy wśród dat jego jednostek, bez dat = od sąsiedniego tygodnia), stany jak w kalendarzu, serie z planu (bez dopisanych przez klienta), „bez daty”, lista bloków z „zrobione/razem”, domyślnie blok najbliższej jednostki od dziś; ćwiczenia tylko w `_ui` dla karty. Karta `ui://sila-z-ruchu/plan-bloku.html` (`UI_PLAN`, `PLAN_HTML`).
- Wspólne w obu kartach (`JS_PL`): przeciągnięcie na komputerze (`przesun`; inny tydzień = pytanie „tydzień planu X → Y, kod A2” i „Przenieś / Anuluj”, potem `potwierdz: true`), z Shift = kopia (`kopiuj`, zawsze z pytaniem, z kodem C2 przy zajętym), dotknięcie = szczegóły: ćwiczenia, „Przenieś / Kopiuj” na dzień (tydzień z ‹ ›), „✎ Zmień w Claude” (`ui/message` z jednostką), „▶ Prowadź” (panel `#prowadz/<id>/<tydzień>|<jednostka>` → aplikacja z tą jednostką), „Otwórz w panelu”, „Usuń z planu” (dwa dotknięcia, `usun_jednostke`). Po zapisie karta wczytuje widok od nowa i pokazuje „↶ Cofnij”: przeniesienie wraca na dawny dzień i dawny kod (`kod` → `as`), kopia = usunięcie kopii.
- Plan bloku: „+ Tydzień n (kopia tyg. n−1)” i „Kopiuj tydzień…” (z / do tygodnia), oba z pytaniem; zmiana bloku pigułkami.
- Telefon (≤ 560 px): tydzień jako lista dni, miesiąc jako kropki z listą dnia pod spodem, siatka bloku jako lista tygodni; bez przeciągania, przez szczegóły.
- Panel: trasa `#prowadz/<id>/<tydzień>|<jednostka>` otwiera „Prowadź” z jednostką (wcześniej tylko `#prowadz/<id>`).
- Testy: `mcp/test/tools.test.js` (zakresy, widok dnia, `planBloku`, karty wołają tylko znane narzędzia), `mcp/test/karta.mjs` (obie karty na prawdziwym `run()` z atrapą panelu: przeciąganie, pytanie, Cofnij, kopia, + Tydzień, Usuń, Zmień w Claude, Prowadź; zrzuty jasny / ciemny / telefon), `tests/trener.test.js` (trasa `#prowadz` z jednostką).
- Do sprawdzenia: w Claude „pokaż kalendarz na ten tydzień”, „co mam w czwartek?”, „pokaż grudzień”, „pokaż plan bloku <klient testowy>”; przeciągnąć jednostkę, Cofnij; Shift + przeciągnięcie = kopia, Cofnij; na telefonie dotknięcie → dzień.

## Ustalenia

- Karta niczego nie zapisuje sama: każdy zapis to narzędzie przez gospodarza (`tools/call`), więc trafia do zakładki API jak zapis z czatu.
- W toku („w trakcie”) i zrobionych karta nie przesuwa; serwer i tak pilnuje reguł (`trMove_`).
- Bez godzin w widoku dnia: plan ich nie zapisuje.
