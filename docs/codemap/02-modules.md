# 02-modules.md — moduły `js/modules/`

Data: 2026-12-11 (Europe/Warsaw). HEAD `main`: `4e1b089` (SHA kodu: fix(planogram): X zamyka modal zamiast uruchamiać aparat — js/core/ui.js mapa zamykania + filtr WyborZdjecia/otworzAparat, index.html ui.js?v=20261211d, test-planogram-runtime.js).
Format: plik — cel | funkcje `window.*` (linia) | kolekcje Firestore | CSS | max 1 pułapka. (finanse.js → `04-finanse.md`)

---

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
- Wizyty: `#view-monthly` (index.html:355), `#view-daily` (387). Firestore: `sprzedaz`, `plany_miesieczne`, `grafiki`, `uzytkownicy`. CSS: `05-tables.css`, `07-components.css`.
- Pułapka: router wymaga `window.pokazWidokMiesieczny` — jego brak = komunikat "moduł nie został załadowany".

## raporty.js — Raporty operacyjne (paliwa, liczniki)
- `zaladujRaporty` (462), `otworzModalRaportu` (220), `zapiszRaportPaliw` (292), `zapiszRaportLicznikow` (318), `sprawdzBadgeRaportu` (83), `odswiezRaportPaliwa` (161), `usunDaneRaportow` (419: `writeBatch` partiami po 400, 438–453, licznik `usunieto` bez zmian).
- Firestore: `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`. CSS: `09-modules-misc.css` (130).
- Pułapka: pierwszy zapis dnia wysyła push do admina (stockout: tylko paliwa bez zapasu).

## sprzatanie.js — Kontrola półek
- `zaladujSprzatanie` (32; panel admina `#admin-sprzatanie-kategoria-panel` index.html:1201, toggle :44; tabela z kolumną "Akcja" + kosz tylko dla admina, `event.stopPropagation()` :70), `otworzModalPolki` (77), `zapiszSzczegolyPolki` (106), `usunPotwierdzeniePolki` (141).
- Panel admina (jak w Planogramach): input `#nowa-polka-kontrola` (index.html:1204) + `dodajPolkeDoKontroli` (190) — trim, zakaz `'/'`, bez duplikatów, push + sort `localeCompare`, `setDoc` listy, czyszczenie inputu, reload; `usunPolkeZKontroli` (209) — confirm, filter listy, `usunPolkeZDanychSprzatania` (163), reload; dokument `planogramy/{nazwa}` NIE jest usuwany (półka wróci ze zdjęciami).
- Firestore: `sprzatanie`, `system_ustawienia` (`planogramy_kategorie` — lista wspólna z planogramami, przez globalną `pobierzListePolokDlaPlanogramu`). CSS: `07-components.css`, `08-modals-zoom-gallery.css`.
- Pułapka: usuwanie półki z planogramów woła `usunPolkeZDanychSprzatania` (jeśli istnieje); usuwanie z kontroli nie dotyka dokumentu planogramu.

## planogramy.js — Zdjęcia półek (galeria/aparat, zoom)
- `zaladujPlanogramyMenu` (43), `otworzModalPlanogramu` (125), `zapiszZdjeciaWPlanogramie` (164), `dodajZdjeciaDoPlanogramu` (237), `usunPojedynczeZdjeciePlanogramu` (244); `planogramZmienionyDzis` (22, lokalny dzień: Timestamp `.toDate()` / ISO → `Date`; fallback `dataUmieszczenia`), `sprawdzPowiadomieniaPlanogramyGlobal` (41, wariant funkcji 32), `ustawTytulPlanogramu` (120).
- Badge "!": kafelek `#planogramy-badge` (index.html:259), tytuł modala oraz wiersze listy (js/modules/planogramy.js, `badgeTylkoDzisiaj`), tylko gdy planogram opublikowany/zmieniony dzisiaj (router: `#menu` 31, `#planogram` 81).
- Firestore: `planogramy`. CSS: `08-modals-zoom-gallery.css`. Pułapka: limit dokumentu 1 MiB — budżet kompresji liczony z istniejących zdjęć (`LIMIT_DOKUMENTU_FIRESTORE`, :5).
- Modal `#modal-planogram-szczegoly` (index.html): treść `#modal-planogram-tresc`, panel admina `#admin-planogram-edycja` i przycisk Zamknij są w zwijanym kontenerze `#planogram-szczegoly-zawartosc` (pasek zwijania na górze modala, wzór `.collapsible-header` / `window.toggleCollapsible`). **Naprawa 4e1b089:** `ui.js` wstrzykuje `.modal-close` do każdego modala; dla planogramu mapa `ZAMYKANIE_OKIEN['modal-planogram-szczegoly'] = 'zamknijModalPlanogramu'` + filtr pomijający przycisk Aparat (`WyborZdjecia|otworzAparat`), by X w rogu zamykał modal, a nie otwierał aparat.

## tps.js — Terminy przydatności (modal dodawania/edycji)
- `toggleFormularzDodajTps` (69, tryb nowy/edycja), `otworzEdycjeTps` (106), `zapiszNowyTps` (112: `addDoc` lub `setDoc(..., {merge:true})`), `zaladujModulTps` (139; skeleton `#tpsy-lista-container` przez `szkieletListyBezAvatara` 142), `renderujListeTps` (154: wiersz klikalny + Enter/Space, brak edycji inline), `usunAktualnyTps` (205), `usunTps` (210, guard admina), `sprawdzPowiadomieniaTpsGlobal` (33).
- Modal `#tpsy-dodaj-form` (index.html:320–343): `#tps-nowy-nazwa` (324)/`data` (327)/`komentarz` (330)/`przecena` (333), `#tps-usun-btn` tylko admin (338); Escape i klik w tło zamykają.
- Firestore: `tpsy`, `uzytkownicy`. CSS: `08-modals-zoom-gallery.css` (1–33, 110–135), `09-modules-misc.css` (96).
- Pułapka: filtr `#tpsy-filtr-ukryj-przeterminowane` (index.html:346–348) — default checked TYLKO gdy brak zapisu w localStorage (nie nadpisuj preferencji).

## liczenie.js — Liczenia (+/−) + Zdjęcia (Storage)
- **Stałe i stan zdjęć (47–51):** `LICZENIE_MAX_ZDJECIA` (47 = 2), `liczenieZdjecieUsuniete` (48), `liczenieZdjecieNowe` (49), `liczenieZdjecieSlota` (50) — stabilne indeksy slotów (nie przestawiają się po usunięciu).
- **Normalizacja i walidacja (52–63):** `normalizujZdjecia` (52) — filtruje do `{url, sciezka}` i tnie do max 2; `bezpiecznyZdjecieLiczenia` (58) — dopuszcza data: URL i `firebasestorage.googleapis.com` / `storage.googleapis.com`.
- **Storage operacje (65–86):** `wgrajZdjecieLiczenia` (65) — ścieżka `liczenie/{wpisId}/zdjecie_{pozycja}_{Date.now()}.jpg`; `usunPlikZdjeciaLiczenia` (77) — regex walidacji `^liczenie/{wpisId}/`.
- **Wyświetlanie w modalu (90–133):** `aktualneZdjecia` (90) — filtruje usunięte sloty; `renderujZdjecieIstniejace` (94) — używa oryginalnego indeksu slotu (`dataset.slot`); `window.usunZdjecieLiczeniaSlot` (130) — dodaje indeks do `liczenieZdjecieUsuniete` i rerenderuje.
- **Dodawanie zdjęć (135–171):** `przetworzZdjecieLiczenie` (135) — kompresja przez `kompresujObraz` (utils.js:49) → `liczenieZdjecieNowe`; `window.obsluzZdjecieLiczenie` (160); `window.otworzAparatDlaLiczenie` (165) → `aparat.js`.
- **Zapis (400–475) — wzorzec probe doc → upload → finalny setDoc → sprzątanie:**
  - `window.zapiszLiczenie` (400): `daneBezZdjec` (424–434) → **nowy wpis**: `setDoc(docRef, daneBezZdjec)` probe (441) → pętla `wgrajZdjecieLiczenia` (442–448) → finalny `setDoc(docRef, { ...daneBezZdjec, zdjecia })` (451) → po sukcesie usuwa stare pliki edytowanego wpisu (465–471).
  - **Sprzątanie w catch (452–462):** przy błędzie probe/finalny — `deleteDoc(docRef)` (nowy wpis) + `usunPlikZdjeciaLiczenia` dla każdego `wgraneSciezki`.
- **Usuwanie (484–497):** `window.usunLiczenie` (484) — `deleteDoc` + pętla `usunPlikZdjeciaLiczenia` po `rekord.zdjecia`.
- **Inne:** `zaladujLiczenie` (263), `otworzModalLiczenia` (319), `pobierzKategorieLiczenia` (173), `otworzHistorieLiczenia` (499), `zapiszKategorieLiczenia` (187), `usunKategorieLiczenia` (310).
- Firestore: `liczenie`. Storage: `liczenie/{wpisId}/...`. CSS: `05-tables.css`, `07-components.css`, `08-modals-zoom-gallery.css`.
- Pułapka: **Reguły Storage wymagają istniejącego dokumentu `liczenie/{wpisId}` przed uploadem** — dlatego probe doc bez zdjęć, potem upload, potem finalny zapis. Bez probe `uploadBytes` rzuca `firestore.exists` (test: `test-liczenie-zdjecia-runtime.js` symuluje to).

## premia.js — Kalkulator premii
- `zaladujModulPremia` (233), `dodajWarunekPremiaAdmin` (32), `zapiszPuleIPulaWarunkowAdmin` (118), `zapiszDodatkowaPremiaAdmin` (157), `zapiszStanWarunkuPracownika` (135).
- Statusy miesiąca bez N+1: `pobierzStatusyPremiiMiesiaca` (199) — jedno `query` po zakresie `documentId()` (`${miesiac}_` … `${miesiac}_\uf8ff`, 203–207) + mapa po id, fallback `getDoc` po `imieKrotkie` (219–229) przy błędzie zapytania; `pobierzUzytkownikowMap` (8) — wspólny odczyt `uzytkownicy` dla premii.
- Firestore: `premie_pule`, `premie_statusy`, `premie_dodatkowe`, `sprzedaz`, `uzytkownicy`. CSS: `07-components.css`, `05-tables.css`.
- Szczegóły: `04-finanse.md` (premie powiązane z rozliczeniem).

## pracownicy.js — Dane pracowników
- `zaladujlistePracownikow` (108: tabela Pracownik/Umowa-Etat/Badania/Sanepid/BHP, wiersz klikalny + Enter/Space; render w kolejności alfabetycznej — `kluczSortowaniaPracownika` (97) bierze nazwisko z pola `imie` ("Imię Nazwisko"), `porownajPracownikowPoNazwisku` (104) sortuje `localeCompare('pl')`), `otworzEdycjePracownikaPoId` (143), `otworzEdycjePracownika` (163), `zapiszEdycjePracownika` (191: `telefon` 229), `dodajPracownika` (277: `telefon` 313), `sprawdzPowiadomieniaPracownicyGlobal` (43: opcjonalny `snapPracownikow` — `zaladujlistePracownikow` przekazuje już pobraną listę (140), więc badge nie robi drugiego `getDocs`; bez argumentu działa globalnie, np. z `auth.js`).
- Login AO / Numer Vitay / Telefon: pola `new-p-login-orly` (index.html:1407), `new-p-vitay` (1411), `new-p-telefon` (1415).
- Firestore: `uzytkownicy` (pole `telefon`, brak migracji). CSS: `02-forms-buttons.css`, `05-tables.css`.
- Pułapka: dodanie pracownika tworzy konto Auth pomocniczą aplikacją (`initializeApp` secondary, rollback przy błędzie).

## wiadomosci.js — Poczta wewnętrzna + czat (715 linii)
- `zaladujWiadomosci` (384), `otworzCzat` (453), `wyslijWiadomosc` (266; temat opcjonalny — wiadomość bez tematu możliwa), `wyslijWiadomoscWWatku` (591), `uruchomNasluchPowiadomienWiadomosci` (140), `zatrzymajNasluchPowiadomienWiadomosci` (199), `przelaczTabWiadomosci` (217), `wypelnijAdresatowDoCheckboxow` (226), `otworzPodgladWiadomosci` (634).
- **Deep link (Etap 1)**: lokalne powiadomienia niosą cel — `pokazLokalnePowiadomienie(tytul, tresc, tag, target)` (80) pakuje `opcje.data = { target }` (92); target wątku liczony przy grupowaniu (130–133): `'#wiadomosci/w/' + encodeURIComponent(kluczWatku)`, dla ogólnej liczby `null`. Klik w powiadomienie obsługuje wspólnie `sw.js` (notificationclick 34) i `deep-link.js` (message 167) — brak własnego handlera nawigacji w tym pliku.
- Firestore: `wiadomosci`, `uzytkownicy`, `pushWysylki`, `pushObecnosc`. CSS: `09-modules-misc.css` (1, 39).
- Badge: `sprawdzPowiadomieniaWiadomosci` (6) przyjmuje opcjonalnie już pobrane wiadomości — `zaladujWiadomosci` przekazuje je (447), więc nie ma drugiego pełnego `getDocs`; bez argumentu (np. po otwarciu czatu, 530) czyta kolekcję jak dotąd (bez `limit`/`orderBy`).
- Pułapka: badge licznika `#wiadomosci-badge` pokazuje "0"/liczbę — widoczny we wszystkich wariantach menu.

## misje.js — Zadania dla pracowników
- **Statusy legacy**: `STATUSY_MISJI_LEGACY` (obiekt z kluczami `'zaliczone'`, `'do wyjaśnienia'`) + `STATUSY_MISJI_LEGACY_WIDOCZNE = 'status'` — stare dokumenty z tymi statusami wyświetlane jako neutralny „status”, bez zmiany w bazie.
- `zaladujMisje` (140: automatyczne `po czasu` dla `doKiedy` < dziś poza ZROBIONE/PO CZASIE; legacy statusy pomijane przy auto-zmianie; zaległe zbierane w `zalegleDoZapisu` i zapisywane `writeBatch` partiami po 500, błąd tylko `console.warn`), `dodajMisje` (108), `otworzModalUniwersalnaMisja` (217: NOWE → ODEBRANE przy odczycie przez nie-admina; legacy statusy → neutralna opcja „starszy status – wybierz nowy” z pustym `value`), `zapiszUniwersalnaMisja` (260), `sprawdzPowiadomieniaMisje` (7: licznik NOWE oraz badge "!" na kafelku w ostatnim dniu terminu, status NOWE/ODEBRANE; opcjonalny `snapMisji` — `zaladujMisje` przekazuje pobraną listę, `#misje-badge` index.html:278).
- `statusOpcjeHtml` (funkcja) — generuje `<option>` dla selecta statusu: dla admina pełna lista + neutralna opcja dla legacy; dla pracownika tylko „zrobione” + neutralna opcja dla legacy.
- Firestore: `misje`, `uzytkownicy`. CSS: `07-components.css`. Pułapka: trigger Functions wysyła push tylko dla `status === 'nowe'`; stare statusy nie są w UI, ale istnieją w bazie — mapa legacy chroni przed błędami.

## marketing.js — Akcje promocyjne
- `znacznikDniaMarketingu` (29, "(i)" w `marketing-day-mark`), `sprawdzPowiadomieniaMarketingGlobal` (39/55), `zaladujMarketing` (57), `otworzModalMarketing` (102), `zapiszMarketing` (163), `usunMarketing` (195), `otworzPodgladMarketing` (206).
- Badge kafelka Marketing "!" (`#marketing-badge`, index.html:283) w dniu startu/końca; wołane z `auth.js:479`, router: `#menu` 28 / `#marketing` 72–74.
- Firestore: `marketing`. CSS: `08-modals-zoom-gallery.css`, `09-modules-misc.css`, `07-components.css:31`.

## statystyki.js — Statystyki + narzędzie admina „Dane” (callable Functions)
- **Statystyki**: `narysujWykresSprzedazy` (42), `pokazOpcjeStatystyk` (184), `toggleStatsCustomDates` (190), `przeliczIWygenerujStatystyki` (195).
- **Statusy misji (sekcja Misje w statystykach)**: `legacyStatusy = { 'zaliczone': true, 'do wyjaśnienia': true }` — stare statusy grupowane jako „status” w licznikach (`statusDoStatystyk = legacyStatusy[status] ? 'status' : status`), bez osobnych liczników i bez zmiany w bazie.
- **Helper callable**: `daneWywolajDane(nazwa, dane)` (667) — odpakowuje `{ data }` z wyników `httpsCallable` (Firebase SDK 10 modular); wywołuje `daneWywolaj` (661).
- **Ekran „Dane” (od 629; reszta pliku):**
  - Tabela grup: `daneRenderujTabele` (746) — **grupy „Kolekcje z datą” / „Kolekcje bez daty” / „Kolekcje chronione”** (`daneGrupyOtwarte` (638) + `window.daneZgrupaPrzeklopnij` = `window.danePrzelaczGrupa` (639)), zwijanie grup i zadań; przyciski nagłówka grupy w `daneRenderujListeZdalne` (936) to `<button>` z `aria-expanded`/`aria-controls` (989) + obsługa Enter/Space (a11y).
  - **Panel rekordów**: `window.daneOtworzKolekcja` (1156) — rozwijanie kolekcji (ma gałąź dla kolekcji chronionej bez `listAdminDataRecords`), `daneWyladujRekordyModal` (1189) ładuje rekordy (stronicowanie `DANE_REKORDY_STRONA` = 20), `daneWyladujDalszyStronRekordyModal` (1231) ładuje więcej.
  - **Kosz pojedynczego rekordu**: `window.daneUsunRekordModal` (1306) → `deleteAdminDataRecord` (tylko niechronione kolekcje).
  - **„Usuń wszystko”**: `window.daneRozpocznijUsuniecieWszystkichModal` (1345) → `startAdminDataDeleteAll` (kolekcje bez daty, wymaga `typedName`, odrzuca chronione i z datą).
  - **Obsługa błędów**: `daneFunkcjaNiezaimplementowana` (647) wykrywa `not-found`/`unimplemented` z callable.
  - Stan widoku: `daneGrupyOtwarte` (638, `Set`), alias `window.daneZgrupaPrzeklopnij`/`danePrzelaczGrupa` (639).
  - **Modal kolekcji**: `daneOtworzKolekcja` (1156), `daneWyladujRekordyModal` (1189), `daneWyladujDalszyStronRekordyModal` (1231), `daneUsunRekordModal` (1306), `daneRozpocznijUsuniecieWszystkichModal` (1345).
  - **UID użytkowników (nowa sekcja)**: `danePrzelaczUzytkownicy` (887) — toggle panelu UID (`aria-expanded` na `#dane-uzytkownicy-naglowek` 567 w index.html), `daneWyladujUzytkownikow` (824) pobiera listę przez `listAdminDataRecords` z `system_ustawienia`, `daneRenderujUzytkownikow` (865) renderuje tabelę z `kluczSortowaniaPracownika` (928) i `daneKopiujUid` (901).
  - **Modal potwierdzenia (zastępuje `window.confirm`/`prompt`)**: `window.daneOtworzModalPotwierdzenie` (1435) — tryby `rekord` | `wszystkie` | `wszystkie-final`, walidacja wpisanej nazwy w trybie `wszystkie`; `window.daneZamknijModalPotwierdzenie` (1479) — czyszczenie stanu przy Anuluj/tło/Escape; `window.danePotwierdzModal` (1489) — rozstrzyganie promise.
  - **Alias zamykania modala kolekcji**: `window.daneZamknijModalKoleja` = `window.daneZamknijModalKolecja` (1405) — ten sam co `daneZamknijModalKolecja`, używany w HTML przyciskiem zamknięcia (`index.html:591`).
  - **Szacunki rozmiaru**: `daneSzacunkiRozmiaru` (1027, Map), `daneObliczSzacunekRozmiaru` (1035), `daneFormatujRozmiar` (1063), `window.danePoliczRozmiaryWszystkich` (1075) — przycisk „Policz rozmiary” (index.html:549, `onclick="window.danePoliczRozmiaryWszystkich()"`) woła `listAdminDataRecords` z `pageSize: 5` per kolekcja (jedno wywołanie na kolekcję), liczy średnią z 5 rekordów; po zakończeniu zmienia etykietę na „Przelicz rozmiary” (statystyki.js:1139); pomija chronione i puste; minimum 1 kB.
  - **Nowe funkcje (od bb452e8)**: `daneWyladujPodsumowieZdalne`, `danePobierzDane`, `daneMetaKolekcjiZdalna`, `isKolekcjaChroniona`, `danePrzelaczGrupa` (alias dla `danePrzelaczGrupa`).
- Firestore: **bez zapisów** — przepływ Dane idzie przez callable `startAdminDataAnalysis` / `advanceAdminDataJob` / `listAdminDataJobs` / `startAdminDataDelete` / `listAdminDataRecords` / `deleteAdminDataRecord` / `startAdminDataDeleteAll`; `getDocs` tylko w statystykach.
- CSS: `09-modules-misc.css` (sekcja „Dane bazy (admin)" od 621). HTML: `#modul-dane` (index.html:533–608), nowa sekcja UID (`#dane-uzytkownicy-panel` 567, `#dane-uzytkownicy-lista` 574), nowy modal `modal-dane-potwierdzenie` (597–608), cache-bust `statystyki.js?v=20261211b` (index.html:1908). Testy klienta: `scripts/test-admin-dane-client.js` (VM + mocki callable, **29 testów / 128 asercji**; atrapa `httpsCallable` zwraca `{ data: payload }`).
- Pułapka: bezpośrednie klienckie ścieżki masowego kasowania (`usunDaneAplikacji`, `usunDaneSerwera`, `usunDaneKategoriiZakresu`, `uruchomProcedureUsuwaniaDanych`) zostały usunięte — nie przywracaj ich; każde kasowanie musi iść przez callable i podgląd. Nazwy kolekcji wstawiane do `onchange`/`onclick` wymagają `ucieczkaHtml(ucieczkaJs(...))`, bo pochodzą też z kolekcji odkrytych w Firestore. `www/js/modules/statystyki.js` jest odśledzony w gicie (plik zostaje na dysku, jest w `.gitignore`) — mapa nie traktuje go jako śledzonego źródła.

## aparat.js — Wspólny aparat
- `otworzAparat` (36), `zrobZdjecieAparatem` (88), `zatwierdzZdjecieAparatem` (111), `otworzAparatDlaPlanogramu/Wiadomosci/Sprzatania` (137/141/146).
- Nowe helpers (dla Notatki, Marketing, Wiadomości, Planogramy, Sprzątanie): `przełączWyborZdjęcia` (145), `wybierzZdjęcieZGalerii` (165), `zamknijWyborZdjecia` (156) — unified photo picker.
- Używa `window.NativeApp.takePicture`. CSS: `08-modals-zoom-gallery.css`. Pułapka: powrót z aparatu >60 s bez interakcji wznawia timer blokady, nie blokuje od razu.

## push.js — Rejestracja tokenu FCM
- `zapiszTokenPush` (152), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `usunTokenPush` (175), `pushDostepny` (24).
- Firestore: `pushTokens`. Zależność: `window.NativeBridge.PushNotifications` (native-entry.js). Szczegóły: `05-mniejsze.md`.

## auth.js — Logowanie/biometria (ładowany OSTATNI, uruchamia aplikację)
- `zaloguj` (372), `wyloguj` (407), `odblokujBiometria` (162, limit 2 próby), `ustawBiometrieUzytkownika` (302), `bindPrzelacznikaBiometrii` (277), `onAuthStateChanged` (439: reset stanu przy zmianie uid, profil + preferencje równolegle `Promise.all`, `currentUserData` i UI dopiero po nich, start badge'ów i powiadomień 473–479: `sprawdzBadgeRaportu` 473, `sprawdzPowiadomieniaMarketingGlobal` 479).
- Blokada po bezczynności: `resetStanBlokadyBiometrycznej` (26), `sprawdzBiometrieDostepna` (37), `zaplanujTimerBezczynnosci` (67), `ustawBlokadeTresci` (121, `inert`/`aria-hidden`), `pokazBlokadeBiometryczna` (133), `ukryjBlokadeBiometryczna` (154), `rejestrujSluchaczeBezczynnosci` (225), `ustawWstepnaBlokade` (424).
- Biometria UI: `#biometria-dd` (index.html:215–220) — opcje off/1/3/5; blokada nakładka `#blokada-biometryczna`.
- Firestore: `uzytkownicy`, `preferencje_uzytkownika`. Pułapka: bez PIN fallback — po 2 błędach tylko "Wyloguj".

## notatki.js — Notatki administratora (CRUD, przypomnienia dni przed terminem, zdjęcia w Storage; 764 linie)
- `sprawdzPowiadomieniaNotatkiGlobal` (341), `otworzZdjecieNotatki` (345), `aktualizujPodsumowaniePrzypomnienNotatki` (448; eksport `window` 465), `otworzModalNotatki` (467), `zamknijModalNotatki` (506), `obsluzZdjecieNotatki` (539), `otworzAparatDlaNotatki` (544), `usunZdjecieNotatki` (553), `zapiszNotatke` (583), `przelaczStatusNotatki` (653), `usunNotatke` (676), `zaladujNotatki` (696), `uruchomPrzypomnieniaNotatek` (705), `zatrzymajPrzypomnieniaNotatek` (743).
- Model przypomnień: **liczby dni przed terminem** `[5,3,2,1,0]` (0 = dzień terminu), godziny wysyłki **stałe 9:00 i 13:00** (Europe/Warsaw) w dniach pasujących do opcji; notatka bez terminu = brak przypomnień; znaczniki wysyłki `RRRR-MM-DD|godzina|opcjaN`; zmiana terminu zeruje znaczniki; stare formaty (obiekt względny, tablica godzin) normalizowane do `[]`.
- **Deep link (Etap 1)**: przypomnienie lokalne niesie `data: { target: '#notatki/n/' + notatka.id }` (216, w `pokazPowiadomienieNotatki` 203); klik otwiera modal notatki przez `deep-link.js` (celem `#notatki/n/` wymaga roli `admin`). Bramką widoku/modala/badge'a jest flaga `notatkiCacheGotowy` (26; ustawiana 721/728/736, zerowana 750, sprawdzana 248/313/364/470).
- Formularz: `<details>/<summary>` accordion (`#notatka-przyp-akordeon`, linia 1813 w index.html) z checkboxami `#notatka-przyp-d5/d3/d2/d1/d0`; podsumowanie w `#notatka-przyp-podsumowanie`; opcje wyłączone (`disabled`) bez terminu (CSS `:has(input:disabled)`).
- Lista: chipy opcji (`.notatka-chip`) na karcie, badge statusu, termin, zdjęcie (klik → zoom).
- Modal `#modal-notatki` (index.html:1795–1860): treść `#notatka-tytul` (1802), termin `#notatka-termin` (1805, `oninput` + `onchange` → `aktualizujPodsumowaniePrzypomnienNotatki`), checkbox `#notatka-status` (1807), panel przypomnień `fieldset.notatka-przypomnienia-panel` (1811, `onclick` odświeża podsumowanie), `<details>/<summary>` accordion `#notatka-przyp-akordeon` (1813) z `#notatka-przyp-d5/d3/d2/d1/d0` (1815–1835) i podsumowaniem `#notatka-przyp-podsumowanie` (1814), zdjęcie (1839–1852; input 1847, podgląd 1849–1851; picker `aparat.js`), przyciski Usuń/Zapisz/Anuluj (1854–1858).
- CSS: `09-modules-misc.css` (`.notatki-lista-kart` 249, `.notatka-karta` 253, `.notatka-chip` 296, `.notatka-przypomnienia-panel` 361, accordion 386), `08-modals-zoom-gallery.css` (modal).
- Pułapka: zdjęcia idą do **Firebase Storage** (`notatki/{notatkaId}/...`), nie do dokumentu Firestore (limit 1 MiB); `storage-stats.js` ma `notatki` w `KOLEKCJE_ZE_ZDJECIAMI` ale pomija Storage URL — dolicza długość linku jako bajty. Przypomnienia lokalne (`setTimeout` do najbliższej granicy 9:00/13:00) działają przy otwartej apce; FCM cykliczne (`onSchedule 0 9,13 * * *` w `functions/src/notatki.js`) pokrywa zamkniętą apkę.

---

## Zależności (kto kogo woła, skrót)
- router = jedyny dispatcher (woła `zaladuj*`/`sprawdz*` po `hashchange`); auth spina push/obecności/raporty/wiadomości przy starcie.
- deep-link.js (Etap 1) otwiera cele z powiadomień przez funkcje modułów: `otworzCzat`, `otworzModalNotatki`, `otworzModalPlanogramu`, `otworzEdycjeTps`, `otworzPodgladMarketing`, `otworzModalRaportu`, `otworzDzien`, `otworzModalLiczenia`, `otworzSzczegolyWarunkuAdmin` (rejestr `WYWOLOWANIE_Z_FUNKCJA`, deep-link.js:31).
- aparat wspólny dla planogramów/sprzątania/wiadomości; grafik ⇄ grafik-obecnosc ⇄ grafik-druk to najsilniej sprężona trójka; finanse/statystyki/pracownicy/premia/liczenie/tps/misje/marketing = liście (wołane przez router).