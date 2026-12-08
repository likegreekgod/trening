# 4.12.2026 · Stan połączenia i wersja (PR 1 przeglądu UX z 3.12)

Przegląd: `/mnt/project-files/przeglad-ux-3-12/raport.md` (uwagi U2, U3, U4, U13, U19, U24), szkic zaakceptowany 3.12.

## Zrobione

- **Napis w górnym pasku** (`setSync(stan)`, `syncLabel`): zamiast „GOTOWE” / „ZAPISANO ✓” wielkimi literami (wyglądały jak przycisk) jest „● 18:42” (godzina ostatniego połączenia z serwerem; na iPadzie „● Na bieżąco · 18:42”). Ostrzeżenia są pigułką: „⚠ 2 zapisy czekają”, „⚠ Bez sieci · dane z 18:40” (gdy telefon wie, że nie ma sieci), „⚠ Brak połączenia · dane z 18:40” (sieć jest, serwer nie odpowiada), „⚠ Błąd serwera · dane z 18:40”. Godzina danych z serwera leży w `sa_<klucz>`, więc po otwarciu bez sieci też jest znana. Nieudane samo odświeżanie (co 20 / 30 s) też pokazuje ostrzeżenie, zamiast milczeć.
- **Okno „Połączenie”** (`openConn`): dotknięcie napisu mówi jednym zdaniem, co się dzieje, ile zapisów czeka, z której godziny są dane i która to wersja, z „Spróbuj teraz” / „Odśwież teraz” (`syncTry`, wspólne z „⋯ → Odśwież dane”).
- **Nowa wersja aplikacji** (`sw.js`, `nvDraw`, `swApply`): nowy service worker już nie podmienia aplikacji po cichu, tylko czeka. Aplikacja pokazuje nad dolnym menu pasek „Jest nowa wersja aplikacji · Odśwież · ✕” (schowany przy otwartej klawiaturze). Gdy klient go zamknie albo nie zauważy, nowa wersja wchodzi sama przy następnym otwarciu aplikacji. Panel trenera bierze nową wersję `sw.js` od razu (nie ma trybu offline).
- **Numer wersji** na końcu Pomocy i w oknie „Połączenie” (z service workera, `swVer`; lokalnie „dev”).
- **„Prowadź”: seria zapisana przez klienta** (`kSets`, `freshMark`): po odświeżeniu seria z `autor` = klient, której wcześniej nie było, ma obwódkę akcentu i dopisek „↓ Ania · zapisane u siebie 18:42” do następnego rysowania.
- **Panel**: w menu dwie godziny, „odświeżone 23:58” (ostatnie pobranie pulpitu, też samo odświeżanie co 60 s) i „podsumowania z 06:10 · przelicz”. Przy „Frekwencji” znak ? do tematu pomocy (Antigravity UX-22).
- Pomoc klienta: temat „Bez zasięgu” opisuje napis i pasek nowej wersji, „Co nowego” z 4.12.
- Testy: „napis stanu …” (godzina, kolejka bez sieci, okno, seria klienta w „Prowadź”), „nowa publikacja dociera” (pasek, klawiatura, „Odśwież”, samo wejście przy następnym otwarciu, numer wersji w Pomocy), „nowa publikacja po starym sw.js …” (przejście), w panelu dwie godziny i ? przy Frekwencji.

Do sprawdzenia na telefonie: wyłączyć Wi‑Fi i dane, zapisać serię (pigułka), dotknąć napisu; po następnej publikacji zobaczyć pasek „Jest nowa wersja”.

## Ustalenia

- Wzorzec „prompt for reload” (Workbox, „Handling service worker updates”): `skipWaiting` dopiero po „Odśwież” (`{t: 'skip'}`), przeładowanie na `controllerchange`. Zwykłe przeładowanie strony nie włącza czekającej wersji, dlatego aplikacja przy starcie, gdy wersja czeka od poprzedniej wizyty, włącza ją sama (najwyżej raz na minutę, `sw_go` w `sessionStorage`).
- Przejście: znacznik `sw-prompt` w pamięci nowej wersji. Gdy działa starsza wersja bez znacznika (sprzed tego PR), nowa wchodzi od razu jak dawniej, bo stara aplikacja nie umie pokazać paska.
- „Bez sieci” tylko przy `navigator.onLine === false`; `true` nie gwarantuje połączenia (MDN), więc wtedy „Brak połączenia”.
- Godzina przy kropce = ostatnie udane połączenie (także zapis serii), godzina „dane z” = ostatnie pobranie planu i serii (`getData`).

## Do nauki

- To zmiana **EKRANU i trochę logiki**, bez danych w arkuszu: `web/app.js` (napis, okno, pasek wersji, seria klienta), `web/app.css` (wygląd), `web/index.html` (napis to teraz przycisk), `web/trener.js` + `trener.html` + `trener.css` (dwie godziny, ?).
- `web/sw.js` to osobny program w przeglądarce, który trzyma pliki aplikacji w telefonie. Zmiana w nim działa dopiero od następnej publikacji, dlatego jest kod „przejścia” ze starej wersji.
- Nowa część wyglądu (pigułka stanu, pasek wersji) ma wpis w `docs/wyglad.md` i przykład w `web/styl.html`, ale nie zmienia tokenów w `web/tokens.css`, więc to nie są nowe RAMY.
