# 01-core.md — warstwa `js/core/` + config

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).

## Kolejność ładowania skryptów w `index.html` (linie 1817–1873)
- config.js (1817), firebase.js (1840), state.js (1841), capacitor-native.js (1843), native.js (1844), utils.js (1846), storage-stats.js (1847), ui.js (1848), zoom.js (1849), settings.js (1850), router.js (1851), grafik.js (1852), grafik-druk.js (1853), grafik-obecnosc.js (1854), tps.js (1855), premia.js (1856), pracownicy.js (1857), wiadomosci.js (1858), marketing.js (1859), finanse.js (1860), statystyki.js (1861), misje.js (1862), planogramy.js (1863), aparat.js (1864), sprzatanie.js (1865), liczenie.js (1866), raporty.js (1867), sprzedaz.js (1868), notatki.js (1869), push.js (1870), czas-blokady.js (1871), tutorial.js (1872), auth.js (1873).
- Między config.js a core: jedyny inline `<script type="module">` (1828–1845) importuje Firebase z CDN (10.8.0) i wystawia `window.FB` (1835–1844), w tym `getFunctions`/`httpsCallable` z `firebase-functions.js` (1834).
- CSS: `<link>` w `index.html` linie 20–30 (`00-variables-themes` … `10-responsive`).

## Pliki i kluczowe symbole

### config.js (11 linii)
- `window.FIREBASE_CONFIG` (2): `apiKey`, `authDomain`, `projectId` (`sp580bol`), `storageBucket`, `messagingSenderId`, `appId`.
- `window.FIREBASE_VAPID_KEY` (11) — klucz Web Push do FCM.
- Brak `APP_CONFIG` i centralnej mapy kolekcji — nazwy kolekcji są wpisane w modułach (patrz `02-modules.md`, `04-finanse.md`).

### firebase.js (31)
- Strażnik `window.FB` (4) — bez inline-modułu (np. offline) rzuca wyjątek o braku Firebase.
- Destrukturyzacja `window.FB` (5–14) na nazwy globalne używane przez cały kod (`doc`, `getDocs`, `writeBatch`, `getMessaging`, `uploadBytes`, `httpsCallable`…).
- `app` (16), `auth` (17), `storage` (18), `db` (23–31): `initializeFirestore` + `persistentLocalCache`/`persistentMultipleTabManager` (kolejka zapisów offline), fallback `getFirestore` w `catch`.

### state.js (14)
- `currentUserData` (4), `aktualneDaneSprzatania` (5), `aktualnyTabWiadomosci` (6), `aktualniePodgladanaWiadomosc` (7), `listaTowarowTps` (8), `DOMYSLNE_POLKI` (10).
- To `let/const` w zakresie skryptu (nie `window.*`) — widoczne globalnie, ale nie tworzą `window.x`; nie nadpisuj ich przez `window`.

### utils.js (244)
- Daty: `formatujDateLokalna` (4), `pobierzDzisiejszaDateStr` (8), `ustawBiezacaDateWNaglowku` (12), `pobierzBiezacyOkresSystemowy` (94), `pobierzDateDoObiektu` (170), `formatujDateDoWyswietlenia` (199), `formatujDateCzasDoWyswietlenia` (205), `pobierzTimestamp` (211).
- Szkielety i pusty stan: `szkieletListy` (22), `szkieletListyBezAvatara` (28), `pustyStan` (34).
- Zdjęcia: `KOMPRESJA_MAX_DIM`/`KOMPRESJA_JAKOSC`/`KOMPRESJA_MAX_KB` (45–47), `kompresujObraz` (49) — canvas → JPEG, pętla do limitu KB.
- Bezpieczeństwo: `ucieczkaHtml` (102), `bezpiecznyObrazSrc` (111), `ucieczkaJs` (118).
- Pracownicy: `STATUSY_MISJI` (131), `STATUSY_PROSB` (140), `pobierzIdPracownika` (146), `pobierzImieKrotkie` (151), `pobierzImiePracownika` (155), `czyPracownikPasuje` (160), `pobierzListePracownikow` (216; `getDocs(uzytkownicy)`), `znajdzPracownika` (229), `pobierzNazwePracownika` (241).
- Święta i Wielkanoc NIE tutaj — w `grafik.js` (patrz `02-modules.md`).

### ui.js (298)
- Info-modal: `window.otworzModalInfo` (4), `window.zamknijModalInfo` (5); dropdown: `toggleDropdownMenu` (28), `zamknijDropdownMenu` (33); `toggleCollapsible` (40).
- `ZAMYKANIE_OKIEN` (8) + `obsluzCofanie` (47) — mapa id okna → funkcja zamykająca dla przycisku Wstecz.
- Fokus w modalu: `aktywnyModal` (137) + `MutationObserver` (141) przenoszą fokus i pilnują Tab; skip-link (199).
- Offline: baner (216). Błędy: `mapaBledow` (226), `polskaTresc` (237), `window.opiszBlad` (245).
- `window.powiadomienie` (254) = toast (NIE `pokazToast`); `window.alert` nadpisany (284) na toast błędu; `window.zPonowieniem` (287) — retry dla błędów sieci/uprawnień.

### zoom.js (83)
- `window.otworzZoomZdjecia` (11), `window.zamknijZoomZdjecia` (25), `updateImageTransform` (33) — pinch/pan na `#modal-zoom-zdjecia`; CSS `08-modals-zoom-gallery.css`.

### settings.js (216)
- Motywy: `MOTYW_DOMYSLNY` (5), `MOTYWY_PRZEKIEROWANE` (8), `prawidlowyMotyw` (19), `window.zmienMotyw` (139), `zastosujMotyw` (145).
- Czcionki: `RODZAJE_CZCIONEK` (27), `window.zmienCzcionke` (153), `window.zmienRodzajCzcionki` (165).
- Preferencje: `PREFERENCJE_UZYTKOWNIKA_KOLEKCJA` (25 = `preferencje_uzytkownika`), `zapiszPreferencjeDoFirestore` (83), `window.wczytajPreferencjeUzytkownika` (103) — dokument `preferencje_uzytkownika/{uid}`.
- Biometria: `prawidlowyCzasBiometrii` (37; dozwolone 1/3/5 min), `window.pobierzCzasBiometriiUzytkownika` (50), `window.ustawCzasBiometriiUzytkownika` (51), `window.pobierzBiometrieUzytkownika` (59), `window.ustawFlageBiometrii` (60), `window.pobierzBiometrieZCache` (68).
- Hasło: `window.otworzModalZmianyHasla` (183), `window.zmienWlasneHasloPotwierdz` (190) — `reauthenticateWithCredential` + `updatePassword`.

### storage-stats.js (140)
- `KOLEKCJE_ZE_ZDJECIAMI` (6) = `[planogramy, wiadomosci, sprzatanie]` — **Notatki NIE** (zdjęcia w Storage).
- `policzZdjeciaWDokumencie` (13), `obliczRozmiarZdjecWBazie` (41), `wyswietlRozmiarZdjec` (61), cache `KLUCZ_CACHE_ROZMIARU` (7) + `TTL_CACHE_ROZMIARU_MS` (93 = 10 min), `window.odswiezRozmiarZdjec` (99), `window.odswiezRozmiarZdjecJesliAdmin` (125), `window.inicjalizujWskaznikMagazynu` (129).

### router.js (141)
- `hashchange` (5): najpierw ukrywa wszystkie `modul-*`, potem pokazuje jeden; `#menu` odpala badge'e wszystkich modułów (21–29); `#notatki` (94–97) i `#finanse` (98–101) bez admina wracają na `#menu`; `#sprzedaz` bez `pokazWidokMiesieczny` pokazuje komunikat o niezaładowanym module (37–43).
- `window.otworzModul` (109) — jedyny dispatcher (`window.location.hash = '#' + nazwa`).
- Układ menu: `MENU_WIDOK_KEY` (112 = `sklep_menu_widok`), `prawidlowyWidokMenu` (113), `zastosujWidokMenu` (116), `window.zmienWidokMenu` (122); tooltip/aria z nazwy kafelka (132–141).

### native.js / native-entry.js
- `window.NativeApp` (native.js:37): `isNative` (38), okna systemowe `oznaczOknoSystemowe` (40) / `zakonczOknoSystemowe` (41) / `czyTrwaOknoSystemowe` (42) / `czyByloOknoSystemowe` (44) / `skonsumujOknoSystemowe` (46), `czyDostepnaBiometria` (48), `zweryfikujBiometrie` (58), `zamknij` (74), `takePicture` (85); `window.zamknijAplikacje` (101). W przeglądarce wszystko zwraca `null`/`false` — funkcje są bezpieczne bez Capacitora.
- `window.NativeBridge` (native-entry.js:12) — bundlowany przez esbuild do `js/vendor/capacitor-native.js` (Capacitor, Camera, Filesystem, Share, NativeBiometric, PushNotifications).

### czas-blokady.js (29)
- Czysta logika UMD: `DOMYSLNY_PROG_MINUT` (12), `DOZWOLONE_PROGI` (13 = `[1,3,5]`), `prawidlowyProg` (15; stare 15 min → 5), `czyMinelaBezczynnosc` (22). Testy Node: `functions/src/testy.js` (44–47) wymaga tego pliku.
- Timer i nakładka blokady są w `auth.js`: `zaplanujTimerBezczynnosci` (67), `rejestrujSluchaczeBezczynnosci` (225), `ustawBlokadeTresci` (121), `pokazBlokadeBiometryczna` (133), `ukryjBlokadeBiometryczna` (154), `ustawWstepnaBlokade` (412).

### CSS Core (`css/`)
- `00-variables-themes.css` (zmienne, motywy, `--obecnosc-*`), `01-base.css`, `02-forms-buttons.css`, `03-layout-header.css`, `04-menu-tiles.css`, `05-tables.css`, `06-grafik.css`, `07-components.css`, `08-modals-zoom-gallery.css`, `09-modules-misc.css`, `10-responsive.css` — kolejność w `index.html` (20–30).