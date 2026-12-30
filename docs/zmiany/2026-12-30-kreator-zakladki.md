# 30.12 Nowa jednostka i własny trening w dwóch zakładkach

## Zrobione
- Okno kreatora (`openOwn`: „Nowa jednostka” w „Prowadź”, „Własny trening”, „Dodaj ćwiczenie” do własnego treningu) ma zakładki „Dodaj ćwiczenia” i „W treningu n”. Szablon i „Jak ostatnio” otwierają od razu „W treningu”.
- Dzień i tytuł w jednej linii, „Zmień” rozwija pola. „Zapisz i prowadź” i „Anuluj” są zawsze widoczne na dole.
- Na liście widać nazwę, serie, powt., kg i kosz. Nazwa, kolejność, na czas, masa ciała, EMOM i „Połącz z poprzednim” są pod „⋯”.
- Błąd zapisu sam otwiera zakładkę albo pola, w których się go poprawia.
- Kafle partii wypełnione zamiast w ramkach, bez wersalików; ćwiczenia z planu jako pigułki nad kaflami. Wspólny kod `pkStart` / `pkTiles`, więc „+ Ćwiczenie” wygląda tak samo, a zamiana ma te same kafle.
- Pomoc: wpis „Co nowego” i temat „Własny trening”.

## Ustalenia
- Damian 30.12: w jednej kolumnie wszystko się zlewa. Z trzech wariantów (1 dwie zakładki, 2 trzy zakładki z terminem, 3 bez zakładek) wybrał 1. Szkic: `/mnt/project-files/nowa-jednostka-szkic/`.
- Zapis do arkusza bez zmian.

## Do nauki
- Warstwa: EKRAN (`web/app.js`, `web/app.css`). Ramy (`web/tokens.css`) i dane bez zmian.
- Zakładki pasują, gdy nie trzeba widzieć obu części naraz. Tu jedyny brak to „czy się dodało?”, więc zakładka ma licznik.
- Jedno okno obsługuje trenera i klienta, więc zmiana w `openOwn` od razu działa w obu miejscach.
- Testy klikają teraz tak jak człowiek (najpierw zakładka, potem „⋯”) przez wspólne `owGo` / `owOpen` / `owClick`: gdy okno znów się zmieni, poprawia się te funkcje, a nie kilkadziesiąt linii.
