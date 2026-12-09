# 05-mniejsze.md — push, FCM, tooling

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `d42982d` (SHA kodu: admin Dane — system_ustawienia protected, UID lista w module Dane, statystyki.js cache-bust 20261215d, invalid-argument dla protected/nieistniejących, testy 45/396 server + 22/81 client).

## Push w aplikacji (`js/modules/push.js`)

- `pushDostepny` (24), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `zapiszTokenPush` (152), `usunTokenPush` (175).
- Firestore: `pushTokens` (token+userId+data); `pushObecnosc`/`pushWysylki` zapisują Functions (`logika.js`), nie `push.js`. Web: import `firebase-messaging.js` w inline-module (`index.html:1832`) + rejestracja `sw.js` (`index.html:1887`); natywnie: `window.NativeBridge.PushNotifications` (native-entry.js:22).
- Foreground: flaga w `pushObecnosc` supresuje wysyłkę <120 s (`logika.js:5` `MAX_OBECNOSCI_MS`).

## Cloud Functions (FCM + callable admina Dane)

- `functions/src/index.js` (221 linii): `OPCJE` region `europe-central2` + timeout/pamięć (26–30); triggerery — `onDocumentCreated`: `wiadomosci/{docId}` (34), `misje/{docId}` (50), `marketing/{docId}` (109); `onDocumentUpdated`: zmiana statusu misji (68); `onDocumentWritten`: `grafiki/{miesiac}` publikacja (88), `raporty_paliwa/{data}` ryzyko stockoutu (128); `onSchedule` przypomnienia Notatek (200).
- **Callable admina Dane** (155–196): `adminDataDeps()` (155) wstrzykuje `db` + `FieldValue.delete()`; `mapujBladAdminData` (159) mapuje `AdminDataError` na `HttpsError`, inne błędy przepuszcza. **7 eksportów `onCall` w `europe-central2` rzucają teraz `throw mapujBladAdminData(e)` zamiast `return`**: `startAdminDataAnalysis` (168), `advanceAdminDataJob` (176), `listAdminDataJobs` (184), `startAdminDataDelete` (192), **`listAdminDataRecords` (200), `deleteAdminDataRecord` (208), `startAdminDataDeleteAll` (216)**.
- `functions/src/admin-dane.js` (1356 linii): **katalog 35 kolekcji aplikacji + 2 chronione (`admin_data_jobs`, `system_ustawienia`) = 36 wpisów** (`KATALOG_KOLEKCJI` 217); `warsawDayStartMs` (63) / `warsawDayEndMs` (111) — koniec dnia = 1 ms przed nastąpną północną warszawską (DST); resolver `resolveAdminDataDate` (373); katalog do UI `listAdminDataCollections` (385); **`hasDateSupport` (439) / `getDateSupportType` (447)**; **`isCollectionAllowed` (470–477)** — strażnik wywołany w 3 callables (`listAdminDataRecords`, `deleteAdminDataRecord`, `startAdminDataDeleteAll`), odrzuca **tylko `protected === true`** (kolekcje z datą są dozwolone, guard `hasDateSupport` usunięty z `startAdminDataDeleteAll`); spoza katalogu sprawdza realne istnienie przez `db.listCollections()`; klasyfikacja `classifyAdminDataDocument` (651); `AdminDataError` (693); strażnicy `wymaganAdmin` (701) / `sprawdzRoleAdmina` (708); serwis zadań: `startAdminDataAnalysis` (812), krok skanu `krokAnaliza` (840), krok usuwania z preflightem `krokUsuwanie` (942), `advanceAdminDataJob` (1056), `listAdminDataJobs` (1082), `startAdminDataDelete` (1105); **nowe API: `listAdminDataRecords` (1185), `deleteAdminDataRecord` (1233), `startAdminDataDeleteAll` (1274)**; eksporty helperów do testów (`module.exports` 1322, `_internal` 1340).
- **`zliczDokumenty` (489–579)** — nowy wzorzec zliczania: `ref.count()` → `AggregateQuery` → `await aq.get()` → `snapshot.data().count` (SDK 10 modular), zastępuje stare `get().size`; używany w `krokAnaliza` i `krokUsuwanie` do liczenia dokumentów i wpisów zagnieżdżonych (`paki` w `sprzatanie`); wersja SDK z `admin.SDK_VERSION` lub `process.env.FIREBASE_ADMIN_SDK_VERSION`; diagnostyka `countAvailable`, `triedShapes`, `finalShape`.
- **`getAdminDataSummary` (581–?)** — diagnostyka per kolekcja dla narzędzia Dane: zwraca listę wszystkich znanych/odkrytych kolekcji z liczbą dokumentów (przez `zliczDokumenty`), `dateSupported`, `protected`, `source`; używa `db.listCollections()` do wykrycia kolekcji spoza katalogu.
- **Normalizacja kolekcji**: `normalizujNazweKolekcji` (372), `normalizujKolekcje` (378) — używane w `listAdminDataJobs` (1082) do wyświetlania nazw z tablicy obiektów.
- **Błędy callable**: 7 eksportów `onCall` w `europe-central2` rzucają `throw mapujBladAdminData(e)`; dla `protected` i nieistniejących kolekcji zwracają `invalid-argument` z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.` (nie `permission-denied`).
- Regulacje dat: tylko jawne pola biznesowe lub ID okresu, bez fallbacku na `updatedAt`; marketing (`dataOd`/`dataDo`) liczy przecińcięcie do podglądu, a kasuje tylko pełne zawarcie; `sprzątanie` usuwa jedynie dopasowane wpisy `paki.*`; `plany_miesieczne`/`grafiki`/`premie_*` po formacie ID (`RRRR-MM`); `raporty_*` po ID `YYYY-MM-DD`.
- `functions/src/logika.js`: `wyslijDoOdbiorcow` (41), tokeny z `pushTokens` po `userId`, dedup create w `pushWysylki` po `documentId + '_' + uid` (65–78), czyszczenie błędnych tokenów.
- `functions/src/index.js` **`wyslijPrzypomnieniaNotatek`** (200–220) — `onSchedule` **`0 9,13 * * *`** (201), `timeZone: 'Europe/Warsaw'` (202), filtr `status == 'niezrealizowana'` (209), odbiorcy = admini (211), logika w `notatki.js`.
- `functions/src/notatki.js`: stałe `STREFA_NOTATEK` (10), `GODZINY_PRZYPOMNIEN` (11 = 9:00/13:00), `OPCJE_DNI` (12 = `[5,3,2,1,0]`); czysta logika `przypomnieniaDoWyslania` (93), `dokumentWysylki` (129); `przetworzPrzypomnieniaNotatek` (134) wysyła FCM i dopisuje znaczniki `data|godzina|opcjaN` (eksport 172).
- `functions/src/kontekst.js`: `utworzKontekst` (7) — getDoc/listy/tokeny/rezerwacja wysyłki/wysyłka FCM (payload z tytułem, treścią, ikoną, badge).
- `functions/src/testy.js` (289 linii): testy Node bez deployu — `wyslijDoOdbiorcow` + `maskToken` (16), testy `js/core/czas-blokady.js` (44–47), kontrola eksportów `index.js` i regionu `europe-central2` (155–161, 245).
- `functions/src/admin-dane.test.js` (966 linii): **45 testów / 396 asercji** na mocku in-memory Firestore — resolver dat i DST, katalog kolekcji (36 wpisów, 2 chronione), klasyfikacja (w tym `sprzątanie`), `isCollectionAllowed`, `zliczDokumenty` AggregateQuery, oraz serwis zadań: auth/rola przy każdym kroku, włączone zadania, drift podglądu (`failed-precondition`), wznowienie po snapshot ID, ochrona `admin_data_jobs` i `system_ustawienia`, cząstkowy błąd. `npm --prefix functions test` uruchamia `src/testy.js` i ten plik (`functions/package.json`).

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