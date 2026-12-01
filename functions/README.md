# SPapp — natychmiastowy push FCM (Cloud Functions v2)

Status: szkielet zaimplementowany i przetestowany lokalnie. **Nie wdrożony, nie wypchnięty.**
GitHub Actions (`send-push.yml`) został usunięty lokalnie — Functions jest jedyną ścieżką wysyłki.

## Co się dzieje

- `wyslijNowaWiadomosc` — `onDocumentCreated('wiadomosci/{docId}')`, odbiorcy z `odbiorcyIds`.
- `wyslijNowaMisje` — `onDocumentCreated('misje/{docId}')`, odbiorca z `pracownikId` (tylko `status === 'nowe'`).
- Dla każdego odbiorcy: supresja, gdy `pushObecnosc/{uid}` ma `aktywny=true` i `updatedAt` świeższy niż 120 s; tokeny z `pushTokens` po `userId`; dedup `pushWysylki/{typ}_{docId}_{uid}` tworzony w transakcji (create-only).
- FCM v1 przez Admin SDK: log `message_id` i zamaskowanego tokenu; wygasłe tokeny usuwane; 2xx bez `message_id` traktowane jako błąd.
- `ikona` domyślnie `https://kysio0780.github.io/Stacja-/icon-192.png`; nadpisanie przez env `PUSH_ICON_URL`.

## Struktura

- `src/logika.js` — czysta logika bez importów Firebase (testowalna).
- `src/kontekst.js` — adapter na Firebase Admin SDK (Firestore + Messaging).
- `src/index.js` — dwa `onDocumentCreated` v2 w regionie `europe-central2`.
- `src/testy.js` — testy jednostkowe z mockami.
- `../firebase.json` — `functions.source = functions`, runtime `nodejs22`.

## Test lokalny

```
cd functions
node --check src/logika.js && node --check src/kontekst.js && node --check src/index.js
node src/testy.js
```

Nie wymaga konta Firebase ani sekretów.

## Co musi zrobić użytkownik przy deployu

1. Plan Blaze aktywny (potwierdzone) i włączone API: Cloud Functions, Cloud Build, Artifact Registry, IAM, Cloud Firestore, Firebase Cloud Messaging.
2. `npm install` w `functions/`, zalogowanie `firebase login`, wybór projektu `sp580bol` (`firebase use sp580bol`).
3. Opcjonalnie `firebase functions:config:set push.icon_url="https://..."` — kod czyta `process.env.PUSH_ICON_URL`, więc w v2 trzeba ustawić env przy deployu (`--set-env-vars`) albo Secret Manager; domyślna wartość działa bez konfiguracji.
4. `firebase deploy --only functions` z katalogu projektu.
5. Ustawić alarm budżetowy w GCP (Blaze = płatne, przy tej skali wywołania mieszczą się w free tier, ale karta jest aktywna).

Brak sekretów w kodzie i repozytorium: poświadczenia pochodzą z Application Default Credentials Firebase CLI/środowiska funkcji.

## Uwagi

- Klucz dedupu to `<docId>_<uid>` — zgodny z `scripts/send-push.js` i `js/modules/wiadomosci.js`.
- Logika jest portem `scripts/send-push.js`, nie współdzieli pliku. Jeśli obie ścieżki mają zostać, warto wydzielić jeden wspólny moduł przed dalszym rozwojem.
- Legacyjne wpisy `wiadomosci` mogą mieć w `odbiorcyIds` imiona zamiast uid — wtedy nie znajdą się tokeny; nowe zapisy z `wiadomosci.js` używają uid-ów (potwierdzone przez Stacja Mapa).
- Nie zmieniano `sw.js` ani kodu PWA — funkcje są tylko serwerowe.
- `scripts/send-push.js` pozostaje w repo jako narzędzie diagnostyczne/testowe (dry-run, mocki); produkcyjna wysyłka idzie wyłącznie przez Functions.
