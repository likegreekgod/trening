# 30.12 „Prowadź”: czytelne liczby w pasku (ciemny motyw)

## Zrobione
- W „Prowadź” w ciemnym motywie Czas / Serie / Tonaż miały kolor kredy `--chalk-num` na bursztynowym pasku (kontrast 1,3:1). Teraz mają `--bar-ink`, jak reszta paska (8,3:1). Ekran klienta bez zmian.
- Nowy test „Czytelność „Prowadź””: Trening, Plan i Postęp, jasny i ciemny, telefon i iPad. Dotychczasowy test czytelności sprawdzał tylko aplikację klienta.

## Ustalenia
- Damian 30.12: z trzech opcji wybrał samą poprawkę liczb z testem. Bursztynowy pasek zostaje, bo mówi trenerowi, że prowadzi klienta.

## Do nauki
- Warstwa: EKRAN (`web/zeszyt.css`, jedna reguła). Ramy (`web/tokens.css`) i dane bez zmian.
- Przyczyna: `app.css` zmienia kolor paska w „Prowadź” (`body.live`), a późniejszy `zeszyt.css` ustawiał kolor liczb dla każdego paska i wygrywał. `:not(.live)` wyłącza go tam, gdzie tło jest inne.
- Kolor tekstu i kolor tła to para: gdy zmienia się jedno, trzeba sprawdzić drugie.
