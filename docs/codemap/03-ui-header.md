# 03-ui-header.md — kafelki menu, modal TPS, header

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).

## Kafelki menu głównego

- Kontener `#menu-tiles` z atrybutem `data-widok` (index.html:229, domyślnie "kol2"); siatka `.tiles-grid` (230), kafelki `.tile .tile-*` (231–299; ostatni to Notatki, `#tile-notatki` 295).
- Przełącznik "Układ menu" `#menu-widok-dd` (index.html:205–210, między czcionkami a Biometrią): 2 kolumny / Lista / Ikony; logika w `router.js` (`zmienWidokMenu` 122, patrz `01-core.md`), zapis `localStorage` `sklep_menu_widok` per urządzenie.
- Warianty (`css/04-menu-tiles.css`): kol2 = `repeat(2, minmax(0,1fr))` (11–14), kafelek `max-width: 320px` (16–21), media <339px → 1 kolumna (22–24); nazwa kafelka do 2 linii (`line-clamp: 2`, 53–54) — wariant "ikony" chowa nazwę wizualnie (`clip`, 103–111), a `title`/`aria-label` ustawia `router.js` (132–141); lista = wiersze + strzałka `::after` (60–87); ikony = same ikonki (89–116).
- Badges "!" (Raporty `#raporty-badge` :238, TPSy `#tpsy-badge` :247, Planogramy `#planogramy-badge` :256, Grafik `#grafik-badge` :265, Wiadomości `#wiadomosci-badge` :270 — licznik "0", Misje `#misje-badge` :275, Marketing `#marketing-badge` :280, Pracownicy `#pracownicy-badge` :285, **Notatki `#notatki-badge` :298**) — `.notification-badge` NIGDY nie usuwa się z DOM (tylko `.hidden` + `textContent`), żeby nie psować layoutu kafelków.
- Kafelek **Dane** `#tile-dane` (index.html:303): `tile tile-danger admin-only-tile`, pokazywany w `auth.js:469` (`czyAdmin`); ikona `#bi-database` (symbol w spricie `index.html:68`, stroke — działa z klasą `.ti`). Nagłówki modułu: `.ti-danger` (`css/04-menu-tiles.css:202`, warianty ciemne 260–263).

## Wskaźnik rozmiaru zdjęć w nagłówku

- Element `#header-storage-usage` (index.html:154), wartość `#header-storage-value` (159) — widoczny tylko dla admina (`inicjalizujWskaznikMagazynu`, `storage-stats.js:129`), cache 10 min (`TTL_CACHE_ROZMIARU_MS` = 600 000, linia 93).
- CSS: `03-layout-header.css` (`.storage-usage` 140–152: `font-size: 0.85em`, `font-weight: 600`; stan liczenia `.liczenie` → `opacity: 0.5`, 154).
- Klik w wskaźnik → `odswiezRozmiarZdjec()` (ręczne pełne skanowanie, `storage-stats.js:99`).

## Dropdown użytkownika (header)

- Przycisk `#user-profile-btn` (index.html:163, etykieta `#profile-btn-label`), menu `#user-dropdown-menu` (166–224) — `router.js`/`ui.js` otwierają i zamykają (`toggleDropdownMenu` ui.js:28, `zamknijDropdownMenu` ui.js:33), a imię wpisuje `auth.js` (448, `onAuthStateChanged`) i `pracownicy.js` (251).
- Zawartość: motyw `#wybor-motywu-dd` (170), czcionka i rodzaj czcionki, `#menu-widok-dd` (206), `#biometria-dd` (213–218: off/1/3/5 min), "Zmień hasło" (222) i "Wyloguj się" (223).

## Modal TPS (Terminy Przydatności)

- Otwierany z kafelka TPS (index.html:244–247, `onclick="window.otworzModul('tpsy')"`) → router woła `toggleFormularzDodajTps(false)` i `zaladujModulTps` (tps.js:69, 139).
- Formularz `#tpsy-dodaj-form` (index.html:312–335): pola `#tps-nowy-nazwa`, `#tps-nowy-data`, `#tps-nowy-komentarz`, `#tps-nowy-przecena`; przycisk Usuń `#tps-usun-btn` (330) widoczny TYLKO dla admina (`tps.js:96`).
- Zamykanie: Escape, klik w tło (overlay) i Anuluj — wszystkie przez `window.toggleFormularzDodajTps(false)` (tps.js:69); osobnej funkcji `zamknijModalTps` nie ma.
- CSS: `08-modals-zoom-gallery.css` (1–33, 110–135).

## Modal kolekcji danych (admin, `#modal-dane-kolekcja`)

- Nowy modal w `index.html` (561–571): `.modal-overlay` z `role="dialog"`, `aria-modal="true"`, `max-width: 560px`.
- Części: `-tytul` (563, nazwa kolekcji + licznik), `-lista` (564, `.table-responsive` z `.dane-rekord-modal`), `-more` (565, przycisk „Pokaż więcej” przy paginacji), `-akcje` (566, przycisk „Usuń wszystkie wpisy w kolekcji” dla niechronionych), dolna barra z „Zamknij” (568).
- Otwierany z `window.daneOtworzKolekcja` (statystyki.js:834) po kliknięciu wiersza w grupie; ładuje `listAdminDataRecords` (paginacja 20, `nextCursor`).
- Zamykanie: `window.daneZamknijModalKolecja` (statystyki.js:971) — przycisk, klik w overlay, Escape; przywraca focus na wiersz kolekcji w liście.
- CSS: `09-modules-misc.css:903` (`.dane-rekord-modal`), `08-modals-zoom-gallery.css` (overlay).

## Moduł Notatki — widok i UI

- Kontener `#modul-notatki` (index.html:1672) — widoczny tylko dla admina (router `#notatki` 94–97 + `czyAdminNotatek()`).
- Podsumowanie `#notatki-podsumowanie` (1678), lista `#notatki-lista` (1679); przycisk "+ Dodaj notatkę" (1677) — jedyne miejsce dodawania (pusty stan bez własnego przycisku).
- Lista notatek: `.notatki-lista-kart` (grid `repeat(auto-fill, minmax(280px,1fr))`), karta `.notatka-karta` z badgem statusu (`.zrealizowana` / `.po-terminie`), terminem, chipami przypomnień (`.notatka-chip`), zdjęciem (klik → zoom).
- Edycja/usuwanie: **tylko przez modal** (`otworzModalNotatki` / `usunNotatke`), brak inline edycji.
- Modal `#modal-notatki` (index.html:1704–1769): treść `#notatka-tytul` (1711), termin `#notatka-termin` (1714, `oninput` + `onchange` → `aktualizujPodsumowaniePrzypomnienNotatki`), checkbox `#notatka-status` (1716), panel przypomnień `fieldset.notatka-przypomnienia-panel` (1720, `onclick` odświeża podsumowanie), `<details>/<summary>` accordion `#notatka-przyp-akordeon` (1722) z `#notatka-przyp-d5/d3/d2/d1/d0` (1724–1743) i podsumowaniem `#notatka-przyp-podsumowanie` (1723), zdjęcie (1749–1761; picker `aparat.js`), przyciski Usuń/Zapisz/Anuluj (1763–1767).
- CSS: `09-modules-misc.css` (`.notatki-lista-kart` 249, `.notatka-karta` 253, `.notatka-chip` 296, `.notatka-przypomnienia-panel` 361, `.notatka-check:has(input:disabled)` 381, accordion 386), `08-modals-zoom-gallery.css` (modal).