# 1.12.2026 · Naprawy z przeglądu spójności (PR 1 z 8)

## Zrobione
- B1, pole kg na wąskim telefonie: przy szerokości < 400 px wiersz serii `.set` ma węższe przerwy (3 px), mniejsze cyfry (20 px) i pierwszeństwo kolumny kg (`minmax(0,1.15fr)`), więc „102,5” i „8–12” mieszczą się przy 360, 375 i 390 px w PROSTYM i PRO. Przy 320 px dalej ucina (rzadki ekran, bez zmiany).
- B2, panel w jasnym motywie: „Wyloguj” i pozostałe przyciski-linki w lewym menu znów są jasne (`aside button.lnk` wygrywa z ogólnym `button.lnk`, który od 27.11 malował je kolorem tła menu).
- B3, panel → Klienci na iPadzie w pionie: do 1100 px lista klientów to karty (jak na telefonie), więc przyciski nie wychodzą poza tabelę. Formularze `.fr` w jednej kolumnie dalej tylko do 760 px.
- P2, panel → Dziś na tablecie i telefonie: „Dziś trenują” na górze, potem Skrzynka, karta „Od asystenta AI” niżej (`.dz .asy{order:2}`).
- B4, test Pulpitu w Postępie: stała data (19.11) zamiast dzisiejszej, bo w dniach 1–7 miesiąca trening sprzed 7 dni wypadał z bieżącego miesiąca i test padał.
- B5, tryb skupienia na tablecie 768–999 px: w pasku kroków numer stoi obok nazwy, nazwa ma całą szerokość i łamie się w dwóch liniach zamiast „Przysia…”.
- B6, „Widok klienta”: pasek ma własny niebieski token `--view-bar` (jasny `#2a5ea8`, ciemny `#2c5590`; kontrast białego tekstu 6,4:1 i 7,5:1), więc nie myli się z bursztynowym paskiem „Prowadź”.
- D2, cele dotyku w „Prowadź”: „✕ Wyjdź”, „✎ zmień plan” i przełączniki `.seg2` mają 44 px wysokości.
- W5, znacznik rozwijania: „Ćwiczenia” w Planie, ściągawka, tabele pod wykresami i „Wszystkie zdobyte” przy odznakach mają ten sam szewron co karty ćwiczeń (obraca się po otwarciu) zamiast trójkąta przeglądarki albo niczego.
- W8, drobne usterki składu: etykieta przerwy w dwóch liniach („Przerwa · Przysiad tylny” zamiast „PRZERWA · PRZ…”), „Tempo nie wyszło” w oknie „⋯” w jednej linii (dopisek łamie się pod spodem), data w Planie „WT · GRU” w jednej linii, rekord „69 kg · 24.11” w jednej linii.
- T1, słowo „trening” u klienta: komunikaty i napisy, które klient widzi, mówią „trening” (`unitWord(klient, trener)` w `app.js`): „Ten trening jest zrobiony — jego dnia nie zmienisz.”, „Przesunięto 2 treningi.”, „otwórz trening i dotknij ▶”, Postęp → „Treningi z planu”, „Podsumowanie treningu” i „Zakończ i zapisz trening” także w PRO. Trener w „Prowadź” dalej widzi „jednostkę”, jak w panelu i arkuszu.

## Ustalenia
- Damian 1.12: kolejność z przeglądu „1. Naprawy, fundament, instrukcje”: PR 1 naprawy i PR 2 testy w CI od razu, potem wspólne części ze szkicem, pomoc klienta, panel, iPad, pomoc trenera, porządki w plikach. Raport: Claude Doc „Przegląd spójności i instrukcji (po #195)”, kopia `/mnt/project-files/przeglad-v195/` (poza repo).
- Numeracja serii „S1” (PRO) i „1” (PROSTY) zostaje do PR 3 (wspólne części), bo to decyzja o wyglądzie.
- Pomiar pola kg był w Chromium; przed uznaniem B1 za zamknięte sprawdzić na prawdziwym iPhonie SE / mini.
- Kolejny PR: testy UI przy każdym PR zmieniającym `web/` i automatyczny test kontrastu, celów dotyku i czcionek dla aplikacji i panelu.
