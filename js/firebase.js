// ===============================
// FIREBASE IMPORTS
// ===============================

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.1.0/firebase-firestore.js";


// ===============================
// FIREBASE CONFIGURATION
// ===============================

const firebaseConfig = {

    apiKey: "AIzaSyAq23ts_zVwmLIFph_F49FeYHA0XIYtFhI",

    authDomain: "sssbhdd-e2a8f.firebaseapp.com",

    projectId: "sssbhdd-e2a8f",

    storageBucket: "sssbhdd-e2a8f.firebasestorage.app",

    messagingSenderId: "195763222666",

    appId: "1:195763222666:web:9f79531120a521c457d573",

    measurementId: "G-84LLY09N86"

};


// ===============================
// INITIALIZE FIREBASE
// ===============================

const app = initializeApp(firebaseConfig);


// ===============================
// SERVICES
// ===============================

const auth = getAuth(app);

const db = getFirestore(app);


// ===============================
// EXPORT
// ===============================

export { auth, db, firebaseConfig };
