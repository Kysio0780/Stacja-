'use strict';
// Moduł Misje (zadania dla pracowników).

// Statusy dodane później i już nieużywane. Stare dokumenty mogą je mieć,
// więc obsługujemy je jako neutralny „status” — bez pokazywania tych etykiet
// i bez automatycznej zmiany w bazie.
const STATUSY_MISJI_LEGACY = {
    'zaliczone': true,
    'do wyjaśnienia': true
};
const STATUSY_MISJI_LEGACY_WIDOCZNE = 'status';

/* ==================== MISJE ==================== */
// `snapMisji` (opcjonalny) — już pobrana lista misji, żeby badge nie robił
// drugiego pełnego odczytu tej samej kolekcji. Bez argumentu działa globalnie.
async function sprawdzPowiadomieniaMisje(pracownikId, imieKrotkie, czyAdmin, snapMisji = null) {
    try {
        const snap = snapMisji || await window.zPonowieniem(() => getDocs(collection(db, "misje")));
        const dzisiajStr = pobierzDzisiejszaDateStr();
        let noweCnt = 0;
        let misjaNaDzis = false;
        snap.forEach(d => {
            const data = d.data();
            if (!czyAdmin && !czyPracownikPasuje(data, pracownikId, imieKrotkie)) return;
            if (data.status === STATUSY_MISJI.NOWE) noweCnt++;
            if (data.doKiedy === dzisiajStr && [STATUSY_MISJI.NOWE, STATUSY_MISJI.ODEBRANE].includes(data.status)) misjaNaDzis = true;
        });
        const badge = document.getElementById('misje-badge');
        if (!badge) return;
        if (misjaNaDzis) {
            badge.innerText = '!';
            badge.title = 'Misja kończy się dzisiaj';
            badge.setAttribute('aria-label', 'Misja kończy się dzisiaj');
            badge.classList.add('danger');
            badge.classList.remove('hidden');
        } else if (noweCnt > 0) {
            badge.innerText = noweCnt;
            badge.removeAttribute('title');
            badge.removeAttribute('aria-label');
            badge.classList.remove('danger');
            badge.classList.remove('hidden');
        } else {
            badge.innerText = '0';
            badge.removeAttribute('title');
            badge.removeAttribute('aria-label');
            badge.classList.remove('danger');
            badge.classList.add('hidden');
        }
    } catch (e) { console.error(e); }
}

async function wypelnijSelectPracownikow(selectId, wybranaWartosc = null) {
    const sel = document.getElementById(selectId);
    try {
        const pracownicy = await pobierzListePracownikow();
        let html = `<option value="">Wybierz pracownika</option>`;
        pracownicy.forEach(u => {
            html += `<option value="${ucieczkaHtml(u.id)}" data-imie="${ucieczkaHtml(u.imie || '')}">${ucieczkaHtml(u.imie || u.login || '')}</option>`;
        });
        sel.innerHTML = html;
        if (wybranaWartosc) ustawWartoscSelectPracownika(selectId, wybranaWartosc.id, wybranaWartosc.imie);
    } catch (e) { sel.innerHTML = `<option value="">Błąd ładowania</option>`; }
}

function ustawWartoscSelectPracownika(selectId, pracownikId, imie) {
    const sel = document.getElementById(selectId);
    if (!sel) return;
    if (pracownikId && Array.from(sel.options).some(o => o.value === String(pracownikId))) {
        sel.value = String(pracownikId);
        return;
    }
    const opcja = Array.from(sel.options).find(o => o.dataset.imie === imie);
    if (opcja) sel.value = opcja.value;
}

function pobierzDaneWybranegoPracownika(selectId) {
    const sel = document.getElementById(selectId);
    const opcja = sel?.options?.[sel.selectedIndex];
    return {
        id: sel?.value || "",
        imie: opcja?.dataset?.imie || opcja?.textContent?.trim() || ""
    };
}

async function wypelnijCheckboxPracownikowMisji() {
    const kontener = document.getElementById('misja-pracownicy-checkboxy');
    if (!kontener) return;
    try {
        const pracownicy = await pobierzListePracownikow();
        if (pracownicy.length === 0) {
            kontener.innerHTML = '<span class="text-muted">Brak pracowników do wyboru.</span>';
            return;
        }
        kontener.innerHTML = pracownicy.map(u => `
            <label style="display:flex; align-items:center; gap:6px; cursor:pointer; margin:0;">
                <input type="checkbox" class="misja-pracownik-chk" value="${ucieczkaHtml(u.id)}" data-imie="${ucieczkaHtml(u.imie || '')}">
                <span>${ucieczkaHtml(u.imie || u.login || u.id)}</span>
            </label>`).join('');
    } catch (e) {
        kontener.innerHTML = '<span class="error">Błąd ładowania pracowników.</span>';
    }
}

function pobierzWybranychPracownikowMisji() {
    return Array.from(document.querySelectorAll('.misja-pracownik-chk:checked')).map(chk => ({
        id: chk.value,
        imie: chk.dataset.imie || chk.parentElement?.textContent?.trim() || ""
    }));
}

window.zaznaczWszystkichPracownikowMisji = function() {
    const pola = Array.from(document.querySelectorAll('.misja-pracownik-chk'));
    const zaznaczyc = pola.some(p => !p.checked);
    pola.forEach(p => { p.checked = zaznaczyc; });
};

window.dodajMisje = async function() {
    const wybrani = pobierzWybranychPracownikowMisji();
    const zadanie = document.getElementById('misja-tresc').value.trim();
    const doKiedy = document.getElementById('misja-termin').value;
    if (wybrani.length === 0 || !zadanie || !doKiedy) {
        return alert("Wypełnij zadanie i termin oraz zaznacz przynajmniej jednego pracownika!");
    }
    try {
        const teraz = new Date().toISOString();
        const wspolne = {
            zadanie,
            doKiedy,
            status: STATUSY_MISJI.NOWE,
            uwagi: "",
            dataUtworzenia: teraz,
            timestamp: Date.now()
        };
        // Jedna misja na pracownika — dzięki temu statusy, powiadomienia
        // i edycja poszczególnych zadań działają tak jak dotąd.
        await Promise.all(wybrani.map(w => addDoc(collection(db, "misje"), {
            ...wspolne,
            pracownikId: w.id,
            pracownik: w.imie
        })));
        alert(wybrani.length === 1 ? "Misja przypisana!" : `Misja przypisana do ${wybrani.length} pracowników!`);
        document.querySelectorAll('.misja-pracownik-chk').forEach(chk => { chk.checked = false; });
        document.getElementById('misja-tresc').value = "";
        document.getElementById('misja-termin').value = "";
        window.zaladujMisje();
    } catch (e) { alert("Błąd zapisu."); }
};

window.zaladujMisje = async function() {
    const container = document.getElementById('misje-lista-container');
    container.innerHTML = '<div role="status">' + szkieletListy() + '</div>';
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';
    if (czyAdmin) wypelnijCheckboxPracownikowMisji();

    try {
        const snap = await window.zPonowieniem(() => getDocs(collection(db, "misje")));
        let html = `<div class="table-responsive"><table class="standard-table"><tr><th>Pracownik</th><th>Zadanie</th><th style="width: 95px;">Do kiedy</th><th>Status</th><th>Uwagi</th></tr>`;
        let count = 0, noweDlaMnie = 0;
        const mojId = currentUserData ? (currentUserData.uid || currentUserData.id) : "";
        const mojeImie = currentUserData ? currentUserData.imie : "";
        const dzisiajStr = pobierzDzisiejszaDateStr();

        const badgeMap = {
            [STATUSY_MISJI.ZROBIONE]: 'badge-done',
            [STATUSY_MISJI.PO_CZASIE]: 'badge-danger',
            [STATUSY_MISJI.ODEBRANE]: 'badge-info',
            [STATUSY_MISJI.NOWE]: 'badge-pending',
            [STATUSY_MISJI_LEGACY_WIDOCZNE]: 'badge-pending'
        };

        const zalegleDoZapisu = [];
        for (const docSnap of snap.docs) {
            const id = docSnap.id, d = docSnap.data();
            if (!czyAdmin && !czyPracownikPasuje(d, mojId, mojeImie)) continue;

            const statusOryginalny = d.status;
            const jestLegacy = Object.prototype.hasOwnProperty.call(STATUSY_MISJI_LEGACY, statusOryginalny);
            let aktualnyStatus = jestLegacy ? STATUSY_MISJI_LEGACY_WIDOCZNE : statusOryginalny;
            if (d.doKiedy && d.doKiedy < dzisiajStr &&
                !jestLegacy &&
                ![
                    STATUSY_MISJI.ZROBIONE, STATUSY_MISJI.PO_CZASIE
                ].includes(statusOryginalny)) {
                aktualnyStatus = STATUSY_MISJI.PO_CZASIE;
                zalegleDoZapisu.push(id);
            }

            count++;
            if (aktualnyStatus === STATUSY_MISJI.NOWE) noweDlaMnie++;

            const statusBadge = `<span class="badge ${badgeMap[aktualnyStatus] || 'badge-pending'}">${ucieczkaHtml(aktualnyStatus || 'brak')}</span>`;
            const pracownikId = d.pracownikId || "";
            const pracownik = d.pracownik || pracownikId || "-";
            html += `<tr class="cleaning-row" onclick="window.otworzModalUniwersalnaMisja('${ucieczkaJs(id)}', '${ucieczkaJs(pracownikId)}', '${ucieczkaJs(pracownik)}', '${ucieczkaJs(encodeURIComponent(d.zadanie || ''))}', '${ucieczkaJs(d.doKiedy || '')}', '${ucieczkaJs(aktualnyStatus || '')}', '${ucieczkaJs(encodeURIComponent(d.uwagi || ''))}')">
                <td><strong>${ucieczkaHtml(pracownik)}</strong></td>
                <td style="text-align:left; white-space:normal; min-width:160px;">${ucieczkaHtml(d.zadanie)}</td>
                <td>${ucieczkaHtml(d.doKiedy)}</td>
                <td>${statusBadge}</td>
                <td style="text-align:left; white-space:normal; min-width:120px;">${ucieczkaHtml(d.uwagi) || '-'}</td>
            </tr>`;
        }

        const alertHtml = noweDlaMnie > 0
            ? `<div class="field-group" style="background:var(--warning-bg); color:var(--warning-text); border-color:var(--warning); font-weight:600;">⚠️ ${czyAdmin ? `W systemie jest ${noweDlaMnie} nowych zadań!` : `Masz ${noweDlaMnie} nowe zadanie(-a)!`}</div>`
            : '';

        container.innerHTML = alertHtml + (count === 0
            ? pustyStan('i-target', 'Brak misji', 'Gdy pojawi się nowe zadanie, pokaże się tutaj.')
            : html + `</table></div>`);
        // Zaległe misje zapisujemy jednym writeBatch (partie po 500) zamiast
        // setDoc per dokument — ten sam efekt, mniej round-tripów.
        if (zalegleDoZapisu.length > 0) {
            try {
                for (let i = 0; i < zalegleDoZapisu.length; i += 500) {
                    const partia = writeBatch(db);
                    zalegleDoZapisu.slice(i, i + 500).forEach(id => {
                        partia.set(doc(db, "misje", id), { status: STATUSY_MISJI.PO_CZASIE }, { merge: true });
                    });
                    await partia.commit();
                }
            } catch (e) {
                console.warn('Nie udało się zapisać statusów „po czasie" dla zaległych misji:', e);
            }
        }
        sprawdzPowiadomieniaMisje(mojId, pobierzImieKrotkie(mojeImie), czyAdmin, snap);
    } catch (e) { container.innerHTML = '<div class="empty-state">Błąd pobierania. <button class="btn-sm" onclick="window.zaladujMisje()">Spróbuj ponownie</button></div>'; }
};

function statusOpcjeHtml(status, tylkoAdmin) {
    const legacy = Object.prototype.hasOwnProperty.call(STATUSY_MISJI_LEGACY, status);
    if (tylkoAdmin) {
        const podstawa = `
            <option value="${STATUSY_MISJI.NOWE}">nowe</option>
            <option value="${STATUSY_MISJI.ODEBRANE}">odebrane</option>
            <option value="${STATUSY_MISJI.ZROBIONE}">zrobione</option>
            <option value="${STATUSY_MISJI.PO_CZASIE}">po czasie</option>`;
        return legacy
            ? `<option value="">starszy status – wybierz nowy</option>${podstawa}`
            : podstawa;
    }
    const biezacy = legacy
        ? '<option value="">starszy status – wybierz nowy</option>'
        : `<option value="${ucieczkaHtml(status)}">${ucieczkaHtml(status)}</option>`;
    return `${biezacy}<option value="${STATUSY_MISJI.ZROBIONE}">zrobione</option>`;
}

window.otworzModalUniwersalnaMisja = async function(id, pracownikId, pracownik, zadanie, doKiedy, status, uwagi) {
    document.getElementById('m-edit-misja-id').value = id;
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';
    const statusSel = document.getElementById('m-edit-misja-status');

    if (status === STATUSY_MISJI.NOWE && !czyAdmin) {
        status = STATUSY_MISJI.ODEBRANE;
        try { await setDoc(doc(db, "misje", id), { status: STATUSY_MISJI.ODEBRANE }, { merge: true }); } catch (e) { console.warn(e); }
    }

    document.getElementById('admin-edit-misja-sekcja').classList.toggle('hidden', !czyAdmin);
    document.getElementById('pracownik-view-misja-sekcja').classList.toggle('hidden', czyAdmin);
    document.getElementById('btn-usun-misja-admin').style.display = czyAdmin ? 'inline-flex' : 'none';

    if (czyAdmin) {
        await wypelnijSelectPracownikow('m-edit-misja-pracownik', { id: pracownikId, imie: pracownik });
        document.getElementById('m-edit-misja-tresc-admin').value = decodeURIComponent(zadanie);
        document.getElementById('m-edit-misja-termin-admin').value = doKiedy;
        statusSel.innerHTML = statusOpcjeHtml(status, true);
    } else {
        document.getElementById('m-edit-misja-tresc-pracownik').innerText = decodeURIComponent(zadanie);
        document.getElementById('m-edit-misja-termin-pracownik').innerText = doKiedy;
        statusSel.innerHTML = statusOpcjeHtml(status, false);
    }

    statusSel.value = STATUSY_MISJI_LEGACY[status] === true ? '' : status;
    document.getElementById('m-edit-misja-uwagi').value = decodeURIComponent(uwagi);
    document.getElementById('modal-uniwersalna-misja').classList.remove('hidden');
};

window.zamknijModalUniwersalnaMisja = () => {
    document.getElementById('modal-uniwersalna-misja').classList.add('hidden');
    window.zaladujMisje();
};

window.zapiszUniwersalnaMisja = async function() {
    const id = document.getElementById('m-edit-misja-id').value;
    const status = document.getElementById('m-edit-misja-status').value;
    const uwagi = document.getElementById('m-edit-misja-uwagi').value.trim();
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';

    if (!status) return alert("Wybierz status zadania!");

    const daneZapisu = { status, uwagi, updatedAt: new Date().toISOString() };
    if (czyAdmin) {
        const wybrany = pobierzDaneWybranegoPracownika('m-edit-misja-pracownik');
        daneZapisu.pracownikId = wybrany.id;
        daneZapisu.pracownik = wybrany.imie;
        daneZapisu.zadanie = document.getElementById('m-edit-misja-tresc-admin').value.trim();
        daneZapisu.doKiedy = document.getElementById('m-edit-misja-termin-admin').value;
    }

    try {
        await setDoc(doc(db, "misje", id), daneZapisu, { merge: true });
        window.zamknijModalUniwersalnaMisja();
        alert("Zaktualizowano zadanie!");
    } catch (e) { alert("Błąd zapisu zadania."); }
};

window.usunMisjeZModala = async function() {
    if (confirm("Czy na pewno chcesz usunąć tę misję?")) {
        try {
            await deleteDoc(doc(db, "misje", document.getElementById('m-edit-misja-id').value));
            document.getElementById('modal-uniwersalna-misja').classList.add('hidden');
            window.zaladujMisje();
        } catch (e) { alert("Błąd usuwania misji."); }
    }
};
