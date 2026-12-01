'use strict';
// Motywy, rozmiar czcionki, zmiana własnego hasła.

/* MOTYWY I CZCIONKA */
const MOTYW_DOMYSLNY = "mint-light";
/* Motywy usunięte z listy — stary wybór zapisany w localStorage przekierowujemy
   na najbliższy zachowany motyw, żeby nikt nie został z nieistniejącym motywem. */
const MOTYWY_PRZEKIEROWANE = {
    "light": MOTYW_DOMYSLNY,
    "warm-light": MOTYW_DOMYSLNY,
    "dark": "midnight-blue",
    "slate-dark": "steel-dark",
    // Usunięty grafitowy z pomarańczowym akcentem — zastępuje go stalowy ciemny.
    "graphite-dark": "steel-dark",
    // Usunięte motywy jasne — ich wybór przekierowujemy na najbliższe nowe.
    "sand-light": "sepia-light",
    "steel-light": "gray-light"
};
function prawidlowyMotyw(tryb) {
    return MOTYWY_PRZEKIEROWANE[tryb] || tryb || MOTYW_DOMYSLNY;
}

/* Preferencje per użytkownik — localStorage służy tylko do natychmiastowego
   wyglądu przed zalogowaniem; po zalogowaniu wygrywa zapis z Firestore. */
const PREFERENCJE_UZYTKOWNIKA_KOLEKCJA = 'preferencje_uzytkownika';
const DOMYSLNY_RODZAJ_CZCIONKI = 'inter';
const RODZAJE_CZCIONEK = ['inter', 'roboto', 'opensans', 'lato', 'montserrat', 'poppins'];
let ladowaniePreferencji = false;
let biometriaUzytkownika = false;

window.pobierzBiometrieUzytkownika = function () { return !!biometriaUzytkownika; };
window.ustawFlageBiometrii = function (wlaczone) {
    biometriaUzytkownika = !!wlaczone;
    const pole = document.getElementById('biometria-dd');
    if (pole) pole.checked = biometriaUzytkownika;
};

function prawidlowyRodzajCzcionki(rodzaj) {
    return RODZAJE_CZCIONEK.includes(rodzaj) ? rodzaj : DOMYSLNY_RODZAJ_CZCIONKI;
}

function identyfikatorUzytkownikaPreferencji() {
    if (!currentUserData) return "";
    return String(currentUserData.uid || currentUserData.id || "");
}

async function zapiszPreferencjeDoFirestore() {
    if (ladowaniePreferencji) return;
    const uid = identyfikatorUzytkownikaPreferencji();
    if (!uid) return;
    try {
        await setDoc(doc(db, PREFERENCJE_UZYTKOWNIKA_KOLEKCJA, uid), {
            motyw: prawidlowyMotyw(localStorage.getItem("sklep_motyw") || MOTYW_DOMYSLNY),
            czcionka: localStorage.getItem("sklep_czcionka") || "normal",
            rodzajCzcionki: prawidlowyRodzajCzcionki(localStorage.getItem("sklep_rodzaj_czcionki")),
            biometria: window.pobierzBiometrieUzytkownika ? window.pobierzBiometrieUzytkownika() : false,
            updatedAt: new Date().toISOString()
        }, { merge: true });
    } catch (e) {
        console.warn('Nie udało się zapisać preferencji użytkownika:', e);
    }
}

window.wczytajPreferencjeUzytkownika = async function() {
    const uid = identyfikatorUzytkownikaPreferencji();
    if (!uid) return;
    try {
        const snap = await getDoc(doc(db, PREFERENCJE_UZYTKOWNIKA_KOLEKCJA, uid));
        if (snap.exists()) {
            const dane = snap.data();
            ladowaniePreferencji = true;
            if (dane.motyw) {
                localStorage.setItem("sklep_motyw", dane.motyw);
                zastosujMotyw(dane.motyw);
            }
            const czcionka = dane.czcionka || "normal";
            localStorage.setItem("sklep_czcionka", czcionka);
            zastosujCzcionke(czcionka);
            const rodzaj = prawidlowyRodzajCzcionki(dane.rodzajCzcionki);
            localStorage.setItem("sklep_rodzaj_czcionki", rodzaj);
            zastosujRodzajCzcionki(rodzaj);
            if (typeof window.ustawFlageBiometrii === 'function') window.ustawFlageBiometrii(!!dane.biometria);
            ladowaniePreferencji = false;
        } else {
            // Pierwsze logowanie — ustawienia dotychczas używane na tym urządzeniu
            // stają się domyślnymi dla tego konta.
            await zapiszPreferencjeDoFirestore();
        }
    } catch (e) {
        ladowaniePreferencji = false;
        console.warn('Nie udało się wczytać preferencji użytkownika:', e);
    }
};

window.zmienMotyw = (tryb) => {
    const poprawny = prawidlowyMotyw(tryb);
    localStorage.setItem("sklep_motyw", poprawny);
    zastosujMotyw(poprawny);
    zapiszPreferencjeDoFirestore();
};
function zastosujMotyw(tryb) {
    const poprawny = prawidlowyMotyw(tryb);
    if (localStorage.getItem("sklep_motyw") !== poprawny) localStorage.setItem("sklep_motyw", poprawny);
    document.documentElement.setAttribute("data-theme", poprawny);
    const selectDD = document.getElementById('wybor-motywu-dd');
    if (selectDD) selectDD.value = poprawny;
}

window.zmienCzcionke = (rozmiar) => {
    localStorage.setItem("sklep_czcionka", rozmiar);
    zastosujCzcionke(rozmiar);
    zapiszPreferencjeDoFirestore();
};
function zastosujCzcionke(rozmiar) {
    if (rozmiar && rozmiar !== "normal") document.documentElement.setAttribute("data-fontsize", rozmiar);
    else document.documentElement.removeAttribute("data-fontsize");
    const selectDD = document.getElementById('wybor-czcionki-dd');
    if (selectDD) selectDD.value = rozmiar || "normal";
}

window.zmienRodzajCzcionki = (rodzaj) => {
    const poprawny = prawidlowyRodzajCzcionki(rodzaj);
    localStorage.setItem("sklep_rodzaj_czcionki", poprawny);
    zastosujRodzajCzcionki(poprawny);
    zapiszPreferencjeDoFirestore();
};
function zastosujRodzajCzcionki(rodzaj) {
    const poprawny = prawidlowyRodzajCzcionki(rodzaj);
    document.documentElement.setAttribute("data-font", poprawny);
    const selectDD = document.getElementById('wybor-rodzaju-czcionki-dd');
    if (selectDD) selectDD.value = poprawny;
}

zastosujMotyw(localStorage.getItem("sklep_motyw") || MOTYW_DOMYSLNY);
zastosujCzcionke(localStorage.getItem("sklep_czcionka") || "normal");
zastosujRodzajCzcionki(prawidlowyRodzajCzcionki(localStorage.getItem("sklep_rodzaj_czcionki")));

/* ZMIANA HASŁA */
window.otworzModalZmianyHasla = () => {
    ['stare-haslo', 'nowe-haslo-1', 'nowe-haslo-2'].forEach(id => document.getElementById(id).value = "");
    document.getElementById('haslo-msg').innerText = "";
    document.getElementById('modal-zmien-haslo').classList.remove('hidden');
};
window.zamknijModalZmianyHasla = () => document.getElementById('modal-zmien-haslo').classList.add('hidden');

window.zmienWlasneHasloPotwierdz = async function() {
    const stareHaslo = document.getElementById('stare-haslo').value;
    const h1 = document.getElementById('nowe-haslo-1').value;
    const h2 = document.getElementById('nowe-haslo-2').value;
    const msg = document.getElementById('haslo-msg');
    msg.style.color = "var(--danger)"; msg.innerText = "";

    if (!stareHaslo || !h1 || !h2) { msg.innerText = "Wypełnij wszystkie pola!"; return; }
    if (h1 !== h2) { msg.innerText = "Hasła się nie zgadzają!"; return; }
    if (h1.length < 6) { msg.innerText = "Nowe hasło musi mieć min. 6 znaków!"; return; }

    const user = auth.currentUser;
    if (!user) return;

    try {
        const credential = EmailAuthProvider.credential(user.email, stareHaslo);
        await reauthenticateWithCredential(user, credential);
        await updatePassword(user, h1);
        msg.style.color = "var(--success)";
        msg.innerText = "Hasło zostało pomyślnie zmienione!";
        setTimeout(window.zamknijModalZmianyHasla, 1400);
    } catch (error) {
        msg.innerText = (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential')
            ? "Błąd: Podano niepoprawne aktualne hasło." : "Błąd: " + error.message;
    }
};

/* TEST IKONY POWIADOMIENIA — tylko lokalnie, bez Firestore i bez FCM. */
window.wyslijLokalnePowiadomienieTestowe = async function () {
    if (!currentUserData || currentUserData.rola !== 'admin') return;
    const status = document.getElementById('admin-test-powiadomienie-status');
    if (typeof Notification === 'undefined') {
        if (status) status.innerText = 'Przeglądarka nie obsługuje powiadomień.';
        return;
    }
    try {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission !== 'granted') {
            if (status) status.innerText = 'Brak zgody na powiadomienia w tej przeglądarce.';
            return;
        }
        const ikona = new URL('icon-192.png', document.baseURI).href;
        const badge = new URL('notification-icon-192.png', document.baseURI).href;
        const opcje = {
            body: 'Test ikony powiadomienia SPapp',
            icon: ikona,
            badge: badge,
            tag: 'spapp-test-ikony'
        };
        const reg = navigator.serviceWorker ? await navigator.serviceWorker.ready : null;
        if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification('Test powiadomienia SPapp', opcje);
        } else {
            const pow = new Notification('Test powiadomienia SPapp', opcje);
            if (typeof pow.close === 'function') setTimeout(() => pow.close(), 10000);
        }
        if (status) status.innerText = 'Wysłano lokalnie — sprawdź ikonę w powiadomieniu.';
    } catch (e) {
        if (status) status.innerText = 'Nie udało się pokazać powiadomienia: ' + (e && e.message ? e.message : e);
    }
};
