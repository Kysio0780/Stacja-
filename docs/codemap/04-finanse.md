# 04-finanse.md — moduł Finanse (tylko admin)

Data: 2026-12-02 00:05 (Europe/Warsaw). HEAD `main`: `a407d1afe432ad1efb1215d7e2cb60fb8cc6adbd`.
Plik: `js/modules/finanse.js`. Zakładki: prognoza / rozliczenie / budżet (`przelaczTabFinanse` 896; widoki `#finanse-view-*`, index.html:1611+).

## Rozliczenie wynagrodzeń

- `zaladujFinanseRozliczenie` (485); `finPobierzRozliczenie` (431, dokument `finanse_rozliczenie/{rok-miesiac}`); domyślne podstawa/stawka z Pracowników zapisywane przy pierwszym wyświetleniu miesiąca (`finZapiszDomyslneRozliczenie` 440) — późniejsze zmiany nie nadpisują.
- Pre-pass: `przygotujUop` (528) / `przygotujUz` (537) → `wierszeUop`/`wierszeUz` (548–549) i sumy startowe (550–559) — sumy przy renderze; po każdej zmianie pola przelicza `przeliczRozliczenie` (642).
- **Przeliczanie na żywo:** `przeliczRozliczenie(miesiac)` (642–714) — jedno źródło prawdy: czyta AKTUALNE wartości pól DOM z clampem ≥ 0 (`Math.max(0, finLiczba(...))` — ujemny wpis nigdy nie trafia do sum), przelicza wiersze pracowników (`.fin-w-premia`/`.fin-w-suma`), sumy `SUMA UoP`/`SUMA UZ`, „Wynagrodzenia suma” (Total/Bilans), „Premia suma” (P1/P2/Różnica) i nagłówek miesiąca; podmienia tylko komórki `[data-klucz]` w miejscu — bez zapisu, bez przeładowania, bez utraty fokusu. Pola: `oninput` = przelicz (520), `onchange` = normalizacja pola `finNormalizujPole` + zapis do Firestore (521, kontrakt dokument-per-miesiąc bez zmian), `Enter` = normalizacja + zapis + przeliczenie bez zgubienia fokusu (522); `finNormalizujPole` (716) — ujemny wpis zamieniany w polu na 0 (finWartoscPola → puste), `zapiszFinanseRozliczenie` (722) po zapisie woła `przeliczRozliczenie` (729).
- `finWynagrodzeniePracownika` (456–466): UoP `suma = podstawa + premia`; UZ `suma = stawka × godziny + premia`; premia = P1 + P2.
- Koszt pracodawcy: `FIN_KOSZTY_PRACODAWCY = 1.2048` (448, UoP; z arkusza Premie2026).
- **Bilans (wariant 2, potwierdzony przez użytkownika):**
  - `wynagrodzeniaBezPremii = (sumaUop − sumaPremiiUop) × 1,2048 + (sumaUz − sumaPremiiUz)` (562)
  - `bilans = (prowizjaPodstawowa + premiaPrognozy) − (wynagrodzeniaBezPremii + premiaP1 + premiaP2)` (563)
  - Nagłówek miesiąca: „Miesiąc X / R — bilans Y zł” (567) zamiast „pula premii”.
- Wiersze sum: `SUMA UoP` (580–582) i `SUMA UZ` (597–599) pokazują P1, P2 i „Premia razem”.

## Tabelka „Premia suma"

- `premiaP1 = sumaP1Uop × 1,2048 + sumaP1Uz` (555); `premiaP2` analogicznie (556); `roznicaPremii = premiaPrognozy − (premiaP1 + premiaP2)` (557).
- Tabela (613–623): kolumny Premia uzyskana | P1 | P2 | Różnica; renderowana pod „Wynagrodzenia suma” (567–582: UoP z kosztami / UZ / Total / Bilans).
- Wartości kontrolne (UoP podstawa 4000, P1 500, P2 300; UZ 3000, P1 200, P2 100; prowizja 0; premiaPrognozy 0): wynagrodzeniaBezPremii 7819,20; P1 802,40; P2 461,44; bilans −9083,04; Różnica −1263,84.

## Prognoza premii

- `zaladujFinansePrognoza` (272); `finPobierzDanePrognozy` (190, cache per rok); parametry: próg/stawka per kategoria (kawa/hd/sklep, `FIN_KATEGORIE` 8), prowizja podstawowa.
- `finObliczMiesiac` (254): prognoza = wykonanie/plan × dni/dzień; premia od nadwyżki ponad próg; dzień graniczny = data ostatniego raportu ze Sprzedaży (`finDataOstatniegoRaportu`).
- Zapis: `zapiszFinansePrognoza` (386), `zapiszFinanseParametr` (396), `zapiszFinanseProwizjePodstawowa` (406); `finPobierzZeSprzedazy` (415) czyści ręczne dane i pobiera ze `sprzedaz`.
- Edycja pól: `onfocus="this.select()"`, zapis bez odświeżania widoku.

## Budżet

- `zaladujFinanseBudzet` (787); `finPobierzBudzet` (644, dokumenty `finanse_budzet/{rok-miesiac}`); kolumny edytowalne (`finanse_budzet/{rok}-kolumny`, `finPobierzKolumnyBudzetu` 660).
- Domyślny okres „rok” — inicjalizacja ustawia `#finanse-bud-okres` = „rok” (926–933) i ukrywa miesiąc/kwartał/od–do; użytkownik może zmienić.
- „Zostaje” = przychód − koszty; klik pola kosztu = oznaczenie jako poniesione (`finOznaczOplacone`, `oplacone` w dokumencie).

## Dane i CSS

- Firestore: `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `sprzedaz`, `grafiki`, `uzytkownicy`.
- CSS: `09-modules-misc.css` (136+); kontrolki okresu `.finanse-okres-*`.
- Zapisywane pola tekstowe: `finWartoscPola` (92) zwraca `''` przy 0 — pole z wartością jest pre-selectowane (`onfocus="this.select()"`), zapis nie odświeża widoku.
