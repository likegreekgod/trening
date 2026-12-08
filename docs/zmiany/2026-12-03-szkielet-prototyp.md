# 3.12.2026 · Szkielet ruchu przy filmie (PR 4a analizy filmu, prototyp)

Wersja robocza (draft) do zgody Damiana: zmienia blokadę obcych skryptów panelu (CSP, niżej). Podstawa: raport `szkielet-badanie` z 2.12.

## Zrobione

- Panel → Filmy → odtwarzacz: przycisk **„Szkielet”** obok „Rysuj”. Pierwsze dotknięcie otwiera sekcję „Szkielet: kąt kolana i tułowia” pod filmem i od razu liczy; kolejne pokazuje albo chowa szkielet na filmie.
- Liczy **MediaPipe Pose Landmarker (full), delegat CPU, tryb VIDEO, 2D** w przeglądarce trenera (`web/szkielet.js`, `SZK`). Film nie wychodzi z urządzenia, punkty zostają w pamięci strony (`SKL` w `trener.js`), nic nie idzie na serwer. Krótki film (do 12 s) liczy się cały, dłuższy od bieżącej chwili, najwyżej 10 s (`SZK.MAX_S`), co 1/30 s.
- Na filmie: bark–biodro–kolano–kostka–stopa strony bliżej kamery (wybór „Lewa / Prawa”, domyślnie po widoczności punktów), przerywany pion przez biodro, liczby w rogu obrazu. Punkt niepewny (widoczność < 0,5) = czerwona przerywana linia i bez kąta.
- Pod filmem dwa wykresy: **kąt kolana** (180° = prosta noga) i **tułów od pionu**, kreska „teraz”, dotknięcie albo przeciągnięcie = ta chwila filmu. „Najniżej”: dół każdego powtórzenia (minimum kąta kolana z histerezą 25°), dotknięcie przewija film.
- **„Przesuń punkt”**: w zatrzymanej klatce rysikiem (albo palcem, myszą) przeciąga się punkt, np. biodro schowane za talerzem; kąt w tej klatce liczy się od nowa, punkt robi się niebieski, „Usuń poprawki (n)”. Palec obok punktu dalej przewija i powiększa film.
- **„Wstaw do komentarza”**: do pola komentarza trafia linia z chwilą, np. „0:03,4 kolano 51°, tułów 42° od pionu (szkielet)”. Gdy w tej wizycie policzono już inną serię tego ćwiczenia tego klienta, dopisek „seria 1 najniżej: kolano 92°”. Zapis zwykłym „Zapisz” (`trKomentarzFilm`), klient widzi linię jak każdy komentarz z chwilą.
- Pod wykresami czas liczenia (ms na klatkę, wczytanie modelu), żeby od razu było widać, jak szybki jest iPad.
- Pliki MediaPipe (24 MB) **poza repozytorium**: `tools/mp-pobierz.js` (`npm run mp`) pobiera je do `web/mp/` z przypiętą wersją (`@mediapipe/tasks-vision` 1.2.3, model `float16/1`) i skrótem SHA-256; robi to publikacja (`pages.yml`) i testy (`testy.yml`). Licencja Apache 2.0, `web/mp/README.md`.
- Testy: `tests/lib.test.js` (kąty z syntetycznej sylwetki, strona bliżej kamery, poprawka punktu, wygładzenie, „najniżej”, linia komentarza), `tests/trener.test.js` (prawdziwy model pod CSP panelu na syntetycznym filmie przysiadu z boku `tests/fixtures/przysiad.webm`, generator `tests/fixtures/przysiad-film.js`; film bez człowieka = komunikat). Na filmie syntetycznym: dół przysiadu 51° przy prawdziwych 54°, stanie 161° przy 166°, ok. 50 ms na klatkę w przeglądarce testowej.

## Ustalenia

- **CSP panelu: `'wasm-unsafe-eval'` w `script-src` (`web/trener.html`)**. Bez tego przeglądarka nie uruchomi WebAssembly. Pozwala tylko kompilować wasm, nie włącza `eval` ani skryptów z innych adresów; skrypty dalej tylko z tej strony. Aplikacja klienta (`index.html`) bez zmian. Wymaga zgody Damiana przed scaleniem.
- Pliki modelu nie w repo: repo nie rośnie o 24 MB przy każdej aktualizacji modelu, a publikacja pobiera dokładnie te same bajty (skrót). Odrzucone: pliki w repo (ciężkie, publiczne repo), CDN (zasada „bez obcych adresów”, CSP).
- Delegat **CPU**, nie GPU: GPU w Safari na iOS dawał złe wyniki (issue MediaPipe 6142). Model **full** (lite gorzej trzyma sylwetkę, heavy 31 MB).
- Bez zapisu punktów na serwer (dane o ciele, RODO), bez oceny „dobrze / źle”, bez aplikacji klienta. Wynik idzie do klienta tylko słowami w komentarzu, po decyzji trenera.
- Liczby z jednej kamery mylą się o 10–20° (Turner i in. 2026: kolano w przysiadzie RMSE ≈ 17,6°): napis pod wykresami mówi, żeby porównywać serie z tego samego kadru.
- Rwanie: fazy dalej z toru sztangi (`track()`), szkielet tylko orientacyjnie.
- Test 8.12 na nagraniu przysiadu z boku (cudzy film, tylko lokalnie): nogi trzymane we wszystkich fazach, oba powtórzenia znalezione, dół kolano 60°; bark zasłonięty talerzem → model stawia go przy ramieniu, tułów 27–30° zamiast ok. 40–45° na oko. Dlatego pod wykresami dopisek „przesuń bark”, gdy talerz go zasłania.
- 8.12 przejęte przez wątek szkieletu (PR zastępuje #224): wciągnięty `main`; chwila do „Wstaw do komentarza” z bieżącego odtwarzacza (`$('#pvv')`), bo odtwarzacz bywa rysowany od nowa (np. zmiana rozmiaru okna wraca film na 0:00, znane z `main`).

## Do sprawdzenia przez Damiana (iPad)

Film przysiadu z boku, 60 kl./s, cała sylwetka w kadrze, kamera na wysokości bioder: Filmy → film → „Szkielet”. Sprawdź: czy szkielet trzyma się nóg w dole przysiadu, czy dół na wykresie wypada tam, gdzie widzisz najniższą pozycję, ile ms na klatkę pokazuje iPad i ile trwa liczenie (cel < 30 s), czy „Przesuń punkt” rysikiem działa bez przewijania filmu, czy „Wstaw do komentarza” daje sensowną linię. Instrukcja: `/mnt/project-files/szkielet-prototyp/test-na-prawdziwym-filmie.md`.

## Do nauki

- **Ramy (CSP)**: jedna linijka w `web/trener.html` zmienia, co przeglądarka pozwala uruchomić. Dlatego PR jest roboczy: zmianę bezpieczeństwa zatwierdza człowiek.
- **Dane / logika**: kąty to czyste funkcje w `web/lib.js` (`TL.pose*`), bo dają się sprawdzić w Node bez przeglądarki (`tests/lib.test.js`). Ekran tylko je rysuje.
- **Ekran**: `web/szkielet.js` (model i rysowanie na płótnie, osobno od `trener.js`, bo aplikacja klienta go nie potrzebuje), `web/trener.js` (sekcja pod filmem, `szkBind`), `web/trener.css` (wykresy).
- **Duże pliki poza repo**: `tools/mp-pobierz.js` + skrót SHA-256 = „przypięta zależność” bez npm w stronie. Ten sam wzorzec przyda się przy innych modelach.
