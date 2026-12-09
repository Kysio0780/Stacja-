# CODEMAP — indeks (SPapp, Kysio0780/Stacja-)

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).
Mapa kodu jest podzielona na pliki per obszar: czytaj TYLKO plik swojego obszaru (~600–1200 tokenów).

## Gdzie co jest

| Obszar | Plik | Czytaj linie | Co szukać |
|---|---|---|---|
| Warstwa core (JS) | `docs/codemap/01-core.md` | całość | config, firebase, state, utils, ui, zoom, settings, storage-stats, router, native, czas-blokady |
| Moduły biznesowe | `docs/codemap/02-modules.md` | całość | 19 modułów z tego pliku (+`finanse.js` → `04-finanse.md`, +`notatki.js`, razem 20 plików w `js/modules/`): funkcje `window.*` (linia), kolekcje Firestore, CSS, po 1 pułapce |
| UI: kafelki, modal TPS, header | `docs/codemap/03-ui-header.md` | całość | kafelki menu i przełącznik "Układ menu", wskaźnik rozmiaru zdjęć, dropdown, modal TPS, kafelek Notatki |
| Moduł Finanse | `docs/codemap/04-finanse.md` | całość | bilans (wariant 2), "Premia suma", prognoza, budżet |
| Push, FCM, tooling | `docs/codemap/05-mniejsze.md` | całość | push.js, FCM/ikona, triggery Functions + testy.js, build APK, backup, push przez GitHub API, onSchedule przypomnienia Notatek (0 9,13 * * *) |
| Pułapki i reguły | `docs/codemap/99-gotchas.md` | całość | reguły Firestore (także finanse_*), admin, service worker, cache-busting, encoding, reguły notatki |

## Nie czytaj

- `js/vendor/*`, `js/vendor/capacitor-native.js` — bundle esbuild, wygenerowane.
- `www/` — kopia produkcyjna generowana przez `scripts/prepare-web.js`.
- `functions/src/` — czytaj tylko przy zadaniu związanym z Cloud Functions (mapa w `05-mniejsze.md`).
- `scripts/send-push.js` — diagnostyka; skrypty one-shot w `scripts/`.
- `scripts/test-chat-title.js` — test dla tytułu czatu; weryfikacja zachowania tytułu przy odpowiedziach.

## Zasady (zawsze obowiązujące)

1. Kolejność skryptów w `index.html` (linie 1817–1873) jest krytyczna: config → core → moduły → `czas-blokady.js` → `tutorial.js` → `auth.js` zawsze ostatni (uruchamia apkę).
2. Brak bundlera w runtime: wszystkie moduły ładują się przez `<script defer>` w jednym zakresie globalnym `window`; stan współdzielony w `js/core/state.js`.
3. Wzorzec admina: `currentUserData.rola === 'admin'` (profil `uzytkownicy/{uid}.rola`) — nie wymyślaj innej ścieżki/claimu.
4. Push na GitHub zawsze po backupie do `D:\OpenCode Backup`, przez GitHub API z tokenem z Vault (bez lokalnego gita), commit z trailerem `Co-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com>`.
5. Przy każdej zmianie pliku podnieś parametr `?v=` w `index.html` (cache-busting) i zaktualizuj odpowiedni plik w `docs/codemap/`.

Wymuszone przy zmianach JS: `node --check <plik>` + `node scripts/prepare-web.js` (sync do `www/`).