# 26.12.2026: koniec treningu z misiem i poziomami, widoczny zapis i stare dane

## Zrobione

- Okno „Trening zrobiony” otwiera się od razu po „Zakończ i zapisz” i pokazuje, czy trener już ma trening („Wysyłam do trenera…” → „Trener ma Twój trening · 17:31”, bez sieci „czeka w telefonie”). Drugie dotknięcie przycisku nic nie robi. W „Prowadź” i przy poprawce zapisanego treningu przycisk mówi „Zapisuję…”.
- W oknie jest miś. Ruch zależy od treningu: przysiad, martwy ciąg, wyciskanie, wiosłowanie albo guma (gdy korekcja to ponad połowa serii). Przy nowym poziomie, rekordzie albo całym tygodniu planu potem tańczy. W „Prowadź” misia nie ma.
- Poziomy 1–100: trening 100 pkt, cały tydzień planu 50, dzień z rekordem 50. Kolejny poziom kosztuje 100, 110, 120 … pkt. Nowa forma misia co 5 poziomów, na razie do 50 (wyżej zostaje „Mistrz”, formy 55–100 dojdą).
- Miś też przy pierwszym wczytywaniu planu (bez danych w telefonie).
- Porównanie z poprzednim razem słowami zamiast „▼ 53 min”.
- Stare dane: pasek ruchu pod nagłówkiem i fiszka „Pokazuję dane z wczoraj, 21:40”, potem „Dane są już aktualne”.
- Do sprawdzenia na prawdziwym iPhonie i Androidzie: płynność, miś bez sieci, brak prostokąta wokół rysunku.

## Ustalenia

- Punkty liczą się w telefonie z całej historii, bez nowej kolumny w arkuszu: każdy telefon pokazuje to samo, a klient z historią nie zaczyna od zera. Treningi wczytane z innej aplikacji się nie liczą.
- Nic za kilogramy, serie i RPE, a rekord ponad sufit z planu nie daje punktów: nikt nie ma dokładać dla misia.
- Poziom nie spada: najwyższy wynik zostaje w pamięci telefonu (`pet_<klucz>`).
- Pliki misia (66 filmów, ok. 12 MB, i 66 rysunków, ok. 2 MB) nie są w `SHELL`. Telefon pobiera rysunki tylko bieżącej formy, a film przy pierwszym odtworzeniu. Osobna pamięć `zwierzaki-1` zostaje po nowej wersji aplikacji.
- MP4, nie animowany WebP: przy tej samej jakości ok. 5 razy mniej. Film idzie do odtwarzacza jako blob, bo Safari pyta o film kawałkami, a service worker oddaje z pamięci tylko cały plik.
- Damian 26.12: „Nie podoba mi się, że jest białe tło”. Miś jest wycięty z kartki: film ma maskę w dolnej połowie, a płótno w `zwierzak.js` składa klatki (jeden plik działa na iPhonie i Androidzie). Wybór zwierzaka i wyłącznik dla klienta: osobno.
- `AGENTS.md` sekcja 5: w `web/img/` dopuszczony MP4 z rysunkiem WebP o tej samej nazwie.

## Do nauki

- Ekran i dane, bez ram: `tokens.css` się nie zmienia, nową część opisuje `docs/wyglad.md`.
- `web/zwierzak.js` tylko pokazuje rysunek i film. Ile punktów i jaki ruch, liczą czyste funkcje w `web/lib.js` (`petPoints`, `petLevel`, `petMoves`), więc regułę da się sprawdzić testem bez przeglądarki.
- Okno przed odpowiedzią serwera to „optymistyczny interfejs”: zapis i tak czeka bezpiecznie w kolejce. Ważne, żeby napis mówił prawdę: „Trener ma” dopiero po odpowiedzi.
