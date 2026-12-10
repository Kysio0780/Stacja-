# 03-ui-header.md — UI, nagłówek, modale, nawigacja

Data: 2026-12-10 (Europe/Warsaw). HEAD `main`: `5dab323` (SHA kodu: statystyki.js +436 linii, modal-dane-potwierdzenie zastępuje confirm/prompt, szacunki rozmiaru, cache-bust 20261215g, testy klient 29/128 + serwer 45/396, QA_FUNCTIONS_OK).

---

## Nagłówek i nawigacja (`index.html`)

### Struktura górna (linie 1–60)
- `<header>` z logo, tytułem, przełącznikiem motywu (`#theme-toggle` 18), kafelkami menu (`#menu-tiles` 33–55).
- Menu: kafelki są `<button role="menuitem">` z `data-modul` (np. `grafik`, `sprzedaz`, `dane`). Router (`router.js:109`) obsługuje klik przez `window.otworzModul(nazwa)`.
- Wylogowanie: `#wyloguj-btn` (56) → `auth.js:wyloguj()`.

### Widoki modułów (`modul-*`)
Każdy moduł ma sekcję `<section id="modul-<nazwa>" class="modul-hidden">`. Router pokazuje jedną, ukrywa resztę (`router.js:5–29`).

---

## Modale (w `index.html`, style w `css/08-modals-zoom-gallery.css`)

### Modal Dane (`#modul-dane`, linie 533–597)
- Tabela grup kolekcji (`#dane-tabela` 545) + sekcja UID użytkowników (nowa, 567–575):
  - Nagłówek: `<button id="dane-uzytkownicy-naglowek" class="dane-grupa-header" role="button" tabindex="0" aria-expanded="false" aria-controls="dane-uzytkownicy-panel" onclick="window.danePrzelaczUzytkownicy()">` (567–568)
  - Licznik: `UID użytkowników (<span id="dane-uzytkownicy-licznik">0</span>)` (570)
  - Panel: `<div id="dane-uzytkownicy-panel" style="display:none;">` (573) z `#dane-uzytkownicy-lista` (574) i `#dane-uzytkownicy-blad` (575)
- Modal kolekcji (`#modal-dane-kolekcja`, 578–592):
  - Nagłówek z przyciskiem zamknięcia: `<button onclick="window.daneZamknijModalKoleja()">` (568 w index.html → woła `daneZamknijModalKoleja()` z statystyki.js:1405)
  - Błędy: `#modal-dane-kolekcja-blad` (586) — `aria-live="polite"`, wewnątrz modala (nie `dane-results`)
  - Lista rekordów: `#modal-dane-rekordy` (588), paginacja `#modal-dane-paginacja` (590)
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
| config.js | `v=20261130a` (1858) |
| firebase.js | `v=20261208a` (1881) |
| utils.js | `v=20261202a` (1887) |
| storage-stats.js | `v=20261203a` (1888) |
| ui.js | `v=20261204a` (1889) |
| settings.js | `v=20261203a` (1891) |
| router.js | `v=20261207a` (1892) |
| grafik.js | `v=20261203a` (1893) |
| grafik-druk.js | `v=20261129a` (1894) |
| grafik-obecnosc.js | `v=20261203a` (1895) |
| tps.js | `v=20261202a` (1896) |
| premia.js | `v=20261203a` (1897) |
| pracownicy.js | `v=20261203a` (1898) |
| wiadomosci.js | `v=20261208c` (1899) |
| marketing.js | `v=20261129b` (1900) |
| finanse.js | `v=20261203b` (1901) |
| **statystyki.js** | **`v=20261215g` (1902)** |
| misje.js | `v=20261203a` (1903) |
| planogramy.js | `v=20261129c` (1904) |
| aparat.js | `v=20261215b` (1905) |
| sprzatanie.js | `v=20261202c` (1906) |
| liczenie.js | (bez wersji) (1907) |
| raporty.js | `v=20261203a` (1908) |
| sprzedaz.js | `v=20261202a` (1909) |
| notatki.js | `v=20261204e` (1910) |
| push.js | `v=20261130c` (1911) |
| czas-blokady.js | `v=20261201` (1912) |
| tutorial.js | `v=20261205a` (1913) |
| auth.js | `v=20261207a` (1914) |

**Zmień wersję przy każdej zmianie logiki**, inaczej Service Worker (sw.js:7, `spapp-shell-v30`) serwuje starą wersję z cache.

---

## Pułapki UI

1. **Przycisk zamknięcia modala Dane** (index.html:568) woła `daneZamknijModalKoleja()` — to alias `daneZamknijModalKolecja` (statystyki.js:1405). Nie zmieniaj na `daneZamknijModalKolecja` bez aktualizacji obu miejsc.
2. **Błędy modala kolekcji** idą do `modal-dane-kolekcja-blad` (index.html:586, `aria-live="polite"`), **nie** do `dane-results`.
3. **Modal potwierdzenia** ma trzy tryby: `rekord` (proste potwierdzenie), `wszystkie` (wymaga wpisania nazwy kolekcji), `wszystkie-final` (bez walidacji, tylko potwierdzenie). Walidacja w `danePotwierdzModal` (statystyki.js:1489–1517).
4. **Cache-bust** — zmień `v=YYYYMMDDx` przy każdej zmianie; SW cacheuje `index.html` jako `./index.html` (sw.js:8).
5. **`www/` nie jest śledzone** — `www/js/modules/statystyki.js` leży na dysku (gitignore), mapa traktuje tylko `js/modules/statystyki.js` jako źródło.