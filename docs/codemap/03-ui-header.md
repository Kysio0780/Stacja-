# 03-ui-header.md — UI, nagłówek, modale, nawigacja

Data: 2026-12-11 (Europe/Warsaw). HEAD `main`: `ddea977` (SHA kodu: Etap 1 deep link — deep-link.js (175 linii, polskie symbole), router.js baza hasha (150 linii), sw.js v31 push/notificationclick, send-push.js data.target, wiadomosci/notatki data.target, native-entry listenery, test-deep-link.js 210).

---

## Nagłówek i nawigacja (`index.html`)

### Struktura górna (linie 1–70, 172–232)
- `<head>` (3–31): meta PWA (5–9), fonty Google (13–15), biblioteki PDF (16–19: html2pdf CDN, `jspdf`, `html2canvas`), CSS (20–30).
- Sprite ikon SVG (34–69): symbole `bi-*` (przyciski) i `ti-*` (kafle), używane przez `<use href="#bi-...">`.
- Motyw: `#wybor-motywu-dd` (173) → `window.zmienMotyw(this.value)`; wylogowanie: przycisk z `window.wyloguj()` (226).
- Kafelki menu: `#menu-tiles` (232, `data-widok`), badge'y kafli: `#tpsy-badge` (250), `#planogramy-badge` (259), `#grafik-badge` (268), `#misje-badge` (278), `#marketing-badge` (283), `#pracownicy-badge` (288).
- Menu: kafelki są `<button role="menuitem">` z `data-modul` (np. `grafik`, `sprzedaz`, `dane`). Router (`router.js:118`) obsługuje klik przez `window.otworzModul(nazwa)`.

### Widoki modułów (`modul-*`)
Każdy moduł ma kontener `<div id="modul-<nazwa>" class="hidden">` (np. `#modul-dane` 533). Router pokazuje jeden, ukrywa resztę (`router.js:5–116`).

---

## Modale (w `index.html`, style w `css/08-modals-zoom-gallery.css`)

### Modal Dane (`#modul-dane`, linie 533–608)
- Tabela grup kolekcji (`#dane-tabela` 557), przycisk „Policz rozmiary" (`#dane-policz-rozmiary` 549) + sekcja UID użytkowników (567–575):
  - Nagłówek: `<button id="dane-uzytkownicy-naglowek" class="dane-grupa-header" role="button" tabindex="0" aria-expanded="false" aria-controls="dane-uzytkownicy-panel" onclick="window.danePrzelaczUzytkownicy()">` (567–568)
  - Licznik: `UID użytkowników (<span id="dane-uzytkownicy-licznik">0</span>)` (570)
  - Panel: `<div id="dane-uzytkownicy-panel" style="display:none;">` (573) z `#dane-uzytkownicy-lista` (574) i `#dane-uzytkownicy-blad` (575)
- Modal kolekcji (`#modal-dane-kolekcja`, 583–594):
  - Przycisk zamknięcia: `<button onclick="window.daneZamknijModalKoleja()">` (591 → woła `daneZamknijModalKoleja()` z statystyki.js:1405)
  - Błędy: `#modal-dane-kolekcja-blad` (586) — `aria-live="polite"`, wewnątrz modala (nie `dane-results`)
  - Lista rekordów: `#modal-dane-kolekcja-lista` (587), dalsze strony `#modal-dane-kolekcja-more` (588), akcje `#modal-dane-kolekcja-akcje` (589)
  - Przyciski: Usuń rekord, Usuń wszystkie (otwierają modal potwierdzenia)
- **Nowy modal potwierdzenia** (`#modal-dane-potwierdzenie`, 597–608):
  - Tytuł: `#modal-dane-potwierdzenie-tytul` (599)
  - Treść: `#modal-dane-potwierdzenie-tresc` (600)
  - Pole input (dla trybu `wszystkie`): `#modal-dane-potwierdzenie-input` (601–604), `#dane-potwierdzenie-input-pole` (603)
  - Błędy: `#modal-dane-potwierdzenie-blad` (605) — `aria-live="polite"`
  - Przyciski: Anuluj (`.btn-neutral`), Potwierdź (`#modal-dane-potwierdzenie-btn-ok`, 608, `onclick="window.danePotwierdzModal()"`)
- Zamykanie: klik w tło (overlay), Escape, przycisk Anuluj — wołają `daneZamknijModalPotwierdzenie()` (statystyki.js:1479) lub `daneZamknijModalKoleja()` (statystyki.js:1405).

### Inne modale
- `#modal-info` (ui.js:4/5) — uniwersalny info-modal.
- `#modal-zoom-zdjecia` (zoom.js:11/25) — pinch/pan.
- Modułowe modale: grafik, tps, sprzatanie, planogramy, liczenie, premia, marketing, misje, wiadomosci, notatki — każdy w swoim module, struktura analogiczna.

---

## Cache-bust wersje skryptów (index.html)

| Plik | Wersja (linia) |
|------|----------------|
| config.js | `v=20261130a` (1864) |
| firebase.js | `v=20261208a` (1887) |
| native.js | `v=20261130a` (1891) |
| utils.js | `v=20261202a` (1893) |
| storage-stats.js | `v=20261203a` (1894) |
| ui.js | `v=20261204a` (1895) |
| settings.js | `v=20261203a` (1897) |
| **router.js** | **`v=20261210a` (1898)** |
| grafik.js | `v=20261203a` (1899) |
| grafik-druk.js | `v=20261129a` (1900) |
| grafik-obecnosc.js | `v=20261203a` (1901) |
| tps.js | `v=20261202a` (1902) |
| premia.js | `v=20261203a` (1903) |
| pracownicy.js | `v=20261203a` (1904) |
| **wiadomosci.js** | **`v=20261210b` (1905)** |
| marketing.js | `v=20261129b` (1906) |
| finanse.js | `v=20261203b` (1907) |
| **statystyki.js** | **`v=20261215g` (1908)** |
| misje.js | `v=20261203a` (1909) |
| planogramy.js | `v=20261215h` (1910) |
| aparat.js | `v=20261215b` (1911) |
| sprzatanie.js | `v=20261202c` (1912) |
| liczenie.js | (bez wersji) (1913) |
| raporty.js | `v=20261203a` (1914) |
| sprzedaz.js | `v=20261202a` (1915) |
| **notatki.js** | **`v=20261210d` (1916)** |
| **deep-link.js (NOWY, Etap 1)** | **`v=20261210d` (1918)** |
| push.js | `v=20261130c` (1919) |
| czas-blokady.js | `v=20261201` (1920) |
| tutorial.js | `v=20261205a` (1921) |
| auth.js | `v=20261207a` (1922) |

Bez `?v=`: state.js (1888), `js/vendor/capacitor-native.js` (1890), zoom.js (1896). **Zmień wersję przy każdej zmianie logiki**, inaczej Service Worker (sw.js:7, `spapp-shell-v31`) serwuje starą wersję z cache.

---

## Pułapki UI

1. **Przycisk zamknięcia modala Dane** (index.html:591) woła `daneZamknijModalKoleja()` — to alias `daneZamknijModalKolecja` (statystyki.js:1405). Nie zmieniaj na `daneZamknijModalKolecja` bez aktualizacji obu miejsc.
2. **Błędy modala kolekcji** idą do `modal-dane-kolekcja-blad` (index.html:586, `aria-live="polite"`), **nie** do `dane-results`.
3. **Modal potwierdzenia** ma trzy tryby: `rekord` (proste potwierdzenie), `wszystkie` (wymaga wpisania nazwy kolekcji), `wszystkie-final` (bez walidacji, tylko potwierdzenie). Walidacja w `danePotwierdzModal` (statystyki.js:1489–1517).
4. **Cache-bust** — zmień `v=YYYYMMDDx` przy każdej zmianie; SW cacheuje `index.html` jako `./index.html` (sw.js:8).
5. **`www/` nie jest śledzone** — `www/js/modules/statystyki.js` leży na dysku (gitignore), mapa traktuje tylko `js/modules/statystyki.js` jako źródło.