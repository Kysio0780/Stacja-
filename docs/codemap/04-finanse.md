# 04-finanse.md — moduł Finanse (tylko admin)

Data: 2026-12-03 (push pakietu wydajnosciowego; linie aktualne). HEAD `main`: `33f8fd84c528b8de4df1a6452c38214280a78fa8`.
Plik: `js/modules/finanse.js`. Zakładki: prognoza / rozliczenie / budżet (`przelaczTabFinanse` 1091; widoki `#finanse-view-*`, index.html:1611+).

## Rozliczenie wynagrodzeń

- `zaladujFinanseRozliczenie` (492); `finPobierzRozliczenie` (431, dokument `finanse_rozliczenie/{rok-miesiac}`); domyślne podstawa/stawka z Pracowników zapisywane przy pierwszym wyświetleniu miesiąca (`finZapiszDomyslneRozliczenie` 443, `async`: JEDEN `await setDoc(..., {merge:true})` na dokument miesiąca w `try/catch` → `true/false`; wartości zbierane per miesiąc w `domyslneMiesiaca` (538–539) i `domyslneMiesiecy` (521), zapisywane po renderze (650–657) — max jeden zapis na miesiąc, przy `false` jeden `alert`) — późniejsze zmiany nie nadpisują.
- Pre-pass: `przygotujUop` (540) / `przygotujUz` (548) → `wierszeUop`/`wierszeUz` (559–560) i sumy startowe (562–570) — sumy przy renderze; po każdej zmianie pola przelicza `przeliczRozliczenie` (666).
- **Przeliczanie na żywo:** `przeliczRozliczenie(miesiac)` (666–739) — jedno źródło prawdy: czyta AKTUALNE wartości pól DOM z clampem ≥ 0 (`Math.max(0, finLiczba(...))` — ujemny wpis nigdy nie trafia do sum), przelicza wiersze pracowników (`.fin-w-premia`/`.fin-w-suma`), sumy `SUMA UoP`/`SUMA UZ`, „Wynagrodzenia suma” (Total/Bilans), „Premia suma” (P1/P2/Różnica) i nagłówek miesiąca; podmienia tylko komórki `[data-klucz]` w miejscu — bez zapisu, bez przeładowania, bez utraty fokusu. Pola: `oninput` = przelicz (532), `onchange` = normalizacja pola `finNormalizujPole` + zapis do Firestore (533, kontrakt dokument-per-miesiąc bez zmian), `Enter` = normalizacja + zapis + przeliczenie bez zgubienia fokusu (534); `finNormalizujPole` (743) — ujemny wpis zamieniany w polu na 0 (finWartoscPola → puste), `zapiszFinanseRozliczenie` (747, `await setDoc` w `try/catch`, przy błędzie `alert` i brak przeliczenia) po zapisie woła `przeliczRozliczenie` (754).
- `finWynagrodzeniePracownika` (463–473): UoP `suma = podstawa + premia`; UZ `suma = stawka × godziny + premia`; premia = P1 + P2.
- Koszt pracodawcy: `FIN_KOSZTY_PRACODAWCY = 1.2048` (455, UoP; z arkusza Premie2026).
- **Bilans (wariant 2, potwierdzony przez użytkownika):**
  - `wynagrodzeniaBezPremii = (sumaUop − sumaPremiiUop) × 1,2048 + (sumaUz − sumaPremiiUz)` (580)
  - `bilans = (prowizjaPodstawowa + premiaPrognozy) − (wynagrodzeniaBezPremii + premiaP1 + premiaP2)` (581)
  - Nagłówek miesiąca: „Miesiąc X / R — bilans Y zł” (585, `.fin-naglowek-bilans`) zamiast „pula premii”.
- Wiersze sum: `SUMA UoP` (600) i `SUMA UZ` (617) pokazują P1, P2 i „Premia razem”.

## Tabelka „Premia suma"

- `premiaP1 = sumaP1Uop × 1,2048 + sumaP1Uz` (573); `premiaP2` analogicznie (574); `roznicaPremii = premiaPrognozy − (premiaP1 + premiaP2)` (575).
- Tabela (634–643): kolumny Premia uzyskana | P1 | P2 | Różnica; renderowana pod „Wynagrodzenia suma” (621–631: UoP z kosztami / UZ / Total / Bilans).
- Wartości kontrolne (UoP podstawa 4000, P1 500, P2 300; UZ 3000, P1 200, P2 100; prowizja 0; premiaPrognozy 0): wynagrodzeniaBezPremii 7819,20; P1 802,40; P2 461,44; bilans −9083,04; Różnica −1263,84.

## Prognoza premii

- `zaladujFinansePrognoza` (272); `finPobierzDanePrognozy` (190, cache per rok); parametry: próg/stawka per kategoria (kawa/hd/sklep, `FIN_KATEGORIE` 8), prowizja podstawowa.
- `finObliczMiesiac` (254): prognoza = wykonanie/plan × dni/dzień; premia od nadwyżki ponad próg; dzień graniczny = data ostatniego raportu ze Sprzedaży (`finDataOstatniegoRaportu`).
- Zapis: `zapiszFinansePrognoza` (386), `zapiszFinanseParametr` (396), `zapiszFinanseProwizjePodstawowa` (406); `finPobierzZeSprzedazy` (415) czyści ręczne dane i pobiera ze `sprzedaz`.
- Edycja pól: `onfocus="this.select()"`, zapis bez odświeżania widoku.

## Budżet

- `zaladujFinanseBudzet` (903–1006); `finPobierzBudzet` (760, dokumenty `finanse_budzet/{rok-miesiac}`); kolumny edytowalne (`finanse_budzet/{rok}-kolumny`, `finPobierzKolumnyBudzetu` 776); oznaczenie poniesionego: `finOznaczOplacone` (886, `await setDoc` + przywrócenie stanu i `alert` przy błędzie).
- **Przeliczanie na żywo:** `window.przeliczBudzet` (1011–1077) — jedno źródło prawdy: czyta AKTUALNE wartości pól `input[data-fin-budzet-input]` z clampem `Math.max(0, finLiczba(...))` (ujemny/pusty = 0), przelicza wiersz (Koszty razem, Zostaje, % kosztów), sums (wiersz `sum-row`) i tabelkę „Struktura kosztów" (suma roczna, % przychodu, Zostaje), podmienia tylko `[data-wynik]` w miejscu — bez zapisu przy wpisywaniu, bez przeładowania i bez utraty fokusu; klasy `val-green`/`val-red` na `[data-klasa-wartosci]`.
- Pola (965–975): `oninput` = przelicz bez zapisu; `onchange` = `finNormalizujPole` (743) + zapis `zapiszFinanseBudzet` (1079); `Enter` = normalizacja + zapis z `preventDefault` (fokus zostaje); po udanym zapisie `zapiszFinanseBudzet` (1079, `await setDoc` w `try/catch`, przy błędzie `alert`) woła `przeliczBudzet` (1085). Kontrakt zapisu bez zmian: `setDoc(..., {merge:true})`, `przychody`/`koszty` per pole z `Math.max(0, finLiczba())`.
- Tabela (938–1000): `table[data-fin-budzet].fin-budzet-tabela` w `.table-responsive.fin-budzet-scroll`; nagłówki w `<thead>` z `data-klucz`, wyniki z `data-wynik` i `data-miesiac`; pierwsza kolumna (M-c / kategoria) i nagłówek przyklejone w `css/05-tables.css` (40–53: `position:sticky`, `left:0`/`top:0`, `z-index` 2–5, tła `var(--card-bg)` / `var(--primary)` / `var(--group-bg)`; `.fin-budzet-scroll` = `max-height:60vh; overflow:auto`). Tylko jedna kolumna opisowa w każdej tabeli — nie ma bloku dwóch kolumn do przyklejenia.
- Okres: `finPobierzOkres` (117, domyślnie „Miesiąc", 118); kontrolki `finWbudujKontrolkiOkresu` (155) — Miesiąc / Kwartał / Rok / Od–Do (159–185), rok w `finPobierzRok`.
- „Zostaje” = przychód − koszty; klik pola kosztu = oznaczenie jako poniesione (`finOznaczOplacone`, `oplacone` w dokumencie).

## Dane i CSS

- Firestore: `finanse_prognoza`, `finanse_rozliczenie`, `finanse_budzet`, `sprzedaz`, `grafiki`, `uzytkownicy`.
- CSS: `09-modules-misc.css` (136+); kontrolki okresu `.finanse-okres-*`.
- Dynamiczne `<details>/<summary>` bez emoji: „Parametry naliczania premii" (286) z ikoną `#ti-premia`, „Ustawienia kolumn" (928) z `#bi-edit`; teksty nagłówków bez zmian.
- Zapisywane pola tekstowe: `finWartoscPola` (92) zwraca `''` przy 0 — pole z wartością jest pre-selectowane (`onfocus="this.select()"`), zapis nie odświeża widoku.
