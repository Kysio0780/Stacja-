# CODEMAP.md — modularna mapa kodu SPapp

Data: 2026-12-14 (Europe/Warsaw). HEAD `main`: `20e36db` (SHA kodu: feat(wiadomosci): linijka uczestnikow i statusu na kafelkach rozmow - wiadomosci.js wspolne htmlUczestnikowWiadomosci/kolorUczestnika (trojstan), index.html wiadomosci.js?v=20261214a, css 09-modules-misc.css?v=20261214c).

---

## Struktura repo (tylko pliki śledzone)

```
js/
  core/           → 01-core.md      (11 plików w js/core + config.js)
  modules/        → 02-modules.md   (21 modułów; 19 w tabeli poniżej + finanse.js w 04-finanse.md + tutorial.js w 02-modules.md)
  native-entry.js → 01-core.md      (listenery push APK: received 31, actioned 34)
  vendor/         (nie edytuj: jspdf, html2canvas, capacitor-native)
index.html        → 01-core.md, 03-ui-header.md (kolejność skryptów 1876–1934, CSS 20–30, modale 533–608)
css/              → 01-core.md      (11 plików: 00-variables-themes … 10-responsive)
sw.js             → 99-gotchas.md   (cache shell v31, push + notificationclick)
firestore.rules   → 99-gotchas.md   (kolekcjaAplikacji, tpsy, uzytkownicy, notatki, pushTokens, pushObecnosc, pushWysylki)

functions/src/
  admin-dane.js   → 05-mniejsze.md  (callable: startAdminDataAnalysis, advanceAdminDataJob, listAdminDataJobs, startAdminDataDelete, listAdminDataRecords, deleteAdminDataRecord, startAdminDataDeleteAll, getAdminDataSummary; katalog 36 wpisów, 2 chronione)
  index.js        → 05-mniejsze.md  (triggery FCM 6 + re-eksport callable + onSchedule przypomnień notatek)
  logika.js       → 05-mniejsze.md  (czysta logika wysyłki, bez importów Firebase)
  kontekst.js     → 05-mniejsze.md  (adapter Admin SDK: tokeny, transakcje, messaging)
  notatki.js      → 05-mniejsze.md  (przypomnienia notatek 9:00/13:00, dni [5,3,2,1,0])
  testy.js        → 05-mniejsze.md  (testy Node, nie build aplikacji)

scripts/          → 05-mniejsze.md  (13 skryptów: testy Node/VM, Playwright, send-push, prepare-web, configure-signing)
firebase.json, package.json → 05-mniejsze.md (hosting/reguły, skrypty build APK); storage.rules → 02-modules.md (liczenie) + 05-mniejsze.md

capacitor.config.json, manifest.json → 99-gotchas.md (appId, webDir, PWA manifest)
```

---

## Indeks modułów (plik → 02-modules.md sekcja)

| Plik | Cel | Główne `window.*` | Kolekcje Firestore |
|------|-----|-------------------|---------------------|
| grafik.js | Grafik interaktywny | zaladujGrafikInteraktywny, renderujGrafikInteraktywny, zapiszGrafikInteraktywny | grafiki, uzytkownicy |
| grafik-obecnosc.js | Potwierdzanie obecności | zaladujPotwierdzeniaGrafiku, zapiszPotwierdzenieObecnosci | potwierdzenia_obecnosci, grafiki |
| grafik-druk.js | Wydruk/PDF | generujWydrukGrafikuPDF, otworzModalDrukuGrafiku | — |
| sprzedaz.js | Sprzedaż miesięczna/dzienna | pokazWidokMiesieczny, otworzDzien, zaladujMiesiacTabela, zapiszSprzedaz | sprzedaz, plany_miesieczne, grafiki, uzytkownicy |
| raporty.js | Raporty paliwa/liczników | zaladujRaporty, otworzModalRaportu, zapiszRaportPaliw | raporty_paliwa, raporty_liczniki, raporty_operacyjne |
| sprzatanie.js | Kontrola półek | zaladujSprzatanie, otworzModalPolki, zapiszSzczegolyPolki | sprzatanie, system_ustawienia |
| planogramy.js | Zdjęcia półek | zaladujPlanogramyMenu, otworzModalPlanogramu, zapiszZdjeciaWPlanogramie | planogramy |
| tps.js | Terminy przydatności | zaladujModulTps, renderujListeTps, zapiszNowyTps, usunTps | tpsy, uzytkownicy |
| liczenie.js | Liczenia +/− + Zdjęcia (Storage) | zaladujLiczenie, otworzModalLiczenia, zapiszLiczenie, usunLiczenie, pobierzKategorieLiczenia, otworzHistorieLiczenia, LICZENIE_MAX_ZDJECIA, normalizujZdjecia, wgrajZdjecieLiczenia, usunPlikZdjeciaLiczenia, aktualneZdjecia, aktualizujDodawanieZdjeciaLiczenia, renderujZdjecieIstniejace, usunZdjecieLiczeniaSlot, usunNoweZdjecieLiczeniaSlot, obsluzZdjecieLiczenie, otworzAparatDlaLiczenie | liczenie + Storage `liczenie/{wpisId}/...` |
| premia.js | Kalkulator premii | zaladujModulPremia, zapiszPuleIPulaWarunkowAdmin, pobierzStatusyPremiiMiesiaca | premie_pule, premie_statusy, premie_dodatkowe, sprzedaz, uzytkownicy |
| pracownicy.js | Dane pracowników | zaladujlistePracownikow, otworzEdycjePracownika, zapiszEdycjePracownika, dodajPracownika | uzytkownicy |
| wiadomosci.js | Poczta + czat | zaladujWiadomosci, otworzCzat, wyslijWiadomosc, uruchomNasluchPowiadomienWiadomosci, zatrzymajNasluchPowiadomienWiadomosci, htmlUczestnikowWiadomosci, kolorUczestnika | wiadomosci, uzytkownicy, pushWysylki, pushObecnosc |
| misje.js | Zadania pracowników | zaladujMisje, dodajMisje, otworzModalUniwersalnaMisja, zapiszUniwersalnaMisja, sprawdzPowiadomieniaMisje | misje, uzytkownicy |
| marketing.js | Akcje promocyjne | zaladujMarketing, otworzModalMarketing, zapiszMarketing, usunMarketing | marketing |
| **statystyki.js** | **Statystyki + admin Dane** | **daneRenderujTabele, daneRenderujListeZdalne, daneOtworzKolekcja, daneWyladujRekordyModal, daneUsunRekordModal, daneRozpocznijUsuniecieWszystkichModal, daneZamknijModalKoleja, danePrzelaczUzytkownicy, daneWyladujUzytkownikow, daneRenderujUzytkownikow, daneKopiujUid, daneOtworzModalPotwierdzenie, daneZamknijModalPotwierdzenie, danePotwierdzModal, daneSzacunkiRozmiaru, danePoliczRozmiaryWszystkich, danePrzelaczGrupa, daneWyladujPodsumowieZdalne, danePobierzDane, daneMetaKolekcjiZdalna, isKolekcjaChroniona, kluczSortowaniaPracownika** | **bez zapisów (callable Functions)** |
| aparat.js | Wspólny aparat | otworzAparat, zrobZdjecieAparatem, przełączWyborZdjecia, wybierzZdjecieZGalerii | — |
| push.js | Token FCM | zapiszTokenPush, zarejestrujNatywnyPush, poprosOPowiadomieniaPush | pushTokens |
| auth.js | Logowanie/biometria | zaloguj, wyloguj, odblokujBiometria, ustawBiometrieUzytkownika | uzytkownicy, preferencje_uzytkownika |
| notatki.js | Notatki admin (CRUD, zdjęcia Storage) | zaladujNotatki, otworzModalNotatki, zapiszNotatke, usunNotatke, uruchomPrzypomnieniaNotatek | notatki |
| tutorial.js | Tutorial w aplikacji (11 slajdów) | otworzTutorial, zamknijTutorial | — |

---

## Pliki pomocnicze / config

| Plik | Sekcja mapy | Uwaga |
|------|-------------|-------|
| config.js | 01-core.md | FIREBASE_CONFIG, FIREBASE_VAPID_KEY |
| firebase.js | 01-core.md | window.FB strażnik, db z persistent cache |
| state.js | 01-core.md | currentUserData, DOMYSLNE_POLKI (let/const, nie window.*) |
| utils.js | 01-core.md | ucieczkaHtml/ucieczkaJs, szkieletListy, kompresja, daty |
| ui.js | 01-core.md | otworzModalInfo, mapa zamykania okien, toast/alert nadpisane |
| zoom.js | 01-core.md | otworzZoomZdjecia, pinch/pan |
| settings.js | 01-core.md | motywy, czcionki, preferencje, biometria, hasło |
| storage-stats.js | 01-core.md | KOLEKCJE_ZE_ZDJECIAMI (bez notatek), cache 10 min |
| router.js | 01-core.md | jedyny dispatcher, hashchange (baza po slashu), badgi menu |
| native.js | 01-core.md | NativeApp, NativeBridge (vendor) |
| native-entry.js | 01-core.md | źródło bundle'a capacitor-native; listenery push APK (31/34), zapis celu przed załadowaniem deep-link.js |
| deep-link.js | 01-core.md | **NOWY (Etap 1)** parser 16 targetów, window.parsujCel, window.otworzZPowiadomienia, window.zapamietajCelPowiadomienia, CELE_POWIADOMIEN |
| czas-blokady.js | 01-core.md | logika UMD, testy w functions/src/testy.js |
| css/*.css | 01-core.md | 11 plików, kolejność w index.html 20–30 |

---

## Backend (Functions)

| Plik | Sekcja mapy | Kluczowe callable / funkcje |
|------|-------------|----------------------------|
| admin-dane.js | 05-mniejsze.md | startAdminDataAnalysis, advanceAdminDataJob, listAdminDataJobs, startAdminDataDelete, listAdminDataRecords, deleteAdminDataRecord, startAdminDataDeleteAll, getAdminDataSummary; KATALOG_KOLEKCJI (36 wpisów, 2 chronione: system_ustawienia, admin_data_jobs); isCollectionAllowed odrzuca tylko `protected === true`; błędy `invalid-argument` z komunikatem `Nieznana lub niedozwolona kolekcja: <nazwa>.` |
| index.js | 05-mniejsze.md | 6 triggerów FCM (wiadomosci, misje x2, grafiki, marketing, raporty_paliwa), re-eksport 8 callable z admin-dane, wyslijPrzypomnieniaNotatek (onSchedule 0 9,13 Europe/Warsaw) |
| logika.js | 05-mniejsze.md | wyslijDoOdbiorcow, TRESC_NOWEJ_MISJI, BLEDNE_TOKENY, maskToken; bez importów Firebase (testowalne) |
| kontekst.js | 05-mniejsze.md | utworzKontekst(db): listaTokenow, listaUzytkownikow, rezerwuj/usunRezerwacje (transakcja), usunToken, wyslij |
| notatki.js | 05-mniejsze.md | przetworzPrzypomnieniaNotatek, przypomnieniaDoWyslania; strefa Europe/Warsaw, godziny 9:00/13:00, dni [5,3,2,1,0] |

---

## Pułapki (99-gotchas.md) — 5 najważniejszych

1. **SDK `count()` → `.get()`**: Firestore v10 `count()` zwraca `AggregateQuery`, trzeba `.get()` → `snapshot.data().count`. Nie `await count()` bezpośrednio.
2. **`isCollectionAllowed` odrzuca TYLKO `protected === true`** — kolekcje z datami są dozwolone (guard `hasDateSupport` usunięty z `startAdminDataDeleteAll`).
3. **Cache-bust wersje skryptów** — `router.js?v=20261210a`, `wiadomosci.js?v=20261214a`, `notatki.js?v=20261210d`, `deep-link.js?v=20261210d`, `statystyki.js?v=20261215h` itd. zmieniaj przy każdej zmianie logiki, inaczej SW (v31) serwuje starą wersję.
4. **Katalog KATALOG_KOLEKCJI = 36 wpisów (2 chronione)** — nie zmieniaj bez aktualizacji `admin-dane.js` i mapy; `system_ustawienia` i `admin_data_jobs` mają `protected: true`.
5. **Modal potwierdzenia zastąpił `window.confirm`/`prompt`** — `daneOtworzModalPotwierdzenie(typ, nazwa, id?, trescWlasna?)` zwraca `Promise<void>`; tryby `rekord` | `wszystkie` | `wszystkie-final`; walidacja wpisanej nazwy w trybie `wszystkie`; czyszczenie stanu przy Anuluj/tło/Escape (`daneZamknijModalPotwierdzenie`).

---

## Nie czytaj (nie są w mapie, nie edytuj)

- `js/vendor/*` — biblioteki zewnętrzne (jspdf, html2canvas, capacitor-native)
- `www/` — build output Capacitor (gitignore)
- `functions/src/testy.js` — testy jednostkowe (uruchamiane osobno; w mapie tylko adnotacja w `05-mniejsze.md`, bez kotwic liniowych)
- `scripts/*` — skrypty pomocnicze (testy klienta, deploy), **test-deep-link.js**, **send-push.js**, **test-liczenie-zdjecia.js**, **test-liczenie-zdjecia-runtime.js**, **test-liczenie-uklad-runtime.js**, **test-wiadomosci-uczestnicy.js**, **test-wiadomosci-uczestnicy-runtime.js**, **test-misje-statusy.js**, **test-planogram-header.js**, **test-planogram-runtime.js** → 05-mniejsze.md

---

## 5 zasad (bez zmian)

1. **HEAD mapy = SHA kodu** (nie commit docs-only). Nagłówek w 7 plikach mapy = ten sam SHA.
2. **Numery linii tylko z `git show <SHA>:<plik> | grep -n`** — nigdy z pamięci, nigdy z poprzedniej mapy.
3. **Kompletność > dokładność linii** — nowy moduł/kafelek/reguła = dopisz sekcję i wiersz indeksu, numery dopisze synchronizacja.
4. **Nie usuwaj wiedzy, przenoś ją** — jeśli plik znika z repo, zostaw w mapie adnotację „plik nie znaleziony przy SHA”, nie kasuj sekcji.
5. **Tylko docs/** — nigdy nie zmieniaj kodu aplikacji, nie pushuj na GitHub, nie testuj uprawnień Firestore.
