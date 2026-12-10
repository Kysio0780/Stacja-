# 05-mniejsze.md — mniejsze moduły, Functions, tooling

Data: 2026-12-10 (Europe/Warsaw). HEAD `main`: `5dab323` (SHA kodu: statystyki.js +436 linii, modal-dane-potwierdzenie zastępuje confirm/prompt, szacunki rozmiaru, cache-bust 20261215g, testy klient 29/128 + serwer 45/396, QA_FUNCTIONS_OK).

---

## functions/src/admin-dane.js (1356 linii) — Callable Functions dla narzędzia Dane

### Katalog kolekcji — `KATALOG_KOLEKCJI` (217–293)
36 wpisów, **2 chronione** (`protected: true`):
- Z datą (19): `sprzedaz`, `misje`, `wiadomosci`, `marketing`, `tpsy`, `sprzatanie`, `plany_miesieczne`, `grafik`, `grafiki`, `notatki`, `raporty`, `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`, `potwierdzenia_obecnosci`, `liczenie`, `pule_premii`, `premie_statusy`, `premie_pule`.
- Bez daty (17): `grafik_obrazy`, `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `premia_konfiguracja`, `premie_dodatkowe`, `planogramy`, `prosby_o_zmiany`, `uzytkownicy`, `preferencje_uzytkownika`, `system_ustawienia` (chroniona), `zdjecia`, `pushObecnosc`, `pushTesty`, `pushTokens`, `pushWysylki`, `admin_data_jobs`.
- Chronione (2): `system_ustawienia`, `admin_data_jobs`.

### Główne funkcje (linie z `git show 5dab323:functions/src/admin-dane.js | grep -n`)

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

## sw.js (68 linii) — Service Worker
- Cache shell: `spapp-shell-v30` (7), pliki: `./index.html`, `./manifest.json`, ikony.
- Strategia: nawigacja = network-first (fallback cache), pliki lokalne = cache-first + background refresh, Firebase/CDN/fonts = network-only.
- Pułapka: zmiana `CACHE` (7) wymusza odświeżenie; `index.html` cacheowany jako `./index.html` (8, 36–44).

---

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

## Pliki NIEZNALEZIONE przy SHA `5dab323` (adnotacja, nie usuwać sekcji)

Następujące pliki udokumentowane w wcześniejszych wersjach mapy **nie istnieją** w repo przy tym SHA (404 na raw.githubusercontent.com):
- `js/core/config.js`, `auth.js`, `firestore.js`, `render.js`, `events.js`, `i18n.js`, `offline.js`
- `js/modules/produkty.js`, `klienci.js`, `zamowienia.js`, `ustawienia.js`, `koszyk.js`, `magazyn.js`, `admin-dane.js`, `kalendarz.js`
- `css/style.css`, `css/modules.css`, `css/admin.css`
- `functions/src/admin.js`, `finanse.js`, `push.js`

**Mapa w tych miejscach niekompletna** — sekcje opisują pliki, których nie ma. Zostawiono dla historii; gdy pliki wrócą, zaktualizuj numery linii.