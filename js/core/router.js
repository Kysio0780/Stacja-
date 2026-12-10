'use strict';
// Routing po hashu (#menu, #grafik, ...) i otwieranie modułów.

/* ROUTING */
window.addEventListener("hashchange", () => {
    const hash = window.location.hash;
    // Hash z parametrem (#wiadomosci/w/x) — router porównuje bazę (pierwszy segment).
    const slashIdx = hash.indexOf("/");
    const baza = slashIdx === -1 ? hash : hash.substring(0, slashIdx);
    ['modul-sprzedaz', 'modul-premia', 'modul-grafik', 'modul-pracownicy', 'modul-sprzatanie', 'modul-planogram', 'modul-misje', 'modul-statystyki', 'modul-wiadomosci', 'modul-marketing', 'modul-tpsy', 'modul-liczenie', 'modul-raporty', 'modul-finanse', 'modul-notatki', 'modul-dane', 'menu-tiles'].forEach(id => {
        document.getElementById(id).classList.add('hidden');
    });

    if (baza === "#wiadomosci") {
        if (typeof window.uruchomNasluchPowiadomienWiadomosci === 'function') window.uruchomNasluchPowiadomienWiadomosci();
    } else if (typeof window.zatrzymajNasluchPowiadomienWiadomosci === 'function') {
        window.zatrzymajNasluchPowiadomienWiadomosci();
    }

    if (baza === "#menu" || baza === "") {
        document.getElementById('menu-tiles').classList.remove('hidden');
        if (currentUserData) {
            const imieKrotkie = pobierzImieKrotkie(currentUserData.imie);
            sprawdzPowiadomieniaMisje(currentUserData.uid, imieKrotkie, currentUserData.rola === 'admin');
            sprawdzPowiadomieniaWiadomosci(currentUserData.uid, currentUserData.imie);
            sprawdzPowiadomieniaPracownicyGlobal();
            sprawdzPowiadomieniaTpsGlobal();
            if (typeof window.sprawdzPowiadomieniaMarketingGlobal === 'function') window.sprawdzPowiadomieniaMarketingGlobal();
            if (typeof window.sprawdzObecnoscGrafikuGlobal === 'function') window.sprawdzObecnoscGrafikuGlobal();
            if (typeof window.sprawdzBadgeRaportu === 'function') window.sprawdzBadgeRaportu();
            if (typeof window.sprawdzPowiadomieniaPlanogramyGlobal === 'function') window.sprawdzPowiadomieniaPlanogramyGlobal();
            if (typeof window.sprawdzPowiadomieniaNotatkiGlobal === 'function') window.sprawdzPowiadomieniaNotatkiGlobal();
        }
    } else if (baza === "#tpsy") {
        document.getElementById('modul-tpsy').classList.remove('hidden');
        window.toggleFormularzDodajTps(false);
        window.zaladujModulTps();
    } else if (baza === "#sprzedaz") {
        document.getElementById('modul-sprzedaz').classList.remove('hidden');
        if (typeof window.pokazWidokMiesieczny === 'function') {
            window.pokazWidokMiesieczny();
        } else {
            const kontener = document.getElementById('monthly-table-container');
            if (kontener) kontener.innerHTML = "Moduł sprzedaży nie został załadowany. Odśwież stronę (Ctrl+F5).";
            console.error("Brak window.pokazWidokMiesieczny — nie wykonał się js/modules/sprzedaz.js.");
        }
    } else if (baza === "#premia") {
        document.getElementById('modul-premia').classList.remove('hidden');
        if (!document.getElementById('premia-miesiac').value) {
            document.getElementById('premia-miesiac').value = pobierzBiezacyOkresSystemowy().miesiacStr;
        }
        const czyAdmin = currentUserData && currentUserData.rola === 'admin';
        document.getElementById('admin-premia-panel').classList.toggle('hidden', !czyAdmin);
        document.getElementById('admin-dodatkowa-premia-wrapper').classList.toggle('hidden', !czyAdmin);
        if (czyAdmin) wypelnijSelectPracownikow('admin-dp-pracownik');
        window.zaladujModulPremia();
    } else if (baza === "#grafik") {
        document.getElementById('modul-grafik').classList.remove('hidden');
        const biezacyMiesiacGrafiku = (typeof pobierzBiezacyOkresSystemowy === 'function')
            ? pobierzBiezacyOkresSystemowy().miesiacStr
            : '';
        if (biezacyMiesiacGrafiku) document.getElementById('grafik-miesiac').value = biezacyMiesiacGrafiku;
        window.zaladujGrafikInteraktywny();
    } else if (baza === "#misje") {
        document.getElementById('modul-misje').classList.remove('hidden');
        document.getElementById('admin-misje-wrapper').classList.toggle('hidden', !(currentUserData && currentUserData.rola === 'admin'));
        window.zaladujMisje();
    } else if (baza === "#wiadomosci") {
        document.getElementById('modul-wiadomosci').classList.remove('hidden');
        document.getElementById('tab-wszystkie').classList.toggle('hidden', !(currentUserData && currentUserData.rola === 'admin'));
        window.zaladujWiadomosci();
    } else if (baza === "#marketing") {
        document.getElementById('modul-marketing').classList.remove('hidden');
        window.zaladujMarketing();
    } else if (baza === "#sprzatanie") {
        document.getElementById('modul-sprzatanie').classList.remove('hidden');
        const b = pobierzBiezacyOkresSystemowy();
        document.getElementById('sprzatanie-miesiac').value = b.miesiacStr;
        document.getElementById('sprzatanie-okres').value = b.okresStr;
        window.zaladujSprzatanie();
    } else if (baza === "#planogram") {
        document.getElementById('modul-planogram').classList.remove('hidden');
        document.getElementById('admin-planogram-kategoria-panel').classList.toggle('hidden', !(currentUserData && currentUserData.rola === 'admin'));
        window.zaladujPlanogramyMenu();
        if (typeof window.sprawdzPowiadomieniaPlanogramyGlobal === 'function') window.sprawdzPowiadomieniaPlanogramyGlobal();
    } else if (baza === "#pracownicy") {
        document.getElementById('modul-pracownicy').classList.remove('hidden');
        window.zaladujlistePracownikow();
    } else if (baza === "#statystyki") {
        document.getElementById('modul-statystyki').classList.remove('hidden');
    } else if (baza === "#liczenie") {
        document.getElementById('modul-liczenie').classList.remove('hidden');
        window.zaladujLiczenie();
    } else if (baza === "#raporty") {
        document.getElementById('modul-raporty').classList.remove('hidden');
        window.zaladujRaporty();
    } else if (baza === "#notatki") {
        if (!(currentUserData && currentUserData.rola === 'admin')) { window.location.hash = "#menu"; return; }
        document.getElementById('modul-notatki').classList.remove('hidden');
        if (typeof window.zaladujNotatki === 'function') window.zaladujNotatki();
    } else if (baza === "#finanse") {
        if (!(currentUserData && currentUserData.rola === 'admin')) { window.location.hash = "#menu"; return; }
        document.getElementById('modul-finanse').classList.remove('hidden');
        window.przelaczTabFinanse('prognoza');
    } else if (baza === "#dane") {
        document.getElementById('modul-dane').classList.remove('hidden');
        window.pokazPodgladKategorii();
    } else if (baza === "#dzien") {
        document.getElementById('modul-sprzedaz').classList.remove('hidden');
        document.getElementById('view-monthly').classList.add('hidden');
        document.getElementById('view-daily').classList.remove('hidden');
    }

    // Tło bramkowe na całej stronie: ekran główny (menu) — jak na logowaniu i blokadzie biometrycznej.
    if (typeof window.odswiezTloLogowania === 'function') window.odswiezTloLogowania();
});

window.otworzModul = (nazwa) => { window.location.hash = "#" + nazwa; };

/* ---------- Wygląd menu głównego: Lista / 2 kolumny / Ikony ---------- */
const MENU_WIDOK_KEY = 'sklep_menu_widok';
function prawidlowyWidokMenu(widok) {
    return ['lista', 'kol2', 'ikony'].includes(widok) ? widok : 'kol2';
}
function zastosujWidokMenu(widok) {
    const menu = document.getElementById('menu-tiles');
    if (menu) menu.dataset.widok = widok;
    const select = document.getElementById('menu-widok-dd');
    if (select) select.value = widok;
}
window.zmienWidokMenu = function (widok) {
    const poprawny = prawidlowyWidokMenu(widok);
    if (typeof localStorage !== 'undefined') localStorage.setItem(MENU_WIDOK_KEY, poprawny);
    zastosujWidokMenu(poprawny);
};

// Domyślnie „2 kolumny”; zapamiętany wybór per urządzenie (localStorage) wygrywa po powrocie.
zastosujWidokMenu(prawidlowyWidokMenu(typeof localStorage !== 'undefined' ? localStorage.getItem(MENU_WIDOK_KEY) : null));

// Tooltip/aria-label z nazwy kafelka (widoczne w wariancie „Ikony” jako title).
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#menu-tiles .tile').forEach(tile => {
        const nazwa = Array.from(tile.children).find(s => s.tagName === 'SPAN'
            && !s.classList.contains('tile-icon-chip') && !s.classList.contains('notification-badge'));
        if (!nazwa) return;
        const tekst = nazwa.textContent.trim();
        if (tekst && !tile.getAttribute('title')) tile.setAttribute('title', tekst);
        if (tekst && !tile.getAttribute('aria-label')) tile.setAttribute('aria-label', tekst);
    });
});
