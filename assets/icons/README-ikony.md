# Ikony SPapp — 3 koncepcje (propozycja Stacja UI)

Pliki: `D:/OpenCode projekty/AppSP/sklep-app/assets/icons/`
Każda koncepcja: `-192.png`, `-512.png`, `-maskable-512.png` + źródło `.svg`.
Wariant maskable ma pełne tło bez rogów i treść przeskalowaną do 82% (bezpieczna strefa Androida).

## Koncepcje

| Koncepcja | Motyw | Mocne strony | Ryzyko |
| --- | --- | --- | --- |
| A — stacja paliw mint | kontynuacja obecnej ikony, nowy kolor mint | rozpoznawalność, spójność z motywem mint-light | detal przy 48 px może się zlewać |
| B — lista z checklistą | zadania, raporty, grafik | najlepsza czytelność w małym rozmiarze | mniej „sklepowa", bardziej ogólna |
| C — monogram S | marka SPapp / SklepApp | działa w każdym rozmiarze, nowoczesny | litera S mniej mówi o funkcji |

## Uzasadnienie stylu

- Tło: gradient mint `#14b8a6 → #0f766e` (A, C) lub płaskie `#0d9488` (B) — zgodne z `--primary` motywu mint-light.
- Kreska: biała, zaokrąglone końce, grubość 12–18/512, jeden akcent `#f59e0b`.
- Bez tekstu i bez cienkich linii <10/512 — ikona ma być czytelna na launcherze 48 px.
- Rogi 112/512 tylko w wariancie „any"; maskable ma pełny kwadrat.

## Rekomendacja

**A** jako ikona główna (spójna z obecną, ale w mint), **C** jako wariant alternatywny do decyzji.
B zostawiam jako opcję, jeśli priorytetem jest czytelność na małych ekranach.

## manifest.json

Propozycja w `manifest.propozycja.json` (mint + `purpose: maskable`). Nie podmieniałem `manifest.json` — do decyzji.

## Czego nie sprawdziłem

- Renderu na realnym launcherze Androida i w PWA (brak urządzenia w tej sesji).
- Kontrastu na ciemnym tle systemowym (adaptive icon).
- Czy `@capacitor/assets` przyjmie te pliki bez zmian w `capacitor.config.json`.

## Wdrożenie (dla Stacja Dev)

1. Wybrać koncepcję.
2. Skopiować `-192.png` / `-512.png` na `icon-192.png` / `icon-512.png` w katalogu głównym.
3. Zaktualizować `manifest.json` wg `manifest.propozycja.json`.
4. `assets/icon.png` (1024) i `assets/splash.png` — do regeneracji z wybranej koncepcji.
5. Build APK przez workflow.