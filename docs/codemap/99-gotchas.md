# 99-gotchas.md — pułapki, niuanse, wiedza operacyjna

Data: 2026-12-15 (Europe/Warsaw). HEAD `main`: `ba7b07f` (SHA kodu: feat(ikony): nowy zestaw ikon Stacja dla PWA i Androida - icon-192/512 render z SVG (192/512), assets/icon.png 1024, icon-foreground/background 1080, sw.js CACHE spapp-shell-v32).

---

## 1. Firestore SDK `count()` → `.get()` (pattern)

**Problem:** `count()` (Firestore v10) zwraca `AggregateQuery`, a nie liczbę. `await count()` rzuca lub zwraca obiekt, nie `number`.

**Prawidłowo:**
```js
const snap = await query.count().get();      // AggregateQuerySnapshot
const liczba = snap.data().count;             // number
```

**Gdzie:** `functions/src/admin-dane.js:489` (`zliczDokumenty`), `storage-stats.js:41` (`obliczRozmiarZdjecWBazie`).

**Nie:** `const n = await query.count();` — to nie zadziała.

---

## 2. `isCollectionAllowed` odrzuca TYLKO `protected === true`

**Plik:** `functions/src/admin-dane.js:470`.

```js
async function isCollectionAllowed(collectionName, db) {
  const meta = KATALOG_KOLEKCJI[collectionName];
  if (meta?.protected) return false;      // ← JEDYNY guard
  if (meta) return true;                   // w katalogu i nie protected
  // spoza katalogu — sprawdź istnienie w Firestore
}
```

**Dawno:** guard `hasDateSupport` w `startAdminDataDeleteAll` odrzucał też kolekcje z datami. **Usunięte** — teraz `startAdminDataDeleteAll` (1274) odrzuca tylko chronione + te z datą (sprawdza `meta.dateSupported` lokalnie), a `isCollectionAllowed` jest liberalne.

**Kolekcje chronione (2):** `system_ustawienia`, `admin_data_jobs` — zawsze `false`.

---

## 3. Cache-bust wersje skryptów w `index.html`

Każdy plik `<script defer src="...js?v=YYYYMMDDx">` — **zmień datę/sufiks przy każdej zmianie logiki**.

| Plik | Wersja (linia) |
|------|----------------|
| **router.js** | **`v=20261210a` (1898)** |
| **wiadomosci.js** | **`v=20261210b` (1905)** |
| **notatki.js** | **`v=20261210d` (1916)** |
| **deep-link.js (NOWY, Etap 1)** | **`v=20261210d` (1918)** |
| **utils.js** | **`v=20261211a` (1893)** |
| **statystyki.js** | **`v=20261211b` (1908)** |
| **misje.js** | **`v=20261211a` (1909)** |
| planogramy.js | `v=20261215h` (1910) |
| aparat.js | `v=20261215b` (1911) |
| auth.js | `v=20261207a` (1922) |
| push.js | `v=20261130c` (1919) |

**Dlaczego:** SW (`sw.js:7`, `spapp-shell-v32`) cacheuje `index.html` jako `./index.html` i pliki lokalne cache-first. Bez zmiany `v=` użytkownik dostaje starą wersję.

---

## 4. Katalog `KATALOG_KOLEKCJI` = 36 wpisów (2 chronione)

**Plik:** `functions/src/admin-dane.js:217–293`.

| Kategoria | Liczba | Przykłady |
|-----------|--------|-----------|
| Z datą (`dateSupported: true`) | 19 | `sprzedaz`, `misje`, `wiadomosci`, `marketing`, `tpsy`, `sprzatanie`, `plany_miesieczne`, `grafik`, `grafiki`, `notatki`, `raporty*`, `liczenie`, `pule_premii`, `premie_statusy`, `premie_pule` |
| Bez daty (`dateSupported: false`) | 17 | `grafik_obrazy`, `finanse_*`, `premia_konfiguracja`, `premie_dodatkowe`, `planogramy`, `prosby_o_zmiany`, `uzytkownicy`, `preferencje_uzytkownika`, `zdjecia`, `push*`, `admin_data_jobs*` |
| **Chronione (`protected: true`)** | **2** | **`system_ustawienia`, `admin_data_jobs`** |

**Nie zmieniaj bez aktualizacji** `admin-dane.js` i mapy. `system_ustawienia` chronione, bo trzyma UID→imię dla panelu Dane; `admin_data_jobs` to kolejka zadań admina.

---

## 5. Modal potwierdzenia zastąpił `window.confirm`/`prompt`

**Plik:** `js/modules/statystyki.js` (linie 1424–1530), `index.html` (597–608).

**Tryby (`typ`):**
- `rekord` — proste potwierdzenie usunięcia jednego rekordu (id w treści).
- `wszystkie` — **wymaga wpisania nazwy kolekcji** w pole input (walidacja w `danePotwierdzModal`:1489–1517).
- `wszystkie-final` — ostateczne, bez walidacji, tylko potwierdzenie.

**API:**
```js
// Otwarcie (zwraca Promise<void>)
await window.daneOtworzModalPotwierdzenie(typ, nazwa, id?, trescWlasna?);

// Anuluj / klik w tło / Escape
window.daneZamknijModalPotwierdzenie();  // reject(Error('Anulowano'))

// Potwierdź (przycisk OK)
window.danePotwierdzModal();  // resolve() lub nowy Promise czekający na poprawną nazwę
```

**Stan:** `danePotwierdzenieStan` (1430) = `{ typ, nazwa, id?, resolve, reject }`. Czyszczony w `daneZamknijModalPotwierdzenie` i przy sukcesie.

**Pułapka:** w trybie `wszystkie` błąd walidacji **nie rozstrzyga promise** — zwraca nowy Promise czekający na kolejną próbę (1509–1511). Użytkownik musi wpisać poprawnie lub kliknąć Anuluj.

---

## 6. Testy: klient 29/128, serwer 45/396, `QA_FUNCTIONS_OK`

| Suite | Testy | Asercje | Plik |
|-------|-------|---------|------|
| Klient (admin Dane) | **29** | **128** | `scripts/test-admin-dane-client.js` (VM + mocki `httpsCallable`) |
| Serwer (admin-dane.js) | **45** | **396** | `functions/src/testy.js` (Node, `QA_FUNCTIONS_OK` = exit code 0) |

**Mock callable (klient):** `httpsCallable` atrapa zwraca `{ data: payload }` — symuluje Firebase SDK 10 modular (odpakowuje `{ data }` w `daneWywolajDane`:671).

**Uruchamianie:** `npm test` w `functions/` (serwer), otwarcie `scripts/test-admin-dane-client.html` w przeglądarce (klient).

---

## 7. `www/` nie jest śledzone (gitignore)

`www/js/modules/statystyki.js` leży na dysku po buildzie Capacitor (`npx cap copy`), jest w `.gitignore`. **Mapa traktuje tylko `js/modules/statystyki.js` jako źródło.** Nie odczytuj `www/` do weryfikacji linii.

---

## 8. Błędy modala kolekcji → `modal-dane-kolekcja-blad` (nie `dane-results`)

**Plik:** `index.html:586` — `<div id="modal-dane-kolekcja-blad" class="error hidden" aria-live="polite">`.

**Kod:** `statystyki.js` linie 1194, 1238, 1262, 1319, 1380, 1388, 1401 — wszystkie `document.getElementById('modal-dane-kolekcja-blad')`.

**Dawno:** błędy trafiały do `dane-results` (globalny kontener). **Zmienione** na dedykowany element wewnątrz modala z `aria-live="polite"`.

---

## 9. Szacunki rozmiaru kolekcji (nowość w `statystyki.js`)

**Funkcje:** `daneSzacunkiRozmiaru` (1031, `Map`), `daneObliczSzacunekRozmiaru` (1039), `daneFormatujRozmiar` (1067), `window.danePoliczRozmiaryWszystkich` (1079).

**Algorytm (przycisk „Policz rozmiary”):**
1. Dla każdej kolekcji (pomija chronione i puste) robi **jedno** wywołanie `listAdminDataRecords` z `pageSize: 5` (statystyki.js:1109–1123).
2. Średnia długość JSON z tych 5 rekordów × `count` dokumentów.
3. Minimum 1 kB.
4. UI: przycisk „Policz rozmiary” (index.html:549, `onclick="window.danePoliczRozmiaryWszystkich()"`) → postęp „X z Y” → kolumna „szacowany rozmiar” w liście kolekcji → suma „N z M kolekcji”; po zakończeniu etykieta przycisku zmienia się na „Przelicz rozmiary” (statystyki.js:1143).

**Algorytm (modal kolekcji):** `daneObliczSzacunekRozmiaru` dostaje rekordy załadowane do modala (max 20, `DANE_REKORDY_STRONA` = 20).

**Pułapka:** dla dużych kolekcji (np. `wiadomosci`, `sprzedaz`) stronicowanie w modalu trwa — UI pokazuje postęp, nie blokuje wątku.

---

## 10. Reguły `firestore.rules` — `kolekcjaAplikacji` to 25 nazw

**Plik:** `firestore.rules:22–48`.

```js
function kolekcjaAplikacji(kolekcja) {
  return kolekcja in [
    'uzytkownicy', 'preferencje_uzytkownika', 'wiadomosci', 'sprzedaz',
    'plany_miesieczne', 'grafiki', 'misje', 'planogramy', 'sprzatanie',
    'liczenie', 'marketing', 'potwierdzenia_obecnosci', 'raporty_paliwa',
    'raporty_liczniki', 'raporty_operacyjne', 'prosby_o_zmiany',
    'premie_dodatkowe', 'premie_pule', 'premie_statusy', 'system_ustawienia',
    'finanse_prognoza', 'finanse_rozliczenie', 'finanse_budzet', 'zdjecia'
  ];
}
```

**Nie ma tu:** `tpsy` (osobny match z delete admin), `notatki` (admin-only), `pushTokens`/`pushObecnosc`/`pushWysylki` (własne match'e).

**Wildcard `{kolekcja}/{dokument}` (71)** pozwala read/write zalogowanym dla powyższej listy (poza `uzytkownicy`, `notatki`).

---

## 11. `finZapiszDomyslneRozliczenie` robi merge — nie nadpisze istniejących pól

**Plik:** `js/modules/finanse.js:443` (`finZapiszDomyslneRozliczenie`), `04-finanse.md`.

```js
await setDoc(doc(db, 'finanse_rozliczenie', `${rok}-${mm}`), {
  pracownicy: { [id]: { podstawa, stawka } }
}, { merge: true });
```

Jeśli dokument miesiąca już istnieje, **merge nie nadpisze** `podstawa`/`stawka` dla pracowników, którzy tam już są. Zmiana danych pracownika (np. nowa stawka) działa tylko na **przyszłe** miesiące. Korekta historyczna = ręczna edycja w tabeli rozliczenia.

---

## 12. `uzytkownicy` — write tylko admin (escalation guard)

**Plik:** `firestore.rules:61–64`.

```js
match /uzytkownicy/{dokument} {
  allow read: if zalogowany();
  allow write: if jestAdminem();
}
```

Bez tego każdy zalogowany mógł `setDoc(uzytkownicy/{uid}, { rola: 'admin' })` — eskalacja uprawnień. UI chowa panel admina, ale reguła to jedyna bariera.

---

## 13. `notatki` — admin-only (kafelek i widok też)

**Plik:** `firestore.rules:67–69`, `router.js:97–100`.

```js
match /notatki/{dokument} {
  allow read, write: if jestAdminem();
}
```

Router: `#notatki` bez admina wraca na `#menu`. Zdjęcia notatek idą do **Firebase Storage** (`notatki/{notatkaId}/...`), nie do Firestore (limit 1 MiB).

---

## 14. Push tokens / obecności / wysyłki — per-user, backend omija reguły

| Kolekcja | Read | Create | Update | Delete | Kto |
|----------|------|--------|--------|--------|-----|
| `pushTokens` | false | własny | własny | własny | user |
| `pushObecnosc` | false | własna | — | — | user |
| `pushWysylki` | false | własny znacznik | false | false | user |
| (backend) | service account | service account | service account | service account | Functions |

Backend (Functions) czyta/pisze kontem serwisowym, które omija reguły.

---

## 15. Biometria — brak PIN fallback, limit 2 próby

**Plik:** `auth.js:162` (`odblokujBiometria`), `auth.js:37` (`sprawdzBiometrieDostepna`).

- `LocalAuthentication.authenticate()` — max 2 próby (`BIOMETRIA_MAX_PROBY` = 2).
- Po 2 błędach: **tylko "Wyloguj"** (nie ma wpisywania PIN).
- Blokada po bezczynności: `czas-blokady.js` (logika) + `auth.js` (timer/nakładka).

---

## 16. `storage-stats.js` — `KOLEKCJE_ZE_ZDJECIAMI` bez `notatki`

**Plik:** `js/core/storage-stats.js:6`.

```js
const KOLEKCJE_ZE_ZDJECIAMI = ['planogramy', 'wiadomosci', 'sprzatanie'];
```

**Notatki NIE** — zdjęcia w Storage, nie w dokumencie Firestore. `obliczRozmiarZdjecWBazie` dolicza długość Storage URL jako bajty (nieprawda, ale historycznie). Cache 10 min (`TTL_CACHE_ROZMIARU_MS`:93).

---

## 17. Router — jedyny dispatcher, `#menu` odpala badgi

**Plik:** `js/core/router.js:5–116`.

```js
window.addEventListener('hashchange', () => {
  // 1. hash z parametrem porównywany po BAZIE (8–9, przed ostatnim '/')
  // 2. Ukryj wszystkie modul-* (10–12), pokaż jeden #modul-<baza>
  // 3. Jeśli #menu → odpala wszystkie sprawdzPowiadomienia*Global() (22–32)
});
```

Moduły **muszą** wyeksportować `window.zaladuj<Modul>` i `window.sprawdzPowiadomienia<Modul>Global` (opcjonalnie). Brak `window.pokazWidokMiesieczny` (sprzedaz.js) = komunikat "moduł nie został załadowany" (router:38–46).

---

## 18. `utils.js` — `ucieczkaHtml` / `ucieczkaJs` obowiązkowe w `onclick`/`onchange`

**Plik:** `js/core/utils.js:102` (`ucieczkaHtml`), `118` (`ucieczkaJs`).

Każda nazwa kolekcji / ID wstawiana do HTML (`onclick="..."`, `onchange="..."`) **musi** iść przez:
```js
ucieczkaHtml(ucieczkaJs(nazwa))
```
Bo nazwy pochodzą też z `listAdminDataCollections` (odkryte w Firestore) — mogą zawierać cudzysłowy, ukośniki, znaki sterujące.

---

## 19. `grafik.js` ⇄ `grafik-obecnosc.js` ⇄ `grafik-druk.js` — silne sprzężenie

- `grafik.js` woła `grafik-obecnosc.js` (podgląd obecności w komórce), `grafik-druk.js` (wydruk).
- `grafik-obecnosc.js` woła `grafik.js` (odświeżenie po zapisie).
- `grafik-druk.js` wymaga `window.jspdf` + `window.html2canvas` (vendor).
- **Zmiana w jednym = sprawdź pozostałe dwa.** Pułapka: html2canvas wymaga widocznego DOM.

---

## 20. `premia.js` — statusy miesiąca bez N+1 (range query po `documentId()`)

**Plik:** `js/modules/premia.js:199` (`pobierzStatusyPremiiMiesiaca`).

```js
const q = query(collection(db, 'premie_statusy'),
  where(documentId(), '>=', `${miesiac}_`),
  where(documentId(), '<=', `${miesiac}_\uf8ff`));
const snap = await getDocs(q);  // JEDNO zapytanie
// mapa po id → fallback getDoc po imieKrotkie przy błędzie
```

Dokumenty `premie_statusy` mają ID = `${miesiac}_${uid}` (np. `2026-01_abc123`). Range query po `documentId()` pobiera cały miesiąc jednym strzałem.

---

## 21. `misje.js` — zaległe batchowane po 500

**Plik:** `js/modules/misje.js:200–212`.

```js
const batch = writeBatch(db);
for (const m of zalegleDoZapisu) {
  batch.update(doc(db, 'misje', m.id), { status: 'PO CZASIE' });
  if (++licznik % 500 === 0) { await batch.commit(); batch = writeBatch(db); }
}
await batch.commit();
```

Błąd zapisu = tylko `console.warn` (nie blokuje UI).

---

## 22. `sprzedaz.js` — `pokazWidokMiesieczny` wymagany przez router

**Plik:** `js/modules/sprzedaz.js:30`, `router.js:38–46`.

Jeśli `window.pokazWidokMiesieczny` nie istnieje (moduł nie załadowany), router pokazuje komunikat i wraca na `#menu`. Moduł ładuje się przez `<script defer src="js/modules/sprzedaz.js">` (index.html:1915).

---

## 23. `planogramy.js` — limit dokumentu 1 MiB, kompresja z budżetem

**Plik:** `js/modules/planogramy.js:5` (`LIMIT_DOKUMENTU_FIRESTORE`).

Budżet kompresji = limit − rozmiar istniejących zdjęć w dokumencie. Nowe zdjęcie kompresowane do `KOMPRESJA_MAX_KB` (utils.js:47) w pętli aż zmieści się w budżecie.

---

## 24. `tps.js` — filtr "ukryj przeterminowane" default TYLKO bez localStorage

**Plik:** `js/modules/tps.js:33` (`sprawdzPowiadomieniaTpsGlobal`), `index.html:346–348`.

Checkbox `#tpsy-filtr-ukryj-przeterminowane` — `checked` default **tylko** gdy `!localStorage.getItem('tpsyFiltrUkryj')`. Ustawienie użytkownika (zapisane w localStorage) ma priorytet nad domyślnym.

---

## 25. `sprzatanie.js` / `planogramy.js` — wspólna lista półek (`system_ustawienia.planogramy_kategorie`)

**Plik:** `js/modules/sprzatanie.js:32` (`pobierzListePolokDlaPlanogramu`), `planogramy.js`.

`system_ustawienia/planogramy_kategorie` — dokument z listą kategorii/półek. Zarówno Sprzątanie jak i Planogramy czytają i piszą tę listę (admin panel). Usunięcie półki z Planogramów **nie usuwa** dokumentu `planogramy/{nazwa}` (półka wróci ze zdjęciami).

---

## 26. `zliczDokumenty` — `AggregateQuery.get()` pattern (powtórka gotcha #1)

**Plik:** `functions/src/admin-dane.js:489`.

```js
const snap = await db.collection(nazwa).count().get();  // AggregateQuery.get()
return snap.data().count;
```

**Nie:** `const n = await db.collection(nazwa).count();` — zwraca `AggregateQuery`, nie liczbę.

---

## 27. `QA_FUNCTIONS_OK` — exit code 0 = wszystkie testy serwera przeszły

Uruchamiane w CI / lokalnie: `npm test` w `functions/`. Jeśli `process.exitCode !== 0` → build failed.

---

## 28. `capacitor.config.json` — `webDir: "www"`, `allowNavigation: ["*"]`

Build output trafia do `www/` (gitignore). `allowNavigation: ["*"]` pozwala WebView nawigować do zewnętrznych URL (np. OAuth, mapy). Nie zmieniaj bez wiedzy Dev.

---

## 29. `manifest.json` — PWA `display: "fullscreen"`, `theme_color: "#c62828"`

Ikony: `icon-192.png` (192, render z `assets/icon.svg`) i `icon-512.png` (512) w root - PWA i `manifest.json`. Źródła natywne: `assets/icon.png` (1024) oraz `assets/icon-foreground.png` / `icon-background.png` (1080, tryb custom) dla `@capacitor/assets generate` w CI (build APK); `assets/icon.svg` to logo logowania (index.html:134). `notification-icon-192/512.png` to badge powiadomień i jest niezależny, ALE webpush `icon` bierze `icon-192.png` (functions/src/index.js:35, logika.js:6), więc zmiana ikony aplikacji zmienia też ikonę powiadomienia, chyba że ustawisz `PUSH_ICON_URL`. `start_url: "./index.html"`.

---

## 30. `sw.js` — `spapp-shell-v32`, network-first nawigacja, cache-first pliki lokalne

Cache shell: `./index.html`, `./manifest.json`, ikony. Firebase/CDN/fonts = network-only (dane muszą być aktualne). Zmiana `CACHE` (7, v32) = force refresh. Push (26) → `notificationclick` (34) czyta `data.target` (36) i woła `postMessage({ typ: 'spapp-nawigacja', target })` (42) lub `openWindow('./index.html' + target)` (45).

---

## 31. Deep link (Etap 1) — cel powiadomienia jest JEDNORAZOWY i nie zapisuje go `received`

**Pliki:** `js/core/deep-link.js`, `js/native-entry.js`, `sw.js`.

- `pushNotificationReceived` (native-entry.js:31) **nie zapisuje celu** — cel powstaje tylko z `pushNotificationActionPerformed` (34) albo z hashchange.
- `czytajZapisanyCel` (deep-link.js:85) **czyta i czyści** zapis (`spapp_cel_powiadomienia`, 88–89) — drugi odczyt da `null`; nie wołaj dwa razy.
- Router porównuje hash **po bazie** (8–9, przed ostatnim `/`) — `#wiadomosci/w/x` otwiera moduł `wiadomosci`, a pełny element (czat) otwiera funkcja z `WYWOLOWANIE_Z_FUNKCJA` (deep-link.js:31).
- Cel `#notatki/n/` wymaga roli `admin` (guard roli, deep-link.js:119) — zgodnie z regułą `notatki` admin-only.

---

## 32. `liczenie.js` — Zdjęcia: probe doc → upload → finalny setDoc (Storage wymaga dokumentu)

**Plik:** `js/modules/liczenie.js:434–509`, testy: `scripts/test-liczenie-zdjecia-runtime.js`.

**Problem:** Reguły Firebase Storage (`storage.rules`: `match /liczenie/{wpisId}/{plik}`) sprawdzają `firestore.exists(/databases/(default)/documents/liczenie/{wpisId})`. **Upload odrzucony, gdy dokument wpisu nie istnieje.**

**Wzorzec w kodzie (linie 458–497):**
```js
const daneBezZdjec = { ..., zdjecia: [] };
const docRef = id ? doc(db, 'liczenie', id) : doc(collection(db, 'liczenie'));
if (isNowy) await setDoc(docRef, daneBezZdjec);        // 1. PROBE doc (bez zdjęć)
for (const dataUrl of liczenieZdjecieNowe) {           // 2. UPLOAD zdjęć
    const w = await wgrajZdjecieLiczenia(docId, ...);
    zdjecia.push({ url: w.url, sciezka: w.sciezka });
}
await setDoc(docRef, { ...daneBezZdjec, zdjecia });    // 3. FINALNY zapis z zdjęciami
```

**Sprzątanie w catch (486–497):** przy błędzie *kwadratu* (probe/upload/finalny):
- Nowy wpis: `deleteDoc(docRef)` (usuwa probe).
- Wgrane pliki: pętla `usunPlikZdjeciaLiczenia(docId, sciezka)` po `wgraneSciezki`.

**Pułapki:**
1. **Nie zmieniaj kolejności** — probe musi być przed pierwszym `uploadBytes`. Bez probe Storage rzuci `permission-denied` / `firestore.exists` (symulowane w teście runtime).
2. **Nie używaj `addDoc`** — `docRef` znany przed zapisem (potrzebny do ścieżki Storage `liczenie/{docId}/...`).
3. **Sprzątanie musi dotyczyć obu** — probe dokumentu I plików Storage (`wgraneSciezki`).
4. **Edycja (istniejący wpis):** probe pomijane (`isNowy = false`), upload od razu, finalny `setDoc` nadpisuje dokument; po sukcesie usuwa stare pliki (499–505).
5. Test `test-liczenie-zdjecia-runtime.js` (scenariusz 5) **przechodzi tylko z probe** — mock Storage odrzuca upload bez dokumentu.

## 33. `liczenie.js` — wspólny widget zdjęć: czyść `input.value` i nie dubluj renderu

**Plik:** `js/modules/liczenie.js:192–199` (`obsluzZdjecieLiczenie`), `css/09-modules-misc.css:938–986`.

**Problem:** `.zdjecie-dodawanie` (wspólny widget z `data-input`) sam dokleja podgląd „wybrano 1” na podstawie `input.files`. Jeśli moduł przejmie plik i nie wyczyści inputa, w sekcji dodawania pojawia się drugi podgląd obok własnej siatki.

**Rozwiązanie w kodzie:** `if (pole) pole.value = '';` (197) zaraz po pobraniu `files[0]`; jedno źródło renderu `renderujZdjecieIstniejace` (101) rysuje istniejące (`dataset.slot`) i nowe (`dataset.nowe`) w tej samej siatce, z dedupe po URL (109–113) i limitem 2.

**Pułapki:**
1. Nie renderuj nowych zdjęć osobnym kontenerem — duplikat wróci.
2. Dedupe w siatce to tylko widok; zapis może zapisać to samo zdjęcie dwa razy, bo `normalizujZdjecia` (52) nie usuwa powtórzeń.
3. Nowe zdjęcie usuwaj przez `usunNoweZdjecieLiczeniaSlot` (160), bo indeks dotyczy `liczenieZdjecieNowe`, nie slotów z bazy.
