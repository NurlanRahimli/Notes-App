"use client";
import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { useRouter } from "next/navigation";
import NoteCard from "./NoteCard";
import { getOwnedNotes, getSharedWithMeNotes } from "@/lib/firebaseService";
import { hardDeleteNote } from "@/lib/noteActions"; // <-- add this

function fmt(ts) {
    if (!ts) return "";
    const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export default function NotesGrid({ activeTab }) {
    const [uid, setUid] = useState(null);
    const [notes, setNotes] = useState([]);
    const [loading, setLoading] = useState(true);
    const router = useRouter(); // <-- add this

    // Auth subscription
    useEffect(() => {
        const unsub = onAuthStateChanged(getAuth(), (user) => {
            setUid(user ? user.uid : null);
        });
        return unsub;
    }, []);

    useEffect(() => {
        let alive = true;
        if (!uid) {
            setNotes([]);
            setLoading(false);
            return;
        }

        (async () => {
            setLoading(true);
            try {
                const owned = await getOwnedNotes(uid);

                let shared = [];
                try {
                    shared = await getSharedWithMeNotes(uid);
                } catch (e) {
                    // permission-denied is fine; just show owned
                    if (e.code !== "permission-denied") console.warn(e);
                }

                const byId = new Map();
                [...owned, ...shared].forEach((n) => byId.set(n.id, n));

                const arr = Array.from(byId.values())
                    .map((n) => ({ ...n, date: fmt(n.updatedAt || n.createdAt) }))
                    .sort((a, b) => {
                        const ta = a.updatedAt?.toMillis?.() ?? +new Date(a.updatedAt || a.createdAt || 0);
                        const tb = b.updatedAt?.toMillis?.() ?? +new Date(b.updatedAt || b.createdAt || 0);
                        return tb - ta;
                    });

                if (alive) setNotes(arr);
            } finally {
                if (alive) setLoading(false);
            }
        })();

        return () => {
            alive = false;
        };
    }, [uid]);

    const filteredNotes = useMemo(() => {
        let out = notes;

        if (activeTab === "Shared Notes") {
            // Notes shared *with* me (I'm a collaborator, not the owner)
            out = notes.filter(
                (n) =>
                    Array.isArray(n.sharedWith) &&
                    uid &&
                    n.sharedWith.includes(uid) &&
                    n.ownerId !== uid
            );
        } else if (activeTab === "Shared By Me") {
            // Notes I own and shared with others
            out = notes.filter(
                (n) =>
                    n.ownerId === uid &&
                    Array.isArray(n.sharedWith) &&
                    n.sharedWith.length > 0
            );
        }
        // You can keep/add branches for "Pin Notes" and "Favourite Notes" later

        return out;
    }, [notes, activeTab, uid]);

    // ---- NEW: handlers for card menu ----
    const handleEdit = (note) => {
        router.push(`/dashboard/${note.id}/edit`);
    };

    const handleDelete = async (note) => {
        const ok = confirm("Delete this note? This cannot be undone.");
        if (!ok) return;

        // Optimistic update
        setNotes((prev) => prev.filter((n) => n.id !== note.id));
        try {
            await hardDeleteNote(note.id);
        } catch (e) {
            // Revert on failure
            setNotes((prev) => [note, ...prev]);
            alert("Failed to delete note.");
            console.error(e);
        }
    };

    if (loading) {
        return (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-40 rounded-xl bg-muted/40 animate-pulse" />
                ))}
            </div>
        );
    }

    if (!uid) {
        return <div className="text-sm text-muted-foreground">Please sign in to see your notes.</div>;
    }

    if (filteredNotes.length === 0) {
        return (
            <div className="text-sm text-muted-foreground">
                No notes found{activeTab && activeTab !== "All" ? ` in "${activeTab}"` : ""}.
            </div>
        );
    }

    return (
        <AnimatePresence mode="wait">
            <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="grid items-stretch grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3"
            >
                {filteredNotes.map((note) => (
                    <NoteCard
                        key={note.id}
                        note={note}
                        onEdit={handleEdit}     // <-- pass handlers to card
                        onDelete={handleDelete}

                    />
                ))}
            </motion.div>
        </AnimatePresence>
    );
}
