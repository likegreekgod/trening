# Napis stanu: cel dotyku co najmniej 44 px · 4.12.2026

## Zrobione
- `web/app.css`: `.sync` ma `min-width:44px`.

## Ustalenia
- Po scaleniu #245 testy na `main` padły (18 testów, wszystkie z tym samym powodem: „cel 43×44: sync … ● Na bieżąco ·”). Napis stanu pokazuje godzinę („● 21:11”), a przy wąskich cyfrach przycisk miał 43 px szerokości. Test czytelności liczy cel dotyku, więc wynik zależał od godziny uruchomienia testów, nie od zmiany w PR-ze.

## Do nauki
- Tylko **ekran** (styl aplikacji klienta, `web/app.css`), bez ram i danych.
- Lekcja: element, którego treść zmienia się sama (godzina, licznik), potrzebuje minimalnego rozmiaru, inaczej test „raz przechodzi, raz nie”.
