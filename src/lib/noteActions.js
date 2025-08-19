import { db, storage } from '@/FirebaseConfig';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';
import { ref as storageRef, deleteObject } from 'firebase/storage';

export async function hardDeleteNote(noteId) {
    const snap = await getDoc(doc(db, 'notes', noteId));
    if (!snap.exists()) return;

    const data = snap.data();
    const attachments = Array.isArray(data.attachments) ? data.attachments : [];

    await Promise.allSettled(
        attachments.map((att) =>
            att?.path ? deleteObject(storageRef(storage, att.path)) : Promise.resolve()
        )
    );

    await deleteDoc(doc(db, 'notes', noteId));
}
