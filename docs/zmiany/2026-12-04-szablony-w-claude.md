# 4.12.2026 · Szablony w Claude

## Zrobione

- Konektor „Siła z Ruchu – trener” w Claude ma dwa nowe narzędzia:
  - `szablony`: lista szablonów z Biblioteki (albo jeden po nazwie) z ćwiczeniami, seriami, powtórzeniami, priorytetem, RPE max, tempem, obwodem, sekcją i uwagami;
  - `szablon_wstaw`: to samo co „Do planu klienta” w panelu. Claude najpierw pokazuje podgląd (tydzień, blok, kod T<n>, kg z historii klienta), a zapisuje dopiero po Twojej zgodzie.
- Nieznana nazwa szablonu = Claude dostaje listę Twoich szablonów i może dopytać.
- Zapis z Claude trafia do zakładki API jako „claude: trSzablonWstaw”.
- Do sprawdzenia: w Claude napisać „wstaw szablon Full body A Ani na czwartek” (z Twoją nazwą szablonu i klientem), sprawdzić podgląd, potwierdzić i zobaczyć jednostkę w Kalendarzu panelu.

## Ustalenia

- Druga część szablonów (wybór Damiana 3.12, „1” = dwa PR-y). Serwer bez zmian poza dopisaniem `trSzablonWstaw` do `TR_MCP_ZAPIS` (dziennik API); logika ta sama co w panelu (`tplPlan_`), więc panel i Claude liczą tydzień i kg tak samo.
- Zapisu szablonu z Claude (z jednostki klienta) nie ma: szablony zapisujesz w panelu (okno jednostki albo Biblioteka). Do dodania, gdy będzie potrzebne.

## Do nauki

- Rusza tylko DANE Claude: `mcp/src/tools.js` (opis narzędzia dla Claude + przekład na funkcję panelu w `run`) i test `mcp/test/tools.test.js`. Ekranów ani ram nie zmienia.
- Lista `ZAPIS` w `tools.js` musi być taka sama jak `TR_MCP_ZAPIS` w `apps-script/Trener.gs` (pilnuje tego test), bo według niej skrypt zapisuje dziennik zmian zrobionych z Claude.
- Po scaleniu GitHub wdraża konektor (Cloudflare) i skrypt; w Claude nowe narzędzia widać po ponownym otwarciu rozmowy.
