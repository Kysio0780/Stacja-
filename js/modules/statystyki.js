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
            // Stare dokumenty mogą mieć statusy już nieużywane. Nie pokazujemy
            // ich etykiet — grupujemy je jako „status”, bez zmian w bazie.
            const legacyStatusy = { 'zaliczone': true, 'do wyjaśnienia': true };
            const licznikiStatusow = {};
            let misjeWZakresie = 0;
            misjeSnap.forEach(d => {
                const m = d.data();
                const dt = pobierzDateDoObiektu(m.dataUtworzenia || m.data || m.doKiedy);
                if (!dt) return;
                if (!czyDataWZakresie(dt)) return;
                misjeWZakresie++;
                const status = String(m.status || 'brak statusu');
                const statusDoStatystyk = Object.prototype.hasOwnProperty.call(legacyStatusy, status) ? 'status' : status;
                licznikiStatusow[statusDoStatystyk] = (licznikiStatusow[statusDoStatystyk] || 0) + 1;
            });
            const statusy = Object.keys(licznikiStatusow).sort();
            const misjeRows = statusy.map(status =>
                `<tr><td><strong>${ucieczkaHtml(status)}</strong></td><td>${licznikiStatusow[status]}</td></tr>`
            ).join('');
            const zakonczone = licznikiStatusow['zrobione'] || 0;
            const wTrakcie = (licznikiStatusow['nowe'] || 0) + (licznikiStatusow['odebrane'] || 0);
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


// Stan zwinięcia grup w #dane-tabela (przetrwający render)
// Domyślnie wszystkie grupy otwarte
let daneGrupyOtwarte = new Set(['date', 'nodate', 'chronione']);
window.daneZgrupaPrzeklopnij = window.danePrzelaczGrupa = function(klucz) {
    if (daneGrupyOtwarte.has(klucz)) daneGrupyOtwarte.delete(klucz);
    else daneGrupyOtwarte.add(klucz);
    // Przerenderuj listę od razu (lokalnie, bez pobierania z serwera), zachowując filtr
    window.daneRenderujTabele();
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
window.daneRenderujTabele = function() {
    const kontener = document.getElementById('dane-tabela');
    if (!kontener) {
        // console.log('[DEBUG] daneRenderujTabele: no kontener');
        return;
    }
    // console.log('[DEBUG] daneRenderujTabele: calling daneRenderujListeZdalne');
    daneRenderujListeZdalne();
};

window.zaladujDane = async function() {
    window.daneRenderujTabele();
};

// Kompatybilność z routerem (#dane wywołuje window.pokazPodgladKategorii).
window.pokazPodgladKategorii = window.zaladujDane;
// ==================== PODSUMOWA OD SERWERA (getAdminDataSummary) ====================
let danePodsumowieZdalne = null;

// Ładuje podsumowanie zdalne (getAdminDataSummary) i przerenderuje listę.
async function daneWyladujPodsumowieZdalne() {
    const kontener = document.getElementById('dane-tabela');
    const btnPolicz = document.getElementById('dane-policz-rozmiary');
    if (kontener) kontener.innerHTML = '<p class="text-muted">Ładowanie podsumowania z serwera…</p>';
    if (btnPolicz) btnPolicz.disabled = true;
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
    // Włącz przycisk "Policz rozmiary" po załadowaniu danych
    if (btnPolicz) {
        const maKolekcjeDoOszacowania = (danePodsumowieZdalne.collections || []).some(c => !c.protected && c.count && c.count > 0);
        btnPolicz.disabled = !maKolekcjeDoOszacowania;
        if (maKolekcjeDoOszacowania) {
            btnPolicz.title = 'Kliknij, aby policzyć szacunkowe rozmiary kolekcji (5 odczytów na kolekcję)';
        } else {
            btnPolicz.title = 'Brak niechronionych kolekcji z wpisami do oszacowania';
        }
    }
}

window.danePobierzDane = async function() {
    await daneWyladujPodsumowieZdalne();
    // Załaduj też listę użytkowników (raz na sesję)
    await daneWyladujUzytkownikow();
};

// Meta kolekcji z podsumowania zdalnego (lub z wyników analizy jako fallback).
function daneMetaKolekcjiZdalna(nazwa) {
    if ((danePodsumowieZdalne?.collections || []).some(c => c.name === nazwa)) {
        return (danePodsumowieZdalne.collections || []).find(c => c.name === nazwa);
    }
    return null;
}

// Czy kolekcja jest chroniona (systemowa).
function isKolekcjaChroniona(nazwa) {
    const meta = daneMetaKolekcjiZdalna(nazwa);
    return Boolean(meta && meta.protected);
}

// ==================== SEKCJA UID UŻYTKOWNIKÓW ====================
let daneUzytkownicyCache = null; // { lista: [...], zaladowano: boolean }

// Ładuje listę użytkowników z kolekcji 'uzytkownicy' (raz na sesję modułu).
async function daneWyladujUzytkownikow() {
    const listaEl = document.getElementById('dane-uzytkownicy-lista');
    const bladEl = document.getElementById('dane-uzytkownicy-blad');
    const licznikEl = document.getElementById('dane-uzytkownicy-licznik');

    if (daneUzytkownicyCache?.zaladowano) {
        daneRenderujUzytkownikow();
        return;
    }

    if (listaEl) listaEl.innerHTML = '<p class="text-muted">Ładowanie użytkowników…</p>';
    if (bladEl) { bladEl.style.display = 'none'; bladEl.textContent = ''; }

    try {
        const snap = await getDocs(collection(db, 'uzytkownicy'));
        const uzytkownicy = [];
        snap.forEach(docSnap => {
            const d = docSnap.data() || {};
            uzytkownicy.push({
                uid: docSnap.id,
                imie: d.imie || '',
                login: d.login || '',
                rola: d.rola || 'pracownik'
            });
        });

        // Sortuj po imieniu (klucz sortowania: nazwisko, potem reszta)
        uzytkownicy.sort((a, b) => kluczSortowaniaPracownika(a.imie).localeCompare(kluczSortowaniaPracownika(b.imie), 'pl', { sensitivity: 'base' }));

        daneUzytkownicyCache = { lista: uzytkownicy, zaladowano: true };
        if (licznikEl) licznikEl.textContent = uzytkownicy.length;
        daneRenderujUzytkownikow();
    } catch (e) {
        daneUzytkownicyCache = { lista: [], zaladowano: true };
        if (bladEl) { bladEl.textContent = 'Błąd odczytu użytkowników: ' + daneOpisBłędu(e); bladEl.style.display = 'block'; }
        if (licznikEl) licznikEl.textContent = '0';
        if (listaEl) listaEl.innerHTML = '';
    }
}

// Renderuje listę użytkowników w #dane-uzytkownicy-lista.
function daneRenderujUzytkownikow() {
    const listaEl = document.getElementById('dane-uzytkownicy-lista');
    if (!listaEl || !daneUzytkownicyCache) return;

    const uzytkownicy = daneUzytkownicyCache.lista || [];
    if (uzytkownicy.length === 0) {
        listaEl.innerHTML = '<p class="text-muted">Brak użytkowników w bazie.</p>';
        return;
    }

    let html = '<div class="table-responsive"><table class="standard-table" style="text-align:left;">';
    html += '<tr><th>Imię</th><th>Login</th><th>Rola</th><th>UID</th></tr>';
    for (const u of uzytkownicy) {
        const rolaTekst = u.rola === 'admin' ? 'Admin' : 'Pracownik';
        const uidHtml = '<code class="dane-uid-kod" onclick="window.daneKopiujUid(\'' + ucieczkaJs(u.uid) + '\')" title="Kliknij, aby skopiować UID">' + ucieczkaHtml(u.uid) + '</code>';
        html += '<tr><td><strong>' + ucieczkaHtml(u.imie || '—') + '</strong></td><td>' + ucieczkaHtml(u.login || '—') + '</td><td>' + ucieczkaHtml(rolaTekst) + '</td><td>' + uidHtml + '</td></tr>';
    }
    html += '</table></div>';
    listaEl.innerHTML = html;
}

// Przełącza widoczność panelu użytkowników.
window.danePrzelaczUzytkownicy = function() {
    const panel = document.getElementById('dane-uzytkownicy-panel');
    const header = document.getElementById('dane-uzytkownicy-naglowek');
    if (!panel || !header) return;
    const otwarte = panel.style.display !== 'none';
    panel.style.display = otwarte ? 'none' : 'block';
    header.setAttribute('aria-expanded', otwarte ? 'false' : 'true');
    // Jeśli otwieramy po raz pierwszy, załaduj dane
    if (!otwarte && daneUzytkownicyCache === null) {
        daneWyladujUzytkownikow();
    }
};

// Kopiuje UID do schowka z potwierdzeniem.
window.daneKopiujUid = async function(uid) {
    try {
        await navigator.clipboard.writeText(uid);
        // Krótkie potwierdzenie wizualne
        const kodEl = document.querySelector('.dane-uid-kod[onclick*="' + ucieczkaJs(uid) + '"]');
        if (kodEl) {
            const oryginalnyTekst = kodEl.textContent;
            kodEl.textContent = '✓ Skopiowano';
            kodEl.style.color = 'var(--success)';
            setTimeout(() => {
                kodEl.textContent = oryginalnyTekst;
                kodEl.style.color = '';
            }, 1200);
        }
    } catch (e) {
        // Fallback dla starszych przeglądarek / bez HTTPS
        const textarea = document.createElement('textarea');
        textarea.value = uid;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        alert('Skopiowano UID: ' + uid);
    }
};

// Klucz sortowania pracownika (po nazwisku) – wzór z pracownicy.js.
function kluczSortowaniaPracownika(imie) {
    const czesci = String(imie || '').trim().split(/\s+/).filter(Boolean);
    if (czesci.length === 0) return '';
    const nazwisko = czesci[czesci.length - 1];
    return `${nazwisko} ${czesci.join(' ')}`;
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
    
    // Oblicz sumę szacunkową dla kolekcji, które mają szacunek
    let sumaSzacunkowaBajty = 0;
    let liczbaZSzacunkiem = 0;
    // Policz wszystkie kolekcje, które MOGĄ zostać oszacowane (niechronione, count > 0)
    let liczbaMozliwychDoOszacowania = 0;
    for (const c of wszystkie) {
        if (!c.protected && c.count && c.count > 0) {
            liczbaMozliwychDoOszacowania++;
        }
        const szacunek = daneSzacunkiRozmiaru.get(c.name);
        if (szacunek && szacunek.estimatedBytes && !szacunek.brakProbki && !szacunek.blad) {
            sumaSzacunkowaBajty += szacunek.estimatedBytes;
            liczbaZSzacunkiem++;
        }
    }
    
    const grupy = [
        { klucz: 'date', tytul: 'Kolekcje z datą', pass: c => c.dateSupport && !c.protected },
        { klucz: 'nodate', tytul: 'Kolekcje bez daty', pass: c => !c.dateSupport && !c.protected },
        { klucz: 'chronione', tytul: 'Chronione', pass: c => c.protected }
    ];
    let html = '';
    
    // Dodaj wiersz sumy na górze (tylko jeśli są oszacowane kolekcje)
    if (liczbaZSzacunkiem > 0 || liczbaMozliwychDoOszacowania > 0) {
        const podpisSumy = liczbaMozliwychDoOszacowania > 0
            ? `Suma szacunkowa (${liczbaZSzacunkiem} z ${liczbaMozliwychDoOszacowania} kolekcji)`
            : `Suma szacunkowa (${liczbaZSzacunkiem} kolekcji)`;
        html += `<div class="dane-suma" style="padding: 8px 12px; background: var(--bg-secondary); border-bottom: 1px solid var(--border-color); font-weight: 600; display: flex; justify-content: space-between; align-items: center;">
            <span>${podpisSumy}</span>
            <span>${liczbaZSzacunkiem > 0 ? daneFormatujRozmiar(sumaSzacunkowaBajty) : '—'}</span>
        </div>`;
    }
    
    // Uwaga o rozliczaniu Firestore
    html += `<div class="dane-uwaga" style="padding: 6px 12px; background: #fff3cd; border-bottom: 1px solid var(--border-color); font-size: 0.85em; color: #856404;">
        ⚠️ Uwaga: Firestore dolicza indeksy i min. 1 KB/dokument przy rozliczaniu zapisu. Powyższe wartości to szacunki rozmiaru samej treści JSON.
    </div>`;
    
    for (const g of grupy) {
        const wiersze = wszystkie.filter(g.pass);
        const otwarte = daneGrupyOtwarte.has(g.klucz);
        const panelId = 'dane-grupa-panel-' + g.klucz;
        const header = `<button type="button" class="dane-grupa-header" role="button" tabindex="0" aria-expanded="${otwarte}" aria-controls="${panelId}" onclick="window.danePrzelaczGrupa('${g.klucz}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.danePrzelaczGrupa('${g.klucz}')}">${g.tytul} (${wiersze.length})</button>`;
        const zablokowane = !otwarte;
        const wierszeHtml = wiersze.map(c => {
            const nazwaJs = ucieczkaJs(c.name);
            const chip = c.protected ? 'chroniona' : (c.dateSupport ? 'z datą' : 'bez daty');
            const szacunek = daneSzacunkiRozmiaru.get(c.name);
            let rozmiarHtml = '—';
            if (szacunek) {
                if (szacunek.estimatedBytes && !szacunek.brakProbki && !szacunek.blad) {
                    rozmiarHtml = daneFormatujRozmiar(szacunek.estimatedBytes);
                } else if (szacunek.blad) {
                    rozmiarHtml = '<span class="text-danger" title="' + ucieczkaHtml(szacunek.bladTresc || 'błąd') + '">błąd</span>';
                } else if (szacunek.brakProbki) {
                    rozmiarHtml = '<span class="text-muted">brak próbki</span>';
                }
            } else if (!c.protected && c.count && c.count > 0) {
                // Kolekcja niechroniona, count > 0, ale nie ma jeszcze szacunku (nie kliknięto "Policz rozmiary" i nie otwarto modala)
                rozmiarHtml = '<span class="text-muted">nie policzono</span>';
            } else if (c.protected || c.count === 0) {
                // Chroniona lub pusta - pokaż —
                rozmiarHtml = '—';
            }
            return `<button type="button" class="dane-kol-row" onclick="window.daneOtworzKolekcja('${nazwaJs}')" aria-label="Otwórz ${ucieczkaHtml(c.name)}">
                <span class="dane-kol-nazwa">${ucieczkaHtml(c.name)} (${c.count}) <span class="dane-kol-chip">${chip}</span></span>
                <span class="dane-kol-rozmiar" style="margin-left: auto; font-family: monospace; font-size: 0.9em; color: var(--text-muted);">${rozmiarHtml}</span>
            </button>`;
        }).join('');
        html += `<div class="dane-grupa" data-grupa="${g.klucz}">${header}<div id="${panelId}" class="dane-grupa-panel"${zablokowane ? ' style="display:none"' : ''}>${wierszeHtml}</div></div>`;
    }
    kontener.innerHTML = `<div class="dane-grupy">${html}</div>` +
        (wszystkie.length ? '' : '<p class="text-muted">Brak kolekcji pasujących do filtra.</p>');
}

// ==================== MODAL KOLEKCJI DANYCH ====================
let daneModalStan = null; // { nazwa, lista: [rekordy], nextCursor }
const DANE_REKORDY_STRONA = 20;

// Szacunkowe rozmiary kolekcji (klucz: nazwa kolekcji, wartość: { avgBytes, count, estimatedBytes })
const daneSzacunkiRozmiaru = new Map();

/**
 * Oblicza szacunkowy rozmiar kolekcji na podstawie pobranych rekordów.
 * @param {Array} rekordy - tablica rekordów z modalu (max 20)
 * @param {number} totalCount - całkowita liczba wpisów z podsumowania
 * @returns {Object|null} { avgBytes, count, estimatedBytes, estimatedKB } lub null jeśli brak danych
 */
function daneObliczSzacunekRozmiaru(rekordy, totalCount) {
    if (!rekordy || !rekordy.length || !totalCount || totalCount <= 0) return null;
    try {
        const encoder = new TextEncoder();
        let totalBytes = 0;
        for (const r of rekordy) {
            // Usuń pola systemowe przed serializacją
            const kopia = { ...r };
            delete kopia.id;
            delete kopia.documentId;
            const json = JSON.stringify(kopia);
            totalBytes += encoder.encode(json).length;
        }
        const avgBytes = totalBytes / rekordy.length;
        const estimatedBytes = Math.round(avgBytes * totalCount);
        const estimatedKB = Math.round(estimatedBytes / 1024);
        return { avgBytes: Math.round(avgBytes), count: totalCount, estimatedBytes, estimatedKB };
    } catch (e) {
        console.warn('Błąd obliczania szacunku rozmiaru:', e);
        return null;
    }
}

/**
 * Formatuje bajty na czytelny ciąg (KB, MB).
 * @param {number} bytes
 * @returns {string}
 */
function daneFormatujRozmiar(bytes) {
    if (bytes < 1024) return bytes + ' B';
    const kb = bytes / 1024;
    if (kb < 1024) return Math.round(kb) + ' KB';
    return (kb / 1024).toFixed(1) + ' MB';
}

/**
 * Oblicza szacunkowe rozmiary dla wszystkich niechronionych kolekcji z count > 0.
 * Wywołuje listAdminDataRecords z pageSize: 5 dla każdej kolekcji.
 * Wyniki zapisuje w daneSzacunkiRozmiaru i przerenderowuje listę.
 */
window.danePoliczRozmiaryWszystkich = async function() {
    const btn = document.getElementById('dane-policz-rozmiary');
    const statusEl = document.getElementById('dane-policz-rozmiary-status');
    if (!btn || !danePodsumowieZdalne) return;

    // Znajdź kolekcje do oszacowania: niechronione, count > 0
    const kolekcjeDoOszacowania = (danePodsumowieZdalne.collections || [])
        .filter(c => !c.protected && c.count && c.count > 0);

    if (kolekcjeDoOszacowania.length === 0) {
        if (statusEl) statusEl.textContent = 'Brak kolekcji do oszacowania (chronione lub puste).';
        return;
    }

    // Koszt: 5 odczytów na kolekcję
    const kosztOdczytow = kolekcjeDoOszacowania.length * 5;
    if (statusEl) statusEl.textContent = `Liczenie ${kolekcjeDoOszacowania.length} kolekcji (koszt: ${kosztOdczytow} odczytów)…`;

    btn.disabled = true;
    btn.innerHTML = '<svg class="bi" aria-hidden="true"><use href="#bi-hourglass"/></svg>Liczenie…';

    let policzono = 0;
    let bledy = 0;
    const komunikatyBledow = [];

    for (const kol of kolekcjeDoOszacowania) {
        policzono++;
        if (statusEl) statusEl.textContent = `Liczę ${policzono} z ${kolekcjeDoOszacowania.length}: ${ucieczkaHtml(kol.name)}…`;

        try {
            const wynik = await daneWywolajDane('listAdminDataRecords', {
                collection: kol.name,
                pageSize: 5
            });

            if (wynik && wynik.error && wynik.error.message) {
                throw new Error(wynik.error.message);
            }
            const brak = daneFunkcjaNiezaimplementowana('listAdminDataRecords', wynik);
            if (brak) throw new Error(brak);
            if (!wynik || !Array.isArray(wynik.records)) {
                throw new Error('Odpowiedź nie zawiera records');
            }

            const szacunek = daneObliczSzacunekRozmiaru(wynik.records, kol.count);
            if (szacunek) {
                daneSzacunkiRozmiaru.set(kol.name, szacunek);
            } else {
                // Brak rekordów do próbki
                daneSzacunkiRozmiaru.set(kol.name, { avgBytes: 0, count: kol.count, estimatedBytes: 0, estimatedKB: 0, brakProbki: true });
            }
        } catch (e) {
            bledy++;
            komunikatyBledow.push(`${kol.name}: ${daneOpisBłędu(e)}`);
            // Oznacz jako błąd - nie ma szacunku
            daneSzacunkiRozmiaru.set(kol.name, { avgBytes: 0, count: kol.count, estimatedBytes: 0, estimatedKB: 0, blad: true, bladTresc: String(e.message || e) });
        }
    }

    // Przerenderuj listę z nowymi szacunkami
    window.daneRenderujTabele();

    // Przywróć przycisk
    btn.disabled = false;
    btn.innerHTML = '<svg class="bi" aria-hidden="true"><use href="#bi-arrow-clockwise"/></svg>Przelicz rozmiary';

    // Podsumowanie
    const liczbaZSzacunkiem = kolekcjeDoOszacowania.length - bledy;
    if (statusEl) {
        if (bledy === 0) {
            statusEl.textContent = `Policzono ${liczbaZSzacunkiem} kolekcji (${kosztOdczytow} odczytów).`;
        } else {
            statusEl.textContent = `Policzono ${liczbaZSzacunkiem} z ${kolekcjeDoOszacowania.length} (${bledy} błędów, ${kosztOdczytow} odczytów). Szczegóły w konsoli.`;
        }
    }

    if (bledy > 0) {
        console.warn('Błędy przy szacowaniu rozmiarów:', komunikatyBledow);
    }
};

window.daneOtworzKolekcja = async function(nazwa) {
    // Sprawdź czy kolekcja jest chroniona - jeśli tak, pokaż modal od razu bez wywołania serwera
    if (isKolekcjaChroniona(nazwa)) {
        const tytul = document.getElementById('modal-dane-kolekcja-tytul');
        if (tytul) tytul.textContent = nazwa + ' — chroniona';
        const modal = document.getElementById('modal-dane-kolekcja');
        if (modal) modal.classList.remove('hidden');
        const lista = document.getElementById('modal-dane-kolekcja-lista');
        if (lista) {
            // Pobierz liczbę wpisów z podsumowania jeśli dostępna
            const meta = daneMetaKolekcjiZdalna(nazwa);
            const count = meta ? meta.count : '?';
            lista.innerHTML = '<p class="text-muted">Kolekcja chroniona — tylko wgląd w metadane, wpisów nie można przeglądać ani usuwać.</p>' +
                '<p class="text-muted" style="margin-top:8px;">Liczba wpisów: ' + count + '</p>';
        }
        const akcjaKontener = document.getElementById('modal-dane-kolekcja-akcje');
        if (akcjaKontener) {
            akcjaKontener.innerHTML = '<p class="text-muted">Kolekcja chroniona — rekordy nie mogą być edytowane ani usunięte.</p>';
        }
        const more = document.getElementById('modal-dane-kolekcja-more');
        if (more) more.innerHTML = '';
        return;
    }

    const tytul = document.getElementById('modal-dane-kolekcja-tytul');
    if (tytul) tytul.textContent = nazwa + ' — ładowanie…';
    const modal = document.getElementById('modal-dane-kolekcja');
    if (modal) modal.classList.remove('hidden');
    const lista = document.getElementById('modal-dane-kolekcja-lista');
    if (lista) lista.innerHTML = '<p class="text-muted">Ładowanie wpisów…</p>';
    await daneWyladujRekordyModal(nazwa);
};

async function daneWyladujRekordyModal(nazwa) {
    const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
    try {
        const wynik = await daneWywolajDane('listAdminDataRecords', { collection: nazwa, pageSize: DANE_REKORDY_STRONA });
        // Obsługa błędów zwracanych w payloadzie (dla kompatybilności z mockami i niektórymi trybami)
        if (wynik && wynik.error && wynik.error.message) {
            if (bladModalEl) {
                bladModalEl.textContent = wynik.error.message;
                bladModalEl.classList.remove('hidden');
            }
            return;
        }
        const brak = daneFunkcjaNiezaimplementowana('listAdminDataRecords', wynik);
        if (brak) {
            if (bladModalEl) {
                bladModalEl.textContent = brak;
                bladModalEl.classList.remove('hidden');
            }
            return;
        }
        if (!wynik || !Array.isArray(wynik.records)) {
            if (bladModalEl) {
                bladModalEl.textContent = daneKomunikatNieMaPola('records', wynik);
                bladModalEl.classList.remove('hidden');
            }
            return;
        }
        daneModalStan = { nazwa: nazwa, lista: wynik.records, nextCursor: wynik.nextCursor || null };
    } catch (e) {
        if (bladModalEl) {
            bladModalEl.textContent = 'Nie udało się pobrać rekordów: ' + daneOpisBłędu(e);
            bladModalEl.classList.remove('hidden');
        }
        return;
    }
    if (bladModalEl) {
        bladModalEl.classList.add('hidden');
        bladModalEl.textContent = '';
    }
    window.daneRenderujModalKolekcja();
}

window.daneWyladujDalszyStronRekordyModal = async function() {
    const stan = daneModalStan;
    if (!stan || !stan.nextCursor) return;
    const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
    try {
        const wynik = await daneWywolajDane('listAdminDataRecords', { collection: stan.nazwa, pageSize: DANE_REKORDY_STRONA, cursor: stan.nextCursor });
        if (!wynik || !Array.isArray(wynik.records)) return;
        stan.lista = stan.lista.concat(wynik.records);
        stan.nextCursor = wynik.nextCursor || null;
    } catch (e) {
        if (bladModalEl) {
            bladModalEl.textContent = 'Nie udało się pobrać kolejnej strony rekordów: ' + daneOpisBłędu(e);
            bladModalEl.classList.remove('hidden');
        }
        return;
    }
    if (bladModalEl) {
        bladModalEl.classList.add('hidden');
        bladModalEl.textContent = '';
    }
    window.daneRenderujModalKolekcja();
};

function daneRenderujModalKolekcja() {
    const lista = document.getElementById('modal-dane-kolekcja-lista');
    if (!lista || !daneModalStan) return;
    // Wyczyść błąd przy przerenderowaniu
    const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
    if (bladModalEl) {
        bladModalEl.classList.add('hidden');
        bladModalEl.textContent = '';
    }
    const stan = daneModalStan;
    const tytul = document.getElementById('modal-dane-kolekcja-tytul');
    
    // Oblicz szacunek rozmiaru jeśli mamy rekordy i podsumowanie
    let szacunekInfo = '';
    const meta = daneMetaKolekcjiZdalna(stan.nazwa);
    if (meta && meta.count && stan.lista.length > 0) {
        const szacunek = daneObliczSzacunekRozmiaru(stan.lista, meta.count);
        if (szacunek) {
            daneSzacunkiRozmiaru.set(stan.nazwa, szacunek);
            szacunekInfo = ' — ok. ' + daneFormatujRozmiar(szacunek.estimatedBytes) + ' (szacunek z ' + stan.lista.length + ' wpisów)';
        }
    }
    
    if (tytul) tytul.textContent = stan.nazwa + ' — ' + stan.lista.length + ' wpisów' + szacunekInfo;
    let html = '';
    for (const r of stan.lista) {
        const id = (r && (r.id || r.documentId)) || '?';
        const etyka = daneEtykaDanychRekordu(r);
        let akcje = '';
        if (!isKolekcjaChroniona(stan.nazwa)) {
            const nazwaJs = ucieczkaJs(stan.nazwa);
            const idJs = ucieczkaJs(id);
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


window.daneUsunRekordModal = async function(nazwa, id) {
    // Potwierdzenie przez modal zamiast window.confirm()
    try {
        await daneOtworzModalPotwierdzenie('rekord', nazwa, id);
    } catch (e) {
        return; // Anulowano
    }

    // Pokaż błąd w modalu kolekcji (nie na stronie)
    const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
    if (bladModalEl) {
        bladModalEl.classList.add('hidden');
        bladModalEl.textContent = '';
    }

    try {
        const wynik = await daneWywolajDane('deleteAdminDataRecord', { collection: nazwa, documentId: id });
        const brak = daneFunkcjaNiezaimplementowana('deleteAdminDataRecord', wynik);
        if (brak) {
            if (bladModalEl) {
                bladModalEl.textContent = brak;
                bladModalEl.classList.remove('hidden');
            }
            return;
        }
        const stan = daneModalStan;
        if (stan) {
            stan.lista = stan.lista.filter(r => ((r && (r.id || r.documentId)) || '?') !== id);
            window.daneRenderujModalKolekcja();
        }
        await daneWyladujPodsumowieZdalne();
    } catch (e) {
        if (bladModalEl) {
            bladModalEl.textContent = 'Nie udało się usunąć rekordu: ' + daneOpisBłędu(e);
            bladModalEl.classList.remove('hidden');
        }
    }
};

window.daneRozpocznijUsuniecieWszystkichModal = async function() {
    if (!daneModalStan) return;
    const nazwa = daneModalStan.nazwa;

    // Krok 1: Wpisanie nazwy kolekcji (zamiast prompt)
    try {
        await daneOtworzModalPotwierdzenie('wszystkie', nazwa);
    } catch (e) {
        return; // Anulowano
    }

    // Krok 2: Ostrzeżenie dla kolekcji z datą + potwierdzenie końcowe
    const meta = daneMetaKolekcjiZdalna(nazwa);
    const maDateSupport = Boolean(meta && meta.dateSupport);
    let tresc = 'To usunie <strong>wszystkie</strong> wpisy z kolekcji <strong>' + ucieczkaHtml(nazwa) + '</strong>.';
    if (maDateSupport) {
        tresc += '<br><br>⚠️ <strong>Uwaga:</strong> to kolekcja z datami — usuniesz <strong>CAŁĄ historię</strong>, nie tylko zakres.';
    }

    // Używamy daneOtworzModalPotwierdzenie z typem 'wszystkie-final' (bez pola input)
    try {
        await daneOtworzModalPotwierdzenie('wszystkie-final', nazwa, null, tresc);
    } catch (e) {
        return; // Anulowano
    }

    // Tutaj następuje po potwierdzeniu (resolve) lub anulowaniu (reject)
    try {
        const start = await daneWywolajDane('startAdminDataDeleteAll', { collection: nazwa, typedName: nazwa });
        const brak = daneFunkcjaNiezaimplementowana('startAdminDataDeleteAll', start);
        if (brak) {
            const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
            if (bladModalEl) {
                bladModalEl.textContent = brak;
                bladModalEl.classList.remove('hidden');
            }
            return;
        }
        if (!start || typeof start !== 'object' || typeof start.jobId !== 'string') {
            const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
            if (bladModalEl) {
                bladModalEl.textContent = daneKomunikatNieMaPola('jobId', start);
                bladModalEl.classList.remove('hidden');
            }
            return;
        }
        const postep = document.getElementById('dane-postep');
        if (postep) postep.innerHTML = '<p class="text-muted">Usuwanie wszystkich wpisów w kolekcji ' + ucieczkaHtml(nazwa) + '…</p>';
        await danePrzetworzZadanie(start.jobId, 'usuniecie');
        await daneWyladujRekordyModal(nazwa);
        await daneWyladujPodsumowieZdalne();
    } catch (e) {
        const bladModalEl = document.getElementById('modal-dane-kolekcja-blad');
        if (bladModalEl) {
            bladModalEl.textContent = 'Nie udało się rozpocząć usunięcia wszystkich: ' + daneOpisBłędu(e);
            bladModalEl.classList.remove('hidden');
        }
    }
};

window.daneZamknijModalKoleja = window.daneZamknijModalKolecja = function() {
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

// ==================== MODAL POTWIERDZENIA (zastępuje window.confirm/prompt) ====================
// Stan potwierdzenia: { typ: 'rekord'|'wszystkie', nazwa, id?, resolve, reject }
let danePotwierdzenieStan = null;

/** Otwiera modal potwierdzenia.
 * @param {'rekord'|'wszystkie'|'wszystkie-final'} typ
 * @param {string} nazwa - nazwa kolekcji
 * @param {string} [id] - ID rekordu (dla typ='rekord')
 * @param {string} [trescWlasna] - Własna treść HTML (dla typ='wszystkie-final')
 * @returns {Promise<void>} - rozstrzygnięte gdy użytkownik kliknie Potwierdź/Anuluj
 */
window.daneOtworzModalPotwierdzenie = function(typ, nazwa, id, trescWlasna) {
    return new Promise((resolve, reject) => {
        const modal = document.getElementById('modal-dane-potwierdzenie');
        const tytul = document.getElementById('modal-dane-potwierdzenie-tytul');
        const tresc = document.getElementById('modal-dane-potwierdzenie-tresc');
        const inputBox = document.getElementById('modal-dane-potwierdzenie-input');
        const inputLabel = document.getElementById('dane-potwierdzenie-input-label');
        const inputPole = document.getElementById('dane-potwierdzenie-input-pole');
        const bladEl = document.getElementById('modal-dane-potwierdzenie-blad');
        const btnOk = document.getElementById('modal-dane-potwierdzenie-btn-ok');

        // Reset
        bladEl.classList.add('hidden');
        bladEl.textContent = '';
        inputPole.value = '';
        inputBox.classList.add('hidden');

        if (typ === 'rekord') {
            tytul.textContent = 'Potwierdź usunięcie rekordu';
            tresc.innerHTML = 'Czy na pewno chcesz usunąć rekord <code>' + ucieczkaHtml(id) + '</code> z kolekcji <strong>' + ucieczkaHtml(nazwa) + '</strong>?';
            btnOk.textContent = 'Usuń';
        } else if (typ === 'wszystkie-final') {
            tytul.textContent = 'Ostateczne potwierdzenie';
            tresc.innerHTML = trescWlasna || 'To usunie <strong>wszystkie</strong> wpisy z kolekcji <strong>' + ucieczkaHtml(nazwa) + '</strong>.';
            btnOk.textContent = 'Usuń wszystkie';
        } else {
            tytul.textContent = 'Potwierdź usunięcie wszystkich wpisów';
            tresc.innerHTML = 'To usunie <strong>wszystkie</strong> wpisy z kolekcji <strong>' + ucieczkaHtml(nazwa) + '</strong>.';
            // Dodaj pole do wpisania nazwy kolekcji
            inputLabel.textContent = 'Wpisz nazwę kolekcji, aby potwierdzić:';
            inputPole.placeholder = nazwa;
            inputBox.classList.remove('hidden');
            btnOk.textContent = 'Usuń wszystkie';
        }

        danePotwierdzenieStan = { typ, nazwa, id, resolve, reject };
        modal.classList.remove('hidden');
        // Fokus na przycisk Anuluj (bezpieczniejszy default)
        const btnAnuluj = modal.querySelector('.btn-neutral');
        if (btnAnuluj) btnAnuluj.focus();
    });
};

/** Zamknięcie modalu potwierdzenia (Anuluj / klik w tło / Escape). */
window.daneZamknijModalPotwierdzenie = function() {
    const modal = document.getElementById('modal-dane-potwierdzenie');
    if (modal) modal.classList.add('hidden');
    if (danePotwierdzenieStan) {
        danePotwierdzenieStan.reject(new Error('Anulowano'));
        danePotwierdzenieStan = null;
    }
};

/** Potwierdzenie (klik w Potwierdź/Usuń). */
window.danePotwierdzModal = function() {
    const stan = danePotwierdzenieStan;
    if (!stan) return Promise.resolve();

    const inputPole = document.getElementById('dane-potwierdzenie-input-pole');
    const bladEl = document.getElementById('modal-dane-potwierdzenie-blad');

    if (stan.typ === 'wszystkie') {
        const wpis = inputPole.value.trim();
        if (wpis !== stan.nazwa) {
            bladEl.textContent = 'Nazwa nie zgadza się z nazwą kolekcji.';
            bladEl.classList.remove('hidden');
            inputPole.focus();
            // Zwróć oryginalny promise (który jest w stan.resolve/reject) - 
            // on się rozstrzygnie dopiero przy poprawnym wpisaniu i kliknięciu Potwierdź
            // lub przy Anuluj. Tutaj po prostu nie rozstrzygamy go.
            return new Promise((resolve, reject) => {
                // Nie wywołujemy resolve/reject - promise czeka na kolejną próbę
            });
        }
    }
    // 'wszystkie-final' nie wymaga walidacji - tylko potwierdzenie

    // Sukces - zamknij modal i rozstrzygnij promise
    const modal = document.getElementById('modal-dane-potwierdzenie');
    modal.classList.add('hidden');
    danePotwierdzenieStan = null;
    stan.resolve();
    return Promise.resolve();
};

// Zamykanie modalu potwierdzenia: klik w tło, Escape.
(function() {
    const overlay = document.getElementById('modal-dane-potwierdzenie');
    if (!overlay) return;
    overlay.addEventListener('click', function(e) {
        if (e.target === overlay) window.daneZamknijModalPotwierdzenie();
    });
    document.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && !overlay.classList.contains('hidden')) window.daneZamknijModalPotwierdzenie();
    });
})();

// Zamykanie: przycisk, klik w tło, Escape (dla modal-dane-kolekcja).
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
