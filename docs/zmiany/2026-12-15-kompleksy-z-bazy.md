# 15.12.2026 Kompleksy „A + B” z ćwiczeń z bazy

## Zrobione

- Jedna czysta funkcja `exComplex_` (Code.gs) rozkłada nazwę z planu na składowe: cała nazwa w bazie (nazwa, alias) = ta pozycja, jak dotąd („Front Squat + Back Squat”, „Power Clean Into Front Squat”); inaczej nazwa z „ + ” (spacje wokół plusa) to kompleks, a każda składowa dopasowuje się jak pojedyncze ćwiczenie (`exFind_`). Korzystają z niej `exInfo_` (aplikacja: filmy „Jak wykonać” i partie wszystkich składowych), `computeParts_`, `trCwiczenia_` (Biblioteka → bez filmu) i Claude.
- Aplikacja klienta już wcześniej pokazywała filmy składowych „Clean + Front Squat” i liczyła partie z sumy składowych, bez ponownego importu. Nowe: grupa kompleksu z pierwszej składowej, gdy ta ma grupę wpisaną w bazie (plan ma pierwszeństwo, bez wpisu grupa jak dotąd z nazwy).
- Ostrzeżenia `exWarn_` (Instruktaz.gs): składowa spoza bazy daje „kompleks „X”: składowa „Y” spoza bazy, więc bez filmu i partii; najbliższe w bazie: …”, w `unknown` pole `skladowa`. Wcześniej jedna rozpoznana część wystarczała i nikt nie dostawał uwagi. Działa w `zmien_plan` / `dodaj_cwiczenie` (`trPlanNames_`) i w treningu prowadzonym (`ledExOne_`).
- Podgląd `wczytaj_plan` (`trPlanPodglad`) ma nowe uwagi o nazwach i składowych spoza bazy (`planUnknown_`, każda nazwa raz, najwyżej 15). Kompleks ze wszystkimi składowymi w bazie przechodzi bez uwag.
- Claude `cwiczenia` z q będącym kompleksem (`cwKompleks_`): `kompleks: tak`, `rozpoznany` (wszystkie składowe w bazie), `partie` (suma) i `skladowe` (nazwa w bazie, wynik, film, partie, grupa albo `w_bazie: nie` z propozycjami). Opisy narzędzi `cwiczenia` i `wczytaj_plan` mówią, jak zapisać kompleks.
- Przy okazji: `web/trener.css` pasek postępu szkieletu (`.ld.sk-pg b`) na `var(--t-2)`, bo test „czasy ruchu” był czerwony na `main` po #271.

## Ustalenia

- Damian zaakceptował plan 15.12. Seria kompleksu liczy się jako 1 seria do każdej partii składowych (jak dotąd), nie według powtórzeń składowej.
- Separator tylko „ + ” ze spacjami; w bazie nie ma nazw z „+” bez spacji. e1RM i ciężar zostają pod pełną nazwą kompleksu.
- Do decyzji Damiana (bez zmian w bazie w tym PR): w „Hip Clean + Slow Pull do hip (pauza) + Clean z hip + Clean” części „Slow Pull do hip (pauza)” i „Clean z hip” są spoza bazy (propozycje: „Clean Pull To Hip” / „Slow Clean Pull” i „Hip Clean”), więc alias albo nowe ćwiczenie.

## Do nauki

- Zmiana DANYCH / logiki: `apps-script/Code.gs` (`exComplex_`, `exInfo_`), `Instruktaz.gs` (`cwKompleks_`, `exWarn_`, `planUnknown_`), `Trener.gs`, `Prowadzony.gs` i `mcp/src/tools.js` (opis i odpowiedź). Ekranów i ram nie rusza.
- Lekcja: ta sama reguła („co to za ćwiczenie”) była napisana dwa razy (`exInfo_` i `trCwiczenia_`), a trzecie miejsce (`cwSzukaj_`) jej nie znało, stąd różne odpowiedzi aplikacji i Claude. Jedna funkcja, którą wołają wszyscy, usuwa takie rozjazdy.
- Testy: `tests/code.test.js` „kompleks „A + B” z ćwiczeń z bazy” na prawdziwej bazie z `Cwiczenia.gs`, `mcp/test/tools.test.js` (odpowiedź `cwiczenia`).
