'use strict';
// Cykliczne przypomnienia o notatkach admina. Czysta logika dat jest oddzielona
// od adaptera Firebase, dzięki czemu można ją testować bez deployu i sekretów.

const { wyslijDoOdbiorcow } = require('./logika');

const STREFA_NOTATEK = 'Europe/Warsaw';
const GODZINA_PRZYPOMNIENIA = 9;
const OPCJE_WZGLEDNE = Object.freeze([
    { klucz: 'przed7', dni: 7, etykieta: '7 dni przed terminem' },
    { klucz: 'przed2', dni: 2, etykieta: '2 dni przed terminem' },
    { klucz: 'przed1', dni: 1, etykieta: '1 dzień przed terminem' },
    { klucz: 'wDniu', dni: 0, etykieta: 'w ostatnim dniu terminu' }
]);

const formatStrefy = new Intl.DateTimeFormat('en-CA', {
    timeZone: STREFA_NOTATEK,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
});

function parsujDateCzas(wartosc) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(String(wartosc || ''));
    if (!m) return null;
    const czesci = {
        rok: Number(m[1]), miesiac: Number(m[2]), dzien: Number(m[3]),
        godzina: m[4] === undefined ? 0 : Number(m[4]),
        minuta: m[5] === undefined ? 0 : Number(m[5])
    };
    const kontrola = new Date(Date.UTC(czesci.rok, czesci.miesiac - 1, czesci.dzien));
    if (kontrola.getUTCFullYear() !== czesci.rok
        || kontrola.getUTCMonth() !== czesci.miesiac - 1
        || kontrola.getUTCDate() !== czesci.dzien
        || czesci.godzina > 23 || czesci.minuta > 59) return null;
    return czesci;
}

function przesunDniKalendarzowe(data, dni) {
    const przesunieta = new Date(Date.UTC(data.rok, data.miesiac - 1, data.dzien - dni));
    return {
        rok: przesunieta.getUTCFullYear(),
        miesiac: przesunieta.getUTCMonth() + 1,
        dzien: przesunieta.getUTCDate(),
        godzina: GODZINA_PRZYPOMNIENIA,
        minuta: 0
    };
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

function przypomnieniaDoWyslania(notatka, terazMs = Date.now()) {
    if (!notatka || notatka.status === 'zrealizowana') return [];
    const p = notatka.przypomnienia && typeof notatka.przypomnienia === 'object'
        ? notatka.przypomnienia
        : {};
    const wyslane = new Set(Array.isArray(notatka.przypomnieniaWyslane)
        ? notatka.przypomnieniaWyslane.map(String)
        : []);
    const wynik = [];

    if (p.wlasna) {
        const czesci = parsujDateCzas(p.wlasna);
        if (czesci) {
            const czasMs = czasLokalnyNaMs(czesci);
            const kluczWyslany = `wlasna|${czasMs}`;
            if (czasMs <= terazMs && !wyslane.has(kluczWyslany)) {
                wynik.push({ klucz: 'wlasna', etykieta: 'własna data', czasMs, kluczWyslany });
            }
        }
    }

    const termin = parsujDateCzas(notatka.termin);
    if (termin) {
        OPCJE_WZGLEDNE.forEach(opcja => {
            if (!p[opcja.klucz]) return;
            const czasMs = czasLokalnyNaMs(przesunDniKalendarzowe(termin, opcja.dni));
            const kluczWyslany = `${opcja.klucz}|${notatka.termin}|${czasMs}`;
            if (czasMs <= terazMs && !wyslane.has(kluczWyslany)) {
                wynik.push({
                    klucz: opcja.klucz, etykieta: opcja.etykieta,
                    czasMs, kluczWyslany
                });
            }
        });
    }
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
    czasLokalnyNaMs,
    przypomnieniaDoWyslania,
    dokumentWysylki,
    przetworzPrzypomnieniaNotatek
};
