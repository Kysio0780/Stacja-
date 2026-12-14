'use strict';
/**
 * Testy statyczne dla zadań zdjęć w wpisach modułu Liczenie.
 * 1) model: pole zdjecia = tablica { url, sciezka }, max 2.
 * 2) zachowanie setDoc przy edycji (zdjecia nie giną) + usunięcie starych plików.
 * 3) walidacja bezpiecznego src.
 * 4) ścieżki Storage (regex) i wywołania delete przy usuwaniu wpisu.
 * 5) UI w modalu liczenia (index.html) i reguły Storage.
 * Bez Firebase, bez sieci — tylko asercje na źródłach.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

let zaliczone = 0;
function assert(warunek, opis) {
    if (!warunek) { console.error('FAIL ' + opis); process.exitCode = 1; throw new Error(opis); }
    console.log('PASS ' + opis);
    zaliczone++;
}

const czyt = (plik) => fs.readFileSync(path.join(ROOT, plik), 'utf8');

const zrodloLiczenie = czyt('js/modules/liczenie.js');
const zindex = czyt('index.html');
const zrules = czyt('storage.rules');
const zcss = czyt('css/09-modules-misc.css');

// 1) model: max 2, struktura { url, sciezka }
assert(zrodloLiczenie.includes('const LICZENIE_MAX_ZDJECIA = 2;'), 'liczenie.js: LICZENIE_MAX_ZDJECIA = 2');
assert(zrodloLiczenie.includes('.slice(0, LICZENIE_MAX_ZDJECIA)'), 'liczenie.js: normalizujZdjecia ogranicza do max 2');
assert(zrodloLiczenie.includes("z && typeof z.url === 'string' && typeof z.sciezka === 'string'"),
    'liczenie.js: normalizujZdjecia wymaga { url, sciezka }');
assert(zrodloLiczenie.includes('zdjecia: normalizujZdjecia(d.data().zdjecia)'),
    'liczenie.js: przy ładowaniu rekordów pole zdjecia jest normalizowane');

// 2) zachowanie setDoc przy edycji (zdjecia nie giną) + usunięcie starych plików
assert(zrodloLiczenie.includes('await setDoc(docRef, dane);'),
    'liczenie.js: finalny zapis bez merge z pełnymi danymi');
assert(zrodloLiczenie.includes('const dane = { ...daneBezZdjec, zdjecia };'),
    'liczenie.js: dane zapisu zawierają pole zdjecia');
assert(zrodloLiczenie.includes('const isNowy = !id;'),
    'liczenie.js: rozróżnienie nowego wpisu dla dokumentu-probe');
assert(zrodloLiczenie.includes('if (isNowy) await setDoc(docRef, daneBezZdjec);'),
    'liczenie.js: dokument-probe bez zdjęć powstaje przed uploadem');
assert(zrodloLiczenie.includes('try { await deleteDoc(docRef); }'),
    'liczenie.js: dokument-probe usuwany w catch przy błędzie');
assert(!zrodloLiczenie.includes("addDoc(collection(db, 'liczenie')"),
    'liczenie.js: brak addDoc przy nowym wpisie');
assert(zrodloLiczenie.includes('const wgraneSciezki = [];'),
    'liczenie.js: lista plików do sprzątania przy błędzie zapisu');
const probeIndex = zrodloLiczenie.indexOf('if (isNowy) await setDoc(docRef, daneBezZdjec);');
const uploadIndex = zrodloLiczenie.indexOf('wgrajZdjecieLiczenia(docId,');
assert(probeIndex !== -1 && uploadIndex !== -1 && probeIndex < uploadIndex,
    'liczenie.js: dokument-probe powstaje przed pierwszym uploadem');
assert(zrodloLiczenie.includes('const stareSciezki = istniese.map(z => z.sciezka).filter(sc => sc && !zdjecia.some(z => z.sciezka === sc));'),
    'liczenie.js: starych plików naliczanych do usunięcia');
assert(zrodloLiczenie.includes('await usunPlikZdjeciaLiczenia(id, sc);'),
    'liczenie.js: usunięcie starych plików po zapisie edycji');
assert(zrodloLiczenie.includes('div.dataset.slot = String(indeks)'),
    'liczenie.js: slot ma stabilny indeks w liczenieZdjecieSlota');
assert(zrodloLiczenie.includes('window.usunZdjecieLiczeniaSlot(indeks)'),
    'liczenie.js: przycisk używa indeksu oryginalnego slotu');
assert(!zrodloLiczenie.includes('liczenieZdjecieAktualne'),
    'liczenie.js: brak nieistniejącej liczenieZdjecieAktualne');
assert(zrodloLiczenie.includes('if (aktualneZdjecia().length + liczenieZdjecieNowe.length'),
    'liczenie.js: limit liczy aktualne sloty + nowe zdjęcia');

// 3) walidacja bezpiecznego src
assert(zrodloLiczenie.includes('function bezpiecznyZdjecieLicencji(wartosc)') || zrodloLiczenie.includes('function bezpiecznyZdjecieLiczenia(wartosc)'),
    'liczenie.js: bezpiecznyZdjecieLiczenia');
assert(zrodloLiczenie.includes('bezpiecznyObrazSrc(wartosc)'), 'liczenie.js: bezpiecznyZdjecieLiczenia używa bezpiecznyObrazSrc');
assert(zrodloLiczenie.includes('firebasestorage\\.googleapis\\.com'), 'liczenie.js: dopuszczany URL firebasestorage');
assert(zrodloLiczenie.includes('storage\\.googleapis\\.com'), 'liczenie.js: dopuszczany URL storage');

// 4) ścieżki Storage (regex) i wywołania delete przy usuwaniu wpisu
assert(zrodloLiczenie.includes('async function wgrajZdjecieLiczenia(wpisId, dataUrl, pozycja)'),
    'liczenie.js: wgrajZdjecieLiczenia');
assert(zrodloLiczenie.includes('`liczenie/${wpisId}/zdjecie_${pozycja}_${Date.now()}.jpg`'),
    'liczenie.js: scieżka Storage liczenie/{wpisId}/zdjecie_{pozycja}_{Date.now()}.jpg');
assert(zrodloLiczenie.includes('async function usunPlikZdjeciaLiczenia(wpisId, sciezka)'),
    'liczenie.js: usunPlikZdjeciaLiczenia');
assert(zrodloLiczenie.includes('`^liczenie/'), 'liczenie.js: regex walidacji ścieżki');
assert(zrodloLiczenie.includes('if (z && z.sciezka) await usunPlikZdjeciaLiczenia(id, z.sciezka);'),
    'liczenie.js: usunięcie plików przy usuwaniu wpisu');

// 5) UI w modalu liczenia (index.html)
assert(zindex.includes('<div id="liczenie-zdjecie-section">'), 'index.html: sekcja Zdjęcia w modalu liczenia');
assert(zindex.includes('id="liczenie-zdjecie-input"'), 'index.html: input file dla zdjęć');
assert(zindex.includes('onchange="window.obsluzZdjecieLiczenie(event)">'), 'index.html: handler obsluzZdjecieLiczenie');
assert(zindex.includes('id="liczenie-zdjecie-istniejace"'), 'index.html: kontener podglądu zdjęć');
assert(zindex.includes('window.otworzAparatDlaLiczenie()'), 'index.html: Aparat dla liczenia');
assert(zindex.includes('data-input="liczenie-zdjecie-input"'), 'index.html: kontener .zdjecie-dodawanie z data-input');
assert(zindex.includes('css/09-modules-misc.css?v=20261214b'), 'index.html: cache-bust CSS z układem zdjęć liczenia');
assert(zindex.includes('js/modules/liczenie.js?v=20261214a'), 'index.html: cache-bust liczenie.js po zmianie układu');

// 5b) Układ zdjęć w liczeniu: wspólna siatka istniejące + nowe, bez duplikatu.
assert(zrodloLiczenie.includes('function aktualizujDodawanieZdjeciaLiczenia()'),
    'liczenie.js: wspólna funkcja widoczności sekcji dodawania');
assert(zrodloLiczenie.includes("kontenerDodawania.classList.toggle('hidden', !moznaEdytowacLiczenia || suma >= LICZENIE_MAX_ZDJECIA);"),
    'liczenie.js: sekcja dodawania ukryta przy 2 zdjęciach łącznie');
assert(zrodloLiczenie.includes('liczenieZdjecieNowe.forEach((dataUrl, indeks) => {'),
    'liczenie.js: nowe zdjęcia renderowane w tej samej siatce co istniejące');
assert(zrodloLiczenie.includes("if (czyNowe) div.dataset.nowe = String(indeks);"),
    'liczenie.js: nowe zdjęcie ma osobny indeks, istniejące zachowuje dataset.slot');
assert(zrodloLiczenie.includes('window.usunNoweZdjecieLiczeniaSlot = function(index)'),
    'liczenie.js: usuwanie nowego zdjęcia przed zapisem');
assert(zrodloLiczenie.includes("if (pole) pole.value = '';"),
    'liczenie.js: input czyszczony po przejęciu pliku (brak podglądu wybrano 1)');
assert(!zrodloLiczenie.includes("img.style.height = '64px'"),
    'liczenie.js: brak inline 64px na miniaturce');
assert(zcss.includes('#liczenie-zdjecie-istniejace {') && zcss.includes('display: flex;') && zcss.includes('flex-wrap: wrap;'),
    'CSS: kontener zdjęć liczenia to pozioma siatka flex wrap');
assert(zcss.includes('.liczenie-zdjecie-slot {') && zcss.includes('flex-direction: column;') && zcss.includes('gap: 4px;'),
    'CSS: slot to kolumna (zdjęcie, przycisk pod spodem)');
assert(zcss.includes('aspect-ratio: 1 / 1;') && zcss.includes('height: 32px;'),
    'CSS: kwadratowa miniaturka i przycisk wys. 32px');
assert(zcss.includes('@media (max-width: 390px)') && zcss.includes("content: 'Usuń';"),
    'CSS: na wąskim ekranie etykieta przycisku skrócona do Usuń');

// 6) reguły Storage
assert(zrules.includes('match /liczenie/{wpisId}/{plik}'), 'storage.rules: match /liczenie/{wpisId}/{plik}');
assert(zrules.includes('request.resource.size <= 2 * 1024 * 1024'), 'storage.rules: limit 2 MB');
assert(zrules.includes("request.resource.contentType.matches('image/(jpeg|png|webp)')"), 'storage.rules: contentType image/(jpeg|png|webp)');
assert(zrules.includes('allow delete: if jestAdminem();'), 'storage.rules: delete tylko admin');

console.log('---');
console.log('Zaliczone: ' + zaliczone + ' (bledne: 0)');
