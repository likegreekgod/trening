// Service worker: pliki aplikacji w pamięci telefonu → start bez sieci.
// VERSION nadaje publikacja (.github/workflows/pages.yml): „dev” zamienia na v<numer publikacji>-<commit>,
// więc każda publikacja ma nową pamięć i telefony pobierają nową wersję. Nie zmieniaj ręcznie.
const VERSION = 'dev';
const CACHE = 'trening-' + VERSION;
// Zwierzak (web/zwierzak.js): rysunki i filmy web/img/mis-… w osobnej pamięci, która zostaje po nowej wersji aplikacji, żeby telefon
// nie pobierał ich od nowa po każdej publikacji. Plik zmieniony pod tą samą nazwą = nowy numer pamięci.
const PETS = 'zwierzaki-1', isPet = url => /\/img\/mis-[^/]+\.(webp|mp4)$/.test(url.pathname);
const SHELL = ['./', 'index.html', 'tokens.css', 'app.css', 'zeszyt.css', 'pomoc.json', 'config.js', 'lib.js', 'vbt.js', 'rys.js', 'okno.js', 'ikony.js', 'zwierzak.js', 'app.js', 'intro.js', 'para.html', 'para.css', 'para.js', 'manifest.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/favicon.svg', 'icons/favicon-32.png',
  'icons/apple-touch-icon.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png', 'icons/icon-mono.svg',
  'img/mis-001-przysiad.webp',   // zwierzak przy pierwszym ładowaniu; reszta w pamięci PETS
  'cw/opisy.json',   // opisy ćwiczeń bez filmu (zdjęcia w cw/<id>/ dochodzą do pamięci przy pierwszym otwarciu)
  // czcionki lokalne (OFL) – bez nich offline wróciłyby systemowe
  'fonts/big-shoulders-display-latin-ext-wght-normal.woff2',
  'fonts/big-shoulders-display-latin-wght-normal.woff2',
  'fonts/ibm-plex-mono-latin-400-normal.woff2',
  'fonts/ibm-plex-mono-latin-500-normal.woff2',
  'fonts/ibm-plex-mono-latin-ext-400-normal.woff2',
  'fonts/ibm-plex-mono-latin-ext-500-normal.woff2',
  'fonts/instrument-sans-latin-ext-wght-normal.woff2',
  'fonts/instrument-sans-latin-wght-normal.woff2'];

// Skąd brać pliki (W1 przeglądu dostępności, 3.12): pliki z SHELL najpierw z pamięci telefonu, bo przy słabym zasięgu
// „sieć najpierw” czekała na każdy plik (start 72 s). Świeżość daje VERSION: każda publikacja zmienia ten plik,
// przeglądarka sama sprawdza sw.js przy otwarciu, nowa wersja pobiera komplet plików do nowej pamięci, a stara pamięć znika.
// Bez publikacji (VERSION 'dev', npm run serve) plik z pamięci + odświeżenie w tle, więc zmiana widać po drugim wczytaniu.
const DEV = VERSION === 'dev';
const scopeUrl = f => new URL(f, self.registration.scope).href;
const SHELL_SET = new Set(SHELL.map(scopeUrl).concat(scopeUrl('index.html')));
const isShell = url => SHELL_SET.has(url.origin + url.pathname);
const putOk = (req, r) => {   // do pamięci tylko pełna, udana odpowiedź (nie 404, nie kawałek filmu)
  if (r && r.ok && r.status === 200) { const copy = r.clone(); return caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
  return Promise.resolve();
};

// Nowa wersja czeka na „Odśwież” w aplikacji albo na następne otwarcie (3.12, U4 przeglądu UX: wzorzec „prompt for reload”
// z Workbox). Znacznik PROMPT w pamięci = ta wersja aplikacji umie pokazać pasek „Jest nowa wersja”. Gdy działa starsza
// wersja bez niego (przejście z cichej podmiany), nowa wchodzi od razu jak dawniej, inaczej telefon nie dostałby nowej wersji.
const PROMPT = 'sw-prompt';
self.addEventListener('install', e => {
  // cache: 'reload' = z serwera, z pominięciem pamięci HTTP przeglądarki (GitHub Pages trzyma pliki do 10 min)
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: 'reload' }))).then(() => c.put(PROMPT, new Response('1'))))
    .then(() => caches.keys()).then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.open(k).then(c => c.match(PROMPT)))))
    .then(old => { if (!old.some(Boolean)) return self.skipWaiting(); }));
});
self.addEventListener('message', e => {
  const t = e.data && e.data.t;
  if (t === 'skip') self.skipWaiting();                                           // „Odśwież” na pasku nowej wersji (app.js swApply)
  else if (t === 'ver' && e.ports && e.ports[0]) e.ports[0].postMessage(VERSION);   // numer wersji w Pomocy i oknie „Połączenie”
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== PETS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // panel trenera: film z Dysku strumieniem. <video> nie wyśle nagłówka z biletem, a Dysk nie przyjmuje biletu w adresie,
  // więc tu bilet z adresu tej strony idzie do nagłówka, a zapytanie o kawałek (Range) przechodzi bez zmian.
  if (url.origin === location.origin && /\/film-strumien\/[^/]+$/.test(url.pathname)) {
    const h = { Authorization: 'Bearer ' + (url.searchParams.get('t') || '') }, rg = e.request.headers.get('range');
    if (rg) h.Range = rg;
    e.respondWith(fetch('https://www.googleapis.com/drive/v3/files/' + url.pathname.split('/').pop() + '?alt=media', { headers: h }));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;   // API Google i Drive – zawsze sieć (kolejka offline w app.js)
  // panel trenera bierze z sieci i swoje pliki, i wspólne (tokens.css, ikony.js …): bez trybu offline, a świeży trener.js
  // ze starymi wspólnymi plikami z pamięci (zanim nowa wersja sw.js się zainstaluje) mógłby się rozjechać
  const panel = /\/trener\.html$/.test(e.request.referrer ? new URL(e.request.referrer).pathname : '');
  if (isShell(url) && !panel) {
    // pliki aplikacji: od razu z pamięci (adres bez ?k=… / ?prowadz=…), sieć tylko gdy pliku w pamięci nie ma
    const key = url.origin + url.pathname, net = () => fetch(e.request).then(r => { putOk(new Request(key), r); return r; });
    e.respondWith(caches.match(key).then(hit => {
      if (!hit) return net().catch(() => caches.match(scopeUrl('index.html')));
      if (DEV) e.waitUntil(net().catch(() => {}));   // bez publikacji: odśwież w tle na następne wczytanie
      return hit;
    }));
    return;
  }
  if (isPet(url)) {   // najpierw pamięć, sieć tylko raz; bez pliku błąd (zostaje rysunek albo puste miejsce), nie strona aplikacji
    e.respondWith(caches.open(PETS).then(c => c.match(e.request.url).then(hit => hit || fetch(e.request).then(r => {
      if (r.ok && r.status === 200) e.waitUntil(c.put(e.request.url, r.clone()).catch(() => {}));
      return r;
    }))));
    return;
  }
  // reszta (panel trenera z jego plikami, zdjęcia ćwiczeń cw/<id>/): sieć najpierw (świeża wersja), pamięć gdy brak sieci
  e.respondWith(
    fetch(e.request).then(r => { if (!isShell(url)) putOk(e.request, r); return r; })   // pliki aplikacji w pamięci zmienia tylko nowa wersja
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || (/trener\.html$/.test(url.pathname)   // panel trenera bez sieci nie działa: nie podsuwaj mu aplikacji klienta
        ? new Response('Brak połączenia z siecią.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
        : caches.match(scopeUrl('index.html')))))
  );
});
