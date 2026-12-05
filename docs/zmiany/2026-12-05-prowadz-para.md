# Prowadź i para: mniej szumu (PR 4 przeglądu UX 3.12)

## Zrobione
- U8: notatka trenera przy ćwiczeniu zwinięta do jednej linii (`TNO`, `[data-tno]` otwiera, `[data-tnc]` zwija, `tnRedraw`); zapis zwija ją z powrotem, czekająca na 1. serię ma dopisek.
- U9: w „Prowadź” napisy dla trenera: karta `unoteCard` „Twoja notatka do tej jednostki”, tablet `tlCoach` „Twój komentarz”.
- U11: „⋯” pary (`#p-fab`) na górze, na kresce między osobami (było: środek ekranu, zasłaniał rozgrzewkę i serie lewej osoby).
- U26: przerwa w parze obok siebie w jednej niskiej linii, światła zostają widoczne.
- U23: „Zaplanuj następną” (`nuRow`): „+2,5 kg”, „bez zmian”, „dziś bez ocen”.
- U25: PROSTY, po „✓ Wszystko jak w planie” pytanie „Jak ciężko było?” (`allAsk`, `.allq`): Lekko / Średnio / Ciężko ustawia RPE 7 / 8 / 9 na wszystkich tych seriach (`row._save`), „Pomiń” zostawia je bez oceny; samozwijanie karty czeka na odpowiedź.

## Ustalenia
- 5.12 Damian zaakceptował szkic (/mnt/project-files/przeglad-ux-3-12/szkic-pr4/). Położenie „⋯” pary zmienia ustalenie z 30.11 (środek ekranu).
- W pytaniu nie ma „Nieudana”: „wszystko jak w planie” znaczy, że serie wyszły; nieudaną serię klient oznacza w wierszu.
- Poza PR: okno „zmień plan” w ramce pary (U21) i odświeżanie po serii trenera (U10).

## Do nauki
- Rusza tylko EKRAN: `web/app.js` (notatka, napisy, pytanie po „Wszystko jak w planie”), `web/app.css` (notatka zwinięta, przerwa w parze, `.allq`), `web/para.css` (miejsce „⋯”). Ramy (`tokens.css`) bez zmian, dane i zapis serii bez zmian: ocena idzie tą samą drogą co światło w wierszu (`_save` → `logSet`).
- Pytanie dopisane pod przyciskiem, a nie w okienku: klient widzi, których serii dotyczy, i może je pominąć jednym dotknięciem.
- Zasady wyglądu dopisane w `docs/wyglad.md` („Prowadź” i para: mniej szumu).
