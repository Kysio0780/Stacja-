# 99-gotchas.md — pułapki i twarde reguły

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `d42982d` (SHA kodu: admin Dane — system_ustawienia protected, UID lista w module Dane, statystyki.js cache-bust 20261215d, invalid-argument dla protected/nieistniejących, testy 45/396 server + 22/81 client).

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

## Narzędzie admina Dane (analiza + usuwanie zakresowe)

- Pierwszy `advanceAdminDataJob` po `startAdminDataDelete` to preflight, nie kasowanie. Serwer porównuje żywy zestaw kandydatów ze snapshotem podglądu; przy drifcie zapisuje `status: 'wymaga_ponownego_podgladu'` i rzuci `failed-precondition` (`functions/src/admin-dane.js:741`). Klient musi rozpoznać ten błąd i wyczyścić podgląd (`daneToBladNieaktualnegoPodgladu`, `statystyki.js:736`) — status nie wraca w wyniku.
- Zakres dat w UI jest wyłącznie zakresem podglądu. `startAdminDataDelete` nie przyjmuje `from/to`; bierze je z zadania analizy (`admin-dane.js:900`). Zmiana pola dat musi blokować usuwanie (`daneZakresPodgladuAktualny`, `statystyki.js:706`), inaczej potwierdzenie pokazywałoby inny zakres niż faktycznie kasowane.
- 35 kolekcji aplikacji + 2 chronione (`admin_data_jobs`, `system_ustawienia`) = 36 wpisów analizy. Obie chronione są widoczne z liczbą dokumentów, nigdy nie wybieralne do usunięcia (`listAdminDataRecords` odrzuca je jako `invalid-argument`). Kolekcje bez potwierdzonej daty (`planogramy`, `prosby_o_zmiany`, `system_ustawienia`, `zdjecia`, `uzytkownicy`, `preferencje_uzytkownika`, `push*`, `finanse_*`, `premie_dodatkowe`) mają `dateSupported = false` — fail-closed, brak fallbacku na `updatedAt`.
- `grafiki` ma resolver daty: ID `RRRR-MM`, `kind: month`. `planogramy` resolvera nie ma (tylko `dataUmieszczenia`/`updatedAt` — daty techniczne).
- `eligibleDocuments` % `eligibleEntries`: dokument liczony raz, wpisy zagnieżdżone (np. `paki` w `sprzątanie`) osobno; tabela pokazuje dokumenty, podgląd potwierdzenia dodatkowo liczbę wpisów.
- `DANE` = strefa `Europe/Warsaw`: dzień to pełny dzień kalendarzowy, a `warsawDayEndMs` = 1 ms przed nastąpną północną (23 h/25 h przy DST). Nie licz zakresu stałymi 24 h.
- Zadanie jest własnością admina: `advanceAdminDataJob`/`listAdminDataJobs`/`startAdminDataDelete` sprawdzają `ownerUid` i ponownie czytają `uzytkownicy/{uid}.rola` przy każdym kroku; zmiana roli w trakcie blokuje dalsze kroki bez mutacji.
- Preflight i odczyt celów nie są stronnicowane (`db.collection(nazwa).get()`, `cele.get()` bez limitu) — przy bardzo dużych kolekcjach ryzyko przekroczenia limitu 60 s / 256 MiB funkcji.
- `usunDaneRaportow` (`js/modules/raporty.js`) nadal kasuje bezpośrednio z klienta i **nie** korzysta z callable `Dane` — osobny zakres, jeśli ma być ujednolicone.
- **Client helper**: `daneWywolajDane` (`statystyki.js:649`) odpakowuje `{ data }` z odpowiedzi `httpsCallable` — wszystkie 7 wywołań (`startAdminDataAnalysis`, `startAdminDataDelete`, `advanceAdminDataJob`, `listAdminDataJobs`, `listAdminDataRecords`, `deleteAdminDataRecord`, `startAdminDataDeleteAll`) idą przez ten helper.
- **Serwer**: 7 callable w `functions/src/index.js` (168, 176, 184, 192, 200, 208, 216) robią `throw mapujBladAdminData(e)` zamiast `return` — błędy serwera (w tym `failed-precondition` przy drificie) trafiają do klienta jako `HttpsError`.
- **Nowe API serwerowe** (`functions/src/admin-dane.js`):
  - `listAdminDataRecords` (925): paginacja po `documentId`, cap 50/stronę; zwraca `{ records: [{ id, daty }], nextCursor }`. Odrzuca chronione i nieznane kolekcje.
  - `deleteAdminDataRecord` (977): usuwa jeden dokument + wpis audytowy `typ: 'usuniecie_rekordu'` w `admin_data_jobs`. Odrzuca chronione/nieznane, `not-found` gdy brak dokumentu.
  - `startAdminDataDeleteAll` (1020): **cała kolekcja bez daty** (wymaga `typedName === collection`, odrzuca `hasDateSupport === true` i `protected === true`); tworzy zadanie `scope: 'wszesc'` z `from: null, to: null`, cele = wszystkie dokumenty kolekcji. Przeznaczone do wyczyszczenia konfiguracyjnych kolekcji bez daty (np. `prosby_o_zmiany`, `planogramy` — choć `planogramy` chroniona przez datę? nie, `dateSupported=false`).
- **Nowe UI w `statystyki.js`**:
  - Grupy w tabeli: `daneGrupyOtwarte` + `window.daneZgrupaPrzeklopnij` (zwijanie/rozwijanie grup "z datą / bez daty / chronione" i zadań).
  - Panel rekordów: `window.daneZRodzKolekcja` (rozwija), `daneWyladujPierwszyStroneRekord` / `daneWyladujDalszyStronRekordy` (paginacja po 20, serwer 50).
  - Kosz rekordu: `window.daneUsunRekordu` (tylko `!c.protected`).
  - „Usuń wszystko”: `window.daneRozpocznijUsuniecieWszystkich` (tylko `!c.dateSupport && !c.protected`, prompt nazwy + confirm).
  - `daneOpisKolekcji`: skraca długą listę do `"a, b, c +N"` (zastępuje `[object Object]`).
  - `daneOpisOstrzezeniaZawartosci`: ostrzeżenie dla `uzytkownicy`, `system_ustawienia`, `preferencje_uzytkownika`.
  - `daneFunkcjaNiezaimplementowana`: wykrywa `not-found`/`unimplemented` z callable (gdy funkcje nie są wdrożone).

## Mapa kodu — utrzymanie

- Po pushu kodu aktualizuj `docs/CODEMAP.md` i pliki `docs/codemap/*` osobnym commitem docs; nagłówek wskazuje SHA commita kodu, nie commita docs.
- Sprawdzaj numery linii w stanie bieżącego commita — po dodaniu modułu Dane przesunęły się wszystkie `<script defer>` (config 1825 – auth 1881) i numeracja w `functions/src/index.js`.

## Nowe pułapki (od SHA d42982d)

- **Firebase Admin SDK `count()` → `AggregateQuery.get()`**: stare `ref.get().size` NIE DZIAŁA w SDK 10 modular. Prawidłowy wzorzec: `const aq = ref.count(); const snap = await aq.get(); const count = snap.data().count;` — używany w `admin-dane.js:489–579` (`zliczDokumenty`). Wersja SDK: `admin.SDK_VERSION` lub `process.env.FIREBASE_ADMIN_SDK_VERSION` (nie kodować na sztywno).
- **KATALOG_KOLEKCJI = 36 wpisów** (35 kolekcji aplikacji + 2 chronione: `admin_data_jobs`, `system_ustawienia` z `protected: true`). Nowe od 52d0f2b: `grafik`, `grafik_obrazy`, `raporty`, `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`, `pule_premii`, `premia_konfiguracja`, `pushTesty`. `grafik`/`grafik_obrazy`/`grafiki` mają resolver daty (ID `RRRR-MM`, `kind: month`). `raporty*` resolvera nie mają (tylko `updatedAt` — techniczne). `pule_premii`/`premia_konfiguracja`/`pushTesty` — konfiguracyjne, bez daty biznesowej. `dateSupported: false` = fail-closed.
- **`isCollectionAllowed(collectionName, db)`** (admin-dane.js:470–477) — strażnik wywoływany w **3 callables**: `listAdminDataRecords`, `deleteAdminDataRecord`, `startAdminDataDeleteAll`. Zwraca `false` **tylko gdy `protected === true`** (np. `admin_data_jobs`, `system_ustawienia`). Kolekcje z datą (`dateSupported: true`) są **dozwolone** — guard `hasDateSupport` usunięty z `startAdminDataDeleteAll`. Spoza katalogu sprawdza realne istnienie przez `db.listCollections()`. Działanie: odrzuca wywołanie `invalid-argument` z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.` Nie chroni przed ręcznym `deleteDoc` z klienta (reguły Firestore to oddzielna warstwa).
- **Błędy callable**: 7 eksportów `onCall` rzucają `throw mapujBladAdminData(e)`; dla `protected` i nieistniejących kolekcji zwracają `invalid-argument` z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.` (nie `permission-denied`).
- **UID lista w module Dane**: nowa sekcja w `index.html` (`#dane-uzytkownicy-panel` 567, `#dane-uzytkownicy-lista` 568) i `statystyki.js` (`danePrzelaczUzytkownicy` 875, `daneWyladujUzytkownikow` 812, `daneRenderujUzytkownikow` 853, `daneKopiujUid` 889, `kluczSortowaniaPracownika` 916); pobiera przez `listAdminDataRecords` z `system_ustawienia` (chroniona).
- **Cache-bust**: `statystyki.js?v=20261215d` (index.html:1877), `aparat.js?v=20261215b` (index.html:1880).
- **Testy**: serwer 45/396, klient 22/81 (nowe testy UID).