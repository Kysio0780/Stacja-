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

window.toggleCleanupCustomDate = () => {
    const val = document.getElementById('cleanup-zakres').value;
    document.getElementById('cleanup-custom-box').classList.toggle('hidden', val !== 'custom');
};

window.uruchomProcedureUsuwaniaDanych = async function() {
    const wybor = document.getElementById('cleanup-zakres').value;
    let dataGraniczna;

    if (wybor === 'custom') {
        const customVal = document.getElementById('cleanup-custom-date').value;
        const parsed = pobierzDateDoObiektu(customVal);
        if (!parsed) return alert("Wybierz poprawną datę graniczną!");
        dataGraniczna = normalizujDzien(parsed);
    } else {
        const miesiace = parseInt(wybor, 10);
        if (!Number.isFinite(miesiace) || miesiace <= 0) return alert("Wybierz poprawny zakres czyszczenia.");
        const dzisiaj = normalizujDzien(new Date());
        dataGraniczna = new Date(dzisiaj.getFullYear(), dzisiaj.getMonth() - miesiace, dzisiaj.getDate());
    }

    if (!confirm(`⚠️ OSTRZEŻENIE: Zamierzasz trwale usunąć dane starsze niż ${formatujDateLokalna(dataGraniczna)}.\nKontynuować?`)) return;
    if (!confirm(`🔴 DRUGIE POTWIERDZENIE: Tej operacji NIE DA SIĘ cofnąć. Kliknij OK, aby wykonać usunięcie.`)) return;

    const granica = dataGraniczna.getTime();
    const polaDat = ['data', 'doKiedy', 'dataUtworzenia', 'czasModyfikacji', 'updatedAt', 'timestamp'];

    try {
        for (const kol of ['sprzedaz', 'misje', 'prosby_o_zmiany', 'wiadomosci']) {
            const snap = await getDocs(collection(db, kol));
            for (const d of snap.docs) {
                const rekord = d.data();
                let dataRekordu = null;
                for (const pole of polaDat) {
                    const parsed = pobierzDateDoObiektu(rekord[pole]);
                    if (parsed) { dataRekordu = normalizujDzien(parsed); break; }
                }
                // Rekordy bez rozpoznawalnej daty zostawiamy nietknięte — nie ryzykujemy utraty danych.
                if (dataRekordu && dataRekordu.getTime() < granica) {
                    await deleteDoc(doc(db, kol, d.id));
                }
            }
        }
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        alert("Operacja czyszczenia zakończona pomyślnie.");
    } catch (e) { alert("Błąd podczas usuwania danych: " + e.message); }
};

const DANE_KATEGORIE = ['sprzedaz', 'misje', 'sprzatanie', 'prosby_o_zmiany', 'wiadomosci'];
const DANE_POLA_DATY = ['data', 'dataUtworzenia', 'doKiedy', 'czasModyfikacji', 'updatedAt', 'timestamp'];

function nazwaKategoriiDanych(kol) {
    return kol === 'sprzedaz' ? 'Sprzedaż' :
           kol === 'misje' ? 'Misje' :
           kol === 'sprzatanie' ? 'Sprzątanie' :
           kol === 'prosby_o_zmiany' ? 'Prośby o zmianę' :
           kol === 'wiadomosci' ? 'Wiadomości' : kol;
}

// Data dokumentu w kategorii (poza sprzątaniem, które ma daty na poziomie wpisów półek).
function czyDokumentDanychWZakresie(dokument, odData, doData) {
    const rekord = dokument.data() || {};
    for (const pole of DANE_POLA_DATY) {
        const parsed = pobierzDateDoObiektu(rekord[pole]);
        if (parsed) {
            const t = normalizujDzien(parsed).getTime();
            return t >= odData.getTime() && t <= doData.getTime();
        }
    }
    // Dokument bez rozpoznawalnej daty zostaje nietknięty.
    return false;
}

// Sprzątanie: data siedzi przy wpisie półki (dataSprawdzenia), a dokument miesięczny
// (ID "RRRR-MM_okres") trzyma wiele wpisów. Plan usuwania obejmuje tylko wpisy w zakresie,
// pozostałe wpisy i pozostałe pola dokumentu zostają.
function zbudujPlanSprzatania(dokument, odData, doData) {
    const dane = dokument.data() || {};
    const polki = dane.półki;
    if (!polki || typeof polki !== 'object') return null;

    const pozostale = {};
    const klucze = [];
    for (const [klucz, wpis] of Object.entries(polki)) {
        const dataWpisu = wpis && typeof wpis === 'object'
            ? (pobierzDateDoObiektu(wpis.dataSprawdzenia) || pobierzDateDoObiektu(wpis.data))
            : null;
        const t = dataWpisu ? normalizujDzien(dataWpisu).getTime() : null;
        if (t !== null && t >= odData.getTime() && t <= doData.getTime()) klucze.push(klucz);
        else pozostale[klucz] = wpis; // poza zakresem lub bez daty — zostaje
    }
    if (!klucze.length) return null;

    // Dokument usuwamy tylko wtedy, gdy nie zostaje w nim żaden wpis i nie ma innych pól.
    const tylkoPolkiIUpdate = Object.keys(dane).every(k => k === 'półki' || k === 'updatedAt');
    return {
        id: dokument.id,
        klucze,
        pozostale,
        usunDokument: !Object.keys(pozostale).length && tylkoPolkiIUpdate
    };
}

window.pokazPodgladKategorii = async function() {
    try {
        let html = '<h4>Liczba wpisów według kategorii:</h4><div style="margin-top: 12px;">';
        for (const kol of DANE_KATEGORIE) {
            const snap = await getDocs(collection(db, kol));
            const liczba = snap.docs.length;
            html += `<div style="margin: 8px 0;"><strong>${nazwaKategoriiDanych(kol)}:</strong> ${liczba} wpisów</div>`;
        }
        html += '</div>';
        document.getElementById('dane-results').innerHTML = html;
    } catch (e) {
        document.getElementById('dane-results').innerHTML = `<span class='error'>Błąd: ${ucieczkaHtml(e.message)}</span>`;
    }
};

// Usuwanie tylko wpisów z wybranej kategorii, których data mieści się w zakresie od–do.
window.usunDaneKategoriiZakresu = async function() {
    const wybor = (document.getElementById('dane-kategoria')?.value || '').trim();
    if (!wybor) return alert('Wybierz kategorię. Usuwanie bez wyboru kategorii jest zablokowane.');
    const kategorie = wybor === 'wszystkie' ? DANE_KATEGORIE.slice() : [wybor];

    const odParsed = pobierzDateDoObiektu(document.getElementById('dane-od')?.value);
    const doParsed = pobierzDateDoObiektu(document.getElementById('dane-do')?.value);
    if (!odParsed || !doParsed) return alert('Wybierz obie daty: "od" i "do".');
    const odData = normalizujDzien(odParsed);
    const doData = normalizujDzien(doParsed);
    if (odData.getTime() > doData.getTime()) return alert('Data "od" nie może być późniejsza niż data "do".');

    const etykietaKategorii = wybor === 'wszystkie' ? 'wszystkie kategorie' : nazwaKategoriiDanych(wybor);
    const etykietaZakresu = `${formatujDateLokalna(odData)} – ${formatujDateLokalna(doData)}`;

    try {
        const dokumentyDoUsuniecia = [];
        const wpisySprzatania = [];
        for (const kol of kategorie) {
            const snap = await getDocs(collection(db, kol));
            if (kol === 'sprzatanie') {
                for (const d of snap.docs) {
                    const plan = zbudujPlanSprzatania(d, odData, doData);
                    if (plan) wpisySprzatania.push(plan);
                }
                continue;
            }
            for (const d of snap.docs) {
                if (czyDokumentDanychWZakresie(d, odData, doData)) dokumentyDoUsuniecia.push({ kol, id: d.id });
            }
        }

        const liczbaWpisowSprzatania = wpisySprzatania.reduce((suma, plan) => suma + plan.klucze.length, 0);
        const liczbaDoUsuniecia = dokumentyDoUsuniecia.length + liczbaWpisowSprzatania;

        if (!liczbaDoUsuniecia) {
            return alert(`Brak wpisów do usunięcia: ${etykietaKategorii}, zakres ${etykietaZakresu}.`);
        }

        const opisSprzatania = liczbaWpisowSprzatania
            ? `\nW tym sprzątanie: ${liczbaWpisowSprzatania} wpisów półek (zachowuję pozostałe wpisy w tych samych dokumentach).`
            : '';
        if (!confirm(`⚠️ Usunąć ${liczbaDoUsuniecia} wpisów?\nKategoria: ${etykietaKategorii}\nZakres: ${etykietaZakresu}${opisSprzatania}`)) return;
        if (!confirm('🔴 OSTATNIE POTWIERDZENIE: Tej operacji NIE DA SIĘ cofnąć. Kliknij OK, aby trwale usunąć wybrane wpisy.')) return;

        let usunieto = 0;
        for (const wpis of dokumentyDoUsuniecia) {
            await deleteDoc(doc(db, wpis.kol, wpis.id));
            usunieto++;
        }
        for (const plan of wpisySprzatania) {
            const ref = doc(db, 'sprzatanie', plan.id);
            if (plan.usunDokument) {
                await deleteDoc(ref);
            } else {
                // Podmiana całej mapy półki (bez merge) — usunięte klucze znikają, pozostałe i inne pola zostają.
                await updateDoc(ref, { półki: plan.pozostale, updatedAt: new Date().toISOString() });
            }
            usunieto += plan.klucze.length;
        }
        alert(`Usunięto ${usunieto} wpisów: ${etykietaKategorii}, zakres ${etykietaZakresu}.`);
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        await window.pokazPodgladKategorii();
    } catch (e) {
        alert('Błąd podczas usuwania danych: ' + e.message);
    }
};

window.usunDaneAplikacji = async function() {
    if (!confirm('⚠️ Czy na pewno chcesz usunąć wszystkie dane aplikacji? Ta operacja nie może zostać cofnięta.')) return;
    if (!confirm('🔴 NASTĘPSTWO: Tej operacji NIE DA SIĘ cofnąć. Kliknij OK, aby usunąć dane.')) return;

    try {
        let usunieto = 0;
        for (const kol of DANE_KATEGORIE) {
            const snap = await getDocs(collection(db, kol));
            for (const d of snap.docs) {
                await deleteDoc(doc(db, kol, d.id));
                usunieto++;
            }
        }
        alert(`Usunięto ${usunieto} wpisów z aplikacji.`);
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
    } catch (e) {
        alert("Błąd podczas usuwania danych: " + e.message);
    }
};

window.usunDaneSerwera = async function() {
    if (!confirm('⚠️ OSTRZEŻENIE: Na pewno chcesz trwale usunąć WSZYSTKIE dane z serwera Firestore? Ta operacja NIE MOŻE zostać cofnięta i usunie wszystkie dane z bazy.')) return;
    if (!confirm('🔴 OSTATNIE POTWIERDZENIE: Tej operacji NIE DA SIĘ cofnąć. Kliknij OK, aby trwale usunąć wszystkie dane z serwera Firestore.')) return;

    try {
        let usunieto = 0;
        for (const kol of DANE_KATEGORIE) {
            const snap = await getDocs(collection(db, kol));
            for (const d of snap.docs) {
                await deleteDoc(doc(db, kol, d.id));
                usunieto++;
            }
        }
        alert(`Trwale usunięto ${usunieto} wpisów z serwera Firestore.`);
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
    } catch (e) {
        alert("Błąd podczas usuwania danych z serwera: " + e.message);
    }
};
