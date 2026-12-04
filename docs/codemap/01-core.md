# 01-core.md — warstwa `js/core/` + config

Data: 2026-12-04 10:30 (Europe/Warsaw). HEAD `main`: `bc97d37881e5e25b88a2d5a9c0dfe2197807b6d2`.

## Kolejność ładowania (index.html 1671–1721)

1. `js/config.js` (1671) — `FIREBASE_CONFIG`, `FIREBASE_VAPID_KEY`.
2. Inline `<script type="module">` (~1674) — Firebase 10.8.0 z CDN → `window.FB`.
3. `js/core/firebase.js` (1690), `state.js` (1691).
4. `js/vendor/capacitor-native.js` (1693, ignorowany w web), `core/native.js` (1694).
5. `core/utils.js` (1696), `storage-stats.js` (1697), `ui.js` (1698), `zoom.js` (1699), `settings.js` (1700), `router.js` (1701).
6. Moduły `js/modules/*` (1702–1719) — patrz `02-modules.md`.
7. `js/core/czas-blokady.js` (1720) — PRZED `auth.js`; `js/modules/auth.js` (1721) zawsze OSTATNI.
8. Rejestracja service workera po auth.js (1727).

## Pli core

| Plik | Rola | Kluczowe symbole (linia) |
|---|---|---|
| `js/config.js` | Konfiguracja Firebase + VAPID | `FIREBASE_CONFIG` (2), `FIREBASE_VAPID_KEY` (11) |
| `js/core/firebase.js` | Rozwija `window.FB` na globalne `db`, `auth` + persistent cache | `app` (15), `auth` (16), `db` (21–29); import `writeBatch`, `documentId` (10) — potrzebne do batchy i zapytań po ID |
| `js/core/state.js` | Współdzielony stan + stałe | `currentUserData` (4), `aktualneDaneSprzatania` (5), `listaTowarowTps` (8), `DOMYSLNE_POLKI` (10) |
| `js/core/utils.js` | Daty, ucieczka HTML/JS, kompresja zdjęć, szkielety ładowania, model danych | `formatujDateLokalna` (4), `pobierzDzisiejszaDateStr` (8), `szkieletListy` (22, z awatarem — listy osób), `szkieletListyBezAvatara` (28, .`skeleton-full` — tabele/listy nieosobowe), `pobierzBiezacyOkresSystemowy` (94), `ucieczkaHtml` (102), `bezpiecznyObrazSrc` (111), `ucieczkaJs` (118), `STATUSY_MISJI` (131), `pobierzDateDoObiektu` (170), `formatujDateCzasDoWyswietlenia` (205), `pobierzListePracownikow` (216) |
| `js/core/ui.js` | Modale, dropdown, Esc/prawy klik, toasty, retry | `ZAMYKANIE_OKIEN` (8), `obsluzCofanie` (46), `powiadomienie` (253), `alert`→toast (283), `zPonowieniem` (286) |
| `js/core/zoom.js` | Podgląd/zoom zdjęć nad modalami | `otworzZoomZdjecia` (11), `zamknijZoomZdjecia` (25) |
| `js/core/settings.js` | Motywy, czcionka, hasło, preferencje per user, próg biometrii | `prawidlowyMotyw` (19), `prawidlowyCzasBiometrii` (37), `odswiezPoleBiometrii` (44), `pobierzCzasBiometriiUzytkownika` (50), `ustawCzasBiometriiUzytkownika` (51), `pobierzBiometrieZCache` (68), `zapiszPreferencjeDoFirestore` (83, opcjonalny `uidParam` — start sesji woła z `user.uid`, zanim `currentUserData` istnieje), `wczytajPreferencjeUzytkownika` (103, opcjonalny `uidParam`), `zmienMotyw` (139), `zmienWlasneHasloPotwierdz` (190) |
| `js/core/storage-stats.js` | Licznik rozmiaru zdjęć w Firestore (tylko admin) | `KOLEKCJE_ZE_ZDJECIAMI` (6 = planogramy, wiadomosci, sprzatanie, **notatki**), `obliczRozmiarZdjecWBazie` (41), cache: `zapiszCacheRozmiaru` (75), `odczytajCacheRozmiaru` (81), `TTL_CACHE_ROZMIARU_MS` (93 = 10 min), `cacheRozmiaruAktualny` (95), `odswiezRozmiarZdjec` (99, ręczne odświeżenie zawsze pełny skan), `inicjalizujWskaznikMagazynu` (129: toggle .`hidden` dla nie-admina, świeży cache ≤ 10 min → bez skanu). **Uwaga: Notatki trzymają zdjęcia w Firebase Storage (URL), nie data URL w dokumencie — licznik dolicza długość linku, nie rozmiar pliku.** |
| `js/core/router.js` | Routing po hashu + wygląd menu głównego | `hashchange` (5), `otworzModul` (104); menu: `MENU_WIDOK_KEY` (107 = `sklep_menu_widok`), `prawidlowyWidokMenu` (108, fallback "kol2"), `zastosujWidokMenu` (111), `zmienWidokMenu` (117, localStorage + natychmiast), init (124), title/aria-label kafelków (126–134) |
| `js/core/native.js` | Nakładka Capacitor (aparat, biometria, exit, okno systemowe) | `oznaczOknoSystemowe` (13), `skonsumujOknoSystemowe` (46), `NativeApp` (37), `czyDostepnaBiometria` (48), `zweryfikujBiometrie` (58), `takePicture` (85), `zamknijAplikacje` (101) |
| `js/core/czas-blokady.js` | Czysta logika progu bezczynności (testowalna w Node) | `DOMYSLNY_PROG_MINUT` (12), `DOZWOLONE_PROGI` (13 = [1,3,5]; legacy 15→5), `prawidlowyProg` (15), `czyMinelaBezczynnosc` (22); eksport UMD (`module.exports` + `window`) |

## Notki

- Preferencje per urządzenie: `localStorage` (klucze `sklep_*`); preferencje per user idą do `preferencje_uzytkownika` (`settings.js:25`).
- Wskaźnik rozmiaru zdjęć (`#header-storage-usage`, index.html:152) — logika w `storage-stats.js`; widoczność/ukrycie CSS w `03-ui-header.md`.
- Router woła `window.zaladuj*`/`sprawdz*` po `hashchange`; `window.otworzModul(nazwa)` = zmiana hasha.
- Uprawnienia: `currentUserData.rola === 'admin'` (finanse/statystyki/pracownicy tylko admin) — sprawdź w routerze i module, nie polegaj na ukryciu UI.