'use strict';
// Cloud Functions v2 (Firebase): FCM po zapisie dokumentów i cykliczne przypomnienia.
// Żadnych sekretów w kodzie — poświadczenia Admin SDK pochodzą z ADC/Firebase.

const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

const {
    AdminDataError,
    startAdminDataAnalysis,
    advanceAdminDataJob,
    listAdminDataJobs,
    startAdminDataDelete,
    listAdminDataRecords,
    deleteAdminDataRecord,
    startAdminDataDeleteAll,
    getAdminDataSummary
} = require('./admin-dane');

const { wyslijDoOdbiorcow, TRESC_NOWEJ_MISJI } = require('./logika');
const { przetworzPrzypomnieniaNotatek } = require('./notatki');
const { utworzKontekst } = require('./kontekst');

if (!getApps().length) initializeApp();
const db = getFirestore();

const OPCJE = {
    region: 'europe-central2',
    timeoutSeconds: 60,
    memory: '256MiB'
};
const IKONA = process.env.PUSH_ICON_URL || 'https://kysio0780.github.io/Stacja-/icon-192.png';
const BADGE = process.env.PUSH_BADGE_URL || 'https://kysio0780.github.io/Stacja-/notification-icon-192.png';

exports.wyslijNowaWiadomosc = onDocumentCreated({ document: 'wiadomosci/{docId}', ...OPCJE }, async (event) => {
    const dane = event.data && event.data.data();
    if (!dane) return;
    const ctx = await utworzKontekst(db);
    await wyslijDoOdbiorcow(ctx, {
        typ: 'wiadomosc',
        documentId: event.params.docId,
        odbiorcy: dane.odbiorcyIds || [],
        tytul: dane.temat || dane.nadawca || 'Nowa wiadomość',
        tresc: dane.tresc,
        watek: dane.watekId,
        ikona: IKONA,
        badge: BADGE
    });
});

exports.wyslijNowaMisje = onDocumentCreated({ document: 'misje/{docId}', ...OPCJE }, async (event) => {
    const dane = event.data && event.data.data();
    if (!dane || dane.status && dane.status !== 'nowe') return;
    if (!dane.pracownikId) return;
    const ctx = await utworzKontekst(db);
    await wyslijDoOdbiorcow(ctx, {
        typ: 'misja',
        documentId: event.params.docId,
        odbiorcy: [dane.pracownikId],
        tytul: 'Nowa misja',
        tresc: TRESC_NOWEJ_MISJI,
        watek: 'misja_' + event.params.docId,
        ikona: IKONA,
        badge: BADGE
    });
});

// Zmiana statusu misji — powiadomienie dla admina (niezależnie od tego, kto zmienił).
exports.wyslijZmianeStatusuMisji = onDocumentUpdated({ document: 'misje/{docId}', ...OPCJE }, async (event) => {
    const przed = event.data && event.data.before && event.data.before.data();
    const po = event.data && event.data.after && event.data.after.data();
    if (!przed || !po || przed.status === po.status) return;
    const ctx = await utworzKontekst(db);
    const uzytkownicy = await ctx.listaUzytkownikow();
    const odbiorcy = uzytkownicy.filter(u => u.rola === 'admin').map(u => u.id);
    await wyslijDoOdbiorcow(ctx, {
        typ: 'zmiana_statusu_misji',
        documentId: 'status_' + event.params.docId + '_' + String(po.status || ''),
        odbiorcy,
        tytul: 'Zmiana statusu misji',
        tresc: String(po.zadanie || 'Misja') + ': ' + String(po.status || 'brak statusu'),
        watek: 'misja_' + event.params.docId,
        ikona: IKONA,
        badge: BADGE
    });
});

// Publikacja grafiku — powiadomienie dla wszystkich pracowników.
exports.wyslijPublikacjeGrafiku = onDocumentWritten({ document: 'grafiki/{miesiac}', ...OPCJE }, async (event) => {
    const przed = event.data && event.data.before && event.data.before.exists && event.data.before.data();
    const po = event.data && event.data.after && event.data.after.exists && event.data.after.data();
    if (!po || po.published !== true || (przed && przed.published === true)) return;
    const ctx = await utworzKontekst(db);
    const uzytkownicy = await ctx.listaUzytkownikow();
    const odbiorcy = uzytkownicy.filter(u => u.rola !== 'admin').map(u => u.id);
    const miesiac = event.params.miesiac;
    await wyslijDoOdbiorcow(ctx, {
        typ: 'publikacja_grafiku',
        documentId: 'grafik_' + miesiac,
        odbiorcy,
        tytul: 'Nowy grafik',
        tresc: 'Opublikowano grafik na ' + String(miesiac) + '.',
        watek: 'grafik_' + miesiac,
        ikona: IKONA,
        badge: BADGE
    });
});

// Nowy materiał marketingowy — powiadomienie dla wszystkich pracowników.
exports.wyslijNowyMarketing = onDocumentCreated({ document: 'marketing/{docId}', ...OPCJE }, async (event) => {
    const dane = event.data && event.data.data();
    if (!dane) return;
    const ctx = await utworzKontekst(db);
    const uzytkownicy = await ctx.listaUzytkownikow();
    const odbiorcy = uzytkownicy.filter(u => u.rola !== 'admin').map(u => u.id);
    await wyslijDoOdbiorcow(ctx, {
        typ: 'nowy_marketing',
        documentId: event.params.docId,
        odbiorcy,
        tytul: 'Nowy materiał marketingowy',
        tresc: String(dane.nazwa || 'Nowa promocja'),
        watek: 'marketing_' + event.params.docId,
        ikona: IKONA,
        badge: BADGE
    });
});

// Raport paliw bez zaznaczonego „stan OK" i bez dostawy — ryzyko stockout do admina.
exports.wyslijRyzykoStockout = onDocumentWritten({ document: 'raporty_paliwa/{data}', ...OPCJE }, async (event) => {
    const po = event.data && event.data.after && event.data.after.exists && event.data.after.data();
    if (!po) return;
    const ryzyko = Object.keys(po.paliwa || {}).filter(klucz => {
        const wpis = po.paliwa[klucz] || {};
        return !wpis.stanOk && !wpis.dostawa;
    });
    if (!ryzyko.length) return;
    const ctx = await utworzKontekst(db);
    const uzytkownicy = await ctx.listaUzytkownikow();
    const odbiorcy = uzytkownicy.filter(u => u.rola === 'admin').map(u => u.id);
    await wyslijDoOdbiorcow(ctx, {
        typ: 'ryzyko_stockout',
        documentId: 'stockout_' + String(event.params.data) + '_' + ryzyko.join('_'),
        odbiorcy,
        tytul: 'Ryzyko Stockout',
        tresc: 'Paliwa bez zapasu: ' + ryzyko.join(', '),
        watek: 'raport_paliw_' + String(event.params.data),
        ikona: IKONA,
        badge: BADGE
    });
});

// ==================== NARZĘDZIE ADMINA "DANE" ====================
// Analiza i usuwanie zakresowe przez trwałe zadania (admin_data_jobs).
// Każde wywołanie weryfikuje auth i rolę admina po stronie serwisu.

function adminDataDeps() {
    return { db, usunPole: FieldValue.delete() };
}

function mapujBladAdminData(e) {
    if (e instanceof AdminDataError) return new HttpsError(e.code, e.message);
    throw e;
}

exports.startAdminDataAnalysis = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await startAdminDataAnalysis(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.advanceAdminDataJob = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await advanceAdminDataJob(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.listAdminDataJobs = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await listAdminDataJobs(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.startAdminDataDelete = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await startAdminDataDelete(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.listAdminDataRecords = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await listAdminDataRecords(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.deleteAdminDataRecord = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await deleteAdminDataRecord(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.startAdminDataDeleteAll = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await startAdminDataDeleteAll(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

exports.getAdminDataSummary = onCall({ region: 'europe-central2', ...OPCJE }, async (request) => {
    try {
        return await getAdminDataSummary(request, adminDataDeps());
    } catch (e) {
        throw mapujBladAdminData(e);
    }
});

// Przypomnienia o stałych godzinach 9:00 i 13:00 (Europe/Warsaw) w dniach
// wynikających z wybranych opcji (dni przed terminem notatki). Znaczniki
// wysyłki per data+godzina+opcja zapobiegają dublowaniu, a zrealizowane
// notatki są pomijane (filtr statusu w zapytaniu i w logice wysyłki).
exports.wyslijPrzypomnieniaNotatek = onSchedule({
    schedule: '0 9,13 * * *',
    timeZone: 'Europe/Warsaw',
    ...OPCJE,
    timeoutSeconds: 300
}, async () => {
    const ctx = await utworzKontekst(db);
    const [uzytkownicy, snap] = await Promise.all([
        ctx.listaUzytkownikow(),
        db.collection('notatki').where('status', '==', 'niezrealizowana').get()
    ]);
    const odbiorcy = uzytkownicy.filter(u => u.rola === 'admin').map(u => u.id);
    if (!odbiorcy.length) {
        ctx.log('Pominięto przypomnienia notatek: brak administratorów');
        return;
    }
    const notatki = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    await przetworzPrzypomnieniaNotatek(ctx, notatki, odbiorcy, {
        ikona: IKONA,
        badge: BADGE
    });
});
