'use strict';
// Testy rejestru klasyfikacji dat dla narzędzia admina - bez Firebase, bez deployu.
// TDD: RED -> GREEN. Harness MUSI kończyć się kodem != 0 przy niepowodzeniu testu.

process.env.GCLOUD_PROJECT = process.env.GCLOUD_PROJECT || 'sp580bol-test';

let zaliczone = 0;

// Prosty assert - rzuca wyjątek przy braku warunku
function assert(warunek, opis) {
    if (!warunek) throw new Error('FAIL ' + opis);
    zaliczone++;
    console.log('PASS ' + opis);
}

// Moduł pod testem (bezpieczne require - brak modułu = czytelny błąd testu)
function zaladujAdminDane() {
    const modul = require('./admin-dane');
    if (!modul || !modul._internal) throw new Error('admin-dane nie eksportuje _internal');
    return modul;
}

const adminDane = zaladujAdminDane();
const { _internal } = adminDane;

function warsawDayStartMs(isoDateStr) {
    return _internal.warsawDayStartMs(isoDateStr);
}

function warsawDayEndMs(isoDateStr) {
    return _internal.warsawDayEndMs(isoDateStr);
}

// Wszystkie 35 nazw kolekcji aplikacji: 24 z kolekcjaAplikacji w firestore.rules,
// osobno tpsy, osobno notatki, trzy kolekcje push, plus 6 nowych z logów produkcji.
const OCZEKIWANE_KOLEKCJE = [
    'admin_data_jobs',
    'finanse_budzet',
    'finanse_prognoza',
    'finanse_rozliczenie',
    'grafik',
    'grafik_obrazy',
    'grafiki',
    'liczenie',
    'marketing',
    'misje',
    'notatki',
    'planogramy',
    'plany_miesieczne',
    'potwierdzenia_obecnosci',
    'preferencje_uzytkownika',
    'premia_konfiguracja',
    'premie_dodatkowe',
    'premie_pule',
    'premie_statusy',
    'prosby_o_zmiany',
    'pule_premii',
    'pushObecnosc',
    'pushTesty',
    'pushTokens',
    'pushWysylki',
    'raporty',
    'raporty_liczniki',
    'raporty_operacyjne',
    'raporty_paliwa',
    'sprzedaz',
    'sprzatanie',
    'system_ustawienia',
    'tpsy',
    'uzytkownicy',
    'wiadomosci',
    'zdjecia'
];

function testResolveISOAndTimestampWithinInclusiveWarsawDay() {
    const { resolveAdminDataDate } = adminDane;

    // ISO 2026-12-08T23:30:00+01:00 (zima, Warszawa UTC+1)
    const isoData = { data: '2026-12-08T23:30:00+01:00' };
    const result1 = resolveAdminDataDate('sprzedaz', 'doc1', isoData);
    assert(result1 !== null, 'ISO date resolved');
    assert(result1.kind === 'point', 'kind point');
    const dayStart = warsawDayStartMs('2026-12-08');
    const dayEnd = warsawDayEndMs('2026-12-08');
    assert(result1.startMs >= dayStart && result1.startMs <= dayEnd, 'startMs within 2026-12-08 Warsaw day');
    assert(result1.endMs === result1.startMs, 'endMs === startMs for point date');

    // Odpowiednik Firestore Timestamp (mock { _seconds, _nanoseconds })
    const tsData = { data: { _seconds: 1796769000, _nanoseconds: 0 } }; // 2026-12-08T22:30:00Z
    const result2 = resolveAdminDataDate('sprzedaz', 'doc2', tsData);
    assert(result2 !== null, 'Timestamp resolved');
    assert(result2.kind === 'point', 'kind point for Timestamp');
    assert(result2.startMs >= dayStart && result2.startMs <= dayEnd, 'Timestamp within 2026-12-08 Warsaw day');
}

function testWarsawDSTBoundaryUsesLocalCalendarDays() {
    const { resolveAdminDataDate } = adminDane;

    // 2026-03-29: przejście na czas letni w Warszawie (UTC+1 -> UTC+2)
    const isoData = { data: '2026-03-29T23:30:00+02:00' };
    const result = resolveAdminDataDate('sprzedaz', 'doc1', isoData);
    assert(result !== null, 'DST date resolved');
    const dayStart = warsawDayStartMs('2026-03-29');
    const dayEnd = warsawDayEndMs('2026-03-29');
    assert(result.startMs >= dayStart && result.startMs <= dayEnd, '23:30+02:00 on 2026-03-29 within that Warsaw day');

    // Północ 2026-03-30 (00:00+02:00) NIE należy do 2026-03-29
    const midnightData = { data: '2026-03-30T00:00:00+02:00' };
    const result2 = resolveAdminDataDate('sprzedaz', 'doc2', midnightData);
    assert(result2 !== null, 'midnight resolved');
    assert(result2.startMs > dayEnd, 'midnight 2026-03-30 is after 2026-03-29 day end');
}

function testWarsawDayEndUsesNextWarsawMidnightAcrossDST() {
    // 2026-03-29 ma 23 godziny czasu warszawskiego (przejście na czas letni).
    const dayStart = warsawDayStartMs('2026-03-29');
    const dayEnd = warsawDayEndMs('2026-03-29');
    const nastepnaPolnoc = warsawDayStartMs('2026-03-30');

    assert(dayEnd === nastepnaPolnoc - 1,
        'koniec dnia 2026-03-29 = 1 ms przed północą warszawską 2026-03-30');
    assert(dayEnd !== dayStart + 24 * 3600 * 1000 - 1,
        'koniec dnia 2026-03-29 NIE jest stałymi 24 h od północy');
    assert(dayEnd - dayStart + 1 === 23 * 3600 * 1000,
        'dzień 2026-03-29 trwa 23 godziny czasu warszawskiego');

    // Dzień 2026-10-25 (powrót na czas zimowy) trwa 25 godzin.
    const jesienStart = warsawDayStartMs('2026-10-25');
    const jesienEnd = warsawDayEndMs('2026-10-25');
    assert(jesienEnd === warsawDayStartMs('2026-10-26') - 1,
        'koniec dnia 2026-10-25 = 1 ms przed północą warszawską 2026-10-26');
    assert(jesienEnd - jesienStart + 1 === 25 * 3600 * 1000,
        'dzień 2026-10-25 trwa 25 godzin czasu warszawskiego');

    // Klasyfikacja korzysta z tego samego końca dnia.
    const { classifyAdminDataDocument } = adminDane;
    const klasyfikacja = classifyAdminDataDocument('sprzedaz', 'doc', { data: '2026-03-29' },
        dayStart, dayEnd);
    assert(klasyfikacja.inRange === true && klasyfikacja.deletable === true,
        'dokument z 2026-03-29 jest w zakresie i usuwalny dla dnia DST');
}

function testInvalidBusinessDateIsNotRangeDeletable() {
    const { resolveAdminDataDate, classifyAdminDataDocument } = adminDane;
    const fromMs = warsawDayStartMs('2026-12-01');
    const toMs = warsawDayEndMs('2026-12-31');

    // Nieistniejąca data kalendarzowa w rozpoznanym polu daty biznesowej
    const nieistniejaca = resolveAdminDataDate('sprzedaz', 'doc1', { data: '2026-02-30' });
    assert(nieistniejaca === null, '2026-02-30 nie jest prawidłową datą -> brak daty');
    const k1 = classifyAdminDataDocument('sprzedaz', 'doc1', { data: '2026-02-30' }, fromMs, toMs);
    assert(k1.inRange === false && k1.deletable === false, 'nieistniejąca data nie jest do usunięcia');

    // Tekst niebędący datą
    const smieci = resolveAdminDataDate('sprzedaz', 'doc2', { data: 'brak daty' });
    assert(smieci === null, 'tekst niebędący datą -> brak daty');

    // 31.02 w polskim formacie (sprzątanie) - dzień nie istnieje
    const polski = resolveAdminDataDate('sprzatanie', '2026-12_1-15', {
        półki: { A: { dataSprawdzenia: '31.02.2026' } }
    });
    assert(polski === null, '31.02.2026 odrzucone jako nieistniejąca data');

    const k2 = classifyAdminDataDocument('sprzatanie', '2026-12_1-15', {
        półki: { A: { dataSprawdzenia: '31.02.2026' } }
    }, fromMs, toMs);
    assert(k2.inRange === false && k2.deletable === false &&
        (!k2.nestedTargets || k2.nestedTargets.length === 0),
        'nieistniejąca data półki nie jest celem usunięcia');

    // Pusta i niepoprawna data nie może wpadać w fallback updatedAt
    const zFallbackiem = resolveAdminDataDate('sprzedaz', 'doc3', {
        data: '',
        updatedAt: '2026-12-05T10:00:00Z',
        timestamp: Date.UTC(2026, 11, 5)
    });
    assert(zFallbackiem === null, 'brak pola daty nie spada na updatedAt/timestamp');
}

function testCollectionCatalogIncludesEmptyKnownAndDiscoveredCollections() {
    const { listAdminDataCollections } = adminDane;

    // Katalog zawiera wszystkie 29 znanych kolekcji, także puste w Firestore.
    const katalogPusty = listAdminDataCollections([]);
    assert(Array.isArray(katalogPusty), 'listAdminDataCollections zwraca tablicę');
    assert(katalogPusty.length === OCZEKIWANE_KOLEKCJE.length,
        'katalog pustej bazy ma 29 znanych kolekcji (jest: ' + katalogPusty.length + ')');
    const nazwy = katalogPusty.map(k => k.name);
    assert(JSON.stringify(nazwy) === JSON.stringify([...nazwy].sort()),
        'katalog jest posortowany po nazwie');
    OCZEKIWANE_KOLEKCJE.forEach(nazwa => {
        assert(nazwy.includes(nazwa), 'katalog zawiera ' + nazwa);
    });

    const wgNazwy = new Map(katalogPusty.map(k => [k.name, k]));

    // admin_data_jobs jest chroniona
    assert(wgNazwy.get('admin_data_jobs').protected === true, 'admin_data_jobs oznaczona jako protected');

    // Kolekcje bez potwierdzonej daty biznesowej są nieobsługiwane (fail-closed)
    ['planogramy', 'prosby_o_zmiany', 'system_ustawienia', 'zdjecia',
        'preferencje_uzytkownika', 'uzytkownicy', 'pushTokens', 'pushObecnosc', 'pushWysylki'
    ].forEach(nazwa => {
        assert(wgNazwy.get(nazwa).dateSupported === false,
            nazwa + ' bez potwierdzonej daty -> dateSupported = false');
    });

    // Kolekcje z potwierdzoną datą
    assert(wgNazwy.get('sprzedaz').dateSupported === true, 'sprzedaz ma datę (pole data)');
    assert(wgNazwy.get('grafiki').dateSupported === true, 'grafiki ma datę (ID RRRR-MM)');
    assert(wgNazwy.get('plany_miesieczne').dateSupported === true, 'plany_miesieczne ma datę (ID RRRR-MM)');
    assert(wgNazwy.get('sprzatanie').dateSupported === true, 'sprzatanie ma datę (półki.dataSprawdzenia)');
    assert(wgNazwy.get('marketing').dateSupported === true, 'marketing ma datę (dataOd/dataDo)');

    // Odkryte w Firestore nazwy spoza katalogu są dopisywane jako nieobsługiwane
    const katalogOdkryty = listAdminDataCollections(['planogramy', 'nowa_kolekcja', 'aaa_nowa']);
    const nazwyOdkryte = katalogOdkryty.map(k => k.name);
    assert(nazwyOdkryte.includes('nowa_kolekcja'), 'katalog zawiera odkrytą kolekcję spoza katalogu');
    assert(nazwyOdkryte.filter(n => n === 'planogramy').length === 1,
        'odkryta kolekcja będąca w katalogu nie jest duplikowana');
    const odkryta = katalogOdkryty.find(k => k.name === 'nowa_kolekcja');
    assert(odkryta.dateSupported === false && odkryta.protected === false,
        'nieznana odkryta kolekcja: brak daty i nie protected');
    assert(JSON.stringify(nazwyOdkryte) === JSON.stringify([...nazwyOdkryte].sort()),
        'katalog z odkrytymi kolekcjami pozostaje posortowany');
    assert(nazwyOdkryte.indexOf('aaa_nowa') === 0, 'nowa nazwa trafia w kolejność alfabetyczną');

    // Odkryte wejścia z pustymi/niepoprawnymi nazwami są ignorowane
    const katalogSmieci = listAdminDataCollections([null, '', '   ', 42]);
    assert(katalogSmieci.length === OCZEKIWANE_KOLEKCJE.length,
        'puste/niepoprawne nazwy odkryte nie powiększają katalogu');
}

function testHasDateSupportReadsMetadataAndThresholds() {
    const { hasDateSupport, getDateSupportType } = adminDane;

    assert(hasDateSupport('sprzedaz') === true, 'hasDateSupport(sprzedaz) = true');
    assert(hasDateSupport('grafiki') === true, 'hasDateSupport(grafiki) = true');
    assert(hasDateSupport('planogramy') === false, 'hasDateSupport(planogramy) = false (bez daty)');
    assert(hasDateSupport('nieznana') === false, 'hasDateSupport(nieznana) = false');

    // Typ daty z metadanych, nie z sondowania resolvera pustymi danymi
    assert(getDateSupportType('sprzedaz') === 'point', 'typ sprzedaz = point');
    assert(getDateSupportType('marketing') === 'interval', 'typ marketing = interval');
    assert(getDateSupportType('plany_miesieczne') === 'month', 'typ plany_miesieczne = month');
    assert(getDateSupportType('sprzatanie') === 'nested', 'typ sprzatanie = nested');
    assert(getDateSupportType('planogramy') === 'none', 'typ planogramy = none');
    assert(getDateSupportType('nieznana') === 'none', 'typ nieznanej kolekcji = none');
}

function testNewCollectionsHaveCorrectMetadata() {
    const { hasDateSupport, getDateSupportType, _internal: { KATALOG_KOLEKCJI } } = adminDane;

    // grafik - ID RRRR-MM
    assert(hasDateSupport('grafik') === true, 'hasDateSupport(grafik) = true');
    assert(getDateSupportType('grafik') === 'month', 'typ grafik = month');
    assert(KATALOG_KOLEKCJI.grafik.source === 'ID RRRR-MM', 'grafik source = ID RRRR-MM');

    // grafik_obrazy - bez daty
    assert(hasDateSupport('grafik_obrazy') === false, 'hasDateSupport(grafik_obrazy) = false');
    assert(getDateSupportType('grafik_obrazy') === 'none', 'typ grafik_obrazy = none');

    // premia_konfiguracja - bez daty
    assert(hasDateSupport('premia_konfiguracja') === false, 'hasDateSupport(premia_konfiguracja) = false');
    assert(getDateSupportType('premia_konfiguracja') === 'none', 'typ premia_konfiguracja = none');

    // pule_premii - ID RRRR-MM
    assert(hasDateSupport('pule_premii') === true, 'hasDateSupport(pule_premii) = true');
    assert(getDateSupportType('pule_premii') === 'month', 'typ pule_premii = month');
    assert(KATALOG_KOLEKCJI.pule_premii.source === 'ID RRRR-MM', 'pule_premii source = ID RRRR-MM');

    // pushTesty - bez daty
    assert(hasDateSupport('pushTesty') === false, 'hasDateSupport(pushTesty) = false');
    assert(getDateSupportType('pushTesty') === 'none', 'typ pushTesty = none');

    // raporty - ID YYYY-MM-DD
    assert(hasDateSupport('raporty') === true, 'hasDateSupport(raporty) = true');
    assert(getDateSupportType('raporty') === 'point', 'typ raporty = point');
    assert(KATALOG_KOLEKCJI.raporty.source === 'ID YYYY-MM-DD', 'raporty source = ID YYYY-MM-DD');
}

async function testIsCollectionAllowedKatalogowaNieprotected() {
    const { _internal: { isCollectionAllowed, KATALOG_KOLEKCJI } } = adminDane;
    // Mock db.listCollections()
    const db = {
        listCollections: async () => [{ id: 'sprzedaz' }, { id: 'inny_katalog' }]
    };
    const ok = await isCollectionAllowed('sprzedaz', db);
    assert(ok === true, 'kolekcja w katalogu i nie protected -> allowed');
}

async function testIsCollectionAllowedProtectedZawszeOdrzucone() {
    const { _internal: { isCollectionAllowed, KATALOG_KOLEKCJI } } = adminDane;
    const db = {
        listCollections: async () => [{ id: 'admin_data_jobs' }]
    };
    const ok = await isCollectionAllowed('admin_data_jobs', db);
    assert(ok === false, 'kolekcja protected -> rejected');
}

async function testIsCollectionAllowedNieWKataloguAleIstniejeWFirestore() {
    const { _internal: { isCollectionAllowed, KATALOG_KOLEKCJI } } = adminDane;
    const db = {
        listCollections: async () => [{ id: 'pushTesty' }, { id: 'raporty' }, { id: 'inna_odkryta' }]
    };
    const ok1 = await isCollectionAllowed('pushTesty', db);
    const ok2 = await isCollectionAllowed('raporty', db);
    const ok3 = await isCollectionAllowed('inna_odkryta', db);
    assert(ok1 === true, 'pushTesty w katalogu (bez daty) -> allowed');
    assert(ok2 === true, 'raporty w katalogu (z datą) -> allowed');
    assert(ok3 === true, 'odkryta kolekcja spoza katalogu -> allowed');
}

async function testIsCollectionAllowedNieWKataloguINieIstnieje() {
    const { _internal: { isCollectionAllowed, KATALOG_KOLEKCJI } } = adminDane;
    const db = {
        listCollections: async () => [{ id: 'sprzedaz' }]
    };
    const ok = await isCollectionAllowed('nieistniejaca', db);
    assert(ok === false, 'kolekcja ani w katalogu ani w Firestore -> rejected');
}

function testUnknownOrInvalidDateIsNotRangeDeletable() {
    const { resolveAdminDataDate, classifyAdminDataDocument } = adminDane;

    const data = {
        updatedAt: '2026-12-08T12:00:00Z',
        pushTokens: { data: { token: 'abc' } }
    };
    const result = resolveAdminDataDate('unknown_collection', 'doc1', data);
    assert(result === null, 'unknown collection returns null');

    const fromMs = warsawDayStartMs('2026-12-01');
    const toMs = warsawDayEndMs('2026-12-31');
    const classification = classifyAdminDataDocument('unknown_collection', 'doc1', data, fromMs, toMs);
    assert(classification.inRange === false, 'unknown collection not in range');
    assert(classification.deletable === false, 'unknown collection not deletable');
    assert(classification.nestedTargets === undefined || classification.nestedTargets.length === 0, 'no nested targets');

    // Niepotwierdzona kolekcja z updatedAt nie może być usunięta zakresowo
    const planogram = { updatedAt: '2026-12-05T10:00:00Z', dataUmieszczenia: '2026-12-01T10:00:00Z' };
    assert(resolveAdminDataDate('planogramy', 'półka1', planogram) === null,
        'planogramy bez potwierdzonej daty -> null');
    const kPlanogram = classifyAdminDataDocument('planogramy', 'półka1', planogram, fromMs, toMs);
    assert(kPlanogram.inRange === false && kPlanogram.deletable === false,
        'planogramy nie są usuwalne zakresowo');
}

function testMarketingIntervalOverlapsButPartialOverlapIsNotDeletable() {
    const { resolveAdminDataDate, classifyAdminDataDocument } = adminDane;

    const data = { dataOd: '2026-11-30', dataDo: '2026-12-10' };
    const result = resolveAdminDataDate('marketing', 'doc1', data);
    assert(result !== null, 'marketing interval resolved');
    assert(result.kind === 'interval', 'kind interval');

    const fromMs = warsawDayStartMs('2026-12-01');
    const toMs = warsawDayEndMs('2026-12-05');
    const classification = classifyAdminDataDocument('marketing', 'doc1', data, fromMs, toMs);
    assert(classification.inRange === true, 'interval overlaps range -> inRange true');
    assert(classification.deletable === false, 'partial overlap not deletable');
    assert(classification.nestedTargets === undefined, 'no nested targets for interval');

    // Pełne zawarcie -> usuwalne
    const pelny = classifyAdminDataDocument('marketing', 'doc1', data,
        warsawDayStartMs('2026-11-01'), warsawDayEndMs('2026-12-31'));
    assert(pelny.inRange === true && pelny.deletable === true, 'pełne zawarcie -> deletable');
}

function testMonthlyDocumentIdMatchesSelectedMonth() {
    const { resolveAdminDataDate, classifyAdminDataDocument } = adminDane;

    const data = { someField: 'value' };
    const result = resolveAdminDataDate('plany_miesieczne', '2026-12', data);
    assert(result !== null, 'monthly doc ID resolved');
    assert(result.kind === 'month', 'kind month');

    const fromMs = warsawDayStartMs('2026-12-01');
    const toMs = warsawDayEndMs('2026-12-31');
    const classification = classifyAdminDataDocument('plany_miesieczne', '2026-12', data, fromMs, toMs);
    assert(classification.inRange === true, 'December doc in December range');
    assert(classification.deletable === true, 'fully contained -> deletable');

    const fromMs2 = warsawDayStartMs('2026-11-01');
    const toMs2 = warsawDayEndMs('2026-11-30');
    const classification2 = classifyAdminDataDocument('plany_miesieczne', '2026-12', data, fromMs2, toMs2);
    assert(classification2.inRange === false, 'December doc not in November range');
    assert(classification2.deletable === false, 'not deletable');

    // ID miesiąca w formacie grafiki (RRRR-MM) dla kolekcji grafiki
    const grafik = resolveAdminDataDate('grafiki', '2026-12', {});
    assert(grafik !== null && grafik.kind === 'month', 'grafiki ID RRRR-MM -> month');
}

function testSprzatanieDeletesOnlyMatchingDatedShelves() {
    const { resolveAdminDataDate, classifyAdminDataDocument } = adminDane;

    const data = {
        półki: {
            'A': { dataSprawdzenia: '01.12.2026', czystosc: true },
            'B': { dataSprawdzenia: '08.12.2026', czystosc: true },
            'C': { dataSprawdzenia: '15.12.2026', czystosc: true },
            'D': { czystosc: true }, // brak daty
            'E': { dataSprawdzenia: 'invalid', czystosc: true } // niepoprawna data
        },
        updatedAt: '2026-12-10T12:00:00Z'
    };
    const result = resolveAdminDataDate('sprzatanie', '2026-12_1-15', data);
    assert(result !== null, 'sprzatanie resolved');
    assert(result.kind === 'nested', 'kind nested');

    const fromMs = warsawDayStartMs('2026-12-08');
    const toMs = warsawDayEndMs('2026-12-08');
    const classification = classifyAdminDataDocument('sprzatanie', '2026-12_1-15', data, fromMs, toMs);
    assert(classification.inRange === true, 'has entries in range');
    assert(classification.deletable === true, 'has deletable entries');
    assert(Array.isArray(classification.nestedTargets), 'nestedTargets array');
    assert(classification.nestedTargets.length === 1, 'only one shelf matches 2026-12-08');
    assert(classification.nestedTargets[0] === 'B', 'matched shelf B');

    const keys = classification.nestedTargets;
    assert(!keys.includes('A'), 'A (01.12) not in targets');
    assert(!keys.includes('C'), 'C (15.12) not in targets');
    assert(!keys.includes('D'), 'D (no date) not in targets');
    assert(!keys.includes('E'), 'E (invalid date) not in targets');

    // Reszta dokumentu pozostaje nienaruszona: poza celami zostają pola dokumentu i półki
    assert(Object.keys(data.półki).length === 5, 'pozostałe półki pozostają w dokumencie');
    assert(data.updatedAt === '2026-12-10T12:00:00Z', 'pola dokumentu poza półki pozostają');
    assert(data.półki.A.dataSprawdzenia === '01.12.2026', 'półka A zachowuje własną datę');
    assert(data.półki.D.czystosc === true, 'półka bez daty pozostaje nietknięta');

    // Wielodniowy zakres obejmuje kilka półek
    const wielo = classifyAdminDataDocument('sprzatanie', '2026-12_1-15', data,
        warsawDayStartMs('2026-12-01'), warsawDayEndMs('2026-12-15'));
    assert(wielo.nestedTargets.sort().join(',') === 'A,B,C', 'zakres 1-15.12 obejmuje półki A, B, C');
    assert(!wielo.nestedTargets.includes('D') && !wielo.nestedTargets.includes('E'),
        'zakres wielodniowy nadal nie rusza półek bez daty i z błędną datą');
}

// ==================== TASK 2: MOCK FIRESTORE I POMOCNICZE ====================

/**
 * Minimalny in-memory Firestore dla testów serwisu zadań.
 * dane: { 'kolekcja': { docId: dane }, 'kol/doc/sub': { docId: dane } }
 * opcje: { usunPole (sentinel), bledneUsuniecia(kolekcja, docId) -> boolean }
 */
function utworzMockFirestore(danePoczatkowe, opcje) {
    opcje = opcje || {};
    const dane = JSON.parse(JSON.stringify(danePoczatkowe || {}));
    const odczyty = {};
    const zlicz = sciezka => { odczyty[sciezka] = (odczyty[sciezka] || 0) + 1; };
    const kopia = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
    const usunPole = opcje.usunPole;

    function ustawSciezke(obj, sciezka, wartosc) {
        const czesci = sciezka.split('.');
        let biezacy = obj;
        for (let i = 0; i < czesci.length - 1; i++) {
            if (!biezacy[czesci[i]] || typeof biezacy[czesci[i]] !== 'object') biezacy[czesci[i]] = {};
            biezacy = biezacy[czesci[i]];
        }
        biezacy[czesci[czesci.length - 1]] = wartosc;
    }

    function usunSciezke(obj, sciezka) {
        const czesci = sciezka.split('.');
        let biezacy = obj;
        for (let i = 0; i < czesci.length - 1; i++) {
            const nastepny = biezacy[czesci[i]];
            if (!nastepny || typeof nastepny !== 'object') return;
            biezacy = nastepny;
        }
        delete biezacy[czesci[czesci.length - 1]];
    }

    function docRef(sciezkaDok) {
        const czesci = sciezkaDok.split('/');
        const kol = czesci.slice(0, -1).join('/');
        const id = czesci[czesci.length - 1];
        return {
            id,
            async get() {
                zlicz(kol);
                const d = (dane[kol] || {})[id];
                return { id, exists: d !== undefined, data: () => kopia(d) };
            },
            async set(wart, opt) {
                dane[kol] = dane[kol] || {};
                if (opt && opt.merge) {
                    dane[kol][id] = Object.assign(dane[kol][id] || {}, kopia(wart));
                } else {
                    dane[kol][id] = kopia(wart);
                }
            },
            async update(patch) {
                if (!(dane[kol] || {})[id]) {
                    throw new Error('mock: update nieistniejącego dokumentu ' + kol + '/' + id);
                }
                for (const sciezkaPola of Object.keys(patch)) {
                    if (patch[sciezkaPola] === usunPole) {
                        usunSciezke(dane[kol][id], sciezkaPola);
                    } else {
                        ustawSciezke(dane[kol][id], sciezkaPola, kopia(patch[sciezkaPola]));
                    }
                }
            },
            async delete() {
                if (opcje.bledneUsuniecia && opcje.bledneUsuniecia(kol, id)) {
                    throw new Error('mock: wymuszone niepowodzenie usunięcia ' + kol + '/' + id);
                }
                if (dane[kol]) delete dane[kol][id];
            },
            collection(sub) { return kolekcjaRef(sciezkaDok + '/' + sub); }
        };
    }

    function kolekcjaRef(sciezka) {
        let limitN = null;
        let offsetN = 0;
        let warunek = null;
        const ref = {
            doc(id) { return docRef(sciezka + '/' + id); },
            limit(n) { limitN = n; return ref; },
            offset(n) { offsetN = n; return ref; },
            where(pole, op, wart) { warunek = [pole, op, wart]; return ref; },
            async get() {
                zlicz(sciezka);
                let wpisy = Object.entries(dane[sciezka] || {})
                    .filter(([, d]) => !warunek || d[warunek[0]] === warunek[2])
                    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
                    .map(([id, d]) => ({ id, exists: true, data: () => kopia(d) }));
                wpisy = wpisy.slice(offsetN, limitN === null ? undefined : offsetN + limitN);
                return { docs: wpisy, size: wpisy.length, empty: wpisy.length === 0 };
            },
            count() {
                zlicz(sciezka + '_count');
                const docs = Object.keys(dane[sciezka] || {});
                // Symuluj prawdziwe API: count() -> AggregateQuery (synchroniczne) -> get() -> AggregateQuerySnapshot
                // AggregateQuery jest thenable i ma metodę get()
                const snapshot = {
                    data: () => ({ count: docs.length }),
                    size: docs.length
                };
                return {
                    get: () => snapshot,
                    then: (resolve) => resolve(snapshot)
                };
            }
        };
        return ref;
    }

    return {
        db: {
            collection: kolekcjaRef,
            async listCollections() {
                return Object.keys(dane).filter(k => !k.includes('/')).map(id => ({ id }));
            }
        },
        dane,
        odczyty
    };
}

/** Środowisko testowe serwisu zadań: mock Firestore + wstrzyknięte zależności. */
function utworzSrodowiskoZadan(daneKolekcji, opcjeMoku) {
    const USUN_POLE = { __sentinelUsunPole: true };
    const danePocz = Object.assign({
        uzytkownicy: {
            adminA: { rola: 'admin' },
            adminB: { rola: 'admin' },
            pracownik: { rola: 'pracownik' }
        }
    }, daneKolekcji || {});
    const mock = utworzMockFirestore(danePocz, Object.assign({ usunPole: USUN_POLE }, opcjeMoku || {}));
    let licznikId = 0;
    const deps = {
        db: mock.db,
        usunPole: USUN_POLE,
        rozmiarStrony: 2,
        rozmiarPartii: 2,
        generujId: prefiks => prefiks + '-' + (++licznikId)
    };
    // `dane` to żywa kopia mocka: mutacje testu (role, nowe dokumenty)
    // są widoczne dla serwisu.
    return { deps, mock, dane: mock.dane };
}

function zadanie(uid, daneWe) {
    return { auth: uid ? { uid } : null, data: daneWe || {} };
}

async function zakonczAnalize(deps, jobId) {
    for (let i = 0; i < 50; i++) {
        const wynik = await adminDane.advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
        if (wynik.status !== 'w_trakcie') return wynik;
    }
    throw new Error('analiza nie zakończyła się w limicie kroków');
}

async function zakonczUsuwanie(deps, jobId) {
    for (let i = 0; i < 50; i++) {
        const wynik = await adminDane.advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
        if (wynik.status !== 'w_trakcie') return wynik;
    }
    throw new Error('usuwanie nie zakończyło się w limicie kroków');
}

function policzZadania(dane) {
    return Object.keys(dane.admin_data_jobs || {}).length;
}

function danePodstawowe() {
    return {
        sprzedaz: {
            s1: { data: '2026-12-08' },
            s2: { data: '2026-12-08T10:00:00+01:00' },
            s3: { data: '2026-11-01' }
        },
        tpsy: {
            t1: { tps: '2026-12-08' },
            t2: { tps: '2026-11-01' }
        },
        sprzatanie: {
            '2026-12_1-15': {
                półki: {
                    A: { dataSprawdzenia: '01.12.2026' },
                    B: { dataSprawdzenia: '08.12.2026' }
                }
            }
        }
    };
}

// ==================== TASK 2: TESTY SERWISU ZADAŃ ====================

async function testAnalizaZwracaPodsumowanieKolekcjiIZakres() {
    const { startAdminDataAnalysis } = adminDane;
    const { deps } = utworzSrodowiskoZadan(danePodstawowe());

    const start = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    assert(start && start.jobId, 'startAdminDataAnalysis zwraca jobId');

    const wynik = await zakonczAnalize(deps, start.jobId);
    assert(wynik.status === 'zakonczony', 'analiza kończy się statusem zakonczony');
    assert(wynik.summary && Array.isArray(wynik.summary.collections), 'summary.collections jest tablicą');

    const wgNazwy = new Map(wynik.summary.collections.map(c => [c.name, c]));
    const sprzedaz = wgNazwy.get('sprzedaz');
    assert(sprzedaz.totalDocuments === 3 && sprzedaz.inRangeDocuments === 2 &&
        sprzedaz.outOfRangeDocuments === 1 && sprzedaz.undatedDocuments === 0 &&
        sprzedaz.eligibleDocuments === 2 && sprzedaz.eligibleEntries === 2 &&
        sprzedaz.dateSupport === true && sprzedaz.protected === false,
        'sprzedaz ma komplet liczników zakresu');

    const sprzatanie = wgNazwy.get('sprzatanie');
    assert(sprzatanie.eligibleDocuments === 1 && sprzatanie.eligibleEntries === 2,
        'sprzatanie: 1 dokument, 2 wpisy (półki) w zakresie (eligibleEntries odrębne)');

    const uzytkownicy = wgNazwy.get('uzytkownicy');
    assert(uzytkownicy.dateSupport === false && uzytkownicy.eligibleDocuments === 0 &&
        uzytkownicy.undatedDocuments === 3,
        'uzytkownicy bez daty: wszystkie dokumenty jako bez daty, zero do usunięcia');

    const adminJobs = wgNazwy.get('admin_data_jobs');
    assert(adminJobs.protected === true, 'admin_data_jobs chroniona w podsumowaniu');
    assert(adminJobs.totalDocuments >= 1, 'admin_data_jobs policzona w dokumentach');

    const t = wynik.summary.totals;
    const suma = wynik.summary.collections.reduce((a, c) => a + c.totalDocuments, 0);
    assert(t.totalDocuments === suma, 'totals.totalDocuments = suma po kolekcjach');
    const sumaEligible = wynik.summary.collections.reduce((a, c) => a + c.eligibleDocuments, 0);
    assert(t.eligibleDocuments === sumaEligible, 'totals.eligibleDocuments = suma po kolekcjach');

    // Nie-admin nie uruchamia analizy
    let blad = null;
    try {
        await startAdminDataAnalysis(zadanie('pracownik', { from: '2026-12-01', to: '2026-12-31' }), deps);
    } catch (e) { blad = e; }
    assert(blad && blad.code === 'permission-denied', 'nie-admin nie uruchamia analizy (permission-denied)');

    // Niepoprawny zakres
    blad = null;
    try { await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-31', to: '2026-12-01' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'invalid-argument', 'odwrócony zakres -> invalid-argument');
    blad = null;
    try { await startAdminDataAnalysis(zadanie('adminA', { from: '2026-02-30', to: '2026-12-31' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'invalid-argument', 'nieistniejąca data zakresu -> invalid-argument');
}

async function testAdminRoleIsRecheckedBeforeEveryJobStep() {
    const { startAdminDataAnalysis, advanceAdminDataJob, startAdminDataDelete } = adminDane;
    const { deps, mock, dane } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);

    // Brak uwierzytelnienia: zero odczytów kolekcji danych
    let blad = null;
    try { await advanceAdminDataJob(zadanie(null, { jobId }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'unauthenticated', 'advance bez auth -> unauthenticated');
    assert(!mock.odczyty['sprzedaz'], 'brak auth: zero odczytów sprzedaz');

    // Rola odebrana między krokami
    dane.uzytkownicy.adminA.rola = 'pracownik';
    blad = null;
    try { await advanceAdminDataJob(zadanie('adminA', { jobId }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'permission-denied', 'advance po odebraniu roli -> permission-denied');
    const poOdrzuceniu = dane.admin_data_jobs[jobId];
    assert(poOdrzuceniu.kursor.idx === 0 && poOdrzuceniu.kursor.offset === 0,
        'kursor zadania nie ruszył się po odrzuceniu roli');
    assert(!mock.odczyty['sprzedaz'], 'odebrana rola: zero odczytów sprzedaz');

    // Przywrócona rola -> krok działa
    dane.uzytkownicy.adminA.rola = 'admin';
    const wynik = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(wynik.status === 'w_trakcie' || wynik.status === 'zakonczony', 'advance z rolą przetwarza krok');

    // Podgląd ukończony, rola odebrana przed krokiem usuwania
    dane.uzytkownicy.adminA.rola = 'admin';
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);
    const { jobId: usuniecieId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);
    dane.uzytkownicy.adminA.rola = 'pracownik';
    blad = null;
    try { await advanceAdminDataJob(zadanie('adminA', { jobId: usuniecieId }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'permission-denied', 'krok usuwania po odebraniu roli -> permission-denied');
    assert(dane.sprzedaz.s1 !== undefined && dane.sprzedaz.s2 !== undefined,
        'żaden dokument nie został usunięty po odebraniu roli');

    blad = null;
    try {
        await startAdminDataDelete(zadanie('adminA', {
            previewJobId: podgladId,
            collectionNames: ['sprzedaz'],
            confirmation: { reviewed: true, irreversible: true }
        }), deps);
    } catch (e) { blad = e; }
    assert(blad && blad.code === 'permission-denied', 'start usuwania bez roli -> permission-denied');
}

async function testJobsAreBoundToTheirCreatingAdmin() {
    const { startAdminDataAnalysis, advanceAdminDataJob, listAdminDataJobs, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, jobId);

    const listaB = await listAdminDataJobs(zadanie('adminB'), deps);
    assert(Array.isArray(listaB.jobs) && listaB.jobs.length === 0,
        'listAdminDataJobs innego admina nie pokazuje cudzego zadania');
    const listaA = await listAdminDataJobs(zadanie('adminA'), deps);
    assert(listaA.jobs.some(j => j.jobId === jobId), 'właściciel widzi swoje zadanie');

    let blad = null;
    try { await advanceAdminDataJob(zadanie('adminB', { jobId }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'permission-denied', 'cudze zadanie nie może być wznowione');

    blad = null;
    try {
        await startAdminDataDelete(zadanie('adminB', {
            previewJobId: jobId,
            collectionNames: ['sprzedaz'],
            confirmation: { reviewed: true, irreversible: true }
        }), deps);
    } catch (e) { blad = e; }
    assert(blad && blad.code === 'permission-denied', 'cudzy podgląd nie może być użyty do usuwania');

    blad = null;
    try { await advanceAdminDataJob(zadanie('adminA', { jobId: 'nie-ma-takiego' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'not-found', 'nieistniejące zadanie -> not-found');

    assert(policzZadania(dane) === 1, 'powstało tylko zadanie podglądu adminA');
}

async function testChangedPreviewSnapshotAbortsBeforeFirstDelete() {
    const { startAdminDataAnalysis, advanceAdminDataJob, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);

    // Zmiana bazy po podglądzie: nowy kandydat w zakresie
    dane.sprzedaz.s5 = { data: '2026-12-08' };

    const { jobId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);

    let blad = null;
    try { await advanceAdminDataJob(zadanie('adminA', { jobId }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'failed-precondition', 'zmiana kandydatów -> failed-precondition');
    assert(dane.sprzedaz.s1 !== undefined && dane.sprzedaz.s2 !== undefined,
        'zero usunięć przy zmienionym podglądzie');
    assert(dane.admin_data_jobs[jobId].usuniete === 0, 'usuniete = 0 po przerwaniu');
    assert(dane.admin_data_jobs[jobId].status === 'wymaga_ponownego_podgladu',
        'status zadania: wymaga_ponownego_podgladu');

    // Zmiana istniejącego kandydata (dokument już nie kwalifikuje się) też przerywa
    dane.sprzedaz.s5 = undefined;
    delete dane.sprzedaz.s5;
    dane.sprzedaz.s1.data = '2026-11-01'; // kandydat przestał być w zakresie
    const { jobId: jobId2 } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);
    blad = null;
    try { await advanceAdminDataJob(zadanie('adminA', { jobId: jobId2 }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'failed-precondition', 'kandydat poza zakresem -> failed-precondition');
    assert(dane.sprzedaz.s1 !== undefined, 'zero usunięć gdy kandydat zmienił datę');
}

async function testResumeProcessesOnlySnapshotIdsAndIsIdempotent() {
    const { startAdminDataAnalysis, advanceAdminDataJob, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    dane.sprzedaz.s4 = { data: '2026-12-09' }; // trzeci kandydat
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);

    const { jobId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);

    // Preflight: re-scan sin eliminaciones
    const krok0 = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(krok0.status === 'w_trakcie' && krok0.usuniete === 0, 'preflight nie usuwa');
    assert(dane.sprzedaz.s1 !== undefined, 'preflight pozostawia dane nietknięte');

    // Partia 1 (rozmiar 2): s1, s2
    const krok1 = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(krok1.usuniete === 2, 'pierwsza partia usuwa 2 dokumenty');
    assert(dane.sprzedaz.s1 === undefined && dane.sprzedaz.s2 === undefined, 's1 i s2 usunięte');
    assert(dane.sprzedaz.s4 !== undefined && dane.sprzedaz.s3 !== undefined, 'reszta nietknięta po partii 1');

    // Wznowienie: tylko pozostałe ID z podglądu (s4)
    const krok2 = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(krok2.status === 'zakonczony', 'wznowienie kończy zadanie');
    assert(krok2.usuniete === 3, 'łącznie usunięte 3 dokumenty z podglądu');
    assert(dane.sprzedaz.s4 === undefined, 's4 usunięte we wznowieniu');
    assert(dane.sprzedaz.s3 !== undefined, 'dokument poza zakresem przetrwał');
    assert(dane.tpsy.t1 !== undefined && dane.tpsy.t2 !== undefined,
        'niewybrane kolekcje przetrwały');

    // Idempotencja: kolejne wywołanie po zakończeniu nic nie zmienia
    const krok3 = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(krok3.status === 'zakonczony' && krok3.usuniete === 3, 'advance po zakończeniu jest no-op');
}

async function testRangeDeleteCannotTargetUnsupportedOrInternalCollections() {
    const { startAdminDataAnalysis, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    dane.nieznana_kolekcja = { n1: { cokolwiek: 1 } }; // odkryta, bez daty
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);

    const potwierdzenie = { reviewed: true, irreversible: true };
    const proby = [
        ['uzytkownicy'],
        ['admin_data_jobs'],
        ['nieznana_kolekcja'],
        [],
        ['sprzedaz', 'uzytkownicy']
    ];
    const przed = policzZadania(dane);
    for (const kolekcje of proby) {
        let blad = null;
        try {
            await startAdminDataDelete(zadanie('adminA', { previewJobId: podgladId, collectionNames: kolekcje, confirmation: potwierdzenie }), deps);
        } catch (e) { blad = e; }
        assert(blad && (blad.code === 'failed-precondition' || blad.code === 'invalid-argument'),
            'odrzucone cele: ' + JSON.stringify(kolekcje));
    }
    assert(policzZadania(dane) === przed, 'żadne zadanie usuwania nie powstało');

    // Wymagane oba potwierdzenia
    const probaPotwierdzen = [
        null,
        { reviewed: true },
        { irreversible: true },
        { reviewed: false, irreversible: true }
    ];
    for (const potw of probaPotwierdzen) {
        let blad = null;
        try {
            await startAdminDataDelete(zadanie('adminA', { previewJobId: podgladId, collectionNames: ['sprzedaz'], confirmation: potw }), deps);
        } catch (e) { blad = e; }
        assert(blad && (blad.code === 'failed-precondition' || blad.code === 'invalid-argument'),
            'niepełne potwierdzenie odrzucone: ' + JSON.stringify(potw));
    }
    assert(policzZadania(dane) === przed, 'brak zadań po odrzuconych potwierdzeniach');
}

async function testRangeDeleteTargetsOnlySelectedCollectionsAndPreviewIds() {
    const { startAdminDataAnalysis, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);

    const { jobId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);

    const cele = Object.values(dane['admin_data_jobs/' + jobId + '/cele'] || {});
    assert(cele.length === 2, 'zadanie usuwania ma 2 cele z podglądu');
    assert(cele.every(c => c.kolekcja === 'sprzedaz'), 'cele tylko z wybranej kolekcji');
    assert(cele.every(c => c.dokumentId === 's1' || c.dokumentId === 's2'), 'cele to dokładnie s1 i s2');

    const wynik = await zakonczUsuwanie(deps, jobId);
    assert(wynik.status === 'zakonczony' && wynik.usuniete === 2, 'usuwanie kończy się sukcesem (2 dokumenty)');
    assert(dane.sprzedaz.s1 === undefined && dane.sprzedaz.s2 === undefined, 's1 i s2 usunięte');
    assert(dane.sprzedaz.s3 !== undefined, 'dokument poza zakresem pozostał');
    assert(dane.tpsy.t1 !== undefined, 'dokument niewybranej kolekcji pozostał');
    assert(dane.sprzatanie['2026-12_1-15'] !== undefined, 'niewybrane sprzatanie pozostało');
    assert(dane.uzytkownicy.adminA !== undefined, 'uzytkownicy pozostały');
}

async function testPartialFailurePersistsProgressAndReturnsFailure() {
    const { startAdminDataAnalysis, advanceAdminDataJob, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe(), {
        bledneUsuniecia: (kol, id) => kol === 'sprzedaz' && id === 's2'
    });
    dane.sprzedaz.s4 = { data: '2026-12-09' };
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);

    const { jobId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);

    // Preflight: re-scan sin eliminaciones
    const preflight = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(preflight.status === 'w_trakcie' && preflight.usuniete === 0, 'preflight nie usuwa');

    // Partia 1: s1 OK, s2 -> wymuszony błąd
    const wynik = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(wynik.status === 'niepowodzenie', 'niepowodzenie partii zwraca jawną porażkę');
    assert(typeof wynik.blad === 'string' && wynik.blad.length > 0, 'wynik zawiera opis błędu');
    assert(wynik.usuniete === 1, 'wynik raportuje liczbę już usuniętych (1)');
    assert(dane.admin_data_jobs[jobId].status === 'niepowodzenie', 'status niepowodzenia utrwalony');
    assert(dane.admin_data_jobs[jobId].usuniete === 1, 'liczba usuniętych utrwalona w zadaniu');
    assert(dane.sprzedaz.s1 === undefined, 's1 usunięte przed błędem');
    assert(dane.sprzedaz.s2 !== undefined && dane.sprzedaz.s4 !== undefined, 's2 i s4 pozostały');
}

async function testCandidateDeletedAfterPreviewIsSkippedOnResume() {
    // Luka pokrycia wskazana przez QA: dokument-usunięty z bazy po podglądzie
    // nie może wywracać zadania — ma zostać pominięty (idempotentnie).
    const { startAdminDataAnalysis, advanceAdminDataJob, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    await zakonczAnalize(deps, podgladId);

    const { jobId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzedaz'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);

    // Kandydat s2 znika z bazy już po zatwierdzeniu podglądu.
    delete dane.sprzedaz.s2;

    const preflight = await advanceAdminDataJob(zadanie('adminA', { jobId }), deps);
    assert(preflight.status === 'w_trakcie', 'preflight przechodzi po zniknięciu kandydata (pominięcie)');
    const wynik = await zakonczUsuwanie(deps, jobId);
    assert(wynik.status === 'zakonczony', 'zadanie kończy się mimo zniknięcia jednego kandydata');
    assert(wynik.usuniete === 1, 'usunięty tylko istniejący kandydat (1), nie 2');
    assert(dane.sprzedaz.s1 === undefined, 's1 usunięte');
    assert(dane.sprzedaz.s3 !== undefined, 'dokument poza zakresem pozostał');
}

async function testNestedEntryRemovedAfterPreviewAborts() {
    // Luka pokrycia wskazana przez QA: zniknięcie wpisu zagnieżdżonego (półki)
    // przy zachowanym celu "wpisy" musi przerwać zadanie bez mutacji.
    const { startAdminDataAnalysis, advanceAdminDataJob, startAdminDataDelete } = adminDane;
    const { deps, dane } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId: podgladId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-15' }), deps);
    await zakonczAnalize(deps, podgladId);

    const { jobId } = await startAdminDataDelete(zadanie('adminA', {
        previewJobId: podgladId,
        collectionNames: ['sprzatanie'],
        confirmation: { reviewed: true, irreversible: true }
    }), deps);
    assert(dane.admin_data_jobs[jobId].liczbaCeli === 1, 'cel to jeden dokument sprzątania');

    // Po podglądzie znika wpis półki B (zostaje A w zakresie).
    delete dane.sprzatanie['2026-12_1-15'].półki.B;

    let blad = null;
    try { await advanceAdminDataJob(zadanie('adminA', { jobId }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'failed-precondition',
        'zniknięty wpis zagnieżdżony -> failed-precondition');
    assert(dane.admin_data_jobs[jobId].status === 'wymaga_ponownego_podgladu',
        'status: wymaga_ponownego_podgladu');
    assert(dane.sprzatanie['2026-12_1-15'].półki.A !== undefined,
        'pozostały wpis półki A nie został usunięty');
}

async function testListAdminDataJobsNormalizesKolekcjeToStrings() {
    const { startAdminDataAnalysis, listAdminDataJobs } = adminDane;
    const { deps } = utworzSrodowiskoZadan(danePodstawowe());
    const { jobId } = await startAdminDataAnalysis(zadanie('adminA', { from: '2026-12-01', to: '2026-12-31' }), deps);
    const lista = await listAdminDataJobs(zadanie('adminA'), deps);
    assert(lista.jobs.some(j => j.jobId === jobId), 'właściciel widzi swoje zadanie');
    const j = lista.jobs.find(x => x.jobId === jobId);
    assert(Array.isArray(j.kolekcje), 'kolekcje to tablica');
    assert(j.kolekcje.length > 0, 'kolekcje niepusta');
    assert(j.kolekcje.every(n => typeof n === 'string'), 'kolekcje to nazwy stringowe');
    assert(j.kolekcje.includes('sprzedaz') || j.kolekcje.includes('tpsy'), 'zawiera nazwy kolekcji');
}

async function testListAdminDataRecordsRejectsProtectedCollection() {
    const { listAdminDataRecords } = adminDane;
    const { deps } = utworzSrodowiskoZadan(danePodstawowe());
    let blad = null;
    try { await listAdminDataRecords(zadanie('adminA', { collection: 'admin_data_jobs' }), deps); } catch (e) { blad = e; }
    // Nowa walidacja: zamiast 'permission-denied' rzuca 'invalid-argument' z komunikatem 'Nieznana lub niedozwolona kolekcja'
    assert(blad && blad.code === 'invalid-argument', 'admin_data_jobs -> invalid-argument (protected odrzucana)');
    assert(blad && blad.message.includes('Nieznana lub niedozwolona'), 'komunikat o niedozwolonej kolekcji');
}

async function testStartAdminDataDeleteAllRequiresTypedNameMatch() {
    const { startAdminDataDeleteAll } = adminDane;
    const { deps } = utworzSrodowiskoZadan(danePodstawowe());
    let blad = null;
    try { await startAdminDataDeleteAll(zadanie('adminA', { collection: 'uzytkownicy', typedName: 'inne' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'invalid-argument', 'typedName != collection -> invalid-argument');
}


async function testListAdminDataRecordsPaginatesWithoutDuplicates() {
    const { listAdminDataRecords } = adminDane;
    const { deps } = utworzSrodowiskoZadan({ pushTokens: { r1: {}, r2: {}, r3: {}, r4: {}, r5: {} } });
    const pierwsza = await listAdminDataRecords(zadanie('adminA', { collection: 'pushTokens', pageSize: 2 }), deps);
    assert(pierwsza.records.map(r => r.id).join(',') === 'r1,r2', 'pierwsza strona ma r1,r2');
    assert(pierwsza.nextCursor === 'r2', 'nextCursor to r2');
    const druga = await listAdminDataRecords(zadanie('adminA', { collection: 'pushTokens', pageSize: 2, cursor: 'r2' }), deps);
    assert(druga.records.map(r => r.id).join(',') === 'r3,r4', 'druga strona ma r3,r4 (bez duplikatów)');
    assert(druga.nextCursor === 'r4', 'nextCursor to r4');
    const trzecia = await listAdminDataRecords(zadanie('adminA', { collection: 'pushTokens', pageSize: 2, cursor: 'r4' }), deps);
    assert(trzecia.records.map(r => r.id).join(',') === 'r5', 'trzecia strona ma r5');
    assert(trzecia.nextCursor === null, 'ostatnia strona -> nextCursor null');
}

async function testStartAdminDataDeleteAllDopuszczDaneZDatą() {
    const { startAdminDataDeleteAll, advanceAdminDataJob } = adminDane;
    const { deps, mock } = utworzSrodowiskoZadan(danePodstawowe());
    const start = await startAdminDataDeleteAll(zadanie('adminA', { collection: 'sprzedaz', typedName: 'sprzedaz' }), deps);
    assert(start && typeof start.jobId === 'string', 'sprzedaz (z datą) -> start zwraca jobId');
    let wynik = null;
    for (let i = 0; i < 50; i++) {
        wynik = await advanceAdminDataJob(zadanie('adminA', { jobId: start.jobId }), deps);
        if (wynik.status !== 'w_trakcie') break;
    }
    assert(wynik && wynik.status === 'zakonczony', 'zadanie zakończone');
    assert(mock.dane.sprzedaz.s1 === undefined && mock.dane.sprzedaz.s2 === undefined && mock.dane.sprzedaz.s3 === undefined, 'dokumenty sprzedaz usunięte');
}

async function testDeleteAdminDataRecordUsuniaJednoDokumentIAudytujeWpis() {
    const { deleteAdminDataRecord } = adminDane;
    const { deps, mock } = utworzSrodowiskoZadan({ pushTokens: { p1: {}, p2: {} } });
    const wynik = await deleteAdminDataRecord(zadanie('adminA', { collection: 'pushTokens', documentId: 'p1' }), deps);
    assert(wynik && wynik.ok === true, 'deleteAdminDataRecord zwraca ok');
    assert(mock.dane.pushTokens.p1 === undefined, 'dokument p1 usunięty');
    assert(mock.dane.pushTokens.p2 !== undefined, 'dokument p2 pozostał');
    const wpisy = Object.values(mock.dane.admin_data_jobs || {}).filter(w => w.typ === 'usuniecie_rekordu');
    assert(wpisy.length === 1, 'jeden wpis audytowy typ usuniecie_rekordu');
    assert(wpisy[0] && wpisy[0].dokumentId === 'p1' && wpisy[0].kolekcja === 'pushTokens', 'wpis zawiera kolekcję i ID');
    assert(wpisy[0] && wpisy[0].status === 'zakonczony', 'wpis status zakonczony');
}

async function testStartAdminDataDeleteAllZakładaZadanieIUsuwaDokumenty() {
    const { startAdminDataDeleteAll, advanceAdminDataJob } = adminDane;
    const { deps, mock } = utworzSrodowiskoZadan({ pushTokens: { p1: {}, p2: {} } });
    const start = await startAdminDataDeleteAll(zadanie('adminA', { collection: 'pushTokens', typedName: 'pushTokens' }), deps);
    assert(start && typeof start.jobId === 'string', 'startAdminDataDeleteAll zwraca jobId');
    let wynik = null;
    for (let i = 0; i < 50; i++) {
        wynik = await advanceAdminDataJob(zadanie('adminA', { jobId: start.jobId }), deps);
        if (wynik.status !== 'w_trakcie') break;
    }
    assert(wynik && wynik.status === 'zakonczony', 'zadanie zakończone');
    assert(wynik && wynik.usuniete === 2, 'usunięto 2 dokumenty');
    assert(mock.dane.pushTokens.p1 === undefined && mock.dane.pushTokens.p2 === undefined, 'dokumenty usunięte');
}

async function testStartAdminDataDeleteAllZawieraNiepowodzenieGdyJedenDokumentNieUsunie() {
    const { startAdminDataDeleteAll, advanceAdminDataJob } = adminDane;
    const { deps, mock } = utworzSrodowiskoZadan({ pushTokens: { p1: {}, p2: {} } }, {
        bledneUsuniecia: (kol, id) => kol === 'pushTokens' && id === 'p2'
    });
    const start = await startAdminDataDeleteAll(zadanie('adminA', { collection: 'pushTokens', typedName: 'pushTokens' }), deps);
    let wynik = null;
    for (let i = 0; i < 50; i++) {
        wynik = await advanceAdminDataJob(zadanie('adminA', { jobId: start.jobId }), deps);
        if (wynik.status !== 'w_trakcie') break;
    }
    assert(wynik && wynik.status === 'niepowodzenie', 'status niepowodzenie');
    assert(wynik && wynik.usuniete === 1, 'usunięto 1 z 2');
    assert(mock.dane.pushTokens.p1 === undefined, 'p1 usunięty');
    assert(mock.dane.pushTokens.p2 !== undefined, 'p2 pozostał');
}


async function testGetAdminDataSummaryZwracaWszystkieKolekcjeZBlycami() {
    const { getAdminDataSummary } = adminDane;
    const { deps } = utworzSrodowiskoZadan(danePodstawowe());
    const wynik = await getAdminDataSummary(zadanie('adminA'), deps);
    assert(Array.isArray(wynik.collections), 'zwraca listę kolekcji');
    assert(wynik.total > 0, 'total > 0');
    const ajd = wynik.collections.find(c => c.name === 'admin_data_jobs');
    assert(ajd && ajd.protected === true, 'admin_data_jobs chroniona');
    const sprzedaz = wynik.collections.find(c => c.name === 'sprzedaz');
    assert(sprzedaz && sprzedaz.count === 3, 'sprzedaz ma 3 dokumenty');
    const nazwy = wynik.collections.map(c => c.name);
    assert(JSON.stringify(nazwy) === JSON.stringify([...nazwy].sort()), 'posortowane po nazwie');
    wynik.collections.forEach(c => {
        assert(typeof c.count === 'number', 'count to liczba dla ' + c.name);
        assert(typeof c.dateSupport === 'boolean', 'dateSupport to boolean dla ' + c.name);
        assert(typeof c.protected === 'boolean', 'protected to boolean dla ' + c.name);
    });
}

async function testZliczDokumentyUzywaCountZSDK() {
    // Test regresyjny: zliczDokumenty musi czytać snap.data().count (SDK), nie snap.data().size
    // Na starym kodzie (snap.data().size) ten test by był CZERWONY, bo mock zwraca { count: N }
    const { deps, mock } = utworzSrodowiskoZadan({
        test_count: { a: {}, b: {}, c: {} } // 3 dokumenty
    });
    const { zliczDokumenty } = adminDane._internal;
    const count = await zliczDokumenty(deps.db.collection('test_count'));
    assert(count === 3, 'zliczDokumenty zwraca 3 (odczytane z count)');
    // Sprawdzamy, że mock.count() został wywołany
    assert(mock.odczyty['test_count_count'] === 1, 'mock.count() został wywołany raz');
    // Regresja: stary kod (snap.data().size) rzuca błąd i fallback do paginacji -> test_count by był odczytany
    assert(!mock.odczyty['test_count'], 'nie było fallbacku do paginacji (test_count nieodczytane)');
}

async function testZliczDokumentyFallbackGdyCountRzucaBlad() {
    // Fallback do paginacji gdy count() rzuca błąd
    const { deps, mock } = utworzSrodowiskoZadan({
        test_fallback: { x: {}, y: {} }
    });
    // Nadpisujemy count() żeby rzuciło błąd
    const origCol = deps.db.collection;
    deps.db.collection = function(name) {
        const ref = origCol(name);
        const origCount = ref.count;
        ref.count = async () => { throw new Error('count niedostępne'); };
        return ref;
    };
    const { zliczDokumenty } = adminDane._internal;
    const count = await zliczDokumenty(deps.db.collection('test_fallback'));
    assert(count === 2, 'fallback paginacja zwraca 2');
}

async function testZliczDokumentyEmptyDataObject() {
    // Pusty obiekt data() -> fallback do snap.size (nie paginacji)
    const { deps, mock } = utworzSrodowiskoZadan({
        test_empty: { a: {}, b: {}, c: {} }
    });
    // Nadpisujemy count() żeby zwracało pusty obiekt
    const origCol = deps.db.collection;
    deps.db.collection = function(name) {
        const ref = origCol(name);
        ref.count = async () => ({
            data: () => ({}), // pusty obiekt
            size: 3
        });
        return ref;
    };
    const { zliczDokumenty } = adminDane._internal;
    const count = await zliczDokumenty(deps.db.collection('test_empty'));
    assert(count === 3, 'pusty data() -> snap.size zwraca 3');
    assert(!mock.odczyty['test_empty'], 'nie było fallbacku do paginacji (użyto snap.size)');
}

async function testZliczDokumentyUnknownAlias() {
    // Nieznany alias w data() -> pierwsza skończona liczba
    const { deps, mock } = utworzSrodowiskoZadan({
        test_alias: { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, g: {} }
    });
    const origCol = deps.db.collection;
    deps.db.collection = function(name) {
        const ref = origCol(name);
        ref.count = async () => ({
            data: () => ({ inny: 7, cosInnego: 'tekst' }), // nieznany alias + tekst
            size: 7
        });
        return ref;
    };
    const { zliczDokumenty } = adminDane._internal;
    const count = await zliczDokumenty(deps.db.collection('test_alias'));
    assert(count === 7, 'nieznany alias "inny" -> 7 (pierwsza liczba)');
    assert(!mock.odczyty['test_alias'], 'nie było fallbacku do paginacji');
}

async function testZliczDokumentyWrappedValue() {
    // Opakowana wartość { count: { value: 7 } } -> 7
    const { deps, mock } = utworzSrodowiskoZadan({
        test_wrapped: { a: {}, b: {}, c: {}, d: {}, e: {}, f: {}, g: {} }
    });
    const origCol = deps.db.collection;
    deps.db.collection = function(name) {
        const ref = origCol(name);
        ref.count = async () => ({
            data: () => ({ count: { value: 7 } }), // opakowana wartość
            size: 7
        });
        return ref;
    };
    const { zliczDokumenty } = adminDane._internal;
    const count = await zliczDokumenty(deps.db.collection('test_wrapped'));
    assert(count === 7, 'opakowana wartość count.value -> 7');
    assert(!mock.odczyty['test_wrapped'], 'nie było fallbacku do paginacji');
}

async function testZliczDokumentyWrappedCount() {
    // Opakowana wartość { count: { count: 5 } } -> 5
    const { deps, mock } = utworzSrodowiskoZadan({
        test_wrapped2: { a: {}, b: {}, c: {}, d: {}, e: {} }
    });
    const origCol = deps.db.collection;
    deps.db.collection = function(name) {
        const ref = origCol(name);
        ref.count = async () => ({
            data: () => ({ count: { count: 5 } }), // zagnieżdżony count
            size: 5
        });
        return ref;
    };
    const { zliczDokumenty } = adminDane._internal;
    const count = await zliczDokumenty(deps.db.collection('test_wrapped2'));
    assert(count === 5, 'zagnieżdżony count.count -> 5');
    assert(!mock.odczyty['test_wrapped2'], 'nie było fallbacku do paginacji');
}

async function testSystemUstawieniaProtectedRejectedInListAdminDataRecords() {
    const { listAdminDataRecords } = adminDane;
    const { deps } = utworzSrodowiskoZadan({ system_ustawienia: { s1: {} } });
    let blad = null;
    try { await listAdminDataRecords(zadanie('adminA', { collection: 'system_ustawienia' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'invalid-argument', 'system_ustawienia -> invalid-argument (protected odrzucana)');
    assert(blad && blad.message.includes('Nieznana lub niedozwolona'), 'komunikat o niedozwolonej kolekcji');
}

async function testSystemUstawieniaProtectedRejectedInDeleteAdminDataRecord() {
    const { deleteAdminDataRecord } = adminDane;
    const { deps } = utworzSrodowiskoZadan({ system_ustawienia: { s1: {} } });
    let blad = null;
    try { await deleteAdminDataRecord(zadanie('adminA', { collection: 'system_ustawienia', documentId: 's1' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'invalid-argument', 'system_ustawienia delete -> invalid-argument (protected odrzucana)');
}

async function testSystemUstawieniaProtectedRejectedInStartAdminDataDeleteAll() {
    const { startAdminDataDeleteAll } = adminDane;
    const { deps } = utworzSrodowiskoZadan({ system_ustawienia: { s1: {} } });
    let blad = null;
    try { await startAdminDataDeleteAll(zadanie('adminA', { collection: 'system_ustawienia', typedName: 'system_ustawienia' }), deps); } catch (e) { blad = e; }
    assert(blad && blad.code === 'invalid-argument', 'system_ustawienia deleteAll -> invalid-argument (protected odrzucana)');
}

async function testAdminDataJobsStillBlocked() {
    const { listAdminDataRecords, deleteAdminDataRecord, startAdminDataDeleteAll } = adminDane;
    const { deps } = utworzSrodowiskoZadan({ admin_data_jobs: { j1: {} } });
    for (const fn of [listAdminDataRecords, deleteAdminDataRecord, startAdminDataDeleteAll]) {
        let blad = null;
        try {
            if (fn === listAdminDataRecords) await fn(zadanie('adminA', { collection: 'admin_data_jobs' }), deps);
            else if (fn === deleteAdminDataRecord) await fn(zadanie('adminA', { collection: 'admin_data_jobs', documentId: 'j1' }), deps);
            else await fn(zadanie('adminA', { collection: 'admin_data_jobs', typedName: 'admin_data_jobs' }), deps);
        } catch (e) { blad = e; }
        assert(blad && (blad.code === 'invalid-argument' || blad.code === 'failed-precondition'), 'admin_data_jobs nadal zablokowane: ' + blad.code);
    }
}

async function testPushTestyStillAllowed() {
    const { listAdminDataRecords } = adminDane;
    const { deps } = utworzSrodowiskoZadan({ pushTesty: { p1: {}, p2: {} } });
    const wynik = await listAdminDataRecords(zadanie('adminA', { collection: 'pushTesty' }), deps);
    assert(wynik && Array.isArray(wynik.records) && wynik.records.length === 2, 'pushTesty nadal dozwolone');
}

// Uruchamianie testów - raport z niezerowym kodem wyjścia przy błędzie.
// Testy mogą być synchroniczne lub asynchroniczne - każde jest awaitowane,
// a odrzucona obietnica to porażka testu (bez cichego fałszywego PASS).
async function uruchom() {
    const testy = [
        testResolveISOAndTimestampWithinInclusiveWarsawDay,
        testWarsawDSTBoundaryUsesLocalCalendarDays,
        testWarsawDayEndUsesNextWarsawMidnightAcrossDST,
        testInvalidBusinessDateIsNotRangeDeletable,
        testCollectionCatalogIncludesEmptyKnownAndDiscoveredCollections,
        testHasDateSupportReadsMetadataAndThresholds,
        testNewCollectionsHaveCorrectMetadata,
        testIsCollectionAllowedKatalogowaNieprotected,
        testIsCollectionAllowedProtectedZawszeOdrzucone,
        testIsCollectionAllowedNieWKataloguAleIstniejeWFirestore,
        testIsCollectionAllowedNieWKataloguINieIstnieje,
        testUnknownOrInvalidDateIsNotRangeDeletable,
        testMarketingIntervalOverlapsButPartialOverlapIsNotDeletable,
        testMonthlyDocumentIdMatchesSelectedMonth,
        testSprzatanieDeletesOnlyMatchingDatedShelves,
        testAnalizaZwracaPodsumowanieKolekcjiIZakres,
        testAdminRoleIsRecheckedBeforeEveryJobStep,
        testJobsAreBoundToTheirCreatingAdmin,
        testChangedPreviewSnapshotAbortsBeforeFirstDelete,
        testResumeProcessesOnlySnapshotIdsAndIsIdempotent,
        testRangeDeleteCannotTargetUnsupportedOrInternalCollections,
        testRangeDeleteTargetsOnlySelectedCollectionsAndPreviewIds,
        testPartialFailurePersistsProgressAndReturnsFailure,
        testCandidateDeletedAfterPreviewIsSkippedOnResume,
        testNestedEntryRemovedAfterPreviewAborts,
        testListAdminDataJobsNormalizesKolekcjeToStrings,
        testListAdminDataRecordsRejectsProtectedCollection,
        testStartAdminDataDeleteAllRequiresTypedNameMatch,
        testListAdminDataRecordsPaginatesWithoutDuplicates,
        testStartAdminDataDeleteAllDopuszczDaneZDatą,
        testDeleteAdminDataRecordUsuniaJednoDokumentIAudytujeWpis,
        testStartAdminDataDeleteAllZakładaZadanieIUsuwaDokumenty,
        testStartAdminDataDeleteAllZawieraNiepowodzenieGdyJedenDokumentNieUsunie,
        testGetAdminDataSummaryZwracaWszystkieKolekcjeZBlycami,
        testZliczDokumentyUzywaCountZSDK,
        testZliczDokumentyFallbackGdyCountRzucaBlad,
        testZliczDokumentyEmptyDataObject,
        testZliczDokumentyUnknownAlias,
        testZliczDokumentyWrappedValue,
        testZliczDokumentyWrappedCount,
        testSystemUstawieniaProtectedRejectedInListAdminDataRecords,
        testSystemUstawieniaProtectedRejectedInDeleteAdminDataRecord,
        testSystemUstawieniaProtectedRejectedInStartAdminDataDeleteAll,
        testAdminDataJobsStillBlocked,
        testPushTestyStillAllowed
    ];

    const niepowodzenia = [];
    for (const test of testy) {
        console.log('--- ' + test.name + ' ---');
        try {
            await test();
        } catch (e) {
            niepowodzenia.push(test.name + ': ' + e.message);
            console.log('FAIL ' + e.message);
        }
    }

    if (niepowodzenia.length > 0) {
        console.log('\nNIEZALICZONE TESTY (' + niepowodzenia.length + '):');
        niepowodzenia.forEach(f => console.log(' - ' + f));
        console.log('WYNIK: FAIL (' + zaliczone + ' asercji PASS, ' + niepowodzenia.length + ' testów FAIL)');
        process.exit(1);
    }

    console.log('\nWYNIK: PASS (' + testy.length + ' testów, ' + zaliczone + ' asercji)');
    process.exit(0);
}

uruchom();
