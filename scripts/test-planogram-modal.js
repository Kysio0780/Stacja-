'use strict';
/**
 * Testy statyczne dla zmian:
 * 1) badge „zmieniono dzisiaj” dla konkretnej półki (półka) w wierszach listy (js/modules/planogramy.js).
 * 2) pasek zwijania na górze modala planogramu (index.html).
 * 3) temat wiadomości opcjonalny w nowej wiadomości (js/modules/wiadomosci.js, index.html).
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

const zrodloPlanogramy = fs.readFileSync(path.join(ROOT, 'js/modules/planogramy.js'), 'utf8');
const zrodloIndex = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const zrodloWiadomosci = fs.readFileSync(path.join(ROOT, 'js/modules/wiadomosci.js'), 'utf8');

// Zadanie 1: badge dla konkretnej półki w wierszach listy
assert(zrodloPlanogramy.includes('const badgeTylkoDzisiaj = pData && planogramZmienionyDzis(pData)'),
    'planogramy.js: badgeTylkoDzisiaj bazowany na planogramZmienionyDzis (tylko dzisiaj)');
assert(zrodloPlanogramy.includes('${badgeTylkoDzisiaj}</td>'),
    'planogramy.js: badge wstawiony w pierwszej komórce wiersza');
assert(zrodloPlanogramy.includes('class="notification-badge warning"'),
    'planogramy.js: badge używa klasy notification-badge warning');
assert(zrodloIndex.includes('id="planogramy-badge"'),
    'planogramy.js: istniejący globalny badge (#planogramy-badge) zachowany');
assert(zrodloPlanogramy.includes('title="Dziś opublikowano lub zmieniono planogram dla tej półki"'),
    'planogramy.js: title badge dla półki');

// Zadanie 2: pasek zwijania na górze modala planogramu
assert(zrodloIndex.includes("window.toggleCollapsible('planogram-szczegoly-zawartosc', 'planogram-szczegoly-zawartosc-arrow')"),
    'index.html: pasek zwijania w modale planogramu (toggleCollapsible)');
assert(zrodloIndex.includes('<span id="planogram-szczegoly-zawartosc-arrow">'),
    'index.html: strzałka zwijania (planogram-szczegoly-zawartosc-arrow)');
assert(zrodloIndex.includes('<div id="planogram-szczegoly-zawartosc" class="collapsible-content open">'),
    'index.html: wrapper z zawartością (collapsible-content open)');
assert(zrodloIndex.includes('<div id="modal-planogram-tresc">'),
    'index.html: tresć modala w wrapperze zwijanym');
assert(zrodloIndex.includes('<div id="admin-planogram-edycja"'),
    'index.html: panel admina (zdjęcia) w wrapperze zwijanym');

// Zadanie 3: temat wiadomości opcjonalny
assert(!zrodloWiadomosci.includes('if (!temat) return alert("Wpisz temat wiadomości!")'),
    'wiadomosci.js: wymóg tematu usunięty');
assert(zrodloWiadomosci.includes('if (temat.length > 150)'),
    'wiadomosci.js: limit tematu (150 znaków) nadal obowiązuje');
assert(zrodloIndex.includes('<label for="msg-temat-input">Temat wiadomości (opcjonalnie):</label>'),
    'index.html: etykieta tematu oznaczona jako opcjonalna');

console.log('Zaliczone: ' + zaliczone);
