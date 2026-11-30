# 30.11.2026 · Prywatne wnioski trenera przy filmach

## Zrobione

- Panel → Filmy, okno filmu: pod komentarzem dla klienta ramka „🔒 Twoje wnioski · tylko Ty” (`pnBox` / `pnBind`, stan `PN` w pamięci strony) z własnym „Zapisz wnioski” → `trWnioskiFilm(id, tydzień, jednostka, nr, seria, tekst)` zapisuje `Log.notatka_trenera` tej serii (pusty = usuń, `TR_WN_MAX` 2000 znaków). Przyciski „+” z wcześniejszych wniosków tego klienta do tego ćwiczenia (`pnRecent`). `trPulpit.videos[].pn`.
- To ta sama kolumna co „🔒 tylko ja” w „Prowadź” i wnioski przy „Wgraj z komputera”, więc wszystko zbiera się w jednym miejscu.
- Karta klienta → Bloki: karta „🔒 Twoje wnioski” nad „Następny blok” (`wnCard`, `wnGroups`, zakres `WNA`: bieżący blok / wszystkie), pogrupowana po ćwiczeniach, najnowsze na górze, z datą, serią, kg × powt. i linkiem do filmu.
- „✦ Szkic AI” następnego bloku (`trPlanCtx_`) dostaje wnioski z bloku (do 12 ćwiczeń × 4 wpisy).
- Serwer: `trWnioski(id, {od, cwiczenie})` (czysta `wnioski_` z testem).
- Claude (MCP): `wnioski` {id, cwiczenie?, od? („wszystko” = cała historia; puste = od początku bieżącego bloku)} i `wnioski_filmu` {ref, tekst} (zapis, w `ZAPIS` / `TR_MCP_ZAPIS`); `filmy` pokazuje `wnioski_trenera`.
- Do sprawdzenia: Filmy → film → „Zapisz wnioski”, potem karta klienta → Bloki; w Claude „pokaż moje wnioski Jakuba”.

## Ustalenia

- Bezpieczeństwo: `notatka_trenera` nie wychodzi do klienta. `getData` kończy się `liveView_(d, LIVE_)`, który poza trybem trenera usuwa kolumnę, a asystent AI klienta czyta dane tylko przez `liveView_(clientData_(…), false)`. Test pilnuje obu miejsc oraz tego, że `trWnioski` / `trWnioskiFilm` są tylko w `TR_FNS`. Podgląd dla Claude (Drive) jej nie zawiera.
- Osobne pole i osobny przycisk zamiast przełącznika „dla klienta / tylko ja” w jednym polu: trudniej przez pomyłkę wysłać klientowi prywatną uwagę.
- Film przypięty do złej serii (np. podrzut nagrany przy serii rwania) to błąd danych: panel pokazuje ćwiczenie serii, do której klient dodał film.
