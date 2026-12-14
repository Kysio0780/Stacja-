'use strict';
/**
 * Test runtime (Playwright + Chromium) linijki uczestników na kafelkach wiadomości:
 * 1:1 i grupa z wieloma uczestnikami, status przeczytane/nieznane, zawijanie na
 * mobile (360/390/480 px) bez rozpychania kafelka, wspólny nagłówek czatu oraz
 * aktualny status po otwarciu i zamknięciu czatu.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
let playwright;
try {
    playwright = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
} catch (e) {
    console.error('BRAK playwright - zainstaluj go (np. npm i -D playwright) i pobierz Chromium.');
    process.exit(2);
}

const CSS = ['00-variables-themes.css', '01-base.css', '02-forms-buttons.css', '03-layout-header.css',
    '04-menu-tiles.css', '05-tables.css', '06-grafik.css', '07-components.css',
    '08-modals-zoom-gallery.css', '09-modules-misc.css', '10-responsive.css'];

function buildHarness(dir) {
    fs.mkdirSync(path.join(dir, 'css'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'js', 'modules'), { recursive: true });
    for (const c of CSS) fs.copyFileSync(path.join(ROOT, 'css', c), path.join(dir, 'css', c));
    fs.copyFileSync(path.join(ROOT, 'js', 'modules', 'wiadomosci.js'), path.join(dir, 'js', 'modules', 'wiadomosci.js'));
    const links = CSS.map(c => `<link rel="stylesheet" href="css/${c}">`).join('\n');
    const html = `<!doctype html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Harness uczestnicy wiadomości</title>
${links}
</head>
<body>
<div id="modul-wiadomosci">
  <div id="wiadomosci-lista-container"></div>
</div>
<div id="modal-czat" class="modal-overlay hidden" role="dialog" aria-modal="true">
  <div class="modal-content czat-panel">
    <h4 id="czat-tytul">Czat</h4>
    <div id="czat-wiadomosci" class="czat-wiadomosci"></div>
    <div id="czat-zalacznik-menu" class="hidden"></div>
    <input type="file" id="czat-plik-input" class="hidden">
    <button id="czat-usun" class="hidden">Usuń</button>
    <button id="czat-zamknij">Zamknij</button>
  </div>
</div>
<script>
window.currentUserData = { uid: 'u1', imie: 'Jan', rola: 'employee' };
window.db = {};
window.__dokumenty = [
  {
    id: 'm1', nadawcaId: 'u2', nadawca: 'Anna', odbiorcyIds: ['u1'], odbiorcy: ['Jan'],
    odbiorcyStatus: { u1: { przeczytane: false, dataOdczytu: null } },
    watekId: 't-11', temat: 'Anna', tresc: 'Czy zamówienie jest gotowe?',
    data: '2026-12-01T10:00:00.000Z', timestamp: 10
  },
  {
    id: 'm2', nadawcaId: 'u2', nadawca: 'Bob', watekId: 't-group', temat: 'Grupa zakupowa',
    odbiorcyIds: ['u1', 'u3', 'u4', 'u5', 'u6', 'u7'],
    odbiorcy: ['Jan', 'Celina Kowalska-Wiśniewska', 'Daria', 'Ewa', 'Filip', 'Grażyna'],
    odbiorcyStatus: {
      u1: { przeczytane: false, dataOdczytu: null },
      u4: { przeczytane: false, dataOdczytu: null },
      u5: { przeczytane: true, dataOdczytu: 'x' }
    },
    tresc: 'Raport z dostawy i uwagi do kolejnej zmiany', data: '2026-12-01T11:00:00.000Z', timestamp: 20
  }
];
window.__zapisy = [];
window.collection = (db, n) => ({ n });
window.doc = (db, c, id) => ({ c, id });
window.getDocs = async () => ({
  docs: window.__dokumenty.map(d => ({ id: d.id, data: () => JSON.parse(JSON.stringify(d)) }))
});
window.setDoc = async (ref, dane, opcje) => {
  window.__zapisy.push({ id: ref.id, dane: JSON.parse(JSON.stringify(dane)), opcje });
  const cel = window.__dokumenty.find(d => d.id === ref.id);
  if (cel && opcje && opcje.merge) Object.assign(cel, JSON.parse(JSON.stringify(dane)));
};
window.deleteDoc = async () => {};
window.alert = m => { window.__alert = String(m); };
window.confirm = () => true;
window.szkieletListy = () => '';
window.pustyStan = () => '';
window.formatujDateCzasDoWyswietlenia = iso => iso ? '01.12, 10:00' : '';
window.ucieczkaHtml = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
window.ucieczkaJs = s => String(s == null ? '' : s).replace(/\\\\/g, '\\\\\\\\').replace(/'/g, "\\\\'");
window.bezpiecznyObrazSrc = () => '';
</script>
<script src="js/modules/wiadomosci.js"></script>
</body>
</html>`;
    fs.writeFileSync(path.join(dir, 'harness.html'), html, 'utf8');
    return 'file://' + path.join(dir, 'harness.html').replace(/\\/g, '/');
}

let browser;
(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wiadomosci-uczestnicy-'));
    const url = buildHarness(dir);
    browser = await playwright.chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.zaladujWiadomosci === 'function');
    await page.evaluate(() => window.zaladujWiadomosci());

    let asercje = 0;
    const ok = (warunek, opis) => { assert.ok(warunek, opis); asercje++; console.log('PASS ' + opis); };

    async function pomiar() {
        return await page.evaluate(() => {
            const zmierz = (watek) => {
                const tile = document.querySelector(`.msg-item[data-watek="${watek}"]`);
                if (!tile) return null;
                const linia = tile.querySelector('.msg-uczestnicy');
                const uczestnicy = [...tile.querySelectorAll('.czat-uczestnik')];
                const podglad = tile.querySelector('div[style*="white-space:nowrap"]');
                const tr = tile.getBoundingClientRect();
                const lr = linia ? linia.getBoundingClientRect() : null;
                const stylLinii = linia ? getComputedStyle(linia) : null;
                const stylLabel = tile.querySelector('.czat-uczestnicy-label')
                    ? getComputedStyle(tile.querySelector('.czat-uczestnicy-label')) : null;
                const stylUczestnika = uczestnicy[0] ? getComputedStyle(uczestnicy[0]) : null;
                return {
                    linia: lr ? { x: lr.x, y: lr.y, w: lr.width, h: lr.height, right: lr.right, bottom: lr.bottom } : null,
                    tile: { x: tr.x, y: tr.y, w: tr.width, h: tr.height, right: tr.right, scrollWidth: tile.scrollWidth, clientWidth: tile.clientWidth },
                    tekst: linia ? linia.innerText : '',
                    uczestnicy: uczestnicy.map(el => {
                        const r = el.getBoundingClientRect();
                        const st = getComputedStyle(el);
                        return {
                            tekst: el.textContent.trim(), klasa: el.className, kolor: st.color,
                            x: r.x, right: r.right, y: r.y, bottom: r.bottom,
                            fontSize: st.fontSize, whiteSpace: st.whiteSpace
                        };
                    }),
                    liniaFont: stylLinii ? stylLinii.fontSize : null,
                    labelFont: stylLabel ? stylLabel.fontSize : null,
                    uczestnikFont: stylUczestnika ? stylUczestnika.fontSize : null,
                    overflowWrap: stylLinii ? stylLinii.overflowWrap : null,
                    whiteSpaceLinii: stylLinii ? stylLinii.whiteSpace : null,
                    whiteSpacePodgladu: podglad ? getComputedStyle(podglad).whiteSpace : null,
                    bodyScrollWidth: document.documentElement.scrollWidth,
                    viewportWidth: window.innerWidth
                };
            };
            return { jeden: zmierz('t-11'), grupa: zmierz('t-group') };
        });
    }

    const sharedDir = 'C:/Users/Komputer/OpenBot/Shared/Transfers/3ccdf492-1ae7-4db5-99b9-4b589421800b';
    fs.mkdirSync(sharedDir, { recursive: true });

    for (const szerokosc of [360, 390, 480]) {
        await page.setViewportSize({ width: szerokosc, height: 844 });
        const p = await pomiar();

        // --- Kafelek 1:1 ---
        ok(p.jeden && p.jeden.linia && p.jeden.tekst.includes('Uczestnicy:') &&
            p.jeden.tekst.includes('✔ Anna') && p.jeden.tekst.includes('○ Jan'),
            `${szerokosc}px: kafelek 1:1 ma linijkę Uczestnicy z Anną (autor) i Janem (nieprzeczytane)`);
        ok(p.jeden.linia.right <= p.jeden.tile.right + 1 && p.jeden.tile.scrollWidth <= p.jeden.tile.clientWidth + 1,
            `${szerokosc}px: kafelek 1:1 nie wystaje poza kafelek`);
        ok(p.jeden.uczestnicy[0].klasa.includes('val-green') && p.jeden.uczestnicy[1].klasa.includes('text-muted'),
            `${szerokosc}px: 1:1 status autora zielony, nieprzeczytany odbiorca szary`);

        // --- Grupa z wieloma uczestnikami ---
        ok(p.grupa && p.grupa.uczestnicy.length === 7,
            `${szerokosc}px: kafelek grupy ma 7 uczestników`);
        const jan = p.grupa.uczestnicy.find(u => u.tekst.includes('Jan'));
        const celina = p.grupa.uczestnicy.find(u => u.tekst.includes('Celina'));
        const daria = p.grupa.uczestnicy.find(u => u.tekst.includes('Daria'));
        const ewa = p.grupa.uczestnicy.find(u => u.tekst.includes('Ewa'));
        ok(jan.klasa.includes('text-muted') && !jan.klasa.includes('val-green'),
            `${szerokosc}px: grupa przed otwarciem czatu: Jan nieprzeczytany = szary`);
        ok(celina.klasa.includes('czat-uczestnik-nieznany') &&
            !celina.klasa.includes('text-muted') && !celina.klasa.includes('val-green') &&
            celina.tekst.startsWith('? ') && !celina.tekst.includes('○'),
            `${szerokosc}px: grupa: brak statusu (Celina) = osobny stan nieznany (? + własna klasa), nie szary jak false`);
        ok(daria.klasa.includes('text-muted') && ewa.klasa.includes('val-green'),
            `${szerokosc}px: grupa: Daria false = szara, Ewa true = zielona`);
        ok(celina.klasa !== daria.klasa && celina.kolor !== daria.kolor &&
            celina.kolor !== ewa.kolor && daria.kolor !== ewa.kolor,
            `${szerokosc}px: grupa: nieznany (${celina.kolor}) różni się klasą i kolorem od false (${daria.kolor}) i true (${ewa.kolor})`);
        ok(p.grupa.uczestnicy.every(u => u.x >= p.grupa.tile.x - 1 && u.right <= p.grupa.tile.right + 1),
            `${szerokosc}px: wszyscy uczestnicy mieszczą się w szerokości kafelka`);
        ok(p.grupa.tile.scrollWidth <= p.grupa.tile.clientWidth + 1 && p.grupa.bodyScrollWidth <= p.grupa.viewportWidth + 1,
            `${szerokosc}px: kafelek grupy nie rozpycha listy ani strony`);
        const wysokoscLinii = parseFloat(p.grupa.uczestnikFont) * 1.35;
        ok(p.grupa.linia.h > wysokoscLinii * 1.6,
            `${szerokosc}px: linia grupy zawija się na wiele wierszy (h ${p.grupa.linia.h.toFixed(1)}px)`);
        ok(p.grupa.whiteSpaceLinii !== 'nowrap' && p.grupa.whiteSpacePodgladu === 'nowrap',
            `${szerokosc}px: linia zawija, podgląd wiadomości nadal w jednym wierszu (nowrap)`);
        ok(p.grupa.overflowWrap === 'anywhere' || p.grupa.overflowWrap === 'break-word',
            `${szerokosc}px: overflow-wrap ustawiony (${p.grupa.overflowWrap})`);
        ok(Math.abs(parseFloat(p.grupa.labelFont) / parseFloat(p.grupa.liniaFont) - 0.7) < 0.02 &&
            Math.abs(parseFloat(p.grupa.uczestnikFont) / parseFloat(p.grupa.liniaFont) - 0.75) < 0.02,
            `${szerokosc}px: rozmiary 0.7em (label) i 0.75em (uczestnik) jak w czacie`);

        if (szerokosc === 390) {
            await page.screenshot({ path: path.join(sharedDir, 'wiadomosci-uczestnicy-390.png'), fullPage: true });
            console.log('Screenshot: ' + path.join(sharedDir, 'wiadomosci-uczestnicy-390.png'));
        }
    }

    // --- Otwarcie czatu: wspólna linijka w nagłówku, natychmiastowa aktualizacja kafelka ---
    await page.evaluate(() => window.otworzCzat('t-group', 'Grupa zakupowa'));
    const czat = await page.evaluate(() => {
        const tytul = document.getElementById('czat-tytul');
        const linia = tytul.querySelector('.czat-uczestnicy');
        const tile = document.querySelector('.msg-item[data-watek="t-group"]');
        return {
            tytulHtml: tytul.innerHTML,
            liniaJest: !!linia,
            uczestnicyNaglowka: [...tytul.querySelectorAll('.czat-uczestnik')].map(e => e.textContent.trim()),
            tilePoOtwarciu: tile ? tile.innerText : '',
            modalHidden: document.getElementById('modal-czat').classList.contains('hidden'),
            zapisy: window.__zapisy.length
        };
    });
    ok(!czat.modalHidden && czat.liniaJest && czat.uczestnicyNaglowka.length === 7,
        'czat: nagłówek używa tej samej linii uczestników (7 osób)');
    ok(!czat.tytulHtml.includes('font-size:0.7em') && !czat.tytulHtml.includes('font-size:0.75em'),
        'czat: brak inline stylów font-size w nagłówku');
    ok(czat.zapisy === 1 && czat.tilePoOtwarciu.includes('✔ Jan'),
        'otwarcie czatu oznacza Jana jako przeczytanego i od razu aktualizuje kafelek');

    // --- Zamknięcie czatu: lista przeładowana z aktualnym statusem ---
    await page.evaluate(() => window.zamknijCzat());
    await page.waitForTimeout(80);
    const poZamknieciu = await page.evaluate(() => {
        const tile = document.querySelector('.msg-item[data-watek="t-group"]');
        const jan = [...tile.querySelectorAll('.czat-uczestnik')].find(e => e.textContent.includes('Jan'));
        return {
            janKlasa: jan ? jan.className : '',
            badge: !!tile.querySelector('.badge-danger'),
            modalHidden: document.getElementById('modal-czat').classList.contains('hidden')
        };
    });
    ok(poZamknieciu.modalHidden && poZamknieciu.janKlasa.includes('val-green') && !poZamknieciu.badge,
        'po zamknięciu czatu kafelek pokazuje Jana jako przeczytanego (val-green), bez badge nowych');

    ok(errors.length === 0, 'brak błędów JS na stronie');
    await browser.close();
    console.log('---');
    console.log(`Testy runtime uczestników wiadomości: PASS (${asercje} asercji)`);
})().catch(async error => {
    console.error('FAIL', error);
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
});
