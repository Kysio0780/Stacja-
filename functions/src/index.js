'use strict';
// Cloud Functions v2 (Firebase): natychmiastowy FCM po zapisie wiadomości lub misji.
// Żadnych sekretów w kodzie — poświadczenia Admin SDK pochodzą z ADC/Firebase.

const { onDocumentCreated } = require('firebase-functions/v2/firestore');
const { initializeApp, getApps } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const { wyslijDoOdbiorcow } = require('./logika');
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
        tresc: dane.zadanie || 'Masz nowe zadanie.',
        watek: 'misja_' + event.params.docId,
        ikona: IKONA,
        badge: BADGE
    });
});
