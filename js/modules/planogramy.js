'use strict';
// Moduł Planogramy (kategorie półek, zdjęcia).

/* ==================== PLANOGRAMY ==================== */
// Margines bezpieczeństwa poniżej limitu 1 MiB dokumentu Firestore.
const LIMIT_DOKUMENTU_FIRESTORE = 1_000_000;

async function pobierzListePolokDlaPlanogramu() {
    try {
        const docSnap = await getDoc(doc(db, "system_ustawienia", "planogramy_kategorie"));
        if (docSnap.exists() && docSnap.data().lista) return [...docSnap.data().lista];
        await setDoc(doc(db, "system_ustawienia", "planogramy_kategorie"), { lista: [...DOMYSLNE_POLKI] });
        return [...DOMYSLNE_POLKI];
    } catch (e) { return [...DOMYSLNE_POLKI]; }
}

// Badge „!” tylko gdy publikacja lub ostatnia modyfikacja planogramu wypada dzisiaj.
// Dokumenty mają `dataUmieszczenia` (dodanie) i `updatedAt` (dodanie/usunięcie zdjęcia);
// jako datę zmiany przyjmujemy updatedAt, z fallbackiem na dataUmieszczenia.
// Porównujemy lokalny dzień (rok/miesiąc/dzień), bo ISO UTC po północy lokalnej
// przechodzi na poprzedni dzień (np. 00:30 w Polsce = 23:30Z dnia poprzedniego).
function planogramZmienionyDzis(dane) {
    const surowe = dane && (dane.updatedAt || dane.dataUmieszczenia);
    if (!surowe) return false;
    // Timestamp Firestore ma metodę toDate(); ISO string parsuje Date.
    const obiekt = (typeof surowe === 'object' && typeof surowe.toDate === 'function')
        ? surowe.toDate() : new Date(surowe);
    if (!(obiekt instanceof Date) || isNaN(obiekt.getTime())) return false;
    return formatujDateLokalna(obiekt) === pobierzDzisiejszaDateStr();
}

async function sprawdzPowiadomieniaPlanogramy() {
    try {
        const snap = await getDocs(collection(db, "planogramy"));
        let jestZmianaDzis = false;
        snap.forEach(d => { if (planogramZmienionyDzis(d.data())) jestZmianaDzis = true; });
        const badge = document.getElementById('planogramy-badge');
        if (badge) badge.classList.toggle('hidden', !jestZmianaDzis);
    } catch (e) { console.error(e); }
}
window.sprawdzPowiadomieniaPlanogramyGlobal = sprawdzPowiadomieniaPlanogramy;

window.zaladujPlanogramyMenu = async function() {
    const container = document.getElementById('planogramy-lista-container');
    container.innerHTML = '<div role="status">' + szkieletListy() + '</div>';
    try {
        const [listaPolok, querySnapshot] = await Promise.all([
            pobierzListePolokDlaPlanogramu(),
            getDocs(collection(db, "planogramy"))
        ]);
        const danePlanogramow = {};
        querySnapshot.forEach(docSnap => { danePlanogramow[docSnap.id] = docSnap.data(); });

        if (!listaPolok.length) {
            container.innerHTML = '<p class="empty-state">Brak półek i stref. Dodaj pierwszą strefę, aby zacząć.</p>';
            return;
        }

        // Badge kafelka menu: zmiana (dodanie/edycja/usunięcie) planogramu dzisiaj.
        const jestZmianaDzis = Object.values(danePlanogramow).some(planogramZmienionyDzis);
        const badgeKafelka = document.getElementById('planogramy-badge');
        if (badgeKafelka) badgeKafelka.classList.toggle('hidden', !jestZmianaDzis);

        const czyAdmin = currentUserData && currentUserData.rola === 'admin';
        let html = `<div class="table-responsive"><table class="cleaning-table"><tr><th style="text-align:left;">Nazwa półki / strefy</th><th style="width: 120px;">Data modyf.</th><th style="width: 100px;">Status</th>${czyAdmin ? '<th style="width: 50px;">Akcja</th>' : ''}</tr>`;

        listaPolok.forEach(polka => {
            const pData = danePlanogramow[polka];
            let statusBadge = `<span class="badge badge-pending">Brak</span>`;
            let dataUmieszczenia = "-";
            if (pData) {
                const cnt = pData.zdjęcia?.length || (pData.plik ? 1 : 0);
                if (cnt > 0) {
                    dataUmieszczenia = pData.dataUmieszczenia || "-";
                    statusBadge = `<span class="badge badge-done">📷 ${cnt}</span>`;
                }
            }
            const badgeTylkoDzisiaj = pData && planogramZmienionyDzis(pData)
                ? ` <span class="notification-badge warning" title="Dziś opublikowano lub zmieniono planogram dla tej półki" aria-label="Dziś opublikowano lub zmieniono planogram dla tej półki">!</span>`
                : '';
            html += `<tr class="cleaning-row">
                <td style="text-align:left;" onclick="window.otworzModalPlanogramu('${ucieczkaJs(polka)}')"><strong>${ucieczkaHtml(polka)}</strong>${badgeTylkoDzisiaj}</td>
                <td onclick="window.otworzModalPlanogramu('${ucieczkaJs(polka)}')">${ucieczkaHtml(formatujDateDoWyswietlenia(dataUmieszczenia))}</td>
                <td onclick="window.otworzModalPlanogramu('${ucieczkaJs(polka)}')">${statusBadge}</td>
                ${czyAdmin ? `<td><button onclick="window.usunPolkeZListyPlanogramu('${ucieczkaJs(polka)}')" class="btn-danger btn-sm"><svg class="bi" aria-hidden="true"><use href="#bi-trash"/></svg></button></td>` : ''}
            </tr>`;
        });
        container.innerHTML = html + `</table></div>`;
    } catch (e) { container.innerHTML = '<div class="empty-state">Błąd ładowania. <button class="btn-sm" onclick="window.zaladujPlanogramyMenu()">Spróbuj ponownie</button></div>'; }
};

window.dodajNowaPolkeDoListy = async function() {
    const nazwa = document.getElementById('nowa-polka-nazwa').value.trim();
    if (!nazwa) return alert("Wpisz nazwę strefy!");
    if (nazwa.includes('/')) return alert("Nazwa strefy nie może zawierać znaku '/'.");
    try {
        const lista = await pobierzListePolokDlaPlanogramu();
        if (lista.includes(nazwa)) return alert("Taka strefa już istnieje!");
        lista.push(nazwa);
        lista.sort((a, b) => a.localeCompare(b));
        await setDoc(doc(db, "system_ustawienia", "planogramy_kategorie"), { lista });
        document.getElementById('nowa-polka-nazwa').value = "";
        window.zaladujPlanogramyMenu();
    } catch (e) { alert("Błąd zapisu."); }
};

window.usunPolkeZListyPlanogramu = async function(nazwa) {
    if (!confirm(`Usunąć strefę "${nazwa}" z listy?`)) return;
    try {
        let lista = await pobierzListePolokDlaPlanogramu();
        lista = lista.filter(item => item !== nazwa);
        await setDoc(doc(db, "system_ustawienia", "planogramy_kategorie"), { lista });
        await deleteDoc(doc(db, "planogramy", nazwa));
        if (typeof window.usunPolkeZDanychSprzatania === 'function') {
            await window.usunPolkeZDanychSprzatania(nazwa);
        }
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        window.zaladujPlanogramyMenu();
    } catch (e) { alert("Błąd usuwania."); }
};

let aktualnieOtwartyPlanogram = null;
function ustawTytulPlanogramu(nazwaPolki, badgeHtml) {
    document.getElementById('modal-planogram-tytul').innerHTML =
        `📋 Planogram: ${ucieczkaHtml(nazwaPolki)}${badgeHtml || ''}`;
}

window.otworzModalPlanogramu = async function(nazwaPolki) {
    aktualnieOtwartyPlanogram = nazwaPolki;
    ustawTytulPlanogramu(nazwaPolki, '');
    document.getElementById('modal-planogram-tresc').innerHTML = szkieletListy();
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';
    document.getElementById('admin-planogram-edycja').classList.toggle('hidden', !czyAdmin);
    document.getElementById('admin-planogram-file').value = "";
    document.getElementById('modal-planogram-szczegoly').classList.remove('hidden');

    try {
        const docSnap = await getDoc(doc(db, "planogramy", nazwaPolki));
        const data = docSnap.exists() ? docSnap.data() : null;
        // Badge w tytule modala: opublikowany/zmieniony dzisiaj.
        ustawTytulPlanogramu(nazwaPolki, data && planogramZmienionyDzis(data)
            ? ` <span class="notification-badge warning" title="Dziś opublikowano lub zmieniono planogram" aria-label="Dziś opublikowano lub zmieniono planogram">!</span>`
            : '');
        let zdjeciaList = data?.zdjęcia ? data.zdjęcia : (data?.plik ? [data.plik] : []);

        if (zdjeciaList.length > 0) {
            let galeriaHtml = `<p class="text-muted">Zaktualizowano: <strong>${ucieczkaHtml(formatujDateCzasDoWyswietlenia(data.dataUmieszczenia) || 'bd')}</strong> (${ucieczkaHtml(data.autor || 'Admin')})</p><div class="planogram-gallery">`;
            zdjeciaList.forEach((src, idx) => {
                const delBtn = czyAdmin ? `<button onclick="window.usunPojedynczeZdjeciePlanogramu(${idx})" class="btn-danger btn-sm" style="margin-top:6px; width:100%;"><svg class="bi" aria-hidden="true"><use href="#bi-trash"/></svg>Usuń</button>` : '';
                galeriaHtml += `<div class="planogram-thumb-box"><img src="${ucieczkaHtml(src)}" onclick="window.otworzZoomZdjecia('${ucieczkaJs(src)}')">${delBtn}</div>`;
            });
            document.getElementById('modal-planogram-tresc').innerHTML = galeriaHtml + `</div>`;
        } else {
            document.getElementById('modal-planogram-tresc').innerHTML = "<p class='text-muted'>Brak dodanych zdjęć dla tej półki.</p>";
        }
    } catch (e) { document.getElementById('modal-planogram-tresc').innerHTML = "<span class='error'>Błąd pobierania danych.</span>"; }
};

window.zamknijModalPlanogramu = () => {
    if (typeof window.zamknijAparat === 'function') window.zamknijAparat();
    document.getElementById('modal-planogram-szczegoly').classList.add('hidden');
    aktualnieOtwartyPlanogram = null;
};

// Wspólny zapis dla zdjęć z galerii oraz z aparatu.
// źródła to pliki (File) albo gotowe data URL (np. fallback z aparatu).
window.zapiszZdjeciaWPlanogramie = async function(zrodla, opcje = {}) {
    if (!aktualnieOtwartyPlanogram) { alert("Najpierw otwórz planogram wybranej półki."); return false; }
    if (!(currentUserData && currentUserData.rola === 'admin')) { alert("Brak uprawnień!"); return false; }

    const lista = Array.isArray(zrodla) ? zrodla : [];
    if (lista.length === 0) { alert("Wybierz przynajmniej jedno zdjęcie!"); return false; }

    const nazwa = aktualnieOtwartyPlanogram;
    try {
        const docRef = doc(db, "planogramy", nazwa);

        // Dokument Firestore ma limit 1 MiB. Wyznaczamy budżet dla nowych zdjęć
        // na podstawie już zapisanych, żeby dwa zdjęcia na półkę się zmieściły.
        const snapPrzed = await getDoc(docRef);
        const danePrzed = snapPrzed.exists() ? snapPrzed.data() : {};
        const obecnePrzed = Array.isArray(danePrzed.zdjęcia) && danePrzed.zdjęcia.length > 0
            ? danePrzed.zdjęcia
            : (danePrzed.plik ? [danePrzed.plik] : []);
        const zajeteBajty = obecnePrzed.reduce((sum, z) => sum + String(z || "").length, 0);
        const dostepneKb = Math.floor((LIMIT_DOKUMENTU_FIRESTORE - 2000 - zajeteBajty) / 1024 / lista.length);
        const targetKb = Math.max(120, Math.min(KOMPRESJA_MAX_KB, dostepneKb - 10));

        const compressedResults = await Promise.all(lista.map(zrodlo => {
            if (typeof zrodlo === 'string') {
                // Data URL zamieniamy na plik, żeby przeszedł przez tę samą kompresję.
                return fetch(zrodlo)
                    .then(r => r.blob())
                    .then(blob => new Promise(res => kompresujObraz(new File([blob], "aparat.jpg", { type: "image/jpeg" }), res, targetKb)));
            }
            return new Promise(res => kompresujObraz(zrodlo, res, targetKb));
        }));
        const noweZdjecia = compressedResults.filter(Boolean);
        if (noweZdjecia.length === 0) { alert("Nie udało się przetworzyć zdjęć. Spróbuj ponownie."); return false; }

        const rozmiarPo = [...obecnePrzed, ...noweZdjecia].reduce((sum, z) => sum + String(z || "").length, 0) + 2000;
        if (rozmiarPo > LIMIT_DOKUMENTU_FIRESTORE) {
            alert(`Zdjęcia nie zmieściłyby się w dokumencie (${(rozmiarPo / 1024 / 1024).toFixed(2)} MB > 1 MB). Usuń jedno z istniejących zdjęć i spróbuj ponownie.`);
            return false;
        }

        const teraz = new Date().toISOString();
        const autor = (currentUserData && currentUserData.imie) || "";
        const autorId = currentUserData ? pobierzIdPracownika(currentUserData) : "";

        // Transakcja chroni przed nadpisaniem zdjęć dodanych równolegle przez inną osobę.
        await runTransaction(db, async (transakcja) => {
            const snap = await transakcja.get(docRef);
            const dane = snap.exists() ? snap.data() : {};
            const obecne = Array.isArray(dane.zdjęcia) && dane.zdjęcia.length > 0
                ? dane.zdjęcia
                : (dane.plik ? [dane.plik] : []);
            transakcja.set(docRef, {
                nazwa,
                zdjęcia: [...obecne, ...noweZdjecia],
                dataUmieszczenia: teraz,
                autor,
                autorId,
                updatedAt: teraz
            }, { merge: true });
        });

        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        alert(`Dodano ${noweZdjecia.length} zdjęć!`);
        if (opcje.czyscPliki) {
            const fileInput = document.getElementById('admin-planogram-file');
            if (fileInput) fileInput.value = "";
        }
        window.otworzModalPlanogramu(nazwa);
        window.zaladujPlanogramyMenu();
        return true;
    } catch (e) { alert("Błąd zapisu: " + e.message); return false; }
};

window.dodajZdjeciaDoPlanogramu = async function() {
    const fileInput = document.getElementById('admin-planogram-file');
    const pliki = Array.from(fileInput?.files || []);
    if (pliki.length === 0) return alert("Wybierz przynajmniej jedno zdjęcie!");
    await window.zapiszZdjeciaWPlanogramie(pliki, { czyscPliki: true });
};

window.usunPojedynczeZdjeciePlanogramu = async function(index) {
    if (!(currentUserData && currentUserData.rola === 'admin')) return alert("Brak uprawnień!");
    if (!confirm("Usunąć to zdjęcie?")) return;
    const nazwa = aktualnieOtwartyPlanogram;
    if (!nazwa) return;
    try {
        const docRef = doc(db, "planogramy", nazwa);
        const teraz = new Date().toISOString();
        await runTransaction(db, async (transakcja) => {
            const docSnap = await transakcja.get(docRef);
            if (!docSnap.exists()) return;
            const data = docSnap.data();
            const zdjecia = Array.isArray(data.zdjęcia) && data.zdjęcia.length > 0
                ? [...data.zdjęcia]
                : (data.plik ? [data.plik] : []);
            if (index < 0 || index >= zdjecia.length) return;
            zdjecia.splice(index, 1);
            if (zdjecia.length === 0) transakcja.delete(docRef);
            else transakcja.set(docRef, {
                zdjęcia: zdjecia,
                updatedAt: teraz,
                autorId: currentUserData ? pobierzIdPracownika(currentUserData) : "",
                autor: (currentUserData && currentUserData.imie) || ""
            }, { merge: true });
        });
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        window.otworzModalPlanogramu(nazwa);
        window.zaladujPlanogramyMenu();
    } catch (e) { alert("Błąd usuwania: " + e.message); }
};
