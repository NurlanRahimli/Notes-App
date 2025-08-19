// src/lib/auth.js
import { auth } from "@/FirebaseConfig";
import { toast } from "react-toastify";
import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    GoogleAuthProvider,
    signInWithPopup,
    updateProfile,
    sendEmailVerification,
} from "firebase/auth";
import { createUserInFirestore } from "./firebaseService"; // the upsert helper

export function watchAuth(callback) {
    return onAuthStateChanged(auth, callback);
}

export async function signupEmail({ email, password, username }) {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);

    // set displayName for convenience
    if (username) {
        await updateProfile(cred.user, { displayName: username.trim() });
    }

    // create/upsert user doc
    await createUserInFirestore(cred.user, username);

    // send verification email
    await sendEmailVerification(cred.user);

    return cred.user;
}

export function loginEmail({ email, password }) {
    return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function loginGoogle() {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);

    // ensure user doc exists for OAuth sign-ins too
    await createUserInFirestore(cred.user, cred.user.displayName || "");
    return cred.user;
}

export function logout() {
    return signOut(auth);
}
