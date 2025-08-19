"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getAuth } from "firebase/auth";
import {
    addDoc, collection, serverTimestamp, updateDoc, doc,
    query as fsQuery, where, limit, onSnapshot, getDoc
} from "firebase/firestore";
import {
    getDownloadURL, ref as storageRef, uploadBytes, deleteObject
} from "firebase/storage";

import { db, storage } from "@/FirebaseConfig";
import { Editor } from "@tinymce/tinymce-react";
import DOMPurify from "isomorphic-dompurify";
import { ICONS } from "@/constants/noteIcons";

// ====== CONFIGS ======
const iconChoices = ["📓", "📅", "🛠️", "📦", "🖼️", "📸", "💬", "⚙️"];
const colorChoices = ["#87BAF5", "#AA87F5", "#F0864A", "#F674AD", "#8AC3A3", "#8D5630"];

const EMOJI_TO_KEY = (() => {
    const map = new Map();
    Object.entries(ICONS).forEach(([key, emoji]) => map.set(emoji, key));
    if (!map.has("📓")) map.set("📓", "book");
    if (!map.has("📅")) map.set("📅", "calendar");
    if (!map.has("🛠️")) map.set("🛠️", "tools");
    if (!map.has("📦")) map.set("📦", "box");
    if (!map.has("🖼️")) map.set("🖼️", "picture");
    if (!map.has("📸")) map.set("📸", "camera");
    if (!map.has("💬")) map.set("💬", "chat");
    if (!map.has("⚙️")) map.set("⚙️", "settings");
    return map;
})();

// Hex -> key used in Firestore
const HEX_TO_COLOR_KEY = {
    "#87BAF5": "blue",
    "#AA87F5": "purple",
    "#F0864A": "orange",
    "#F674AD": "pink",
    "#8AC3A3": "green",
    "#8D5630": "brown",
};
// Key -> hex (for preview when editing notes saved as keys)
const COLOR_KEY_TO_HEX = {
    blue: "#87BAF5",
    purple: "#AA87F5",
    orange: "#F0864A",
    pink: "#F674AD",
    green: "#8AC3A3",
    brown: "#8D5630",
};

// ====== COMPONENT ======
/**
 * Props:
 * - mode: "create" | "edit" (default: "create")
 * - noteId: string (required for edit)
 * - initialNote: { title, content, icon(key or emoji), color(key or hex), sharedWith[uid], attachments[] }
 * - onSaved: ({id}) => void
 */
export default function NoteForm({
    mode = "create",
    noteId,
    initialNote = null,
    onSaved,
}) {
    // ---------- FORM STATE ----------
    const [form, setForm] = useState({
        title: "Example Note",
        description: "Lorem Ipsum is simply dummy text of the printing and typesetting industry...",
        icon: "📓",        // UI uses emoji; saved as key
        color: "#87BAF5", // UI uses hex; saved as key
    });
    const [submitting, setSubmitting] = useState(false);

    // New files selected in this session
    const [files, setFiles] = useState([]);
    // Existing attachments already on the note (for edit)
    const [existingAttachments, setExistingAttachments] = useState([]); // [{name,url,contentType,size,path}]
    const [removedAttachmentIdx, setRemovedAttachmentIdx] = useState(new Set()); // indexes flagged for removal

    // Share-with typeahead
    const [shareQuery, setShareQuery] = useState("");
    const [hits, setHits] = useState([]);
    const [selectedUsers, setSelectedUsers] = useState([]); // {id, username, photoURL, email}

    // ---------- LOAD INITIAL NOTE FOR EDIT ----------
    useEffect(() => {
        if (mode !== "edit" || !initialNote) return;

        // Title
        const title = initialNote.title ?? "";
        // Content (HTML)
        const description = initialNote.content ?? "";

        // Icon: convert stored key -> emoji if needed
        const iconKey = initialNote.icon;
        const iconEmoji =
            Object.entries(ICONS).find(([k, v]) => k === iconKey)?.[1] ||
            "📓";

        // Color: initialNote.color may be key or hex; convert to hex for UI
        const colorField = initialNote.color;
        const colorHex = (typeof colorField === "string" && colorField.startsWith("#"))
            ? colorField
            : (COLOR_KEY_TO_HEX[colorField] || "#87BAF5");

        setForm({ title, description, icon: iconEmoji, color: colorHex });

        // Existing attachments
        const atts = Array.isArray(initialNote.attachments) ? initialNote.attachments : [];
        setExistingAttachments(atts);
        setRemovedAttachmentIdx(new Set());

        // Preload selected users from sharedWith UIDs
        const uids = Array.isArray(initialNote.sharedWith) ? initialNote.sharedWith : [];
        if (!uids.length) {
            setSelectedUsers([]);
            return;
        }
        // fetch user docs for chips
        (async () => {
            try {
                const snapshots = await Promise.all(uids.map((uid) => getDoc(doc(db, "users", uid))));
                const users = snapshots
                    .filter((s) => s.exists())
                    .map((s) => ({ id: s.id, ...s.data() }));
                setSelectedUsers(users);
            } catch {
                // fallback to just UIDs if user docs missing
                setSelectedUsers(uids.map((id) => ({ id, username: id })));
            }
        })();
    }, [mode, initialNote]);

    // ---------- TYPEAHEAD ----------
    useEffect(() => {
        if (!shareQuery.trim()) {
            setHits([]);
            return;
        }
        const qLower = shareQuery.toLowerCase();
        const start = qLower;
        const end = qLower + "\uf8ff";

        const usersRef = collection(db, "users");
        const qry = fsQuery(
            usersRef,
            where("usernameLower", ">=", start),
            where("usernameLower", "<=", end),
            limit(8)
        );
        const unsub = onSnapshot(qry, (snap) => {
            const me = getAuth().currentUser?.uid;
            const arr = snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .filter((u) => u.id !== me);
            setHits(arr);
        });
        return () => unsub();
    }, [shareQuery]);

    const addShareUser = (u) => {
        if (!selectedUsers.some((s) => s.id === u.id)) {
            setSelectedUsers((prev) => [...prev, u]);
        }
        setShareQuery("");
        setHits([]);
    };
    const removeShareUser = (uid) =>
        setSelectedUsers((prev) => prev.filter((u) => u.id !== uid));

    // ---------- HANDLERS ----------
    const previewStyle = useMemo(() => ({ backgroundColor: form.color }), [form.color]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
    };
    const handleIconClick = (icon) => setForm((p) => ({ ...p, icon }));
    const handleColorClick = (color) => setForm((p) => ({ ...p, color }));

    const handleReset = () => {
        setForm({ title: "", description: "", icon: "📓", color: "#87BAF5" });
        setFiles([]);
        setExistingAttachments([]);
        setRemovedAttachmentIdx(new Set());
        setSelectedUsers([]);
        setShareQuery("");
        setHits([]);
    };

    // attachments
    const onPickFiles = (e) => {
        const chosen = Array.from(e.target.files || []);
        const allowed = chosen.filter((f) =>
            ["image/", "application/pdf"].some((p) => f.type.startsWith(p))
        );
        setFiles((prev) => [...prev, ...allowed]);
    };
    const removeNewFile = (idx) => setFiles((prev) => prev.filter((_, i) => i !== idx));
    const toggleRemoveExisting = (idx) => {
        setRemovedAttachmentIdx((set) => {
            const next = new Set(set);
            next.has(idx) ? next.delete(idx) : next.add(idx);
            return next;
        });
    };

    // ---------- SAVE (CREATE or EDIT) ----------
    async function handleSave() {
        const auth = getAuth();
        const user = auth.currentUser;
        if (!user) {
            alert("Please sign in first.");
            return;
        }
        if (!form.title.trim()) {
            alert("Please enter a title.");
            return;
        }

        setSubmitting(true);
        try {
            const iconKey = EMOJI_TO_KEY.get(form.icon) || "book";
            const colorKey = HEX_TO_COLOR_KEY[form.color] || "blue";
            // UIDs only
            const sharedWith = Array.from(new Set(selectedUsers.map((u) => u.id)));


            if (mode === "create") {
                // 1) create doc
                const noteRef = await addDoc(collection(db, "notes"), {
                    ownerId: user.uid,
                    title: form.title.trim(),
                    content: form.description,
                    icon: iconKey,
                    color: colorKey,  // save the KEY
                    sharedWith, // <-- now UIDs
                    attachments: [],
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                });

                // 2) upload new attachments
                const uploads = await Promise.all(
                    files.map(async (file) => {
                        const random = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
                        const path = `notes/${noteRef.id}/${random}_${file.name}`;
                        const sref = storageRef(storage, path);
                        await uploadBytes(sref, file);
                        const url = await getDownloadURL(sref);
                        return { name: file.name, url, contentType: file.type, size: file.size, path };
                    })
                );

                if (uploads.length) {
                    await updateDoc(doc(db, "notes", noteRef.id), {
                        attachments: uploads,
                        updatedAt: serverTimestamp(),
                    });
                }

                onSaved && onSaved({ id: noteRef.id });
                handleReset();
                return;
            }

            // -------- EDIT MODE --------
            if (!noteId) throw new Error("noteId is required in edit mode");

            // 1) build final attachments list
            const keptExisting = existingAttachments.filter((_, idx) => !removedAttachmentIdx.has(idx));

            const uploadedNew = await Promise.all(
                files.map(async (file) => {
                    const random = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2));
                    const path = `notes/${noteId}/${random}_${file.name}`;
                    const sref = storageRef(storage, path);
                    await uploadBytes(sref, file);
                    const url = await getDownloadURL(sref);
                    return { name: file.name, url, contentType: file.type, size: file.size, path };
                })
            );

            const finalAttachments = [...keptExisting, ...uploadedNew];

            // 2) update doc
            await updateDoc(doc(db, "notes", noteId), {
                title: form.title.trim(),
                content: form.description,
                icon: iconKey,
                color: colorKey,
                sharedWith, // <-- now UIDs
                attachments: finalAttachments,
                updatedAt: serverTimestamp(),
            });

            // 3) delete removed files from Storage (best-effort)
            const removed = existingAttachments
                .map((att, idx) => (removedAttachmentIdx.has(idx) ? att : null))
                .filter(Boolean);
            await Promise.allSettled(
                removed.map((att) => att?.path ? deleteObject(storageRef(storage, att.path)) : Promise.resolve())
            );

            onSaved && onSaved({ id: noteId });
        } catch (err) {
            console.error(err);
            alert("Failed to save note.");
        } finally {
            setSubmitting(false);
        }
    }

    // ---------- UI ----------
    return (
        <div>
            <h2 className="py-5 mt-5 lg:mt-0 mb-4 text-2xl text-black bg-white rounded-lg ps-8 dark:text-white dark:bg-[#18181B]">
                {mode === "edit" ? "Edit Note" : "New Note"}
            </h2>

            <div className="flex flex-col gap-6 lg:flex-row">
                {/* Form */}
                <div className="flex-1 p-6 bg-white rounded-lg shadow dark:bg-[#18181B]">
                    {/* Title */}
                    <label className="block mb-3">
                        <span className="block mb-1 text-sm font-medium">Title</span>
                        <input
                            type="text"
                            name="title"
                            value={form.title}
                            onChange={handleChange}
                            className="w-full px-3 py-2 border rounded dark:bg-neutral-800 dark:text-white"
                            placeholder="Note title"
                        />
                    </label>

                    {/* Description */}
                    <label className="block mb-3">
                        <span className="block mb-1 text-sm font-medium">Description</span>
                        <Editor
                            apiKey=""
                            value={form.description}
                            onEditorChange={(content) => setForm((prev) => ({ ...prev, description: content }))}
                            init={{
                                height: 300,
                                menubar: false,
                                plugins:
                                    "advlist autolink lists link image charmap preview anchor " +
                                    "searchreplace visualblocks code fullscreen " +
                                    "insertdatetime media table code help wordcount",
                                toolbar:
                                    "undo redo | blocks | bold italic underline strikethrough | " +
                                    "alignleft aligncenter alignright alignjustify | " +
                                    "bullist numlist outdent indent | removeformat | help",
                                content_style:
                                    "body { font-family:Inter,Helvetica,Arial,sans-serif; font-size:14px }",
                            }}
                            tinymceScriptSrc="https://cdn.jsdelivr.net/npm/tinymce@6.8.4/tinymce.min.js"
                        />
                    </label>

                    {/* Attachments (new) */}
                    <label className="block mb-4">
                        <span className="block mb-1 text-sm font-medium">Attachments (images/PDF)</span>
                        <input
                            type="file"
                            accept="image/*,application/pdf"
                            multiple
                            onChange={onPickFiles}
                            className="block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded file:border-0
                         file:text-sm file:font-semibold file:bg-black file:text-white
                         hover:file:bg-[#292929] dark:file:bg-white dark:file:text-black"
                        />
                        {!!files.length && (
                            <ul className="mt-2 space-y-1 text-sm">
                                {files.map((f, i) => (
                                    <li key={i} className="flex items-center justify-between gap-2">
                                        <span className="truncate">{f.name}</span>
                                        <button
                                            type="button"
                                            onClick={() => removeNewFile(i)}
                                            className="px-2 py-1 text-xs border rounded hover:bg-neutral-100 dark:hover:bg-neutral-800"
                                        >
                                            remove
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </label>

                    {/* Existing attachments (edit mode) */}
                    {mode === "edit" && existingAttachments.length > 0 && (
                        <div className="mb-4">
                            <span className="block mb-1 text-sm font-medium">Existing attachments</span>
                            <ul className="mt-2 space-y-1 text-sm">
                                {existingAttachments.map((att, idx) => (
                                    <li key={idx} className="flex items-center justify-between gap-2">
                                        <a href={att.url} target="_blank" rel="noreferrer" className="underline truncate">
                                            {att.name || "attachment"}
                                        </a>
                                        <label className="inline-flex items-center gap-2 text-xs">
                                            <input
                                                type="checkbox"
                                                checked={removedAttachmentIdx.has(idx)}
                                                onChange={() => toggleRemoveExisting(idx)}
                                            />
                                            remove on update
                                        </label>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Share with */}
                    <div className="mb-4">
                        <span className="block mb-1 text-sm font-medium">Share with</span>

                        {/* Selected chips */}
                        {selectedUsers.length > 0 && (
                            <div className="flex flex-wrap gap-2 mb-2">
                                {selectedUsers.map((u) => (
                                    <div key={u.id} className="flex items-center gap-2 px-2 py-1 text-sm border rounded-full">
                                        {u.photoURL ? (
                                            <img src={u.photoURL} alt="" className="w-5 h-5 rounded-full" />
                                        ) : (
                                            <div className="w-5 h-5 rounded-full bg-neutral-400" />
                                        )}
                                        <span>@{u.username || u.id}</span>
                                        <button
                                            type="button"
                                            onClick={() => removeShareUser(u.id)}
                                            className="ml-1 text-xs opacity-70 hover:opacity-100"
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Input + suggestions */}
                        <input
                            type="text"
                            value={shareQuery}
                            onChange={(e) => setShareQuery(e.target.value)}
                            className="w-full px-3 py-2 border rounded dark:bg-neutral-800 dark:text-white"
                            placeholder="Type a username to share with…"
                        />

                        {!!hits.length && (
                            <div className="mt-2 border divide-y rounded dark:divide-neutral-800 dark:border-neutral-800">
                                {hits.map((u) => (
                                    <button
                                        key={u.id}
                                        type="button"
                                        onClick={() => addShareUser(u)}
                                        className="flex items-center w-full gap-3 p-2 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800"
                                    >
                                        {u.photoURL ? (
                                            <img src={u.photoURL} alt="" className="rounded-full w-7 h-7" />
                                        ) : (
                                            <div className="rounded-full w-7 h-7 bg-neutral-400" />
                                        )}
                                        <div className="flex flex-col">
                                            <span className="text-sm font-medium">@{u.username || u.id}</span>
                                            <span className="text-xs opacity-70">{u.email || ""}</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Icon */}
                    <label className="block mb-3">
                        <span className="block mb-1 text-sm font-medium">Icon</span>
                        <div className="flex flex-wrap gap-2 mt-1">
                            {iconChoices.map((ic) => (
                                <button
                                    key={ic}
                                    type="button"
                                    onClick={() => handleIconClick(ic)}
                                    className={`cursor-pointer p-2 border rounded text-xl ${form.icon === ic ? "bg-black text-white dark:bg-white dark:text-black" : "bg-transparent"
                                        }`}
                                    aria-label={`Choose icon ${ic}`}
                                >
                                    {ic}
                                </button>
                            ))}
                        </div>
                    </label>

                    {/* Color */}
                    <label className="block mb-4">
                        <span className="block mb-1 text-sm font-medium">Color</span>
                        <div className="flex flex-wrap gap-2 mt-1">
                            {colorChoices.map((clr) => (
                                <button
                                    type="button"
                                    key={clr}
                                    onClick={() => handleColorClick(clr)}
                                    className={`w-8 h-8 rounded-full cursor-pointer border-2 ${form.color === clr ? "border-black dark:border-white" : "border-transparent"
                                        }`}
                                    style={{ backgroundColor: clr }}
                                    aria-label={`Choose color ${clr}`}
                                />
                            ))}
                        </div>
                    </label>

                    {/* Actions */}
                    <div className="flex gap-2">
                        <button
                            onClick={handleReset}
                            className="px-4 py-2 border rounded cursor-pointer dark:text-white"
                            type="button"
                            disabled={submitting}
                        >
                            ⏮ Reset
                        </button>
                        <button
                            onClick={handleSave}
                            className="px-4 py-2 text-white bg-black rounded cursor-pointer dark:bg-white dark:text-black hover:bg-[#292929] transition duration-300 disabled:opacity-60"
                            type="button"
                            disabled={submitting}
                        >
                            {submitting ? (mode === "edit" ? "Updating..." : "Saving...") : (mode === "edit" ? "✅ Update" : "💾 Save")}
                        </button>
                    </div>
                </div>

                {/* Preview */}
                <div className="w-full p-6 rounded-lg shadow dark:bg-[#18181B] lg:max-w-md" style={previewStyle}>
                    <div className="mb-2 text-3xl">{form.icon}</div>
                    <h3 className="mb-1 text-lg font-semibold text-white">{form.title}</h3>
                    <div
                        className="mb-2 richtext richtext--invert"
                        dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(form.description) }}
                    />
                    <p className="mb-1 text-sm text-white">
                        👤 {selectedUsers.length ? `${selectedUsers.length} collaborator(s)` : "Only Me"}
                    </p>
                    <p className="text-sm text-white">📅 {new Date().toLocaleDateString()}</p>
                </div>
            </div>
        </div>
    );
}
