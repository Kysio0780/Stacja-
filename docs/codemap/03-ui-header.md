# 03-ui-header.md — UI, nagłówek, modale, nawigacja

Data: 2026-12-14 (Europe/Warsaw). HEAD `main`: `20e36db` (SHA kodu: feat(wiadomosci): linijka uczestnikow i statusu na kafelkach rozmow - wiadomosci.js wspolne htmlUczestnikowWiadomosci/kolorUczestnika (trojstan), index.html wiadomosci.js?v=20261214a, css 09-modules-misc.css?v=20261214c).

---

## Nagłówek i nawigacja (`index.html`)

### Struktura górna (linie 1–70, 172–232)
- `<head>` (3–31): meta PWA (5–9), fonty Google (13–15), biblioteki PDF (16–19: html2pdf CDN, `jspdf`, `html2canvas`), CSS (20–30).
- Sprite ikon SVG (34–69): symbole `bi-*` (przyciski) i `ti-*` (kafle), używane przez `<use href="#bi-...">`.
- Motyw: `#wybor-motywu-dd` (173) → `window.zmienMotyw(this.value)`; wylogowanie: przycisk z `window.wyloguj()` (226).
- Kafelki menu: `#menu-tiles` (232, `data-widok`), badge'y kafli: `#tpsy-badge` (250), `#planogramy-badge` (259), `#grafik-badge` (268), `#wiadomosci-badge` (273), `#misje-badge` (278), `#marketing-badge` (283), `#pracownicy-badge` (288).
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
  - Przycisk zamknięcia: `<button onclick="window.daneZamknijModalKoleja()">` (591 → woła `daneZamknijModalKoleja()` z statystyki.js:1409)
  - Błędy: `#modal-dane-kolekcja-blad` (586) — `aria-live="polite"`, wewnątrz modala (nie `dane-results`)
  - Lista rekordów: `#modal-dane-kolekcja-lista` (587), dalsze strony `#modal-dane-kolekcja-more` (588), akcje `#modal-dane-kolekcja-akcje` (589)
  - Przyciski: Usuń rekord, Usuń wszystkie (otwierają modal potwierdzenia)
- **Nowy modal potwierdzenia** (`#modal-dane-potwierdzenie`, 597–608):
  - Tytuł: `#modal-dane-potwierdzenie-tytul` (599)
  - Treść: `#modal-dane-potwierdzenie-tresc` (600)
  - Pole input (dla trybu `wszystkie`): `#modal-dane-potwierdzenie-input` (601–604), `#dane-potwierdzenie-input-pole` (603)
  - Błędy: `#modal-dane-potwierdzenie-blad` (605) — `aria-live="polite"`
  - Przyciski: Anuluj (`.btn-neutral`), Potwierdź (`#modal-dane-potwierdzenie-btn-ok`, 608, `onclick="window.danePotwierdzModal()"`)
- Zamykanie: klik w tło (overlay), Escape, przycisk Anuluj — wołają `daneZamknijModalPotwierdzenie()` (statystyki.js:1483) lub `daneZamknijModalKoleja()` (statystyki.js:1409).

### Inne modale
- `#modal-info-app` (ui.js:4/5) — uniwersalny info-modal.
- `#modal-zoom-zdjecia` (zoom.js:11/25) — pinch/pan.
- Modułowe modale: grafik, tps, sprzatanie, planogramy, liczenie, premia, marketing, misje, wiadomosci, notatki — każdy w swoim module, struktura analogiczna.

---

## Cache-bust wersje skryptów (index.html)

| Plik | Wersja (linia) |
|------|----------------|
| config.js | `v=20261130a` (1876) |
| firebase.js | `v=20261208a` (1899) |
| native.js | `v=20261130a` (1903) |
| **utils.js** | **`v=20261211a` (1905)** |
| storage-stats.js | `v=20261203a` (1906) |
| ui.js | `v=20261211d` (1907) |
| settings.js | `v=20261203a` (1909) |
| **router.js** | **`v=20261210a` (1910)** |
| grafik.js | `v=20261203a` (1911) |
| grafik-druk.js | `v=20261129a` (1912) |
| grafik-obecnosc.js | `v=20261203a` (1913) |
| tps.js | `v=20261202a` (1914) |
| premia.js | `v=20261203a` (1915) |
| pracownicy.js | `v=20261203a` (1916) |
| **wiadomosci.js** | **`v=20261214a` (1917)** |
| marketing.js | `v=20261129b` (1918) |
| finanse.js | `v=20261203b` (1919) |
| **statystyki.js** | **`v=20261215h` (1920)** |
| **misje.js** | **`v=20261211a` (1921)** |
| planogramy.js | `v=20261215h` (1922) |
| aparat.js | `v=20261215b` (1923) |
| sprzatanie.js | `v=20261202c` (1924) |
| liczenie.js | `v=20261214a` (1925) |
| raporty.js | `v=20261203a` (1926) |
| sprzedaz.js | `v=20261202a` (1927) |
| **notatki.js** | **`v=20261210d` (1928)** |
| **deep-link.js (NOWY, Etap 1)** | **`v=20261210d` (1930)** |
| push.js | `v=20261130c` (1931) |
| czas-blokady.js | `v=20261201` (1932) |
| tutorial.js | `v=20261205a` (1933) |
| auth.js | `v=20261207a` (1934) |

Bez `?v=`: state.js (1900), `js/vendor/capacitor-native.js` (1902), zoom.js (1908). **Zmień wersję przy każdej zmianie logiki**, inaczej Service Worker (sw.js:7, `spapp-shell-v31`) serwuje starą wersję z cache.

---

## Pułapki UI

1. **Przycisk zamknięcia modala Dane** (index.html:591) woła `daneZamknijModalKoleja()` — to alias `daneZamknijModalKolecja` (statystyki.js:1409). Nie zmieniaj na `daneZamknijModalKolecja` bez aktualizacji obu miejsc.
2. **Błędy modala kolekcji** idą do `modal-dane-kolekcja-blad` (index.html:586, `aria-live="polite"`), **nie** do `dane-results`.
3. **Modal potwierdzenia** ma trzy tryby: `rekord` (proste potwierdzenie), `wszystkie` (wymaga wpisania nazwy kolekcji), `wszystkie-final` (bez walidacji, tylko potwierdzenie). Walidacja w `danePotwierdzModal` (statystyki.js:1489–1517).
4. **Cache-bust** — zmień `v=YYYYMMDDx` przy każdej zmianie; SW cacheuje `index.html` jako `./index.html` (sw.js:8).
5. **`www/` nie jest śledzone** — `www/js/modules/statystyki.js` leży na dysku (gitignore), mapa traktuje tylko `js/modules/statystyki.js` jako źródło.
