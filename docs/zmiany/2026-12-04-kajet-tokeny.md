# Kajet: tokeny (PR 1 z 2) · 4.12.2026

## Zrobione
- `web/tokens.css`: nowe tokeny stylu „kajet” panelu trenera, te same w obu motywach: `--paper`, `--note`, `--note-ink`, `--flag-a`, `--flag-b`, `--flag-ink`, `--board`, `--chalk`, `--chalk-title`, `--chalk-num`, `--chalk-cap`, `--chalk-bad`.
- `docs/wyglad.md`: sekcja „Kajet (panel trenera)” (tabela tokenów i 8 zasad z zatwierdzonego szkicu).
- `web/styl.html`: przykład kartki w jasnym i ciemnym motywie (fiszki, liczby kredą, karteczka) i próbki kolorów.

## Ustalenia
- Szkic zatwierdzał Damian 4.12 (Dziś, Kalendarz, Klienci, karta klienta, Filmy, Biblioteka, Rozliczenia, Ustawienia; komputer, iPad, telefon; recenzja Antigravity zweryfikowana). Ekrany wchodzą w PR 2 razem z zapisem odhaczeń „Do zrobienia” na serwerze i usunięciem listy klientów z menu.
- Kontrast (WCAG 1.4.3): tekst karteczki 11,1:1, fiszki 7,4 i 6,8:1, kreda na tablicy 5,6–11,2:1.
- Nic jeszcze nie używa nowych tokenów, więc ten PR nie zmienia żadnego ekranu.

## Do nauki
- To zmiana **RAM**: `web/tokens.css` (jedno miejsce na kolory dla aplikacji, panelu i pary), `docs/wyglad.md` (zasady) i `web/styl.html` (żywe przykłady). Ekrany i dane bez zmian.
- Dlaczego osobny PR: najpierw ustalamy „słownik” kolorów, potem ekrany tylko z niego korzystają (`var(--paper)`), zamiast wpisywać kolory w wielu miejscach.
- Tokeny kajetu są poza `@media (prefers-color-scheme: dark)`, bo karteczka i fiszki mają wyglądać tak samo w obu motywach.
