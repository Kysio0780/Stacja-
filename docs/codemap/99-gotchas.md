# 99-gotchas.md — pułapki i twarde reguły

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).

## Firestore i uprawnienia

- Reguły `firestore.rules`: `jestAdminem()` = `uzytkownicy/{uid}.data.rola == 'admin'` (11–15); `tpsy` ma osobny match (52–56): read/create/update dla zalogowanych, delete TYLKO admin; **`notatki` ma osobny match (67–69): read/write TYLKO admin (admin-only moduł)**; `/uzytkownicy/{dokument}` (61–64): read dla zalogowanych, write TYLKO admin (blokada eskalacji `rola='admin'`), a reguła ogólna (71–73) dodatkowo wyklucza `uzytkownicy` i `notatki`; reszta przez `kolekcjaAplikacji` (22–49); `pushTokens`/`pushObecnosc`/`pushWysylki` z ograniczeniami per-uid, read=false.
- Autoryzacja zawsze po stronie reguł (serwer), nie tylko ukrycia przycisku w UI. Uwaga: `finanse_prognoza`/`finanse_rozliczenie`/`finanse_budzet` siedzą w `kolekcjaAplikacji` (44–46), czyli czyta/pisze je każdy zalogowany — moduł jest tylko ukryty w UI.
- Testy reguł/emulatora Firestore uruchamiaj TYLKO po osobnym zleceniu użytkownika; bez emulatora `scripts/test-firestore-rules.js` daje tylko testy statyczne (brak Javy w środowisku).

## Service Worker i cache

- `sw.js` cache `spapp-shell-v30` (linia 7); nawigacja zawsze z sieci (cache jako fallback); `skipWaiting` (14) + `clients.claim` (22) — nowy SW przejmuje kontrolę od razu.
- Cache-busting: `index.html` ma `?v=...` przy każdym CSS (linie 20–30) i skrypcie (1773–1826); wersje wpisywane ręcznie (data, np. `20261210a`) — `scripts/prepare-web.js` ich NIE generuje.
- `sw.js` NIE cache'uje `functions/**` ani Firestore — same statyczne assety.

## Encoding i BOM

- Wszystkie pliki JS/CSS/HTML: **UTF-8 bez BOM**. Wideo: BOM na początku pliku (EF BB BF) psuje moduły ES (`SyntaxError: Unexpected token`).
- `docs/codemap/*.md` historycznie z BOM — przy edycji **zapisywać bez BOM** (PowerShell `[IO.File]::WriteAllText(..., [System.Text.Encoding]::UTF8)`).

## Zdjęcia: data URL vs Storage

- Planogramy, Wiadomości, Sprzątanie → zdjęcia jako **data URL w dokumencie Firestore** (limit 1 MiB/dokument, kompresja `utils.js`).
- **Notatki → zdjęcia w Firebase Storage** (`notatki/{notatkaId}/...`), w dokumencie tylko URL + `zdjecieSciezka` ścieżka w Storage. `storage.rules` (11–16): ścieżka `notatki/{notatkaId}/{plik}` tylko dla admina (`jestAdminem()` 4–8), max 2 MB, `image/(jpeg|png|webp)`; reszta ścieżek zablokowana — nowy moduł ze zdjęciami w Storage wymaga dopisania reguły.
- `storage-stats.js`: `KOLEKCJE_ZE_ZDJECIAMI` = `[planogramy, wiadomosci, sprzatanie]` — **Notatki NIE** (licznik dolicza długość linku, nie rozmiar pliku).

## Timer przypomnień Notatek

- Lokalny (`js/modules/notatki.js`): `uruchomPrzypomnieniaNotatki` (691) — `setTimeout` do najbliższej granicy **9:00 / 13:00** (Europe/Warsaw) w dniach pasujących do wybranych opcji `[5,3,2,1,0]`; `zatrzymajPrzypomnieniaNotatki` (729) czyści timery.
- Cloud Function (`functions/src/notatki.js`): `onSchedule` **`0 9,13 * * *`** (cron), filtruje `status == 'niezrealizowana'`, opcje dni przed terminem, wysyła FCM przez `wyslijDoOdbiorcow`; pokrywa zamkniętą apkę.
- **Dwie warstwy** (lokalna + FCM) = bezpiecznik; nie usuwać żadnej bez zastąpienia.
- **Zmiana terminu** zeruje znaczniki wysyłki (`przypomnieniaWyslane`) — są powiązane z opcją-dni (`data|godzina|opcjaN`).

## Biometria — brak PIN fallback

- `auth.js`: `odblokujBiometria` (162) — limit 2 próby; po 2 błędach **tylko "Wyloguj"**, brak opcji PIN/hasła.
- Blokada treści: `#blokada-biometryczna` (`inert` + `aria-hidden`) — `ustawBlokadeTresci` (121).
- Timer bezczynności: `zaplanujTimerBezczynnosci` (67) + `rejestrujSluchaczeBezczynnosci` (225); próg z `settings.js` (`prawidlowyCzasBiometrii`, dozwolone 1/3/5 min).

## Router i ładowanie modułów

- `router.js` jedyny dispatcher: `hashchange` → `otworzModul` → woła `window.zaladuj*` / `sprawdz*`.
- **Moduł niezaładuje się** = brak `window.zaladujXxx` → router loguje błąd, UI zostaje puste. Sprawdź `index.html` kolejność `<script>` (core → modules → auth OSTATNI).
- `auth.js` ładuje się ostatnio (1826) i uruchamia aplikację (`onAuthStateChanged` 427).

## GitHub Actions / Capacitor

- `build-apk.yml` buduje na `ubuntu-latest` + `actions/setup-node` + `actions/setup-java` (JDK 17) + `android-sdk`; klucz podpisu z `secrets.KEYSTORE_*`.
- **Nie zmieniaj `android/app/build.gradle` ręcznie** — versionCode/versionName z `package.json` (skrypt `scripts/version-bump.ps1`).
- Artefakt `app-release.apk` ważny 90 dni; `app-debug.apk` do testów wewnętrznych.

## Push przez GitHub API (docs only)

- Token: fine-grained (Vault), scope `Contents: Read/Write` na `Kysio0780/Stacja-`.
- `scripts/push-docs-github-api.ps1`: tworzy bloby → tree → commit (parent = HEAD `main`) → aktualizuje ref `refs/heads/main` (fast-forward). **Nie force-push**.
- Commity `docs/` nie zmieniają SHA kodu w nagłówku mapy — HEAD w mapie to zawsze SHA ostatniego commitu **kodu**.

## Narzędzie admina Dane (przebudowane — jedna ścieżka przez `getAdminDataSummary`)

- **Nowy przepływ UI** (`statystyki.js`): `window.danePobierzDane` (781) → `daneWyladujPodsumowieZdalne` (759) → `getAdminDataSummary` (callable, 482 w admin-dane.js, eksport 224 w index.js) → `daneRenderujListeZdalne` (800) → lista 3 grup ("Kolekcje z datą" / "Kolekcje bez daty" / "Chronione") z licznikami i filtrem `#dane-szukaj` (807).
- **Modal rekordów**: `window.daneOtworzKolekcja` (834) → `daneWyladujRekordyModal` (844) (paginacja 20, stała `DANE_REKORDY_STRONA` 832, serwer `listAdminDataRecords` cap 50) → `daneWyladujDalszyStronRekordyModal` (864) → `window.daneZamknijModalKolecja` (971, Escape/overlay/btn).
- **Kosz pojedynczego rekordu w modalu**: `window.daneUsunRekordModal` (913) → `deleteAdminDataRecord` (tylko `!c.protected`).
- **„Usuń wszystko” w modalu**: `window.daneRozpocznijUsuniecieWszystkichModal` (933) — wpisanie nazwy + confirm + **ostrzeżenie dla `dateSupport`** (946–948) → `startAdminDataDeleteAll` (teraz **pozwala na kolekcje z `dateSupport`, tylko `protected` blokuje**).
- **Usunięte strażnice**: `hasDateSupport` **nie blokuje już** `startAdminDataDeleteAll` (dawniej odrzucało `dateSupport===true` w linii 1044); teraz sprawdzane tylko `protected`. Klasyfikacja `hasDateSupport`/`getDateSupportType` (400/408) zachowana do wyświetlania w grupach.
- **Stare callable analityczne** (`startAdminDataAnalysis`, `advanceAdminDataJob`, `listAdminDataJobs`, `startAdminDataDelete`) **nie są już wywoływane z UI** — eksporty zostały w `index.js` dla kompatybilności/wdrożeń, ale ścieżka kliencka idzie wyłącznie przez `getAdminDataSummary` + `listAdminDataRecords` + `deleteAdminDataRecord` / `startAdminDataDeleteAll`.
- **Ostrzeżenia treści**: `daneOpisOstrzezeniaZawartosci` (943–948) dla `uzytkownicy`, `system_ustawienia`, `preferencje_uzytkownika` (pojawia się w modalu przed "Usuń wszystko").
- **Opis kolekcji**: `daneOpisKolekcji` (786–791) — skraca do `"a, b, c +N"`.
- **Obsługa błędów**: `daneFunkcjaNiezaimplementowana` (644) wykrywa `not-found`/`unimplemented` z callable.
- **Stan**: `danePodsumowieZdalne` (756), `daneModalStan` (831), `DANE_REKORDY_STRONA` = 20 (832).
- **Firestore**: **bez zapisów** — przepływ Dane idzie przez callable `getAdminDataSummary`, `listAdminDataRecords`, `deleteAdminDataRecord`, `startAdminDataDeleteAll`; `getDocs` tylko w statystykach.
- **CSS**: `09-modules-misc.css` sekcja "Dane bazy (admin)" od 621, nowe `.dane-grupa*`, `.dane-kol-row`, `.dane-rekord-modal` od 797.
- **HTML**: `#modul-dane` (index.html:533–558, bez pól dat, przycisk „Pobierz dane z serwera”), `#modal-dane-kolekcja` (561–571).
- **Testy**: **12 testów / 38 asercji** klient (`scripts/test-admin-dane-client.js`), **35 testów / 342 asercje** serwer (`functions/src/admin-dane.test.js`) — w tym regresja `zliczDokumenty` (mock `count()` → `data() => ({ count })`, asercja braku fallbacku do paginacji), nowe testy kształtów SDK.
- **Pułapka SDK `count()` — kształt bywa różny**: `AggregateQuerySnapshot.data()` **nie zawsze zwraca `{ count: N }`** — w praktyce spotyka się `{ innyAlias: N }`, `{ value: N }`, `{ count: { value: N } }`, `{ count: { count: N } }`. Kod w `zliczDokumenty` (admin-dane.js:460–537) **wyciąga pierwszą skończoną liczbę z `Object.values(snap.data())`** (rekurencyjnie w zagnieżdżonych obiektach), zachowuje `snap.size` jako fallback. **Diagnostyka jest logowana raz na wywołanie** (`[zliczDokumenty][diag]`): countAvailable, errors, triedShapes, finalShape, firebase-admin version, snapCtor. Brak skończonej liczby = fallback do paginacji + log diagnostyki.
- **Pułapka `getAdminDataSummary` — zbiorczy log**: zbiera diagnostykę per kolekcję (które użyły paginacji), loguje **jeden `console.warn`** na wywołanie: liczba kolekcji z fallbackiem + ich nazwy (admin-dane.js:580–587). Każdy `count` przechodzi przez `Number.isFinite`; `NaN`/`undefined` są zerowane przed sumowaniem `total`.
- **Pułapka**: bezpośrednie klienckie ścieżki masowego kasowania (`usunDaneAplikacji`, `usunDaneSerwera`, `usunDaneKategoriiZakresu`, `uruchomProcedureUsuwaniaDanych`) usunięte — nie przywracaj; kasowanie tylko przez callable i potwierdzenie w modalu. Nazwy kolekcji w `onclick` wymagają `ucieczkaHtml(ucieczkaJs(...))`.

## Podglądy zdjęć (aparat.js — widget `.zdjecie-dodawanie`)

- **Unified picker**: `przełączWyborZdjecia` (145) otwiera menu Galeria / Aparat przy kliknięciu okrągłego przycisku (+) w kontenerze `.zdjecie-dodawanie`. `wybierzZdjecieZGalerii` (165) otwiera `input[type=file] accept="image/*" capture="environment"`; po wyborze pliku woła `dodajPlikDoZdjec` (212).
- **Podglądy (od 224)**: `odswiezPodgladyZdjec` iteruje `ZDJEC_URLI` (WeakMap URL→plik) i buduje miniaturki 64 px (`height: 64px`, `border-radius: 8px`, `object-fit: cover`) lub fallback ikona `#bi-camera` + nazwa pliku. Licznik „wybrano N” (`.zdjecie-licznik` 282, dynamiczny). Przycisk „×” (`.zdjecie-usun` 268) czyści wybór i odwołuje `URL.revokeObjectURL` (272).
- **Czyszczenie globalne**: `window.czysczZdjecia` (304) — odwołuje wszystkie `URL`, czyści `input[type=file]` (w tym `DataTransfer`), odświeża podglądy.
- **Auto-czyszczenie po zamknięciu modala** (338–354): przycisk Zamknij/Anuluj, klik w overlay, Escape — wołają `window.czysczZdjecia`. Bez tego ObjectURL-y wyciekają do zamknięcia karty.
- **CSS**: `08-modals-zoom-gallery.css` (aparat), `09-modules-misc.css:924` (`.zdjecie-podglad`, `.zdjecie-usun`; `.zdjecie-licznik` dynamiczne).
- **Pułapka**: `URL.createObjectURL` musi mieć parę `revokeObjectURL` przy każdym usunięciu/czyszczeniu — brak parowania = wyciek pamięci (blob URL trzyma plik w pamięci). `DataTransfer` w `input[type=file]` czyszczony jawnie (322), bo `value = ''` nie czyści plików wybranych programowo.

## Mapa kodu — utrzymanie

- Po pushu kodu aktualizuj `docs/CODEMAP.md` i pliki `docs/codemap/*` osobnym commitem docs; nagłówek wskazuje SHA commita kodu, nie commita docs.
- Sprawdzaj numery linii w stanie bieżącego commita — po dodaniu modułu Dane przesunęły się wszystkie `<script defer>` (config 1817 – auth 1873) i numeracja w `functions/src/index.js`.