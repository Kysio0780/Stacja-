'use strict';
/**
 * Testy regul Firestore dla TPS.
 * Wymaga emulatora Firestore (Java) — uruchamiaj:
 *   firebase emulators:exec --only firestore "node scripts/test-firestore-rules.js"
 *
 * Wzorzec admina: dokument uzytkownicy/{uid} z polem rola == 'admin'
 * (zgodny z js/modules/auth.js: getDoc(doc(db, "uzytkownicy", user.uid))).
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const RULES_PATH = path.join(ROOT, 'firestore.rules');

function assert(warunek, opis) {
    if (!warunek) {
        console.error('FAIL ' + opis);
        process.exitCode = 1;
        throw new Error(opis);
    }
    console.log('PASS ' + opis);
}

function testyStatyczneZrodla() {
    const zrodlo = fs.readFileSync(RULES_PATH, 'utf8');
    assert(/function\s+jestAdminem\s*\(/.test(zrodlo),
        'rules: istnieje funkcja jestAdminem');
    assert(/uzytkownicy\/\$\(request\.auth\.uid\)/.test(zrodlo)
        && /data\.rola\s*==\s*'admin'/.test(zrodlo),
        'rules: admin = uzytkownicy/{uid}.rola == admin');
    assert(/match\s+\/tpsy\/\{dokument\}/.test(zrodlo),
        'rules: osobny match /tpsy/{dokument}');
    assert(/allow\s+delete:\s*if\s+jestAdminem\s*\(\s*\)\s*;/.test(zrodlo),
        'rules: delete TPS tylko przez jestAdminem()');
    assert(/allow\s+create,\s*update:\s*if\s+zalogowany\s*\(\s*\)\s*;/.test(zrodlo),
        'rules: create/update TPS dla zalogowanych');
    const listaMatch = zrodlo.match(/function\s+kolekcjaAplikacji[\s\S]*?return\s+kolekcja\s+in\s+\[([\s\S]*?)\];/);
    assert(!!listaMatch, 'rules: znaleziono liste kolekcjaAplikacji');
    assert(!/['"]tpsy['"]/.test(listaMatch[1]),
        'rules: tpsy usuniete z ogolnej listy (brak OR na write)');
    assert(/['"]marketing['"]/.test(listaMatch[1]) && /['"]wiadomosci['"]/.test(listaMatch[1]),
        'rules: niepowiazane kolekcje (marketing, wiadomosci) nadal w liscie');
    assert(/match\s+\/pushTokens\//.test(zrodlo) && /match\s+\/pushObecnosc\//.test(zrodlo),
        'rules: reguly push* bez zmian strukturalnych');
}

async function testyEmulatora() {
    let rut;
    try {
        rut = require('@firebase/rules-unit-testing');
    } catch (e) {
        console.log('SKIP emulator: brak @firebase/rules-unit-testing — tylko testy statyczne');
        return { ran: false, reason: 'missing-dep' };
    }

    const { initializeTestEnvironment, assertFails, assertSucceeds } = rut;
    let testEnv;
    try {
        testEnv = await initializeTestEnvironment({
            projectId: 'spapp-rules-test',
            firestore: {
                rules: fs.readFileSync(RULES_PATH, 'utf8'),
                host: '127.0.0.1',
                port: 8080
            }
        });
    } catch (e) {
        console.log('SKIP emulator: ' + (e && e.message ? e.message : e));
        return { ran: false, reason: 'emulator-unavailable' };
    }

    const tpsDoc = { nazwa: 'Jogurt', tps: '2026-12-01', przeceniony: false, komentarz: '' };
    const adminUid = 'admin-uid-1';
    const userUid = 'user-uid-1';

    try {
        await testEnv.clearFirestore();
        await testEnv.withSecurityRulesDisabled(async (ctx) => {
            const db = ctx.firestore();
            await db.doc('uzytkownicy/' + adminUid).set({ imie: 'Admin', rola: 'admin', login: 'admin' });
            await db.doc('uzytkownicy/' + userUid).set({ imie: 'Prac', rola: 'pracownik', login: 'prac' });
            await db.doc('tpsy/seed-1').set(tpsDoc);
            await db.doc('marketing/seed-m1').set({ nazwa: 'Promo', dataOd: '2026-12-01', dataDo: '2026-12-02' });
        });

        const adminDb = testEnv.authenticatedContext(adminUid).firestore();
        const userDb = testEnv.authenticatedContext(userUid).firestore();
        const anonDb = testEnv.unauthenticatedContext().firestore();

        await assertSucceeds(userDb.collection('tpsy').add({ ...tpsDoc, nazwa: 'Nowy' }));
        assert(true, 'emulator: authenticated create TPS allowed');

        await assertSucceeds(userDb.doc('tpsy/seed-1').update({ komentarz: 'ok' }));
        assert(true, 'emulator: authenticated update TPS allowed');

        await assertFails(userDb.doc('tpsy/seed-1').delete());
        assert(true, 'emulator: non-admin delete TPS denied');

        await assertSucceeds(adminDb.doc('tpsy/seed-1').delete());
        assert(true, 'emulator: admin delete TPS allowed');

        await assertSucceeds(userDb.doc('marketing/seed-m1').update({ opis: 'x' }));
        assert(true, 'emulator: unrelated marketing update still allowed for auth user');

        await assertFails(anonDb.collection('tpsy').add(tpsDoc));
        assert(true, 'emulator: unauthenticated create TPS denied');
    } finally {
        if (testEnv) await testEnv.cleanup();
    }
    return { ran: true };
}

(async () => {
    testyStatyczneZrodla();
    const emu = await testyEmulatora();
    if (process.exitCode) {
        console.error('QA_FIRESTORE_RULES_FAIL');
        process.exit(1);
    }
    if (emu.ran) {
        console.log('QA_FIRESTORE_RULES_OK (static+emulator)');
    } else {
        console.log('QA_FIRESTORE_RULES_STATIC_OK (emulator skipped: ' + emu.reason + ')');
    }
})().catch(e => {
    console.error(e);
    console.error('QA_FIRESTORE_RULES_FAIL');
    process.exit(1);
});