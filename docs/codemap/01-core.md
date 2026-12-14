# 01-core.md — warstwa `js/core/` + config

Data: 2026-12-14 (Europe/Warsaw). HEAD `main`: `20e36db` (SHA kodu: feat(wiadomosci): linijka uczestnikow i statusu na kafelkach rozmow - wiadomosci.js wspolne htmlUczestnikowWiadomosci/kolorUczestnika (trojstan), index.html wiadomosci.js?v=20261214a, css 09-modules-misc.css?v=20261214c).

---

## Kolejność ładowania skryptów w `index.html` (linie 1876–1934)

- config.js (1876), **inline `<script type="module">`** (1879–1896) importuje Firebase z CDN (10.8.0) i wystawia `window.FB` (1886–1895), import `getFunctions`/`httpsCallable` z `firebase-functions.js` (1885)
- firebase.js (1899), state.js (1900), capacitor-native.js vendor (1902), native.js (1903), utils.js (1905, `v=20261211a`), storage-stats.js (1906), ui.js (1907, `v=20261211d`), zoom.js (1908), settings.js (1909), router.js (1910, `v=20261210a`)
- grafik.js (1911), grafik-druk.js (1912), grafik-obecnosc.js (1913), tps.js (1914), premia.js (1915), pracownicy.js (1916), wiadomosci.js (1917, `v=20261210b`), marketing.js (1918), finanse.js (1919), statystyki.js (1920, `v=20261215h`), misje.js (1921, `v=20261211a`), planogramy.js (1922, `v=20261215h`), aparat.js (1923), sprzatanie.js (1924), liczenie.js (1925, `v=20261211d`), raporty.js (1926), sprzedaz.js (1927), notatki.js (1928, `v=20261210d`), **deep-link.js (1930, `v=20261210d` — po modułach, przed push.js)**, push.js (1931, `v=20261130c`), czas-blokady.js (1932), tutorial.js (1933), auth.js (1934, `v=20261207a`); końcowy inline `<script>` (1937)

**Między config.js a core:** jedyny inline `<script type="module">` (1879–1896) importuje Firebase z CDN (10.8.0) i wystawia `window.FB` (1886–1895); import `getFunctions`/`httpsCallable` z `firebase-functions.js` jest w linii 1885.

- CSS: `<link>` w `index.html` linie 20–30 (`00-variables-themes` … `10-responsive`).

---

## Pliki i kluczowe symbole

### config.js (11 linii)
- `window.FIREBASE_CONFIG` (2): `apiKey`, `authDomain`, `projectId` (`sp580bol`), `storageBucket`, `messagingSenderId`, `appId`.
- `window.FIREBASE_VAPID_KEY` (11) — klucz Web Push do FCM.
- Brak `APP_CONFIG` i centralnej mapy kolekcji — nazwy kolekcji są wpisane w modułach (patrz `02-modules.md`, `04-finanse.md`).

### firebase.js (35)
- Strażnik `window.FB` (4) — bez inline-modułu (np. offline) rzuca wyjątek o braku Firebase.
- Destrukturyzacja `window.FB` (5–14) na nazwy globalne używane przez cały kod (`doc`, `getDocs`, `writeBatch`, `getMessaging`, `uploadBytes`, `httpsCallable`…).
- `app` (16), `auth` (17), `storage` (18), `db` (23–31): `initializeFirestore` + `persistentLocalCache`/`persistentMultipleTabManager` (kolejka zapisów offline), fallback `getFirestore` w `catch`.

### state.js (14)
- `currentUserData` (4), `aktualneDaneSprzatania` (5), `aktualnyTabWiadomosci` (6), `aktualniePodgladanaWiadomosc` (7), `listaTowarowTps` (8), `DOMYSLNE_POLKI` (10).
- To `let/const` w zakresie skryptu (nie `window.*`) — widoczne globalnie, ale nie tworzą `window.x`; nie nadpisuj ich przez `window`.

### utils.js (242)
- Daty: `formatujDateLokalna` (4), `pobierzDzisiejszaDateStr` (8), `ustawBiezacaDateWNaglowku` (12), `pobierzBiezacyOkresSystemowy` (94), `pobierzDateDoObiektu` (170), `formatujDateDoWyswietlenia` (199), `formatujDateCzasDoWyswietlenia` (205), `pobierzTimestamp` (211).
- Szkielety i pusty stan: `szkieletListy` (22), `szkieletListyBezAvatara` (28), `pustyStan` (34).
- Zdjęcia: `KOMPRESJA_MAX_DIM`/`KOMPRESJA_JAKOSC`/`KOMPRESJA_MAX_KB` (45–47), `kompresujObraz` (49) — canvas → JPEG, pętla do limitu KB.
- Bezpieczeństwo: `ucieczkaHtml` (102), `bezpiecznyObrazSrc` (111), `ucieczkaJs` (118).
- Pracownicy: `STATUSY_MISJI` (131; **usunięto `ZALICZONE`, `DO_WYJASNIENIA** — widoczne tylko w legacy mapie w `misje.js`), `STATUSY_PROSB` (140), `pobierzIdPracownika` (146), `pobierzImieKrotkie` (151), `pobierzImiePracownika` (155), `czyPracownikPasuje` (160), `pobierzListePracownikow` (216; `getDocs(uzytkownicy)`), `znajdzPracownika` (229), `pobierzNazwePracownika` (241).
- Święta i Wielkanoc NIE tutaj — w `grafik.js` (patrz `02-modules.md`).

### ui.js (312)
- Info-modal: `window.otworzModalInfo` (4), `window.zamknijModalInfo` (5); dropdown: `toggleDropdownMenu` (28), `zamknijDropdownMenu` (33); `toggleCollapsible` (40).
- `ZAMYKANIE_OKIEN` (8) + `obsluzCofanie` (47) — mapa id okna → funkcja zamykająca dla przycisku Wstecz. **Rozszerzona (od 4e1b089): klucz `'modal-planogram-szczegoly': 'zamknijModalPlanogramu'`; fallback wybierający przycisk zamknięcia pomija elementy z `WyborZdjecia|otworzAparat` w `onclick` (linia ~187–195), by X w rogu nie otwierał aparatu.**
- Fokus w modalu: `aktywnyModal` (137) + `MutationObserver` (141) przenoszą fokus i pilnują Tab; skip-link (213).
- Offline: baner (230). Błędy: `mapaBledow` (240), `polskaTresc` (251), `window.opiszBlad` (259).
- `window.powiadomienie` (268) = toast (NIE `pokazToast`); `window.alert` nadpisany (298) na toast błędu; `window.zPonowieniem` (301) — retry dla błędów sieci/uprawnień.

### zoom.js (83)
- `window.otworzZoomZdjecia` (11), `window.zamknijZoomZdjecia` (25), `updateImageTransform` (33) — pinch/pan na `#modal-zoom-zdjecia`; CSS `08-modals-zoom-gallery.css`.

### settings.js (216)
- Motywy: `MOTYW_DOMYSLNY` (5), `MOTYWY_PRZEKIEROWANE` (8), `prawidlowyMotyw` (19), `window.zmienMotyw` (139), `zastosujMotyw` (145).
- Czcionki: `RODZAJE_CZCIONEK` (27), `window.zmienCzfontke` (153), `window.zmienRodzajCzcionki` (165).
- Preferencje: `PREFERENCJE_UZYTKOWNIKA_KOLEKCJA` (25 = `preferencje_uzytkownika`), `zapiszPreferencjeDoFirestore` (83), `window.wczytajPreferencjeUzytkownika` (103) — dokument `preferencje_uzytkownika/{uid}`.
- Biometria: `prawidlowyCzasBiometrii` (37; dozwolone 1/3/5 min), `window.pobierzCzasBiometriiUzytkownika` (50), `window.ustawCzasBiometriiUzytkownika` (51), `window.pobierzBiometrieUzytkownika` (59), `window.ustawFlageBiometrii` (60), `window.pobierzBiometrieZCache` (68).
- Hasło: `window.otworzModalZmianyHasla` (183), `window.zmienWlasneHasloPotwierdz` (190) — `reauthenticateWithCredential` + `updatePassword`.

### storage-stats.js (140)
- `KOLEKCJE_ZE_ZDJECIAMI` (6) = `[planogramy, wiadomosci, sprzatanie]` — **Notatki NIE** (zdjęcia w Storage).
- `policzZdjeciaWDokumencie` (13), `obliczRozmiarZdjecWBazie` (41), `wyswietlRozmiarZdjec` (61), cache `KLUCZ_CACHE_ROZMIARU` (7) + `TTL_CACHE_ROZMIARU_MS` (93 = 10 min), `window.odswiezRozmiarZdjec` (99), `window.odswiezRozmiarZdjecJesliAdmin` (125), `window.inicjalizujWskaznikMagazynu` (129).

### router.js (150)
- `hashchange` (5): hash z parametrem (`#wiadomosci/w/x`) porównywany po **bazie** (8–9: `const baza = slashIdx === -1 ? hash : hash.substring(0, slashIdx)`; brak funkcji `getHashBase`); najpierw ukrywa wszystkie `modul-*` (10–12), potem pokazuje jeden.
- `#wiadomosci` (14–18) startuje/zatrzymuje nasłuch powiadomień (`uruchomNasluchPowiadomienWiadomosci` / `zatrzymajNasluchPowiadomienWiadomosci`).
- `#menu`/pusty hash (20–33) odpala badge'e wszystkich modułów (22–32); dalej: `#tpsy` (34), `#sprzedaz` (38–46; bez `window.pokazWidokMiesieczny` komunikat 43–45), `#premia` (47), `#grafik` (57), `#misje` (64), `#wiadomosci` widok (68), `#marketing` (72), `#sprzatanie` (75), `#planogram` (81), `#pracownicy` (86), `#statystyki` (89), `#liczenie` (91), `#raporty` (94), `#notatki` (97–100, bez admina `#menu`), `#finanse` (101–104, bez admina `#menu`), `#dane` (105), `#dzien` (108–112).
- `window.otworzModul` (118) — jedyny dispatcher (`window.location.hash = '#' + nazwa`).
- Układ menu: `MENU_WIDOK_KEY` (121 = `sklep_menu_widok`), `prawidlowyWidokMenu` (122), `zastosujWidokMenu` (125), `window.zmienWidokMenu` (131); tooltip/aria z nazwy kafelka (141–150).

### deep-link.js (175) — NOWY (Etap 1: cele powiadomień)
- Cele jako hash `#modul[/typ/klucz]`: `KLUCZ_CELO_W_SESJONU` (6 = `spapp_cel_powiadomienia`), rejestr `CELE_POWIADOMIEN` (10, 16 wpisów: pola `modul`, `wzorzec`, `otworzElement`, `rola`; 9 z funkcją otwierającą, 7 modułów bez elementu — część Etap 3), mapa wywołań `WYWOLOWANIE_Z_FUNKCJA` (31).
- `window.parsujCel` (46): `#modul` → `{modul, typ: null, klucz: null}`, `#modul/typ/klucz` → pełny obiekt (klucz dekodowany), pusty/nieznany → `null`.
- Zapis/odczyt: `window.zapamietajCelPowiadomienia` (94; sessionStorage → localStorage, 77–78), `odczytajZapisanyCel` (81), `czytajZapisanyCel` (85; **czyta i czyści** zapis, 88–89 — cel jednorazowy).
- `window.otworzZPowiadomienia` (112): `parsujCel` → `znajdzWpis` (100) → guard roli (119); niezalogowany → zapis celu (123); zalogowany → ustawia hash (127) i woła funkcję z `WYWOLOWANIE_Z_FUNKCJA` (130–132), po czym czyści zapis (135).
- Start: IIFE (142–156) — cold start z hasha (145–147) albo z zapisanego celu (154–155, np. zapisanego przez native-entry przed załadowaniem pliku).
- `hashchange` (159–162): po zalogowaniu auth.js wywołuje hashchange → odbiór zapisanego celu.
- Service worker message (166–171): `spapp-nawigacja` z `data.target` (sw.js:42) → `otworzZPowiadomienia`.
- Eksport dla testów: `window.CELE_POWIADOMIEN` (175). Testy: `scripts/test-deep-link.js` (→ `05-mniejsze.md`).

### native.js / native-entry.js
- `window.NativeApp` (native.js:37): `isNative` (38), okna systemowe `oznaczOknoSystemowe` (40) / `zakonczOknoSystemowe` (41) / `czyTrwaOknoSystemowe` (42) / `czyByloOknoSystemowe` (44) / `skonsumujOknoSystemowe` (46), `czyDostepnaBiometria` (48), `zweryfikujBiometrie` (58), `zamknij` (74), `takePicture` (85); `window.zamknijAplikacje` (101). W przeglądarce wszystko zwraca `null`/`false` — funkcje są bezpieczne bez Capacitora.
- `window.NativeBridge` (native-entry.js:12) — bundlowany przez esbuild do `js/vendor/capacitor-native.js` (Capacitor, Camera, Filesystem, Share, NativeBiometric, PushNotifications).
- Nasłuch push w APK (native-entry.js, 48 linii, `js/native-entry.js`): `pushNotificationReceived` (31) to placeholder — **odbieranie nie zapisuje celu** (komentarz 28–30); `pushNotificationActionPerformed` (34) czyta `notif.data.target` (36) i woła `window.otworzZPowiadomienia(target)` (38), a gdy deep-link.js jeszcze niezaładowany — `zapiszCelZPowiadomienia` (39; funkcja 44, fallback `localStorage.setItem('spapp_cel_powiadomienia')` 46).

### czas-blokady.js (29)
- Czysta logika UMD: `DOMYSLNY_PROG_MINUT` (12), `DOZWOLONE_PROGI` (13 = `[1,3,5]`), `prawidlowyProg` (15; stare 15 min → 5), `czyMinelaBezczynnosc` (22). Testy Node: `functions/src/testy.js` (44–47) wymaga tego pliku.
- Timer i nakładka blokady są w `auth.js`: `zaplanujTimerBezczynnosci` (67), `rejestrujSluchaczeBezczynnosci` (225), `ustawBlokadeTresci` (121), `pokazBlokadeBiometryczna` (133), `ukryjBlokadeBiometryczna` (154), `ustawWstepnaBlokade` (424).

### CSS Core (`css/`)
- `00-variables-themes.css` (zmienne, motywy, `--obecnosc-*`), `01-base.css`, `02-forms-buttons.css`, `03-layout-header.css`, `04-menu-tiles.css`, `05-tables.css`, `06-grafik.css`, `07-components.css`, `08-modals-zoom-gallery.css`, `09-modules-misc.css`, `10-responsive.css` — kolejność w `index.html` (20–30).
