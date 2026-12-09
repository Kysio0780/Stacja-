'use strict';
// Moduł Statystyki i czyszczenie danych (admin).

/* ==================== STATYSTYKI I CZYSZCZENIE ==================== */

let daneWykresowSprzedazy = [];
let planyDzienneStat = { kawa: 0, hd: 0, sklep: 0 };

// Kolor średniej: zielona dla najlepszej, czerwona dla najgorszej w zestawieniu.
function klasaSredniejExtremum(wartosci, wartosc) {
    if (!wartosci.length) return 'text-muted';
    const min = Math.min(...wartosci);
    const max = Math.max(...wartosci);
    if (min === max) return 'text-muted';
    if (wartosc === max) return 'val-green';
    if (wartosc === min) return 'val-red';
    return 'text-muted';
}

function czyLiniaWidoczna(klucz, typ) {
    const pole = document.getElementById(`stat-wykres-${klucz}-${typ}`);
    return !pole || pole.checked;
}

function narysujLinieReferencyjna(ctx, y, kolor, przerywana, etykieta, pad, szer) {
    ctx.save();
    ctx.setLineDash(przerywana ? [5, 4] : []);
    ctx.strokeStyle = kolor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(szer - pad.r, y);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = kolor;
    ctx.font = '9px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillText(etykieta, szer - pad.r, y - 2);
}

function narysujWykresSprzedazy(canvasId, dane, klucz, kolor) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !dane.length) return;
    const dpr = window.devicePixelRatio || 1;
    const rodzic = canvas.parentElement;
    const szer = Math.max(260, (rodzic ? rodzic.clientWidth : 300) - 4);
    const wys = 180;
    canvas.width = Math.round(szer * dpr);
    canvas.height = Math.round(wys * dpr);
    canvas.style.width = szer + 'px';
    canvas.style.height = wys + 'px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, szer, wys);

    const pad = { l: 42, r: 8, t: 10, b: 24 };
    const plotW = szer - pad.l - pad.r;
    const plotH = wys - pad.t - pad.b;
    const wartosci = dane.map(d => Number(d[klucz]) || 0);
    const srednia = wartosci.reduce((a, b) => a + b, 0) / wartosci.length;
    const plan100 = Number(planyDzienneStat[klucz]) || 0;
    const plan68 = plan100 * 0.68;
    const maxWartosc = Math.max(1, ...wartosci, srednia, plan100 * 1.05);
    const yDla = (wartosc) => pad.t + plotH - plotH * (wartosc / maxWartosc);

    ctx.strokeStyle = '#cbd5e1';
    ctx.fillStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.font = '10px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= 4; i++) {
        const y = pad.t + plotH - (plotH * i / 4);
        ctx.beginPath();
        ctx.moveTo(pad.l, y);
        ctx.lineTo(szer - pad.r, y);
        ctx.stroke();
        ctx.fillText(Math.round(maxWartosc * i / 4).toString(), pad.l - 5, y);
    }

    if (czyLiniaWidoczna(klucz, 'srednia')) {
        narysujLinieReferencyjna(ctx, yDla(srednia), '#94a3b8', false, `średnia ${srednia.toFixed(2)}`, pad, szer);
    }
    if (plan100 > 0 && czyLiniaWidoczna(klucz, 'plan68')) {
        narysujLinieReferencyjna(ctx, yDla(plan68), '#16a34a', true, `68% planu ${plan68.toFixed(2)}`, pad, szer);
    }
    if (plan100 > 0 && czyLiniaWidoczna(klucz, 'plan100')) {
        narysujLinieReferencyjna(ctx, yDla(plan100), '#16a34a', false, `100% planu ${plan100.toFixed(2)}`, pad, szer);
    }

    const punkty = dane.map((d, idx) => ({
        x: pad.l + (dane.length === 1 ? plotW / 2 : plotW * idx / (dane.length - 1)),
        y: yDla(Number(d[klucz]) || 0),
        d
    }));

    ctx.strokeStyle = kolor;
    ctx.fillStyle = kolor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    punkty.forEach((p, idx) => { if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.stroke();
    punkty.forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
    });

    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const krok = Math.max(1, Math.ceil(dane.length / 8));
    punkty.forEach((p, idx) => {
        if (idx % krok === 0 || idx === punkty.length - 1) {
            ctx.fillText(String(p.d.dzien), p.x, wys - pad.b + 5);
        }
    });
}

function ustawDomyslneLinieWykresow() {
    ['kawa', 'hd', 'sklep'].forEach(klucz => {
        const srednia = document.getElementById(`stat-wykres-${klucz}-srednia`);
        const plan68 = document.getElementById(`stat-wykres-${klucz}-plan68`);
        const plan100 = document.getElementById(`stat-wykres-${klucz}-plan100`);
        if (srednia) srednia.checked = false;
        if (plan68) plan68.checked = false;
        if (plan100) plan100.checked = true;
    });
}

function narysujWykresySprzedazyStat() {
    const dane = daneWykresowSprzedazy.slice().sort((a, b) => String(a.data).localeCompare(String(b.data)));
    narysujWykresSprzedazy('stat-wykres-kawa', dane, 'kawa', '#b45309');
    narysujWykresSprzedazy('stat-wykres-hd', dane, 'hd', '#dc2626');
    narysujWykresSprzedazy('stat-wykres-sklep', dane, 'sklep', '#2563eb');
}
window.narysujWykresySprzedazyStat = narysujWykresySprzedazyStat;

function utworzMapePracownikowStat(lista) {
    const poId = new Map();
    const poNazwie = new Map();
    (lista || []).forEach(u => {
        poId.set(String(u.id), u);
        if (u.imie) poNazwie.set(u.imie, u);
        if (u.imieKrotkie) poNazwie.set(u.imieKrotkie, u);
    });
    return { poId, poNazwie };
}

function rozwiazIdPracownikaStat(nazwa, mapa) {
    if (!nazwa) return "";
    const klucz = String(nazwa);
    const u = mapa.poId.get(klucz)
        || mapa.poNazwie.get(klucz)
        || mapa.poNazwie.get(pobierzImieKrotkie(klucz));
    return u ? String(u.id) : `nazwa:${klucz}`;
}

function nazwaPracownikaStat(id, mapa) {
    const klucz = String(id || "");
    if (klucz.startsWith("nazwa:")) return klucz.slice(6);
    const u = mapa.poId.get(klucz);
    return u ? (u.imie || u.login || klucz) : (klucz || "Nieznany");
}

function pobierzOsobyRaportuStat(r, mapa) {
    if (Array.isArray(r.sprzedawcyIds) && r.sprzedawcyIds.length > 0) {
        // Identyfikatory mogą być UID albo — w starszych zapisach — imieniem i nazwiskiem.
        return [...new Set(r.sprzedawcyIds.filter(Boolean).map(id => rozwiazIdPracownikaStat(id, mapa)))];
    }
    if (Array.isArray(r.sprzedawcy) && r.sprzedawcy.length > 0) {
        return [...new Set(r.sprzedawcy.filter(Boolean).map(n => rozwiazIdPracownikaStat(n, mapa)))];
    }
    if (r.pracownik) return [rozwiazIdPracownikaStat(r.pracownik, mapa)];
    return [];
}

function normalizujDzien(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

window.pokazOpcjeStatystyk = () => {
    const panel = document.getElementById('statystyki-opcje-panel');
    if (panel && 'open' in panel) panel.open = true;
    else if (panel) panel.classList.remove('hidden');
};

window.toggleStatsCustomDates = () => {
    const typ = document.getElementById('stats-okres-typ').value;
    document.getElementById('stats-custom-dates-box').classList.toggle('hidden', typ !== 'custom');
};

window.przeliczIWygenerujStatystyki = async function() {
    const box = document.getElementById('statystyki-wynik-box');
    box.innerHTML = "Trwa przeliczanie i ładowanie danych...";

    const typOkresu = document.getElementById('stats-okres-typ').value;
    let odData, doData;
    const teraz = new Date();
    const rok = teraz.getFullYear();
    const miesiac = teraz.getMonth();

    if (typOkresu === 'biezacy') {
        odData = new Date(rok, miesiac, 1);
        doData = new Date(rok, miesiac + 1, 0);
    } else if (typOkresu === 'poprzedni') {
        odData = new Date(rok, miesiac - 1, 1);
        doData = new Date(rok, miesiac, 0);
    } else if (typOkresu === 'biezacy_kwartal') {
        const startMiesiacKwartalu = Math.floor(miesiac / 3) * 3;
        odData = new Date(rok, startMiesiacKwartalu, 1);
        doData = new Date(rok, startMiesiacKwartalu + 3, 0);
    } else if (typOkresu === 'poprzedni_kwartal') {
        const startMiesiacPoprzedniegoKwartalu = (Math.floor(miesiac / 3) - 1) * 3;
        odData = new Date(rok, startMiesiacPoprzedniegoKwartalu, 1);
        doData = new Date(rok, startMiesiacPoprzedniegoKwartalu + 3, 0);
    } else if (typOkresu === 'ten_rok') {
        odData = new Date(rok, 0, 1);
        doData = new Date(rok, 11, 31);
    } else if (typOkresu === '30dni') {
        odData = new Date(rok, miesiac, teraz.getDate() - 30);
        doData = new Date(rok, miesiac, teraz.getDate());
    } else if (typOkresu === 'custom') {
        const odStr = document.getElementById('stats-date-from').value;
        const doStr = document.getElementById('stats-date-to').value;

        // Opcjonalny zakres dat – jeśli nie wybrano, liczymy wszystkie dokumenty
        let odData, doData;
        if (odStr && doStr) {
          odData = pobierzDateDoObiektu(odStr);
          doData = pobierzDateDoObiektu(doStr);
          // Walidacja formatu daty tylko wtedy, gdy oba pola są wypełnione
          if (!odData || !doData) return alert("Nieprawidłowy format daty. Użyj pola wyboru daty.");
        } else {
          // Brak zakresu – liczymy wszystko
          odData = null;
          doData = null;
        }
        odData = normalizujDzien(odData);
        doData = normalizujDzien(doData);
        if (odData > doData) return alert("Data początkowa nie może być późniejsza niż data końcowa!");
    } else {
        return alert("Wybierz okres statystyk.");
    }

    const dOd = odData ? formatujDateLokalna(odData) : "";
    const dDo = doData ? formatujDateLokalna(doData) : "";
    const odZnacznik = odData ? odData.getTime() : -Infinity;
    const doZnacznik = doData ? doData.getTime() : Infinity;

    const czyDataWZakresie = (wartosc) => {
        const d = pobierzDateDoObiektu(wartosc);
        if (!d) return null;
        const t = normalizujDzien(d).getTime();
        return t >= odZnacznik && t <= doZnacznik;
    };

    try {
        const miesiacBiezacy = `${rok}-${String(miesiac + 1).padStart(2, '0')}`;
        const dniWMiesiacuBiezacym = new Date(rok, miesiac + 1, 0).getDate();
        const [raportySnap, pracownicyLista, planSnap] = await Promise.all([
            getDocs(collection(db, "sprzedaz")),
            pobierzListePracownikow(),
            getDoc(doc(db, "plany_miesieczne", miesiacBiezacy)).catch(() => null)
        ]);
        const mapaPracownikow = utworzMapePracownikowStat(pracownicyLista);
        const planBiezacy = planSnap && planSnap.exists() ? planSnap.data() : {};
        planyDzienneStat = {
            kawa: (Number(planBiezacy.kawa) || 0) / dniWMiesiacuBiezacym,
            hd: (Number(planBiezacy.hd) || 0) / dniWMiesiacuBiezacym,
            sklep: (Number(planBiezacy.sklep) || 0) / dniWMiesiacuBiezacym
        };

        const przefiltrowaneRaporty = [];
        raportySnap.forEach(d => {
            const r = d.data();
            const dataRaportu = r.data || d.id;
            const dt = pobierzDateDoObiektu(dataRaportu);
            if (!dt) return;
            const dzien = normalizujDzien(dt);
            if (dzien.getTime() >= odZnacznik && dzien.getTime() <= doZnacznik) {
                przefiltrowaneRaporty.push({ ...r, data: dataRaportu });
            }
        });

        const opisOsobRaportu = (r) => {
            const ids = pobierzOsobyRaportuStat(r, mapaPracownikow);
            if (ids.length > 0) return ids.map(id => nazwaPracownikaStat(id, mapaPracownikow)).join(', ');
            return 'Brak danych';
        };

        let htmlWynik = `<div style="display:flex; flex-direction:column; gap:14px;">
            <div style="background:var(--group-bg); padding:10px 14px; border-radius:var(--radius-sm); border:1px solid var(--border-color); font-weight:600;">📅 Wybrany okres: od ${ucieczkaHtml(formatujDateDoWyswietlenia(dOd))} do ${ucieczkaHtml(formatujDateDoWyswietlenia(dDo))}</div>`;

        let sekcjaSprzedaz = '', sekcjaPracownicy = '', sekcjaPlany = '', sekcjaSprzatanie = '';
        let sekcjaDniTygodnia = '', sekcjaMisje = '';

        if (document.getElementById('chk-stat-sprzedaz-ogolna').checked) {
            let sKawaW = 0, sHdW = 0, sSklepW = 0, sumaLaczna = 0;
            let najlepszyDzien = null, najgorszyDzien = null;
            daneWykresowSprzedazy = [];

            przefiltrowaneRaporty.forEach(r => {
                const kawa = Number(r.kawa?.wartosc) || 0;
                const hd = Number(r.hd?.wartosc) || 0;
                const sklep = Number(r.sklep?.wartosc) || 0;
                daneWykresowSprzedazy.push({
                    data: r.data,
                    dzien: Number(String(r.data).split('-')[2]) || 0,
                    kawa, hd, sklep
                });
                const sumaDnia = kawa + hd + sklep;
                const sprzedawcyDnia = opisOsobRaportu(r);

                sKawaW += kawa; sHdW += hd; sSklepW += sklep; sumaLaczna += sumaDnia;

                if (!najlepszyDzien || sumaDnia > najlepszyDzien.suma) najlepszyDzien = { data: r.data, suma: sumaDnia, sprzedawcy: sprzedawcyDnia };
                if (!najgorszyDzien || sumaDnia < najgorszyDzien.suma) najgorszyDzien = { data: r.data, suma: sumaDnia, sprzedawcy: sprzedawcyDnia };
            });

            const dniLiczba = przefiltrowaneRaporty.length || 1;
            const opcjeWykresu = (klucz) => `<div class="stat-wykres-opcje">
                <label><input type="checkbox" id="stat-wykres-${klucz}-srednia" onchange="window.narysujWykresySprzedazyStat()"> średnia</label>
                <label><input type="checkbox" id="stat-wykres-${klucz}-plan68" onchange="window.narysujWykresySprzedazyStat()"> 68% planu</label>
                <label><input type="checkbox" id="stat-wykres-${klucz}-plan100" checked onchange="window.narysujWykresySprzedazyStat()"> 100% planu</label>
            </div>`;
            sekcjaSprzedaz = `<div class="field-group" style="border-left:4px solid var(--primary);">
                <h4>📊 Sprzedaż Ogólna i Kategoriowa</h4>
                <div class="table-responsive"><table class="standard-table" style="text-align: left;">
                    <tr><th>Kategoria</th><th>Wynik</th></tr>
                    <tr><td><strong>Łączny obrót</strong></td><td>${sumaLaczna.toFixed(2)} zł (Dni: ${przefiltrowaneRaporty.length})</td></tr>
                    <tr><td><strong>Średnia dzienna</strong></td><td>${(sumaLaczna / dniLiczba).toFixed(2)} zł/dzień</td></tr>
                    <tr><td><strong>☕ Kawa</strong></td><td>${sKawaW.toFixed(2)} zł | Śr: ${(sKawaW/dniLiczba).toFixed(2)} zł/dzień</td></tr>
                    <tr><td><strong>🌭 HD</strong></td><td>${sHdW.toFixed(2)} zł | Śr: ${(sHdW/dniLiczba).toFixed(2)} zł/dzień</td></tr>
                    <tr><td><strong>🛒 Sklep</strong></td><td>${sSklepW.toFixed(2)} zł | Śr: ${(sSklepW/dniLiczba).toFixed(2)} zł/dzień</td></tr>
                </table></div>
                <div class="stat-wykresy">
                    <div class="stat-wykres-box"><h5 style="margin:6px 0 2px 0;">☕ Kawa</h5><canvas id="stat-wykres-kawa"></canvas>${opcjeWykresu('kawa')}</div>
                    <div class="stat-wykres-box"><h5 style="margin:6px 0 2px 0;">🌭 Hot-Dog</h5><canvas id="stat-wykres-hd"></canvas>${opcjeWykresu('hd')}</div>
                    <div class="stat-wykres-box"><h5 style="margin:6px 0 2px 0;">🛒 Sklep</h5><canvas id="stat-wykres-sklep"></canvas>${opcjeWykresu('sklep')}</div>
                </div>
                ${najlepszyDzien ? `<p style="margin:6px 0;" class="val-green">🌟 Najlepszy dzień: <strong>${ucieczkaHtml(formatujDateDoWyswietlenia(najlepszyDzien.data))}</strong> (${najlepszyDzien.suma.toFixed(2)} zł) — ${ucieczkaHtml(najlepszyDzien.sprzedawcy)}</p>` : ''}
                ${najgorszyDzien ? `<p style="margin:0;" class="val-red">🔻 Najgorszy dzień: <strong>${ucieczkaHtml(formatujDateDoWyswietlenia(najgorszyDzien.data))}</strong> (${najgorszyDzien.suma.toFixed(2)} zł) — ${ucieczkaHtml(najgorszyDzien.sprzedawcy)}</p>` : ''}
            </div>`;
        }

        if (document.getElementById('chk-stat-sprzedaz-pracownicy').checked) {
            const pracownicyWyniki = {};
            przefiltrowaneRaporty.forEach(r => {
                const osoby = pobierzOsobyRaportuStat(r, mapaPracownikow);
                const cnt = osoby.length;
                if (cnt > 0) {
                    const kawaUdzial = (Number(r.kawa?.wartosc) || 0) / cnt;
                    const hdUdzial = (Number(r.hd?.wartosc) || 0) / cnt;
                    const sklepUdzial = (Number(r.sklep?.wartosc) || 0) / cnt;
                    osoby.forEach(idOsoby => {
                        if (!pracownicyWyniki[idOsoby]) pracownicyWyniki[idOsoby] = { suma: 0, kawa: 0, hd: 0, sklep: 0, dni: 0 };
                        pracownicyWyniki[idOsoby].suma += kawaUdzial + hdUdzial + sklepUdzial;
                        pracownicyWyniki[idOsoby].kawa += kawaUdzial;
                        pracownicyWyniki[idOsoby].hd += hdUdzial;
                        pracownicyWyniki[idOsoby].sklep += sklepUdzial;
                        pracownicyWyniki[idOsoby].dni += 1;
                    });
                }
            });

            const sredniePracownikow = { kawa: [], hd: [], sklep: [] };
            Object.values(pracownicyWyniki).forEach(pw => {
                const liczbaZmian = Math.max(1, pw.dni);
                ['kawa', 'hd', 'sklep'].forEach(k => sredniePracownikow[k].push(pw[k] / liczbaZmian));
            });

            const pRows = Object.keys(pracownicyWyniki)
                .sort((a, b) => pracownicyWyniki[b].suma - pracownicyWyniki[a].suma)
                .map(idOsoby => {
                    const pw = pracownicyWyniki[idOsoby];
                    const liczbaZmian = Math.max(1, pw.dni);
                    const kolorSredniej = (klucz) => klasaSredniejExtremum(
                        sredniePracownikow[klucz], pw[klucz] / liczbaZmian
                    );
                    return `<tr>
                        <td><strong>${ucieczkaHtml(nazwaPracownikaStat(idOsoby, mapaPracownikow))}</strong></td>
                        <td>${pw.dni}</td>
                        <td>${pw.kawa.toFixed(2)} <span class="${kolorSredniej('kawa')}">(${(pw.kawa / liczbaZmian).toFixed(2)}/zm.)</span></td>
                        <td>${pw.hd.toFixed(2)} <span class="${kolorSredniej('hd')}">(${(pw.hd / liczbaZmian).toFixed(2)}/zm.)</span></td>
                        <td>${pw.sklep.toFixed(2)} <span class="${kolorSredniej('sklep')}">(${(pw.sklep / liczbaZmian).toFixed(2)}/zm.)</span></td>
                        <td><strong>${pw.suma.toFixed(2)}</strong> <span class="text-muted">(${(pw.suma / liczbaZmian).toFixed(2)}/zm.)</span></td>
                    </tr>`;
                }).join('');

            sekcjaPracownicy = `<div class="field-group" style="border-left:4px solid var(--success);">
                <h4>👥 Sprzedaż na pracowników (Proporcjonalnie)</h4>
                ${pRows ? `<div class="table-responsive"><table class="standard-table"><tr><th>Pracownik</th><th>Dni</th><th>Kawa</th><th>HD</th><th>Sklep</th><th>Suma</th></tr>${pRows}</table></div>` : pustyStan('i-users', 'Brak danych sprzedażowych', 'W wybranym okresie nie ma raportów pracowników.')}
                <p class="text-muted" style="font-size:0.82em; margin:6px 0 0 0;">W nawiasie średnia na zmianę (wartość / liczba dni z raportem). <span class="val-green">Zielona</span> — najlepsza średnia w kategorii, <span class="val-red">czerwona</span> — najgorsza.</p>
            </div>`;
        }

        if (document.getElementById('chk-stat-plany').checked) {
            const miesiaceWZakresie = [];
            let [curRok, curMies] = dOd.slice(0, 7).split('-').map(Number);
            const [endRok, endMies] = dDo.slice(0, 7).split('-').map(Number);

            while (curRok < endRok || (curRok === endRok && curMies <= endMies)) {
                miesiaceWZakresie.push(`${curRok}-${String(curMies).padStart(2, '0')}`);
                curMies++;
                if (curMies > 12) { curMies = 1; curRok++; }
            }

            const planyDocs = await Promise.all(miesiaceWZakresie.map(mk => getDoc(doc(db, "plany_miesieczne", mk))));
            const plany = { kawa: 0, hd: 0, sklep: 0 };
            planyDocs.forEach(pd => {
                if (pd.exists()) {
                    const dataP = pd.data();
                    plany.kawa += Math.max(0, Number(dataP.kawa) || 0);
                    plany.hd += Math.max(0, Number(dataP.hd) || 0);
                    plany.sklep += Math.max(0, Number(dataP.sklep) || 0);
                }
            });

            let sKawaW = 0, sHdW = 0, sSklepW = 0;
            let ostatniaDataRaportu = null;

            przefiltrowaneRaporty.forEach(r => {
                sKawaW += Number(r.kawa?.wartosc) || 0;
                sHdW += Number(r.hd?.wartosc) || 0;
                sSklepW += Number(r.sklep?.wartosc) || 0;
                const dtR = pobierzDateDoObiektu(r.data);
                if (dtR && (!ostatniaDataRaportu || dtR > ostatniaDataRaportu)) ostatniaDataRaportu = dtR;
            });

            const dniWOkresie = Math.max(1, Math.round((doData - odData) / (1000 * 60 * 60 * 24)) + 1);

            let przepracowaneDni = 0;
            if (ostatniaDataRaportu) {
                przepracowaneDni = Math.min(
                    dniWOkresie,
                    Math.max(0, Math.round((normalizujDzien(ostatniaDataRaportu) - odData) / (1000 * 60 * 60 * 24)) + 1)
                );
            }

            const ptProporcja = przepracowaneDni / dniWOkresie;
            const etykietaOkresuPlanu = miesiaceWZakresie.length === 1
                ? miesiaceWZakresie[0]
                : `${miesiaceWZakresie[0]} – ${miesiaceWZakresie[miesiaceWZakresie.length - 1]}`;

            const rowPlan = (nazwa, wyk, plan) => {
                const planLiczba = Math.max(0, Number(plan) || 0);
                const planProp = planLiczba * ptProporcja;
                const diff100 = wyk - planLiczba;
                const diffProp = wyk - planProp;
                const p100 = planLiczba > 0 ? (wyk / planLiczba) * 100 : 0;
                const pProp = planProp > 0 ? (wyk / planProp) * 100 : 0;
                return `<tr>
                    <td><strong>${nazwa}</strong></td>
                    <td>${wyk.toFixed(2)}</td>
                    <td>${planLiczba.toFixed(2)}</td>
                    <td class="${p100>=100?'val-green':'val-red'}">${p100.toFixed(1)}%</td>
                    <td class="${diff100>=0?'val-green':'val-red'}">${diff100.toFixed(2)}</td>
                    <td>${planProp.toFixed(2)}</td>
                    <td class="${pProp>=100?'val-green':'val-red'}">${pProp.toFixed(1)}%</td>
                    <td class="${diffProp>=0?'val-green':'val-red'}">${diffProp.toFixed(2)}</td>
                </tr>`;
            };

            sekcjaPlany = `<div class="field-group" style="border-left:4px solid var(--info);">
                <h4>🎯 Realizacja Planów (${etykietaOkresuPlanu})</h4>
                <p class="text-muted">Proporcja wg ostatniego raportu: Dzień ${przepracowaneDni} z ${dniWOkresie} (${(ptProporcja*100).toFixed(1)}%)</p>
                <div class="table-responsive"><table class="standard-table">
                    <tr><th>Kategoria</th><th>Wykonano</th><th>Plan</th><th>% Planu</th><th>Różn.</th><th>Plan prop.</th><th>% Prop.</th><th>Różn. prop.</th></tr>
                    ${rowPlan('☕ KAWA', sKawaW, plany.kawa || 0)}
                    ${rowPlan('🌭 HD', sHdW, plany.hd || 0)}
                    ${rowPlan('🛒 SKLEP', sSklepW, plany.sklep || 0)}
                </table></div>
            </div>`;
        }

        if (document.getElementById('chk-stat-sprzatanie').checked) {
            const sprzatanieSnap = await getDocs(collection(db, "sprzatanie"));
            let wykonaneRazem = 0, czerstwoRazem = 0, niewykonaneRazem = 0; // Usunięto śliczno: zresetowaneAdmin
            const pracownicySprzatanie = {};
            const czyMiesiacDokumentuWZakresie = (docId) => {
                const mPart = String(docId).slice(0, 7);
                if (!/^\d{4}-\d{2}$/.test(mPart)) return false;
                return mPart >= dOd.slice(0, 7) && mPart <= dDo.slice(0, 7);
            };

            sprzatanieSnap.forEach(docS => {
                const polki = docS.data().półki || {};
                Object.values(polki).forEach(p => {
                    if (!p || typeof p !== 'object') return;

                    // Sprawdzenie daty dokumentu – filtrowanie podle wybranego okresu
                    const dataWpisu = p.dataSprawdzenia || p.data || null;
                    const wZakresie = dataWpisu
                        ? (odData && doData ? czyDataWZakresie(dataWpisu) : true)
                        : (odData && doData ? false : true);
                    if (!wZakresie) return;

                    // Pobieranie stanów pola (domyślnie false jeśli brakuje)
                    const czystosc = p.czystosc === true;
                    const daty = p.daty === true;
                    const planogram = p.planogram === true;

                    // Liczenie: wszystkie trzy pola = Wykonane
                    const wszystkieZawarte = czystosc && daty && planogram;

                    if (wszystkieZawarte) {
                        // Pobieranie ID pracownika z wpisu
                        const idOsoby = p.pracownikId
                            ? String(p.pracownikId)
                            : (p.podpis ? `nazwa:${p.podpis}` : "");

                        if (!idOsoby) return;

                        // Inkrementacja licznika dla pracownika
                        if (!pracownicySprzatanie[idOsoby]) {
                            pracownicySprzatanie[idOsoby] = 0;
                        }
                        pracownicySprzatanie[idOsoby]++;
                    }
                });
            });

            const spRows = Object.keys(pracownicySprzatanie)
                .sort((a, b) => pracownicySprzatanie[b] - pracownicySprzatanie[a])
                .map(idOsoby =>
                    `<tr><td><strong>${ucieczkaHtml(nazwaPracownikaStat(idOsoby, mapaPracownikow))}</strong></td><td>✔ ${pracownicySprzatanie[idOsoby]}</td></tr>`
                ).join('');

            sekcjaSprzatanie = `<div class="field-group" style="border-left:4px solid var(--warning);">
                <h4>🧹 Kontrola Czystości i Półek</h4>
                <p style="margin:4px 0;">
                    <strong>Posortowane po liczbie wykonanych półek (malejąco):</strong>
                </p>
                ${spRows ? `<div class="table-responsive"><table class="standard-table"><tr><th>Pracownik</th><th>Wykonane półki</th></tr>${spRows}</table></div>` : ''}
            </div>`;
        }

        if (document.getElementById('chk-stat-dni-tygodnia')?.checked) {
            const nazwyDni = ['Niedziela', 'Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota'];
            const dniStat = nazwyDni.map(() => ({ liczba: 0, suma: 0, kawa: 0, hd: 0, sklep: 0 }));
            przefiltrowaneRaporty.forEach(r => {
                const dt = pobierzDateDoObiektu(r.data);
                if (!dt) return;
                const stat = dniStat[dt.getDay()];
                if (!stat) return;
                const kawa = Number(r.kawa?.wartosc) || 0;
                const hd = Number(r.hd?.wartosc) || 0;
                const sklep = Number(r.sklep?.wartosc) || 0;
                stat.liczba++;
                stat.suma += kawa + hd + sklep;
                stat.kawa += kawa;
                stat.hd += hd;
                stat.sklep += sklep;
            });
            const sredniaZ = (suma, liczba) => liczba > 0 ? (suma / liczba).toFixed(2) : '0.00';
            const srednieDni = { kawa: [], hd: [], sklep: [] };
            dniStat.forEach(s => {
                if (!s.liczba) return;
                ['kawa', 'hd', 'sklep'].forEach(k => srednieDni[k].push(s[k] / s.liczba));
            });
            const dniRows = nazwyDni.map((nazwa, idx) => {
                const s = dniStat[idx];
                const kolorSredniej = (klucz) => s.liczba
                    ? klasaSredniejExtremum(srednieDni[klucz], s[klucz] / s.liczba)
                    : 'text-muted';
                return `<tr>
                    <td><strong>${nazwa}</strong></td>
                    <td>${s.suma.toFixed(2)}</td>
                    <td>${sredniaZ(s.suma, s.liczba)}</td>
                    <td>${s.kawa.toFixed(2)} <span class="${kolorSredniej('kawa')}">(${sredniaZ(s.kawa, s.liczba)})</span></td>
                    <td>${s.hd.toFixed(2)} <span class="${kolorSredniej('hd')}">(${sredniaZ(s.hd, s.liczba)})</span></td>
                    <td>${s.sklep.toFixed(2)} <span class="${kolorSredniej('sklep')}">(${sredniaZ(s.sklep, s.liczba)})</span></td>
                </tr>`;
            }).join('');
            sekcjaDniTygodnia = `<div class="field-group" style="border-left:4px solid var(--primary);">
                <h4>🗓️ Sprzedaż w podziale na dni tygodnia</h4>
                <div class="table-responsive"><table class="standard-table">
                    <tr><th>Dzień</th><th>Suma</th><th>Średnia</th><th>Kawa</th><th>HD</th><th>Sklep</th></tr>
                    ${dniRows}
                </table></div>
                <p class="text-muted" style="font-size:0.82em; margin:6px 0 0 0;">W nawiasie średnia sprzedaż w danym dniu tygodnia. <span class="val-green">Zielona</span> — najlepsza średnia w kategorii, <span class="val-red">czerwona</span> — najgorsza.</p>
            </div>`;
        }

        if (document.getElementById('chk-stat-misje')?.checked) {
            const misjeSnap = await getDocs(collection(db, "misje"));
            const licznikiStatusow = {};
            let misjeWZakresie = 0;
            misjeSnap.forEach(d => {
                const m = d.data();
                const dt = pobierzDateDoObiektu(m.dataUtworzenia || m.data || m.doKiedy);
                if (!dt) return;
                if (!czyDataWZakresie(dt)) return;
                misjeWZakresie++;
                const status = String(m.status || 'brak statusu');
                licznikiStatusow[status] = (licznikiStatusow[status] || 0) + 1;
            });
            const statusy = Object.keys(licznikiStatusow).sort();
            const misjeRows = statusy.map(status =>
                `<tr><td><strong>${ucieczkaHtml(status)}</strong></td><td>${licznikiStatusow[status]}</td></tr>`
            ).join('');
            const zakonczone = (licznikiStatusow['zaliczone'] || 0) + (licznikiStatusow['zrobione'] || 0);
            const wTrakcie = (licznikiStatusow['nowe'] || 0) + (licznikiStatusow['odebrane'] || 0) + (licznikiStatusow['do wyjaśnienia'] || 0);
            sekcjaMisje = `<div class="field-group" style="border-left:4px solid var(--danger);">
                <h4>🎯 Misje i zadania</h4>
                <p style="margin:4px 0;"><strong>Misje w okresie:</strong> ${misjeWZakresie} | <strong>Zakończone:</strong> <span class="val-green">${zakonczone}</span> | <strong>W toku:</strong> ${wTrakcie}</p>
                ${misjeRows ? `<div class="table-responsive"><table class="standard-table"><tr><th>Status</th><th>Liczba</th></tr>${misjeRows}</table></div>` : '<p class="text-muted">Brak misji w wybranym okresie.</p>'}
            </div>`;
        }

        if (przefiltrowaneRaporty.length === 0) {
            htmlWynik += pustyStan('i-chart', 'Brak raportów w wybranym okresie', 'Zmień zakres dat lub dodaj raporty sprzedaży.');
        }
        htmlWynik += sekcjaPlany + sekcjaSprzedaz + sekcjaPracownicy + sekcjaDniTygodnia + sekcjaSprzatanie + sekcjaMisje;

        box.innerHTML = htmlWynik + `</div>`;
        if (document.getElementById('chk-stat-sprzedaz-ogolna')?.checked) {
            ustawDomyslneLinieWykresow();
            narysujWykresySprzedazyStat();
        }
    } catch (e) {
        box.innerHTML = `<span class='error'>Błąd podczas obliczania statystyk: ${ucieczkaHtml(e.message)}</span>`;
    }
};

/* ==================== DANE BAZY (admin, przez callable Functions) ==================== */
// Pełny przepływ analizy i usuwania zakresowego działa wyłącznie przez
// callable Functions (startAdminDataAnalysis / advanceAdminDataJob /
// listAdminDataJobs / startAdminDataDelete). Brak równoległej, klienckiej
// ścieżki masowego usuwania (deleteDoc/updateDoc) w tym module.

let daneSummary = null;          // summary ostatniej zakończonej analizy
let danePodgladJobId = null;     // jobId zakończonego podglądu (podstawa usuwania)
let danePodgladZakres = null;    // { od, docr } zakresu, dla którego powstał podgląd
let daneWybor = new Set();       // zaznaczone kolekcje (przetrwają filtry)
let daneListaZadan = [];         // ostatnia lista zadań bieżącego admina

const DANE_FILTRY = ['all', 'date', 'nodate', 'protected'];

// Stan zwinięcia grup w #dane-tabela (przetrwający render)
let daneGrupyOtwarte = new Set();
window.daneZgrupaPrzeklopnij = function(klucz) {
    if (daneGrupyOtwarte.has(klucz)) daneGrupyOtwarte.delete(klucz);
    else daneGrupyOtwarte.add(klucz);
};

// ==================== REKORDY KOLEKCJI + rozwijanie + kosz pojedynczy rekordu ====================
// Stała: liczba rekordów na stronie w listach rekordów (serwer klina do 50).
const DANE_REKORDY_STRONA = 20;
// Kolekcje, dla których usunięcie wszystko jest niedozwolone (ochrona systemowa).
const DANE_KOLEKCJE_ZAPISZYW = ['uzytkownicy', 'system_ustawienia', 'preferencje_uzytkownika'];

// Rozwijane kolekcje (stan pamiętny, nie resetowany przez filtr/szukanie).
let daneKolekcjeRozwijane = new Set();
// Załadowane rekordy: nazwa -> { lista: [rekordy], nextCursor: string | null }
let daneRekordyKolekcji = new Map();

window.daneZRodzKolekcja = function(nazwa) {
    if (daneKolekcjeRozwijane.has(nazwa)) daneKolekcjeRozwijane.delete(nazwa);
    else daneKolekcjeRozwijane.add(nazwa);
    if (daneKolekcjeRozwijane.has(nazwa)) {
        daneWyladujPierwszyStroneRekord(nazwa);
    }
};

// Pobiera pierwszy page rekordów kolekcji (bez cursora).
async function daneWyladujPierwszyStroneRekord(nazwa) {
    try {
        const wynik = await daneWywolajDane('listAdminDataRecords', { collection: nazwa, pageSize: DANE_REKORDY_STRONA });
        const brak = daneFunkcjaNiezaimplementowana('listAdminDataRecords', wynik);
        if (brak) {
            danePokazKomunikat('<span class="error">' + ucieczkaHtml(brak) + '</span>');
            return;
        }
        if (!wynik || !Array.isArray(wynik.records)) {
            danePokazKomunikat(daneKomunikatNieMaPola('records', wynik));
            return;
        }
        daneRekordyKolekcji.set(nazwa, { lista: wynik.records, nextCursor: wynik.nextCursor || null });
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się pobrać rekordów: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
        return;
    }
    window.daneRenderujTabele();
}

// Ładuje kolejną stronę rekordów (cursor z nextCursor).
window.daneWyladujDalszyStronRekordy = async function(nazwa) {
    const stan = daneRekordyKolekcji.get(nazwa);
    if (!stan || !stan.nextCursor) return;
    try {
        const wynik = await daneWywolajDane('listAdminDataRecords', { collection: nazwa, pageSize: DANE_REKORDY_STRONA, cursor: stan.nextCursor });
        if (!wynik || !Array.isArray(wynik.records)) return;
        stan.lista = stan.lista.concat(wynik.records);
        stan.nextCursor = wynik.nextCursor || null;
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się pobrać kolejnej strony rekordów: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
        return;
    }
    window.daneRenderujTabele();
};

// Kosz przy rekordzie -> deleteAdminDataRecord (tylko niechronione kolekcje).
window.daneUsunRekordu = async function(nazwa, id) {
    if (!confirm('Czy usunąć rekord ' + id + ' z kolekcji ' + nazwa + '?')) return;
    try {
        const wynikUsun = await daneWywolajDane('deleteAdminDataRecord', { collection: nazwa, documentId: id });
        const brakUsun = daneFunkcjaNiezaimplementowana('deleteAdminDataRecord', wynikUsun);
        if (brakUsun) {
            danePokazKomunikat('<span class="error">' + ucieczkaHtml(brakUsun) + '</span>');
            return;
        }
        const stan = daneRekordyKolekcji.get(nazwa);
        if (stan) stan.lista = stan.lista.filter(r => r.id !== id);
        window.daneRenderujTabele();
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się usunąć rekordu: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
    }
};

// "Usuń wszystko" dla kolekcji bez daty (kolekcje chronione i z datą nie mają tego przycisku).
window.daneRozpocznijUsuniecieWszystkich = async function(nazwa) {
    const wpis = prompt('Wpisz nazwę kolekcji, aby potwierdzić usunięcie wszystkich jej rekordów:');
    if (wpis === null) return;
    if (wpis !== nazwa) {
        danePokazKomunikat('<span class="error">Nazwa nie zgadza się z nazwą kolekcji. Usunięto nic.</span>');
        return;
    }
    if (!confirm('Czy na pewno chcesz usunąć wszystkie rekordy z kolekcji ' + nazwa + '?')) return;
    try {
        const start = await daneWywolajDane('startAdminDataDeleteAll', { collection: nazwa, typedName: nazwa });
        const brakStart = daneFunkcjaNiezaimplementowana('startAdminDataDeleteAll', start);
        if (brakStart) {
            danePokazKomunikat('<span class="error">' + ucieczkaHtml(brakStart) + '</span>');
            return;
        }
        if (!start || typeof start !== 'object' || typeof start.jobId !== 'string') {
            danePokazKomunikat(daneKomunikatNieMaPola('jobId', start));
            return;
        }
        await danePrzetworzZadanie(start.jobId, 'usuniecie');
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się rozpocząć usunięcia wszystkich: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
    }
};

// Wykrywa odpowiedź not-found/unimplemented (callable jeszcze nie wdrożony).
function daneFunkcjaNiezaimplementowana(nazwa, wynik) {
    if (wynik && typeof wynik === 'object' && (wynik.status === 'not-found' || wynik.status === 'unimplemented')) {
        return 'Funkcja ' + nazwa + ' nie jest jeszcze wdrożona (odpowiedź: ' + String(wynik.status) + ').';
    }
    return null;
}

// Etykieta daty rekordu (serwer zwraca już gotową etykietę; jako fallback "bez daty").
function daneEtykaDanychRekordu(rec) {
    if (!rec || typeof rec !== 'object') return 'bez daty';
    if (typeof rec.daty === 'string' && rec.daty) return rec.daty;
    return 'bez daty';
}

// Ostrzeżenie dla kolekcji kont/ustawień (ich usunięcie psuje logowanie/konfigurację).
function daneOpisOstrzezeniaZawartosci(nazwa) {
    if (DANE_KOLEKCJE_ZAPISZYW.indexOf(nazwa) !== -1) {
        return ' <span class="text-warning">dane kont/ustawienia — usunięcie psuje logowanie lub konfigurację aplikacji</span>';
    }
    return '';
}

// HTML bloków rekordów (jeden blok na kolekcję z nagłówkiem + panel).
function daneRenderujKolekcjeWiersze(wierszeGrupy) {
    return wierszeGrupy.map(c => {
        const nazwa = daneNazwaKolekcji(c);
        if (!nazwa) return '';
        const otwarte = daneKolekcjeRozwijane.has(nazwa);
        const stan = daneRekordyKolekcji.get(nazwa);
        let tresc = '';
        if (!stan || !stan.lista) {
            tresc = '<div class="text-muted">Ładowanie rekordów…</div>';
        } else if (stan.lista.length === 0) {
            tresc = '<div class="text-muted">Brak rekordów.</div>';
        } else {
            tresc = stan.lista.map(r => {
                const trash = !c.protected
                    ? '<button type="button" class="btn-danger btn-sm" onclick="window.daneUsunRekordu(\'' + ucieczkaJs(nazwa) + '\', \'' + ucieczkaJs(r.id) + '\')">Kosz</button>'
                    : '';
                return '<div class="dane-rekord"><span>' + ucieczkaHtml(r.id) + '</span><span>' + ucieczkaHtml(daneEtykaDanychRekordu(r)) + '</span>' + trash + '</div>';
            }).join('');
        }
        const jeszcze = (stan && stan.nextCursor)
            ? '<button type="button" class="btn-info btn-sm" onclick="window.daneWyladujDalszyStronRekordy(\'' + ucieczkaJs(nazwa) + '\')">Pokaż więcej</button>'
            : '';
        const usunWsz = (!c.dateSupport && !c.protected)
            ? '<button type="button" class="btn-danger btn-sm" onclick="window.daneRozpocznijUsuniecieWszystkich(\'' + ucieczkaJs(nazwa) + '\')">Usuń wszystko</button>'
            : '';
        return '<div class="dane-kol" data-kol="' + ucieczkaHtml(nazwa) + '">' +
            '<div class="dane-kol-header" onclick="window.daneZRodzKolekcja(\'' + ucieczkaJs(nazwa) + '\')">' + ucieczkaHtml(nazwa) + '<span class="dane-kol-stan">' + (otwarte ? '▼' : '▸') + '</span>' + (usunWsz ? ' ' + usunWsz : '') + '</div>' +
            '<div class="dane-kol-panel"' + (otwarte ? '' : ' style="display:none"') + '>' + tresc + jeszcze + '</div>' +
            '</div>';
    }).join('');
}

function daneWywolaj(nazwa) {
    return httpsCallable(fbFunctions, nazwa);
}

// Firebase SDK 10 (modular) zwraca wynik wywołania callable'owego jako
// { data: <payload> } — odpakujemy .data, zanim wynik traktujemy jako payload.
async function daneWywolajDane(nazwa, dane) {
    const wynik = await daneWywolaj(nazwa)(dane);
    if (wynik && typeof wynik === 'object' && !Array.isArray(wynik) && 'data' in wynik) {
        return wynik.data;
    }
    return wynik;
}

// Komunikat o tym, że odpowiedź serwera nie zawiera wymaganego pola.
function daneKomunikatNieMaPola(pola, e) {
    let komunikat = 'Odpowiedź serwera nie zawiera wymaganego pola ' + pola + '.';
    if (e && typeof e === 'object' && (e.code || e.message)) {
        komunikat += ' (błąd ' + String(e.code || 'brak koda') + ': ' + String(e.message || '') + ')';
    }
    return `<span class="error">${komunikat}</span>`;
}

// Kod i treść błędu z e.code i e.message, jeśli dostępne.
function daneOpisBłędu(e) {
    if (!e) return 'nieznany błąd';
    let opis = e.message ? String(e.message) : String(e);
    if (e.code) opis = String(e.code) + ': ' + opis;
    return opis;
}

function daneEtykietaZakresu() {
    const od = document.getElementById('dane-od')?.value || '';
    const docr = document.getElementById('dane-do')?.value || '';
    return { od, docr };
}

function daneZakresPoprawny(od, docr) {
    return /^\d{4}-\d{2}-\d{2}$/.test(od) && /^\d{4}-\d{2}-\d{2}$/.test(docr) && od <= docr;
}

function daneKolekcjaWybralna(meta) {
    return Boolean(meta && meta.dateSupport && !meta.protected);
}

function daneKolekcjaZNazwy(nazwa) {
    return (daneSummary?.collections || []).find(c => c.name === nazwa) || null;
}

// Mapuje element listy kolekcji (string lub obiekt {name}) na nazwę string.
function daneNazwaKolekcji(k) {
    if (typeof k === 'string') return k;
    if (k && typeof k === 'object' && typeof k.name === 'string') return k.name;
    return null;
}

// Ustawia lista nazw kolekcji; długą listę skraca (np. "sprzedaz, tps, misje +9").
function daneOpisKolekcji(kolekcje) {
    if (!Array.isArray(kolekcje) || kolekcje.length === 0) return '';
    const nazwy = kolekcje.map(daneNazwaKolekcji).filter(n => n);
    if (nazwy.length > 3) return nazwy.slice(0, 3).join(', ') + ' +' + (nazwy.length - 3);
    return nazwy.join(', ');
}

function danePokazKomunikat(html) {
    const box = document.getElementById('dane-results');
    if (box) box.innerHTML = html;
}

function danePokazPostep(html) {
    const box = document.getElementById('dane-postep');
    if (box) box.innerHTML = html;
}

/** Etykiety statusów z serwera — admin nie widzi surowych wartości technicznych. */
const DANE_STATUSY = {
    'w_trakcie': 'W toku',
    'zakonczony': 'Zakończone',
    'wymaga_ponownego_podgladu': 'Wymaga ponownego podglądu',
    'niepowodzenie': 'Niepowodzenie',
    'skan': 'Skan',
    'preflight': 'Sprawdzanie',
    'usuwanie': 'Usuwanie',
    'gotowe': 'Gotowe',
    'zatrzymano': 'Zatrzymane',
    'przerwano': 'Przerwane'
};

function daneEtykietaStatusu(status) {
    return DANE_STATUSY[status] || String(status || '—');
}

function daneUstawZajetosc(zajety) {
    const przycisk = document.getElementById('dane-analizuj');
    if (przycisk) przycisk.disabled = zajety;
    // W trakcie operacji blokujemy też wybór zakresu i filtry, żeby stan ekranu
    // nie rozjechał się z zadaniem, które właśnie trwa.
    ['dane-od', 'dane-do', 'dane-szukaj', 'dane-filtr'].forEach(id => {
        const pole = document.getElementById(id);
        if (pole) pole.disabled = zajety;
    });
    const usun = document.getElementById('dane-usun');
    if (usun) usun.disabled = zajety || !daneMoznaUsuwac();
}

function daneZakresPodgladuAktualny() {
    if (!danePodgladZakres) return false;
    const { od, docr } = daneEtykietaZakresu();
    return od === danePodgladZakres.od && docr === danePodgladZakres.docr;
}

function daneMoznaUsuwac() {
    if (!daneSummary || !danePodgladJobId) return false;
    const { od, docr } = daneEtykietaZakresu();
    if (!daneZakresPoprawny(od, docr)) return false;
    // Zmiana dat po analizie unieważnia podgląd: serwer i tak usunie zakres z podglądu,
    // więc UI nie może pokazywać innego zakresu niż faktycznie użyty.
    if (!daneZakresPodgladuAktualny()) return false;
    return [...daneWybor].some(nazwa => {
        const meta = daneKolekcjaZNazwy(nazwa);
        return daneKolekcjaWybralna(meta) && meta.eligibleDocuments > 0;
    });
}

/** Czyści podgląd wymagając nowej analizy (drift, zmiana zakresu, częściowy sukces). */
function daneWyczyscPodglad(komunikat) {
    danePodgladJobId = null;
    danePodgladZakres = null;
    daneWybor.clear();
    window.daneRenderujTabele();
    daneAktualizujZaznaczenie();
    if (komunikat) danePokazPostep(komunikat);
}

/** Rozpoznaje błąd "podgląd nieaktualny" zwrócony przez serwer (drift). */
function daneToBladNieaktualnegoPodgladu(blad) {
    const kod = String((blad && blad.code) || '');
    const tresc = String((blad && blad.message) || '');
    return kod.includes('failed-precondition') || /podgląd|podglad|zmienił|zmienil/i.test(tresc);
}

/** Pętla wznowialnych kroków zadania; raportuje każdy krok do UI. */
async function danePrzetworzZadanie(jobId, typ) {
    const wynik = await daneWywolajDane('advanceAdminDataJob', { jobId });
    if (!wynik || typeof wynik !== 'object' || !wynik.status) {
        // Odpowiedź bez statusu — komunikat w #dane-results (nigdy "()").
        danePokazKomunikat(daneKomunikatNieMaPola('status', wynik));
        return null;
    }
    if (typ === 'analiza') {
        danePokazPostep(wynik.status === 'w_trakcie'
            ? `<div class="dane-postep"><div class="dane-postep-tekst">⏳ Analiza w toku… (${wynik.processed || 0} dokumentów)</div><div class="dane-postep-bar"><div class="dane-postep-wypelnienie dane-postep-nieoznaczony"></div></div></div>`
            : wynik.status === 'zakonczony'
                ? `<div class="dane-postep ok">✅ Analiza zakończona (${wynik.processed || 0} dokumentów).</div>`
                : `<div class="dane-postep error">⚠️ Analiza zakończona statusem ${ucieczkaHtml(daneEtykietaStatusu(wynik.status))}.</div>`);
    } else {
        const celi = wynik.liczbaCeli || 0;
        const procent = celi ? Math.round(((wynik.processed || 0) / celi) * 100) : 0;
        danePokazPostep(wynik.status === 'w_trakcie'
            ? `<div class="dane-postep"><div class="dane-postep-tekst">🗑️ Usuwanie… ${wynik.processed || 0} / ${celi} (usunięto ${wynik.usuniete || 0})</div><div class="dane-postep-bar"><div class="dane-postep-wypelnienie" style="width:${procent}%"></div></div></div>`
            : wynik.status === 'zakonczony'
                ? `<div class="dane-postep ok">✅ Usuwanie zakończone pomyślnie: usunięto ${wynik.usuniete || 0} dokumentów.</div>`
                : wynik.status === 'niepowodzenie'
                    ? `<div class="dane-postep error">❌ Usunięcie NIE zostało w pełni wykonane — wykonano ${wynik.usuniete || 0} z ${celi}. Błąd: ${ucieczkaHtml(wynik.blad || 'nieznany')}</div>`
                    : `<div class="dane-postep warning">⚠️ Usuwanie zatrzymano (${wynik.usuniete || 0} z ${celi} wykonane): dane zmieniły się względem podglądu. Uruchom analizę ponownie.</div>`);
    }
    if (wynik.status !== 'w_trakcie') return wynik;
    return await danePrzetworzZadanie(jobId, typ);
}

/** Podsumowanie nad tabelą: ile kolekcji (po filtrze) i ile dokumentów w zakresie. */
function danePokazPodsumowanie(wiersze) {
    const box = document.getElementById('dane-podsumowanie');
    if (!box) return;
    if (!daneSummary) { box.textContent = ''; return; }
    const t = daneSummary.totals;
    const wszystkie = daneSummary.collections.length;
    const widoczne = Array.isArray(wiersze) ? wiersze.length : wszystkie;
    const zakres = danePodgladZakres
        ? `${danePodgladZakres.od} – ${danePodgladZakres.docr}`
        : `${daneEtykietaZakresu().od} – ${daneEtykietaZakresu().docr}`;
    box.textContent = `Zakres ${zakres}: ${t.inRangeDocuments} dokumentów w zakresie, ` +
        `${t.eligibleDocuments} do usunięcia. Kolekcje: ${widoczne} z ${wszystkie}` +
        (widoczne < wszystkie ? ' (filtr aktywny)' : '') + '.';
}

function daneStatusHtml(meta) {
    if (meta.protected) return '<span class="dane-chip dane-chip-chroniona"><svg class="bi" aria-hidden="true"><use href="#bi-key"/></svg> Chroniona</span>';
    if (meta.dateSupport) return '<span class="dane-chip dane-chip-ok">Obsługiwana</span>';
    return '<span class="dane-chip dane-chip-brak">Bez daty</span>';
}

/** Liczba zaznaczonych kolekcji ukrytych przez aktualny filtr/wyszukiwanie. */
function daneZaznaczoneUkryte(wiersze) {
    const widoczne = new Set(wiersze.map(c => c.name));
    return [...daneWybor].filter(nazwa => !widoczne.has(nazwa)).length;
}

function daneAktualizujZaznaczenie(wiersze) {
    const licznik = document.getElementById('dane-zaznaczenie');
    if (licznik) {
        const ukryte = wiersze ? daneZaznaczoneUkryte(wiersze) : 0;
        licznik.textContent = 'Zaznaczono: ' + daneWybor.size +
            (ukryte > 0 ? ` (${ukryte} poza filtrem)` : '');
    }
    const usun = document.getElementById('dane-usun');
    if (usun) usun.disabled = !daneMoznaUsuwac();
}

window.danePrzelaczWybor = function(nazwa, zaznaczony) {
    const meta = daneKolekcjaZNazwy(nazwa);
    if (!daneKolekcjaWybralna(meta)) return; // bez daty / chronione: nie wybieralne
    if (zaznaczony) {
        if (meta.eligibleDocuments <= 0) return; // brak kandydatów w zakresie
        daneWybor.add(nazwa);
    } else {
        daneWybor.delete(nazwa);
    }
    daneAktualizujZaznaczenie();
};

function daneWierszKolekcji(c) {
    const wybralna = daneKolekcjaWybralna(c);
    const zaznaczony = daneWybor.has(c.name);
    // Nazwa trafia do kodu JS w atrybucie — najpierw ucieczka JS, potem HTML
    // (wzorzec z js/modules/wiadomosci.js), żeby apostrof nie wyszedł z literału.
    const nazwaJs = ucieczkaHtml(ucieczkaJs(c.name));
    return `<tr onclick="window.daneZRodzKolekcja('${nazwaJs}')">
            <td><input type="checkbox" aria-label="Wybierz ${ucieczkaHtml(c.name)}"
                ${wybralna ? '' : 'disabled'} ${zaznaczony ? 'checked' : ''}
                onchange="window.danePrzelaczWybor('${nazwaJs}', this.checked)"></td>
            <td><strong>${ucieczkaHtml(c.name)}</strong>${c.protected ? ' <svg class="bi" aria-hidden="true" style="display:inline-block;vertical-align:-3px;width:14px;height:14px;color:var(--warning-text)"><use href="#bi-key"/></svg>' : ''}${daneOpisOstrzezeniaZawartosci(c.name)}</td>
            <td>${c.totalDocuments}</td>
            <td>${c.dateSupport ? c.inRangeDocuments : '—'}</td>
            <td>${c.dateSupport ? c.outOfRangeDocuments : '—'}</td>
            <td>${c.undatedDocuments}</td>
            <td>${c.dateSupport ? c.eligibleDocuments : '—'}</td>
            <td>${daneStatusHtml(c)}</td>
        </tr>`;
}

window.daneRenderujTabele = function() {
    const kontener = document.getElementById('dane-tabela');
    if (!kontener) return;
    if (danePodsumowieZdalne) {
        daneRenderujListeZdalne();
        return;
    }
    if (!daneSummary) {
        kontener.innerHTML = '<p class="text-muted">Wybierz zakres dat i uruchom analizę, aby zobaczyć kolekcje.</p>';
        danePokazPodsumowanie('');
        daneAktualizujZaznaczenie();
        return;
    }

    const szukaj = (document.getElementById('dane-szukaj')?.value || '').trim().toLowerCase();
    const filtr = DANE_FILTRY.includes(document.getElementById('dane-filtr')?.value)
        ? document.getElementById('dane-filtr').value : 'all';

    const wiersze = daneSummary.collections.filter(c => {
        if (szukaj && !c.name.toLowerCase().includes(szukaj)) return false;
        if (filtr === 'date' && !c.dateSupport) return false;
        if (filtr === 'nodate' && (c.dateSupport || c.protected)) return false;
        if (filtr === 'protected' && !c.protected) return false;
        return true;
    });

    // Trzy zwinięte grupy: z datą, bez daty, chronione.
    const grupy = [
        { klucz: 'date', tytul: 'Kolekcje z datą', pass: c => c.dateSupport && !c.protected },
        { klucz: 'nodate', tytul: 'Kolekcje bez daty', pass: c => !c.dateSupport && !c.protected },
        { klucz: 'chronione', tytul: 'Chronione', pass: c => c.protected }
    ];

    let htmlGrup = '';
    for (const g of grupy) {
        const wierszGrupy = wiersze.filter(g.pass);
        const header = `<div class="dane-grupa-header" onclick="window.daneZgrupaPrzeklopnij('${g.klucz}')">${g.tytul} (${wierszGrupy.length})</div>`;
        const zawartosc = wierszGrupy.length
            ? `<table class="standard-table dane-tabela">
                <caption class="sr-only">Kolekcje bazy: liczba dokumentów w zakresie, poza zakresem, bez daty i do usunięcia</caption>
                <thead><tr>
                    <th scope="col"><span class="sr-only">Zaznacz</span></th><th scope="col">Kolekcja</th><th scope="col">Wszystkie</th><th scope="col">W zakresie</th>
                    <th scope="col">Poza zakresem</th><th scope="col">Bez daty</th><th scope="col">Do usunięcia</th><th scope="col">Status daty</th>
                </tr></thead>
                <tbody>${wierszGrupy.map(daneWierszKolekcji).join('')}</tbody>
            </table>${daneRenderujKolekcjeWiersze(wierszGrupy)}`
            : '<p class="text-muted">Brak kolekcji w tej grupie.</p>';
        const zablokowane = !daneGrupyOtwarte.has(g.klucz);
        htmlGrup += `<div class="dane-grupa" data-grupa="${g.klucz}">${header}<div class="dane-grupa-panel"${zablokowane ? ' style="display:none"' : ''}>${zawartosc}</div></div>`;
    }
    kontener.innerHTML = `<div class="dane-grupy">${htmlGrup}</div>` +
        (wiersze.length ? '' : '<p class="text-muted">Brak kolekcji pasujących do filtra.</p>');
    danePokazPodsumowanie(wiersze);
    daneAktualizujZaznaczenie(wiersze);
};

window.daneRozpocznijAnalize = async function() {
    const { od, docr } = daneEtykietaZakresu();
    if (!daneZakresPoprawny(od, docr)) {
        return alert('Wybierz obie daty: "od" i "do" (data "od" nie może być późniejsza).');
    }
    daneUstawZajetosc(true);
    try {
        const start = await daneWywolajDane('startAdminDataAnalysis', { from: od, to: docr });
        if (!start || typeof start !== 'object' || typeof start.jobId !== 'string') {
            danePokazKomunikat(daneKomunikatNieMaPola('jobId', start));
            return;
        }
        const { jobId } = start;
        const wynik = await danePrzetworzZadanie(jobId, 'analiza');
        if (wynik && wynik.status === 'zakonczony' && wynik.summary) {
            daneSummary = wynik.summary;
            danePodgladJobId = jobId;
            danePodgladZakres = { od, docr };
            window.daneRenderujTabele();
        } else if (wynik) {
            danePokazKomunikat(`<span class="error">Analiza nie powiodła się (${ucieczkaHtml(wynik.status)}). Spróbuj ponownie.</span>`);
        }
    } catch (e) {
        danePokazKomunikat(`<span class="error">Błąd analizy: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
    } finally {
        daneUstawZajetosc(false);
        daneAktualizujZaznaczenie();
    }
};

window.daneRozpocznijUsuwanie = async function() {
    if (!daneSummary || !danePodgladJobId) {
        return alert('Najpierw uruchom analizę — usuwanie wymaga aktualnego podglądu.');
    }
    const { od, docr } = daneEtykietaZakresu();
    if (!daneZakresPoprawny(od, docr)) {
        return alert('Wybierz obie daty: "od" i "do" (data "od" nie może być późniejsza).');
    }
    if (!daneZakresPodgladuAktualny()) {
        return alert('Zakres dat zmienił się po analizie — podgląd jest nieaktualny. Uruchom analizę ponownie.');
    }
    const wybrane = [...daneWybor].filter(nazwa => {
        const meta = daneKolekcjaZNazwy(nazwa);
        return daneKolekcjaWybralna(meta) && meta.eligibleDocuments > 0;
    });
    if (!wybrane.length) {
        return alert('Zaznacz co najmniej jedną kolekcję z obsługą daty i kandydatami do usunięcia.');
    }

    const sumy = wybrane.reduce((acc, nazwa) => {
        const meta = daneKolekcjaZNazwy(nazwa);
        acc.dokumenty += meta.eligibleDocuments;
        acc.wpisy += meta.eligibleEntries;
        return acc;
    }, { dokumenty: 0, wpisy: 0 });

    const ostrzezenia = [];
    if (wybrane.includes('notatki')) {
        ostrzezenia.push('• Pliki zdjęć notatek w Firebase Storage POZOSTANĄ na serwerze.');
    }
    if (wybrane.includes('pushTokens') || wybrane.includes('pushObecnosc') || wybrane.includes('pushWysylki')) {
        ostrzezenia.push('• Usuwanie danych technicznych push może przerwać powiadomienia na urządzeniach.');
    }

    const podglad = [
        'Przegląd usunięcia:',
        `Kolekcje: ${wybrane.join(', ')}`,
        `Zakres: ${danePodgladZakres.od} – ${danePodgladZakres.docr} (pełne dni, Europe/Warsaw)`,
        `Dokumenty do usunięcia: ${sumy.dokumenty}`,
        `Elementy wewnętrzne (np. wpisy półek): ${sumy.wpisy}`,
        ...ostrzezenia,
        '',
        'Kontynuować?'
    ].join('\n');
    if (!confirm(podglad)) return;
    if (!confirm('🔴 OSTATNIE POTWIERDZENIE: tej operacji NIE DA SIĘ cofnąć. Kliknij OK, aby trwale usunąć dane z wybranego zakresu.')) return;

    daneUstawZajetosc(true);
    try {
        const start = await daneWywolajDane('startAdminDataDelete', {
            previewJobId: danePodgladJobId,
            collectionNames: wybrane,
            confirmation: { reviewed: true, irreversible: true }
        });
        if (!start || typeof start !== 'object' || typeof start.jobId !== 'string') {
            danePokazKomunikat(daneKomunikatNieMaPola('jobId', start));
            return;
        }
        const { jobId } = start;
        const wynik = await danePrzetworzZadanie(jobId, 'usuniecie');
        if (wynik && wynik.status === 'wymaga_ponnowego_podgladu') {
            // Podgląd nieaktualny — wymaga nowej analizy i potwierdzeń.
            daneWyczyscPodglad('<div class="dane-postep warning">⚠️ Usuwanie zatrzymano: dane zmieniły się względem podglądu. Podgląd jest nieaktualny — uruchom analizę ponownie.</div>');
        }
        if (wynik && wynik.status === 'zakonczony') {
            // Dane się zmieniły — stary podgląd nie nadaje się do kolejnego usuwania.
            daneWyczyscPodglad();
            if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        }
    } catch (e) {
        if (daneToBladNieaktualnegoPodgladu(e)) {
            // Serwer przy drifcie rzuca failed-precondition po zapisaniu statusu
            // "wymaga ponownego podglądu" — stan UI musi to odzwierciedlać.
            daneWyczyscPodglad('<div class="dane-postep warning">⚠️ Podgląd nieaktualny: dane zmieniły się od czasu analizy, dlatego nic nie usunięto. Uruchom analizę ponownie.</div>');
        } else {
            danePokazKomunikat(`<span class="error">Błąd usuwania: ${ucieczkaHtml(daneOpisBłąd(e))}</span>`);
        }
    } finally {
        daneUstawZajetosc(false);
        daneAktualizujZaznaczenie();
    }
};

window.daneOdswiezZadania = async function() {
    const box = document.getElementById('dane-zadania');
    if (!box) return;
    try {
        const lista = await daneWywolajDane('listAdminDataJobs', {});
        if (!lista || typeof lista !== 'object' || !Array.isArray(lista.jobs)) {
            box.innerHTML = '<span class="error">Nie udało się pobrać zadań: odpowiedź bez listy zadań.</span>';
            return;
        }
        daneListaZadan = lista.jobs;
        const wznowialne = daneListaZadan.filter(j => j.status === 'w_trakcie' || j.status === 'wymaga_ponownego_podgladu');
        box.innerHTML = wznowialne.length
            ? `<div class="dane-grupa" data-grupa="zadania"><div class="dane-grupa-header" onclick="window.daneZgrupaPrzeklopnij('zadania')">Wznowialne zadania (${wznowialne.length})</div><div class="dane-grupa-panel"${daneGrupyOtwarte.has('zadania') ? '' : ' style="display:none"'}>${wznowialne.map(j => `
                <div class="dane-zadanie">
                    <span class="dane-zadanie-opis">
                        <strong>${j.typ === 'usuniecie' ? '🗑️ Usuwanie' : '🔍 Analiza'}</strong>
                        ${j.typ === 'usuniecie' ? `usunięto ${j.usuniete || 0}` : ''}
                        ${j.kolekcje && j.kolekcje.length ? ucieczkaHtml(daneOpisKolekcji(j.kolekcje)) : ''}
                        <span class="text-muted">${ucieczkaHtml(daneEtykietaStatusu(j.status))}</span>
                    </span>
                    <button type="button" class="btn-info btn-sm" onclick="window.daneWznowZadanie('${ucieczkaHtml(ucieczkaJs(j.jobId))}')">Wznów</button>
                </div>`).join('')}</div></div>`
            : '';
    } catch (e) {
        box.innerHTML = `<span class="error">Nie udało się pobrać zadań: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`;
    }
};

window.daneWznowZadanie = async function(jobId) {
    const info = daneListaZadan.find(j => j.jobId === jobId);
    if (!info) return;
    daneUstawZajetosc(true);
    try {
        const wynik = await danePrzetworzZadanie(jobId, info.typ === 'usuniecie' ? 'usuniecie' : 'analiza');
        if (wynik && wynik.status === 'zakonczony') {
            if (info.typ === 'analiza' && wynik.summary) {
                daneSummary = wynik.summary;
                danePodgladJobId = jobId;
                // Zakres podglądu pochodzi z zadania, nie z bieżących pól formularza.
                danePodgladZakres = { od: info.from, docr: info.to };
                if (info.from) document.getElementById('dane-od').value = info.from;
                if (info.to) document.getElementById('dane-do').value = info.to;
                window.daneRenderujTabele();
            } else {
                daneWyczyscPodglad();
            }
        }
        if (wynik && wynik.status === 'wymaga_ponnowego_podgladu') {
            daneWyczyscPodglad('<div class="dane-postep warning">⚠️ Podgląd nieaktualny — uruchom analizę ponownie.</div>');
        }
    } catch (e) {
        if (daneToBladNieaktualnegoPodgladu(e)) {
            daneWyczyscPodglad('<div class="dane-postep warning">⚠️ Podgląd nieaktualny: dane zmieniły się od czasu analizy, dlatego nic nie usunięto. Uruchom analizę ponownie.</div>');
        } else {
            danePokazKomunikat(`<span class="error">Błąd wznawiania: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
        }
    } finally {
        daneUstawZajetosc(false);
        daneAktualizujZaznaczenie();
        await window.daneOdswiezZadania();
    }
};

window.zaladujDane = async function() {
    window.daneRenderujTabele();
    daneAktualizujZaznaczenie();
    await window.daneOdswiezZadania();
};

// Kompatybilność z routerem (#dane wywołuje window.pokazPodgladKategorii).
window.pokazPodgladKategorii = window.zaladujDane;

// ==================== PODSUMOWA OD SERWERA (getAdminDataSummary) ====================
let danePodsumowieZdalne = null;

window.danePobierzDane = async function() {
    const kontener = document.getElementById('dane-tabela');
    if (kontener) kontener.innerHTML = '<p class="text-muted">Ładowanie podsumowania z serwera…</p>';
    try {
        const wynik = await daneWywolajDane('getAdminDataSummary', {});
        const brak = daneFunkcjaNiezaimplementowana('getAdminDataSummary', wynik);
        if (brak) {
            if (kontener) kontener.innerHTML = '<p class="text-muted">' + ucieczkaHtml(brak) + '</p>';
            return;
        }
        if (!wynik || !Array.isArray(wynik.collections)) {
            if (kontener) kontener.innerHTML = '<p class="text-muted">Odpowiedź serwera nie zawiera listy kolekcji.</p>';
            return;
        }
        danePodsumowieZdalne = wynik;
    } catch (e) {
        if (kontener) kontener.innerHTML = '<p class="text-muted">Błąd pobierania podsumowania: ' + ucieczkaHtml(daneOpisBłędu(e)) + '</p>';
        return;
    }
    window.daneRenderujTabele();
};

// Meta kolekcji z podsumowania zdalnego (lub z wyników analizy jako fallback).
function daneMetaKolekcjiZdalna(nazwa) {
    if ((danePodsumowieZdalne?.collections || []).some(c => c.name === nazwa)) {
        return (danePodsumowieZdalne.collections || []).find(c => c.name === nazwa);
    }
    return (daneSummary?.collections || []).find(c => c.name === nazwa) || null;
}

// Czy kolekcja jest chroniona (systemowa).
function isKolekcjaChroniona(nazwa) {
    const meta = daneMetaKolekcjiZdalna(nazwa);
    return Boolean(meta && meta.protected);
}

// Render listy kolekcji z podsumowania zdalnego w trzech zwiniętych grupach.
function daneRenderujListeZdalne() {
    const kontener = document.getElementById('dane-tabela');
    if (!kontener) return;
    if (!danePodsumowieZdalne) {
        kontener.innerHTML = '<p class="text-muted">Wybierz „Pobierz dane z serwera”.</p>';
        return;
    }
    const szukaj = (document.getElementById('dane-szukaj')?.value || '').trim().toLowerCase();
    const wszystkie = (danePodsumowieZdalne.collections || []).filter(c => !szukaj || c.name.toLowerCase().includes(szukaj));
    const grupy = [
        { klucz: 'date', tytul: 'Kolekcje z datą', pass: c => c.dateSupport && !c.protected },
        { klucz: 'nodate', tytul: 'Kolekcje bez daty', pass: c => !c.dateSupport && !c.protected },
        { klucz: 'chronione', tytul: 'Chronione', pass: c => c.protected }
    ];
    let html = '';
    for (const g of grupy) {
        const wiersze = wszystkie.filter(g.pass);
        const header = `<div class="dane-grupa-header" onclick="window.daneZgrupaPrzeklopnij('${g.klucz}')">${g.tytul} (${wiersze.length})</div>`;
        const zablokowane = !daneGrupyOtwarte.has(g.klucz);
        const wierszeHtml = wiersze.map(c => {
            const nazwaJs = ucieczkaJs(c.name);
            const chip = c.protected ? 'chroniona' : (c.dateSupport ? 'z datą' : 'bez daty');
            return `<button type="button" class="dane-kol-row" onclick="window.daneOtworzKolekcja('${nazwaJs}')" aria-label="Otwórz ${ucieczkaHtml(c.name)}">${ucieczkaHtml(c.name)} (${c.count}) <span class="dane-kol-chip">${chip}</span></button>`;
        }).join('');
        html += `<div class="dane-grupa" data-grupa="${g.klucz}">${header}<div class="dane-grupa-panel"${zablokowane ? ' style="display:none"' : ''}>${wierszeHtml}</div></div>`;
    }
    kontener.innerHTML = `<div class="dane-grupy">${html}</div>` +
        (wszystkie.length ? '' : '<p class="text-muted">Brak kolekcji pasujących do filtra.</p>');
}

// ==================== MODAL KOLEKCJI DANYCH ====================
let daneModalStan = null; // { nazwa, lista: [rekordy], nextCursor }

window.daneOtworzKolekcja = async function(nazwa) {
    const tytul = document.getElementById('modal-dane-kolekcja-tytul');
    if (tytul) tytul.textContent = nazwa + ' — ładowanie…';
    const modal = document.getElementById('modal-dane-kolekcja');
    if (modal) modal.classList.remove('hidden');
    const lista = document.getElementById('modal-dane-kolekcja-lista');
    if (lista) lista.innerHTML = '<p class="text-muted">Ładowanie wpisów…</p>';
    await daneWyladujRekordyModal(nazwa);
};

async function daneWyladujRekordyModal(nazwa) {
    try {
        const wynik = await daneWywolajDane('listAdminDataRecords', { collection: nazwa, pageSize: DANE_REKORDY_STRONA });
        const brak = daneFunkcjaNiezaimplementowana('listAdminDataRecords', wynik);
        if (brak) {
            danePokazKomunikat('<span class="error">' + ucieczkaHtml(brak) + '</span>');
            return;
        }
        if (!wynik || !Array.isArray(wynik.records)) {
            danePokazKomunikat(daneKomunikatNieMaPola('records', wynik));
            return;
        }
        daneModalStan = { nazwa: nazwa, lista: wynik.records, nextCursor: wynik.nextCursor || null };
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się pobrać rekordów: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
        return;
    }
    window.daneRenderujModalKolekcja();
}

window.daneWyladujDalszyStronRekordyModal = async function() {
    const stan = daneModalStan;
    if (!stan || !stan.nextCursor) return;
    try {
        const wynik = await daneWywolajDane('listAdminDataRecords', { collection: stan.nazwa, pageSize: DANE_REKORDY_STRONA, cursor: stan.nextCursor });
        if (!wynik || !Array.isArray(wynik.records)) return;
        stan.lista = stan.lista.concat(wynik.records);
        stan.nextCursor = wynik.nextCursor || null;
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się pobrać kolejnej strony rekordów: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
        return;
    }
    window.daneRenderujModalKolekcja();
};

function daneRenderujModalKolekcja() {
    const lista = document.getElementById('modal-dane-kolekcja-lista');
    if (!lista || !daneModalStan) return;
    const stan = daneModalStan;
    const tytul = document.getElementById('modal-dane-kolekcja-tytul');
    if (tytul) tytul.textContent = stan.nazwa + ' — ' + stan.lista.length + ' wpisów';
    let html = '';
    for (const r of stan.lista) {
        const id = (r && (r.id || r.documentId)) || '?';
        const etyka = daneEtykaDanychRekordu(r);
        let akcje = '';
        if (!isKolekcjaChroniona(stan.nazwa)) {
            const nazwaJs = ucieczkaJs(stan.nazwa);
            const idJs = ucieczkaJs(id);
            akcje += '<button type="button" class="btn-danger btn-sm" aria-label="Koszt rekordu ' + ucieczkaHtml(id) + '" onclick="window.daneKosztRekordu(\'' + nazwaJs + '\', \'' + idJs + '\')">Koszt</button> ';
            akcje += '<button type="button" class="btn-danger btn-sm" aria-label="Usuń rekord ' + ucieczkaHtml(id) + '" onclick="window.daneUsunRekordModal(\'' + nazwaJs + '\', \'' + idJs + '\')">Usuń</button>';
        }
        html += '<div class="dane-rekord-modal"><span>' + ucieczkaHtml(id) + '</span><span>' + ucieczkaHtml(etyka) + '</span>' + akcje + '</div>';
    }
    lista.innerHTML = html || '<p class="text-muted">Brak rekordów.</p>';
    const more = document.getElementById('modal-dane-kolekcja-more');
    if (more) {
        more.innerHTML = (stan.nextCursor ? '<button type="button" class="btn-info btn-sm" onclick="window.daneWyladujDalszyStronRekordyModal()">Pokaż więcej</button>' : '');
    }
    const akcjaKontener = document.getElementById('modal-dane-kolekcja-akcje');
    if (akcjaKontener) {
        if (isKolekcjaChroniona(stan.nazwa)) {
            akcjaKontener.innerHTML = '<p class="text-muted">Kolekcja chroniona — rekordy nie mogą być edytowane ani usunięte.</p>';
        } else {
            akcjaKontener.innerHTML = '<button type="button" class="btn-danger" onclick="window.daneRozpocznijUsuniecieWszystkichModal()">Usuń wszystkie wpisy w kolekcji</button>';
        }
    }
}

// Koszt rekordu (brak backendu — informujemy, że funkcja nie jest wdrażana).
window.daneKosztRekordu = async function(nazwa, id) {
    danePokazKomunikat('<span class="text-muted">Koszt rekordu ' + ucieczkaHtml(id) + ' nie jest dostępny (brak implementacji servera).</span>');
};

window.daneUsunRekordModal = async function(nazwa, id) {
    if (!confirm('Czy usunąć rekord ' + id + ' z kolekcji ' + nazwa + '?')) return;
    try {
        const wynik = await daneWywolajDane('deleteAdminDataRecord', { collection: nazwa, documentId: id });
        const brak = daneFunkcjaNiezaimplementowana('deleteAdminDataRecord', wynik);
        if (brak) {
            danePokazKomunikat('<span class="error">' + ucieczkaHtml(brak) + '</span>');
            return;
        }
        const stan = daneModalStan;
        if (stan) {
            stan.lista = stan.lista.filter(r => ((r && (r.id || r.documentId)) || '?') !== id);
            window.daneRenderujModalKolekcja();
        }
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się usunąć rekordu: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
    }
};

window.daneRozpocznijUsuniecieWszystkichModal = async function() {
    if (!daneModalStan) return;
    const nazwa = daneModalStan.nazwa;
    const wpis = prompt('Wpisz nazwę kolekcji, aby potwierdzić usunięcie wszystkich jej wpisów:');
    if (wpis === null) return;
    if (wpis !== nazwa) {
        danePokazKomunikat('<span class="error">Nazwa nie zgadza się z nazwą kolekcji. Usunięto nic.</span>');
        return;
    }
    if (!confirm('Czy na pewno chcesz usunąć wszystkie wpisy z kolekcji ' + nazwa + '?')) return;
    try {
        const start = await daneWywolajDane('startAdminDataDeleteAll', { collection: nazwa, typedName: nazwa });
        const brak = daneFunkcjaNiezaimplementowana('startAdminDataDeleteAll', start);
        if (brak) {
            danePokazKomunikat('<span class="error">' + ucieczkaHtml(brak) + '</span>');
            return;
        }
        if (!start || typeof start !== 'object' || typeof start.jobId !== 'string') {
            danePokazKomunikat(daneKomunikatNieMaPola('jobId', start));
            return;
        }
        const postep = document.getElementById('dane-postep');
        if (postep) postep.innerHTML = '<p class="text-muted">Usuwanie wszystkich wpisów w kolekcji ' + ucieczkaHtml(nazwa) + '…</p>';
        await danePrzetworzZadanie(start.jobId, 'usuniecie');
        await daneWyladujRekordyModal(nazwa);
        window.daneRenderujTabele();
    } catch (e) {
        danePokazKomunikat(`<span class="error">Nie udało się rozpocząć usunięcia wszystkich: ${ucieczkaHtml(daneOpisBłędu(e))}</span>`);
    }
};

window.daneZamknijModalKolecja = function() {
    const modal = document.getElementById('modal-dane-kolekcja');
    if (modal) modal.classList.add('hidden');
    // Powrót fokusa na wiersz kolekcji w liście.
    if (daneModalStan) {
        const nazwa = daneModalStan.nazwa;
        const kontener = document.getElementById('dane-tabela');
        if (kontener) {
            const przyciski = kontener.querySelectorAll('button');
            for (const b of przyciski) {
                if (b.textContent && b.textContent.indexOf(nazwa) !== -1) {
                    b.focus();
                    break;
                }
            }
        }
    }
};

// Zamykanie: przycisk, klik w tło, Escape.
(function() {
    const overlay = document.getElementById('modal-dane-kolekcja');
    if (!overlay) return;
    overlay.addEventListener('click', function(e) {
        if (e.target === overlay) window.daneZamknijModalKolecja();
    });
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && !overlay.classList.contains('hidden')) window.daneZamknijModalKolecja();
    });
})();
