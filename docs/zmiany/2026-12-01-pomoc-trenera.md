# Pomoc trenera i „Pierwsze kroki”

PR 7 przeglądu spójności po #195 (pozycje I4 i I5 raportu). Szkic przed / po zaakceptowany przez Damiana 1.12 („Tak, jak w szkicu”).

## Zrobione

- **Panel → „Pomoc”** (`#pomoc`, w menu po lewej nad Ustawieniami, na telefonie w „Więcej”): 16 tematów w 5 grupach (Codziennie, Filmy, Na sali, Klienci i rozliczenia, Claude). Każdy rozwija się w miejscu, na górze wyszukiwarka (wszystkie słowa naraz), klawisze wyglądają jak klawisze. Adres `#pomoc/<temat>` otwiera i przewija od razu ten temat.
- **Znak ? przy ukrytych gestach**: Kalendarz (przeciąganie, pytanie o inny tydzień), okno jednostki (strzałki, Esc, edycja), Plan → Siatka (przeciąganie, Shift = kopia), odtwarzacz filmu obok „✎ Rysuj” (klawisze, rysik). Dotknięcie otwiera właściwy temat.
- **Link klienta z instrukcją**: w ustawieniach klienta → „Link i telefony” i po dodaniu klienta „Kopiuj z instrukcją” (imię, link, jedno zdanie i adres strony „Pierwsze kroki”) i „Pierwsze kroki ›” (podgląd strony). „↗ Wyślij…” wysyła tę samą wiadomość.
- **Strona „Pierwsze kroki”** (`web/pierwsze-kroki.html`): 6 kroków dla nowego klienta (otwórz link w przeglądarce, dodaj na ekran główny na iPhonie i Androidzie, zapisz serię, oceń światłem, nagraj film, zakończ trening) i odesłanie do ? w aplikacji. Bez skryptów, bez logowania, bez danych klienta; zrzuty z danych przykładowych w ostrości 2× rysuje `tools/pk-zrzuty.js`.
- Testy: pomoc (plik, szukanie, adres tematu, znak ? z celem 44 px, „Więcej” na telefonie), kopiowanie z instrukcją i „Wyślij”, strona „Pierwsze kroki” (bez skryptów i klucza, zrzuty 2×, czytelność w obu motywach na telefonie i komputerze), `pkUrl` / `pkMsg` w `tests/lib.test.js`; test czytelności panelu sprawdza też Pomoc i kartę linku.
- Naprawa testu (2.12): „Zmiany w jednostce” miały w danych przykładowych stałe daty 1–4.12, więc od 2.12 aplikacja otwierała tydzień 2 i trzy testy padały (także na `main` po #208). Daty liczą się teraz od dzisiejszego dnia (`EDDAY` w `tests/ui.test.js`).

## Ustalenia

- Treść pomocy trenera tylko w `web/pomoc-trener.json`, ten sam format co `web/pomoc.json` klienta. `id` tematu = adres i cel znaku ?, test pilnuje, że każdy znak ? prowadzi do istniejącego tematu.
- Strona „Pierwsze kroki” jest wspólna dla wszystkich klientów i nie ma klucza w adresie, więc można ją wysłać dalej bez ryzyka. Imię w wiadomości to tylko pierwszy wyraz z ustawień klienta.
- Panel nie działa bez sieci, więc `pomoc-trener.json` nie jest w `SHELL` `sw.js`. „Pierwsze kroki” też nie: klient czyta ją zwykle przed instalacją aplikacji.
- Znak ? tylko tam, gdzie gestu nie widać. Przyciski z napisem go nie dostają, żeby nie zaśmiecać ekranów.

## Do nauki

- Zmiana dotyczy **ekranów i treści**, nie ram: tokeny bez zmian. W `docs/wyglad.md` nowa sekcja „Pomoc trenera” opisuje, kiedy dawać znak ?.
- `web/pomoc-trener.json` to **dane** (tekst pomocy): poprawka tematu nie wymaga zmian w kodzie. `web/trener.js` tylko je rysuje (`renderPomoc`) i stawia znaki ? (`hq`). `web/trener.html` ma style i pozycję w menu.
- `web/lib.js` (`pkUrl`, `pkMsg`): czyste funkcje bez ekranu, więc testuje je Node w `tests/lib.test.js` bez przeglądarki.
- `web/pierwsze-kroki.html` to osobna, prosta strona (HTML + CSS, bez JS). Blokada `script-src 'none'` gwarantuje, że nic w niej nie ruszy. `tools/pk-zrzuty.js` robi zrzuty tą samą atrapą API co testy, więc na obrazkach nie ma prawdziwych danych.
