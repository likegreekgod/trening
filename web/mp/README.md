# MediaPipe Pose (szkielet ruchu w panelu trenera)

Pliki w tym folderze **nie leżą w repozytorium** (razem ok. 24 MB). Pobiera je `tools/mp-pobierz.js` (`npm run mp`):
przy publikacji strony (`.github/workflows/pages.yml`), w testach (`.github/workflows/testy.yml`, `tests/trener.test.js`) i ręcznie.
Każdy plik ma przypiętą wersję i skrót SHA-256, więc inna treść pod tym samym adresem przerywa pobieranie.

| Plik | Skąd | Rozmiar |
|---|---|---|
| `vision_bundle.mjs` | `@mediapipe/tasks-vision` 1.2.3 (npm) | 0,15 MB |
| `vision_wasm_internal.js`, `vision_wasm_internal.wasm` | jw., folder `wasm/` | 0,3 + 14,0 MB |
| `pose_landmarker_full.task` | `storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/` | 9,0 MB |

Licencja: Apache License 2.0 (biblioteka i model, Google). Model: BlazePose GHUM, karta modelu
https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf

Ładuje je tylko panel trenera (`web/szkielet.js`) po dotknięciu „Szkielet” przy filmie. Aplikacja klienta ich nie używa
(nie ma ich w `SHELL` w `sw.js`); service worker trzyma je w pamięci przeglądarki trenera po pierwszym użyciu.
