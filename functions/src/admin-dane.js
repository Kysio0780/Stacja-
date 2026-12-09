'use strict';
/**
 * Rejestr klasyfikacji dat dla narzędzia admina do analizy/usuwania danych Firestore.
 *
 * Zasady:
 * - Tylko jawnie zweryfikowane pola daty per kolekcja (żadnych fallbacków do updatedAt)
 * - Daty biznesowe, nie techniczne
 * - Zakresy to pełne dni kalendarzowe w Europe/Warsaw (włącznie z dniem od i do)
 * - Nieobsługiwane kolekcje zwracają null (brak daty) - są pokazywane jako "bez daty"
 * - Marketing: interval overlap dla podglądu, tylko pełna zawartość dla usuwania
 * - Sprzątanie: zagnieżdżone półki z dataSprawdzenia, usuwane tylko pasujące wpisy
 * - plany_miesieczne: ID dokumentu to miesiąc RRRR-MM
 * - Katalog kolekcji (KATALOG_KOLEKCJI) jest jawny: 24 nazwy z kolekcjaAplikacji
 *   w firestore.rules + tpsy + notatki + pushTokens/pushObecnosc/pushWysylki +
 *   admin_data_jobs (ochrona narzędzia).
 */

// ==================== POMOCNICZE: STREFA CZASOWA WARSZAWA ====================

const DZIEN_MS = 24 * 3600 * 1000;

/**
 * Zwraca offset Warszawy w ms dla danego momentu (uwzględnia DST)
 * @param {Date|number} dt - moment do sprawdzenia
 * @returns {number} Offset w ms (dodatni = Warszawa jest przed UTC)
 */
function getWarsawOffsetMs(dt) {
    const date = dt instanceof Date ? dt : new Date(dt);
    const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Warsaw',
        timeZoneName: 'longOffset',
        hour: '2-digit', minute: '2-digit', hour12: false
    });
    const tzPart = fmt.formatToParts(date).find(p => p.type === 'timeZoneName');
    if (!tzPart) return 3600000; // domyślnie UTC+1

    const match = tzPart.value.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!match) return 3600000;
    const sign = match[1] === '+' ? 1 : -1;
    return sign * (parseInt(match[2], 10) * 3600000 + parseInt(match[3] || '0', 10) * 60000);
}

/**
 * Sprawdza czy trójka (rok, miesiąc, dzień) to istniejąca data kalendarzowa.
 * @param {number} y
 * @param {number} m - 1..12
 * @param {number} d - 1..31
 * @returns {boolean}
 */
function isRealCalendarDate(y, m, d) {
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return false;
    if (y < 1900 || y > 9999) return false;
    if (m < 1 || m > 12 || d < 1) return false;
    const dniWMiesiacu = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return d <= dniWMiesiacu;
}

/**
 * Zwraca początek dnia w strefie Europe/Warsaw (00:00:00.000) jako timestamp ms UTC.
 * @param {string|Date|number} dateInput - Data jako string 'YYYY-MM-DD', Date lub timestamp ms
 * @returns {number|null} Timestamp ms początku dnia w Warszawie (w UTC) albo null dla nieistniejącej daty
 */
function warsawDayStartMs(dateInput) {
    let y, m, d;

    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
        [y, m, d] = dateInput.split('-').map(Number);
        if (!isRealCalendarDate(y, m, d)) return null;
    } else {
        // Firestore Timestamp przekazany wprost (new Date({_seconds}) daje Invalid Date)
        const input = (dateInput && typeof dateInput === 'object' && dateInput._seconds !== undefined)
            ? new Date(dateInput._seconds * 1000 + (dateInput._nanoseconds || 0) / 1e6)
            : dateInput;
        const dt = input instanceof Date ? input : new Date(input);
        if (isNaN(dt.getTime())) return null;
        const fmt = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Warsaw',
            year: 'numeric', month: '2-digit', day: '2-digit',
            hour12: false
        });
        const vals = {};
        fmt.formatToParts(dt).forEach(p => { vals[p.type] = p.value; });
        y = parseInt(vals.year, 10);
        m = parseInt(vals.month, 10);
        d = parseInt(vals.day, 10);
        if (!isRealCalendarDate(y, m, d)) return null;
    }

    // Godzina 00:00 czasu lokalnego musimy znaleźć na osi UTC, ale nie wiemy
    // jeszcze, który offset (zimowy/letni) obowiązuje tej nocy. Zaczynamy od
    // offsetu z południa (stabilny, poza przejściem DST) i poprawiamy iteracyjnie:
    // w Warszawie przejścia wypadają ok. 02:00-03:00 lokalnego, więc północ
    // nie jest w środku przejścia i iteracja zbiega się w 1-2 krokach.
    const offsetPoludnie = getWarsawOffsetMs(Date.UTC(y, m - 1, d, 12, 0, 0));
    let offsetMs = offsetPoludnie;
    for (let i = 0; i < 3; i++) {
        const kandydat = Date.UTC(y, m - 1, d, 0, 0, 0) - offsetMs;
        const offsetKandydata = getWarsawOffsetMs(kandydat);
        if (offsetKandydata === offsetMs) break;
        offsetMs = offsetKandydata;
    }
    return Date.UTC(y, m - 1, d, 0, 0, 0) - offsetMs;
}

/**
 * Zwraca koniec dnia w Warszawie: 1 ms przed początkiem następnego dnia warszawskiego.
 * Dzięki temu dni DST (23 h / 25 h) mają poprawny koniec.
 * @param {string|Date|number} dateInput
 * @returns {number|null}
 */
function warsawDayEndMs(dateInput) {
    const startMs = warsawDayStartMs(dateInput);
    if (startMs === null) return null;

    // Data kalendarzowa dnia w Warszawie
    const fmt = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Warsaw',
        year: 'numeric', month: '2-digit', day: '2-digit'
    });
    const vals = {};
    fmt.formatToParts(new Date(startMs)).forEach(p => { vals[p.type] = p.value; });
    const nastepny = new Date(Date.UTC(
        parseInt(vals.year, 10), parseInt(vals.month, 10) - 1, parseInt(vals.day, 10) + 1
    ));
    const nastepnyStr = nastepny.toISOString().slice(0, 10);
    const nastepnyStart = warsawDayStartMs(nastepnyStr);
    return nastepnyStart - 1;
}

/**
 * Parsuje różne formaty daty na obiekt Date (UTC).
 * Obsługuje: ISO string, Firestore Timestamp, Unix ms, 'YYYY-MM-DD', 'dd.MM.rrrr'.
 * Nieistniejące daty (np. 2026-02-30, 31.02.2026) zwracają null.
 * @returns {Date|null}
 */
function parseToDate(value) {
    if (value === null || value === undefined) return null;

    if (typeof value === 'object' && value._seconds !== undefined) {
        const dt = new Date(value._seconds * 1000 + (value._nanoseconds || 0) / 1e6);
        return isNaN(dt.getTime()) ? null : dt;
    }

    if (typeof value === 'number') {
        if (!isFinite(value)) return null;
        const dt = new Date(value);
        return isNaN(dt.getTime()) ? null : dt;
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return null;

        // Date-only string (YYYY-MM-DD)
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
            const [y, m, d] = trimmed.split('-').map(Number);
            if (!isRealCalendarDate(y, m, d)) return null;
            return new Date(Date.UTC(y, m - 1, d));
        }

        // Polski format dd.MM.rrrr (sprzątanie dataSprawdzenia)
        if (/^\d{1,2}\.\d{1,2}\.\d{4}$/.test(trimmed)) {
            const [d, m, y] = trimmed.split('.').map(Number);
            if (!isRealCalendarDate(y, m, d)) return null;
            return new Date(Date.UTC(y, m - 1, d));
        }

        // ISO string z offsetem lub bez
        const parsed = new Date(trimmed);
        return isNaN(parsed.getTime()) ? null : parsed;
    }

    return null;
}

/**
 * Normalizuje datę do początku dnia w Warszawie.
 * @param {Date|string|number} dt
 * @returns {number|null}
 */
function normalizeToWarsawDayStart(dt) {
    return warsawDayStartMs(dt);
}

function punkt(dt) {
    const startMs = normalizeToWarsawDayStart(dt);
    if (startMs === null) return null;
    return { kind: 'point', startMs, endMs: startMs };
}

function miesiacZId(docId, wzorzec) {
    const match = String(docId || '').match(wzorzec);
    if (!match) return null;
    const [y, m] = match[1].split('-').map(Number);
    if (!isRealCalendarDate(y, m, 1)) return null;
    const startMs = warsawDayStartMs(`${match[1]}-01`);
    if (startMs === null) return null;
    const nastepnyMiesiac = new Date(Date.UTC(y, m, 1));
    const startNastepnego = warsawDayStartMs(nastepnyMiesiac.toISOString().slice(0, 10));
    return { kind: 'month', startMs, endMs: startNastepnego - 1 };
}

/**
 * Data półki w sprzątaniu: tekst 'dd.MM.rrrr' w półki.<klucz>.dataSprawdzenia.
 * @returns {number|null}
 */
function dataPolkiMs(wpis) {
    if (!wpis || typeof wpis !== 'object') return null;
    const dt = parseToDate(wpis.dataSprawdzenia);
    if (!dt) return null;
    return normalizeToWarsawDayStart(dt);
}

// ==================== KATALOG KOLEKCJI ====================

// Kolekcje z potwierdzoną datą biznesową w kodzie modułów (tylko one obsługują zakres).
const KATALOG_KOLEKCJI = {
    // Sprzedaż: pole `data` = dzień raportu (js/modules/sprzedaz.js:456-477);
    // czasModyfikacji/updatedAt/timestamp to daty techniczne (NIE używane)
    sprzedaz: { dateSupported: true, dateType: 'point', source: 'pole data' },

    // Misje: dataUtworzenia (ISO) lub timestamp (Unix ms) - js/modules/misje.js:122
    misje: { dateSupported: true, dateType: 'point', source: 'dataUtworzenia / timestamp' },

    // Wiadomości: data (ISO) + timestamp (Unix ms) - js/modules/wiadomosci.js:300,621
    wiadomosci: { dateSupported: true, dateType: 'point', source: 'data / timestamp' },

    // Marketing: dataOd / dataDo (YYYY-MM-DD) - js/modules/marketing.js
    marketing: { dateSupported: true, dateType: 'interval', source: 'dataOd / dataDo' },

    // TPS: tps (YYYY-MM-DD) = data biznesowa, timestamp = utworzenie - js/modules/tps.js:115-130
    tpsy: { dateSupported: true, dateType: 'point', source: 'pole tps' },

    // Sprzątanie: półki.*.dataSprawdzenia (dd.MM.rrrr) - js/modules/sprzatanie.js
    sprzatanie: { dateSupported: true, dateType: 'nested', source: 'półki.*.dataSprawdzenia' },

    // Plany miesięczne: ID dokumentu = RRRR-MM
    plany_miesieczne: { dateSupported: true, dateType: 'month', source: 'ID RRRR-MM' },

    // Grafiki: ID dokumentu = RRRR-MM - js/modules/grafik.js:178,875
    grafik: { dateSupported: true, dateType: 'month', source: 'ID RRRR-MM' },
    grafik_obrazy: { dateSupported: false, dateType: 'none', source: null },
    grafiki: { dateSupported: true, dateType: 'month', source: 'ID RRRR-MM' },

    // Notatki: dataUtworzenia (ISO) - js/modules/notatki.js:608
    notatki: { dateSupported: true, dateType: 'point', source: 'dataUtworzenia' },

    // Raporty: ID dokumentu = YYYY-MM-DD - js/modules/raporty.js
    raporty: { dateSupported: true, dateType: 'point', source: 'ID YYYY-MM-DD' },
    // Raporty paliwa/liczników/operacyjne: ID dokumentu = YYYY-MM-DD - js/modules/raporty.js:306,336
    raporty_paliwa: { dateSupported: true, dateType: 'point', source: 'ID YYYY-MM-DD' },
    raporty_liczniki: { dateSupported: true, dateType: 'point', source: 'ID YYYY-MM-DD' },
    raporty_operacyjne: { dateSupported: true, dateType: 'point', source: 'ID YYYY-MM-DD' },

    // Potwierdzenia obecności w grafiku: pole data - js/modules/grafik-obecnosc.js
    potwierdzenia_obecnosci: { dateSupported: true, dateType: 'point', source: 'pole data' },

    // Liczenie: pole data - js/modules/liczenie.js:285-293
    liczenie: { dateSupported: true, dateType: 'point', source: 'pole data' },

    // Finanse: prognoza (ID = rok), rozliczenie (ID RRRR-MM), budżet (ID RRRR-MM[_kolumny])
    // Nie mają potwierdzonego pola daty biznesowej w zapisie -> brak obsługi zakresowej.
    finanse_prognoza: { dateSupported: false, dateType: 'none', source: null },
    finanse_rozliczenie: { dateSupported: false, dateType: 'none', source: null },
    finanse_budzet: { dateSupported: false, dateType: 'none', source: null },

    // Premie: statusy (ID RRRR-MM_pracownikId), pule (ID RRRR-MM) - js/modules/premia.js
    pule_premii: { dateSupported: true, dateType: 'month', source: 'ID RRRR-MM' },
    premia_konfiguracja: { dateSupported: false, dateType: 'none', source: null },
    premie_statusy: { dateSupported: true, dateType: 'month', source: 'ID RRRR-MM_*' },
    premie_pule: { dateSupported: true, dateType: 'month', source: 'ID RRRR-MM' },
    // Premie dodatkowe: zapis nie zawiera pola daty (tylko updatedAt) -> brak obsługi
    premie_dodatkowe: { dateSupported: false, dateType: 'none', source: null },

    // Planogramy: zapis ma tylko dataUmieszczenia/updatedAt (daty techniczne),
    // brak potwierdzonej daty biznesowej -> brak obsługi zakresowej
    planogramy: { dateSupported: false, dateType: 'none', source: null },

    // Prośby o zmiany: brak potwierdzonego pola daty w kodzie -> brak obsługi
    prosby_o_zmiany: { dateSupported: false, dateType: 'none', source: null },

    // Bez daty biznesowej
    uzytkownicy: { dateSupported: false, dateType: 'none', source: null },
    preferencje_uzytkownika: { dateSupported: false, dateType: 'none', source: null },
    system_ustawienia: { dateSupported: false, dateType: 'none', source: null, protected: true },
    zdjecia: { dateSupported: false, dateType: 'none', source: null },
    pushObecnosc: { dateSupported: false, dateType: 'none', source: null },
    pushTesty: { dateSupported: false, dateType: 'none', source: null },
    pushTokens: { dateSupported: false, dateType: 'none', source: null },
    pushWysylki: { dateSupported: false, dateType: 'none', source: null },

    // Kolekcja narzędzia admina: chroniona przed analizą/usuwaniem
    admin_data_jobs: { dateSupported: false, dateType: 'none', source: null, protected: true }
};

// ==================== RESOLVERY DAT ====================

/**
 * Resolvery dat per kolekcja. Każdy przyjmuje (documentId, data) i zwraca:
 * - null: brak rozpoznawalnej daty
 * - { kind: 'point'|'interval'|'month'|'nested', startMs, endMs, nestedPaths? }
 */
const COLLECTION_DATE_RESOLVERS = {
    sprzedaz: (docId, data) => punkt(data?.data),

    misje: (docId, data) => punkt(data?.dataUtworzenia) || punkt(data?.timestamp),

    wiadomosci: (docId, data) => punkt(data?.data) || punkt(data?.timestamp),

    marketing: (docId, data) => {
        const od = parseToDate(data?.dataOd);
        const do_ = parseToDate(data?.dataDo);
        if (!od || !do_) return null;
        const startMs = normalizeToWarsawDayStart(od);
        const endMs = warsawDayEndMs(do_);
        if (startMs === null || endMs === null) return null;
        return { kind: 'interval', startMs, endMs };
    },

    tpsy: (docId, data) => punkt(data?.tps),

    sprzatanie: (docId, data) => {
        const polki = data?.półki;
        if (!polki || typeof polki !== 'object') return null;

        const kluczeDatowane = Object.entries(polki)
            .filter(([, wpis]) => dataPolkiMs(wpis) !== null)
            .map(([key]) => key);
        if (kluczeDatowane.length === 0) return null;

        // Zakres dokumentu: miesiąc z ID (RRRR-MM_okres), inaczej brak zakresu dokumentu
        const zakresMiesiaca = miesiacZId(docId, /^(\d{4}-\d{2})_/);
        const startMs = zakresMiesiaca ? zakresMiesiaca.startMs : 0;
        const endMs = zakresMiesiaca ? zakresMiesiaca.endMs : Number.MAX_SAFE_INTEGER;

        return { kind: 'nested', startMs, endMs, nestedPaths: kluczeDatowane };
    },

    plany_miesieczne: (docId, data) => miesiacZId(docId, /^(\d{4}-\d{2})$/),

    notatki: (docId, data) => punkt(data?.dataUtworzenia),

    raporty_paliwa: (docId, data) => punkt(docId),
    raporty_liczniki: (docId, data) => punkt(docId),
    raporty_operacyjne: (docId, data) => punkt(docId),

    grafiki: (docId, data) => miesiacZId(docId, /^(\d{4}-\d{2})$/),

    potwierdzenia_obecnosci: (docId, data) => punkt(data?.data),

    liczenie: (docId, data) => punkt(data?.data),

    premie_statusy: (docId, data) => miesiacZId(docId, /^(\d{4}-\d{2})_/),
    premie_pule: (docId, data) => miesiacZId(docId, /^(\d{4}-\d{2})$/)
};

// Spójność: resolver istnieje tylko dla kolekcji z potwierdzoną datą.
Object.keys(COLLECTION_DATE_RESOLVERS).forEach(nazwa => {
    if (!KATALOG_KOLEKCJI[nazwa] || !KATALOG_KOLEKCJI[nazwa].dateSupported) {
        throw new Error('Resolver daty bez potwierdzonej obsługi w katalogu: ' + nazwa);
    }
});

// ==================== API ====================

/**
 * Główna funkcja rozpoznawania daty dokumentu.
 * @param {string} collectionName
 * @param {string} documentId
 * @param {Object} data
 * @returns {Object|null} { kind, startMs, endMs, nestedPaths? } | null
 */
function resolveAdminDataDate(collectionName, documentId, data) {
    if (KATALOG_KOLEKCJI[collectionName]?.protected) return null;
    const resolver = COLLECTION_DATE_RESOLVERS[collectionName];
    if (!resolver) return null; // Nieznana/niepotwierdzona kolekcja - brak daty
    return resolver(documentId, data);
}

/**
 * Katalog kolekcji do UI: znane kolekcje aplikacji + odkryte w Firestore.
 * @param {string[]} discoveredCollections - nazwy top-level kolekcji odkryte w Firestore
 * @returns {{name: string, dateSupported: boolean, protected: boolean}[]} posortowane po nazwie
 */
function listAdminDataCollections(discoveredCollections) {
    const nazwy = new Set(Object.keys(KATALOG_KOLEKCJI));
    (Array.isArray(discoveredCollections) ? discoveredCollections : []).forEach(nazwa => {
        if (typeof nazwa !== 'string') return;
        const czysta = nazwa.trim();
        if (!czysta) return;
        nazwy.add(czysta);
    });

    return [...nazwy].sort().map(nazwa => {
        const meta = KATALOG_KOLEKCJI[nazwa];
        return {
            name: nazwa,
            dateSupported: Boolean(meta && meta.dateSupported),
            protected: Boolean(meta && meta.protected)
        };
    });
}

// ==================== NORMALIZACJA KOLIKCJI (do wyświetlania nazw) ====================

function normalizujNazweKolekcji(k) {
    if (typeof k === 'string') return k;
    if (k && typeof k === 'object' && typeof k.name === 'string') return k.name;
    return null;
}

function normalizujKolekcje(kolekcje) {
    if (!Array.isArray(kolekcje)) return [];
    const out = [];
    for (const k of kolekcje) {
        const n = normalizujNazweKolekcji(k);
        if (n !== null) out.push(n);
    }
    return out;
}

function fmtWarsawDateMs(ms) {
    return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' });
}

function etykaetaDatyKolekcji(collectionName, documentId, data) {
    if (KATALOG_KOLEKCJI[collectionName] && KATALOG_KOLEKCJI[collectionName].protected) return 'bez daty';
    const resolved = resolveAdminDataDate(collectionName, documentId, data);
    if (!resolved) return 'bez daty';
    if (resolved.kind === 'interval') {
        return fmtWarsawDateMs(resolved.startMs) + ' – ' + fmtWarsawDateMs(resolved.endMs);
    }
    return fmtWarsawDateMs(resolved.startMs);
}

/**
 * Sprawdza czy kolekcja ma obsługę daty (range operations) - z metadanych katalogu.
 */
function hasDateSupport(collectionName) {
    return Boolean(KATALOG_KOLEKCJI[collectionName]?.dateSupported);
}

/**
 * Zwraca typ obsługi daty dla kolekcji (dla UI) - z metadanych katalogu.
 * @returns {'point'|'interval'|'month'|'nested'|'none'}
 */
function getDateSupportType(collectionName) {
    const meta = KATALOG_KOLEKCJI[collectionName];
    if (!meta || !meta.dateSupported) return 'none';
    return meta.dateType || 'none';
}

/**
 * Zwraca listę wszystkich znanych kolekcji top-level (dla enumeracji w UI)
 */
function getKnownCollections() {
    return Object.keys(KATALOG_KOLEKCJI).sort();
}

/**
 * Sprawdza czy kolekcja jest dozwolona do operacji (list/usuń/usuń wszystko).
 * Dozwolone, jeśli:
 * - jest w KATALOG_KOLEKCJI I nie jest protected, LUB
 * - istnieje realnie w Firestore (sprawdzane przez db.listCollections()) I nie jest protected.
 * Chronione (admin_data_jobs i inne z protected: true) zawsze odrzucane.
 * @param {string} collectionName
 * @param {FirebaseFirestore.Firestore} db
 * @returns {Promise<boolean>}
 */
async function isCollectionAllowed(collectionName, db) {
    const meta = KATALOG_KOLEKCJI[collectionName];
    if (meta?.protected) return false;
    if (meta) return true; // w katalogu i nie protected
    // Spoza katalogu - sprawdź czy istnieje w Firestore
    const odkryte = (await db.listCollections()).map(c => c.id);
    return odkryte.includes(collectionName);
}


/**
 * Zlicza dokumenty w kolekcji. Prefers count() z SDK; fallback: strony
 * przez limit/offset (mock w testach nie ma count()).
 * SDK @google-cloud/firestore:
 *   ref.count() -> AggregateQuery
 *   AggregateQuery.get() -> AggregateQuerySnapshot
 *   AggregateQuerySnapshot.data() -> { count: number } (alias agregacji)
 * Ale w praktyce kształt bywa inny: { innyAlias: N }, { count: { value: N } }, itp.
 */
async function zliczDokumenty(ref, options) {
    options = options || {};
    // Używamy diagnostyki przekazanej z getAdminDataSummary, albo tworzymy nową
    const diagnostics = options.diagnostics || {
        countAvailable: typeof ref.count === 'function',
        countErrors: [],
        triedShapes: [],
        finalShape: null,
        snapCtor: null
    };
    const diagnosticsLogged = { value: false };

    function logDiagnosticsOnce() {
        if (diagnosticsLogged.value) return;
        diagnosticsLogged.value = true;
        console.warn('[zliczDokumenty][diag] countAvailable=' + diagnostics.countAvailable +
            ' errors=' + diagnostics.countErrors.join('; ') +
            ' triedShapes=' + JSON.stringify(diagnostics.triedShapes) +
            ' finalShape=' + JSON.stringify(diagnostics.finalShape) +
            ' firebase-admin=' + (function() { try { return require('firebase-admin').SDK_VERSION || 'unknown'; } catch(_) { return 'unknown'; } })() +
            ' snapCtor=' + (diagnostics.snapCtor || 'n/a'));
    }

    // Inicjalizujemy countAvailable jeśli to nowa diagnostyka
    if (diagnostics.countAvailable === undefined) {
        diagnostics.countAvailable = typeof ref.count === 'function';
    }

    if (diagnostics.countAvailable) {
        try {
            // ref.count() zwraca AggregateQuery, trzeba wywołać .get() by dostać snapshot
            const aq = ref.count();
            const snap = (aq && typeof aq.get === 'function') ? await aq.get() : await aq;
            diagnostics.snapCtor = snap && snap.constructor ? snap.constructor.name : 'unknown';

            if (snap && typeof snap.data === 'function') {
                const data = snap.data();
                diagnostics.triedShapes.push('snap.data()');
                diagnostics.finalShape = data;

                // Wyciągnij pierwszą skończoną liczbę z wartości obiektu
                // Obsługuj: { count: N }, { inny: N }, { count: { value: N } }, { count: { count: N } }
                const values = Object.values(data);
                for (const val of values) {
                    if (typeof val === 'number' && Number.isFinite(val)) {
                        return val;
                    }
                    if (val && typeof val === 'object') {
                        // { value: N } lub { count: N }
                        if (typeof val.value === 'number' && Number.isFinite(val.value)) {
                            return val.value;
                        }
                        if (typeof val.count === 'number' && Number.isFinite(val.count)) {
                            return val.count;
                        }
                    }
                }
            }
            // Fallback na snap.size (starsze SDK / inne środowiska)
            diagnostics.triedShapes.push('snap.size');
            if (typeof snap.size === 'number' && Number.isFinite(snap.size)) {
                return snap.size;
            }
            diagnostics.countErrors.push('AggregateQuerySnapshot nie zawiera skończonej liczby (data=' + JSON.stringify(snap && snap.data ? snap.data() : 'brak data') + ', size=' + snap.size + ')');
            throw new Error('AggregateQuerySnapshot nie zawiera skończonej liczby');
        } catch (e) {
            diagnostics.countErrors.push(e.message);
            // Nie logujemy tu - zrobimy to raz na wywołanie getAdminDataSummary
        }
    } else {
        diagnostics.countErrors.push('count() niedostępne na referencji');
    }

    // Fallback do paginacji - logujemy diagnosticę RAZ na wywołanie zliczDokumenty
    logDiagnosticsOnce();

    let total = 0;
    const page = 50;
    let offset = 0;
    for (;;) {
        const snap = await ref.limit(page).offset(offset).get();
        total += snap.docs.length;
        if (snap.docs.length < page) break;
        offset += page;
    }
    return total;
}

/**
 * Podsumowanie wszystkich kolekcji katalogu i odkrytych (bez zakresu dat).
 * Tylko admin; bez zapisów do Firestore, bez zadań.
 */
async function getAdminDataSummary(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const odkryte = (await db.listCollections()).map(c => c.id);
    const nazwy = Array.from(new Set(getKnownCollections().concat(odkryte))).sort();
    const kolekcje = [];
    const summaryDiagnostics = { fallbackCount: 0, collectionsWithFallback: [] };

    for (const nazwa of nazwy) {
        const meta = KATALOG_KOLEKCJI[nazwa] || { dateSupported: false, protected: false };
        // Przekazujemy obiekt diagnostyki, który zliczDokumenty wypełni
        const diagnostics = { countAvailable: true, countErrors: [], triedShapes: [], finalShape: null, snapCtor: null };
        let count = await zliczDokumenty(db.collection(nazwa), { diagnostics });
        // Zabezpieczenie: count musi być skończoną liczbą (nikt nie chce NaN w JSON)
        if (!Number.isFinite(count)) {
            console.error('[getAdminDataSummary] nieskończony count dla', nazwa, '-> 0');
            count = 0;
        }
        if (!diagnostics.countAvailable || diagnostics.countErrors.length > 0) {
            summaryDiagnostics.fallbackCount++;
            summaryDiagnostics.collectionsWithFallback.push(nazwa);
        }
        kolekcje.push({
            name: nazwa,
            count: count,
            dateSupport: Boolean(meta.dateSupported),
            protected: Boolean(meta.protected)
        });
    }

    // Jeden zbiorczy log na wywołanie, jeśli count() zawiodło dla jakichś kolekcji
    if (summaryDiagnostics.fallbackCount > 0) {
        console.warn('[getAdminDataSummary] count() niedostępne dla ' + summaryDiagnostics.fallbackCount +
            ' kolekcji (' + summaryDiagnostics.collectionsWithFallback.join(', ') + '), użyto paginacji');
    }

    const total = kolekcje.reduce((a, c) => a + (Number.isFinite(c.count) ? c.count : 0), 0);
    return { collections: kolekcje, total: total };
}

function intervalsOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart <= bEnd && aEnd >= bStart;
}

function intervalFullyContained(aStart, aEnd, bStart, bEnd) {
    return aStart >= bStart && aEnd <= bEnd;
}

/**
 * Parsuje datę w formacie dd.MM.rrrr (sprzątanie)
 */
function parseDdMmYyyy(str) {
    if (typeof str !== 'string') return null;
    const match = str.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (!match) return null;
    const [, d, m, y] = match.map(Number);
    if (!isRealCalendarDate(y, m, d)) return null;
    return new Date(Date.UTC(y, m - 1, d));
}

/**
 * Klasyfikuje dokument pod kątem usuwania w zakresie.
 * @param {string} collectionName
 * @param {string} documentId
 * @param {Object} data
 * @param {number} fromMs - Początek zakresu (ms, Warszawa 00:00)
 * @param {number} toMs - Koniec zakresu (ms, Warszawa 23:59:59.999)
 * @returns {Object} { inRange, deletable, nestedTargets? }
 */
function classifyAdminDataDocument(collectionName, documentId, data, fromMs, toMs) {
    const resolved = resolveAdminDataDate(collectionName, documentId, data);

    if (!resolved) {
        return { inRange: false, deletable: false };
    }

    const { kind, startMs, endMs } = resolved;

    if (kind === 'nested') {
        const polki = data?.półki;
        if (!polki || typeof polki !== 'object') {
            return { inRange: false, deletable: false };
        }

        const targets = [];
        for (const [key, wpis] of Object.entries(polki)) {
            const entryMs = dataPolkiMs(wpis);
            if (entryMs === null) continue; // Brak daty lub niepoprawna - nie usuwamy
            if (intervalFullyContained(entryMs, entryMs, fromMs, toMs)) {
                targets.push(key);
            }
        }

        return { inRange: targets.length > 0, deletable: targets.length > 0, nestedTargets: targets };
    }

    if (kind === 'point' || kind === 'interval' || kind === 'month') {
        return {
            inRange: intervalsOverlap(startMs, endMs, fromMs, toMs),
            deletable: intervalFullyContained(startMs, endMs, fromMs, toMs)
        };
    }

    return { inRange: false, deletable: false };
}

// ==================== SERWIS ZADAŃ ADMINA (resumable, auth-checked) ====================

const ROZMIAR_STRONY_DOMYSLNY = 200;
const ROZMIAR_PARTII_DOMYSLNY = 100;

class AdminDataError extends Error {
    constructor(kod, komunikat) {
        super(komunikat);
        this.name = 'AdminDataError';
        this.code = kod; // kody zgodne z callable errors: unauthenticated, permission-denied, invalid-argument, not-found, failed-precondition
    }
}

function wymaganAdmin(request) {
    const uid = request && request.auth && request.auth.uid;
    if (!uid) throw new AdminDataError('unauthenticated', 'Brak uwierzytelnienia.');
    return uid;
}

/** Rola admina jest sprawdzana przy KAŻDYM kroku zadania, na nowym odczycie profilu. */
async function sprawdzRoleAdmina(db, uid) {
    const snap = await db.collection('uzytkownicy').doc(uid).get();
    const profil = snap.exists ? snap.data() : null;
    if (!profil || profil.rola !== 'admin') {
        throw new AdminDataError('permission-denied', 'Operacja wymaga roli admin.');
    }
}

function terazIso(deps) {
    return deps && deps.teraz ? deps.teraz() : new Date().toISOString();
}

function walidujZakres(from, to) {
    const wzorzec = /^\d{4}-\d{2}-\d{2}$/;
    if (typeof from !== 'string' || !wzorzec.test(from) ||
        typeof to !== 'string' || !wzorzec.test(to)) {
        throw new AdminDataError('invalid-argument', 'Zakres wymaga dat w formacie RRRR-MM-DD.');
    }
    const [fy, fm, fd] = from.split('-').map(Number);
    const [ty, tm, td] = to.split('-').map(Number);
    if (!isRealCalendarDate(fy, fm, fd) || !isRealCalendarDate(ty, tm, td)) {
        throw new AdminDataError('invalid-argument', 'Zakres zawiera nieistniejącą datę.');
    }
    if (from > to) {
        throw new AdminDataError('invalid-argument', 'Data "od" musi być nie później niż "do".');
    }
}

function nowyLicznik() {
    return {
        totalDocuments: 0,
        inRangeDocuments: 0,
        outOfRangeDocuments: 0,
        undatedDocuments: 0,
        eligibleDocuments: 0,
        eligibleEntries: 0
    };
}

function sumaLicznikow(liczniki) {
    return Object.values(liczniki || {}).reduce((a, l) => a + (l ? l.totalDocuments : 0), 0);
}

function zbudujSummary(liczniki, katalog) {
    const collections = katalog.map(meta => {
        const l = (liczniki && liczniki[meta.name]) || nowyLicznik();
        return {
            name: meta.name,
            totalDocuments: l.totalDocuments,
            inRangeDocuments: l.inRangeDocuments,
            outOfRangeDocuments: l.outOfRangeDocuments,
            undatedDocuments: l.undatedDocuments,
            eligibleDocuments: l.eligibleDocuments,
            eligibleEntries: l.eligibleEntries,
            dateSupport: Boolean(meta.dateSupported),
            protected: Boolean(meta.protected)
        };
    });
    const zera = nowyLicznik();
    const totals = collections.reduce((acc, c) => ({
        totalDocuments: acc.totalDocuments + c.totalDocuments,
        inRangeDocuments: acc.inRangeDocuments + c.inRangeDocuments,
        outOfRangeDocuments: acc.outOfRangeDocuments + c.outOfRangeDocuments,
        undatedDocuments: acc.undatedDocuments + c.undatedDocuments,
        eligibleDocuments: acc.eligibleDocuments + c.eligibleDocuments,
        eligibleEntries: acc.eligibleEntries + c.eligibleEntries
    }), {
        totalDocuments: zera.totalDocuments,
        inRangeDocuments: zera.inRangeDocuments,
        outOfRangeDocuments: zera.outOfRangeDocuments,
        undatedDocuments: zera.undatedDocuments,
        eligibleDocuments: zera.eligibleDocuments,
        eligibleEntries: zera.eligibleEntries
    });
    return { collections, totals };
}

function wynikZadania(jobId, zad) {
    const baza = { jobId, status: zad.status, phase: zad.phase };
    if (zad.typ === 'analiza') {
        const processed = sumaLicznikow(zad.liczniki);
        return Object.assign(baza, {
            processed,
            total: zad.status === 'zakonczony' ? processed : null,
            summary: zad.summary || null
        });
    }
    return Object.assign(baza, {
        processed: zad.kursor ? zad.kursor.celeIdx : 0,
        usuniete: zad.usuniete || 0,
        usunieteWpisy: zad.usunieteWpisy || 0,
        liczbaCeli: zad.liczbaCeli || 0
    });
}

async function pobierzZadanie(db, jobId) {
    const snap = await db.collection('admin_data_jobs').doc(jobId).get();
    if (!snap.exists) {
        throw new AdminDataError('not-found', 'Nie znaleziono zadania admin_data_jobs/' + jobId + '.');
    }
    return snap.data();
}

/** Tworzy trwałe zadanie podglądu zakresu: skanuje katalog + kolekcje odkryte w Firestore. */
async function startAdminDataAnalysis(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const d = (request && request.data) || {};
    walidujZakres(d.from, d.to);

    const odkryte = (await db.listCollections()).map(c => c.id);
    const katalog = listAdminDataCollections(odkryte);
    const jobId = deps.generujId ? deps.generujId('analiza') : 'analiza-' + Date.now();
    const teraz = terazIso(deps);
    await db.collection('admin_data_jobs').doc(jobId).set({
        typ: 'analiza',
        ownerUid: uid,
        status: 'w_trakcie',
        phase: 'skan',
        from: d.from,
        to: d.to,
        createdAt: teraz,
        updatedAt: teraz,
        kursor: { idx: 0, offset: 0 },
        liczniki: {},
        kolekcje: katalog
    });
    return { jobId };
}

/** Przetwarza jedną stronę jednej kolekcji podglądu; cele zapisuje od razu do podkolekcji. */
async function krokAnaliza(zadRef, jobId, zad, deps) {
    const db = deps.db;
    const rozm = deps.rozmiarStrony || ROZMIAR_STRONY_DOMYSLNY;
    const fromMs = warsawDayStartMs(zad.from);
    const toMs = warsawDayEndMs(zad.to);
    const katalog = zad.kolekcje || [];
    const kursor = zad.kursor || { idx: 0, offset: 0 };
    const liczniki = zad.liczniki || {};
    let { idx, offset } = kursor;

    if (idx < katalog.length) {
        const meta = katalog[idx];
        const nazwa = meta.name;
        const snap = await db.collection(nazwa).limit(rozm).offset(offset).get();
        const licznik = liczniki[nazwa] || nowyLicznik();
        const celeRef = zadRef.collection('cele');

        for (const d of snap.docs) {
            licznik.totalDocuments++;
            if (!meta.dateSupported || meta.protected) {
                licznik.undatedDocuments++;
                continue;
            }
            const resolved = resolveAdminDataDate(nazwa, d.id, d.data());
            if (!resolved) {
                licznik.undatedDocuments++;
                continue;
            }
            const k = classifyAdminDataDocument(nazwa, d.id, d.data(), fromMs, toMs);
            if (k.inRange) {
                licznik.inRangeDocuments++;
            } else {
                licznik.outOfRangeDocuments++;
            }
            if (k.deletable) {
                licznik.eligibleDocuments++;
                licznik.eligibleEntries += k.nestedTargets ? k.nestedTargets.length : 1;
                await celeRef.doc(nazwa + '__' + d.id).set({
                    kolekcja: nazwa,
                    dokumentId: d.id,
                    cel: k.nestedTargets ? 'wpisy' : 'dokument',
                    wpisy: k.nestedTargets || null
                });
            }
        }
        liczniki[nazwa] = licznik;
        offset += snap.docs.length;
        const kolekcjaSkonczona = snap.docs.length < rozm;
        const nowyKursor = kolekcjaSkonczona ? { idx: idx + 1, offset: 0 } : { idx, offset };
        const skonczone = nowyKursor.idx >= katalog.length;
        const poprawki = {
            kursor: nowyKursor,
            liczniki,
            updatedAt: terazIso(deps)
        };
        if (skonczone) {
            poprawki.status = 'zakonczony';
            poprawki.phase = 'gotowe';
            poprawki.summary = zbudujSummary(liczniki, katalog);
        }
        await zadRef.update(poprawki);
    } else {
        await zadRef.update({
            status: 'zakonczony',
            phase: 'gotowe',
            summary: zbudujSummary(liczniki, katalog),
            updatedAt: terazIso(deps)
        });
    }

    const swieze = (await zadRef.get()).data();
    return wynikZadania(jobId, swieze);
}

/**
 * Preluowanie: zwraca mapę dokumentId -> { istnieje, cel, wpisy } dla WSZYSTKICH
 * dokumentów kolekcji (eligibilność wg aktualnych danych).
 */
async function zywaMapaKandydatow(db, nazwa, fromMs, toMs) {
    const mapa = new Map();
    const snap = await db.collection(nazwa).get();
    for (const d of snap.docs) {
        const k = classifyAdminDataDocument(nazwa, d.id, d.data(), fromMs, toMs);
        mapa.set(d.id, {
            istnieje: true,
            cel: k && k.deletable ? (k.nestedTargets ? 'wpisy' : 'dokument') : null,
            wpisy: (k && k.nestedTargets) || null
        });
    }
    return mapa;
}

async function przerwijZadanie(zadRef, komunikat) {
    await zadRef.update({
        status: 'wymaga_ponownego_podgladu',
        phase: 'zatrzymano',
        blad: komunikat,
        updatedAt: terazIso()
    });
}

/** Jeden ograniczony krok zadania usuwania: preflight albo partia mutacji. */
async function krokUsuwanie(zadRef, jobId, zad, deps) {
    const db = deps.db;
    const partia = deps.rozmiarPartii || ROZMIAR_PARTII_DOMYSLNY;
    const scopeWszezsc = Boolean(zad.scope === 'wszesc');
    const fromMs = scopeWszezsc ? 0 : warsawDayStartMs(zad.from);
    const toMs = scopeWszezsc ? Infinity : warsawDayEndMs(zad.to);

    if (zad.phase === 'preflight') {
        // Ponowny skan wybranych kolekcji porównany z zatwierdzonym zestawem.
        const snapshotCele = (await zadRef.collection('cele').get()).docs.map(d => d.data());
        const wgKolekcji = {};
        snapshotCele.forEach(c => { (wgKolekcji[c.kolekcja] = wgKolekcji[c.kolekcja] || []).push(c); });

        for (const nazwa of (zad.kolekcje || [])) {
            const zywe = await zywaMapaKandydatow(db, nazwa, fromMs, toMs);
            const zatwierdzone = wgKolekcji[nazwa] || [];
            for (const cel of zatwierdzone) {
                const zywy = zywe.get(cel.dokumentId);
                if (!zywy) continue; // dokument już usunięty - wznowienie idempotentne
                if (!zywy.cel) {
                    await przerwijZadanie(zadRef, 'Dokument ' + nazwa + '/' + cel.dokumentId + ' przestał kwalifikować się do usunięcia.');
                    throw new AdminDataError('failed-precondition', 'Dokument ' + nazwa + '/' + cel.dokumentId + ' zmienił się względem podglądu.');
                }
                if (zywy.cel !== cel.cel) {
                    await przerwijZadanie(zadRef, 'Zmieniony typ celu dla ' + nazwa + '/' + cel.dokumentId + '.');
                    throw new AdminDataError('failed-precondition', 'Dokument ' + nazwa + '/' + cel.dokumentId + ' zmienił się względem podglądu.');
                }
                if (cel.cel === 'wpisy') {
                    const brakujace = (cel.wpisy || []).filter(k => !(zywy.wpisy || []).includes(k));
                    if (brakujace.length) {
                        await przerwijZadanie(zadRef, 'Zmienione wpisy ' + nazwa + '/' + cel.dokumentId + ': ' + brakujace.join(', '));
                        throw new AdminDataError('failed-precondition', 'Dokument ' + nazwa + '/' + cel.dokumentId + ' zmienił się względem podglądu.');
                    }
                }
            }
            for (const [idDok, zywy] of zywe.entries()) {
                if (zywy.cel && !zatwierdzone.some(c => c.dokumentId === idDok)) {
                    await przerwijZadanie(zadRef, 'Nowy kandydat po podglądzie: ' + nazwa + '/' + idDok);
                    throw new AdminDataError('failed-precondition', 'Zestaw kandydatów zmienił się względem podglądu (nowy: ' + nazwa + '/' + idDok + ').');
                }
            }
        }
        await zadRef.update({ phase: 'usuwanie', kursor: { celeIdx: 0 }, updatedAt: terazIso(deps) });
        const swieze = (await zadRef.get()).data();
        return wynikZadania(jobId, swieze);
    }

    // Faza usuwania: partie po zatwierdzonych celach
    const celeList = (await zadRef.collection('cele').get()).docs
        .map(d => d.data())
        .sort((a, b) => (a.kolekcja + '__' + a.dokumentId < b.kolekcja + '__' + b.dokumentId ? -1 : 1));
    let celeIdx = (zad.kursor && zad.kursor.celeIdx) || 0;
    const koniec = Math.min(celeIdx + partia, celeList.length);
    try {
        for (; celeIdx < koniec; celeIdx++) {
            const cel = celeList[celeIdx];
            const refDok = db.collection(cel.kolekcja).doc(cel.dokumentId);
            const snapDok = await refDok.get();
            if (!snapDok.exists) continue; // idempotentnie: już usunięty
            let nadalOk = true;
            if (!scopeWszezsc) {
                const rewalidacja = classifyAdminDataDocument(cel.kolekcja, cel.dokumentId, snapDok.data(), fromMs, toMs);
                nadalOk = rewalidacja && rewalidacja.deletable && (cel.cel === 'dokument'
                    ? true
                    : (cel.wpisy || []).every(k => (rewalidacja.nestedTargets || []).includes(k)));
            }
            if (!nadalOk) {
                await zadRef.update({
                    status: 'wymaga_ponownego_podgladu',
                    phase: 'zatrzymano',
                    blad: 'Dokument zmienił się względem podglądu: ' + cel.kolekcja + '/' + cel.dokumentId,
                    updatedAt: terazIso(deps)
                });
                throw new AdminDataError('failed-precondition', 'Dokument zmienił się względem podglądu: ' + cel.kolekcja + '/' + cel.dokumentId);
            }
            if (cel.cel === 'dokument') {
                await refDok.delete();
                zad.usuniete = (zad.usuniete || 0) + 1;
            } else {
                const patch = {};
                (cel.wpisy || []).forEach(k => { patch['półki.' + k] = deps.usunPole; });
                await refDok.update(patch);
                zad.usunieteWpisy = (zad.usunieteWpisy || 0) + (cel.wpisy || []).length;
            }
            await zadRef.update({
                kursor: { celeIdx: celeIdx + 1 },
                usuniete: zad.usuniete || 0,
                usunieteWpisy: zad.usunieteWpisy || 0,
                updatedAt: terazIso(deps)
            });
        }
    } catch (e) {
        if (e instanceof AdminDataError) throw e; // stan już utrwalony powyżej
        await zadRef.update({
            status: 'niepowodzenie',
            phase: 'przerwano',
            blad: String((e && e.message) || e),
            updatedAt: terazIso(deps)
        });
        const swieze = (await zadRef.get()).data();
        return Object.assign(wynikZadania(jobId, swieze), {
            status: 'niepowodzenie',
            blad: String((e && e.message) || e),
            partialFailure: true
        });
    }
    if (koniec >= celeList.length) {
        await zadRef.update({ status: 'zakonczony', phase: 'gotowe', updatedAt: terazIso(deps) });
    }
    const swieze = (await zadRef.get()).data();
    return wynikZadania(jobId, swieze);
}

/** Przetwarza jeden ograniczony krok trwałego zadania; rola sprawdzana ponownie. */
async function advanceAdminDataJob(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const jobId = ((request && request.data) || {}).jobId;
    if (!jobId || typeof jobId !== 'string') {
        throw new AdminDataError('invalid-argument', 'advanceAdminDataJob wymaga jobId.');
    }
    const zadRef = db.collection('admin_data_jobs').doc(jobId);
    const snap = await zadRef.get();
    if (!snap.exists) {
        throw new AdminDataError('not-found', 'Nie znaleziono zadania admin_data_jobs/' + jobId + '.');
    }
    const zad = snap.data();
    if (zad.ownerUid !== uid) {
        throw new AdminDataError('permission-denied', 'Zadanie należy do innego administratora.');
    }
    if (zad.status !== 'w_trakcie') {
        return wynikZadania(jobId, zad); // idempotentne no-op
    }
    if (zad.typ === 'analiza') return await krokAnaliza(zadRef, jobId, zad, deps);
    if (zad.typ === 'usuniecie') return await krokUsuwanie(zadRef, jobId, zad, deps);
    throw new AdminDataError('failed-precondition', 'Nieznany typ zadania: ' + zad.typ);
}

/** Zadania wznowialne wyłącznie właściciela. */
async function listAdminDataJobs(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const snap = await db.collection('admin_data_jobs').where('ownerUid', '==', uid).get();
    const jobs = snap.docs.map(d => {
        const z = d.data();
        return {
            jobId: d.id,
            typ: z.typ,
            status: z.status,
            phase: z.phase,
            from: z.from,
            to: z.to,
            usuniete: z.usuniete || 0,
            kolekcje: normalizujKolekcje(z.kolekcje || []),
            updatedAt: z.updatedAt
        };
    });
    return { jobs };
}

/** Start usuwania: wymaga zakończonego podglądu, wspieranych kolekcji i obu potwierdzeń. */
async function startAdminDataDelete(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const d = (request && request.data) || {};
    const previewJobId = d.previewJobId;
    const kolekcje = d.collectionNames;
    const potwierdzenie = d.confirmation;

    if (!previewJobId || typeof previewJobId !== 'string') {
        throw new AdminDataError('invalid-argument', 'startAdminDataDelete wymaga previewJobId.');
    }
    if (!Array.isArray(kolekcje) || kolekcje.length === 0 || kolekcje.some(n => typeof n !== 'string' || !n.trim())) {
        throw new AdminDataError('invalid-argument', 'Wymagana co najmniej jedna kolekcja.');
    }
    if (new Set(kolekcje).size !== kolekcje.length) {
        throw new AdminDataError('invalid-argument', 'Duplikaty w wybranych kolekcjach.');
    }
    if (!potwierdzenie || potwierdzenie.reviewed !== true || potwierdzenie.irreversible !== true) {
        throw new AdminDataError('failed-precondition', 'Usuwanie wymaga obu potwierdzeń (reviewed i irreversible).');
    }

    const podglad = await pobierzZadanie(db, previewJobId);
    if (podglad.ownerUid !== uid) {
        throw new AdminDataError('permission-denied', 'Podgląd należy do innego administratora.');
    }
    if (podglad.typ !== 'analiza' || podglad.status !== 'zakonczony') {
        throw new AdminDataError('failed-precondition', 'Podgląd nie jest ukończoną analizą.');
    }

    const summaryMapa = new Map(((podglad.summary && podglad.summary.collections) || []).map(c => [c.name, c]));
    for (const nazwa of kolekcje) {
        const meta = summaryMapa.get(nazwa);
        if (!meta) {
            throw new AdminDataError('failed-precondition', 'Kolekcja spoza podglądu: ' + nazwa);
        }
        if (meta.protected) {
            throw new AdminDataError('failed-precondition', 'Kolekcja chroniona nie może być celem: ' + nazwa);
        }
        if (!meta.dateSupport) {
            throw new AdminDataError('failed-precondition', 'Kolekcja bez obsługi daty nie może być celem zakresowym: ' + nazwa);
        }
    }

    const celePodgladu = (await db.collection('admin_data_jobs').doc(previewJobId).collection('cele').get())
        .docs.map(dd => dd.data());
    const wybraneCele = celePodgladu.filter(c => kolekcje.includes(c.kolekcja));
    if (wybraneCele.length === 0) {
        throw new AdminDataError('failed-precondition', 'Brak kandydatów do usunięcia w wybranych kolekcjach.');
    }

    const jobId = deps.generujId ? deps.generujId('usuniecie') : 'usuniecie-' + Date.now();
    const teraz = terazIso(deps);
    const zadRef = db.collection('admin_data_jobs').doc(jobId);
    await zadRef.set({
        typ: 'usuniecie',
        ownerUid: uid,
        status: 'w_trakcie',
        phase: 'preflight',
        previewJobId,
        from: podglad.from,
        to: podglad.to,
        kolekcje: kolekcje.slice().sort(),
        liczbaCeli: wybraneCele.length,
        usuniete: 0,
        usunieteWpisy: 0,
        kursor: { celeIdx: 0 },
        createdAt: teraz,
        updatedAt: teraz
    });
    const celeRef = zadRef.collection('cele');
    for (const cel of wybraneCele) {
        await celeRef.doc(cel.kolekcja + '__' + cel.dokumentId).set(cel);
    }
    return { jobId };
}

// ==================== NOWE API: rekordy + usunięcie pojedyncze + usunięcie całej kolekcji ====================

/** Lista rekordów (dokumenty) jednej kolekcji, strona po stronie (paginacja po id). */
async function listAdminDataRecords(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const d = (request && request.data) || {};
    const collection = d.collection;
    if (typeof collection !== 'string' || !collection.trim()) {
        throw new AdminDataError('invalid-argument', 'listAdminDataRecords wymaga collection.');
    }
    const dozwolona = await isCollectionAllowed(collection, db);
    if (!dozwolona) {
        throw new AdminDataError('invalid-argument', 'Nieznana lub niedozwolona kolekcja: ' + collection + '.');
    }
    let pageSize = d.pageSize;
    if (pageSize === undefined || pageSize === null) pageSize = 50;
    if (typeof pageSize !== 'number' || !Number.isInteger(pageSize) || pageSize < 1) {
        throw new AdminDataError('invalid-argument', 'pageSize musi być liczbą całkowitą >= 1.');
    }
    if (pageSize > 50) pageSize = 50;
    let cursor = d.cursor;
    if (cursor && typeof cursor === 'object') {
        if (typeof cursor.lastId !== 'string') {
            throw new AdminDataError('invalid-argument', 'cursor.lastId musi być string.');
        }
        cursor = cursor.lastId;
    }
    if (cursor !== undefined && cursor !== null && typeof cursor !== 'string') {
        throw new AdminDataError('invalid-argument', 'cursor musi być string (lastId) lub { lastId }.');
    }
    const snap = await db.collection(collection).get();
    const dane = new Map();
    snap.docs.forEach(dd => { dane.set(dd.id, dd.data ? dd.data() : null); });
    const ids = Array.from(dane.keys()).sort();
    let start = 0;
    if (cursor) {
        start = ids.findIndex(id => id > cursor);
        if (start === -1) start = ids.length;
    }
    const page = ids.slice(start, start + pageSize);
    const records = page.map(id => ({ id: id, daty: etykaetaDatyKolekcji(collection, id, dane.get(id)) }));
    let nextCursor = null;
    if (start + page.length < ids.length) {
        nextCursor = page.length ? page[page.length - 1] : ids[start];
    }
    return { records: records, nextCursor: nextCursor };
}

/** Usuwa jeden dokument danychzej kolekcji i zapisuje wpis audytowy w admin_data_jobs. */
async function deleteAdminDataRecord(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const d = (request && request.data) || {};
    const collection = d.collection;
    const documentId = d.documentId;
    if (typeof collection !== 'string' || !collection.trim()) {
        throw new AdminDataError('invalid-argument', 'deleteAdminDataRecord wymaga collection.');
    }
    if (typeof documentId !== 'string' || !documentId.trim()) {
        throw new AdminDataError('invalid-argument', 'deleteAdminDataRecord wymaga documentId.');
    }
    const dozwolona = await isCollectionAllowed(collection, db);
    if (!dozwolona) {
        throw new AdminDataError('invalid-argument', 'Nieznana lub niedozwolona kolekcja: ' + collection + '.');
    }
    const ref = db.collection(collection).doc(documentId);
    const snap = await ref.get();
    if (!snap.exists) {
        throw new AdminDataError('not-found', 'Nie znaleziono dokumentu ' + collection + '/' + documentId + '.');
    }
    await ref.delete();
    const jobId = deps.generujId ? deps.generujId('usuniecie_rekordu') : 'usuniecie_rekordu-' + Date.now();
    const teraz = terazIso(deps);
    await db.collection('admin_data_jobs').doc(jobId).set({
        typ: 'usuniecie_rekordu',
        ownerUid: uid,
        status: 'zakonczony',
        phase: 'gotowe',
        kolekcja: collection,
        dokumentId: documentId,
        usuniete: 1,
        usunieteWpisy: 0,
        createdAt: teraz,
        updatedAt: teraz
    });
    return { ok: true };
}

/** Start usuwań całej (bez daty) kolekcji: tworzy zadanie scope:'wszesc'. */
async function startAdminDataDeleteAll(request, deps) {
    const db = deps.db;
    const uid = wymaganAdmin(request);
    await sprawdzRoleAdmina(db, uid);
    const d = (request && request.data) || {};
    const collection = d.collection;
    const typedName = d.typedName;
    if (typeof collection !== 'string' || !collection.trim()) {
        throw new AdminDataError('invalid-argument', 'startAdminDataDeleteAll wymaga collection.');
    }
    if (typedName !== collection) {
        throw new AdminDataError('invalid-argument', 'typedName musi być identycznie równoważnie collection.');
    }
    const dozwolona = await isCollectionAllowed(collection, db);
    if (!dozwolona) {
        throw new AdminDataError('invalid-argument', 'Nieznana lub niedozwolona kolekcja: ' + collection + '.');
    }
    const snap = await db.collection(collection).get();
    const jobId = deps.generujId ? deps.generujId('usuniecie') : 'usuniecie-' + Date.now();
    const teraz = terazIso(deps);
    const zadRef = db.collection('admin_data_jobs').doc(jobId);
    await zadRef.set({
        typ: 'usuniecie',
        ownerUid: uid,
        status: 'w_trakcie',
        phase: 'usuwanie',
        scope: 'wszesc',
        kolekcje: [collection],
        from: null,
        to: null,
        liczbaCeli: snap.docs.length,
        usuniete: 0,
        usunieteWpisy: 0,
        kursor: { celeIdx: 0 },
        createdAt: teraz,
        updatedAt: teraz
    });
    const celeRef = zadRef.collection('cele');
    for (const dd of snap.docs) {
        await celeRef.doc(collection + '__' + dd.id).set({
            kolekcja: collection,
            dokumentId: dd.id,
            cel: 'dokument',
            wpisy: null
        });
    }
    return { jobId: jobId };
}
module.exports = {
    resolveAdminDataDate,
    classifyAdminDataDocument,
    listAdminDataCollections,
    getKnownCollections,
    hasDateSupport,
    getDateSupportType,
    // Serwis zadań admina (Task 2)
    startAdminDataAnalysis,
    advanceAdminDataJob,
    listAdminDataJobs,
    startAdminDataDelete,
    listAdminDataRecords,
    deleteAdminDataRecord,
    startAdminDataDeleteAll,
    getAdminDataSummary,
    AdminDataError,
    // Eksportujemy też helpery do testów
    _internal: {
        warsawDayStartMs,
        warsawDayEndMs,
        getWarsawOffsetMs,
        isRealCalendarDate,
        parseToDate,
        normalizeToWarsawDayStart,
        parseDdMmYyyy,
        intervalsOverlap,
        intervalFullyContained,
        KATALOG_KOLEKCJI,
        COLLECTION_DATE_RESOLVERS,
        zliczDokumenty,
        isCollectionAllowed
    }
};
