# 30.11.2026 – wyraźniejsze „Dodaj ćwiczenie” we własnym treningu

## Zrobione

- Klienci we własnym treningu nie zauważali dodawania ćwiczenia: był tylko szary, przerywany „+ ćwiczenie” pod ostatnią kartą (wyglądał jak „+ rozgrzewka”), w trybie skupienia dopiero na kroku podsumowania, w „⋯” wcale.
- Pod listą karta `.addx` „＋ Dodaj ćwiczenie” w kolorze akcentu z dopiskiem (obrys i jasne tło, nie wypełniona, żeby „Zakończ i zapisz” zostało jedynym przyciskiem głównym). Id `own-add` (własny trening → `openOwn`) i `ed-add` (edycja klienta w jednostce trenera → `openAdd`) bez zmian.
- „⋯” jednostki: pierwsza pozycja „Dodaj ćwiczenie” (`#u-add`); „⋯” pokazuje się też przy jednym ćwiczeniu, gdy można dodać.
- Tryb skupienia: „＋ Ćwiczenie” (`#fx-add`) na każdym kroku, między „‹” a „Następne”, także u klienta (wcześniej tylko w „Prowadź”), w obrysie akcentu.
- Jedna reguła w `addKind(s0, open)` ('own' / 'edit' / ''), przycisk `addBtn`, akcja `addGo`; zapis bez zmian.
- Trening z trenerem (P) u klienta: bez „Dodaj ćwiczenie” (klient tylko dopisuje serie, PR #189).

## Ustalenia

- Wzorzec jak w Hevy / Strong: szeroki przycisk pod listą ćwiczeń. Pływający „+” (FAB) odrzucony: zasłaniałby ✓ serii i pasek przerwy, w trybie skupienia dublowałby dolny pasek.
- Link na karcie „Dziś” odrzucony (Damian wybrał wariant 1): karta znika po pierwszej serii.
