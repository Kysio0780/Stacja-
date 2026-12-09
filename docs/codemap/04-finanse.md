# 04-finanse.md — moduł Finanse (tylko admin)

Data: 2026-12-09 (Europe/Warsaw). HEAD `main`: `389f3da` (SHA kodu: feat(admin) Dane — przebudowany moduł (getAdminDataSummary, lista grup, modal rekordów), usunięty hasDateSupport z startAdminDataDeleteAll, podglądy zdjęć (aparat.js), nowe CSS .dane-grupa*, .dane-kol-row, .dane-rekord-modal, .zdjecie-podglad, .zdjecie-licznik, .zdjecie-usun + cache-bust 20261215b; hotfix: zliczDokumenty wyciąga pierwszą skończoną liczbę z Object.values(snap.data()), obsługuje kształty { count: N }, { innyAlias: N }, { value: N }, { count: { value: N } }, diagnostyka raz na wywołanie; getAdminDataSummary zbiera diagnostykę per kolekcja, loguje raz; testy 35/342).

Plik: `js/modules/finanse.js` (1130 linii). Zakładki: prognoza / rozliczenie / budżet — `window.przelaczTabFinanse` (1091) przełącza `#finanse-view-prognoza` (index.html:1655), `#finanse-view-rozliczenie` (1660), `#finanse-view-budzet` (1665) i woła odpowiedni `zaladuj*`.

Stałe: `FIN_KATEGORIE` (8–12: kawa, hd, sklep), `FIN_KOSZTY` (14–30: VAT, PIT4/5, wynagrodzenia, ZUS, leasing, …), kolekcje `finanse_prognoza` (32), `finanse_rozliczenie` (33), `finanse_budzet` (34).

Okresy: `finPobierzOkres` (117), `finPobierzOkresPrognozy` (138), `finZmienOkresWidoku` (142), `window.zmienOkresFinanse` (150), `window.zmienOkresFinanseRozliczenie` (151), `window.zmienOkresFinanseBudzet` (152), kontrolki buduje `finWbudujKontrolkiOkresu` (155) na `DOMContentLoaded` (1102–1110).

## Prognoza premii (zakładka)

- `window.zaladujFinansePrognoza` (272) → `finPobierzDanePrognozy` (190): jedno `Promise.all` — `finanse_prognoza/{rok}` (197, nadpisania admina), `plany_miesieczne` (198), `sprzedaz` (199); cache roczny `finansePrognozaCache` (38), dzień graniczny z ostatniego raportu sprzedaży (208–212).
- `finObliczMiesiac` (254–267): prognoza = wykonanie/plan/dzień × dni, próg `prog`, premia od nadwyżki ponad próg × `stawka`.
- Zapis: `window.zapiszFinansePrognoza` (386, `setDoc(finanse_prognoza/{rok}, {merge:true})`), `window.zapiszFinanseParametr` (396), `window.zapiszFinanseProwizjePodstawowa` (406), `window.finPobierzZeSprzedazy` (415).

## Rozliczenie wynagrodzeń

- `window.zaladujFinanseRozliczenie` (492): `Promise.all` — `finPobierzRozliczenie` (431) per miesiąc, `pobierzListePracownikow`, prognoza roku, `grafiki/{rok-MM}` (503–505); podział UoP / zlecenie przez `finCzyZlecenie` (458, pole `umowa`).
- Domyślne podstawy/stawki z Pracowników: `finZapiszDomyslneRozliczenie` (443) — jeden `setDoc({merge:true})` na dokument miesiąca; wartości zbierane w `domyslneMiesiaca` (538–539) / `domyslneMiesiaca` (521), zapisywane po renderze (646–657), przy `false` jeden `alert`. Koszty pracodawcy UoP: `FIN_KOSZTY_PRACODAWCY` (455 = 1,2048).
- Pre-pass wierszy: `przygotujUop` (540) / `przygotujUz` (548) → `wierszeUop`/`wierszeUz` (559–560), sumy startowe (562–570); `finWynagrodzeniePracownika` (463), `finGodzinyZGrafiku` (478).
- Po zmianie pola: `window.przeliczRozliczenie` (666). Zapis pola: `window.zapiszFinanseRozliczenie` (747) — `setDoc(finanse_rozliczenie/{rok-MM}, {pracownicy:{id:{pole}}}, {merge:true}` na jedno pole, bez batcha; błąd = `alert` (`finNormalizujPole` 743).

## Analiza budżetu (zakładka)

- `window.zaladujFinanseBudzet` (903) → `finPobierzBudzet` (760): 12 dokumentów `finanse_budzet/{rok}-{MM}`.
- Kolumny budżetu to ustawienie roczne w `finanse_budzet/{rok}-kolumny` (`FIN_KOLUMNY_BUDZETU` 35): `finDomyslneKolumnyBudzetu` (769), `finPobierzKolumnyBudzetu` (776), `finZapiszKolumnyBudzetu` (793); edycja: `window.finDodajKolumny` (821), modal `otworzModalFinKolumny` (834) / `zamknijModalFinKolumny` (843) / `zapiszModalFinKolumny` (847), `window.finUsunKolumny` (854), `window.finPrzesunKolumny` (867).
- Zapis wartości: `window.zapiszFinanseBudzet` (1079, `setDoc(..., {merge:true})` na miesiąc, potem `window.przeliczBudzet` 1011); `window.finOznaczOplacone` (886). Stare dane z polem `przychod` czyta `finPrzychodZBudzetu` (801).

## Powiązanie z narzędziem admina Dane

- `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet` nie mają potwierdzonej daty biznesowej w zapisie (tylko ID okresu/`updatedAt`), wczyt w narzędziu Dane są widoczne, ale `dateSupported = false` — nie można ich usunąć operacji zakresowych (fail-closed). Reguły dat: `functions/src/admin-dane.js` (`KATALOG_KOLEKCJI`).

## Firestore

- Kolekcje: `finanse_prognoza` (dokument per rok), `finanse_rozliczenie` (per `rok-MM`), `finanse_budzet` (per `rok-MM` + `rok-kolumny`), dodatkowo `plany_miesieczne`, `sprzedaz`, `grafiki`, `uzytkownicy`.
- Uprawnienia: UI chowa moduł przed nie-adminami (router `#finanse` 98–101), ale reguły nie mają osobnego matcha — `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet` są w `kolekcjaAplikacji` (`firestore.rules:44–46`), więc czyta i pisze każdy zalogowany. Nie traktuj ukrycia kafelka jako zabezpieczenia.

## CSS

- `05-tables.css`, `07-components.css`, `09-modules-misc.css` (finanse od 136: `.finanse-okresy`, `.finanse-tabs`, `.finanse-panel`).

## Pułapka

- `finZapiszDomyslneRozliczenie` robi merge na dokumencie miesiąca — jeśli dokument już istnieje, **nie nadpisze** istniejących `podstawa`/`stawka`. Zmiana danych pracownika działa tylko na przyszłe miesiące; korekta wymaga ręcznej edycji w tabeli rozliczenia.