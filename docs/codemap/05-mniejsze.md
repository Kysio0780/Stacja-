# 05-mniejsze.md — mniejsze moduły, Functions, tooling

Data: 2026-12-15 (Europe/Warsaw). HEAD `main`: `ba7b07f` (SHA kodu: feat(ikony): nowy zestaw ikon Stacja dla PWA i Androida - icon-192/512 render z SVG (192/512), assets/icon.png 1024, icon-foreground/background 1080, sw.js CACHE spapp-shell-v32).

---

## functions/src/admin-dane.js (1355 linii) — Callable Functions dla narzędzia Dane

### Katalog kolekcji — `KATALOG_KOLEKCJI` (217–293)
36 wpisów, **2 chronione** (`protected: true`):
- Z datą (19): `sprzedaz`, `misje`, `wiadomosci`, `marketing`, `tpsy`, `sprzatanie`, `plany_miesieczne`, `grafik`, `grafiki`, `notatki`, `raporty`, `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`, `potwierdzenia_obecnosci`, `liczenie`, `pule_premii`, `premie_statusy`, `premie_pule`.
- Bez daty (17): `grafik_obrazy`, `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `premia_konfiguracja`, `premie_dodatkowe`, `planogramy`, `prosby_o_zmiany`, `uzytkownicy`, `preferencje_uzytkownika`, `system_ustawienia` (chroniona), `zdjecia`, `pushObecnosc`, `pushTesty`, `pushTokens`, `pushWysylki`, `admin_data_jobs`.
- Chronione (2): `system_ustawienia`, `admin_data_jobs`.

### Główne funkcje (linie z `git show ddea977:functions/src/admin-dane.js | grep -n` — plik bez zmian od 5dab323)

| Funkcja | Linia | Opis |
|---------|-------|------|
| `resolveAdminDataDate` | 359 | Resolver daty dla kolekcji z `dateSupported` |
| `listAdminDataCollections` | 383 | Zwraca metadane wszystkich kolekcji (katalog + odkryte w Firestore), posortowane |
| `hasDateSupport` | 443 | Sprawdza `dateSupported` z katalogu |
| `getDateSupportType` | 448 | Zwraca `dateType` z katalogu |
| `isCollectionAllowed` | 470 | **Odrzuca TYLKO `protected === true`** — kolekcje z datami są dozwolone; spoza katalogu sprawdza istnienie w Firestore |
| `zliczDokumenty` | 489 | AggregateQuery `.get()` → `snapshot.data().count`; obsługa błędów uprawnień |
| `getAdminDataSummary` | 578 | Diagnostyka per kolekcja: count, dateSupported, protected, dateType, source |
| `classifyAdminDataDocument` | 651 | klasyfikacja dokumentu (data, typ, czy w katalogu) |
| `AdminDataError` | 693 | Klasa błędu z kodami callable (`unauthenticated`, `permission-denied`, `invalid-argument`, `not-found`, `failed-precondition`) |
| `wymaganAdmin` | 701 | Weryfikacja admin callable (`request.auth.uid` + rola w `uzytkownicy/{uid}`) |
| `sprawdzRoleAdmina` | 708 | Sprawdza pole `rola === 'admin'` |
| `startAdminDataAnalysis` | 811 | Tworzy job podglądu (skanuje katalog + odkryte, paginacja po 500) |
| `krokAnaliza` | 845 | Iteruje po katalogu, liczy dokumenty (pominięte chronione i bez daty), sumuje |
| `krokUsuwanie` | 942 | Usuwa dokumenty partiami `writeBatch` (500), pomija chronione, aktualizuje liczniki |
| `advanceAdminDataJob` | 1056 | Przejście do następnego kroku jobu |
| `listAdminDataJobs` | 1082 | Lista zadań admina |
| `startAdminDataDelete` | 1105 | Tworzy job usuwania (wymaga `previewJobId`, waliduje kolekcje) |
| `listAdminDataRecords` | 1185 | Stronicowanie rekordów (`pageSize`, `cursor.lastId`); **`invalid-argument` z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.`** dla protected/nieistniejących |
| `deleteAdminDataRecord` | 1233 | Usuwa pojedynczy rekord; ten sam błąd `invalid-argument` |
| `startAdminDataDeleteAll` | 1274 | Masowe usuwanie (wymaga `typedName` identycznego z `collection`); odrzuca chronione i z datą; `invalid-argument` z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.` |
| `module.exports` | 1336 | Eksport wszystkich callable |
| `_internal` | 1350 | Eksport funkcji pomocniczych do testów |

### Pułapki
- **`isCollectionAllowed` odrzuca TYLKO `protected === true`** — guard `hasDateSupport` usunięty z `startAdminDataDeleteAll` (dawniej odrzucał też kolekcje z datami).
- Callable zwracają **`invalid-argument`** (nie `permission-denied`) z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.` dla chronionych i nieistniejących.
- `zliczDokumenty` używa `AggregateQuery.get()` (nie `count()` bezpośrednio) — patrz `99-gotchas.md` punkt 1.
- Katalog = 36 wpisów (2 chronione). `system_ustawienia` i `admin_data_jobs` to jedyne z `protected: true`.

---

## functions/src/testy.js — Testy jednostkowe (Node)
- `czas-blokady.js` testy (44–47): `prawidlowyProg`, `czyMinelaBezczynnosc`.
- Uruchamiane osobno (`npm test` w `functions/`), nie częścią builda aplikacji.

---

## functions/src/index.js (257 linii) — wejście Functions (triggery + callable)
- Inicjalizacja: import SDK v2 (5–9), importy z `./admin-dane` (11–21), `./logika` (23), `./notatki` (24), `./kontekst` (25); `initializeApp()` (27), `db = getFirestore()` (28), wspólne `OPCJE` (~32).
- Triggery FCM na zapis dokumentu: `wyslijNowaWiadomosc` (38, `wiadomosci/{docId}`), `wyslijNowaMisje` (54, `misje/{docId}`), `wyslijZmianeStatusuMisji` (72, `misje/{docId}` update), `wyslijPublikacjeGrafiku` (92, `grafiki/{miesiac}`), `wyslijNowyMarketing` (113, `marketing/{docId}`), `wyslijRyzykoStockout` (132, `raporty_paliwa/{data}`).
- Callable (region `europe-central2`) re-eksportują `admin-dane.js`: `startAdminDataAnalysis` (168), `advanceAdminDataJob` (176), `listAdminDataJobs` (184), `startAdminDataDelete` (192), `listAdminDataRecords` (200), `deleteAdminDataRecord` (208), `startAdminDataDeleteAll` (216), `getAdminDataSummary` (224).
- Harmonogram: `wyslijPrzypomnieniaNotatek` (236) — `onSchedule 0 9,13 * * *`, `timeZone Europe/Warsaw`, `timeoutSeconds 300`; bierze adminów z `uzytkownicy`, notatki `status == 'niezrealizowana'` i woła `przetworzPrzypomnieniaNotatek`.
- Pułapka: nowy trigger dodajesz tutaj (re-eksport), a logikę trzymaj w `logika.js`/`notatki.js` — te pliki są testowane bez deployu.

---

## functions/src/logika.js (134 linie) — czysta logika wysyłki FCM
- Stałe: `MAX_OBECNOSCI_MS` (5 = 120000), `IKONA_DOMYSLNA` (6), `BADGE_DOMYSLNE` (7), `BLEDNE_TOKENY` (8; m.in. `messaging/registration-token-not-registered`, `requested entity was not found`), `TRESC_NOWEJ_MISJI` (130 = `'Masz nowe zadanie'`).
- Pomocnicze: `maskToken` (17, maskuje token w logach), `czasMili` (22), `czyWygasly` (32), `uniq` (37).
- `wyslijDoOdbiorcow(ctx, opcje)` (41) — zbiera tokeny, wysyła przez `ctx.wyslij`, usuwa martwe tokeny z `pushTokens`.
- Pułapka: brak importów Firebase (ctx wstrzykiwany) — dzięki temu `functions/src/testy.js` testuje to bez deployu; nie dodawaj tu `require('firebase-admin')`.

---

## functions/src/kontekst.js (74 linie) — adapter Admin SDK
- `utworzKontekst(db)` (7) zwraca obiekt operacji dla `logika.js`/`notatki.js`: `log` (10), `getDoc` (12), `listaTokenow` (17), `listaUzytkownikow` (23), `rezerwuj` (29, transakcja), `usunRezerwacje` (38), `oznaczPrzypomnienieNotatki` (42), `usunToken` (48), `wyslij` (52, `getMessaging()`).
- Pułapka: `rezerwuj`/`usunRezerwacje` to jedyne miejsce, gdzie zapisy idą w transakcji — chronią przed podwójną wysyłką powiadomienia.

---

## functions/src/notatki.js (181 linii) — przypomnienia notatek (serwer)
- Stałe: `STREFA_NOTATEK` (10 = `Europe/Warsaw`), `GODZINY_PRZYPOMNIEN` (11 = `['9:00','13:00']`), `OPCJE_DNI` (12 = `[5,3,2,1,0]`), `ETYKIETY_OPCJI` (13).
- Czas: `formatStrefy` (21), `parsujGodzine` (28), `offsetStrefyMs` (36), `czasLokalnyNaMs` (49), `dzisiejszeCzesciStrefy` (61), `dataIsoCzesci` (69).
- Logika: `opcjePrzypomnien` (76), `roznicaDni` (81), `przypomnieniaDoWyslania(notatka, terazMs)` (93), `dokumentWysylki` (129), `przetworzPrzypomnieniaNotatek(ctx, notatki, odbiorcy, opcje)` (134).
- Pułapka: klient (`js/modules/notatki.js`) liczy przypomnienia lokalnie tymi samymi zasadami — zmiana `OPCJE_DNI`/godzin wymaga zmiany w obu plikach i w mapie.

---

## push.js — patrz `02-modules.md` (228 linii, rejestracja tokenu FCM)
- Sekcja kanoniczna jest w `02-modules.md` (moduł aplikacji); tutaj tylko wskaźnik, żeby nie dublować symboli.

---

## capacitor.config.json
```json
{
  "appId": "pl.sklepapp.stacja",
  "appName": "SP-App",
  "webDir": "www",
  "server": { "androidScheme": "https", "allowNavigation": ["*"] },
  "plugins": { "PushNotifications": { "smallIcon": "ic_stat_notification" } }
}
```
- `webDir: "www"` — build output trafia do `www/` (gitignore).
- `allowNavigation: ["*"]` — pozwala na nawigację do zewnętrznych URL w WebView.

---

## manifest.json (PWA)
```json
{
  "name": "System Obsługi Sklepu",
  "short_name": "SklepApp",
  "start_url": "./index.html",
  "display": "fullscreen",
  "background_color": "#D32F2F",
  "theme_color": "#c62828",
  "icons": [{ "src": "icon-192.png", "sizes": "192x192" }, { "src": "icon-512.png", "sizes": "512x512" }]
}
```

---

## sw.js (91 linii) — Service Worker
- Cache shell: `spapp-shell-v32` (7), lista `SHELL` (8): `./index.html`, `./manifest.json`, ikony.
- **Push (26)**: `onpush` → payload `data` (30); **`notificationclick` (34)** czyta `target` (36) i nawiguje: `postMessage({ typ: 'spapp-nawigacja', target })` do klientów (42), a gdy brak okna — `openWindow('./index.html' + target)` (45). Klik obsłużony wspólnie z `deep-link.js` (message `spapp-nawigacja`, deep-link.js:166–171).
- Strategia (fetch 50–91): nawigacja = network-first (59–70, fallback cache), pliki lokalne = cache-first + background refresh, Firebase/CDN/fonts = network-only.
- Pułapka: zmiana `CACHE` (7, obecnie v32) wymusza odświeżenie; `index.html` cacheowany jako `./index.html` (8).

---

## scripts/send-push.js (398 linii) — wysyłka FCM (Node, service account)
- Wspólny ładunek powiadomienia: `data: { typ: 'wiadomosc', target: String(ladunek.target || ''), watek: ... }` (177) — **target trafia do FCM**, by klik w powiadomienie mógł otworzyć wątek przez `deep-link.js`.
- Target wątku budowany z `watekId` (298): `'#wiadomosci/w/' + encodeURIComponent(w.watekId)`, inaczej `'#wiadomosci'`.
- Pułapka: `target` musi przejść do `notification.data.target` — web (sw.js:36) i APK (native-entry.js:36–38) czytają to samo pole; brak targetu = otwarcie modułu bez elementu.

## scripts/test-deep-link.js (210 linii) — testy parsera celów (Node VM)
- Uruchamia **prawdziwy** `window.parsujCel` z `js/core/deep-link.js` w hoście Node VM (`utworzSrodowiskoDeepLink` 32; `vm`, `fs`, `path` 7–9).
- Asercje: `assert(warunek, opis)` (16) zbiera błędy do `bledne` (14); `sprawdzenieParsujCel` (52) porównuje wynik z oczekiwanym `{ modul, typ, klucz }`.
- Przypadki (65+): `#wiadomosci`, `#notatki` (moduł, bez elementu), `#wiadomosci/w/watek-1`, `#notatki/n/notka-1` (pełny target), polskie znaki w kluczu (np. półka), pusty/nieznany → `null`.
- Asercja SW: regex `/const CACHE = 'spapp-shell-v3\d+';/` zamiast dokładnego `v31` — bump wersji cache nie łamie testu.
- Pułapka: test importuje plik klasycznie (bez ESM) — zmiana `deep-link.js` na moduł ES zepsuje VM; trzymaj symbole na `window`.

---

## scripts/test-wiadomosci-uczestnicy.js (211 linii) — testy linijki uczestników (Node VM)
- Uruchamia prawdziwe `uczestnicyRozmowy`, `kolorUczestnika` i `htmlUczestnikowWiadomosci` z `wiadomosci.js` w `vm`, z atrapami DOM.
- Przypadki: 1:1 (autor zielony, odbiorca nieprzeczytany szary), grupa (przeczytane zielone, `false` szare, brak statusu = osobny stan `czat-uczestnik-nieznany`), escapowanie imienia (`<b>Celina</b>`), oboje przeczytani, brak uczestników = pusty string.
- Sprawdza trójstan `kolorUczestnika` i to, że nagłówek czatu używa tej samej funkcji/klas (bez inline `font-size`); po otwarciu czatu wiadomość grupowa jest oznaczona jako przeczytana dla Jana, a po zamknięciu lista pokazuje aktualny status.

---

## scripts/test-wiadomosci-uczestnicy-runtime.js (262 linie) — testy runtime układu (Playwright + Chromium)
- Ładuje prawdziwe CSS, `utils.js` i `wiadomosci.js`; bez Playwright kończy się kodem 2.
- Szerokości 360/390/480 px: kafelek 1:1 i grupa z wieloma uczestnikami, status przeczytane/nieznane, zawijanie bez rozpychania kafelka; screenshot przy 390 px (`wiadomosci-uczestnicy-390.png` w `Shared/Transfers`).
- Otwarcie czatu: wspólna linijka w nagłówku i natychmiastowa aktualizacja kafelka; zamknięcie: lista przeładowana z aktualnym statusem.

---

## scripts/test-liczenie-zdjecia.js (129 linii) — testy statyczne zdjęć w liczeniu
- Sprawdza **kod źródłowy** (`liczenie.js`, `index.html`, `storage.rules`) bez uruchamiania Firebase — tylko asercje na tekstach (`assert` z `process.exitCode`).
- **Krytyczne asercje:**
  1. Model: `LICZENIE_MAX_ZDJECIA = 2`, `normalizujZdjecia` tnie do max 2, wymaga `{url, sciezka}`.
  2. Zapis: `setDoc(docRef, dane)` bez merge, probe doc przed uploadem (`if (isNowy) await setDoc(docRef, daneBezZdjec)` przed `wgrajZdjecieLiczenia`), `addDoc` nie używane.
  3. Kolejność: probe index < upload index (asercja 54–55).
  4. Sprzątanie: `wgraneSciezki` zbierane, `deleteDoc` probe w catch, `usunPlikZdjeciaLiczenia` dla każdego pliku.
  5. UI: istniejące mają stabilny indeks (`dataset.slot = String(indeks)`), nowe osobny (`dataset.nowe = String(indeks)`), limit liczy sumę; wspólny render i `usunNoweZdjecieLiczeniaSlot`; input czyszczony po wyborze (`pole.value = ''`).
  6. Układ: brak inline `img.style.height = '64px'`; CSS `#liczenie-zdjecie-istniejace` flex/wrap, slot 96px w kolumnie, img `aspect-ratio: 1 / 1`, przycisk 32px, `@media (max-width: 390px)` skraca etykietę do „Usuń”.
  7. Cache-bust: `09-modules-misc.css?v=20261214b`, `liczenie.js?v=20261214a`; Storage rules: match `/liczenie/{wpisId}/{plik}`, limit 2 MB, contentType `image/(jpeg|png|webp)`, delete tylko admin.

---

## scripts/test-liczenie-zdjecia-runtime.js (406 linii) — testy uruchomieniowe (Node VM)
- Uruchamia **prawdziwe funkcje** `liczenie.js` w `vm.createContext` z podstawionymi zależnościami (Firebase, Storage, kompresja).
- **Scenariusze (10):**
  1. Dodawanie 2 zdjęć przez kompresję → `liczenieZdjecieNowe`; 3. odrzucone limitem.
  1b. Wspólna siatka: istniejące + nowe przed zapisem, bez duplikatu; sekcja dodawania ukryta przy limicie.
  2. Usuwanie zdjęć po pierwszym: indeks slotu **nie przestawia się** (slot 1 zostaje slotem 1).
  3. Błąd na probe: brak dokumentu, brak plików, brak sprzątania.
  4. Edycja bez zmian zdjęć: 1 zapis, zdjęcia zachowane, 0 plików usuniętych.
  5. Nowy wpis ze zdjęciem: **probe → zdjęcia → finalny zapis** (2 zapisy); Storage mock odrzuca upload bez dokumentu — przechodzi tylko z probe.
  5b. Błąd finalnego zapisu: probe + plik sprzątane (`deleteDoc` + `deleteObject`).
  6. Edycja: usuń 1 zdjęcie w UI → zapis → zostaje drugie, plik pierwszego do sprzątania.
  7. Edycja: usuń oba zdjęcia (kolejno) → zapis → 0 zdjęć, oba pliki do sprzątania (stary błąd zostawiał drugie).
  9. Ścieżka spoza `liczenie/` nie idzie do usunięcia; poprawna tak.
- **Kluczowy mock Storage (133–139):** `uploadBytes` sprawdza `firestore.exists(liczenie/{wpisId})` — rzuca błąd, gdy dokument nie istnieje. To wymusza probe doc przed uploadem.

---

## scripts/test-liczenie-uklad-runtime.js (205 linii) — testy układu zdjęć (Playwright + Chromium)
- Ładuje **prawdziwe CSS** (11 plików), `js/core/utils.js` i `js/modules/liczenie.js` w Chromium; bez zainstalowanego Playwright kończy się kodem 2 z komunikatem.
- **Szerokości 360/390/480 px:** 1 istniejące + 1 nowe w jednej siatce poziomo (y równy, odstęp ≥6), miniaturka 96x96, przycisk pod zdjęciem 96x32, sekcja dodawania ukryta przy 2/2.
- **Zachowanie:** klik w miniaturkę otwiera zoom; usunięcie nowego nie otwiera zoomu, zostawia istniejące i przywraca sekcję dodawania przy 1/2; 2 istniejące i 2 nowe układają się poziomo.
- **≤390 px:** przycisk ma `font-size: 0` i etykietę „Usuń” z `::after`; przy 390 px zapisuje screenshot do `C:/Users/Komputer/OpenBot/Shared/Transfers/92e7876a-…/liczenie-uklad-390.png`.

---

## scripts/test-misje-statusy.js (241 linii) — testy statusów misji (Node VM)
- Testuje usunięcie „zaliczone” i „do wyjaśnienia” z UI, bezpieczną obsługę starych dokumentów (neutralny „status”, bez zmian w bazie) oraz brak tych opcji w modalnej ramce edycji.
- **Asercje statyczne:** brak definicji w `utils.js`, brak odwołań w `misje.js`, obecność `STATUSY_MISJI_LEGACY` i `STATUSY_MISJI_LEGACY_WIDOCZNE`, modal ma neutralną opcję „starszy status – wybierz nowy”, `index.html` nie ma `<option value="zaliczone">` ani `<option value="do wyjaśnienia">`, `statystyki.js` grupuje stare statusy jako „status”.
- **Harness VM:** symuluje `zaladujMisje`, `otworzModalUniwersalnaMisja` dla admin/pracownik, sprawdza:
  1. Lista: dwa stare dokumenty → badge „status”, etykiety nie pokazywane; zaległe NOWE → „po czasie” + zapis batch; stare dokumenty nie są zapisywane.
  2. Modal admina dla legacy: brak etykiety starego statusu, neutralna opcja z pustym `value`, pozostałe statusy dostępne.
  3. Modal pracownika dla legacy: analogicznie.
  4. Normalny status („zrobione”) nadal działa.

---

## scripts/test-planogram-modal.js (57 linii) — testy statyczne modala planogramu
- Asercje na źródłach (bez Firebase/sieci): badge „zmieniono dzisiaj” per półka w `planogramy.js`, pasek zwijania na górze modala (index.html), temat wiadomości opcjonalny (`wiadomosci.js`).
- Uruchomienie: `node scripts/test-planogram-modal.js`; porównuje teksty w plikach, więc zmiana treści komunikatu wymaga aktualizacji testu.

## scripts/test-planogram-header.js (60 linii) — guard nagłówka modala planogramu (statyczny)
- Sprawdza, że w nagłówku modala `#modal-planogram-szczegoly` (od początku do `#admin-planogram-edycja`) **nie ma** przycisków, pól input, wywołań `otworzAparatDlaPlanogramu`, atrybutów `capture`/`accept="image"`, niebieskiego okręgłego przycisku w markupie.
- Weryfikuje obecność tytułu `#modal-planogram-tytul` i paska zwijania `planogram-szczegoly-zawartosc`.
- Sprawdza, że `www/index.html` ma identyczny nagłówek co źródło.
- Weryfikuje panel admina: selektor zdjęcia, `#admin-planogram-file`, przycisk „Dodaj wybrane zdjęcia”, przyciski Aparat/Galeria.
- **Nowe asercje (od 4e1b089):** `ui.js` używa `ZAMYKANIE_OKIEN[overlay.id]` do zamykania, filtr `/WyborZdjecia|otworzAparat/i` pomija przycisk Aparat, planogram ma mapę na `zamknijModalPlanogramu`.

---

## scripts/test-planogram-runtime.js (247 linii) — test runtime modala planogramu (Playwright + Chromium)
- Uruchamia **prawdziwy DOM/CSS/JS** modala planogramu w Chromium (mobile viewport 390×844, touch).
- **17 asercji:** modal otwarty, przycisk X w prawym górnym rogu (≤80 px), klik w X zamyka modal (`hidden`), klik w X nie otwiera aparatu (`camera=0`), nie otwiera galerii/plus/zapis, nie klika ukrytego inputa file, siatka 160×160 px w rogu nie ma elementu kamery/file input, klik w dosławny róg nie otwiera aparatu/file, tryb admin: panel widoczny, X zamyka, legalny przycisk Aparat w panelu nadal działa.
- **Sabotaż:** wstrzykuje przycisk kamery w rogu — test wykrywa, że kamera się otworzyła (FAIL na starym kodzie, PASS na naprawionym).
- Wymagania: `npm i -D playwright` + `npx playwright install chromium` (projekt nie ma Playwrigha w zależnościach).
- Na starym `ui.js` (X wybierał pierwszy przycisk z "zamknij" → Aparat) test kończy się 12/17 FAIL; na naprawionym 17/17 PASS.

## scripts/configure-signing.js (36 linii) — podpis release dla APK
- Dopisuje do `android/app/build.gradle` (generowanego przez Capacitora) blok `signingConfigs { release }` i `buildTypes.release.signingConfig`.
- Uruchamiany tylko przy builcie release z sekretami podpisu; idempotentny (`if (!src.includes('signingConfigs'))`).
- Pułapka: katalog `android/` nie jest w repo — skrypt działa dopiero po `npx cap add android`.

## scripts/prepare-web.js (46 linii) — budowa `www/` dla Capacitora
- Kopiuje pliki aplikacji do `www/` i dobudowuje `js/vendor/capacitor-native.js` przez `esbuild` (źródło: `js/native-entry.js`).
- Uruchamiany przed `npx cap copy/sync`; `www/` jest w `.gitignore` (patrz `99-gotchas.md` punkt 7).

## scripts/test-chat-title.js (74 linii) — test tytułu czatu (Node VM)
- Sprawdza, że lista czatów i badge wiadomości pokazują oczekiwany tytuł wątku (asercje na `innerHTML`/klasach atrapy DOM).
- Bez Firebase i sieci; uruchomienie `node scripts/test-chat-title.js`.

## scripts/test-firestore-rules.js (130 linii) — reguły TPS na emulatorze
- Wymaga emulatora Firestore (Java): `firebase emulators:exec --only firestore "node scripts/test-firestore-rules.js"`.
- Sprawdza wzorzec admina (`uzytkownicy/{uid}.rola == 'admin'`) i uprawnienia `tpsy` (delete tylko admin).
- Pułapka: nie uruchamiaj bez emulatora — test łączy się z lokalnym portem i kończy błędem połączenia.

## Pliki konfiguracyjne (firebase.json, package.json, storage.rules)
- `firebase.json`: `firestore.rules` i `storage.rules` jako źródła reguł, `functions.source = functions`, `runtime nodejs22`, emulator Firestore na porcie 8080 (UI wyłączone).
- `package.json` (root): skrypty `test:chat-title`, `prepare:web`, `build:apk` (`prepare:web` → `cap sync android` → `gradlew assembleDebug`); `devDependencies` = Capacitor 6 + `esbuild` (bundling `native-entry.js`).
- Pułapka: `functions/package.json` ma osobne zależności i własny `npm test` — dwa `node_modules` w repo.

## firestore.rules (113 linii) — Reguły bezpieczeństwa
- `zalogowany()` (5), `jestAdminem()` (11) — rola `admin` w `uzytkownicy/{uid}`.
- `kolekcjaAplikacji(kolekcja)` (22) — 24 nazwy (bez `tpsy`, `notatki`, `pushTokens`, `pushObecnosc`, `pushWysylki`).
- `tpsy` (52): read/create/update zalogowani, delete admin.
- `uzytkownicy` (61): read zalogowani, write admin (escalation guard).
- `notatki` (67): read/write admin.
- Wildcard `{kolekcja}/{dokument}` (71): read/write zalogowani dla `kolekcjaAplikacji` (poza `uzytkownicy`, `notatki`).
- `pushTokens` (77): create/update/delete własny token, read false.
- `pushObecnosc` (95): write własna obecność, read false.
- `pushWysylki` (106): create własny znacznik, read/update/delete false.

---

## Pliki NIEZNALEZIONE przy SHA `5dab323` (adnotacja, nie usuwać sekcji; potwierdzone braki także przy `ddea977` — `git ls-tree -r ddea977`)

Następujące pliki udokumentowane w wcześniejszych wersjach mapy **nie istnieją** w repo przy tym SHA (404 na raw.githubusercontent.com):
- `js/core/config.js`, `auth.js`, `firestore.js`, `render.js`, `events.js`, `i18n.js`, `offline.js`
- `js/modules/produkty.js`, `klienci.js`, `zamowienia.js`, `ustawienia.js`, `koszyk.js`, `magazyn.js`, `admin-dane.js`, `kalendarz.js`
- `css/style.css`, `css/modules.css`, `css/admin.css`
- `functions/src/admin.js`, `finanse.js`, `push.js`

**Mapa w tych miejscach niekompletna** — sekcje opisują pliki, których nie ma. Zostawiono dla historii; gdy pliki wrócą, zaktualizuj numery linii.
