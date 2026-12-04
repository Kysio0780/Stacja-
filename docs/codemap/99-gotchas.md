# 99-gotchas.md — pułapki i twarde reguły

Data: 2026-12-04 18:05 (Europe/Warsaw). HEAD `main`: `cdfb6b5c5211e70812174338245c6b87a5d23833`.

## Firestore i uprawnienia

- Reguły `firestore.rules`: `jestAdminem()` = `uzytkownicy/{uid}.data.rola == 'admin'` (11–15); `tpsy` ma osobny match (52–56): read/create/update dla zalogowanych, delete TYLKO admin; **`notatki` ma osobny match (67–69): read/write TYLKO admin (admin-only moduł)**; `/uzytkownicy/{dokument}` (61–64): read dla zalogowanych, write TYLKO admin (blokada eskalacji `rola='admin'`), a reguła ogólna (71–73) dodatkowo wyklucza `uzytkownicy` i `notatki`; reszta przez `kolekcjaAplikacji` (22–49); `pushTokens`/`pushObecnosc`/`pushWysylki` z ograniczeniami per-uid, read=false.
- Autoryzacja zawsze po stronie reguł (serwer), nie tylko ukrycia przycisku w UI.
- Testy reguł/emulatora Firestore uruchamiaj TYLKO po osobnym zleceniu użytkownika; bez emulatora `scripts/test-firestore-rules.js` daje tylko testy statyczne (brak Javy w środowisku).

## Service Worker i cache

- `sw.js` cache `spapp-shell-v30` (linia 7); nawigacja zawsze z sieci (cache jako fallback); `skipWaiting` + `clients.claim` (linia 21–22) — nowy SW przejmuje kontrolę od razu.
- Cache-busting: `index.html` ma `?v=...` na każdym skrypcie/CSS (linia 1671–1727); wersja generowana przez `npm run build` (hash zawartości).
- `sw.js` NIE cache'uje `functions/**` ani Firestore — same statyczne assety.

## Encoding i BOM

- Wszystkie pliki JS/CSS/HTML: **UTF-8 bez BOM**. Wideo: BOM na początku pliku (EF BB BF) psuje moduły ES (`SyntaxError: Unexpected token`).
- `docs/codemap/*.md` historycznie z BOM — przy edycji **zapisywać bez BOM** (PowerShell `[IO.File]::WriteAllText(..., [System.Text.Encoding]::UTF8)`).

## Zdjęcia: data URL vs Storage

- Planogramy, Wiadomości, Sprzątanie → zdjęcia jako **data URL w dokumencie Firestore** (limit 1 MiB/dokument, kompresja `utils.js`).
- **Notatki → zdjęcia w Firebase Storage** (`notatki/{notatkaId}/...`), w dokumencie tylko URL + `zdjecieSciezka` ścieżka w Storage.
- `storage-stats.js`: `KOLEKCJE_ZE_ZDJECIAMI` = `[planogramy, wiadomosci, sprzatanie]` — **Notatki NIE** (licznik dolicza długość linku, nie rozmiar pliku).

## Timer przypomnień Notatek

- Lokalny (`js/modules/notatki.js`): `uruchomPrzypomnieniaNotatek` (654) — `setTimeout` do najbliższej granicy **9:00 / 13:00** (Europe/Warsaw), powtarza co 24h dla niezrealizowanych; `zatrzymajPrzypomnieniaNotatek` (692) czyści timery.
- Cloud Function (`functions/src/notatki.js`): `onSchedule` **`0 9,13 * * *`** (cron), wysyła FCM przez `wyslijDoOdbiorcow`; pokrywa zamkniętą apkę.
- **Dwie warstwy** (lokalna + FCM) = bezpiecznik; nie usuwać żadnej bez zastąpienia.

## Biometria — brak PIN fallback

- `auth.js`: `odblokujBiometria` (162) — limit 2 próby; po 2 błędach **tylko "Wyloguj"**, brak opcji PIN/hasła.
- Blokada treści: `#blokada-biometryczna` (`inert` + `aria-hidden`) — `ustawBlokadeTresci` (121).
- Timer bezczynności: `zaplanujTimerBezczynnosci` (67) + `rejestrujSluchaczeBezczynnosci` (225); próg z `settings.js` (`prawidlowyCzasBiometrii`, dozwolone 1/3/5 min).

## Router i ładowanie modułów

- `router.js` jedyny dispatcher: `hashchange` → `otworzModul` → woła `window.zaladuj*` / `sprawdz*`.
- **Moduł niezaładuje się** = brak `window.zaladujXxx` → router loguje błąd, UI zostaje puste. Sprawdź `index.html` kolejność `<script>` (core → modules → auth OSTATNI).
- `auth.js` ładuje się ostatnio (1721) i uruchamia aplikację (`onAuthStateChanged` 427).

## GitHub Actions / Capacitor

- `build-apk.yml` buduje na `ubuntu-latest` + `actions/setup-node` + `actions/setup-java` (JDK 17) + `android-sdk`; klucz podpisu z `secrets.KEYSTORE_*`.
- **Nie zmieniaj `android/app/build.gradle` ręcznie** — versionCode/versionName z `package.json` (skrypt `scripts/version-bump.ps1`).
- Artefakt `app-release.apk` ważny 90 dni; `app-debug.apk` do testów wewnętrznych.

## Push przez GitHub API (docs only)

- Token: fine-grained (Vault), scope `Contents: Read/Write` na `Kysio0780/Stacja-`.
- `scripts/push-docs-github-api.ps1`: tworzy bloby → tree → commit (parent = HEAD `main`) → aktualizuje ref `refs/heads/main` (fast-forward). **Nie force-push**.
- Commity `docs/` nie zmieniają SHA kodu w nagłówku mapy — HEAD w mapie to zawsze SHA ostatniego commitu **kodu**.