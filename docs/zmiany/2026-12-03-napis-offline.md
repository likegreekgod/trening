# Napis „offline” tylko wtedy, gdy naprawdę nie ma sieci (3.12.2026)

## Zrobione

- Przy starcie z danymi w pamięci telefonu aplikacja od razu pisała „offline – ostatnie dane”, zanim serwer zdążył odpowiedzieć. Damian zobaczył ten napis na iPadzie z włączonym Wi-Fi i nie dało się odróżnić czekania od braku sieci (przycisk „Panel trenera ›” z #227 czekał na świeże dane).
- Teraz `load` (app.js) pokazuje najpierw „wczytuję…”. Po nieudanym `getData`: brak sieci (`TypeError` z `fetch`) = „offline – ostatnie dane”, odpowiedź serwera z błędem = „błąd serwera – ostatnie dane”.
- Testy UI: dwa testy offline czekają na napis zamiast czytać go od razu; nowy test „błąd serwera przy kopii w pamięci”.

## Ustalenia

- Bez zmian w zapisie, kolejce i danych. Napis „gotowe” po udanym `getData` jak dotąd.

## Do nauki

- Zmiana **EKRANU** (jeden napis w `load`), bez danych i bez ram (`tokens.css`, `wyglad.md`).
- Lekcja: komunikat o stanie mówi prawdę dopiero, gdy wiemy, co się stało. „Czekam” i „nie ma sieci” to dwa różne stany, a pomylenie ich utrudnia szukanie błędu.
