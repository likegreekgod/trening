# 30.11.2026 · Ekran „Dziś” po zapisaniu treningu

## Zrobione

- Klientów myliło, że po „Zakończ i zapisz” trening się nie chowa: po „Zamknij” zostawał ten sam ekran z kartami i przyciskiem „Zapisz zmiany”, a po ponownym otwarciu aplikacji (do 6 h) wracała zrobiona jednostka.
- Okno „Trening zrobiony”: zdanie „Trening jest zapisany i trafi do trenera. Nic więcej nie musisz robić.”, przyciski „Zobacz postęp” i „Gotowe” (główny). W trybie „Prowadź” bez zmian.
- Zakładka Trening ma stan „Dziś” (`renderHome`, lib `homeInfo`), gdy na dziś nie ma nic do zrobienia: po „Gotowe”, przy otwarciu aplikacji w dzień już zrobiony i w dzień wolny. Karty: „✓ Trening zrobiony” (czas, serie, tonaż albo w PROSTYM rekordy, „Zobacz zapisany trening ›”), „Następny · dzień · za n dni” (ćwiczenia, serie, czas, „Dodaj do kalendarza”, „Podgląd”; w dzień wolny „Dziś wolne · następny” i „Otwórz”), „Ten tydzień” (treningi z planu, passa tygodni), nowe komentarze trenera, „+ własny trening”.
- Ponowne dotknięcie „Trening” w dolnym menu wraca na ekran „Dziś”, jeśli na dziś dalej nie ma nic do zrobienia. Jednostka z wpisami (zaczęta) ma pierwszeństwo przy otwarciu aplikacji.
- Bez zmian w arkuszu i API. Do sprawdzenia: telefon klienta, zapis treningu → „Gotowe”; otwarcie aplikacji następnego dnia bez treningu.

## Ustalenia

- Bez nowej zakładki (dolne menu zostaje z 5 pozycjami); „Pulpit” z wątku o tablecie to zakładka Postęp, więc nie ma dwóch ekranów głównych.
- „Do zrobienia dziś” = niezrobiona jednostka z dzisiejszą datą (też własna) albo kolejka okna tygodnia; trening z trenerem (P) i pominięte nie blokują ekranu. Zaległe sprzed dziś też nie (jak dotąd `pickUnit`).
- Testy UI mają ekran domyślnie wyłączony (`dz_off` w pamięci przeglądarki, bo zależy od prawdziwej daty), `page(…, { home: true })` go włącza.
