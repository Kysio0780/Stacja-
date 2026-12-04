# 03-ui-header.md — kafelki menu, modal TPS, header

Data: 2026-12-04 20:10 (Europe/Warsaw). HEAD `main`: `d940b9a379eb422b5d0974483ad2ebad03f88ac9`.

## Kafelki menu głównego

- Kontener `#menu-tiles` z atrybutem `data-widok` (index.html:227, domyślnie "kol2"); kafelki `.tile .tile-*` (index.html:227–293).
- Przełącznik "Układ menu" `#menu-widok-dd` (index.html:203–209, obok Biometrii): 2 kolumny / Lista / Ikony; logika w `router.js` (patrz `01-core.md`), zapis `localStorage` `sklep_menu_widok` per urządzenie.
- Warianty (`css/04-menu-tiles.css`): kol2 = `repeat(2, minmax(0,1fr))` (11–14), kafelek `max-width: 320px` (16–21), media <339px → 1 kolumna (22–24); nazwa kafelka do 2 linii (`line-clamp: 2`, `white-space: normal`, 48–57) — wariant "ikony" nadal ukrywa nazwę clipem (103–111); lista = wiersze 46px + strzałka `::after` (62–87); ikony = same ikonki (89–116).
- Badges "!" (Raporty `#raporty-badge` :236, TPSy :245, Planogramy `#planogramy-badge` :254, Grafik :263, Wiadomości :268, Misje :273, Marketing `#marketing-badge` :278, Pracownicy :283, **Notatki `#notatki-badge` :298**) — `.notification-badge` NIGDY nie usuwa się z DOM (tylko `.hidden` + `textContent`), żeby nie psuć layoutu kafelków.

## Wskaźnik rozmiaru zdjęć w nagłówku

- Element `#header-storage-usage` (index.html:152) — widoczny tylko dla admina; logika odświeżania w `storage-stats.js` (`inicjalizujWskaznikMagazynu`, linia 129), cache 10 min (`TTL_CACHE_ROZMIARU_MS` = 600 000). CSS: `03-ui-header.css` (`.storage-usage` — `font-size: 0.7rem`, `opacity: 0.7`).
- Klik w wskaźnik → `odswiezRozmiarZdjec()` (ruczne pełne skanowanie).

## Dropdown użytkownika (header)

- `#user-dropdown` (index.html:158–178) — `router.js` otwiera/zamyka, `auth.js` wypełnia dane (`wypelnijDropdownUzytkownika`, 480).
- Przyciski: Wyloguj, Zmień hasło, Biometria, Tryb ciemny (toggle `data-motyw`), Informacje o wersji.

## Modal TPS (Terminy Przydatności)

- Otwierany z kafelka TPS (`#tile-tps` :245) → `window.toggleFormularzDodajTps` (`tps.js:69`).
- Formularz `#tpsy-dodaj-form` (index.html:305–328): pola `nazwa`, `data`, `komentarz`, `przecena` (checkbox); przycisk Usuń (`#tps-usun-btn`) widoczny TYLKO dla admina (`tps.js:102`).
- Zamykanie: Escape, klik w tło (overlay), przycisk Anuluj — `zamknijModalTps` (tps.js:87).
- CSS: `08-modals-zoom-gallery.css` (1–33, 110–135).

## Moduł Notatki — widok i UI

- Kontener `#modul-notatki` (index.html:1672) — widoczny tylko dla admina (router + `czyAdminNotatek()`).
- Podsumowanie `#notatki-podsumowanie` (1678) — liczba aktywnych/zrealizowanych.
- Lista notatek: `.notatki-lista-kart` (grid `repeat(auto-fill, minmax(280px,1fr))`), karta `.notatka-karta` z badgem statusu (zielony/zrealizowana, czerwony/niezrealizowana), terminem, chipami przypomnień (`.notatka-chip` — etykiety np. "5 dni przed", "w dniu terminu"), zdjęciem (klik → zoom).
- Pusty stan: komunikat "Brak notatek" — **brak przycisku dodawania** (dodawanie przez FAB w headerze modułu).
- Edycja/usuwanie: **tylko przez modal** (`otworzModalNotatki` / `usunNotatke`), brak inline edycji.
- Modal `#modal-notatki` (index.html:1704–1768): `<details>/<summary>` accordion `#notatka-przyp-akordeon` dla wyboru opcji przypomnień (checkboxy `#notatka-przyp-d5/d3/d2/d1/d0`), podsumowanie `#notatka-przyp-podsumowanie` (wyświetla wybrane etykiety lub "— wymagany termin" gdy brak terminu), termin `#notatka-termin` (oninput → aktualizacja podsumowania), zdjęcie z podglądem + kamera/galeria (unified via `aparat.js` helpers: `przełączWyborZdjęcia`/`wybierzZdjęcieZGalerii`/`zamknijWyborZdjecia`), przyciski Zapisz/Anuluj/Usuń.
- CSS: `09-modules-misc.css` (`.notatki-lista-kart` 249, `.notatka-karta` 253, `.notatka-chip` 296, `.notatka-przypomnienia-panel` 361, `.notatka-check:has(input:disabled)` 381, accordion 386), `08-modals-zoom-gallery.css` (modal).