'use strict';
// Moduł Tutorial — 11 slajdów z nawigacją strzałkami, swipe, kropkami i licznikiem

const TUTORIAL_SLIDES = [
    { // 0 - Sprzedaż
        title: "Sprzedaż",
        icon: { id: 'ti-sprzedaz', color: 'var(--tile-spr)', bg: 'var(--success-bg)' },
        desc: "Raporty dzienne sprzedaży (Kawa, HD, Sklep) oraz plany miesięczne z celem dziennym.",
        steps: [
            "Wybierz datę i wpisz wyniki trzech kategorii: Kawa, HD, Sklep.",
            "Zapisz raport dzienny — aplikacja policzy sumę i procent realizacji planu.",
            "W zakładce Plany zobacz cel miesięczny i cel dzienny (plan / dni miesiąca).",
            "Twoje raporty trafiają do podsumowań i analiz sprzedażowych."
        ]
    },
    { // 1 - Raporty
        title: "Raporty",
        icon: { id: 'ti-raporty', color: 'var(--tile-blue)', bg: 'var(--warning-bg)' },
        desc: "Raport operacyjny: stan paliw (OK / dostawa / StockOut), liczniki, historia i statystyki.",
        steps: [
            "Wpisz stan każdego paliwa — aplikacja pokazuje OK, Dostawa lub StockOut.",
            "Uzupełnij liczniki (ekspres i odkurzacz) — zapisują się osobno na każdy dzień.",
            "Przeglądaj historię swoich raportów z poprzednich dni."
        ]
    },
    { // 2 - Sprzątanie i Półki
        title: "Sprzątanie i Półki",
        icon: { id: 'ti-sprzatanie', color: 'var(--tile-brown)', bg: '#fef3c7' },
        desc: "Kontrola czystości półek, dat ważności, zgodności z planogramem i zdjęcie kontrolne.",
        steps: [
            "Wybierz półkę lub strefę z listy.",
            "Oceń: Czystość (tak/nie), Daty (sprawdzone Tak/Nie), Planogram (zgodny/nie).",
            "Opcjonalnie dodaj zdjęcie kontrolne z galerii lub aparatu.",
            "Wszystkie wpisy są widoczne w historii kontroli półek."
        ]
    },
    { // 3 - TPSy
        title: "TPSy",
        icon: { id: 'ti-tpsy', color: 'var(--tile-brown)', bg: '#fef3c7' },
        desc: "Ewidencja terminów przydatności towarów z alertami o kończących się produktach.",
        steps: [
            "Kliknij ➕ Dodaj towar — wpisz nazwę, datę TPS, opcjonalny komentarz.",
            "Lista pokazuje dni do końca TPS.",
            "Filtr „Ukryj przeterminowane” ukrywa/wyświetla już przeterminowane."
        ]
    },
    { // 4 - Liczenie
        title: "Liczenie",
        icon: { id: 'ti-liczenie', color: 'var(--tile-brown)', bg: '#fef3c7' },
        desc: "Stany faktyczne towaru w kategoriach, historia liczeń z plusami/minusami i sumami.",
        steps: [
            "Wybierz kategorię z listy.",
            "Wpisz stan faktyczny — aplikacja policzy różnicę do poprzedniego liczenia.",
            "Historia pokazuje wszystkie liczenia z datą, wartością i różnicą +/-.",
            "Sumy na dole listy dają szybki przegląd stanu magazynowego."
        ]
    },
    { // 5 - Planogramy
        title: "Planogramy",
        icon: { id: 'ti-planogramy', color: 'var(--tile-brown)', bg: '#fef3c7' },
        desc: "Zdjęcia ułożenia towaru na półkach — galeria z zoomem.",
        steps: [
            "Przeglądaj planogramy w siatce — kliknij, by otworzyć pełnoekranowy podgląd z zoomem.",
            "Ikona na kafelku informuje o nowym/zmienionym planogramie dzisiaj (Sprawdzony Tak/Nie).",
            "Dodawanie nowych planogramów robi administrator."
        ]
    },
    { // 6 - Premia
        title: "Premia",
        icon: { id: 'ti-premia', color: 'var(--tile-yellow)', bg: '#fef3c7' },
        desc: "Kalkulator premii: pula, warunki, premie dodatkowe.",
        steps: [
            "Wynik premii widoczny dla wszystkich; parametry ustawia administrator.",
            "Twoja premia zależy od realizacji planu sprzedażowego."
        ]
    },
    { // 7 - Grafik
        title: "Grafik",
        icon: { id: 'ti-grafik', color: 'var(--tile-blue)', bg: '#dbeafe' },
        desc: "Miesięczny grafik zmian, potwierdzanie obecności, bilans godzin, urlopy i wydruk PDF listy obecności.",
        steps: [
            "Przeglądaj grafik miesiąc po miesiącu — Twoje zmiany są podświetlone.",
            "Kliknij dzień, by potwierdzić obecność.",
            "Bilans godzin pokazuje: planowane, przepracowane, nadgodziny, urlopy.",
            "Każdy może wygenerować PDF listy obecności."
        ]
    },
    { // 8 - Wiadomości
        title: "Wiadomości",
        icon: { id: 'ti-wiadomosci', color: 'var(--tile-blue)', bg: '#dbeafe' },
        desc: "Wewnętrzna poczta z wątkami, priorytetami, załącznikami i aparatem.",
        steps: [
            "Otwórz wątek, by czytać i odpowiadać; załączaj zdjęcia z galerii/aparatu."
        ]
    },
    { // 9 - Misje
        title: "Misje",
        icon: { id: 'ti-misje', color: 'var(--tile-blue)', bg: '#dbeafe' },
        desc: "Zadania dla pracowników przypisywane przez kierownika z terminami i statusami.",
        steps: [
            "Zobacz swoje misje: aktywne, zakończone, po czasie.",
            "Kliknij misję, by zobaczyć szczegóły i zmienić status na Zrealizowana.",
            "Kierownik tworzy misje — może przypisać wielu pracownikom naraz."
        ]
    },
    { // 10 - Marketing
        title: "Marketing",
        icon: { id: 'ti-marketing', color: 'var(--tile-yellow)', bg: '#fef3c7' },
        desc: "Akcje promocyjne i wydarzenia sprzedażowe z opisem i opcjonalnym zdjęciem.",
        steps: [
            "Przeglądaj aktywne promocje i nadchodzące wydarzenia.",
            "Szczegóły: nazwa, daty start/koniec, opis, zdjęcie promocji.",
            "Ikona na kafelku: dzisiejszy start lub koniec promocji.",
            "Dodawanie i edycja promocji robi administrator."
        ]
    }
];

let tutorialCurrent = 0;
const TUTORIAL_TOTAL = TUTORIAL_SLIDES.length;

function tutorialRenderSlides() {
    const slidesEl = document.getElementById('tutorial-slides');
    const dotsEl = document.getElementById('tutorial-dots');
    if (!slidesEl || !dotsEl) return;

    // Wyczyść
    slidesEl.innerHTML = '';
    dotsEl.innerHTML = '';

    TUTORIAL_SLIDES.forEach((data, i) => {
        const slide = document.createElement('section');
        slide.className = 'tutorial-slide' + (i === 0 ? ' active' : '');
        slide.dataset.index = i;
        slide.setAttribute('role', 'group');
        slide.setAttribute('aria-roledescription', 'slide');
        slide.setAttribute('aria-label', `${i + 1} z ${TUTORIAL_TOTAL}: ${data.title}`);

        // Ikona
        const iconWrap = document.createElement('div');
        iconWrap.className = 'tutorial-slide__icon';
        iconWrap.style.background = data.icon.bg;
        iconWrap.innerHTML = `<svg class="ti" aria-hidden="true" style="color:${data.icon.color}"><use href="#${data.icon.id}"/></svg>`;
        slide.appendChild(iconWrap);

        // Tytuł
        const title = document.createElement('h1');
        title.className = 'tutorial-slide__title';
        title.textContent = data.title;
        slide.appendChild(title);

        // Opis
        if (data.desc) {
            const desc = document.createElement('p');
            desc.className = 'tutorial-slide__desc';
            desc.textContent = data.desc;
            slide.appendChild(desc);
        }

        // Kroki
        const ul = document.createElement('ul');
        ul.className = 'tutorial-slide__steps';
        data.steps.forEach((step, si) => {
            const li = document.createElement('li');
            li.className = 'tutorial-slide__step';
            li.innerHTML = `<span class="tutorial-slide__step-num">${si + 1}</span><span class="tutorial-slide__step-text">${step}</span>`;
            ul.appendChild(li);
        });
        slide.appendChild(ul);

        slidesEl.appendChild(slide);
    });

    // Kropki
    TUTORIAL_SLIDES.forEach((_, i) => {
        const dot = document.createElement('button');
        dot.className = 'tutorial-nav-dot' + (i === 0 ? ' active' : '');
        dot.dataset.index = i;
        dot.setAttribute('aria-label', `Przejdź do slajdu ${i + 1}`);
        dot.addEventListener('click', () => tutorialGoTo(i));
        dotsEl.appendChild(dot);
    });
}

function tutorialUpdateUI() {
    document.querySelectorAll('.tutorial-slide').forEach((el, i) => {
        el.classList.toggle('active', i === tutorialCurrent);
        el.classList.toggle('prev', i === tutorialCurrent - 1);
        el.classList.toggle('next', i === tutorialCurrent + 1);
    });
    document.querySelectorAll('.tutorial-nav-dot').forEach((el, i) => el.classList.toggle('active', i === tutorialCurrent));

    const btnPrev = document.getElementById('tutorial-btn-prev');
    const btnNext = document.getElementById('tutorial-btn-next');
    const counterEl = document.getElementById('tutorial-counter');

    if (btnPrev) btnPrev.disabled = tutorialCurrent === 0;
    if (btnNext) btnNext.disabled = tutorialCurrent === TUTORIAL_TOTAL - 1;
    if (counterEl) counterEl.textContent = `${tutorialCurrent + 1} / ${TUTORIAL_TOTAL}`;
}

function tutorialGoTo(index) {
    if (index < 0 || index >= TUTORIAL_TOTAL) return;
    tutorialCurrent = index;
    tutorialUpdateUI();
}

function tutorialNext() { tutorialGoTo(tutorialCurrent + 1); }
function tutorialPrev() { tutorialGoTo(tutorialCurrent - 1); }

function tutorialInit() {
    const btnNext = document.getElementById('tutorial-btn-next');
    const btnPrev = document.getElementById('tutorial-btn-prev');
    const slidesEl = document.getElementById('tutorial-slides');

    if (btnNext) btnNext.addEventListener('click', tutorialNext);
    if (btnPrev) btnPrev.addEventListener('click', tutorialPrev);

    // Klawiatura
    document.addEventListener('keydown', (e) => {
        const modal = document.getElementById('modal-tutorial');
        if (!modal || modal.classList.contains('hidden')) return;
        if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); tutorialNext(); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); tutorialPrev(); }
        if (e.key === 'Home') { e.preventDefault(); tutorialGoTo(0); }
        if (e.key === 'End') { e.preventDefault(); tutorialGoTo(TUTORIAL_TOTAL - 1); }
        if (e.key === 'Escape') { window.zamknijTutorial(); }
    });

    // Swipe
    let startX = null;
    if (slidesEl) {
        slidesEl.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
        slidesEl.addEventListener('touchend', (e) => {
            if (startX === null) return;
            const dx = e.changedTouches[0].clientX - startX;
            if (Math.abs(dx) > 40) {
                dx < 0 ? tutorialNext() : tutorialPrev();
            }
            startX = null;
        }, { passive: true });
    }
}

// Inicjalizacja przy załadowaniu DOM
document.addEventListener('DOMContentLoaded', () => {
    tutorialRenderSlides();
    tutorialInit();
});

// Eksport na window dla przycisków w HTML
window.otworzTutorial = function() {
    tutorialCurrent = 0;
    tutorialUpdateUI();
    const modal = document.getElementById('modal-tutorial');
    if (modal) modal.classList.remove('hidden');
};

window.zamknijTutorial = function() {
    const modal = document.getElementById('modal-tutorial');
    if (modal) modal.classList.add('hidden');
};

// Dodaj zamykanie tutorialu do obsługi cofania (Escape/Back)
const originalObsluzCofanie = window.obsluzCofanie;
if (typeof originalObsluzCofanie === 'function') {
    window.obsluzCofanie = function() {
        const tutorialModal = document.getElementById('modal-tutorial');
        if (tutorialModal && !tutorialModal.classList.contains('hidden')) {
            window.zamknijTutorial();
            return;
        }
        return originalObsluzCofanie.apply(this, arguments);
    };
}