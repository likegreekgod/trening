# 5.12.2026 · Pasek dni nie wskakuje w tryb skupienia

## Zrobione

- Nagranie Damiana (telefon, Chrome, tryb skupienia, po odświeżeniu): między kartką „Od trenera” a ćwiczeniem pojawiał się pasek dni z innym tygodniem (np. „Blok B1 · tydz. bloku 1 · 28.09–04.10” przy treningu z 04.12), a przy przesunięciu palcem odjeżdżał razem z kartą.
- Przyczyna: w trybie skupienia pasek jest schowany (`fx-off` = `display:none`), więc taśma dni ma szerokość 0. Gdy przyszło zdarzenie przewijania, `settle` w `bindWeekBar` liczył „środek” taśmy na 0, brał pierwszy dzień taśmy (najstarszy tydzień) i rysował pasek od nowa jako nowy element, już bez `fx-off`.
- Naprawa: `settle` nic nie robi, gdy taśma jest schowana (`clientWidth` = 0). Test UI „Tryb skupienia: schowany pasek dni nie wraca i nie zmienia tygodnia”.

## Do nauki

- Rusza tylko logikę jednego ekranu (Trening, `web/app.js`, `bindWeekBar`); ram (`web/tokens.css`, `docs/wyglad.md`) ani danych nie rusza.
- Lekcja: element z `display:none` ma szerokość i położenie 0. Kod, który coś mierzy (`clientWidth`, `offsetLeft`), musi najpierw sprawdzić, czy element w ogóle widać (MDN: `HTMLElement.offsetParent` / `clientWidth` dla `display:none` = 0).
- Test odtwarza nagranie: dane z jednostką w późniejszym tygodniu (taśma zaczyna się wcześniej), tryb skupienia, sprawdza, że paska nie widać i tydzień się nie zmienił.
