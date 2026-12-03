# 3.12.2026 Porównanie dwóch filmów obok siebie (panel, iPad)

PR 2 z planu analizy techniki z filmu (PR 1 = rysowanie, #188). Szkic i wybór wariantu: `/mnt/project-files/film-porownanie-szkic/` (Damian wybrał wariant 1: obok siebie + wybór filmu).

## Zrobione

- Panel → Filmy → film: nowy przycisk „Porównaj” (tylko gdy klient ma inny film tego samego ćwiczenia z 14 dni). Otwiera wybór drugiego filmu: najpierw poprzedni trening („poprzedni”), potem starsze, inne serie tej jednostki („ta jednostka”), na końcu późniejsze. Domyślnie zaznaczony pierwszy.
- „Porównaj obok siebie”: dwa filmy obok siebie na całą szerokość okna (iPad w poziomie i komputer); na iPadzie w pionie jeden nad drugim, ale dwa filmy pionowe (zwykle z telefonu) zawsze obok siebie.
- Wspólny pasek, „‹ klatka / klatka ›”, ¼× ½× 1×, pętla i spacja / strzałki przesuwają oba filmy. Mały pasek pod każdym filmem przesuwa tylko ten film. „Wyrównaj start”: ustaw oba filmy na początku powtórzenia i naciśnij, od tej chwili oba startują razem (kreska na małym pasku).
- „Zamień” zamienia strony, „Zakończ” wraca do zwykłego odtwarzacza.
- Pod filmami tabela: seria, ciężar × powtórzenia, wysiłek (światło), prędkość (gdy seria ma `vbt_ms`), Twoja uwaga.
- Serwer: `trPulpit` → `videos[].vbt` (prędkość serii), nic więcej. Porównanie niczego nie zapisuje.

Do sprawdzenia przez Damiana (iPad): Filmy → film z kilkoma seriami tego samego ćwiczenia → Porównaj → Porównaj obok siebie; odtwarzanie ½× przez kilka powtórzeń (czy filmy się nie rozjeżdżają), klatka po klatce, „Wyrównaj start”, iPad w pionie.

## Ustalenia

- Safari rozjeżdża w czasie dwa filmy puszczone razem (Apple Developer Forums, wątek 657150), więc lewy film prowadzi, a prawy jest poprawiany co klatkę (`requestVideoFrameCallback`, MDN; w razie braku `requestAnimationFrame`), gdy odjedzie o więcej niż ok. 2 klatki (`TL.cmpDrift`). Klatka po klatce ustawia czas w obu filmach, więc jest dokładna.
- Oba filmy bez dźwięku (`muted`): dwa dźwięki z siłowni naraz nic nie dają, a wyciszony film iPad odtwarza bez ograniczeń.
- Kandydaci tylko z `trPulpit.videos` (14 dni, `TR_FILM_DNI`). Starszy film do porównania = osobna zmiana, jeśli będzie potrzebna.
- Odrzucone na razie (szkic): „Nałożone” (sens tylko przy kamerze w tym samym miejscu) i „Tylko tory i liczby”. Rysowanie i pełny ekran w porównaniu też nie w tym PR.
- Wyrównanie startu ręczne; automatyczne z toru sztangi (`sciezka`) możliwe później.

## Do nauki

- Rusza EKRAN (panel → Filmy) i trochę DANYCH: nowy widok w `web/trener.js` (`CMP`, `cmpPickHtml`, `cmpHtml`, `cmpBind`) i style w `web/trener.css`; ram (`web/tokens.css`) nie rusza: kolory filmów to istniejące `--k3` / `--k1`.
- Liczenie bez ekranu (kto jest kandydatem, wspólna oś czasu, rozjazd) jest w `web/lib.js` (`cmpCands`, `cmpRange`, `cmpDrift`), bo tam da się to sprawdzić testem w Node bez przeglądarki (`tests/lib.test.js`).
- Serwer (`apps-script/Trener.gs`) dostał tylko jedno pole `vbt` w liście filmów; po scaleniu wdraża się sam (workflow Apps Script).
- Test w przeglądarce (`tests/trener.test.js`, „porównanie dwóch filmów”) klika jak trener i sprawdza, że klatka, mały pasek i „Wyrównaj start” ustawiają oba filmy na właściwych chwilach.
