# iPad klienta (PR 6 przeglądu po #195)

Przegląd spójności z 1.12 (`/mnt/project-files/przeglad-v195/raport.md`, punkty N1–N4) i uwagi Damiana z iPada. Szkic przed / po zaakceptowany 1.12 („Tak, jak w szkicu”).

## Zrobione

- **Zrobiony krok widać na liście kroków** (uwaga „słabo widać, że jest zrobione”): krok dostawał klasę `.ok`, którą ma też przycisk ✓ serii (44 px, obrys), więc był ucięty, a ✓ wychodził poza krawędź. Teraz klasa `.dn`: zielone kółko z ✓ zamiast numeru, spokojne zielonkawe tło, licznik serii „2/2”.
- **Tryb skupienia domyślnie od 768 px** (`FX`): iPad klienta startuje z listą kroków, jednym ćwiczeniem i historią; wybór „Cała lista” zapamiętany w `fx_<klucz>` jak dotąd. Telefon bez zmian (lista).
- **Na iPadzie bez paska „Ćwiczenie n z m”** (komentarz Damiana do szkicu): lista kroków pokazuje to samo. „☰ Cała lista” (`#tl-all`) to pierwszy kafelek paska w pionie i przycisk w nagłówku listy w poziomie; sekcje (Rozgrzewka / Główne / Korekcyjne) w poziomie jako nagłówki w liście (`.tl-s`). Telefon zostaje z paskiem.
- **Przypięta nazwa ćwiczenia** nie zasłania recepty: po przejściu w układ tabletu górny pasek ma inną wysokość, więc `tlDraw` przelicza `--stick` (`stickDraw`).
- **„Jak wykonać” w prawej kolumnie otwiera film** (zrzut Damiana, Pull-up): przy jednym filmie to teraz ten sam link co ▶ w karcie. Wcześniej przycisk wywoływał `a.click()` na ▶, a Safari na iPadzie nie otwierał z tego nowej karty.
- **Pasek „‹ · + Ćwiczenie · Następne” nad dolnym menu także w przerwie** (iPad w poziomie): przerwa zdejmowała zapas na dole strony razem z zapasem na menu, pasek kończył się pod menu i strona odbijała w dół.
- **Dwie kolumny kart od 1024 px**: Plan, Postęp (poza Pulpitem) i Trener (`column-count: 2`), Dyspozycja: pomiary z „Zapisz” po lewej, ból / napięcie i historia po prawej (`.rd-col`). Pasek zakładek Postępu zanika na brzegu, gdy da się go przewinąć.
- **Telefon: krótszy start Treningu**: przed pierwszą serią komentarze trenera to jedna linia „Trener skomentował n … · dotknij, żeby przeczytać” (`notesCard(short)`, `#cn-open`, `CNX`), pierwsza seria ok. 550 px wyżej.
- **Postęp → Tydzień**: pusty bieżący tydzień (np. w poniedziałek rano) pokazuje poprzedni z dopiskiem; ◀ ▶ działają od pokazanego tygodnia (`PWS`, `PWA`). Pulpit zawsze bieżący tydzień.
- Testy: „iPad klienta (1.12, PR 6 przeglądu)…”, dopiski w „Klient na tablecie…” (link „Jak wykonać”, pasek nad menu w przerwie, bez paska „n z m”, „Cała lista”, recepta nie zasłonięta), komentarze trenera przez `notesOpen`. Dokumenty: `docs/wyglad.md` (Szerokości), `CLAUDE.md`, `docs/zmiany/README.md` (sekcja „Do nauki”).

## Ustalenia

- Tryb skupienia jest domyślny na tablecie, bo tam lista kroków, historia i przerwa mieszczą się obok ćwiczenia; na telefonie domyślna zostaje lista.
- Kolumny kart przez `column-count` (kolejność czytania w dół kolumny, karty się nie łamią), bez nowych układów dla każdego ekranu.
- Od 1.12 każdy PR ma w swoim pliku zmian sekcję „Do nauki” (zasada w `docs/zmiany/README.md`).

## Do nauki

- Zmiana dotyczy **ekranów aplikacji**, nie ram: tokeny (`web/tokens.css`) i zasady (`docs/wyglad.md`) zostają, w `wyglad.md` dopisany tylko opis szerokości.
- `web/index.html` (CSS): reguły w `@media (min-width: 768px / 1024px)` dla `body.tl`, kolumny kart, `.dn` zamiast `.ok`. Przykład, czemu jedna klasa w dwóch rolach to błąd: `.ok` to przycisk ✓ serii, więc krok listy wyglądał jak ucięty przycisk.
- `web/app.js` (rysowanie): `tlDraw` (lista kroków, „Cała lista”, link „Jak wykonać”), `notesCard` / `bindNotes`, `weekCards`, `renderDysp`. Dane i logika zapisu (`lib.js`, `apps-script/`) bez zmian.
- `tests/ui.test.js`: Playwright na rozmiarach iPada (820 × 1180, 1180 × 820) mierzy położenie elementów, np. czy pasek kończy się nad menu.
