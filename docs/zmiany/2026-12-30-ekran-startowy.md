# 30.12.2026 · Ekran startowy: „Dziś” zamiast zrobionego treningu

## Zrobione

- Błąd: gdy w planie nie było następnego treningu, aplikacja po otwarciu pokazywała ostatni zrobiony trening. Teraz pokazuje „Dziś”: „Brak kolejnych treningów w planie” z przyciskiem „Dodaj własny trening”, kalendarz i „Ostatni trening” (czas, serie, tonaż, link do zapisu).
- Gdy zostały zaległe treningi z planu z ostatnich 14 dni, a dalej nic nie ma, na górze jest najstarszy z nich z przyciskiem „Otwórz”.
- Kalendarz „Ostatnie 4 tygodnie” na ekranie „Dziś” zamiast karty „Ten tydzień”: liczba treningów, passa, dni jak w Postęp → Miesiąc. Dotknięcie dnia otwiera ten dzień w Postęp → Miesiąc.
- Aplikacja zostawiona w tle i otwarta innego dnia wybiera ekran startowy od nowa (wcześniej zostawało to, co było na ekranie).
- Bez zmian w arkuszu i API. Do sprawdzenia: telefon, otwarcie w dniu bez treningu.

## Ustalenia

- W dzień treningu aplikacja dalej od razu otwiera trening, a zaczęty trening ma pierwszeństwo.
- 4 tygodnie, a nie miesiąc: na początku miesiąca kalendarz byłby prawie pusty. Sam tydzień nie pokazuje regularności.
- Powrót z tła bez sieci albo z niezapisanym wpisem niczego nie przełącza (`arBusy`).

## Do nauki

- To zmiana **ekranu** i **logiki**, ramy (`web/tokens.css`) bez zmian.
- `web/lib.js`: `homeInfo` decyduje, co jest na „Dziś”. Błąd był tutaj: funkcja oddawała „nic do pokazania”, a aplikacja brała wtedy ostatni trening z listy.
- `dayGrid` wydzielone z `monthSummary`: jedna funkcja liczy dni dla miesiąca i dla 4 tygodni, więc kalendarze nie mogą się różnić.
- `web/app.js`: `renderHome` i `homeCal` tylko rysują to, co policzyła logika.
