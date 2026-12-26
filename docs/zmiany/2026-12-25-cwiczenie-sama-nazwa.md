# 25.12.2026 · Ćwiczenie dodane samą nazwą

## Zrobione

- Ćwiczenie dodane do bazy z samą nazwą (Claude, `cwiczenie_dodaj`) jest od razu rozpoznawane. Dostaje grupę wyliczoną z nazwy: zwykle „inne” (I), a np. jerk grupę podrzutu (P).
- Do tej pory taki wiersz wyglądał jak zaślepka z „Uzupełnij listę ćwiczeń”, więc aplikacja go pomijała i traktowała nazwę jak spoza bazy, mimo że zapis się udał.

## Ustalenia

- Zaślepki z menu „Uzupełnij listę ćwiczeń” zostają puste: to lista do uzupełnienia przez trenera, nie ćwiczenia.
- Gdy przy dodawaniu jest partia, alias, film albo inne pole, kolumna `grupa` zostaje pusta i liczy się z nazwy, jak dotąd.

## Do nauki

- Rusza **dane / logikę**: jedna linia w `cwDodaj_` (`apps-script/Instruktaz.gs`). Ekrany i ramy bez zmian.
- Zapis mówił „zapisano”, a odczyt (`exIndex_` z `cwEmpty_`) wiersz pomijał. Dlatego test sprawdza całą drogę: dodaj, a potem znajdź.
