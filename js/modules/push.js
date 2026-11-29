'use strict';
// Etap 2: rejestracja tokenu FCM i zapis do Firestore.
// Nie wysyłamy powiadomień z kodu aplikacji — to robi backend w Etapie 3.

const PUSH_KOLEKCJA = 'pushTokens';
const PUSH_ZAPISANY_TOKEN = 'spapp_push_token';
const PUSH_ZAPISANY_UID = 'spapp_push_uid';

function pushDostepny() {
    return typeof Notification !== 'undefined'
        && typeof getMessaging === 'function'
        && typeof getToken === 'function'
        && typeof deleteToken === 'function'
        && !!window.FIREBASE_VAPID_KEY;
}

function pobierzZLocalStorage(klucz) {
    try { return localStorage.getItem(klucz); } catch (e) { return null; }
}

function zapiszWLocalStorage(klucz, wartosc) {
    try { localStorage.setItem(klucz, wartosc); } catch (e) { /* brak pamięci — token nadal jest w Firestore */ }
}

let oczywanieNaZgode = null;

// Wywoływane synchronicznie w kliknięciu „Zaloguj", żeby zachować gest użytkownika.
window.poprosOPowiadomieniaPush = function () {
    if (!pushDostepny() || Notification.permission !== 'default') return;
    try {
        oczywanieNaZgode = Notification.requestPermission();
        if (oczywanieNaZgode && typeof oczywanieNaZgode.catch === 'function') oczywanieNaZgode.catch(() => {});
    } catch (e) {
        // WebView bez Notification.requestPermission — pomijamy.
    }
};

async function zapiszTokenPush(uid) {
    if (!pushDostepny() || !uid) return;
    try {
        const reg = navigator.serviceWorker ? await navigator.serviceWorker.ready : undefined;
        const opcje = { vapidKey: window.FIREBASE_VAPID_KEY };
        if (reg) opcje.serviceWorkerRegistration = reg;
        const token = await getToken(getMessaging(), opcje);
        if (!token) return;
        // ID dokumentu to surowy token; kodowanie odbywa się tylko na poziomie
        // żądań REST w scripts/send-push.js (jedno kodowanie na ścieżkę URL).
        await setDoc(doc(db, PUSH_KOLEKCJA, token), {
            token,
            userId: String(uid),
            data: new Date().toISOString()
        }, { merge: true });
        zapiszWLocalStorage(PUSH_ZAPISANY_TOKEN, token);
        zapiszWLocalStorage(PUSH_ZAPISANY_UID, String(uid));
    } catch (e) {
        // Odmowa, brak service workera lub błąd sieci — nie zostawiamy tokenu.
        await usunTokenPush();
    }
}

async function usunTokenPush() {
    const token = pobierzZLocalStorage(PUSH_ZAPISANY_TOKEN);
    if (!token) return;
    try {
        if (pushDostepny()) await deleteToken(getMessaging());
    } catch (e) { /* token i tak usuwamy z Firestore */ }
    try {
        await deleteDoc(doc(db, PUSH_KOLEKCJA, token));
    } catch (e) { /* brak uprawnień lub brak dokumentu */ }
    try {
        localStorage.removeItem(PUSH_ZAPISANY_TOKEN);
        localStorage.removeItem(PUSH_ZAPISANY_UID);
    } catch (e) { /* ignore */ }
}

window.wyczyscTokenPush = async function () {
    await usunTokenPush();
};

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        await usunTokenPush();
        return;
    }
    if (!pushDostepny()) return;
    // Zgoda mogła być właśnie poproszona w kliknięciu „Zaloguj".
    if (Notification.permission === 'default' && oczywanieNaZgode) {
        try { await oczywanieNaZgode; } catch (e) { /* odmowa */ }
    }
    if (Notification.permission !== 'granted') {
        await usunTokenPush();
        return;
    }
    const uid = String(user.uid || '');
    const zapisanyUid = pobierzZLocalStorage(PUSH_ZAPISANY_UID);
    const zapisanyToken = pobierzZLocalStorage(PUSH_ZAPISANY_TOKEN);
    if (zapisanyUid === uid && zapisanyToken) return;
    await zapiszTokenPush(uid);
});
