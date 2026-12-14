'use strict';
/**
 * Testy runtime (vm) linijki uczestników na kafelkach wiadomości i w czacie:
 * 1:1 i grupa, status przeczytane / nieprzeczytane / nieznany, escapowanie imion,
 * wspólna funkcja htmlUczestnikowWiadomosci i świeży status po zamknięciu czatu.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const ZRODLO = fs.readFileSync(path.join(ROOT, 'js', 'modules', 'wiadomosci.js'), 'utf8');

function makeElement(id) {
    const set = new Set();
    const listeners = {};
    return {
        id,
        innerHTML: '',
        innerText: '',
        textContent: '',
        value: '',
        scrollTop: 0,
        scrollHeight: 100,
        dataset: {},
        classList: {
            add: c => set.add(c),
            remove: c => set.delete(c),
            toggle: (c, force) => {
                const on = force === undefined ? !set.has(c) : !!force;
                if (on) set.add(c); else set.delete(c);
                return on;
            },
            contains: c => set.has(c)
        },
        addEventListener: (t, fn) => { listeners[t] = fn; },
        querySelector: () => null,
        querySelectorAll: () => []
    };
}

function zbudujSrodowisko(dokumenty) {
    const elements = new Map();
    const getEl = id => {
        if (!elements.has(id)) elements.set(id, makeElement(id));
        return elements.get(id);
    };
    const zapisy = [];
    const kopia = x => JSON.parse(JSON.stringify(x));
    const context = {
        console,
        window: {},
        document: {
            addEventListener() {},
            getElementById: getEl,
            querySelector: () => null,
            querySelectorAll: () => []
        },
        currentUserData: { uid: 'u1', imie: 'Jan', rola: 'employee' },
        db: {},
        collection: (db, nazwa) => ({ nazwa }),
        doc: (db, kolekcja, id) => ({ kolekcja, id }),
        getDocs: async () => ({
            docs: dokumenty.map(d => ({ id: d.id, data: () => kopia(d) }))
        }),
        setDoc: async (ref, dane, opcje) => {
            zapisy.push({ ref, dane: kopia(dane), opcje });
            const cel = dokumenty.find(d => d.id === ref.id);
            if (cel && opcje && opcje.merge) Object.assign(cel, kopia(dane));
        },
        deleteDoc: async () => {},
        alert: m => { context.__alert = String(m); },
        confirm: () => true,
        szkieletListy: () => '',
        pustyStan: () => '',
        formatujDateCzasDoWyswietlenia: d => d || '',
        ucieczkaHtml: s => String(s == null ? '' : s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
        ucieczkaJs: s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'"),
        bezpiecznyObrazSrc: () => ''
    };
    context.window = context;
    context.__elements = elements;
    context.__zapisy = zapisy;
    vm.createContext(context);
    vm.runInContext(ZRODLO, context);
    return context;
}

function wiad(id, nadawcaId, nadawca, odbiorcyIds, odbiorcy, statusy, timestamp, watekId, temat, tresc) {
    return {
        id,
        nadawcaId,
        nadawca,
        odbiorcyIds,
        odbiorcy,
        odbiorcyStatus: statusy,
        watekId,
        temat,
        tresc: tresc || 'treść',
        data: `2026-12-01T10:00:0${timestamp}.000Z`,
        timestamp
    };
}

(async () => {
    const dokumenty = [
        // 1:1 od Anny do Jana (Jan nieprzeczytane -> szary, Anna autor -> zielona)
        wiad('m1', 'u2', 'Anna', ['u1'], ['Jan'],
            { u1: { przeczytane: false, dataOdczytu: null } }, 10, 't-1-1', 'Anna', 'Cześć'),
        // Grupa: Bob autor, odbiorcy Jan (nieprzeczytane przed otwarciem), <b>Celina</b> (brak statusu), Daria (nieprzeczytane)
        wiad('m2', 'u2', 'Bob', ['u1', 'u3', 'u4'], ['Jan', '<b>Celina</b>', 'Daria'],
            { u1: { przeczytane: false, dataOdczytu: null }, u4: { przeczytane: false, dataOdczytu: null } },
            20, 't-group', 'Grupa zakupowa', 'Raport'),
        // 1:1 od Jana do Anny (Anna przeczytane)
        wiad('m3', 'u1', 'Jan', ['u2'], ['Anna'],
            { u2: { przeczytane: true, dataOdczytu: 'x' } }, 30, 't-out', 'Anna', 'Odpowiedź')
    ];

    const ctx = zbudujSrodowisko(dokumenty);
    await ctx.window.zaladujWiadomosci();
    const lista = ctx.document.getElementById('wiadomosci-lista-container').innerHTML;

    const kafelek = (html, klucz) => {
        const start = html.indexOf(`data-watek="${klucz}"`);
        if (start < 0) return '';
        const end = html.indexOf('<div class="msg-item', start + 1);
        return html.slice(start, end < 0 ? undefined : end);
    };

    // --- 1:1: autor zielony, odbiorca ze statusem false szary ---
    const kafelek11 = kafelek(lista, 't-1-1');
    assert.match(kafelek11, /<div class="msg-uczestnicy"><span class="czat-uczestnicy">/,
        'kafelek 1:1: linia uczestników w osobnym div .msg-uczestnicy');
    assert.match(kafelek11, /<span class="czat-uczestnik val-green">✔ Anna<\/span>/,
        'kafelek 1:1: autor ostatniej wiadomości jest zielony');
    assert.match(kafelek11, /<span class="czat-uczestnik text-muted">○ Jan<\/span>/,
        'kafelek 1:1: odbiorca z przeczytane=false jest szary (nie zielony)');
    assert.ok(kafelek11.indexOf('msg-uczestnicy') > kafelek11.indexOf('font-size:0.8em;') &&
        kafelek11.indexOf('msg-uczestnicy') < kafelek11.indexOf('badge-danger'),
        'kafelek 1:1: linia uczestników jest po wierszu daty i przed badge');

    // --- Grupa: przeczytane zielone, false szare, brak statusu = osobny stan nieznany, imię escapowane ---
    const kafelekGrupy = kafelek(lista, 't-group');
    assert.match(kafelekGrupy, /<span class="czat-uczestnik val-green">✔ Bob<\/span>/,
        'grupa: autor Bob zielony');
    assert.match(kafelekGrupy, /<span class="czat-uczestnik text-muted">○ Jan<\/span>/,
        'grupa: Jan przed otwarciem czatu (przeczytane=false) jest szary');
    assert.match(kafelekGrupy, /<span class="czat-uczestnik czat-uczestnik-nieznany">\? &lt;b&gt;Celina&lt;\/b&gt;<\/span>/,
        'grupa: brak statusu = osobny stan nieznany (? + własna klasa), imię escapowane');
    assert.match(kafelekGrupy, /<span class="czat-uczestnik text-muted">○ Daria<\/span>/,
        'grupa: Daria z przeczytane=false szara');
    assert.ok(kafelekGrupy.includes(' · '), 'grupa: uczestnicy rozdzieleni separatorem');
    assert.ok(!kafelekGrupy.includes('<b>Celina</b>'), 'grupa: surowy HTML z imienia nie trafia do listy');
    assert.ok(kafelekGrupy.includes('czat-uczestnik-nieznany">?') &&
        !kafelekGrupy.includes('czat-uczestnik-nieznany">○') &&
        !/<span class="czat-uczestnik text-muted">[^<]*Celina/.test(kafelekGrupy),
        'grupa: brak statusu (Celina) różni się klasą i glifem od przeczytane=false (Daria)');

    // --- 1:1 od Jana: autor i odbiorca przeczytane -> oboje zieloni ---
    const kafelekOut = kafelek(lista, 't-out');
    assert.match(kafelekOut, /<span class="czat-uczestnik val-green">✔ Jan<\/span>.*<span class="czat-uczestnik val-green">✔ Anna<\/span>/s,
        'kafelek 1:1 out: autor i odbiorca po przeczytaniu zieloni');

    // --- Wspólna funkcja: brak danych uczestników = pusty string ---
    assert.equal(ctx.htmlUczestnikowWiadomosci([], null), '', 'brak uczestników = pusta linijka');
    assert.equal(ctx.htmlUczestnikowWiadomosci(null, null), '', 'null uczestnicy = pusta linijka');

    // --- kolorUczestnika: trójstan (autor/przeczytane, false, brak wpisu) ---
    assert.deepEqual([
        ctx.kolorUczestnika({ id: 'u2', imie: 'Bob' }, dokumenty[1]),
        ctx.kolorUczestnika({ id: 'u4', imie: 'Daria' }, dokumenty[1]),
        ctx.kolorUczestnika({ id: 'u3', imie: '<b>Celina</b>' }, dokumenty[1]),
        ctx.kolorUczestnika({ id: 'bez-id', imie: '<b>Celina</b>' }, dokumenty[1])
    ], ['przeczytane', 'nieprzeczytane', 'nieznany', 'nieznany'],
        'kolorUczestnika rozróżnia przeczytane, nieprzeczytane i brak wpisu (także po imieniu)');

    // --- Nagłówek czatu używa tej samej funkcji i tych samych klas (bez inline font-size) ---
    await ctx.window.otworzCzat('t-group', 'Grupa zakupowa');
    const tytul = ctx.document.getElementById('czat-tytul').innerHTML;
    assert.match(tytul, /<span class="czat-uczestnicy"><span class="czat-uczestnicy-label text-muted">Uczestnicy:<\/span>/,
        'czat: nagłówek ma wspólną linię uczestników z klasą .czat-uczestnicy');
    assert.match(tytul, /<span class="czat-uczestnik val-green">✔ Bob<\/span>/,
        'czat: nagłówek ma zielonego autora');
    assert.ok(!tytul.includes('font-size:0.7em') && !tytul.includes('font-size:0.75em'),
        'czat: brak starych stylów inline w nagłówku');
    assert.equal(ctx.htmlUczestnikowWiadomosci(ctx.uczestnicyRozmowy(dokumenty[1]), dokumenty[1]),
        tytul.slice(tytul.indexOf('<span class="czat-uczestnicy">')),
        'czat: nagłówek renderuje dokładnie wynik htmlUczestnikowWiadomosci');

    // Otwarcie czatu oznaczyło wiadomość grupową jako przeczytaną dla Jana.
    assert.ok(ctx.__zapisy.some(z => z.ref.id === 'm2' && z.opcje?.merge === true &&
        z.dane.odbiorcyStatus.u1.przeczytane === true),
        'otwarcie czatu zapisało przeczytane=true dla Jana');

    // --- Po zamknięciu czatu lista jest przeładowana i pokazuje aktualny status ---
    ctx.window.zamknijCzat();
    await new Promise(resolve => setTimeout(resolve, 10));
    const listaPo = ctx.document.getElementById('wiadomosci-lista-container').innerHTML;
    const grupaPo = kafelek(listaPo, 't-group');
    assert.match(grupaPo, /<span class="czat-uczestnik val-green">✔ Jan<\/span>/,
        'po zamknięciu czatu kafelek grupy pokazuje Jana jako przeczytanego (val-green)');
    assert.ok(!listaPo.includes('badge-danger">1 nowe</span>') || !grupaPo.includes('badge-danger'),
        'po zamknięciu czatu badge nowych na kafelku grupy znika');

    console.log('Testy uczestników wiadomości: PASS (22 asercje)');
})().catch(error => {
    console.error('FAIL', error);
    process.exitCode = 1;
});
