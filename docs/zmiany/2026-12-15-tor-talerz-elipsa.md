# Tor sztangi: talerz z jednego dotknięcia, sam start i koniec (15.12.2026)

## Zrobione
- **Koniec toru sam:** `track` (web/vbt.js) kończy na upuszczeniu sztangi (spadek > 2 m/s z przyspieszeniem bliskim swobodnemu po ruchu w górę ≥ 30 cm; spadanie odcięte, lib `trackEnd`), gdy sztanga stoi 1,5 s po ruchu i gdy talerz zgubiony (średnia różnica jasności na piksel > max(30, 3 × pierwsze 8 klatek) przez 3 klatki). Wzorzec talerza nie uczy się już tła przy słabym dopasowaniu (powód dryfu toru w sufit).
- **Start sam:** lib `trackTrim` przycina bezruch przed pierwszym ruchem (≥ 2 cm, z zapasem 0,2 s). Suwak to teraz „Klatka przed startem”, nie musi być dokładnie.
- **Talerz z jednego dotknięcia:** dotknięcie środka → lib `plateFind` (48 promieni, krawędzie, losowanie RANSAC + dopasowanie stożkowej najmniejszymi kwadratami `ellipseFit`, wspinaczka po kontraście na obwodzie). Na kadrze elipsa, „+” i uchwyt; przeciągnięcie „+” przesuwa, uchwyt albo brzeg zmienia rozmiar (`plateBind`, `plateDraw` w vbt.js, wspólne dla aplikacji i panelu). Brak krawędzi = drugie dotknięcie na brzegu jak dawniej.
- **Kąt kamery z elipsy:** `plateView`: skala z dłuższej osi (450 mm), kąt = acos(krótsza ÷ dłuższa); przód–tył ÷ cos od 20° do 60° (poniżej 20° błąd dopasowania udaje kąt, powyżej 60° ostrzeżenie bez poprawki).
- Podpowiedź po analizie mówi, od kiedy liczony start i dlaczego tor się skończył (`trackEndTxt`).

## Ustalenia
- Damian 15.12: wszystko w jednym PR (karta decyzji).
- Na prawdziwym kadrze (czarny talerz na czarnej podłodze, biały pierścień napisów) szukanie brzegu łapie czasem pierścień napisów zamiast brzegu: dlatego elipsę zawsze widać i da się ją poprawić palcem przed „Analizuj”. Do strojenia potrzebny oryginalny film.

## Do nauki
- Zmiana rusza **dane / logikę** (`web/lib.js`: czyste funkcje z testami w `tests/lib.test.js`) i **ekran** w dwóch miejscach naraz, bo wybór talerza jest wspólny w `web/vbt.js` (aplikacja `vbtStage` w `app.js`, panel `torBind` w `trener.js`). Ram (`tokens.css`) nie rusza.
- Śledzenie ma teraz „bezpieczniki” jak pętla w programie: warunek końca sprawdzany co klatkę (`trackEnd`) zamiast stałych 20 s.
- Elipsa = okrąg widziany z ukosa; ten sam wzór, którym liczy się kąt, poprawia tor przód–tył.
