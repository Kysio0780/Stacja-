'use strict';
// Moduł Finanse (tylko administrator).
// Odtwarza sposób prowadzenia danych z arkusza Premie2026:
//   prognoza  — premia z planu i wykonania sprzedaży, z porównaniem do roku poprzedniego,
//   rozliczenie — wynagrodzenia pracowników (UOP, UZ, premie P1/P2, wypłacona, różnica),
//   finanse   — przychody i koszty miesięczne z analizą procentową (budżet).

const FIN_KATEGORIE = [
    { key: 'kawa', nazwa: '☕ Kawa', progDomyslny: 0.68, stawkaDomyslna: 0.22 },
    { key: 'hd', nazwa: '🌭 HD', progDomyslny: 0.68, stawkaDomyslna: 0.30 },
    { key: 'sklep', nazwa: '🛒 Sklep', progDomyslny: 0.68, stawkaDomyslna: 0.22 }
];

const FIN_KOSZTY = [
    { key: 'vat', nazwa: 'VAT' },
    { key: 'pit4', nazwa: 'PIT4' },
    { key: 'pit5', nazwa: 'PIT5' },
    { key: 'wynagrodzenia', nazwa: 'Wynagrodzenia' },
    { key: 'zus', nazwa: 'ZUS' },
    { key: 'ubezpi', nazwa: 'Ubezpieczenia' },
    { key: 'biuro', nazwa: 'Biuro' },
    { key: 'leasing', nazwa: 'Leasing' },
    { key: 'orange', nazwa: 'Orange' },
    { key: 'inne', nazwa: 'Inne' },
    { key: 'ocSp', nazwa: 'OC SP' },
    { key: 'nissan', nazwa: 'Nissan' },
    { key: 'hyundai', nazwa: 'Hyundai' },
    { key: 'kids', nazwa: 'Kids' },
    { key: 'przeterminy', nazwa: 'Przeterminy' }
];

const FIN_KOLEKCJA_PROGNOZA = 'finanse_prognoza';
const FIN_KOLEKCJA_ROZLICZENIE = 'finanse_rozliczenie';
const FIN_KOLEKCJA_BUDZET = 'finanse_budzet';
const FIN_KOLUMNY_BUDZETU = 'kolumny';

let finanseTab = 'prognoza';
let finansePrognozaCache = {};
let finDataOstatniegoRaportu = null;

/* ---------- pomocnicze ---------- */

function finLiczba(wartosc) {
    const n = Number(String(wartosc === null || wartosc === undefined ? '' : wartosc).replace(',', '.'));
    return isFinite(n) ? n : 0;
}

function finKwota(wartosc) {
    return finLiczba(wartosc).toLocaleString('pl-PL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function finProcent(wartosc) {
    return finLiczba(wartosc).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
}

function finDniWMiesiacu(rok, miesiac) {
    return new Date(rok, miesiac, 0).getDate();
}

// Dzień graniczny prognozy: data ostatniego raportu ze Sprzedaży (nie dzisiejsza data).
// Przeszłe = pełny miesiąc, miesiąc raportu = dzień raportu, przyszłe = 0.
function finDzienMiesiaca(rok, miesiac) {
    const dni = finDniWMiesiacu(rok, miesiac);
    const teraz = new Date();
    const czesci = finDataOstatniegoRaportu ? String(finDataOstatniegoRaportu).split('-').map(Number) : [];
    const br = czesci.length === 3 && czesci[0] > 2000 ? czesci[0] : teraz.getFullYear();
    const bm = czesci.length === 3 && czesci[1] >= 1 && czesci[1] <= 12 ? czesci[1] : teraz.getMonth() + 1;
    const bd = czesci.length === 3 && czesci[2] >= 1 ? czesci[2] : teraz.getDate();
    if (rok < br) return dni;
    if (rok > br) return 0;
    if (miesiac < bm) return dni;
    if (miesiac > bm) return 0;
    return Math.min(bd, dni);
}

function finMiesiacStr(miesiac) {
    return String(miesiac).padStart(2, '0');
}

function finPobierzRok(id) {
    const el = document.getElementById(id);
    const rok = Number(el && el.value) || new Date().getFullYear();
    if (el && !el.value) el.value = String(rok);
    return rok;
}

function finKlasaWartosci(wartosc) {
    return wartosc >= 0 ? 'val-green' : 'val-red';
}

// Pole bez wartości pozostaje puste (zamiast 0,00), żeby od razu wpisać nową kwotę.
function finWartoscPola(wartosc) {
    if (wartosc === null || wartosc === undefined || wartosc === '') return '';
    const liczba = Number(wartosc);
    return isFinite(liczba) && liczba !== 0 ? liczba.toFixed(2) : '';
}

const FIN_MIESIACE_NAZWY = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec',
    'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

function finHtmlOpcjiMiesiecy() {
    return FIN_MIESIACE_NAZWY.map((n, i) => `<option value="${i + 1}">${n}</option>`).join('');
}

function finHtmlOpcjiKwartalow() {
    return [1, 2, 3, 4].map(i => `<option value="${i}">${i}</option>`).join('');
}

function finHtmlOpcjiLat() {
    const teraz = new Date().getFullYear();
    let html = '';
    for (let r = teraz - 5; r <= teraz + 2; r++) html += `<option value="${r}">${r}</option>`;
    return html;
}

// Wspólny wybór zakresu: miesiąc, kwartał, rok albo własny przedział od–do.
function finPobierzOkres(prefix) {
    const rodzaj = document.getElementById(`${prefix}-okres`)?.value || 'miesiac';
    if (rodzaj === 'rok') {
        return { miesiace: Array.from({ length: 12 }, (_, i) => i + 1), etykieta: 'ROK' };
    }
    if (rodzaj === 'kwartal') {
        const kwartal = Number(document.getElementById(`${prefix}-okres-kwartal`)?.value) || 1;
        return { miesiace: [1, 2, 3].map(i => (kwartal - 1) * 3 + i), etykieta: `KWARTAŁ ${kwartal}` };
    }
    if (rodzaj === 'oddo') {
        let od = Number(document.getElementById(`${prefix}-okres-od`)?.value) || 1;
        let doMiesiaca = Number(document.getElementById(`${prefix}-okres-do`)?.value) || 12;
        if (od > doMiesiaca) { const tmp = od; od = doMiesiaca; doMiesiaca = tmp; }
        const miesiace = [];
        for (let m = od; m <= doMiesiaca; m++) miesiace.push(m);
        return { miesiace, etykieta: `OD ${od} DO ${doMiesiaca}` };
    }
    const miesiac = Number(document.getElementById(`${prefix}-okres-miesiac`)?.value) || (new Date().getMonth() + 1);
    return { miesiace: [miesiac], etykieta: 'MIESIĄC' };
}

function finPobierzOkresPrognozy() {
    return finPobierzOkres('finanse');
}

function finZmienOkresWidoku(prefix, loader) {
    const rodzaj = document.getElementById(`${prefix}-okres`)?.value || 'miesiac';
    ['miesiac', 'kwartal', 'oddo'].forEach(nazwa => {
        document.getElementById(`${prefix}-okres-${nazwa}-wrap`)?.classList.toggle('hidden', rodzaj !== nazwa);
    });
    loader();
}

window.zmienOkresFinanse = () => finZmienOkresWidoku('finanse', window.zaladujFinansePrognoza);
window.zmienOkresFinanseRozliczenie = () => finZmienOkresWidoku('finanse-roz', window.zaladujFinanseRozliczenie);
window.zmienOkresFinanseBudzet = () => finZmienOkresWidoku('finanse-bud', window.zaladujFinanseBudzet);

// Wspólny układ: rodzaj okresu -> wartość okresu -> rok. Wszystkie pola tej samej wysokości.
function finWbudujKontrolkiOkresu(prefix, zmienHandler, reloadHandler) {
    const kontener = document.getElementById(`${prefix}-okresy`);
    if (!kontener) return;
    const opcjeM = finHtmlOpcjiMiesiecy();
    kontener.innerHTML = `
        <div class="finanse-okres-pole">
            <label for="${prefix}-okres">Okres:</label>
            <select id="${prefix}-okres" class="finanse-okres-select" onchange="window.${zmienHandler}()">
                <option value="miesiac">Miesiąc</option><option value="kwartal">Kwartał</option>
                <option value="rok">Rok</option><option value="oddo">Od–Do</option>
            </select>
        </div>
        <div class="finanse-okres-pole" id="${prefix}-okres-miesiac-wrap">
            <label for="${prefix}-okres-miesiac">Miesiąc:</label>
            <select id="${prefix}-okres-miesiac" class="finanse-okres-select" onchange="window.${reloadHandler}()">${opcjeM}</select>
        </div>
        <div class="finanse-okres-pole hidden" id="${prefix}-okres-kwartal-wrap">
            <label for="${prefix}-okres-kwartal">Kwartał:</label>
            <select id="${prefix}-okres-kwartal" class="finanse-okres-select" onchange="window.${reloadHandler}()">${finHtmlOpcjiKwartalow()}</select>
        </div>
        <div class="finanse-okres-pole hidden" id="${prefix}-okres-oddo-wrap">
            <label>Od – Do:</label>
            <div class="finanse-okres-oddo">
                <select id="${prefix}-okres-od" class="finanse-okres-select" onchange="window.${reloadHandler}()">${opcjeM}</select>
                <select id="${prefix}-okres-do" class="finanse-okres-select" onchange="window.${reloadHandler}()">${opcjeM}</select>
            </div>
        </div>
        <div class="finanse-okres-pole">
            <label for="${prefix}-rok">Rok:</label>
            <select id="${prefix}-rok" class="finanse-okres-select" onchange="window.${reloadHandler}()">${finHtmlOpcjiLat()}</select>
        </div>`;
}

/* ---------- dane prognozy ---------- */

async function finPobierzDanePrognozy(rok, wymus = false) {
    if (!wymus && finansePrognozaCache[rok]) {
        finDataOstatniegoRaportu = finansePrognozaCache[rok].dataOstatniegoRaportu || null;
        return finansePrognozaCache[rok];
    }

    const [dokSnap, planySnap, sprzedazSnap] = await Promise.all([
        getDoc(doc(db, FIN_KOLEKCJA_PROGNOZA, String(rok))).catch(() => null),
        getDocs(collection(db, 'plany_miesieczne')).catch(() => null),
        getDocs(collection(db, 'sprzedaz')).catch(() => null)
    ]);

    const nadpisania = dokSnap && dokSnap.exists() ? dokSnap.data() : {};
    const plany = {};
    const sprzedaz = {};
    if (planySnap) planySnap.forEach(d => { plany[d.id] = d.data(); });
    if (sprzedazSnap) sprzedazSnap.forEach(d => { sprzedaz[d.id] = d.data(); });

    // Ostatni wprowadzony raport sprzedaży wyznacza dzień graniczny prognozy.
    finDataOstatniegoRaportu = Object.keys(sprzedaz)
        .filter(klucz => /^\d{4}-\d{2}-\d{2}$/.test(klucz))
        .sort()
        .pop() || null;

    const dane = { parametry: {}, kategorie: {}, dataOstatniegoRaportu: finDataOstatniegoRaportu };
    const parametrNadpisany = nadpisania.parametry || {};
    dane.parametry.prowizjaPodstawowa = parametrNadpisany.prowizjaPodstawowa == null
        ? 0 : finLiczba(parametrNadpisany.prowizjaPodstawowa);
    for (const kat of FIN_KATEGORIE) {
        const parametr = (nadpisania.parametry && nadpisania.parametry[kat.key]) || {};
        dane.parametry[kat.key] = {
            prog: parametr.prog == null ? kat.progDomyslny : finLiczba(parametr.prog),
            stawka: parametr.stawka == null ? kat.stawkaDomyslna : finLiczba(parametr.stawka)
        };
        dane.kategorie[kat.key] = {};
        for (let m = 1; m <= 12; m++) {
            const kluczMiesiaca = `${rok}-${finMiesiacStr(m)}`;
            const nad = (nadpisania[kat.key] && nadpisania[kat.key][String(m)]) || {};

            let plan = finLiczba(plany[kluczMiesiaca] && plany[kluczMiesiaca][kat.key]);
            if (nad.plan != null) plan = finLiczba(nad.plan);

            let wykonanie = 0;
            if (nad.wykonanie != null) {
                wykonanie = finLiczba(nad.wykonanie);
            } else {
                Object.keys(sprzedaz).forEach(id => {
                    if (!id.startsWith(kluczMiesiaca + '-')) return;
                    const r = sprzedaz[id] || {};
                    const pole = kat.key === 'kawa' ? (r.kawa && r.kawa.wartosc)
                        : kat.key === 'hd' ? (r.hd && r.hd.wartosc)
                        : (r.sklep && r.sklep.wartosc);
                    wykonanie += finLiczba(pole);
                });
            }

            const rokPoprzedni = nad.rokPoprzedni == null ? 0 : finLiczba(nad.rokPoprzedni);
            dane.kategorie[kat.key][m] = { plan, wykonanie, rokPoprzedni };
        }
    }
    finansePrognozaCache[rok] = dane;
    return dane;
}

function finObliczMiesiac(wartosci, miesiac, parametr, rok) {
    const dni = finDniWMiesiacu(rok, miesiac);
    const dzien = finDzienMiesiaca(rok, miesiac);
    const prognoza = (wartosci.plan > 0 && dzien > 0) ? (wartosci.wykonanie / wartosci.plan) / dzien * dni : 0;
    const premiaMiesiac = prognoza > parametr.prog
        ? (wartosci.plan * prognoza - wartosci.plan * parametr.prog) * parametr.stawka
        : 0;
    const premiaDoDnia = dni > 0 ? premiaMiesiac * dzien / dni : 0;
    const planVs = wartosci.rokPoprzedni > 0 ? wartosci.plan / wartosci.rokPoprzedni : 0;
    const wykVs = (wartosci.rokPoprzedni > 0 && dzien > 0)
        ? (wartosci.wykonanie / wartosci.rokPoprzedni) / dzien * dni : 0;
    const wykDzien = dzien > 0 ? wartosci.wykonanie / dzien : 0;
    const celDzien = dni > 0 ? wartosci.plan / dni : 0;
    return { dni, dzien, prognoza, premiaMiesiac, premiaDoDnia, planVs, wykVs, wykDzien, celDzien };
}

/* ---------- zakładka: prognoza premii ---------- */

window.zaladujFinansePrognoza = async function() {
    const kontener = document.getElementById('finanse-prognoza-container');
    if (!kontener) return;
    const rok = finPobierzRok('finanse-rok');
    const okres = finPobierzOkresPrognozy();
    kontener.innerHTML = szkieletListy();
    try {
        const dane = await finPobierzDanePrognozy(rok, true);
        let html = '';
        html += `<p class="text-muted" style="margin:0 0 8px 0;">${dane.dataOstatniegoRaportu
            ? `Dzień graniczny prognozy: ${ucieczkaHtml(dane.dataOstatniegoRaportu)} — data ostatniego raportu ze Sprzedaży.`
            : 'Brak raportów sprzedaży — prognoza liczona jest do dzisiaj.'}</p>`;

        html += `<details class="finanse-panel finanse-collapsible">
            <summary><svg class="ti ti-sm ti-inline ti-yellow" aria-hidden="true"><use href="#ti-premia"/></svg>Parametry naliczania premii <span class="text-muted">(kliknij, aby rozwinąć)</span></summary>
            <div class="finanse-param-content">
            <p class="text-muted" style="margin:0 0 8px 0;">Premia jest naliczana od nadwyżki prognozy ponad próg. Zmiany zapisują się automatycznie.</p>
            <div class="finanse-param-box" style="margin-bottom:10px;">
                <label for="finanse-prowizja-podstawowa">Prowizja podstawowa firmy z działalności (miesięcznie):</label>
                <input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" id="finanse-prowizja-podstawowa" value="${finWartoscPola(dane.parametry.prowizjaPodstawowa)}"
                    onchange="window.zapiszFinanseProwizjePodstawowa(this.value)">
            </div>
            <div class="grid-3">`;
        for (const kat of FIN_KATEGORIE) {
            const p = dane.parametry[kat.key];
            html += `<div class="finanse-param-box">
                <strong>${kat.nazwa}</strong>
                <label>Próg realizacji (%)</label>
                <input type="text" inputmode="decimal" onfocus="this.select()" step="0.1" min="0" max="200" value="${(p.prog * 100).toFixed(1)}"
                    onchange="window.zapiszFinanseParametr('${kat.key}','prog',this.value)">
                <label>Stawka premii (%)</label>
                <input type="text" inputmode="decimal" onfocus="this.select()" step="0.1" min="0" max="100" value="${(p.stawka * 100).toFixed(1)}"
                    onchange="window.zapiszFinanseParametr('${kat.key}','stawka',this.value)">
            </div>`;
        }
        html += `</div></div></details>
        <button onclick="window.finPobierzZeSprzedazy()" class="btn-info" style="margin:10px 0;"><svg class="bi" aria-hidden="true"><use href="#bi-refresh"/></svg>Pobierz plan i wykonanie ze Sprzedaży</button>`;

        const sumy = { plan: 0, wykonanie: 0, rokPoprzedni: 0, premiaMiesiac: 0, premiaDoDnia: 0 };
        for (const kat of FIN_KATEGORIE) {
            const parametr = dane.parametry[kat.key];
            html += `<h4 style="margin:18px 0 4px 0;">${kat.nazwa}</h4>
            <div class="table-responsive"><table class="month-table">
                <tr>
                    <th>M-c</th><th>Dni</th><th>Dzień</th>
                    <th>Plan</th><th>Wykonanie</th><th>Prognoza</th>
                    <th>Premia mies.</th><th>Premia do dnia raportu</th><th>Rok-1</th>
                    <th>Plan/R-1</th><th>Wyk/R-1</th><th>Wyk/dzień</th><th>Cel/dzień</th>
                </tr>`;
            const podsumowanie = { plan: 0, wykonanie: 0, rokPoprzedni: 0, premiaMiesiac: 0, premiaDoDnia: 0 };
            for (const m of okres.miesiace) {
                const w = dane.kategorie[kat.key][m];
                const o = finObliczMiesiac(w, m, parametr, rok);
                podsumowanie.plan += w.plan;
                podsumowanie.wykonanie += w.wykonanie;
                podsumowanie.rokPoprzedni += w.rokPoprzedni;
                podsumowanie.premiaMiesiac += o.premiaMiesiac;
                podsumowanie.premiaDoDnia += o.premiaDoDnia;
                const edytowalne = `
                    <td><input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" class="compact-input" value="${finWartoscPola(w.plan)}"
                        onchange="window.zapiszFinansePrognoza('${kat.key}',${m},'plan',this.value)"></td>
                    <td><input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" class="compact-input" value="${finWartoscPola(w.wykonanie)}"
                        onchange="window.zapiszFinansePrognoza('${kat.key}',${m},'wykonanie',this.value)"></td>`;
                html += `<tr>
                    <td><strong>${m}</strong></td><td>${o.dni}</td><td>${o.dzien}</td>
                    ${edytowalne}
                    <td class="${o.prognoza >= 1 ? 'val-green' : 'val-red'}">${finProcent(o.prognoza * 100)}</td>
                    <td>${finKwota(o.premiaMiesiac)}</td>
                    <td><strong>${finKwota(o.premiaDoDnia)}</strong></td>
                    <td><input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" class="compact-input" value="${finWartoscPola(w.rokPoprzedni)}"
                        onchange="window.zapiszFinansePrognoza('${kat.key}',${m},'rokPoprzedni',this.value)"></td>
                    <td>${w.rokPoprzedni > 0 ? finProcent(w.plan / w.rokPoprzedni * 100) : '—'}</td>
                    <td>${w.rokPoprzedni > 0 ? finProcent(o.wykVs * 100) : '—'}</td>
                    <td>${finKwota(o.wykDzien)}</td>
                    <td>${finKwota(o.celDzien)}</td>
                </tr>`;
            }
            const progRoczna = podsumowanie.plan > 0 ? (podsumowanie.wykonanie / podsumowanie.plan) * 100 : 0;
            html += `<tr class="sum-row">
                <td>${okres.etykieta}</td><td>—</td><td>—</td>
                <td>${finKwota(podsumowanie.plan)}</td>
                <td>${finKwota(podsumowanie.wykonanie)}</td>
                <td>${finProcent(progRoczna)}</td>
                <td>${finKwota(podsumowanie.premiaMiesiac)}</td>
                <td>${finKwota(podsumowanie.premiaDoDnia)}</td>
                <td>${finKwota(podsumowanie.rokPoprzedni)}</td>
                <td>${podsumowanie.rokPoprzedni > 0 ? finProcent(podsumowanie.plan / podsumowanie.rokPoprzedni * 100) : '—'}</td>
                <td>${podsumowanie.rokPoprzedni > 0 ? finProcent(podsumowanie.wykonanie / podsumowanie.rokPoprzedni * 100) : '—'}</td>
                <td>—</td><td>—</td>
            </tr></table></div>`;
            Object.keys(sumy).forEach(k => { sumy[k] += podsumowanie[k]; });
        }

        html += `<h4 style="margin:18px 0 4px 0;">📊 Podsumowanie premii — wszystkie kategorie (${okres.etykieta})</h4>
        <div class="table-responsive"><table class="month-table">
            <tr><th>Miesiąc</th><th>Premia prognoza (pełny miesiąc)</th><th>Premia do dnia raportu</th></tr>`;
        for (const m of okres.miesiace) {
            let premiaMiesiac = 0, premiaDoDnia = 0;
            for (const kat of FIN_KATEGORIE) {
                const o = finObliczMiesiac(dane.kategorie[kat.key][m], m, dane.parametry[kat.key], rok);
                premiaMiesiac += o.premiaMiesiac;
                premiaDoDnia += o.premiaDoDnia;
            }
            html += `<tr><td>${m}</td><td>${finKwota(premiaMiesiac)}</td><td><strong>${finKwota(premiaDoDnia)}</strong></td></tr>`;
        }
        html += `<tr class="sum-row"><td>${okres.etykieta}</td><td>${finKwota(sumy.premiaMiesiac)}</td><td>${finKwota(sumy.premiaDoDnia)}</td></tr>
        </table></div>`;

        kontener.innerHTML = html;
    } catch (e) {
        kontener.innerHTML = `<span class="error">Błąd ładowania prognozy: ${ucieczkaHtml(e.message)}</span>`;
    }
};

window.zapiszFinansePrognoza = async function(kat, miesiac, pole, wartosc) {
    const rok = finPobierzRok('finanse-rok');
    const liczba = Math.max(0, finLiczba(wartosc));
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_PROGNOZA, String(rok)), {
            [kat]: { [String(miesiac)]: { [pole]: liczba } }
        }, { merge: true });
    } catch (e) { alert('Błąd zapisu prognozy: ' + e.message); }
};

window.zapiszFinanseParametr = async function(kat, pole, wartosc) {
    const rok = finPobierzRok('finanse-rok');
    const liczba = Math.max(0, finLiczba(wartosc)) / 100;
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_PROGNOZA, String(rok)), {
            parametry: { [kat]: { [pole]: liczba } }
        }, { merge: true });
    } catch (e) { alert('Błąd zapisu parametrów: ' + e.message); }
};

window.zapiszFinanseProwizjePodstawowa = async function(wartosc) {
    const rok = finPobierzRok('finanse-rok');
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_PROGNOZA, String(rok)), {
            parametry: { prowizjaPodstawowa: Math.max(0, finLiczba(wartosc)) }
        }, { merge: true });
    } catch (e) { alert('Błąd zapisu prowizji podstawowej: ' + e.message); }
};

window.finPobierzZeSprzedazy = async function() {
    const rok = finPobierzRok('finanse-rok');
    const dane = {};
    for (const kat of FIN_KATEGORIE) {
        dane[kat.key] = {};
        for (let m = 1; m <= 12; m++) dane[kat.key][String(m)] = { plan: null, wykonanie: null };
    }
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_PROGNOZA, String(rok)), dane, { merge: true });
        alert('Plan i wykonanie pobrane z modułu Sprzedaż (dane wprowadzone ręcznie zostały wyczyszczone).');
        await window.zaladujFinansePrognoza();
    } catch (e) { alert('Błąd pobierania danych: ' + e.message); }
};

/* ---------- zakładka: rozliczenie wynagrodzeń ---------- */

async function finPobierzRozliczenie(rok, miesiac) {
    const id = `${rok}-${finMiesiacStr(miesiac)}`;
    const snap = await getDoc(doc(db, FIN_KOLEKCJA_ROZLICZENIE, id)).catch(() => null);
    return snap && snap.exists() ? snap.data() : {};
}

// Pierwsza wartość podstawy/stawki pobrana z Pracowników jest od razu zapisywana
// w rozliczeniu danego miesiąca. Późniejsza zmiana danych pracownika nie nadpisuje
// więc wartości z poprzednich miesięcy.
// Domyślne wartości z Pracowników zapisujemy JEDNYM setDoc({merge:true}) na dokument
// miesiąca (pracownicy.<id>.podstawa / .stawka) — zamiast N równoległych zapisów
// tego samego dokumentu. Semantyka bez zmian: tylko pola puste (null), clamp >= 0.
async function finZapiszDomyslneRozliczenie(rok, miesiac, pracownicy) {
    const id = `${rok}-${finMiesiacStr(miesiac)}`;
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_ROZLICZENIE, id), { pracownicy }, { merge: true });
        return true;
    } catch (e) {
        console.warn('Nie udało się zapisać domyślnych wartości rozliczenia:', e);
        return false;
    }
}

// Koszty pracodawcy od wynagrodzeń UoP (20,48% — mnożnik z arkusza Premie2026).
const FIN_KOSZTY_PRACODAWCY = 1.2048;

// Rodzaj umowy jest pobierany z modułu Pracownicy (pole `umowa`: UoP lub Zlecenie).
function finCzyZlecenie(pracownik) {
    const umowa = String((pracownik && pracownik.umowa) || 'UoP').toLowerCase();
    return umowa.includes('zlecen') || umowa === 'uz';
}

function finWynagrodzeniePracownika(d, czyZlecenie) {
    const p1 = finLiczba(d.p1);
    const p2 = finLiczba(d.p2);
    const premia = p1 + p2;
    const podstawa = czyZlecenie ? 0 : finLiczba(d.podstawa);
    const stawka = finLiczba(d.stawka);
    const godziny = finLiczba(d.godziny);
    const wynagrodzenieZlecenie = czyZlecenie ? stawka * godziny : 0;
    return {
        p1, p2, premia, podstawa, stawka, godziny, wynagrodzenieZlecenie,
        suma: podstawa + wynagrodzenieZlecenie + premia
    };
}

// Godziny pracownika w grafiku danego miesiąca (klucze wpisów: id_dzień_zmiana).
function finGodzinyZGrafiku(snap, pracownik) {
    if (!snap || !snap.exists()) return 0;
    const dane = snap.data() || {};
    const wpisy = dane.entries || {};
    const grafikownik = (dane.employees || []).find(e =>
        String(e.id) === String(pracownik.id) || e.imie === pracownik.imie);
    const id = grafikownik ? String(grafikownik.id) : String(pracownik.id);
    let suma = 0;
    Object.keys(wpisy).forEach(klucz => {
        if (klucz.startsWith(id + '_')) suma += Number(wpisy[klucz]?.hours) || 0;
    });
    return suma;
}

window.zaladujFinanseRozliczenie = async function() {
    const kontener = document.getElementById('finanse-rozliczenie-container');
    if (!kontener) return;
    const rok = finPobierzRok('finanse-roz-rok');
    const okres = finPobierzOkres('finanse-roz');
    kontener.innerHTML = szkieletListy();
    try {
        const [daneRozliczen, pracownicy, prognoza, grafiki] = await Promise.all([
            Promise.all(okres.miesiace.map(m => finPobierzRozliczenie(rok, m))),
            pobierzListePracownikow().catch(() => []),
            finPobierzDanePrognozy(rok),
            Promise.all(okres.miesiace.map(m =>
                getDoc(doc(db, 'grafiki', `${rok}-${finMiesiacStr(m)}`)).catch(() => null)
            ))
        ]);
        const prowizjaPodstawowa = finLiczba(prognoza.parametry.prowizjaPodstawowa);
        const pracownicyUop = pracownicy.filter(p => !finCzyZlecenie(p));
        const pracownicyUz = pracownicy.filter(p => finCzyZlecenie(p));

        let html = `<div class="finanse-panel">
            <div class="finanse-panel-title">🧾 Rozliczenie wynagrodzeń — ${okres.etykieta} / ${rok}</div>
            <p class="text-muted" style="margin:0;">Prowizja podstawowa firmy z działalności:
            <strong>${finKwota(prowizjaPodstawowa)} zł/mies.</strong> Podział premii (P1 i P2) wpisuje administrator.
            Podstawa i stawka są pobierane z Pracowników tylko przy pierwszym wyświetleniu miesiąca — późniejsze zmiany nie nadpisują wcześniejszych miesięcy.</p>
        </div>`;

        // Zapis domyślnych podstaw/stawek z Pracowników — wartości zbierane
        // per miesiąc, żeby po renderze zrobić jeden setDoc na dokument miesiąca
        // (max 3 dokumenty dla kwartału/roku) i pokazać komunikat przy błędzie.
        const domyslneMiesiecy = [];

        okres.miesiace.forEach((miesiac, idx) => {
            const pracownicyDane = (daneRozliczen[idx] || {}).pracownicy || {};
            const premiaPrognozy = FIN_KATEGORIE.reduce((suma, kat) => {
                const o = finObliczMiesiac(prognoza.kategorie[kat.key][miesiac], miesiac, prognoza.parametry[kat.key], rok);
                return suma + o.premiaDoDnia;
            }, 0);
            const inputPole = (pid, nazwa, wartosc) => `
                <td><input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" class="compact-input" value="${finWartoscPola(wartosc)}"
                    data-uid="${pid}" data-pole="${nazwa}"
                    oninput="window.przeliczRozliczenie(${miesiac})"
                    onchange="this.value=window.finNormalizujPole(this.value);window.zapiszFinanseRozliczenie(${miesiac},'${pid}','${nazwa}',this.value)"
                    onkeydown="if(event.key==='Enter'){event.preventDefault();this.value=window.finNormalizujPole(this.value);window.zapiszFinanseRozliczenie(${miesiac},'${pid}','${nazwa}',this.value);}"></td>`;

            // Przygotowanie wierszy przed renderem — sumy są potrzebne już w nagłówku miesiąca.
            // Domyślne wartości tego miesiąca lądują w jednym obiekcie (jeden zapis po renderze).
            const domyslneMiesiaca = {};
            const domyslnePracownika = id => (domyslneMiesiaca[id] = domyslneMiesiaca[id] || {});
            const przygotujUop = p => {
                const danePracownika = { ...(pracownicyDane[p.id] || {}) };
                if (danePracownika.podstawa == null) {
                    danePracownika.podstawa = finLiczba(p.wynagrodzeniePodstawowe);
                    domyslnePracownika(p.id).podstawa = Math.max(0, danePracownika.podstawa);
                }
                return { p, w: finWynagrodzeniePracownika(danePracownika, false) };
            };
            const przygotujUz = p => {
                const danePracownika = { ...(pracownicyDane[p.id] || {}) };
                if (danePracownika.stawka == null) {
                    danePracownika.stawka = finLiczba(p.stawkaGodzinowa);
                    domyslnePracownika(p.id).stawka = Math.max(0, danePracownika.stawka);
                }
                if (danePracownika.godziny == null) {
                    danePracownika.godziny = finGodzinyZGrafiku(grafiki[idx], p);
                }
                return { p, w: finWynagrodzeniePracownika(danePracownika, true) };
            };
            const wierszeUop = pracownicyUop.map(przygotujUop);
            const wierszeUz = pracownicyUz.map(przygotujUz);
            const suma = (wiersze, pole) => wiersze.reduce((s, x) => s + x.w[pole], 0);
            const sumaPodstawUop = suma(wierszeUop, 'podstawa');
            const sumaP1Uop = suma(wierszeUop, 'p1');
            const sumaP2Uop = suma(wierszeUop, 'p2');
            const sumaPremiiUop = suma(wierszeUop, 'premia');
            const sumaUop = suma(wierszeUop, 'suma');
            const sumaP1Uz = suma(wierszeUz, 'p1');
            const sumaP2Uz = suma(wierszeUz, 'p2');
            const sumaPremiiUz = suma(wierszeUz, 'premia');
            const sumaUz = suma(wierszeUz, 'suma');

            // Premia suma — porównanie premii uzyskanej z podziałem P1/P2 (UoP z kosztami pracodawcy + UZ).
            const premiaP1 = sumaP1Uop * FIN_KOSZTY_PRACODAWCY + sumaP1Uz;
            const premiaP2 = sumaP2Uop * FIN_KOSZTY_PRACODAWCY + sumaP2Uz;
            const roznicaPremii = premiaPrognozy - (premiaP1 + premiaP2);

            // Bilans (wariant 2): prowizja podstawowa + premia uzyskana − (wynagrodzenia bez premii + P1 + P2).
            const uopZKosztami = sumaUop * FIN_KOSZTY_PRACODAWCY;
            const total = uopZKosztami + sumaUz;
            const wynagrodzeniaBezPremii = (sumaUop - sumaPremiiUop) * FIN_KOSZTY_PRACODAWCY + (sumaUz - sumaPremiiUz);
            const bilans = (prowizjaPodstawowa + premiaPrognozy) - (wynagrodzeniaBezPremii + premiaP1 + premiaP2);

            html += `<div class="fin-roz-miesiac" data-miesiac-roz="${miesiac}" data-rok="${rok}" data-prowizja="${prowizjaPodstawowa}" data-premia-prognozy="${premiaPrognozy}">`;

            html += `<h4 class="fin-naglowek-bilans" style="margin:18px 0 4px 0;">Miesiąc ${miesiac} / ${rok} — bilans ${finKwota(bilans)} zł</h4>`;

            // Umowa o pracę — Podstawa, P1, P2, Premia razem, Suma.
            html += `<div class="table-responsive"><table class="month-table" data-rodzaj="uop">
                <tr><th>Pracownik</th><th>Podstawa</th><th>P1</th><th>P2</th><th>Premia razem</th><th>Suma</th></tr>`;
            for (const { p, w } of wierszeUop) {
                const pid = ucieczkaJs(p.id);
                html += `<tr>
                    <td style="text-align:left;"><strong>${ucieczkaHtml(p.imie || p.id)}</strong></td>
                    ${inputPole(pid, 'podstawa', w.podstawa)}
                    ${inputPole(pid, 'p1', w.p1)}${inputPole(pid, 'p2', w.p2)}
                    <td class="fin-w-premia">${finKwota(w.premia)}</td>
                    <td class="fin-w-suma"><strong>${finKwota(w.suma)}</strong></td>
                </tr>`;
            }
            html += `<tr class="sum-row"><td>SUMA UoP</td><td class="fin-suma" data-klucz="podstawaUop">${finKwota(sumaPodstawUop)}</td>
                <td class="fin-suma" data-klucz="p1Uop">${finKwota(sumaP1Uop)}</td><td class="fin-suma" data-klucz="p2Uop">${finKwota(sumaP2Uop)}</td>
                <td class="fin-suma" data-klucz="premiiUop">${finKwota(sumaPremiiUop)}</td><td class="fin-suma" data-klucz="uop">${finKwota(sumaUop)}</td></tr></table></div>`;

            // Umowa zlecenie — Stawka, Il. godzin, P1, P2, Premia razem, Suma.
            html += `<div class="table-responsive"><table class="month-table" data-rodzaj="uz">
                <tr><th>Pracownik</th><th>Stawka</th><th>Il. godzin</th><th>P1</th><th>P2</th><th>Premia razem</th><th>Suma</th></tr>`;
            for (const { p, w } of wierszeUz) {
                const pid = ucieczkaJs(p.id);
                html += `<tr>
                    <td style="text-align:left;"><strong>${ucieczkaHtml(p.imie || p.id)}</strong></td>
                    ${inputPole(pid, 'stawka', w.stawka)}${inputPole(pid, 'godziny', w.godziny)}
                    ${inputPole(pid, 'p1', w.p1)}${inputPole(pid, 'p2', w.p2)}
                    <td class="fin-w-premia">${finKwota(w.premia)}</td>
                    <td class="fin-w-suma"><strong>${finKwota(w.suma)}</strong></td>
                </tr>`;
            }
            html += `<tr class="sum-row"><td>SUMA UZ</td><td>—</td><td>—</td>
                <td class="fin-suma" data-klucz="p1Uz">${finKwota(sumaP1Uz)}</td><td class="fin-suma" data-klucz="p2Uz">${finKwota(sumaP2Uz)}</td>
                <td class="fin-suma" data-klucz="premiiUz">${finKwota(sumaPremiiUz)}</td><td class="fin-suma" data-klucz="uz">${finKwota(sumaUz)}</td></tr></table></div>`;

            // Wynagrodzenia suma — UoP z kosztami pracodawcy, UZ, Total i Bilans.
            html += `<h4 style="margin:14px 0 4px 0;">🧮 Wynagrodzenia suma — miesiąc ${miesiac}</h4>
            <div class="table-responsive"><table class="month-table">
                <tr><th>UoP (z kosztami pracodawcy)</th><th>UZ</th><th>Total</th><th>Bilans</th></tr>
                <tr>
                    <td class="fin-suma" data-klucz="uopZKosztami">${finKwota(uopZKosztami)}</td>
                    <td class="fin-suma" data-klucz="uzTotal">${finKwota(sumaUz)}</td>
                    <td><strong class="fin-suma" data-klucz="total">${finKwota(total)}</strong></td>
                    <td class="${finKlasaWartosci(bilans)}"><strong class="fin-suma" data-klucz="bilans">${finKwota(bilans)}</strong></td>
                </tr>
            </table></div>`;

            // Premia suma — tabela z P1/P2/Różnicą (wartości policzone wyżej, przed bilansem).
            html += `<h4 style="margin:14px 0 4px 0;">💰 Premia suma — miesiąc ${miesiac}</h4>
            <div class="table-responsive"><table class="month-table">
                <tr><th>Premia uzyskana</th><th>P1</th><th>P2</th><th>Różnica</th></tr>
                <tr>
                    <td class="fin-suma" data-klucz="premiaUzyskana">${finKwota(premiaPrognozy)}</td>
                    <td class="fin-suma" data-klucz="premiaP1">${finKwota(premiaP1)}</td>
                    <td class="fin-suma" data-klucz="premiaP2">${finKwota(premiaP2)}</td>
                    <td class="${finKlasaWartosci(roznicaPremii)}"><strong class="fin-suma" data-klucz="roznicaPremii">${finKwota(roznicaPremii)}</strong></td>
                </tr>
            </table></div>`;

            html += `</div>`;
            if (Object.keys(domyslneMiesiaca).length > 0) domyslneMiesiecy.push({ miesiac, pracownicy: domyslneMiesiaca });
        });

        kontener.innerHTML = html;
        if (domyslneMiesiecy.length > 0) {
            const wynikiZapisow = await Promise.all(domyslneMiesiecy.map(m =>
                finZapiszDomyslneRozliczenie(rok, m.miesiac, m.pracownicy)
            ));
            if (wynikiZapisow.includes(false)) {
                alert('Nie udało się zapisać domyślnych podstaw/stawek rozliczenia. Sprawdź połączenie i odśwież widok.');
            }
        }
    } catch (e) {
        kontener.innerHTML = `<span class="error">Błąd ładowania rozliczenia: ${ucieczkaHtml(e.message)}</span>`;
    }
};

// Jedno źródło prawdy dla sum: przelicza rozliczenie miesiąca z AKTUALNYCH wartości
// pól DOM (nie z Firestore i nie z danych renderu) i podmienia tylko komórki wyników
// w miejscu — bez zapisu do bazy, bez przeładowania tabeli i bez utraty fokusu.
window.przeliczRozliczenie = function(miesiac) {
    const kontener = document.getElementById('finanse-rozliczenie-container');
    const wrapper = kontener && kontener.querySelector(`[data-miesiac-roz="${miesiac}"]`);
    if (!wrapper) return;
    const rok = wrapper.dataset.rok || '';
    const prowizjaPodstawowa = finLiczba(wrapper.dataset.prowizja);
    const premiaPrognozy = finLiczba(wrapper.dataset.premiaPrognozy);

    // 1. Wartości z pól DOM — clamp >= 0 (jak przy zapisie do Firestore), więc
    // ujemny wpis nigdy nie trafia do sum, a pusty = 0.
    const pracownicy = {};
    wrapper.querySelectorAll('input[data-uid][data-pole]').forEach(input => {
        const uid = input.dataset.uid;
        pracownicy[uid] = pracownicy[uid] || {};
        pracownicy[uid][input.dataset.pole] = Math.max(0, finLiczba(input.value));
    });

    // 2. Wiersze pracowników (Premia razem, Suma) — w miejscu.
    let sumaPodstawUop = 0, sumaP1Uop = 0, sumaP2Uop = 0, sumaPremiiUop = 0, sumaUop = 0;
    let sumaP1Uz = 0, sumaP2Uz = 0, sumaPremiiUz = 0, sumaUz = 0;
    wrapper.querySelectorAll('table[data-rodzaj]').forEach(tab => {
        const czyUz = tab.dataset.rodzaj === 'uz';
        tab.querySelectorAll('tr').forEach(wiersz => {
            const input = wiersz.querySelector('input[data-uid]');
            if (!input) return;
            const dane = pracownicy[input.dataset.uid] || {};
            const p1 = finLiczba(dane.p1);
            const p2 = finLiczba(dane.p2);
            const premia = p1 + p2;
            const wynagrodzenie = czyUz ? finLiczba(dane.stawka) * finLiczba(dane.godziny) : finLiczba(dane.podstawa);
            const suma = wynagrodzenie + premia;
            const premiaTd = wiersz.querySelector('.fin-w-premia');
            const sumaTd = wiersz.querySelector('.fin-w-suma');
            if (premiaTd) premiaTd.textContent = finKwota(premia);
            if (sumaTd) sumaTd.textContent = finKwota(suma);
            if (czyUz) {
                sumaP1Uz += p1; sumaP2Uz += p2; sumaPremiiUz += premia; sumaUz += suma;
            } else {
                sumaPodstawUop += wynagrodzenie;
                sumaP1Uop += p1; sumaP2Uop += p2; sumaPremiiUop += premia; sumaUop += suma;
            }
        });
    });

    // 3. Te same wzory co przy renderze.
    const premiaP1 = sumaP1Uop * FIN_KOSZTY_PRACODAWCY + sumaP1Uz;
    const premiaP2 = sumaP2Uop * FIN_KOSZTY_PRACODAWCY + sumaP2Uz;
    const roznicaPremii = premiaPrognozy - (premiaP1 + premiaP2);
    const uopZKosztami = sumaUop * FIN_KOSZTY_PRACODAWCY;
    const total = uopZKosztami + sumaUz;
    const wynagrodzeniaBezPremii = (sumaUop - sumaPremiiUop) * FIN_KOSZTY_PRACODAWCY + (sumaUz - sumaPremiiUz);
    const bilans = (prowizjaPodstawowa + premiaPrognozy) - (wynagrodzeniaBezPremii + premiaP1 + premiaP2);

    // 4. Podmiana komórek w miejscu.
    const wartosci = {
        podstawaUop: sumaPodstawUop,
        p1Uop: sumaP1Uop, p2Uop: sumaP2Uop, premiiUop: sumaPremiiUop, uop: sumaUop,
        p1Uz: sumaP1Uz, p2Uz: sumaP2Uz, premiiUz: sumaPremiiUz, uz: sumaUz,
        uopZKosztami, uzTotal: sumaUz, total, bilans,
        premiaUzyskana: premiaPrognozy, premiaP1, premiaP2, roznicaPremii
    };
    wrapper.querySelectorAll('.fin-suma[data-klucz]').forEach(el => {
        const v = wartosci[el.dataset.klucz];
        if (v === undefined) return;
        el.textContent = finKwota(v);
        const td = el.closest('td');
        if (td && (el.dataset.klucz === 'bilans' || el.dataset.klucz === 'roznicaPremii')) {
            td.className = finKlasaWartosci(v);
        }
    });

    const naglowek = wrapper.querySelector('.fin-naglowek-bilans');
    if (naglowek) naglowek.textContent = `Miesiąc ${miesiac} / ${rok} — bilans ${finKwota(bilans)} zł`;
};

// Normalizacja pola przy `change`/Enter: ujemny wpis zamieniany na 0 w samym polu
// (zapis i przeliczenie używają tej samej wartości — UI nie pokazuje wyniku z minusem).
window.finNormalizujPole = function(wartosc) {
    return finWartoscPola(Math.max(0, finLiczba(wartosc)));
};

window.zapiszFinanseRozliczenie = async function(miesiac, pracownikId, pole, wartosc) {
    const rok = finPobierzRok('finanse-roz-rok');
    const id = `${rok}-${finMiesiacStr(miesiac)}`;
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_ROZLICZENIE, id), {
            pracownicy: { [pracownikId]: { [pole]: Math.max(0, finLiczba(wartosc)) } }
        }, { merge: true });
        window.przeliczRozliczenie(miesiac);
    } catch (e) { alert('Błąd zapisu rozliczenia: ' + e.message); }
};

/* ---------- zakładka: analiza budżetu ---------- */

async function finPobierzBudzet(rok) {
    const snaps = await Promise.all(Array.from({ length: 12 }, (_, i) =>
        getDoc(doc(db, FIN_KOLEKCJA_BUDZET, `${rok}-${finMiesiacStr(i + 1)}`)).catch(() => null)
    ));
    return snaps.map(s => (s && s.exists() ? s.data() : {}));
}

// Kolumny budżetu są ustawieniem rocznym — zapisują się w tym samym zbiorze co miesiące,
// pod dokumentem "${rok}-kolumny", żeby nie potrzebować nowej kolekcji.
function finDomyslneKolumnyBudzetu() {
    return {
        przychody: [{ key: 'przychod', nazwa: 'Przychód (prowizja)' }],
        koszty: FIN_KOSZTY.map(k => ({ key: k.key, nazwa: k.nazwa }))
    };
}

async function finPobierzKolumnyBudzetu(rok) {
    const domyslne = finDomyslneKolumnyBudzetu();
    const snap = await getDoc(doc(db, FIN_KOLEKCJA_BUDZET, `${rok}-${FIN_KOLUMNY_BUDZETU}`)).catch(() => null);
    if (!snap || !snap.exists()) return domyslne;
    const dane = snap.data() || {};
    const oczysc = (lista, domyslna) => {
        if (!Array.isArray(lista)) return domyslna;
        return lista.filter(k => k && typeof k.key === 'string' && /^[A-Za-z0-9_]+$/.test(k.key)
            && typeof k.nazwa === 'string' && k.nazwa.trim())
            .map(k => ({ key: k.key, nazwa: k.nazwa.slice(0, 40) }));
    };
    return {
        przychody: oczysc(dane.przychody, domyslne.przychody),
        koszty: oczysc(dane.koszty, domyslne.koszty)
    };
}

async function finZapiszKolumnyBudzetu(rok, kolumny) {
    await setDoc(doc(db, FIN_KOLEKCJA_BUDZET, `${rok}-${FIN_KOLUMNY_BUDZETU}`), {
        przychody: kolumny.przychody,
        koszty: kolumny.koszty
    });
}

// Starsze dane trzymały przychód jako liczbę w polu `przychod`; nowe kolumny w mapie `przychody`.
function finPrzychodZBudzetu(dane, klucz) {
    if (dane.przychody && dane.przychody[klucz] != null) return finLiczba(dane.przychody[klucz]);
    if (klucz === 'przychod' && dane.przychod != null) return finLiczba(dane.przychod);
    return 0;
}

function finChipKolumny(k, rodzaj) {
    const nazwa = ucieczkaHtml(k.nazwa);
    const klucz = ucieczkaJs(k.key);
    return `<span class="fin-kolumny-chip fin-chip-${rodzaj}">
        <span>${nazwa}</span>
        <button type="button" title="Przesuń w lewo" aria-label="Przesuń ${nazwa} w lewo"
            onclick="window.finPrzesunKolumny('${klucz}',-1)">‹</button>
        <button type="button" title="Przesuń w prawo" aria-label="Przesuń ${nazwa} w prawo"
            onclick="window.finPrzesunKolumny('${klucz}',1)">›</button>
        <button type="button" title="Usuń kolumnę" aria-label="Usuń kolumnę ${nazwa}"
            onclick="window.finUsunKolumny('${klucz}')"><svg class="bi" aria-hidden="true"><use href="#bi-close"/></svg></button>
    </span>`;
}

window.finDodajKolumny = async function(rodzaj, nazwaPodana) {
    const nazwa = String(nazwaPodana || '').trim().slice(0, 40);
    if (!nazwa) { alert('Wpisz nazwę kolumny.'); return; }
    const rok = finPobierzRok('finanse-bud-rok');
    try {
        const kolumny = await finPobierzKolumnyBudzetu(rok);
        const klucz = (rodzaj === 'przychody' ? 'p_' : 'k_') + Date.now().toString(36);
        kolumny[rodzaj].push({ key: klucz, nazwa });
        await finZapiszKolumnyBudzetu(rok, kolumny);
        await window.zaladujFinanseBudzet();
    } catch (e) { alert('Błąd zapisu kolumn: ' + e.message); }
};

window.otworzModalFinKolumny = function() {
    const modal = document.getElementById('modal-fin-kolumny');
    if (!modal) return;
    document.getElementById('fin-nowa-nazwa').value = '';
    document.getElementById('fin-nowa-rodzaj').value = 'przychody';
    modal.classList.remove('hidden');
    document.getElementById('fin-nowa-nazwa').focus();
};

window.zamknijModalFinKolumny = function() {
    document.getElementById('modal-fin-kolumny')?.classList.add('hidden');
};

window.zapiszModalFinKolumny = async function() {
    const nazwa = document.getElementById('fin-nowa-nazwa').value;
    const rodzaj = document.getElementById('fin-nowa-rodzaj').value === 'koszty' ? 'koszty' : 'przychody';
    window.zamknijModalFinKolumny();
    await window.finDodajKolumny(rodzaj, nazwa);
};

window.finUsunKolumny = async function(klucz) {
    const rok = finPobierzRok('finanse-bud-rok');
    const kolumny = await finPobierzKolumnyBudzetu(rok);
    const kolumna = [...kolumny.przychody, ...kolumny.koszty].find(k => k.key === klucz);
    if (!kolumna || !confirm(`Usunąć kolumnę „${kolumna.nazwa}”? Wpisane kwoty zostaną ukryte.`)) return;
    kolumny.przychody = kolumny.przychody.filter(k => k.key !== klucz);
    kolumny.koszty = kolumny.koszty.filter(k => k.key !== klucz);
    try {
        await finZapiszKolumnyBudzetu(rok, kolumny);
        await window.zaladujFinanseBudzet();
    } catch (e) { alert('Błąd usunięcia kolumny: ' + e.message); }
};

window.finPrzesunKolumny = async function(klucz, kierunek) {
    const rok = finPobierzRok('finanse-bud-rok');
    const kolumny = await finPobierzKolumnyBudzetu(rok);
    ['przychody', 'koszty'].forEach(rodzaj => {
        const i = kolumny[rodzaj].findIndex(k => k.key === klucz);
        if (i < 0) return;
        const j = i + kierunek;
        if (j < 0 || j >= kolumny[rodzaj].length) return;
        const tmp = kolumny[rodzaj][i];
        kolumny[rodzaj][i] = kolumny[rodzaj][j];
        kolumny[rodzaj][j] = tmp;
    });
    try {
        await finZapiszKolumnyBudzetu(rok, kolumny);
        await window.zaladujFinanseBudzet();
    } catch (e) { alert('Błąd zmiany kolejności kolumn: ' + e.message); }
};

// Kliknięcie pola kosztu oznacza je jako poniesione — zielone tło zostaje w bazie.
window.finOznaczOplacone = async function(miesiac, klucz, input) {
    const td = input && input.closest('td');
    if (!td) return;
    const now = !td.classList.contains('fin-zaplacone');
    td.classList.toggle('fin-zaplacone', now);
    input.title = now ? 'Koszt poniesiony — kliknij, aby cofnąć' : 'Kliknij, aby oznaczyć jako poniesiony';
    const rok = finPobierzRok('finanse-bud-rok');
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_BUDZET, `${rok}-${finMiesiacStr(miesiac)}`), {
            oplacone: { [klucz]: now }
        }, { merge: true });
    } catch (e) {
        td.classList.toggle('fin-zaplacone', !now);
        alert('Błąd zapisu oznaczenia kosztu: ' + e.message);
    }
};

window.zaladujFinanseBudzet = async function() {
    const kontener = document.getElementById('finanse-budzet-container');
    if (!kontener) return;
    const rok = finPobierzRok('finanse-bud-rok');
    const okres = finPobierzOkres('finanse-bud');
    kontener.innerHTML = szkieletListy();
    try {
        const [dane, kolumny] = await Promise.all([
            finPobierzBudzet(rok),
            finPobierzKolumnyBudzetu(rok)
        ]);
        const przychody = kolumny.przychody;
        const koszty = kolumny.koszty;
        const sumyPrzychodow = {}, sumyKosztow = {};
        przychody.forEach(k => { sumyPrzychodow[k.key] = 0; });
        koszty.forEach(k => { sumyKosztow[k.key] = 0; });
        let przychodRocznie = 0, kosztyRocznie = 0, zostajeRocznie = 0;

        let html = `<div class="finanse-panel">
            <div class="finanse-panel-title">💰 Budżet ${rok} — ${okres.etykieta}</div>
            <p class="text-muted" style="margin:0;">Przychód i koszty wpisuje administrator. „Zostaje" to przychód minus suma kosztów.
            Kliknięcie pola kosztu oznacza je jako poniesione — pole dostaje zielone tło.</p>
        </div>`;

        html += `<details class="finanse-panel finanse-collapsible">
            <summary><svg class="bi ti-inline" aria-hidden="true"><use href="#bi-edit"/></svg>Ustawienia kolumn <span class="text-muted">(kliknij, aby rozwinąć)</span></summary>
            <div class="fin-kolumny-edytor" role="group" aria-label="Dodawanie kolumn">
                <button type="button" class="btn-info btn-sm" onclick="window.otworzModalFinKolumny()"><svg class="bi" aria-hidden="true"><use href="#bi-plus"/></svg>Dodaj kolumnę</button>
            </div>
            <div class="fin-kolumny-edytor" role="group" aria-label="Kolejność i usuwanie kolumn">
                ${przychody.map(k => finChipKolumny(k, 'przychod')).join('')}
                ${koszty.map(k => finChipKolumny(k, 'koszt')).join('')}
            </div>
        </details>`;

        html += `<div class="table-responsive fin-budzet-scroll"><table class="month-table fin-budzet-tabela" data-fin-budzet>
            <thead><tr><th>M-c</th>
            ${przychody.map(k => `<th class="fin-kol-przychod" data-klucz="${ucieczkaHtml(k.key)}">${ucieczkaHtml(k.nazwa)}</th>`).join('')}
            ${koszty.map(k => `<th class="fin-kol-koszt" data-klucz="${ucieczkaHtml(k.key)}">${ucieczkaHtml(k.nazwa)}</th>`).join('')}
            <th>Koszty razem</th><th>Zostaje</th><th>% kosztów</th></tr></thead>`;
        for (const m of okres.miesiace) {
            const d = dane[m - 1] || {};
            const wartosciKosztow = d.koszty || {};
            const oplacone = d.oplacone || {};
            let przychodMiesiac = 0, kosztyMiesiac = 0;
            przychody.forEach(k => {
                const wartosc = finPrzychodZBudzetu(d, k.key);
                sumyPrzychodow[k.key] += wartosc;
                przychodMiesiac += wartosc;
            });
            koszty.forEach(k => {
                const wartosc = finLiczba(wartosciKosztow[k.key]);
                sumyKosztow[k.key] += wartosc;
                kosztyMiesiac += wartosc;
            });
            const zostaje = przychodMiesiac - kosztyMiesiac;
            przychodRocznie += przychodMiesiac;
            kosztyRocznie += kosztyMiesiac;
            zostajeRocznie += zostaje;
            html += `<tr>
                <td><strong>${m}</strong></td>
                ${przychody.map(k => `<td class="fin-kol-przychod"><input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" class="compact-input" value="${finWartoscPola(finPrzychodZBudzetu(d, k.key))}"
                    data-fin-budzet-input data-miesiac="${m}" data-klucz="${ucieczkaHtml(k.key)}" data-rodzaj="przychod"
                    oninput="window.przeliczBudzet()"
                    onchange="this.value=window.finNormalizujPole(this.value);window.zapiszFinanseBudzet(${m},'${ucieczkaJs(k.key)}',this.value,'przychod')"
                    onkeydown="if(event.key==='Enter'){event.preventDefault();this.value=window.finNormalizujPole(this.value);window.zapiszFinanseBudzet(${m},'${ucieczkaJs(k.key)}',this.value,'przychod');}"
                    aria-label="${ucieczkaHtml(k.nazwa)} — miesiąc ${m}"></td>`).join('')}
                ${koszty.map(k => `<td class="fin-kol-koszt ${oplacone[k.key] ? 'fin-zaplacone' : ''}"><input type="text" inputmode="decimal" onfocus="this.select()" step="0.01" class="compact-input" value="${finWartoscPola(wartosciKosztow[k.key])}"
                    data-fin-budzet-input data-miesiac="${m}" data-klucz="${ucieczkaHtml(k.key)}" data-rodzaj="koszt"
                    oninput="window.przeliczBudzet()"
                    onchange="this.value=window.finNormalizujPole(this.value);window.zapiszFinanseBudzet(${m},'${ucieczkaJs(k.key)}',this.value,'koszt')"
                    onkeydown="if(event.key==='Enter'){event.preventDefault();this.value=window.finNormalizujPole(this.value);window.zapiszFinanseBudzet(${m},'${ucieczkaJs(k.key)}',this.value,'koszt');}"
                    onclick="window.finOznaczOplacone(${m},'${ucieczkaJs(k.key)}',this)"
                    title="${oplacone[k.key] ? 'Koszt poniesiony — kliknij, aby cofnąć' : 'Kliknij, aby oznaczyć jako poniesiony'}"
                    aria-label="${ucieczkaHtml(k.nazwa)} — miesiąc ${m}; kliknij, aby oznaczyć jako poniesiony"></td>`).join('')}
                <td data-wynik="kosztyRazem:${m}">${finKwota(kosztyMiesiac)}</td>
                <td class="${finKlasaWartosci(zostaje)}" data-klasa-wartosci="1"><strong data-wynik="zostaje:${m}">${finKwota(zostaje)}</strong></td>
                <td data-wynik="procent:${m}">${przychodMiesiac > 0 ? finProcent(kosztyMiesiac / przychodMiesiac * 100) : '—'}</td>
            </tr>`;
        }
        html += `<tr class="sum-row">
            <td>${okres.etykieta}</td>
            ${przychody.map(k => `<td class="fin-kol-przychod" data-wynik="suma:przychod:${ucieczkaHtml(k.key)}">${finKwota(sumyPrzychodow[k.key])}</td>`).join('')}
            ${koszty.map(k => `<td class="fin-kol-koszt" data-wynik="suma:koszt:${ucieczkaHtml(k.key)}">${finKwota(sumyKosztow[k.key])}</td>`).join('')}
            <td data-wynik="sumaKosztow">${finKwota(kosztyRocznie)}</td>
            <td class="${finKlasaWartosci(zostajeRocznie)}" data-klasa-wartosci="1" data-wynik="sumaZostaje">${finKwota(zostajeRocznie)}</td>
            <td data-wynik="sumaProcent">${przychodRocznie > 0 ? finProcent(kosztyRocznie / przychodRocznie * 100) : '—'}</td>
        </tr></table></div>`;

        html += `<h4 style="margin:18px 0 4px 0;">📊 Struktura kosztów — analiza procentowa</h4>
        <div class="table-responsive fin-budzet-scroll"><table class="month-table fin-budzet-tabela" data-fin-budzet>
            <thead><tr><th>Kategoria kosztów</th><th>Suma roczna</th><th>% przychodu</th></tr></thead>
            ${koszty.map(k => `<tr><td style="text-align:left;" class="fin-kol-koszt">${ucieczkaHtml(k.nazwa)}</td>
                <td data-wynik="struktura:${ucieczkaHtml(k.key)}">${finKwota(sumyKosztow[k.key])}</td>
                <td data-wynik="strukturaProcent:${ucieczkaHtml(k.key)}">${przychodRocznie > 0 ? finProcent(sumyKosztow[k.key] / przychodRocznie * 100) : '—'}</td></tr>`).join('')}
            <tr class="sum-row"><td>Zostaje</td><td class="${finKlasaWartosci(zostajeRocznie)}" data-klasa-wartosci="1" data-wynik="strukturaZostaje">${finKwota(zostajeRocznie)}</td>
                <td data-wynik="strukturaZostajeProcent">${przychodRocznie > 0 ? finProcent(zostajeRocznie / przychodRocznie * 100) : '—'}</td></tr>
        </table></div>`;

        kontener.innerHTML = html;
    } catch (e) {
        kontener.innerHTML = `<span class="error">Błąd ładowania budżetu: ${ucieczkaHtml(e.message)}</span>`;
    }
};

// Jedno źródło prawdy dla „Analizy budżetu": czyta AKTUALNE wartości pól DOM z clampem
// >= 0 (tak jak zapis do Firestore) i podmienia wyniki w miejscu — bez zapisu przy wpisywaniu,
// bez przeładowania tabeli i bez utraty fokusu. Te same wzory co przy renderze.
window.przeliczBudzet = function() {
    const kontener = document.getElementById('finanse-budzet-container');
    const tabela = kontener && kontener.querySelector('table[data-fin-budzet]');
    if (!tabela) return;
    const klucze = {
        przychod: Array.from(tabela.querySelectorAll('thead th.fin-kol-przychod[data-klucz]')).map(th => th.dataset.klucz),
        koszt: Array.from(tabela.querySelectorAll('thead th.fin-kol-koszt[data-klucz]')).map(th => th.dataset.klucz)
    };

    // Wartości z pól: ujemny wpis = 0, pusty = 0 — UI nie pokazuje wyniku sprzecznego z zapisem.
    const wiersze = {};
    kontener.querySelectorAll('input[data-fin-budzet-input]').forEach(input => {
        const m = input.dataset.miesiac;
        const rodzaj = input.dataset.rodzaj;
        const daneWiersza = wiersze[m] = wiersze[m] || {};
        daneWiersza[rodzaj] = daneWiersza[rodzaj] || {};
        daneWiersza[rodzaj][input.dataset.klucz] = Math.max(0, finLiczba(input.value));
    });

    const sumy = { przychod: {}, koszt: {} };
    ['przychod', 'koszt'].forEach(rodzaj => klucze[rodzaj].forEach(k => { sumy[rodzaj][k] = 0; }));
    const wartosci = {};
    let przychodRocznie = 0, kosztyRocznie = 0, zostajeRocznie = 0;

    Object.keys(wiersze).forEach(m => {
        const daneWiersza = wiersze[m];
        let przychodMiesiac = 0, kosztyMiesiac = 0;
        ['przychod', 'koszt'].forEach(rodzaj => {
            klucze[rodzaj].forEach(k => {
                const wartosc = finLiczba((daneWiersza[rodzaj] || {})[k]);
                sumy[rodzaj][k] += wartosc;
                if (rodzaj === 'przychod') przychodMiesiac += wartosc;
                else kosztyMiesiac += wartosc;
            });
        });
        const zostaje = przychodMiesiac - kosztyMiesiac;
        przychodRocznie += przychodMiesiac;
        kosztyRocznie += kosztyMiesiac;
        zostajeRocznie += zostaje;
        wartosci[`kosztyRazem:${m}`] = kosztyMiesiac;
        wartosci[`zostaje:${m}`] = zostaje;
        wartosci[`procent:${m}`] = przychodMiesiac > 0 ? finProcent(kosztyMiesiac / przychodMiesiac * 100) : '—';
    });

    klucze.przychod.forEach(k => { wartosci[`suma:przychod:${k}`] = sumy.przychod[k]; });
    klucze.koszt.forEach(k => {
        wartosci[`suma:koszt:${k}`] = sumy.koszt[k];
        wartosci[`struktura:${k}`] = sumy.koszt[k];
        wartosci[`strukturaProcent:${k}`] = przychodRocznie > 0 ? finProcent(sumy.koszt[k] / przychodRocznie * 100) : '—';
    });
    wartosci.sumaKosztow = kosztyRocznie;
    wartosci.sumaZostaje = zostajeRocznie;
    wartosci.sumaProcent = przychodRocznie > 0 ? finProcent(kosztyRocznie / przychodRocznie * 100) : '—';
    wartosci.strukturaZostaje = zostajeRocznie;
    wartosci.strukturaZostajeProcent = przychodRocznie > 0 ? finProcent(zostajeRocznie / przychodRocznie * 100) : '—';

    kontener.querySelectorAll('[data-wynik]').forEach(el => {
        const wartosc = wartosci[el.dataset.wynik];
        if (wartosc === undefined) return;
        el.textContent = typeof wartosc === 'string' ? wartosc : finKwota(wartosc);
        const td = el.closest('td');
        if (td && td.dataset.klasaWartosci) {
            td.classList.remove('val-green', 'val-red');
            td.classList.add(finKlasaWartosci(wartosc));
        }
    });
};

window.zapiszFinanseBudzet = async function(miesiac, pole, wartosc, rodzaj) {
    const rok = finPobierzRok('finanse-bud-rok');
    const liczba = Math.max(0, finLiczba(wartosc));
    const dane = rodzaj === 'przychod' ? { przychody: { [pole]: liczba } } : { koszty: { [pole]: liczba } };
    try {
        await setDoc(doc(db, FIN_KOLEKCJA_BUDZET, `${rok}-${finMiesiacStr(miesiac)}`), dane, { merge: true });
        window.przeliczBudzet();
    } catch (e) { alert('Błąd zapisu budżetu: ' + e.message); }
};

/* ---------- nawigacja po zakładkach ---------- */

window.przelaczTabFinanse = function(tab) {
    finanseTab = tab;
    ['prognoza', 'rozliczenie', 'budzet'].forEach(nazwa => {
        document.getElementById(`finanse-view-${nazwa}`)?.classList.toggle('hidden', nazwa !== tab);
        document.getElementById(`finanse-tab-${nazwa}`)?.classList.toggle('active', nazwa === tab);
    });
    if (tab === 'prognoza') window.zaladujFinansePrognoza();
    else if (tab === 'rozliczenie') window.zaladujFinanseRozliczenie();
    else window.zaladujFinanseBudzet();
};

document.addEventListener('DOMContentLoaded', () => {
    const teraz = new Date();
    const miesiacBiezacy = teraz.getMonth() + 1;
    const rokBiezacy = teraz.getFullYear();

    [
        ['finanse', 'zmienOkresFinanse', 'zaladujFinansePrognoza'],
        ['finanse-roz', 'zmienOkresFinanseRozliczenie', 'zaladujFinanseRozliczenie'],
        ['finanse-bud', 'zmienOkresFinanseBudzet', 'zaladujFinanseBudzet']
    ].forEach(([prefix, zmien, reload]) => finWbudujKontrolkiOkresu(prefix, zmien, reload));

    const ustaw = (id, wartosc) => { const el = document.getElementById(id); if (el) el.value = String(wartosc); };
    ['finanse', 'finanse-roz', 'finanse-bud'].forEach(prefix => {
        ustaw(`${prefix}-okres-miesiac`, miesiacBiezacy);
        ustaw(`${prefix}-okres-kwartal`, Math.ceil(miesiacBiezacy / 3));
        ustaw(`${prefix}-okres-od`, 1);
        ustaw(`${prefix}-okres-do`, miesiacBiezacy);
        ustaw(`${prefix}-rok`, rokBiezacy);
    });

    // Zakładka „Analiza budżetu” — domyślnie cały bieżący rok (1 stycznia – 31 grudnia).
    const okresBudzetu = document.getElementById('finanse-bud-okres');
    if (okresBudzetu) {
        okresBudzetu.value = 'rok';
        ['miesiac', 'kwartal', 'oddo'].forEach(nazwa => {
            document.getElementById(`finanse-bud-okres-${nazwa}-wrap`)?.classList.add('hidden');
        });
    }
});
