# Panel trenera na wspólnych częściach (PR 5 przeglądu po #195)

Przegląd spójności z 1.12 (`/mnt/project-files/przeglad-v195/raport.md`, punkty P1, P3, P4, P5, D3, D4, D5, N5, T2). Układ panelu v2 bez zmian: zmieniają się tylko części, z których jest złożony.

## Zrobione

- **Przyciski panelu w czterech rodzajach z aplikacji** (`web/trener.html`): zwykły `.b`, `.sb`, `.cp` (obrys `--ink-2`, krój zwykły), główny `.b.p`, `.sb.acc`, `.kgo` (`--cta`, krój nagłówkowy, wersaliki; w panelu 44 px), cichy `.b.q`, niszczący `.b.x`, `.cp.danger`. Wyłączony główny wygląda jak wyłączony zwykły.
- **Jeden główny na ekranie**: w „Dziś trenują” akcent tylko przy pierwszym treningu do poprowadzenia (`dzisRow`), w Planie karty klienta zwykłe ▶ Prowadź (główny jest w nagłówku).
- **`.lnk` rozdzielone** (P3, źródło błędu B2): pozycja lewego menu `aside .mi` (Wyloguj), link w zdaniu `.txl`.
- **Style z kodu do klas** (P4): 60 z 81 `style="…"` w `web/trener.js` zamienione na klasy pomocnicze (`.w1`, `.w2`, `.t2`, `.m0`, `.mt0`…`.mt14`, `.mb6`, `.nob`, `.bare`, `.plain`, `.ci`, `a.b`, `a.chip`); zostały tylko wartości liczone (szerokość paska, kolor klienta, pozycja znacznika) i pojedyncze marginesy.
- **Cele 44 px na ekranie dotykowym** (D3): `@media (pointer: coarse)` na końcu arkusza panelu: `.cp`, nagłówki zwijane (`summary`), ✎ nazwy sesji, „przelicz”, przełącznik (pole 66 × 44 px przy wyglądzie 52 × 30). Z myszą bez zmian.
- **Kontrast i litery** (D4, D5): wszystkie rozmiary poniżej 12 px w panelu → `--fs-1`; zrobiona jednostka w kalendarzu jaśniejszym tłem zamiast przezroczystości; „● w trakcie” i czerwone pigułki ciemniejsze (mieszanka z `--ink`). `A11Y_KNOWN_PANEL` pusta, test „panel: czytelność” sprawdza telefon i iPad jako ekran dotykowy.
- **Wspólne progi** (N5): aplikacja, panel i para tylko 768 px i 1024 px (plus 399 px dla małych telefonów); test „progi szerokości”. Zmiany: panel 760 / 761 / 1100 → 767 / 768 / 1023, aplikacja i para 1000 → 1024, stoper z zegarem obok od 1024 px w poziomie (było 900), para krótkie zakładki do 767 px (było 600).
- **Kolory maila i kart w Claude z tokenów** (P5): `MAIL_C` (Mail.gs) i `--ac` / `--ok` / `--warn` / `--bad` / `KC` w `mcp/src/ui.js` = wartości z `web/tokens.css`; przycisk w mailu = główny (`--cta`), notatka trenera z paskiem `--ink-2`, plakietki A / B / K jak w aplikacji (`mailBadge_`). Test „kolory maila i kart w Claude = tokeny aplikacji”.
- **Tabela Klienci od 1024 px** bez ukrytego przewijania w bok: nagłówki kolumn łamią się, „Kopiuj link” i „Ustawienia ›” mogą stanąć jeden pod drugim (wcześniej przy 1101 px tabela była o 46 px szersza od karty).
- **Przycisk główny w nagłówku na telefonie**: gdy w nagłówku jest sam główny przycisk („+ Nowy klient”), stoi obok tytułu, a napis nad tytułem się łamie (`.top:has(…)`); szerszy krój głównego spychał go pod tytuł.
- **Pisownia trybów** (T2): w panelu „Prosty / PRO”.
- Dokumenty: `docs/wyglad.md` (panel w „Przyciski”, tabela „Szerokości”, „Czytelność”), `CLAUDE.md`.

## Ustalenia

- Panel zostaje gęstszy niż aplikacja (główny 44 px, `.cp` z myszą 40 px i 13 px), ale z tych samych tokenów i rodzajów.
- „Jeden główny na ekranie” w panelu: w karcie klienta ▶ Prowadź trening w nagłówku; „Zapisz” formularza jest główny dopiero po zmianie (wcześniej wyszarzony), więc dwa akcenty naraz są tylko w trakcie edycji.
- Karta w Claude bierze tło, tekst i ramki od gospodarza (żeby pasowała do rozmowy); z tokenów są tylko kolory marki i stanów.
