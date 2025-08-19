// src/lib/firebaseService.js
import { db, auth } from "../FirebaseConfig"; // <-- ensure casing/path matches your file!
import { sendPasswordResetEmail } from "firebase/auth";
import {
    collection,
    doc,
    getDoc,
    setDoc,
    getDocs,
    query,
    where,
    orderBy,
    addDoc,
    serverTimestamp,
    updateDoc,
    deleteDoc,
    onSnapshot,
    arrayUnion,
    // --- NEW: if you later run a migration, you may also import writeBatch
    // writeBatch,
} from "firebase/firestore";

// --- helpers ---
const NOTES = () => collection(db, "notes");
const NOTE = (id) => doc(db, "notes", id);

// --- NEW: users helper (for email -> uid lookups) ---
const USERS = () => collection(db, "users");


/**
 * DEV ONLY: Fetch all notes (no auth). Requires very open rules.
 * In production this will fail (as intended) when rules restrict access.
 * Orders by updatedAt desc if present; otherwise Firestore will error if index missing.
 */
export async function getAllNotes() {
    // Feel free to remove `orderBy` to avoid index requirements during dev:
    // const snap = await getDocs(NOTES());
    const snap = await getDocs(query(NOTES(), orderBy("updatedAt", "desc")));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Get a single note by id (null if missing or not allowed by rules)
 */
export async function getNoteById(noteId) {
    const snap = await getDoc(NOTE(noteId));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

/**
 * Get notes owned by the user (rules will allow)
 * We avoid orderBy here to keep it index-free; sort in UI instead.
 */
export async function getOwnedNotes(uid) {
    if (!uid) return [];
    const snap = await getDocs(query(NOTES(), where("ownerId", "==", uid)));
    console.log("owned count:", snap.size);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Get notes shared WITH the user (rules will allow)
 * Avoid orderBy to skip composite index for now; sort in UI instead.
 */
export async function getSharedWithMeNotes(uid) {
    if (!uid) return [];
    try {
        const q = query(NOTES(), where("sharedWith", "array-contains", uid));
        console.log("[svc] shared query:", q); // Log the query
        const snap = await getDocs(q);
        console.log("[svc] shared results:", snap.docs.map((d) => d.id));
        return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (err) {
        console.error("[svc] shared query failed:", err.code, err.message);
        throw err;
    }
}

// (kept) internal example; prefer exported helpers below
async function shareNote(noteId, userIdToShareWith) {
    const noteRef = doc(db, "notes", noteId);
    await updateDoc(noteRef, {
        sharedWith: arrayUnion(userIdToShareWith),
    });
}

/**
 * Convenience: get all notes I can see (owned + shared), de-duped
 */
export async function getMyNotes(uid) {
    if (!uid) return [];
    const [owned, shared] = await Promise.all([
        getOwnedNotes(uid), // ownerId == uid
        getSharedWithMeNotes(uid), // sharedWith array-contains uid
    ]);
    console.log("total (pre-dedupe):", owned.length + shared.length);
    const map = new Map();
    [...owned, ...shared].forEach((n) => map.set(n.id, n));
    const arr = Array.from(map.values());
    console.log("total (post-dedupe):", arr.length);
    return arr;
}

/**
 * Create a note
 * Use icon/color as you prefer; this enforces ownerId from the signed-in user.
 * NOTE: sharedWith should contain **UIDs** (not emails).
 */
export async function createNote({
    title = "",
    content = "",
    icon = "📓",
    color = "#87BAF5",
    attachments = [],
    sharedWith = [], // <-- must be array of UIDs
    folderId = null,
}) {
    const uid = auth.currentUser?.uid;
    if (!uid) throw new Error("Not signed in");

    // ✅ force to UIDs before saving
    const sharedWithUid = await ensureUids(sharedWith);

    const ref = await addDoc(NOTES(), {
        ownerId: uid,
        folderId,
        title,
        content,
        icon,
        color,
        attachments,
        sharedWith: sharedWithUid,   // always UIDs
        isArchived: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    });
    return ref.id;
}

/**
 * Update a note (owner or editor per your rules; if you keep owner-only, rules will enforce)
 */
export async function updateNote(noteId, patch = {}) {
    const payload = {
        ...patch,
        updatedAt: serverTimestamp(),
    };
    await updateDoc(NOTE(noteId), payload);
}

/**
 * Share a note with specific user IDs (simple helper)
 * Pass an array of UIDs. This merges (unique) with existing sharedWith.
 */
export async function setNoteSharedWith(noteId, userIdsOrEmails = []) {
    const current = await getNoteById(noteId);
    if (!current) throw new Error("Note not found or not accessible");

    const existing = Array.isArray(current.sharedWith) ? current.sharedWith : [];

    // ✅ normalize both old data and new inputs to UIDs
    const existingUids = await ensureUids(existing);
    const newUids = await ensureUids(userIdsOrEmails);

    const merged = Array.from(new Set([...existingUids, ...newUids]));

    await updateDoc(NOTE(noteId), {
        sharedWith: merged,
        updatedAt: serverTimestamp(),
    });
}

/**
 * Create/merge user doc (your original function, just imports fixed)
 */
export const createUserInFirestore = async (user, username = "") => {
    try {
        const rawUsername =
            (username ?? "").trim() || (user.displayName ?? "").trim() || "";

        const usernameLower = rawUsername ? rawUsername.toLowerCase() : "";

        await setDoc(
            doc(db, "users", user.uid),
            {
                uid: user.uid,
                email: (user.email || "").toLowerCase(),
                username: rawUsername,
                usernameLower,
                photoURL: user.photoURL || null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            },
            { merge: true } // idempotent upsert
        );
    } catch (error) {
        console.error("Error creating user document:", error);
        throw error;
    }
};

/* ----------------------------- NEW: SHARING ----------------------------- */

/** Look up a user's UID from their email (lowercased) via `users` collection. */
export async function getUidByEmail(email) {
    const emailLower = (email || "").trim().toLowerCase();
    if (!emailLower) return null;

    const q = query(USERS(), where("email", "==", emailLower));
    const snap = await getDocs(q);
    const d = snap.docs[0];
    if (!d) return null;

    const data = d.data() || {};
    return data.uid || d.id; // support either pattern
}


// Normalize a mixed array (UIDs or emails) into a unique list of UIDs
async function ensureUids(values = []) {
    const uniq = Array.from(new Set((values || []).map(v => (v || "").trim()).filter(Boolean)));
    const resolved = await Promise.all(
        uniq.map(async (v) => (v.includes("@") ? await getUidByEmail(v) : v))
    );
    return Array.from(new Set(resolved.filter(Boolean)));
}



/** Share a note with a single UID (explicit UID path). */
export async function shareNoteWithUserId(noteId, recipientUid) {
    if (!recipientUid) return;
    await updateDoc(NOTE(noteId), {
        sharedWith: arrayUnion(recipientUid),
        updatedAt: serverTimestamp(),
    });
}

/**
 * Share a note with one or more emails.
 * Resolves emails to UIDs and adds them to `sharedWith` (array of UIDs).
 * Returns { added: string[], notFound: string[] } (UIDs added, emails not found)
 */
export async function shareNoteWithEmails(noteId, emails = []) {
    const uniqEmails = Array.from(
        new Set(
            (emails || [])
                .map((e) => (e || "").trim().toLowerCase())
                .filter(Boolean)
        )
    );

    if (uniqEmails.length === 0) {
        return { added: [], notFound: [] };
    }

    const pairs = await Promise.all(
        uniqEmails.map(async (email) => ({ email, uid: await getUidByEmail(email) }))
    );

    const addedUids = pairs.filter((p) => p.uid).map((p) => p.uid);
    const notFound = pairs.filter((p) => !p.uid).map((p) => p.email);

    if (addedUids.length) {
        await updateDoc(NOTE(noteId), {
            sharedWith: arrayUnion(...addedUids),
            updatedAt: serverTimestamp(),
        });
    }

    return { added: addedUids, notFound };
}

/* ------------------------- PASSWORD RESET (Auth) ------------------------ */

/** Send the password reset email using Firebase’s default reset page. */
export async function sendPasswordReset(email) {
    const trimmed = (email || "").trim().toLowerCase();
    if (!trimmed) throw new Error("email-required");
    await sendPasswordResetEmail(auth, trimmed);
}

/** Map Firebase Auth errors to friendly messages. */
export function mapAuthError(err) {
    const code = err?.code || "";
    switch (code) {
        case "auth/invalid-email":
            return "That email looks invalid.";
        case "auth/user-not-found":
            return "If an account exists, we'll send a reset link.";
        case "auth/too-many-requests":
            return "Too many attempts. Please try again later.";
        default:
            return "Something went wrong. Please try again.";
    }
}



/* ------------------------- ------------------- ------------------------ */
/* ------------------------- ------------------- ------------------------ */
/* ------------------------- ------------------- ------------------------ */
/* ------------------------- USER PROFILE UPDATE ------------------------ */
/* ------------------------- ------------------- ------------------------ */
/* ------------------------- ------------------- ------------------------ */
/* ------------------------- ------------------- ------------------------ */

export async function updateMyProfileUsername(username) {
    const user = auth.currentUser;
    const uid = user?.uid;
    if (!uid) throw new Error("not-signed-in");

    const trimmed = (username || "").trim();
    const usernameLower = trimmed.toLowerCase();

    // uniqueness check (case-insensitive)
    const qy = query(collection(db, "users"), where("usernameLower", "==", usernameLower));
    const snap = await getDocs(qy);
    if (snap.docs.some((d) => d.id !== uid)) {
        const err = new Error("username taken");
        err.code = "username-taken";
        throw err;
    }

    await setDoc(doc(db, "users", uid), {
        username: trimmed,
        usernameLower,
        updatedAt: serverTimestamp(),
    }, { merge: true });

    try { await updateProfile(user, { displayName: trimmed }); } catch { }

    return { username: trimmed, usernameLower };
}


// returns the Firestore user doc (or creates a shell if missing)
export async function getMyUserDoc() {
    const user = auth.currentUser;
    if (!user) return null;

    const ref = doc(db, "users", user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
        await setDoc(ref, {
            uid: user.uid,
            email: (user.email || "").toLowerCase(),
            username: "",
            usernameLower: "",
            photoURL: user.photoURL || "",
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        }, { merge: true });
        return (await getDoc(ref)).data();
    }
    return { id: snap.id, ...snap.data() };
}