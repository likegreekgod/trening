# 28.11.2026 – baza ćwiczeń w Claude: szukanie, propozycje, aliasy

## Zrobione

- Nowe narzędzie `cwiczenia` w konektorze (tylko odczyt): szuka w zakładce Ćwiczenia po polsku i angielsku, skrótach (OHP, RDL, DB) i z literówkami. Wynik: nazwa w bazie, aliasy, grupa (R / P / CR / CP / PS / I; `grupa_z_nazwy`, gdy w bazie pusta), partie, czy jest film, wynik 0–1 i alias, po którym trafiło. Wynik ≥ 0,97 = tak samo rozpozna aplikacja (`exFind_`), niżej to tylko propozycje. Bez frazy: cała baza (nazwa + aliasy) po 100 na stronę.
- `prowadzony_start`, `prowadzony_cwiczenie` i `zmien_plan`: nazwa spoza bazy dalej się zapisuje, ale ostrzeżenie podaje 3 najbliższe ćwiczenia z bazy (pole `nie_w_bazie`).
- `zmien_plan` ma nowe pole `cwiczenie` (inne ćwiczenie pod tym numerem; z „kolejne_tygodnie” też w dalszych tygodniach). Przy zmianie nazwy grupa i zamienniki z planu się czyszczą, bo dotyczyły starego ćwiczenia. Dotąd narzędzie nie zmieniało nazw.
- `cwiczenie_alias`: dopisuje alias w kolumnie `aliasy` (bez nowej kolumny). Alias innego ćwiczenia = odmowa.
- `cwiczenie_dodaj`: nowy wiersz w zakładce Ćwiczenia (nazwa, aliasy, grupa, partie, film); zaślepka z „Uzupełnij listę ćwiczeń” o tej nazwie zostaje wypełniona. Nieznana partia = ostrzeżenie.
- Oba zapisy trafiają do zakładki API jako „claude: trCwAlias / trCwDodaj”.
- Baza w repo: `Press` dostał aliasy „Overhead Press” i „OHP” (w arkuszu po „Wczytaj bazę ćwiczeń” albo przez `cwiczenie_alias`).

Do sprawdzenia: w Claude „znajdź w bazie OHP”, „wyciskanie stjąc”; „dodaj alias … do …”, potem w arkuszu kolumna aliasy i zakładka API.

## Ustalenia

- Szukanie liczy serwer (Apps Script), nie pośrednik: ta sama baza i to samo dopasowanie co aplikacja, a do Claude idzie tylko wynik.
- `zmien_plan` nie zamienia nazwy na nazwę z bazy (zostaje to, co wpisał trener, bo klient ją widzi); `prowadzony_*` jak dotąd zamienia dokładny alias na nazwę z bazy.
