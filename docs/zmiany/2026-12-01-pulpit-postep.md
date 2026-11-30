# 1.12.2026 · Postęp → Pulpit na tablecie

## Zrobione
- Na ekranie ≥ 1000 px (iPad w poziomie, komputer) Postęp ma pierwszą zakładkę „Pulpit” i otwiera się na niej (`PULPIT_MQ`, `pulpitCards`). Telefon i tablet w pionie bez zmian (Tydzień); obrót do pionu wraca na Tydzień.
- Kafle `.pd-k`: passa (lib `monthSummary` `streak`, ta sama co ekran „Dziś”), ten tydzień (treningi z planu albo serie), siła (wybrane ćwiczenie z Siły albo pierwsze A; PROSTY najcięższa seria), tonaż tygodnia wobec śr. 4 tyg. (PROSTY: serie w tygodniu).
- Siatka `.pd-g` z kart innych zakładek (wspólna `bodyOf` w `renderPostep`): Siła (z wyborem ćwiczenia), Kalendarz miesiąca (dotknięcie dnia jak w Miesiącu), Tonaż tygodniowy, Wykonanie i Rekordy tygodnia; zawsze bieżący tydzień i miesiąc, tabele danych schowane.

## Ustalenia
- Damian 30.11 („Postęp wydaje się ubogi”), szkic `/mnt/project-files/tablet-klient/v2/d-postep-pulpit-*`; PR 1 = #194 (tryb skupienia).
