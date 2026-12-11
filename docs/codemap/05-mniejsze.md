# 05-mniejsze.md — mniejsze moduły, Functions, tooling

Data: 2026-12-11 (Europe/Warsaw). HEAD `main`: `4e1b089` (SHA kodu: fix(planogram): X zamyka modal zamiast uruchamiać aparat — js/core/ui.js mapa zamykania + filtr WyborZdjecia/otworzAparat, index.html ui.js?v=20261211d, test-planogram-runtime.js).

---

## functions/src/admin-dane.js (1356 linii) — Callable Functions dla narzędzia Dane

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
- Katalog = 34 wpisy (2 chronione). `system_ustawienia` i `admin_data_jobs` to jedyne z `protected: true`.

---

## functions/src/testy.js — Testy jednostkowe (Node)
- `czas-blokady.js` testy (44–47): `prawidlowyProg`, `czyMinelaBezczynnosc`.
- Uruchamiane osobno (`npm test` w `functions/`), nie częścią builda aplikacji.

---

## push.js (175 linii) — Rejestracja tokenu FCM
- `zapiszTokenPush` (152), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `usunTokenPush` (175), `pushDostepny` (24).
- Firestore: `pushTokens`. Zależność: `window.NativeBridge.PushNotifications` (native-entry.js).
- Native: `window.NativeBridge.PushNotifications.register()` → token → `zapiszTokenPush`.
- Web: `getMessaging().getToken()` → `zapiszTokenPush`.
- Pułapka: token jest unikalny per urządzenie/przeglądarka; usuwanie (`usunTokenPush`) czyści `pushTokens/{tokenId}`.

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
- Cache shell: `spapp-shell-v31` (7), lista `SHELL` (8): `./index.html`, `./manifest.json`, ikony.
- **Push (26)**: `onpush` → payload `data` (30); **`notificationclick` (34)** czyta `target` (36) i nawiguje: `postMessage({ typ: 'spapp-nawigacja', target })` do klientów (42), a gdy brak okna — `openWindow('./index.html' + target)` (45). Klik obsłużony wspólnie z `deep-link.js` (message `spapp-nawigacja`, deep-link.js:166–171).
- Strategia (fetch 50–91): nawigacja = network-first (59–70, fallback cache), pliki lokalne = cache-first + background refresh, Firebase/CDN/fonts = network-only.
- Pułapka: zmiana `CACHE` (7, obecnie v31) wymusza odświeżenie; `index.html` cacheowany jako `./index.html` (8).

---

## scripts/send-push.js (398 linii) — wysyłka FCM (Node, service account)
- Wspólny ładunek powiadomienia: `data: { typ: 'wiadomosc', target: String(ladunek.target || ''), watek: ... }` (177) — **target trafia do FCM**, by klik w powiadomienie mógł otworzyć wątek przez `deep-link.js`.
- Target wątku budowany z `watekId` (298): `'#wiadomosci/w/' + encodeURIComponent(w.watekId)`, inaczej `'#wiadomosci'`.
- Pułapka: `target` musi przejść do `notification.data.target` — web (sw.js:36) i APK (native-entry.js:36–38) czytają to samo pole; brak targetu = otwarcie modułu bez elementu.

## scripts/test-deep-link.js (210 linii) — testy parsera celów (Node VM)
- Uruchamia **prawdziwy** `window.parsujCel` z `js/core/deep-link.js` w hoście Node VM (`utworzSrodowiskoDeepLink` 32; `vm`, `fs`, `path` 7–9).
- Asercje: `assert(warunek, opis)` (16) zbiera błędy do `bledne` (14); `sprawdzenieParsujCel` (52) porównuje wynik z oczekiwanym `{ modul, typ, klucz }`.
- Przypadki (65+): `#wiadomosci`, `#notatki` (moduł, bez elementu), `#wiadomosci/w/watek-1`, `#notatki/n/notka-1` (pełny target), polskie znaki w kluczu (np. półka), pusty/nieznany → `null`.
- Pułapka: test importuje plik klasycznie (bez ESM) — zmiana `deep-link.js` na moduł ES zepsuje VM; trzymaj symbole na `window`.

---

## scripts/test-liczenie-zdjecia.js (102 linie) — testy statyczne zdjęć w liczeniu
- Sprawdza **kod źródłowy** (`liczenie.js`, `index.html`, `storage.rules`) bez uruchamiania Firebase — tylko asercje na tekstach (`assert` z `process.exitCode`).
- **Krytyczne asercje:**
  1. Model: `LICZENIE_MAX_ZDJECIA = 2`, `normalizujZdjecia` tnie do max 2, wymaga `{url, sciezka}`.
  2. Zapis: `setDoc(docRef, dane)` bez merge, probe doc przed uploadem (`if (isNowy) await setDoc(docRef, daneBezZdjec)` przed `wgrajZdjecieLiczenia`), `addDoc` nie używane.
  3. Kolejność: probe index < upload index (asercja 54–55).
  4. Sprzątanie: `wgraneSciezki` zbierane, `deleteDoc` probe w catch, `usunPlikZdjeciaLiczenia` dla każdego pliku.
  5. UI: slot ma stabilny indeks (`dataset.slot = String(indeks)`), limit liczy `aktualneZdjecia().length + liczenieZdjecieNowe.length`.
  6. Storage rules: match `/liczenie/{wpisId}/{plik}`, limit 2 MB, contentType `image/(jpeg|png|webp)`, delete tylko admin.

---

## scripts/test-liczenie-zdjecia-runtime.js (364 linie) — testy uruchomieniowe (Node VM)
- Uruchamia **prawdziwe funkcje** `liczenie.js` w `vm.createContext` z podstawionymi zależnościami (Firebase, Storage, kompresja).
- **Scenariusze (9):**
  1. Dodawanie 2 zdjęć przez kompresję → `liczenieZdjecieNowe`; 3. odrzucone limitem.
  2. Usuwanie zdjęć po pierwszym: indeks slotu **nie przestawia się** (slot 1 zostaje slotem 1).
  3. Błąd na probe: brak dokumentu, brak plików, brak sprzątania.
  4. Edycja bez zmian zdjęć: 1 zapis, zdjęcia zachowane, 0 plików usuniętych.
  5. Nowy wpis ze zdjęciem: **probe → zdjęcia → finalny zapis** (2 zapisy); Storage mock odrzuca upload bez dokumentu — przechodzi tylko z probe.
  5b. Błąd finalnego zapisu: probe + plik sprzątane (`deleteDoc` + `deleteObject`).
  6. Edycja: usuń 1 zdjęcie w UI → zapis → zostaje drugie, plik pierwszego do sprzątania.
  7. Edycja: usuń oba zdjęcia (kolejno) → zapis → 0 zdjęć, oba pliki do sprzątania (stary błąd zostawiał drugie).
  9. Ścieżka spoza `liczenie/` nie idzie do usunięcia; poprawna tak.
- **Kluczowy mock Storage (129–133):** `uploadBytes` sprawdza `firestore.exists(liczenie/{wpisId})` — rzuca błąd, gdy dokument nie istnieje. To wymusza probe doc przed uploadem.

---

## scripts/test-misje-statusy.js (298 linie) — testy statusów misji (Node VM)
- Testuje usunięcie „zaliczone” i „do wyjaśnienia” z UI, bezpieczną obsługę starych dokumentów (neutralny „status”, bez zmian w bazie) oraz brak tych opcji w modalnej ramce edycji.
- **Asercje statyczne:** brak definicji w `utils.js`, brak odwołań w `misje.js`, obecność `STATUSY_MISJI_LEGACY` i `STATUSY_MISJI_LEGACY_WIDOCZNE`, modal ma neutralną opcję „starszy status – wybierz nowy”, `index.html` nie ma `<option value="zaliczone">` ani `<option value="do wyjaśnienia">`, `statystyki.js` grupuje stare statusy jako „status”.
- **Harness VM:** symuluje `zaladujMisje`, `otworzModalUniwersalnaMisja` dla admin/pracownik, sprawdza:
  1. Lista: dwa stare dokumenty → badge „status”, etykiety nie pokazywane; zaległe NOWE → „po czasie” + zapis batch; stare dokumenty nie są zapisywane.
  2. Modal admina dla legacy: brak etykiety starego statusu, neutralna opcja z pustym `value`, pozostałe statusy dostępne.
  3. Modal pracownika dla legacy: analogicznie.
  4. Normalny status („zrobione”) nadal działa.

---

## scripts/test-planogram-header.js (145 linie) — guard nagłówka modala planogramu (statyczny)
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

## firestore.rules (114 linie) — Reguły bezpieczeństwa
- `zalogowany()` (5), `jestAdminem()` (11) — rola `admin` w `uzytkownicy/{uid}`.
- `kolekcjaAplikacji(kolekcja)` (22) — 25 nazw (bez `tpsy`, `notatki`, `pushTokens`, `pushObecnosc`, `pushWysylki`).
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