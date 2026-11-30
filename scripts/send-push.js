// Wysyłanie powiadomień FCM dla nieprzeczytanych wiadomości.
// Uruchamiane przez .github/workflows/send-push.yml (cron co 15 min w UTC + workflow_dispatch).
// Harmonogram wysyła tylko w godzinach 07:00-22:59 czasu PL — okno jest liczone
// przez Intl w Europe/Warsaw, więc samo obsługuje CET/CEST. Ręczny bieg wysyła zawsze.
// Bez zależności npm: Firestore REST + FCM HTTP v1 przez wbudowany fetch i crypto.
//
// Sekret: FIREBASE_SERVICE_ACCOUNT (pełny JSON konta serwisowego).
// Alternatywa: GOOGLE_APPLICATION_CREDENTIALS (ścieżka do pliku JSON).

'use strict';

const fs = require('fs');
const crypto = require('crypto');

const WYSYLKA_DLA = 'pushWysylki';
const TOKENY = 'pushTokens';
const OBECNOSC = 'pushObecnosc';
const MAX_OBECNOSCI_MS = 120000;
// FCM v1 nie ma pola notification.icon. Webpush przyjmuje URL ikony, a Android
// bez android.notification.icon używa ikony launchera z manifestu — czyli tej samej.
const IKONA_POWIADOMIENIA = 'https://kysio0780.github.io/Stacja-/icon-192.png';
const STREFA_CZASU = 'Europe/Warsaw';
const GODZINA_OD = 7;
const GODZINA_DO = 23;
const WIADOMOSCI = 'wiadomosci';
const PUSH_TESTY = 'pushTesty';
const SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const BLEDNE_TOKENY = new Set([
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
    'messaging/invalid-argument'
]);

function base64url(value) {
    return Buffer.from(value).toString('base64url');
}

function normalizujKlucz(klucz) {
    return String(klucz || '').replace(/\\n/g, '\n');
}

function wczytajKontoSerwisowe() {
    const surowe = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (surowe) return JSON.parse(surowe);
    const sciezka = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    if (sciezka) return JSON.parse(fs.readFileSync(sciezka, 'utf8'));
    throw new Error('Brak sekretu FIREBASE_SERVICE_ACCOUNT i GOOGLE_APPLICATION_CREDENTIALS');
}

async function wezTokenDostepu(konto) {
    const teraz = Math.floor(Date.now() / 1000);
    const naglowek = { alg: 'RS256', typ: 'JWT' };
    const roszczenia = {
        iss: konto.client_email,
        sub: konto.client_email,
        aud: 'https://oauth2.googleapis.com/token',
        iat: teraz,
        exp: teraz + 3600,
        scope: SCOPE
    };
    const dane = base64url(JSON.stringify(naglowek)) + '.' + base64url(JSON.stringify(roszczenia));
    const podpis = crypto.createSign('RSA-SHA256').update(dane).sign(normalizujKlucz(konto.private_key));
    const odpowiedz = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion: dane + '.' + base64url(podpis)
        })
    });
    if (!odpowiedz.ok) throw new Error('OAuth2 HTTP ' + odpowiedz.status + ': ' + await odpowiedz.text());
    return (await odpowiedz.json()).access_token;
}

function dekodujWartosc(w) {
    if (!w || typeof w !== 'object') return null;
    if ('stringValue' in w) return w.stringValue;
    if ('booleanValue' in w) return w.booleanValue;
    if ('integerValue' in w) return Number(w.integerValue);
    if ('doubleValue' in w) return Number(w.doubleValue);
    if ('timestampValue' in w) return w.timestampValue;
    if ('nullValue' in w) return null;
    if ('arrayValue' in w) return (w.arrayValue.values || []).map(dekodujWartosc);
    if ('mapValue' in w) {
        const out = {};
        Object.keys(w.mapValue.fields || {}).forEach(k => { out[k] = dekodujWartosc(w.mapValue.fields[k]); });
        return out;
    }
    return null;
}

function dekodujDokument(dok) {
    // Firestore REST zwraca ID w name zakodowane w ścieżce URL. Zdekodujmy je raz,
    // żeby operacje usun/jeden kodowały je ponownie dokładnie jeden raz.
    const segment = String(dok.name || '').split('/').pop();
    let id = segment;
    try { id = decodeURIComponent(segment); } catch (e) { /* zostawiamy surowy segment */ }
    const out = { id };
    if (dok.updateTime) out.updateTime = dok.updateTime;
    Object.keys(dok.fields || {}).forEach(k => { out[k] = dekodujWartosc(dok.fields[k]); });
    return out;
}

function czyWygasly(e) {
    const tekst = String(e && (e.odpowiedz || e.code || e.message) || e);
    return [...BLEDNE_TOKENY].some(kod => tekst.includes(kod)) || e?.status === 404;
}

function czasMili(wartosc) {
    if (typeof wartosc === 'number') return wartosc;
    if (wartosc && typeof wartosc.toMillis === 'function') return wartosc.toMillis();
    if (wartosc) {
        const t = Date.parse(String(wartosc));
        return Number.isFinite(t) ? t : 0;
    }
    return 0;
}

function maskToken(token) {
    const s = String(token || '');
    return s.length > 8 ? s.slice(0, 4) + '...' + s.slice(-4) : '***';
}

function wynikFcmPoprawny(wynik) {
    return !!(wynik && wynik.status >= 200 && wynik.status < 300 && wynik.messageId);
}

function logFcm(ctx, prefix, wpisToken, wynik) {
    const status = wynik && wynik.status ? wynik.status : 'brak';
    const id = wynik && wynik.messageId ? wynik.messageId : 'brak';
    const fragment = wynik && wynik.fragment ? wynik.fragment : '';
    ctx.log(prefix + ' ' + maskToken(wpisToken) + ' status=' + status + ' message_id=' + id
        + (fragment ? ' odpowiedz=' + fragment : ''));
}

// Kontekst "na żywo": Firestore REST + FCM v1.
function utworzKontekstLive(projectId, accessToken) {
    const naglowek = { Authorization: 'Bearer ' + accessToken };
    const baza = 'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(projectId)
        + '/databases/(default)/documents/';

    async function lista(kolekcja) {
        const wyniki = [];
        let url = baza + kolekcja + '?pageSize=500';
        while (url) {
            const r = await fetch(url, { headers: naglowek });
            if (!r.ok) throw new Error('Firestore HTTP ' + r.status + ': ' + await r.text());
            const j = await r.json();
            (j.documents || []).forEach(d => wyniki.push(dekodujDokument(d)));
            url = j.nextPageToken ? baza + kolekcja + '?pageSize=500&pageToken=' + encodeURIComponent(j.nextPageToken) : null;
        }
        return wyniki;
    }

    async function jeden(kolekcja, id) {
        const r = await fetch(baza + kolekcja + '/' + encodeURIComponent(id), { headers: naglowek });
        if (r.status === 404) return null;
        if (!r.ok) throw new Error('Firestore HTTP ' + r.status + ': ' + await r.text());
        return dekodujDokument(await r.json());
    }

    async function zapisz(kolekcja, id, dane) {
        const pola = {};
        Object.keys(dane).forEach(k => { pola[k] = { stringValue: String(dane[k]) }; });
        const r = await fetch(baza + kolekcja + '?documentId=' + encodeURIComponent(id), {
            method: 'POST',
            headers: Object.assign({ 'Content-Type': 'application/json' }, naglowek),
            body: JSON.stringify({ fields: pola })
        });
        if (!r.ok) throw new Error('Firestore HTTP ' + r.status + ': ' + await r.text());
    }

    // DocumentMask jest wiadomością — w query stringu trzeba użyć powtarzalnego
    // updateMask.fieldPaths. '?updateMask=a,b' daje HTTP 400 (Cannot bind query parameter).
    function urlZMaska(kolekcja, id, maska, updateTime) {
        let url = baza + kolekcja + '/' + encodeURIComponent(id);
        if (maska.length) url += '?' + maska.map(k => 'updateMask.fieldPaths=' + encodeURIComponent(k)).join('&');
        if (updateTime) url += (maska.length ? '&' : '?') + 'currentDocument.updateTime=' + encodeURIComponent(updateTime);
        return url;
    }

    async function aktualizuj(kolekcja, id, dane) {
        const pola = {};
        const maska = Object.keys(dane);
        maska.forEach(k => { pola[k] = { stringValue: String(dane[k]) }; });
        const r = await fetch(urlZMaska(kolekcja, id, maska), {
            method: 'PATCH',
            headers: Object.assign({ 'Content-Type': 'application/json' }, naglowek),
            body: JSON.stringify({ fields: pola })
        });
        if (!r.ok) throw new Error('Firestore HTTP ' + r.status + ': ' + await r.text());
    }

    // Rezerwacja z warunkiem (CAS): updatujemy tylko wtedy, gdy updateTime sie nie zmienil.
    async function aktualizujWarunkowo(kolekcja, id, dane, updateTime) {
        const pola = {};
        const maska = Object.keys(dane);
        maska.forEach(k => { pola[k] = { stringValue: String(dane[k]) }; });
        const url = urlZMaska(kolekcja, id, maska, updateTime);
        const r = await fetch(url, {
            method: 'PATCH',
            headers: Object.assign({ 'Content-Type': 'application/json' }, naglowek),
            body: JSON.stringify({ fields: pola })
        });
        if (!r.ok) throw new Error('Firestore HTTP ' + r.status + ': ' + await r.text());
    }

    async function usun(kolekcja, id) {
        const r = await fetch(baza + kolekcja + '/' + encodeURIComponent(id), { method: 'DELETE', headers: naglowek });
        if (r.status !== 200 && r.status !== 204 && r.status !== 404) {
            throw new Error('Firestore HTTP ' + r.status + ': ' + await r.text());
        }
    }

    async function wyslij(token, ladunek) {
        const r = await fetch('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(projectId) + '/messages:send', {
            method: 'POST',
            headers: Object.assign({ 'Content-Type': 'application/json' }, naglowek),
            body: JSON.stringify({
                message: {
                    token: token,
                    notification: { title: ladunek.tytul, body: ladunek.tresc },
                    data: { typ: 'wiadomosc', watek: String(ladunek.watek || '') },
                    webpush: { notification: { icon: IKONA_POWIADOMIENIA, badge: IKONA_POWIADOMIENIA } }
                }
            })
        });
        const tekst = await r.text();
        if (!r.ok) {
            const e = new Error('FCM HTTP ' + r.status + ': ' + tekst);
            e.status = r.status;
            e.odpowiedz = tekst;
            throw e;
        }
        let dane = null;
        try { dane = JSON.parse(tekst); } catch (e) { /* odpowiedz nie-JSON */ }
        return {
            status: r.status,
            messageId: dane && dane.name ? String(dane.name) : '',
            fragment: String(tekst).slice(0, 200)
        };
    }

    return { lista, jeden, zapisz, aktualizuj, aktualizujWarunkowo, usun, wyslij, log: console.log };
}

// Kontekst suchobiegu: przykładowe dane, zero żądań sieciowych.
function utworzKontekstSuchy() {
    const teraz = new Date().toISOString();
    const dane = {
        wiadomosci: [{
            id: 'przyklad-1',
            nadawca: 'Ania',
            watekId: 'watek-1',
            temat: 'Przykład',
            tresc: 'Nowa wiadomość testowa',
            odbiorcyIds: ['u1'],
            odbiorcy: ['Kasia'],
            odbiorcyStatus: { u1: { przeczytane: false } }
        }],
        pushTokens: [
            { id: 'token-przyklad', token: 'token-przyklad', userId: 'u1', data: teraz },
            { id: 'token-wygasly', token: 'token-wygasly', userId: 'u1', data: teraz }
        ],
        pushWysylki: [],
        pushObecnosc: [],
        pushTesty: [{ id: 'test-przyklad', uid: 'u1', email: 'admin@example.com', tresc: 'Test powiadomien SPapp', status: 'oczekuje', createdAt: teraz, wynik: null }]
    };
    const logi = [];
    return {
        logi,
        log: (...args) => { logi.push(args.join(' ')); },
        lista: async k => dane[k].slice(),
        jeden: async (k, id) => dane[k].find(x => x.id === id) || null,
        zapisz: async (k, id, daneDok) => { dane[k].push(Object.assign({ id }, daneDok)); },
        aktualizuj: async (k, id, daneDok) => {
            const wpis = dane[k].find(x => x.id === id);
            if (wpis) { Object.assign(wpis, daneDok); wpis.updateTime = new Date().toISOString(); }
        },
        aktualizujWarunkowo: async (k, id, daneDok, updateTime) => {
            const wpis = dane[k].find(x => x.id === id);
            if (!wpis || wpis.status !== 'oczekuje') {
                throw new Error('failed-precondition');
            }
            if (updateTime && wpis.updateTime && wpis.updateTime !== updateTime) {
                throw new Error('failed-precondition');
            }
            Object.assign(wpis, daneDok);
            wpis.updateTime = new Date().toISOString();
        },
        usun: async (k, id) => { dane[k] = dane[k].filter(x => x.id !== id); },
        wyslij: async (token, ladunek) => {
            if (token === 'token-wygasly') {
                const e = new Error('FCM HTTP 404: messaging/registration-token-not-registered');
                e.odpowiedz = 'messaging/registration-token-not-registered';
                throw e;
            }
            logi.push('WYSYLKA ' + token + ' | ' + ladunek.tytul + ' | ' + ladunek.tresc);
            return {
                status: 200,
                messageId: 'projects/dry-run/messages/' + token,
                fragment: '{"name":"projects/dry-run/messages/' + token + '"}'
            };
        }
    };
}

// Główna logika. ctx wstrzykuje operacje na danych — łatwo ją przetestować bez Firebase.
async function wykonaj(ctx, opcje = {}) {
    const teraz = String(opcje.teraz || new Date().toISOString());
    const stat = { wiadomosci: 0, wyslane: 0, pominięte: 0, wygasle: 0, bledy: 0 };

    const wiadomosci = await ctx.lista(WIADOMOSCI);
    const tokeny = await ctx.lista(TOKENY);
    ctx.log('Tokenów w pushTokens: ' + tokeny.length);

    for (const w of wiadomosci) {
        const statusy = w.odbiorcyStatus || {};
        const odbiorcyIds = Array.isArray(w.odbiorcyIds) ? w.odbiorcyIds : [];
        const odbiorcy = Array.isArray(w.odbiorcy) ? w.odbiorcy : [];

        for (const klucz of Object.keys(statusy)) {
            if (statusy[klucz] && statusy[klucz].przeczytane !== false) continue;
            let uid = odbiorcyIds.includes(klucz) ? klucz : null;
            if (!uid) {
                const idx = odbiorcy.indexOf(klucz);
                if (idx >= 0) uid = odbiorcyIds[idx];
            }
            if (!uid) continue;
            stat.wiadomosci++;

            // Aplikacja na pierwszym planie pokazuje powiadomienie przez onSnapshot.
            const obecnosc = await ctx.jeden(OBECNOSC, String(uid));
            if (obecnosc && obecnosc.aktywny === true
                && Number(obecnosc.updatedAt || 0) > Date.now() - MAX_OBECNOSCI_MS) {
                stat.pominięte++;
                ctx.log('Pominięto ' + String(w.id) + '/' + String(uid) + ': aplikacja na pierwszym planie');
                continue;
            }

            const kluczWysylki = String(w.id) + '_' + String(uid);
            if (await ctx.jeden(WYSYLKA_DLA, kluczWysylki)) {
                stat.pominięte++;
                ctx.log('Pominięto ' + String(w.id) + '/' + String(uid) + ': wysyłka już zapisana');
                continue;
            }

            const mojeTokeny = tokeny.filter(t => t.userId === uid && t.token);
            if (!mojeTokeny.length) {
                stat.pominięte++;
                ctx.log('Pominięto ' + String(w.id) + '/' + String(uid) + ': brak tokenów dla tego użytkownika');
                continue;
            }

            const ladunek = {
                tytul: w.temat || w.nadawca || 'Nowa wiadomość',
                tresc: String(w.tresc || '').slice(0, 120) || 'Nowa wiadomość',
                watek: w.watekId || kluczWysylki
            };

            // Rezerwacja dedupu przed wysyłką. Jeśli zapis rzuci, nie wysyłamy nic —
            // dzięki temu kolejny przebieg nie wyśle tej samej wiadomości ponownie.
            try {
                await ctx.zapisz(WYSYLKA_DLA, kluczWysylki, {
                    messageId: String(w.id),
                    userId: String(uid),
                    token: '',
                    data: teraz
                });
            } catch (e) {
                stat.bledy++;
                ctx.log('Nie zapisano rezerwacji dedupu: ' + (e && e.message ? e.message : e));
                continue;
            }

            let udanych = 0;
            for (const wpis of mojeTokeny) {
                try {
                    const wynik = await ctx.wyslij(wpis.token, ladunek);
                    if (wynikFcmPoprawny(wynik)) {
                        logFcm(ctx, 'FCM OK', wpis.token, wynik);
                        udanych++;
                        stat.wyslane++;
                    } else {
                        // 2xx bez message_id to nie jest potwierdzone dostarczenie.
                        stat.bledy++;
                        logFcm(ctx, 'FCM WERYFIKACJA', wpis.token, wynik);
                    }
                } catch (e) {
                    const tekst = String(e && (e.odpowiedz || e.message) || e);
                    if (czyWygasly(e)) {
                        stat.wygasle++;
                        try { await ctx.usun(TOKENY, wpis.id); } catch (err) { ctx.log('Nie usunięto tokenu: ' + err.message); }
                    } else {
                        stat.bledy++;
                    }
                    ctx.log('Błąd wysyłki tokenu ' + maskToken(wpis.token) + ' status='
                        + (e && e.status ? e.status : 'brak') + ': ' + tekst);
                }
            }
            if (!udanych) {
                // Nikt nie otrzymał wiadomości — zwalniamy rezerwację do kolejnego przebiegu.
                try { await ctx.usun(WYSYLKA_DLA, kluczWysylki); }
                catch (e) { ctx.log('Nie zwolniono rezerwacji dedupu: ' + e.message); }
            }
        }
    }

    ctx.log('Podsumowanie: ' + JSON.stringify(stat));
    return stat;
}

function godzinaWPolsce(data = new Date()) {
    const tekst = new Intl.DateTimeFormat('en-GB', {
        timeZone: STREFA_CZASU,
        hour: '2-digit',
        hour12: false
    }).format(data);
    const godzina = parseInt(tekst, 10);
    // Niektóre implementacje Intl zwracają "24" dla północy.
    return Number.isFinite(godzina) ? godzina % 24 : -1;
}

async function przetworzTesty(ctx, teraz) {
    const zadania = await ctx.lista(PUSH_TESTY);
    const rezerwuj = (id, dane, updateTime) => (typeof ctx.aktualizujWarunkowo === 'function')
        ? ctx.aktualizujWarunkowo(PUSH_TESTY, id, dane, updateTime)
        : ctx.aktualizuj(PUSH_TESTY, id, dane);
    const GRANICA_MS = 15 * 60 * 1000;

    // Zadania zawieszone w 'w toku' przez awarie poprzedniego biegu wracaja do kolejki.
    for (const zadanie of zadania.filter(t => t.status === 'w toku')) {
        const czas = czasMili(zadanie.updatedAt || zadanie.createdAt);
        if (czas && Date.now() - czas < GRANICA_MS) continue;
        try {
            await ctx.aktualizuj(PUSH_TESTY, zadanie.id, { status: 'oczekuje', updatedAt: teraz });
            zadanie.status = 'oczekuje';
            ctx.log('Odzyskano zawieszony test ' + zadanie.id + '.');
        } catch (e) {
            ctx.log('Nie odzyskano testu ' + zadanie.id + ': ' + e.message);
        }
    }

    const oczekujace = zadania.filter(t => t.status === 'oczekuje');
    if (!oczekujace.length) { ctx.log('Kolejka pushTesty: brak zadan oczekujacych.'); return []; }
    const wszystkieTokeny = await ctx.lista(TOKENY);
    const wyniki = [];
    for (const zadanie of oczekujace) {
        const uid = String(zadanie.uid || '');
        const tokeny = wszystkieTokeny.filter(t => t.userId === uid && t.token);
        // Rezerwacja warunkowa (CAS) — dwa biegy nie wysla tego samego testu.
        try {
            await rezerwuj(zadanie.id, { status: 'w toku', updatedAt: teraz }, zadanie.updateTime);
        } catch (e) {
            ctx.log('Test ' + zadanie.id + ' przejety przez inny bieg: ' + e.message);
            continue;
        }
        const stat = { liczbaTokenow: tokeny.length, wyslane: 0, bledy: 0, wygasle: 0, kodBledu: '' };
        for (const wpis of tokeny) {
            try {
                const wynik = await ctx.wyslij(wpis.token, {
                    tytul: 'Test powiadomien SPapp',
                    tresc: String(zadanie.tresc || 'Test powiadomien SPapp').slice(0, 120),
                    watek: 'test'
                });
                if (wynikFcmPoprawny(wynik)) {
                    logFcm(ctx, 'FCM TEST OK', wpis.token, wynik);
                    stat.wyslane++;
                } else {
                    stat.bledy++;
                    stat.kodBledu = 'FCM 2xx bez message_id' + (wynik && wynik.status ? ' (status ' + wynik.status + ')' : '');
                    logFcm(ctx, 'FCM TEST WERYFIKACJA', wpis.token, wynik);
                }
            } catch (e) {
                stat.bledy++;
                stat.kodBledu = String(e && (e.odpowiedz || e.code || e.message) || e).slice(0, 160);
                ctx.log('Błąd testu ' + zadanie.id + ' token=' + maskToken(wpis.token) + ' status='
                    + (e && e.status ? e.status : 'brak') + ': ' + stat.kodBledu);
                if (czyWygasly(e)) {
                    stat.wygasle++;
                    try { await ctx.usun(TOKENY, wpis.id); }
                    catch (err) { ctx.log('Nie usunięto tokenu: ' + err.message); }
                }
            }
        }
        const status = !tokeny.length ? 'brak tokenow' : (stat.wyslane > 0 ? 'wyslano' : 'blad');
        try {
            await ctx.aktualizuj(PUSH_TESTY, zadanie.id, {
                status, updatedAt: teraz,
                liczbaTokenow: String(stat.liczbaTokenow),
                wyslane: String(stat.wyslane),
                bledy: String(stat.bledy),
                wygasle: String(stat.wygasle),
                kodBledu: stat.kodBledu
            });
        } catch (e) {
            ctx.log('Nie zapisano wyniku testu ' + zadanie.id + ': ' + e.message);
        }
        ctx.log('Test ' + zadanie.id + ': ' + JSON.stringify(stat));
        wyniki.push({ id: zadanie.id, status, ...stat });
    }
    return wyniki;
}

async function main() {
    const suchy = process.argv.includes('--dry-run');

    // Tylko harmonogram — ręczny test (workflow_dispatch) i suchobieg wysyłają zawsze.
    if (!suchy && String(process.env.GITHUB_EVENT_NAME || '') === 'schedule') {
        const godzina = godzinaWPolsce();
        if (godzina < GODZINA_OD || godzina >= GODZINA_DO) {
            console.log('Poza oknem 7-23 PL (godzina ' + godzina + ') — pomijam wysyłkę.');
            return;
        }
    }

    if (suchy) {
        console.log('TRYB SUCHOBIEGU — przykładowe dane, żadnych żądań sieciowych.');
        const ctx = utworzKontekstSuchy();
        try { await przetworzTesty(ctx, new Date().toISOString()); }
        catch (e) { console.error('Błąd kolejki pushTesty: ' + (e && e.message ? e.message : e)); }
        await wykonaj(ctx);
        ctx.logi.forEach(linia => console.log(linia));
        return;
    }
    const konto = wczytajKontoSerwisowe();
    const projectId = konto.project_id || process.env.FIREBASE_PROJECT_ID;
    if (!projectId) throw new Error('Brak project_id w koncie serwisowym i FIREBASE_PROJECT_ID');
    const accessToken = await wezTokenDostepu(konto);
    const ctx = utworzKontekstLive(projectId, accessToken);
    try { await przetworzTesty(ctx, new Date().toISOString()); }
    catch (e) { console.error('Błąd kolejki pushTesty: ' + (e && e.message ? e.message : e)); }
    await wykonaj(ctx);
}

if (require.main === module) {
    main().catch(e => {
        console.error('Błąd send-push.js: ' + (e && e.message ? e.message : e));
        process.exitCode = 1;
    });
}

module.exports = { wykonaj, przetworzTesty, utworzKontekstSuchy, utworzKontekstLive, dekodujDokument };
