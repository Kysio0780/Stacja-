'use strict';
/**
 * Testy uruchomieniowe (vm) ścieżek zdjęć w modułe Liczenie.
 * scripts/test-liczenie-zdjecia.js sprawdza tylko tekst źródła; ten test
 * uruchamia prawdziwe funkcje modułu z podstawionymi zależnościami.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const LICZENIE = fs.readFileSync(path.join(ROOT, 'js', 'modules', 'liczenie.js'), 'utf8');
const UTILS = fs.readFileSync(path.join(ROOT, 'js', 'core', 'utils.js'), 'utf8');

function makeElement(id) {
    const el = {
        id,
        value: '',
        textContent: '',
        disabled: false,
        hidden: false,
        options: [],
        selectedIndex: 0,
        dataset: {},
        style: {},
        children: [],
        _listeners: {},
        appendChild(child) { el.children.push(child); return child; },
        addEventListener(type, fn) { el._listeners[type] = fn; },
        click() { if (el._listeners.click) el._listeners.click(); }
    };
    let html = '';
    Object.defineProperty(el, 'innerHTML', {
        get() { return html; },
        set(v) {
            html = String(v);
            if (html === '') el.children.length = 0;
        }
    });
    el.classList = {
        _set: new Set(),
        add(c) { el.classList._set.add(c); },
        remove(c) { el.classList._set.delete(c); },
        toggle(c, force) {
            const on = force === undefined ? !el.classList._set.has(c) : !!force;
            if (on) el.classList._set.add(c); else el.classList._set.delete(c);
            return on;
        },
        contains(c) { return el.classList._set.has(c); }
    };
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
        querySelector: (sel) => {
            const klucz = 'sel:' + sel;
            if (!elements.has(klucz)) elements.set(klucz, makeElement(sel));
            return elements.get(klucz);
        },
        addEventListener() {}
    };
}

function zdjecia(sciezki) {
    return sciezki.map((sciezka, i) => ({
        url: `https://firebasestorage.googleapis.com/${encodeURIComponent(sciezka)}?alt=media`,
        sciezka
    }));
}

function buildContext({ dokumenty = [], bladZapisu = null, bladFinalnyZapis = null } = {}) {
    const document = makeDocument();
    const alerts = [];
    const zapis = [];
    const usunietyPlikow = [];
    const usunietyDokumentow = [];
    const dokumentyMap = new Map();
    dokumenty.forEach(d => dokumentyMap.set(d.id, d.data()));
    const licznikZapisow = new Map();
    let autoId = 0;

    const context = {
        console,
        document,
        window: {},
        alert: (msg) => alerts.push(String(msg)),
        confirm: () => true,
        currentUserData: { uid: 'u1', imie: 'Jan', rola: 'admin' },
        db: {},
        // --- Firebase (podstawione) ---
        collection: (...args) => ({ path: args.filter(Boolean).join('/') }),
        doc: (a, b, c) => {
            if (typeof c === 'string') return { id: c, path: `${b}/${c}` };
            if (typeof b === 'string') return { id: b, path: b };
            return { id: `auto-${++autoId}`, path: `liczenie/auto-${autoId}` };
        },
        setDoc: async (ref, data) => {
            if (!String(ref.path).startsWith('liczenie/')) { dokumentyMap.set(ref.id, data); return; }
            const numer = (licznikZapisow.get(ref.id) || 0) + 1;
            licznikZapisow.set(ref.id, numer);
            if (bladZapisu && numer === 1) throw bladZapisu;
            if (bladFinalnyZapis && numer === 2) throw bladFinalnyZapis;
            dokumentyMap.set(ref.id, data);
            zapis.push({ id: ref.id, data });
        },
        addDoc: async () => { throw new Error('addDoc nie powinno być użyte w tym teście'); },
        deleteDoc: async (ref) => {
            if (!String(ref.path).startsWith('liczenie/')) return;
            if (!dokumentyMap.has(ref.id)) return; // nie da się usunąć nieistniejącego dokumentu
            usunietyDokumentow.push(ref.id);
            dokumentyMap.delete(ref.id);
        },
        getDoc: async (ref) => ({
            exists: () => dokumentyMap.has(ref.id),
            data: () => dokumentyMap.get(ref.id) || {}
        }),
        getDocs: async () => ({ docs: dokumenty.map(d => ({ id: d.id, data: d.data })) }),
        // --- Storage (podstawione) ---
        storage: {},
        storageRef: (storage, path) => ({ path }),
        // Symulacja firestore.exists(liczenie/{wpisId}) z reguł: upload
        // odrzucony, gdy dokument wpisu jeszcze nie istnieje.
        uploadBytes: async (ref) => {
            const dopasowanie = String(ref.path).match(/^liczenie\/([^/]+)\//);
            if (dopasowanie && !dokumentyMap.has(dopasowanie[1])) {
                throw new Error('Storage: brak dokumentu liczenie/' + dopasowanie[1] + ' (firestore.exists)');
            }
            return { ref };
        },
        getDownloadURL: async (ref) => `https://firebasestorage.googleapis.com/${ref.path}?alt=media`,
        deleteObject: async (ref) => { usunietyPlikow.push(ref.path); },
        // --- Kompresja: natychmiastowa, bez DOM ---
        fetch: async () => ({ blob: async () => ({ type: 'image/jpeg' }) })
    };
    context.window = context;
    vm.createContext(context);
    vm.runInContext(UTILS, context);
    // Kompresja podstawiona po utils.js, żeby test nie potrzebował DOM/Image.
    context.kompresujObraz = (file, callback) => callback('data:image/jpeg;base64,AAAA');
    vm.runInContext(LICZENIE, context);
    return { context, window: context.window, document, alerts, zapis, usunietyPlikow, usunietyDokumentow };
}

function rekord(id, sciezki) {
    return {
        id,
        data: () => ({
            kategoria: 'Piwo',
            data: '2026-12-01',
            osoba: 'Jan',
            osobaId: 'u1',
            plusy: 2,
            minusy: 1,
            zdjecia: zdjecia(sciezki)
        })
    };
}

async function main() {
    // 1) Dodawanie zdjęcia: kompresja -> liczenieZdjecieNowe, bez ReferenceError; limit 2.
    {
        const { window, document, alerts } = buildContext({ dokumenty: [rekord('rec2', [])] });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia('rec2');
        const info = document.getElementById('liczenie-zdjecie-info');

        const pole = { value: 'C:\\fakepath\\zdjecie.jpg', files: [{ type: 'image/jpeg' }] };
        window.obsluzZdjecieLiczenie({ target: pole });
        assert.equal(pole.value, '', 'pole pliku jest czyszczone po przejęciu, żeby widget nie robił drugiego podglądu');
        assert.equal(info.innerText, 'Zdjęcie zostało zmniejszone i gotowe do zapisu.',
            'dodanie pierwszego zdjęcia działa bez wyjątku');

        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/png' }] } });
        assert.equal(info.innerText, 'Zdjęcie zostało zmniejszone i gotowe do zapisu.',
            'dodanie drugiego zdjęcia działa');

        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/jpeg' }] } });
        assert.deepEqual(alerts, ['Maksymalnie 2 zdjęcia.'],
            'trzecie zdjęcie jest odrzucane');
        assert.equal(info.innerText, 'Przetwarzam zdjęcie...',
            'po odrzuceniu limitu zostaje komunikat o przetwarzaniu');
    }

    // 1b) Jedna wspólna siatka: istniejące + nowe przed zapisem, bez duplikatu.
    {
        const { window, document, alerts } = buildContext({
            dokumenty: [rekord('rec1', ['liczenie/rec1/zdjecie_1_1.jpg'])]
        });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia('rec1');
        const container = document.getElementById('liczenie-zdjecie-istniejace');
        const dodawanie = document.querySelector('#liczenie-zdjecie-section .zdjecie-dodawanie');
        assert.equal(container.children.length, 1, 'start: jedno istniejące zdjęcie');
        assert.equal(dodawanie.classList.contains('hidden'), false, 'sekcja dodawania widoczna przy 1 zdjęciu');

        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/jpeg' }] } });
        assert.equal(container.children.length, 2, 'nowe zdjęcie ląduje w tej samej siatce co istniejące');
        assert.equal(container.children[0].dataset.slot, '0', 'istniejące zostaje na stabilnym slocie 0');
        assert.equal(container.children[1].dataset.nowe, '0', 'nowe ma osobny indeks nowego zdjęcia');
        assert.equal(dodawanie.classList.contains('hidden'), true, 'sekcja dodawania ukryta przy 2 zdjęciach łącznie');

        container.children[1].children[1].click(); // usuń nowe
        assert.equal(container.children.length, 1, 'usunięcie nowego nie rusza istniejącego');
        assert.equal(container.children[0].dataset.slot, '0', 'istniejące nadal na slocie 0');
        assert.equal(dodawanie.classList.contains('hidden'), false, 'sekcja dodawania wraca po usunięciu nowego');

        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/png' }] } });
        assert.equal(container.children.length, 2, 'ponownie 2 zdjęcia w siatce');
        assert.equal(dodawanie.classList.contains('hidden'), true, 'sekcja dodawania znowu ukryta');

        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/jpeg' }] } });
        assert.deepEqual(alerts, ['Maksymalnie 2 zdjęcia.'], 'trzecie zdjęcie odrzucone');

        container.children[0].children[1].click(); // usuń istniejące
        assert.equal(container.children.length, 1, 'zostaje tylko nowe zdjęcie');
        assert.equal(container.children[0].dataset.nowe, '0', 'nowe zdjęcie nadal w siatce');
        assert.equal(dodawanie.classList.contains('hidden'), false, 'sekcja dodawania widoczna po usunięciu istniejącego');
    }

    // 2) Usuwanie drugiego zdjęcia po pierwszym: indeks slotu nie przestawia się.
    {
        const { window, document } = buildContext({
            dokumenty: [rekord('rec1', ['liczenie/rec1/zdjecie_1_1.jpg', 'liczenie/rec1/zdjecie_2_2.jpg'])]
        });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia('rec1');

        const container = document.getElementById('liczenie-zdjecie-istniejace');
        assert.equal(container.children.length, 2, 'wyświetlone są oba zdjęcia');
        assert.deepEqual([...container.children].map(d => d.dataset.slot), ['0', '1'],
            'sloty mają indeksy oryginalne');

        container.children[0].children[1].click(); // usuń zdjęcie 1 (slot 0)
        assert.equal(container.children.length, 1, 'po usunięciu zostaje jedno zdjęcie');
        assert.equal(container.children[0].dataset.slot, '1',
            'pozostałe zdjęcie nadal jest slotem 1, nie slotem 0');

        container.children[0].children[1].click(); // usuń zdjęcie 2 (slot 1)
        assert.equal(container.children.length, 0,
            'drugie zdjęcie też się usuwa (stary błąd: klik był no-opem)');
    }

    // 3) Błąd już na probe: nie powstaje dokument ani pliki.
    {
        const { window, document, zapis, usunietyPlikow, usunietyDokumentow, alerts } = buildContext({
            dokumenty: [],
            bladZapisu: new Error('brak uprawnień')
        });

        await window.zaladujLiczenie();
        await window.otworzModalLiczenia(); // nowe liczenie
        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/jpeg' }] } });

        document.getElementById('liczenie-kategoria').value = 'Piwo';
        document.getElementById('liczenie-data').value = '2026-12-11';
        const osoba = document.getElementById('liczenie-osoba');
        osoba.value = 'u1';
        osoba.selectedIndex = 0;
        osoba.options = [{ value: 'u1', dataset: { imie: 'Jan' }, textContent: 'Jan' }];
        document.getElementById('liczenie-plusy').value = '2';
        document.getElementById('liczenie-minusy').value = '1';

        await window.zapiszLiczenie();

        assert.equal(zapis.length, 0, 'przy błędzie na probe nie ma zapisanej wersji dokumentu');
        assert.equal(usunietyDokumentow.length, 0, 'nie usuwamy dokumentu, który nie powstał');
        assert.equal(usunietyPlikow.length, 0, 'brak plików do sprzątania');
        assert.equal(alerts.length, 1, 'jest komunikat błędu');
        assert.match(alerts[0], /Błąd zapisu liczenia/);
    }

    // 4) Edycja zdjęć: dokument zapisany raz, zdjęcia zostają, stare pliki bez zmian.
    {
        const sciezki = ['liczenie/rec1/zdjecie_1_1.jpg', 'liczenie/rec1/zdjecie_2_2.jpg'];
        const { window, document, zapis, usunietyPlikow } = buildContext({ dokumenty: [rekord('rec1', sciezki)] });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia('rec1');
        document.getElementById('liczenie-plusy').value = '5';

        await window.zapiszLiczenie();

        assert.equal(zapis.length, 1, 'edycja zapisuje dokument raz');
        assert.equal(zapis[0].id, 'rec1');
        assert.equal(zapis[0].data.zdjecia.length, 2, 'zdjęcia nie giną przy edycji');
        assert.deepEqual(zapis[0].data.zdjecia.map(z => z.sciezka), sciezki,
            'zdjęcia zachowują te same pliki');
        assert.equal(usunietyPlikow.length, 0, 'bez zmian nie usuwamy żadnych plików');
    }

    // 5) Zapis nowego wpisu ze zdjęciem: probe bez zdjęć, potem zdjęcia, potem finalny zapis.
    // Mock Storage odrzuca upload bez dokumentu liczenie/{id}, więc ten scenariusz
    // przechodzi tylko z dokumentem-probe przed wgryciem plików.
    {
        const { window, document, zapis, usunietyPlikow, alerts } = buildContext({ dokumenty: [] });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia(); // nowe liczenie
        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/jpeg' }] } });

        document.getElementById('liczenie-kategoria').value = 'Piwo';
        document.getElementById('liczenie-data').value = '2026-12-11';
        const osoba = document.getElementById('liczenie-osoba');
        osoba.value = 'u1';
        osoba.selectedIndex = 0;
        osoba.options = [{ value: 'u1', dataset: { imie: 'Jan' }, textContent: 'Jan' }];
        document.getElementById('liczenie-plusy').value = '2';
        document.getElementById('liczenie-minusy').value = '1';

        await window.zapiszLiczenie();

        assert.equal(alerts.length, 0, 'zapis nowego wpisu nie zgłasza błędu');
        assert.equal(zapis.length, 2, 'dokument-probe i finalny zapis');
        assert.equal(zapis[0].data.zdjecia.length, 0, 'probe powstało bez zdjęć');
        assert.equal(zapis[1].id, zapis[0].id, 'finalny zapis ten sam dokument');
        assert.equal(zapis[1].data.zdjecia.length, 1, 'zdjęcie jest w finalnym dokumencie');
        assert.equal(usunietyPlikow.length, 0, 'przy sukcesie nie sprzątamy plików');
    }

    // 5b) Błąd finalnego zapisu: dokument-probe i wgrany plik są sprzątane.
    {
        const { window, document, zapis, usunietyPlikow, usunietyDokumentow, alerts } = buildContext({
            dokumenty: [],
            bladFinalnyZapis: new Error('brak uprawnień na finalny zapis')
        });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia();
        window.obsluzZdjecieLiczenie({ target: { files: [{ type: 'image/jpeg' }] } });

        document.getElementById('liczenie-kategoria').value = 'Piwo';
        document.getElementById('liczenie-data').value = '2026-12-11';
        const osoba = document.getElementById('liczenie-osoba');
        osoba.value = 'u1';
        osoba.selectedIndex = 0;
        osoba.options = [{ value: 'u1', dataset: { imie: 'Jan' }, textContent: 'Jan' }];
        document.getElementById('liczenie-plusy').value = '2';
        document.getElementById('liczenie-minusy').value = '1';

        await window.zapiszLiczenie();

        assert.equal(zapis.length, 1, 'zapisana została tylko wersja probe');
        assert.equal(usunietyDokumentow.length, 1, 'dokument-probe został usunięty');
        assert.equal(usunietyPlikow.length, 1, 'wgrany plik został usunięty');
        assert.equal(alerts.length, 1, 'jest komunikat błędu');
        assert.match(alerts[0], /Błąd zapisu liczenia/);
    }

    // 6) Edycja: usunięcie jednego zdjęcia w UI i zapis — zostaje drugie, plik pierwszego idzie.
    {
        const sciezki = ['liczenie/rec1/zdjecie_1_1.jpg', 'liczenie/rec1/zdjecie_2_2.jpg'];
        const { window, document, zapis, usunietyPlikow } = buildContext({ dokumenty: [rekord('rec1', sciezki)] });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia('rec1');
        document.getElementById('liczenie-zdjecie-istniejace').children[0].children[1].click();
        document.getElementById('liczenie-plusy').value = '3';

        await window.zapiszLiczenie();

        assert.equal(zapis.length, 1, 'edycja zapisuje dokument raz');
        assert.equal(zapis[0].data.zdjecia.length, 1, 'po usunięciu zostaje jedno zdjęcie');
        assert.equal(zapis[0].data.zdjecia[0].sciezka, sciezki[1], 'zostaje właściwe zdjęcie');
        assert.deepEqual(usunietyPlikow, [sciezki[0]], 'plik usuniętego zdjęcia idzie do sprzątania');
    }

    // 7) Edycja: usunięcie obu zdjęć w UI (kolejno 1, potem 2) i zapis.
    {
        const sciezki = ['liczenie/rec1/zdjecie_1_1.jpg', 'liczenie/rec1/zdjecie_2_2.jpg'];
        const { window, document, zapis, usunietyPlikow } = buildContext({ dokumenty: [rekord('rec1', sciezki)] });
        await window.zaladujLiczenie();
        await window.otworzModalLiczenia('rec1');
        const container = document.getElementById('liczenie-zdjecie-istniejace');
        container.children[0].children[1].click(); // slot 0
        container.children[0].children[1].click(); // po usunięciu to slot 1

        await window.zapiszLiczenie();

        assert.equal(zapis.length, 1, 'edycja zapisuje dokument raz');
        assert.equal(zapis[0].data.zdjecia.length, 0, 'po usunięciu obu nie zostaje zdjęć');
        assert.deepEqual([...usunietyPlikow].sort(), [...sciezki].sort(),
            'oba pliki trafiają do sprzątania (stary błąd zostawiał drugie)');
    }

    // 9) Ścieżka spoza liczenie/ nie jest usuwana; poprawna tak.
    {
        const { window, usunietyPlikow } = buildContext({ dokumenty: [rekord('rec1', [])] });
        await window.usunPlikZdjeciaLiczenia('rec1', 'inne/plik.jpg');
        assert.equal(usunietyPlikow.length, 0, 'ścieżka spoza liczenie/ nie idzie do usunięcia');
        await window.usunPlikZdjeciaLiczenia('rec1', 'liczenie/rec1/zdjecie_1_1.jpg');
        assert.equal(usunietyPlikow.length, 1, 'poprawna ścieżka idzie do usunięcia');
    }

    console.log('Testy uruchomieniowe liczenia-zdjęcia: PASS (10 scen)');
}

main().catch((error) => {
    console.error('FAIL', error);
    process.exitCode = 1;
});