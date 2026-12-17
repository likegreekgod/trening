# 2026-12-17 · Lista przed publikacją w Google Play i App Store

## Zrobione

- `docs/sklepy.md`: lista, co sprawdzić i zrobić, zanim aplikacja trafi do Google Play i App Store (decyzje na start, domena, prywatność i dane o zdrowiu, zgoda na AI, konto demo, prawo UE, płatności, limity kosztów, technika). Punkty oznaczone [TERAZ] / [START] / [KOD] / [DAMIAN], ze źródłami.
- `docs/stan.md` → „Później”: odsyłacz do listy.

## Ustalenia

- Rekomendacja: najpierw tylko Android (TWA, ta sama strona), iPhone dalej z ekranu początkowego.
- Własna domena warto przed sklepem: Android wymaga `/.well-known/assetlinks.json` w katalogu głównym domeny, a późniejsza zmiana adresu czyści pamięć telefonów klientów.

## Do nauki

- Zmiana tylko w dokumentacji (`docs/`), bez ram, ekranu i danych: nic się nie publikuje, testy jej nie dotyczą.
- Każdy punkt [KOD] z listy to przyszły osobny PR, zwykle w warstwie „dane” (serwer: zgoda na AI, prośba o usunięcie) albo „ekran” (pierwszy ekran z kodem).
- Domena to „ramy” całej aplikacji w innym sensie: zmienia adres, CSP, `sw.js` i linki klientów naraz, dlatego wymaga planu.
