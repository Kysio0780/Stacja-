'use strict';
// Logowanie, wylogowanie i onAuthStateChanged (uruchamia aplikację — ładowany jako OSTATNI).

/* ==================== LOGOWANIE I AUTORYZACJA ==================== */

let noweLogowanie = false;
let biometriaOdblokowana = false;
let probyBiometrii = 0;

function pokazBlokadeBiometryczna() {
    const blokada = document.getElementById('blokada-biometryczna');
    const blad = document.getElementById('biometria-blad');
    probyBiometrii = 0;
    if (blad) { blad.innerText = ''; blad.classList.add('hidden'); }
    if (blokada) blokada.classList.remove('hidden');
}

function ukryjBlokadeBiometryczna() {
    document.getElementById('blokada-biometryczna')?.classList.add('hidden');
}

window.odblokujBiometria = async function () {
    const blad = document.getElementById('biometria-blad');
    const dostepna = window.NativeApp && typeof window.NativeApp.zweryfikujBiometrie === 'function';
    if (!dostepna) {
        // Brak pluginu w tej wersji APK nie może zablokować aplikacji — przepuszczamy sesję.
        biometriaOdblokowana = true;
        ukryjBlokadeBiometryczna();
        return;
    }
    const ok = await window.NativeApp.zweryfikujBiometrie('Odblokuj aplikację');
    if (ok) {
        biometriaOdblokowana = true;
        ukryjBlokadeBiometryczna();
        return;
    }
    probyBiometrii += 1;
    if (blad) {
        blad.innerText = probyBiometrii >= 2
            ? 'Nie udało się odblokować. Użyj przycisku „Wyloguj” i zaloguj się hasłem.'
            : 'Weryfikacja nie powiodła się. Spróbuj ponownie.';
        blad.classList.remove('hidden');
    }
};

let sluchaczeAplikacjiZarejestrowani = false;

function rejestrujSluchaczeAplikacji() {
    if (sluchaczeAplikacjiZarejestrowani) return;
    const b = window.NativeBridge;
    if (!b || !b.App || typeof b.App.addListener !== 'function') return;
    sluchaczeAplikacjiZarejestrowani = true;

    // Wyjście na pulpit telefonu powoduje ponowne żądanie biometrii po powrocie.
    b.App.addListener('appStateChange', (stan) => {
        if (!stan || !stan.isActive) {
            // Aparat, zgoda na powiadomienia i biometria też przełączają WebView
            // w tło — po powrocie z nich nie prosimy o odblokowanie ponownie.
            if (window.NativeApp && typeof window.NativeApp.czyTrwaOknoSystemowe === 'function'
                && window.NativeApp.czyTrwaOknoSystemowe()) return;
            biometriaOdblokowana = false;
            return;
        }
        if (!currentUserData) return;
        const wymaga = typeof window.pobierzBiometrieUzytkownika === 'function'
            && window.pobierzBiometrieUzytkownika();
        if (wymaga && !biometriaOdblokowana) pokazBlokadeBiometryczna();
    });

    // Przycisk wstecz Androida zachowuje się jak Esc w aplikacji.
    b.App.addListener('backButton', () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
}
rejestrujSluchaczeAplikacji();
document.addEventListener('DOMContentLoaded', rejestrujSluchaczeAplikacji);

function bindPrzelacznikaBiometrii() {
    const pole = document.getElementById('biometria-dd');
    if (!pole || pole.dataset.bound === '1') return;
    pole.dataset.bound = '1';
    pole.addEventListener('click', () => {
        setTimeout(() => window.ustawBiometrieUzytkownika(pole.checked), 0);
    });
}
bindPrzelacznikaBiometrii();
document.addEventListener('DOMContentLoaded', bindPrzelacznikaBiometrii);

window.ustawBiometrieUzytkownika = async function (wlaczony) {
    const zalaczone = !!wlaczony;
    const wAPK = window.NativeApp && typeof window.NativeApp.isNative === 'function' && window.NativeApp.isNative();

    if (!zalaczone) {
        if (!currentUserData) return;
        try {
            await setDoc(doc(db, 'preferencje_uzytkownika', currentUserData.uid), {
                biometria: false, updatedAt: new Date().toISOString()
            }, { merge: true });
            window.ustawFlageBiometrii?.(false);
        } catch (e) { alert('Błąd zapisu: ' + e.message); }
        return;
    }

    if (!wAPK) {
        window.ustawFlageBiometrii?.(false);
        alert('Odblokowanie biometrią jest dostępne tylko w aplikacji APK.');
        return;
    }
    if (!window.NativeApp || typeof window.NativeApp.zweryfikujBiometrie !== 'function') {
        window.ustawFlageBiometrii?.(false);
        alert('Plugin biometrii nie jest dostępny w tej wersji APK.');
        return;
    }

    const potwierdzone = await window.NativeApp.zweryfikujBiometrie('Potwierdź włączenie biometrii');
    if (!potwierdzone) {
        window.ustawFlageBiometrii?.(false);
        alert('Nie udało się potwierdzić biometrii. Sprawdź odcisk palca lub twarz w ustawieniach telefonu.');
        return;
    }
    if (!currentUserData) return;
    try {
        await setDoc(doc(db, 'preferencje_uzytkownika', currentUserData.uid), {
            biometria: true, updatedAt: new Date().toISOString()
        }, { merge: true });
        window.ustawFlageBiometrii?.(true);
        alert('Biometria włączona. Kolejne uruchomienie APK poprosi o odblokowanie.');
    } catch (e) {
        window.ustawFlageBiometrii?.(false);
        alert('Błąd zapisu: ' + e.message);
    }
};

async function pobierzEmailDoLogowania(login) {
    // Login jest aliasem w Firestore, a właściwy e-mail Firebase Auth pozostaje niezmienny.
    // Dzięki temu zmiana loginu nie wymaga zmiany adresu w Firebase Auth.
    try {
        const q = query(collection(db, "uzytkownicy"), where("login", "==", login), limit(1));
        const snap = await getDocs(q);
        if (!snap.empty) {
            const dane = snap.docs[0].data();
            return dane.authEmail || `${dane.login || login}@sp580.pl`;
        }
    } catch (e) {
        console.warn("Nie udało się odczytać aliasu logowania:", e);
    }
    return `${login}@sp580.pl`;
}

window.zaloguj = async function() {
    const login = document.getElementById('login-input').value.trim().toLowerCase();
    const pass = document.getElementById('password-input').value;
    const blad = document.getElementById('error-msg');
    blad.innerText = "";
    if (!login || !pass) {
        blad.innerText = !login && !pass ? 'Wpisz login i hasło.' : (!login ? 'Wpisz login.' : 'Wpisz hasło.');
        return;
    }
    // Prośba o zgodę w tym samym geście kliknięcia; bez zgody nie zapisujemy tokenu.
    if (typeof window.poprosOPowiadomieniaPush === 'function') window.poprosOPowiadomieniaPush();
    noweLogowanie = true;
    try {
        const email = await pobierzEmailDoLogowania(login);
        try {
            await signInWithEmailAndPassword(auth, email, pass);
        } catch (e) {
            // Awaryjnie próbujemy domyślnego adresu (starsze konta) — logowanie nadal działa
            // nawet jeśli odczyt aliasu z Firestore został zablokowany przez reguły bezpieczeństwa.
            const domyslnyEmail = `${login}@sp580.pl`;
            if (email !== domyslnyEmail) {
                await signInWithEmailAndPassword(auth, domyslnyEmail, pass);
            } else {
                throw e;
            }
        }
    } catch (error) {
        noweLogowanie = false;
        blad.innerText = window.opiszBlad(error, 'Niepoprawny login lub hasło.');
    }
};

window.wyloguj = async () => {
    biometriaOdblokowana = false;
    ukryjBlokadeBiometryczna();
    window.location.hash = "";
    // Usuwamy token jeszcze jako zalogowany użytkownik (reguły Firestore wymagają auth).
    if (typeof window.wyczyscTokenPush === 'function') {
        try { await window.wyczyscTokenPush(); } catch (e) { /* ignore */ }
    }
    signOut(auth);
};

onAuthStateChanged(auth, async (user) => {
    if (user) {
        document.getElementById('login-screen').classList.add('hidden');
        document.getElementById('app-screen').classList.remove('hidden');
        ustawBiezacaDateWNaglowku();
        const docSnap = await getDoc(doc(db, "uzytkownicy", user.uid));
        if (docSnap.exists() && docSnap.data().imie) {
            currentUserData = { ...docSnap.data(), uid: user.uid };
            const imieKrotkie = pobierzImieKrotkie(currentUserData.imie);
            document.getElementById('profile-btn-label').innerText = imieKrotkie;
            if (typeof window.wczytajPreferencjeUzytkownika === 'function') await window.wczytajPreferencjeUzytkownika();
            const czyAdmin = currentUserData.rola === 'admin';
            document.getElementById('admin-daily-section').classList.toggle('hidden', !czyAdmin);
            document.getElementById('admin-push-testy')?.classList.toggle('hidden', !czyAdmin);
            if (czyAdmin && typeof window.zaladujHistorieTestowPush === 'function') window.zaladujHistorieTestowPush();
            document.getElementById('tile-pracownicy').style.display = czyAdmin ? 'flex' : 'none';
            // Statystyki są dostępne dla wszystkich zalogowanych użytkowników.
            document.getElementById('tile-statystyki').style.display = 'flex';
            document.getElementById('tile-finanse').style.display = czyAdmin ? 'flex' : 'none';
            if (typeof window.inicjalizujWskaznikMagazynu === 'function') window.inicjalizujWskaznikMagazynu();
            if (typeof window.sprawdzObecnoscGrafikuGlobal === 'function') window.sprawdzObecnoscGrafikuGlobal();
            if (typeof window.sprawdzBadgeRaportu === 'function') window.sprawdzBadgeRaportu();
            
            sprawdzPowiadomieniaMisje(user.uid, imieKrotkie, czyAdmin);
            sprawdzPowiadomieniaWiadomosci(user.uid, currentUserData.imie);
            sprawdzPowiadomieniaPracownicyGlobal();
            sprawdzPowiadomieniaTpsGlobal();

            const wAPK = window.NativeApp && typeof window.NativeApp.isNative === 'function' && window.NativeApp.isNative();
            const wymagaBiometrii = !noweLogowanie && !biometriaOdblokowana && wAPK
                && typeof window.pobierzBiometrieUzytkownika === 'function'
                && window.pobierzBiometrieUzytkownika();
            noweLogowanie = false;
            if (wymagaBiometrii) pokazBlokadeBiometryczna();

            window.dispatchEvent(new HashChangeEvent("hashchange"));
        } else {
            if (typeof window.zatrzymajNasluchPowiadomienWiadomosci === 'function') window.zatrzymajNasluchPowiadomienWiadomosci();
            currentUserData = null;
            document.getElementById('admin-push-testy')?.classList.add('hidden');
            document.getElementById('error-msg').innerText = "To konto nie ma przypisanego profilu pracownika. Skontaktuj się z administratorem.";
            try { await signOut(auth); } catch (e) { console.error(e); }
            biometriaOdblokowana = false;
            ukryjBlokadeBiometryczna();
            document.getElementById('login-screen').classList.remove('hidden');
            document.getElementById('app-screen').classList.add('hidden');
            const wskaznikRozmiaru = document.getElementById('header-storage-usage');
            if (wskaznikRozmiaru) wskaznikRozmiaru.classList.add('hidden');
        }
    } else {
        if (typeof window.zatrzymajNasluchPowiadomienWiadomosci === 'function') window.zatrzymajNasluchPowiadomienWiadomosci();
        currentUserData = null;
        biometriaOdblokowana = false;
        ukryjBlokadeBiometryczna();
        document.getElementById('admin-push-testy')?.classList.add('hidden');
        document.getElementById('login-screen').classList.remove('hidden');
        document.getElementById('app-screen').classList.add('hidden');
        const wskaznikRozmiaru = document.getElementById('header-storage-usage');
        if (wskaznikRozmiaru) wskaznikRozmiaru.classList.add('hidden');
        const badgeGrafiku = document.getElementById('grafik-badge');
        if (badgeGrafiku) badgeGrafiku.classList.add('hidden');
        const badgeRaportu = document.getElementById('raporty-badge');
        if (badgeRaportu) badgeRaportu.classList.add('hidden');
    }
});
