# Testy: jedna poprawka dat w testach zmian w jednostce (2.12.2026)

## Zrobione
- Usunięte 2 linie `p.clock.install(…2026-12-01…)` w testach „Zmiany w jednostce” (`tests/ui.test.js`), dopisane w #209. Te same testy naprawił #207 (daty planu `EDDAY` liczone od dzisiejszego dnia), więc na `main` były dwie poprawki tego samego.

## Ustalenia
- Zostaje poprawka z #207: daty w danych testowych liczone od dziś, a nie stały zegar.

## Do nauki
- Zmiana tylko w testach, bez RAM, EKRANU i DANYCH.
- Lekcja: test, który bierze „dziś” z prawdziwego zegara, a ma w danych stałe daty, kiedyś zacznie padać sam (tu 2.12). Dane albo zegar w teście muszą iść razem.
