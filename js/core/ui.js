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
    // W trybie kiosku Esc i przycisk wstecz nie mogą wyprowadzić z aplikacji.
    if (typeof jestTrybemKiosk === 'function' && jestTrybemKiosk()) return;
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
    if (e.key === 'Escape') obsluzCofanie();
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
        obserwator.observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
    });
})();
