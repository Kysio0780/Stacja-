# CODEMAP — indeks (SPapp, Kysio0780/Stacja-)

Data: 2026-12-08 (Europe/Warsaw). HEAD `main`: `6f64562a1241279fc283ca27ea35c62f8b37636c` (SHA kodu, commit narzędzia Dane; push nie wykonany).
Mapa kodu jest podzielona na pliki per obszar: czytaj TYLKO plik swojego obszaru (~600–1200 tokenów).

## Gdzie co jest

| Obszar | Plik | Czytaj linie | Co szukać |
|---|---|---|---|
| Warstwa core (JS) | `docs/codemap/01-core.md` | całość | config, firebase, state, utils, ui, zoom, settings, storage-stats, router, native, czas-blokady |
| Moduły biznesowe | `docs/codemap/02-modules.md` | całość | 19 modułów z tego pliku (+`finanse.js` → `04-finanse.md`, +`notatki.js`, razem 20 plików w `js/modules/`): funkcje `window.*` (linia), kolekcje Firestore, CSS, po 1 pułapce. `statystyki.js` zawiera też ekran admina „Dane” (callable Functions) |
| UI: kafelki, modal TPS, header | `docs/codemap/03-ui-header.md` | całość | kafelki menu i przełącznik "Układ menu", wskaźnik rozmiaru zdjęć, dropdown, modal TPS, kafelek Notatki |
| Moduł Finanse | `docs/codemap/04-finanse.md` | całość | bilans (wariant 2), "Premia suma", prognoza, budżet |
| Push, FCM, tooling | `docs/codemap/05-mniejsze.md` | całość | push.js, FCM/ikona, triggery Functions + **callable admina Dane (`admin-dane.js`)**, testy.js, build APK, backup, push przez GitHub API, onSchedule przypomnienia Notatek (0 9,13 * * *) |
| Pułapki i reguły | `docs/codemap/99-gotchas.md` | całość | reguły Firestore (także finanse_*), admin, **strefy dat i DST**, usuwanie zakresowe, service worker, cache-busting, encoding, reguły notatki |

## Nie czytaj

- `js/vendor/*`, `js/vendor/capacitor-native.js` — bundle esbuild, wygenerowane.
- `www/` — kopia produkcyjna generowana przez `scripts/prepare-web.js`.
- `functions/src/` — czytaj tylko przy zadaniu związanym z Cloud Functions (mapa w `05-mniejsze.md`).
- `scripts/test-admin-dane-client.js` — harness testowy ekranu Dane (VM + mocki callable); czytaj przy zadaniu o ekranie Dane lub o testach klienta.
- `scripts/send-push.js` — diagnostyka; skrypty one-shot w `scripts/`.

## Zasady (zawsze obowiązujące)

1. Kolejność skryptów w `index.html` (linie 1825–1881) jest krytyczna: config → core → moduły → `czas-blokady.js` → `tutorial.js` → `auth.js` zawsze ostatni (uruchamia apkę).
2. Brak bundlera w runtime: wszystkie moduły ładują się przez `<script defer>` w jednym zakresie globalnym `window`; stan współdzielony w `js/core/state.js`.
3. Wzorzec admina: `currentUserData.rola === 'admin'` (profil `uzytkownicy/{uid}.rola`) — nie wymyślaj innej ścieżki/claimu. Operacje masowego kasowania idą przez callable Functions (`startAdminDataAnalysis` / `advanceAdminDataJob` / `listAdminDataJobs` / `startAdminDataDelete`), które sprawdzają rolę po stronie serwera przy każdym kroku — nie dodawaj klienckiego `deleteDoc` w pętli.
4. Push na GitHub zawsze po backupie do `D:\OpenCode Backup`, przez GitHub API z tokenem z Vault (bez lokalnego gita), commit z trailerem `Co-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com>`.
5. Przy każdej zmianie pliku podnieś parametr `?v=` w `index.html` (cache-busting) i zaktualizuj odpowiedni plik w `docs/codemap/`.

Wymuszone przy zmianach JS: `node --check <plik>` + `node scripts/prepare-web.js` (sync do `www/`).