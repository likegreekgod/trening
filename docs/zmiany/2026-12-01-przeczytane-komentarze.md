# 1.12.2026 · „Przeczytane” komentarze trenera na każdym urządzeniu

## Zrobione
- Zgłoszenie: komentarze trenera „ciągle wiszą” u klientów jako nowe („Trener skomentował”, kropka na „Trener”).
- Przyczyna: przeczytane komentarze były zapisane tylko w pamięci jednej przeglądarki (`localStorage` `cn_<klucz>`). Na iPhonie aplikacja z ekranu głównego ma inną pamięć niż Safari, a link z maila po komentarzu (`&t=trener`) otwiera się w Safari: klient czytał komentarz w Safari, a w aplikacji z ikony dalej widział go jako nowy. To samo przy drugim urządzeniu (iPad) i po wyczyszczeniu danych przeglądarki.
- Teraz lista przeczytanych leży też w arkuszu: Klienci AB `kom_czytane` (tekst JSON z kluczami komentarzy, `KL_KOM_CZYT`). Nowa akcja `readNotes` (tylko `API_FNS`, czyste `knList_` / `knMerge_` z testem), `getData` zwraca ją w `cfg.cnRead`. Aplikacja łączy pamięć telefonu z listą z serwera (`cnSeen`) i po każdym oznaczeniu wysyła pełną listę (`cnMark` → `cnPush`), tylko gdy serwer czegoś nie zna. Przy otwarciu aplikacja raz wysyła przeczytane sprzed tej zmiany.
- Odpowiedź na komentarz („↩ Odpowiedz” → Wyślij) i obejrzenie filmu z komentarza (▶) też oznaczają go jako przeczytany (`cnRead`; uwaga scalona „serie 1–3” cała). Karta zostaje na ekranie do następnego rysowania, żeby nie znikała spod palca.
- Poprawka przy okazji: lista przeczytanych w telefonie rosła z powtórzeniami i była cięta do 400 wpisów od początku, a komentarze są w niej od najnowszych, więc przy bardzo wielu komentarzach wypadały najnowsze i wracały jako „nowe”. Teraz lista ma tylko klucze istniejących komentarzy, bez powtórzeń.
- „Prowadź” i „Widok klienta” (trener na swoim urządzeniu) niczego nie oznaczają na serwerze, więc trener nie „przeczyta” komentarza za klienta.

## Ustalenia
- Klucz komentarza zostaje bez zmian (rodzaj | id wiersza | skrót treści): poprawiony komentarz trenera dalej wraca jako nowy, bo to nowa treść.
- Serwer dokłada do przysłanej listy wcześniejsze wpisy z komórki (inne urządzenie mogło coś oznaczyć w międzyczasie) i przycina z końca: `KN_MAX` 1000 kluczy, `KN_LEN` 45 000 znaków (limit komórki 50 000).
- `klSheet_` dokłada kolumny, gdy arkusz Klienci jest węższy niż lista nagłówków (AB to 28. kolumna).
- Bez sieci oznaczenie zostaje w telefonie; następne oznaczenie albo otwarcie aplikacji wyśle całą listę (bez osobnej kolejki).

## Do nauki
- Rodzaj zmiany: **dane i logika** (gdzie pamiętamy, co klient przeczytał). Wygląd bez zmian, więc bez szkicu.
- `apps-script/Code.gs`: nowa akcja `readNotes` i odczyt kolumny AB w `clientOf_` → `getData` `cfg.cnRead`; `apps-script/Trener.gs`: nazwa kolumny w `KL_EXTRA` i numer `KL_KOM_CZYT`. Nowa kolumna idzie na koniec zakładki Klienci, żeby nie przesunąć istniejących.
- `web/app.js`: `cnSeen` / `cnMark` / `cnPush` / `cnRead` w części „komentarze trenera”. Pamięć telefonu zostaje jako szybka kopia i działa bez sieci; serwer jest wspólnym źródłem dla wszystkich urządzeń.
- Lekcja: `localStorage` jest osobny dla każdej przeglądarki i na iPhonie także dla aplikacji z ekranu głównego, więc to, co ma być „u klienta”, a nie „w tym telefonie”, trzeba trzymać na serwerze.
- Testy: `tests/code.test.js` (scalanie i limity listy), `tests/ui.test.js` (drugie urządzenie, odpowiedź = przeczytane, „Widok klienta” nic nie wysyła).
