# 05-mniejsze.md — push, FCM, tooling

Data: 2026-12-04 10:30 (Europe/Warsaw). HEAD `main`: `bc97d37881e5e25b88a2d5a9c0dfe2197807b6d2`.

## Push w aplikacji (`js/modules/push.js`)

- `pushDostepny` (24), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `zapiszTokenPush` (152), `usunTokenPush` (175).
- Firestore: `pushTokens` (token+userId+data, zapis `push.js:48–60`); `pushObecnosc`/`pushWysylki` zapisują Functions (`logika.js`), nie `push.js`. Web: CDN `firebase-messaging.js` (`index.html:1678`, import w module inline) + rejestracja `sw.js` (`index.html:1727`); natywnie: `window.NativeBridge.PushNotifications` (native-entry.js).
- Foreground: flaga w `pushObecnosc` supresuje wysyłkę <120 s (Functions).

## Cloud Functions (produkcyjna wysyłka FCM)

- `functions/src/index.js`: triggery `onDocumentCreated` — `wiadomosci/{docId}` (23, po `odbiorcyIds`), `misje/{docId}` (39, `status === 'nowe'`); region `europe-central2` (16), timeout 60 s / 256 MiB; runtime nodejs22 (`firebase.json`).
- `functions/src/logika.js`: `wyslijDoOdbiorcow` (41), tokeny z `pushTokens` po `userId`, dedup create-only w transakcji (65–66), licznik per-uid (53/121), maskowanie tokenów, 2xx bez `message_id` = błąd.
- `functions/src/kontekst.js`: adapter Admin SDK (42–53: `webpush.notification.icon/badge` + `android.notification.icon='ic_stat_notification'`); `IKONA`/`BADGE` z env `PUSH_ICON_URL`/`PUSH_BADGE_URL` (index.js:20–21, domyślnie `icon-192.png`/`notification-icon-192.png`).
- Testy: `functions/src/testy.js` — `npm.cmd test` w `functions/` (QA_FUNCTIONS_OK); eksporty/region testowane 144–159, payloady FCM 162–182.
- Triggery publicacyjne: grafik (`wyslijPublikacjeGrafiku`, pierwszy create), stockout (`wyslijRyzykoStockout`, admin), nowa misja/wiadomość/marketing, **przypomnienia Notatek (`wyslijPrzypomnieniaNotatek`, `onSchedule */15 * * * *` Europe/Warsaw, region `europe-central2`, timeout 300s)**.

## Tooling (bez lokalnego gita)

- Push na GitHub: **GitHub API + fine-grained token z Vault** (klucz `GITHUB_TOKEN`), nigdy token do plików/logów; git NIE jest instalowany ani używany. Sekwencja: backup → blob/tree/commit/refs API → `TREE_DIFF=0` na `/git/trees/main?recursive=1`.
- Backup: `D:\OpenCode Backup\SPapp<RRRR-MM-DD-HHMM>` (robocopy bez `node_modules`) PRZED pushem.
- Commit: wiadomość ASCII + trailer `Co-authored-by: OpenBot <335604065+openbotgit[bot]@users.noreply.github.com>`; nie wysyłaj `.github/workflows/build-apk.yml*`.
- `node scripts/prepare-web.js` — sync do `www/` (kopiuje też `assets/`, ikony powiadomień); wymagane po każdej zmianie JS/CSS/HTML.
- Deploy Firebase: `firebase deploy --only firestore:rules` / `--only functions` / `--only hosting` — hosting NIE jest skonfigurowany w `firebase.json` (frontend = GitHub Pages, legacy build z `main`, katalog `/`).
- Testy: `node --check <plik>` (składnia), `npm.cmd test` w `functions/`, `scripts/test-firestore-rules.js` — TYLKO po osobnym zleceniu (reguły Firestore).
- Mock UI w Node: `vm.runInNewContext` z mockiem `document`/`localStorage`/Firestore — do testów zachowania bez przeglądarki.

## Build APK (nie uruchamiaj bez zlecenia)

- `npm run build:apk` = `prepare:web` + `cap sync android` + `gradlew assembleDebug`; `capacitor.config.json` (`appId pl.sklepapp.stacja`, `webDir www`, `smallIcon=ic_stat_notification`).
- Workflow `.github/workflows/build-app.yml` (workflow_dispatch; Node 24 + Java 17; signing przez `scripts/configure-signing.js`); `generate-keystore.yml` osobno.