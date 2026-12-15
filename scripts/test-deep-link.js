'use strict';
/**
 * Testy statyczne dla zlecenia „klik w powiadomienie otwiera miejsce, którego dotyczy”.
 * Bez Firebase, bez sieci, bez urządzenia — tylko asercje na źródłach + test parsowania
 * `window.parsujCel` z deep-link.js w hoście Node VM.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

let zaliczone = 0;
const bledne = [];

function assert(warunek, opis) {
    if (warunek) {
        zaliczone++;
        console.log('PASS ' + opis);
    } else {
        bledne.push(opis);
        console.log('FAIL ' + opis);
    }
}

function czyt(aplikacja) {
    return fs.readFileSync(path.join(ROOT, aplikacja), 'utf8');
}

// ==================== parsujCel z js/core/deep-link.js (VM) ====================

function utworzSrodowiskoDeepLink() {
    const sandbox = {
        console,
        navigator: {},
        sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        currentUserData: null,
        location: { hash: '' },
        addEventListener: () => {}
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    const ctx = vm.createContext(sandbox);
    const src = czyt('js/core/deep-link.js');
    vm.runInContext(src, ctx, { filename: 'js/core/deep-link.js' });
    return sandbox;
}

const srodowisko = utworzSrodowiskoDeepLink();

function sprawdzenieParsujCel(target, oczekiwany) {
    const wynik = srodowisko.parsujCel(target);
    if (oczekiwany === null) {
        assert(wynik === null, `parsujCel('${target}') -> null`);
    } else {
        assert(wynik && wynik.modul === oczekiwany.modul
            && wynik.typ === oczekiwany.typ
            && wynik.klucz === oczekiwany.klucz,
            `parsujCel('${target}') -> { modul: '${oczekiwany.modul}', typ: ${oczekiwany.typ ? `'${oczekiwany.typ}'` : 'null'}, klucz: ${oczekiwany.klucz ? `'${oczekiwany.klucz}'` : 'null'} }`);
    }
}

// '#modul'
sprawdzenieParsujCel('#wiadomosci', { modul: 'wiadomosci', typ: null, klucz: null });
sprawdzenieParsujCel('#notatki', { modul: 'notatki', typ: null, klucz: null });
// '#modul/typ/klucz'
sprawdzenieParsujCel('#wiadomosci/w/watek-1', { modul: 'wiadomosci', typ: 'w', klucz: 'watek-1' });
sprawdzenieParsujCel('#notatki/n/notka-1', { modul: 'notatki', typ: 'n', klucz: 'notka-1' });
// klucz z polskimi znakami, kodowany
const nazwaPolki = 'Półka z polskimi znakami';
const targetPolki = '#planogram/p/' + encodeURIComponent(nazwaPolki);
sprawdzenieParsujCel(targetPolki, { modul: 'planogram', typ: 'p', klucz: nazwaPolki });
// puste / nieznane / zła struktura
sprawdzenieParsujCel('', null);
sprawdzenieParsujCel('cos', null);
sprawdzenieParsujCel('#', null);
sprawdzenieParsujCel('#wiadomosci/w', null);
sprawdzenieParsujCel('#wiadomosci/w/a/b', null);


// IIFE startowy: odczyt zapisanego celu (cold start, bez hasha)
function utworzSrodowiskoDeepLinkColdStart(targetZapisany, hashStart) {
    const stan = { cel: targetZapisany || null, otworzCzat: null };
    const storage = {
        getItem: (k) => (k === 'spapp_cel_powiadomienia' ? (stan.cel || null) : null),
        setItem: (k, v) => { stan.cel = v; },
        removeItem: (k) => { stan.cel = null; }
    };
    const sandbox = {
        console,
        navigator: {},
        sessionStorage: storage,
        localStorage: storage,
        currentUserData: { rola: null },
        location: { hash: hashStart || '' },
        addEventListener: () => {},
        otworzCzat: function (klucz) { stan.otworzCzat = klucz; }
    };
    sandbox.window = sandbox;
    sandbox.self = sandbox;
    return { sandbox: sandbox, stan: stan };
}

const celColdStart = '#wiadomosci/w/watek-1';

// Scenariusz A: zimny start, bez hasha, cel zapisany w sesji
const srodColdStart = utworzSrodowiskoDeepLinkColdStart(celColdStart, '');
const ctxColdStart = vm.createContext(srodColdStart.sandbox);
vm.runInContext(czyt('js/core/deep-link.js'), ctxColdStart, { filename: 'js/core/deep-link.js' });
assert(srodColdStart.stan.otworzCzat === 'watek-1', 'deep-link.js: IIFE odczytuje zapisany cel z sesji i otwiera chat (otworzCzat)');
assert(srodColdStart.sandbox.location.hash === celColdStart, 'deep-link.js: IIFE ustawia hash celu');
assert(srodColdStart.stan.cel === null, 'deep-link.js: IIFE czyści zapisany cel po otwarciu');

// Scenariusz B: start z hashem zawierającym typ, puste zapisywanie
const srodHashStart = utworzSrodowiskoDeepLinkColdStart(null, celColdStart);
const ctxHashStart = vm.createContext(srodHashStart.sandbox);
vm.runInContext(czyt('js/core/deep-link.js'), ctxHashStart, { filename: 'js/core/deep-link.js' });
assert(srodHashStart.stan.otworzCzat === 'watek-1', 'deep-link.js: IIFE otwiera cel z hasha (otworzCzat)');
assert(srodHashStart.sandbox.location.hash === celColdStart, 'deep-link.js: IIFE z hasha ustawia hash celu');
assert(srodHashStart.stan.cel === null, 'deep-link.js: IIFE z hasha nie zapisuje celu');

// ==================== asercje na źródła ====================

const zdeep = czyt('js/core/deep-link.js');
const zindex = czyt('index.html');
const zrouter = czyt('js/core/router.js');
const zsendpush = czyt('scripts/send-push.js');
const zsw = czyt('sw.js');
const znative = czyt('js/native-entry.js');
const zwiad = czyt('js/modules/wiadomosci.js');
const znotatki = czyt('js/modules/notatki.js');

// deep-link.js: API
assert(zdeep.includes('window.parsujCel = function'), 'deep-link.js: window.parsujCel');
assert(zdeep.includes('window.otworzZPowiadomienia = function'), 'deep-link.js: window.otworzZPowiadomienia');
assert(zdeep.includes('window.zapamietajCelPowiadomienia = function'), 'deep-link.js: window.zapamietajCelPowiadomienia');
assert(zdeep.includes('const CELE_POWIADOMIEN = ['), 'deep-link.js: rejestr CELE_POWIADOMIEN');
assert(zdeep.includes("wzorzec: '#wiadomosci/w/'"), 'deep-link.js: rejestr cel wątku wiadomości');
assert(zdeep.includes("wzorzec: '#notatki/n/'"), 'deep-link.js: rejestr cel notatki');
assert(zdeep.includes("wzorzec: '#planogram/p/'"), 'deep-link.js: rejestr cel planogramu');
assert(zdeep.includes("wzorzec: '#tpsy/t/'"), 'deep-link.js: rejestr cel TPS');
assert(zdeep.includes("wzorzec: '#marketing/m/'"), 'deep-link.js: rejestr cel marketingu');
assert(zdeep.includes("wzorzec: '#raporty/r/'"), 'deep-link.js: rejestr cel raportu');
assert(zdeep.includes("wzorzec: '#sprzedaz/d/'"), 'deep-link.js: rejestr cel sprzedaży');
assert(zdeep.includes("wzorzec: '#liczenie/l/'"), 'deep-link.js: rejestr cel liczenia');
assert(zdeep.includes("wzorzec: '#premia/w/'"), 'deep-link.js: rejestr cel premii');
assert(zdeep.includes("modul: 'statystyki', wzorzec: null, otworzElement: null, rola: null"), 'deep-link.js: moduł bez elementu (statystyki)');
assert(zdeep.includes("modul: 'dane', wzorzec: null, otworzElement: null, rola: null"), 'deep-link.js: moduł bez elementu (dane)');
// dedupe targetu
assert(zdeep.includes('OPCJA_MAX_POWTORKOW'), 'deep-link.js: dedupe (OPCJA_MAX_POWTORKOW)');


// IIFE startowy: odczyt zapisanego celu (cold start)
const startIdx = zdeep.indexOf('// ---- Po starcie');
const iifeStart = zdeep.indexOf('(function () {', startIdx);
const iifeEnd = zdeep.indexOf('})();', iifeStart) + '})();'.length;
const iifeBlock = zdeep.slice(iifeStart, iifeEnd);
assert(iifeBlock.includes('const zap = czytajZapisanyCel();'), 'deep-link.js: IIFE odczytuje zapisany cel');
assert(iifeBlock.includes('otworzZPowiadomienia(zap)'), 'deep-link.js: IIFE przekazuje odczytany cel');
assert(!zdeep.includes('otwarzZPowiadomienia('), 'deep-link.js: brak literówki otwarzZPowiadomienia');
assert(!zdeep.includes('otwarzElement'), 'deep-link.js: brak literówki otwarzElement');
assert(zdeep.includes('otworzElement:'), 'deep-link.js: pole otwarzElement poprawne');

// index.html: deep-link.js przed push.js, router.js z nową wersją
assert(zindex.includes('js/core/deep-link.js?v='), 'index.html: deep-link.js z ?v=');
assert(zindex.includes('js/core/deep-link.js?v=20261210d'), 'index.html: deep-link.js wersja podbiona (20261210d)');
assert(zindex.indexOf('js/core/deep-link.js?v=') < zindex.indexOf('js/modules/push.js?v='), 'index.html: deep-link.js przed push.js');
assert(zindex.includes('js/core/router.js?v=20261210a'), 'index.html: router.js wersja podbiona');
assert(zindex.includes('js/modules/wiadomosci.js?v=20261214a'), 'index.html: wiadomosci.js wersja podbiona');
assert(zindex.includes('js/modules/notatki.js?v=20261210d'), 'index.html: notatki.js wersja podbiona');

// router.js: baza hasha
assert(zrouter.includes('const baza = slashIdx === -1 ? hash : hash.substring(0, slashIdx);'), 'router.js: baza z hasha');
assert(zrouter.includes('baza === "#wiadomosci"'), 'router.js: porównanie bazy (#wiadomosci)');
assert(zrouter.includes('baza === ""'), 'router.js: pusty hash przez bazę');

// send-push.js: target w ladunku i w data
assert(zsendpush.includes('target: w.'), 'send-push.js: target w ladunku');
assert(zsendpush.includes('encodeURIComponent(w.'), 'send-push.js: target w ladunku (encodeURIComponent)');
assert(zsendpush.includes('target: String(ladunek.target || \'\')'), 'send-push.js: target w data');

// sw.js: push, notificationclick, CACHE numerowana
assert(/const CACHE = 'spapp-shell-v3\d+';/.test(zsw), 'sw.js: CACHE numerowana');
assert(zsw.includes("self.addEventListener('push'"), 'sw.js: handler push');
assert(zsw.includes("self.addEventListener('notificationclick'"), 'sw.js: handler notificationclick');
assert(zsw.includes("typ: 'spapp-nawigacja'"), 'sw.js: postMessage { typ: \'spapp-nawigacja\', target }');
// native-entry.js: oba listenery
assert(znative.includes("addListener('pushNotificationReceived'"), 'native-entry.js: listener pushNotificationReceived');
assert(znative.includes("addListener('pushNotificationActionPerformed'"), 'native-entry.js: listener pushNotificationActionPerformed');
// pushNotificationReceived NIE zapisuje celu (tylko placeholder)
assert(!znative.includes("pushNotificationReceived', (notif) => {\n        const target = notif && notif.data && notif.data.target;\n        if (target) zapiszCelZPowiadomienia(target);"), 'native-entry.js: pushNotificationReceived nie zapisuje celu');
// powiadomienia lokalne: data.target
assert(zwiad.includes('if (target) opcje.data = { target: target };'), 'wiadomosci.js: opcje.data z targetem');
assert(znotatki.includes("data: { target: '#notatki/n/' + notatka.id }"), 'notatki.js: data.target dla notatki');

// deep-link.js: czyści zapisany cel po udanym otwarciu
assert(zdeep.includes('czytajZapisanyCel()'), 'deep-link.js: czyści zapisany cel po otwarciu');

// notatki.js: otworzModalNotatki czeka na notatkiCacheGotowy
assert(znotatki.includes('notatkiCacheGotowy'), 'notatki.js: otworzModalNotatki sprawdza notatkiCacheGotowy');
assert(znotatki.includes('await new Promise'), 'notatki.js: otworzModalNotatki czeka na cache (async)');

// podsumowanie
console.log('---');
console.log('Zaliczone: ' + zaliczone + ' (bledne: ' + bledne.length + ')');
if (bledne.length) {
    console.log('FAIL: ' + bledne.length);
    process.exitCode = 1;
}
