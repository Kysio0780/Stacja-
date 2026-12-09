'use strict';
// Moduł aparatu — wspólny podgląd kamery dla wszystkich miejsc dodawania zdjęć.
// Otwierający moduł przekazuje funkcję, która odbiera zrobiony plik (callback).

let strumienAparatu = null;
let odbiorcaZdjeciaAparatu = null;

function ustawPrzyciskiAparatu(etap) {
    const podglad = etap === 'podglad';
    const zrob = document.getElementById('aparat-btn-zrob');
    const zatwierdz = document.getElementById('aparat-btn-zatwierdz');
    const nowe = document.getElementById('aparat-btn-nowe');
    if (zrob) zrob.classList.toggle('hidden', podglad);
    if (zatwierdz) zatwierdz.classList.toggle('hidden', !podglad);
    if (nowe) nowe.classList.toggle('hidden', !podglad);
    if (!podglad && zrob) zrob.disabled = false;
}

function zatrzymajAparat() {
    if (strumienAparatu) {
        strumienAparatu.getTracks().forEach(track => track.stop());
        strumienAparatu = null;
    }
    const video = document.getElementById('aparat-video');
    if (video) video.srcObject = null;
}

window.zamknijAparat = function() {
    zatrzymajAparat();
    odbiorcaZdjeciaAparatu = null;
    const modal = document.getElementById('modal-aparat');
    if (modal) modal.classList.add('hidden');
};

// callback(plik) zostaje wywołany po naciśnięciu „Zatwierdź".
window.otworzAparat = async function(callback) {
    if (typeof callback !== 'function') { alert('Brak odbiorcy zdjęcia z aparatu.'); return; }

    // W APK używamy natywnego aparatu (systemowy podgląd i zatwierdzenie).
    if (window.NativeApp && typeof window.NativeApp.isNative === 'function' && window.NativeApp.isNative()) {
        try {
            const dataUrl = await window.NativeApp.takePicture();
            if (!dataUrl) return;
            const blob = await fetch(dataUrl).then(r => r.blob());
            callback(new File([blob], `aparat_${Date.now()}.jpg`, { type: 'image/jpeg' }));
        } catch (e) {
            alert('Nie udało się zrobić zdjęcia: ' + e.message);
        }
        return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Ta przeglądarka nie udostępnia aparatu. Użyj wyboru zdjęcia z pliku.');
        return;
    }

    odbiorcaZdjeciaAparatu = callback;

    const modal = document.getElementById('modal-aparat');
    const blad = document.getElementById('aparat-blad');
    const video = document.getElementById('aparat-video');
    const canvas = document.getElementById('aparat-canvas');

    blad.classList.add('hidden');
    blad.innerText = '';
    video.classList.remove('hidden');
    canvas.classList.add('hidden');
    ustawPrzyciskiAparatu('zdjecie');
    modal.classList.remove('hidden');

    try {
        zatrzymajAparat();
        strumienAparatu = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: 'environment' } },
            audio: false
        });
        video.srcObject = strumienAparatu;
        await video.play();
    } catch (e) {
        blad.innerText = 'Nie udało się uruchomić aparatu: ' + e.message +
            '. Sprawdź uprawnienia przeglądarki lub użyj wyboru zdjęcia z pliku.';
        blad.classList.remove('hidden');
        const zrob = document.getElementById('aparat-btn-zrob');
        if (zrob) zrob.disabled = true;
    }
};

window.zrobZdjecieAparatem = function() {
    const video = document.getElementById('aparat-video');
    if (!video || !video.videoWidth) return alert('Aparat jeszcze się nie uruchomił.');

    const canvas = document.getElementById('aparat-canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);

    video.classList.add('hidden');
    canvas.classList.remove('hidden');
    ustawPrzyciskiAparatu('podglad');
};

window.zrobNoweZdjecieAparatem = function() {
    const video = document.getElementById('aparat-video');
    const canvas = document.getElementById('aparat-canvas');
    canvas.classList.add('hidden');
    video.classList.remove('hidden');
    ustawPrzyciskiAparatu('zdjecie');
    if (video.srcObject) video.play().catch(() => { });
};

window.zatwierdzZdjecieAparatem = async function() {
    const canvas = document.getElementById('aparat-canvas');
    if (!canvas || !canvas.width) return alert('Najpierw zrób zdjęcie.');
    const odbiorca = odbiorcaZdjeciaAparatu;
    if (!odbiorca) return alert('Nie wiadomo, gdzie zapisać zdjęcie. Zamknij i spróbuj ponownie.');

    const przekaz = plik => {
        window.zamknijAparat();
        odbiorca(plik);
    };

    try {
        if (canvas.toBlob) {
            canvas.toBlob(blob => {
                if (!blob) { alert('Nie udało się utworzyć zdjęcia. Spróbuj ponownie.'); return; }
                przekaz(new File([blob], `aparat_${Date.now()}.jpg`, { type: 'image/jpeg' }));
            }, 'image/jpeg', 0.92);
        } else {
            // Starsze przeglądarki — data URL zostanie zamieniony na plik przy zapisie.
            przekaz(canvas.toDataURL('image/jpeg', 0.92));
        }
    } catch (e) { alert('Błąd zapisu zdjęcia: ' + e.message); }
};

/* ===== Wspólne wejście zdjęć: okrągły przycisk (+) z wyborem źródła ===== */
// Wzorzec jak w czacie: klik rozwija menu „Galeria / Aparat". Kontener
// .zdjecie-dodawanie ma data-input z id ukrytego pola <input type="file">.

function zamknijWszystkieMenuZdjec() {
    document.querySelectorAll('.zdjecie-zrodla:not(.hidden)').forEach(menu => menu.classList.add('hidden'));
    document.querySelectorAll('.zdjecie-plus[aria-expanded="true"]')
        .forEach(btn => btn.setAttribute('aria-expanded', 'false'));
}

window.przelaczWyborZdjecia = function (btn) {
    const kontener = btn.closest('.zdjecie-dodawanie');
    const menu = kontener ? kontener.querySelector('.zdjecie-zrodla') : null;
    if (!menu) return;
    const byloOtwarte = !menu.classList.contains('hidden');
    zamknijWszystkieMenuZdjec();
    if (byloOtwarte) return;
    menu.classList.remove('hidden');
    btn.setAttribute('aria-expanded', 'true');
};

window.zamknijWyborZdjecia = function (btn) {
    const kontener = btn.closest('.zdjecie-dodawanie');
    if (!kontener) return;
    const menu = kontener.querySelector('.zdjecie-zrodla');
    if (menu) menu.classList.add('hidden');
    const przycisk = kontener.querySelector('.zdjecie-plus');
    if (przycisk) przycisk.setAttribute('aria-expanded', 'false');
};

window.wybierzZdjecieZGalerii = function (btn) {
    const kontener = btn.closest('.zdjecie-dodawanie');
    const pole = kontener && kontener.dataset.input
        ? document.getElementById(kontener.dataset.input)
        : null;
    if (!pole) return alert('Nie znaleziono pola zdjęcia.');
    window.zamknijWyborZdjecia(btn);
    pole.click();
};

document.addEventListener('click', event => {
    if (!event.target.closest('.zdjecie-dodawanie')) zamknijWszystkieMenuZdjec();
});

/* ===== Konkretne miejsca użycia aparatu ===== */

window.otworzAparatDlaPlanogramu = function() {
    window.otworzAparat(plik => window.zapiszZdjeciaWPlanogramie([plik]));
};

window.otworzAparatDlaWiadomosci = function() {
    // Wywołanie przechodzi przez normalną walidację formularza wiadomości.
    window.wyslijWiadomosc({ aparat: true });
};

window.otworzAparatDlaSprzatania = function() {
    // Wywołanie przechodzi przez normalne zapisywanie szczegółów półki.
    window.zapiszSzczegolyPolki({ aparat: true });
};

/* ===== Podglądy wybranych zdjęć (widget .zdjecie-dodawanie) ===== */
// Po wyborze plików (input change, także pliki z aparatu) pokazujemy
// miniaturki (URL.createObjectURL, wysokość ~64px, zaokrąglone) albo, gdy
// miniatura się nie da, ikonę #bi-camera z nazwą pliku. Przy wielu plikach
// miniwekty + licznik „wybrano N”. Przycisk „×” czyszczy wybór i url.

const ZDJEC_URLI = new WeakMap();

function poleZDanychZKontenera(kontener) {
    if (!kontener || !kontener.dataset.input) return null;
    return document.getElementById(kontener.dataset.input);
}

function usunZdjecieZKontenera(kontener, plik) {
    const pole = poleZDanychZKontenera(kontener);
    if (!pole) return;
    const pozostale = Array.from(pole.files || []).filter(f => f !== plik);
    if (typeof DataTransfer !== 'undefined') {
        const dt = new DataTransfer();
        pozostale.forEach(f => dt.items.add(f));
        pole.files = dt.files;
    }
    if (ZDJEC_URLI.has(plik)) {
        try { URL.revokeObjectURL(ZDJEC_URLI.get(plik)); } catch (e) { }
        ZDJEC_URLI.delete(plik);
    }
    odswiezPodgladyZdjec();
}

function odswiezPodgladyZdjec() {
    document.querySelectorAll('.zdjecie-podglad').forEach(el => el.remove());
    document.querySelectorAll('.zdjecie-licznik').forEach(el => el.remove());
    const kontenery = Array.from(document.querySelectorAll('.zdjecie-dodawanie'));
    let liczba = 0;
    for (const kontener of kontenery) {
        const pole = poleZDanychZKontenera(kontener);
        if (!pole || !pole.files || pole.files.length === 0) continue;
        for (const plik of Array.from(pole.files)) {
            liczba++;
            const wrap = document.createElement('div');
            wrap.className = 'zdjecie-podglad';
            let zalaczono = false;
            try {
                const url = URL.createObjectURL(plik);
                ZDJEC_URLI.set(plik, url);
                const img = document.createElement('img');
                img.src = url;
                img.alt = plik.name;
                img.style.height = '64px';
                img.style.borderRadius = '8px';
                img.style.maxWidth = '64px';
                img.style.objectFit = 'cover';
                wrap.appendChild(img);
                zalaczono = true;
            } catch (e) { }
            if (!zalaczono) {
                const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                svg.className = 'bi';
                svg.setAttribute('width', '64');
                svg.setAttribute('height', '64');
                svg.setAttribute('viewBox', '0 0 16 16');
                const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
                use.setAttribute('href', '#bi-camera');
                svg.appendChild(use);
                const nazwa = document.createElement('div');
                nazwa.textContent = plik.name;
                nazwa.style.fontSize = '0.7em';
                nazwa.style.maxWidth = '64px';
                nazwa.style.overflow = 'hidden';
                nazwa.style.textOverflow = 'ellipsis';
                wrap.appendChild(svg);
                wrap.appendChild(nazwa);
            }
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'zdjecie-usun';
            btn.setAttribute('aria-label', 'Usuń ' + plik.name);
            btn.textContent = '×';
            btn.addEventListener('click', () => {
                const k = btn.closest('.zdjecie-dodawanie');
                usunZdjecieZKontenera(k, plik);
            });
            wrap.appendChild(btn);
            kontener.appendChild(wrap);
        }
    }
    if (liczba > 0) {
        const licznik = document.createElement('span');
        licznik.className = 'zdjecie-licznik';
        licznik.textContent = 'wybrano ' + liczba;
        document.querySelectorAll('.zdjecie-licznik').forEach(el => el.remove());
        // dodaj licznik do pierwszego kontenera z plikami
        for (const kontener of kontenery) {
            const pole = poleZDanychZKontenera(kontener);
            if (pole && pole.files && pole.files.length > 0) {
                kontener.appendChild(licznik);
                break;
            }
        }
    }
}

document.addEventListener('change', event => {
    if (event.target && event.target.type === 'file') {
        odswiezPodgladyZdjec();
    }
});

// Globalny czyszczący wszystkie wybory zdjęć.
window.czysczZdjecia = function() {
    // Najpierw zebraj wszystkie pliki, by odwołać ich URL-e
    const wszystkiePliki = [];
    document.querySelectorAll('.zdjecie-dodawanie').forEach(kontener => {
        const pole = poleZDanychZKontenera(kontener);
        if (pole && pole.files) {
            for (const plik of Array.from(pole.files)) {
                wszystkiePliki.push(plik);
            }
        }
    });
    // Odwołaj URL-e
    for (const plik of wszystkiePliki) {
        if (ZDJEC_URLI.has(plik)) {
            try { URL.revokeObjectURL(ZDJEC_URLI.get(plik)); } catch (e) { }
            ZDJEC_URLI.delete(plik);
        }
    }
    // Wyczyść pola
    document.querySelectorAll('.zdjecie-dodawanie').forEach(kontener => {
        const pole = poleZDanychZKontenera(kontener);
        if (pole) {
            pole.value = '';
            if (typeof DataTransfer !== 'undefined') {
                const dt = new DataTransfer();
                pole.files = dt.files;
            }
        }
    });
    odswiezPodgladyZdjec();
};

// Po zamknięciu modala z widgetem .zdjecie-dodawanie (przycisk Zamknij/Anuluj,
// klik w tło, Escape) czyscamy wybory zdjęć (window.czysczZdjecia).
document.addEventListener('click', event => {
    const target = event.target;
    if (!target || !target.closest) return;
    const overlay = target.closest('.modal-overlay');
    if (!overlay) return;
    if (!overlay.querySelector('.zdjecie-dodawanie input[type="file"]')) return;
    const tekst = (target.textContent || '').trim();
    if (target === overlay || tekst === 'Zamknij' || tekst === 'Anuluj') {
        window.czysczZdjecia();
    }
});
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const overlay = document.querySelector('.modal-overlay:not(.hidden)');
    if (overlay && overlay.querySelector('.zdjecie-dodawanie input[type="file"]')) {
        window.czysczZdjecia();
    }
});
