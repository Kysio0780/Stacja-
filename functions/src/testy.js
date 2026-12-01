'use strict';
// Testy jednostkowe logiki - bez Firebase, bez deployu i bez sekretów.
process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'sp580bol-test';
// Mock transportu FCM: przechwytujemy payload bez kontaktu z Firebase/ADC.
const captured = [];
const modPath = require.resolve('firebase-admin/messaging');
const realMessaging = require.cache[modPath];
require.cache[modPath] = {
    id: modPath, filename: modPath, loaded: true,
    exports: {
        getMessaging: () => ({
            send: async (payload) => { captured.push(payload); return { messageId: 'projects/p/messages/test' }; }
        })
    }
};
const { wyslijDoOdbiorcow, maskToken, TRESC_NOWEJ_MISJI } = require('./logika');

function nowyCtx({ obecnosci = {}, tokeny = {}, wyslij }) {
    const logi = [];
    const rezerwacje = new Set();
    const usunieto = [];
    return {
        logi, rezerwacje, usunieto,
        log: (...a) => logi.push(a.join(' ')),
        getDoc: async (kol, id) => obecnosci[id] || null,
        listaTokenow: async uid => tokeny[uid] || [],
        rezerwuj: async (id) => {
            if (rezerwacje.has(id)) return false;
            rezerwacje.add(id);
            return true;
        },
        usunRezerwacje: async id => { rezerwacje.delete(id); },
        usunToken: async id => { usunieto.push(id); },
        wyslij: wyslij || (async () => ({ messageId: 'projects/p/messages/ok' }))
    };
}

function assert(warunek, opis) {
    if (!warunek) throw new Error('FAIL ' + opis);
    console.log('PASS ' + opis);
}

// Czysta logika progu bezczynności blokady biometrycznej (js/core/czas-blokady.js).
const czasPath = require.resolve('../../js/core/czas-blokady.js');
const { czyMinelaBezczynnosc, prawidlowyProg } = require(czasPath);

function testyCzasuBlokady() {
    const minuta = 60 * 1000;
    assert(czyMinelaBezczynnosc(1000, 1000 + minuta - 1, 1) === false,
        'blokada: 59 s bezczynności nie przekracza progu 1 min');
    assert(czyMinelaBezczynnosc(1000, 1000 + minuta, 1) === true,
        'blokada: 60 s bezczynności przekracza próg 1 min');
    assert(czyMinelaBezczynnosc(1000, 1000 + 3 * minuta - 1, 3) === false,
        'blokada: próg 3 min nie został osiągnięty');
    assert(czyMinelaBezczynnosc(1000, 1000 + 5 * minuta, 5) === true,
        'blokada: próg 5 min został osiągnięty');
    assert(czyMinelaBezczynnosc(1000, 1000 + minuta, 0) === true,
        'blokada: nieprawidłowy próg sprowadza się do 1 min');
    assert(prawidlowyProg(3) === 3 && prawidlowyProg(5) === 5 && prawidlowyProg(99) === 1,
        'blokada: tylko 1/3/5 minut są akceptowane');
    assert(prawidlowyProg(15) === 5,
        'blokada: stary próg 15 min mapuje się na 5');
    assert(czyMinelaBezczynnosc(NaN, Date.now(), 1) === false,
        'blokada: brak znacznika aktywności nie blokuje');
}

(async () => {
    testyCzasuBlokady();
    const ctx = nowyCtx({
        obecnosci: { u1: { aktywny: true, updatedAt: Date.now() } },
        tokeny: {
            u2: [
                { id: 'tok-exp', token: 'wygasly-token-abcdef' },
                { id: 'tok-ok', token: 'dobry-token-abcdef' }
            ]
        },
        wyslij: async token => {
            if (token === 'wygasly-token-abcdef') {
                const e = new Error('messaging/registration-token-not-registered');
                e.code = 'messaging/registration-token-not-registered';
                throw e;
            }
            return { messageId: 'projects/p/messages/' + token.slice(0, 4) };
        }
    });
    const stat = await wyslijDoOdbiorcow(ctx, {
        typ: 'wiadomosc', documentId: 'm1', odbiorcy: ['u1', 'u2', 'u2'],
        tytul: 'Temat', tresc: 'Treść', watek: 'w1'
    });
    assert(stat.odbiorcy === 2, 'odbiorcy unikalni (u1, u2)');
    assert(stat.pominięte === 1, 'pierwszy plan pominięty');
    assert(stat.wyslane === 1 && stat.wygasle === 1 && stat.bledy === 0, 'wysłany jeden, wygasły usunięty');
    assert(ctx.usunieto.includes('tok-exp'), 'wygasły token usunięty z Firestore');
    assert(ctx.rezerwacje.has('m1_u2'), 'dedup zarezerwowany pod kluczem <docId>_<uid>');
    assert(ctx.logi.some(l => l.includes('FCM OK dobr...cdef')), 'message_id w logu, token zamaskowany');
    assert(!ctx.logi.some(l => l.includes('dobry-token-abcdef')), 'surowy token nie trafia do logu');
    assert(maskToken('abc') === '***', 'krótki token maskowany');

    const ponownie = await wyslijDoOdbiorcow(ctx, {
        typ: 'wiadomosc', documentId: 'm1', odbiorcy: ['u2'],
        tytul: 'Temat', tresc: 'Treść', watek: 'w1'
    });
    assert(ponownie.pominięte === 1 && ponownie.wyslane === 0, 'ponowny zapis nie wysyła dwukrotnie');

    const pusty = nowyCtx({ tokeny: {} });
    const stat2 = await wyslijDoOdbiorcow(pusty, {
        typ: 'misja', documentId: 'mis1', odbiorcy: ['u3'], tytul: 'Misja', tresc: 'Zadanie'
    });
    assert(stat2.pominięte === 1 && !pusty.rezerwacje.size, 'brak tokenów zwalnia rezerwację');

    const bezId = nowyCtx({
        tokeny: { u4: [{ id: 't4', token: 'token4' }] },
        wyslij: async () => ({})
    });
    const stat3 = await wyslijDoOdbiorcow(bezId, {
        typ: 'wiadomosc', documentId: 'm2', odbiorcy: ['u4'], tytul: 'T', tresc: 'B'
    });
    assert(stat3.bledy === 1 && bezId.logi.some(l => l.includes('brak message_id')), '2xx bez message_id to błąd');
    assert(bezId.rezerwacje.has('m2_u4') === false, '0 wysłanych zwalnia rezerwację');

    const nieznaleziony = nowyCtx({
        tokeny: { u5: [{ id: 't5', token: 'token5' }] },
        wyslij: async () => { const e = new Error('some unrelated not-found error'); e.code = 'not-found'; throw e; }
    });
    const stat4 = await wyslijDoOdbiorcow(nieznaleziony, {
        typ: 'wiadomosc', documentId: 'm3', odbiorcy: ['u5'], tytul: 'T', tresc: 'B'
    });
    assert(stat4.bledy === 1 && stat4.wygasle === 0 && nieznaleziony.usunieto.length === 0,
        'zwykły not-found nie usuwa tokenu');

    // P1: pierwszy uid wysłany (stat.wyslane > 0), drugi ma token, ale wysyłka
    // zawodzi nietransientnie — rezerwacja DRUGIEGO uid musi zostać zwolniona,
    // a PIERWSZEGO zachowana. Globalny licznik nie może maskować porażki per-uid.
    const mieszany = nowyCtx({
        tokeny: {
            u6: [{ id: 't6', token: 'token6-abcdef' }],
            u7: [{ id: 't7', token: 'token7-abcdef' }]
        },
        wyslij: async token => {
            if (token === 'token7-abcdef') {
                const e = new Error('messaging/internal-error');
                e.code = 'messaging/internal-error';
                throw e;
            }
            return { messageId: 'projects/p/messages/' + token.slice(0, 4) };
        }
    });
    const stat5 = await wyslijDoOdbiorcow(mieszany, {
        typ: 'wiadomosc', documentId: 'm4', odbiorcy: ['u6', 'u7'], tytul: 'T', tresc: 'B'
    });
    assert(stat5.wyslane === 1 && stat5.bledy === 1, 'per-uid: jeden wysłany, drugi błąd');
    assert(mieszany.rezerwacje.has('m4_u6') === true, 'per-uid: rezerwacja wysłanego zachowana');
    assert(mieszany.rezerwacje.has('m4_u7') === false, 'per-uid: rezerwacja nieudanego zwolniona');

    // P0: eksporty z index.js musza miec poprawny handler (2 argumenty onDocumentCreated) i region europe-central2
    const idx = require('./index');
    for (const [nazwa, wzorzec, przyklad] of [
        ['wyslijNowaWiadomosc', 'wiadomosci/{docId}', 'wiadomosci/test1'],
        ['wyslijNowaMisje', 'misje/{docId}', 'misje/test1']
    ]) {
        const fn = idx[nazwa];
        assert(typeof fn === 'function' && typeof fn.run === 'function',
            nazwa + ': eksport i handler.run sa funkcjami');
        assert(Array.isArray(fn.__endpoint && fn.__endpoint.region) && fn.__endpoint.region.includes('europe-central2'),
            nazwa + ': region europe-central2 w endpoint');
        assert(fn.__endpoint && fn.__endpoint.eventTrigger &&
            fn.__endpoint.eventTrigger.eventFilterPathPatterns &&
            fn.__endpoint.eventTrigger.eventFilterPathPatterns.document === wzorzec,
            nazwa + ': wzorzec dokumentu ' + wzorzec);
        await fn({ document: przyklad });
        assert(true, nazwa + ': wywolanie handlera nie rzuca TypeError');
    }

    // Payload FCM: Badge PWA/FCM + smallIcon Android, bez zabronionego notification.icon.
    const { utworzKontekst } = require('./kontekst');
    const ctxFcm = await utworzKontekst({});
    await ctxFcm.wyslij('token-testowy', {
        tytul: 'Tytul testowy', tresc: 'Tresc testowa', watek: 'w1',
        ikona: 'https://kysio0780.github.io/Stacja-/icon-192.png',
        badge: 'https://kysio0780.github.io/Stacja-/notification-icon-192.png'
    });
    if (realMessaging) require.cache[modPath] = realMessaging; else delete require.cache[modPath];
    const payload = captured[0];
    assert(payload.webpush.notification.icon === 'https://kysio0780.github.io/Stacja-/icon-192.png',
        'payload: webpush.notification.icon = icon-192.png');
    assert(payload.webpush.notification.badge === 'https://kysio0780.github.io/Stacja-/notification-icon-192.png',
        'payload: webpush.notification.badge = notification-icon-192.png');
    assert(payload.android.notification.icon === 'ic_stat_notification',
        'payload: android.notification.icon = ic_stat_notification');
    assert(payload.notification.title === 'Tytul testowy' && payload.notification.body === 'Tresc testowa',
        'payload: notification.title/body bez zmian');
    assert(!Object.prototype.hasOwnProperty.call(payload.notification, 'icon'),
        'payload: brak zabronionego notification.icon (FCM v1)');

    // Nowa misja: treść stała, nie zależy od pola zadanie.
    assert(TRESC_NOWEJ_MISJI === 'Masz nowe zadanie', 'treść nowej misji = Masz nowe zadanie');

    // Nowe wyzwalacze powiadomień — eksporty, region i wzorzec dokumentu.
    for (const [nazwa, wzorzec] of [
        ['wyslijZmianeStatusuMisji', 'misje/{docId}'],
        ['wyslijPublikacjeGrafiku', 'grafiki/{miesiac}'],
        ['wyslijNowyMarketing', 'marketing/{docId}'],
        ['wyslijRyzykoStockout', 'raporty_paliwa/{data}']
    ]) {
        const fn = idx[nazwa];
        assert(typeof fn === 'function' && typeof fn.run === 'function',
            nazwa + ': eksport i handler.run sa funkcjami');
        assert(Array.isArray(fn.__endpoint && fn.__endpoint.region) && fn.__endpoint.region.includes('europe-central2'),
            nazwa + ': region europe-central2 w endpoint');
        const trigger = fn.__endpoint && fn.__endpoint.eventTrigger;
        assert(trigger && trigger.eventFilterPathPatterns &&
            trigger.eventFilterPathPatterns.document === wzorzec,
            nazwa + ': wzorzec dokumentu ' + wzorzec);
        await fn.run({ params: {} });
        assert(true, nazwa + ': puste zdarzenie nie rzuca bledu');
    }

    // Realny payload dla nowych handlerów: izolujemy index.js z podmienionymi zależnościami.
    const idxPath = require.resolve('./index');
    const kontekstPath = require.resolve('./kontekst');
    const logikaPath = require.resolve('./logika');
    const zapisaneModuly = {
        index: require.cache[idxPath], kontekst: require.cache[kontekstPath], logika: require.cache[logikaPath]
    };
    const wysylki = [];
    const uzytkownicy = [
        { id: 'admin1', rola: 'admin' },
        { id: 'prac1', rola: 'pracownik' },
        { id: 'prac2', rola: 'pracownik' }
    ];
    delete require.cache[idxPath];
    delete require.cache[kontekstPath];
    delete require.cache[logikaPath];
    require.cache[kontekstPath] = {
        id: kontekstPath, filename: kontekstPath, loaded: true,
        exports: { utworzKontekst: async () => ({
            listaUzytkownikow: async () => uzytkownicy,
            log: () => {}
        }) }
    };
    require.cache[logikaPath] = {
        id: logikaPath, filename: logikaPath, loaded: true,
        exports: { wyslijDoOdbiorcow: async (ctx, opcje) => { wysylki.push(opcje); } }
    };
    const idxIzolowany = require('./index');
    const zdarzenie = (przed, po, params) => ({
        params,
        data: {
            before: { exists: !!przed, data: () => przed },
            after: { exists: !!po, data: () => po }
        }
    });

    await idxIzolowany.wyslijPublikacjeGrafiku.run(zdarzenie(null, { published: true }, { miesiac: '2026-12' }));
    assert(wysylki.length === 1, 'grafik: pierwszy zapis (create) wysyła powiadomienie');
    assert(wysylki[0].tytul === 'Nowy grafik' && String(wysylki[0].tresc).includes('2026-12'),
        'grafik: tytuł i treść z miesiącem');
    assert(JSON.stringify(wysylki[0].odbiorcy) === JSON.stringify(['prac1', 'prac2']),
        'grafik: odbiorcy to pracownicy, bez admina');

    await idxIzolowany.wyslijPublikacjeGrafiku.run(zdarzenie(null, { published: false }, { miesiac: '2026-12' }));
    assert(wysylki.length === 1, 'grafik: wersja robocza bez publikacji nie wysyła');
    await idxIzolowany.wyslijPublikacjeGrafiku.run(zdarzenie({ published: true }, { published: true }, { miesiac: '2026-12' }));
    assert(wysylki.length === 1, 'grafik: ponowny zapis opublikowany nie wysyła');

    await idxIzolowany.wyslijRyzykoStockout.run(zdarzenie(null, {
        data: '2026-12-01',
        paliwa: { p95: { stanOk: false, dostawa: false }, on: { stanOk: true, dostawa: false } }
    }, { data: '2026-12-01' }));
    assert(wysylki.length === 2, 'stockout: pierwszy raport (create) wysyła powiadomienie');
    assert(wysylki[1].tytul === 'Ryzyko Stockout' && String(wysylki[1].tresc).includes('p95')
        && !String(wysylki[1].tresc).includes('on,'),
        'stockout: tytuł i tylko paliwa bez zapasu');
    assert(JSON.stringify(wysylki[1].odbiorcy) === JSON.stringify(['admin1']),
        'stockout: odbiorca to admin');

    await idxIzolowany.wyslijRyzykoStockout.run(zdarzenie(null, {
        data: '2026-12-02',
        paliwa: { p95: { stanOk: true, dostawa: false } }
    }, { data: '2026-12-02' }));
    assert(wysylki.length === 2, 'stockout: zapas OK nie wysyła');

    for (const [sciezka, modul] of Object.entries(zapisaneModuly)) {
        const p = sciezka === 'index' ? idxPath : sciezka === 'kontekst' ? kontekstPath : logikaPath;
        require.cache[p] = modul;
    }

    console.log('QA_FUNCTIONS_OK');
})().catch(e => { console.error(e.message); process.exit(1); });
