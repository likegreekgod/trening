# Boje kredą, podpowiedź jako dopisek, przerwa bez nazwy · 5.12.2026

## Zrobione
- Zeszyt (`web/zeszyt.css`): ocena podejścia w bojach (`.lt`) bez czarnej pigułki: obła ramka jak „oceń” w zwykłych ćwiczeniach, kółka świateł kredą, słowo zwykłymi literami.
- Podpowiedź ciężaru pod serią (`.sug`) jako dopisek ołówkiem: kursywa z „↳” na marginesie; kolor strzałki mówi to, co dawniej kreska (w górę / w dół / drop set).
- Przerwa (`restLabel` w `web/app.js`): samo „Przerwa” zamiast „Przerwa · nazwa ćwiczenia”; po ostatniej serii zostaje „Dalej: …”, w obwodzie „Przerwa · przed rundą 2”. Testy przerwy i obwodu poprawione.
- `docs/wyglad.md` zasada 14.

## Ustalenia
- Damian 5.12 wybrał wariant A z trzech (B bez ramki i sam zegar, C z „Teraz: seria 2 z 4”). Szkic: `/mnt/project-files/swiatla-przerwa-szkic/`.
- Para (zakładki w `para.html`) dalej dostaje nazwę ćwiczenia (`embRest`), bo tam widać dwie osoby naraz.

## Do nauki
- Ocena i podpowiedź to zmiana **EKRANU** tylko w CSS (`web/zeszyt.css`), bez dotykania logiki ocen (`sugOly`, `RATE`): ten sam HTML, inny wygląd.
- Napis przerwy to mała zmiana **logiki** w `app.js`: jedna funkcja `restLabel` zamiast długiego wyrażenia w `restTick`, więc łatwiej ją przeczytać i sprawdzić.
- Dlaczego testy się zmieniły: sprawdzały dokładny tekst napisu, a ten tekst świadomie zmieniliśmy.
