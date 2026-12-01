# 04-finanse.md — moduł Finanse (tylko admin)

Data: 2026-12-01 23:55 (Europe/Warsaw). HEAD `main`: `2c9c7232a23efd09dcb98b4d3e48c2df63484934`.
Plik: `js/modules/finanse.js`. Zakładki: prognoza / rozliczenie / budżet (`przelaczTabFinanse` 894; widoki `#finanse-view-*`, index.html:1611+).

## Rozliczenie wynagrodzeń

- `zaladujFinanseRozliczenie` (485); `finPobierzRozliczenie` (420, dokument `finanse_rozliczenie/{rok-miesiac}`); domyślne podstawa/stawka z Pracowników zapisywane przy pierwszym wyświetleniu miesiąca (`finZapiszDomyslneRozliczenie` 441) — późniejsze zmiany nie nadpisują.
- Pre-pass: `przygotujUop` (522) / `przygotujUz` (530) → `wierszeUop`/`wierszeUz` (541–542) i sumy (543–552: `sumaPodstawUop`, `sumaP1Uop`, `sumaP2Uop`, `sumaPremiiUop`, `sumaUop`, `sumaP1Uz`, `sumaP2Uz`, `sumaPremiiUz`, `sumaUz`).
- `finWynagrodzeniePracownika` (445–453): UoP `suma = podstawa + premia`; UZ `suma = stawka × godziny + premia`; premia = P1 + P2.
- Koszt pracodawcy: `FIN_KOSZTY_PRACODAWCY = 1.2048` (UoP; z arkusza Premie2026).
- **Bilans (wariant 2, potwierdzony przez użytkownika):**
  - `wynagrodzeniaBezPremii = (sumaUop − sumaPremiiUop) × 1,2048 + (sumaUz − sumaPremiiUz)` (562)
  - `bilans = (prowizjaPodstawowa + premiaPrognozy) − (wynagrodzeniaBezPremii + premiaP1 + premiaP2)` (563)
  - Nagłówek miesiąca: „Miesiąc X / R — bilans Y zł” (566) zamiast „pula premii”.
- Wiersze sum: `SUMA UoP` (575–576) i `SUMA UZ` (592–593) pokazują P1, P2 i „Premia razem”.

## Tabelka „Premia suma"

- `premiaP1 = sumaP1Uop × 1,2048 + sumaP1Uz` (609); `premiaP2` analogicznie (610); `roznicaPremii = premiaPrognozy − (premiaP1 + premiaP2)` (611).
- Tabela (612–620): kolumny Premia uzyskana | P1 | P2 | Różnica; renderowana pod „Wynagrodzenia suma” (568–580: UoP z kosztami / UZ / Total / Bilans).
- Wartości kontrolne (UoP podstawa 4000, P1 500, P2 300; UZ 3000, P1 200, P2 100; prowizja 0; premiaPrognozy 0): wynagrodzeniaBezPremii 7819,20; P1 802,40; P2 461,44; bilans −9083,04; Różnica −1263,84.

## Prognoza premii

- `zaladujFinansePrognoza` (272); `finPobierzDanePrognozy` (247, cache per rok); parametry: próg/stawka per kategoria (kawa/hd/sklep, `FIN_KATEGORIE` 9), prowizja podstawowa.
- `finObliczMiesiac` (331): prognoza = wykonanie/plan × dni/dzień; premia od nadwyżki ponad próg; dzień graniczny = data ostatniego raportu ze Sprzedaży (`finDataOstatniegoRaportu`).
- Zapis: `zapiszFinansePrognoza` (386), `zapiszFinanseParametr` (397), `zapiszFinanseProwizjePodstawowa` (408); `finPobierzZeSprzedazy` (415) czyści ręczne dane i pobiera ze `sprzedaz`.
- Edycja pól: `onfocus="this.select()"`, zapis bez odświeżania widoku.

## Budżet

- `zaladujFinanseBudzet` (785); `finPobierzBudzet` (722, dokumenty `finanse_budzet/{rok-miesiac}`); kolumny edytowalne (`finanse_budzet/{rok}-kolumny`, `finPobierzKolumnyBudzetu` 740).
- Domyślny okres „rok” — inicjalizacja ustawia `#finanse-bud-okres` = „rok” (926–933) i ukrywa miesiąc/kwartał/od–do; użytkownik może zmienić.
- „Zostaje” = przychód − koszty; klik pola kosztu = oznaczenie jako poniesione (`finOznaczOplacone`, `oplacone` w dokumencie).

## Dane i CSS

- Firestore: `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `sprzedaz`, `grafiki`, `uzytkownicy`.
- CSS: `09-modules-misc.css` (136+); kontrolki okresu `.finanse-okres-*`.
- Zapisywane pola tekstowe: `finWartoscPola` (75) zwraca `''` przy 0 — pole z wartością jest pre-selectowane (`onfocus="this.select()"`), zapis nie odświeża widoku.
