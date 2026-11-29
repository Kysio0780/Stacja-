'use strict';
// Elementy wspólne UI: modal informacji, menu użytkownika, sekcje rozwijane, przycisk cofania/Esc.

window.otworzModalInfo = () => document.getElementById('modal-info-app').classList.remove('hidden');
window.zamknijModalInfo = () => document.getElementById('modal-info-app').classList.add('hidden');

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
    const modals = [
        'modal-polka', 'modal-planogram-szczegoly', 
        'modal-zmien-haslo', 'modal-uniwersalna-misja', 'modal-szczegoly-pracownika', 
        'modal-nowa-wiadomosc', 'modal-podglad-wiadomosci', 'modal-premia-warunki',
        'modal-grafik-komorka', 'modal-grafik-druk', 'modal-liczenie', 'modal-raport'
    ];
    for (let mId of modals) {
        const el = document.getElementById(mId);
        if (el && !el.classList.contains('hidden')) {
            el.classList.add('hidden');
            return;
        }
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
        obserwator.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
    });
})();

/* Stacja UI — przycisk X w każdym modalu, korzystający z istniejącej funkcji zamykającej. */
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        const content = overlay.querySelector('.modal-content');
        if (!content || content.querySelector('.modal-close')) return;
        const closeBtn = Array.from(overlay.querySelectorAll('button[onclick]'))
            .find(b => /zamknij/i.test(b.getAttribute('onclick') || ''));
        if (!closeBtn) return;
        const x = document.createElement('button');
        x.type = 'button';
        x.className = 'modal-close';
        x.setAttribute('aria-label', 'Zamknij okno');
        x.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-close"/></svg>';
        x.addEventListener('click', () => closeBtn.click());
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
