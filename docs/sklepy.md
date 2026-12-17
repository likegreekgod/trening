# Aplikacja w Google Play i App Store: lista przed publikacją

Lista na dzień, w którym zdecydujemy, że aplikacja klienta trafia do sklepów. Stan wymagań: **17.12.2026**. Przepisy sklepów zmieniają się kilka razy w roku, więc **przed startem sprawdź każdy punkt jeszcze raz w źródle** (linki przy punktach). `[DO POTWIERDZENIA]` = nie sprawdzone w źródle albo zależne od decyzji.

Legenda: **[TERAZ]** = warto zrobić już teraz, bo później będzie drożej · **[START]** = przed wysłaniem do sklepu · **[KOD]** = zmiana w aplikacji (osobny PR) · **[DAMIAN]** = po stronie Damiana, poza kodem.

## 0. Decyzje na początek

1. **Jak pakujemy aplikację.**
   - Android: aplikacja internetowa w Google Play przez Trusted Web Activity (TWA, narzędzie Bubblewrap albo PWABuilder). Ta sama strona co dziś, bez drugiego kodu. [Google: PWA w Google Play](https://developers.google.com/codelabs/pwa-in-play), [co nowego w TWA](https://developer.chrome.com/docs/android/trusted-web-activity/whats-new?hl=pl).
   - iPhone: Apple nie ma TWA. Potrzebna natywna ramka (np. Capacitor z WKWebView). Ryzyko odrzucenia za „samą stronę w ramce” (wytyczna 4.2, minimalna funkcjonalność), więc aplikacja musi dawać coś ponad stronę, np. powiadomienia o przerwie i treningu albo wysyłkę filmów w tle. [Wątki o 4.2](https://developer.apple.com/forums/thread/829592), [MobiLoud o ramkach](https://www.mobiloud.com/blog/app-store-review-guidelines-webview-wrapper).
   - Rekomendacja: najpierw tylko Android (taniej, szybciej, ta sama strona). iPhone dalej jako „Dodaj do ekranu początkowego”. To samo mówi `docs/stan.md` → „Później”.
2. **Konto wydawcy: osoba czy firma.** Konto osobiste w Google Play: przed publikacją test zamknięty z **co najmniej 12 testerami przez 14 dni** ([Google](https://support.google.com/googleplay/android-developer/answer/14151465)). Klienci Damiana mogą być testerami. Konto firmy wymaga numeru D-U-N-S. Opłaty: Google jednorazowo, Apple co rok [DO POTWIERDZENIA kwoty w dniu zakupu].
3. **Czy w aplikacji coś się sprzedaje.** Od tego zależą płatności (punkt 6) i status „przedsiębiorcy” w UE (punkt 5).

## 1. Adres i domena

- **[TERAZ] [DAMIAN] Własna domena dla aplikacji** (np. `app.<domena-marki>`), zamiast `likegreekgod.github.io/trening`.
  - Android (TWA) wymaga pliku `/.well-known/assetlinks.json` **w katalogu głównym domeny**. Na `likegreekgod.github.io/trening` nie da się go tam położyć bez osobnego repo `likegreekgod.github.io`.
  - Zamyka też punkt D przeglądu bezpieczeństwa z 3.12 (inna strona pod tym samym `likegreekgod.github.io` widzi tę samą pamięć przeglądarki).
  - Dlaczego teraz: zmiana adresu = nowe linki dla klientów i pusta pamięć telefonu (klucz, kolejka offline, ustawienia). Im mniej klientów, tym taniej. Przenosiny to osobny PR (CSP, `sw.js`, linki w arkuszu `linkBase_`, `mcp/wrangler.jsonc`).
- **[START] [KOD]** `assetlinks.json` z odciskiem klucza podpisu z Play Console. iPhone: `apple-app-site-association` dla linków z kluczem klienta (Universal Links).

## 2. Prywatność i dane o zdrowiu

- **[TERAZ] [DAMIAN] Polityka prywatności pod stałym adresem** (wymagana przez oba sklepy i tak potrzebna przez RODO): jakie dane (serie, ból, samopoczucie, pomiary ciała, filmy), gdzie leżą (Google Arkusze i Dysk), kto je widzi, AI (Claude, bez imienia), jak długo, jak usunąć. Strona bez skryptów w `web/`, jak `pierwsze-kroki.html`.
- **[START] [KOD] Usunięcie danych z inicjatywy klienta.** Dziś usuwa tylko trener (panel → RODO). Sklepy chcą, żeby użytkownik sam mógł poprosić:
  - Apple 5.1.1(v): jeśli aplikacja ma konto, w aplikacji musi być droga do jego usunięcia ([Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app)). Konto tworzy trener, nie klient: czy to nas obejmuje [DO POTWIERDZENIA], bezpieczniej dodać.
  - Google: w formularzu „Bezpieczeństwo danych” podaje się **link w sieci** do prośby o usunięcie konta i danych, otwierany bez instalowania aplikacji [DO POTWIERDZENIA aktualne brzmienie].
  - Pomysł: „⋯ → Usuń moje dane” w zakładce Trener + strona z formularzem, która zostawia trenerowi sprawę w „Do zrobienia” (usuwa dalej `trKlientUsun`).
- **[START] [KOD] Zgoda na AI.** Apple 5.1.2(i) (od 11.2025): aplikacja musi jasno powiedzieć, że dane osobowe idą do zewnętrznej AI, i **zapytać o zgodę przed wysłaniem** ([TechCrunch](https://techcrunch.com/2025/11/13/apples-new-app-review-guidelines-clamp-down-on-apps-sharing-personal-data-with-third-party-ai), [wątek Apple](https://developer.apple.com/forums/thread/815109)). U nas: szkice AI z danych klienta (panel), asystent AI klienta, w przyszłości ocena filmu. Potrzebny ekran zgody u klienta z zapisem (np. kolumna w Klientach) i sprawdzenie zgody na serwerze przed `aiReq_`.
- **[START] [DAMIAN] Formularze sklepów:** Google „Bezpieczeństwo danych” i deklaracja aplikacji zdrowotnej ([Google: aplikacje zdrowotne](https://support.google.com/googleplay/android-developer/answer/14738291)); Apple „App Privacy” (etykiety danych). Dane o zdrowiu = ból, samopoczucie, pomiary ciała, filmy.
- **[START] [DAMIAN] Bez obietnic medycznych** w opisie i aplikacji (ból to notatka dla trenera, nie diagnoza). Inaczej grozi kwalifikacja jako wyrób medyczny i ostrzejsze zasady sklepów [DO POTWIERDZENIA].
- **[DAMIAN]** Umowy powierzenia danych (DPA) z Google, Anthropic, Cloudflare: punkt E przeglądu z 3.12.

## 3. Logowanie i recenzja

- Klient loguje się linkiem z kluczem albo kodem (`askKey`). W sklepie aplikacja startuje bez linku, więc pole na kod musi być pierwszym ekranem i działać bez trenera obok.
- **[START] [KOD] Konto demo dla recenzenta** (oba sklepy proszą o dane logowania): klient syntetyczny z planem i historią, kod wpisany w formularz recenzji. Bez prawdziwych danych.
- **[START]** Recenzent bez kodu widzi tylko pole na kod. Apple może to odrzucić jako aplikację „tylko dla zaproszonych”. W notatce do recenzji opisać, że to aplikacja dla klientów konkretnego trenera [DO POTWIERDZENIA].

## 4. Wygląd w sklepie

- [START] Ikona 512 × 512 (Google), 1024 × 1024 (Apple): rysuje `tools/make-icons.js`, dopisać rozmiary.
- [START] Grafika promocyjna Google 1024 × 500, zrzuty telefonu i tabletu: można je zrobić jak `tools/pk-zrzuty.js` (dane syntetyczne).
- [START] Opis po polsku (i angielsku?), kategoria „Zdrowie i fitness”, ankieta wiekowa (IARC / Apple).
- [DAMIAN] Sprawdzić, czy nazwa „Siła z Ruchu” nie jest zastrzeżonym znakiem towarowym w EUIPO / UPRP [DO POTWIERDZENIA].

## 5. Prawo UE

- **Status przedsiębiorcy (DSA).** Apple i Google pytają, czy wydawca jest „przedsiębiorcą”. Jeśli tak, sklep **publicznie pokazuje adres, telefon i e-mail**. Bez odpowiedzi aplikacja znika z UE ([Apple](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-eu-digital-services-act-compliance-information), [MacRumors](https://www.macrumors.com/2025/02/18/european-union-trader-status-deadline/)). Przy sprzedaży = przedsiębiorca. Warto mieć adres firmowy, nie domowy.
- **Dostępność (Polski Akt o Dostępności).** Mikroprzedsiębiorca świadczący usługi jest zwolniony ([gov.pl](https://www.gov.pl/web/dostepnosc-cyfrowa/polski-akt-o-dostepnosci--uslugi-handlu-elektronicznego)). Mimo to: testy kontrastu, liter i celów dotyku już są (`tests/a11y.js`). **[KOD] Brakuje testu obsługi klawiaturą i czytnikiem ekranu** (oba sklepy patrzą na dostępność przy wyróżnieniach).
- **Zgody na wiadomości.** Maile usługowe (poranny, po komentarzu) są w porządku. Newsletter, promocje i SMS-y tylko za wyraźną zgodą (Prawo komunikacji elektronicznej, od 10.11.2024) [DO POTWIERDZENIA artykuł].
- **Regulamin usługi drogą elektroniczną** przy sprzedaży [DAMIAN].

## 6. Płatności

- Pakiety treningów 1:1 na sali to usługa fizyczna: płatność poza sklepem jest dozwolona.
- Apple 3.1.3(d) „usługi osoba–osoba” (np. trening 1:1 na żywo) też może iść poza zakupami w aplikacji. Plan albo abonament sprzedawany wielu osobom w aplikacji = zakup w aplikacji (prowizja sklepu) ([wytyczne Apple, PDF](https://developer.apple.com/support/downloads/terms/app-review-guidelines/App-Review-Guidelines-English-UK.pdf)). Google ma podobne zasady [DO POTWIERDZENIA].
- Najprościej: w aplikacji nic nie sprzedawać, płatności na stronie trenerskiej (Stripe), bez linku „kup” w aplikacji na iPhone'a [DO POTWIERDZENIA zasady linków w UE].

## 7. Koszty i limity (żeby nie było rachunku)

- [TERAZ] [DAMIAN] Miesięczny limit wydatków w Anthropic Console (Claude API). W kodzie już jest limit dzienny `AI_LIMIT`.
- [TERAZ] [DAMIAN] Cloudflare: Worker MCP na darmowym planie (twardy limit, bez rachunku za nadmiar).
- [START] Apps Script ma dzienne limity wywołań i czasu. Przy kilkuset klientach w sklepie mogą nie wystarczyć: policzyć z zakładki API i Błędy [DO POTWIERDZENIA].
- [START] Dysk: miejsce na filmy (`DYSK_MALO`, alert przy 2 GB wolnego).

## 8. Techniczne przed wysłaniem

- [KOD] Android: docelowy poziom API wg wymogu Google w dniu publikacji (Bubblewrap ustawia go sam, sprawdzić). Podpis aplikacji przez Play App Signing.
- [KOD] Powiadomienia (koniec przerwy, trening dziś): w TWA przez powiadomienia strony, na iPhonie przez natywną ramkę. To też argument dla Apple przy 4.2.
- [KOD] Klucz klienta w pamięci aplikacji ze sklepu: aplikacja ze sklepu ma inną pamięć niż Chrome. Klient raz wpisuje kod (jak dziś na iPhonie z ikony, `KEEP_K`).
- [KOD] `sw.js` w ramce Apple: service worker w WKWebView działa tylko dla domen aplikacji (App-Bound Domains) [DO POTWIERDZENIA].
- [START] Test na prawdziwych telefonach: tryb offline, wysyłka filmu, sygnał przerwy, tryb ciemny, PROSTY i PRO.

## Do dopisania przed startem

- Sprawdzić całą listę jeszcze raz w źródłach (może to zrobić drugi agent, np. Antigravity, jako Sprawdzający; AGENTS.md, sekcja 4).
- Każdy punkt [KOD] = osobny PR wg zwykłych zasad (szkic, zgoda Damiana, `npm test`).
