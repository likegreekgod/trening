# 5.12.2026 – rogi w ramce

## Zrobione
- Pasek ciężaru pod serią (−5 / −2,5 / +2,5 / +5) i pasek „Rozgrzewka” z „Wstaw (n)” mają róg ramki dopasowany do obłych przycisków w środku (28 px zamiast 14 / 22), więc łuki idą równo.
- Test czytelności (`tests/a11y.js`, aplikacja i panel) sprawdza teraz także rogi: element blisko rogu ramki (odstęp ≤ 8 px) musi mieć róg ≈ róg ramki − odstęp. Pomiar 11 ekranów panelu i ekranów aplikacji znalazł tylko te dwa miejsca.
- Sprawdź na telefonie: Trening → seria → pasek kg pod nią; ćwiczenie A z rozgrzewką → pasek „Rozgrzewka”.

## Ustalenia
- Inspiracja: rolka o zagnieżdżonych rogach („róg w środku = róg ramki − odstęp”, przy dużym odstępie nie obowiązuje).
- Obłe przyciski kajetu zostają obłe; poprawiamy ramkę (pół przycisku + odstęp), nie przyciski.
- Okno „⋯” i panel boczny na iPadzie (odstęp 14–16 px) zostają bez zmian, bo przy takim odstępie rogi oko widzi osobno.

## Do nauki
- Zmiana rusza RAMY tylko jako zasada w `docs/wyglad.md` („Zaokrąglenia i odstępy”); tokenów w `web/tokens.css` nie zmienia (wartość liczona z `--h`).
- EKRAN: dwie linijki w `web/zeszyt.css` (kajet aplikacji klienta), bez zmian w `app.js`.
- Test: `tests/a11y.js` to wspólne sprawdzenie ekranów, więc jedna nowa reguła pilnuje od razu aplikacji, panelu i strony „Pierwsze kroki”.
