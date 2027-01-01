# Wygląd: zasady i części

Jedyne źródło zasad wyglądu aplikacji klienta (`web/index.html`), panelu trenera (`web/trener.html`) i widoku pary (`web/para.html`).
Żywe przykłady: `web/styl.html` (otwórz w przeglądarce, jasny i ciemny motyw telefonu). Tokeny: `web/tokens.css`.
Ustalone 1.12.2026 (przegląd po #195, PR 3, wariant A). Panel przechodzi na te same przyciski w PR 5.

## Zasada ogólna

Nowy ekran składa się z części opisanych niżej. Nowa część (inny przycisk, rozmiar, kolor, zaokrąglenie) wymaga uzasadnienia w opisie PR-a i dopisania tutaj oraz do `web/styl.html`.

## Tokeny (`web/tokens.css`)

- Jeden plik dla trzech stron, ładowany przed stylami strony (`tokens.css`, potem `app.css` / `trener.css` / `para.css`; od 2.12 bez `<style>` w HTML), w `SHELL` w `sw.js` razem z `app.css` i `para.css`. Strona tokenów nie nadpisuje.
- Warstwy (`z-index`) tylko ze skali `--z-*` (patrz „Warstwy”).
- Kolory tylko przez zmienne. Jasny motyw w `:root`, ciemny w `@media (prefers-color-scheme: dark)`.
- Tokeny marki `--intro-*` czyta też `tools/make-icons.js` (ikony).
- Czcionki (`@font-face`, OFL, `web/fonts/`) też są w tym pliku.

## Przyciski: cztery rodzaje

| Rodzaj | Wygląd | Klasy | Kiedy |
| --- | --- | --- | --- |
| Główny | wypełniony `--cta` (akcent: rdza w jasnym, bursztyn w ciemnym), krój nagłówkowy 22 px, wersaliki, 52 px | `.btn.p`, `.btn.go`, `.fx-nav .n` | Najważniejsza akcja ekranu. **Jeden na ekranie**: w Planie tylko przy dzisiejszym treningu. |
| Zwykły | obrys `--ink-2`, krój zwykły 15 px, zdaniowo, 44 px | `.btn`, `.pl`, `.tplan`, `.cn-fb`, `.cn-tb` | Pozostałe akcje. |
| Cichy | tło `--surface-2`, bez ramki, 15 px | `.ghost`, `.tr-more`, `.pk-more`, `.ow-new` | Dokładanie (+ seria, + rozgrzewka, + własny trening), „pokaż więcej”, wejście do pomocy i „Rozumiem”. |
| Niszczący | obrys i tekst `--bad` | `.btn.bad` (cała szerokość), `.btn.x` (w rzędzie) | Usuwanie, czyszczenie; zawsze drugie dotknięcie. |

- Wersaliki tylko w przycisku głównym i w tytułach. Przełączniki (`.seg`, `.btn.tg`, `.sc`) zdaniowo, 13 px.
- Wysokość: `--h` 44 px (cel dotyku), `--h-main` 52 px (główny i pasek „‹ / Następne” trybu skupienia).
- Ikona w górnym pasku (`.hhelp`, ? pomocy): cel 44 px, kółko 26 px z obrysem `--bar-muted`, kropka `--accent` = coś nowego (znacznik „teraz”). Nowa ikona w pasku tylko tak.
- **Panel trenera** ma te same cztery rodzaje pod swoimi klasami: główny `.b.p`, `.sb.acc` (Prowadź), `.kgo` (Prowadź trening w nagłówku karty klienta), 44 px zamiast 52; zwykły `.b`, `.sb`, `.cp` (z myszą 40 px, 13 px); cichy `.b.q`; niszczący `.b.x`, `.cp.danger`. Link w zdaniu: `.txl`; pozycja lewego menu: `aside .mi`. Jeden główny na ekranie: w „Dziś trenują” tylko przy pierwszym treningu do poprowadzenia, w karcie klienta Prowadź trening w nagłówku (przy jednostkach w Planie zwykłe Prowadź), w formularzu „Zapisz” (do pierwszej zmiany wyszarzony). Bez `style="…"` w szablonach panelu: klasy pomocnicze `.w1` / `.w2` (szerokość karty 640 / 820 px), `.t2` (13 px), `.m0`, `.mt0`…`.mt14`, `.mb6`, `.nob`, `.bare`, `.plain`, `.ci`; `style` tylko dla wartości liczonych (szerokość paska, kolor klienta).
- Pełny ekran zegara (EMOM, stoper, oceny) ma własne duże przyciski na ciemnym tle `--panel`: to wyjątek, nie wzór.

## Kolor akcentu

Akcent (`--accent`, w przyciskach `--cta`) tylko na:
1. akcji głównej ekranu,
2. znaczniku „teraz”: dziś w pasku tygodnia, dzisiejszy trening w Planie, wybrana zakładka, wybrana pozycja (`.on`), nowy komentarz.

Notatki i karty informacyjne („Od trenera”, „Trener skomentował”, „Następny”, notatka bloku) mają pasek w kolorze `--ink-2`, nie akcent. Pasek postępu dnia jest `--ok`.

## Litery

| Token | px | Rola |
| --- | --- | --- |
| `--fs-7` | 40 | duża liczba (wynik, kg) |
| `--fs-6` | 28 | tytuł ekranu |
| `--fs-5` | 22 | tytuł karty, przycisk główny |
| `--fs-4` | 17 | tekst ważny (notatka trenera) |
| `--fs-3` | 15 | tekst zwykły, przyciski |
| `--fs-2` | 13 | wskazówka, tekst podrzędny |
| `--fs-1` | 12 | etykieta (wersaliki z odstępem) |

- Krój nagłówkowy (`--f-display`): tytuły, duże liczby, przycisk główny. Zwykły (`--f-body`): tekst i przyciski. Mono (`--f-mono`): liczby w tabelach i etykiety techniczne, nie wskazówki.
- Wskazówka („Dotknij dnia…”): klasa `.tip` (albo `.wk-hint`, `.cn-s`), krój zwykły 13 px, `--muted`.
- Nic poniżej 12 px (wyjątek: kłódka 🔒 przy serii trenera). Zegary (stoper, EMOM, przerwa) są większe i nie należą do skali.
- Nowe style tylko z tokenów `--fs-*`. Starsze rozmiary spoza skali (147 miejsc 1.12) przenosimy przy zmianach ekranów; test „skala liter” pilnuje, żeby ich nie przybywało (`FONT_POZA_SKALA`, liczba tylko maleje).

## Zaokrąglenia i odstępy

`--r-s` 6 px (drobne: plakietki), `--r` 10 px (kontrolki), `--rc` 18 px (karty), `--r-pill` (pigułki). Odstęp między kartami `--gap` 14 px.

Róg w ramce (5.12): gdy przycisk albo pole leży blisko rogu ramki (odstęp do 8 px), jego róg = róg ramki − odstęp, żeby oba łuki szły równo. Obłe przyciski kajetu (róg 22 px) w ramce: ramka dostaje róg pół przycisku + odstęp (`calc(var(--h) / 2 + 6px)`, pasek kg `.step` i pasek rozgrzewki `.wu` w `web/zeszyt.css`). Przy większym odstępie rogi oko widzi osobno, więc zasada nie obowiązuje. Ramka, która przycina środek (`overflow: hidden`, np. przełączniki `.seg`), też się nie liczy. Pilnuje tego `tests/a11y.js` (opis „róg … w ramce …”).

### Odstępy (5.12)

Jedna skala odstępów w kajecie: `--s1` 4 · `--s2` 8 · `--s3` 12 · `--s4` 16 · `--s5` 24 px (`web/tokens.css`, reguły w `web/zeszyt.css` „ODSTĘPY”). Innych wartości odstępów w kajecie nie wpisuj.
1. Treść 16 px od brzegu ekranu (wcięcie strony), karty bez dodatkowego wcięcia z boku.
2. Strona zeszytu (ćwiczenie, sekcja): 16 nad treścią · linia · 16 pod nią.
3. Karteczka (uwaga trenera, komentarz): 24 nad i pod, 16 w środku.
4. Pasek kroków, pasek tygodnia, przyciski pod listą: 24 od reszty; „Ćwiczenie n z m” 16 pod nagłówkiem.
5. W środku strony: 12 między blokami (recepta → „Ostatnio”, seria → „+ seria”), 8 między wierszami i przyciskami, 4 w wierszu serii.
6. Nagłówek: 8 między rzędami (eyebrow, tytuł z RPE / RIR, liczby).

### Przełożenie kartki (5.12)

Zmiana zakładki w dolnym menu = przełożenie kartki „podniesienie” (wariant D wybrany przez Damiana): stara strona unosi się, przechyla o kilka stopni i odjeżdża w lewo z cieniem, nowa wychodzi spod niej (lekko powiększa się i rozjaśnia); wstecz w menu (zakładka bardziej w lewo) to samo w odwrotnym kierunku. Fiszki: dół zawsze przy krawędzi ekranu, wybrana rośnie w górę, poprzednia zsuwa się w dół; napisy zostają na tej samej wysokości. Okładka (górny pasek) i tło menu stoją. View Transitions API (`document.startViewTransition`, `html[data-flip]`), bez niej i przy `prefers-reduced-motion` zmiana bez ruchu. Czas `--t-3` (300 ms, do 8.12 było 500 ms), fiszki `--t-4`.

## Ruch (8.12)

Cztery czasy w `web/tokens.css`, żywy przykład w `web/styl.html`. Im większy ruch, tym dłużej, nigdy ponad 500 ms; wyjście o stopień krótsze od wejścia.

| Token | Czas | Do czego |
|---|---|---|
| `--t-1` | 100 ms | przełącznik, tło przycisku |
| `--t-2` | 200 ms | zwijanie karty, nagłówek, paski postępu, wyjścia, powrót karty po za krótkim przesunięciu |
| `--t-3` | 300 ms | wejście dużego elementu: przełożenie kartki |
| `--t-4` | 400 ms | duży ruch: karta w trybie skupienia, fiszki menu |

Krzywe: `--e-out` wejście (szybki start, łagodne hamowanie), `--e-in` wyjście (np. chowanie nagłówka), `--e-io` ruch z miejsca na miejsce. W `app.js` czasy z tych zmiennych czyta `ms('--t-2', 200)` i `tok('--e-out')`; liczby w kodzie nie wpisuj. Własny czas mają tylko sygnały (mignięcie na koniec przerwy, pulsowanie, drgnięcie okna, „pyknięcie” ✓, ponaglenie pola) i animacja otwarcia (`L.INTRO`). Okno `#sheet` pojawia się bez animacji, bo na treningu liczy się szybkość. Przy `prefers-reduced-motion` bez ruchu, jak dotąd. Pilnuje test „czasy ruchu”. Źródło: [NN/g, Animation duration](https://www.nngroup.com/articles/animation-duration/), [Material, Duration & easing](https://m1.material.io/motion/duration-easing.html).

## Słowa

- Klient widzi „trening”, trener (panel, „Prowadź”, arkusz) „jednostka”: `unitWord(klient, trener)` w `app.js`.
- Tryby: w aplikacji i dokumentach PROSTY / PRO.
- PROSTY bez żargonu (PR 4, 1.12): „Podniesione” zamiast „Tonaż” (`TONW()`), zakładka „Ile pracy” zamiast „Objętość”, „Skok w górę” zamiast „CMJ” (`CMJW()`); „Blok” zostaje. Każde trudne pojęcie ma wpis w słowniczku (`web/pomoc.json`, `slowa`).

Stałe nazwy akcji (nowy przycisk bierze nazwę stąd; inna nazwa tej samej akcji = błąd):

| Akcja | Napis | Gdzie |
| --- | --- | --- |
| Rozpoczęcie treningu | Zacznij | karta „dziś” |
| Przejście do pierwszego niezrobionego | Dalej | karta „dziś”, w trakcie |
| Przejście do podsumowania | Zakończ | karta „dziś”, gdy wszystko zrobione |
| Zapis treningu | Zakończ i zapisz trening | podsumowanie jednostki (u trenera: jednostka) |
| Zapis zmian w zapisanym | Zapisz zmiany | podsumowanie, okna |
| Zamknięcie okna z wynikiem | Gotowe | „Trening zrobiony” |
| Zamknięcie okna bez zmian | Zamknij | każde okno |
| Odhaczenie podpowiedzi, nowości | Rozumiem | dymki, „Co nowego” |
| Otwarcie szczegółów nowości | Zobacz | „Co nowego” |
| Dołożenie | + seria (n), + rozgrzewka, + drop set, + własny trening | pod seriami, Plan, „Dziś” |
| Wstawienie propozycji | Wstaw (n) | rozgrzewka |
| Ocena serii | oceń; Bez oceny (zostaje ✓) | wiersz serii |
| Pominięcie i cofnięcie | Pomiń / Pomiń… (z powodem); Przywróć | „⋯” ćwiczenia |
| Zamiana ćwiczenia | Zamień | „⋯” ćwiczenia |
| Brak czasu | Skróć trening | „⋯” górnego paska |
| Czyszczenie | Wyczyść trening; Usuń → usuń? | niszczące, drugie dotknięcie |
| Odpowiedź klienta | Odpowiedz (ikona odpowiedzi) | komentarze trenera |
| Przejście do akcji z pustego stanu | Przejdź do treningu, Przejdź do dyspozycji, Sprawdź ponownie | `emptyCard` |
| Widok | Tryb skupienia / Cała lista | „⋯” górnego paska |

## Wiersz serii: strony L / P

- Plan „/str” (lib `perSide`: „8/str”, „30 s/str”, „8 na stronę”) daje w kolumnie powtórzeń dwa pola `.sdx` z literą **L** i **P** (`.sdp`, nagłówek „L · P”); kg zostaje jedno. Pole `.reps` jest ukryte (`.sdh`) i trzyma słabszą stronę. Seria na czas: przycisk stopera z dopiskiem „L → P”, na końcu dwie poprawki ±1 (Lewa, Prawa). Boje i rozgrzewka bez stron. `docs/zmiany/2026-12-01-strony-lp.md`.

## Wiersz serii: kompleks (28.12)

- Plan „1+1” albo „(1+1+1)x3” (lib `cxParse`) daje w kolumnie powtórzeń przycisk `.cx` z układem „(5+5)”, „(1+1+1)×3” zamiast sumy; ponad 6 znaków = mniejsza cyfra `.cx.l`, propozycja szara `.cx.ph`. Pole `.reps` jest ukryte (`.sdh`) i trzyma sumę, jego `data-cx` układ.
- Dotknięcie otwiera pod wierszem okienko `.cxe`: wiersz `.cxr` z − / + (44 px) na każde ćwiczenie, „Rundy w serii” `.cxr.n`, na dole `.cxs` „(5+5) = 10 powtórzeń” i „Gotowe”. Jedno okienko naraz, zamyka je też ✓ i ocena. W superserii na pełnym ekranie te same kroki są w ramce bieżącego ćwiczenia.
- Wszędzie, gdzie widać powtórzenia kompleksu (recepta, „Ostatnio”, Historia, rekordy, panel, Claude, mail), jest ten sam zapis: lib `repsTxt` (plan) i `setReps` (Log). `docs/zmiany/2026-12-28-kompleks-w-nawiasie.md`.
- Powtórzenia na stronę w „Ostatnio” i Historii: „10 na stronę”, a „L10/P8” tylko, gdy strony się różnią. Puste kg to „kg nie wpisane”, nie BW. `docs/zmiany/2026-12-28-historia-na-strone.md`.

## Pasek dni

- Plan i Trening mają nad listą pasek dni (`weekBar` / `bindWeekBar`): taśma `.wk-s` przewijana palcem w bok z dociąganiem do dnia (`scroll-snap-type: x mandatory`, `scroll-snap-align: center`), pełne tygodnie z lib `stripWeeks` (jednostki z planu, nie dalej niż pół roku wstecz, dziś ± 2 tyg.). Przed poniedziałkiem kreska przerywana (`.wk-d.mon`), brzegi przygaszone maską.
- Dziś (`.wk-d.now`): szerszy i wyższy kafel, ramka akcentu, podpis „Dziś”, cyfra `--fs-6`; to jedyny znacznik „teraz” w pasku. Dzień z treningiem: tło `--surface-2` (`.has`), oznaczenia S1 / T1 w kolorach stanu jak dotąd (zrobiony `--ok`, zaległy `--bad`, dziś akcent, pominięty przekreślony).
- Na starcie na środku stoi dziś (albo dzień bieżącej jednostki, gdy oglądany tydzień nie jest bieżący). Po zatrzymaniu przewijania (`scrollend`, zapas 140 ms) tydzień dnia na środku staje się oglądanym tygodniem (`WK`, dzień `WKF`): tytuł „Blok · tydz.”, okno tygodnia i lista Planu. W trakcie przewijania lista stoi. Strzałki przewijają o tydzień, „Dziś” wraca. Dotknięcie dnia = trening, przytrzymanie = zmiana dnia (przewijanie przerywa przytrzymanie).
- Kafle ≥ 44 px (telefon 46 / dziś 60, od 768 px 58 / 76). `docs/zmiany/2026-12-01-pasek-dni.md`.

## Szkielet przy filmie (panel, prototyp 3.12)

Sekcja „Szkielet: kąt kolana i tułowia” pod odtwarzaczem, jak „Tor sztangi i prędkość” (`details.wgtor`). Na obrazie: linie w kolorze talerza (`#e0a34a`, jak rysunki `RYS.COLORS[0]`), stawy jasne, punkt poprawiony rysikiem niebieski, niepewny czerwony i przerywany; liczby w lewym górnym rogu obrazu na ciemnym pasku (przy stawach nachodzą na siebie). Wykresy: jedna seria na wykres (kolano, tułów), linia `--accent`, dół powtórzenia kropką, kreska „teraz” `--ink`, napisy osi 12 px (szerokość `viewBox` = szerokość sekcji). Przyciski zwykłe (`.b`), bo główny na tym ekranie to „Zapisz” komentarza. Słowa: „Najniżej”, „Przesuń punkt”, „Wstaw do komentarza”, „bliżej kamery”, bez „landmark”, „pose”. Żywego przykładu w `styl.html` jeszcze nie ma (prototyp).

## Pomoc klienta

- Ekran „Pomoc” (`openHelp`): przycisk ? w górnym pasku (`#help-b`, każda zakładka, bez „Prowadź” i ramki pary), „Pomoc i słowniczek” na dole zakładki Trener (`#help-open`), „Jak to działa?” pod podsumowaniem jednostki w PROSTYM (`helpCard`), przyciski `[data-help="<id tematu>"]` w pustych stanach.
- Treść tylko w `web/pomoc.json` (w `SHELL`, działa bez sieci): `grupy[].tematy[]` z `t` (oba tryby), `prosty`, `pro`; `**pogrubienie**`; `wel` = przycisk do ekranu powitalnego. `slowa[]` (słowniczek, `pro: 1` = tylko PRO). `nowe[]` = „Co nowego”, najnowsze na górze, `id` się nie zmienia.
- „Co nowego”: kropka na ? i jedna karta `.nw` na ekranie „Dziś” (`#nw-slot`, „Zobacz” / „Rozumiem”, po kolei), w Pomocy wszystkie nieprzeczytane naraz (`#hp-nw`, od 1.12), przeczytane w `nw_<klucz>`; nowy klient (bez `tip_` i `wel_`) ma dawne nowości od razu przeczytane.
- Dymki (`TIPS`): każda funkcja, której klient może nie zauważyć, dostaje dymek (raz; `tab` = zakładka). Licznik „n z m” liczy tylko dymki dostępne na ekranie.
- Pusty stan mówi, co tu będzie, i ma przycisk do najbliższej akcji albo tematu pomocy.

## Pomoc trenera

- Panel → „Pomoc” (`#pomoc[/temat]`, `renderPomoc`): w menu po lewej nad Ustawieniami (`#hlp`), na telefonie w „Więcej”. Tematy w grupach, każdy rozwija się w miejscu (`details.hqt`), wyszukiwarka `#hq-q`, od 1024 px dwie kolumny kart.
- Treść tylko w `web/pomoc-trener.json` (jak `pomoc.json` u klienta): `grupy[].tematy[]` z `id`, `h`, `k` (słowa do szukania), `t`; `**pogrubienie**`, `` `klawisz` `` = `<kbd>`. `id` to adres `#pomoc/<id>` i cel znaku ?, nie zmieniaj go.
- Znak ? (`hq(id, co)`, `.hq`): tylko przy karcie, w której coś działa bez widocznego przycisku (przeciąganie, Shift, klawisze, gesty rysika). Widoczne kółko 24 px, cel dotyku 44 px, `aria-label` „Pomoc: …”. Nowy ukryty gest = temat w pliku + znak ? przy jego karcie.
- „Pierwsze kroki” (`web/pierwsze-kroki.html`): zwykła strona dla nowego klienta, bez skryptów i bez klucza, na tokenach; zrzuty w `web/pk/` rysuje `tools/pk-zrzuty.js` (dane przykładowe, 2×). Zmiana wyglądu karty ćwiczenia, świateł, podsumowania albo ekranu powitalnego = uruchom narzędzie ponownie.

## Porównanie filmów (panel)

- W odtwarzaczu Filmów przycisk zwykły „Porównaj” (ikona `side`), tylko gdy klient ma inny film tego ćwiczenia z 14 dni. Wybór drugiego filmu w karcie `.cmpk` w prawej kolumnie okna: lista `.cmpi` (zaznaczony = obwódka akcentu), jeden przycisk główny „Porównaj obok siebie”.
- Widok porównania zajmuje całą szerokość okna: dwa filmy obok siebie, na iPadzie w pionie jeden nad drugim, ale dwa filmy pionowe zawsze obok siebie (`.cmps.tall`). Lewy film = `--k3`, prawy = `--k1` (te same tokeny co kolory klientów w kalendarzu): kropka w plakietce `.ctag`, kolor małego paska i kropka w tabeli. Wspólny pasek w kolorze akcentu, jak w zwykłym odtwarzaczu; kreska `.cst0` na małym pasku = start filmu po „Wyrównaj start”.
- Pod filmami tabela `.cmpt` (seria, ciężar, wysiłek słowem ze światłem, prędkość, gdy jest, Twoja uwaga). Bez rysowania i pełnego ekranu w porównaniu.

## Fazy boju (25.12)

- Pod „Tor sztangi i prędkość” (panel) i pod wynikiem analizy w oknie kamery (aplikacja, PRO), tylko boje R / P: sekcja `.lift` z `TL.liftHTML`, wspólna dla obu.
- Podrzut = dwa ruchy (Zarzut, Bicie góry): nad nimi pasek `.lfs` ruchów i pauzy w czasie z podpisem `.lfsl`. Każdy ruch: kółko z numerem i nazwa (krój wyświetlacza), tor `svg.lfp` w kolorach faz (punkty z numerem fazy, linie „najwyżej” / „łapanie”, kreski X1 / X2 w `--bad`), trzy karteczki `.lfpost` (`--note`, lekko przekrzywione: czas fiksacji, wyniesienie, zejście), oś czasu faz `.lft`, „od pionu” i tabela faz `.lfl`.
- Kolory faz tylko z tokenów: ugięcie `--k5`, ciągnięcie / wybicie `--k1`, wyprost / unoszenie `--accent`, wejście pod sztangę / w nożyce `--k4`, łapanie / ustalenie `--k6`, wstawanie / powrót `--k2`. Ten sam kolor = ta sama rola fazy w każdym boju.
- Nazwy: zarzut = clean, bicie góry = jerk, podrzut = całość. Bez oceny w punktach.
- Nazwy faz (26.12, za programem AWF Poznań, wybrał Damian): rwanie / zarzut = Ciąg, Poderwanie i przejście pod sztangę, Przyjęcie sztangi, Wstanie; bicie góry = Zamach, Wybicie, Unoszenie, Pozycja w nożycach, Pozycja końcowa, Powrót z nożyc.
- Kolano ze szkieletu (panel, gdy szkielet filmu jest policzony): „Ciąg” dzieli się na Pierwszy ciąg `--k1`, Minięcie kolan `--k5`, Drugi ciąg `--k0`; pod osią czasu wykres `.kn` „Kąt kolana ze szkieletu” w tej samej skali czasu (linia `--ink`, kreski podziału `--k5` przerywane, 180° kropkami `--line`), podpisy w HTML pod wykresem (SVG jest rozciągnięte). Bez szkieletu albo bez ponownego ugięcia kolan = sam „Ciąg”.

## Raport z filmu (panel)

- Pod „Tor sztangi i prędkość” w odtwarzaczu Filmów, po „Analizuj”: rozwijana sekcja `.rap` „Raport z filmu · n powtórzeń”. Najpierw zdanie, skąd liczby, potem 4 kafle `.kp` w dwóch kolumnach (MCV najlepsze, spadek prędkości, zejście, tor od pionu), potem lista kontroli `.rck`.
- Kontrola = nazwa (pogrubiona), z prawej status `.rs[data-st]` słowem z kropką w kolorze `--ok` / `--warn` / `--bad` / `--muted` (dla czytnika ekranu przed słowem ukryte „w porządku: / zwróć uwagę: / popraw: / informacja:”), pod spodem wartości powtórzeń w kafelkach `P1…Pn` (font mono, tło `--surface-2`, wyróżnione `.hl` = `--bad`), na końcu „skąd to wiem” małym szarym.
- Bez oceny w punktach i bez koloru tła całej kontroli: kolor tylko w kropce, słowie i wyróżnionej wartości.
- Przycisk „Szkic AI: 3 rzeczy na następny trening” jak inne szkice AI (`.b.ai` z iskrą `SPARK`); po szkicu karta `.rai` (tło `--surface-2`) z „Wstaw do komentarza” (główny), „Krócej” (zwykły), „Odrzuć” (cichy). „Wstaw tabelę do wniosków” = zwykły z kłódką. Nic nie zapisuje się samo.
- Kąty ze szkieletu (17.12): dwa wiersze na końcu listy w tym samym wzorze, „Kolano najniżej (°, szkielet)” i „Tułów od pionu najniżej (°, szkielet)”. Szkielet niepoliczony = jeden wiersz „Kolano i tułów (szkielet)” ze statusem „Nie policzone” (informacja) i zwykłym przyciskiem „Policz szkielet” z ikoną `body` pod „skąd to wiem”.

## Omówienie filmu głosem (panel)

- W odtwarzaczu Filmów przycisk zwykły „Omów” (ikona `mic`), tylko gdzie przeglądarka ma mikrofon i `MediaRecorder`. W czasie nagrania ten sam przycisk „Nagrywam” na tle `--bad` (kończy nagranie), a na filmie pigułka `.omrc` „● 0:47” (`--bad`, font mono; w pauzie kwadrat zamiast kropki).
- Pole `.om` (tło `--surface-2`, róg `--rc`) pod odtwarzaczem, w szerokim oknie filmu na górze prawej kolumny. Nagrywanie: nagłówek „Omówienie dla klienta”, duży licznik `.omt` (mono, `--bad`) „z 3:00”, pasek głośności `.omlv` (`--ok`), jedno zdanie, „Pauza” (zwykły) i „Zakończ” (główny), „Zapisane ruchy · n” (ostatnie 8, najnowsze na górze), „Przerwij bez zapisu” (cichy, drugie dotknięcie).
- Po nagraniu: „Omówienie · 2:14”, „Odsłuchaj z ruchami” (zwykły) z czasem, lista ruchów `.oml` (czas mono, ikona, opis słowami), rozmiar pliku, pole „Też jako komentarz do serii n” (domyślnie zaznaczone), „Od nowa” (zwykły) i „Wyślij do klienta” (główny).
- Zapisane omówienie: „🎙 Omówienie 2:14 · n ruchów · dzień”, „Odsłuchaj z ruchami”, „Usuń” (cichy, drugie dotknięcie). Rysunki z „Rysuj” w czasie nagrania należą do nagrania, nie do stałych rysunków filmu (komunikat w pasku narzędzi).

## Omówienie filmu głosem (aplikacja klienta)

- Przy komentarzu z omówieniem zwykły mały przycisk `.cn-ob` „Omówienie · 1:23” (ikona `mic`) przed „Film”; przy uwadze do kilku serii „1 · 1:23” obok filmu swojej serii. Linia „🎙 Omówienie m:ss” z komentarza nie jest wypisywana jako tekst.
- W oknie filmu (`openFilm`) pole `.fv-om` pod filmem (obrys `--line`, tło `--surface`): jeden przycisk główny „Posłuchaj omówienia” / „Pauza” / „Dalej” (ikona `mic`, `pause`, `play`), suwak nagrania (akcent) z czasem mono „0:20 / 1:23” i jedno zdanie stanu pod spodem. Na czas odsłuchu film nie ma własnych przycisków, a tempo ¼× / ½× / 1× jest wyszarzone, bo film prowadzi trener.
- Samo omówienie bez linii w komentarzu (trener odznaczył „Też jako komentarz”) = komentarz cichy: jest na liście, ale bez „NOWE” i kropki przy „Trener”.

## Duży film

- Okno kamery (`openCam`) przed wysyłką filmu ≥ 300 MB (lib `FILM_BIG`, `filmBig`) pokazuje kartę `.bigf` w `#cam-big`: tło `--surface-2`, kreska z lewej `--warn` (ponad 1 GB `.over` = `--bad`), nagłówek „Duży film: 640 MB · 1:12 min” (lib `filmSize`, `filmTime`; długość z nagłówka pliku), jedno zdanie, rozwijane „Jak przyciąć film” (iPhone, Android, 1080p zamiast 4K; ponad 1 GB otwarte od razu) i przyciski „Wyślij taki” (główny) + „Wybierz inny film” (zwykły, etykieta pola pliku). Na czas karty „Nagraj film” i „Wybierz film z telefonu” są schowane, żeby na ekranie był jeden główny przycisk. Ponad 1 GB bez „Wyślij”, „Wybierz inny film” staje się główny.
- Film skoku CMJ: zamiast karty jedno zdanie `.hint` `#cmj-big` nad „Wyślij film trenerowi” (analiza skoku działa z każdym plikiem); ponad 1 GB przycisk wysyłki wyłączony. `docs/zmiany/2026-12-03-duzy-film.md`.

## Napis stanu i nowa wersja

- Górny pasek aplikacji ma jeden napis stanu `#sync` (`setSync(stan)` w `web/app.js`): na bieżąco „● 18:42” (godzina ostatniego połączenia; od 768 px „● Na bieżąco · 18:42”, `.syl`), „wczytuję…” (ikona `again`), „zapisuję…”. Ostrzeżenie to pigułka `.warn` > `.sp` z ikoną `warn` (przycisk dalej 44 px wysokości) (obrys `--warn`, tło `--warn` 22%): „2 zapisy czekają”, „Bez sieci · dane z 18:40” (`navigator.onLine` = false), „Brak połączenia · …” (sieć jest, serwer nie odpowiada na fetch), „Błąd serwera · …”. Nigdy wersaliki i nigdy wygląd przycisku głównego, bo to stan, nie akcja.
- Dotknięcie napisu otwiera okno „Połączenie” (`openConn`): co się dzieje jednym zdaniem, godzina danych z serwera, kolejka, numer wersji, „Spróbuj teraz” / „Odśwież teraz”.
- Nowa wersja (`sw.js` czeka, wzorzec „prompt for reload”): pasek `#nv` nad dolnym menu (od 18.12 fiszka, „Powiadomienia”), warstwa `--z-menu`, z „Odśwież” i ✕; schowany przy otwartej klawiaturze. Numer wersji jest na końcu Pomocy (`.ver`). `docs/zmiany/2026-12-04-stan-polaczenia.md`.
- Panel: w menu po lewej dwie godziny, „odświeżone 23:58” (ostatnie pobranie pulpitu) i „podsumowania z 06:10 · przelicz”.

## Powiadomienia (18.12)

Wariant C z trzech (szkic `/mnt/project-files/powiadomienia-szkic/`, decyzja Damiana 18.12): krótki komunikat to **fiszka przy menu**, nie ciemny dymek.
- `#toast` (`toast()` w `web/app.js`): fiszka `--flag-a` z `--flag-ink`, zaokrąglona tylko u góry (10 px jak zakładki menu), cień zakładki, przyklejona do górnej krawędzi dolnego menu, wyśrodkowana, tekst `--fs-4` pogrubiony; w ciemnym motywie przyciemniona jak wybrana fiszka menu. `pointer-events: none`: nie łapie dotknięć, więc nie blokuje przycisków pod spodem. W czasie przerwy leży na pasku przerwy. Przy otwartym oknie `#sheet` od 768 px schodzi na dolną krawędź ekranu, pod okno, żeby nie zasłaniać jego przycisków (26.12).
- `#nv` (nowa wersja): ta sama fiszka z „Odśwież” odwróconym (`--flag-ink` na tle, napis `--flag-a`) i cichym ✕. `#pban` w parze: ta sama fiszka, ale zwisa spod zakładek osób (zaokrąglona u dołu).
- Koniec przerwy nie ma osobnego komunikatu: pasek przerwy (`#rest.done`, `restDone`) zostaje 3 s z napisem „Koniec przerwy” i następną serią („Seria 3 · 110 kg × 5”, po ostatniej serii „Dalej: …”, w obwodzie „Runda n”), pasek pełny `--flag-a`, bez przycisków.
- Mignięcie przy końcu przerwy, EMOM i stoperze (`flash()`): jedno łagodne rozjaśnienie (krycie do 25%, narasta i gaśnie przez 1,2 s), nie trzy błyski; przy `prefers-reduced-motion` bez rozjaśnienia. Powód: bezpieczeństwo przy padaczce światłoczułej (WCAG 2.3.1, najwyżej 3 błyski na sekundę; dawne 2 błyski/s na cały ekran przy kryciu 75% mieściły się w limicie, ale były za ostre).
- Panel: bez okienek przeglądarki (`prompt`, `alert`, `confirm`); napis na filmie wpisuje się w polu paska narzędzi rysowania (`#pvrx`, Enter = wstaw, Esc = anuluj; `RYS.editor` z `ask`).
- Powiadomienie systemowe w tle (`notifyBg`) wygląda jak w telefonie, tego nie zmieniamy.

## Wpis z kreską (28.12)

Wariant A z trzech (szkic `/mnt/project-files/nowe-w-aplikacji-szkic/`, decyzja Damiana 28.12): wiadomość na kartce zeszytu wygląda jak werdykt w Dyspozycji, nie jak osobna karta.
- Bez ramki, tła i cienia; kreska 4 px z lewej (`box-shadow: inset`), tekst 16 px od kreski. Kolor kreski mówi, czym jest wpis: nowość `--ink-2`, ostrzeżenie `--warn`, dyspozycja kolor poziomu (`lv-ok/warn/bad`, brak = `--muted`).
- Tytuł krojem `--f-display` bez wersalików (`--fs-6` nowość, `--fs-5` ostrzeżenie), w ciemnym motywie kredą `--chalk-title`. Przyciski pigułki (22 px), „Rozumiem” cichy (podkreślony tekst).
- Gdzie: „Nowe w aplikacji” `.nw` (ekran Dziś i Pomoc; nad wpisem kreska kartki jak między sekcjami), „Nie wszystko zapisane” `.s-warn`, uwaga o kolorach w Samsung Internet `.sbnote`, baner dyspozycji na Treningu `.ready`. Reguły w `web/zeszyt.css` pod `body.zs`, `docs/zmiany/2026-12-28-wpis-z-kreska.md`.

## Rozwijane pola (30.12)

- Wiersz ze strzałką `details.roz`: cienka kreska nad i pod, tekst `--fs-4`, strzałka po prawej (wspólna reguła w `app.css`), bez systemowego trójkąta. Gdzie: „Skok i prędkość”, „Ostatnie 14 dni” w Dyspozycji.
- Rozwijanie, które dodaje wpis, to przycisk: „Coś bolało?” w podsumowaniu (`details.bol`, `summary.btn`) = etykieta pola i „+ Dodaj miejsce” / „Zwiń listę”, jak „Ból / napięcie” w Dyspozycji.
- Nie dawaj `<details>` klasy `.opt` (przycisk wyboru w oknie) ani `.more`: obie są zajęte. `docs/zmiany/2026-12-30-cos-bolalo.md`.

## Zwierzak (26.12)

Postać klienta w oknie „Trening zrobiony” i przy pierwszym ładowaniu planu, na razie miś w formach 1–50. Styl wybrany przez Damiana 22.12: tusz i akwarela, postać pod kątem; nowa forma co 5 poziomów.
- Pliki `web/img/mis-<forma>-<ruch>.webp` (rysunek = pierwsza klatka) i `.mp4` (pętla ok. 4 s, bez dźwięku, ≤ 200 KB). Forma trzema cyframi (`001`, `005` … `050`), ruch: `przysiad`, `martwy-ciag`, `wyciskanie`, `wioslowanie`, `guma`, `taniec`. Odtwarza tylko `web/zwierzak.js` (`ZWIERZAK.html(forma, ruchy)`, `play(root)`, `warm(forma)`): najpierw rysunek, potem w jego miejscu film. Bez sieci, przy `prefers-reduced-motion` i gdy telefon blokuje odtwarzanie zostaje rysunek.
- Zwierzak nie ma tła ani kartki, w obu motywach. WebP ma własną przezroczystość, a mp4 jest dwa razy wyższy (480 × 1020): u góry kolor, u dołu maska, składa je płótno w `web/zwierzak.js`. Cień pod stopami jest półprzezroczysty. Szerokość 168 px, `aspect-ratio` 16/17.
- Ruch wybiera lib `petMoves` z zapisanych serii (partie z bazy); główny ruch poniżej 60% pracy = pokazuje dwa. Guma dopiero, gdy korekcja to ponad połowa serii. Taniec po ruchu tylko przy nowym poziomie, rekordzie albo całym tygodniu planu.
- Pod spodem `.zwl`: „Poziom 12 · Uczeń”, pasek (`.td-pb`) i „+150 pkt: trening 100 + rekord 50 · do poziomu 13 brakuje 60”. Punkty (lib `PET`) tylko za trening, cały tydzień planu i rekord w granicach sufitu, nigdy za kilogramy, serie ani RPE. Zwierzak nie choruje, poziom nie spada, nie ma rankingu.
- Obok same fakty („Nowa forma: Siłacz”, „Cały plan tygodnia zrobiony”), bez haseł. Rysunek jest ozdobą: `aria-hidden`, treść niosą napisy.

## Stan zapisu i stare dane (23.12)

- „Zakończ i zapisz” u klienta otwiera okno od razu. Linia `#dn-st`: „Wysyłam do trenera…” → „✓ Trener ma Twój trening · 17:31” (`--ok`) albo „Trening czeka w telefonie…” (ikona `--warn`). „Trener ma” tylko po odpowiedzi serwera.
- Porównanie z poprzednim razem słowami, bez strzałek: „7 min krócej”, „podobnie” (do 5%), „19% mniej”; różnica czasu ponad 30 min = bez porównania.
- Wczytywanie: pasek 3 px `--flag-a` na dolnej krawędzi nagłówka (`body.loading`, 2,4 s, przy ograniczeniu ruchu stoi). Dane starsze niż 3 h: fiszka `#stl` przy menu (wygląd jak `#toast`, dotyk przechodzi) „Pokazuję dane z wczoraj, 21:40 · Pobieram nowe…” → „Dane są już aktualne” (2,5 s) albo „Nadal dane z …” (6 s; potem mówi o tym pigułka `#sync`). W czasie przerwy schowana.

## Poprawki i bezpieczne zakończenie

- Poprawka zapisanych serii ma jedno wejście: „⋯” karty → „Popraw albo usuń serie” (pierwsza pozycja, tylko gdy są zapisane serie). Tryb `.card.fix` = przerywana ramka akcentu na polach zapisanych serii i pasek `.fixb` (przerywany obrys akcentu, tło `--surface-2`) „Dotknij liczby, zmiana zapisze się od razu. Kosz usuwa serię.” ze zwykłym przyciskiem „Gotowe”. Kosz (`.del.fdel`, ten sam wygląd co `.del` przy seriach dodatkowych, dwa dotknięcia: „usuń?”) stoi w komórce numeru każdej zapisanej serii z planu i ostatniej serii z planu; ostatnia = skrócenie ćwiczenia o serię, wcześniejsza = sam zapis znika (od 15.12). Zapis bez zmian (od razu). W „Prowadź” druga pozycja „Zmień plan…” = to samo okno co „✎ zmień plan”.
- Złe ćwiczenie w zrobionym treningu (panel, okno jednostki, 27.12): ✎ `.sren` przy nazwie → pole `.snm` pod wierszem z wyszukiwarką `.keq` / `.kes` → potwierdzenie „było → jest” z tym, co się zmieni i co zostaje; jeden przycisk główny „Zmień ćwiczenie”.
- „Zakończ i zapisz” przy niezapisanych seriach z planu nie pyta okienkiem: nad przyciskiem karta `.s-warn` (kreska `--warn` z lewej jak `.wl-warn`) z listą i zwykłym „Wróć do: …”, a przycisk główny zmienia napis na „Zakończ mimo to”. Pominięte ćwiczenia się nie liczą.
- Okno ze zmianami: dotknięcie obok i Esc nie zamykają (drgnięcie), „wstecz” telefonu najpierw ostrzega tym samym drgnięciem i komunikatem, drugie „wstecz” zamyka bez zapisu.
- Napisy: przyciski zmieniające plan w „Prowadź” mówią „− seria w planie / + seria w planie”, żeby nie myliły się z „+ seria (n)” klienta.

## „Prowadź” i para: mniej szumu

- Notatka trenera przy ćwiczeniu („Prowadź”) jest zwinięta do jednej linii `.tnote.min` w tej samej karcie co komentarz do ćwiczenia (`.exn`, tło `--surface`): „Twoja notatka · tylko Ty / dla klienta” i ołówek. Dotknięcie otwiera pole z cichym „Zwiń” i zwykłym „Zapisz”; niezapisany tekst nie zwija się po cichu.
- W „Prowadź” napisy mówią do trenera: „Twoja notatka do tej jednostki”, na tablecie „Twój komentarz” (`unitWord`).
- Para obok siebie: okrągły „⋯” (`.pfab`, 44 px) stoi na górze, w pasku nagłówków, na kresce między osobami; nagłówki mają po 30 px z boków. Przerwa (`#rest`) w jednej linii: czas `--fs-6` przed nazwą.
- PROSTY: po „✓ Wszystko jak w planie” pod przyciskiem jedno pytanie `.allq` „Jak ciężko było?” (Lekko / Średnio / Ciężko / Pomiń, bez „Nieudana”), ocena trafia do wszystkich tych serii; karta zwija się po odpowiedzi.
- „Zaplanuj następną”: zmiana ciężaru słowami z jednostką („+2,5 kg”, „bez zmian”).

## Autozapis szkiców (panel)

- Pole panelu, w którym trener pisze dłuższy tekst albo zmienia plan (komentarz sesji i filmu, wnioski, blok, „Edytuj” w Planie, następny blok, edytor jednostki), zapisuje szkic sam w `sessionStorage` karty (`DR_KINDS` w `web/trener.js`). Nowe takie pole = wpis w `DR_KINDS` + `drMark(id)` pod polem + `drBan(id, st, 'niezapisany …')` nad nim.
- Pod polem dopisek `.dft` „✓ Szkic zachowany w tej karcie · 15:52” (13 px, `--muted`, pusty = schowany). Po odświeżeniu nad polem pasek `.rst` (tło `--surface-2`, kreska akcentu z lewej jak `.aiflag`) „Przywrócono …” z cichym przyciskiem „Odrzuć szkic”. Okno, które znika przy odświeżeniu (edytor jednostki), ma zamiast tego pasek `.drk` nad kalendarzem z „Wróć do edycji” (główny) i „Odrzuć”.
- Bez okienek „Czy na pewno?”: Safari na iPhonie i iPadzie ich nie pokazuje, więc zapis idzie w czasie pisania.

## Ładowanie (panel)

- Czekanie na dane panelu (pierwsze wejście, karta klienta, listy, okno jednostki) to szkic ekranu ołówkiem: szare kreski i prostokąty w układzie ekranu, który się wczyta (`ldShow(el, 'dzis' | 'lista' | 'karta' | 'okno')` w `web/trener.js`, klasy `.sk` w `web/trener.css`). Na „Dziś” trzy lekko obrócone karteczki i kwadraty do odhaczania.
- Kolor kresek = kolor tekstu z kryciem 10% (`color-mix`), więc pasuje do kartki i do tablicy bez nowych tokenów. Po kreskach powoli przesuwa się miękki, jaśniejszy pas (krycie 4%, 2,4 s, w pętli `ladowanie`, bo to wskaźnik postępu, nie przejście; test „czasy ruchu” zna go jako sygnał). Bez mrugania: zmiana jasności jest mała i wolna, daleko od progu 3 błysków na sekundę (WCAG 2.3.1). Przy `prefers-reduced-motion` pas stoi.
- Bez napisów (Damian 18.12): „Wczytuję dane” tylko dla czytnika ekranu. Po 15 s pod szkicem sam przycisk „Odśwież stronę”.
- Pasek `#busy` (3 px akcentu u góry) leży nad górnym paskiem telefonu (`--z-pasek` + 1).

## Szablony do planów (panel)

- Okno jednostki (Kalendarz, siatka Planu) ma na dole kartę „Zapisz jako szablon” (`#kw-sz`, `.kwsz`): pole nazwy i zwykły przycisk „Zapisz szablon” (główny w oknie zostaje jeden). Ta sama nazwa = zdanie „zostanie zastąpiony”, po zapisie `.saved` z linkiem do Biblioteki.
- Biblioteka → Szablony: przy każdym szablonie zwykły „Do planu klienta” (ikona `add`), pod nim wysuwana ramka `.szw` (tło `--surface-2`, kreska akcentu z lewej jak `.rst`): klient, dzień, podpowiedź „→ tydz. · blok · nowa jednostka T<n>”, podgląd ćwiczeń `.szwp` z kg i „z historii dd.mm”, „Anuluj” i „Wstaw do planu” (zwykły, bo na ekranie jest już główny „+ Nowy szablon”). `docs/zmiany/2026-12-04-szablony-do-planu.md`.

## Kajet (panel trenera)

Styl panelu trenera od 4.12.2026 (szkic zatwierdzony przez Damiana krok po kroku, `/mnt/project-files/dzis-panel-szkic/`): zeszyt z fiszkami i karteczkami. Tokeny w `web/tokens.css`, wygląd ekranów w `web/kajet.css` (ładowany po `trener.css`, wszystkie reguły pod `.app`; kartka = `#main.sheet`, klasa `.sx` na ekranach poza „Dziś”). Aplikacja klienta: sekcja niżej, „Kajet (aplikacja klienta)”. Para bez zmian.

| Token | Kolor | Do czego |
| --- | --- | --- |
| `--paper` | #f3f1e8 kreda | kartka w jasnym motywie, na zielonej okładce `--bar` |
| `--note`, `--note-ink` | #fbe7a1, #26302a | żółta karteczka (odpowiedź klienta, komentarz trenera); jasna w obu motywach |
| `--flag-a`, `--flag-b`, `--flag-ink` | bursztyn #e0a34a, szałwia #a3ab86, #17221c | fiszki: menu „praca” (Dziś, Kalendarz, Klienci, Filmy) i „warsztat”, zakładki, filtr klientów („Wszyscy” = `--flag-a`) |
| `--board` | #25332b | kartka w ciemnym motywie: zielona tablica bez ramy |
| `--chalk`, `--chalk-title`, `--chalk-num`, `--chalk-cap`, `--chalk-bad` | #efece2, #f1c27a, #9fd3b2, #c3cba5, #ee8f78 | kreda wg roli: odhaczenie i zwykły tekst, tytuły, liczby, podpisy, zła liczba (5,6:1 na tablicy) |

Zasady:
1. Kartka: jasny `--paper`, ciemny `--board`. Karteczki i fiszki wyglądają tak samo w obu motywach (w środku tokeny jasnego motywu).
2. Czcionka tekstu (`--f-body`) zamiast mono; wersaliki tylko w przycisku głównym; bez podpisów nad tytułami (wyjątek: „Blok · tydz.” w karcie klienta).
3. Menu na komputerze: fiszki na brzegu kartki, bez listy klientów; telefon: dolne menu jako fiszki (aktywna wyższa, w `--flag-a`).
4. Najwyżej jeden rząd fiszek na kartce (poza menu). Wybór z dwóch-trzech (Tydzień / Miesiąc, Siatka / Lista, bloki planu) to przełącznik `.seg`.
5. Kolor klienta (`kColor`, `--k0…--k7`) niesie karteczka (post-it na Dziś, w Kalendarzu, w Klientach, w siatce Planu), nie kropka.
6. Linie tylko ciągłe i delikatne (`--line`, 1 px). Przerywane wyłącznie jako znaczenie: zaplanowany, pole upuszczania, pominięta jednostka.
7. Do odhaczenia: kwadrat z polem dotyku 44 px, odhaczone przekreślone; akcja sprawy jako ikona w kółku. Sprawy zebrane po kliencie (`.ckg`): imię raz jako nagłówek, linia `--line` między klientami, najpilniejszy na górze; na telefonie podpis akcji pod ikoną, tekst na całą resztę szerokości. Bez markera pod tekstem (wyglądał jak przekreślenie).
8. Jeden główny „Prowadź” na ekranie, reszta zwykłe.
9. Przyciski na karteczkach są obłe (22 px) z grubszym obrysem; krój, wersaliki i kolory jak w zwykłym i głównym przycisku. Karteczka i jej przyciski w kolorach jasnego motywu także na tablicy.
10. Czytelność jak wszędzie (`tests/a11y.js`): tekst na karteczce w kolorze klienta ma kontrast ≥ 4,5 (stan „trwa” = akcent zmieszany z `--note-ink`), kwadrat odhaczenia i fiszki mają pole dotyku ≥ 44 px.
11. Nowa reguła kajetu: najpierw sprawdź, czy wcześniejsza reguła o tym samym selektorze już nie ustawia tej własności (bez warstw nadpisań i bez `!important`, gdy wystarczy kolejność).

## Kajet (aplikacja klienta)

Styl aplikacji klienta od 5.12.2026: ten sam kajet co w panelu, w wersji „zeszyt treningowy” (szkic zatwierdzony przez Damiana 5.12, kierunek 1 z 3, `/mnt/project-files/aplikacja-kajet-szkic/`). Tokeny bez zmian (te same co w panelu, tabela wyżej). Wygląd ekranów wchodzi osobnym plikiem `web/zeszyt.css` ładowanym po `app.css` (w `SHELL` w `sw.js`), ekran po ekranie: Trening, potem Dziś, Plan i Trener, na końcu Postęp i Dyspozycja. Do czasu przejścia ekranu obowiązuje dla niego styl Pomost (sekcje wyżej).

Zasady (wspólne z panelem: 1, 2, 6, 9, 10 i 11 z sekcji „Kajet (panel trenera)”; poniżej to, co dochodzi w aplikacji):
1. Okładka i kartka: górny pasek to zielona okładka `--bar`, pod nim kartka `--paper` w kropki (jasny) albo tablica `--board` (ciemny). Kropki są tłem strony, nie karty.
2. Ćwiczenie i sekcja ekranu to strona zeszytu, nie karta: bez ramki, zaokrąglenia i cienia; sekcje rozdziela jedna ciągła linia `--line`. Przypięty nagłówek ćwiczenia ma tło kartki.
3. Seria to linijka zeszytu (linia `--line` pod wierszem). Odhaczenie serii to kwadrat jak „Do zrobienia” w panelu: widoczny 32 px, pole dotyku 44 px, zrobiona = ptaszek w kolorze akcentu (na tablicy kreda `--chalk-title`), nieudana = ✕ w `--bad`, w kolejce = kwadrat przerywany (przerywana linia tylko jako znaczenie: „jeszcze nie zapisane”). Światła wysiłku, kolory talerzy i `.ef` bez zmian znaczenia.
4. Wszystko, co pisze trener (uwaga do treningu `uwagi_jedn`, komentarze, „Od trenera” po bloku), to żółta karteczka `--note` z `--note-ink`, lekko przekrzywiona, z cieniem pod spodem; taka sama w obu motywach. W trakcie treningu na ekranie jest najwyżej jedna karteczka z komentarzami (pierwszy nowy + „jeszcze n”), reszta w zakładce Trener.
5. Trening w Planie i „Następny” to karteczka kremowa `#fffdf3` z przyciętym rogiem (jak jednostka w siatce Planu w panelu); dzisiejszy = karteczka zabarwiona `--flag-a`.
6. „Trening zrobiony” na ekranie Dziś = pieczątka (kwadrat z obrysem w kolorze akcentu, obrócony o kilka stopni) jak licznik tygodnia w panelu, nie zielone kółko.
7. Dolne menu to fiszki jak menu panelu na telefonie: zakładki w `--flag-a` zmieszanym z kartką, wybrana pełny `--flag-a`, wyższa o 12 px; w ciemnym motywie przyciemnione. Kropka nowych komentarzy zostaje.
8. Bez etykiet wersalikami nad tytułami („Od trenera do tego treningu”, „Dziś · pt 04.12”, „Ćwiczenia”, nagłówki kolumn serii): zwykły krój tekstu, zwykła wielkość liter. Tytuły ekranów, ćwiczeń i sekcji krojem nagłówkowym bez wersalików; wersaliki tylko w przycisku głównym.
9. Liczby (kg, serie, czas, tonaż) krojem nagłówkowym albo tekstu, nie mono; na tablicy kredą `--chalk-num` (nie na bursztynowym pasku „Prowadź”: tam `--bar-ink`), tytuły `--chalk-title`, podpisy `--chalk-cap`. Nazwa ćwiczenia (`.cn`) na tablicy białą kredą `--chalk` jak tekst (5.12, decyzja Damiana: bursztyn odcinał nazwę od reszty strony).
10. Przyciski zwykłe i ciche w aplikacji są obłe (22 px), jak na karteczkach w panelu; przycisk główny bez zmian (`--cta`, jeden na ekranie).
11. Tryb skupienia, tablet (pasek kroków, `#tr`), EMOM, stoper i przerwa zachowują układ; zmienia się tylko tło, karteczki i krój etykiet. Cele dotyku i kontrast pilnuje `tests/a11y.js` jak dotąd (lista wyjątków bez zmian).
12. Otwarte ćwiczenie to temat lekcji (5.12, wariant A z trzech, `/mnt/project-files/historia-wykres-szkic/naglowek/`): nazwa podkreślona kreską akcentu 3 px tylko pod tekstem (przy dwóch liniach pod każdą, linie nazwy luźniej, co 1,32, żeby kreska nie wchodziła na następną (16.12); tablica `--chalk-title`), bez czerwonego marginesu z lewej (15.12, wariant 1 z trzech, `/mnt/project-files/podkreslenie-nazwy-szkic/`). Karta w ruchu (przesunięcie w trybie skupienia) i jej kopia wyglądają jak kartka w spoczynku, tylko nieprzezroczyste, z cieniem. Uwaga trenera z planu (`.note`) to żółta karteczka „Od trenera” (zasada 4) nad „Ostatnio”, bo ważniejsza.
13. Okno „Historia” ćwiczenia: ćwiczenie z ciężarem ma linię siły (jak Postęp → Siła), bez ciężaru (BW, guma) i na czas słupki najlepszej serii w treningu w kolorach świateł (`--e-g` / `--e-y` / `--e-r`, bez oceny `--line`) z liczbą nad słupkiem; gdy wszystkie równe, zamiast słupków jedno zdanie „Bez zmian: …”. Wykres tylko, gdy coś mówi.
14. Boje (5.12, wariant A z trzech, `/mnt/project-files/swiatla-przerwa-szkic/`): ocena podejścia `.lt` to nie czarna pigułka, tylko obła ramka `--line` jak „oceń” przy zwykłych seriach; światła to kółka kredą (zapalone białe = wypełnione `--ink`, czerwone `--e-r`, zgaszone = sam obrys), słowo zwykłymi literami. Podpowiedź ciężaru `.sug` to dopisek ołówkiem: kursywa z „↳” na marginesie, kolor strzałki wg poziomu (up `--ok`, down `--warn`, drop `--bad`), bez kreski z lewej. Przerwa nad menu pisze samo „Przerwa” (ćwiczenie widać na ekranie); po ostatniej serii dalej „Dalej: …”, w obwodzie „przed rundą n”.

## Okno z zakładkami (kreator treningu)

Od 30.12.2026 (wariant 1 z trzech, `/mnt/project-files/nowa-jednostka-szkic/`): okno, w którym najpierw się coś wybiera, a potem poprawia listę, ma dwie zakładki zamiast jednej długiej strony. Dziś: „Nowa jednostka” w „Prowadź”, „Własny trening” i „Dodaj ćwiczenie” do własnego treningu (`openOwn`).

- Kolejność: tytuł, linia `.ow-when` („Dziś, śr 30.12 · tytuł”, „Zmień” rozwija dzień i tytuł), zakładki `.ow-tabs`, treść `.ow-p`, przypięty dół `.ow-foot` z „Anuluj” (cichy) i przyciskiem głównym.
- Zakładki to fiszki w `--flag-a` jak dolne menu (wybrana pełna i wyższa); druga ma licznik, bo dodając ćwiczenie nie widać listy. Zostają na górze przy przewijaniu, działają strzałkami ← →.
- Błąd zapisu sam otwiera zakładkę (albo pola), w której się go poprawia.
- Ćwiczenie na liście: nazwa, serie, powt., kg i kosz; nazwa, kolejność, na czas, EMOM i łączenie pod „⋯” (`.ow-op`).
- Kafle partii `.pk-t` są wypełnione (`--surface-2`), bez ramki: ramkę mają tylko pola do wpisania. Kafle i pigułki „Z planu” (`pkStart`, `pkTiles`) są wspólne z „+ Ćwiczenie” i zamianą.
- Bez wersalików w etykietach (zasada 8 zeszytu).

## Karta wybranego ćwiczenia

Od 1.01.2027 (wariant 1 z dwóch, `/mnt/project-files/podglad-wyboru-szkic/`): w „Dodaj ćwiczenie” (`openAdd`) po wyborze karta `.sel` (ramka akcentu, `selCard`) zastępuje wyszukiwarkę i kafle: nazwa, partie, zwykły przycisk „Obejrzyj film” (link) albo zdjęcia i kroki, gdy filmu nie ma. „Zmień” wraca do listy, wpisane serie i kg zostają.

## Szerokości

Dwa progi wspólne dla aplikacji, panelu i pary (od 1.12, PR 5 przeglądu): **768 px** i **1024 px**.

| Szerokość | Aplikacja | Panel | Para |
| --- | --- | --- | --- |
| do 767 px (telefon) | lista albo tryb skupienia | pasek u góry, menu na dole, Klienci jako karty | krótkie zakładki |
| 768–1023 px (tablet, iPad w pionie) | tryb skupienia domyślnie (pasek kroków u góry, bez paska „Ćwiczenie n z m”) | wąskie menu z ikonami, Klienci jako karty | |
| od 1024 px (iPad w poziomie, komputer) | Trening w 3 kolumnach; Plan, Postęp (poza Pulpitem) i Trener w 2 kolumnach kart, Dyspozycja: pomiary obok bólu i historii; Postęp → Pulpit; stoper z zegarem obok | menu po lewej z listą klientów | obie osoby obok siebie |

Tryb skupienia od 768 px jest domyślny, dopóki klient sam nie wybierze „Cała lista” (`fx_<klucz>`). Zrobiony krok listy kroków ma klasę `.dn` (zielone kółko z ✓, licznik serii), nie `.ok`, bo `.ok` to przycisk ✓ serii. Dwie kolumny kart to `column-count: 2` z `break-inside: avoid` (kolejność czytania w dół kolumny), Dyspozycja ma siatkę z dwoma `.rd-col`. Okno `#sheet` od 768 px to karta zaokrąglona ze wszystkich stron, 16 px nad dolnym menu, z przewijaniem w środku (`max-height` z `dvh`); na telefonie arkusz od dolnej krawędzi.

Wyjątek: 399 px dla małych telefonów (iPhone SE / mini). Media query nie zna zmiennych CSS, więc liczby są wpisane; test „progi szerokości” odrzuca inne wartości. Ekran dotykowy (`(pointer: coarse)`, telefon i iPad) dostaje w panelu cele 44 px; z myszą panel zostaje gęstszy.

## Ikony

Jeden zestaw w `web/ikony.js` (od 2.12, PR 8 przeglądu, W4) dla aplikacji, panelu i pary: siatka 24 px, kreska 2 px, kwadratowe końce, kolor z tekstu (`currentColor`), rozmiar 1,2 litery (`svg.ik` na początku `app.css`, `trener.css`, `para.css`), więc ikona rośnie z napisem obok. W kodzie `ik('nazwa')` (drugi argument = dodatkowa klasa); nieznana nazwa rzuca błąd. Ikona jest zawsze `aria-hidden`: znaczenie niesie napis obok albo `aria-label` przycisku. Wszystkie ikony z nazwami: `web/styl.html`, „Ikony”.

- Jedno znaczenie = jedna ikona: ✕ (`close`) tylko zamyka, Usuń = kosz (`trash`), Pomiń = przekreślone kółko (`skip`), Zamień = dwie strzałki (`swap`), Połącz = ogniwo (`link`), na czas = stoper (`timer`), Jak wykonać = kółko z trójkątem (`how`).
- Znakami zostają: ✓ i ✕ stanu serii, światła 🟢 🟡 🔴 ✖, ▲ ▼ przy liczbach, ▾ rozwinięcia, ⊘ pominiętej jednostki w pasku dni i kalendarzu, ‹ › przy filmach w panelu, −15 / +15 i „− seria / + seria”.
- Menu panelu po lewej (`.ico`) ma swoje ikony z zaokrąglonymi końcami; zostały bez zmian.
- Nowa ikona tylko w `web/ikony.js` (i jej kopia w `styl.html`); test „ikony” odrzuca dawne znaki (✎ ⏱ ⛓ ⧉ ⇄ ☰ ↺ ★ …) w szablonach i nazwy spoza zestawu. W treści pomocy (`pomoc.json`, `pomoc-trener.json`) przyciski nazywamy słowem, bez znaku.

## Warstwy

Skala `--z-*` w `web/tokens.css` (od 2.12, PR 8 przeglądu), od dołu: `--z-tresc` 3 (przypięty nagłówek karty, karta w ruchu), `--z-dymek` 4 (podpowiedź), `--z-pasek` 5 (górny pasek, w panelu też przycisk menu), `--z-przerwa` 7, `--z-menu` 8 (dolne menu, przyciski pary), `--z-pelny` 15 (EMOM, stoper, film w panelu na pełnym ekranie), `--z-okno` 20 (`#sheet`, okno jednostki i filmu w panelu, wybór osoby w parze), `--z-powitanie` 25, `--z-komunikat` 30 (`#toast`), `--z-blysk` 40, `--z-zaslona` 60 (`#intro`). Element tuż nad sąsiadem: `calc(var(--z-…) + 1)` (podpowiedź przy pasku, okno filmu nad tłem). Nowy element = jedna z tych warstw; test „warstwy i pliki stylów” odrzuca liczby. Wyjątek: kopie kart w trybie skupienia (`fxGhost`, 1–2, pod kartą).

## Czytelność (testy)

Kontrast WCAG 2.2, 1.4.3 (tekst ≥ 4,5:1, duży ≥ 3:1), litery ≥ 12 px, cele ≥ 44 px, bez poziomego przewijania, rogi w ciasnej ramce (od 5.12): `tests/a11y.js`, testy „Czytelność aplikacji” i „panel: czytelność” (panel na telefonie i iPadzie jako ekran dotykowy). Listy wyjątków `A11Y_KNOWN_APP` / `A11Y_KNOWN_PANEL` są od 1.12 puste. Mail (`MAIL_C` w `apps-script/Mail.gs`) i karty w Claude (`mcp/src/ui.js`) mają wpisane wartości tokenów; test „kolory maila i kart w Claude” pilnuje, żeby były takie jak w `tokens.css`.

## Skok ciężaru (22.12)

- Pasek `.step`: cztery przyciski − / + i w środku przycisk `.skb` (ciężar, pod nim podkreślone „skok n kg ▾”, cel ≥ 44 px). Ten sam `.skb` w wierszu `.ef-r` na pełnym ekranie EMOM.
- Panel → Biblioteka → Ćwiczenia, karta `#cw-step`: wiersz `.cwsr` (nazwa, skok, „Wróć do 2,5”) i formularz `.cwsf` (ćwiczenie, skok, „Zapisz”; zwykły przycisk, bo główny jest jeden na ekranie).
- Okno wyboru: siatka `.skg` 3 × 2, zaznaczony = `--ink`; wybór zapisuje się od razu i zamyka okno.

## EMOM jako tryb ćwiczenia (22.12)

- EMOM to cecha ćwiczenia, nie jego nazwa. Znacznik `.badge.emb` „EMOM” na początku recepty, w kreatorze przełącznik `[data-em]` (jak „na czas”), w „⋯” pozycja „Zrób z tego EMOM” / „Zwykłe serie”.
- Przy EMOM mówimy „rundy”, nie „serie”. W obwodzie EMOM nie ma.

## Ekran „Dziś”: kalendarz 4 tygodni (30.12)

- Karta `.dz-cal`: etykieta „Ostatnie 4 tygodnie”, liczba treningów jak tytuł, po prawej passa `.dz-ps` (od 2 tygodni), siatka `.mo-g` z tymi samymi dniami co Postęp → Miesiąc (`dayCell`) i link „Cały kalendarz ›”. Nie rób drugiego wyglądu dnia.
- Dotknięcie dnia z treningiem otwiera Postęp → Miesiąc z tym dniem. Zastępuje dawną kartę „Ten tydzień”.
- Po ostatnim treningu z planu: „Brak kolejnych treningów w planie” (albo najstarszy zaległy), kalendarz, „Ostatni trening”.

## Superseria / obwód na pełnym ekranie (27.12)

- W ramce `.grp`: `.gs` z przyciskiem „Prowadź superserię / obwód” i zegarem: przełącznik `.gs-sg` „Przerwa / Runda co” oraz czas z − / + (`.gs-t`). Znika, gdy wszystkie rundy są zrobione.
- Pełny ekran = ten sam `#emfs` co EMOM z klasą `.gf`: pasek rund (jedna kratka = seria, dotknięcie zapisanej = poprawka), lista `.gf-i` wszystkich ćwiczeń rundy. Bieżące `.on` ma ramkę akcentu, większą nazwę i przyciski kg / powt.; zrobione `.dn` to jedna linia z ✓; w przerwie następne `.nx`.
- Na dole zawsze cztery oceny albo „Zacznij rundę n” (przyklejone, przewija się lista). Bez samej nazwy ćwiczenia na środku ekranu: Damian odrzucił ten układ.
