# 05-mniejsze.md — push, FCM, tooling

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).

## Push w aplikacji (`js/modules/push.js`)

- `pushDostepny` (24), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `zapiszTokenPush` (152), `usunTokenPush` (175).
- Firestore: `pushTokens` (token+userId+data); `pushObecnosc`/`pushWysylki` zapisują Functions (`logika.js`), nie `push.js`. Web: import `firebase-messaging.js` w inline-module (`index.html:1832`) + rejestracja `sw.js` (`index.html:1887`); natywnie: `window.NativeBridge.PushNotifications` (native-entry.js:22).
- Foreground: flaga w `pushObecnosc` supresuje wysyłkę <120 s (`logika.js:5` `MAX_OBECNOSCI_MS`).

## Cloud Functions (FCM + callable admina Dane)

- `functions/src/index.js` (224 linie): `OPCJE` region `europe-central2` + timeout/pamięć (26–30); triggerery — `onDocumentCreated`: `wiadomosci/{docId}` (34), `misje/{docId}` (50), `marketing/{docId}` (109); `onDocumentUpdated`: zmiana statusu misji (68); `onDocumentWritten`: `grafiki/{miesiac}` publikacja (88), `raporty_paliwa/{data}` ryzyko stockoutu (128); `onSchedule` przypomnienia Notatek (200).
- **Callable admina Dane** (155–202): `adminDataDeps()` (155) wstrzykuje `db` + `FieldValue.delete()`; `mapujBladAdminData` (159) mapuje `AdminDataError` na `HttpsError`, inne błędy przepuszcza. **8 eksportów `onCall` w `europe-central2` rzucają `throw mapujBladAdminData(e)`**: `startAdminDataAnalysis` (168), `advanceAdminDataJob` (176), `listAdminDataJobs` (184), `startAdminDataDelete` (192), **`listAdminDataRecords` (200), `deleteAdminDataRecord` (208), `startAdminDataDeleteAll` (216), `getAdminDataSummary` (224)** — nowy callable dla podsumowania grup (statystyki.js:759).
- `functions/src/admin-dane.js` (1004 linie): katalog 29 kolekcji aplikacji + chroniona `admin_data_jobs` (`KATALOG_KOLEKCJI` 217); `warsawDayStartMs` (63) / `warsawDayEndMs` (111) — koniec dnia = 1 ms przed nastąpną północną warszawską (DST); resolver `resolveAdminDataDate` (366); katalog do UI `listAdminDataCollections` (378); **`hasDateSupport` (400) / `getDateSupportType` (408)** — zachowane do klasyfikacji, **nie blokują już `startAdminDataDeleteAll`**; klasyfikacja `classifyAdminDataDocument` (450); `AdminDataError` (492); strażnicy `wymaganAdmin` (500) / `sprawdzRoleAdmina` (507); serwis zadań: `startAdminDataAnalysis` (611), krok skanu `krokAnaliza` (639), krok usuwania z preflightem `krokUsuwanie` (741), `advanceAdminDataJob` (851), `listAdminDataJobs` (877), `startAdminDataDelete` (900); **nowe API: `listAdminDataRecords` (925), `deleteAdminDataRecord` (977), `startAdminDataDeleteAll` (1020) — teraz pozwala na kolekcje z `dateSupport` (tylko `protected` blokuje), `getAdminDataSummary` (554–589)** — zbiera diagnostykę per kolekcję (dostępność `count()`, błędy, spróbowane kształty, typ snapshotu), loguje **jeden zbiorczy `console.warn`** na wywołanie; **`zliczDokumenty` (ok. 460–537)** — wyciąga **pierwszą skończoną liczbę z `Object.values(snap.data())`**, obsługuje kształty `{ count: N }`, `{ innyAlias: N }`, `{ value: N }`, `{ count: { value: N } }`, `{ count: { count: N } }`, zachowuje `snap.size` jako fallback, loguje **jedną diagnostykę `[zliczDokumenty][diag]` na wywołanie** (countAvailable, errors, triedShapes, finalShape, firebase-admin version, snapCtor); eksporty helperów do testów (`_internal`).
- **Normalizacja kolekcji**: `normalizujNazweKolekcji` (372), `normalizujKolekcje` (378) — używane w `listAdminDataJobs` (877) do wyświetlania nazw z tablicy obiektów.
- Regulacje dat: tylko jawne pola biznesowe lub ID okresu, bez fallbacku na `updatedAt`; marketing (`dataOd`/`dataDo`) liczy przecińcięcie do podglądu, a kasuje tylko pełne zawarcie; `sprzątanie` usuwa jedynie dopasowane wpisy `paki.*`; `plany_miesieczne`/`grafiki`/`premie_*` po formacie ID (`RRRR-MM`); `raporty_*` po ID `YYYY-MM-DD`.
- `functions/src/logika.js`: `wyslijDoOdbiorcow` (41), tokeny z `pushTokens` po `userId`, dedup create w `pushWysylki` po `documentId + '_' + uid` (65–78), czyszczenie błędnych tokenów.
- `functions/src/index.js` **`wyslijPrzypomnieniaNotatek`** (200–220) — `onSchedule` **`0 9,13 * * *`** (201), `timeZone: 'Europe/Warsaw'` (202), filtr `status == 'niezrealizowana'` (209), odbiorcy = admini (211), logika w `notatki.js`.
- `functions/src/notatki.js`: stałe `STREFA_NOTATEK` (10), `GODZINY_PRZYPOMNIEN` (11 = 9:00/13:00), `OPCJE_DNI` (12 = `[5,3,2,1,0]`); czysta logika `przypomnieniaDoWyslania` (93), `dokumentWysylki` (129); `przetworzPrzypomnieniaNotatek` (134) wysyła FCM i dopisuje znaczniki `data|godzina|opcjaN` (eksport 172).
- `functions/src/kontekst.js`: `utworzKontekst` (7) — getDoc/listy/tokeny/rezerwacja wysyłki/wysyłka FCM (payload z tytułem, treścią, ikoną, badge).
- `functions/src/testy.js` (289 linii): testy Node bez deployu — `wyslijDoOdbiorcow` + `maskToken` (16), testy `js/core/czas-blokady.js` (44–47), kontrola eksportów `index.js` i regionu `europe-central2` (155–161, 245).
- `functions/src/admin-dane.test.js` (966 linii): 35 testów na mocku in-memory Firestore — resolver dat i DST, katalog kolekcji, klasyfikacja (w tym `sprzątanie`), serwis zadań: auth/rola przy każdym kroku, włączone zadania, drift podglądu (`failed-precondition`), wznowienie po snapshot ID, ochrona `admin_data_jobs`, cząstkowy błąd, **regresja `zliczDokumenty` (mock `count()` → `data() => ({ count })`, asercja braku fallbacku do paginacji), nowe testy kształtów SDK**. **Testy: 12/38 klient (statystyki.js), 35/342 serwer (admin-dane.test.js)**. `npm --prefix functions test` uruchamia `src/testy.js` i ten plik (`functions/package.json`).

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