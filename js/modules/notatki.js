'use strict';
// Moduł Notatki (tylko administrator): CRUD, zdjęcie w Firebase Storage
// i przypomnienia lokalne o stałych godzinach (9:00 i 13:00 Europe/Warsaw)
// w dniach wynikających z wybranych opcji (dni przed terminem) dla
// niezrealizowanych notatek. Te same przypomnienia wysyła Cloud Function
// (FCM), gdy aplikacja jest zamknięta.

const NOTATKI_KOLEKCJA = 'notatki';
const NOTATKI_STATUS_NIEZREALIZOWANA = 'niezrealizowana';
const NOTATKI_STATUS_ZREALIZOWANA = 'zrealizowana';
const NOTATKI_MAX_KB_ZDJECIA = 450;
const NOTATKI_STREFA = 'Europe/Warsaw';
const NOTATKI_GODZINY_PRZYPOMNIEN = Object.freeze(['9:00', '13:00']);
// Przypomnienia są związane z terminem: liczba dni przed terminem (0 = dzień
// terminu). Godziny wysyłki są stałe i nie są wybierane.
const NOTATKI_OPCJE_DNI = Object.freeze([5, 3, 2, 1, 0]);
const NOTATKI_ETYKIETY_OPCJI = Object.freeze({
    5: '5 dni przed',
    3: '3 dni przed',
    2: '2 dni przed',
    1: '1 dzień przed',
    0: 'w dniu terminu'
});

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
    // Nowy model: przypomnienia to lista liczb dni przed terminem [5,3,2,1,0]
    // (0 = dzień terminu). Starsze formaty (obiekt względny, tablica godzin
    // ["9:00","13:00"]) są ignorowane bez migracji — nie wyzwolą wysyłki.
    const przypomnienia = Array.isArray(d.przypomnienia)
        ? [...new Set(d.przypomnienia.map(Number).filter(n => NOTATKI_OPCJE_DNI.includes(n)))]
        : [];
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
        przypomnienia: NOTATKI_OPCJE_DNI.filter(o => przypomnienia.includes(o)),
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

// Czas w Europe/Warsaw — przypomnienia są tam rozliczane także po stronie
// Cloud Function, więc aplikacja i FCM używają tych samych znaczników wysyłki.
function czesciCzasuWarszawa(terazMs) {
    const czesci = {};
    new Intl.DateTimeFormat('en-CA', {
        timeZone: NOTATKI_STREFA,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date(terazMs)).forEach(p => {
        if (p.type !== 'literal') czesci[p.type] = Number(p.value);
    });
    return czesci;
}

function offsetWarszawyMs(czasMs) {
    const c = czesciCzasuWarszawa(czasMs);
    const jakUtc = Date.UTC(c.year, c.month - 1, c.day, c.hour, c.minute, c.second);
    return jakUtc - Math.floor(czasMs / 1000) * 1000;
}

// Zamiana lokalnej godziny w Europe/Warsaw na ms UTC (z obsługą zmiany czasu).
function czasWarszawaNaMs(czesci) {
    const jakUtc = Date.UTC(
        czesci.rok, czesci.miesiac - 1, czesci.dzien,
        czesci.godzina || 0, czesci.minuta || 0, 0
    );
    const pierwszyOffset = offsetWarszawyMs(jakUtc);
    let wynik = jakUtc - pierwszyOffset;
    const drugiOffset = offsetWarszawyMs(wynik);
    if (drugiOffset !== pierwszyOffset) wynik = jakUtc - drugiOffset;
    return wynik;
}

function parsujGodzinePrzypomnienia(wartosc) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(wartosc || ''));
    if (!m) return null;
    const godzina = Number(m[1]);
    const minuta = Number(m[2]);
    return godzina > 23 || minuta > 59 ? null : { godzina, minuta };
}

// Różnica w dniach między terminem notatki a wskazaną datą (obie daty ISO).
function roznicaDni(termin, dataDzis) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(termin || ''))) return null;
    const t = termin.split('-').map(Number);
    const d = dataDzis.split('-').map(Number);
    return Math.round(
        (Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(d[0], d[1] - 1, d[2])) / 86400000
    );
}

// Dzisiejsze wystąpienia przypomnień: dla niezrealizowanej notatki z terminem
// opcja pasuje, gdy różnica dni (termin - dzisiaj) jest wśród wybranych opcji.
// Stałe godziny 9:00 i 13:00 Europe/Warsaw w dniu pasującej opcji.
function pobierzWybranePrzypomnienia(notatka, terazMs = Date.now()) {
    const wynik = [];
    if (!notatka || notatka.status === NOTATKI_STATUS_ZREALIZOWANA) return wynik;
    if (!notatka.termin) return wynik;
    const wybrane = Array.isArray(notatka.przypomnienia) ? notatka.przypomnienia : [];
    if (!wybrane.length) return wynik;

    const dzis = czesciCzasuWarszawa(terazMs);
    const dataDzis = `${String(dzis.year).padStart(4, '0')}-${String(dzis.month).padStart(2, '0')}-${String(dzis.day).padStart(2, '0')}`;
    const roznica = roznicaDni(notatka.termin, dataDzis);
    if (roznica === null || !wybrane.includes(roznica)) return wynik;

    const etykieta = NOTATKI_ETYKIETY_OPCJI[roznica] || `${roznica} dni przed`;
    NOTATKI_GODZINY_PRZYPOMNIEN.forEach(godzina => {
        const czesci = parsujGodzinePrzypomnienia(godzina);
        if (!czesci) return;
        const czasMs = czasWarszawaNaMs({
            rok: dzis.year, miesiac: dzis.month, dzien: dzis.day,
            godzina: czesci.godzina, minuta: czesci.minuta
        });
        wynik.push({
            klucz: godzina,
            etykieta,
            data: new Date(czasMs),
            kluczWyslany: `${dataDzis}|${godzina}|opcja${roznica}`
        });
    });
    return wynik;
}

function opisPrzypomnienNotatki(notatka) {
    if (!notatka || !Array.isArray(notatka.przypomnienia)) return [];
    return NOTATKI_OPCJE_DNI
        .filter(o => notatka.przypomnienia.includes(o))
        .map(o => NOTATKI_ETYKIETY_OPCJI[o]);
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
            badge: 'notification-icon-192.png',
            data: { target: '#notatki/n/' + notatka.id }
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
    if (!notatkiCache.some(n => n.status !== NOTATKI_STATUS_ZREALIZOWANA
        && n.termin && Array.isArray(n.przypomnienia) && n.przypomnienia.length)) return;

    // Timer sprawdza w stałych godzinach przypomnień (9:00 i 13:00 Warsaw),
    // jako uzupełnienie FCM z Cloud Function.
    const teraz = Date.now();
    const dzis = czesciCzasuWarszawa(teraz);
    const dniDoSprawdzenia = [
        { rok: dzis.year, miesiac: dzis.month, dzien: dzis.day },
        { rok: dzis.year, miesiac: dzis.month, dzien: dzis.day + 1 }
    ];
    let najblizszy = Infinity;
    dniDoSprawdzenia.forEach(dzien => {
        NOTATKI_GODZINY_PRZYPOMNIEN.forEach(godzina => {
            const czesci = parsujGodzinePrzypomnienia(godzina);
            if (!czesci) return;
            const czasMs = czasWarszawaNaMs({
                rok: dzien.rok, miesiac: dzien.miesiac, dzien: dzien.dzien,
                godzina: czesci.godzina, minuta: czesci.minuta
            });
            if (czasMs > teraz && czasMs < najblizszy) najblizszy = czasMs;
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
        lista.innerHTML = typeof pustyStan === 'function'
            ? pustyStan('i-doc', 'Brak notatek', 'Tutaj pojawią się notatki administratora.')
            : '<div class="empty-state"><h5>Brak notatek</h5><p>Tutaj pojawią się notatki administratora.</p></div>';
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

function pobierzWybraneOpcjeFormularza() {
    return NOTATKI_OPCJE_DNI.filter(o => {
        const pole = document.getElementById('notatka-przyp-d' + o);
        return !!(pole && pole.checked);
    });
}

function aktualizujPodsumowaniePrzypomnienNotatki() {
    const podsumowanie = document.getElementById('notatka-przyp-podsumowanie');
    if (!podsumowanie) return;
    const maTermin = !!document.getElementById('notatka-termin').value;
    // Bez terminu przypomnienia nie działają: opcje wyłączone z podpowiedzią.
    NOTATKI_OPCJE_DNI.forEach(o => {
        const pole = document.getElementById('notatka-przyp-d' + o);
        if (pole) pole.disabled = !maTermin;
    });
    const wybrane = maTermin ? pobierzWybraneOpcjeFormularza() : [];
    podsumowanie.innerText = !maTermin
        ? '— wymagany termin'
        : (wybrane.length
            ? '— ' + wybrane.map(o => NOTATKI_ETYKIETY_OPCJI[o]).join(', ')
            : '— brak');
}

window.aktualizujPodsumowaniePrzypomnienNotatki = aktualizujPodsumowaniePrzypomnienNotatki;

window.otworzModalNotatki = async function (id = '') {
    if (!czyAdminNotatek() || notatkaZapisywanie) return;
    // Czekaj na gotowość cache notatek (zapobiega wyścigowi z powiadomieniami).
    if (!notatkiCacheGotowy) {
        await new Promise(resolve => {
            const check = setInterval(() => {
                if (notatkiCacheGotowy) {
                    clearInterval(check);
                    resolve();
                }
            }, 50);
            // Zabezpieczenie: max 3 sekundy.
            setTimeout(() => { clearInterval(check); resolve(); }, 3000);
        });
    }
    const notatka = id ? znajdzNotatke(id) : null;
    document.getElementById('notatka-id').value = notatka ? notatka.id : '';
    document.getElementById('notatka-modal-tytul').innerText = notatka ? 'Edytuj notatkę' : 'Nowa notatka';
    document.getElementById('notatka-tytul').value = notatka ? notatka.tytul : '';
    document.getElementById('notatka-termin').value = notatka ? notatka.termin : '';
    document.getElementById('notatka-status').checked = !!(notatka && notatka.status === NOTATKI_STATUS_ZREALIZOWANA);

    const p = notatka && Array.isArray(notatka.przypomnienia) ? notatka.przypomnienia : [];
    NOTATKI_OPCJE_DNI.forEach(o => {
        const pole = document.getElementById('notatka-przyp-d' + o);
        if (pole) pole.checked = p.includes(o);
    });
    aktualizujPodsumowaniePrzypomnienNotatki();
    notatkaZdjecieRobocze = notatka ? notatka.zdjecie : '';
    notatkaZdjecieSciezkaRobocza = notatka ? notatka.zdjecieSciezka : '';
    const poleZdjecia = document.getElementById('notatka-zdjecie');
    if (poleZdjecia) poleZdjecia.value = '';
    const info = document.getElementById('notatka-zdjecie-info');
    if (info) info.innerText = '';
    ustawPodgladZdjeciaNotatki();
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
    const termin = document.getElementById('notatka-termin').value;
    return {
        tytul: document.getElementById('notatka-tytul').value.trim(),
        termin,
        status: document.getElementById('notatka-status').checked
            ? NOTATKI_STATUS_ZREALIZOWANA
            : NOTATKI_STATUS_NIEZREALIZOWANA,
        przypomnienia: termin ? pobierzWybraneOpcjeFormularza() : []
    };
}

function czyTeSamePrzypomnienia(a, b) {
    const klucz = n => (Array.isArray(n.przypomnienia) ? [...n.przypomnienia] : [])
        .sort((x, y) => x - y).join(',');
    // Zmiana terminu unieważnia znaczniki wysyłki (są związane z opcją-dni).
    return a.termin === b.termin && klucz(a) === klucz(b);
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
