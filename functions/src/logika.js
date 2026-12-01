'use strict';
// Czysta logika natychmiastowej wysyłki FCM — bez importów Firebase.
// ctx wstrzykuje operacje na Firestore i FCM, więc moduł testuje się bez deployu.

const MAX_OBECNOSCI_MS = 120000;
const IKONA_DOMYSLNA = 'https://kysio0780.github.io/Stacja-/icon-192.png';
const BADGE_DOMYSLNE = 'https://kysio0780.github.io/Stacja-/notification-icon-192.png';
const BLEDNE_TOKENY = [
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
    'messaging/invalid-argument',
    // Nie usuwamy tokenu przy dowolnym 'not-found' — tylko przy konkretnym
    // komunikacie FCM o nieznalezionym tokenie.
    'requested entity was not found'
];

function maskToken(token) {
    const s = String(token || '');
    return s.length > 8 ? s.slice(0, 4) + '...' + s.slice(-4) : '***';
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

function czyWygasly(e) {
    const tekst = String(e && (e.code || e.message) || e);
    return BLEDNE_TOKENY.some(kod => tekst.includes(kod));
}

function uniq(uids) {
    return [...new Set((uids || []).map(u => String(u || '')).filter(Boolean))];
}

async function wyslijDoOdbiorcow(ctx, opcje) {
    const {
        typ, documentId, odbiorcy, tytul, tresc, watek,
        ikona = IKONA_DOMYSLNA, badge = BADGE_DOMYSLNE, teraz = new Date().toISOString()
    } = opcje;
    const stat = {
        odbiorcy: 0, pominięte: 0, tokeny: 0, wyslane: 0, bledy: 0, wygasle: 0
    };
    const odbiorcyUnikalni = uniq(odbiorcy);
    stat.odbiorcy = odbiorcyUnikalni.length;

    for (const uid of odbiorcyUnikalni) {
        // Licznik per-uid: decyduje o zwolnieniu rezerwacji tego odbiorcy.
        // Globalny stat.wyslane służy tylko do raportu końcowego.
        let wyslaneDlaUid = 0;
        const obecnosc = await ctx.getDoc('pushObecnosc', uid);
        if (obecnosc && obecnosc.aktywny === true
            && Number(czasMili(obecnosc.updatedAt)) > Date.now() - MAX_OBECNOSCI_MS) {
            stat.pominięte++;
            ctx.log('Pominięto ' + uid + ': aplikacja na pierwszym planie');
            continue;
        }

        // Klucz zgodny z send-push.js i js/modules/wiadomosci.js: <docId>_<uid>.
        const kluczDedupu = String(documentId) + '_' + uid;
        const zarezerwowano = await ctx.rezerwuj(kluczDedupu, {
            messageId: String(documentId),
            userId: uid,
            typ: String(typ),
            data: teraz
        });
        if (!zarezerwowano) {
            stat.pominięte++;
            ctx.log('Pominięto ' + uid + ': wysyłka już zapisana');
            continue;
        }

        const tokeny = await ctx.listaTokenow(uid);
        if (!tokeny.length) {
            stat.pominięte++;
            ctx.log('Pominięto ' + uid + ': brak tokenów');
            await ctx.usunRezerwacje(kluczDedupu);
            continue;
        }
        stat.tokeny += tokeny.length;

        const ladunek = {
            tytul: String(tytul || 'Nowa wiadomość').slice(0, 120),
            tresc: String(tresc || '').slice(0, 120) || 'Nowa wiadomość',
            watek: String(watek || kluczDedupu),
            ikona,
            badge
        };

        for (const wpis of tokeny) {
            try {
                const wynik = await ctx.wyslij(wpis.token, ladunek);
                const id = wynik && (wynik.messageId || wynik.name);
                if (!id) {
                    stat.bledy++;
                    ctx.log('FCM WERYFIKACJA ' + maskToken(wpis.token) + ': brak message_id');
                    continue;
                }
                stat.wyslane++;
                wyslaneDlaUid++;
                ctx.log('FCM OK ' + maskToken(wpis.token) + ' message_id=' + id);
            } catch (e) {
                if (czyWygasly(e)) {
                    stat.wygasle++;
                    ctx.log('FCM WYGASŁY ' + maskToken(wpis.token) + ' — usuwam token');
                    await ctx.usunToken(wpis.id);
                } else {
                    stat.bledy++;
                    ctx.log('FCM BŁĄD ' + maskToken(wpis.token) + ': '
                        + String(e && (e.code || e.message) || e).slice(0, 200));
                }
            }
        }
        // Nikt nie otrzymał wiadomości dla tego uid — zwalniamy jego rezerwację.
        if (wyslaneDlaUid === 0) {
            try { await ctx.usunRezerwacje(kluczDedupu); }
            catch (e) { ctx.log('Nie zwolniono rezerwacji ' + kluczDedupu + ': ' + e.message); }
        }
    }
    ctx.log('Podsumowanie ' + String(typ) + '/' + String(documentId) + ': ' + JSON.stringify(stat));
    return stat;
}

// Treść powiadomienia o nowej misji jest stała — nie zależy od treści zadania.
const TRESC_NOWEJ_MISJI = 'Masz nowe zadanie';

module.exports = {
    wyslijDoOdbiorcow, maskToken, czasMili, czyWygasly, TRESC_NOWEJ_MISJI
};
