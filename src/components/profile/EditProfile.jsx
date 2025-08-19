// src/app/account/profile/page.jsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "react-toastify";
import { getMyUserDoc, updateMyProfileUsername } from "@/lib/firebaseService";
import { auth } from "@/FirebaseConfig";
import { onAuthStateChanged } from "firebase/auth";          // ← add this


export default function ProfilePage() {
    const [form, setForm] = useState({ username: "" });
    const [submitting, setSubmitting] = useState(false);
    const [loading, setLoading] = useState(true);
    const router = useRouter();

    // Load current profile
    useEffect(() => {
        const unsub = onAuthStateChanged(auth, async (user) => {
            if (!user) {
                setForm({ username: "" });
                setLoading(false);
                return;
            }
            try {
                const me = await getMyUserDoc(); // Firestore `users/{uid}`
                const username = (me?.username ?? "").trim() || (user.displayName ?? "");
                setForm({ username });
            } catch (e) {
                console.error("[profile] load error", e);
            } finally {
                setLoading(false);
            }
        });
        return () => unsub();
    }, []);

    const onSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        const username = (form.username || "").trim();
        if (!username) {
            toast.error("Display name cannot be empty.");
            return;
        }

        setSubmitting(true);
        try {
            await updateMyProfileUsername(username); // <-- only updates username
            toast.success("Profile updated.");
            router.push("/profile"); // ✅ redirect after save
        } catch (e2) {
            if (e2?.code === "username-taken") {
                toast.error("This username is taken. Please choose another.");
            } else {
                toast.error("Failed to update profile.");
            }
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
            <form
                onSubmit={onSubmit}
                className="w-full max-w-md space-y-5 p-6 rounded-xl border bg-white dark:bg-[#18181B]"
            >
                <div>
                    <h1 className="text-xl font-semibold">Edit profile</h1>
                    <p className="text-sm text-muted-foreground">Update your display name.</p>
                </div>

                {/* Username only */}
                <label className="block">
                    <span className="block mb-1 text-sm font-medium">Display name</span>
                    <input
                        type="text"
                        value={form.username}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                        placeholder="Your name"
                        className="w-full px-3 py-2 border rounded dark:bg-neutral-800"
                    />
                </label>

                <div className="flex items-center justify-between">
                    <Link href="/dashboard" className="text-sm underline">Back to dashboard</Link>
                    <button
                        type="submit"
                        disabled={submitting}
                        className="px-4 py-2 text-white bg-black rounded cursor-pointer dark:bg-white dark:text-black disabled:opacity-60"
                    >
                        {submitting ? "Saving…" : "Save changes"}
                    </button>
                </div>
            </form>
        </div>
    );
}
