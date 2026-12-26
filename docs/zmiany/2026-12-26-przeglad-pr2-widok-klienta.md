# Przegląd 25.12, PR 2: widok klienta (26.12.2026)

## Zrobione

- **EMOM:** „Zakończ i zapisz” i „Wyczyść trening” zatrzymują zegar minut (`emEnd`), więc nie sygnalizuje po treningu. Podwójne dotknięcie oceny zapisuje jedną rundę (`EM_TAP` 0,6 s). Po ostatniej rundzie znikają oceny, a kolejną rundę dodaje tylko „+”. Start drugiego EMOM-a przywraca kartę pierwszego do „Start minut”.
- **Tryb skupienia:** karty „Trener pominął ten trening” i „Trening z trenerem” widać na pierwszym kroku i na kroku wejścia, jak „Trener skomentował”.
- **Omówienie głosem:** przycisk jest też przy uwadze wspólnej dla kilku serii, gdy film ma tylko jedna. Odsłuch czeka na film; gdy film się nie wczyta, okno mówi dlaczego, zamiast stać na „100%”.
- **Skok ciężaru po zamianie ćwiczenia** dotyczy zamiennika, nie ćwiczenia z planu (`unitEx` = ćwiczenie jak na karcie).
- **Historia:** ćwiczenia na czas i dystans z ciężarem (np. Farmer Carry) mają wykres; minuty są podpisane „min”.
- **Koniec przerwy** podaje jednostkę („60 kg × 20 m”, „45 s”, „10/str”) i nie pokazuje serii z innego otwartego treningu.
- **Stan połączenia:** napis „film 100%” znika po wysłaniu. „Odśwież dane” z czekającym zapisem mówi, ile zapisów czeka, zamiast „Serwer nie odpowiada”.
- **Archiwum komentarzy** liczy 14 dni od dnia treningu, nie od daty z planu.

Do sprawdzenia: EMOM 3 rundy → oceń wszystkie → przyciski ocen znikają, „Zakończ i zapisz” → cisza. Trening pominięty przez trenera otwarty w trybie skupienia → na górze widać powód.

## Ustalenia

- Blokada podwójnego dotknięcia nie dotyczy poprawiania zapisanej rundy (tam druga ocena niczego nie dodaje).
- Omówienie nie gra bez filmu, bo głos opisuje to, co widać („tutaj kolano…”), a rysunki i zatrzymania idą za filmem.
- Wykres przy dystansie: równy dystans we wszystkich treningach = słupki kg; różny = słupki dystansu z kg pod datą. Nie liczymy z tego jednego wskaźnika (kg × m), bo nie wiadomo, co by znaczył dla klienta.

## Do nauki

- Zmiana rusza **EKRAN** (`web/app.js`) i jedną czystą funkcję (`histBars` w `web/lib.js`). Ram (`tokens.css`) i serwera nie.
- Tryb skupienia chowa wszystko, czego nie ma na liście wyjątków. Nowa karta na Treningu musi trafić na tę listę (`fxDraw`), inaczej znika.
- `unitEx` czytał surowy plan, a karta pokazywała plan z naniesioną zamianą. Dwa źródła tej samej rzeczy to ten sam rodzaj błędu co w PR 1.
