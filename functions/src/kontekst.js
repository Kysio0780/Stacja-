'use strict';
// Adapter logiki na Firebase Admin SDK — działa tylko po stronie funkcji.

const { FieldValue } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

async function utworzKontekst(db) {
    const messaging = getMessaging();
    return {
        log: (...args) => console.log(args.join(' ')),

        getDoc: async (kolekcja, id) => {
            const snap = await db.collection(kolekcja).doc(String(id)).get();
            return snap.exists ? { id: snap.id, ...snap.data() } : null;
        },

        listaTokenow: async (uid) => {
            const snap = await db.collection('pushTokens').where('userId', '==', String(uid)).get();
            return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => t.token);
        },

        // Id dokumentu uzytkownicy to uid — zgodnie z zapisem w js/modules/auth.js.
        listaUzytkownikow: async () => {
            const snap = await db.collection('uzytkownicy').get();
            return snap.docs.map(d => ({ id: d.id, ...d.data() }));
        },

        // Create-only w transakcji — dwa wyzwalacze nie zapiszą dwóch wysyłek.
        rezerwuj: async (id, dane) => db.runTransaction(async (tx) => {
            const ref = db.collection('pushWysylki').doc(id);
            const istnieje = await tx.get(ref);
            if (istnieje.exists) return false;
            const pola = Object.assign({}, dane, { createdAt: FieldValue.serverTimestamp() });
            tx.set(ref, pola);
            return true;
        }),

        usunRezerwacje: async (id) => {
            await db.collection('pushWysylki').doc(id).delete();
        },

        oznaczPrzypomnienieNotatki: async (notatkaId, klucz) => {
            await db.collection('notatki').doc(String(notatkaId)).update({
                przypomnieniaWyslane: FieldValue.arrayUnion(String(klucz))
            });
        },

        usunToken: async (id) => {
            await db.collection('pushTokens').doc(String(id)).delete();
        },

        wyslij: async (token, ladunek) => {
            const messageId = await messaging.send({
                token,
                notification: { title: ladunek.tytul, body: ladunek.tresc },
                data: { typ: 'push', watek: String(ladunek.watek || '') },
                webpush: {
                    notification: {
                        icon: ladunek.ikona,
                        badge: ladunek.badge
                    }
                },
                android: {
                    notification: {
                        icon: 'ic_stat_notification'
                    }
                }
            });
            return { messageId };
        }
    };
}

module.exports = { utworzKontekst };
