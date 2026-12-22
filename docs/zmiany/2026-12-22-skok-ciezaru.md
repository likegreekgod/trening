# 22.12.2026 · Skok ciężaru do wyboru

## Zrobione

- Pod ciężarem w pasku − / + i na pełnym ekranie EMOM jest przycisk „skok 2,5 kg ▾”. Otwiera okno „Skok ciężaru”: 0,25 / 0,5 / 1 / 1,25 / 2,5 / 5 kg. Wybór zamyka okno i działa od razu.
- W pasku wewnętrzne przyciski zmieniają ciężar o jeden skok, zewnętrzne o dwa. W EMOM jeden skok.
- Jeden skok domyślny dla wszystkich ćwiczeń i wyjątki przy pojedynczych ćwiczeniach (wybór Damiana). Domyślny ustawia się w „⋯” treningu → „Skok ciężaru” albo w oknie przy ćwiczeniu po wybraniu „Wszystkie”. „Wróć do domyślnego” kasuje wyjątek.
- Pamięć w telefonie: `skok_<klucz>`, klucz „*” = domyślny, reszta po nazwie ćwiczenia (w „Prowadź” osobno dla każdego klienta). Bez wyboru 2,5 kg, więc nic się nie zmienia.
- Znika ukryte przytrzymanie ±2,5 = ±1 kg: zastępuje je widoczny wybór skoku.
- „Talerze”: małe talerzyki 1 / 0,5 / 0,25 kg na stronę, żeby dało się rozpisać np. 101 kg.
- Pomoc: wpis w „Co nowego”.

## Ustalenia

- Skok zmienia tylko przyciski. Podpowiedź po ocenie w bojach, „Zaplanuj następną” i rozgrzewka liczą dalej co 2,5 kg. Domyślny skok w Bibliotece, który zmieni też podpowiedzi, to następny PR.
- Skok to suma obu stron sztangi (1 kg = po 0,5 kg na stronę).
- Wybór nie przenosi się między telefonem i iPadem.

## Do nauki

- Rusza **ekran** (`web/app.js`: `stepFor`, `openStep`, `placeStep`; `web/app.css`) i małą **logikę** (`web/lib.js`: `STEPS`, `stepPick`, `stepKg`, `PLATES`). Bez arkusza i bez nowych tokenów.
- Dwa miejsca (pasek i EMOM) biorą skok z jednej funkcji `stepFor(ex)`, więc nie mogą się rozjechać.
- `stepKg` zaokrągla do 0,01, bo komputer liczy ułamki niedokładnie (0,1 + 0,2 = 0,30000000000000004).
