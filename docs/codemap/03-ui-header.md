# 03-ui-header.md — kafelki menu, modal TPS, header

Data: 2026-12-01 23:55 (Europe/Warsaw). HEAD `main`: `2c9c7232a23efd09dcb98b4d3e48c2df63484934`.

## Kafelki menu głównego

- Kontener `#menu-tiles` z atrybutem `data-widok` (index.html:227, domyślnie „kol2”); kafelki `.tile .tile-*` (index.html:222–281).
- Przełącznik „Układ menu” `#menu-widok-dd` (index.html:203–209, obok Biometrii): 2 kolumny / Lista / Ikony; logika w `router.js` (patrz `01-core.md`), zapis `localStorage` `sklep_menu_widok` per urządzenie.
- Warianty (`css/04-menu-tiles.css`): kol2 = `repeat(2, minmax(0,1fr))` (11–14), kafelek `max-width: 320px` (16–21), media <339px → 1 kolumna (23–25); lista = wiersze 46px + strzałka `::after` (52–70); ikony = same ikonki, nazwa ukryta clipem ale w DOM (72–90, 100–107).
- Badges „!” (Planogramy `#planogramy-badge` :247, TPSy :239, Grafik :257, Marketing :270, Raporty :229, Pracownicy :277, Wiadomości :261, Misje :266) — `.notification-badge` NIGDY nie jest ukrywane w żadnym wariancie.
- Logika badge: Planogramy `planogramZmienionyDzis` (planogramy.js:22, lokalny dzień), TPSy `sprawdzPowiadomieniaTpsGlobal` (tps.js:32), Marketing `sprawdzPowiadomieniaMarketingGlobal` (marketing.js:39), Pracownicy `sprawdzPowiadomieniaPracownicyGlobal` (pracownicy.js:41), Raporty `sprawdzBadgeRaportu` (raporty.js:83), Grafik `sprawdzObecnoscGrafikuGlobal` (grafik-obecnosc.js:306) — wywoływane z `router.js:24–31` (przy #menu) i `auth.js:450–460` (po zalogowaniu).

## Moduły w index.html (sekcje `#modul-*`)

- tpsy 297, sprzedaz 339, premia 412, wiadomosci 490, marketing 504, statystyki 663, misje 737, grafik 816, planogram 1028, sprzatanie 1087, pracownicy 1205, liczenie 1434, raporty 1500, finanse 1611; menu-tiles 227.

## Modal TPS (`#tpsy-dodaj-form`, index.html:297–320)

- Modal `.modal-overlay/.modal-content` z tytułem `#tps-modal-tytul` („Dodaj towar TPS” / „Edytuj towar TPS”); pola `#tps-nowy-nazwa`, `#tps-nowy-data`, `#tps-nowy-komentarz`, `#tps-nowy-przecena`; przycisk `#tps-usun-btn` tylko admin.
- Otwarcie edycji: klik/Enter/Space na wierszu listy (`renderujListeTps`, tps.js:152); zamykanie: Anuluj, Escape, klik w tło. Logika w `02-modules.md` (tps.js).

## Header (index.html:148–160)

- Przycisk zamknięcia `.close-app-btn` (149) → `zamknijAplikacje` (native.js:101).
- Data `#header-current-date` (151) — `min-width: 0` + ellipsis w media <480px.
- Wskaźnik rozmiaru zdjęć `#header-storage-usage` (152–157): klik = `odswiezRozmiarZdjec()`; wartość w `#header-storage-value` („—” do czasu liczenia).
- Dropdown użytkownika (Układ menu, Biometria, Zmień hasło, Wyloguj) — `index.html:196–213`.

## CSS nagłówka i menu

- `css/03-layout-header.css`: nagłówek (71), dropdown (128), wskaźnik `.storage-usage` (137–147: `flex-shrink:0`, `white-space:nowrap`); media <480px = kompaktowo (`inline-flex`, `0.75em`, `padding 3px 8px`, ikona 14px, `#header-current-date { min-width: 0 }`); media <339px = bez ikony (wartość zostaje). `.hidden { display: none !important; }` (30) — ukrycie dla nie-admina wygrywa z `inline-flex`.
- `css/04-menu-tiles.css`: `.tiles-grid` baza (1–7), kol2 (9–17), `.tile` (19–40) min-height 112px + ellipsis, `.notification-badge` (53–61) i `.warning` (66), ikony kafli (81–105), motywy ciemne (118+).
- Kaskada CSS: `00→10`, `10-responsive.css` zawsze ostatni; linki z `?v=` cache-busting w `<head>` (index.html:20–30).
