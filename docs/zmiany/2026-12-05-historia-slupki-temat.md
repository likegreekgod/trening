# Słupki w oknie „Historia” i ćwiczenie jak temat lekcji · 5.12.2026

## Zrobione
- Okno „Historia” (`openHist`): ćwiczenia bez ciężaru (BW, guma) i na czas / dystans dostały słupki najlepszej serii w każdym z 5 ostatnich treningów, w kolorach świateł wysiłku, z liczbą nad słupkiem i legendą. Gdy wszystkie wartości są równe, zamiast słupków jedno zdanie „Bez zmian: 8 powt. w każdym z 5 treningów” (i „· zawsze lekko”, gdy światło też to samo). Ćwiczenia z ciężarem bez zmian: linia siły jak dotąd.
- `web/lib.js` `histBars` (czysta, z testem): bierze wynik `exHistory`, więc nic nie liczy drugi raz. `web/app.js` `chartReps` rysuje słupki (SVG jak reszta wykresów).
- Zeszyt (`web/zeszyt.css`): otwarte ćwiczenie ma czerwony margines z lewej i podkreśloną nazwę przez całą szerokość (temat lekcji); uwaga trenera z planu jest żółtą karteczką „Od trenera” i stoi nad „Ostatnio”.
- `docs/wyglad.md` zasady 12 i 13 w „Kajet (aplikacja klienta)”, przykład w `web/styl.html`.

## Ustalenia
- Damian 5.12 wybrał nagłówek A z trzech (B ramka wokół nazwy, C dwie linie pod nazwą) i słupki z „Bez zmian” (inne: słupki zawsze, same kropki wysiłku). Szkice: `/mnt/project-files/historia-wykres-szkic/`.
- Słupek = najlepsza seria treningu, nie suma: suma zależy od liczby serii w planie, a najlepsza seria pokazuje postęp tak jak e1RM przy ciężarze. Przy „/str” liczy się słabsza strona (jak w Logu).

## Do nauki
- To zmiana **EKRANU** (okno Historia, nagłówek karty) plus mała **logika** (`histBars`). Ramy (`web/tokens.css`) bez zmian: kolory świateł i karteczki już były tokenami.
- Dlaczego `histBars` w `lib.js`, a nie w `app.js`: czysta funkcja bez DOM da się sprawdzić testem w Node (`tests/lib.test.js`), a rysowanie zostaje w `app.js`.
- Dlaczego „Bez zmian” zamiast pięciu równych słupków: wykres ma coś mówić; pięć identycznych słupków zajmuje miejsce i nic nie dodaje.
- Wygląd zeszytu siedzi tylko w `web/zeszyt.css` (pod `body.zs`), więc styl Pomost w `app.css` prawie się nie zmienił: dostał tylko podpis „Od trenera” w uwadze.
