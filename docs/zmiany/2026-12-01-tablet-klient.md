# 1.12.2026 · Klient na tablecie: tryb skupienia w trzech kolumnach

## Zrobione
- Układ tabletu `body.tl` (dotąd tylko „Prowadź”) działa też u klienta i w „Widoku klienta”: tablet ≥ 768 px, zakładka Trening, tryb skupienia (`tlOn` bez `LIVE`). Widok listy i telefon bez zmian.
- Prawa kolumna (`tlDraw`): na górze wykres siły ćwiczenia z ostatnich 8 treningów (`tlChart`, `chartLine`; e1RM, w bojach i w PROSTYM najcięższa seria, zaokrąglenie 0,5 kg jak „szac. maks.”), pod nim „Ostatnio”, potem „Od trenera” (`tlCoach`: ostatni komentarz trenera do tego ćwiczenia z `coachNotes`) i „Jak wykonać” (`#tr-how` naciska ▶ w karcie: film, kilka filmów albo zdjęcia z opisem).
- Lewa kolumna (tylko poziom ≥ 1000 px): karta postępu jednostki `tlDay` (lib `todayInfo`: zrobione serie z planu, pasek, ile zostało, następne).
- Karta „Od klienta” (dyspozycja, ból z 3 dni) zostaje tylko w „Prowadź”.

## Ustalenia
- Damian 30.11: opcja 1 z trzech (tryb skupienia w kolumnach); pierwszy szkic był „ubogi”, więc doszły wykres siły, uwaga trenera i postęp jednostki. Szkic: `/mnt/project-files/tablet-klient/v2/`.
- Następny PR: Postęp → „Pulpit” na tablecie (kafle, siła, kalendarz miesiąca, tonaż, wykonanie, rekordy na jednym ekranie).
