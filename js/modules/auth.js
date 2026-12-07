'use strict';
// Logowanie, wylogowanie i onAuthStateChanged (uruchamia aplikację — ładowany jako OSTATNI).

/* ==================== LOGOWANIE I AUTORYZACJA ==================== */

let noweLogowanie = false;
let biometriaOdblokowana = false;
let probyBiometrii = 0;
let blokadaWymuszona = false;
// Bez dostępnego pluginu/biometrii mechanizm blokady jest wyłączony na czas sesji.
let blokadaBiometriaWylaczona = false;
// null = nie sprawdzono jeszcze; true/false = wynik ostatniego sprawdzenia.
let wynikBiometrii = null;
// Ostatni przetworzony uid — do wykrywania faktyjnej zmiany sesji (nowe logowanie / inny user).
let ostatniUidSesji = null;

/* Czysta logika czasu bezczynności jest w js/core/czas-blokady.js (testowalna w Node). */
let ostatniaAktywnosc = Date.now();
let timerBezczynnosci = null;

function anulujTimerBezczynnosci() {
    if (timerBezczynnosci !== null) { clearTimeout(timerBezczynnosci); timerBezczynnosci = null; }
}

// Reset stanu mechanizmu blokady biometrycznej (wylogowanie / nowa sesja).
function resetStanBlokadyBiometrycznej() {
    blokadaBiometriaWylaczona = false;
    wynikBiometrii = null;
    biometriaOdblokowana = false;
    ostatniaAktywnosc = Date.now();
    anulujTimerBezczynnosci();
}

// Sprawdza, czy w tej sesji jest w ogóle dostępny plugin biometrii.
// Brak pluginu/biometrii -> blokada biometryczna jest trwale wyłączona,
// a aplikacja nie jest blokowana (sesja przechodzi bez blokady).
async function sprawdzBiometrieDostepna() {
    if (wynikBiometrii === null) {
        let dostepna = false;
        try {
            const natywne = window.NativeApp
                && typeof window.NativeApp.czyDostepnaBiometria === 'function'
                && await window.NativeApp.czyDostepnaBiometria();
            // Wymagamy też, by plugin weryfikacji istniał — inaczej nie ma czym odblokować.
            const plugin = window.NativeApp
                && typeof window.NativeApp.zweryfikujBiometrie === 'function';
            dostepna = !!(natywne && plugin);
        } catch (e) { dostepna = false; }
        wynikBiometrii = dostepna;
        if (!dostepna) {
            blokadaBiometriaWylaczona = true;
            biometriaOdblokowana = false;
            anulujTimerBezczynnosci();
            ukryjBlokadeBiometryczna();
        }
    }
    return wynikBiometrii === true;
}

function czasBezczynnosciMs() {
    const minuty = typeof window.pobierzCzasBiometriiUzytkownika === 'function'
        ? window.pobierzCzasBiometriiUzytkownika()
        : 1;
    return Math.max(1, Number(minuty) || 1) * 60 * 1000;
}

function zaplanujTimerBezczynnosci() {
    anulujTimerBezczynnosci();
    if (!currentUserData || biometriaOdblokowana || blokadaWymuszona) return;
    // Bez dostępnego pluginu/biometrii mechanizm blokady pozostaje wyłączony.
    if (blokadaBiometriaWylaczona) return;
    const wymaga = typeof window.pobierzBiometrieUzytkownika === 'function'
        && window.pobierzBiometrieUzytkownika();
    if (!wymaga) return;
    timerBezczynnosci = setTimeout(() => {
        timerBezczynnosci = null;
        if (blokadaBiometriaWylaczona) return;
        const helper = window.czyMinelaBezczynnosc;
        const minuty = typeof window.pobierzCzasBiometriiUzytkownika === 'function'
            ? window.pobierzCzasBiometriiUzytkownika() : 1;
        if (typeof helper === 'function' && helper(ostatniaAktywnosc, Date.now(), minuty)) {
            blokadaWymuszona = true;
            biometriaOdblokowana = false;
            pokazBlokadeBiometryczna();
        } else {
            zaplanujTimerBezczynnosci();
        }
    }, czasBezczynnosciMs() + 250);
}

function odswiezZnacznikAktywnosci() {
    ostatniaAktywnosc = Date.now();
    zaplanujTimerBezczynnosci();
}

function zablokujPrzyPowrocie() {
    if (!currentUserData) return;
    if (blokadaBiometriaWylaczona) return;
    const byloOknoSystemowe = window.NativeApp && typeof window.NativeApp.czyByloOknoSystemowe === 'function'
        && window.NativeApp.czyByloOknoSystemowe();
    const wOknieSystemowym = byloOknoSystemowe
        || (window.NativeApp && typeof window.NativeApp.czyTrwaOknoSystemowe === 'function'
            && window.NativeApp.czyTrwaOknoSystemowe());
    if (wOknieSystemowym) {
        // Powrót z okna systemowego (aparat/biometria/push) — nie blokujemy od razu,
        // ale wznawiamy timer odmierzany od momentu powrotu (blokada po progu).
        if (typeof window.NativeApp.skonsumujOknoSystemowe === 'function') window.NativeApp.skonsumujOknoSystemowe();
        ostatniaAktywnosc = Date.now();
        zaplanujTimerBezczynnosci();
        return;
    }
    const wymaga = typeof window.pobierzBiometrieUzytkownika === 'function'
        && window.pobierzBiometrieUzytkownika();
    if (!wymaga) return;
    biometriaOdblokowana = false;
    blokadaWymuszona = true;
    ostatniaAktywnosc = Date.now() - czasBezczynnosciMs() - 1000;
    pokazBlokadeBiometryczna();
}

function ustawBlokadeTresci(zablokowana) {
    const app = document.getElementById('app-screen');
    if (!app) return;
    if (zablokowana) {
        app.setAttribute('inert', '');
        app.setAttribute('aria-hidden', 'true');
    } else {
        app.removeAttribute('inert');
        app.removeAttribute('aria-hidden');
    }
}

function pokazBlokadeBiometryczna() {
    const blokada = document.getElementById('blokada-biometryczna');
    const blad = document.getElementById('biometria-blad');
    probyBiometrii = 0;
    // Każde nowe żądanie blokady przywraca przycisk „Odblokuj”.
    const przyciskOdblokuj = document.getElementById('biometria-odblokuj');
    if (przyciskOdblokuj) { przyciskOdblokuj.classList.remove('hidden'); przyciskOdblokuj.removeAttribute('disabled'); }
    anulujTimerBezczynnosci();
    if (blad) { blad.innerText = ''; blad.classList.add('hidden'); }
    if (blokada) {
        const juzWidoczna = !blokada.classList.contains('hidden');
        blokada.classList.remove('hidden');
        ustawBlokadeTresci(true);
        document.body.style.overflow = 'hidden';
        if (!juzWidoczna) {
            const przycisk = document.getElementById('biometria-odblokuj');
            if (przycisk && typeof przycisk.focus === 'function') przycisk.focus();
        }
    }
}

function ukryjBlokadeBiometryczna() {
    blokadaWymuszona = false;
    document.getElementById('blokada-biometryczna')?.classList.add('hidden');
    ustawBlokadeTresci(false);
    document.body.style.overflow = '';
    odswiezZnacznikAktywnosci();
}

window.odblokujBiometria = async function () {
    // Po 2. nieudanej próbie tylko Wyloguj — nie ma co ponawiać próby.
    if (probyBiometrii >= 2) return;
    const blad = document.getElementById('biometria-blad');
    const dostepna = window.NativeApp && typeof window.NativeApp.zweryfikujBiometrie === 'function';
    if (!dostepna) {
        // Brak pluginu w tej wersji APK nie może zablokować aplikacji — przepuszczamy sesję.
        biometriaOdblokowana = true;
        blokadaWymuszona = false;
        ostatniaAktywnosc = Date.now();
        ukryjBlokadeBiometryczna();
        return;
    }
    const ok = await window.NativeApp.zweryfikujBiometrie('Odblokuj aplikację');
    if (ok) {
        biometriaOdblokowana = true;
        blokadaWymuszona = false;
        ostatniaAktywnosc = Date.now();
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
    // Po 2. nieudanej próbie trwale wyłączamy przycisk „Odblokuj”.
    if (probyBiometrii >= 2) {
        const przycisk = document.getElementById('biometria-odblokuj');
        if (przycisk) { przycisk.classList.add('hidden'); przycisk.setAttribute('disabled', 'disabled'); }
    }
};

let sluchaczeAplikacjiZarejestrowani = false;

function rejestrujSluchaczeAplikacji() {
    if (sluchaczeAplikacjiZarejestrowani) return;
    const b = window.NativeBridge;
    if (!b || !b.App || typeof b.App.addListener !== 'function') return;
    sluchaczeAplikacjiZarejestrowani = true;

    // Wyjście na pulpit telefonu powoduje ponowne żądanie biometrii po powrocie.
    // Okno systemowe (aparat/biometria/push) jest wyłączone z blokady.
    b.App.addListener('appStateChange', (stan) => {
        if (!stan || !stan.isActive) {
            biometriaOdblokowana = false;
            return;
        }
        zablokujPrzyPowrocie();
    });

    // Przycisk wstecz Androida zachowuje się jak Esc w aplikacji.
    b.App.addListener('backButton', () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
}
rejestrujSluchaczeAplikacji();
document.addEventListener('DOMContentLoaded', rejestrujSluchaczeAplikacji);

let sluchaczeBezczynnosciZarejestrowani = false;

function rejestrujSluchaczeBezczynnosci() {
    if (sluchaczeBezczynnosciZarejestrowani) return;
    sluchaczeBezczynnosciZarejestrowani = true;

    // Znacznik bezczynności żyje tylko w pamięci — nigdy nie ufamy zapisowi
    // z localStorage jako warunkowi bezpieczeństwa.
    let ostatniZapis = 0;
    const odnotuj = () => {
        const teraz = Date.now();
        if (teraz - ostatniZapis < 1000) return; // throttling
        ostatniZapis = teraz;
        if (!blokadaWymuszona) odswiezZnacznikAktywnosci();
    };
    ['pointerdown', 'keydown', 'touchstart', 'click'].forEach((typ) => {
        document.addEventListener(typ, odnotuj, { passive: true });
    });

    // Zablokowanie ekranu telefonu nie zawsze wywołuje appStateChange.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            biometriaOdblokowana = false;
            anulujTimerBezczynnosci();
            ostatniaAktywnosc = Date.now() - czasBezczynnosciMs() - 1000;
        } else {
            zablokujPrzyPowrocie();
        }
    });
    window.addEventListener('pageshow', () => zablokujPrzyPowrocie());
    // Capacitor resume bywa wysyłany bez appStateChange w starszych wersjach.
    document.addEventListener('resume', () => zablokujPrzyPowrocie());
}

rejestrujSluchaczeBezczynnosci();
document.addEventListener('DOMContentLoaded', () => {
    rejestrujSluchaczeBezczynnosci();
    odswiezTloLogowania();
    // Wczesne sprawdzenie dostępności biometrii — brak pluginu wyłącza blokadę
    // na czas sesji, zanim ktokolwiek zdąży zobaczyć nakładkę.
    sprawdzBiometrieDostepna();
});

// Tło bramkowe (assets/tla) na body — ekran logowania oraz ekran główny (menu),
// na całej stronie, identycznie jak na nakładce blokady biometrycznej.
function odswiezTloLogowania() {
    const login = document.getElementById('login-screen');
    const menu = document.getElementById('menu-tiles');
    const widoczne = (!!login && !login.classList.contains('hidden'))
        || (!!menu && !menu.classList.contains('hidden'));
    document.body.classList.toggle('tlo-logowania', widoczne);
}
window.odswiezTloLogowania = odswiezTloLogowania;

function bindPrzelacznikaBiometrii() {
    const pole = document.getElementById('biometria-dd');
    if (!pole || pole.dataset.bound === '1') return;
    pole.dataset.bound = '1';
    // Jedno pole: Wyłączona / Po 1 / 3 / 5 minutach — zachowuje flagę + czas.
    if (typeof window.pobierzBiometrieUzytkownika === 'function'
        && typeof window.pobierzCzasBiometriiUzytkownika === 'function') {
        const wlaczona = window.pobierzBiometrieUzytkownika();
        pole.value = wlaczona ? String(window.pobierzCzasBiometriiUzytkownika()) : 'off';
    }
    pole.addEventListener('change', () => {
        const wartosc = pole.value;
        if (wartosc === 'off') {
            window.ustawBiometrieUzytkownika(false);
            return;
        }
        if (typeof window.ustawCzasBiometriiUzytkownika === 'function') {
            window.ustawCzasBiometriiUzytkownika(wartosc, false);
        }
        window.ustawBiometrieUzytkownika(true);
    });
}
bindPrzelacznikaBiometrii();
document.addEventListener('DOMContentLoaded', bindPrzelacznikaBiometrii);

window.ustawBiometrieUzytkownika = async function (wlaczony) {
    const zalaczone = !!wlaczony;
    const wAPK = window.NativeApp && typeof window.NativeApp.isNative === 'function' && window.NativeApp.isNative();
    const czas = typeof window.pobierzCzasBiometriiUzytkownika === 'function'
        ? window.pobierzCzasBiometriiUzytkownika() : 1;

    if (!zalaczone) {
        if (!currentUserData) return;
        try {
            await setDoc(doc(db, 'preferencje_uzytkownika', currentUserData.uid), {
                biometria: false, czasBiometrii: czas, updatedAt: new Date().toISOString()
            }, { merge: true });
            window.ustawFlageBiometrii?.(false);
            anulujTimerBezczynnosci();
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
            biometria: true, czasBiometrii: czas, updatedAt: new Date().toISOString()
        }, { merge: true });
        window.ustawFlageBiometrii?.(true);
        if (typeof window.ustawCzasBiometriiUzytkownika === 'function') {
            window.ustawCzasBiometriiUzytkownika(czas, false);
        }
        biometriaOdblokowana = true;
        odswiezZnacznikAktywnosci();
        zaplanujTimerBezczynnosci();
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
    // Świeże logowanie hasłem jest wystarczającym uwierzytelnieniem — zdejmujemy
    // wstępną nakładkę, jeśli została nałożona przed odczytem preferencji.
    if (blokadaWymuszona) ukryjBlokadeBiometryczna();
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
    anulujTimerBezczynnosci();
    // Reset stanu blokady — nowe logowanie ponownie oceni dostępność biometrii.
    resetStanBlokadyBiometrycznej();
    ukryjBlokadeBiometryczna();
    window.location.hash = "";
    // Usuwamy token jeszcze jako zalogowany użytkownik (reguły Firestore wymagają auth).
    if (typeof window.wyczyscTokenPush === 'function') {
        try { await window.wyczyscTokenPush(); } catch (e) { /* ignore */ }
    }
    signOut(auth);
};

/* Natychmiastowa nakładka — zanim getDoc/wczytajPreferencje zdążą odczytać
   Firestore. Decyzja z cache: włączona lub nieznana -> blokujemy od razu;
   wyłączona -> przepuszczamy, żeby nie migować nakładką. */
function ustawWstepnaBlokade() {
    const cache = typeof window.pobierzBiometrieZCache === 'function'
        ? window.pobierzBiometrieZCache() : null;
    const wAPK = window.NativeApp && typeof window.NativeApp.isNative === 'function'
        && window.NativeApp.isNative();
    // Świeże logowanie hasłem nie pokazuje wstępnej nakładki (noweLogowanie === true),
    // żeby nie blokować użytkownika po wpisaniu poprawnego hasła.
    if (wAPK && cache !== false && !noweLogowanie) {
        blokadaWymuszona = true;
        biometriaOdblokowana = false;
        ostatniaAktywnosc = Date.now() - czasBezczynnosciMs() - 1000;
        pokazBlokadeBiometryczna();
    }
}

onAuthStateChanged(auth, async (user) => {
    if (user) {
        // Nowa sesja (inny user / nowe logowanie) — reset stanu blokady i ocena ponownie.
        if (user.uid !== ostatniUidSesji) {
            resetStanBlokadyBiometrycznej();
            ostatniUidSesji = user.uid;
        }
        ustawWstepnaBlokade();
        document.getElementById('login-screen').classList.add('hidden');
        odswiezTloLogowania();
        document.getElementById('app-screen').classList.remove('hidden');
        ustawBiezacaDateWNaglowku();
        const [docSnap] = await Promise.all([
            getDoc(doc(db, "uzytkownicy", user.uid)),
            // Preferencje potrzebują tylko uid — pobieramy je równolegle z profilem.
            typeof window.wczytajPreferencjeUzytkownika === 'function'
                ? window.wczytajPreferencjeUzytkownika(user.uid)
                : Promise.resolve()
        ]);
        if (docSnap.exists() && docSnap.data().imie) {
            currentUserData = { ...docSnap.data(), uid: user.uid };
            const imieKrotkie = pobierzImieKrotkie(currentUserData.imie);
            document.getElementById('profile-btn-label').innerText = imieKrotkie;
            const czyAdmin = currentUserData.rola === 'admin';
            document.getElementById('admin-daily-section').classList.toggle('hidden', !czyAdmin);
            document.getElementById('tile-pracownicy').style.display = czyAdmin ? 'flex' : 'none';
            // Statystyki są dostępne dla wszystkich zalogowanych użytkowników.
            document.getElementById('tile-statystyki').style.display = 'flex';
            document.getElementById('tile-finanse').style.display = czyAdmin ? 'flex' : 'none';
            document.getElementById('tile-notatki').style.display = czyAdmin ? 'flex' : 'none';
            document.getElementById('tile-dane').style.display = czyAdmin ? 'flex' : 'none';
            if (typeof window.uruchomPrzypomnieniaNotatek === 'function') window.uruchomPrzypomnieniaNotatek();
            if (typeof window.inicjalizujWskaznikMagazynu === 'function') window.inicjalizujWskaznikMagazynu();
            if (typeof window.sprawdzObecnoscGrafikuGlobal === 'function') window.sprawdzObecnoscGrafikuGlobal();
            if (typeof window.sprawdzBadgeRaportu === 'function') window.sprawdzBadgeRaportu();
            
            sprawdzPowiadomieniaMisje(user.uid, imieKrotkie, czyAdmin);
            sprawdzPowiadomieniaWiadomosci(user.uid, currentUserData.imie);
            sprawdzPowiadomieniaPracownicyGlobal();
            sprawdzPowiadomieniaTpsGlobal();
            if (typeof window.sprawdzPowiadomieniaMarketingGlobal === 'function') window.sprawdzPowiadomieniaMarketingGlobal();

            const wAPK = window.NativeApp && typeof window.NativeApp.isNative === 'function' && window.NativeApp.isNative();
            const biometriaWlaczona = typeof window.pobierzBiometrieUzytkownika === 'function'
                && window.pobierzBiometrieUzytkownika();
            // Brak pluginu/biometrii — wyłączamy mechanizm blokady, nie blokujemy.
            const dostepnaBiometria = wAPK && await sprawdzBiometrieDostepna();
            const wymagaBiometrii = !noweLogowanie && !biometriaOdblokowana && dostepnaBiometria && biometriaWlaczona;
            noweLogowanie = false;
            if (!biometriaWlaczona || !dostepnaBiometria) {
                // Biometria wyłączona w Firestore lub niedostępna — ukrywamy wstępną nakładkę.
                biometriaOdblokowana = false;
                ukryjBlokadeBiometryczna();
            } else if (wymagaBiometrii || blokadaWymuszona) {
                pokazBlokadeBiometryczna();
            }
            if (biometriaWlaczona && wAPK && dostepnaBiometria) zaplanujTimerBezczynnosci();

            window.dispatchEvent(new HashChangeEvent("hashchange"));
        } else {
            if (typeof window.zatrzymajNasluchPowiadomienWiadomosci === 'function') window.zatrzymajNasluchPowiadomienWiadomosci();
            if (typeof window.zatrzymajPrzypomnieniaNotatek === 'function') window.zatrzymajPrzypomnieniaNotatek();
            currentUserData = null;

            document.getElementById('error-msg').innerText = "To konto nie ma przypisanego profilu pracownika. Skontaktuj się z administratorem.";
            try { await signOut(auth); } catch (e) { console.error(e); }
            resetStanBlokadyBiometrycznej();
            ukryjBlokadeBiometryczna();
            document.getElementById('login-screen').classList.remove('hidden');
            odswiezTloLogowania();
            document.getElementById('app-screen').classList.add('hidden');
            const wskaznikRozmiaru = document.getElementById('header-storage-usage');
            if (wskaznikRozmiaru) wskaznikRozmiaru.classList.add('hidden');
        }
    } else {
        if (typeof window.zatrzymajNasluchPowiadomienWiadomosci === 'function') window.zatrzymajNasluchPowiadomienWiadomosci();
        if (typeof window.zatrzymajPrzypomnieniaNotatek === 'function') window.zatrzymajPrzypomnieniaNotatek();
        currentUserData = null;
        resetStanBlokadyBiometrycznej();
        ostatniUidSesji = null;
        ukryjBlokadeBiometryczna();

        document.getElementById('login-screen').classList.remove('hidden');
        odswiezTloLogowania();
        document.getElementById('app-screen').classList.add('hidden');
        const wskaznikRozmiaru = document.getElementById('header-storage-usage');
        if (wskaznikRozmiaru) wskaznikRozmiaru.classList.add('hidden');
        const badgeGrafiku = document.getElementById('grafik-badge');
        if (badgeGrafiku) badgeGrafiku.classList.add('hidden');
        const badgeRaportu = document.getElementById('raporty-badge');
        if (badgeRaportu) badgeRaportu.classList.add('hidden');
    }
});
