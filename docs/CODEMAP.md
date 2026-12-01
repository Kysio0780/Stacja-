# CODEMAP â€” SPapp (repo Kysio0780/Stacja-)

Mapa kodu dla agentĂłw Stacji. Cel: wskazaÄ‡ **gdzie** szukaÄ‡ (plik:linia / symbol), ĹĽeby nie czytaÄ‡ caĹ‚ego repo.
Aktualizacja: 2026-12-01 17:30 (Europe/Warsaw), gaĹ‚Ä…Ĺş `main` (archiwum `refs/heads/main`, HEAD `fa292c79`) + zmiany z kopii roboczej `D:/OpenCode projekty/AppSP/sklep-app` (nie commitowane).
Zmiana ikon/odznaki powiadomieĹ„ jest **COMMITOWANA na `main`** w `ca25c8f3` (â€žfix(notifications): add notification icon resources and badge config (#P0)â€ť, rodzic `73254adb`): `sw.js` cache `spapp-shell-v27` + `notification-icon-192.png` w `SHELL`, `assets/android-notification/drawable-{mdpi..xxxhdpi}/ic_stat_notification.png` (5 gÄ™stoĹ›ci), `capacitor.config.json` `plugins.PushNotifications.smallIcon=ic_stat_notification`, FCM badge `notification-icon-192.png` (`functions/src/index.js`, `logika.js`, `kontekst.js` android.icon), `settings.js`/`wiadomosci.js` badge=`notification-icon-192.png`, `scripts/prepare-web.js` + `scripts/send-push.js`, krok `Mala ikona powiadomienia (smallIcon)` w `build-app.yml`.

**Blokada biometryczna po bezczynnoĹ›ci jest juĹĽ COMMITOWANA na `main`** w `fa292c79` (â€žfeat(auth): biometric lock after inactivity with configurable timeoutâ€ť). Nowy plik `js/core/czas-blokady.js`; przebudowane `js/modules/auth.js` (znacznik aktywnoĹ›ci w pamiÄ™ci, timer, `resetStanBlokadyBiometrycznej`, `appStateChange`/`visibilitychange`/`pageshow`/`resume`, wstÄ™pna nakĹ‚adka, okno systemowe 60 s); `js/core/native.js` (`oznaczOknoSystemowe`, `skonsumujOknoSystemowe`, `czyDostepnaBiometria`, `zweryfikujBiometrie`); `js/core/settings.js` (prĂłg 1/5/15 min + `czasBiometrii` w preferencjach); `index.html` (`#biometria-czas-dd`, `#blokada-biometryczna`, `#biometria-odblokuj`, skrypt `czas-blokady.js`); `www/` (sync). Numery linii poniĹĽej odnoszÄ… siÄ™ juĹĽ do `main`.
Uwaga: bez git lokalnie â€” mapÄ™ zbudowano z archiwum ZIP. JeĹ›li repo siÄ™ zmieni, odĹ›wieĹĽ (patrz sekcja â€žJak odĹ›wieĹĽyÄ‡ mapÄ™â€ť).

---

## 1. Architektura w jednym zdaniu

Vanilla JS + Firebase (Auth + Firestore) + Capacitor (APK). Brak bundlera w runtime: `index.html` Ĺ‚aduje skrypty `<script defer>` w **Ĺ›ciĹ›le okreĹ›lonej kolejnoĹ›ci**, a wszystkie moduĹ‚y wspĂłĹ‚dzielÄ… jeden zakres globalny (`window`) i stan (`js/core/state.js`). Routing po hashu (`js/core/router.js`) pokazuje/ukrywa sekcje `modul-*`.

---

## 2. KolejnoĹ›Ä‡ Ĺ‚adowania (KRYTYCZNE â€” kolejnoĹ›Ä‡ ma znaczenie)

`index.html` (linie 1636â€“1696):
1. `js/config.js` (1636) â€” `window.FIREBASE_CONFIG`, `FIREBASE_VAPID_KEY`.
2. Inline `<script type="module">` (1639) â€” import Firebase 10.8.0 z gstatic CDN â†’ `window.FB`.
3. `js/core/firebase.js` (1655) â€” rozwija `window.FB` na globalne `db`, `auth`, `doc`, `getDoc`, `setDoc`â€¦
4. `js/core/state.js` (1656) â€” `currentUserData`, `aktualneDaneSprzatania`, `DOMYSLNE_POLKI`â€¦
5. `js/vendor/capacitor-native.js` (1658) â€” bundle esbuild (w web nie istnieje, ignorowany).
6. `js/core/native.js` (1659) â€” `window.NativeApp` (Capacitor).
7. `js/core/utils.js` (1661), `storage-stats.js` (1662), `ui.js` (1663), `zoom.js` (1664), `settings.js` (1665), `router.js` (1666).
8. ModuĹ‚y `js/modules/*` (1667â€“1684): grafik, grafik-druk, grafik-obecnosc, tps, premia, pracownicy, wiadomosci, marketing, finanse, statystyki, misje, planogramy, aparat, sprzatanie, liczenie, raporty, sprzedaz, push.
9. `js/core/czas-blokady.js` (1685) â€” czysta logika progu bezczynnoĹ›ci, Ĺ‚adowany PRZED `auth.js`.
10. `js/modules/auth.js` (1686) â€” **zawsze OSTATNI**; `onAuthStateChanged` uruchamia aplikacjÄ™.
11. Rejestracja service workera `sw.js` (po 1686).

CSS `<link>` w `<head>` (linie 20â€“30), kolejnoĹ›Ä‡ kaskady 00â†’10; `10-responsive.css` zawsze ostatni.

---

## 3. Warstwa core (`js/core/`)

| Plik | Rola | Kluczowe symbole (linia) |
|---|---|---|
| `config.js` | Konfiguracja Firebase + VAPID | `FIREBASE_CONFIG` (2), `FIREBASE_VAPID_KEY` (11) |
| `firebase.js` | Rozwija `window.FB` â†’ globalne; init `app`, `auth`, `db` (persistent cache) | `app` (15), `auth` (16), `db` (21â€“29) |
| `state.js` | WspĂłĹ‚dzielony stan + staĹ‚e | `currentUserData` (4), `aktualneDaneSprzatania` (5), `listaTowarowTps` (8), `DOMYSLNE_POLKI` (10) |
| `utils.js` | Daty, ucieczka HTML/JS, kompresja zdjÄ™Ä‡, model danych | `pobierzBiezacyOkresSystemowy` (88), `ucieczkaHtml` (96), `bezpiecznyObrazSrc` (105), `ucieczkaJs` (112), `STATUSY_MISJI` (125), `pobierzDateDoObiektu` (164), `pobierzListePracownikow` (210) |
| `ui.js` | Modale, dropdown, Esc/prawy klik, focus trap, toasty | `ZAMYKANIE_OKIEN` (8), `obsluzCofanie` (46), `powiadomienie` (253), `alert`â†’toast (283), `zPonowieniem` (286) |
| `zoom.js` | PodglÄ…d/zoom zdjÄ™Ä‡ nad modalami | `otworzZoomZdjecia` (11), `zamknijZoomZdjecia` (25) |
| `settings.js` | Motywy, czcionka, hasĹ‚o, preferencje per user, prĂłg czasu biometrii, test ikony powiadomienia | `prawidlowyMotyw` (19), `prawidlowyCzasBiometrii` (37), `odswiezPoleBiometrii` (44), `pobierzCzasBiometriiUzytkownika` (50), `ustawCzasBiometriiUzytkownika` (51), `pobierzBiometrieZCache` (63), `zapiszPreferencjeDoFirestore` (78), `wczytajPreferencjeUzytkownika` (96), `zmienMotyw` (132), `zmienWlasneHasloPotwierdz` (183) |
| `storage-stats.js` | Licznik rozmiaru zdjÄ™Ä‡ w Firestore (admin) | `KOLEKCJE_ZE_ZDJECIAMI` (6), `obliczRozmiarZdjecWBazie` (41), `odswiezRozmiarZdjec` (91) |
| `router.js` | Routing po hashu, otwieranie moduĹ‚Ăłw | `hashchange` (5), `otworzModul` (101) |
| `native.js` | NakĹ‚adka Capacitor (aparat, biometria, exit, okno systemowe) | `oznaczOknoSystemowe` (13), `skonsumujOknoSystemowe` (46), `NativeApp` (37), `czyDostepnaBiometria` (48), `zweryfikujBiometrie` (58), `takePicture` (85), `zamknijAplikacje` (101) |
| `czas-blokady.js` | Czysta logika progu bezczynnoĹ›ci (kopia robocza sklep-app) | `DOMYSLNY_PROG_MINUT` (12), `DOZWOLONE_PROGI` (13 = [1,3,5], legacy 15â†’5), `prawidlowyProg` (15), `czyMinelaBezczynnosc` (20); eksport UMD (`module.exports` + `window`) |

---

## 4. ModuĹ‚y (`js/modules/`)

KaĹĽdy moduĹ‚: plik, cel, kluczowe funkcje `window.*` (linia), kolekcje Firestore, CSS.

### grafik.js â€” Grafik interaktywny (plan, Ĺ›wiÄ™ta, statystyki, edycja, urlopy)
- `zaladujGrafikInteraktywny` (175), `renderujGrafikInteraktywny` (433), `obliczWielkanoc` (45), `pobierzPolskieSwieta` (63), `obliczNominalnyWymiarMiesiaca` (88), `walidujObsadeGrafiku` (343), `otworzModalKomorkiGrafiku` (775), `zapiszGrafikInteraktywny` (868), `przeniesUrlopyNaKolejnyMiesiac` (922).
- Firestore: `grafiki`, `uzytkownicy`. CSS: `06-grafik.css`, `05-tables.css`.

### grafik-obecnosc.js â€” Potwierdzanie obecnoĹ›ci, kolory, dane do PDF
- `zaladujPotwierdzeniaGrafiku` (42), `zapiszPotwierdzenieObecnosci` (118), `otworzModalObecnosciGrafiku` (210), `sprawdzObecnoscGrafikuGlobal` (306), `domyslneGodzinyPotwierdzenia` (184).
- Firestore: `potwierdzenia_obecnosci`, `grafiki`. CSS: `06-grafik.css`, `00-variables-themes.css` (`--obecnosc-*`).

### grafik-druk.js â€” Modal wydruku + PDF listy obecnoĹ›ci (jsPDF + html2canvas)
- `generujWydrukGrafikuPDF` (105), `generujWydrukGrafikuPDFGodziny` (324), `otworzModalDrukuGrafiku` (87), `zapiszGrafikPdf` (5).
- ZaleĹĽnoĹ›ci: `window.jspdf`, `window.html2canvas` (vendor). CSS: `08-modals-zoom-gallery.css`.

### sprzedaz.js â€” SprzedaĹĽ (widok miesiÄ™czny/dzienny, raporty, plan)
- `pokazWidokMiesieczny` (30), `otworzDzien` (53), `zaladujDaneRaportuDnia` (114), `zaladujMiesiacTabela` (320), `zapiszPlanMiesieczny` (427), `zapiszSprzedaz` (440).
- Widoki: `#view-monthly` (index 319), `#view-daily` (index 351). Firestore: `sprzedaz`, `plany_miesieczne`, `grafiki`, `uzytkownicy`. CSS: `05-tables.css`, `07-components.css`.

### raporty.js â€” Raporty operacyjne (paliwa, liczniki)
- `zaladujRaporty` (449), `otworzModalRaportu` (220), `zapiszRaportPaliw` (292), `zapiszRaportLicznikow` (318), `sprawdzBadgeRaportu` (83), `odswiezRaportPaliwa` (161), `usunDaneRaportow` (419).
- Firestore: `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`. CSS: `09-modules-misc.css` (130).

### sprzatanie.js â€” Kontrola pĂłĹ‚ek (czystoĹ›Ä‡, daty, planogram, zdjÄ™cie)
- `zaladujSprzatanie` (32), `otworzModalPolki` (75), `zapiszSzczegolyPolki` (104), `usunPotwierdzeniePolki` (139).
- Firestore: `sprzatanie`. CSS: `07-components.css`, `08-modals-zoom-gallery.css`.

### planogramy.js â€” ZdjÄ™cia pĂłĹ‚ek (galeria/aparat, zoom)
- `zaladujPlanogramyMenu` (17), `otworzModalPlanogramu` (89), `zapiszZdjeciaWPlanogramie` (124), `dodajZdjeciaDoPlanogramu` (197), `usunPojedynczeZdjeciePlanogramu` (204).
- Firestore: `planogramy`. CSS: `08-modals-zoom-gallery.css` (galerie).

### tps.js â€” Terminy przydatnoĹ›ci towarĂłw (kopia robocza sklep-app)
- `TPS_FILTR_UKRYJ_KEY` (6 = `'sklep_tps_ukryj_przeterminowane'`), `zainicjujFiltrTpsUkryjPrzeterminowane` (8), `ustawFiltrTpsUkryjPrzeterminowane` (22), `sprawdzPowiadomieniaTpsGlobal` (32), `edytowanyTpsId` (43), `wyczyscFormularzTps` (45), `Escape` listener (60), `toggleFormularzDodajTps` (68), `otworzEdycjeTps` (104), `zapiszNowyTps` (110), `zaladujModulTps` (137), `renderujListeTps` (152), `usunAktualnyTps` (205), `usunTps` (210).
- WspĂłlny modal dodawania/edycji `#tpsy-dodaj-form` (`index.html:297-320`, `.modal-overlay`/`.modal-content`): `toggleFormularzDodajTps(forceState, item)` czyĹ›ci pola w trybie nowego wpisu lub wypeĹ‚nia (`#tps-nowy-nazwa`, `#tps-nowy-data`, `#tps-nowy-komentarz`, `#tps-nowy-przecena`) w trybie edycji; `zapiszNowyTps` wykonuje `addDoc` lub `setDoc(..., {merge:true})`. Brak edycji inline i przyciskĂłw akcji w wierszach listy (`renderujListeTps`): klikniÄ™cie wiersza lub `Enter`/`Space` (`tabindex="0"`, `role="button"`) otwiera modal przez `otworzEdycjeTps(id)`.
- Przycisk usuwania `#tps-usun-btn` (`usunAktualnyTps` -> `usunTps`) w modalu widoczny i dostÄ™pny wyĹ‚Ä…cznie dla admina (`currentUserData.rola === 'admin'`, zachowany guard w `usunTps`); usuniÄ™to martwe funkcje inline (`zapiszNazweTps`, `zapiszDateTps`, `zmienPrzeceneTps`, `zapiszKomentarzTps`). Filtr `#tpsy-filtr-ukryj-przeterminowane` (`index.html:323-326`): `localStorage`, domyĹ›lnie checked tylko gdy brak zapisu.
- Firestore: `tpsy`, `uzytkownicy`. CSS: `08-modals-zoom-gallery.css` (1-33, 110-135), `09-modules-misc.css` (96).

### liczenie.js â€” Kategorie towarowe, liczenia (+/-), historia, sumy
- `zaladujLiczenie` (136), `otworzModalLiczenia` (192), `zapiszLiczenie` (264), `usunLiczenie` (312), `pobierzKategorieLiczenia` (46), `otworzHistorieLiczenia` (321).
- Firestore: `liczenie`. CSS: `05-tables.css`, `07-components.css`.

### premia.js â€” Kalkulator premii (warunki, pula, dodatkowa premia)
- `zaladujModulPremia` (195), `dodajWarunekPremiaAdmin` (32), `zapiszPuleIPulaWarunkowAdmin` (118), `zapiszDodatkowaPremiaAdmin` (157), `zapiszStanWarunkuPracownika` (135).
- Firestore: `premie_pule`, `premie_statusy`, `premie_dodatkowe`, `sprzedaz`, `uzytkownicy`. CSS: `07-components.css`, `05-tables.css`.

### pracownicy.js â€” Dane pracownikĂłw (umowy, terminy badaĹ„/BHP, loginy) (kopia robocza sklep-app)
- `zaladujlistePracownikow` (94, tabela bez kolumn Login AO/Numer Vitay; wiersz klikalny + Enter/Space -> `otworzEdycjePracownikaPoId`), `otworzEdycjePracownikaPoId` (127, wypeĹ‚nia teĹĽ `edit-p-login-orly`/`edit-p-vitay`/`edit-p-telefon` 140-142), `otworzEdycjePracownika` (148), `zapiszEdycjePracownika` (175, zapisuje `telefon` 213), `dodajPracownika` (261, zapisuje `telefon` 297, czyĹ›ci `new-p-telefon` 301), `sprawdzPowiadomieniaPracownicyGlobal` (41), `getStanTerminu` (11).
- Tabela gĹ‚Ăłwnego ekranu: kolumny Pracownik/Umowa-Etat/Badania/Sanepid/BHP â€” Login AO, Numer Vitay i Telefon tylko w szczegĂłĹ‚ach pracownika (modal `#modal-szczegoly-pracownika`, index.html 1387-1396: Login AO 1387-1388, Numer Vitay 1391-1392, Telefon 1396; formularz dodawania 1275-1284). Firestore: `uzytkownicy` (pole `telefon` przy uĹĽytkowniku, brak migracji). CSS: `02-forms-buttons.css`, `05-tables.css`.

### wiadomosci.js â€” WewnÄ™trzna poczta + czat + lokalne powiadomienia (w tym wysyĹ‚ka do siebie)
- `zaladujWiadomosci` (374), `otworzCzat` (442), `wyslijWiadomosc` (255), `wyslijWiadomoscWWatku` (580), `uruchomNasluchPowiadomienWiadomosci` (132), `otworzPodgladWiadomosci` (623), `wypelnijAdresatowDoCheckboxow` (215).
- Firestore: `wiadomosci`, `uzytkownicy`, `pushWysylki`, `pushObecnosc`. CSS: `09-modules-misc.css` (1, 39).

### misje.js â€” Zadania dla pracownikĂłw (wielu naraz)
- `zaladujMisje` (117), `dodajMisje` (85), `otworzModalUniwersalnaMisja` (178), `zapiszUniwersalnaMisja` (221), `sprawdzPowiadomieniaMisje` (5).
- Firestore: `misje`, `uzytkownicy`. CSS: `07-components.css`.

### marketing.js â€” Akcje promocyjne/wydarzenia (opis + opcjonalne zdjÄ™cie) (kopia robocza sklep-app)
- `znacznikDniaMarketingu` (29, zwraca `(i)` w `marketing-day-mark`), `sprawdzPowiadomieniaMarketingGlobal` (39, publiczne w 55), `zaladujMarketing` (57, wywoĹ‚uje znacznik w 88 i 73), `otworzModalMarketing` (70), `zapiszMarketing` (131), `usunMarketing` (163), `otworzPodgladMarketing` (174).
- Zielony (i) przy nazwie w dniu startu/koĹ„ca promocji; badge kafelka Marketing w menu gĹ‚Ăłwnym: â€ž!â€ť z klasÄ… `.notification-badge.warning` (`index.html:270`); CSS `.notification-badge.warning` (`04-menu-tiles.css:66`), `.marketing-day-mark` (`07-components.css:31`).
- WywoĹ‚ywane z `auth.js:458` i `router.js:25/67-69`.
- Firestore: `marketing`. CSS: `08-modals-zoom-gallery.css`, `09-modules-misc.css`.

### statystyki.js â€” Statystyki + czyszczenie danych (admin)
- `przeliczIWygenerujStatystyki` (195), `narysujWykresSprzedazy` (42), `uruchomProcedureUsuwaniaDanych` (617), `toggleStatsCustomDates` (190).
- Firestore: `sprzedaz`, `raporty_*`, `misje`, `wiadomosci`. CSS: `09-modules-misc.css` (104 wykresy).

### finanse.js â€” Finanse (tylko admin): prognoza / rozliczenie / budĹĽet
- `zaladujFinansePrognoza` (282), `zaladujFinanseRozliczenie` (485), `zaladujFinanseBudzet` (752), `przelaczTabFinanse` (861), `zapiszFinansePrognoza` (386), `finPobierzZeSprzedazy` (415).
- Firestore: `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `sprzedaz`, `grafiki`, `uzytkownicy`. CSS: `09-modules-misc.css` (136).

### aparat.js â€” WspĂłlny aparat (callback odbiera plik)
- `otworzAparat` (36), `zrobZdjecieAparatem` (88), `zatwierdzZdjecieAparatem` (111), `otworzAparatDlaPlanogramu/Wiadomosci/Sprzatania` (137/141/146).
- UĹĽywa `window.NativeApp.takePicture` (native.js). CSS: `08-modals-zoom-gallery.css`.

### push.js â€” Rejestracja tokenu FCM (web + natywny)
- `zapiszTokenPush` (152), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `usunTokenPush` (175), `pushDostepny` (24).
- Firestore: `pushTokens`. ZaleĹĽnoĹ›Ä‡: `window.NativeBridge.PushNotifications` (native-entry.js).

### auth.js â€” Logowanie/wylogowanie + biometria (OSTATNI, uruchamia apkÄ™) (kopia robocza sklep-app)
- `zaloguj` (348), `wyloguj` (383), `odblokujBiometria` (162, limit 2 prĂłb), `ustawBiometrieUzytkownika` (284), `rejestrujSluchaczeAplikacji` (199), `bindPrzelacznikaBiometrii` (265, na select `#biometria-dd`), `onAuthStateChanged` (427, wywoĹ‚uje `sprawdzPowiadomieniaMarketingGlobal` w 458).
- Firestore: `uzytkownicy`, `preferencje_uzytkownika`. WspĂłĹ‚gra z `settings.js` i `native.js`.
- **Blokada po bezczynnoĹ›ci (kopia robocza sklep-app):** flagi `blokadaWymuszona` (9), `blokadaBiometriaWylaczona` (11), `wynikBiometrii` (13), `ostatniUidSesji` (15), `ostatniaAktywnosc`/`timerBezczynnosci` (18â€“19); `anulujTimerBezczynnosci` (21), `resetStanBlokadyBiometrycznej` (26), `sprawdzBiometrieDostepna` (37), `czasBezczynnosciMs` (60), `zaplanujTimerBezczynnosci` (67), `odswiezZnacznikAktywnosci` (91), `zablokujPrzyPowrocie` (96), `ustawBlokadeTresci` (121, `inert`/`aria-hidden` na `#app-screen`), `pokazBlokadeBiometryczna` (133), `ukryjBlokadeBiometryczna` (154), `rejestrujSluchaczeBezczynnosci` (225: `pointerdown/keydown/touchstart/click`, `visibilitychange`, `pageshow`, `resume`), `ustawWstepnaBlokade` (400, nakĹ‚adka przed odczytem Firestore), `onAuthStateChanged` (427, reset przy zmianie uid, decyzje o blokadzie, timer).
- Biometria UI: jedno pole select `#biometria-dd` (index.html:203-204) z opcjami off/1/3/5; usuniÄ™te `#biometria-czas-dd` i checkbox.

---

## 5. Kaskada CSS (`css/00..10`)

| Plik | Zakres |
|---|---|
| `00-variables-themes.css` | `:root` (8), paleta, 5 jasnych + 4 ciemne motywy (`data-theme`), `--grafik-*`, `--obecnosc-*`, spacing |
| `01-base.css` | Baza, skeleton/empty-state (46) |
| `02-forms-buttons.css` | Formularze (1), przyciski (38), focus (86), ikony przyciskĂłw (96) |
| `03-layout-header.css` | Nawigacja powrotu (1), sekcje (36), nagĹ‚Ăłwek (71), pĹ‚ywajÄ…cy info (103) |
| `04-menu-tiles.css` | Kafelki menu (1), kolory ramek (44), ikony kafli (72â€“139), `.notification-badge` (53), `.notification-badge.warning` (66), `.notification-badge.info` (71) |
| `05-tables.css` | Tabele responsywne |
| `06-grafik.css` | Tabele grafiku |
| `07-components.css` | Odznaki statusĂłw (18), rozwijane sekcje (32), dostÄ™pnoĹ›Ä‡/dotyk (64), offline (127), toasty (142), `.marketing-day-mark` (31) |
| `08-modals-zoom-gallery.css` | Modale (1), zoom (32), galerie (78), zamykanie (110) |
| `09-modules-misc.css` | WiadomoĹ›ci (1), czat (39), TPSy (96), wykresy statystyk (104), raporty (130), finanse (136) |
| `10-responsive.css` | ResponsywnoĹ›Ä‡ (1), modal jako arkusz (13), <400px (37) |

Motyw ustawiany przez `document.documentElement[data-theme]` (`settings.js:104`). Ikony: sprite `assets/icons/button-icons-sprite.svg`, `assets/icon-sprite.svg`; ikony powiadomieĹ„: `assets/notification-icon.svg`, `notification-icon-192.png`, `notification-icon-512.png` (uĹĽywane przez `sw.js` i `settings.js:187-192`: `icon`=`icon-192.png`, `badge`=`notification-icon-192.png`; to samo w `wiadomosci.js:86-87`). W `main` (commit `ca25c8f3`) dodane `assets/android-notification/drawable-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/ic_stat_notification.png` (5 gÄ™stoĹ›ci) jako smallIcon Android; `capacitor.config.json` ma `plugins.PushNotifications.smallIcon=ic_stat_notification`. **Kopia robocza sklep-app:** `index.html:131` â€” `img assets/icon.svg` z `onerrorâ†’icon-192.png` na ekranie logowania; `scripts/prepare-web.js:28` â€” kopiuje katalog `assets/` do `www/`.

---

## 6. Firebase / Firestore â€” punkty styku

- Konfiguracja: `js/config.js` (publiczny klucz webowy; ochrona = reguĹ‚y).
- Inicjalizacja: `js/core/firebase.js` â†’ globalne `db`, `auth` + trwaĹ‚e cache.
- ReguĹ‚y: `firestore.rules` â€” `jestAdminem()` (11-15: `uzytkownicy/{uid}.data.rola == 'admin'`); osobny match `/tpsy/{dokument}` (52-56): allow read/create/update if `zalogowany()`, allow delete if `jestAdminem()`; `tpsy` usuniÄ™te z `kolekcjaAplikacji(kolekcja)` (22-49, 24 kolekcje aplikacji); match `/{kolekcja}/{dokument}` (58-60); `pushTokens` (64-78), `pushObecnosc` (82-89), `pushWysylki` (93-98) z ograniczeniami; read=false dla tokenĂłw/wysyĹ‚ek.
- Kolekcje: `uzytkownicy`, `preferencje_uzytkownika`, `wiadomosci`, `sprzedaz`, `plany_miesieczne`, `grafiki`, `misje`, `planogramy`, `sprzatanie`, `liczenie`, `marketing`, `potwierdzenia_obecnosci`, `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`, `prosby_o_zmiany`, `premie_dodatkowe`, `premie_pule`, `premie_statusy`, `system_ustawienia`, `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `zdjecia`, `pushTokens`, `pushObecnosc`, `pushWysylki` (24 kolekcje aplikacji + `tpsy` z osobnym match).
- ZdjÄ™cia: data URL w dokumentach (limit ~1 MiB / 495 kB po kompresji â€” `utils.js:36`, `storage-stats.js`, `planogramy.js:5`).
- Push: `js/modules/push.js` (rejestracja tokenu FCM + kolekcje `pushTokens`, `pushObecnosc`, `pushWysylki`) + **Cloud Functions v2** (produkcyjny trigger wysyĹ‚ki): `functions/src/index.js` (`onDocumentCreated({ document: 'wiadomosci/{docId}', ...OPCJE })` :22 po `odbiorcyIds` i `misje/{docId}` :37 po `pracownikId` z `status === 'nowe'`, region `europe-central2` :16, timeout 60 s / 256MiB), logika w `functions/src/logika.js` (`wyslijDoOdbiorcow` :40, supresja foreground <120 s, tokeny z `pushTokens` po `userId`, dedup `pushWysylki/{docId}_{uid}` :64 create-only w transakcji + per-uid licznik `wyslaneDlaUid` :54 zwalniajÄ…cy rezerwacjÄ™ przy :118, FCM v1, maskowanie, usuwanie wygasĹ‚ych, 2xx bez `message_id` = bĹ‚Ä…d), adapter w `functions/src/kontekst.js` (Admin SDK: Firestore + Messaging + `rezerwuj`), testy w `functions/src/testy.js`, konfiguracja `firebase.json` (source `functions`, runtime nodejs22). UsuniÄ™ty `.github/workflows/send-push.yml` â€” wysyĹ‚ka push jest teraz wyĹ‚Ä…cznie przez Functions. `scripts/send-push.js` (Node, REST+FCM v1, service account omija reguĹ‚y) pozostaje w repo jako narzÄ™dzie diagnostyczne (dry-run, mocki). Panel testowy usuniÄ™ty â€” brak `push-testy.js`, `PUSH_TESTY`, `przetworzTesty`. Ikona/badge FCM (commit `ca25c8f3` na `main`): `functions/src/index.js:20-21` (`IKONA`/`BADGE` z `PUSH_ICON_URL`/`PUSH_BADGE_URL`, domyĹ›lnie `icon-192.png`/`notification-icon-192.png`), `logika.js:6-7` (`IKONA_DOMYSLNA`/`BADGE_DOMYSLNE`), `kontekst.js:45-55` (`webpush.notification.icon/badge` + `android.notification.icon='ic_stat_notification'`), `scripts/send-push.js:21-22,178-179`; payload badge+smallIcon testowany w `functions/src/testy.js:149-159`.

---

## 7. Build Capacitor (APK) â€” lokalny build + rÄ™czny workflow

- `package.json` scripts: `prepare:web` (`scripts/prepare-web.js` â†’ kopiuje do `www/` + esbuild bundle `native-entry.js` â†’ `www/js/vendor/capacitor-native.js`), `build:apk` (`prepare:web` && `cap sync android` && `./gradlew assembleDebug`) â€” peĹ‚ny build lokalny.
- `capacitor.config.json`: `appId pl.sklepapp.stacja`, `appName SP-App`, `webDir www`, `androidScheme https`, `server.allowNavigation ["*"]`; `plugins.PushNotifications.smallIcon=ic_stat_notification` (:9-13, commit `ca25c8f3` na `main`).
- Cloud Functions: `firebase.json` (`{ "functions": { "source": "functions", "runtime": "nodejs22" } }` â€” dodano w `ab7c9dbf`); deploy przez Firebase CLI z katalogu `functions/` (source nodejs22).
- Workflows (`.github/workflows/`):
  - `build-app.yml` (dodano w `29b08b38`): rÄ™czny build APK (`workflow_dispatch`, `concurrency` `apk-build-*` anuluje rĂłwnolegĹ‚e buildy przed 429 z Maven), Node 24 + Java 17, `GOOGLE_SERVICES_JSON` lub placeholder, podpis release (`SIGNING_KEYSTORE_BASE64` + `scripts/configure-signing.js`) lub debug fallback, 3 prĂłby gradle, `upload-artifact@v4`; krok `Mala ikona powiadomienia (smallIcon)` (po :65, commit `ca25c8f3`) kopiuje `assets/android-notification/drawable-*/ic_stat_notification.png` do `android/app/src/main/res/drawable-*`.
  - `generate-keystore.yml` (`workflow_dispatch`).
  - **UsuniÄ™te:** `build-apk.yml.w8` (stary plik `.w8` nie byĹ‚ aktywny) oraz `send-push.yml` (usuniÄ™ty w `ab7c9dbf`).
- Skrypty: `scripts/configure-signing.js`, `scripts/prepare-web.js` (:23 kopiuje teĹĽ `notification-icon-192.png`/`notification-icon-512.png` do `www/`), `scripts/send-push.js` (Node, REST+FCM v1, service account omija reguĹ‚y â€” narzÄ™dzie diagnostyczne, bez deployu), `scripts/test-firestore-rules.js` (nowy â€” testy statyczne reguĹ‚ Firestore + emulator @firebase/rules-unit-testing: non-admin delete denied, admin delete allowed, authenticated create/update allowed, unauthenticated denied, niepowiÄ…zane kolekcje).

---

## 8. Jak moduĹ‚y siÄ™ Ĺ‚Ä…czÄ…

- Router (`router.js`) na `hashchange` chowa wszystkie `modul-*` + `menu-tiles`, pokazuje wybrany i woĹ‚a `window.zaladuj*` danego moduĹ‚u. `window.otworzModul(nazwa)` = ustawienie hasha.
- ModuĹ‚y komunikujÄ… siÄ™ przez **globalne `window.*`** (funkcje woĹ‚ane z `onclick` w HTML) oraz wspĂłlny stan `state.js` (`currentUserData` = zalogowany user z `rola`).
- Uprawnienia: `currentUserData.rola === 'admin'` w routerze i moduĹ‚ach (finanse/statystyki/pracownicy tylko admin).
- WspĂłlne helpery: `ucieczkaHtml`/`ucieczkaJs` (bezpieczne wstawianie), `powiadomienie`/`alert` (toasty), `zPonowieniem` (retry), `pobierzBiezacyOkresSystemowy` (okres 1-15 / 16-koniec).
- Aparat: moduĹ‚y woĹ‚ajÄ… `window.otworzAparat(callback)`; w APK `native.js` uĹĽywa natywnej kamery, w web fallback.
- Marketing: `marketing.js` wywoĹ‚uje `sprawdzPowiadomieniaMarketingGlobal` w `auth.js:458` i `router.js:25` (przy starcie) oraz `router.js:67-69` (przy wejĹ›ciu na #marketing).
- Service worker `sw.js` (cache `spapp-shell-v27` na `main`, commit `ca25c8f3`; `notification-icon-192.png` w `SHELL` :8) â€” offline; Firebase/CDN bez cache.
- **Blokada biometryczna po bezczynnoĹ›ci (commit `fa292c79` na `main`):** logika progu w `js/core/czas-blokady.js` (`czyMinelaBezczynnosc`, `prawidlowyProg`); `auth.js` trzyma znacznik aktywnoĹ›ci **tylko w pamiÄ™ci** (`ostatniaAktywnosc`), timer `setTimeout` planuje blokadÄ™, a detekcja bezczynnoĹ›ci startuje na `pointerdown/keydown/touchstart/click` (throttle 1 s), `visibilitychange`, `pageshow`, `resume` oraz `appStateChange`; powrĂłt z okna systemowego (aparat/biometria/push, 60 s) nie blokuje od razu, lecz wznawia timer; `settings.js` zapisuje prĂłg `czasBiometrii` (1/5/15 min) w `preferencje_uzytkownika` i cache `sklep_biometria_czas`; `native.js` udostÄ™pnia `czyDostepnaBiometria`/`oznaczOknoSystemowe`/`skonsumujOknoSystemowe`. Brak PIN fallback â€” po 2. bĹ‚Ä™dach tylko â€žWylogujâ€ť.

---

## 9. Jak odĹ›wieĹĽyÄ‡ mapÄ™ (bez git lokalnie)

```
# pobranie aktualnego archiwum (PowerShell):
Invoke-WebRequest -Uri "https://codeload.github.com/Kysio0780/Stacja-/zip/refs/heads/main" -OutFile stacja.zip
Expand-Archive stacja.zip -DestinationPath . -Force

# katalog workflows (pliki .yml.w8 NIE sÄ… uruchamiane przez GitHub Actions):
Get-ChildItem .github/workflows -File | Select-Object -ExpandProperty Name

# kluczowe symbole moduĹ‚u (przykĹ‚ad):
Select-String -Path js/modules/finanse.js -Pattern '^\s*(async\s+)?function\s+\w+|^\s*window\.\w+\s*='
# numer linii sekcji w index.html:
Select-String -Path index.html -Pattern 'id="modul-|id="menu-tiles"'
```
JeĹ›li wskaĹşnik jest niepewny â€” potwierdĹş `Select-String`/`read` na pliku; nie zgaduj Ĺ›cieĹĽek.

---

## 10. Najmniejsze zestawy plikĂłw do otwarcia (typowe zadania)

- Grafik/edycja komĂłrki: `js/modules/grafik.js` + `css/06-grafik.css` + `js/core/state.js`.
- ObecnoĹ›ci: `js/modules/grafik-obecnosc.js` + `css/00-variables-themes.css` (`--obecnosc-*`).
- SprzedaĹĽ/dzienny: `js/modules/sprzedaz.js` + `index.html` (318â€“390) + `css/05-tables.css`.
- WiadomoĹ›ci/czat: `js/modules/wiadomosci.js` + `css/09-modules-misc.css` (1â€“95).
- Finanse: `js/modules/finanse.js` + `css/09-modules-misc.css` (136+).
- Logowanie/biometria: `js/modules/auth.js` + `js/core/native.js` + `js/core/settings.js`. Biometria UI: `index.html` (#biometria-dd select, line 203-204), `auth.js:265` (bindPrzelacznikaBiometrii), `settings.js:44-54` (odswiezPoleBiometrii, ustawCzasBiometriiUzytkownika), `czas-blokady.js:12-13` (DOZWOLONE_PROGI=[1,3,5]).
- Blokada biometryczna po bezczynnoĹ›ci: `js/core/czas-blokady.js` + `js/modules/auth.js` + `js/core/native.js` + `js/core/settings.js` + `index.html` (#biometria-dd 203-204, #blokada-biometryczna 1701, #biometria-odblokuj 1709).
- TPS: `js/modules/tps.js` (toggleFormularzDodajTps 68, otworzEdycjeTps 104, zapiszNowyTps 110, renderujListeTps 152, usunAktualnyTps 205, usunTps 210) + `index.html` (modal #tpsy-dodaj-form 297-320, #tpsy-filtr-ukryj-przeterminowane 323-326) + `css/08-modals-zoom-gallery.css` (1-33, 110-135) + `css/09-modules-misc.css` (96).
- Marketing: `js/modules/marketing.js` (znacznikDniaMarketingu 29, sprawdzPowiadomieniaMarketingGlobal 39/55, zaladujMarketing 57) + `css/04-menu-tiles.css` (.notification-badge.info 71) + `css/07-components.css` (.marketing-day-mark 31) + `auth.js:458` + `router.js:25/67-69`.
- Push (produkcyjny): `functions/src/index.js` + `functions/src/logika.js` + `functions/src/kontekst.js` + `functions/src/testy.js` + `firebase.json` + `firestore.rules` (`pushTokens` 49, `pushObecnosc` 67, `pushWysylki` 78). Webhook/admin fallback: `scripts/send-push.js` (diagnostyka).
- Tokeni FCM w appie: `js/modules/push.js` + `js/native-entry.js`.
- Build APK: lokalny `npm run build:apk` lub rÄ™czny workflow `.github/workflows/build-app.yml` (`scripts/prepare-web.js` + `capacitor.config.json` + `package.json` + `scripts/configure-signing.js`); dodatkowo `generate-keystore.yml`.
- Motywy/kolory: `css/00-variables-themes.css` + `js/core/settings.js`.

---

## 11. Graf zaleĹĽnoĹ›ci miÄ™dzy moduĹ‚ami (kto kogo woĹ‚a)

Metoda: wyodrÄ™bniono wywoĹ‚ania `window.<fn>(...)` w kaĹĽdym pliku `js/**` i dopasowano je do definicji `window.<fn> =` w innym pliku (archiwum `main` @ `ca25c8f3`). KrawÄ™dzie = realne wywoĹ‚ania miÄ™dzy plikami; wspĂłlne helpery (`opiszBlad`, `zPonowieniem`, `toggleCollapsible`, `otworzZoomZdjecia`, `odswiezRozmiarZdjecJesliAdmin`, `zamknijAparat`) kierujÄ… siÄ™ do warstwy core/wiadomoĹ›ci.

```mermaid
graph LR
  router["core/router"]:::core
  ui["core/ui"]:::core
  zoom["core/zoom"]:::core
  settings["core/settings"]:::core

  grafik["grafik"]:::mod
  gdruk["grafik-druk"]:::mod
  gob["grafik-obecnosc"]:::mod
  sprzedaz["sprzedaz"]:::mod
  raporty["raporty"]:::mod
  sprzat["sprzatanie"]:::mod
  plano["planogramy"]:::mod
  tps["tps"]:::mod
  licz["liczenie"]:::mod
  premia["premia"]:::mod
  prac["pracownicy"]:::mod
  wia["wiadomosci"]:::mod
  misje["misje"]:::mod
  mkt["marketing"]:::mod
  stat["statystyki"]:::mod
  fin["finanse"]:::mod
  aparat["aparat"]:::mod
  push["push"]:::mod
  auth["auth"]:::core

  router --> grafik
  router --> gob
  router --> sprzedaz
  router --> raporty
  router --> sprzat
  router --> plano
  router --> tps
  router --> licz
  router --> premia
  router --> prac
  router --> wia
  router --> misje
  router --> mkt
  router --> fin

  auth --> push
  auth --> gob
  auth --> raporty
  auth --> wia
  auth --> ui

  grafik --> gob
  grafik --> ui
  gdruk --> gob
  gob --> grafik

  aparat --> plano
  aparat --> sprzat
  aparat --> wia
  mkt --> aparat
  mkt --> zoom
  sprzat --> aparat
  sprzat --> zoom
  plano --> sprzat
  plano --> zoom
  wia --> aparat
  wia --> zoom

  stat --> wia
  misje --> ui
  sprzedaz --> ui
  tps --> ui
  settings --> auth

  classDef core fill:#0d3b66,stroke:#0d3b66,color:#fff;
  classDef mod fill:#e9f7f3,stroke:#2a9d8f,color:#13315c;
```

Wnioski:
- **router** jest jedynym dispatcherem â€” woĹ‚a `zaladuj*`/`sprawdz*` kaĹĽdego moduĹ‚u po `hashchange`.
- **auth** (uruchamiany ostatni) spina push, obecnoĹ›ci, raporty i wiadomoĹ›ci przy starcie sesji.
- **aparat** jest wspĂłlny dla planogramĂłw, sprzÄ…tania i wiadomoĹ›ci (callback odbiera plik).
- **grafik â†” grafik-obecnosc** oraz **grafik-druk â†’ grafik-obecnosc** to najsilniej sprzÄ™ĹĽona trĂłjka.
- **zoom/ui** to wspĂłlne helpery uĹĽywane przez wiele moduĹ‚Ăłw (widoczne jako krawÄ™dzie do core).
- **finanse/statystyki/pracownicy/premia/liczenie/tps/misje/marketing** sÄ… w wiÄ™kszoĹ›ci liĹ›Ä‡mi (woĹ‚ane przez router, same woĹ‚ajÄ… tylko core/helpery).