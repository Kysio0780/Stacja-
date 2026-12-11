'use strict';
/**
 * Test runtime: kliknięcie w prawy górny róg modala Planogramu nie może otwierać
 * aparatu ani selektora plików, a X musi zamknąć modal. Test używa prawdziwego
 * DOM/CSS/JS modala (nie tylko asercji na tekst źródłowy) i Playwright + Chromium.
 *
 * Wymagania: `npm i -D playwright` oraz `npx playwright install chromium`.
 * Projekt SPapp nie ma Playwrigha w zależnościach, więc test jest opcjonalny:
 *   NODE_PATH=/sciezka/do/node_modules node scripts/test-planogram-runtime.js
 *
 * Na starym js/core/ui.js (X wybiera pierwszy przycisk z "zamknij" w onclick,
 * czyli Aparat → zamknijWyborZdjecia) test kończy się błędem 5/17 asercji:
 * klik w X nie zamyka modala i otwiera aparat.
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
    console.error('BRAK playwright — zainstaluj go (np. npm i -D playwright) i pobierz Chromium:');
    console.error('  npx playwright install chromium');
    process.exit(2);
}

const results = [];
let failures = 0;
function ok(name, cond, extra) {
    results.push({ name, pass: !!cond });
    if (!cond) failures++;
    console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

function buildHarness(dir) {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const start = html.indexOf('<!-- MODAL PLANOGRAMU -->');
    const end = html.indexOf('<!-- MODAL APARATU');
    if (start < 0 || end < 0) throw new Error('nie znaleziono modala planogramu w index.html');
    const block = html.slice(start, end);

    const css = ['00-variables-themes.css','01-base.css','02-forms-buttons.css','03-layout-header.css','04-menu-tiles.css','05-tables.css','06-grafik.css','07-components.css','08-modals-zoom-gallery.css','09-modules-misc.css','10-responsive.css'];
    fs.mkdirSync(path.join(dir, 'css'), { recursive: true });
    for (const c of css) fs.copyFileSync(path.join(ROOT, 'css', c), path.join(dir, 'css', c));
    for (const f of ['js/core/ui.js', 'js/core/utils.js', 'js/modules/planogramy.js']) {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
    }

    const stubs = `window.__flags = {camera:0, gallery:0, plus:0, save:0, zoom:0, fileInputClick:0};
window.currentUserData = null;
window.ucieczkaHtml = function(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); };
window.formatujDateCzasDoWyswietlenia = function(){ return ''; };
window.formatujDateLokalna = function(){ return ''; };
window.pobierzDzisiejszaDateStr = function(){ return ''; };
window.DOMYSLNE_POLKI = [];
window.db = {};
window.doc = function(){ return {__ref:true}; };
window.getDoc = async function(){ return { exists: () => false, data: () => ({}) }; };
window.setDoc = async function(){};
window.getDocs = async function(){ return { forEach: function(){} }; };
window.collection = function(){ return {}; };
window.runTransaction = async function(){};
window.alert = function(m){ window.__flags.lastAlert = String(m); };
window.confirm = function(){ return true; };
window.otworzAparatDlaPlanogramu = function(){ window.__flags.camera++; };
window.otworzAparat = function(){ window.__flags.camera++; };
window.dodajZdjeciaDoPlanogramu = function(){ window.__flags.save++; };
window.przelaczWyborZdjecia = function(){ window.__flags.plus++; };
window.wybierzZdjecieZGalerii = function(){ window.__flags.gallery++; };
window.zamknijWyborZdjecia = function(){};
window.otworzZoomZdjecia = function(){ window.__flags.zoom++; };
window.addEventListener('DOMContentLoaded', function(){
    const inp = document.getElementById('admin-planogram-file');
    if (inp) inp.addEventListener('click', function(){ window.__flags.fileInputClick++; });
});`;

    const links = css.map(c => `<link rel="stylesheet" href="css/${c}">`).join('\n');
    const harness = `<!doctype html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>Harness planogram</title>
${links}
</head>
<body>
${block}
<script src="js/core/ui.js"></script>
<script src="js/core/utils.js"></script>
<script>${stubs}</script>
<script src="js/modules/planogramy.js"></script>
</body>
</html>`;
    fs.writeFileSync(path.join(dir, 'harness.html'), harness, 'utf8');
    return 'file://' + path.join(dir, 'harness.html').replace(/\\/g, '/');
}

(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planogram-runtime-'));
    const url = buildHarness(dir);
    const browser = await playwright.chromium.launch({ headless: true });
    const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true
    });
    const page = await context.newPage();
    page.on('pageerror', e => console.log('PAGEERROR', e.message));
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof window.otworzModalPlanogramu === 'function');

    async function open() {
        await page.evaluate(async () => { await window.otworzModalPlanogramu('Kawa i Sosy'); });
        await sleep(250);
    }
    async function state() {
        return await page.evaluate(() => {
            const overlay = document.getElementById('modal-planogram-szczegoly');
            const content = overlay.querySelector('.modal-content');
            const cr = content.getBoundingClientRect();
            const x = content.querySelector('.modal-close');
            const xr = x ? x.getBoundingClientRect() : null;
            const desc = e => e ? ({
                tag: e.tagName, id: e.id,
                cls: (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || ''
            }) : null;
            return {
                hidden: overlay.classList.contains('hidden'),
                content: { x: cr.x, y: cr.y, w: cr.width, h: cr.height, right: cr.right, bottom: cr.bottom },
                close: xr ? { x: xr.x, y: xr.y, w: xr.width, h: xr.height, right: xr.right, bottom: xr.bottom } : null,
                flags: window.__flags,
                adminVisible: !document.getElementById('admin-planogram-edycja').classList.contains('hidden'),
                atCorner: desc(document.elementFromPoint(cr.right - 2, cr.top + 2)),
                stackAtX: xr ? document.elementsFromPoint(xr.x + xr.width / 2, xr.y + xr.height / 2).slice(0, 6).map(e => ({
                    tag: e.tagName, id: e.id,
                    cls: (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) || ''
                })) : []
            };
        });
    }

    await open();
    let s = await state();
    ok('modal open', !s.hidden);
    ok('close button present', !!s.close);
    ok('close button in top-right 80px box', !!s.close && (s.content.right - s.close.right <= 80) && (s.close.y - s.content.y <= 80), JSON.stringify(s.close));
    ok('literal top-right corner has no camera/file trigger', !(s.atCorner && (s.atCorner.tag === 'INPUT' || (s.atCorner.cls && s.atCorner.cls.includes('otworzAparatDlaPlanogramu')))), JSON.stringify(s.atCorner));
    ok('stack at X has modal-close', s.stackAtX.some(e => e.cls && e.cls.includes('modal-close')), JSON.stringify(s.stackAtX.slice(0, 4)));
    ok('no file input in top stack', !s.stackAtX.some(e => e.tag === 'INPUT' && e.cls && e.cls.includes('hidden')), JSON.stringify(s.stackAtX));

    // Real click on the X (top-right corner)
    await page.mouse.click(s.close.x + s.close.w / 2, s.close.y + s.close.h / 2);
    await sleep(200);
    s = await state();
    ok('click top-right closes modal', s.hidden);
    ok('click top-right does not open camera', s.flags.camera === 0, JSON.stringify(s.flags));
    ok('click top-right does not open gallery/plus/save', s.flags.gallery === 0 && s.flags.plus === 0 && s.flags.save === 0, JSON.stringify(s.flags));
    ok('click top-right does not click file input', s.flags.fileInputClick === 0, 'fileInputClick=' + s.flags.fileInputClick);

    // Grid over the top-right header: report every distinct top element and any camera trigger
    await open();
    const grid = await page.evaluate(() => {
        const content = document.querySelector('#modal-planogram-szczegoly .modal-content');
        const cr = content.getBoundingClientRect();
        const out = [];
        for (let dy = 0; dy < 160; dy += 10) {
            for (let dx = 0; dx < 160; dx += 10) {
                const el = document.elementFromPoint(cr.right - 10 - dx, cr.top + 10 + dy);
                if (!el) continue;
                const cls = (el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || '';
                out.push({ dx, dy, tag: el.tagName, id: el.id, cls: String(cls).slice(0, 80) });
            }
        }
        return out;
    });
    const risky = grid.filter(p => (p.tag === 'INPUT' && p.cls.includes('hidden')) || p.cls.includes('otworzAparatDlaPlanogramu'));
    ok('no camera/file input element in top-right grid', risky.length === 0, JSON.stringify(risky.slice(0, 5)));

    // Literal corner (not the X): must not open camera or file picker either.
    await open();
    const cornerPoint = await page.evaluate(() => {
        const c = document.querySelector('#modal-planogram-szczegoly .modal-content').getBoundingClientRect();
        return { x: c.right - 2, y: c.top + 2 };
    });
    await page.mouse.click(cornerPoint.x, cornerPoint.y);
    await sleep(150);
    const cornerState = await state();
    ok('literal corner click does not open camera/file', cornerState.flags.camera === 0 && cornerState.flags.gallery === 0 && cornerState.flags.plus === 0 && cornerState.flags.save === 0 && cornerState.flags.fileInputClick === 0, JSON.stringify(cornerState.flags));

    // Admin mode: panel visible, X still closes; legitimate Aparat button still works.
    await page.evaluate(() => { window.currentUserData = { rola: 'admin', imie: 'Test' }; });
    await open();
    s = await state();
    ok('admin panel visible', s.adminVisible);
    ok('admin close button in top-right 80px box', !!s.close && (s.content.right - s.close.right <= 80) && (s.close.y - s.content.y <= 80), JSON.stringify(s.close));
    await page.mouse.click(s.close.x + s.close.w / 2, s.close.y + s.close.h / 2);
    await sleep(150);
    ok('admin close works', (await state()).hidden);

    await open();
    const legit = await page.evaluate(() => {
        const plus = document.querySelector('#admin-planogram-edycja .zdjecie-plus');
        if (!plus) return { ok: false, why: 'no plus' };
        plus.click();
        const aparat = document.querySelector('#admin-planogram-edycja .zdjecie-zrodla button[onclick*="otworzAparatDlaPlanogramu"]');
        if (!aparat) return { ok: false, why: 'no aparat button' };
        aparat.click();
        return { ok: true };
    });
    await sleep(150);
    ok('legit admin Aparat still opens camera', legit.ok && (await page.evaluate(() => window.__flags.camera)) === 1, JSON.stringify(legit));

    // Sabotage: a camera-triggering element exactly in the top-right corner must be caught.
    await page.evaluate(() => {
        const old = document.getElementById('sab-bottom');
        if (old) old.remove();
        const b = document.createElement('button');
        b.id = 'sab-bottom';
        b.textContent = 'SAB';
        b.style.cssText = 'position:fixed;top:8px;right:8px;width:80px;height:110px;z-index:99999;background:rgba(255,0,0,.35);border:0';
        b.setAttribute('onclick', 'window.otworzAparatDlaPlanogramu()');
        document.body.appendChild(b);
    });
    await open();
    const sabBox = await page.evaluate(() => {
        const b = document.getElementById('sab-bottom').getBoundingClientRect();
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
    await page.mouse.click(sabBox.x, sabBox.y);
    await sleep(150);
    const camAfterSab = await page.evaluate(() => window.__flags.camera);
    ok('sabotage top-right camera is detected', camAfterSab > 0, 'camera=' + camAfterSab);

    await browser.close();
    fs.rmSync(dir, { recursive: true, force: true });
    console.log('\nSUMMARY: ' + (results.filter(r => r.pass).length) + '/' + results.length + ' PASS, ' + failures + ' FAIL');
    process.exit(failures ? 1 : 0);
})().catch(e => {
    console.error('HARNESS ERROR', e);
    process.exit(2);
});