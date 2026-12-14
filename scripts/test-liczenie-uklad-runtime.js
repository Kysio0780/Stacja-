'use strict';
/**
 * Test runtime układu zdjęć w modalu Liczenia (Playwright + Chromium).
 * Ładuje prawdziwe CSS aplikacji, js/core/utils.js i js/modules/liczenie.js,
 * renderuje istniejące + nowe zdjęcia w tej samej siatce i sprawdza pozycje
 * oraz widoczność sekcji dodawania przy szerokościach 360/390/480 px.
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
    fs.mkdirSync(path.join(dir, 'js', 'core'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'js', 'modules'), { recursive: true });
    for (const c of CSS) fs.copyFileSync(path.join(ROOT, 'css', c), path.join(dir, 'css', c));
    fs.copyFileSync(path.join(ROOT, 'js', 'core', 'utils.js'), path.join(dir, 'js', 'core', 'utils.js'));
    fs.copyFileSync(path.join(ROOT, 'js', 'modules', 'liczenie.js'), path.join(dir, 'js', 'modules', 'liczenie.js'));
    const links = CSS.map(c => `<link rel="stylesheet" href="css/${c}">`).join('\n');
    const html = `<!doctype html>
<html lang="pl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Harness układ zdjęć liczenia</title>
${links}
</head>
<body>
<div class="modal-overlay" id="modal-liczenie">
  <div class="modal-content">
    <h4>Edytuj liczenie</h4>
    <div id="liczenie-zdjecie-section">
      <label for="liczenie-zdjecie-input">Zdjęcia (opcjonalnie, maks. 2):</label>
      <div class="zdjecie-dodawanie" data-input="liczenie-zdjecie-input">
        <button type="button" class="zdjecie-plus" aria-expanded="false" aria-label="Dodaj zdjęcie">+</button>
        <div class="zdjecie-zrodla hidden">
          <button type="button" class="btn-info btn-sm">Galeria</button>
          <button type="button" class="btn-info btn-sm">Aparat</button>
        </div>
      </div>
      <input type="file" id="liczenie-zdjecie-input" accept="image/*" class="hidden">
      <p id="liczenie-zdjecie-info" class="text-muted" style="margin:4px 0;" aria-live="polite"></p>
      <div id="liczenie-zdjecie-istniejace"></div>
    </div>
  </div>
</div>
<script src="js/core/utils.js"></script>
<script src="js/modules/liczenie.js"></script>
<script>
window.__zoom = [];
window.otworzZoomZdjecia = function(src){ window.__zoom.push(src); };
currentUserData = { uid: 'u1', imie: 'Jan', rola: 'admin' };
</script>
</body>
</html>`;
    fs.writeFileSync(path.join(dir, 'harness.html'), html, 'utf8');
    return 'file://' + path.join(dir, 'harness.html').replace(/\\/g, '/');
}

let browser;
(async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'liczenie-uklad-'));
    const url = buildHarness(dir);
    browser = await playwright.chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(url, { waitUntil: 'load' });

    const kolory = await page.evaluate(() => {
        const zrob = (kolor) => {
            const c = document.createElement('canvas');
            c.width = 120; c.height = 120;
            const ctx = c.getContext('2d');
            ctx.fillStyle = kolor; ctx.fillRect(0, 0, 120, 120);
            ctx.fillStyle = '#fff'; ctx.font = 'bold 28px sans-serif'; ctx.fillText('SP', 28, 70);
            return c.toDataURL('image/png');
        };
        return [zrob('#2563eb'), zrob('#16a34a'), zrob('#dc2626')];
    });

    async function ustawStan(istniejace, nowe) {
        await page.evaluate(({ istniejace, nowe }) => {
            window.__zoom = [];
            liczenieZdjecieSlota = istniejace.map((url, i) => ({
                url, sciezka: `liczenie/rec1/zdjecie_${i + 1}.jpg`
            }));
            liczenieZdjecieUsuniete = [];
            liczenieZdjecieNowe = [...nowe];
            moznaEdytowacLiczenia = true;
            renderujZdjecieIstniejace();
        }, { istniejace, nowe });
    }

    async function pomiar() {
        return await page.evaluate(() => {
            const kontener = document.getElementById('liczenie-zdjecie-istniejace');
            const dodawanie = document.querySelector('#liczenie-zdjecie-section .zdjecie-dodawanie');
            const kafle = [...kontener.querySelectorAll('.liczenie-zdjecie-slot')].map(el => {
                const img = el.querySelector('img');
                const btn = el.querySelector('button');
                const ir = img.getBoundingClientRect();
                const br = btn ? btn.getBoundingClientRect() : null;
                const stylBtn = btn ? getComputedStyle(btn) : null;
                const po = btn ? getComputedStyle(btn, '::after') : null;
                return {
                    slot: el.dataset.slot || null,
                    nowe: el.dataset.nowe || null,
                    img: { x: ir.x, y: ir.y, w: ir.width, h: ir.height, bottom: ir.bottom, right: ir.right },
                    btn: br ? {
                        x: br.x, y: br.y, w: br.width, h: br.height, top: br.top,
                        fontSize: stylBtn.fontSize, afterContent: po.content
                    } : null
                };
            });
            return {
                kafle,
                dodawanieHidden: dodawanie.classList.contains('hidden'),
                zoom: window.__zoom.length
            };
        });
    }

    const sharedDir = 'C:/Users/Komputer/OpenBot/Shared/Transfers/92e7876a-abff-473e-b3ff-13b9afb4e6c4';
    fs.mkdirSync(sharedDir, { recursive: true });
    let asercje = 0;
    const ok = (warunek, opis) => { assert.ok(warunek, opis); asercje++; console.log('PASS ' + opis); };

    for (const szerokosc of [360, 390, 480]) {
        await page.setViewportSize({ width: szerokosc, height: 844 });

        // 1 istniejące + 1 nowe: ta sama siatka, poziomo, przycisk pod zdjęciem.
        await ustawStan([kolory[0]], [kolory[1]]);
        const p = await pomiar();
        ok(p.kafle.length === 2, `${szerokosc}px: istniejące + nowe = 2 kafle w jednej siatce`);
        ok(p.kafle[0].slot === '0' && p.kafle[1].nowe === '0', `${szerokosc}px: atrybuty slot/nowe zachowane`);
        const [a, b] = p.kafle;
        ok(Math.abs(a.img.y - b.img.y) <= 1 && b.img.x >= a.img.right + 6,
            `${szerokosc}px: kafle ułożone poziomo obok siebie (y ${a.img.y.toFixed(1)} / ${b.img.y.toFixed(1)}, x ${a.img.x.toFixed(1)} / ${b.img.x.toFixed(1)})`);
        ok(Math.abs(a.img.w - 96) <= 0.5 && Math.abs(a.img.h - 96) <= 0.5,
            `${szerokosc}px: miniaturka 96x96 (${a.img.w.toFixed(1)}x${a.img.h.toFixed(1)})`);
        ok(a.btn && a.btn.top >= a.img.bottom && Math.abs(a.btn.w - 96) <= 1 && Math.abs(a.btn.h - 32) <= 1,
            `${szerokosc}px: przycisk pod zdjęciem, szer. 96, wys. 32`);
        ok(p.dodawanieHidden === true, `${szerokosc}px: sekcja dodawania ukryta przy 2/2`);
        if (szerokosc <= 390) {
            ok(a.btn.fontSize === '0px' && /Usuń/.test(a.btn.afterContent),
                `${szerokosc}px: widoczna etykieta przycisku "Usuń" (CSS ::after)`);
        } else {
            ok(parseFloat(a.btn.fontSize) > 0, `${szerokosc}px: pełna etykieta "Usuń zdjęcie"`);
        }

        // Klik w miniaturkę otwiera zoom, klik w przycisk usuwa nowe bez zoomu.
        await page.evaluate(() => document.querySelector('#liczenie-zdjecie-istniejace .liczenie-zdjecie-slot img').click());
        let pz = await pomiar();
        ok(pz.zoom === 1, `${szerokosc}px: klik w miniaturkę otwiera zoom`);
        await page.evaluate(() => document.querySelector('#liczenie-zdjecie-istniejace .liczenie-zdjecie-slot[data-nowe="0"] button').click());
        pz = await pomiar();
        ok(pz.zoom === 1 && pz.kafle.length === 1 && pz.kafle[0].slot === '0',
            `${szerokosc}px: usunięcie nowego nie otwiera zoomu i zostawia istniejące`);
        ok(pz.dodawanieHidden === false, `${szerokosc}px: sekcja dodawania wraca przy 1/2`);

        // 2 istniejące: poziomo, sekcja dodawania ukryta.
        await ustawStan([kolory[0], kolory[1]], []);
        const p2 = await pomiar();
        ok(p2.kafle.length === 2 && Math.abs(p2.kafle[0].img.y - p2.kafle[1].img.y) <= 1
            && p2.kafle[1].img.x >= p2.kafle[0].img.right + 6 && p2.dodawanieHidden === true,
            `${szerokosc}px: 2 istniejące zdjęcia poziomo, dodawanie ukryte`);

        // 0 istniejących + 2 nowe: poziomo, potem usunięcie pierwszego nowego.
        await ustawStan([], [kolory[0], kolory[1]]);
        const p3 = await pomiar();
        ok(p3.kafle.length === 2 && Math.abs(p3.kafle[0].img.y - p3.kafle[1].img.y) <= 1
            && p3.kafle[1].img.x >= p3.kafle[0].img.right + 6 && p3.dodawanieHidden === true,
            `${szerokosc}px: 2 nowe zdjęcia poziomo, dodawanie ukryte`);

        if (szerokosc === 390) {
            await page.locator('#modal-liczenie .modal-content').screenshot({ path: path.join(sharedDir, 'liczenie-uklad-390.png') });
            console.log('Screenshot: ' + path.join(sharedDir, 'liczenie-uklad-390.png'));
        }
    }

    ok(errors.length === 0, 'brak błędów JS na stronie');
    await browser.close();
    console.log('---');
    console.log(`Testy runtime układu zdjęć liczenia: PASS (${asercje} asercji)`);
})().catch(async error => {
    console.error('FAIL', error);
    if (browser) await browser.close().catch(() => {});
    process.exit(1);
});
