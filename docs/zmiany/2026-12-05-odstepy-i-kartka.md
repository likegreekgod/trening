# 5.12.2026 · Odstępy, przełożenie kartki i poprawki zeszytu

## Zrobione

- Jedna skala odstępów `--s1…--s5` (4 · 8 · 12 · 16 · 24 px) w `web/tokens.css` i reguły kajetu w `web/zeszyt.css` („ODSTĘPY”): treść 16 px od brzegu, strona 16 · linia · 16, karteczka 24 / 16, paski i przyciski pod listą 24, w środku strony 12 / 8 / 4.
- Przełożenie kartki przy zmianie zakładki w dolnym menu (wariant D „podniesienie”) i fiszki menu: dół przy krawędzi ekranu, wybrana rośnie, poprzednia zsuwa się w dół, napisy na tej samej wysokości (`web/zeszyt.css` „Przełożenie kartki”, `web/app.js` w `render`).
- Poprawki ze zrzutu Damiana (12:49): „zrobiona ✓” bez łamania (twarda spacja), 8 px między rzędami nagłówka (RPE / RIR nie dotyka liczb), mniejsza przerwa nad „Ćwiczenie n z m”, blok tytułu ćwiczenia (nazwa · 8 · recepta · 12 · „Ostatnio”), ptaszek niżej w kwadracie.
- Nazwa ćwiczenia na tablicy (ciemny motyw) białą kredą `--chalk` jak tekst.
- Test UI „Dolne menu: przełożenie kartki w obie strony, bez ruchu przy reduced-motion”.

## Ustalenia

- Damian 5.12: zasada odstępów zatwierdzona na szkicu (`/mnt/project-files/odstepy-szkic/`); nazwa ćwiczenia „Biała kreda jak tekst”; fiszki „Tak to już super wygląda”; kartka: wariant D „podniesienie” (A obrót 3D „dziwna”, B przesunięcie „zbyt proste”, C i E źle wyglądały na długich stronach).
- Zasady w `docs/wyglad.md`: „Odstępy (5.12)”, „Przełożenie kartki (5.12)”, punkt 9 kajetu aplikacji.

## Do nauki

- Rusza RAMY (`web/tokens.css`, `docs/wyglad.md`), dlatego najpierw był szkic i zgoda Damiana, a dopiero potem PR. Ekrany zmieniają się tylko przez `web/zeszyt.css`; `web/app.js` dostał jedynie wywołanie animacji przy kliknięciu w menu.
- View Transitions (MDN: `Document.startViewTransition`): przeglądarka robi zdjęcie starej strony, wywołuje funkcję, która rysuje nową, i animuje oba zdjęcia przez pseudoelementy `::view-transition-old/new(nazwa)`. Nazwy (`view-transition-name`) nadaje CSS: `page` dla strony, `f-…` dla każdej fiszki. Kierunek przekazuje atrybut `html[data-flip]`, zdejmowany po `finished`.
- Przeglądarka bez tej funkcji (starsze Safari) i ustawienie „ogranicz ruch” = zwykła zmiana bez animacji; logika zakładek się nie zmienia.
- Skala odstępów: zamiast wpisywać „na oko” 10, 14, 18 px, każdy odstęp to jeden z pięciu tokenów. Gdy coś „nie gra”, sprawdza się, który stopień skali powinien tam być.
