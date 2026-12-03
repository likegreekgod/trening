# Lekcja: gdzie co jest w `web/` i jak seria trafia do arkusza

Stan na 2.12.2026 (po PR #216). Dla Damiana: jedna strona, żeby wiedzieć, który plik otworzyć i co się dzieje po dotknięciu ✓.

## Mapa plików `web/`

| Plik | Co w nim jest | Warstwa |
|---|---|---|
| `index.html` | Szkielet strony aplikacji klienta: nagłówek, `#main`, dolne menu. Bez skryptów w środku (CSP). | Ekran |
| `tokens.css` | Kolory, czcionki, rozmiary liter `--fs-1…7`, zaokrąglenia, warstwy `--z-*`. Wspólny dla aplikacji, panelu i pary. Zmiana tu zmienia wygląd wszędzie. | **Ramy** |
| `app.css` | Style aplikacji klienta (od #211 osobny plik, wcześniej w `index.html`). Używa tylko zmiennych z `tokens.css`. | Ekran |
| `app.js` | Cały kod aplikacji (~5000 linii): rysowanie ekranów, karty ćwiczeń, serie, przerwa, `call()`, kolejka offline. | Ekran + zapis |
| `lib.js` | Czyste funkcje bez ekranu (`window.TL`): liczenie e1RM, świateł RPE, podpowiedzi ciężaru, tygodni. Mają testy w Node (`tests/lib.test.js`). | Dane / logika |
| `ikony.js` | Jeden zestaw ikon SVG (`ik('nazwa')`) dla aplikacji, panelu i pary (od #213). | Ramy |
| `sw.js` | Service worker: trzyma pliki z listy `SHELL` w pamięci telefonu, więc aplikacja startuje bez sieci. Nowy plik w `web/` trzeba tu dopisać. | Infrastruktura |
| `config.js` | Tylko adres serwera (`API_URL`, Apps Script `/exec`). | — |
| `trener.html` / `trener.css` / `trener.js` | Panel trenera (osobna strona, ten sam podział: szkielet, style, kod). | Ekran |

Zasada z `AGENTS.md`: najpierw ustal, czy zmiana rusza **ramy** (`tokens.css`, `docs/wyglad.md`), jeden **ekran** (`app.js`, `app.css`) czy **dane** (`lib.js`, `apps-script/`). Od tego zależy, czy potrzebny jest szkic i które testy patrzą.

## Droga serii: od ✓ do arkusza

1. **Dotknięcie ✓** (`app.js`, funkcja `save` w wierszu serii). Puste pole kg / powt. dostaje propozycję z planu, wiersz zmienia stan na „zrobione”, rusza przerwa.
2. **Paczka danych**: `payloadOf(row, ex, s0)` zbiera tydzień, jednostkę, numer ćwiczenia i serii, kg, powtórzenia, RPE ze świateł, film, zamianę. Zbiera też to, co było zapisane wcześniej, więc nowy zapis niczego nie kasuje.
3. **Najpierw ekran**: `putLocal` wpisuje serię do pamięci strony, licznik i podpowiedzi przeliczają się od razu. Klient nie czeka na sieć („optimistic UI”).
4. **Wysyłka**: `send('logSet', p)`.
   - Kolejka pusta → `call()` robi `fetch` POST (zwykły tekst, bez nagłówków, żeby Google przyjął zapytanie) z kluczem klienta.
   - W kolejce coś czeka → nowy zapis idzie na jej **koniec** (FIFO), żeby starsze 80 kg nie nadpisało nowszych 85 kg.
5. **Serwer** (`apps-script/Code.gs`): `doPost` sprawdza, czy `logSet` jest na liście `API_FNS`, a klucz należy do klienta. `logSet` składa id `klient|tydzień|jednostka|nr|seria` i woła `upsert_`: jest wiersz z tym id = nadpisz, nie ma = dopisz w zakładce **Log**. Każdy tekst przechodzi przez `plain_`, więc nie stanie się formułą.
6. **Odpowiedź** `{ok: true}` → napis „zapisano ✓”, a seria trafia do `qs_<klucz>` („wysłane od ostatniego pobrania planu”, #216).

## Gdy nie ma sieci

- `call()` się nie udaje → `qPush` wpisuje zapis do kolejki `q_<klucz>` w `localStorage` (przetrwa zamknięcie aplikacji). Ptaszek jest żółty (`pend`), napis „offline – w kolejce (n)”.
- Po powrocie sieci, przy starcie albo odświeżeniu `flush()` wysyła kolejkę. Naraz działa **jedna** wysyłka (`QRUN`, #215). Każda pozycja ma `id` i schodzi z kolejki dopiero po udanym zapisie, po ponownym odczycie kolejki. Seria odhaczona w trakcie wysyłki nie zginie.
- Brak sieci w środku kolejki zatrzymuje wysyłkę, a reszta czeka za tą pozycją. Pozycja odrzucona przez serwer zostaje w kolejce i po dobie trafia do zakładki Błędy.
- **Odświeżenie strony bez sieci** (#216): `load()` rysuje ostatnią kopię planu `d_<klucz>`, a `useData` nakłada na nią najpierw `qs_` (wysłane), potem `q_` (czekające). Bez `qs_` serie zapisane z siecią znikały, bo kopia `d_` była starsza od nich.
- Udane pobranie planu (`getData`) czyści `qs_` z wpisów starszych niż chwila wysłania zapytania, bo serwer już je ma.

## Trzy lekcje z tej drogi

- **Pamięć strony znika przy odświeżeniu.** Co ma przetrwać bez sieci, musi leżeć w `localStorage`.
- **„Przeczytaj, poczekaj, zapisz” gubi dane.** Kto po `await` zapisuje całą starą listę, kasuje to, co ktoś dopisał w międzyczasie. Po czekaniu czytaj jeszcze raz i usuwaj tylko swoją pozycję po `id`.
- **Id serii nigdy się nie zmienia.** Dzięki temu ten sam zapis wysłany dwa razy daje jeden wiersz, a nie dwa (upsert).
