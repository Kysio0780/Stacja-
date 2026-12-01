# 03-ui-header.md — kafelki menu, modal TPS, header

Data: 2026-12-02 00:05 (Europe/Warsaw). HEAD `main`: `a407d1afe432ad1efb1215d7e2cb60fb8cc6adbd`.

## Kafelki menu głównego

- Kontener `#menu-tiles` z atrybutem `data-widok` (index.html:227, domyślnie „kol2”); kafelki `.tile .tile-*` (index.html:227–293).
- Przełącznik „Układ menu” `#menu-widok-dd` (index.html:203–209, obok Biometrii): 2 kolumny / Lista / Ikony; logika w `router.js` (patrz `01-core.md`), zapis `localStorage` `sklep_menu_widok` per urządzenie.
- Warianty (`css/04-menu-tiles.css`): kol2 = `repeat(2, minmax(0,1fr))` (11–14), kafelek `max-width: 320px` (16–21), media <339px → 1 kolumna (22–24); lista = wiersze 46px + strzałka `::after` (61–85); ikony = same ikonki, nazwa ukryta clipem ale w DOM (91–113, 100–108).
- Badges „!” (Raporty `#raporty-badge` :236, TPSy :245, Planogramy `#planogramy-badge` :254, Grafik :263, Wiadomości :268, Misje :273, Marketing `#marketing-badge` :278, Pracownicy :283) — `.notification-badge` NIGDY nie jest ukrywane w żadnym wariancie.
- Logika badge: Planogramy `planogramZmienionyDzis` (planogramy.js:22, lokalny dzień), TPSy `sprawdzPowiadomieniaTpsGlobal` (tps.js:33), Marketing `sprawdzPowiadomieniaMarketingGlobal` (marketing.js:39), Pracownicy `sprawdzPowiadomieniaPracownicyGlobal` (pracownicy.js:41), Raporty `sprawdzBadgeRaportu` (raporty.js:83), Grafik `sprawdzObecnoscGrafikuGlobal` (grafik-obecnosc.js:306) — wywoływane z `router.js:20–29` (przy #menu) i `auth.js:450–462` (po zalogowaniu).

## Moduły w index.html (sekcje `#modul-*`)

- tpsy 297, sprzedaz 339, premia 412, wiadomosci 490, marketing 504, statystyki 663, misje 737, grafik 816, planogram 1028, sprzatanie 1087, pracownicy 1205, liczenie 1434, raporty 1500, finanse 1611; menu-tiles 227.

## Modal TPS (`#tpsy-dodaj-form`, index.html:305–328)

- Modal `.modal-overlay/.modal-content` z tytułem `#tps-modal-tytul` („Dodaj towar TPS” / „Edytuj towar TPS”); pola `#tps-nowy-nazwa`, `#tps-nowy-data`, `#tps-nowy-komentarz`, `#tps-nowy-przecena`; przycisk `#tps-usun-btn` tylko admin.
- Otwarcie edycji: klik/Enter/Space na wierszu listy (`renderujListeTps`, tps.js:152); zamykanie: Anuluj, Escape, klik w tło. Logika w `02-modules.md` (tps.js).

## Header (index.html:148–160)

- Przycisk zamknięcia `.close-app-btn` (148) → `zamknijAplikacje` (native.js:101).
- Data `#header-current-date` (150) — `min-width: 0` + ellipsis w media <480px.
- Wskaźnik rozmiaru zdjęć `#header-storage-usage` (152–157): klik = `odswiezRozmiarZdjec()`; wartość w `#header-storage-value` („—” do czasu liczenia).
- Dropdown użytkownika (Układ menu, Biometria, Zmień hasło, Wyloguj) — `index.html:164–222`.

## CSS nagłówka i menu

- `css/03-layout-header.css`: nagłówek (72), dropdown (175), wskaźnik `.storage-usage` (140–152: `flex-shrink:0`, `white-space:nowrap`); media <480px = kompaktowo (`inline-flex`, `0.75em`, `padding 3px 8px`, ikona 14px, `#header-current-date { min-width: 0 }`); media <339px = bez ikony (wartość zostaje). `.hidden { display: none !important; }` (30) — ukrycie dla nie-admina wygrywa z `inline-flex`.
- `css/04-menu-tiles.css`: `.tiles-grid` baza (2–8), kol2 (11–14), `.tile` (26–46) min-height 112px + ellipsis, `.notification-badge` (137–149) i `.warning` (150), ikony kafli (127–171), motywy ciemne (204–247).
- Kaskada CSS: `00→10`, `10-responsive.css` zawsze ostatni; linki z `?v=` cache-busting w `<head>` (index.html:20–30).
