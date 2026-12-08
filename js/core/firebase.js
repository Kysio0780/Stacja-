'use strict';
// Udostępnia importy Firebase (z inline <script type="module"> w index.html) jako zmienne globalne,
// dokładnie pod tymi samymi nazwami, których używał oryginalny kod.
if (!window.FB) throw new Error('Firebase nie załadowany (brak połączenia z internetem?)');
const {
    initializeApp, deleteApp, getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
    onAuthStateChanged, updatePassword, EmailAuthProvider, reauthenticateWithCredential, deleteUser,
    getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
    doc, getDoc, setDoc, updateDoc, deleteDoc, deleteField, collection, getDocs, addDoc,
    query, where, limit, runTransaction, onSnapshot, writeBatch, documentId,
    getMessaging, getToken, deleteToken,
    getStorage, storageRef, uploadBytes, getDownloadURL, deleteObject,
    getFunctions, httpsCallable
} = window.FB;

const firebaseConfig = window.FIREBASE_CONFIG;
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const storage = getStorage(app);

/* Trwały cache Firestore: zapisy wykonane bez sieci trafiają do kolejki na urządzeniu
   i wysyłają się same po odzyskaniu połączenia. Gdy przeglądarka nie pozwoli
   (np. tryb prywatny), zostaje zwykły cache w pamięci. */
let db;
try {
    db = initializeFirestore(app, {
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    });
} catch (e) {
    console.warn('Trwały cache Firestore niedostępny, używam pamięci:', e);
    db = getFirestore(app);
}

/* Klient Cloud Functions (callable) — region zgodny z wdrożonymi funkcjami. */
const fbFunctions = getFunctions(app, 'europe-central2');
