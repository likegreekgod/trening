# 5.12.2026 – archiwum przeczytanych komentarzy trenera

## Zrobione
- Zakładka Trener: na górze tylko nowe komentarze i przeczytane bez odpowiedzi z ostatnich 2 tygodni. Reszta (przeczytane z odpowiedzią klienta albo starsze niż 14 dni) jest w jednej zwiniętej karcie „Archiwum · n komentarzy · przeczytane” na dole, w niej tygodnie, też zwinięte.
- Gdy na górze nic nie zostaje: karta „Wszystko przeczytane” zamiast starego komentarza z „Ok” rozwiniętego jak nowy.
- Reguła w `web/lib.js` (`noteArch`, `CN_ARCH_D` = 14), test w `tests/lib.test.js`; test UI „archiwum przeczytanych”.
- Sprawdź na telefonie: Trener → stary komentarz z Twoją odpowiedzią jest w „Archiwum”, nowy komentarz trenera wciąż na górze z „NOWE”.

## Ustalenia
- Wybrany wariant 1 z trzech (szkic `/mnt/project-files/archiwum-komentarzy-szkic/`): archiwum zwinięte na dole. Odrzucone: blada karteczka „✓ odpisane” (dalej zajmuje górę) i zakładki „Do przeczytania / Archiwum” (archiwum dalej o jedno dotknięcie).
- Komentarz przeczytany bez odpowiedzi zostaje na górze 14 dni od treningu, bo klient może jeszcze odpisać.
- Odpowiedź wysłana w zakładce nie przenosi komentarza od razu: przechodzi do archiwum przy następnym wejściu (karta nie ucieka spod palca).
- Tylko widok w aplikacji klienta: bez zmian w arkuszu, serwerze i panelu trenera (odpowiedzi dalej w „Odpisali”, 14 dni).

## Do nauki
- To zmiana EKRANU i małej LOGIKI widoku, nie ram: `web/tokens.css` i `docs/wyglad.md` bez zmian.
- Reguła „co jest w archiwum” to czysta funkcja w `web/lib.js`, bo da się ją sprawdzić w Node bez przeglądarki; `renderTrener` w `web/app.js` tylko dzieli listę na dwie części i rysuje je tym samym kodem kart.
- Wygląd: `web/app.css` (wcięte tygodnie w archiwum) i `web/zeszyt.css` (kajet: przerywana kreska między tygodniami archiwum).
