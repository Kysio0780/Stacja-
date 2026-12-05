# 05-mniejsze.md — push, FCM, tooling

Data: 2026-12-05 10:27 (Europe/Warsaw). HEAD `main`: `18037e60993af58df7d30a3a9493b6227c22bc2f`.

## Push w aplikacji (`js/modules/push.js`)

- `pushDostepny` (24), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `zapiszTokenPush` (152), `usunTokenPush` (175).
- Firestore: `pushTokens` (token+userId+data); `pushObecnosc`/`pushWysylki` zapisują Functions (`logika.js`), nie `push.js`. Web: import `firebase-messaging.js` w inline-module (`index.html:1780`) + rejestracja `sw.js` (`index.html:1832`); natywnie: `window.NativeBridge.PushNotifications` (native-entry.js:22).
- Foreground: flaga w `pushObecnosc` supresuje wysyłkę <120 s (`logika.js:5` `MAX_OBECNOSCI_MS`).

## Cloud Functions (produkcyjna wysyłka FCM)

- `functions/src/index.js`: `OPCJE` region `europe-central2` + timeout/pamięć (17–21); triggerery — `onDocumentCreated`: `wiadomosci/{docId}` (25), `misje/{docId}` (41), `marketing/{docId}` (100); `onDocumentUpdated`: zmiana statusu misji (59); `onDocumentWritten`: `grafiki/{miesiac}` publikacja (79), `raporty_paliwa/{data}` ryzyko stockoutu (119); `onSchedule` przypomnienia Notatek (146).
- `functions/src/logika.js`: `wyslijDoOdbiorcow` (41), tokeny z `pushTokens` po `userId`, dedup create w `pushWysylki` po `documentId + '_' + uid` (65–78), czyszczenie błędnych tokenów.
- `functions/src/index.js` **`wyslijPrzypomnieniaNotatek`** (146–167) — `onSchedule` **`0 9,13 * * *`** (147), `timeZone: 'Europe/Warsaw'` (148), filtr `status == 'niezrealizowana'` (155), odbiorcy = admini (157), logika w `notatki.js`.
- `functions/src/notatki.js`: stałe `STREFA_NOTATEK` (10), `GODZINY_PRZYPOMNIEN` (11 = 9:00/13:00), `OPCJE_DNI` (12 = `[5,3,2,1,0]`); czysta logika `przypomnieniaDoWyslania` (93), `dokumentWysylki` (129); `przetworzPrzypomnieniaNotatek` (134) wysyła FCM i dopisuje znaczniki `data|godzina|opcjaN` (eksport 172).
- `functions/src/kontekst.js`: `utworzKontekst` (7) — getDoc/listy/tokeny/rezerwacja wysyłki/wysyłka FCM (payload z tytułem, treścią, ikoną, badge).
- `functions/src/testy.js` (289 linii): testy Node bez deployu — `wyslijDoOdbiorcow` + `maskToken` (16), testy `js/core/czas-blokady.js` (44–47), kontrola eksportów `index.js` i regionu `europe-central2` (155–161).

## Build APK (Capacitor)

- `capacitor.config.json`: `appId: "pl.sklepapp.stacja"`, `appName: "SP-App"`, `webDir: "www"`, `server.androidScheme: "https"` + `allowNavigation: ["*"]`, `plugins.PushNotifications.smallIcon: "ic_stat_notification"`.
- `package.json` scripts: `prepare:web` → `node scripts/prepare-web.js` (kopiuje `index.html`, `css/`, `js/`, `assets/` do `www/` i buduje esbuild bundle `www/js/vendor/capacitor-native.js` z `js/native-entry.js`); `build:apk` → `prepare:web` + `cap sync android` + `./gradlew assembleDebug`.
- `firebase.json`: `functions.runtime: nodejs22`, emulator Firestore na porcie 8080 (`ui.enabled: false`), reguły `firestore.rules`/`storage.rules`.
- GitHub Actions: `.github/workflows/build-apk.yml` (build na `push` do `main` + `workflow_dispatch`), artefakty: `app-release.apk`, `app-debug.apk`. **Nie usuwać `.github/workflows/build-apk.yml.w8`** (wersja 8 workflow, historia). Obok: `.github/workflows/build-app.yml` (build aplikacji) i `generate-keystore.yml` (jednorazowe generowanie keystore).

## Backup / Push przez GitHub API (skrypty pomocnicze)

- `scripts/backup-to-onedrive.ps1` — kopia `sklep-app` (bez `node_modules`, `.git`) do OneDrive.
- `scripts/push-docs-github-api.ps1` — commit + push **tylko `docs/`** przez GitHub API (fine-grained token z Vault, bez `git`, fast-forward, nie force).
- `scripts/update-codemap-header.ps1` — aktualizuje nagłówek `HEAD` w `docs/CODEMAP.md` i `docs/codemap/*.md` na SHA z `git rev-parse HEAD` (tylko docs, nie zmienia kodu).

## Harmonogram synchronizacji mapy (codemap-state.json)

- Po pushu kodu: tylko nagłówek HEAD + sekcje plików dotkniętych pushem (Select-String); routine co 2h (parzyste godziny).
- Pełny przegląd kompletności: raz dziennie 08:00, tylko gdy `pendingSinceFullReview = true` (flaga w `codemap-state.json` ustawiana po sync po zmianie kodu).
- Commity `docs/` nie zmieniają SHA kodu w nagłówku; nagłówek zawsze wskazuje SHA **kodu**.
- Missed policy: `run-once` — nadrabia zaległe po restarcie.
