'use strict';
// Moduł TPSy (powiadomienia, lista, komentarze, przecena).

/* ==================== MODUŁ TPSy ==================== */

const TPS_FILTR_UKRYJ_KEY = 'sklep_tps_ukryj_przeterminowane';

function zainicjujFiltrTpsUkryjPrzeterminowane() {
    const pole = document.getElementById('tpsy-filtr-ukryj-przeterminowane');
    if (!pole || pole.dataset.inited === '1') return;
    pole.dataset.inited = '1';
    // Domyślnie zaznaczony TYLKO gdy brak zapisanego wyboru — nie nadpisujemy preferencji.
    const zapisane = (typeof localStorage !== 'undefined')
        ? localStorage.getItem(TPS_FILTR_UKRYJ_KEY) : null;
    if (zapisane === null) {
        pole.checked = true;
    } else {
        pole.checked = zapisane === 'true' || zapisane === '1';
    }
}

window.ustawFiltrTpsUkryjPrzeterminowane = function (ukryj) {
    const pole = document.getElementById('tpsy-filtr-ukryj-przeterminowane');
    if (pole) pole.checked = !!ukryj;
    if (typeof localStorage !== 'undefined') {
        localStorage.setItem(TPS_FILTR_UKRYJ_KEY, String(!!ukryj));
    }
    window.renderujListeTps();
};

document.addEventListener('DOMContentLoaded', zainicjujFiltrTpsUkryjPrzeterminowane);

async function sprawdzPowiadomieniaTpsGlobal() {
    try {
        const dzisiajStr = pobierzDzisiejszaDateStr();
        const snap = await getDocs(collection(db, "tpsy"));
        let jestDzisiaj = false;
        snap.forEach(d => { if (d.data().tps === dzisiajStr) jestDzisiaj = true; });
        const badge = document.getElementById('tpsy-badge');
        if (badge) badge.classList.toggle('hidden', !jestDzisiaj);
    } catch (e) { console.error(e); }
}

let edytowanyTpsId = null;

function wyczyscFormularzTps() {
    const nazwa = document.getElementById('tps-nowy-nazwa');
    const data = document.getElementById('tps-nowy-data');
    const komentarz = document.getElementById('tps-nowy-komentarz');
    const przecena = document.getElementById('tps-nowy-przecena');
    const tytul = document.getElementById('tps-modal-tytul');
    const usunBtn = document.getElementById('tps-usun-btn');
    if (nazwa) nazwa.value = "";
    if (data) data.value = "";
    if (komentarz) komentarz.value = "";
    if (przecena) przecena.checked = false;
    if (tytul) tytul.textContent = "Dodaj towar TPS";
    if (usunBtn) usunBtn.classList.add('hidden');
}

document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const modal = document.getElementById('tpsy-dodaj-form');
    if (modal && !modal.classList.contains('hidden')) {
        window.toggleFormularzDodajTps(false);
    }
});

window.toggleFormularzDodajTps = function(forceState, item) {
    const form = document.getElementById('tpsy-dodaj-form');
    if (!form) return;

    const maOtworzyc = typeof forceState === 'boolean' ? forceState : form.classList.contains('hidden');
    if (!maOtworzyc) {
        form.classList.add('hidden');
        edytowanyTpsId = null;
        wyczyscFormularzTps();
        return;
    }

    const nazwaPole = document.getElementById('tps-nowy-nazwa');
    const dataPole = document.getElementById('tps-nowy-data');
    const komentarzPole = document.getElementById('tps-nowy-komentarz');
    const przecenaPole = document.getElementById('tps-nowy-przecena');
    const tytul = document.getElementById('tps-modal-tytul');
    const usunBtn = document.getElementById('tps-usun-btn');
    const czyAdmin = !!(currentUserData && currentUserData.rola === 'admin');

    if (item && item.id) {
        edytowanyTpsId = item.id;
        if (tytul) tytul.textContent = "Edytuj towar TPS";
        if (nazwaPole) nazwaPole.value = item.nazwa || "";
        if (dataPole) dataPole.value = item.tps || "";
        if (komentarzPole) komentarzPole.value = item.komentarz || "";
        if (przecenaPole) przecenaPole.checked = !!item.przeceniony;
        if (usunBtn) usunBtn.classList.toggle('hidden', !czyAdmin);
    } else {
        edytowanyTpsId = null;
        wyczyscFormularzTps();
    }

    form.classList.remove('hidden');
    if (nazwaPole) nazwaPole.focus();
};

window.otworzEdycjeTps = function(id) {
    const item = listaTowarowTps.find(x => x.id === id);
    if (!item) return;
    window.toggleFormularzDodajTps(true, item);
};

window.zapiszNowyTps = async function() {
    if (!currentUserData) return alert("Brak uprawnień!");
    const nazwa = document.getElementById('tps-nowy-nazwa').value.trim();
    const tps = document.getElementById('tps-nowy-data').value;
    const komentarzEl = document.getElementById('tps-nowy-komentarz');
    const przecenaEl = document.getElementById('tps-nowy-przecena');
    const komentarz = komentarzEl ? komentarzEl.value.trim() : "";
    const przeceniony = !!(przecenaEl && przecenaEl.checked);
    if (!nazwa || !tps) return alert("Wpisz nazwę towaru oraz wybierz datę TPS!");
    if (nazwa.length > 120) return alert("Nazwa towaru może mieć maksymalnie 120 znaków.");

    try {
        if (edytowanyTpsId) {
            await setDoc(doc(db, "tpsy", edytowanyTpsId), {
                nazwa, tps, komentarz, przeceniony
            }, { merge: true });
        } else {
            await addDoc(collection(db, "tpsy"), {
                nazwa, tps, przeceniony, komentarz, timestamp: Date.now()
            });
        }
        window.toggleFormularzDodajTps(false);
        await window.zaladujModulTps();
        sprawdzPowiadomieniaTpsGlobal();
    } catch (e) { alert("Błąd zapisu: " + e.message); }
};

window.zaladujModulTps = async function() {
    zainicjujFiltrTpsUkryjPrzeterminowane();
    const container = document.getElementById('tpsy-lista-container');
    container.innerHTML = '<div role="status">' + szkieletListyBezAvatara() + '</div>';
    try {
        const snap = await window.zPonowieniem(() => getDocs(collection(db, "tpsy")));
        listaTowarowTps = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        listaTowarowTps.sort((a, b) => (a.tps || "").localeCompare(b.tps || ""));
        window.renderujListeTps();
        sprawdzPowiadomieniaTpsGlobal();
    } catch (e) {
        container.innerHTML = `<span class='error'>Błąd ładowania listy TPS: ${ucieczkaHtml(window.opiszBlad(e, 'nieznany błąd'))}. <button class="btn-sm" onclick="window.zaladujModulTps()">Spróbuj ponownie</button></span>`;
    }
};

window.renderujListeTps = function() {
    zainicjujFiltrTpsUkryjPrzeterminowane();
    const container = document.getElementById('tpsy-lista-container');
    const filtr = document.getElementById('tpsy-filtr-ukryj-przeterminowane');
    const ukryjPrzeterminowane = !!(filtr && filtr.checked);
    const dzisiajStr = pobierzDzisiejszaDateStr();
    const przefiltrowane = listaTowarowTps.filter(item => !(ukryjPrzeterminowane && item.tps && item.tps < dzisiajStr));

    if (przefiltrowane.length === 0) {
        container.innerHTML = pustyStan('i-inbox', 'Brak towarów', 'Dodaj pierwszy towar do listy TPS.');
        return;
    }

    let html = `<div class="table-responsive"><table class="standard-table">
        <tr>
            <th style="text-align:left;">Nazwa towaru</th>
            <th style="width: 120px;">TPS</th>
            <th style="width: 140px;">Komentarz</th>
            <th style="width: 80px;">Przecena</th>
        </tr>`;

    przefiltrowane.forEach(item => {
        const czyDzisiaj = item.tps === dzisiajStr;
        const czyPrzeterminowany = item.tps && item.tps < dzisiajStr;

        let ikonaStatusu = "";
        let dateStyle = "";
        if (czyPrzeterminowany) {
            ikonaStatusu = `<span class="badge badge-danger" style="margin-right:4px;" title="TPS przekroczony">!</span>`;
            dateStyle = "color: var(--danger); font-weight: 700;";
        } else if (czyDzisiaj) {
            ikonaStatusu = `<span class="badge badge-pending" style="margin-right:4px;" title="TPS do dzisiaj">!</span>`;
            dateStyle = "color: var(--warning); font-weight: 700;";
        }

        const rowClass = item.przeceniony ? "tps-row-discounted" : "";
        const idJs = ucieczkaJs(item.id);
        const nazwaHtml = ucieczkaHtml(item.nazwa || '');
        const przecenaBadge = item.przeceniony ? '<span class="badge badge-success">Tak</span>' : '—';

        html += `<tr class="${rowClass}" data-tps-id="${ucieczkaHtml(item.id)}" tabindex="0" role="button" aria-label="Edytuj ${nazwaHtml}" style="cursor: pointer;" onclick="window.otworzEdycjeTps('${idJs}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();window.otworzEdycjeTps('${idJs}');}">
            <td style="text-align:left; font-weight:700;">${ikonaStatusu}${nazwaHtml}</td>
            <td style="${dateStyle}">${ucieczkaHtml(item.tps || '')}</td>
            <td>${ucieczkaHtml(item.komentarz || '')}</td>
            <td>${przecenaBadge}</td>
        </tr>`;
    });

    container.innerHTML = html + `</table></div>`;
};

window.usunAktualnyTps = async function() {
    if (!edytowanyTpsId) return;
    await window.usunTps(edytowanyTpsId);
};

window.usunTps = async function(id) {
    if (!(currentUserData && currentUserData.rola === 'admin')) {
        return alert("Usuwanie TPS jest dostępne tylko dla administratora.");
    }
    if (!confirm("Czy na pewno chcesz usunąć ten towar z listy TPS?")) return;
    try {
        await deleteDoc(doc(db, "tpsy", id));
        window.toggleFormularzDodajTps(false);
        listaTowarowTps = listaTowarowTps.filter(x => x.id !== id);
        window.renderujListeTps();
        sprawdzPowiadomieniaTpsGlobal();
    } catch (e) { alert("Błąd usuwania: " + e.message); }
};
