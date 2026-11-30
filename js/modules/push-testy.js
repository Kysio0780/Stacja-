'use strict';
// Panel admina: test powiadomień. Klient TYLKO zapisuje zadanie w Firestore.
// FCM wysyła scripts/send-push.js z sekretem w GitHub Actions — brak sekretów w kliencie.

const PUSH_TESTY = 'pushTesty';

function msTestu(wpis) {
    const v = wpis && wpis.createdAt;
    if (v && typeof v.toMillis === 'function') return v.toMillis();
    if (v && typeof v.toDate === 'function') return v.toDate().getTime();
    return pobierzTimestamp(v) || 0;
}

function czasTestu(wartosc) {
    if (wartosc && typeof wartosc.toDate === 'function') {
        return formatujDateCzasDoWyswietlenia(wartosc.toDate().toISOString());
    }
    return formatujDateCzasDoWyswietlenia(wartosc);
}

window.zapiszTestPowiadomienia = async function () {
    if (!currentUserData || currentUserData.rola !== 'admin') return;
    const pole = document.getElementById('push-test-tresc');
    const status = document.getElementById('push-test-status');
    const tresc = String(pole?.value || '').trim().slice(0, 120) || 'Test powiadomien SPapp';
    try {
        await addDoc(collection(db, PUSH_TESTY), {
            uid: String(currentUserData.uid),
            email: String(currentUserData.authEmail || currentUserData.email || ''),
            tresc,
            status: 'oczekuje',
            createdAt: serverTimestamp(),
            wynik: null
        });
        if (status) status.innerText = 'Test w kolejce — wysyłka przy najbliższym przebiegu Send FCM push.';
        await window.zaladujHistorieTestowPush();
    } catch (e) {
        if (status) status.innerText = 'Nie udało się zapisać testu: ' + (e && e.message ? e.message : e);
    }
};

window.zaladujHistorieTestowPush = async function () {
    const kontener = document.getElementById('push-testy-historia');
    if (!kontener || !currentUserData) return;
    try {
        const q = query(collection(db, PUSH_TESTY), where('uid', '==', String(currentUserData.uid)));
        const snap = await getDocs(q);
        const wpisy = snap.docs.map(d => ({ id: d.id, ...d.data() }))
            .sort((a, b) => msTestu(b) - msTestu(a))
            .slice(0, 5);
        if (!wpisy.length) { kontener.innerHTML = '<p class="text-muted">Brak testów.</p>'; return; }
        const etykieta = { oczekuje: 'W kolejce', 'w toku': 'W toku', wyslano: 'Wysłano', blad: 'Błąd', 'brak tokenow': 'Brak tokenów' };
        kontener.innerHTML = wpisy.map(w => {
            const pole = n => w[n] ?? (w.wynik && w.wynik[n]) ?? '-';
            const kod = String(pole('kodBledu') || '');
            const szczegoly = w.status === 'oczekuje' || w.status === 'w toku' ? '' :
                `tokeny: ${ucieczkaHtml(String(pole('liczbaTokenow')))}, wysłane: ${ucieczkaHtml(String(pole('wyslane')))}, błędy: ${ucieczkaHtml(String(pole('bledy')))}`
                + (kod && kod !== '-' ? ` <span class="text-muted">(${ucieczkaHtml(kod)})</span>` : '');
            return `<div style="padding:6px 0; border-bottom:1px solid var(--border-color);">
                <strong>${etykieta[w.status] || ucieczkaHtml(String(w.status))}</strong> · ${ucieczkaHtml(czasTestu(w.createdAt))}
                <div class="text-muted" style="font-size:0.82em;">${ucieczkaHtml(String(w.tresc || ''))}${szczegoly ? ' — ' + szczegoly : ''}</div>
            </div>`;
        }).join('');
    } catch (e) {
        kontener.innerHTML = '<p class="text-muted">Nie udało się wczytać historii testów.</p>';
    }
};
