# 02-modules.md — moduły `js/modules/`

Data: 2026-12-02 00:15 (Europe/Warsaw). HEAD `main`: `a58db0b948c3ea9503000caf6a04faed11e3f5f2`.
Format: plik — cel | funkcje `window.*` (linia) | kolekcje Firestore | CSS | max 1 pułapka. (finanse.js → `04-finanse.md`)

## grafik.js — Grafik interaktywny (plan, święta, statystyki, urlopy)
- `zaladujGrafikInteraktywny` (175), `renderujGrafikInteraktywny` (433), `obliczWielkanoc` (45), `pobierzPolskieSwieta` (63), `walidujObsadeGrafiku` (343), `otworzModalKomorkiGrafiku` (775), `zapiszGrafikInteraktywny` (868), `przeniesUrlopyNaKolejnyMiesiac` (922).
- Firestore: `grafiki`, `uzytkownicy`. CSS: `06-grafik.css`, `05-tables.css`.
- Pułapka: pierwszy zapis (create) wysyła powiadomienie push, ponowny zapis opublikowany już nie (trig­ger Functions).

## grafik-obecnosc.js — Potwierdzanie obecności
- `zaladujPotwierdzeniaGrafiku` (42), `zapiszPotwierdzenieObecnosci` (118), `otworzModalObecnosciGrafiku` (210), `sprawdzObecnoscGrafikuGlobal` (306), `domyslneGodzinyPotwierdzenia` (184).
- Firestore: `potwierdzenia_obecnosci`, `grafiki`. CSS: `06-grafik.css`, `00-variables-themes.css` (`--obecnosc-*`).
- Pułapka: silne sprzężenie z grafik.js (wzajemne wywołania) i grafik-druk.js.

## grafik-druk.js — Wydruk/PDF listy obecności (jsPDF + html2canvas)
- `generujWydrukGrafikuPDF` (105), `generujWydrukGrafikuPDFGodziny` (324), `otworzModalDrukuGrafiku` (87), `zapiszGrafikPdf` (5).
- Zależności: `window.jspdf`, `window.html2canvas` (vendor). CSS: `08-modals-zoom-gallery.css`.
- Pułapka: render PDF wymaga widocznego DOM (html2canvas) — nie wołaj w ukrytym kontenerze.

## sprzedaz.js — Sprzedaż (miesięczna/dzienna)
- `pokazWidokMiesieczny` (30), `otworzDzien` (53), `zaladujDaneRaportuDnia` (114), `zaladujMiesiacTabela` (320; skeleton `#monthly-table-container` przez `szkieletListyBezAvatara` 328), `zapiszPlanMiesieczny` (427), `zapiszSprzedaz` (440).
- Wizyty: `#view-monthly` (index.html:340), `#view-daily` (372). Firestore: `sprzedaz`, `plany_miesieczne`, `grafiki`, `uzytkownicy`. CSS: `05-tables.css`, `07-components.css`.
- Pułapka: router wymaga `window.pokazWidokMiesieczny` — jego brak = komunikat „moduł nie został załadowany".

## raporty.js — Raporty operacyjne (paliwa, liczniki)
- `zaladujRaporty` (449), `otworzModalRaportu` (220), `zapiszRaportPaliw` (292), `zapiszRaportLicznikow` (318), `sprawdzBadgeRaportu` (83), `odswiezRaportPaliwa` (161), `usunDaneRaportow` (419).
- Firestore: `raporty_paliwa`, `raporty_liczniki`, `raporty_operacyjne`. CSS: `09-modules-misc.css` (130).
- Pułapka: pierwszy zapis dnia wysyła push do admina (stockout: tylko paliwa bez zapasu).

## sprzatanie.js — Kontrola półek
- `zaladujSprzatanie` (32; panel admina `#admin-sprzatanie-kategoria-panel` index.html:1109, toggle :44; tabela z kolumną „Akcja” + kosz tylko dla admina, `event.stopPropagation()` :70), `otworzModalPolki` (77), `zapiszSzczegolyPolki` (106), `usunPotwierdzeniePolki` (141).
- Panel admina (jak w Planogramach): input `#nowa-polka-kontrola` (index.html:1112) + `dodajPolkeDoKontroli` (190) — trim, zakaz `'/'`, bez duplikatów, push + sort `localeCompare`, `setDoc` listy, czyszczenie inputu, reload; `usunPolkeZKontroli` (209) — confirm, filter listy, `usunPolkeZDanychSprzatania` (163), reload; dokument `planogramy/{nazwa}` NIE jest usuwany (półka wróci ze zdjęciami).
- Firestore: `sprzatanie`, `system_ustawienia` (`planogramy_kategorie` — lista wspólna z planogramami, przez globalną `pobierzListePolokDlaPlanogramu`). CSS: `07-components.css`, `08-modals-zoom-gallery.css`.
- Pułapka: usuwanie półki z planogramów woła `usunPolkeZDanychSprzatania` (jeśli istnieje); usuwanie z kontroli nie dotyka dokumentu planogramu.

## planogramy.js — Zdjęcia półek (galeria/aparat, zoom)
- `zaladujPlanogramyMenu` (43), `otworzModalPlanogramu` (125), `zapiszZdjeciaWPlanogramie` (164), `dodajZdjeciaDoPlanogramu` (237), `usunPojedynczeZdjeciePlanogramu` (244); `planogramZmienionyDzis` (22, lokalny dzień: Timestamp `.toDate()` / ISO → `Date`; fallback `dataUmieszczenia`), `sprawdzPowiadomieniaPlanogramyGlobal` (41, wariant funkcji 32), `ustawTytulPlanogramu` (120).
- Badge „!": kafelek `#planogramy-badge` (index.html:254) i tytuł modala, tylko gdy planogram opublikowany/zmieniony dzisiaj (router: `#menu` 28, `#planogram` 81).
- Firestore: `planogramy`. CSS: `08-modals-zoom-gallery.css`. Pułapka: limit dokumentu 1 MiB — budżet kompresji liczony z istniejących zdjęć (`LIMIT_DOKUMENTU_FIRESTORE`, :5).

## tps.js — Terminy przydatności (modal dodawania/edycji)
- `toggleFormularzDodajTps` (69, tryb nowy/edycja), `otworzEdycjeTps` (106), `zapiszNowyTps` (112: `addDoc` lub `setDoc(..., {merge:true})`), `zaladujModulTps` (139; skeleton `#tpsy-lista-container` przez `szkieletListyBezAvatara` 142), `renderujListeTps` (154: wiersz klikalny + Enter/Space, brak edycji inline), `usunAktualnyTps` (205), `usunTps` (210, guard admina), `sprawdzPowiadomieniaTpsGlobal` (33).
- Modal `#tpsy-dodaj-form` (index.html:305–328): `#tps-nowy-nazwa/data/komentarz/przecena`, `#tps-usun-btn` tylko admin; Escape i klik w tło zamykają.
- Firestore: `tpsy`, `uzytkownicy`. CSS: `08-modals-zoom-gallery.css` (1–33, 110–135), `09-modules-misc.css` (96).
- Pułapka: filtr `#tpsy-filtr-ukryj-przeterminowane` (index.html:331–333) — default checked TYLKO gdy brak zapisu w localStorage (nie nadpisuj preferencji).

## liczenie.js — Liczenia (+/−)
- `zaladujLiczenie` (136), `otworzModalLiczenia` (192), `zapiszLiczenie` (264), `usunLiczenie` (312), `pobierzKategorieLiczenia` (46), `otworzHistorieLiczenia` (321).
- Firestore: `liczenie`. CSS: `05-tables.css`, `07-components.css`.

## premia.js — Kalkulator premii
- `zaladujModulPremia` (195), `dodajWarunekPremiaAdmin` (32), `zapiszPuleIPulaWarunkowAdmin` (118), `zapiszDodatkowaPremiaAdmin` (157), `zapiszStanWarunkuPracownika` (135).
- Firestore: `premie_pule`, `premie_statusy`, `premie_dodatkowe`, `sprzedaz`, `uzytkownicy`. CSS: `07-components.css`, `05-tables.css`.
- Szczegóły: `04-finanse.md` (premie powiązane z rozliczeniem).

## pracownicy.js — Dane pracowników
- `zaladujlistePracownikow` (106: tabela Pracownik/Umowa-Etat/Badania/Sanepid/BHP, wiersz klikalny + Enter/Space; render w kolejności alfabetycznej — `kluczSortowaniaPracownika` (95) bierze nazwisko z pola `imie` („Imię Nazwisko”), `porownajPracownikowPoNazwisku` (102) sortuje `localeCompare('pl')`), `otworzEdycjePracownikaPoId` (141), `otworzEdycjePracownika` (161), `zapiszEdycjePracownika` (189: `telefon` 227), `dodajPracownika` (275: `telefon` 311), `sprawdzPowiadomieniaPracownicyGlobal` (41).
- Login AO / Numer Vitay / Telefon tylko w szczegółach (modal, index.html:1387–1396; formularz dodawania 1275–1284).
- Firestore: `uzytkownicy` (pole `telefon`, brak migracji). CSS: `02-forms-buttons.css`, `05-tables.css`.
- Pułapka: dodanie pracownika tworzy konto Auth pomocniczą aplikacją (`initializeApp` secondary, rollback przy błędzie).

## wiadomosci.js — Poczta wewnętrzna + czat
- `zaladujWiadomosci` (374), `otworzCzat` (442), `wyslijWiadomosc` (255), `wyslijWiadomoscWWatku` (580), `uruchomNasluchPowiadomienWiadomosci` (132), `otworzPodgladWiadomosci` (623), `wypelnijAdresatowDoCheckboxow` (215).
- Firestore: `wiadomosci`, `uzytkownicy`, `pushWysylki`, `pushObecnosc`. CSS: `09-modules-misc.css` (1, 39).
- Pułapka: badge licznika `#wiadomosci-badge` pokazuje „0"/liczbę — widoczny we wszystkich wariantach menu.

## misje.js — Zadania dla pracowników
- `zaladujMisje` (138: automatyczne `po czasie` dla `doKiedy` < dziś poza ZROBIONE/ZALICZNE/PO CZASIE, zapis `setDoc` tylko dla zaległych), `dodajMisje` (106), `otworzModalUniwersalnaMisja` (199: NOWE → ODEBRANE przy odczycie przez nie-admina, inne statusy nietknięte), `zapiszUniwersalnaMisja` (242), `sprawdzPowiadomieniaMisje` (5: licznik NOWE oraz badge „!” na kafelku w ostatnim dniu terminu, status NOWE/ODEBRANE; `#misje-badge` index.html:273).
- Firestore: `misje`, `uzytkownicy`. CSS: `07-components.css`. Pułapka: trigger Functions wysyła push tylko dla `status === 'nowe'`.

## marketing.js — Akcje promocyjne
- `znacznikDniaMarketingu` (29, „(i)" w `marketing-day-mark`), `sprawdzPowiadomieniaMarketingGlobal` (39/55), `zaladujMarketing` (57), `otworzModalMarketing` (102), `zapiszMarketing` (163), `usunMarketing` (195), `otworzPodgladMarketing` (206).
- Badge kafelka Marketing „!" (`.notification-badge.warning`, index.html:270) w dniu startu/końca; wołane z `auth.js:458`, `router.js:25/67-69`.
- Firestore: `marketing`. CSS: `08-modals-zoom-gallery.css`, `09-modules-misc.css`, `07-components.css:31`.

## statystyki.js — Statystyki + czyszczenie danych (admin)
- `przeliczIWygenerujStatystyki` (195), `narysujWykresSprzedazy` (42), `uruchomProcedureUsuwaniaDanych` (617), `toggleStatsCustomDates` (190).
- Firestore: `sprzedaz`, `raporty_*`, `misje`, `wiadomosci`. CSS: `09-modules-misc.css` (104).
- Pułapka: procedura usuwania danych dotyka wielu kolekcji — nie uruchamiaj bez wyraźnego zlecenia.

## aparat.js — Wspólny aparat
- `otworzAparat` (36), `zrobZdjecieAparatem` (88), `zatwierdzZdjecieAparatem` (111), `otworzAparatDlaPlanogramu/Wiadomosci/Sprzatania` (137/141/146).
- Używa `window.NativeApp.takePicture`. CSS: `08-modals-zoom-gallery.css`. Pułapka: powrót z aparatu >60 s bez interakcji wznawia timer blokady, nie blokuje od razu.

## push.js — Rejestracja tokenu FCM
- `zapiszTokenPush` (152), `zarejestrujNatywnyPush` (68), `poprosOPowiadomieniaPush` (128), `usunTokenPush` (175), `pushDostepny` (24).
- Firestore: `pushTokens`. Zależność: `window.NativeBridge.PushNotifications` (native-entry.js). Szczegóły: `05-mniejsze.md`.

## auth.js — Logowanie/biometria (ładowany OSTATNI, uruchamia apkę)
- `zaloguj` (360), `wyloguj` (395), `odblokujBiometria` (162, limit 2 prób), `ustawBiometrieUzytkownika` (290), `bindPrzelacznikaBiometrii` (265), `onAuthStateChanged` (427: reset stanu przy zmianie uid, start powiadomień 458).
- Blokada po bezczynności: `resetStanBlokadyBiometrycznej` (26), `sprawdzBiometrieDostepna` (37), `zaplanujTimerBezczynnosci` (67), `ustawBlokadeTresci` (121, `inert`/`aria-hidden`), `pokazBlokadeBiometryczna` (133), `ukryjBlokadeBiometryczna` (154), `rejestrujSluchaczeBezczynnosci` (225), `ustawWstepnaBlokade` (412).
- Biometria UI: `#biometria-dd` (index.html:203–204) — opcje off/1/3/5; blokada nakładka `#blokada-biometryczna`.
- Firestore: `uzytkownicy`, `preferencje_uzytkownika`. Pułapka: bez PIN fallback — po 2 błędach tylko „Wyloguj".

## Zależności (kto kogo woła, skrót)
- router = jedyny dispatcher (woła `zaladuj*`/`sprawdz*` po `hashchange`); auth spina push/obecności/raporty/wiadomości przy starcie.
- aparat wspólny dla planogramów/sprzątania/wiadomości; grafik ↔ grafik-obecnosc ↔ grafik-druk to najsilniej sprzężona trójka; finanse/statystyki/pracownicy/premia/liczenie/tps/misje/marketing = liście (wołane przez router).
