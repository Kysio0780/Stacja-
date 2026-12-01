'use strict';
// Czysta logika progu bezczynnosci blokady biometrycznej.
// Plik jest ladowany jako zwykly skrypt w przegladarce i wymagany w testach Node.
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) {
        root.czyMinelaBezczynnosc = api.czyMinelaBezczynnosc;
        root.prawidlowyProg = api.prawidlowyProg;
    }
})(typeof window !== 'undefined' ? window : null, function () {
    const DOMYSLNY_PROG_MINUT = 1;
    const DOZWOLONE_PROGI = [1, 3, 5];

    function prawidlowyProg(minuty) {
        const liczba = Number(minuty);
        // Stary próg 15 min (sprzed scalenia UI) mapujemy na 5 min.
        if (liczba === 15) return 5;
        return DOZWOLONE_PROGI.includes(liczba) ? liczba : DOMYSLNY_PROG_MINUT;
    }

    function czyMinelaBezczynnosc(ostatniaAktywnosc, teraz, minuty) {
        const progMs = prawidlowyProg(minuty) * 60 * 1000;
        if (!Number.isFinite(ostatniaAktywnosc) || !Number.isFinite(teraz)) return false;
        return (teraz - ostatniaAktywnosc) >= progMs;
    }

    return { DOMYSLNY_PROG_MINUT, DOZWOLONE_PROGI, prawidlowyProg, czyMinelaBezczynnosc };
});
