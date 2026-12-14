'use strict';
// Moduł Liczenie (kategorie towarowe, plusy/minusy, historia i sumy).

const DOMYSLNE_KATEGORIE_LICZENIA = [
    'Napoje', 'Piwo', 'Alkohole', 'Papierosy', 'Oleje',
    'Akcesoria', 'Farmacja', 'Słodycze', 'Chemia'
];
const LICZENIE_KATEGORIE_DOK = 'liczenie_kategorie';

// Kategorie są dostępne od razu — otwarcie modalu nie może zależeć od tego,
// czy udało się już pobrać dokument z Firestore.
let kategorieLiczenia = [...DOMYSLNE_KATEGORIE_LICZENIA];
let wynikiLiczenia = [];
let widoczneLiczenia = [];

function czyAdminLiczenia() {
    return !!(currentUserData && currentUserData.rola === 'admin');
}

function formatujLiczbeLiczenia(wartosc) {
    return new Intl.NumberFormat('pl-PL').format(Number(wartosc) || 0);
}

function pobierzLiczbeZLicznegoPola(id, nazwaPola) {
    const surowa = String(document.getElementById(id)?.value ?? '').trim();
    if (surowa === '') return 0;
    const liczba = Number(surowa);
    if (!Number.isFinite(liczba) || liczba < 0) {
        throw new Error(`Pole „${nazwaPola}” musi być liczbą nieujemną.`);
    }
    return Math.round(liczba);
}

function posortujLiczeniaMalejaco(liczenia) {
    return [...liczenia].sort((a, b) => {
        const dataA = String(a.data || '');
        const dataB = String(b.data || '');
        if (dataA !== dataB) return dataB.localeCompare(dataA);
        const czasA = String(a.updatedAt || a.createdAt || '');
        const czasB = String(b.updatedAt || b.createdAt || '');
        if (czasA !== czasB) return czasB.localeCompare(czasA);
        return String(a.kategoria || '').localeCompare(String(b.kategoria || ''), 'pl');
    });
}

// Zdjęcia w liczeniu: pole `zdjecia` to tablica obiektów { url, sciezka } (max 2).
const LICZENIE_MAX_ZDJECIA = 2;
let liczenieZdjecieUsuniete = [];
let liczenieZdjecieNowe = [];
let liczenieZdjecieSlota = [];

function normalizujZdjecia(lista) {
    if (!Array.isArray(lista)) return [];
    return lista.filter(z => z && typeof z.url === 'string' && typeof z.sciezka === 'string')
        .slice(0, LICZENIE_MAX_ZDJECIA);
}

function bezpiecznyZdjecieLiczenia(wartosc) {
    const dataUrl = bezpiecznyObrazSrc(wartosc);
    if (dataUrl) return dataUrl;
    const s = String(wartosc || '').trim();
    return /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//.test(s) ? s : '';
}

async function wgrajZdjecieLiczenia(wpisId, dataUrl, pozycja) {
    if (typeof uploadBytes !== 'function' || typeof storageRef !== 'function'
        || typeof getDownloadURL !== 'function' || typeof storage === 'undefined') {
        throw new Error('Firebase Storage nie jest dostępne.');
    }
    const blob = await fetch(dataUrl).then(r => r.blob());
    const sciezka = `liczenie/${wpisId}/zdjecie_${pozycja}_${Date.now()}.jpg`;
    const plikRef = storageRef(storage, sciezka);
    await uploadBytes(plikRef, blob, { contentType: blob.type || 'image/jpeg' });
    return { url: await getDownloadURL(plikRef), sciezka };
}

async function usunPlikZdjeciaLiczenia(wpisId, sciezka) {
    if (!sciezka || typeof deleteObject !== 'function' || typeof storageRef !== 'function'
        || typeof storage === 'undefined') return;
    if (!new RegExp(`^liczenie/${String(wpisId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[^/]+$`).test(sciezka)) {
        console.warn('Pominięto usunięcie nieznanego pliku zdjęcia liczenia.');
        return;
    }
    try { await deleteObject(storageRef(storage, sciezka)); }
    catch (e) { console.warn('Nie udało się usunąć pliku zdjęcia liczenia:', e); }
}

// ---- Wyświetlanie istniejących zdjęć w modalu liczenia ----

function aktualneZdjecia() {
    return liczenieZdjecieSlota.filter((_, i) => !liczenieZdjecieUsuniete.includes(i));
}

function aktualizujDodawanieZdjeciaLiczenia() {
    const kontenerDodawania = document.querySelector('#liczenie-zdjecie-section .zdjecie-dodawanie');
    if (!kontenerDodawania) return;
    const suma = aktualneZdjecia().length + liczenieZdjecieNowe.length;
    kontenerDodawania.classList.toggle('hidden', !moznaEdytowacLiczenia || suma >= LICZENIE_MAX_ZDJECIA);
}

function renderujZdjecieIstniejace() {
    const kontener = document.getElementById('liczenie-zdjecie-istniejace');
    if (!kontener) return;
    kontener.innerHTML = '';
    // Jedna wspólna siatka: istniejące sloty + nowe zdjęcia przed zapisem.
    // Indeks w liczenieZdjecieSlota to stabilny identyfikator slotu: lista
    // aktualneZdjecia() bywa krótsza po usunięciu zdjęcia, więc przekazujemy
    // indeks oryginalny, nie indeks przefiltrowanej listy.
    const widzianeZrodla = new Set();
    const dodajKafelek = (zrodlo, indeks, czyNowe) => {
        const bezpieczny = bezpiecznyZdjecieLiczenia(zrodlo);
        if (!bezpieczny || widzianeZrodla.has(bezpieczny)) return;
        widzianeZrodla.add(bezpieczny);
        const div = document.createElement('div');
        div.className = 'liczenie-zdjecie-slot';
        if (czyNowe) div.dataset.nowe = String(indeks);
        else div.dataset.slot = String(indeks);
        const img = document.createElement('img');
        img.src = bezpieczny;
        img.alt = 'Zdjęcie ' + (indeks + 1);
        img.title = 'Powiększ zdjęcie';
        // Podgląd jak w planogramach: klik w miniaturkę otwiera zoom z przesuwaniem.
        // Źródło przechodzi przez bezpiecznyZdjecieLiczenia, nie trafia do zoomu surowe z.url.
        img.addEventListener('click', () => {
            if (typeof window.otworzZoomZdjecia !== 'function') return;
            const zrodloBezpieczne = bezpiecznyZdjecieLiczenia(zrodlo);
            if (zrodloBezpieczne) window.otworzZoomZdjecia(zrodloBezpieczne);
        });
        div.appendChild(img);
        if (moznaEdytowacLiczenia) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-danger btn-sm';
            btn.textContent = 'Usuń zdjęcie';
            btn.addEventListener('click', () => {
                if (czyNowe) window.usunNoweZdjecieLiczeniaSlot(indeks);
                else window.usunZdjecieLiczeniaSlot(indeks);
            });
            div.appendChild(btn);
        }
        kontener.appendChild(div);
    };
    liczenieZdjecieSlota.forEach((z, indeks) => {
        if (liczenieZdjecieUsuniete.includes(indeks)) return;
        dodajKafelek(z.url, indeks, false);
    });
    liczenieZdjecieNowe.forEach((dataUrl, indeks) => {
        dodajKafelek(dataUrl, indeks, true);
    });
    aktualizujDodawanieZdjeciaLiczenia();
}

let moznaEdytowacLiczenia = false;

window.usunZdjecieLiczeniaSlot = function(index) {
    if (!liczenieZdjecieUsuniete.includes(index)) liczenieZdjecieUsuniete.push(index);
    renderujZdjecieIstniejace();
};

window.usunNoweZdjecieLiczeniaSlot = function(index) {
    if (index < 0 || index >= liczenieZdjecieNowe.length) return;
    liczenieZdjecieNowe.splice(index, 1);
    renderujZdjecieIstniejace();
};

function przetworzZdjecieLiczenie(plik) {
    if (!plik || !/^image\//i.test(plik.type || '')) {
        alert('Wybierz plik ze zdjęciem.');
        return;
    }
    if (typeof kompresujObraz !== 'function') {
        alert('Nie można przetworzyć zdjęcia na tym urządzeniu.');
        return;
    }
    const info = document.getElementById('liczenie-zdjecie-info');
    if (info) info.innerText = 'Przetwarzam zdjęcie...';
    kompresujObraz(plik, dataUrl => {
        if (!dataUrl) {
            if (info) info.innerText = 'Nie udało się przetworzyć zdjęcia.';
            return;
        }
        if (aktualneZdjecia().length + liczenieZdjecieNowe.length >= LICZENIE_MAX_ZDJECIA) {
            alert('Maksymalnie 2 zdjęcia.');
            return;
        }
        liczenieZdjecieNowe.push(dataUrl);
        if (info) info.innerText = 'Zdjęcie zostało zmniejszone i gotowe do zapisu.';
        renderujZdjecieIstniejace();
    }, 450);
}

window.obsluzZdjecieLiczenie = function (event) {
    const pole = event && event.target;
    const plik = pole && pole.files ? pole.files[0] : null;
    // Czyscimy wybor z inputa od razu po przejeciu pliku, zeby wspolny widget
    // (.zdjecie-dodawanie) nie doklejal drugiego podgladu "wybrano 1".
    if (pole) pole.value = '';
    przetworzZdjecieLiczenie(plik);
};

window.otworzAparatDlaLiczenie = function () {
    if (typeof window.otworzAparat !== 'function') {
        alert('Aparat nie jest dostępny. Wybierz zdjęcie z pliku.');
        return;
    }
    window.otworzAparat(przetworzZdjecieLiczenie);
};

async function pobierzKategorieLiczenia() {
    try {
        const ref = doc(db, 'system_ustawienia', LICZENIE_KATEGORIE_DOK);
        const snap = await getDoc(ref);
        if (snap.exists() && Array.isArray(snap.data().lista) && snap.data().lista.length > 0) {
            return [...snap.data().lista];
        }
        await setDoc(ref, { lista: [...DOMYSLNE_KATEGORIE_LICZENIA] });
    } catch (e) {
        console.warn('Nie udało się pobrać kategorii liczenia — używam listy domyślnej:', e);
    }
    return kategorieLiczenia.length > 0 ? [...kategorieLiczenia] : [...DOMYSLNE_KATEGORIE_LICZENIA];
}

async function zapiszKategorieLiczenia(lista) {
    await setDoc(doc(db, 'system_ustawienia', LICZENIE_KATEGORIE_DOK), { lista: [...lista] }, { merge: true });
}

function wyswietlKategorieLiczenia() {
    const kontener = document.getElementById('liczenie-kategorie-lista');
    if (!kontener) return;
    if (kategorieLiczenia.length === 0) {
        kontener.innerHTML = '<span class="text-muted">Brak kategorii — dodaj pierwszą powyżej.</span>';
        return;
    }
    kontener.innerHTML = kategorieLiczenia.map(k =>
        `<span class="badge badge-info" style="display:inline-flex; align-items:center; gap:6px; padding:5px 8px;">
            ${ucieczkaHtml(k)}
            <button type="button" onclick="window.usunKategorieLiczenia('${ucieczkaHtml(ucieczkaJs(k))}')"
                    class="btn-danger btn-sm" style="margin:0; padding:0 5px; line-height:1.2;"
                    title="Usuń kategorię">×</button>
        </span>`
    ).join('');
}

function wyswietlWynikiLiczenia() {
    const kontener = document.getElementById('liczenie-container');
    if (!kontener) return;

    let sumaPlus = 0;
    let sumaMinus = 0;
    let wiersze = '';

    widoczneLiczenia.forEach(w => {
        const plusy = Number(w.plusy) || 0;
        const minusy = Number(w.minusy) || 0;
        sumaPlus += plusy;
        sumaMinus += minusy;

        wiersze += `<tr>
            <td style="text-align:left; cursor:pointer;" onclick="window.otworzModalLiczenia('${ucieczkaHtml(ucieczkaJs(w.id))}')" title="Kliknij, aby otworzyć szczegóły">
                <strong>${ucieczkaHtml(w.kategoria || '—')}</strong>
            </td>
            <td>${ucieczkaHtml(formatujDateDoWyswietlenia(w.data) || '—')}</td>
            <td>${ucieczkaHtml(w.osoba || '—')}</td>
            <td>${formatujLiczbeLiczenia(plusy)}</td>
            <td>${formatujLiczbeLiczenia(minusy)}</td>
            <td><strong>${formatujLiczbeLiczenia(plusy - minusy)}</strong></td>
        </tr>`;
    });

    const sumaNetto = sumaPlus - sumaMinus;
    const stopka = `<tr class="sum-row">
        <td style="text-align:left;">SUMA</td>
        <td colspan="2"></td>
        <td>${formatujLiczbeLiczenia(sumaPlus)}</td>
        <td>${formatujLiczbeLiczenia(sumaMinus)}</td>
        <td><strong>${formatujLiczbeLiczenia(sumaNetto)}</strong></td>
    </tr>`;

    const pustyKomunikat = widoczneLiczenia.length === 0
        ? '<p class="text-muted">Brak zapisanych liczeń.</p>'
        : '';

    kontener.innerHTML = `${pustyKomunikat}
        <div class="table-responsive">
            <table class="standard-table">
                <thead><tr>
                    <th style="text-align:left;">Kategoria</th>
                    <th>Data</th>
                    <th>Osoba</th>
                    <th>Plusy</th>
                    <th>Minusy</th>
                    <th>Total</th>
                </tr></thead>
                <tbody>${wiersze}${stopka}</tbody>
            </table>
        </div>`;
}

window.zaladujLiczenie = async function() {
    const panelAdmina = document.getElementById('admin-liczenie-kategorie-panel');
    if (panelAdmina) panelAdmina.classList.toggle('hidden', !czyAdminLiczenia());

    // Kategorie i wyniki pobieramy osobno — błąd odczytu jednej kolekcji
    // nie może zablokować drugiej ani samego przycisku „Dodaj liczenie".
    kategorieLiczenia = await pobierzKategorieLiczenia();
    wyswietlKategorieLiczenia();

    try {
        const snap = await getDocs(collection(db, 'liczenie'));
        wynikiLiczenia = posortujLiczeniaMalejaco(snap.docs.map(d => ({ id: d.id, ...d.data(), zdjecia: normalizujZdjecia(d.data().zdjecia) })));
    } catch (e) {
        console.warn('Nie udało się pobrać wyników liczenia:', e);
        wynikiLiczenia = [];
        const kontener = document.getElementById('liczenie-container');
        if (kontener) kontener.innerHTML = `<span class="error">Błąd ładowania wyników: ${ucieczkaHtml(e.message)}</span>`;
    }

    // Tabela pokazuje tylko najnowsze liczenie z każdej kategorii.
    widoczneLiczenia = [];
    const widzianeKategorie = new Set();
    wynikiLiczenia.forEach(w => {
        const klucz = String(w.kategoria || '');
        if (!widzianeKategorie.has(klucz)) {
            widzianeKategorie.add(klucz);
            widoczneLiczenia.push(w);
        }
    });
    wyswietlWynikiLiczenia();
};

window.dodajKategorieLiczenia = async function() {
    if (!czyAdminLiczenia()) return alert('Brak uprawnień!');
    const pole = document.getElementById('nowa-kategoria-liczenie');
    const nazwa = String(pole?.value || '').trim();
    if (!nazwa) return alert('Wpisz nazwę kategorii.');
    if (kategorieLiczenia.some(k => String(k).toLowerCase() === nazwa.toLowerCase())) {
        return alert('Taka kategoria już istnieje.');
    }
    try {
        await zapiszKategorieLiczenia([...kategorieLiczenia, nazwa]);
        pole.value = '';
        await window.zaladujLiczenie();
    } catch (e) { alert('Błąd zapisu kategorii: ' + e.message); }
};

window.usunKategorieLiczenia = async function(nazwa) {
    if (!czyAdminLiczenia()) return alert('Brak uprawnień!');
    if (!confirm(`Usunąć kategorię „${nazwa}”? Istniejące wyniki liczenia pozostaną w bazie.`)) return;
    try {
        await zapiszKategorieLiczenia(kategorieLiczenia.filter(k => k !== nazwa));
        await window.zaladujLiczenie();
    } catch (e) { alert('Błąd usuwania kategorii: ' + e.message); }
};

window.otworzModalLiczenia = async function(id = null) {
    const edycja = !!id;
    const admin = czyAdminLiczenia();
    const rekord = edycja ? wynikiLiczenia.find(w => w.id === id) : null;
    if (edycja && !rekord) return alert('Nie znaleziono tego liczenia.');
    if (kategorieLiczenia.length === 0) kategorieLiczenia = [...DOMYSLNE_KATEGORIE_LICZENIA];

    const moznaEdytowac = !edycja || admin;

    document.getElementById('modal-liczenie-tytul').innerText = edycja
        ? (moznaEdytowac ? 'Edytuj liczenie' : 'Liczenie – podgląd')
        : 'Nowe liczenie';
    document.getElementById('liczenie-id').value = id || '';

    const info = document.getElementById('liczenie-tryb-info');
    if (edycja && !moznaEdytowac) {
        info.innerText = 'Podgląd — edycja i usuwanie są dostępne tylko dla administratora.';
        info.classList.remove('hidden');
    } else {
        info.innerText = '';
        info.classList.add('hidden');
    }

    const selectKategorii = document.getElementById('liczenie-kategoria');
    selectKategorii.innerHTML = '<option value="">Wybierz kategorię</option>' +
        kategorieLiczenia.map(k => `<option value="${ucieczkaHtml(k)}">${ucieczkaHtml(k)}</option>`).join('');
    if (rekord?.kategoria && !kategorieLiczenia.includes(rekord.kategoria)) {
        selectKategorii.innerHTML += `<option value="${ucieczkaHtml(rekord.kategoria)}">${ucieczkaHtml(rekord.kategoria)} (usunięta z listy)</option>`;
    }
    selectKategorii.value = rekord?.kategoria || '';

    document.getElementById('liczenie-data').value = rekord?.data || pobierzDzisiejszaDateStr();
    document.getElementById('liczenie-plusy').value = rekord?.plusy ?? '';
    document.getElementById('liczenie-minusy').value = rekord?.minusy ?? '';

    const wybranaOsoba = rekord
        ? { id: rekord.osobaId, imie: rekord.osoba }
        : (currentUserData ? { id: currentUserData.uid, imie: currentUserData.imie } : null);

    const historia = document.getElementById('liczenie-historia');
    historia.classList.add('hidden');
    historia.innerHTML = '';

    // Stan zdjęć: istniejące zdjęcia z rekordu + nowe wybory z pliku.
    liczenieZdjecieUsuniete = [];
    liczenieZdjecieNowe = [];
    liczenieZdjecieSlota = rekord ? normalizujZdjecia(rekord.zdjecia) : [];
    moznaEdytowacLiczenia = moznaEdytowac;
    renderujZdjecieIstniejace();

    // Modal pojawia się natychmiast — lista pracowników może się dograć później.
    document.getElementById('modal-liczenie').classList.remove('hidden');

    if (typeof wypelnijSelectPracownikow === 'function') {
        try { await wypelnijSelectPracownikow('liczenie-osoba', wybranaOsoba); }
        catch (e) { console.warn('Nie udało się pobrać listy pracowników:', e); }
    }

    const selectOsob = document.getElementById('liczenie-osoba');
    if (!selectOsob.value && rekord?.osoba) {
        const opcja = document.createElement('option');
        opcja.value = rekord.osobaId || rekord.osoba;
        opcja.textContent = `${rekord.osoba} (nie w bazie pracowników)`;
        opcja.dataset.imie = rekord.osoba;
        selectOsob.appendChild(opcja);
        selectOsob.value = opcja.value;
    }

    ['liczenie-kategoria', 'liczenie-data', 'liczenie-osoba', 'liczenie-plusy', 'liczenie-minusy']
        .forEach(poleId => { document.getElementById(poleId).disabled = !moznaEdytowac; });

    document.getElementById('liczenie-btn-zapisz').classList.toggle('hidden', !moznaEdytowac);
    document.getElementById('liczenie-btn-usun').classList.toggle('hidden', !(edycja && admin));
};

window.zamknijModalLiczenia = function() {
    document.getElementById('modal-liczenie').classList.add('hidden');
};

window.zapiszLiczenie = async function() {
    const id = document.getElementById('liczenie-id').value;
    if (id && !czyAdminLiczenia()) return alert('Brak uprawnień do edycji!');

    const kategoria = document.getElementById('liczenie-kategoria').value;
    const data = document.getElementById('liczenie-data').value;
    const selectOsob = document.getElementById('liczenie-osoba');
    const opcjaOsoby = selectOsob?.options?.[selectOsob.selectedIndex];
    const osoba = {
        id: selectOsob?.value || '',
        imie: opcjaOsoby?.dataset?.imie || opcjaOsoby?.textContent?.trim() || ''
    };
    if (!kategoria) return alert('Wybierz kategorię.');
    if (!data) return alert('Podaj datę.');
    if (!osoba.id) return alert('Wybierz osobę.');

    try {
        const teraz = new Date().toISOString();
        const stary = id ? wynikiLiczenia.find(w => w.id === id) : null;
        const istniese = stary ? normalizujZdjecia(stary.zdjecia) : [];
        const isNowy = !id;
        // Reguły Storage wymagają istniejącego dokumentu liczenie/{id} przed
        // jakimkolwiek uploadem. Dla nowego wpisu najpierw powstaje dokument-probe
        // bez zdjęć, potem zdjęcia, a na końcu pełny zapis (wzorzec notatek).
        const daneBezZdjec = {
            kategoria,
            data,
            osoba: osoba.imie,
            osobaId: osoba.id,
            plusy: pobierzLiczbeZLicznegoPola('liczenie-plusy', 'Plusy'),
            minusy: pobierzLiczbeZLicznegoPola('liczenie-minusy', 'Minusy'),
            createdAt: stary?.createdAt || teraz,
            updatedAt: teraz,
            zdjecia: []
        };
        const docRef = id ? doc(db, 'liczenie', id) : doc(collection(db, 'liczenie'));
        const docId = docRef.id;
        const wgraneSciezki = [];
        let zdjecia = [];
        try {
            zdjecia = istniese.filter((_, i) => !liczenieZdjecieUsuniete.includes(i));
            if (isNowy) await setDoc(docRef, daneBezZdjec);
            for (const dataUrl of liczenieZdjecieNowe) {
                if (zdjecia.length >= LICZENIE_MAX_ZDJECIA) break;
                const pozycja = zdjecia.length + 1;
                const w = await wgrajZdjecieLiczenia(docId, dataUrl, pozycja);
                zdjecia.push({ url: w.url, sciezka: w.sciezka });
                wgraneSciezki.push(w.sciezka);
            }
            const dane = { ...daneBezZdjec, zdjecia };

            await setDoc(docRef, dane);
        } catch (e) {
            // Nie zostawiamy dokumentu-probe ani plików bez dokumentu.
            if (isNowy) {
                try { await deleteDoc(docRef); }
                catch (e2) { console.warn('Nie udało się usunąć dokumentu-probe liczenia:', e2); }
            }
            for (const sc of wgraneSciezki) {
                await usunPlikZdjeciaLiczenia(docId, sc);
            }
            alert('Błąd zapisu liczenia: ' + e.message);
            return;
        }

        if (id) {
            // Po pomyślnym zapisaniu usuń stare pliki, których nie ma już w zdjecia.
            const stareSciezki = istniese.map(z => z.sciezka).filter(sc => sc && !zdjecia.some(z => z.sciezka === sc));
            for (const sc of stareSciezki) {
                await usunPlikZdjeciaLiczenia(id, sc);
            }
        }
        window.zamknijModalLiczenia();
        await window.zaladujLiczenie();
    } catch (e) { alert('Błąd zapisu liczenia: ' + e.message); }
};

window.usunLiczenieZModalu = async function() {
    const id = document.getElementById('liczenie-id').value;
    if (!id) return;
    await window.usunLiczenie(id);
    window.zamknijModalLiczenia();
};

window.usunLiczenie = async function(id) {
    if (!czyAdminLiczenia()) return alert('Brak uprawnień!');
    if (!confirm('Usunąć ten wpis liczenia? Tej operacji nie da się cofnąć.')) return;
    try {
        const rekord = wynikiLiczenia.find(w => w.id === id);
        await deleteDoc(doc(db, 'liczenie', id));
        if (rekord && Array.isArray(rekord.zdjecia)) {
            for (const z of rekord.zdjecia) {
                if (z && z.sciezka) await usunPlikZdjeciaLiczenia(id, z.sciezka);
            }
        }
        await window.zaladujLiczenie();
    } catch (e) { alert('Błąd usuwania liczenia: ' + e.message); }
};

window.otworzHistorieLiczenia = function() {
    const kategoria = document.getElementById('liczenie-kategoria').value;
    if (!kategoria) return alert('Wybierz kategorię, aby zobaczyć historię.');
    const kontener = document.getElementById('liczenie-historia');
    if (!kontener.classList.contains('hidden')) {
        kontener.classList.add('hidden');
        return;
    }

    const aktualneId = document.getElementById('liczenie-id').value;
    const historia = wynikiLiczenia.filter(w => String(w.kategoria || '') === kategoria);

    if (historia.length === 0) {
        kontener.innerHTML = '<p class="text-muted">Brak wcześniejszych liczeń dla tej kategorii.</p>';
    } else {
        const wiersze = historia.map(w => {
            const plusy = Number(w.plusy) || 0;
            const minusy = Number(w.minusy) || 0;
            const oznaczenie = w.id === aktualneId ? ' <span class="badge badge-info">(aktualne)</span>' : '';
            return `<tr>
                <td>${ucieczkaHtml(formatujDateDoWyswietlenia(w.data) || '—')}${oznaczenie}</td>
                <td>${ucieczkaHtml(w.osoba || '—')}</td>
                <td>${formatujLiczbeLiczenia(plusy)}</td>
                <td>${formatujLiczbeLiczenia(minusy)}</td>
                <td><strong>${formatujLiczbeLiczenia(plusy - minusy)}</strong></td>
            </tr>`;
        }).join('');

        kontener.innerHTML = `<h5 style="margin: 0 0 8px 0;">Historia: ${ucieczkaHtml(kategoria)}</h5>
            <div class="table-responsive">
                <table class="standard-table">
                    <thead><tr><th>Data</th><th>Osoba</th><th>Plusy</th><th>Minusy</th><th>Total</th></tr></thead>
                    <tbody>${wiersze}</tbody>
                </table>
            </div>`;
    }
    kontener.classList.remove('hidden');
};
