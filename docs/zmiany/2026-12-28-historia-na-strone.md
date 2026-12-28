# 28.12.2026 · Historia: „10 na stronę” i puste kg

Zgłoszenie Damiana (zrzut, Bulgarian Split Squat): „W historii nie wiem, czy to na nogę, czy w sumie” i „bez niczego to BW?”.

## Zrobione

- „Ostatnio” i okno „Historia” piszą „10 na stronę”, także zdanie „Bez zmian: …”, tytuł słupków i historia obok ćwiczenia na iPadzie.
- Równe strony to jedna liczba („10 · 10 · 10”), a „L10/P8” widać tylko, gdy strony się różnią.
- Seria bez kg nie ma już samotnego „×”. W Historii stoi pod nią „kg nie wpisane”. Bez dopisku w ćwiczeniach korekcyjnych (K) oraz na minuty i metry, bo tam brak kg jest normalny.
- Pomoc: temat „Lewa i prawa strona” i wpis w „Co nowego”.
- Do sprawdzenia na telefonie: Bulgarian Split Squat → „Ostatnio” → Historia.

## Ustalenia

- Stare serie bez L/P: czy „10” jest na stronę, mówi plan tamtego treningu („10/str”). Tę samą regułę ma tonaż (lib `tonReps`), więc napis i liczenie się zgadzają.
- Puste kg to brak wpisu, a nie masa ciała: maszyny też bywają bez kg. Aplikacja nie zgaduje BW.
- „10 na stronę” i „10” razem to nie jest „Bez zmian” (lib `histBars` porównuje też stronę).
- Wybrany wariant A. Odrzucony B: skrót „10/str.”, krótszy, ale trzeba go znać. Szkic: `/mnt/project-files/historia-na-strone-szkic/`.

## Do nauki

- Rusza **ekran** (`web/app.js`: `topTxt`, `runsTxt`, `kgLab`; jedna linia w `web/app.css`) i **logikę** (`web/lib.js`: `sideRows`, `topReps`). Bez zmian w arkuszu i bez nowych tokenów.
- Dlaczego funkcje dostają plan: w Logu jest sama liczba, a znaczenie („na stronę”) jest w planie. Łączymy oba dopiero przy pokazywaniu, więc stare wpisy zostają nietknięte.
- Napis najlepszej serii powstaje w jednym miejscu (`topTxt`), więc „Ostatnio” i Historia zawsze mówią to samo.
