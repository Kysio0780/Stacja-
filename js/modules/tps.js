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

window.toggleFormularzDodajTps = function(forceState) {
    const form = document.getElementById('tpsy-dodaj-form');
    if (typeof forceState === 'boolean') form.classList.toggle('hidden', !forceState);
    else form.classList.toggle('hidden');

    if (!form.classList.contains('hidden')) {
        document.getElementById('tps-nowy-nazwa').value = "";
        document.getElementById('tps-nowy-data').value = "";
        document.getElementById('tps-nowy-nazwa').focus();
    }
};

window.zapiszNowyTps = async function() {
    if (!currentUserData) return alert("Brak uprawnień!");
    const nazwa = document.getElementById('tps-nowy-nazwa').value.trim();
    const tps = document.getElementById('tps-nowy-data').value;
    if (!nazwa || !tps) return alert("Wpisz nazwę towaru oraz wybierz datę TPS!");
    if (nazwa.length > 120) return alert("Nazwa towaru może mieć maksymalnie 120 znaków.");

    try {
        await addDoc(collection(db, "tpsy"), {
            nazwa, tps, przeceniony: false, komentarz: "", timestamp: Date.now()
        });
        window.toggleFormularzDodajTps(false);
        await window.zaladujModulTps();
        sprawdzPowiadomieniaTpsGlobal();
    } catch (e) { alert("Błąd zapisu: " + e.message); }
};

window.zaladujModulTps = async function() {
    zainicjujFiltrTpsUkryjPrzeterminowane();
    const container = document.getElementById('tpsy-lista-container');
    container.innerHTML = '<div role="status">' + szkieletListy() + '</div>';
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
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';

    const przefiltrowane = listaTowarowTps.filter(item => !(ukryjPrzeterminowane && item.tps && item.tps < dzisiajStr));

    if (przefiltrowane.length === 0) {
        container.innerHTML = pustyStan('i-inbox', 'Brak towarów', 'Dodaj pierwszy towar do listy TPS.');
        return;
    }

    let html = `<div class="table-responsive"><table class="standard-table">
        <tr>
            <th style="text-align:left;">Nazwa towaru</th>
            <th style="width: 120px;">TPS</th>
            <th style="width: 120px;">Komentarz</th>
            <th style="width: 70px;">Przecena</th>
            ${czyAdmin ? '<th style="width: 50px;">Usuń</th>' : ''}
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
        // Edycja (nazwa, data, komentarz, przecena) — każdy zalogowany; usuwanie tylko admin.
        const przecenaInput = `<input type="checkbox" ${item.przeceniony ? 'checked' : ''} onchange="window.zmienPrzeceneTps('${ucieczkaJs(item.id)}', this.checked)" aria-label="Przecena: ${ucieczkaHtml(item.nazwa || '')}">`;
        const adminCols = czyAdmin ? `<td><button onclick="window.usunTps('${ucieczkaJs(item.id)}')" class="btn-danger btn-sm" aria-label="Usuń ${ucieczkaHtml(item.nazwa || '')}" title="Usuń"><svg class="bi" aria-hidden="true"><use href="#bi-trash"/></svg></button></td>` : '';

        html += `<tr class="${rowClass}" data-tps-id="${ucieczkaHtml(item.id)}">
            <td style="text-align:left;">${ikonaStatusu}<input type="text" value="${ucieczkaHtml(item.nazwa || '')}" maxlength="120" onchange="window.zapiszNazweTps('${ucieczkaJs(item.id)}', this.value)" class="tps-comment-input" aria-label="Nazwa towaru" style="width:100%; font-weight:700;"></td>
            <td style="${dateStyle}"><input type="date" value="${ucieczkaHtml(item.tps || '')}" onchange="window.zapiszDateTps('${ucieczkaJs(item.id)}', this.value)" aria-label="Data TPS ${ucieczkaHtml(item.nazwa || '')}" style="width:100%;"></td>
            <td><input type="text" value="${ucieczkaHtml(item.komentarz || '')}" onchange="window.zapiszKomentarzTps('${ucieczkaJs(item.id)}', this.value)" class="tps-comment-input" aria-label="Komentarz do ${ucieczkaHtml(item.nazwa || '')}"></td>
            <td>${przecenaInput}</td>
            ${adminCols}
        </tr>`;
    });

    container.innerHTML = html + `</table></div>`;
};

window.zapiszNazweTps = async function(id, nazwa) {
    if (!currentUserData) return alert("Brak uprawnień!");
    const oczyszczona = String(nazwa || '').trim();
    if (!oczyszczona) return alert("Nazwa towaru nie może być pusta.");
    if (oczyszczona.length > 120) return alert("Nazwa towaru może mieć maksymalnie 120 znaków.");
    try {
        await setDoc(doc(db, "tpsy", id), { nazwa: oczyszczona }, { merge: true });
        const pozycja = listaTowarowTps.find(x => x.id === id);
        if (pozycja) pozycja.nazwa = oczyszczona;
    } catch (e) { alert("Błąd zapisu nazwy: " + e.message); }
};

window.zapiszDateTps = async function(id, tps) {
    if (!currentUserData) return alert("Brak uprawnień!");
    if (!tps) return alert("Wybierz datę TPS.");
    try {
        await setDoc(doc(db, "tpsy", id), { tps }, { merge: true });
        const pozycja = listaTowarowTps.find(x => x.id === id);
        if (pozycja) pozycja.tps = tps;
        listaTowarowTps.sort((a, b) => (a.tps || "").localeCompare(b.tps || ""));
        window.renderujListeTps();
        sprawdzPowiadomieniaTpsGlobal();
    } catch (e) { alert("Błąd zapisu daty: " + e.message); }
};

window.zmienPrzeceneTps = async function(id, czyPrzeceniony) {
    if (!currentUserData) return alert("Brak uprawnień!");
    try {
        await setDoc(doc(db, "tpsy", id), { przeceniony: czyPrzeceniony }, { merge: true });
        const pozycja = listaTowarowTps.find(x => x.id === id);
        if (pozycja) pozycja.przeceniony = czyPrzeceniony;
        // Zmiana jednego wiersza nie wymaga przebudowy całej tabeli.
        const kontener = document.getElementById('tpsy-lista-container');
        const wiersz = kontener && Array.from(kontener.querySelectorAll('tr[data-tps-id]')).find(r => r.dataset.tpsId === id);
        if (wiersz) wiersz.classList.toggle('tps-row-discounted', !!czyPrzeceniony);
    } catch (e) { alert("Błąd zapisu przeceny: " + e.message); }
};

window.zapiszKomentarzTps = async function(id, komentarz) {
    if (!currentUserData) return alert("Brak uprawnień!");
    try {
        await setDoc(doc(db, "tpsy", id), { komentarz }, { merge: true });
        const pozycja = listaTowarowTps.find(x => x.id === id);
        if (pozycja) pozycja.komentarz = komentarz;
    } catch (e) { alert("Błąd zapisu komentarza: " + e.message); }
};

window.usunTps = async function(id) {
    if (!(currentUserData && currentUserData.rola === 'admin')) {
        return alert("Usuwanie TPS jest dostępne tylko dla administratora.");
    }
    if (!confirm("Czy na pewno chcesz usunąć ten towar z listy TPS?")) return;
    try {
        await deleteDoc(doc(db, "tpsy", id));
        listaTowarowTps = listaTowarowTps.filter(x => x.id !== id);
        window.renderujListeTps();
        sprawdzPowiadomieniaTpsGlobal();
    } catch (e) { alert("Błąd usuwania: " + e.message); }
};
