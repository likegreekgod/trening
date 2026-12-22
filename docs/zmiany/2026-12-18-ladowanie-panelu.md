# 18.12.2026 Żywsze ładowanie panelu trenera

## Zrobione

- Zamiast napisu „Ładowanie…” panel pokazuje szary szkic ekranu, który się wczytuje: „Dziś” (karteczki, kwadraty „Do zrobienia”), listy (Klienci, Kalendarz, Biblioteka, Rozliczenia, Ustawienia), karta klienta (kafle i karty) i okno jednostki. Po kreskach powoli (2,4 s) przesuwa się miękki, ledwo jaśniejszy pas; przy ograniczeniu ruchu stoi.
- Bez napisów pod szkicem; po 15 s sam przycisk „Odśwież stronę”.
- Pasek postępu `#busy` chował się pod górnym paskiem na telefonie (brak `z-index`), więc w czasie ładowania nic się nie ruszało. Teraz leży nad nim i zamiast rosnąć i znikać co 1,2 s (wyglądało to jak mruganie) spokojnie przejeżdża odcinkiem z lewej na prawą w 2,4 s.
- Inicjały trenera w kółku (`#av`) pojawiały się dopiero po wczytaniu danych (pusty biały krąg). Teraz od razu po zalogowaniu.
- Sprawdzić na telefonie: pierwsze wejście do panelu w ciemnym motywie, karta klienta, okno jednostki w Kalendarzu.

## Ustalenia

- Damian 18.12: placeholder ma tylko wizualnie pokazywać ładowanie, bez napisów pod spodem (szkic `/mnt/project-files/ladowanie-panelu-szkic/` miał zdania po 5 i 15 s).
- Damian 18.12: pierwsza wersja pasa (1,6 s, krycie 9%) „mruga zbyt agresywnie”, pytanie o epilepsję. Ryzyko napadu dotyczy błysków częstszych niż 3 na sekundę z dużą zmianą jasności (WCAG 2.3.1); tu jest jedna łagodna zmiana na 2,4 s o kilka procent jasności, więc daleko od progu. Mimo to pas jest wolniejszy i słabszy (krycie 4%, miękkie brzegi).
- Kolory kresek przez `color-mix` z `--ink`, bez nowych tokenów, więc zmiana nie rusza ram.
- Czas samego ładowania zależy od serwera (`trPulpit` czyta cały Log i miejsce na Dysku); pomiar etapów ewentualnie osobnym PR-em.

## Do nauki

- Zmiana EKRANU panelu: `web/trener.js` (funkcja `ldShow` zamiast dziesięciu kopii `'<div class="es">Ładowanie…</div>'`), `web/trener.css` (klasy `.sk`), wpis w `docs/wyglad.md` i przykład w `web/styl.html`.
- „Skeleton screen”: zamiast kręciołka rysujesz zarys tego, co przyjdzie, więc oko od razu wie, gdzie co będzie, a czekanie wydaje się krótsze.
- `z-index` decyduje, co leży na wierzchu. Element `position: fixed` bez `z-index` przegrywa z przyklejonym paskiem, który ma `z-index`, nawet gdy jest wcześniej w HTML.
- Licznik `LDN`: każdy nowy ekran ładowania dostaje numer, a stary zegar sprawdza numer, zanim coś dopisze. To prosty sposób, żeby spóźnione `setTimeout` nie psuło nowego ekranu.
