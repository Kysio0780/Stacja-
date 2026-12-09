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

async function testAnalysisRendersAllCollectionCountsAndDateStatus() {
    const env = utworzSrodowisko();
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', { jobId: 'job-1' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-1', status: 'w_trakcie', phase: 'skan', processed: 2, total: null, summary: null },
        { jobId: 'job-1', status: 'zakonczony', phase: 'gotowe', processed: 179, total: 179, summary: podsumowaniePrzyklad() }
    ]));

    await env.window.daneRozpocznijAnalize();

    const start = env.wywolania.find(w => w.nazwa === 'startAdminDataAnalysis');
    assert(start && start.dane.from === '2026-12-01' && start.dane.to === '2026-12-31',
        'analiza przekazuje dokładny zakres od–do');

    const tabela = env.element('dane-tabela').innerHTML;
    ['admin_data_jobs', 'notatki', 'pushTokens', 'sprzedaz', 'sprzatanie', 'uzytkownicy'].forEach(nazwa => {
        assert(tabela.includes(nazwa), 'tabela pokazuje kolekcję ' + nazwa);
    });
    assert(tabela.includes('120'), 'tabela pokazuje liczbę wszystkich dokumentów');
    assert(tabela.includes('18') && tabela.includes('102'),
        'tabela pokazuje dokumenty w zakresie i poza zakresem');
    assert(wierszKolekcji(tabela, 'pushTokens').includes('42'),
        'tabela pokazuje dokumenty bez rozpoznanej daty');
    assert(/Obsługiwan|z datą/i.test(tabela), 'status obsługi daty jest widoczny');
    assert(/Bez daty/i.test(tabela), 'status bez daty jest widoczny');
    assert(/Chronion/i.test(tabela), 'status chronionej jest widoczny');
    assert(wierszKolekcji(tabela, 'pushTokens').includes('disabled'),
        'kolekcja bez daty nie jest wybieralna');
    assert(!wierszKolekcji(tabela, 'sprzedaz').includes('disabled'),
        'kolekcja z datą jest wybieralna');
    assert(env.element('dane-usun').disabled === true,
        'przycisk usuwania zablokowany przed zaznaczeniem');
}

async function testSearchAndDateSupportFilterKeepSelection() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);

    env.window.danePrzelaczWybor('sprzedaz', true);
    env.window.danePrzelaczWybor('sprzatanie', true);
    assert(env.element('dane-zaznaczenie').textContent.includes('2'),
        'licznik zaznaczeń pokazuje 2');

    env.element('dane-szukaj').value = 'spr';
    env.element('dane-filtr').value = 'date';
    env.window.daneRenderujTabele();

    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('sprzedaz') && tabela.includes('sprzatanie'),
        'filtr i wyszukiwanie pozostawiają dopasowane kolekcje');
    assert(!tabela.includes('pushTokens'), 'filtr ukrywa niedopasowane kolekcje');
    assert(env.element('dane-zaznaczenie').textContent.includes('2'),
        'zaznaczenie przetrwało zmianę filtra i wyszukiwania');

    env.element('dane-szukaj').value = 'uzytkownicy';
    env.window.daneRenderujTabele();
    assert(env.element('dane-zaznaczenie').textContent.includes('2'),
        'zaznaczenie przetrwało wyszukiwanie bez trafień');
}

async function testRangeDeleteRequiresTwoConfirmationsAndUsesCallable() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.window.danePrzelaczWybor('sprzedaz', true);

    env.odpowiedziConfirm.push(true, true);
    env.odpowiedzi.set('startAdminDataDelete', { jobId: 'del-1' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'del-1', status: 'w_trakcie', phase: 'preflight', processed: 0, usuniete: 0, liczbaCeli: 18 },
        { jobId: 'del-1', status: 'w_trakcie', phase: 'usuwanie', processed: 10, usuniete: 10, liczbaCeli: 18 },
        { jobId: 'del-1', status: 'zakonczony', phase: 'gotowe', processed: 18, usuniete: 18, liczbaCeli: 18 }
    ]));

    await env.window.daneRozpocznijUsuwanie();

    assert(env.konfirmacje.length === 2, 'dwa potwierdzenia przed usunięciem');
    const podglad = env.konfirmacje[0];
    assert(podglad.includes('sprzedaz'), 'pierwsze potwierdzenie pokazuje kolekcje');
    assert(podglad.includes('2026-12-01') && podglad.includes('2026-12-31'),
        'pierwsze potwierdzenie pokazuje zakres dat');
    assert(podglad.includes('18'), 'podgląd pokazuje liczbę dokumentów do usunięcia');

    const start = env.wywolania.find(w => w.nazwa === 'startAdminDataDelete');
    assert(start, 'usuwanie używa callable startAdminDataDelete');
    assert(JSON.stringify(start.dane) === JSON.stringify({
        previewJobId: 'job-1',
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), 'callable dostaje dokładnie wybrane kolekcje, podgląd i potwierdzenia');

    const postep = env.element('dane-postep').innerHTML + env.element('dane-results').innerHTML;
    assert(postep.includes('18'), 'wynik pokazuje liczbę usuniętych dokumentów');
    assert(/pomyślnie/i.test(postep), 'pełny sukces jest oznaczony jako sukces');
}

async function testRangeDeleteRequiresBothDatesAndAtLeastOneEligibleSelection() {
    const env = utworzSrodowisko();

    // Brak dat -> analiza zablokowana
    await env.window.daneRozpocznijAnalize();
    assert(env.alerty.length > 0, 'brak dat -> komunikat blokujący');
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataAnalysis'),
        'brak dat -> brak wywołania analizy');

    await zaladujPodsumowanie(env);

    // Brak zaznaczenia -> usuwanie zablokowane
    await env.window.daneRozpocznijUsuwanie();
    assert(env.alerty.length > 0, 'brak zaznaczenia -> komunikat blokujący');
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDelete'),
        'brak zaznaczenia -> brak wywołania usuwania');

    // Kolekcja bez daty -> zaznaczenie odrzucone, usuwanie zablokowane
    env.window.danePrzelaczWybor('pushTokens', true);
    await env.window.daneRozpocznijUsuwanie();
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDelete'),
        'kolekcja bez daty -> brak wywołania usuwania');

    // Kolekcja chroniona -> zaznaczenie odrzucone
    env.window.danePrzelaczWybor('admin_data_jobs', true);
    await env.window.daneRozpocznijUsuwanie();
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDelete'),
        'kolekcja chroniona -> brak wywołania usuwania');
    assert(env.element('dane-usun').disabled === true,
        'przycisk usuwania zablokowany bez kwalifikującego zaznaczenia');

    // Odmowa jednego z potwierdzeń -> brak wywołania
    env.window.danePrzelaczWybor('sprzedaz', true);
    env.odpowiedziConfirm.push(true, false);
    await env.window.daneRozpocznijUsuwanie();
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDelete'),
        'odmowa potwierdzenia -> brak wywołania usuwania');
}

async function testResumeActionLoadsOnlyCurrentAdminJobs() {
    const env = utworzSrodowisko();
    env.odpowiedzi.set('listAdminDataJobs', {
        jobs: [
            {
                jobId: 'job-del', typ: 'usuniecie', status: 'w_trakcie', phase: 'usuwanie',
                from: '2026-12-01', to: '2026-12-31', usuniete: 1,
                kolekcje: ['sprzedaz'], updatedAt: '2026-12-08T12:00:00Z'
            },
            {
                jobId: 'job-an', typ: 'analiza', status: 'wymaga_ponownego_podgladu', phase: 'zatrzymano',
                from: '2026-11-01', to: '2026-11-30', usuniete: 0,
                kolekcje: [], updatedAt: '2026-12-08T11:00:00Z'
            }
        ]
    });

    await env.window.daneOdswiezZadania();

    assert(env.wywolania.some(w => w.nazwa === 'listAdminDataJobs'),
        'lista zadań pobrana callable listAdminDataJobs');
    const zadania = env.element('dane-zadania').innerHTML;
    assert(zadania.includes('job-del') && zadania.includes('job-an'),
        'pokazuje wznowialne zadania bieżącego admina');
    assert(!zadania.includes('job-obcy'), 'nie pokazuje zadań innych adminów');

    // Wznowienie zadania usuwania
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-del', status: 'w_trakcie', phase: 'usuwanie', processed: 3, usuniete: 3, liczbaCeli: 4 },
        { jobId: 'job-del', status: 'zakonczony', phase: 'gotowe', processed: 4, usuniete: 4, liczbaCeli: 4 }
    ]));
    await env.window.daneWznowZadanie('job-del');
    const postep = env.element('dane-postep').innerHTML;
    assert(postep.includes('4'), 'wznowienie pokazuje pełny wynik zadania');
}

async function testPartialFailureIsNotRenderedAsSuccess() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.window.danePrzelaczWybor('sprzedaz', true);

    env.odpowiedziConfirm.push(true, true);
    env.odpowiedzi.set('startAdminDataDelete', { jobId: 'del-x' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'del-x', status: 'w_trakcie', phase: 'preflight', processed: 0, usuniete: 0, liczbaCeli: 18 },
        { jobId: 'del-x', status: 'w_trakcie', phase: 'usuwanie', processed: 9, usuniete: 9, liczbaCeli: 18 },
        { jobId: 'del-x', status: 'niepowodzenie', phase: 'przerwano', processed: 9, usuniete: 9, liczbaCeli: 18, blad: 'wygasł czas', partialFailure: true }
    ]));

    await env.window.daneRozpocznijUsuwanie();

    const komunikaty = env.element('dane-postep').innerHTML + env.element('dane-results').innerHTML;
    assert(/niepowodzen|błąd|zatrzymano|nie zostało/i.test(komunikaty),
        'częściowa porażka jest widoczna jako porażka');
    assert(komunikaty.includes('9'), 'komunikat pokazuje liczbę wykonanych usunięć');
    assert(!/pomyślnie/i.test(komunikaty), 'częściowa porażka nie jest oznaczona jako sukces');
}

async function testHostileCollectionNameDoesNotBreakInlineHandler() {
    const env = utworzSrodowisko();
    const zlosliwa = "nowa'kolekcja";
    const summary = podsumowaniePrzyklad();
    summary.collections.push({
        name: zlosliwa, totalDocuments: 1, inRangeDocuments: 1, outOfRangeDocuments: 0,
        undatedDocuments: 0, eligibleDocuments: 1, eligibleEntries: 1,
        dateSupport: true, protected: false
    });

    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', { jobId: 'job-h' });
    env.odpowiedzi.set('advanceAdminDataJob', {
        jobId: 'job-h', status: 'zakonczony', phase: 'gotowe',
        processed: 1, total: 1, summary
    });
    await env.window.daneRozpocznijAnalize();

    const tabela = env.element('dane-tabela').innerHTML;
    // Przeglądarka dekoduje encje HTML w atrybucie przed wykonaniem kodu JS,
    // więc porównujemy zdekodowaną wartość — tak jak zrobi to parser.
    const dekodujEncje = s => String(s)
        .replace(/&#0?39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&');
    const atrybut = dekodujEncje((tabela.match(/onchange="[^"]*nowa[^"]*"/) || [''])[0]);
    assert(atrybut.includes("nowa\\'kolekcja"),
        'apostrof w nazwie kolekcji jest ucieczony w kodzie JS handlera');
    assert(atrybut.startsWith('onchange="window.danePrzelaczWybor(\'') && atrybut.endsWith("', this.checked)\""),
        'handler pozostaje kompletnym wywołaniem danePrzelaczWybor');

    // Zaznaczenie działa mimo apostrofu (nazwa nie jest obcinana).
    env.window.danePrzelaczWybor(zlosliwa, true);
    assert(env.element('dane-zaznaczenie').textContent.includes('1'),
        'kolekcja z apostrofem daje się zaznaczyć po nazwie');
}

async function testDriftExceptionClearsPreviewAndRequiresReanalysis() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.window.danePrzelaczWybor('sprzedaz', true);
    assert(env.element('dane-usun').disabled === false, 'przycisk usuwania aktywny po kwalifikującym zaznaczeniu');

    env.odpowiedziConfirm.push(true, true);
    env.odpowiedzi.set('startAdminDataDelete', { jobId: 'del-drift' });
    // Serwer przy drifcie rzuca failed-precondition (po zapisaniu statusu wymaga_ponownego_podgladu)
    env.odpowiedzi.set('advanceAdminDataJob', () => {
        const blad = new Error('Zestaw kandydatów zmienił się względem podglądu.');
        blad.code = 'functions/failed-precondition';
        throw blad;
    });

    await env.window.daneRozpocznijUsuwanie();

    const komunikaty = env.element('dane-postep').innerHTML + env.element('dane-results').innerHTML;
    assert(/podgląd nieaktualny|ponown/i.test(komunikaty),
        'drift pokazuje komunikat o nieaktualnym podglądzie');
    assert(env.element('dane-usun').disabled === true,
        'po drifcie przycisk usuwania jest zablokowany');
    assert(env.element('dane-zaznaczenie').textContent.includes('0'),
        'po drifcie zaznaczenie jest wyczyszczone');

    // Bez nowej analizy nie wolno ponowić usuwania — nawet po ponownym zaznaczeniu.
    env.window.danePrzelaczWybor('sprzedaz', true);
    env.wywolania.length = 0;
    env.alerty.length = 0;
    await env.window.daneRozpocznijUsuwanie();
    assert(env.alerty.length > 0, 'ponowienie bez analizy daje komunikat blokujący');
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDelete'),
        'po drifcie nie da się usunąć bez ponownej analizy');
}

async function testChangedDatesAfterAnalysisBlockDeleteAndConfirmUsesPreviewRange() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env); // analiza dla 2026-12-01 – 2026-12-31
    env.window.danePrzelaczWybor('sprzedaz', true);

    // Zmiana zakresu po analizie unieważnia podgląd.
    env.element('dane-od').value = '2026-11-01';
    env.element('dane-do').value = '2026-11-30';
    env.window.daneRenderujTabele();
    assert(env.element('dane-usun').disabled === true,
        'zmiana dat po analizie blokuje przycisk usuwania');

    env.wywolania.length = 0;
    env.alerty.length = 0;
    await env.window.daneRozpocznijUsuwanie();
    assert(env.alerty.length > 0, 'zmiana dat po analizie daje komunikat blokujący');
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDelete'),
        'zmiana dat po analizie nie uruchamia usuwania');
    assert(/ponown|nieaktualn/i.test(env.alerty.join(' ')),
        'komunikat mówi o konieczności ponownej analizy');

    // Powrót do zakresu z podglądu przywraca możliwość usuwania, a confirm pokazuje zakres podglądu.
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.window.daneRenderujTabele();
    assert(env.element('dane-usun').disabled === false,
        'powrót do zakresu podglądu przywraca przycisk usuwania');

    env.odpowiedziConfirm.push(false); // przerwij na pierwszym potwierdzeniu
    await env.window.daneRozpocznijUsuwanie();
    assert(env.konfirmacje[0].includes('2026-12-01') && env.konfirmacje[0].includes('2026-12-31'),
        'potwierdzenie pokazuje zakres z podglądu (2026-12-01 – 2026-12-31)');
}

async function testAnalysisUnwrapsDataAndPassesJobIdToAdvance() {
    const env = utworzSrodowisko();
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', { jobId: 'job-1' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-1', status: 'w_trakcie', phase: 'skan', processed: 2, total: null, summary: null },
        { jobId: 'job-1', status: 'zakonczony', phase: 'gotowe', processed: 179, total: 179, summary: podsumowaniePrzyklad() }
    ]));

    await env.window.daneRozpocznijAnalize();

    const start = env.wywolania.find(w => w.nazwa === 'startAdminDataAnalysis');
    assert(start && start.dane.from === '2026-12-01' && start.dane.to === '2026-12-31',
        'start dostaje zakres dat');
    const advance = env.wywolania.find(w => w.nazwa === 'advanceAdminDataJob');
    assert(advance && advance.dane.jobId === 'job-1',
        'advance dostaje prawidłowy jobId (po odpakowaniu .data)');
    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('notatki'), 'tabela pokazuje kolekcję notatki');
    assert(env.element('dane-podsumowanie').textContent.includes('dokumentów w zakresie'),
        'podsumowanie pokazuje liczniki z summary');
    assert(env.element('dane-results').innerHTML === '',
        'analiza zakończona bez komunikatu błędu');
}

async function testServerErrorShowsCodeAndMessageInResults() {
    const env = utworzSrodowisko();
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', () => {
        const e = new Error('Zakres dat jest pusty.');
        e.code = 'invalid-argument';
        throw e;
    });

    await env.window.daneRozpocznijAnalize();

    const komunikat = env.element('dane-results').innerHTML;
    assert(komunikat.includes('invalid-argument'), 'komunikat zawiera kod błędu');
    assert(komunikat.includes('Zakres dat jest pusty.'), 'komunikat zawiera treść błędu');
}

async function testMalformedStartResponseWithoutJobIdShowsReadableMessage() {
    const env = utworzSrodowisko();
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', {});

    await env.window.daneRozpocznijAnalize();

    const komunikat = env.element('dane-results').innerHTML;
    assert(komunikat.includes('jobId'), 'komunikat informuje o braku jobId');
    assert(!komunikat.includes('()'), 'komunikat nie zawiera "()');
}

async function testMalformedAdvanceResponseWithoutStatusShowsReadableMessage() {
    const env = utworzSrodowisko();
    env.element('dane-od').value = '2026-12-01';
    env.element('dane-do').value = '2026-12-31';
    env.odpowiedzi.set('startAdminDataAnalysis', { jobId: 'job-1' });
    env.odpowiedzi.set('advanceAdminDataJob', { jobId: 'job-1' });

    await env.window.daneRozpocznijAnalize();

    const komunikat = env.element('dane-results').innerHTML;
    assert(komunikat.includes('status'), 'komunikat informuje o braku statusu');
    assert(!komunikat.includes('()'), 'komunikat nie zawiera "()');
}


// ==================== TESTY NOWYCH FUNKCJI REKORDÓW / GRUP ====================

async function testDaneTabelaMaTrzyZwinieteGrupy() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    const tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('Kolekcje z datą (3)'), 'grupa z datą ma licznik (3)');
    assert(tabela.includes('Kolekcje bez daty (2)'), 'grupa bez daty ma licznik (2)');
    assert(tabela.includes('Chronione (1)'), 'grupa chroniona ma licznik (1)');
    const ukryte = (tabela.match(/style="display:none"/g) || []).length;
    assert(ukryte >= 3, 'domyślnie wszystkie grupy zwinięte (' + ukryte + ')');
    env.window.daneZgrupaPrzeklopnij('date');
    env.window.daneRenderujTabele();
    const po = env.element('dane-tabela').innerHTML;
    assert((po.match(/style="display:none"/g) || []).length === ukryte - 1,
        'po otwarciu jednej grupy zostały ukryte ' + (ukryte - 1) + ' grupy');
}

async function testRozwijanieKolekcjiPokażDalsze() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1', daty: '2026-12-01' }], nextCursor: 'doc-1' });
    env.window.daneZRodzKolekcja('notatki');
    await new Promise(r => setImmediate(r));
    let tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('doc-1'), 'rekord pokazuje ID');
    assert(tabela.includes('Pokaż więcej'), 'jest przycisk „Pokaż więcej”');
    env.odpowiedzi.set('listAdminDataRecords', dane => {
        assert(dane.cursor === 'doc-1', 'kolejną stronę pobiera z cursora');
        assert(dane.pageSize === 20, 'strona ma 20 rekordów');
        return { records: [{ id: 'doc-2', daty: '2026-12-02' }], nextCursor: null };
    });
    await env.window.daneWyladujDalszyStronRekordy('notatki');
    tabela = env.element('dane-tabela').innerHTML;
    assert(tabela.includes('doc-2'), 'drugi rekord po „Pokaż więcej”');
    assert(!tabela.includes('Pokaż więcej'), 'po ostatniej stronie nie ma „Pokaż więcej”');
}

async function testKoszuRekorduWywalaDeleteAdminDataRecord() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.odpowiedzi.set('listAdminDataRecords', { records: [{ id: 'doc-1', daty: '2026-12-01' }], nextCursor: null });
    env.odpowiedziConfirm.push(true);
    env.window.daneZRodzKolekcja('notatki');
    await new Promise(r => setImmediate(r));
    await env.window.daneUsunRekordu('notatki', 'doc-1');
    const wywol = env.wywolania.find(w => w.nazwa === 'deleteAdminDataRecord');
    assert(wywol && wywol.dane.collection === 'notatki' && wywol.dane.documentId === 'doc-1',
        'kosz woła deleteAdminDataRecord z kolekcją i ID');
}

async function testUsunWszystkichRequiressTypedName() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.prompty.push('inne');
    await env.window.daneRozpocznijUsuniecieWszystkich('pushTokens');
    assert(!env.wywolania.some(w => w.nazwa === 'startAdminDataDeleteAll'),
        'błędna nazwa -> brak wywołania startAdminDataDeleteAll');
    env.prompty.push('pushTokens');
    env.odpowiedziConfirm.push(true);
    env.odpowiedzi.set('startAdminDataDeleteAll', { jobId: 'job-delall' });
    env.odpowiedzi.set('advanceAdminDataJob', kolejkaOdpowiedzi([
        { jobId: 'job-delall', status: 'zakonczony', phase: 'gotowe', processed: 5, usuniete: 5, liczbaCeli: 5 }
    ]));
    await env.window.daneRozpocznijUsuniecieWszystkich('pushTokens');
    const wywol = env.wywolania.find(w => w.nazwa === 'startAdminDataDeleteAll');
    assert(wywol && wywol.dane.typedName === 'pushTokens' && wywol.dane.collection === 'pushTokens',
        'startAdminDataDeleteAll dostaje collection i zgodną typedName');
}

async function testNotImplementedListAdminDataRecords() {
    const env = utworzSrodowisko();
    await zaladujPodsumowanie(env);
    env.odpowiedzi.set('listAdminDataRecords', { status: 'not-found' });
    env.window.daneZRodzKolekcja('notatki');
    await new Promise(r => setImmediate(r));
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
    assert(lista.includes('Koszt'), 'dla niechronionej kolekcji jest przycisk Koszt');
    assert(lista.includes('Usuń'), 'dla niechronionej kolekcji jest przycisk Usun');
    // chroniona: bez koszy i bez usuń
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


// ==================== URUCHAMIANIE ====================

async function uruchom() {
    const testy = [
        testAnalysisRendersAllCollectionCountsAndDateStatus,
        testSearchAndDateSupportFilterKeepSelection,
        testRangeDeleteRequiresTwoConfirmationsAndUsesCallable,
        testRangeDeleteRequiresBothDatesAndAtLeastOneEligibleSelection,
        testResumeActionLoadsOnlyCurrentAdminJobs,
        testPartialFailureIsNotRenderedAsSuccess,
        testHostileCollectionNameDoesNotBreakInlineHandler,
        testDriftExceptionClearsPreviewAndRequiresReanalysis,
        testChangedDatesAfterAnalysisBlockDeleteAndConfirmUsesPreviewRange,
        testAnalysisUnwrapsDataAndPassesJobIdToAdvance,
        testServerErrorShowsCodeAndMessageInResults,
        testMalformedStartResponseWithoutJobIdShowsReadableMessage,
        testMalformedAdvanceResponseWithoutStatusShowsReadableMessage,
        testDaneTabelaMaTrzyZwinieteGrupy,
        testRozwijanieKolekcjiPokażDalsze,
        testKoszuRekorduWywalaDeleteAdminDataRecord,
        testUsunWszystkichRequiressTypedName,
        testNotImplementedListAdminDataRecords,
        testPobierzDaneZwracaListeZeStatkamiGrupami,
        testOtwarcieModalKolekcjiWyświetlaRekordy,
        testModalPokażBmorePobieraKolejnąStronę,
        testUsunWszystkichModalRequiressTypedName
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
