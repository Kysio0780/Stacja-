'use strict';
// Przypomnienia o notatkach admina o stałych godzinach (9:00 i 13:00
// Europe/Warsaw) w dniach wynikających z wybranych opcji — liczby dni przed
// terminem notatki [5,3,2,1,0], gdzie 0 = dzień terminu. Tylko dla
// niezrealizowanych notatek z terminem. Czysta logika dat jest oddzielona
// od adaptera Firebase, dzięki czemu można ją testować bez deployu i sekretów.

const { wyslijDoOdbiorcow } = require('./logika');

const STREFA_NOTATEK = 'Europe/Warsaw';
const GODZINY_PRZYPOMNIEN = Object.freeze(['9:00', '13:00']);
const OPCJE_DNI = Object.freeze([5, 3, 2, 1, 0]);
const ETYKIETY_OPCJI = Object.freeze({
    5: '5 dni przed',
    3: '3 dni przed',
    2: '2 dni przed',
    1: '1 dzień przed',
    0: 'w dniu terminu'
});

const formatStrefy = new Intl.DateTimeFormat('en-CA', {
    timeZone: STREFA_NOTATEK,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
});

function parsujGodzine(wartosc) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(wartosc || ''));
    if (!m) return null;
    const godzina = Number(m[1]);
    const minuta = Number(m[2]);
    return godzina > 23 || minuta > 59 ? null : { godzina, minuta };
}

function offsetStrefyMs(czasMs) {
    const czesci = {};
    formatStrefy.formatToParts(new Date(czasMs)).forEach(p => {
        if (p.type !== 'literal') czesci[p.type] = Number(p.value);
    });
    const jakUtc = Date.UTC(
        czesci.year, czesci.month - 1, czesci.day,
        czesci.hour, czesci.minute, czesci.second
    );
    return jakUtc - Math.floor(czasMs / 1000) * 1000;
}

// Zamiana czasu z Europe/Warsaw na UTC, także przy zmianie czasu letni/zimowy.
function czasLokalnyNaMs(czesci) {
    const jakUtc = Date.UTC(
        czesci.rok, czesci.miesiac - 1, czesci.dzien,
        czesci.godzina || 0, czesci.minuta || 0, 0
    );
    const pierwszyOffset = offsetStrefyMs(jakUtc);
    let wynik = jakUtc - pierwszyOffset;
    const drugiOffset = offsetStrefyMs(wynik);
    if (drugiOffset !== pierwszyOffset) wynik = jakUtc - drugiOffset;
    return wynik;
}

function dzisiejszeCzesciStrefy(terazMs) {
    const czesci = {};
    formatStrefy.formatToParts(new Date(terazMs)).forEach(p => {
        if (p.type !== 'literal') czesci[p.type] = Number(p.value);
    });
    return { rok: czesci.year, miesiac: czesci.month, dzien: czesci.day };
}

function dataIsoCzesci(czesci) {
    return `${String(czesci.rok).padStart(4, '0')}-${String(czesci.miesiac).padStart(2, '0')}-${String(czesci.dzien).padStart(2, '0')}`;
}

// Normalizacja pola przypomnienia do liczb dni przed terminem. Starsze
// formaty (obiekt względny, tablica godzin ["9:00","13:00"]) są ignorowane
// bez migracji — nie wyzwolą wysyłki.
function opcjePrzypomnien(wybrane) {
    if (!Array.isArray(wybrane) || !wybrane.length) return [];
    return [...new Set(wybrane.map(Number).filter(n => OPCJE_DNI.includes(n)))];
}

function roznicaDni(termin, dataDzis) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(termin || ''))) return null;
    const t = termin.split('-').map(Number);
    const d = dataDzis.split('-').map(Number);
    return Math.round(
        (Date.UTC(t[0], t[1] - 1, t[2]) - Date.UTC(d[0], d[1] - 1, d[2])) / 86400000
    );
}

// Dzisiejsze wystąpienia przypomnień: opcja pasuje, gdy różnica dni
// (termin - dzisiaj) jest wśród wybranych opcji; wysyłka po stałej godzinie
// (9:00 lub 13:00), znacznik per data+godzina+opcja jeszcze nie ustawiony.
function przypomnieniaDoWyslania(notatka, terazMs = Date.now()) {
    if (!notatka || notatka.status === 'zrealizowana') return [];
    if (!notatka.termin) return [];
    const wybrane = opcjePrzypomnien(notatka.przypomnienia);
    if (!wybrane.length) return [];
    const wyslane = new Set(Array.isArray(notatka.przypomnieniaWyslane)
        ? notatka.przypomnieniaWyslane.map(String)
        : []);

    const dzis = dzisiejszeCzesciStrefy(terazMs);
    const dataDzis = dataIsoCzesci(dzis);
    const roznica = roznicaDni(notatka.termin, dataDzis);
    if (roznica === null || !wybrane.includes(roznica)) return [];

    const etykieta = ETYKIETY_OPCJI[roznica] || `${roznica} dni przed`;
    const wynik = [];
    GODZINY_PRZYPOMNIEN.forEach(godzina => {
        const czesciGodziny = parsujGodzine(godzina);
        if (!czesciGodziny) return;
        const czasMs = czasLokalnyNaMs({
            rok: dzis.rok, miesiac: dzis.miesiac, dzien: dzis.dzien,
            godzina: czesciGodziny.godzina, minuta: czesciGodziny.minuta
        });
        const kluczWyslany = `${dataDzis}|${godzina}|opcja${roznica}`;
        if (czasMs <= terazMs && !wyslane.has(kluczWyslany)) {
            wynik.push({
                klucz: godzina,
                etykieta,
                czasMs,
                kluczWyslany
            });
        }
    });
    return wynik.sort((a, b) => a.czasMs - b.czasMs);
}

function dokumentWysylki(notatkaId, wpis) {
    const stabilnyKlucz = String(wpis.kluczWyslany).replace(/[^A-Za-z0-9_-]/g, '_');
    return `notatka_${notatkaId}_${stabilnyKlucz}`;
}

async function przetworzPrzypomnieniaNotatek(ctx, notatki, odbiorcy, opcje = {}) {
    const terazMs = Number.isFinite(opcje.terazMs) ? opcje.terazMs : Date.now();
    const stat = { notatki: 0, przypomnienia: 0, wyslane: 0, bledy: 0 };
    for (const notatka of notatki || []) {
        const doWyslania = przypomnieniaDoWyslania(notatka, terazMs);
        if (!doWyslania.length) continue;
        stat.notatki++;
        for (const wpis of doWyslania) {
            stat.przypomnienia++;
            const documentId = dokumentWysylki(notatka.id, wpis);
            try {
                const wynik = await wyslijDoOdbiorcow(ctx, {
                    typ: 'przypomnienie_notatki',
                    documentId,
                    odbiorcy,
                    tytul: 'Przypomnienie o notatce',
                    tresc: `${String(notatka.tytul || 'Notatka')} — ${wpis.etykieta}`,
                    watek: `notatka_${notatka.id}`,
                    ikona: opcje.ikona,
                    badge: opcje.badge,
                    teraz: new Date(terazMs).toISOString()
                });
                stat.wyslane += wynik.wyslane;
                // Znacznik wspólny z lokalnym przypomnieniem w aplikacji.
                // Rezerwacja pushWysylki pozostaje głównym dedupem per odbiorca.
                if (wynik.wyslane > 0 && typeof ctx.oznaczPrzypomnienieNotatki === 'function') {
                    await ctx.oznaczPrzypomnienieNotatki(notatka.id, wpis.kluczWyslany);
                }
            } catch (e) {
                stat.bledy++;
                ctx.log(`Błąd przypomnienia ${documentId}: ${String(e && e.message || e).slice(0, 200)}`);
            }
        }
    }
    ctx.log(`Podsumowanie przypomnień notatek: ${JSON.stringify(stat)}`);
    return stat;
}

module.exports = {
    STREFA_NOTATEK,
    GODZINY_PRZYPOMNIEN,
    OPCJE_DNI,
    ETYKIETY_OPCJI,
    czasLokalnyNaMs,
    przypomnieniaDoWyslania,
    dokumentWysylki,
    przetworzPrzypomnieniaNotatek
};
