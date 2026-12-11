'use strict';
// Elementy wspólne UI: modal informacji, menu użytkownika, sekcje rozwijane, przycisk cofania/Esc.

window.otworzModalInfo = () => document.getElementById('modal-info-app').classList.remove('hidden');
window.zamknijModalInfo = () => document.getElementById('modal-info-app').classList.add('hidden');

// Własne funkcje zamykające — sprzątają stan modułu, nie tylko ukrywają okno.
const ZAMYKANIE_OKIEN = {
    'modal-nowa-wiadomosc': 'zamknijModalNowejWiadomosci',
    'modal-podglad-wiadomosci': 'zamknijModalPodgladuWiadomosci',
    'modal-marketing': 'zamknijModalMarketing',
    'modal-marketing-podglad': 'zamknijPodgladMarketing',
    'modal-obecnosc-grafik': 'zamknijModalObecnosciGrafiku',
    'modal-polka': 'zamknijModalPolki',
    'modal-planogram-szczegoly': 'zamknijModalPlanogramu',
    'modal-zmien-haslo': 'zamknijModalZmianyHasla',
    'modal-uniwersalna-misja': 'zamknijModalUniwersalnaMisja',
    'modal-szczegoly-pracownika': 'zamknijEdycjePracownika',
    'modal-premia-warunki': 'zamknijModalPremiaWarunki',
    'modal-grafik-komorka': 'zamknijModalKomorkiGrafiku',
    'modal-grafik-druk': 'zamknijModalDrukuGrafiku',
    'modal-liczenie': 'zamknijModalLiczenia',
    'modal-raport': 'zamknijModalRaportu',
    'modal-fin-kolumny': 'zamknijModalFinKolumny',
    'modal-notatki': 'zamknijModalNotatki'
};

window.toggleDropdownMenu = (e) => {
    e.stopPropagation();
    document.getElementById('user-dropdown-menu').classList.toggle('hidden');
};

window.zamknijDropdownMenu = () => {
    const menu = document.getElementById('user-dropdown-menu');
    if (menu) menu.classList.add('hidden');
};

document.addEventListener('click', window.zamknijDropdownMenu);

window.toggleCollapsible = function(id, arrowId) {
    const content = document.getElementById(id);
    const arrow = document.getElementById(arrowId);
    content.classList.toggle('open');
    arrow.innerText = content.classList.contains('open') ? "▲ Zwiń" : "▼ Rozwiń";
};

function obsluzCofanie() {
    window.zamknijDropdownMenu();
    window.zamknijModalInfo();
    const oknoAparatu = document.getElementById('modal-aparat');
    if (oknoAparatu && !oknoAparatu.classList.contains('hidden')) {
        if (typeof window.zamknijAparat === 'function') window.zamknijAparat();
        else oknoAparatu.classList.add('hidden');
        return;
    }
    const oknoZoom = document.getElementById('modal-zoom-zdjecia');
    if (oknoZoom && !oknoZoom.classList.contains('hidden')) {
        if (typeof window.zamknijZoomZdjecia === 'function') window.zamknijZoomZdjecia();
        else oknoZoom.classList.add('hidden');
        return;
    }
    // Okno czatu zamykamy jako pierwsze — wstecz nie ma przechodzić do menu w tle.
    const menuZalacznika = document.getElementById('czat-zalacznik-menu');
    if (menuZalacznika && !menuZalacznika.classList.contains('hidden')) {
        if (typeof window.zamknijMenuZalacznikaCzatu === 'function') window.zamknijMenuZalacznikaCzatu();
        else menuZalacznika.classList.add('hidden');
        return;
    }
    const oknoCzatu = document.getElementById('modal-czat');
    if (oknoCzatu && !oknoCzatu.classList.contains('hidden')) {
        if (typeof window.zamknijCzat === 'function') window.zamknijCzat();
        else oknoCzatu.classList.add('hidden');
        return;
    }
    // Każde otwarte okno jest traktowane osobno — lista na sztywno pomijała
    // np. marketing i okno obecności, przez co wstecz cofał okna pod spodem.
    const otwarte = Array.from(document.querySelectorAll('.modal-overlay, .modal-image-overlay'))
        .filter(el => !el.classList.contains('hidden'));
    if (otwarte.length) {
        const el = otwarte[otwarte.length - 1];
        const nazwa = ZAMYKANIE_OKIEN[el.id];
        const zamknij = nazwa ? window[nazwa] : null;
        if (typeof zamknij === 'function') zamknij();
        else el.classList.add('hidden');
        return;
    }
    const hash = window.location.hash;
    if (hash === '#dzien') window.location.hash = '#sprzedaz';
    else if (hash && hash !== '#menu') window.location.hash = '#menu';
}

window.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && document.activeElement?.getAttribute('role') === 'button') {
        e.preventDefault();
        document.activeElement.click();
    }
    if (e.key === 'Escape') obsluzCofanie();
    if (e.key !== 'Tab') return;

    // Focus trap: Tab nie może wyjść z otwartego okna modalnego.
    const modal = Array.from(document.querySelectorAll('.modal-overlay, .modal-image-overlay'))
        .find(el => !el.classList.contains('hidden') && el.getClientRects().length > 0);
    if (!modal) return;
    const focusable = Array.from(modal.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        .filter(el => el.getClientRects().length > 0);
    if (!focusable.length) {
        e.preventDefault();
        modal.focus();
        return;
    }
    const pierwszy = focusable[0];
    const ostatni = focusable[focusable.length - 1];
    if (!modal.contains(document.activeElement)) {
        e.preventDefault();
        pierwszy.focus();
    } else if (e.shiftKey && document.activeElement === pierwszy) {
        e.preventDefault();
        ostatni.focus();
    } else if (!e.shiftKey && document.activeElement === ostatni) {
        e.preventDefault();
        pierwszy.focus();
    }
});

window.addEventListener('contextmenu', (e) => {
    const tag = e.target.tagName.toLowerCase();
    if (['input', 'textarea', 'select'].includes(tag)) return;
    e.preventDefault();
    obsluzCofanie();
});

/* Dostępność: fokus trafia do otwartego okna i wraca po jego zamknięciu. */
(function () {
    const SEL = '.modal-overlay, .modal-image-overlay';
    let ostatniElement = null;

    function aktywnyModal() {
        return Array.from(document.querySelectorAll(SEL)).find(el => !el.classList.contains('hidden')) || null;
    }

    const obserwator = new MutationObserver(() => {
        const modal = aktywnyModal();
        document.body.classList.toggle("modal-open", !!modal);
        if (modal) {
            if (modal.contains(document.activeElement)) return;
            const poprzedni = document.activeElement;
            // Styl okna jest aktualny dopiero w kolejnej klatce — wtedy focus() działa.
            requestAnimationFrame(() => {
                if (modal.classList.contains('hidden') || modal.contains(document.activeElement)) return;
                ostatniElement = poprzedni;
                const cel = modal.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
                (cel || modal).focus();
            });
        } else if (ostatniElement) {
            if (document.contains(ostatniElement) && typeof ostatniElement.focus === 'function') ostatniElement.focus();
            ostatniElement = null;
        }
    });

    document.addEventListener('DOMContentLoaded', () => {
        document.querySelectorAll(SEL).forEach(el => {
            if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
        });
        // Kafelki menu to divy z onclick — udostępniamy je klawiaturze i czytnikowi.
        document.querySelectorAll('.tile[onclick]').forEach(el => {
            if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
            if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
            if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', (el.innerText || '').trim());
        });
        // Zamknięcie aplikacji ma sens tylko w Capacitorze.
        if (window.NativeApp && typeof window.NativeApp.isNative === 'function' && !window.NativeApp.isNative()) {
            document.querySelectorAll('.close-app-btn').forEach(el => el.classList.add('hidden'));
        }
        obserwator.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
    });
})();

/* Stacja UI — przycisk X w każdym modalu, korzystający z istniejącej funkcji zamykającej. */
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        const content = overlay.querySelector('.modal-content');
        if (!content || content.querySelector('.modal-close')) return;
        // Najpierw mapa określonych modali: wskazuje dokładną funkcję zamykającą.
        // Dopiero potem szukamy przycisku w DOM — ale nie elementów, które tylko
        // zawierają w onclick słowo "zamknij" w innym kontekście (np. Aparat →
        // zamknijWyborZdjecia), bo ich kliknięcie otwiera aparat zamiast zamykać modal.
        const closeName = ZAMYKANIE_OKIEN[overlay.id] || '';
        const closeBtn = Array.from(overlay.querySelectorAll('button[onclick]'))
            .find(b => {
                const onclick = b.getAttribute('onclick') || '';
                if (!/zamknij/i.test(onclick)) return false;
                if (/WyborZdjecia|otworzAparat/i.test(onclick)) return false;
                return true;
            });
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'modal-close';
        x.setAttribute('aria-label', 'Zamknij okno');
        x.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
        x.addEventListener('click', () => {
            if (closeName && typeof window[closeName] === 'function') {
                window[closeName]();
                return;
            }
            if (closeBtn) closeBtn.click();
            else overlay.classList.add('hidden');
        });
        content.insertBefore(x, content.firstChild);
    });
});
/* "Przejdź do treści" — fokus ląduje w pierwszym widocznym module, nie w nagłówku. */
(function () {
    const link = document.getElementById('skip-link');
    if (!link) return;
    link.addEventListener('click', (e) => {
        e.preventDefault(); // Nie zmieniamy hasha — router chowałby moduły.
        const cel = Array.from(document.querySelectorAll('#app-screen > div'))
            .find(el => !el.classList.contains('hidden')
                && !el.classList.contains('app-header-bar')
                && el.getClientRects().length > 0);
        if (!cel) return;
        const celFokus = cel.querySelector('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]') || cel;
        if (!celFokus.hasAttribute('tabindex')) celFokus.setAttribute('tabindex', '-1');
        requestAnimationFrame(() => requestAnimationFrame(() => celFokus.focus()));
    });
})();

/* Pasek informujący o pracy offline; Firestore sam wysyła odłożone zapisy po `online`. */
(function () {
    const baner = document.getElementById('offline-banner');
    if (!baner) return;
    const aktualizuj = (jestOffline) => baner.classList.toggle('hidden', !jestOffline);
    window.addEventListener('online', () => aktualizuj(false));
    window.addEventListener('offline', () => aktualizuj(true));
    aktualizuj(!navigator.onLine);
})();

/* Spójne komunikaty UI zamiast alert() i surowych błędów Firestore. */
(function () {
    const mapaBledow = [
        [/permission[ -]?denied|Missing or insufficient permissions|insufficient permission/i, 'Brak uprawnień do tej operacji. Zaloguj się ponownie.'],
        [/unavailable|offline|network error|failed to fetch|Failed to get document/i, 'Brak połączenia. Zmiany wyślą się po powrocie sieci.'],
        [/deadline[ -]?exceeded|timeout|timed out/i, 'Przekroczono czas oczekiwania. Spróbuj ponownie.'],
        [/too many requests|resource[ -]?exhausted/i, 'Zbyt wiele żądań. Poczekaj chwilę i spróbuj ponownie.'],
        [/not[ -]?found/i, 'Nie znaleziono danych.'],
        [/already[ -]?exists/i, 'Taki wpis już istnieje.'],
        [/invalid[ -]?argument|invalid data/i, 'Nieprawidłowe dane. Sprawdź pola formularza.'],
        [/cancelled|canceled/i, 'Operacja została anulowana.']
    ];

    function polskaTresc(tekst) {
        const czysty = String(tekst || '').replace(/^(FirebaseError|Error):\s*/i, '').trim();
        for (const [wzorzec, komunikat] of mapaBledow) {
            if (wzorzec.test(czysty)) return komunikat;
        }
        return czysty;
    }

    window.opiszBlad = function (bled, domyslny) {
        const kod = bled && bled.code ? String(bled.code) : '';
        const wiadomosc = bled && bled.message ? String(bled.message) : '';
        for (const [wzorzec, komunikat] of mapaBledow) {
            if (wzorzec.test(kod + ' ' + wiadomosc)) return komunikat;
        }
        return domyslny || 'Nie udało się wykonać operacji. Spróbuj ponownie.';
    };

    window.powiadomienie = function (tresc, typ) {
        const tekst = polskaTresc(tresc);
        if (!tekst) return;
        let host = document.getElementById('toast-host');
        if (!host) {
            host = document.createElement('div');
            host.id = 'toast-host';
            host.className = 'toast-host';
            document.body.appendChild(host);
        }
        const el = document.createElement('div');
        el.className = 'toast toast-' + (typ === 'success' ? 'success' : 'error');
        el.setAttribute('role', typ === 'success' ? 'status' : 'alert');
        const wiadomosc = document.createElement('span');
        wiadomosc.textContent = tekst;
        const zamknij = document.createElement('button');
        zamknij.type = 'button';
        zamknij.className = 'toast-close';
        zamknij.setAttribute('aria-label', 'Zamknij komunikat');
        zamknij.textContent = '×';
        zamknij.addEventListener('click', () => el.remove());
        el.append(wiadomosc, zamknij);
        host.appendChild(el);
        setTimeout(() => {
            el.classList.add('toast-out');
            setTimeout(() => el.remove(), 250);
        }, 4500);
    };

    // Wszystkie dotychczasowe alert() w modułach trafiają do jednego komunikatu UI.
    window.alert = function (tresc) { window.powiadomienie(tresc, 'error'); };

    // Ponowienie odczytu po chwilowym błędzie uprawnień/sieci.
    window.zPonowieniem = async function (fn, maxProb = 2) {
        for (let proba = 0; ; proba++) {
            try { return await fn(); }
            catch (e) {
                const t = String(e && e.code || '') + ' ' + String(e && e.message || '');
                const powtarzalny = /permission|unavailable|offline|network|deadline|timeout/i.test(t);
                if (!powtarzalny || proba >= maxProb) throw e;
                await new Promise(r => setTimeout(r, 350 * (proba + 1)));
            }
        }
    };
})();
