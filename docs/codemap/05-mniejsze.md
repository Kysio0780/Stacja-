# 05-mniejsze.md — push, FCM, tooling

Data: 2026-12-04 20:10 (Europe/Warsaw). HEAD `main`: `d940b9a379eb422b5d0974483ad2ebad03f88ac9`.

## Push w aplikacji (`js/modules/push.js`)

- `pushDostepny` (24), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `zapiszTokenPush` (152), `usunTokenPush` (175).
- Firestore: `pushTokens` (token+userId+data, zapis `push.js:48–60`); `pushObecnosc`/`pushWysylki` zapisują Functions (`logika.js`), nie `push.js`. Web: CDN `firebase-messaging.js` (`index.html:1678`, import w module inline) + rejestracja `sw.js` (`index.html:1727`); natywnie: `window.NativeBridge.PushNotifications` (native-entry.js).
- Foreground: flaga w `pushObecnosc` supresuje wysyłkę <120 s (Functions).

## Cloud Functions (produkcyjna wysyłka FCM)

- `functions/src/index.js`: triggery `onDocumentCreated` — `wiadomosci/{docId}` (23, po `odbiorcyIds`), `misje/{docId}` (39, `status === 'nowe'`); region `europe-central2` (16), timeout 60 s / 256 MiB; runtime nodejs22 (`firebase.json`).
- `functions/src/logika.js`: `wyslijDoOdbiorcow` (41), tokeny z `pushTokens` po `userId`, dedup create/update w `pushWysylki` (62–78).
- `functions/src/notatki.js`: **`wyslijPrzypomnieniaNotatek`** — `onSchedule` **`0 9,13 * * *`** (Europe/Warsaw), iteruje `notatki` status `niezrealizowana`, filtruje opcje dni przed terminem `[5,3,2,1,0]` (0 = dzień terminu), wysyła FCM przez `wyslijDoOdbiorcow`; czysta logika dat w `przypomnieniaDoWyslania` (testowalna bez deployu); znaczniki dedupu per `data|godzina|opcjaN`.
- `functions/src/kontekst.js`: `utworzKontekst` (buduje payload FCM z tytułem/treścią/ikoną/dane).

## Build APK (Capacitor)

- `capacitor.config.ts`: `appId: "pl.kysio0780.stacja"`, `webDir: "www"`, `bundledWebRuntime: false`; `android: { buildOptions: { keystorePath: ..., keystoreAlias: ... } }` (sekrety z env).
- `package.json` scripts: `cap:build` → `npm run build && npx cap sync android`, `cap:open` → Android Studio.
- GitHub Actions: `.github/workflows/build-apk.yml` (build na `push` do `main` + `workflow_dispatch`), artefakty: `app-release.apk`, `app-debug.apk`. **Nie usuwać `.github/workflows/build-apk.yml.w8`** (wersja 8 workflow, historia).

## Backup / Push przez GitHub API (skrypty pomocnicze)

- `scripts/backup-to-onedrive.ps1` — kopia `sklep-app` (bez `node_modules`, `.git`) do OneDrive.
- `scripts/push-docs-github-api.ps1` — commit + push **tylko `docs/`** przez GitHub API (fine-grained token z Vault, bez `git`, fast-forward, nie force).
- `scripts/update-codemap-header.ps1` — aktualizuje nagłówek `HEAD` w `docs/CODEMAP.md` i `docs/codemap/*.md` na SHA z `git rev-parse HEAD` (tylko docs, nie zmienia kodu).

## Harmonogram synchronizacji mapy (codemap-state.json)

- Po pushu kodu: tylko nagłówek HEAD + sekcje plików dotkniętych pushem (Select-String); routine co 2h (parzyste godziny).
- Pełny przegląd kompletności: raz dziennie 08:00, tylko gdy `pendingSinceFullReview = true` (flaga w `codemap-state.json` ustawiana po sync po zmianie kodu).
- Commity `docs/` nie zmieniają SHA kodu w nagłówku; nagłówek zawsze wskazuje SHA **kodu**.
- Missed policy: `run-once` — nadrabia zaległe po restarcie.