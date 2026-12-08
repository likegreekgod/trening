# 5.12.2026: obwódka podpowiedzi przy ? i „⋯” nie wychodzi za ekran

## Zrobione

- Podpowiedź „Pomoc pod ?” obrysowuje przycisk ? w górnym pasku. Obwódka (`.tipring`, 3 px + 3 px odstępu) leżała na zewnątrz 44-pikselowego pola przycisku, a przycisk stoi przy krawędzi (margines −10 px z prawej, −14 px z góry). Na iPadzie i telefonie była ucięta z prawej i z góry (zrzut Damiana z iPada).
- Teraz przy ? obwódka to kółko wokół samego znaku (w środku pola 44 px), a przy „⋯” (podpowiedź „Tryb skupienia”, ten sam układ) obwódka jest w środku przycisku. Pozostałe podpowiedzi (✓, kamera, dzień w pasku) bez zmian.
- Panel trenera nie ma podpowiedzi z obwódką, więc nic tam nie zmieniono.

## Do nauki

- Zmiana jednego **ekranu** (podpowiedzi w aplikacji klienta), bez ram (`tokens.css`, `wyglad.md`) i bez danych.
- Plik: `web/app.css`, trzy reguły pod `.tipring`. `outline` rysuje się poza elementem i nie zajmuje miejsca, więc łatwo „wylewa się” za krawędź; ujemny `outline-offset` albo obwódka na mniejszym elemencie w środku trzyma ją w polu przycisku.
- Test: `tests/ui.test.js`, „podpowiedź w górnym pasku (tel / ipad / ipad-poziomo)”: liczy brzegi obwódki (prostokąt + grubość + odstęp) i sprawdza, że są w ekranie i w pasku; przed poprawką wychodziło −7 px z góry i do samej krawędzi z prawej.
