# Test autozapisu: pisanie dopiero po wczytaniu filmu (3.12.2026)

## Zrobione

- Po scaleniu #230 „Testy” na `main` padły na teście „panel: autozapis szkiców…” (#228): czekanie 30 s na szkic komentarza do filmu w `sessionStorage`. Lokalnie 9 z 9 przebiegów przechodzi, a test na gałęzi #230 przeszedł z tym samym kodem.
- Przyczyna: film pobiera się w tle (`filmLoad` → `redraw`), a po wczytaniu okno komentarza rysuje się od nowa (`komFilmDraw`). W wolnym CI tekst trafiał w pole, które za chwilę znikało, więc nie trafiał do szkicu. Test czeka teraz na wczytany film (`#kf-ins` aktywne), zanim zacznie pisać: po kliknięciu filmu i po odświeżeniu.

## Ustalenia

- Bez zmian w kodzie panelu. Samo odświeżanie z #230 nie dotyczy ekranu Filmy (`trArView` zwraca tam pusty widok).

## Do nauki

- Zmiana tylko w **testach**, bez ram, ekranu i danych.
- Lekcja: gdy ekran przerysowuje się po czymś, co przychodzi z sieci, test musi czekać na znak „już przyszło”, a nie tylko na samo pole. Inaczej pod obciążeniem raz na kilka przebiegów pisze w pole, które zaraz zniknie.
