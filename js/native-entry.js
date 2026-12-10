// Ten plik jest bundlowany przez esbuild do js/vendor/capacitor-native.js.
// Dzięki temu zwykłe <script> w aplikacji mogą używać natywnych pluginów
// bez wprowadzania bundlera do całego projektu.
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { NativeBiometric } from '@capgo/capacitor-native-biometric';
import { PushNotifications } from '@capacitor/push-notifications';

window.NativeBridge = {
    Capacitor,
    App,
    Camera,
    CameraResultType,
    CameraSource,
    Filesystem,
    Directory,
    Share,
    NativeBiometric,
    PushNotifications
};

// Nasłuch kliknięć i pierwszego planu z natywnego pluginu PushNotifications (APK).
const PushNotificationsNatywny = window.NativeBridge && window.NativeBridge.PushNotifications;
if (PushNotificationsNatywny && typeof PushNotificationsNatywny.addListener === 'function') {
    // pushNotificationReceived: nie zapisujemy celu — kliknięcie obsłuży pushNotificationActionPerformed.
    // Zapis przy samym odebraniu mógłby pomylić nawigację, gdy użytkownik zignoruje powiadomienie
    // i przejdzie do innego modułu (hashchange by odebrał stary cel).
    PushNotificationsNatywny.addListener('pushNotificationReceived', () => {
        // placeholder dla przyszłego toastu / logowania
    });
    PushNotificationsNatywny.addListener('pushNotificationActionPerformed', (zad) => {
        const notif = zad && zad.notification;
        const target = notif && notif.data && notif.data.target;
        if (!target) return;
        if (typeof window.otworzZPowiadomienia === 'function') { window.otworzZPowiadomienia(target); return; }
        zapiszCelZPowiadomienia(target);
    });
}

// Zapis targetu, gdy deep-link.js jeszcze się nie załadował.
function zapiszCelZPowiadomienia(target) {
    if (typeof window.zapamietajCelPowiadomienia === 'function') { window.zapamietajCelPowiadomienia(target); return; }
    try { localStorage.setItem('spapp_cel_powiadomienia', target); } catch (e) { /* bez localStorage */ }
}

