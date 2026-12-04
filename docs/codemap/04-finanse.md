# 04-finanse.md — moduł Finanse (tylko admin)

Data: 2026-12-04 20:10 (Europe/Warsaw). HEAD `main`: `d940b9a379eb422b5d0974483ad2ebad03f88ac9`.
Plik: `js/modules/finanse.js`. Zakładki: prognoza / rozliczenie / budżet (`przelaczTabFinanse` 1091; widoki `#finanse-view-*`, index.html:1632+).

## Rozliczenie wynagrodzeń

- `zaladujFinanseRozliczenie` (492); `finPobierzRozliczenie` (431, dokument `finanse_rozliczenie/{rok-miesiac}`); domyślne podstawa/stawka z Pracowników zapisywane przy pierwszym wyświetleniu miesiąca (`finZapiszDomyslneRozliczenie` 443, `async`: JEDEN `await setDoc(..., {merge:true})` na dokument miesiąca w `try/catch` → `true/false`; wartości zbierane per miesiąc w `domyslneMiesiaca` (538–539) i `domyslneMiesiecy` (521), zapisywane po renderze (650–657) — max jeden zapis na miesiąc, przy `false` jeden `alert`) — późniejsze zmiany nie nadpisują.
- Pre-pass: `przygotujUop` (540) / `przygotujUz` (548) → `wierszeUop`/`wierszeUz` (559–560) i sumy startowe (562–570) — sumy przy renderze; po każdej zmianie pola przelicza `przeliczRozliczenie` (666).
- Zapis: `zapiszFinanseRozliczenie` (678) — `writeBatch` partiami po 500 (wiersze + dokument miesiąca + `finanse_podsumowanie/{rok}`), błąd tylko `console.warn` (brak rollback UI).
- Podsumowanie roczne: `finanse_podsumowanie/{rok}` (pole `miesiace` = mapa miesiąc → {brutto, netto, premia, dodatki}); render w zakładce Prognoza (1000–1030).

## Prognoza (zakładka)

- `zaladujFinansePrognoza` (980); pobiera `sprzedaz` (rok), `finanse_rozliczenie/*` (rok), `finanse_podsumowanie/{rok}`, `premie_statusy/*` (rok), `premie_dodatkowe/*` (rok).
- Oblicza: planowany brutto/netto per miesiąc, premia szacunkowa (z `premie_pule` + warunków), sugerowana baza/stawka na kolejny miesiąc.
- Wykres: `narysujWykresFinansowy` (1050, Chart.js) — dane z `sprzedaz` + `finanse_rozliczenie`.

## Budżet (zakładka)

- `zaladujFinanseBudzet` (1120); dokument `finanse_budzet/{rok}` (pola: `planowane`, `wydatki` kategorie).
- Edycja inline w tabeli; `zapiszFinanseBudzet` (1180) — `setDoc(..., {merge:true})`.

## Firestore

- Kolekcje: `finanse_rozliczenie` (dokument per miesiąc), `finanse_podsumowanie` (dokument per rok), `finanse_budzet` (dokument per rok), `sprzedaz`, `premie_pule`, `premie_statusy`, `premie_dodatkowe`, `uzytkownicy`.
- Uprawnienia: **tylko admin** (`firestore.rules`: `finanse_*` match = read/write admin).

## CSS

- `05-tables.css`, `07-components.css`, `09-modules-misc.css` (finanse-specyficzne od 120).

## Pułapka

- `finZapiszDomyslneRozliczenie` robi merge na dokumencie miesiąca — jeśli dokument już istnieje (np. ręcznie utworzony), **nie nadpisze** istniejących pól `domyslnePodstawa`/`domyslneStawka`. Trzeba czyścić dokument lub pisać bez merge.
