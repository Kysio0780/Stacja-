'use strict';
// Moduł Wiadomości (odebrane/wysłane, podgląd, odpowiedź, usuwanie).

// `wiadomosci` (opcjonalnie) to już pobrana lista dokumentów — wtedy nie robimy
// drugiego pełnego odczytu kolekcji. Bez argumentu działa jak dotąd (globalnie).
async function sprawdzPowiadomieniaWiadomosci(pracownikId, mojeImie = "", wiadomosci = null) {
    try {
        const daneWiadomosci = Array.isArray(wiadomosci)
            ? wiadomosci
            : (await getDocs(collection(db, "wiadomosci"))).docs.map(d => d.data());
        let nieprzeczytaneCnt = 0;
        daneWiadomosci.forEach(dane => {
            const st = dane.odbiorcyStatus?.[pracownikId] || (mojeImie ? dane.odbiorcyStatus?.[mojeImie] : null);
            if (st && st.przeczytane === false) nieprzeczytaneCnt++;
        });
        const badge = document.getElementById('wiadomosci-badge');
        if (nieprzeczytaneCnt > 0) {
            badge.innerText = nieprzeczytaneCnt;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    } catch (e) { console.error(e); }
}

// --- Lokalne powiadomienia w otwartej karcie (Etap 1; bez FCM i bez serwera) ---
const CZAS_GRUPOWANIA_POWIADOMIEN = 1200;
const COLEKCJA_OBECNOSCI = 'pushObecnosc';
const COLEKCJA_WYSYLEK = 'pushWysylki';
let timerObecnosci = null;
let nasluchPowiadomienOff = null;
let nasluchPowiadomienOffImie = null;
let nasluchPowiadomienUid = null;
let ostatniUidPowiadomien = '';
let pierwszySnapshotPowiadomien = true;
let pokazaneIdPowiadomien = new Set();
let buforPowiadomien = new Map();
let timerPowiadomien = null;

function idUzytkownikaPowiadomien() {
    return currentUserData ? String(currentUserData.uid || currentUserData.id || '') : '';
}

function ustawBadgeWiadomosci(liczba) {
    const badge = document.getElementById('wiadomosci-badge');
    if (!badge) return;
    badge.innerText = String(liczba);
    badge.classList.toggle('hidden', !(liczba > 0));
}

// Backend sprawdza tę flagę i nie wysyła FCM, gdy lokalny nasłuch jest aktywny.
async function ustawObecnosc(aktywny) {
    const uid = idUzytkownikaPowiadomien();
    if (!uid || typeof setDoc !== 'function') return;
    try {
        await setDoc(doc(db, COLEKCJA_OBECNOSCI, uid), {
            userId: uid,
            aktywny: !!aktywny,
            updatedAt: Date.now()
        }, { merge: true });
    } catch (e) {
        // Brak uprawnień albo offline — backend wyśle FCM zamiast lokalnego.
    }
}

// Jeśli powiadomienie pokazał onSnapshot, FCM nie może pokazać go ponownie
// po powrocie aplikacji w tło — zapisujemy więc ten sam znacznik co backend.
async function zapiszLokalnaWysylke(ids, uid) {
    if (!uid || typeof setDoc !== 'function') return;
    try {
        await Promise.all(ids.map(id => setDoc(doc(db, COLEKCJA_WYSYLEK, `${id}_${uid}`), {
            messageId: String(id),
            userId: uid,
            token: '',
            data: new Date().toISOString()
        }, { merge: true })));
    } catch (e) { /* znacznik zapisze backend albo kolejna próba */ }
}

async function pokazLokalnePowiadomienie(tytul, tresc, tag, target) {
    if (document.visibilityState !== 'visible') return false;
    if (typeof Notification === 'undefined') return false;
    try {
        if (Notification.permission === 'default') await Notification.requestPermission();
        if (Notification.permission !== 'granted') return false;
        const opcje = {
            body: String(tresc || '').slice(0, 140),
            tag: tag || 'wiadomosci',
            icon: 'icon-192.png',
            badge: 'notification-icon-192.png'
        };
        if (target) opcje.data = { target: target };
        const reg = navigator.serviceWorker ? await navigator.serviceWorker.ready : null;
        if (reg && typeof reg.showNotification === 'function') {
            await reg.showNotification(tytul, opcje);
        } else {
            const pow = new Notification(tytul, opcje);
            if (typeof pow.close === 'function') setTimeout(() => pow.close(), 8000);
        }
        return true;
    } catch (e) {
        // WebView bez API powiadomień — etap 1 działa tylko lokalnie.
        return false;
    }
}

function dodajDoBuforaPowiadomien(w, uid, mojeImie) {
    const czat = document.getElementById('modal-czat');
    if (czat && !czat.classList.contains('hidden') && aktualnyCzatPartner && idWatku(w) === aktualnyCzatPartner.klucz) return;
    const klucz = idWatku(w) || 'wiadomosci';
    const wpis = buforPowiadomien.get(klucz) || {
        tytul: tytulRozmowy(w, uid, mojeImie) || w.nadawca || 'Nowa wiadomość',
        liczba: 0,
        ids: new Set(),
        ostatnia: w
    };
    wpis.liczba++;
    wpis.ids.add(w.id);
    wpis.ostatnia = w;
    buforPowiadomien.set(klucz, wpis);
    if (timerPowiadomien) clearTimeout(timerPowiadomien);
    timerPowiadomien = setTimeout(() => {
        timerPowiadomien = null;
        const wpisy = Array.from(buforPowiadomien.values());
        buforPowiadomien.clear();
        wpisy.forEach(async (p) => {
            const ids = Array.from(p.ids);
            const podglad = String(p.ostatnia?.tresc || '').slice(0, 90);
            const tresc = p.liczba > 1 ? `${p.liczba} nowe wiadomości — ${podglad}` : podglad;
            const kluczWatku = idWatku(p.ostatnia);
            const target = (kluczWatku && kluczWatku !== 'wiadomosci')
                ? '#wiadomosci/w/' + encodeURIComponent(kluczWatku)
                : null;
            const pokazane = await pokazLokalnePowiadomienie(p.tytul, tresc, ids.join(','), target);
            if (pokazane) await zapiszLokalnaWysylke(ids, idUzytkownikaPowiadomien());
        });
    }, CZAS_GRUPOWANIA_POWIADOMIEN);
}

window.uruchomNasluchPowiadomienWiadomosci = function () {
    const uid = idUzytkownikaPowiadomien();
    if (!uid || typeof onSnapshot !== 'function') return;
    if (nasluchPowiadomienUid === uid && nasluchPowiadomienOff) return;
    window.zatrzymajNasluchPowiadomienWiadomosci();
    if (ostatniUidPowiadomien !== uid) {
        pokazaneIdPowiadomien.clear();
        ostatniUidPowiadomien = uid;
    }
    nasluchPowiadomienUid = uid;
    ustawObecnosc(document.visibilityState === 'visible');
    if (timerObecnosci) clearInterval(timerObecnosci);
    timerObecnosci = setInterval(() => {
        if (document.visibilityState === 'visible') ustawObecnosc(true);
    }, 60000);

    const mojeImie = currentUserData ? (currentUserData.imie || '') : '';
    const poId = new Map();
    const poImieniu = new Map();
    let odebranePierwsze = 0;
    const liczbaZapyta = mojeImie ? 2 : 1;

    const obsluz = (magazyn) => (snap) => {
        magazyn.clear();
        snap.forEach(d => magazyn.set(d.id, { id: d.id, ...d.data() }));
        odebranePierwsze++;

        const nieprzeczytane = new Map();
        new Map([...poId, ...poImieniu]).forEach((w, id) => {
            const st = pobierzStatusWiadomosci(w, uid, mojeImie);
            if (st && st.przeczytane === false) nieprzeczytane.set(id, w);
        });
        ustawBadgeWiadomosci(nieprzeczytane.size);

        if (odebranePierwsze < liczbaZapyta) return;
        if (pierwszySnapshotPowiadomien) {
            pierwszySnapshotPowiadomien = false;
            nieprzeczytane.forEach((w, id) => pokazaneIdPowiadomien.add(id));
            return;
        }
        nieprzeczytane.forEach((w, id) => {
            if (pokazaneIdPowiadomien.has(id)) return;
            pokazaneIdPowiadomien.add(id);
            if (czyWiadomoscOdeMnie(w, uid, mojeImie)) return;
            dodajDoBuforaPowiadomien(w, uid, mojeImie);
        });
    };

    const qId = query(collection(db, 'wiadomosci'), where('odbiorcyIds', 'array-contains', uid));
    nasluchPowiadomienOff = onSnapshot(qId, obsluz(poId), (e) => {
        console.warn('Nasłuch wiadomości po ID nie powiódł się:', e);
        window.zatrzymajNasluchPowiadomienWiadomosci();
    });
    if (mojeImie) {
        const qImie = query(collection(db, 'wiadomosci'), where('odbiorcy', 'array-contains', mojeImie));
        nasluchPowiadomienOffImie = onSnapshot(qImie, obsluz(poImieniu), (e) => console.warn('Nasłuch wiadomości po imieniu nie powiódł się:', e));
    }
};

window.zatrzymajNasluchPowiadomienWiadomosci = function () {
    [nasluchPowiadomienOff, nasluchPowiadomienOffImie].forEach(off => {
        if (typeof off === 'function') { try { off(); } catch (e) { /* ignore */ } }
    });
    nasluchPowiadomienOff = null;
    nasluchPowiadomienOffImie = null;
    nasluchPowiadomienUid = null;
    pierwszySnapshotPowiadomien = true;
    if (timerObecnosci) { clearInterval(timerObecnosci); timerObecnosci = null; }
    ustawObecnosc(false);
    if (timerPowiadomien) { clearTimeout(timerPowiadomien); timerPowiadomien = null; }
    buforPowiadomien.clear();
};

document.addEventListener('visibilitychange', () => {
    if (nasluchPowiadomienOff) ustawObecnosc(document.visibilityState === 'visible');
});

window.przelaczTabWiadomosci = function(tab) {
    aktualnyTabWiadomosci = tab;
    ['odebrane', 'wyslane', 'wszystkie'].forEach(t => {
        const btn = document.getElementById(`tab-${t}`);
        if (btn) btn.classList.toggle('active', t === tab);
    });
    window.zaladujWiadomosci();
};

async function wypelnijAdresatowDoCheckboxow(zaznaczeni = null) {
    const container = document.getElementById('msg-odbiorcy-checkboxes');
    container.innerHTML = '<div role="status">' + szkieletListy() + '</div>';
    try {
        const pracownicy = await pobierzListePracownikow();
        // Domyślnie zaznaczamy wszystkich — można odznaczyć część i zacząć wątek
        // tylko z wybranymi osobami. Na liście jest też sam nadawca, więc można
        // wysłać wiadomość do siebie (np. jako notatkę).
        const zestaw = new Set(zaznaczeni === null ? [] : (zaznaczeni || []).filter(Boolean));
        let html = "";
        pracownicy.forEach(u => {
            const domyslnie = zaznaczeni === null || zestaw.has(u.id) || zestaw.has(u.imie) || zestaw.has(u.imieKrotkie);
            const chk = domyslnie ? 'checked' : '';
            html += `<label style="display:flex; align-items:center; gap:8px; margin:5px 0; cursor:pointer; font-weight:normal;">
                <input type="checkbox" name="msg-odbiorca-chk" value="${ucieczkaHtml(u.id)}" data-imie="${ucieczkaHtml(u.imie || '')}" ${chk}>
                ${ucieczkaHtml(u.imie || u.login || '')}
            </label>`;
        });
        container.innerHTML = html || pustyStan('i-users', 'Brak innych użytkowników', 'Nie ma jeszcze nikogo, z kim można rozmawiać.');
    } catch (e) {
        container.innerHTML = '<div class="empty-state">Nie udało się wczytać użytkowników. <button class="btn-sm" onclick="window.otworzFormularzNowejWiadomosci()">Spróbuj ponownie</button></div>';
    }
}

window.otworzFormularzNowejWiadomosci = async function(domyslnyOdbiorca = null) {
    document.getElementById('modal-msg-tytul').innerText = "✉️ Nowa Wiadomość";
    document.getElementById('msg-temat-input').value = "";
    document.getElementById('msg-tresc-input').value = "";
    document.getElementById('msg-zdjecie-input').value = "";
    document.getElementById('msg-zdjecie-preview').innerHTML = "";
    document.getElementById('msg-wazne-checkbox').checked = false;
    await wypelnijAdresatowDoCheckboxow(domyslnyOdbiorca ? [domyslnyOdbiorca] : []);
    document.getElementById('modal-nowa-wiadomosc').classList.remove('hidden');
};

window.zamknijModalNowejWiadomosci = () => {
    if (typeof window.zamknijAparat === 'function') window.zamknijAparat();
    document.getElementById('modal-nowa-wiadomosc').classList.add('hidden');
};

window.wyslijWiadomosc = async function(opcje = {}) {
    const odbiorcy = Array.from(document.querySelectorAll('input[name="msg-odbiorca-chk"]:checked')).map(cb => ({
        id: cb.value,
        imie: cb.dataset.imie || cb.parentElement?.textContent?.trim() || cb.value
    }));
    const tresc = document.getElementById('msg-tresc-input').value.trim();
    const temat = document.getElementById('msg-temat-input').value.trim();
    const wazne = document.getElementById('msg-wazne-checkbox').checked;
    const fileInput = document.getElementById('msg-zdjecie-input');

    if (odbiorcy.length === 0) return alert("Wybierz przynajmniej jednego odbiorcę!");
    if (!tresc) return alert("Treść wiadomości nie może być pusta!");
    if (temat.length > 150) return alert("Temat może mieć maksymalnie 150 znaków.");
    if (tresc.length > 4000) return alert("Treść może mieć maksymalnie 4000 znaków.");

    const nadawcaId = currentUserData ? (currentUserData.uid || currentUserData.id) : "";
    const nadawca = currentUserData ? currentUserData.imie : "Anonim";
    const odbiorcyIds = odbiorcy.map(o => o.id);
    const odbiorcyImiona = odbiorcy.map(o => o.imie);
    const odbiorcyStatus = {};
    odbiorcyIds.forEach(o => { odbiorcyStatus[o] = { przeczytane: false, dataOdczytu: null }; });

    const stworzIWyslij = async (zdjecieBase64 = null) => {
        try {
            // Nowa wiadomość zawsze inicjuje świeży wątek — nawet przy identycznych odbiorcach.
            const ref = doc(collection(db, "wiadomosci"));
            const watekId = ref.id;
            await setDoc(ref, {
                nadawcaId,
                nadawca,
                odbiorcyIds,
                odbiorcy: odbiorcyImiona,
                odbiorcyStatus,
                watekId,
                temat,
                tresc,
                zdjecie: zdjecieBase64 || null,
                wazne,
                data: new Date().toISOString(),
                timestamp: Date.now()
            });
            if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
            window.zamknijModalNowejWiadomosci();
            await window.otworzCzat(watekId, temat);
            window.zaladujWiadomosci();
        } catch (e) { alert("Błąd wysyłania wiadomości: " + e.message); }
    };

    if (opcje.aparat) {
        window.otworzAparat(plik => kompresujObraz(plik, base64 => stworzIWyslij(base64)));
        return;
    }
    if (fileInput.files?.length > 0) kompresujObraz(fileInput.files[0], stworzIWyslij);
    else await stworzIWyslij(null);
};

function czyWiadomoscDlaMnie(w, mojId, mojeImie) {
    if (!w) return false;
    if (Array.isArray(w.odbiorcyIds) && w.odbiorcyIds.length > 0) return w.odbiorcyIds.includes(mojId);
    return Array.isArray(w.odbiorcy) && w.odbiorcy.includes(mojeImie);
}

function czyWiadomoscOdeMnie(w, mojId, mojeImie) {
    if (!w) return false;
    if (w.nadawcaId) return w.nadawcaId === mojId;
    return w.nadawca === mojeImie;
}

function pobierzStatusWiadomosci(w, mojId, mojeImie) {
    if (!w?.odbiorcyStatus) return null;
    return w.odbiorcyStatus[mojId] || (mojeImie ? w.odbiorcyStatus[mojeImie] : null) || null;
}

function pobierzNazweOdbiorcy(w, klucz) {
    const idx = Array.isArray(w?.odbiorcyIds) ? w.odbiorcyIds.indexOf(klucz) : -1;
    return idx >= 0 ? (w.odbiorcy?.[idx] || klucz) : klucz;
}

let aktualnyCzatPartner = null;

function czasWiadomosci(w) {
    return w.timestamp || pobierzTimestamp(w.data) || 0;
}

function uczestnicyRozmowy(w) {
    const mapa = new Map();
    const dodaj = (id, imie) => {
        const klucz = String(id || imie || '');
        if (klucz && !mapa.has(klucz)) mapa.set(klucz, { id: String(id || ''), imie: imie || klucz });
    };
    dodaj(w?.nadawcaId || w?.nadawca, w?.nadawca || w?.nadawcaId || '?');
    const ids = Array.isArray(w?.odbiorcyIds) ? w.odbiorcyIds : [];
    const imiona = Array.isArray(w?.odbiorcy) ? w.odbiorcy : [];
    ids.forEach((id, idx) => dodaj(id, imiona[idx] || String(id)));
    if (!ids.length) imiona.forEach(imie => dodaj(imie, imie));
    return [...mapa.values()];
}

// Trójstan: 'przeczytane' | 'nieprzeczytane' | 'nieznany' (brak wpisu statusu).
function kolorUczestnika(u, ostatnia) {
    // Autor ostatniego wpisu zawsze jest liczony jako osoba, ktora go "przeczytala".
    const autorOstatniej = String(ostatnia?.nadawcaId || ostatnia?.nadawca || '');
    if (String(u.id || u.imie) === autorOstatniej || u.imie === ostatnia?.nadawca) return 'przeczytane';
    const status = ostatnia?.odbiorcyStatus?.[u.id] ?? ostatnia?.odbiorcyStatus?.[u.imie];
    if (!status) return 'nieznany';
    if (status.przeczytane === true) return 'przeczytane';
    if (status.przeczytane === false) return 'nieprzeczytane';
    return 'nieznany';
}

// Wspolna linijka uczestnikow: naglowek czatu i kafelek listy rozmow.
function htmlUczestnikowWiadomosci(uczestnicy, ostatnia) {
    if (!Array.isArray(uczestnicy) || !uczestnicy.length) return '';
    const widok = {
        przeczytane: { klasa: 'val-green', ikona: '✔' },
        nieprzeczytane: { klasa: 'text-muted', ikona: '○' },
        nieznany: { klasa: 'czat-uczestnik-nieznany', ikona: '?' }
    };
    return `<span class="czat-uczestnicy">`
        + `<span class="czat-uczestnicy-label text-muted">Uczestnicy:</span> `
        + uczestnicy.map(u => {
            const stan = kolorUczestnika(u, ostatnia);
            const { klasa, ikona } = widok[stan] || widok.nieznany;
            return `<span class="czat-uczestnik ${klasa}">${ikona} ${ucieczkaHtml(u.imie)}</span>`;
        }).join(' · ')
        + `</span>`;
}

function kluczRozmowy(w) {
    return uczestnicyRozmowy(w).map(u => u.id || u.imie).sort().join('|');
}

// Każda nowa wiadomość z formularza dostaje własny watekId. Wiadomości pisane
// w oknie czatu dzielą watekId z bieżącą rozmową.
function idWatku(w) {
    return w?.watekId || kluczRozmowy(w);
}

function tytulRozmowy(w, mojId, mojeImie) {
    const inni = uczestnicyRozmowy(w).filter(u =>
        String(u.id) !== String(mojId) && u.imie !== mojeImie
    );
    const nazwy = inni.map(u => u.imie);
    if (nazwy.length === 1) return nazwy[0];
    if (nazwy.length > 1) return nazwy.join(', ');
    return w?.nadawca || 'Rozmowa';
}

window.zaladujWiadomosci = async function() {
    const container = document.getElementById('wiadomosci-lista-container');
    container.innerHTML = '<div role="status">' + szkieletListy() + '</div>';
    const mojId = currentUserData ? (currentUserData.uid || currentUserData.id) : "";
    const mojeImie = currentUserData ? currentUserData.imie : "";
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';

    try {
        const snap = await getDocs(collection(db, "wiadomosci"));
        const wszystkie = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        const watki = new Map();

        wszystkie.forEach(w => {
            const klucz = idWatku(w);
            if (!klucz) return;
            const mojUdzial = czyWiadomoscOdeMnie(w, mojId, mojeImie) || czyWiadomoscDlaMnie(w, mojId, mojeImie);
            if (!mojUdzial && !czyAdmin) return;

            if (!watki.has(klucz)) {
                watki.set(klucz, {
                    klucz,
                    imie: tytulRozmowy(w, mojId, mojeImie),
                    uczestnicy: uczestnicyRozmowy(w),
                    wiadomosci: [],
                    ostatni: 0
                });
            }
            const watek = watki.get(klucz);
            if (watek.wiadomosci.some(x => x.id === w.id)) return;
            const kierunek = czyWiadomoscOdeMnie(w, mojId, mojeImie) ? 'out' : 'in';
            watek.wiadomosci.push({ ...w, kierunek });
            watek.ostatni = Math.max(watek.ostatni, czasWiadomosci(w));
        });

        const lista = Array.from(watki.values());
        lista.sort((a, b) => b.ostatni - a.ostatni);

        if (!lista.length) {
            container.innerHTML = pustyStan('i-chat', 'Brak rozmów', 'Wybierz odbiorcę i napisz pierwszą wiadomość.');
            return;
        }

        container.innerHTML = lista.map(t => {
            const ostatnia = t.wiadomosci.slice().sort((a, b) => czasWiadomosci(b) - czasWiadomosci(a))[0];
            const nieprzeczytane = t.wiadomosci.filter(m => {
                if (m.kierunek !== 'in') return false;
                const st = pobierzStatusWiadomosci(m, mojId, mojeImie);
                return st && !st.przeczytane;
            }).length;
            const podglad = ostatnia?.zdjecie ? '📷 Zdjęcie' : (ostatnia?.tresc || '');
            const tytul = ostatnia?.temat || t.imie;
            const uczestnicyOstatniej = ostatnia ? uczestnicyRozmowy(ostatnia) : [];
            const liniaUczestnikow = htmlUczestnikowWiadomosci(uczestnicyOstatniej, ostatnia);
            return `<div class="msg-item ${nieprzeczytane ? 'unread' : ''}" data-watek="${ucieczkaHtml(t.klucz)}" onclick="window.otworzCzat('${ucieczkaHtml(ucieczkaJs(t.klucz))}', '${ucieczkaHtml(ucieczkaJs(tytul))}')">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
                    <strong>${ucieczkaHtml(tytul)}</strong>
                    <span class="text-muted" style="font-size:0.8em;">${ucieczkaHtml(formatujDateCzasDoWyswietlenia(ostatnia?.data))}</span>
                </div>
                ${liniaUczestnikow ? `<div class="msg-uczestnicy">${liniaUczestnikow}</div>` : ''}
                <div style="margin-bottom:4px;">
                    ${nieprzeczytane ? `<span class="badge badge-danger">${nieprzeczytane} nowe</span>` : ''}
                    ${ostatnia?.wazne ? '<span class="badge badge-pending">⭐ WAŻNE</span>' : ''}
                </div>
                <div style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${ucieczkaHtml(podglad)}</div>
            </div>`;
        }).join('');
        sprawdzPowiadomieniaWiadomosci(mojId, mojeImie, wszystkie);
    } catch (e) {
        container.innerHTML = '<div class="empty-state">Nie udało się wczytać wiadomości. <button class="btn-sm" onclick="window.zaladujWiadomosci()">Spróbuj ponownie</button></div>';
    }
};

window.otworzCzat = async function(klucz, tytul) {
    const czyAdmin = currentUserData && currentUserData.rola === 'admin';
    aktualnyCzatPartner = { klucz: String(klucz || ''), imie: tytul || 'Rozmowa', uczestnicy: [] };
    document.getElementById('czat-tytul').innerText = `💬 ${aktualnyCzatPartner.imie}`;
    window.zamknijMenuZalacznikaCzatu();
    document.getElementById('czat-usun')?.classList.toggle('hidden', !czyAdmin);
    document.getElementById('modal-czat').classList.remove('hidden');

    const mojId = currentUserData ? (currentUserData.uid || currentUserData.id) : "";
    const mojeImie = currentUserData ? currentUserData.imie : "";
    try {
        const snap = await getDocs(collection(db, "wiadomosci"));
        const wiadomosci = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(w => {
            if (idWatku(w) !== aktualnyCzatPartner.klucz) return false;
            return czyWiadomoscOdeMnie(w, mojId, mojeImie) || czyWiadomoscDlaMnie(w, mojId, mojeImie) || czyAdmin;
        }).sort((a, b) => czasWiadomosci(a) - czasWiadomosci(b));

        const mapaUczestnikow = new Map();
        wiadomosci.forEach(w => uczestnicyRozmowy(w).forEach(u => {
            const k = String(u.id || u.imie);
            if (k && !mapaUczestnikow.has(k)) mapaUczestnikow.set(k, u);
        }));
        aktualnyCzatPartner.uczestnicy = [...mapaUczestnikow.values()];

        const ostatnia = wiadomosci[wiadomosci.length - 1];
        const doOznaczenia = [];
        wiadomosci.forEach(w => {
            const klucz = w.odbiorcyStatus?.[mojId] ? mojId : (w.odbiorcyStatus?.[mojeImie] ? mojeImie : null);
            if (klucz && !w.odbiorcyStatus[klucz].przeczytane) {
                w.odbiorcyStatus[klucz].przeczytane = true;
                w.odbiorcyStatus[klucz].dataOdczytu = new Date().toISOString();
                doOznaczenia.push(w);
            }
        });
        await Promise.all(doOznaczenia.map(w => setDoc(doc(db, 'wiadomosci', w.id), { odbiorcyStatus: w.odbiorcyStatus }, { merge: true })));

        // Wątek znika z listy "nowych" i dostaje aktualny status uczestników
        // bez przeładowania całej listy rozmów; zamknięcie czatu i tak odświeża listę.
        if (doOznaczenia.length) {
            const item = Array.from(document.querySelectorAll('#wiadomosci-lista-container .msg-item'))
                .find(el => el.dataset.watek === String(aktualnyCzatPartner.klucz));
            if (item) {
                item.classList.remove('unread');
                item.querySelector('.badge-danger')?.remove();
                const linia = item.querySelector('.msg-uczestnicy');
                if (linia && ostatnia) linia.innerHTML = htmlUczestnikowWiadomosci(uczestnicyRozmowy(ostatnia), ostatnia);
            }
        }

        const uczestnicyNaglowka = ostatnia ? uczestnicyRozmowy(ostatnia) : [];
        document.getElementById('czat-tytul').innerHTML = `💬 ${ucieczkaHtml(aktualnyCzatPartner.imie)}`
            + (uczestnicyNaglowka.length ? `<br>${htmlUczestnikowWiadomosci(uczestnicyNaglowka, ostatnia)}` : '');

        const okno = document.getElementById('czat-wiadomosci');
        okno.innerHTML = wiadomosci.length ? wiadomosci.map(w => {
            const czyOut = czyWiadomoscOdeMnie(w, mojId, mojeImie);
            const zdjecieSrc = bezpiecznyObrazSrc(w.zdjecie);
            const zdjecie = zdjecieSrc ? `<img src="${ucieczkaHtml(zdjecieSrc)}" style="max-width:100%; max-height:160px; border-radius:8px; display:block; margin-bottom:4px; cursor:pointer;" onclick="window.otworzZoomZdjecia('${ucieczkaJs(zdjecieSrc)}')">` : '';
            const usun = czyAdmin ? `<button onclick="window.usunWiadomoscAdminBezposrednio('${ucieczkaJs(w.id)}')" class="btn-danger btn-sm" style="margin-left:6px; padding:0 5px;"><svg class="bi" aria-hidden="true"><use href="#bi-trash"/></svg></button>` : '';
            return `<div class="czat-wiadomosc ${czyOut ? 'out' : 'in'}">
                <div class="czat-bubble">${zdjecie}${ucieczkaHtml(w.tresc || '')}</div>
                <div class="czat-czas">${ucieczkaHtml(formatujDateCzasDoWyswietlenia(w.data))}${usun}</div>
            </div>`;
        }).join('') : `<p class="text-muted" style="text-align:center;">Brak wiadomości w tej rozmowie.</p>`;
        okno.scrollTop = okno.scrollHeight;
        sprawdzPowiadomieniaWiadomosci(mojId, mojeImie);
    } catch (e) { alert('Błąd wczytywania rozmowy: ' + e.message); }
};

window.zamknijCzat = function() {
    window.zamknijMenuZalacznikaCzatu();
    document.getElementById('modal-czat').classList.add('hidden');
    window.zaladujWiadomosci();
};

window.usunCzat = async function() {
    if (!(currentUserData && currentUserData.rola === 'admin')) return;
    const klucz = aktualnyCzatPartner?.klucz;
    if (!klucz) return;
    if (!confirm(`Usunąć cały czat „${aktualnyCzatPartner.imie}"? Tej operacji nie da się cofnąć.`)) return;
    try {
        const snap = await getDocs(collection(db, 'wiadomosci'));
        const doUsuniecia = snap.docs.filter(d => idWatku({ id: d.id, ...d.data() }) === klucz);
        await Promise.all(doUsuniecia.map(d => deleteDoc(doc(db, 'wiadomosci', d.id))));
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        alert(`Usunięto ${doUsuniecia.length} wiadomości z czatu.`);
        window.zamknijCzat();
    } catch (e) { alert('Błąd usuwania czatu: ' + e.message); }
};

window.otworzMenuZalacznikaCzatu = function() {
    document.getElementById('czat-zalacznik-menu')?.classList.remove('hidden');
};

window.zamknijMenuZalacznikaCzatu = function() {
    document.getElementById('czat-zalacznik-menu')?.classList.add('hidden');
    const pole = document.getElementById('czat-plik-input');
    if (pole) pole.value = '';
};

window.wybierzPlikDoCzatu = function() {
    document.getElementById('czat-plik-input')?.click();
};

window.dodajZdjecieZAparatuDoCzatu = function() {
    if (typeof window.otworzAparat !== 'function') {
        alert('Aparat jest dostępny w aplikacji APK. Użyj opcji „Plik / galeria".');
        return;
    }
    window.zamknijMenuZalacznikaCzatu();
    window.otworzAparat(plik => kompresujObraz(plik, base64 => window.wyslijWiadomoscWWatku(base64)));
};

document.addEventListener('DOMContentLoaded', () => {
    const pole = document.getElementById('czat-plik-input');
    if (!pole) return;
    pole.addEventListener('change', () => {
        const plik = pole.files?.[0];
        if (!plik) return;
        kompresujObraz(plik, base64 => {
            window.zamknijMenuZalacznikaCzatu();
            window.wyslijWiadomoscWWatku(base64);
        });
    });
});

window.wyslijWiadomoscWWatku = async function(zdjecieBase64 = null) {
    if (!aktualnyCzatPartner) return;
    const pole = document.getElementById('czat-tresc');
    const tresc = String(pole?.value || '').trim();
    if (!tresc && !zdjecieBase64) return;
    const mojId = currentUserData ? (currentUserData.uid || currentUserData.id) : "";
    const mojeImie = currentUserData ? currentUserData.imie : "Anonim";
    const wszyscy = aktualnyCzatPartner.uczestnicy || [];
    let odbiorcy = wszyscy.filter(u =>
        String(u.id || u.imie) !== String(mojId) && u.imie !== mojeImie
    );
    // Wątek z samym sobą (brak innych uczestników): odpowiedzi mają trafiać do mnie.
    if (!odbiorcy.length) {
        odbiorcy = wszyscy.filter(u =>
            String(u.id || u.imie) === String(mojId) || u.imie === mojeImie
        );
    }
    if (!odbiorcy.length) return alert('Brak odbiorców tej rozmowy.');
    try {
        const odbiorcyIds = odbiorcy.map(u => String(u.id || u.imie));
        const odbiorcyImiona = odbiorcy.map(u => u.imie);
        const odbiorcyStatus = {};
        odbiorcyIds.forEach(id => { odbiorcyStatus[id] = { przeczytane: false, dataOdczytu: null }; });
        await addDoc(collection(db, 'wiadomosci'), {
            nadawcaId: mojId,
            nadawca: mojeImie,
            odbiorcyIds,
            odbiorcy: odbiorcyImiona,
            odbiorcyStatus,
            watekId: aktualnyCzatPartner.klucz,
            temat: aktualnyCzatPartner.imie || 'Wiadomość',
            tresc,
            zdjecie: zdjecieBase64 || null,
            wazne: false,
            data: new Date().toISOString(),
            timestamp: Date.now()
        });
        pole.value = '';
        await window.otworzCzat(aktualnyCzatPartner.klucz, aktualnyCzatPartner.imie);
        window.zaladujWiadomosci();
    } catch (e) { alert('Błąd wysyłania wiadomości: ' + e.message); }
};

window.otworzPodgladWiadomosci = async function(id) {
    try {
        const docRef = doc(db, "wiadomosci", id);
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists()) return alert("Nie znaleziono wiadomości!");

        const w = { id: docSnap.id, ...docSnap.data() };
        aktualniePodgladanaWiadomosc = w;
        const mojId = currentUserData ? (currentUserData.uid || currentUserData.id) : "";
        const mojeImie = currentUserData ? currentUserData.imie : "";
        const czyAdmin = currentUserData && currentUserData.rola === 'admin';

        const kluczStatusu = w.odbiorcyStatus?.[mojId] ? mojId : (w.odbiorcyStatus?.[mojeImie] ? mojeImie : null);
        if (kluczStatusu && !w.odbiorcyStatus[kluczStatusu].przeczytane) {
            w.odbiorcyStatus[kluczStatusu].przeczytane = true;
            w.odbiorcyStatus[kluczStatusu].dataOdczytu = new Date().toISOString();
            await setDoc(docRef, { odbiorcyStatus: w.odbiorcyStatus }, { merge: true });
        }

        document.getElementById('podglad-msg-id').value = w.id;
        document.getElementById('podglad-msg-naglowek').innerHTML = `
            <p style="margin:2px 0;"><strong>Od:</strong> ${ucieczkaHtml(w.nadawca)}</p>
            <p style="margin:2px 0;"><strong>Do:</strong> ${ucieczkaHtml((w.odbiorcy || []).join(', ') || '-')}</p>
            <p class="text-muted" style="margin:2px 0;"><strong>Data wysłania:</strong> ${ucieczkaHtml(formatujDateCzasDoWyswietlenia(w.data))}</p>
            ${w.wazne ? '<p style="margin:6px 0 0 0;" class="val-red">⭐ Wiadomość oznaczona jako WAŻNA.</p>' : ''}`;

        document.getElementById('podglad-msg-tresc').innerText = w.tresc || '';
        const podgladZdjeciaSrc = bezpiecznyObrazSrc(w.zdjecie);
        document.getElementById('podglad-msg-zdjecie-container').innerHTML = podgladZdjeciaSrc
            ? `<img src="${ucieczkaHtml(podgladZdjeciaSrc)}" onclick="window.otworzZoomZdjecia('${ucieczkaJs(podgladZdjeciaSrc)}')" style="max-width:100%; max-height:220px; border-radius:var(--radius-sm); cursor:pointer;" title="Kliknij, aby powiększyć">` : '';

        let statusyHtml = `<ul style="margin:4px 0 0 0; padding-left:20px;">`;
        if (w.odbiorcyStatus) {
            Object.keys(w.odbiorcyStatus).forEach(odb => {
                const st = w.odbiorcyStatus[odb];
                const nazwa = pobierzNazweOdbiorcy(w, odb);
                statusyHtml += st.przeczytane
                    ? `<li style="color:var(--success);">👁️ <strong>${ucieczkaHtml(nazwa)}</strong> — Odczytano (${ucieczkaHtml(formatujDateCzasDoWyswietlenia(st.dataOdczytu) || 'bd')})</li>`
                    : `<li style="color:var(--warning);">⏳ <strong>${ucieczkaHtml(nazwa)}</strong> — Nieprzeczytane</li>`;
            });
        }
        document.getElementById('podglad-msg-odbiorcy-statusy').innerHTML = statusyHtml + `</ul>`;

        document.getElementById('btn-usun-wiadomosc-admin').style.display = czyAdmin ? 'inline-flex' : 'none';
        document.getElementById('modal-podglad-wiadomosci').classList.remove('hidden');
    } catch (e) { alert("Błąd pobierania wiadomości."); }
};

window.zamknijModalPodgladuWiadomosci = () => {
    document.getElementById('modal-podglad-wiadomosci').classList.add('hidden');
    window.zaladujWiadomosci();
};

window.otworzOdpowiedzWiadomosc = function() {
    if (!aktualniePodgladanaWiadomosc) return;
    window.zamknijModalPodgladuWiadomosci();
    const nadawcaWiadomosci = aktualniePodgladanaWiadomosc.nadawca;
    const nadawcaId = aktualniePodgladanaWiadomosc.nadawcaId || nadawcaWiadomosci;
    window.otworzFormularzNowejWiadomosci(nadawcaId);
    document.getElementById('modal-msg-tytul').innerText = `↩️ Odpowiedź do: ${nadawcaWiadomosci}`;
};

window.usunWiadomoscAdminBezposrednio = async function(id) {
    if (!confirm("Czy na pewno chcesz trwale usunąć tę wiadomość?")) return;
    try {
        await deleteDoc(doc(db, "wiadomosci", id));
        if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
        window.zaladujWiadomosci();
    } catch (e) { alert("Błąd usuwania: " + e.message); }
};

window.usunWiadomoscPrzezAdmina = async function() {
    const id = document.getElementById('podglad-msg-id').value;
    if (id && confirm("Czy na pewno chcesz usunąć tę wiadomość?")) {
        try {
            await deleteDoc(doc(db, "wiadomosci", id));
            if (typeof window.odswiezRozmiarZdjecJesliAdmin === 'function') window.odswiezRozmiarZdjecJesliAdmin();
            document.getElementById('modal-podglad-wiadomosci').classList.add('hidden');
            window.zaladujWiadomosci();
        } catch (e) { alert("Błąd usuwania: " + e.message); }
    }
};
