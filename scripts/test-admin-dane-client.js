'use strict';
// Testy klienta ekranu admina "Dane" (js/modules/statystyki.js) — Node VM
// z atrapami window/DOM i wywołań callable. Bez Firebase, bez sieci, bez
// operacji na żywym Firestore. Harness kończy się kodem != 0 przy porażce.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let zaliczone = 0;

function assert(warunek, opis) {
    if (!warunek) throw new Error('FAIL ' + opis);
    zaliczone++;
    console.log('PASS ' + opis);
}

// ==================== ATRAPY DOM ====================

function utworzElement(id) {
    const klasy = new Set();
    return {
        id,
        value: '',
        checked: false,
        disabled: false,
        innerHTML: '',
        textContent: '',
        style: {},
        dataset: {},
        classList: {
            add: (...n) => n.forEach(x => klasy.add(x)),
            remove: (...n) => n.forEach(x => klasy.delete(x)),
            toggle: (n, f) => {
                const on = f === undefined ? !klasy.has(n) : Boolean(f);
                if (on) klasy.add(n); else klasy.delete(n);
            },
            contains: n => klasy.has(n)
        },
        setAttribute() {},
        getAttribute() { return null; },
        removeAttribute() {},
        addEventListener() {},
        focus() {},
        blur() {}
    };
}

// ==================== ŚRODOWISKO TESTOWE ====================

function utworzSrodowisko() {
    const elementy = new Map();
    const element = id => {
        if (!elementy.has(id)) elementy.set(id, utworzElement(id));
        return elementy.get(id);
    };
    const document = {
        getElementById: element,
        createElement: () => utworzElement(''),
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        body: utworzElement('body')
    };

    const wywolania = [];        // { nazwa, dane } — wywołania callable
    const odpowiedzi = new Map(); // nazwa -> wartość lub funkcja(dane)
    const httpsCallable = (klient, nazwa) => async dane => {
        wywolania.push({ nazwa, dane });
        const odp = odpowiedzi.get(nazwa);
        if (odp === undefined) throw new Error('mock: brak odpowiedzi dla ' + nazwa);
        // Atrapa zwraca { data: payload } — tak jak prawdziwy SDK 10 (modular).
        const payload = typeof odp === 'function' ? odp(dane) : odp;
        return { data: payload };
    };

    const alerty = [];
    const konfirmacje = [];
    const odpowiedziConfirm = []; // kolejka; pusta -> false (fail-closed)
    const prompty = [];

    const sandbox = {
        console,
        // Globalne z js/core/firebase.js:
        fbFunctions: { mock: 'functions-client' },
        httpsCallable,
        db: { mock: 'firestore' },
        collection: (kol, nazwa) => ({ mock: 'collection', nazwa }),
        getDocs: async () => { throw new Error('mock: getDocs wywołany w przepływie Dane (zabronione)'); },
        doc: (kol, a, b) => ({ mock: 'doc', a, b }),
        deleteDoc: async () => { throw new Error('mock: deleteDoc wywołany w przepływie Dane (zabronione)'); },
        updateDoc: async () => { throw new Error('mock: updateDoc wywołany w przepływie Dane (zabronione)'); },
        // Globalne z js/core/utils.js (tylko to, co potrzebuje moduł):
        ucieczkaHtml: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
            { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
        )),
        ucieczkaJs: s => String(s == null ? '' : s)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '\\r')
            .replace(/\n/g, '\\n'),
        pobierzDateDoObiektu: v => (v ? new Date(v + 'T00:00:00') : null),
        normalizujDzien: d => d,
        formatujDateLokalna: d => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d)),
        // Przeglądarka:
        alert: komunikat => { alerty.push(String(komunikat)); },
        confirm: komunikat => {
            konfirmacje.push(String(komunikat));
            return odpowiedziConfirm.shift() || false;
        },
        prompt: () => (prompty.length ? prompty.shift() : null),
        setTimeout: () => 0,
        clearTimeout() {},
        document
    };
    sandbox.window = sandbox;

    vm.createContext(sandbox);
    const sciezka = path.join(__dirname, '..', 'js', 'modules', 'statystyki.js');
    const kod = fs.readFileSync(sciezka, 'utf8');
    vm.runInContext(kod, sandbox, { filename: 'js/modules/statystyki.js' });

    return { window: sandbox, element, wywolania, odpowiedzi, alerty, konfirmacje, odpowiedziConfirm, prompty };
}

function kolejkaOdpowiedzi(odpowiedzi) {
    let i = 0;
    return () => {
        if (i >= odpowiedzi.length) {
            throw new Error('mock: koniec kolejki odpowiedzi advanceAdminDataJob (' + i + ')');
        }
        return odpowiedzi[i++];
    };
}

function podsumowaniePrzyklad() {
    const collections = [
        { name: 'admin_data_jobs', totalDocuments: 2, inRangeDocuments: 0, outOfRangeDocuments: 0, undatedDocuments: 2, eligibleDocuments: 0, eligibleEntries: 0, dateSupport: false, protected: true },
        { name: 'notatki', totalDocuments: 7, inRangeDocuments: 3, outOfRangeDocuments: 4, undatedDocuments: 0, eligibleDocuments: 3, eligibleEntries: 3, dateSupport: true, protected: false },
        { name: 'pushTokens', totalDocuments: 42, inRangeDocuments: 0, outOfRangeDocuments: 0, undatedDocuments: 42, eligibleDocuments: 0, eligibleEntries: 0, dateSupport: false, protected: false },
        { name: 'sprzedaz', totalDocuments: 120, inRangeDocuments: 18, outOfRangeDocuments: 102, undatedDocuments: 0, eligibleDocuments: 18, eligibleEntries: 18, dateSupport: true, protected: false },
        { name: 'sprzatanie', totalDocuments: 3, inRangeDocuments: 2, outOfRangeDocuments: 0, undatedDocuments: 1, eligibleDocuments: 2, eligibleEntries: 5, dateSupport: true, protected: false },
        { name: 'uzytkownicy', totalDocuments: 5, inRangeDocuments: 0, outOfRangeDocuments: 0, undatedDocuments: 5, eligibleDocuments: 0, eligibleEntries: 0, dateSupport: false, protected: false }
    ];
    const totals = collections.reduce((a, c) => ({
        totalDocuments: a.totalDocuments + c.totalDocuments,
        inRangeDocuments: a.inRangeDocuments + c.inRangeDocuments,
        outOfRangeDocuments: a.outOfRangeDocuments + c.outOfRangeDocuments,
        undatedDocuments: a.undatedDocuments + c.undatedDocuments,
        eligibleDocuments: a.eligibleDocuments + c.eligibleDocuments,
        eligibleEntries: a.eligibleEntries + c.eligibleEntries
    }), {
        totalDocuments: 0, inRangeDocuments: 0, outOfRangeDocuments: 0,
        undatedDocuments: 0, eligibleDocuments: 0, eligibleEntries: 0
    });
    return { collections, totals };
}

/** Uruchomia kompletną analizę przez atrapy i czyści log wywołań. */
async function zaladujPodsumowanie(env, podgladId) {
    podgladId = podgladId || 'job-1';
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', { jobId: podgladId });
    env.odpowiedzi.set('advanceAdminDataJob', {
        jobId: podgladId, status: 'zakonczony', phase: 'gotowe',
        processed: 179, total: 179, summary: podsumowaniePrzyklad()
    });
    await env.window.daneRozpocznijAnalize();
    env.wywolania.length = 0;
}

/** Zwraca wiersz tabeli (fragment HTML) zawierający nazwę kolekcji. */
function wierszKolekcji(html, nazwa) {
    return html.split('<tr').find(wiersz => wiersz.includes(nazwa)) || '';
}

// ==================== TESTY ====================

async function testNotImplementedListAdminDataRecords() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'notatki', count: 1, dateSupport: true, protected: false }
    ], total: 1 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { status: 'not-found' });
    await env.window.daneOtworzKolekcja('notatki');
    const komunikat = env.element('dane-results').innerHTML;
    assert(komunikat.includes('listAdminDataRecords nie jest jeszcze wdrożona'),
        'komunikat o braku implementacji listAdminDataRecords');
}

async function testPobierzDaneZwracaListeZeStatkamiGrupami() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false },
        { name: 'notatki', count: 3, dateSupport: true, protected: false },
        { name: 'admin_data_jobs', count: 2, dateSupport: false, protected: true }
    ], total: 10 });
    await env.window.danePobierzDane();
    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('Kolekcje z datą (1)'), 'grupa z datą ma licznik (1)');
    assert(tabela.includes('Kolekcje bez daty (1)'), 'grupa bez daty ma licznik (1)');
    assert(tabela.includes('Chronione (1)'), 'grupa chroniona ma licznik (1)');
    assert(tabela.includes('pushTokens (5)'), 'wiersz zawiera nazwę i liczbę');
    assert(tabela.includes('window.daneOtworzKolekcja'), 'wiersz jest przyciskiem otwierającym modal');
}

async function testOtwarcieModalKolekcjiWyświetlaRekordy() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false },
        { name: 'admin_data_jobs', count: 2, dateSupport: false, protected: true }
    ], total: 7 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1', daty: '2026-12-01' }], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');
    const tytul = env.element('modal-dane-kolekcja-tytul').textContent;
    assert(tytul.includes('pushTokens'), 'tytuł zawiera nazwę kolekcji');
    const lista = env.element('modal-dane-kolekcja-lista').innerHTML;
    assert(lista.includes('doc-1'), 'rekord widać');
    assert(lista.includes('2026-12-01'), 'etykieta daty widać');
    assert(!lista.includes('Koszt'), 'w modalu nie ma przycisku Koszt');
    assert(lista.includes('Usuń'), 'dla niechronionej kolekcji jest przycisk Usun');
    // chroniona: bez przycisków usuwania
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'job-1' }], nextCursor: null });
    await env.window.daneOtworzKolekcja('admin_data_jobs');
    const listaChron = env.element('modal-dane-kolekcja-lista').innerHTML;
    assert(!listaChron.includes('Koszt'), 'chroniona kolekcja nie ma Koszt');
    assert(!listaChron.includes('Usuń'), 'chroniona kolekcja nie ma Usun');
    const akcja = env.element('modal-dane-kolekcja-akcje').innerHTML;
    assert(akcja.includes('chroniona'), 'akcje informują o kolekcji chronionej');
}

async function testModalPokażBmorePobieraKolejnąStronę() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'notatki', count: 2, dateSupport: true, protected: false }
    ], total: 2 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1' }], nextCursor: 'doc-1' });
    await env.window.daneOtworzKolekcja('notatki');
    const more = env.element('modal-dane-kolekcja-more').innerHTML;
    assert(more.includes('Pokaż więcej'), 'jest przycisk „Pokaż więcej”');
    env.odpowiedzi.set('listAdminDataRecords', dane => {
        assert(dane.cursor === 'doc-1', 'kolejną stronę pobiera z cursora');
        assert(dane.pageSize === 20, 'strona ma 20 rekordów');
        return { records: [{ id: 'doc-2' }], nextCursor: null };
    });
    await env.window.daneWyladujDalszyStronRekordyModal();
    const lista = env.element('modal-dane-kolekcja-lista').innerHTML;
    assert(lista.includes('doc-2'), 'drugi rekord po „Pokaż więcej”');
    const more2 = env.element('modal-dane-kolekcja-more').innerHTML;
    assert(!more2.includes('Pokaż więcej'), 'po ostatniej stronie nie ma „Pokaż więcej”');
}

async function testUsunWszystkichModalRequiressTypedName() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');
    env.prompty.push('inne');
    await env.window.daneRozpocznijUsuniecieWszystkichModal();
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDeleteAll'),
        'błędna nazwa -> brak wywołania startAdminDataDeleteAll');
    env.prompty.push('pushTokens');
    env.odpowiedziConfirm.push(true);
    env.odpowiedzi.set('startAdminDataDeleteAll', { jobId: 'job-delall' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-delall', status: 'zakonczony', phase: 'gotowe', processed: 5, usuniete: 5, liczbaCeli: 5 }
    ]));
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneRozpocznijUsuniecieWszystkichModal();
    const wywol = env.wywolania.find(w => w.nazwa === 'startAdminDataDeleteAll');
    assert(wywol && wywol.dane.collection === 'pushTokens' && wywol.dane.typedName === 'pushTokens',
        'startAdminDataDeleteAll dostaje collection i zgodną typedName');
}


async function testWejscieWModulNieWywalaListAdminDataJobs() {
    const env = utworzSrodowisko();
    await env.window.zaladujDane();
    assert(!env.wywolania.some(w => w.nazwa === 'listAdminDataJobs'),
        'wejście w moduł nie woła listAdminDataJobs');
}

async function testSzukajFiltrujeListePoPobraniu() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false },
        { name: 'notatki', count: 3, dateSupport: true, protected: false }
    ], total: 8 });
    await env.window.danePobierzDane();
    env.element('dane-szukaj').value = 'push';
    env.window.daneRenderujTabele();
    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens'), 'pushTokens widać po wyszukaniu „push”');
    assert(!tabela.includes('notatki'), 'notatki ukryty po wyszukaniu „push”');
}

// ==================== URUCHAMIANIE ====================

async function uruchom() {
    const testy = [
        testNotImplementedListAdminDataRecords,
        testPobierzDaneZwracaListeZeStatkamiGrupami,
        testOtwarcieModalKolekcjiWyświetlaRekordy,
        testModalPokażBmorePobieraKolejnąStronę,
        testUsunWszystkichModalRequiressTypedName,
        testWejscieWModulNieWywalaListAdminDataJobs,
        testSzukajFiltrujeListePoPobraniu
    ];

    const niepowodzenia = [];
    for (const test of testy) {
        console.log('--- ' + test.name + ' ---');
        try {
            await test();
        } catch (e) {
            niepowodzenia.push(test.name + ': ' + e.message);
            console.log('FAIL ' + e.message);
        }
    }

    if (niepowodzenia.length > 0) {
        console.log('\nNIEZALICZONE TESTY (' + niepowodzenia.length + '):');
        niepowodzenia.forEach(f => console.log(' - ' + f));
        console.log('WYNIJ: FAIL (' + zaliczone + ' asercji PASS, ' + niepowodzenia.length + ' testów FAIL)');
        process.exit(1);
    }

    console.log('\nWYNIJ: PASS (' + testy.length + ' testów, ' + zaliczone + ' asercji)');
    process.exit(0);
}

uruchom();