# 03-ui-header.md — kafelki menu, modal TPS, header

Data: 2026-12-04 10:30 (Europe/Warsaw). HEAD `main`: `bc97d37881e5e25b88a2d5a9c0dfe2197807b6d2`.

## Kafelki menu głównego

- Kontener `#menu-tiles` z atrybutem `data-widok` (index.html:227, domyślnie "kol2"); kafelki `.tile .tile-*` (index.html:227–293).
- Przełącznik "Układ menu" `#menu-widok-dd` (index.html:203–209, obok Biometrii): 2 kolumny / Lista / Ikony; logika w `router.js` (patrz `01-core.md`), zapis `localStorage` `sklep_menu_widok` per urządzenie.
- Warianty (`css/04-menu-tiles.css`): kol2 = `repeat(2, minmax(0,1fr))` (11–14), kafelek `max-width: 320px` (16–21), media <339px → 1 kolumna (22–24); nazwa kafelka do 2 linii (`line-clamp: 2`, `white-space: normal`, 48–57) — wariant "ikony" nadal ukrywa nazwę clipem (103–111); lista = wiersze 46px + strzałka `::after` (62–87); ikony = same ikonki (89–116).
- Badges "!" (Raporty `#raporty-badge` :236, TPSy :245, Planogramy `#planogramy-badge` :254, Grafik :263, Wiadomości :268, Misje :273, Marketing `#marketing-badge` :278, Pracownicy :283, **Notatki `#notatki-badge` :298**) — `.notification-badge` NIGDY nie jest ukrywane w żadnym wariancie.
- Logika badge: Planogramy `planogramZmienionyDzis` (planogramy.js:22, lokalny dzień), TPSy `sprawdzPowiadomieniaTpsGlobal` (tps.js:33), Marketing `sprawdzPowiadomieniaMarketingGlobal` (marketing.js:39), Pracownicy `sprawdzPowiadomieniaPracownicyGlobal` (pracownicy.js:43), Raporty `sprawdzBadgeRaportu` (raporty.js:83), Grafik `sprawdzObecnoscGrafikuGlobal` (grafik-obecnosc.js:303), **Notatki `sprawdzPowiadomieniaNotatkiGlobal` (notatki.js:308)** — wywoływane z `router.js:20–29` (przy #menu) i `auth.js:456–463` (po zalogowaniu).

## Moduły w index.html (sekcje `#modul-*`)

- tpsy 297, sprzedaz 339, premia 412, wiadomosci 490, marketing 504, statystyki 663, misje 737, grafik 816, planogram 1028, sprzatanie 1087, pracownicy 1214, liczenie 1443, raporty 1509, finanse 1620, **notatki 1656**; menu-tiles 227.
- Emoji w tytułach modułów (`h3` w `.module-nav-bar`) i w liście instrukcji (`#modal-info-app`, 1189–1211) zamienione na ikony `ti-*` 18×18 (`aria-hidden`, klasy `.ti-sm`/`.ti-*`); zwijane `<summary>` bez emoji (671, 1450, 1550, 1563).
- Szkielet bez awatara (`.skeleton-full`) w 6 kontenerach: `#tpsy-lista-container` (335), `#plans-container` (355), `#monthly-table-container` (359), `#reports-list` (367), `#raporty-statystyki` (1545), `#raporty-historia` (1583); awatary zostają przy listach osób (wiadomości, pracownicy, sprzedawcy, grafik, premia).

## Modal TPS (`#tpsy-dodaj-form`, index.html:305–328)

- Modal `.modal-overlay/.modal-content` z tytułem `#tps-modal-tytul` ("Dodaj towar TPS" / "Edytuj towar TPS"); pola `#tps-nowy-nazwa`, `#tps-nowy-data`, `#tps-nowy-komentarz`, `#tps-nowy-przecena`; przycisk `#tps-usun-btn` tylko admin.
- Otwarcie edycji: klik/Enter/Space na wierszu listy (`renderujListeTps`, tps.js:152); zamykanie: Anuluj, Escape, klik w tło. Logika w `02-modules.md` (tps.js).

## Header (index.html:148–160)

- Przycisk zamknięcia `.close-app-btn` (148) → `zamknijAplikacje` (native.js:101).
- Data `#header-current-date` (150) — `min-width: 0` + ellipsis w media <480px.
- Wskaźnik rozmiaru zdjęć `#header-storage-usage` (152–157): klik = `odswiezRozmiarZdjec()`; wartość w `#header-storage-value` ("—" do czasu liczenia).
- Dropdown użytkownika (Układ menu, Biometria, Zmień hasło, Wyloguj) — `index.html:164–222`.

## CSS nagłówka i menu

- `css/03-layout-header.css`: nagłówek (72), dropdown (175), wskaźnik `.storage-usage` (140–152: `flex-shrink:0`, `white-space:nowrap`); media <480px = kompaktowo (`inline-flex`, `0.75em`, `padding 3px 8px`, ikona 14px, `#header-current-date { min-width: 0 }`); media <339px = bez ikony (wartość zostaje). `.hidden { display: none !important; }` (30) — ukrycie dla nie-admina wygrywa z `inline-flex`.
- `css/04-menu-tiles.css`: `.tiles-grid` baza (2–8), kol2 (11–14), `.tile` (26–46) min-height 112px, nazwa 2 linie (48–57), `.notification-badge` (140–165), ikony kafli `.tile-icon-chip`/`.ti` (168–184); ikony 18×18 w nagłówkach i instrukcji `.ti-sm`/`.ti-inline`/`.ti-green|brown|yellow|blue|gray` (186–195); motywy ciemne i kontrast ikon (218–267).
- `css/00-variables-themes.css`: tokeny `--obecnosc-ok-bg`/`--obecnosc-zalegla-bg` (73–74 jasne, 269–270 ciemne), `--warning-bg-hover` (25 jasne, 256 ciemne). `css/01-base.css`: `.skeleton-full` (63). `css/02-forms-buttons.css`: `.btn-warning` (71) na `var(--warning-bg)` + hover token. `css/06-grafik.css`: komórki obecności (108–117) używają tokenów bg. `css/07-components.css`: wyrównanie ikon w `.collapsible-header` (60).
- Kaskada CSS: `00→10`, `10-responsive.css` zawsze ostatni; linki z `?v=` cache-busting w `<head>` (index.html:20–30).