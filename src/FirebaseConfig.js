import { initializeApp, getApps } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
    apiKey: "AIzaSyBtMx2mce-MoXqFBdbwlc6RWhTzT6GNJ7c",
    authDomain: "notes-app-d3685.firebaseapp.com",
    projectId: "notes-app-d3685",
    storageBucket: "notes-app-d3685.appspot.com", // ← Keep this as is
    messagingSenderId: "1308823559",
    appId: "1:1308823559:web:33215753cc34ae022381da"
};

export const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

// Explicitly initialize storage with the new URL
export const storage = getStorage(
    app,
    "gs://notes-app-d3685.firebasestorage.app" // ← New URL here
);