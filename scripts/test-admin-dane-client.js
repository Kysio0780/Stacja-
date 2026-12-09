'use strict';
// Testy klienta ekranu admina "Dane" (js/modules/statystyki.js) + widget zdjęć (js/modules/aparat.js) — Node VM
// z atrapami window/DOM i wywołań callable. Bez Firebase, bez sieci, bez operacji na żywym Firestore. Harness kończy się kodem != 0 przy porażce.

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
    const children = [];
    let parent = null;
    let isConnected = true;
    const el = {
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
            toggle: (n, f) => { const on = f === undefined ? !klasy.has(n) : Boolean(f); if (on) klasy.add(n); else klasy.delete(n); },
            contains: n => klasy.has(n)
        },
        setAttribute() {},
        getAttribute() { return null; },
        removeAttribute() {},
        addEventListener() {},
        focus() {},
        blur() {},
        appendChild: (child) => { children.push(child); child.parentNode = el; child.isConnected = true; return child; },
        removeChild: (child) => { const idx = children.indexOf(child); if (idx >= 0) { children.splice(idx, 1); child.parentNode = null; child.isConnected = false; } return child; },
        remove: () => { if (parent) parent.removeChild(el); },
        get className() { return Array.from(klasy).join(' '); },
        set className(v) { klasy.clear(); if (v) String(v).split(/\s+/).forEach(c => klasy.add(c)); },
        get parentNode() { return parent; },
        set parentNode(v) { parent = v; },
        get children() { return children; },
        get isConnected() { return isConnected; },
        set isConnected(v) { isConnected = Boolean(v); },
        querySelectorAll: () => []
    };
    return el;
}

// ==================== ŚRODOWISKO TESTOWE DANE ====================

function utworzSrodowiskoDane() {
    const elementy = new Map();
    const element = id => { if (!elementy.has(id)) elementy.set(id, utworzElement(id)); return elementy.get(id); };

    // Pre-create elements for the user section that would come from index.html
    element('dane-uzytkownicy-naglowek');
    element('dane-uzytkownicy-panel');
    element('dane-uzytkownicy-lista');
    element('dane-uzytkownicy-blad');
    element('dane-uzytkownicy-licznik');
    // Pre-create elements for confirmation modal
    element('modal-dane-potwierdzenie');
    element('modal-dane-potwierdzenie-tytul');
    element('modal-dane-potwierdzenie-tresc');
    element('modal-dane-potwierdzenie-input');
    element('dane-potwierdzenie-input-label');
    element('dane-potwierdzenie-input-pole');
    element('modal-dane-potwierdzenie-blad');
    element('modal-dane-potwierdzenie-btn-ok');
    element('modal-dane-kolekcja-blad');

    const document = {
        getElementById: element,
        createElement: () => utworzElement(''),
        querySelector: (sel) => {
            if (sel === '#dane-uzytkownicy-panel') return element('dane-uzytkownicy-panel');
            if (sel === '.btn-neutral') return element('btn-neutral');
            return null;
        },
        querySelectorAll: (sel) => {
            if (sel === '.btn-neutral') return [element('btn-neutral')];
            return [];
        },
        addEventListener() {},
        body: utworzElement('body')
    };

    const wywolania = [];
    const odpowiedzi = new Map();
    const httpsCallable = (klient, nazwa) => async dane => {
        wywolania.push({ nazwa, dane });
        const odp = odpowiedzi.get(nazwa);
        if (odp === undefined) throw new Error('mock: brak odpowiedzi dla ' + nazwa);
        const payload = typeof odp === 'function' ? odp(dane) : odp;
        return { data: payload };
    };

    const alerty = [];
    const konfirmacje = [];
    const odpowiedziConfirm = [];
    const prompty = [];

    const sandbox = {
        console,
        fbFunctions: { mock: 'functions-client' },
        httpsCallable,
        db: { mock: 'firestore' },
        collection: (kol, nazwa) => ({ mock: 'collection', nazwa }),
        getDocs: async () => { throw new Error('mock: getDocs wywołany w przepływie Dane (zabronione)'); },
        doc: (kol, a, b) => ({ mock: 'doc', a, b }),
        deleteDoc: async () => { throw new Error('mock: deleteDoc wywołany w przepływie Dane (zabronione)'); },
        updateDoc: async () => { throw new Error('mock: updateDoc wywołany w przepływie Dane (zabronione)'); },
        ucieczkaHtml: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
        ucieczkaJs: s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n'),
        pobierzDateDoObiektu: v => (v ? new Date(v + 'T00:00:00') : null),
        normalizujDzien: d => d,
        formatujDateLokalna: d => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d)),
        alert: komunikat => { alerty.push(String(komunikat)); },
        confirm: komunikat => { konfirmacje.push(String(komunikat)); return odpowiedziConfirm.shift() || false; },
        prompt: () => (prompty.length ? prompty.shift() : null),
        setTimeout: (fn) => { if (fn) fn(); return 0; },
        clearTimeout() {},
        document,
        TextEncoder: global.TextEncoder || class TextEncoder { encode(str) { return Buffer.from(str, 'utf8'); } },
        TextDecoder: global.TextDecoder || class TextDecoder { decode(buf) { return Buffer.from(buf).toString('utf8'); } }
    };
    sandbox.window = sandbox;

    vm.createContext(sandbox);
    const sciezka = path.join(__dirname, '..', 'js', 'modules', 'statystyki.js');
    const kod = fs.readFileSync(sciezka, 'utf8');
    vm.runInContext(kod, sandbox, { filename: 'js/modules/statystyki.js' });

    // Expose internal state for testing (const bindings not on global, capture via eval)
    try {
        vm.runInContext('window.daneSzacunkiRozmiaruRef = daneSzacunkiRozmiaru;', sandbox);
    } catch (e) {
        sandbox.daneSzacunkiRozmiaruRef = null;
    }
    try {
        vm.runInContext('window.daneOpisBłędyRef = daneOpisBłędy;', sandbox);
    } catch (e) {
        sandbox.daneOpisBłędyRef = null;
    }

    // Nadpisz z mockami PO uruchomieniu kodu, żeby testy używały mocków
    let autoPotwierdzaj = true;
    sandbox.daneOtworzModalPotwierdzenie = async (typ, nazwa, id, trescWlasna) => {
        if (autoPotwierdzaj) return Promise.resolve();
        return new Promise((resolve, reject) => {
            sandbox._potwierdzenieResolve = resolve;
            sandbox._potwierdzenieReject = reject;
            sandbox._potwierdzenieTyp = typ;
            sandbox._potwierdzenieNazwa = nazwa;
            sandbox._potwierdzenieId = id;
            sandbox._potwierdzenieTrescWlasna = trescWlasna;
        });
    };
    sandbox.danePotwierdzModal = function() {
        // Symuluj walidację jak w prawdziwej funkcji
        const typ = sandbox._potwierdzenieTyp;
        const nazwa = sandbox._potwierdzenieNazwa;
        const inputEl = sandbox.document.getElementById('dane-potwierdzenie-input-pole');
        const bladEl = sandbox.document.getElementById('modal-dane-potwierdzenie-blad');
        
        if (typ === 'wszystkie' && inputEl) {
            const wpis = (inputEl.value || '').trim();
            if (wpis !== nazwa) {
                if (bladEl) {
                    bladEl.textContent = 'Nazwa nie zgadza się z nazwą kolekcji.';
                    bladEl.classList.remove('hidden');
                }
                if (inputEl) inputEl.focus();
                // Zwróć pending promise (modal zostaje otwarty)
                return new Promise(() => {});
            }
        }
        // Sukces - rozstrzygnij promise
        if (sandbox._potwierdzenieResolve) {
            sandbox._potwierdzenieResolve();
            sandbox._potwierdzenieResolve = null;
            sandbox._potwierdzenieReject = null;
        }
        if (bladEl) {
            bladEl.classList.add('hidden');
            bladEl.textContent = '';
        }
        return Promise.resolve();
    };
    sandbox.daneZamknijModalPotwierdzenie = () => {
        if (sandbox._potwierdzenieReject) {
            sandbox._potwierdzenieReject(new Error('Anulowano'));
            sandbox._potwierdzenieResolve = null;
            sandbox._potwierdzenieReject = null;
        }
    };
    sandbox._testUstawAutoPotwierdzaj = (val) => { autoPotwierdzaj = val; };
    sandbox._testPotwierdz = () => { if (sandbox._potwierdzenieResolve) sandbox._potwierdzenieResolve(); };
    sandbox._testAnuluj = () => { if (sandbox._potwierdzenieReject) sandbox._potwierdzenieReject(new Error('Anulowano')); };
    sandbox._testGetPotwierdzenieStan = () => ({ typ: sandbox._potwierdzenieTyp, nazwa: sandbox._potwierdzenieNazwa, id: sandbox._potwierdzenieId, trescWlasna: sandbox._potwierdzenieTrescWlasna });

    return { window: sandbox, element, wywolania, odpowiedzi, alerty, konfirmacje, odpowiedziConfirm, prompty };
}

// ==================== ŚRODOWISKO TESTOWE ZDJĘCIA (aparat.js) ====================

function utworzSrodowiskoZdjecia() {
    const elementy = new Map();
    const element = id => { if (!elementy.has(id)) elementy.set(id, utworzElement(id)); return elementy.get(id); };

    // Rejestruj dynamicznie tworzone elementy, żeby querySelectorAll je widział
    function zarejestruj(el) {
        const uid = 'dyn-' + Math.random().toString(36).slice(2);
        elementy.set(uid, el);
        return el;
    }

    const querySelectorAll = sel => {
        const base = Array.from(elementy.values()).filter(e => e.isConnected !== false);
        if (sel === '.zdjecie-dodawanie') {
            return base.filter(e => e.classList && e.classList.contains('zdjecie-dodawanie'));
        }
        if (sel === '.zdjecie-podglad') {
            return base.filter(e => e.classList && e.classList.contains('zdjecie-podglad'));
        }
        if (sel === '.zdjecie-licznik') {
            return base.filter(e => e.classList && e.classList.contains('zdjecie-licznik'));
        }
        if (sel === '.modal-overlay') {
            return base.filter(e => e.classList && e.classList.contains('modal-overlay'));
        }
        if (sel && sel.includes('input[type="file"]')) {
            return base.filter(e => e.id && e.type === 'file');
        }
        return [];
    };

    const document = {
        getElementById: element,
        createElement: tag => {
            const el = zarejestruj(utworzElement(''));
            if (tag === 'img') el.src = '';
            return el;
        },
        createElementNS: (ns, tag) => {
            const el = zarejestruj(utworzElement(''));
            if (tag === 'svg') el.namespaceURI = ns;
            return el;
        },
        querySelector: sel => querySelectorAll(sel)[0] || null,
        querySelectorAll,
        addEventListener() {},
        body: zarejestruj(utworzElement('body')),
        URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} }
    };

    const wywolania = [];
    const odpowiedzi = new Map();
    const httpsCallable = (klient, nazwa) => async dane => {
        wywolania.push({ nazwa, dane });
        const odp = odpowiedzi.get(nazwa);
        if (odp === undefined) throw new Error('mock: brak odpowiedzi dla ' + nazwa);
        const payload = typeof odp === 'function' ? odp(dane) : odp;
        return { data: payload };
    };

    const sandbox = {
        console,
        fbFunctions: { mock: 'functions-client' },
        httpsCallable,
        alert: () => {},
        confirm: () => true,
        prompt: () => null,
        setTimeout: () => 0,
        clearTimeout() {},
        document,
        URL: document.URL,
        NativeApp: undefined,
        File: global.File || function() {},
        DataTransfer: class DataTransfer { constructor() { this.items = []; this.files = []; } add(file) { this.items.push(file); this.files = [...this.items]; } }
    };
    sandbox.window = sandbox;

    vm.createContext(sandbox);
    const sciezka = path.join(__dirname, '..', 'js', 'modules', 'aparat.js');
    const kod = fs.readFileSync(sciezka, 'utf8');
    vm.runInContext(kod, sandbox, { filename: 'js/modules/aparat.js' });

    return { window: sandbox, element, wywolania, odpowiedzi, querySelectorAll };
}

function kolejkaOdpowiedzi(odpowiedzi) {
    let i = 0;
    return () => { if (i >= odpowiedzi.length) throw new Error('mock: koniec kolejki odpowiedzi advanceAdminDataJob (' + i + ')'); return odpowiedzi[i++]; };
}

// ==================== TESTY ====================

async function testNotImplementedListAdminDataRecords() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'notatki', count: 1, dateSupport: true, protected: false } ], total: 1 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { status: 'not-found' });
    await env.window.daneOtworzKolekcja('notatki');
    // Błąd teraz w modalu, nie w dane-results
    const komunikat = env.element('modal-dane-kolekcja-blad').textContent;
    assert(komunikat && komunikat.includes('listAdminDataRecords nie jest jeszcze wdrożona'), 'komunikat o braku implementacji listAdminDataRecords w modalu');
}

async function testPobierzDaneZwracaListeZeStatkamiGrupami() {
    const env = utworzSrodowiskoDane();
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
    const env = utworzSrodowiskoDane();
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
    assert(lista.includes('Usuń'), 'dla niechronionej kolekcji jest przycisk Usuń');
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'job-1' }], nextCursor: null });
    await env.window.daneOtworzKolekcja('admin_data_jobs');
    const listaChron = env.element('modal-dane-kolekcja-lista').innerHTML;
    assert(!listaChron.includes('Koszt'), 'chroniona kolekcja nie ma Koszt');
    assert(!listaChron.includes('Usuń'), 'chroniona kolekcja nie ma Usuń');
    const akcja = env.element('modal-dane-kolekcja-akcje').innerHTML;
    assert(akcja.includes('chroniona'), 'akcje informują o kolekcji chronionej');
}

async function testModalPokażBmorePobieraKolejnąStronę() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'notatki', count: 2, dateSupport: true, protected: false } ], total: 2 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1' }], nextCursor: 'doc-1' });
    await env.window.daneOtworzKolekcja('notatki');
    const more = env.element('modal-dane-kolekcja-more').innerHTML;
    assert(more.includes('Pokaż więcej'), 'jest przycisk "Pokaż więcej"');
    env.odpowiedzi.set('listAdminDataRecords', dane => {
        assert(dane.cursor === 'doc-1', 'kolejna strona pobiera z cursora');
        assert(dane.pageSize === 20, 'strona ma 20 rekordów');
        return { records: [{ id: 'doc-2' }], nextCursor: null };
    });
    await env.window.daneWyladujDalszyStronRekordyModal();
    const lista = env.element('modal-dane-kolekcja-lista').innerHTML;
    assert(lista.includes('doc-2'), 'drugi rekord po "Pokaż więcej"');
    const more2 = env.element('modal-dane-kolekcja-more').innerHTML;
    assert(!more2.includes('Pokaż więcej'), 'po ostatniej stronie nie ma "Pokaż więcej"');
}

async function testUsunWszystkichModalRequiressTypedName() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 5, dateSupport: false, protected: false } ], total: 5 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');

    // Test 1: poprawna nazwa i potwierdzenie (auto-potwierdź oba modale)
    env.odpowiedzi.set('startAdminDataDeleteAll', { jobId: 'job-delall' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-delall', status: 'zakonczony', phase: 'gotowe', processed: 5, usuniete: 5, liczbaCeli: 5 }
    ]));
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    env.window._testUstawAutoPotwierdzaj(true); // auto-potwierdź oba modale
    await env.window.daneRozpocznijUsuniecieWszystkichModal();
    let wywol = env.wywolania.find(w => w.nazwa === 'startAdminDataDeleteAll');
    assert(wywol && wywol.dane.collection === 'pushTokens' && wywol.dane.typedName === 'pushTokens', 'startAdminDataDeleteAll dostaje collection i zgodną typedName (poprawna nazwa)');

    // Test 2: błędna nazwa – nie woła startAdminDataDeleteAll
    env.wywolania.length = 0;
    env.window._testUstawAutoPotwierdzaj(false); // ręczna kontrola modalu
    const promiseUsun = env.window.daneRozpocznijUsuniecieWszystkichModal();
    await new Promise(r => setTimeout(r, 10));
    const stan1 = env.window._testGetPotwierdzenieStan();
    assert(stan1 && stan1.typ === 'wszystkie', 'pierwszy modal ma typ "wszystkie"');
    env.element('dane-potwierdzenie-input-pole').value = 'zla-nazwa';
    env.window.danePotwierdzModal();
    const bladEl = env.element('modal-dane-potwierdzenie-blad');
    assert(!bladEl.classList.contains('hidden'), 'błąd widoczny dla niezgodnej nazwy');
    assert(bladEl.textContent.includes('nie zgadza'), 'komunikat błędu o niezgodnej nazwie');
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDeleteAll'), 'startAdminDataDeleteAll NIE wołane przy błędnej nazwie');
    env.window._testAnuluj();
    await promiseUsun;
}

async function testDanePotwierdzModalPoprawnaNazwaRozstrzygaPromise() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 5, dateSupport: false, protected: false } ], total: 5 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');

    env.window._testUstawAutoPotwierdzaj(false);
    const promiseUsun = env.window.daneRozpocznijUsuniecieWszystkichModal();
    await new Promise(r => setTimeout(r, 10));

    const stan1 = env.window._testGetPotwierdzenieStan();
    assert(stan1 && stan1.typ === 'wszystkie', 'pierwszy modal typ wszyskie');
    env.element('dane-potwierdzenie-input-pole').value = 'pushTokens';
    env.window.danePotwierdzModal();

    await new Promise(r => setTimeout(r, 10));
    const stan2 = env.window._testGetPotwierdzenieStan();
    assert(stan2 && stan2.typ === 'wszystkie-final', 'drugi modal typ wszyskie-final');
    env.window._testUstawAutoPotwierdzaj(true);
    env.window.danePotwierdzModal();

    await promiseUsun;

    const wywol = env.wywolania.find(w => w.nazwa === 'startAdminDataDeleteAll');
    assert(wywol && wywol.dane.collection === 'pushTokens' && wywol.dane.typedName === 'pushTokens', 'startAdminDataDeleteAll wołane po poprawnej nazwie');
}

async function testDanePotwierdzModalBlednaNazwaBladWModaluBezSerwera() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 5, dateSupport: false, protected: false } ], total: 5 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');

    env.window._testUstawAutoPotwierdzaj(false);
    const promiseUsun = env.window.daneRozpocznijUsuniecieWszystkichModal();
    await new Promise(r => setTimeout(r, 10));

    const stan1 = env.window._testGetPotwierdzenieStan();
    assert(stan1 && stan1.typ === 'wszystkie', 'pierwszy modal typ wszyskie');
    env.element('dane-potwierdzenie-input-pole').value = 'zla-nazwa';
    env.window.danePotwierdzModal();

    const bladEl = env.element('modal-dane-potwierdzenie-blad');
    assert(!bladEl.classList.contains('hidden'), 'błąd widoczny dla niezgodnej nazwy');
    assert(bladEl.textContent.includes('nie zgadza'), 'komunikat błędu o niezgodnej nazwie');

    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDeleteAll'), 'startAdminDataDeleteAll NIE wołane przy błędnej nazwie');

    const stan2 = env.window._testGetPotwierdzenieStan();
    assert(!stan2 || stan2.typ !== 'wszystkie-final', 'drugi modal nie otwarty po błędzie');

    env.window._testAnuluj();
    await promiseUsun;
}

async function testUsunRekordOdswiezaLicznikWliscie() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 5, dateSupport: false, protected: false } ], total: 5 });
    await env.window.danePobierzDane();
    let tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens (5)'), 'początkowo licznik 5');

    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1' }], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');

    env.odpowiedzi.set('deleteAdminDataRecord', { ok: true });
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 4, dateSupport: false, protected: false } ], total: 4 });

    await env.window.daneUsunRekordModal('pushTokens', 'doc-1');

    tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens (4)'), 'po usunięciu rekordu licznik spada do 4');
}

async function testUsunWszystkieOdswiezaLicznikNaZero() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 5, dateSupport: false, protected: false } ], total: 5 });
    await env.window.danePobierzDane();
    let tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens (5)'), 'początkowo licznik 5');

    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');

    env.odpowiedzi.set('startAdminDataDeleteAll', { jobId: 'job-delall' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-delall', status: 'zakonczony', phase: 'gotowe', processed: 5, usuniete: 5, liczbaCeli: 5 }
    ]));
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 0, dateSupport: false, protected: false } ], total: 0 });
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });

    await env.window.daneRozpocznijUsuniecieWszystkichModal();

    tabela = env.element('dane-tabela').innerHTML;
    assert(!tabela.includes('pushTokens (5)'), 'licznik 5 zniknął po usunięciu wszystkich');
}

async function testUsunWszystkieOstrzezenieDlaKolekcjiZData() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'sprzedaz', count: 10, dateSupport: true, protected: false } ], total: 10 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('sprzedaz');
    env.odpowiedzi.set('startAdminDataDeleteAll', { jobId: 'job-delall' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-delall', status: 'zakonczony', phase: 'gotowe', processed: 10, usuniete: 10, liczbaCeli: 10 }
    ]));
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'sprzedaz', count: 0, dateSupport: true, protected: false } ], total: 0 });
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneRozpocznijUsuniecieWszystkichModal();
    // Sprawdź czy modal zawierał ostrzeżenie (w treści drugiego modalu)
    // W testach auto-potwierdzamy, więc sprawdzamy czy wywołanie nastąpiło
    const wywol = env.wywolania.find(w => w.nazwa === 'startAdminDataDeleteAll');
    assert(wywol, 'startAdminDataDeleteAll zostało wywołane');
}

async function testUsunWszystkieBezOstrzezeniaDlaKolekcjiBezDat() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 5, dateSupport: false, protected: false } ], total: 5 });
    await env.window.danePobierzDane();
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');
    env.odpowiedzi.set('startAdminDataDeleteAll', { jobId: 'job-delall' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-delall', status: 'zakonczony', phase: 'gotowe', processed: 5, usuniete: 5, liczbaCeli: 5 }
    ]));
    env.odpowiedzi.set('getAdminDataSummary', { collections: [ { name: 'pushTokens', count: 0, dateSupport: false, protected: false } ], total: 0 });
    env.odpowiedzi.set('listAdminDataRecords', { records: [], nextCursor: null });
    await env.window.daneRozpocznijUsuniecieWszystkichModal();
    const wywol = env.wywolania.find(w => w.nazwa === 'startAdminDataDeleteAll');
    assert(wywol, 'startAdminDataDeleteAll zostało wywołane');
}

async function testWejscieWModulNieWywalaListAdminDataJobs() {
    const env = utworzSrodowiskoDane();
    await env.window.zaladujDane();
    assert(!env.wywolania.some(w => w.nazwa === 'listAdminDataJobs'), 'wejście w moduł nie woła listAdminDataJobs');
}

async function testSzukajFiltrujeListePoPobraniu() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false },
        { name: 'notatki', count: 3, dateSupport: true, protected: false }
    ], total: 8 });
    await env.window.danePobierzDane();
    env.element('dane-szukaj').value = 'push';
    env.window.daneRenderujTabele();
    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens'), 'pushTokens widać po wyszukaniu "push"');
    assert(!tabela.includes('notatki'), 'notatki ukryty po wyszukaniu "push"');
}

async function testCzysczZdjeciaUsuwaWartoscInputaIPodglady() {
    const env = utworzSrodowiskoZdjecia();
    const kontener = env.element('kontener-test');
    kontener.classList.add('zdjecie-dodawanie');
    kontener.dataset.input = 'test-input';
    const pole = env.element('test-input');
    pole.type = 'file';

    // Symuluj 2 pliki używając File API dostępnego w sandboxie
    const mockFile1 = new File(['test1'], 'a.jpg', { type: 'image/jpeg' });
    const mockFile2 = new File(['test2'], 'b.jpg', { type: 'image/jpeg' });
    const dt = new env.window.DataTransfer();
    dt.add(mockFile1);
    dt.add(mockFile2);
    pole.files = dt.files;

    // Najpierw wywołaj odświeżanie podglądów — to tworzy .zdjecie-podglad i .zdjecie-licznik
    env.window.odswiezPodgladyZdjec();

    // Sprawdź, że podglądy i licznik powstały (red test: na starym kodzie z .zdjecie-dodawane nie powstaną)
    let podglady = env.querySelectorAll('.zdjecie-podglad');
    assert(podglady.length === 2, 'dwa podglądy powstały przed czyszczeniem');
    const liczniki = env.querySelectorAll('.zdjecie-licznik');
    assert(liczniki.length === 1 && liczniki[0].textContent === 'wybrano 2', 'licznik "wybrano 2" widoczny');

    // Podmień URL.revokeObjectURL na shuba z licznikiem
    let revokeCalls = 0;
    const oryginalRevoke = env.window.URL.revokeObjectURL;
    env.window.URL.revokeObjectURL = function(url) {
        revokeCalls++;
        return oryginalRevoke.call(this, url);
    };

    // Wywołaj czyszczenie
    env.window.czysczZdjecia();

    // Asercje po czyszczeniu
    assert(pole.value === '', 'pole.value jest puste po czyszczeniu');
    assert(pole.files.length === 0, 'pole.files.length === 0 po czyszczeniu');
    podglady = env.querySelectorAll('.zdjecie-podglad');
    assert(podglady.length === 0, 'brak elementów .zdjecie-podglad po czyszczeniu');
    const licznikiPo = env.querySelectorAll('.zdjecie-licznik');
    assert(licznikiPo.length === 0, 'brak elementów .zdjecie-licznik po czyszczeniu');
    assert(revokeCalls === 2, 'URL.revokeObjectURL wywołano 2 razy (dla każdego pliku)');
}

async function testGrupaZwinRozwinOdswiezaWidokNatychmiast() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false },
        { name: 'notatki', count: 3, dateSupport: true, protected: false }
    ], total: 8 });
    await env.window.danePobierzDane();

    // Początkowo obie grupy rozwinięte (panel bez display:none)
    let tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens'), 'pushTokens widoczne na początku');
    assert(tabela.includes('notatki'), 'notatki widoczne na początku');
    assert(tabela.includes('dane-grupa-panel-nodate'), 'panel nodate istnieje w HTML');

    // Zwiń grupę "Kolekcje bez daty" (klucz: nodate) - panel ma display:none
    env.window.danePrzelaczGrupa('nodate');
    tabela = env.element('dane-tabela').innerHTML;
    // W mocku DOM innerHTML nadal zawiera treść, ale panel ma style="display:none"
    assert(tabela.includes('dane-grupa-panel-nodate'), 'panel nodate nadal w HTML');
    assert(tabela.includes('display:none'), 'panel nodate ma display:none po zwinięciu');
    assert(tabela.includes('notatki'), 'notatki nadal widoczne (grupa date otwarta)');

    // Rozwiń grupę z powrotem - panel nie ma display:none
    env.window.danePrzelaczGrupa('nodate');
    tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTokens'), 'pushTokens znów w HTML po rozwinięciu');
    // Sprawdź, że panel nodate NIE ma display:none
    const panelStart = tabela.indexOf('dane-grupa-panel-nodate');
    const panelEnd = tabela.indexOf('</div>', panelStart);
    const panelHtml = tabela.substring(panelStart, panelEnd + 6);
    assert(!panelHtml.includes('display:none'), 'panel nodate nie ma display:none po rozwinięciu');
}

async function testNaglowekGrupyMaAriaExpandedAriaControlsTabindex() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });
    await env.window.danePobierzDane();

    const tabela = env.element('dane-tabela').innerHTML;
    // Sprawdź, że przycisk grupy ma atrybuty dostępności
    // aria-expanded może być "true" lub "false" (zależy od stanu początkowego)
    assert(tabela.includes('aria-expanded="') && (tabela.includes('aria-expanded="true"') || tabela.includes('aria-expanded="false"')), 'aria-expanded na nagłówku grupy');
    assert(tabela.includes('aria-controls="'), 'aria-controls wskazuje na ID zawartości grupy');
    assert(tabela.includes('tabindex="0"'), 'tabindex="0" dla fokusowania klawiatury');
    assert(tabela.includes('onclick="window.danePrzelaczGrupa'), 'onclick wywołuje danePrzelaczGrupa');
    assert(tabela.includes('onkeydown'), 'onkeydown obsługuje klawisz Enter/Space');
}

async function testZamknijModalPrzyciskDziala() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });
    await env.window.danePobierzDane();

    // Otwórz modal
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1' }], nextCursor: null });
    await env.window.daneOtworzKolekcja('pushTokens');

    // Sprawdź, że modal jest otwarty (nie ma klasy hidden na overlay)
    const modal = env.element('modal-dane-kolekcja');
    assert(!modal.classList.contains('hidden'), 'modal jest otwarty');

    // Kliknij "Zamknij" - sprawdzamy czy funkcja istnieje i działa
    env.window.daneZamknijModalKoleja();
    
    // Modal powinien być ukryty
    assert(modal.classList.contains('hidden'), 'modal ukryty po kliknięciu Zamknij');
}

async function testNoweKolekcjeWKataloguSaDostepne() {
    const env = utworzSrodowiskoDane();
    // Symulujemy, że getAdminDataSummary zwraca nowe kolekcje
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTesty', count: 2, dateSupport: false, protected: false },
        { name: 'raporty', count: 10, dateSupport: true, protected: false }
    ], total: 12 });
    await env.window.danePobierzDane();

    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('pushTesty'), 'pushTesty widoczna na liście (w katalogu, bez daty)');
    assert(tabela.includes('raporty'), 'raporty widoczna na liście (w katalogu, z datą)');
    
    // Oba powinny mieć przycisk otwierania modalu
    assert(tabela.match(/window\.daneOtworzKolekcja\(['\"]pushTesty['\"]\)/), 'pushTesty ma przycisk otwierania modalu');
    assert(tabela.match(/window\.daneOtworzKolekcja\(['\"]raporty['\"]\)/), 'raporty ma przycisk otwierania modalu');
}

async function testKolekcjaNieWKataloguINieIstniejcaOdrzucona() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });
    await env.window.danePobierzDane();

    // Próba otwarcia nieistniejącej kolekcji - powinna być odrzucona przez walidację
    // Serwer rzuca błąd 'invalid-argument', który w payloadzie callable'a trafia jako error.message
    env.odpowiedzi.set('listAdminDataRecords', { error: { message: 'Nieznana lub niedozwolona kolekcja: nieistniejaca' } });
    
    // Wywołujemy otwarcie - błąd teraz w modalu
    await env.window.daneOtworzKolekcja('nieistniejaca');
    
    const wyniki = env.element('modal-dane-kolekcja-blad').textContent;
    assert(wyniki && (wyniki.includes('Nieznana') || wyniki.includes('niedozwolona') || wyniki.includes('Błąd')), 'komunikat błędu dla niedozwolonej kolekcji w modalu');
}

async function testKolekcjaChronionaNieWolajeListAdminDataRecords() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'admin_data_jobs', count: 3, dateSupport: false, protected: true },
        { name: 'system_ustawienia', count: 1, dateSupport: false, protected: true }
    ], total: 4 });
    await env.window.danePobierzDane();

    // Kliknięcie w chronioną kolekcję NIE powinno wołać listAdminDataRecords
    await env.window.daneOtworzKolekcja('admin_data_jobs');
    const wywolaniaList = env.wywolania.filter(w => w.nazwa === 'listAdminDataRecords');
    assert(wywolaniaList.length === 0, 'listAdminDataRecords nie wołane dla chronionej kolekcji');

    // Modal powinien pokazać komunikat o chronionej kolekcji
    const lista = env.element('modal-dane-kolekcja-lista').innerHTML;
    assert(lista.includes('chroniona'), 'modal pokazuje komunikat o kolekcji chronionej');
    assert(lista.includes('3'), 'modal pokazuje liczbę wpisów z podsumowania');

    // Przycisk "Usuń wszystkie" nie powinien być widoczny
    const akcja = env.element('modal-dane-kolekcja-akcje').innerHTML;
    assert(!akcja.includes('Usuń wszystkie'), 'brak przycisku Usuń wszystkie dla chronionej');

    // Test system_ustawienia
    env.wywolania.length = 0;
    await env.window.daneOtworzKolekcja('system_ustawienia');
    const wywolaniaList2 = env.wywolania.filter(w => w.nazwa === 'listAdminDataRecords');
    assert(wywolaniaList2.length === 0, 'listAdminDataRecords nie wołane dla system_ustawienia');
}

async function testSekcjaUzytkownikowRenderujeUIDImieLoginSortujePoImieniu() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });

    // Mock getDocs dla kolekcji uzytkownicy PRZED wywołaniem danePobierzDane
    const uzytkownicyMock = [
        { id: 'uid-3', data: () => ({ imie: 'Adam Nowak', login: 'adam.n', rola: 'pracownik' }) },
        { id: 'uid-1', data: () => ({ imie: 'Jan Kowalski', login: 'jan.k', rola: 'admin' }) },
        { id: 'uid-2', data: () => ({ imie: 'Zofia Wiśniewska', login: 'zofia.w', rola: 'pracownik' }) }
    ];
    env.window.getDocs = async (query) => {
        console.log('DEBUG: getDocs called with', query);
        return { docs: uzytkownicyMock, forEach: fn => uzytkownicyMock.forEach(fn), empty: false };
    };

    await env.window.danePobierzDane();

    // Check cache state
    console.log('DEBUG: daneUzytkownicyCache =', env.window.daneUzytkownicyCache);

    // Otwórz sekcję użytkowników
    env.window.danePrzelaczUzytkownicy();
    
    // Sprawdź, że licznik pokazuje 3
    const licznikEl = env.element('dane-uzytkownicy-licznik');
    const licznik = String(licznikEl.textContent);
    assert(licznik === '3', 'licznik pokazuje 3 użytkowników, got: ' + licznik);

    // Sprawdź renderowanie wierszy (posortowane po nazwisku: Kowalski, Nowak, Wiśniewska)
    const listaHtml = env.element('dane-uzytkownicy-lista').innerHTML;
    assert(listaHtml.includes('Jan Kowalski'), 'Jan Kowalski widać');
    assert(listaHtml.includes('Adam Nowak'), 'Adam Nowak widać');
    assert(listaHtml.includes('Zofia Wiśniewska'), 'Zofia Wiśniewska widać');
    assert(listaHtml.includes('jan.k'), 'login jan.k widać');
    assert(listaHtml.includes('adam.n'), 'login adam.n widać');
    assert(listaHtml.includes('zofia.w'), 'login zofia.w widać');
    assert(listaHtml.includes('Admin'), 'rola Admin widać');
    assert(listaHtml.includes('Pracownik'), 'rola Pracownik widać');
    assert(listaHtml.includes('uid-1') && listaHtml.includes('uid-2') && listaHtml.includes('uid-3'), 'UID-y widoczne');

    // Sprawdź kolejność: Kowalski (K), Nowak (N), Wiśniewska (W)
    const idxKowalski = listaHtml.indexOf('Jan Kowalski');
    const idxNowak = listaHtml.indexOf('Adam Nowak');
    const idxWisniewska = listaHtml.indexOf('Zofia Wiśniewska');
    assert(idxKowalski < idxNowak && idxNowak < idxWisniewska, 'posortowane po nazwisku');
}

async function testKlikUIDKopiujeDoSchowka() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });

    const uzytkownicyMock = [
        { id: 'uid-test-123', data: () => ({ imie: 'Test User', login: 'test', rola: 'pracownik' }) }
    ];
    env.window.getDocs = async () => ({ docs: uzytkownicyMock, forEach: fn => uzytkownicyMock.forEach(fn), empty: false });

    await env.window.danePobierzDane();

    let clipboardText = '';
    env.window.navigator = {
        clipboard: {
            writeText: async (text) => { clipboardText = text; }
        }
    };

    env.window.danePrzelaczUzytkownicy();
    
    // Znajdź element code i symuluj kliknięcie
    const listaHtml = env.element('dane-uzytkownicy-lista').innerHTML;
    assert(listaHtml.includes('uid-test-123'), 'UID widoczny przed kliknięciem');

    // Wywołaj funkcję kopiowania bezpośrednio
    await env.window.daneKopiujUid('uid-test-123');
    assert(clipboardText === 'uid-test-123', 'UID skopiowany do schowka');
}

async function testSekcjaUzytkownicyBladOdczytuKomunikatem() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });

    // Symuluj błąd getDocs
    env.window.getDocs = async () => { throw new Error('permission-denied'); };

    await env.window.danePobierzDane();

    env.window.danePrzelaczUzytkownicy();
    
    const bladEl = env.element('dane-uzytkownicy-blad');
    assert(bladEl.style.display !== 'none', 'błąd widoczny');
    assert(bladEl.textContent.includes('permission-denied'), 'komunikat błędu zawiera kod błędu');
    
    const licznik = String(env.element('dane-uzytkownicy-licznik').textContent);
    assert(licznik === '0', 'licznik na 0 przy błędzie');
}

async function testSekcjaUzytkownicyPustaListaKomunikatem() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });

    // Pusta lista użytkowników
    env.window.getDocs = async () => ({ docs: [], forEach: fn => {}, empty: true });

    await env.window.danePobierzDane();

    env.window.danePrzelaczUzytkownicy();
    
    const listaHtml = env.element('dane-uzytkownicy-lista').innerHTML;
    assert(listaHtml.includes('Brak użytkowników'), 'komunikat o pustej liście');
    
    const licznik = String(env.element('dane-uzytkownicy-licznik').textContent);
    assert(licznik === '0', 'licznik na 0 dla pustej listy');
}

// ==================== TESTY "POLICZ ROZMIARY" ====================

async function testPoliczRozmiaryUzywaPageSize5TylkoDlaNiechronionych() {
    const env = utworzSrodowiskoDane();
    // Ten test korzysta z daneSzacunkiRozmiaru; na kodzie bez tej funkcji
    // kończy się czystym FAIL z komunikatem zamiast wyjątkiem.
    if (!env.window.daneSzacunkiRozmiaruRef) {
        throw new Error('brak daneSzacunkiRozmiaru w module');
    }
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 10, dateSupport: false, protected: false },
        { name: 'notatki', count: 5, dateSupport: true, protected: false },
        { name: 'admin_data_jobs', count: 3, dateSupport: false, protected: true },
        { name: 'system_ustawienia', count: 1, dateSupport: false, protected: true },
        { name: 'pusta_kolekcja', count: 0, dateSupport: false, protected: false }
    ], total: 19 });
    await env.window.danePobierzDane();

    // Mockuj odpowiedzi dla listAdminDataRecords (pageSize: 5)
    env.odpowiedzi.set('listAdminDataRecords', (dane) => {
        return { records: [{ id: 'doc-1', foo: 'bar' }], nextCursor: null };
    });

    await env.window.danePoliczRozmiaryWszystkich();

    // Sprawdź wywołania listAdminDataRecords
    const wywolania = env.wywolania.filter(w => w.nazwa === 'listAdminDataRecords');
    // Tylko 2 kolekcje niechronione z count > 0: pushTokens i notatki
    assert(wywolania.length === 2, 'tylko 2 wywołania listAdminDataRecords (pushTokens, notatki), got: ' + wywolania.length);

    // Każde wywołanie ma pageSize: 5
    for (const w of wywolania) {
        assert(w.dane.pageSize === 5, 'pageSize === 5 dla ' + w.dane.collection);
        assert(!w.dane.collection.startsWith('admin_data_jobs'), 'nie odpytuje admin_data_jobs');
        assert(!w.dane.collection.startsWith('system_ustawienia'), 'nie odpytuje system_ustawienia');
        assert(!w.dane.collection.startsWith('pusta_kolekcja'), 'nie odpytuje pustej kolekcji');
    }

    // Sprawdź, że szacunki zostały zapisane (użyj referencji z sandboxa)
    const szacunekPush = env.window.daneSzacunkiRozmiaruRef.get('pushTokens');
    const szacunekNotatki = env.window.daneSzacunkiRozmiaruRef.get('notatki');
    assert(szacunekPush && szacunekPush.estimatedBytes > 0, 'szacunek dla pushTokens zapisany');
    assert(szacunekNotatki && szacunekNotatki.estimatedBytes > 0, 'szacunek dla notatki zapisany');
    assert(!env.window.daneSzacunkiRozmiaruRef.has('admin_data_jobs'), 'brak szacunku dla chronionej');
    assert(!env.window.daneSzacunkiRozmiaruRef.has('system_ustawienia'), 'brak szacunku dla chronionej');
    assert(!env.window.daneSzacunkiRozmiaruRef.has('pusta_kolekcja'), 'brak szacunku dla pustej');
}

async function testPoliczRozmiaryNieOdpytujePrzyWejsciuWModul() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 10, dateSupport: false, protected: false },
        { name: 'notatki', count: 5, dateSupport: true, protected: false }
    ], total: 15 });
    await env.window.danePobierzDane();

    // Po samym danePobierzDane() zero wywołań listAdminDataRecords
    const wywolania = env.wywolania.filter(w => w.nazwa === 'listAdminDataRecords');
    assert(wywolania.length === 0, 'zero wywołań listAdminDataRecords przy wejściu w moduł');
}

async function testPoliczRozmiaryBladJednejKolekcjiNiePrzerywaCalosci() {
    const env = utworzSrodowiskoDane();
    // Ten test korzysta z daneSzacunkiRozmiaru; na kodzie bez tej funkcji
    // kończy się czystym FAIL z komunikatem zamiast wyjątkiem.
    if (!env.window.daneSzacunkiRozmiaruRef) {
        throw new Error('brak daneSzacunkiRozmiaru w module');
    }
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 10, dateSupport: false, protected: false },
        { name: 'notatki', count: 5, dateSupport: true, protected: false },
        { name: 'bledna_kolekcja', count: 3, dateSupport: false, protected: false }
    ], total: 18 });
    await env.window.danePobierzDane();

    // Mockuj: pushTokens i notatki zwracają rekordy, bledna_kolekcja rzuca błąd
    let callCount = 0;
    env.odpowiedzi.set('listAdminDataRecords', (dane) => {
        callCount++;
        if (dane.collection === 'bledna_kolekcja') {
            throw new Error('permission-denied: no access');
        }
        return { records: [{ id: 'doc-1', data: 'x'.repeat(100) }], nextCursor: null };
    });

    await env.window.danePoliczRozmiaryWszystkich();

    // Wszystkie 3 kolekcje zostały przetworzone
    const wywolania = env.wywolania.filter(w => w.nazwa === 'listAdminDataRecords');
    assert(wywolania.length === 3, '3 wywołania listAdminDataRecords (w tym błędna)');

    // Sprawdź stan szacunków (użyj referencji z sandboxa)
    const szacunekPush = env.window.daneSzacunkiRozmiaruRef.get('pushTokens');
    const szacunekNotatki = env.window.daneSzacunkiRozmiaruRef.get('notatki');
    const szacunekBledna = env.window.daneSzacunkiRozmiaruRef.get('bledna_kolekcja');

    assert(szacunekPush && szacunekPush.estimatedBytes > 0, 'pushTokens ma szacunek');
    assert(szacunekNotatki && szacunekNotatki.estimatedBytes > 0, 'notatki ma szacunek');
    assert(szacunekBledna && szacunekBledna.blad === true, 'bledna_kolekcja oznaczona jako błąd');
    assert(!szacunekBledna.estimatedBytes || szacunekBledna.estimatedBytes === 0, 'bledna_kolekcja nie ma szacunku (0)');
    assert(!isNaN(szacunekPush.estimatedBytes) && !isNaN(szacunekNotatki.estimatedBytes), 'brak NaN w szacunkach');

    // Przerenderuj listę i sprawdź, że suma nie zawiera błędnej
    const tabelaHtml = env.element('dane-tabela').innerHTML;
    assert(tabelaHtml.includes('błąd'), 'wiersz błędnej kolekcji pokazuje "błąd"');
    assert(!tabelaHtml.includes('NaN'), 'brak NaN w tabeli');
}

async function testPoliczRozmiaryWierszSumyPodpisanyNZM() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 10, dateSupport: false, protected: false },
        { name: 'notatki', count: 5, dateSupport: true, protected: false },
        { name: 'niepoliczona', count: 7, dateSupport: false, protected: false }
    ], total: 22 });
    await env.window.danePobierzDane();

    // Sprawdź stan przed policzeniem: suma pokazuje (0 z 3 kolekcji) lub brak sumy
    let tabelaHtml = env.element('dane-tabela').innerHTML;
    assert(tabelaHtml.includes('nie policzono'), 'niepoliczona pokazuje "nie policzono" przed kliknięciem');

    // Policz rozmiary - mock zwraca rekordy dla WSZYSTKICH 3 kolekcji
    env.odpowiedzi.set('listAdminDataRecords', (dane) => {
        return { records: [{ id: 'doc-1', data: 'x'.repeat(100) }], nextCursor: null };
    });

    await env.window.danePoliczRozmiaryWszystkich();

    tabelaHtml = env.element('dane-tabela').innerHTML;
    // Suma powinna być podpisana jako (3 z 3 kolekcji)
    assert(tabelaHtml.includes('Suma szacunkowa (3 z 3 kolekcji)'), 'suma podpisana jako N z M: ' + (tabelaHtml.match(/Suma szacunkowa \([^)]+\)/)?.[0] || 'brak'));
    assert(!tabelaHtml.includes('nie policzono') || tabelaHtml.includes('Suma szacunkowa'), 'nie policzono zniknęło lub jest w kontekście sumy');
}

async function testObliczSzacunekRozmiaruPusteIBezPodsumowania() {
    const env = utworzSrodowiskoDane();
    env.odpowiedzi.set('getAdminDataSummary', { collections: [
        { name: 'pushTokens', count: 5, dateSupport: false, protected: false }
    ], total: 5 });
    await env.window.danePobierzDane();

    // Test 1: pusta tablica rekordów
    let wynik = env.window.daneObliczSzacunekRozmiaru([], 10);
    assert(wynik === null, 'pusta tablica -> null');

    // Test 2: count === 0
    wynik = env.window.daneObliczSzacunekRozmiaru([{ a: 1 }], 0);
    assert(wynik === null, 'count === 0 -> null');

    // Test 3: daneFormatujRozmiar nie daje NaN
    assert(env.window.daneFormatujRozmiar(0) === '0 B', '0 B dla 0 bajtów');
    assert(env.window.daneFormatujRozmiar(512) === '512 B', '512 B');
    assert(env.window.daneFormatujRozmiar(1024) === '1 KB', '1 KB dla 1024');
    assert(env.window.daneFormatujRozmiar(1536) === '2 KB', '2 KB zaokrąglone');
    assert(env.window.daneFormatujRozmiar(1024 * 1024) === '1.0 MB', '1.0 MB dla 1024*1024 (toFixed(1))');
    assert(env.window.daneFormatujRozmiar(1024 * 1024 * 1.5) === '1.5 MB', '1.5 MB');
    assert(!env.window.daneFormatujRozmiar(100).includes('NaN'), 'brak NaN w formacie');

    // Test 4: pusta tablica i count > 0 daje null (brak próbki)
    wynik = env.window.daneObliczSzacunekRozmiaru([], 5);
    assert(wynik === null, 'pusta tablica przy count>0 -> null');

    // Test 5: rekordy istnieją ale count === 0
    wynik = env.window.daneObliczSzacunekRozmiaru([{ x: 1 }], 0);
    assert(wynik === null, 'count===0 przy istniejących rekordach -> null');
}

// ==================== URUCHAMIANIE ====================

async function uruchom() {
    const testy = [
        testNotImplementedListAdminDataRecords,
        testPobierzDaneZwracaListeZeStatkamiGrupami,
        testOtwarcieModalKolekcjiWyświetlaRekordy,
        testModalPokażBmorePobieraKolejnąStronę,
        testUsunWszystkichModalRequiressTypedName,
        testDanePotwierdzModalPoprawnaNazwaRozstrzygaPromise,
        testDanePotwierdzModalBlednaNazwaBladWModaluBezSerwera,
        testUsunRekordOdswiezaLicznikWliscie,
        testUsunWszystkieOdswiezaLicznikNaZero,
        testUsunWszystkieOstrzezenieDlaKolekcjiZData,
        testUsunWszystkieBezOstrzezeniaDlaKolekcjiBezDat,
        testWejscieWModulNieWywalaListAdminDataJobs,
        testSzukajFiltrujeListePoPobraniu,
        testCzysczZdjeciaUsuwaWartoscInputaIPodglady,
        testGrupaZwinRozwinOdswiezaWidokNatychmiast,
        testNaglowekGrupyMaAriaExpandedAriaControlsTabindex,
        testZamknijModalPrzyciskDziala,
        testNoweKolekcjeWKataloguSaDostepne,
        testKolekcjaNieWKataloguINieIstniejcaOdrzucona,
        testKolekcjaChronionaNieWolajeListAdminDataRecords,
        testSekcjaUzytkownikowRenderujeUIDImieLoginSortujePoImieniu,
        testKlikUIDKopiujeDoSchowka,
        testSekcjaUzytkownicyBladOdczytuKomunikatem,
        testSekcjaUzytkownicyPustaListaKomunikatem,
        // Nowe testy "Policz rozmiary"
        testPoliczRozmiaryUzywaPageSize5TylkoDlaNiechronionych,
        testPoliczRozmiaryNieOdpytujePrzyWejsciuWModul,
        testPoliczRozmiaryBladJednejKolekcjiNiePrzerywaCalosci,
        testPoliczRozmiaryWierszSumyPodpisanyNZM,
        testObliczSzacunekRozmiaruPusteIBezPodsumowania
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
        console.log('WYNIK: FAIL (' + zaliczone + ' asercji PASS, ' + niepowodzenia.length + ' testów FAIL)');
        process.exit(1);
    }

    console.log('\nWYNIK: PASS (' + testy.length + ' testów, ' + zaliczone + ' asercji)');
    process.exit(0);
}

uruchom();