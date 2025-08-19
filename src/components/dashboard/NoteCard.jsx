"use client";

import { useState, useMemo, useEffect } from "react";
import DOMPurify from "isomorphic-dompurify";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Ellipsis,
    Eye,
    Pencil,
    Trash2,
    CalendarDays,
    UserRound,
    Users,
    FileText,
} from "lucide-react";

import { ICONS } from "@/constants/noteIcons";
import { COLOR_CLASS } from "@/constants/noteColors";

// NEW: load user docs for collaborators
import { db } from "@/FirebaseConfig";
import { doc, getDoc } from "firebase/firestore";

// Safe TS -> Date formatting
function formatWhen(ts) {
    if (!ts) return "";
    const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// --- helpers to classify attachments ---
const isImage = (a) => {
    const ct = (a?.contentType || "").toLowerCase();
    const name = (a?.name || "").toLowerCase();
    return ct.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|avif)$/i.test(name);
};
const isPDF = (a) => {
    const ct = (a?.contentType || "").toLowerCase();
    const name = (a?.name || "").toLowerCase();
    return ct.includes("pdf") || /\.pdf$/i.test(name);
};

// --- small attachment strip for the card ---
function AttachStrip({ attachments = [] }) {
    if (!attachments.length) return null;

    const images = attachments.filter(isImage);
    const pdfs = attachments.filter(isPDF);
    const thumbs = images.slice(0, 3);

    return (
        <div className="flex items-center gap-2 px-4 mt-3">
            {thumbs.map((a, idx) => (
                <div key={idx} className="w-16 h-16 overflow-hidden rounded-md shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={a.url}
                        alt={a.name || "attachment"}
                        className="object-cover w-full h-full"
                        loading="lazy"
                        draggable={false}
                    />
                </div>
            ))}

            {images.length > 3 && (
                <div className="grid w-16 h-16 text-xs rounded-md bg-black/10 dark:bg-white/10 place-items-center">
                    +{images.length - 3}
                </div>
            )}

            {pdfs.length > 0 && (
                <span className="ml-1 inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-full bg-neutral-200 dark:bg-neutral-700">
                    <FileText className="w-3 h-3" />
                    {pdfs.length} PDF{pdfs.length > 1 ? "s" : ""}
                </span>
            )}
        </div>
    );
}

// --- tiny helper: HTML -> plain text for the card preview ---
function htmlToText(html = "") {
    if (typeof window === "undefined") return ""; // safety on SSR
    const div = document.createElement("div");
    div.innerHTML = html;
    return (div.textContent || div.innerText || "").trim();
}

export default function NoteCard({ note, onEdit, onDelete, onView }) {
    const [isViewOpen, setIsViewOpen] = useState(false);

    const iconChar = useMemo(() => ICONS[note.icon] || "📓", [note.icon]);
    const bgClass = useMemo(() => COLOR_CLASS[note.color] || "", [note.color]);

    const sharesCount = Array.isArray(note.sharedWith) ? note.sharedWith.length : 0;
    const when = formatWhen(note.updatedAt || note.createdAt);

    const attachments = Array.isArray(note.attachments) ? note.attachments : [];
    const images = attachments.filter(isImage);
    const pdfs = attachments.filter(isPDF);

    // --- CARD EXCERPT (plain text, clamped) ---
    const excerptText = useMemo(() => {
        const text = htmlToText(note.content || "");
        return text.length > 300 ? text.slice(0, 300) + "…" : text;
    }, [note.content]);

    // --- MODAL CONTENT (sanitized rich HTML) ---
    const safeHtml = useMemo(() => {
        const clean = DOMPurify.sanitize(note.content || "", {
            FORBID_TAGS: ["script", "style", "iframe"],
            FORBID_ATTR: ["onerror", "onload"],
            FORBID_DATA_URI: true,
        });

        if (typeof window !== "undefined") {
            const temp = document.createElement("div");
            temp.innerHTML = clean;
            temp.querySelectorAll("a").forEach((a) => {
                a.setAttribute("target", "_blank");
                a.setAttribute("rel", "noopener noreferrer");
            });
            return temp.innerHTML;
        }
        return clean;
    }, [note.content]);

    const previewHtml = useMemo(() => {
        return DOMPurify.sanitize(note.content || "", {
            FORBID_TAGS: ["script", "style", "iframe"],
            FORBID_ATTR: ["onerror", "onload"],
            FORBID_DATA_URI: true,
        });
    }, [note.content]);

    // NEW: shared users for the dialog footer
    const [sharedUsers, setSharedUsers] = useState([]);
    const [loadingShared, setLoadingShared] = useState(false);

    useEffect(() => {
        if (!isViewOpen) return;
        const uids = Array.isArray(note.sharedWith) ? note.sharedWith : [];
        if (uids.length === 0) {
            setSharedUsers([]);
            return;
        }
        let alive = true;
        setLoadingShared(true);

        (async () => {
            try {
                const snaps = await Promise.allSettled(
                    uids.map((uid) => getDoc(doc(db, "users", uid)))
                );
                const users = snaps
                    .filter((s) => s.status === "fulfilled" && s.value.exists())
                    .map((s) => ({ id: s.value.id, ...s.value.data() }));
                if (alive) setSharedUsers(users);
            } finally {
                if (alive) setLoadingShared(false);
            }
        })();

        return () => {
            alive = false;
        };
    }, [isViewOpen, note.sharedWith]);

    function handleView() {
        if (onView) onView(note);
        setIsViewOpen(true);
    }

    async function handleDelete() {
        if (onDelete) await onDelete(note);
    }

    return (
        <div className={`relative flex h-[350px] flex-col pt-4 transition border shadow-md rounded-xl hover:shadow-xl ${bgClass}`}>
            <div className="flex justify-between px-4 pb-5">
                <span className="text-[25px] leading-none">{iconChar}</span>

                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button className="p-1 rounded outline-none">
                            <Ellipsis className="w-5 h-5 cursor-pointer text-muted-foreground" />
                        </button>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent className="w-40" align="end">
                        <DropdownMenuItem className="cursor-pointer" onClick={handleView}>
                            <Eye className="w-4 h-4 mr-2" />
                            View
                        </DropdownMenuItem>

                        <DropdownMenuItem className="cursor-pointer" onClick={() => onEdit && onEdit(note)}>
                            <Pencil className="w-4 h-4 mr-2" />
                            Edit
                        </DropdownMenuItem>

                        <DropdownMenuItem
                            className="text-red-600 cursor-pointer focus:text-red-600"
                            onClick={handleDelete}
                        >
                            <Trash2 className="w-4 h-4 mr-2" />
                            Delete
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            {/* content */}
            <h3 className="px-4 text-[23px] font-semibold">{note.title}</h3>

            {/* CARD: sanitized HTML preview */}
            <div
                className="px-4
          richtext
          text-gray-700 dark:text-gray-100/80
          overflow-hidden [display:-webkit-box] [-webkit-line-clamp:3] [-webkit-box-orient:vertical]
        "
                dangerouslySetInnerHTML={{ __html: previewHtml }}
            />

            {/* attachment strip */}
            <AttachStrip attachments={attachments} />

            <div className="flex items-center justify-between px-4 mt-4 text-sm text-gray-600 dark:text-gray-300">
                <span className="flex items-center gap-1">
                    {sharesCount > 0 ? (
                        <>
                            <Users className="w-4 h-4" />
                            {sharesCount} {sharesCount === 1 ? "Share" : "Shares"}
                        </>
                    ) : (
                        <>
                            <UserRound className="w-4 h-4" />
                            Only You
                        </>
                    )}
                </span>

                <span className="flex items-center gap-1">
                    <CalendarDays className="w-4 h-4" />
                    {when}
                </span>
            </div>

            {/* View modal with sanitized rich HTML + simple gallery */}
            <Dialog open={isViewOpen} onOpenChange={setIsViewOpen}>
                <DialogContent className="max-w-lg max-h-[80vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>{note.title}</DialogTitle>

                        <div
                            className="richtext"
                            dangerouslySetInnerHTML={{ __html: safeHtml }}
                        />
                    </DialogHeader>

                    {(images.length > 0 || pdfs.length > 0) && (
                        <div className="mt-3 space-y-3">
                            {images.length > 0 && (
                                <div className="grid grid-cols-3 gap-2">
                                    {images.map((a, i) => (
                                        <a
                                            key={i}
                                            href={a.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="block overflow-hidden rounded"
                                            title={a.name || "image"}
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={a.url}
                                                alt={a.name || "image"}
                                                className="object-cover w-full h-24"
                                                loading="lazy"
                                                draggable={false}
                                            />
                                        </a>
                                    ))}
                                </div>
                            )}

                            {pdfs.length > 0 && (
                                <div className="flex flex-wrap gap-2">
                                    {pdfs.map((a, i) => (
                                        <a
                                            key={i}
                                            href={a.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-2 px-3 py-2 text-xs border rounded hover:bg-neutral-50 dark:hover:bg-neutral-800"
                                            title={a.name || "PDF"}
                                        >
                                            <FileText className="w-4 h-4" />
                                            <span className="truncate max-w-[160px]">{a.name || "PDF"}</span>
                                        </a>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* --- Shared users footer --- */}
                    <div className="pt-3 mt-4 border-t">
                        <p className="mb-2 text-sm font-medium">Shared with</p>

                        {loadingShared ? (
                            <div className="flex gap-2">
                                <div className="rounded-full w-7 h-7 bg-neutral-200 dark:bg-neutral-700 animate-pulse" />
                                <div className="w-24 h-4 rounded bg-neutral-200 dark:bg-neutral-700 animate-pulse" />
                            </div>
                        ) : sharedUsers.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                                {sharedUsers.map((u) => (
                                    <div
                                        key={u.id}
                                        className="inline-flex items-center gap-2 px-2 py-1 text-xs border rounded-full hover:bg-neutral-50 dark:hover:bg-neutral-800"
                                        title={u.email || ""}
                                    >
                                        {u.photoURL ? (
                                            <img src={u.photoURL} alt="" className="w-5 h-5 rounded-full" />
                                        ) : (
                                            <div className="w-5 h-5 rounded-full bg-neutral-400" />
                                        )}
                                        <span>@{u.username || u.id}</span>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-muted-foreground">Only you</p>
                        )}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
