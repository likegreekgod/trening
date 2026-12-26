# Przegląd 25.12, PR 1: dane i zapis serii (25.12.2026)

## Zrobione

- **Seria trafia do swojego ćwiczenia, gdy trener przestawił kolejność, a telefon miał stary plan.** Serwer (`logSet`, `logVideo`) porównuje nazwę z planem i dopasowuje numer (czysta `planNr_`, wiersze jednostki `unitPlan_`), odpowiedź ma wtedy `moved`. Telefon po takiej odpowiedzi sam pobiera nowy plan przy najbliższej bezczynności (`PLAN_OLD`, `movedTo`) i pokazuje krótki komunikat.
- **„Postęp”, „Ostatnio” i „Historia” widzą trening od razu po zapisie**, także bez sieci. `dLogs()` i `dSess()` w `app.js` łączą dane z serwera z zapisami z telefonu; zakładki liczą z nich zamiast z `DATA.logs` / `DATA.sessions`. Podsumowanie treningu zostaje też po ponownym otwarciu bez sieci (`localSess`, `logSession` w `qs_<klucz>`).
- **Asystent AI klienta:** seria nieudana zapisuje się jako odhaczona (✖), tak jak z aplikacji, więc podsumowanie ją liczy (serie, „blisko upadku”, % FAIL).
- **„Zakończ i zapisz”** ostrzega też o niezapisanych seriach w ćwiczeniu skróconym („do 3 z 4”). Pominięte w całości dalej bez ostrzeżenia.
- **„Popraw albo usuń serie”:** po usunięciu ostatniej serii z planu, gdy jest zapisana seria dodatkowa, nie zostaje pusty wiersz.

Do sprawdzenia: klient otwiera trening, w panelu zmień kolejność ćwiczeń, klient odhacza serię: w panelu jest przy właściwym ćwiczeniu. Po „Gotowe” zakładka Postęp pokazuje dzisiejszy trening.

## Ustalenia

- `planNr_` zmienia numer tylko przy pewnym trafieniu: nazwa z telefonu nie zgadza się z numerem i stoi w jednostce dokładnie raz pod innym. Ćwiczenie z nową nazwą, dwa takie same albo usunięte z planu = numer z telefonu, jak dotąd. Odmowa zapisu odrzucona, bo seria mogłaby przepaść.
- Format `id` serii i kolumny Logu bez zmian. Serii zapisanych wcześniej pod złym ćwiczeniem ta zmiana nie poprawia.
- Serie nieudane zapisane wcześniej przez asystenta AI zostają bez „TAK” w kolumnie `wykonane`; od wdrożenia nowe są dobre.
- Seria dodatkowa zachowuje swój numer (np. 1, 2, 4), żeby nie przenosić filmu i komentarza do innego `id`.

## Do nauki

- Zmiana rusza **DANE / logikę** (`apps-script/Code.gs`, `Agent.gs`, sposób czytania danych w `web/app.js`); ram (`tokens.css`) i wyglądu ekranów nie.
- Numer na liście to słaby identyfikator, bo zmienia się przy przestawianiu. Tu nie dało się go wymienić (jest w `id` każdej starej serii), więc serwer sprawdza go z nazwą.
- Były dwie kopie tych samych danych: „z serwera” i „z telefonu”, a część ekranów czytała tylko pierwszą. Jedno miejsce, które je łączy (`dLogs`), usuwa całą grupę takich błędów naraz.
