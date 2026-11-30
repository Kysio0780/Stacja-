'use strict';
// Etap 2: rejestracja tokenu FCM i zapis do Firestore.
// Nie wysyłamy powiadomień z kodu aplikacji — to robi backend w Etapie 3.

const PUSH_KOLEKCJA = 'pushTokens';
const PUSH_ZAPISANY_TOKEN = 'spapp_push_token';
const PUSH_ZAPISANY_UID = 'spapp_push_uid';
let natywnyPushZarejestrowany = false;
let uidBiezacy = '';

// uid sesji czytany w momencie zapisu — nigdy z domknięcia starszego nasłuchiwacza.
function pobierzUidSesji() {
    const zAuth = auth && auth.currentUser ? auth.currentUser.uid : '';
    return String(zAuth || uidBiezacy || '');
}

function wyczyscLokalnyToken() {
    try {
        localStorage.removeItem(PUSH_ZAPISANY_TOKEN);
        localStorage.removeItem(PUSH_ZAPISANY_UID);
    } catch (e) { /* ignore */ }
}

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

// W APK WebView nie ma Web Push — używamy natywnego pluginu FCM.
function natywnyPush() {
    const natywny = window.NativeApp && typeof window.NativeApp.isNative === 'function' && window.NativeApp.isNative();
    if (!natywny) return null;
    const most = window.NativeBridge;
    return most && most.PushNotifications ? most.PushNotifications : null;
}

async function zapiszTokenWBazie(token, uid) {
    if (!token || !uid) return;
    const uidSesji = pobierzUidSesji();
    if (uidSesji && String(uid) !== uidSesji) {
        console.warn('[push] Pomijam zapis tokenu pod obcym uid: ' + String(uid) + ' (sesja: ' + uidSesji + ').');
        return;
    }
    try {
        await setDoc(doc(db, PUSH_KOLEKCJA, String(token)), {
            token: String(token),
            userId: String(uid),
            data: new Date().toISOString()
        }, { merge: true });
    } catch (e) {
        // Bez logu ta ścieżka wygląda jak sukces — stąd warning w DevTools.
        console.warn('[push] Nie zapisano tokenu FCM w Firestore: ' + (e && e.message ? e.message : e));
        // Token zostaje w localStorage do kolejnej próby.
    }
}

async function zarejestrujNatywnyPush(uid) {
    const p = natywnyPush();
    if (!p || natywnyPushZarejestrowany) return;
    // Systemowy dialog zgody na powiadomienia wygląda dla WebView jak wyjście
    // z aplikacji — oznaczamy go, żeby po powrocie nie pytać o biometrię.
    const natywne = window.NativeApp;
    if (natywne && typeof natywne.oznaczOknoSystemowe === 'function') natywne.oznaczOknoSystemowe();
    try {
        if (typeof p.addListener === 'function') {
            // Capacitor 6 przesyła token w `value` (interfejs Token), starsze wersje w `token`.
            await p.addListener('registration', async (zdarzenie) => {
                const token = zdarzenie && (zdarzenie.value || zdarzenie.token);
                if (!token) return;
                // Nasłuchiwacz może pochodzić z poprzedniej sesji — uid bierzemy z auth.
                const uidSesji = pobierzUidSesji();
                if (!uidSesji) return;
                zapiszWLocalStorage(PUSH_ZAPISANY_TOKEN, token);
                zapiszWLocalStorage(PUSH_ZAPISANY_UID, uidSesji);
                await zapiszTokenWBazie(token, uidSesji);
            });
            await p.addListener('registrationError', (bled) => {
                const opis = bled && (bled.error || bled.message) ? (bled.error || bled.message) : bled;
                console.warn('[push] registrationError FCM: ' + opis);
            });
        }
        if (typeof p.checkPermissions === 'function') {
            const stan = await p.checkPermissions();
            if ((!stan || stan.receive !== 'granted') && typeof p.requestPermissions === 'function') {
                await p.requestPermissions();
            }
        } else if (typeof p.requestPermissions === 'function') {
            await p.requestPermissions();
        }
        if (typeof p.register === 'function') await p.register();

        // Nie oznaczaj rejestracji jako gotowej bez tokenu — inaczej nie będzie
        // ponownej próby po zmianie uprawnień lub reloadzie.
        // Plugin v6 nie ma getToken() — token przychodzi wyłącznie przez 'registration'.
        const token = pobierzZLocalStorage(PUSH_ZAPISANY_TOKEN);
        if (!token) {
            natywnyPushZarejestrowany = false;
            console.warn('[push] Brak tokenu FCM — ponowię rejestrację przy kolejnej okazji.');
            return;
        }
        const uidSesji = pobierzUidSesji();
        if (!uidSesji) return;
        zapiszWLocalStorage(PUSH_ZAPISANY_TOKEN, String(token));
        zapiszWLocalStorage(PUSH_ZAPISANY_UID, uidSesji);
        await zapiszTokenWBazie(String(token), uidSesji);
        natywnyPushZarejestrowany = true;
    } catch (e) {
        natywnyPushZarejestrowany = false;
    } finally {
        if (natywne && typeof natywne.zakonczOknoSystemowe === 'function') natywne.zakonczOknoSystemowe();
    }
}

let oczywanieNaZgode = null;

// Wywoływane synchronicznie w kliknięciu „Zaloguj", żeby zachować gest użytkownika.
window.poprosOPowiadomieniaPush = function () {
    if (natywnyPush()) return;
    if (!pushDostepny() || Notification.permission !== 'default') return;
    try {
        oczywanieNaZgode = Notification.requestPermission();
        if (oczywanieNaZgode && typeof oczywanieNaZgode.catch === 'function') oczywanieNaZgode.catch(() => {});
    } catch (e) {
        // WebView bez Notification.requestPermission — pomijamy.
    }
};

// Sesja może być już zalogowana z poprzedniego uruchomienia — wtedy nie ma
// kliknięcia „Zaloguj". Zgoda jest wtedy pytana przy pierwszym dotknięciu ekranu.
function poprosPrzyPierwszymGescie() {
    const handler = () => {
        const zgoda = typeof Notification !== 'undefined' ? Notification.permission : 'brak';
        if (zgoda === 'default') window.poprosOPowiadomieniaPush();
        if (zgoda !== 'default' || !pushDostepny()) document.removeEventListener('pointerdown', handler);
    };
    document.addEventListener('pointerdown', handler);
}

document.addEventListener('DOMContentLoaded', poprosPrzyPierwszymGescie);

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
        if (!natywnyPush() && pushDostepny()) await deleteToken(getMessaging());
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
    uidBiezacy = user ? String(user.uid || '') : '';
    if (!user) {
        await usunTokenPush();
        natywnyPushZarejestrowany = false;
        const p = natywnyPush();
        if (p && typeof p.removeAllListeners === 'function') {
            try { await p.removeAllListeners(); } catch (e) { /* ignore */ }
        }
        return;
    }
    const uid = pobierzUidSesji();
    const zapisanyUid = pobierzZLocalStorage(PUSH_ZAPISANY_UID);
    // Token z poprzedniego konta nie może zostać przepisany na bieżącego użytkownika.
    if (zapisanyUid && zapisanyUid !== uid) wyczyscLokalnyToken();
    const p = natywnyPush();
    if (p) {
        await zarejestrujNatywnyPush(uid);
        const zapisany = pobierzZLocalStorage(PUSH_ZAPISANY_TOKEN);
        if (zapisany) await zapiszTokenWBazie(zapisany, uid);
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
    const zapisanyToken = pobierzZLocalStorage(PUSH_ZAPISANY_TOKEN);
    if (zapisanyUid === uid && zapisanyToken) return;
    await zapiszTokenPush(uid);
});
