# 29.11.2026 · Okno tygodnia (plan bez stałych dni)

Prośba Damiana: część klientów ma nieregularny grafik i nie da się im zaplanować konkretnych dni. Wybrany wariant: „okno tygodnia” = N treningów do zrobienia w dowolne dni od poniedziałku do niedzieli.

## Zrobione

- Plan: nowa kolumna `okno` (na końcu `PLAN_HEADERS`). „T” = jednostka do zrobienia w dowolny dzień tygodnia, w którym leży `data` (zwykle poniedziałek). `validatePlan_`: tylko „T”, wymaga `data`, ta sama wartość w całej jednostce. W `getData` `row.win`. Faktyczny dzień treningu to dalej `Sesje.start`, więc tonaż, ACWR, passa i odznaki działają bez zmian.
- Serwer (`Code.gs`): `win_`, `winRange_`, czysta `winSignals_` (stała `WIN`). Przegląd (`computeOverview_`):
  - jednostka okna jest zaległa dopiero po niedzieli („zaległe: S2 (tydz. od 30.11)”);
  - pomarańczowe sygnały „okno tygodnia: N treningi na D dni” (zostało ≥ 2 i co najmniej tyle, ile dni do niedzieli) i „N dni bez treningu (okno x z n)” (przerwa dłuższa niż 7/N + 1 dni).
- Poranny mail (`Mail.gs`): jednostki okna idą tylko w poniedziałkowym mailu, w sekcji „W tym tygodniu · do niedzieli dd.mm” („N treningi w dowolne dni”); mail z samym oknem ma temat „W tym tygodniu: N treningi w dowolne dni”. Mail próbny z panelu bierze poniedziałek okna.
- Aplikacja klienta:
  - `pickUnit` wybiera dzisiejszą jednostkę z datą, a gdy jej nie ma, następną z kolejki okna (lib `winQueue`, `winRange`, `dayCmp`);
  - karta „dziś” → „Ten tydzień · x z n”, podtytuł „dowolny dzień do nd dd.mm”, pigułki kolejki `.okq`, „Wolisz inny?” `#ok-alt` (lib `winInfo`);
  - uwagi w karcie (`.okw`, jedna naraz, w tej kolejności): po ≥ 14 dniach przerwy „zacznij lżej” (`WIN_BACK_D`), krótka przerwa < 48 h tylko gdy partie ćwiczeń A poprzedniego i następnego treningu się pokrywają (`WIN_GAP_H`), „za mało dni na resztę”, przerwa dłuższa niż 7/N + 1 dni;
  - pasek tygodnia: „Dowolny dzień do niedzieli:” z przyciskami jednostek okna (`[data-wu]`); Plan: jednostka okna bez dnia („dowolny dzień”, bez „Zmień dzień”); Postęp → Tydzień liczy niezrobione jednostki okna w ich tygodniu.
- Panel:
  - Kalendarz (widok tygodnia): karta „Okno tygodnia” nad siatką z klientami, zrobione x z n i niezaczętymi jednostkami (`trKalendarz_` → `okno`); niezaczęta jednostka okna nie ma dnia w siatce ani w „Bez daty”;
  - okno jednostki: przycisk „⇄ Do okna tygodnia” (`trPrzesun` z `okno`); przeciągnięcie na konkretny dzień czyści okno;
  - Skrzynka: sygnały okna z Przeglądu, zaległa jednostka okna → „Zdecyduj” (kalendarz poprzedniego tygodnia: tam „Pomiń…” albo przeniesienie);
  - „Dziś trenują” nie pokazuje jednostek okna jako „dziś wg planu” (dopiero gdy klient zacznie).
- Claude (MCP): `kalendarz` zwraca `okno_tygodnia` (karta kalendarza ma sekcję „Okno tygodnia”), `przesun` z `okno: true` (data = poniedziałek tygodnia), `wczytaj_plan` przyjmuje `okno: "T"`.

Do sprawdzenia: plan z `okno: "T"` u klienta z nieregularnym grafikiem; karta „Ten tydzień” w PROSTYM i PRO; poniedziałkowy mail; panel → Kalendarz → „Okno tygodnia” i „⇄ Do okna tygodnia”; w Claude „przenieś jednostkę X do okna tygodnia”.

## Ustalenia

- Okno = tydzień kalendarzowy Pn–Nd (jak pasek tygodnia i Podsumowanie). Ciągła kolejka bez tygodni i plan bez kodu (daty wstępne + przesuwanie) odrzucone: bez tygodnia nie ma kiedy powiedzieć „zaległe” ani policzyć wykonania.
- Uwaga o krótkiej przerwie tylko przy pokryciu partii ćwiczeń A i < 48 h (ACSM 2009, Progression Models in Resistance Training: ok. 48 h dla tych samych grup mięśni; przy 4–6 treningach tygodniowo zwykle split, więc sama liczba godzin nie jest sygnałem).
- Za długa przerwa: próg 7/N + 1 dni (np. 3 treningi → 4 dni). Po ≥ 14 dniach dopisek „zacznij lżej” [DO POTWIERDZENIA przez Damiana]; siła zwykle utrzymuje się ok. 3 tygodni bez treningu (Mujika i Padilla 2000; McMaster 2013), więc to ostrożny próg, nie granica utraty formy.
- Odstępstwa od szkicu: uwaga o krótkiej przerwie jest w karcie, nie w osobnym oknie; Skrzynka ma „Zdecyduj” zamiast przycisków „Przenieś / Pomiń” (obie akcje są w oknie jednostki); klient nie ustala dnia jednostki okna (robi ją po prostu w wybrany dzień).
