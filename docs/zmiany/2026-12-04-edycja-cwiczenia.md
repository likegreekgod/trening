# 4.12.2026 · Poprawki w „⋯” i bezpieczne zakończenie (PR 2 przeglądu UX z 3.12)

Przegląd: `/mnt/project-files/przeglad-ux-3-12/raport.md` (U1, U7, U14, U20, U22) i potwierdzone uwagi Antigravity (UX-02, UX-07, UX-08). Szkic zaakceptowany 3.12.

## Zrobione

- **„⋯ → Popraw zapisane serie”** (`fixRows`, `fixOn`, `fixOff`): pierwsza pozycja „⋯” karty, gdy ćwiczenie ma zapisane serie. Karta się rozwija, pola zapisanych serii dostają przerywaną ramkę (`.card.fix`), nad seriami pasek `.fixb` „Dotknij liczby, zmiana zapisze się od razu · Gotowe”. Zapis bez zmian (od razu po zmianie liczby). Seria trenera w treningu z trenerem (`.lk`) bez ramki. Samo odświeżanie czeka, gdy tryb jest włączony (`arBusy`).
- **„⋯ → Zmień plan…”** w „Prowadź” (`data-mplan` → `openTPlan`): to samo okno co „✎ zmień plan” w recepcie, który zostaje.
- **„Zakończ i zapisz” przy niezapisanych seriach** (`unsavedLeft`, `endWarn`, `endUnarm`, `unitGo`): pierwsze dotknięcie pokazuje kartę `.s-warn` z listą („Wykroki: 2 z 3 serii”) i „Wróć do: …”, przycisk zmienia się na „Zakończ mimo to”; drugie dotknięcie zapisuje. Liczą się tylko serie z planu (bez dodatkowych wierszy, bez pominiętych ćwiczeń); poprawka zapisanej jednostki bez pytania.
- **„Wstecz” na Androidzie** (`SH_BACK`, `sheetNudge`): okno z wpisanym albo wybranym czymś po pierwszym „wstecz” zostaje, drgnie i mówi „„Wstecz” jeszcze raz zamknie je bez zapisu”; drugie zamyka. Okno bez zmian zamyka się od razu jak dawniej.
- **Dystans w zwiniętej karcie** (UX-02): `foldSum` liczy tonaż tylko z powtórzeń, a dystans jako metry („2 z 2 serii · 40 m” zamiast „2400 kg”); pole metrów ma `aria-label` „metry”.
- **„− seria w planie / + seria w planie”** w „Prowadź” (U7), żeby nie myliło się z „+ seria (n)” klienta.
- **„Panel trenera” w „⋯” jednostki** (`coachDev`, `#u-panel`; U14): na urządzeniu trenera i w „Moim treningu”, nie w „Prowadź” ani „Widoku klienta”. Przycisk w zakładce Trener zostaje.
- **Notatka trenera przed pierwszą serią** (UX-07; `TNP`, `lnHasSet`, `lnSend`, `tnFlush`): pod polem „Zapisze się razem z pierwszą serią”, „Zapisz” odkłada notatkę („Czeka ✓”), a zapis pierwszej serii wysyła ją sama, zawsze po `logSet` (online po odpowiedzi, offline za serią w kolejce).
- **Boje w podpowiedziach** (UX-08): nowa podpowiedź `boj` przy „oceń” pierwszego boju (w bojach nie ma ✓), w ekranie powitalnym zdanie o „oceń”.
- Pomoc: „Jak zapisać serię” i „Koniec treningu” z nowymi zdaniami, „Co nowego” z 4.12. `docs/wyglad.md` „Poprawki i bezpieczne zakończenie”, przykład w `web/styl.html`.
- Testy: „PR 2 przeglądu UX …” (dwa: „Prowadź” z poprawką, „Zmień plan…”, notatką i „Zakończ”; klient z dystansem, „Panel trenera” i „wstecz”).

Do sprawdzenia na telefonie: „⋯ → Popraw zapisane serie” na zapisanym ćwiczeniu; „Zakończ” z niezapisaną serią; na Androidzie komentarz z tekstem i gest „wstecz” dwa razy.

## Ustalenia

- Okienek `confirm()` nie używamy (Safari w aplikacji z ekranu głównego ich nie pokazuje); drugie dotknięcie jak w „Wyczyść trening” i „Usuń”.
- „Wstecz” przy zmianach: wzorzec z dokładaniem wpisu historii po `popstate` (MDN `History.pushState`, `popstate`); przeglądarka nie pozwala zablokować samego gestu, więc ostrzeżenie zużywa jeden wpis historii.
- Notatka trenera nie idzie razem z serią w jednym zapytaniu: `liveNote` szuka wiersza serii w Logu, więc musi dojść po `logSet` (serwer bez zmian).

## Do nauki

- To zmiana **EKRANU**, bez danych w arkuszu i bez zmian na serwerze: `web/app.js` (nowe wejścia w „⋯”, ostrzeżenie przy „Zakończ”, „wstecz”, notatka, foldSum), `web/app.css` (ramka, pasek, karta ostrzeżenia), `web/pomoc.json` (teksty).
- Nowe części wyglądu (`.fixb`, `.s-warn`) mają wpis w `docs/wyglad.md` i przykład w `web/styl.html`, ale używają istniejących tokenów, więc to nie są nowe RAMY.
- Jedno wejście zamiast nowych przycisków: poprawka zapisu działała już wcześniej (zmiana liczby = zapis), brakowało tylko miejsca, w którym się jej szuka.
