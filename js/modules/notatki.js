'use strict';
// Moduł Notatki (tylko administrator): CRUD, zdjęcie w Firebase Storage
// i przypomnienia lokalne. Po wdrożeniu Functions te same przypomnienia
// wysyła też cykliczny FCM, gdy aplikacja jest zamknięta.

const NOTATKI_KOLEKCJA = 'notatki';
const NOTATKI_STATUS_NIEZREALIZOWANA = 'niezrealizowana';
const NOTATKI_STATUS_ZREALIZOWANA = 'zrealizowana';
const NOTATKI_GODZINA_PRZYPOMNIENIA = 9;
const NOTATKI_MAX_KB_ZDJECIA = 450;

const NOTATKI_PRZYPOMNIENIA_WZGLEDNE = Object.freeze([
    { klucz: 'przed7', dni: 7, etykieta: '7 dni przed terminem', pole: 'notatka-przyp-7' },
    { klucz: 'przed2', dni: 2, etykieta: '2 dni przed terminem', pole: 'notatka-przyp-2' },
    { klucz: 'przed1', dni: 1, etykieta: '1 dzień przed terminem', pole: 'notatka-przyp-1' },
    { klucz: 'wDniu', dni: 0, etykieta: 'w ostatnim dniu terminu', pole: 'notatka-przyp-0' }
]);

let notatkiCache = [];
let notatkiCacheGotowy = false;
let notatkiBladOdczytu = false;
let notatkiOdsubskrybuj = null;
let notatkiUidNasluchu = '';
let notatkiTimerPrzypomnien = null;
let notatkaZdjecieRobocze = '';
let notatkaZdjecieSciezkaRobocza = '';
let notatkaZapisywanie = false;
let notatkiSprawdzanieWBiegu = false;

function czyAdminNotatek() {
    return !!(currentUserData && currentUserData.rola === 'admin');
}

// Podgląd przed zapisem to data URL, a po zapisie wyłącznie URL Firebase Storage.
function bezpieczneZdjecieNotatki(wartosc) {
    const dataUrl = bezpiecznyObrazSrc(wartosc);
    if (dataUrl) return dataUrl;
    const s = String(wartosc || '').trim();
    return /^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//.test(s) ? s : '';
}

async function wgrajZdjecieNotatki(notatkaId, dataUrl) {
    if (typeof uploadBytes !== 'function' || typeof storageRef !== 'function'
        || typeof getDownloadURL !== 'function' || typeof storage === 'undefined') {
        throw new Error('Firebase Storage nie jest dostępny.');
    }
    const blob = await fetch(dataUrl).then(r => r.blob());
    const sciezka = `notatki/${notatkaId}/zdjecie_${Date.now()}.jpg`;
    const plikRef = storageRef(storage, sciezka);
    await uploadBytes(plikRef, blob, { contentType: blob.type || 'image/jpeg' });
    return { sciezka, url: await getDownloadURL(plikRef) };
}

async function usunPlikZdjeciaNotatki(notatkaId, sciezka) {
    if (!sciezka || typeof deleteObject !== 'function' || typeof storageRef !== 'function'
        || typeof storage === 'undefined') return;
    if (!new RegExp(`^notatki/${String(notatkaId).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/[^/]+$`).test(sciezka)) {
        console.warn('Pominięto usunięcie nieznanego pliku zdjęcia notatki.');
        return;
    }
    try {
        await deleteObject(storageRef(storage, sciezka));
    } catch (e) {
        console.warn('Nie udało się usunąć pliku zdjęcia notatki:', e);
    }
}

function normalizujNotatke(id, dane) {
    const d = dane || {};
    const przypomnienia = d.przypomnienia && typeof d.przypomnienia === 'object'
        ? d.przypomnienia
        : {};
    return {
        id: String(id),
        tytul: String(d.tytul || ''),
        opis: String(d.opis || ''),
        termin: String(d.termin || ''),
        zdjecie: typeof d.zdjecie === 'string' ? d.zdjecie : '',
        zdjecieSciezka: typeof d.zdjecieSciezka === 'string' ? d.zdjecieSciezka : '',
        status: d.status === NOTATKI_STATUS_ZREALIZOWANA
            ? NOTATKI_STATUS_ZREALIZOWANA
            : NOTATKI_STATUS_NIEZREALIZOWANA,
        przypomnienia: {
            wlasna: String(przypomnienia.wlasna || ''),
            przed7: !!przypomnienia.przed7,
            przed2: !!przypomnienia.przed2,
            przed1: !!przypomnienia.przed1,
            wDniu: !!przypomnienia.wDniu
        },
        przypomnieniaWyslane: Array.isArray(d.przypomnieniaWyslane)
            ? d.przypomnieniaWyslane.map(String)
            : [],
        dataUtworzenia: String(d.dataUtworzenia || ''),
        dataAktualizacji: String(d.dataAktualizacji || ''),
        autor: String(d.autor || ''),
        autorId: String(d.autorId || '')
    };
}

function znajdzNotatke(id) {
    return notatkiCache.find(n => n.id === String(id)) || null;
}

function pobierzTerminNotatki(notatka) {
    if (!notatka || !notatka.termin) return null;
    const data = pobierzDateDoObiektu(notatka.termin);
    if (!data) return null;
    data.setHours(0, 0, 0, 0);
    return data;
}

function pobierzDatePrzypomnienia(notatka, klucz) {
    if (!notatka || notatka.status === NOTATKI_STATUS_ZREALIZOWANA) return null;
    const p = notatka.przypomnienia || {};
    if (klucz === 'wlasna') {
        if (!p.wlasna) return null;
        return pobierzDateDoObiektu(p.wlasna);
    }
    return pobierzDatePrzypomnieniaWzglednego(notatka, klucz);
}

function pobierzDatePrzypomnieniaWzglednego(notatka, klucz) {
    const opcja = NOTATKI_PRZYPOMNIENIA_WZGLEDNE.find(o => o.klucz === klucz);
    const termin = pobierzTerminNotatki(notatka);
    if (!opcja || !termin) return null;
    termin.setHours(NOTATKI_GODZINA_PRZYPOMNIENIA, 0, 0, 0);
    termin.setDate(termin.getDate() - opcja.dni);
    return termin;
}

function czyPrzypomnienieWybrane(notatka, klucz) {
    if (!notatka) return false;
    const p = notatka.przypomnienia || {};
    if (klucz === 'wlasna') return !!p.wlasna;
    return !!p[klucz];
}

function pobierzWybranePrzypomnienia(notatka) {
    const wynik = [];
    if (!notatka || notatka.status === NOTATKI_STATUS_ZREALIZOWANA) return wynik;

    if (czyPrzypomnienieWybrane(notatka, 'wlasna')) {
        const data = pobierzDatePrzypomnienia(notatka, 'wlasna');
        if (data) {
            wynik.push({
                klucz: 'wlasna',
                etykieta: 'własna data',
                data,
                kluczWyslany: `wlasna|${data.getTime()}`
            });
        }
    }
    NOTATKI_PRZYPOMNIENIA_WZGLEDNE.forEach(opcja => {
        if (!czyPrzypomnienieWybrane(notatka, opcja.klucz)) return;
        const data = pobierzDatePrzypomnienia(notatka, opcja.klucz);
        if (!data) return;
        wynik.push({
            klucz: opcja.klucz,
            etykieta: opcja.etykieta,
            data,
            kluczWyslany: `${opcja.klucz}|${notatka.termin}|${data.getTime()}`
        });
    });
    return wynik.sort((a, b) => a.data.getTime() - b.data.getTime());
}

function opisPrzypomnienNotatki(notatka) {
    const lista = [];
    if (czyPrzypomnienieWybrane(notatka, 'wlasna')) {
        const data = pobierzDatePrzypomnienia(notatka, 'wlasna');
        lista.push(data ? `własna: ${formatujDateCzasDoWyswietlenia(data)}` : 'własna data');
    }
    NOTATKI_PRZYPOMNIENIA_WZGLEDNE.forEach(opcja => {
        if (czyPrzypomnienieWybrane(notatka, opcja.klucz)) lista.push(opcja.etykieta);
    });
    return lista;
}

function czyPrzypomnienieWyslane(notatka, wpis) {
    return notatka.przypomnieniaWyslane.includes(wpis.kluczWyslany);
}

async function pokazPowiadomienieNotatki(notatka) {
    const tytul = 'Przypomnienie o notatce';
    const tresc = `${notatka.tytul}${notatka.termin ? ` · termin: ${formatujDateDoWyswietlenia(notatka.termin)}` : ''}`;
    if (typeof window.powiadomienie === 'function') {
        window.powiadomienie(`${tytul}: ${notatka.tytul}`, 'success');
    }
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    try {
        const opcje = {
            body: tresc.slice(0, 180),
            tag: `notatka-${notatka.id}`,
            icon: 'icon-192.png',
            badge: 'notification-icon-192.png'
        };
        const reg = navigator.serviceWorker ? await navigator.serviceWorker.ready : null;
        if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(tytul, opcje);
        } else {
            const pow = new Notification(tytul, opcje);
            if (typeof pow.close === 'function') setTimeout(() => pow.close(), 8000);
        }
        return true;
    } catch (e) {
        return false;
    }
}

async function oznaczPrzypomnieniaWyslane(notatka, wpisy) {
    const noweKlucze = wpis => wpis.kluczWyslany;
    const wyslane = Array.from(new Set([
        ...notatka.przypomnieniaWyslane,
        ...wpisy.map(noweKlucze)
    ]));
    notatka.przypomnieniaWyslane = wyslane;
    try {
        await setDoc(doc(db, NOTATKI_KOLEKCJA, notatka.id), {
            przypomnieniaWyslane: wyslane
        }, { merge: true });
    } catch (e) {
        console.warn('Nie udało się zapisać znacznika przypomnienia notatki:', e);
    }
}

async function sprawdzPrzypomnieniaNotatek() {
    if (!czyAdminNotatek() || !notatkiCacheGotowy || notatkiBladOdczytu) return;
    if (notatkiSprawdzanieWBiegu) return;
    notatkiSprawdzanieWBiegu = true;
    try {
        const teraz = Date.now();
        const doPokazania = [];

        notatkiCache.forEach(notatka => {
            if (notatka.status === NOTATKI_STATUS_ZREALIZOWANA) return;
            const wpisy = pobierzWybranePrzypomnienia(notatka)
                .filter(wpis => wpis.data.getTime() <= teraz && !czyPrzypomnienieWyslane(notatka, wpis));
            if (wpisy.length) doPokazania.push({ notatka, wpisy });
        });

        for (const pozycja of doPokazania) {
            await pokazPowiadomienieNotatki(pozycja.notatka);
            await oznaczPrzypomnieniaWyslane(pozycja.notatka, pozycja.wpisy);
        }
        if (doPokazania.length) aktualizujBadgeNotatek();
    } finally {
        notatkiSprawdzanieWBiegu = false;
    }
}

function zaplanujTimerPrzypomnienNotatek() {
    if (notatkiTimerPrzypomnien) {
        clearTimeout(notatkiTimerPrzypomnien);
        notatkiTimerPrzypomnien = null;
    }
    if (!czyAdminNotatek() || !notatkiCacheGotowy || notatkiBladOdczytu) return;

    const teraz = Date.now();
    let najblizszy = Infinity;
    notatkiCache.forEach(notatka => {
        if (notatka.status === NOTATKI_STATUS_ZREALIZOWANA) return;
        pobierzWybranePrzypomnienia(notatka).forEach(wpis => {
            if (czyPrzypomnienieWyslane(notatka, wpis)) return;
            const czas = wpis.data.getTime();
            if (czas > teraz && czas < najblizszy) najblizszy = czas;
        });
    });
    if (!Number.isFinite(najblizszy)) return;

    const opoznienie = Math.min(Math.max(najblizszy - teraz + 500, 1000), 24 * 60 * 60 * 1000);
    notatkiTimerPrzypomnien = setTimeout(async () => {
        await sprawdzPrzypomnieniaNotatek();
        zaplanujTimerPrzypomnienNotatek();
    }, opoznienie);
}

function aktualizujBadgeNotatek() {
    const badge = document.getElementById('notatki-badge');
    if (!badge) return;
    if (!czyAdminNotatek() || !notatkiCacheGotowy) {
        badge.classList.add('hidden');
        return;
    }
    const dzisiaj = pobierzDzisiejszaDateStr();
    const teraz = Date.now();
    const pilne = notatkiCache.filter(notatka => {
        if (notatka.status === NOTATKI_STATUS_ZREALIZOWANA) return false;
        if (notatka.termin && notatka.termin <= dzisiaj) return true;
        return pobierzWybranePrzypomnienia(notatka)
            .some(wpis => wpis.data.getTime() <= teraz && !czyPrzypomnienieWyslane(notatka, wpis));
    }).length;

    if (pilne > 0) {
        badge.innerText = pilne > 1 ? String(pilne) : '!';
        badge.title = 'Notatka na dziś, po terminie lub z przypomnieniem';
        badge.setAttribute('aria-label', badge.title);
        badge.classList.add('danger');
        badge.classList.remove('hidden');
    } else {
        badge.innerText = '0';
        badge.removeAttribute('title');
        badge.removeAttribute('aria-label');
        badge.classList.remove('danger');
        badge.classList.add('hidden');
    }
}

window.sprawdzPowiadomieniaNotatkiGlobal = function () {
    if (czyAdminNotatek()) aktualizujBadgeNotatek();
};

window.otworzZdjecieNotatki = function (id) {
    const notatka = znajdzNotatke(id);
    const zdjecie = notatka ? bezpieczneZdjecieNotatki(notatka.zdjecie) : '';
    if (zdjecie && typeof window.otworzZoomZdjecia === 'function') {
        window.otworzZoomZdjecia(zdjecie);
    }
};

function renderujListeNotatek() {
    const lista = document.getElementById('notatki-lista');
    if (!lista) return;
    if (!czyAdminNotatek()) {
        lista.innerHTML = '<div class="empty-state">Brak dostępu.</div>';
        return;
    }
    if (notatkiBladOdczytu) {
        lista.innerHTML = '<div class="empty-state"><h5>Nie można wczytać notatek</h5><p>Sprawdź uprawnienia administratora i reguły Firestore dla kolekcji notatki.</p></div>';
        return;
    }
    if (!notatkiCacheGotowy) {
        lista.innerHTML = '<div role="status">' + szkieletListyBezAvatara(3) + '</div>';
        return;
    }

    const podsumowanie = document.getElementById('notatki-podsumowanie');
    const aktywne = notatkiCache.filter(n => n.status !== NOTATKI_STATUS_ZREALIZOWANA);
    const zrealizowane = notatkiCache.filter(n => n.status === NOTATKI_STATUS_ZREALIZOWANA);
    if (podsumowanie) {
        podsumowanie.innerText = notatkiCache.length === 0
            ? 'Brak notatek.'
            : `${aktywne.length} do zrobienia, ${zrealizowane.length} zrealizowanych.`;
    }
    if (notatkiCache.length === 0) {
        const pusty = typeof pustyStan === 'function'
            ? pustyStan('i-doc', 'Brak notatek', 'Tutaj pojawią się notatki administratora.')
            : '<div class="empty-state"><h5>Brak notatek</h5><p>Tutaj pojawią się notatki administratora.</p></div>';
        lista.innerHTML = pusty + '<button type="button" class="btn-success notatki-pierwsza" onclick="window.otworzModalNotatki()"><svg class="bi" aria-hidden="true"><use href="#bi-plus"/></svg>+ Dodaj pierwszą notatkę</button>';
        return;
    }

    const posortowane = [...notatkiCache].sort((a, b) => {
        const aZrobiona = a.status === NOTATKI_STATUS_ZREALIZOWANA;
        const bZrobiona = b.status === NOTATKI_STATUS_ZREALIZOWANA;
        if (aZrobiona !== bZrobiona) return aZrobiona ? 1 : -1;
        if (!aZrobiona) {
            if (a.termin && b.termin && a.termin !== b.termin) return a.termin.localeCompare(b.termin);
            if (a.termin && !b.termin) return -1;
            if (!a.termin && b.termin) return 1;
        }
        return String(b.dataAktualizacji || b.dataUtworzenia).localeCompare(String(a.dataAktualizacji || a.dataUtworzenia));
    });

    const dzisiaj = pobierzDzisiejszaDateStr();
    let html = '<div class="notatki-lista-kart">';
    posortowane.forEach(notatka => {
        const zrobiona = notatka.status === NOTATKI_STATUS_ZREALIZOWANA;
        const poTerminie = !zrobiona && !!notatka.termin && notatka.termin < dzisiaj;
        const termin = notatka.termin
            ? `Termin: ${formatujDateDoWyswietlenia(notatka.termin)}`
            : 'Bez terminu';
        const przypomnienia = opisPrzypomnienNotatki(notatka);
        const zdjecie = bezpieczneZdjecieNotatki(notatka.zdjecie);
        const idJs = ucieczkaJs(notatka.id);
        const klasaStanu = zrobiona ? ' zrealizowana' : (poTerminie ? ' po-terminie' : '');
        const statusy = zrobiona
            ? '<span class="badge badge-done">zrealizowana</span>'
            : `<span class="badge badge-pending">do zrobienia</span>${poTerminie ? '<span class="badge badge-danger">po terminie</span>' : ''}`;
        const chipy = przypomnienia.map(opis => `<span class="notatka-chip"><svg class="bi" aria-hidden="true"><use href="#i-clock"/></svg>${ucieczkaHtml(opis)}</span>`).join('');

        html += `<article class="notatka-karta${klasaStanu}" tabindex="0" role="button" aria-label="${ucieczkaHtml(`Edytuj notatkę: ${notatka.tytul}`)}" onclick="window.otworzModalNotatki('${idJs}')" onkeydown="if(event.target===event.currentTarget&&(event.key==='Enter'||event.key===' ')){event.preventDefault();event.stopPropagation();window.otworzModalNotatki('${idJs}');}">
            <div class="notatka-card-head"><div class="notatka-statusy">${statusy}</div></div>
            <p class="notatka-tresc">${ucieczkaHtml(notatka.tytul)}</p>
            ${notatka.opis ? `<p class="notatka-opis">${ucieczkaHtml(notatka.opis)}</p>` : ''}
            <div class="notatka-meta">
                <span class="notatka-termin"><svg class="bi" aria-hidden="true"><use href="#i-calendar"/></svg>${ucieczkaHtml(termin)}</span>
                ${chipy ? `<div class="notatka-przypomnienia">${chipy}</div>` : ''}
                ${zdjecie ? `<button type="button" class="notatka-thumb" onclick="event.stopPropagation();window.otworzZdjecieNotatki('${idJs}')" title="Powiększ zdjęcie" aria-label="Powiększ zdjęcie notatki"><img src="${ucieczkaHtml(zdjecie)}" alt="Zdjęcie do notatki"></button>` : ''}
            </div>
            <div class="notatka-akcje">
                <button type="button" class="btn-info btn-sm" onclick="event.stopPropagation();window.otworzModalNotatki('${idJs}')" title="Edytuj notatkę" aria-label="Edytuj notatkę"><svg class="bi" aria-hidden="true"><use href="#bi-edit"/></svg></button>
                <button type="button" class="btn-danger btn-sm" onclick="event.stopPropagation();window.usunNotatke('${idJs}')" title="Usuń notatkę" aria-label="Usuń notatkę"><svg class="bi" aria-hidden="true"><use href="#bi-trash"/></svg></button>
            </div>
        </article>`;
    });
    lista.innerHTML = html + '</div>';
}

function ustawPodgladZdjeciaNotatki() {
    const podglad = document.getElementById('notatka-zdjecie-podglad');
    const obraz = document.getElementById('notatka-zdjecie-obraz');
    if (!podglad || !obraz) return;
    const bezpieczny = bezpieczneZdjecieNotatki(notatkaZdjecieRobocze);
    if (bezpieczny) {
        obraz.src = bezpieczny;
        podglad.classList.remove('hidden');
    } else {
        obraz.removeAttribute('src');
        podglad.classList.add('hidden');
    }
}

function ustawDostepnoscPrzypomnienNotatki() {
    const termin = document.getElementById('notatka-termin');
    const maTermin = !!(termin && termin.value);
    NOTATKI_PRZYPOMNIENIA_WZGLEDNE.forEach(opcja => {
        const pole = document.getElementById(opcja.pole);
        if (!pole) return;
        pole.disabled = !maTermin;
        if (!maTermin) pole.checked = false;
        const etykieta = pole.closest('label');
        if (etykieta) {
            etykieta.classList.toggle('notatka-pole-wylaczone', !maTermin);
            etykieta.title = maTermin ? '' : 'Najpierw wybierz termin wykonania.';
        }
    });
    const wlasnaChk = document.getElementById('notatka-przyp-wlasna');
    const wlasnaData = document.getElementById('notatka-przyp-wlasna-data');
    const wlasnaCzas = document.getElementById('notatka-przyp-wlasna-czas');
    const wlasnaWlaczona = !!(wlasnaChk && wlasnaChk.checked);
    if (wlasnaData) wlasnaData.disabled = !wlasnaWlaczona;
    if (wlasnaCzas) wlasnaCzas.disabled = !wlasnaWlaczona;
    const hint = document.getElementById('notatka-przypomnienia-hint');
    if (hint) {
        hint.innerText = maTermin
            ? 'Przypomnienia względne uruchamiają się o 09:00. Możesz wybrać kilka opcji.'
            : 'Bez terminu dostępna jest tylko własna data i godzina.';
    }
}

window.aktualizujPolaPrzypomnienNotatki = function () {
    ustawDostepnoscPrzypomnienNotatki();
};

window.otworzModalNotatki = function (id = '') {
    if (!czyAdminNotatek() || notatkaZapisywanie) return;
    const notatka = id ? znajdzNotatke(id) : null;
    document.getElementById('notatka-id').value = notatka ? notatka.id : '';
    document.getElementById('notatka-modal-tytul').innerText = notatka ? 'Edytuj notatkę' : 'Nowa notatka';
    document.getElementById('notatka-tytul').value = notatka ? notatka.tytul : '';
    document.getElementById('notatka-termin').value = notatka ? notatka.termin : '';
    document.getElementById('notatka-status').checked = !!(notatka && notatka.status === NOTATKI_STATUS_ZREALIZOWANA);

    const p = notatka ? notatka.przypomnienia : {};
    const wlasna = String((p && p.wlasna) || '');
    const [wlasnaData, wlasnaCzas] = wlasna.split('T');
    document.getElementById('notatka-przyp-wlasna').checked = !!wlasna;
    document.getElementById('notatka-przyp-wlasna-data').value = wlasnaData || '';
    document.getElementById('notatka-przyp-wlasna-czas').value = wlasnaCzas || '';
    NOTATKI_PRZYPOMNIENIA_WZGLEDNE.forEach(opcja => {
        const pole = document.getElementById(opcja.pole);
        if (pole) pole.checked = !!(p && p[opcja.klucz]);
    });
    notatkaZdjecieRobocze = notatka ? notatka.zdjecie : '';
    notatkaZdjecieSciezkaRobocza = notatka ? notatka.zdjecieSciezka : '';
    const poleZdjecia = document.getElementById('notatka-zdjecie');
    if (poleZdjecia) poleZdjecia.value = '';
    const info = document.getElementById('notatka-zdjecie-info');
    if (info) info.innerText = '';
    ustawPodgladZdjeciaNotatki();
    ustawDostepnoscPrzypomnienNotatki();
    document.getElementById('notatka-usun-btn').classList.toggle('hidden', !notatka);
    document.getElementById('modal-notatki').classList.remove('hidden');
};

window.zamknijModalNotatki = function () {
    if (notatkaZapisywanie) return;
    document.getElementById('modal-notatki').classList.add('hidden');
    notatkaZdjecieRobocze = '';
    notatkaZdjecieSciezkaRobocza = '';
    const poleZdjecia = document.getElementById('notatka-zdjecie');
    if (poleZdjecia) poleZdjecia.value = '';
};

function przetworzZdjecieNotatki(plik) {
    if (!plik || !czyAdminNotatek() || notatkaZapisywanie) return;
    if (!/^image\//i.test(plik.type || '')) {
        alert('Wybierz plik ze zdjęciem.');
        return;
    }
    const info = document.getElementById('notatka-zdjecie-info');
    if (info) info.innerText = 'Przetwarzam zdjęcie...';
    if (typeof kompresujObraz !== 'function') {
        alert('Nie można przetworzyć zdjęcia na tym urządzeniu.');
        return;
    }
    kompresujObraz(plik, dataUrl => {
        if (!dataUrl) {
            if (info) info.innerText = 'Nie udało się przetworzyć zdjęcia.';
            return;
        }
        notatkaZdjecieRobocze = dataUrl;
        notatkaZdjecieSciezkaRobocza = '';
        ustawPodgladZdjeciaNotatki();
        if (info) info.innerText = 'Zdjęcie zostało zmniejszone i gotowe do zapisu.';
    }, NOTATKI_MAX_KB_ZDJECIA);
}

window.obsluzZdjecieNotatki = function (event) {
    const plik = event && event.target && event.target.files ? event.target.files[0] : null;
    przetworzZdjecieNotatki(plik);
};

window.otworzAparatDlaNotatki = function () {
    if (!czyAdminNotatek() || notatkaZapisywanie) return;
    if (typeof window.otworzAparat !== 'function') {
        alert('Aparat nie jest dostępny. Wybierz zdjęcie z pliku.');
        return;
    }
    window.otworzAparat(przetworzZdjecieNotatki);
};

window.usunZdjecieNotatki = function () {
    if (notatkaZapisywanie) return;
    notatkaZdjecieRobocze = '';
    notatkaZdjecieSciezkaRobocza = '';
    const pole = document.getElementById('notatka-zdjecie');
    if (pole) pole.value = '';
    const info = document.getElementById('notatka-zdjecie-info');
    if (info) info.innerText = '';
    ustawPodgladZdjeciaNotatki();
};

function pobierzDaneFormularzaNotatki() {
    const przypomnienia = {
        wlasna: '',
        przed7: false,
        przed2: false,
        przed1: false,
        wDniu: false
    };
    const wlasnaChk = document.getElementById('notatka-przyp-wlasna');
    const wlasnaData = document.getElementById('notatka-przyp-wlasna-data');
    const wlasnaCzas = document.getElementById('notatka-przyp-wlasna-czas');
    const wlasnaZaznaczona = !!(wlasnaChk && wlasnaChk.checked);
    const data = wlasnaData ? wlasnaData.value : '';
    const czas = wlasnaCzas ? wlasnaCzas.value : '';
    if (wlasnaZaznaczona && data && czas) przypomnienia.wlasna = `${data}T${czas}`;
    NOTATKI_PRZYPOMNIENIA_WZGLEDNE.forEach(opcja => {
        const pole = document.getElementById(opcja.pole);
        przypomnienia[opcja.klucz] = !!(pole && pole.checked && !pole.disabled);
    });
    return {
        tytul: document.getElementById('notatka-tytul').value.trim(),
        termin: document.getElementById('notatka-termin').value,
        status: document.getElementById('notatka-status').checked
            ? NOTATKI_STATUS_ZREALIZOWANA
            : NOTATKI_STATUS_NIEZREALIZOWANA,
        przypomnienia,
        wlasnaZaznaczona
    };
}

function walidujPrzypomnieniaNotatki(nowe, poprzednia) {
    if (nowe.wlasnaZaznaczona && !nowe.przypomnienia.wlasna) {
        return 'Podaj własną datę i godzinę przypomnienia.';
    }
    if (nowe.przypomnienia.wlasna) {
        const dataWlasna = pobierzDateDoObiektu(nowe.przypomnienia.wlasna);
        if (!dataWlasna) return 'Podaj poprawną własną datę i godzinę przypomnienia.';
        const bezZmiany = poprzednia
            && String(poprzednia.przypomnienia.wlasna || '') === String(nowe.przypomnienia.wlasna);
        if (dataWlasna.getTime() <= Date.now() && !bezZmiany) {
            return 'Własna data przypomnienia musi być w przyszłości.';
        }
    }
    if (!nowe.termin) return '';

    const testowa = normalizujNotatke('', { ...nowe, dataUtworzenia: new Date().toISOString() });
    const stare = poprzednia || { przypomnienia: {}, termin: '' };
    const dzisiaj = pobierzDzisiejszaDateStr();
    for (const opcja of NOTATKI_PRZYPOMNIENIA_WZGLEDNE) {
        if (!nowe.przypomnienia[opcja.klucz]) continue;
        const data = pobierzDatePrzypomnieniaWzglednego(testowa, opcja.klucz);
        if (!data || data.getTime() > Date.now()) continue;
        const bezZmiany = czyPrzypomnienieWybrane(stare, opcja.klucz)
            && String(stare.termin || '') === String(nowe.termin || '');
        if (!bezZmiany && formatujDateLokalna(data) !== dzisiaj) {
            return `Przypomnienie „${opcja.etykieta}” wypada już w przeszłości. Odznacz je lub zmień termin.`;
        }
    }
    return '';
}

function czyTeSamePrzypomnienia(a, b) {
    const pa = a.przypomnienia || {};
    const pb = b.przypomnienia || {};
    return String(a.termin || '') === String(b.termin || '')
        && String(pa.wlasna || '') === String(pb.wlasna || '')
        && NOTATKI_PRZYPOMNIENIA_WZGLEDNE.every(opcja => !!pa[opcja.klucz] === !!pb[opcja.klucz]);
}

window.zapiszNotatke = async function () {
    if (!czyAdminNotatek() || notatkaZapisywanie) return;
    const id = document.getElementById('notatka-id').value;
    const nowe = pobierzDaneFormularzaNotatki();
    if (!nowe.tytul) {
        alert('Wpisz treść notatki.');
        return;
    }
    const poprzednia = id ? znajdzNotatke(id) : null;
    const blad = walidujPrzypomnieniaNotatki(nowe, poprzednia);
    if (blad) {
        alert(blad);
        return;
    }

    const teraz = new Date().toISOString();
    const zachowajWyslane = poprzednia && czyTeSamePrzypomnienia(nowe, poprzednia)
        ? poprzednia.przypomnieniaWyslane
        : [];
    const docRef = id ? doc(db, NOTATKI_KOLEKCJA, id) : doc(collection(db, NOTATKI_KOLEKCJA));
    const przycisk = document.getElementById('notatka-zapisz-btn');
    let wgraneZdjecie = null;
    let zapisanaNotatka = null;
    notatkaZapisywanie = true;
    if (przycisk) przycisk.disabled = true;

    try {
        let zdjecie = bezpieczneZdjecieNotatki(notatkaZdjecieRobocze);
        let zdjecieSciezka = notatkaZdjecieSciezkaRobocza || '';
        const dataUrl = bezpiecznyObrazSrc(notatkaZdjecieRobocze);
        if (dataUrl) {
            wgraneZdjecie = await wgrajZdjecieNotatki(docRef.id, dataUrl);
            zdjecie = wgraneZdjecie.url;
            zdjecieSciezka = wgraneZdjecie.sciezka;
        }
        const dane = {
            tytul: nowe.tytul,
            opis: poprzednia ? poprzednia.opis : '',
            termin: nowe.termin,
            status: nowe.status,
            zdjecie,
            zdjecieSciezka,
            przypomnienia: nowe.przypomnienia,
            przypomnieniaWyslane: zachowajWyslane,
            dataUtworzenia: poprzednia ? poprzednia.dataUtworzenia : teraz,
            dataAktualizacji: teraz,
            autor: (currentUserData && currentUserData.imie) || '',
            autorId: currentUserData ? pobierzIdPracownika(currentUserData) : ''
        };
        await setDoc(docRef, dane, { merge: true });
        zapisanaNotatka = normalizujNotatke(docRef.id, dane);
        wgraneZdjecie = null;
        if (poprzednia && poprzednia.zdjecieSciezka && poprzednia.zdjecieSciezka !== zdjecieSciezka) {
            await usunPlikZdjeciaNotatki(docRef.id, poprzednia.zdjecieSciezka);
        }
    } catch (e) {
        if (wgraneZdjecie) await usunPlikZdjeciaNotatki(docRef.id, wgraneZdjecie.sciezka);
        alert(typeof window.opiszBlad === 'function' ? window.opiszBlad(e, 'Nie udało się zapisać notatki.') : 'Nie udało się zapisać notatki.');
    } finally {
        notatkaZapisywanie = false;
        if (przycisk) przycisk.disabled = false;
    }
    if (!zapisanaNotatka) return;

    const indeks = notatkiCache.findIndex(n => n.id === docRef.id);
    if (indeks >= 0) notatkiCache[indeks] = zapisanaNotatka;
    else notatkiCache.push(zapisanaNotatka);
    window.zamknijModalNotatki();
    if (typeof window.powiadomienie === 'function') window.powiadomienie('Notatka została zapisana.', 'success');
    renderujListeNotatek();
    aktualizujBadgeNotatek();
    sprawdzPrzypomnieniaNotatek();
    zaplanujTimerPrzypomnienNotatek();
};

window.przelaczStatusNotatki = async function (id) {
    if (!czyAdminNotatek()) return;
    const notatka = znajdzNotatke(id);
    if (!notatka) return;
    const status = notatka.status === NOTATKI_STATUS_ZREALIZOWANA
        ? NOTATKI_STATUS_NIEZREALIZOWANA
        : NOTATKI_STATUS_ZREALIZOWANA;
    try {
        const dataAktualizacji = new Date().toISOString();
        await setDoc(doc(db, NOTATKI_KOLEKCJA, id), { status, dataAktualizacji }, { merge: true });
        notatka.status = status;
        notatka.dataAktualizacji = dataAktualizacji;
        renderujListeNotatek();
        aktualizujBadgeNotatek();
        if (status === NOTATKI_STATUS_NIEZREALIZOWANA) {
            sprawdzPrzypomnieniaNotatek();
            zaplanujTimerPrzypomnienNotatek();
        }
    } catch (e) {
        alert(typeof window.opiszBlad === 'function' ? window.opiszBlad(e, 'Nie udało się zmienić statusu notatki.') : 'Nie udało się zmienić statusu notatki.');
    }
};

window.usunNotatke = async function (id) {
    if (!czyAdminNotatek() || notatkaZapisywanie) return;
    const notatka = znajdzNotatke(id);
    if (!notatka) return;
    if (!confirm(`Usunąć notatkę „${notatka.tytul}”?`)) return;
    try {
        await deleteDoc(doc(db, NOTATKI_KOLEKCJA, id));
        await usunPlikZdjeciaNotatki(id, notatka.zdjecieSciezka);
        notatkiCache = notatkiCache.filter(n => n.id !== String(id));
        const modal = document.getElementById('modal-notatki');
        if (modal && !modal.classList.contains('hidden')) window.zamknijModalNotatki();
        renderujListeNotatek();
        aktualizujBadgeNotatek();
        zaplanujTimerPrzypomnienNotatek();
        if (typeof window.powiadomienie === 'function') window.powiadomienie('Notatka została usunięta.', 'success');
    } catch (e) {
        alert(typeof window.opiszBlad === 'function' ? window.opiszBlad(e, 'Nie udało się usunąć notatki.') : 'Nie udało się usunąć notatki.');
    }
};

window.zaladujNotatki = function () {
    if (!czyAdminNotatek()) {
        window.location.hash = '#menu';
        return;
    }
    if (!notatkiOdsubskrybuj) window.uruchomPrzypomnieniaNotatek();
    renderujListeNotatek();
};

window.uruchomPrzypomnieniaNotatek = function () {
    if (!czyAdminNotatek()) {
        window.zatrzymajPrzypomnieniaNotatek();
        return;
    }
    const uid = currentUserData ? String(currentUserData.uid || currentUserData.id || '') : '';
    if (notatkiOdsubskrybuj && notatkiUidNasluchu === uid) {
        sprawdzPrzypomnieniaNotatek();
        zaplanujTimerPrzypomnienNotatek();
        return;
    }
    window.zatrzymajPrzypomnieniaNotatek();
    notatkiUidNasluchu = uid;

    if (typeof onSnapshot !== 'function') {
        notatkiBladOdczytu = true;
        notatkiCacheGotowy = true;
        renderujListeNotatek();
        return;
    }
    notatkiOdsubskrybuj = onSnapshot(collection(db, NOTATKI_KOLEKCJA), snap => {
        notatkiCache = snap.docs.map(d => normalizujNotatke(d.id, d.data()))
            .sort((a, b) => String(a.dataUtworzenia).localeCompare(String(b.dataUtworzenia)));
        notatkiCacheGotowy = true;
        notatkiBladOdczytu = false;
        renderujListeNotatek();
        aktualizujBadgeNotatek();
        sprawdzPrzypomnieniaNotatek();
        zaplanujTimerPrzypomnienNotatek();
    }, e => {
        notatkiBladOdczytu = true;
        notatkiCacheGotowy = true;
        console.warn('Nie udało się pobrać notatek:', e);
        renderujListeNotatek();
        aktualizujBadgeNotatek();
    });
};

window.zatrzymajPrzypomnieniaNotatek = function () {
    if (typeof notatkiOdsubskrybuj === 'function') {
        try { notatkiOdsubskrybuj(); } catch (e) { /* ignore */ }
    }
    notatkiOdsubskrybuj = null;
    notatkiUidNasluchu = '';
    notatkiCache = [];
    notatkiCacheGotowy = false;
    notatkiBladOdczytu = false;
    if (notatkiTimerPrzypomnien) {
        clearTimeout(notatkiTimerPrzypomnien);
        notatkiTimerPrzypomnien = null;
    }
    aktualizujBadgeNotatek();
};

document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && czyAdminNotatek()) {
        sprawdzPrzypomnieniaNotatek();
        zaplanujTimerPrzypomnienNotatek();
    }
});
