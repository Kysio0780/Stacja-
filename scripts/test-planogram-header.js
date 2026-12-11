'use strict';
/**
 * Guard dla nagłówka modala planogramu.
 * W HEAD nie ma w nim dodatkowego przycisku/inputa aparatu ani innej akcji:
 * tytuł + pasek zwijania + treść to jedyne elementy nad panelem admina.
 * Dodawanie zdjęć zostaje w panelu admina (#admin-planogram-edycja).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const INDEX = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const WWW = fs.readFileSync(path.join(ROOT, 'www/index.html'), 'utf8');

let zaliczone = 0;
function assertIstnieje(warunek, opis) {
    if (!warunek) { console.error('FAIL ' + opis); process.exitCode = 1; throw new Error(opis); }
    console.log('PASS ' + opis);
    zaliczone++;
}

function naglowek(html) {
    const start = html.indexOf('<div id="modal-planogram-szczegoly"');
    const end = html.indexOf('<div id="admin-planogram-edycja"', start);
    assertIstnieje(start !== -1 && end !== -1 && end > start, 'znaleziono nagłówek i panel admina modala planogramu');
    return html.slice(start, end);
}

const naglowekGlowny = naglowek(INDEX);
const naglowekWww = naglowek(WWW);

assertIstnieje(!naglowekGlowny.includes('<button'), 'nagłówek: brak przycisków');
assertIstnieje(!naglowekGlowny.includes('<input'), 'nagłówek: brak pól input');
assertIstnieje(!naglowekGlowny.includes('otworzAparatDlaPlanogramu'), 'nagłówek: brak wywołania aparatu');
assertIstnieje(!naglowekGlowny.includes('capture'), 'nagłówek: brak atrybutu capture');
assertIstnieje(!naglowekGlowny.includes('accept="image'), 'nagłówek: brak inputa pliku obrazu');
assertIstnieje(!naglowekGlowny.includes('background: var(--primary)') && !naglowekGlowny.includes('border-radius: 50%'),
    'nagłówek: brak niebieskiego okręgłego przycisku w markupie');
assertIstnieje(naglowekGlowny.includes('id="modal-planogram-tytul"'), 'nagłówek: tytuł #modal-planogram-tytul jest');
assertIstnieje(naglowekGlowny.includes('planogram-szczegoly-zawartosc'), 'nagłówek: pasek zwijania jest');
assertIstnieje(naglowekWww === naglowekGlowny, 'www/ ma identyczny nagłówek co źródło');

const panelStart = INDEX.indexOf('<div id="admin-planogram-edycja"');
const panelEnd = INDEX.indexOf('Zamknij', panelStart);
const panel = INDEX.slice(panelStart, panelEnd);
assertIstnieje(panel.includes('data-input="admin-planogram-file"'), 'panel admina: selektor zdjęcia jest');
assertIstnieje(panel.includes('id="admin-planogram-file"'), 'panel admina: input file #admin-planogram-file jest');
assertIstnieje(panel.includes('Dodaj wybrane zdjęcia'), 'panel admina: przycisk „Dodaj wybrane zdjęcia” jest');
assertIstnieje(panel.includes('otworzAparatDlaPlanogramu'), 'panel admina: przycisk Aparat jest');
assertIstnieje(panel.includes('wybierzZdjecieZGalerii'), 'panel admina: przycisk Galeria jest');

// X w nagłówku modala nie może wybrać przycisku Aparat tylko dlatego, że jego
// onclick zawiera „zamknij” w nazwie pomocniczej (zamknijWyborZdjecia).
const UI = fs.readFileSync(path.join(ROOT, 'js/core/ui.js'), 'utf8');
assertIstnieje(UI.includes('ZAMYKANIE_OKIEN[overlay.id]'), 'ui.js: X używa mapy modali do zamykania');
assertIstnieje(UI.includes("/WyborZdjecia|otworzAparat/i"), 'ui.js: X nie wybiera przycisku Aparat/zamknijWyborZdjecia');
assertIstnieje(UI.includes("'modal-planogram-szczegoly': 'zamknijModalPlanogramu'"), 'ui.js: planogram ma mapę na zamknijModalPlanogramu');

console.log('Zaliczone: ' + zaliczone);
