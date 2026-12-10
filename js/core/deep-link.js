'use strict';
// Deep link: cele powiadomień jako hash (#modul[/typ/klucz]) + wspólna logika otwarcia.
// Skrypty są klasyczne <script defer>, więc wszystkie funkcje występują na window.

// Klucz zapisu celu, gdy użytkownik nie jest zalogowany.
const KLUCZ_CELO_W_SESJONU = 'spapp_cel_powiadomienia';

// Rejestr celów. `wzorzec` to prefiks targetu (np. '#wiadomosci/w/');
// dla modułów bez elementu otwierającego jest null. `rola` to wymagana rola (np. 'admin'), albo null.
const CELE_POWIADOMIEN = [
    { modul: 'wiadomosci', wzorzec: '#wiadomosci/w/', otworzElement: 'otworzCzat', rola: null },
    { modul: 'notatki', wzorzec: '#notatki/n/', otworzElement: 'otworzModalNotatki', rola: 'admin' },
    { modul: 'planogramy', wzorzec: '#planogram/p/', otworzElement: 'otworzModalPlanogramu', rola: null },
    { modul: 'tpsy', wzorzec: '#tpsy/t/', otworzElement: 'otworzEdycjeTps', rola: null },
    { modul: 'marketing', wzorzec: '#marketing/m/', otworzElement: 'otworzPodgladMarketing', rola: null },
    { modul: 'raporty', wzorzec: '#raporty/r/', otworzElement: 'otworzModalRaportu', rola: null },
    { modul: 'sprzedaz', wzorzec: '#sprzedaz/d/', otworzElement: 'otworzDzien', rola: null },
    { modul: 'liczenie', wzorzec: '#liczenie/l/', otworzElement: 'otworzModalLiczenia', rola: null },
    { modul: 'premia', wzorzec: '#premia/w/', otworzElement: 'otworzSzczegolyWarunkuAdmin', rola: null },
    // Moduły bez elementu otwierającego (część to Etap 3).
    { modul: 'sprzatanie', wzorzec: null, otworzElement: null, rola: null },
    { modul: 'pracownicy', wzorzec: null, otworzElement: null, rola: null },
    { modul: 'grafik', wzorzec: null, otworzElement: null, rola: null },
    { modul: 'misje', wzorzec: null, otworzElement: null, rola: null },
    { modul: 'statystyki', wzorzec: null, otworzElement: null, rola: null },
    { modul: 'finanse', wzorzec: null, otworzElement: null, rola: null },
    { modul: 'dane', wzorzec: null, otworzElement: null, rola: null }
];

// Wywołanie funkcji otwierającej z rejestru: każda przyjmuje klucz (id, nazwa, data).
const WYWOLOWANIE_Z_FUNKCJA = {
    otworzCzat: (klucz) => window.otworzCzat(klucz, ''),
    otworzModalNotatki: (klucz) => window.otworzModalNotatki(klucz),
    otworzModalPlanogramu: (klucz) => window.otworzModalPlanogramu(klucz),
    otworzEdycjeTps: (klucz) => window.otworzEdycjeTps(klucz),
    otworzPodgladMarketing: (klucz) => window.otworzPodgladMarketing(klucz),
    otworzModalRaportu: (klucz) => window.otworzModalRaportu(klucz, true),
    otworzDzien: (klucz) => window.otworzDzien(klucz),
    otworzModalLiczenia: (klucz) => window.otworzModalLiczenia(klucz),
    otworzSzczegolyWarunkuAdmin: (klucz) => window.otworzSzczegolyWarunkuAdmin(klucz)
};

// Parsuje cel: '#modul' -> { modul, typ: null, klucz: null };
// '#modul/typ/klucz' -> { modul, typ, klucz } (klucz jest dekodowany).
// Puste lub nieznane -> null.
window.parsujCel = function(target) {
    if (typeof target !== 'string') return null;
    const s = target.trim();
    if (s.charAt(0) !== '#') return null;
    const czesc = s.slice(1);
    if (!czesc) return null;
    const parts = czesc.split('/');
    if (!parts[0]) return null;
    if (parts.length === 1) return { modul: parts[0], typ: null, klucz: null };
    if (parts.length !== 3 || !parts[1] || !parts[2]) return null;
    let klucz = parts[2];
    try { klucz = decodeURIComponent(klucz); } catch (e) { /* zostawiamy surowy klucz */ }
    return { modul: parts[0], typ: parts[1], klucz: klucz };
};

// ---- Ochrona przed podwójnym wykonaniem tego samego celu ----
let ostatniCel = null;
let ostatniCzas = 0;
const OPCJA_MAX_POWTORKOW = 1000;

function czekajNaBrakPowtorki(target) {
    const teraz = Date.now();
    if (target === ostatniCel && (teraz - ostatniCzas) < OPCJA_MAX_POWTORKOW) return false;
    ostatniCel = target;
    ostatniCzas = teraz;
    return true;
}

// ---- Odczyt/zapis celu (po niezalogowaniu lub z wczesnego listenera) ----

function zapiszCelGlobalnie(target) {
    try { sessionStorage.setItem(KLUCZ_CELO_W_SESJONU, target); return; } catch (e) { /* bez sessionStorage */ }
    try { localStorage.setItem(KLUCZ_CELO_W_SESJONU, target); } catch (e) { /* bez localStorage */ }
}

function odczytajZapisanyCel() {
    try { return sessionStorage.getItem(KLUCZ_CELO_W_SESJONU) || localStorage.getItem(KLUCZ_CELO_W_SESJONU); } catch (e) { return null; }
}

function czytajZapisanyCel() {
    const cel = odczytajZapisanyCel();
    if (cel) {
        try { sessionStorage.removeItem(KLUCZ_CELO_W_SESJONU); } catch (e) { /* ignore */ }
        try { localStorage.removeItem(KLUCZ_CELO_W_SESJONU); } catch (e) { /* ignore */ }
    }
    return cel;
}

window.zapamietajCelPowiadomienia = function(target) {
    if (typeof target === 'string' && target) zapiszCelGlobalnie(target);
};

// ---- Rejestr: znajdź wpis po prefiksie targetu ----

function znajdzWpis(target) {
    return CELE_POWIADOMIEN.find(w => w.wzorzec
        ? target.indexOf(w.wzorzec) === 0
        : target === '#' + w.modul) || null;
}

function czyZalogowany() {
    return typeof currentUserData !== 'undefined' && !!currentUserData;
}

// ---- Główna funkcja otwarcia celu ----

window.otworzZPowiadomienia = function(target) {
    if (typeof target !== 'string') return;
    const cel = window.parsujCel(target);
    if (!cel) return;
    if (!czekajNaBrakPowtorki(target)) return;
    const wpis = znajdzWpis(target);
    if (!wpis) return;
    if (wpis.rola && (!czyZalogowany() || currentUserData.rola !== wpis.rola)) return;
    if (!czyZalogowany()) {
        // Niezalogowany — cel trafia do zapisu; po zalogowaniu
        // auth.js wysyła hashchange and odbiera go (listener poniżej).
        zapiszCelGlobalnie(target);
        return;
    }
    // Przejście przez hash (router pokaże bazę modułu)...
    if (window.location.hash !== target) window.location.hash = target;
    // ...i dla celu elementu wywołamy funkcję otwierającą z rejestru.
    if (wpis.otworzElement && typeof window[wpis.otworzElement] === 'function') {
        const wywolanie = WYWOLOWANIE_Z_FUNKCJA[wpis.otworzElement];
        if (wywolanie) {
            wywolanie(cel.klucz);
            // Po udanym otwarciu czyścimy zapisany cel, by nie odpalił się
            // drugi raz przy późniejszej nawigacji (hashchange).
            czytajZapisanyCel();
        }
    }
};

// ---- Po starcie: cold start (np. kliknięcie w powiadomienie z zamkniętą aplikacją) ----

(function () {
    const hash = window.location.hash;
    if (hash) {
        const cel = window.parsujCel(hash);
        if (cel && cel.typ) {
            window.otworzZPowiadomienia(hash);
            return;
        }
    }
    // Zimny start bez hasha z typem: odbierz zapisany cel
    // (np. native-entry zapisał go przez zapamietajCelPowiadomienia
    // zanim deep-link.js się załadował).
    const zap = czytajZapisanyCel();
    if (zap) window.otworzZPowiadomienia(zap);
})();

// Po zalogowaniu: auth.js wysyła hashchange — odbierz zapisany cel.
window.addEventListener('hashchange', function () {
    const zap = czytajZapisanyCel();
    if (zap) otworzZPowiadomienia(zap);
});

// Kliknięcie w powiadomienie (PWA): service worker przechodzi do aplikacji
// z targetem i wysyła message { typ: 'spapp-nawigacja', target }.
if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
    navigator.serviceWorker.addEventListener('message', function (event) {
        if (event.data && event.data.typ === 'spapp-nawigacja' && event.data.target) {
            otworzZPowiadomienia(event.data.target);
        }
    });
}

// Eksport rejestru dla testów.
window.CELE_POWIADOMIEN = CELE_POWIADOMIEN;
