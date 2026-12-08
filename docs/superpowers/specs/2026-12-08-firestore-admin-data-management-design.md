# Narzędzie admina do analizy i usuwania danych Firestore

Status: zatwierdzony przez użytkownika (2026-12-08)

## Intencja

Administrator ma z poziomu aplikacji sprawdzać liczbę dokumentów w każdej kolekcji Firestore w wybranym okresie i usuwać wybrane dane z tego zakresu. Zakres obejmuje wszystkie kolekcje top-level, także techniczne. Stacja Mapa wykazała 28 kolekcji i brak podkolekcji; bezpośrednia kontrola pełnego `firestore.rules` ujawniła jeszcze osobną kolekcję `notatki`, więc obecny wykaz reguł zawiera 29 kolekcji top-level. Kolekcje finansowe nazywają się `finanse_*`.

## Cele

- Jedno narzędzie w istniejącym module „Dane” pokazuje pełną listę znanych kolekcji aplikacji oraz dodatkowe kolekcje wykryte w Firestore, ich liczbę dokumentów oraz liczbę dokumentów z datą w wybranym, domkniętym zakresie.
- Lista ma wyszukiwanie po nazwie i filtry według obsługi daty; administrator może zaznaczyć wiele kolekcji do operacji zakresowej.
- Jednostką licznika jest dokument Firestore. Jeśli data jest wewnątrz dokumentu i dokument zawiera wiele elementów, dokument liczy się raz, gdy co najmniej jeden element ma datę w zakresie.
- Administrator może przejrzeć dokładny zakres, wybrane kolekcje i liczbę kwalifikujących się dokumentów/elementów przed usunięciem, a następnie usunąć wyłącznie dane z tego zakresu.
- Obecne bezpośrednie, klientowe akcje masowego usuwania w module „Dane” zostają zastąpione tym przepływem; nie pozostaje równoległa ścieżka omijająca podgląd.
- Dokumenty bez rozpoznanej daty są pokazywane osobno i nie są kasowane operacją zakresową.
- Dla dokumentów zawierających wiele elementów z własnymi datami (np. miesięczne dokumenty sprzątania) usunięcie zakresowe usuwa wyłącznie pasujące elementy; zachowuje elementy poza zakresem i bez daty.
- Zakres dat oznacza pełne dni kalendarzowe w strefie `Europe/Warsaw`, włącznie z dniem „od” i „do”.
- Operacje są trwałymi zadaniami z widocznym postępem i możliwością wznowienia po timeoutach.

## Poza zakresem

- Jednym przyciskiem czyszczenie wszystkich kolekcji naraz.
- Usuwanie całej kolekcji bez ograniczenia dat, także pojedynczej kolekcji.
- Odkrywanie i przegląd podkolekcji — nie występują w obecnym kodzie.
- Usuwanie plików z Firebase Storage.
- Zmiana innych operacji CRUD ani ról użytkowników.
- Wykonywanie operacji na żywym Firestore podczas testów.

## Podejścia

1. **Bezpośredni Firestore z aplikacji i stałą listą kolekcji.** Najmniej zmian infrastruktury, ale wymaga odczytu i obsługi każdej kolekcji w kliencie; nową kolekcję trzeba dopisać ręcznie, a uprawnienia trzeba egzekwować regułami.
2. **Cloud Function z katalogiem znanych kolekcji połączonym z listą wykrytą w Firestore.** Funkcja łączy katalog aplikacji (także puste kolekcje) z kolekcjami top-level wykrytymi w bazie, sprawdza rolę administratora po stronie serwera i wykonuje podgląd/usuwanie. Wymaga zmian oraz osobnego wdrożenia Functions, ale lepiej chroni operację kasowania i obejmuje także nowe kolekcje. **Wybrany wariant: 2**, zatwierdzony przez użytkownika.

### Układ listy kolekcji

1. **Pełna lista z filtrami.** Jedna tabela pokazuje wszystkie znane i wykryte kolekcje, z wyszukiwaniem nazwy, filtrem obsługi daty, zaznaczaniem wielu wierszy i licznikami zakresu. To rekomendowany i wybrany układ: łatwo porównać kolekcje oraz precyzyjnie wybrać te do operacji.
2. **Osobne karty lub kroki dla każdej kolekcji.** Mogą pokazać więcej szczegółów naraz, ale utrudniają porównanie i wybór wielu kolekcji.

## Projekt zachowania

- Interfejs pozostaje w istniejącym module admina „Dane” i używa jego stylów. Nad tabelą są pola dat „od–do”, wyszukiwanie kolekcji, filtr statusu dat i przycisk analizy. Tabela pokazuje: pole wyboru, nazwę kolekcji, wszystkie dokumenty, dokumenty w zakresie, dokumenty poza zakresem, dokumenty bez rozpoznanej daty, liczbę kwalifikującą się do usunięcia oraz status obsługi dat. Lista łączy katalog kolekcji aplikacji z kolekcjami wykrytymi w Firestore, dzięki czemu pokazuje również znane kolekcje bez dokumentów i nieznane kolekcje obecne w bazie. Zaznaczenie pozostaje aktywne po zmianie wyszukiwania lub filtra; podsumowanie stale pokazuje liczbę wybranych kolekcji.
- Analiza wymaga poprawnych obu dat. Akcja usuwania jest dostępna dopiero po zakończonej analizie, zaznaczeniu co najmniej jednej obsługiwanej kolekcji i znalezieniu kandydatów do usunięcia.
- Funkcja serwerowa wykrywa kolekcje top-level i łączy je z jawnym katalogiem nazw kolekcji aplikacji. Daty są rozpoznawane przez jawne reguły per kolekcja (pola daty albo identyfikator okresu), a nie przez przypadkowe dopasowanie dowolnego pola. Rejestr musi rozróżniać daty biznesowe, okresy w ID i daty techniczne; wartości w formacie ISO jako tekst, timestampy Firestore oraz liczby Unix wymagają jawnej konwersji. Nieobsługiwane lub niepoprawne wartości trafiają do grupy „bez rozpoznanej daty”; kolekcja bez reguły daty ma podgląd całkowitej liczby dokumentów, ale nie może być zaznaczona do operacji zakresowej.
- Dla dokumentu z jedną datą używa się daty biznesowej wskazanej jawnie dla kolekcji; sama obecność kilku dat nie uruchamia fallbacków, a `updatedAt` nie jest ogólnym zamiennikiem daty zdarzenia. Zakres w UI obejmuje pełne dni w `Europe/Warsaw`. Dla dokumentów opisujących okres (np. `dataOd`/`dataDo`) podgląd liczy dokumenty, których okres przecina zakres; usuwanie zakresowe dopuszcza tylko okresy w całości zawarte w wybranym zakresie, a częściowe przecięcia pokazuje jako niekwalifikujące się do usunięcia.
- Reguły resolvera muszą być jawnie udokumentowane. Przykładowo moduł Marketing zapisuje `dataOd`/`dataDo` jako daty tekstowe, Wiadomości zapisują ISO w `data` i liczbę Unix w `timestamp`, a Notatki zapisują `dataUtworzenia` i `dataAktualizacji`; sam fakt istnienia pola daty nie rozstrzyga, które z nich jest datą okresu dla liczenia.
- Serwer dla każdego wywołania weryfikuje uwierzytelnionego użytkownika i `uzytkownicy/{uid}.rola === 'admin'`, zgodnie z obecnym wzorcem projektu. Klient ukrywa moduł przed nie-adminami, ale nie jest granicą bezpieczeństwa.
- Usuwanie wymaga wyboru zakresu i jednej lub kilku kolekcji z kandydatami; przed wykonaniem interfejs pokazuje dokładne kolekcje, zakres i liczbę dokumentów/elementów do usunięcia oraz wymaga dwóch potwierdzeń. Serwer utrwala dokładny zestaw kandydatów z podglądu. Jeśli przed startem zestaw się zmieni, przerywa operację i wymaga ponownej analizy oraz potwierdzeń. W trakcie pracy przetwarza wyłącznie zatwierdzone identyfikatory, ponownie sprawdza ich daty i zatrzymuje zadanie przy wykrytej zmianie; częściowo wykonany wynik jest wyraźnie raportowany. Nie ma operacji usuwania poza zakresem wybranych dat.
- Postęp i stan wznowienia są zapisywane w dedykowanej kolekcji technicznej, np. `admin_data_jobs`. Kolekcja ta pojawia się w analizie z liczbą dokumentów, ale jest oznaczona jako wewnętrzna i nie można usuwać jej przez to narzędzie, by nie uszkodzić aktywnych zadań.
- Operacje są dzielone na bezpieczne partie, z jawnie raportowanym wynikiem i częściowym błędem; UI nie pokazuje sukcesu, jeśli operacja nie została w pełni wykonana. Dla kolekcji z wieloma datowanymi elementami tabela pokazuje liczbę dokumentów, a podgląd potwierdzenia dodatkowo liczbę usuwanych elementów. Dane techniczne objęte zakresem otrzymują ostrzeżenie o możliwym wpływie. Usunięcie dokumentów `notatki` nie kasuje plików zdjęć w Firebase Storage; narzędzie jasno informuje o pozostawionych plikach.
- Kolekcja `uzytkownicy` nie ma zweryfikowanego pola daty biznesowej i pozostaje widoczna, ale niedostępna do usuwania zakresowego. Kolekcja `admin_data_jobs` jest wewnętrzna i chroniona.

Szkic widoku (wartości liczbowe są przykładowe):

```text
Dane bazy
[Od: data] [Do: data] [Analizuj] [Szukaj kolekcji...]
[Filtr: Wszystkie / Z datą / Bez daty / Chronione]          Zaznaczono: 1

☑ Kolekcja             Wszystkie  W zakresie  Poza zakr.  Bez daty  Do usunięcia  Status daty
☑ sprzedaz                   120          18          102         0            18  Obsługiwana
☐ pushTokens                  42           —            —        42            —  Bez daty
🔒 admin_data_jobs              2           —            —         2            —  Chroniona

[Zakres: 18 dokumentów] [Usuń zaznaczone z zakresu]
```

Wiersze liczą dokumenty, nie liczbę wewnętrznych elementów. Dla kolekcji z datą wewnątrz dokumentu kasowanie nadal usuwa tylko elementy pasujące do zakresu. Kolekcje bez reguły daty i chronione nie mogą zostać zaznaczone. Brak podanych dat blokuje analizę i usuwanie zakresowe.
- Obecne Functions v2 używają `europe-central2`, Node 22 i Admin SDK. Nowe endpointy należy dopasować do istniejącej konfiguracji. Funkcja musi być wdrożona osobno; ten projekt nie upoważnia do deployu.

## Ograniczenia i ryzyka

- Skanowanie wszystkich dokumentów może naliczać odczyty i trwać dłużej przy dużej bazie; wykonanie powinno być stronicowane i raportować postęp/błędy.
- Wykrywanie zmian między podglądem a usuwaniem wymaga utrzymania kandydatów i ponownej walidacji; długi job może zakończyć się częściowo, więc jego stan musi umożliwiać bezpieczne wznowienie bez dodawania nowych, niezatwierdzonych dokumentów.
- W kolekcjach nieposiadających daty dokumentów nie da się rzetelnie policzyć „w zakresie”; pokazanie ich osobno jest uzgodnionym zachowaniem.
- Reguły Firestore obecnie pozwalają zalogowanym użytkownikom na część operacji `delete` w ogólnej regule. Nowa funkcja będzie admin-only po stronie serwera; ewentualne szersze utwardzenie istniejących reguł wymaga osobnego zakresu, ponieważ może zmienić dotychczasowe usuwanie w innych modułach.
- Nie uruchamiać testów uprawnień Firestore bez osobnego zlecenia. Testować logikę resolvera dat, liczniki, zachowanie zakresu i częściowe błędy za pomocą testów jednostkowych/mocków.

## Pozostawione wykonawcy

- Inwentaryzacja dokładnych formatów dat i identyfikatorów dokumentów we wszystkich kolekcjach; obsługiwane reguły daty należy udokumentować i testować.
- Dobór interfejsu callable/HTTP w ramach Firebase Functions v2 oraz mechanizmu stronicowania zgodnego z istniejącymi zależnościami projektu.
- Dokładny komunikat ostrzegawczy dla kolekcji technicznych i raportowanie postępu, z zachowaniem powyższych wymagań bezpieczeństwa i semantyki.
