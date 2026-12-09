# 02-modules.md — moduły `js/modules/`

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).
Format: plik — cel | funkcje `window.*` (linia) | kolekcje Firestore | CSS | max 1 pułapka. (finanse.js → `04-finanse.md`)

## grafik.js — Grafik interaktywny (plan, święta, statystyki, urlopy)
- `zaladujGrafikInteraktywny` (175), `renderujGrafikInteraktywny` (433), `obliczWielkanoc` (45), `pobierzPolskieSwieta` (63), `walidujObsadeGrafiku` (343), `otworzModalKomorkiGrafiku` (775), `zapiszGrafikInteraktywny` (868), `przeniesUrlopyNaKolejnyMiesiac` (922).
- Firestore: `grafiki`, `uzytkownicy`. CSS: `06-grafik.css`, `05-tables.css`.
- Pułapka: pierwszy zapis (create) wysyła powiadomienie push, ponowny zapis opublikowany już nie (trigger Functions).
- Ucieczka: identyfikatory w `onclick`/`data-emp` idą przez `ucieczkaHtml(ucieczkaJs(...))` (573, 632, 661, 670, 679, 705), `cellText` przez `ucieczkaHtml` (583).

## grafik-obecnosc.js — Potwierdzanie obecności
- `zaladujPotwierdzeniaGrafiku` (42), `zapiszPotwierdzenieObecnosci` (115), `otworzModalObecnosciGrafiku` (207), `sprawdzObecnoscGrafikuGlobal` (303), `domyslneGodzinyPotwierdzenia` (181).
- Firestore: `potwierdzenia_obecnosci`, `grafiki`. CSS: `06-grafik.css`, `00-variables-themes.css` (`--obecnosc-*`).
- Awaryjny odczyt (58–72): po błędzie `getDocs` całej kolekcji jeden `query` z zakresem `where('data','>=',…)`/`where('data','<=',…)` na miesiąc — bez N+1 `getDoc` per uid × dni; `uidyDoProb` w sygnaturze (42) nieużywany (zgodność wywołań).
- Pułapka: silne sprzężenie z grafik.js (wzajemne wywołania) i grafik-druk.js.

## grafik-druk.js — Wydruk/PDF listy obecności (jsPDF + html2canvas)
- `generujWydrukGrafikuPDF` (105), `generujWydrukGrafikuPDFGodziny` (324), `otworzModalDrukuGrafiku` (87), `zapiszGrafikPdf` (5).
- Zależności: `window.jspdf`, `window.html2canvas` (vendor). CSS: `08-modals-zoom-gallery.css`.
- Pułapka: render PDF wymaga widocznego DOM (html2canvas) — nie wołaj w ukrytym kontenerze.

## sprzedaz.js — Sprzedaż (miesięczna/dzienna)
- `pokazWidokMiesieczny` (30), `otworzDzien` (53), `zaladujDaneRaportuDnia` (114), `zaladujMiesiacTabela` (320; skeleton `#monthly-table-container` przez `szkieletListyBezAvatara` 328), `zapiszPlanMiesieczny` (427), `zapiszSprzedaz` (440).
- Wizyty: `#view-monthly` (index.html:347), `#view-daily` (379). Firestore: `sprzedaz`, `plany_miesieczne`, `grafiki`, `uzytkownicy`. CSS: `05-tables.css`, `07-components.css`.
- Pułapka: router wymaga `window.pokazWidokMiesieczny` — jego brak = komunikat "moduł nie został załadowany".

## raporty.js — Raporty operacyjne (paliwa, liczniki)
- `zaladujRaporty` (462), `otworzModalRaportu` (220), `zapiszRaportPaliw` (292), `zapiszRaportLicznikow` (318), `sprawdzBadgeRaportu` (83), `odswiezRaportPaliwa` (161), `usunDaneRaportow` (419: `writeBatch` partiami po 400, 438–453, licznik `usunieto` bez zmian).
- Firestore: `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`. CSS: `09-modules-misc.css` (130).
- Pułapka: pierwszy zapis dnia wysyła push do admina (stockout: tylko paliwa bez zapasu).

## sprzatanie.js — Kontrola półek
- `zaladujSprzatanie` (32; panel admina `#admin-sprzatanie-kategoria-panel` index.html:1128, toggle :44; tabela z kolumną "Akcja" + kosz tylko dla admina, `event.stopPropagation()` :70), `otworzModalPolki` (77), `zapiszSzczegolyPolki` (106), `usunPotwierdzeniePolki` (141).
- Panel admina (jak w Planogramach): input `#nowa-polka-kontrola` (index.html:1131) + `dodajPolkeDoKontroli` (190) — trim, zakaz `'/'`, bez duplikatów, push + sort `localeCompare`, `setDoc` listy, czyszczenie inputu, reload; `usunPolkeZKontroli` (209) — confirm, filter listy, `usunPolkeZDanychSprzatania` (163), reload; dokument `planogramy/{nazwa}` NIE jest usuwany (półka wróci ze zdjęciami).
- Firestore: `sprzatanie`, `system_ustawienia` (`planogramy_kategorie` — lista wspólna z planogramami, przez globalną `pobierzListePolokDlaPlanogramu`). CSS: `07-components.css`, `08-modals-zoom-gallery.css`.
- Pułapka: usuwanie półki z planogramów woła `usunPolkeZDanychSprzatania` (jeśli istnieje); usuwanie z kontroli nie dotyka dokumentu planogramu.

## planogramy.js — Zdjęcia półek (galeria/aparat, zoom)
- `zaladujPlanogramyMenu` (43), `otworzModalPlanogramu` (125), `zapiszZdjeciaWPlanogramie` (164), `dodajZdjeciaDoPlanogramu` (237), `usunPojedynczeZdjeciePlanogramu` (244); `planogramZmienionyDzis` (22, lokalny dzień: Timestamp `.toDate()` / ISO → `Date`; fallback `dataUmieszczenia`), `sprawdzPowiadomieniaPlanogramyGlobal` (41, wariant funkcji 32), `ustawTytulPlanogramu` (120).
- Badge "!": kafelek `#planogramy-badge` (index.html:256) i tytuł modala, tylko gdy planogram opublikowany/zmieniony dzisiaj (router: `#menu` 28, `#planogram` 81).
- Firestore: `planogramy`. CSS: `08-modals-zoom-gallery.css`. Pułapka: limit dokumentu 1 MiB — budżet kompresji liczony z istniejących zdjęć (`LIMIT_DOKUMENTU_FIRESTORE`, :5).

## tps.js — Terminy przydatności (modal dodawania/edycji)
- `toggleFormularzDodajTps` (69, tryb nowy/edycja), `otworzEdycjeTps` (106), `zapiszNowyTps` (112: `addDoc` lub `setDoc(..., {merge:true})`), `zaladujModulTps` (139; skeleton `#tpsy-lista-container` przez `szkieletListyBezAvatara` 142), `renderujListeTps` (154: wiersz klikalny + Enter/Space, brak edycji inline), `usunAktualnyTps` (205), `usunTps` (210, guard admina), `sprawdzPowiadomieniaTpsGlobal` (33).
- Modal `#tpsy-dodaj-form` (index.html:312–335): `#tps-nowy-nazwa/data/komentarz/przecena`, `#tps-usun-btn` tylko admin; Escape i klik w tło zamykają.
- Firestore: `tpsy`, `uzytkownicy`. CSS: `08-modals-zoom-gallery.css` (1–33, 110–135), `09-modules-misc.css` (96).
- Pułapka: filtr `#tpsy-filtr-ukryj-przeterminowane` (index.html:338–340) — default checked TYLKO gdy brak zapisu w localStorage (nie nadpisuj preferencji).

## liczenie.js — Liczenia (+/−)
- `zaladujLiczenie` (136), `otworzModalLiczenia` (192), `zapiszLiczenie` (264), `usunLiczenie` (312), `pobierzKategorieLiczenia` (46), `otworzHistorieLiczenia` (321).
- Firestore: `liczenie`. CSS: `05-tables.css`, `07-components.css`.

## premia.js — Kalkulator premii
- `zaladujModulPremia` (233), `dodajWarunekPremiaAdmin` (32), `zapiszPuleIPulaWarunkowAdmin` (118), `zapiszDodatkowaPremiaAdmin` (157), `zapiszStanWarunkuPracownika` (135).
- Statusy miesiąca bez N+1: `pobierzStatusyPremiiMiesiaca` (199) — jedno `query` po zakresie `documentId()` (`${miesiac}_` … `${miesiac}_\uf8ff`, 203–207) + mapa po id, fallback `getDoc` po `imieKrotkie` (219–229) przy błędzie zapytania; `pobierzUzytkownikowMap` (8) — wspólny odczyt `uzytkownicy` dla premii.
- Firestore: `premie_pule`, `premie_statusy`, `premie_dodatkowe`, `sprzedaz`, `uzytkownicy`. CSS: `07-components.css`, `05-tables.css`.
- Szczegóły: `04-finanse.md` (premie powiązane z rozliczeniem).

## pracownicy.js — Dane pracowników
- `zaladujlistePracownikow` (108: tabela Pracownik/Umowa-Etat/Badania/Sanepid/BHP, wiersz klikalny + Enter/Space; render w kolejności alfabetycznej — `kluczSortowaniaPracownika` (97) bierze nazwisko z pola `imie` ("Imię Nazwisko"), `porownajPracownikowPoNazwisku` (104) sortuje `localeCompare('pl')`), `otworzEdycjePracownikaPoId` (143), `otworzEdycjePracownika` (163), `zapiszEdycjePracownika` (191: `telefon` 229), `dodajPracownika` (277: `telefon` 313), `sprawdzPowiadomieniaPracownicyGlobal` (43: opcjonalny `snapPracownikow` — `zaladujlistePracownikow` przekazuje już pobraną listę (140), więc badge nie robi drugiego `getDocs`; bez argumentu działa globalnie, np. z `auth.js`).
- Login AO / Numer Vitay / Telefon tylko w szczegółach (modal, index.html:1404–1416; formularz dodawania 1292–1310).
- Firestore: `uzytkownicy` (pole `telefon`, brak migracji). CSS: `02-forms-buttons.css`, `05-tables.css`.
- Pułapka: dodanie pracownika tworzy konto Auth pomocniczą aplikacją (`initializeApp` secondary, rollback przy błędzie).

## wiadomosci.js — Poczta wewnętrzna + czat
- `zaladujWiadomosci` (380), `otworzCzat` (448), `wyslijWiadomosc` (261), `wyslijWiadomoscWWatku` (586), `uruchomNasluchPowiadomienWiadomosci` (135), `otworzPodgladWiadomosci` (629), `wypelnijAdresatowDoCheckboxow` (221).
- Firestore: `wiadomosci`, `uzytkownicy`, `pushWysylki`, `pushObecnosc`. CSS: `09-modules-misc.css` (1, 39).
- Badge: `sprawdzPowiadomieniaWiadomosci` (6) przyjmuje opcjonalnie już pobrane wiadomości — `zaladujWiadomosci` przekazuje je (442), więc nie ma drugiego pełnego `getDocs`; bez argumentu (np. po otwarciu czatu, 525) czyta kolekcję jak dotąd (bez `limit`/`orderBy`).
- Pułapka: badge licznika `#wiadomosci-badge` pokazuje "0"/liczbę — widoczny we wszystkich wariantach menu.

## misje.js — Zadania dla pracowników
- `zaladujMisje` (140: automatyczne `po czasie` dla `doKiedy` < dziś poza ZROBIONE/ZALICZNE/PO CZASIE; zaległe zbierane w `zalegleDoZapisu` i zapisywane jednym `writeBatch` partiami po 500 (200–212) po renderze, błąd tylko `console.warn`), `dodajMisje` (108), `otworzModalUniwersalnaMisja` (217: NOWE → ODEBRANE przy odczycie przez nie-admina, inne statusy nietknięte), `zapiszUniwersalnaMisja` (260), `sprawdzPowiadomieniaMisje` (7: licznik NOWE oraz badge "!" na kafelku w ostatnim dniu terminu, status NOWE/ODEBRANE; opcjonalny `snapMisji` — `zaladujMisje` przekazuje pobraną listę (213), `#misje-badge` index.html:275).
- Firestore: `misje`, `uzytkownicy`. CSS: `07-components.css`. Pułapka: trigger Functions wysyła push tylko dla `status === 'nowe'`.

## marketing.js — Akcje promocyjne
- `znacznikDniaMarketingu` (29, "(i)" w `marketing-day-mark`), `sprawdzPowiadomieniaMarketingGlobal` (39/55), `zaladujMarketing` (57), `otworzModalMarketing` (102), `zapiszMarketing` (163), `usunMarketing` (195), `otworzPodgladMarketing` (206).
- Badge kafelka Marketing "!" (`.notification-badge.warning`, index.html:280) w dniu startu/końca; wołane z `auth.js:465`, `router.js:25/68–70`.
- Firestore: `marketing`. CSS: `08-modals-zoom-gallery.css`, `09-modules-misc.css`, `07-components.css:31`.

## statystyki.js — Statystyki + narzędzie admina „Dane” (callable Functions)
- **Statystyki**: `narysujWykresSprzedazy` (42), `pokazOpcjeStatystyk` (184), `toggleStatsCustomDates` (190), `przeliczIWygenerujStatystyki` (195).
- **Helper callable**: `daneWywolajDane(nazwa, dane)` (664) — odpakowuje `{ data }` z wyników `httpsCallable` (Firebase SDK 10 modular); wywołuje `daneWywolaj` (658).
- **Ekran „Dane” (przebudowany — jedna ścieżka przez `getAdminDataSummary`):**
  - Punkt wejścia: `window.danePobierzDane` (781) → `daneWyladujPodsumowieZdalne` (759) → `daneRenderujListeZdalne` (800).
  - Lista grup: **trzy zwijane grupy** (`daneGrupyOtwarte` + `window.daneZgrupaPrzeklopnij` 637–641) — „Kolekcje z datą” / „Kolekcje bez daty” / „Chronione” z licznikami, filtr `#dane-szukaj` (807).
  - Modal rekordów: `window.daneOtworzKolekcja` (834) → `daneWyladujRekordyModal` (844) (paginacja 20, stała `DANE_REKORDY_STRONA` 832, serwer `listAdminDataRecords` cap 50) → `daneWyladujDalszyStronRekordyModal` (864).
  - Kosz pojedynczego rekordu: `window.daneUsunRekordModal` (913) → `deleteAdminDataRecord` (tylko niechronione).
  - „Usuń wszystko”: `window.daneRozpocznijUsuniecieWszystkichModal` (933) — wpisanie nazwy + confirm + **ostrzeżenie dla `dateSupport`** (946–948) → `startAdminDataDeleteAll` (teraz pozwala na kolekcje z datą, tylko `protected` blokuje).
  - Ostrzeżenia: `daneOpisOstrzezeniaZawartosci` (943–948) dla `uzytkownicy`, `system_ustawienia`, `preferencje_uzytkownika`.
  - Opis kolekcji: `daneOpisKolekcji` (786–791) — skraca do `"a, b, c +N"`.
  - Obsługa błędów: `daneFunkcjaNiezaimplementowana` (644) wykrywa `not-found`/`unimplemented`.
  - Stan: `danePodsumowieZdalne` (756), `daneModalStan` (831), `DANE_REKORDY_STRONA` = 20 (832).
- Firestore: **bez zapisów** — przepływ Dane idzie przez callable `getAdminDataSummary`, `listAdminDataRecords`, `deleteAdminDataRecord`, `startAdminDataDeleteAll`; stare callable analityczne (`startAdminDataAnalysis`/`advanceAdminDataJob`/…) nie są już wywoływane z UI. `getDocs` tylko w statystykach.
- CSS: `09-modules-misc.css` (sekcja „Dane bazy (admin)” od 621, nowe `.dane-grupa*`, `.dane-kol-row`, `.dane-rekord-modal` od 797). HTML: `#modul-dane` (index.html:533–558, bez pól dat, przycisk „Pobierz dane z serwera”), `#modal-dane-kolekcja` (561–571). Testy klienta: `scripts/test-admin-dane-client.js` (12 testów / 38 asercji).
- Pułapka: bezpośrednie klienckie ścieżki masowego kasowania (`usunDaneAplikacji`, `usunDaneSerwera`, `usunDaneKategoriiZakresu`, `uruchomProcedureUsuwaniaDanych`) usunięte — nie przywracaj; kasowanie tylko przez callable i potwierdzenie w modalu. Nazwy kolekcji w `onclick` wymagają `ucieczkaHtml(ucieczkaJs(...))`.

## aparat.js — Wspólny aparat + podglądy wybranych zdjęć (widget `.zdjecie-dodawanie`)
- **Aparat**: `otworzAparat` (36), `zrobZdjecieAparatem` (88), `zatwierdzZdjecieAparatem` (111), `otworzAparatDlaPlanogramu/Wiadomosci/Sprzatania` (181/185/190).
- **Unified photo picker**: `przełączWyborZdjecia` (145), `wybierzZdjecieZGalerii` (165), `zamknijWyborZdjecia` (156) — okrągły przycisk (+) z menu Galeria/Aparat dla kontenerów `.zdjecie-dodawanie`.
- **Podglądy wybranych plików** (od 195): `ZDJEC_URLI` (201, `WeakMap` URL → plik), `odswiezPodgladyZdjec` (224) — miniaturki 64 px (`height: 64px`, `border-radius: 8px`, `object-fit: cover`) lub fallback ikona `#bi-camera` + nazwa pliku; licznik „wybrano N” (`.zdjecie-licznik` 282); przycisk „×” (`.zdjecie-usun` 268) czyści wybór i odwołuje `URL.revokeObjectURL`.
- **Czyszczenie globalne**: `window.czysczZdjecia` (304) — odwołuje wszystkie `URL`, czyści `input[type=file]` (w tym `DataTransfer`), odświeża podglądy.
- **Auto-czyszczenie**: po zamknięciu modala z widgetem (przycisk Zamknij/Anuluj, klik w tło, Escape) woła `window.czysczZdjecia` (338–354).
- Używa `window.NativeApp.takePicture`. CSS: `08-modals-zoom-gallery.css` (aparat), `09-modules-misc.css:924` (`.zdjecie-podglad`, `.zdjecie-usun`; `.zdjecie-licznik` tworzone dynamicznie). Pułapka: powrót z aparatu >60 s bez interakcji wznawia timer blokady, nie blokuje od razu.

## push.js — Rejestracja tokenu FCM
- `zapiszTokenPush` (152), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `usunTokenPush` (175), `pushDostepny` (24).
- Firestore: `pushTokens`. Zależność: `window.NativeBridge.PushNotifications` (native-entry.js). Szczegóły: `05-mniejsze.md`.

## auth.js — Logowanie/biometria (ładowany OSTATNI, uruchamia aplikację)
- `zaloguj` (360), `wyloguj` (395), `odblokujBiometria` (162, limit 2 próby), `ustawBiometrieUzytkownika` (290), `bindPrzelacznikaBiometrii` (265), `onAuthStateChanged` (427: reset stanu przy zmianie uid, profil + preferencje równolegle `Promise.all` (438–444, preferencje dostają `user.uid`), `currentUserData` i UI dopiero po nich (445–448), start powiadomień 461–465).
- Blokada po bezczynności: `resetStanBlokadyBiometrycznej` (26), `sprawdzBiometrieDostepna` (37), `zaplanujTimerBezczynnosci` (67), `ustawBlokadeTresci` (121, `inert`/`aria-hidden`), `pokazBlokadeBiometryczna` (133), `ukryjBlokadeBiometryczna` (154), `rejestrujSluchaczeBezczynnosci` (225), `ustawWstepnaBlokade` (412).
- Biometria UI: `#biometria-dd` (index.html:213–218) — opcje off/1/3/5; blokada nakładka `#blokada-biometryczna`.
- Firestore: `uzytkownicy`, `preferencje_uzytkownika`. Pułapka: bez PIN fallback — po 2 błędach tylko "Wyloguj".

## notatki.js — Notatki administratora (CRUD, przypomnienia dni przed terminem, zdjęcia w Storage)
- `sprawdzPowiadomieniaNotatkiGlobal` (340), `otworzZdjecieNotatki` (344), `aktualizujPodsumowaniePrzypomnienNotatki` (464), `otworzModalNotatki` (466), `zamknijModalNotatki` (492), `obsluzZdjecieNotatki` (525), `otworzAparatDlaNotatki` (530), `usunZdjecieNotatki` (539), `zapiszNotatke` (569), `przelaczStatusNotatki` (639), `usunNotatke` (662), `zaladujNotatki` (682), `uruchomPrzypomnieniaNotatek` (691), `zatrzymajPrzypomnieniaNotatek` (729).
- Model przypomnień: **liczby dni przed terminem** `[5,3,2,1,0]` (0 = dzień terminu), godziny wysyłki **stałe 9:00 i 13:00** (Europe/Warsaw) w dniach pasujących do opcji; notatka bez terminu = brak przypomnień; znaczniki wysyłki `RRRR-MM-DD|godzina|opcjaN`; zmiana terminu zeruje znaczniki; stare formaty (obiekt względny, tablica godzin) normalizowane do `[]`.
- Formularz: `<details>/<summary>` accordion (`#notatka-przyp-akordeon`, linia 1722 w index.html) z checkboxami `#notatka-przyp-d5/d3/d2/d1/d0`; podsumowanie w `#notatka-przyp-podsumowanie`; opcje wyłączone (`disabled`) bez terminu (CSS `:has(input:disabled)`).
- Lista: chipy opcji (`.notatka-chip`) na karcie, badge statusu, termin, zdjęcie (klik → zoom).
- Modal `#modal-notatki` (index.html:1704–1769): treść `#notatka-tytul` (1711), termin `#notatka-termin` (1714, `oninput` + `onchange` → `aktualizujPodsumowaniePrzypomnienNotatki`), checkbox `#notatka-status` (1716), panel przypomnień `fieldset.notatka-przypomnienia-panel` (1720, `onclick` odświeża podsumowanie), `<details>/<summary>` accordion `#notatka-przyp-akordeon` (1722) z `#notatka-przyp-d5/d3/d2/d1/d0` (1724–1743) i podsumowaniem `#notatka-przyp-podsumowanie` (1723), zdjęcie (1749–1761; picker `aparat.js`), przyciski Usuń/Zapisz/Anuluj (1763–1767).
- CSS: `09-modules-misc.css` (`.notatki-lista-kart` 249, `.notatka-karta` 253, `.notatka-chip` 296, `.notatka-przypomnienia-panel` 361, accordion 386), `08-modals-zoom-gallery.css` (modal).
- Pułapka: zdjęcia idą do **Firebase Storage** (`notatki/{notatkaId}/...`), nie do dokumentu Firestore (limit 1 MiB); `storage-stats.js` ma `notatki` w `KOLEKCJE_ZE_ZDJECIAMI` ale pomija Storage URL — dolicza długość linku jako bajty. Przypomnienia lokalne (`setTimeout` do najbliższej granicy 9:00/13:00) działają przy otwartej apce; FCM cykliczne (`onSchedule 0 9,13 * * *` w `functions/src/notatki.js`) pokrywa zamkniętą apkę.

## Zależności (kto kogo woła, skrót)
- router = jedyny dispatcher (woła `zaladuj*`/`sprawdz*` po `hashchange`); auth spina push/obecności/raporty/wiadomości przy starcie.
- aparat wspólny dla planogramów/sprzątania/wiadomości; grafik ⇄ grafik-obecnosc ⇄ grafik-druk to najsilniej sprężona trójka; finanse/statystyki/pracownicy/premia/liczenie/tps/misje/marketing = liście (wołane przez router).