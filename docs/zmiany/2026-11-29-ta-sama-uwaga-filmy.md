# 29.11.2026 · Ta sama uwaga do kilku filmów

## Zrobione

- Panel → Filmy, pod komentarzem filmu:
  - Główna droga (Damian komentuje filmy po kolei): przy następnym filmie z pustym polem karta „Seria N ma już uwagę” z treścią i przyciskiem „↺ Ten sam błąd: wstaw tę uwagę” (`#kf-likebox`, `komLike`: najbliższa wcześniejsza skomentowana seria), potem „Zapisz”.
  - „Zapisz też do innych serii”: pigułki z innymi seriami tego samego ćwiczenia z filmem w tej jednostce (klient, tydzień, jednostka, numer ćwiczenia jak w id wiersza Logu; `komSibs`). Domyślnie nic nie jest zaznaczone (trener nie widział jeszcze kolejnych filmów); zaznacza, gdy już je obejrzał. Seria z komentarzem ma dopisek „ma komentarz · dopisze”. Przycisk „Zapisz do N filmów”.
  - „↺ Jak w serii N” (`komLike`): wstawia uwagę z najbliższej wcześniejszej skomentowanej serii (bez linii z chwilą).
  - „Twoje ostatnie uwagi do <ćwiczenie>” (`komRecent`): do 6 linii z Twoich komentarzy z 14 dni do tego ćwiczenia (każdy klient), bez linii z chwilą i bez tych, które już są w polu; dotknięcie dopisuje linię. Bez nowej zakładki w arkuszu.
- Serwer: `trKomentarzFilm(id, week, day, order, set, text, also)`: ta seria dostaje cały tekst, serie z `also` tylko część bez linii z chwilą (czysta `komWspolna_`), dopisaną pod dotychczasowym komentarzem (czysta `komDopisz_`; ta sama uwaga już jest = bez zmian). Seria spoza Logu = błąd przed zapisem. Bez `also` jak dotąd.
- Aplikacja klienta → Trener i karta „Trener skomentował”: ta sama uwaga przy kilku seriach jednego ćwiczenia w jednostce = jedna pozycja „Hang Snatch · serie 1–3” (lib `notesMerge`, `komShared`, `setsRange`), przyciski filmów „▶ 1 / ▶ 2 / ▶ 3”, chwila z numerem serii („▶ s.2 · 0:01,2”) otwiera film swojej serii; licznik komentarzy liczy ją raz. Odpowiedź klienta zapisuje się przy pierwszej serii.
- Claude: `komentarz_filmu` z opcjonalnym `refy` (inne filmy tego samego klienta) → `also`; odpowiedź `takze` z tekstem każdej serii.
- Mail po komentarzu: `komPierwsze_` usuwa też chwile z dziesiątymi („0:03,5”). Ta sama uwaga w kilku seriach już wcześniej szła w mailu raz (to samo pierwsze zdanie w jednostce).

Do sprawdzenia: Filmy → trzy filmy jednego ćwiczenia, uwaga z chwilą przy jednym, „Zapisz do 3 filmów”; u klienta zakładka Trener; w Claude „ta sama uwaga do serii 1–3”.

## Ustalenia

- Kopiujemy pełny tekst do każdej serii, a nie odnośnik „jak w serii 1”: arkusz, podgląd dla Claude, odtwarzacz filmu u klienta i panel mają komplet przy każdym filmie. Scalanie robi tylko widok klienta.
- Linia z chwilą filmu nie przechodzi do innych filmów (w innym filmie ta chwila wypada gdzie indziej).
- Grupa = ten sam numer ćwiczenia w jednostce; to samo ćwiczenie pod dwoma numerami to dwie grupy.
