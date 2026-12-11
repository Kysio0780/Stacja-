'use strict';
/**
 * Testy statusów misji: usunięcie „zaliczone” i „do wyjaśnienia” z UI,
 * bezpieczna obsługa starych dokumentów (neutralny „status”, bez zmian w bazie)
 * oraz brak tych opcji w modalnej ramce edycji.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const UTILS = fs.readFileSync(path.join(ROOT, 'js/core/utils.js'), 'utf8');
const MISJE = fs.readFileSync(path.join(ROOT, 'js/modules/misje.js'), 'utf8');
const STATYSTYKI = fs.readFileSync(path.join(ROOT, 'js/modules/statystyki.js'), 'utf8');
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

let zaliczone = 0;
function assertIstnieje(warunek, opis) {
    if (!warunek) { console.error('FAIL ' + opis); process.exitCode = 1; throw new Error(opis); }
    console.log('PASS ' + opis);
    zaliczone++;
}

// ---------- asercje statyczne ----------
assertIstnieje(!UTILS.includes('ZALICZONE:') && !UTILS.includes('DO_WYJASNIENIA:'),
    'utils.js: definicje statusów zaliczone/do wyjaśnienia usunięte');
assertIstnieje(!MISJE.includes('STATUSY_MISJI.ZALICZONE') && !MISJE.includes('STATUSY_MISJI.DO_WYJASNIENIA'),
    'misje.js: brak odwołań do usuniętych statusów');
assertIstnieje(MISJE.includes("const STATUSY_MISJI_LEGACY = {") && MISJE.includes("'zaliczone': true") && MISJE.includes("'do wyjaśnienia': true"),
    'misje.js: mapa starych statusów dla dokumentów z bazy');
assertIstnieje(MISJE.includes("const STATUSY_MISJI_LEGACY_WIDOCZNE = 'status'"),
    'misje.js: neutralna etykieta „status”');
assertIstnieje(MISJE.includes('function statusOpcjeHtml') && MISJE.includes('starszy status – wybierz nowy'),
    'misje.js: modal ma neutralną opcję dla starych statusów');
assertIstnieje(!INDEX.includes('<option value="zaliczone">') && !INDEX.includes('<option value="do wyjaśnienia">'),
    'index.html: opcji zaliczone/do wyjaśnienia brak w statycznym selectcie');
assertIstnieje(['nowe', 'odebrane', 'zrobione'].every(v => INDEX.includes(`<option value="${v}">${v}</option>`)),
    'index.html: pozostałe statusy nadal są w selectcie');
assertIstnieje(!STATYSTYKI.includes("licznikiStatusow['zaliczone']") && !STATYSTYKI.includes("licznikiStatusow['do wyjaśnienia']"),
    'statystyki.js: brak osobnych liczników usuniętych statusów');
assertIstnieje(STATYSTYKI.includes("const legacyStatusy = { 'zaliczone': true, 'do wyjaśnienia': true }") && STATYSTYKI.includes("? 'status' : status"),
    'statystyki.js: stare statusy grupowane jako „status”');

// ---------- harness VM ----------
function makeElement(id) {
    const el = {
        id,
        value: '',
        textContent: '',
        innerText: '',
        hidden: false,
        disabled: false,
        options: [],
        selectedIndex: 0,
        dataset: {},
        style: {},
        children: [],
        _listeners: {},
        classList: {
            _set: new Set(),
            add(c) { el.classList._set.add(c); },
            remove(c) { el.classList._set.delete(c); },
            toggle(c, force) {
                const on = force === undefined ? !el.classList._set.has(c) : !!force;
                if (on) el.classList._set.add(c); else el.classList._set.delete(c);
                return on;
            },
            contains(c) { return el.classList._set.has(c); }
        },
        appendChild(child) { el.children.push(child); return child; },
        addEventListener(type, fn) { el._listeners[type] = fn; },
        click() { if (el._listeners.click) el._listeners.click(); },
        setAttribute(key, value) { el[key] = value; },
        removeAttribute(key) { delete el[key]; }
    };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
        get() { return html; },
        set(v) {
            html = String(v);
            if (html === '') el.children.length = 0;
        }
    });
    return el;
}

function makeDocument() {
    const elements = new Map();
    const get = (id) => {
        if (!elements.has(id)) elements.set(id, makeElement(id));
        return elements.get(id);
    };
    return {
        elements,
        getElementById: get,
        createElement: (tag) => makeElement(tag),
        querySelector: () => null,
        addEventListener() {}
    };
}

function buildContext({ dokumenty = [], czyAdmin = false, pracownicy = [{ id: 'u1', imie: 'Jan' }] } = {}) {
    const document = makeDocument();
    const alerts = [];
    const zapis = [];
    const batchSetki = [];
    const dokumentyMap = new Map();
    dokumenty.forEach(d => dokumentyMap.set(d.id, d.data()));

    const context = {
        console,
        document,
        window: {},
        alert: (msg) => alerts.push(String(msg)),
        confirm: () => true,
        currentUserData: czyAdmin
            ? { uid: 'u1', imie: 'Jan', rola: 'admin' }
            : { uid: 'u1', imie: 'Jan', rola: 'pracownik' },
        db: {},
        collection: (...args) => ({ path: args.filter(Boolean).join('/') }),
        doc: (a, b, c) => {
            if (typeof c === 'string') return { id: c, path: `${b}/${c}` };
            if (typeof b === 'string') return { id: b, path: b };
            return { id: 'auto', path: 'auto' };
        },
        setDoc: async (ref, data) => { zapis.push({ id: ref.id, data }); },
        getDocs: async () => {
            const arr = dokumenty.map(d => ({ id: d.id, data: d.data }));
            arr.docs = arr;
            return arr;
        },
        getDoc: async (ref) => ({
            exists: () => dokumentyMap.has(ref.id),
            data: () => dokumentyMap.get(ref.id) || {}
        }),
        writeBatch: () => {
            const batch = {
                set(ref, data, options) { batchSetki.push({ id: ref.id, data, options }); return batch; },
                commit: async () => {}
            };
            return batch;
        },
        pobierzListePracownikow: async () => pracownicy,
        pobierzDzisiejszaDateStr: () => '2026-12-11'
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(UTILS, context);
    // Podstawienia zależności po utils.js, zanim wczytamy misje.js.
    context.pobierzListePracownikow = async () => pracownicy;
    context.pobierzDzisiejszaDateStr = () => '2026-12-11';
    context.zPonowieniem = (fn) => fn();
    vm.runInContext(MISJE, context);
    return { context, window: context.window, document, alerts, zapis, batchSetki };
}

function misja(id, status, doKiedy, dodatkowe = {}) {
    return {
        id,
        data: () => ({
            pracownikId: 'u1',
            pracownik: 'Jan',
            zadanie: 'Zadanie ' + id,
            doKiedy,
            status,
            uwagi: '',
            ...dodatkowe
        })
    };
}

async function main() {
    // 1) Lista: stare statusy -> „status”, bez zapisu; zaległe nowe -> „po czasie” + zapis.
    {
        const { window, document, batchSetki } = buildContext({
            dokumenty: [
                misja('m1', 'nowe', '2026-12-31'),
                misja('m2', 'zrobione', '2026-12-01'),
                misja('m3', 'zaliczone', '2026-12-01'),
                misja('m4', 'do wyjaśnienia', '2026-12-01'),
                misja('m5', 'nowe', '2026-12-01')
            ]
        });
        await window.zaladujMisje();
        const html = document.getElementById('misje-lista-container').innerHTML;

        assertIstnieje((html.match(/badge-pending">status</g) || []).length === 2,
            'lista: dwa stare dokumenty mają neutralny badge „status”');
        assertIstnieje(!html.includes('zaliczone') && !html.includes('do wyjaśnienia'),
            'lista: stare etykiety nie są pokazywane');
        assertIstnieje((html.match(/class="cleaning-row"/g) || []).length === 5,
            'lista: wszystkie wiersze są wyświetlane (test łapie brak pętli)');
        assertIstnieje(batchSetki.length === 1 && batchSetki[0].id === 'm5',
            'lista: zaległe „nowe” dostaje „po czasie”, stare dokumenty nie są zapisywane');
        assertIstnieje(batchSetki[0] && batchSetki[0].data.status === 'po czasie',
            'lista: zapis ustawia status „po czasie”');
    }

    // 2) Modal admina dla starego statusu: brak etykiety, neutralna opcja, pusty wybór.
    for (const stary of ['zaliczone', 'do wyjaśnienia']) {
        const { window, document } = buildContext({ czyAdmin: true });
        await window.otworzModalUniwersalnaMisja('legacy', 'u1', 'Jan', 'Zadanie', '2026-12-31', stary, '');
        const sel = document.getElementById('m-edit-misja-status');
        assertIstnieje(!sel.innerHTML.includes(stary) && !sel.innerHTML.includes('zaliczone') && !sel.innerHTML.includes('do wyjaśnienia'),
            `modal admina: brak etykiety „${stary}” w opcjach`);
        assertIstnieje(sel.innerHTML.includes('value=""') && sel.innerHTML.includes('starszy status – wybierz nowy'),
            `modal admina: jest neutralna opcja dla „${stary}”`);
        assertIstnieje(['nowe', 'odebrane', 'zrobione', 'po czasie'].every(v => sel.innerHTML.includes(`value="${v}"`)),
            `modal admina: pozostałe statusy są dostępne dla „${stary}”`);
        assertIstnieje(sel.value === '',
            `modal admina: wybrany jest neutralny wybór, nie stary status („${stary}”)`);
    }

    // 3) Normalny status nadal działa w modalnej ramce.
    {
        const { window, document } = buildContext({ czyAdmin: true });
        await window.otworzModalUniwersalnaMisja('ok', 'u1', 'Jan', 'Zadanie', '2026-12-31', 'zrobione', '');
        const sel = document.getElementById('m-edit-misja-status');
        assertIstnieje(sel.innerHTML.includes('value="zrobione"') && sel.value === 'zrobione',
            'modal admina: normalny status „zrobione” jest zachowany');
    }

    // 4) Modal pracownika dla starego statusu: też bez etykiety i z neutralnym wyborem.
    {
        const { window, document } = buildContext({ czyAdmin: false });
        await window.otworzModalUniwersalnaMisja('legacy2', 'u1', 'Jan', 'Zadanie', '2026-12-31', 'do wyjaśnienia', '');
        const sel = document.getElementById('m-edit-misja-status');
        assertIstnieje(!sel.innerHTML.includes('do wyjaśnienia') && sel.innerHTML.includes('value=""'),
            'modal pracownika: brak etykiety starego statusu, jest neutralna opcja');
        assertIstnieje(sel.value === '',
            'modal pracownika: wybrany jest neutralny wybór');
    }

    console.log('Zaliczone: ' + zaliczone + ' (bledne: 0)');
}

main().catch(e => {
    console.error('FAIL ' + e.message);
    process.exitCode = 1;
});
