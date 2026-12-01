# 99-gotchas.md — pułapki i twarde reguły

Data: 2026-12-01 23:55 (Europe/Warsaw). HEAD `main`: `2c9c7232a23efd09dcb98b4d3e48c2df63484934`.

## Firestore i uprawnienia

- Reguły `firestore.rules`: `jestAdminem()` = `uzytkownicy/{uid}.data.rola == 'admin'` (11–15); `tpsy` ma osobny match (52–56): read/create/update dla zalogowanych, delete TYLKO admin; reszta przez `kolekcjaAplikacji` (22–49); `pushTokens`/`pushObecnosc`/`pushWysylki` z ograniczeniami per-uid, read=false.
- Autoryzacja zawsze po stronie reguł (serwer), nie tylko ukrycia przycisku w UI.
- Testy reguł/emulatora Firestore uruchamiaj TYLKO po osobnym zleceniu użytkownika; bez emulatora `scripts/test-firestore-rules.js` daje tylko testy statyczne (brak Javy w środowisku).

## Service Worker i cache

- `sw.js` cache `spapp-shell-v30` (linia 7); nawigacja zawsze z sieci (cache jako fallback), pliki lokalne cache-first z odświeżaniem w tle.
- Konsekwencja: zmieniony JS/CSS z tą samą ścieżką może na starych urządzeniach długo być serwowany z cache — każda zmiana pliku wymaga nowego parametru `?v=` w `index.html` (np. `?v=20261201b`).
- Przy zmianie mechaniki cache podbij `CACHE` na kolejną wersję.

## Kolejność skryptów i zakres

- `index.html` 1662–1712: `czas-blokady.js` (1711) MUSI być przed `auth.js` (1712), a `auth.js` zawsze ostatni.
- Brak bundlera: wszystko w jednym zakresie `window`; nowe funkcje modułu = `window.nazwa = ...`.
- Nie dodawaj `import`/`export` w plikach modułów (tylko `czas-blokady.js` ma eksport UMD dla testów Node).

## Dane i limity

- Zdjęcia jako data URL w dokumentach: limit ~1 MiB na dokument (planogramy.js:5, budżet kompresji liczy z istniejących zdjęć).
- `localStorage` = per urządzenie (np. `sklep_menu_widok`, `sklep_tps_ukryj_przeterminowane`); preferencje per user = `preferencje_uzytkownika`.

## Edycja plików i encoding

- Pliki są UTF-8; przy edycji w PowerShell używaj `[IO.File]::ReadAllText/WriteAllText` z jawnym `UTF8Encoding($false)` — `Get-Content`/`Set-Content` z domyślnym kodowaniem powoduje podwójne kodowanie polskich znaków (objaw: „WiadomoĹ›ci”).
- Po każdej zmianie JS/CSS/HTML: `node scripts/prepare-web.js` (sync `www/`) + `node --check` dla JS.
