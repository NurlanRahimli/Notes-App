'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/FirebaseConfig';
import NoteForm from '@/components/dashboard/NoteForm';

export default function EditNotePage() {
    const router = useRouter();
    const { noteId } = useParams();;
    const [note, setNote] = useState(null);
    const [loading, setLoading] = useState(true);
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        (async () => {
            try {
                const snap = await getDoc(doc(db, 'notes', noteId));
                if (!snap.exists()) {
                    setMissing(true);
                } else {
                    setNote({ id: snap.id, ...snap.data() });
                }
            } finally {
                setLoading(false);
            }
        })();
    }, [noteId]);

    if (loading) return <div className="p-6">Loading…</div>;
    if (missing) return <div className="p-6">Note not found.</div>;

    return (
        <NoteForm
            mode="edit"
            noteId={note.id}
            initialNote={note}
            onSaved={() => router.push('/dashboard')}
        />
    );
}
