# 3.12.2026 · Autozapis szkiców w panelu trenera

## Zrobione

- Panel trenera sam zachowuje niezapisany tekst i zmiany w polach: komentarz do sesji, komentarz i „Twoje wnioski” przy filmie, zamknięcie bloku (wnioski i „dla klienta”), „Edytuj” w zakładce Plan, „Następny blok” (wskazówki i gotowy szkic AI, który kosztuje) oraz edytor jednostki w oknie Kalendarza i siatki Planu.
- Pod polem dopisek „✓ Szkic zachowany w tej karcie · 15:52”. Po odświeżeniu strony (albo gdy iPad sam przeładuje kartę) tekst wraca do pola z paskiem „Przywrócono niezapisany komentarz … · Odrzuć szkic”. Sesja ze szkicem otwiera się sama, a film ze szkicem ma na liście znacznik „szkic” i jest wybrany jako pierwszy.
- Edytor jednostki: okno po odświeżeniu się zamyka, więc nad Kalendarzem (i siatką Planu) jest pasek „Niezapisane zmiany jednostki … · Wróć do edycji / Odrzuć”. Gdy plan tej jednostki zmienił się w międzyczasie (inne urządzenie, Claude), szkic jest odrzucany z komunikatem, żeby nie nadpisać nowszego planu.
- Szkic znika po „Zapisz”, „Anuluj”, „Odrzuć szkic”, po zamknięciu karty przeglądarki, przy wylogowaniu i po 24 h.
- Do sprawdzenia: na iPadzie napisać komentarz do sesji, odświeżyć stronę (albo przełączyć się na kilka aplikacji i wrócić), tekst ma wrócić z paskiem; to samo z „✎ Edytuj” jednostki w Kalendarzu.

## Ustalenia

- Szkice tylko w `sessionStorage` tej karty (wybór Damiana 3.12, karta decyzji): przetrwają odświeżenie i wyrzucenie karty z pamięci, a znikają po zamknięciu karty. Zasada panelu „bez danych klientów w `localStorage`” zostaje. Odrzucone: `localStorage` na 3 dni (zmieniałoby zasadę) i samo pytanie przed zamknięciem strony (`beforeunload`), bo Safari na iPhonie i iPadzie go nie pokazuje (Apple Developer Forums, wątek 744732; caniuse „beforeunload”). Dlatego zapis idzie w czasie pisania i co 1,5 s.
- Poza zakresem: nazwa sesji (krótki tekst), zasady AI, szablony, czat próbny asystenta, ustawienia klienta i „Cofnij” w edytorze (drugi pomysł z przeglądu Antigravity, na później).
- Przejście na inny ekran panelu dalej zamyka edytor jednostki bez pytania (jak dotąd); szkic chroni przed odświeżeniem, nie przed własnym „Anuluj”.

## Do nauki

- Rusza tylko EKRAN panelu i małą część DANYCH przeglądarki: `web/trener.js` (moduł na końcu pliku: `DR_KINDS` mówi, które obiekty stanu pól zapisać; `drSync` porównuje i zapisuje, `drLoad` wkłada szkice z powrotem po zalogowaniu), `web/trener.css` (dopisek `.dft`, pasek `.rst`).
- Czyste funkcje bez ekranu w `web/lib.js` (`draftMerge`, `draftPrune`, `draftText`), bo da się je sprawdzić testem w Node (`tests/lib.test.js`); zachowanie na prawdziwej stronie sprawdza `tests/trener.test.js` („autozapis szkiców”: pisanie, odświeżenie, odrzucenie, zapis, edytor jednostki, wylogowanie).
- Ram (`web/tokens.css`) nie zmienia: nowe części używają istniejących tokenów; wpis w `docs/wyglad.md` i przykład w `web/styl.html`, bo każda nowa część wyglądu ma tam swoje miejsce.
- Bez zmian w `apps-script/`, więc bez wdrażania skryptu; po scaleniu zmiana trafia na stronę przez GitHub Pages.
