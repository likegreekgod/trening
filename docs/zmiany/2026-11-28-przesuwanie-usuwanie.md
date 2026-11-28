# 2026-11-28 · Przesuwanie między tygodniami, kopiowanie i usuwanie jednostki (panel i Claude)

## Zrobione

- Przesunięcie niezrobionej jednostki na dzień innego tygodnia kalendarza (kalendarz tydzień i miesiąc, siatka bloku, pole dnia w oknie, Claude `przesun`): numer tygodnia planu wynika z daty (`weekForDate_`: tydzień, w którym klient ma już jednostki w tym tygodniu kalendarza, inaczej ± 1 tydzień planu na 7 dni od dotychczasowej daty). Zajęty kod dnia = następny numer (A → A2, `freeDay_`), blok z tygodnia docelowego.
- Zmiana tygodnia zawsze z potwierdzeniem: `trPrzesun` bez `confirm` zwraca `{ask}` i nic nie zapisuje; panel pokazuje „Przenieś / Anuluj” (`KMSG.ask`, `[data-kmok]` / `[data-kmno]`, też w oknie jednostki `.kwmsg`), Claude dostaje „wymaga_potwierdzenia” i woła ponownie z `potwierdz: true`.
- Jednostka z jakimkolwiek wpisem w Logu zostaje w swoim tygodniu (id serii ma numer tygodnia); w obrębie tygodnia przesuwa się jak dotąd. Prowadzonych (P…) nie przesuwa się.
- Usuwanie: okno jednostki w panelu „Usuń z planu” (dwa dotknięcia, `kDel`) i Claude `usun_jednostke` → `trUsunJednostke` (czysta `trDelUnit_`): tylko niezrobiona jednostka trenera bez wpisów w Logu, razem z ćwiczeniami dodanymi przez klienta.
- Przy przeniesieniu można podać kod, który jednostka ma dostać, jeśli wolny (`m.as`, w Claude `kod`): „Cofnij” w kartach wraca do dawnego kodu (A2 → A).
- Claude: `kopiuj` → `trKopiuj` (jak Shift + przeciągnięcie, „+ Tydzień”, „Kopiuj tydzień…”).
- W siatce przeciągnięcie do innego tygodnia bez Shift = przeniesienie z pytaniem (dawniej komunikat „przytrzymaj Shift”).
- Do sprawdzenia: panel → Kalendarz → Miesiąc: przeciągnąć jednostkę klienta testowego na następny tydzień → pytanie → Przenieś; w arkuszu Plan zmienia się `tydzien` / `jednostka` / `data`, u klienta w aplikacji jednostka w nowym tygodniu. Usunąć zbędną kopię z okna jednostki.

## Ustalenia

- „Tydzień wynika z daty” tylko przy przenoszeniu do innego tygodnia kalendarza i tylko bez wpisów w Logu; numer tygodnia dalej jest w id serii (bez zmiany formatu).
- Odcisk `z_pliku` zostaje przy przeniesionej jednostce, więc ponowny import pliku nie odtworzy jej w starym tygodniu (`unitChanged_`).
- Usuwanie bez cofania, więc tylko z potwierdzeniem (dwa dotknięcia, w Claude na wyraźne „usuń”).
