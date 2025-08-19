// src/app/forgot-password/page.jsx
"use client";

import { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { sendPasswordReset, mapAuthError } from "@/lib/firebaseService";
import { auth } from "@/FirebaseConfig";
import { fetchSignInMethodsForEmail } from "firebase/auth";

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    // One-time sanity log: make sure you're on the right project
    useEffect(() => {
        try {
            const { projectId, authDomain, apiKey } = auth.app.options || {};
            console.log("[forgot] using project:", { projectId, authDomain, apiKeyTrunc: String(apiKey).slice(0, 8) + "…" });
        } catch { }
    }, []);

    const handleSubmit = useCallback(async (e) => {
        e.preventDefault();
        if (loading || cooldown > 0) return;

        const trimmed = (email || "").trim().toLowerCase();
        if (!trimmed) {
            toast.error("Please enter your email.");
            return;
        }

        setLoading(true);
        try {
            // Check what sign-in methods exist for this email (on THIS project)
            const methods = await fetchSignInMethodsForEmail(auth, trimmed);
            console.log("[forgot] methods for", trimmed, "=>", methods);

            if (methods.includes("password")) {
                // OK to send reset
                await sendPasswordReset(trimmed);
                toast.success(`If an account exists for ${trimmed}, a reset link has been sent.`);
            } else if (methods.includes("google.com")) {
                // Your policy: block reset for Google-only accounts
                toast.info("This account uses Google sign-in. Please continue with Google.");
            } else {
                // methods === [] (unknown here) or other providers -> attempt anyway (safe),
                // and keep the neutral message to avoid account enumeration.
                try {
                    await sendPasswordReset(trimmed);
                } catch (err) {
                    // Ignore user-not-found style errors; we still show the neutral message below.
                    console.warn("[forgot] send attempt when methods=[] threw:", err?.code, err?.message);
                }
                toast.success(`If an account exists for ${trimmed}, a reset link has been sent.`);
            }

            // 30s cooldown
            setCooldown(30);
            const t = setInterval(() => {
                setCooldown((s) => {
                    if (s <= 1) { clearInterval(t); return 0; }
                    return s - 1;
                });
            }, 1000);
        } catch (err) {
            console.error("[forgot] error:", err?.code, err?.message, err);
            toast.error(mapAuthError ? mapAuthError(err) : (err?.message || "Something went wrong"));
        } finally {
            setLoading(false);
        }
    }, [email, loading, cooldown]);

    return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
            <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 p-6 rounded-xl border bg-white dark:bg-[#18181B]">
                <h1 className="text-xl font-semibold">Reset your password</h1>
                <p className="text-sm text-muted-foreground">
                    Enter the email you used to sign up and we&apos;ll send you a reset link.
                </p>

                <input
                    className="w-full px-3 py-2 border rounded dark:bg-neutral-800"
                    type="email"
                    placeholder="Email"
                    value={email}
                    autoComplete="email"
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />

                <button
                    type="submit"
                    disabled={loading || cooldown > 0}
                    className="w-full py-2 text-white bg-black rounded cursor-pointer dark:bg-white dark:text-black disabled:opacity-60"
                >
                    {loading ? "Sending…" : cooldown > 0 ? `Wait ${cooldown}s` : "Send reset link"}
                </button>

                <p className="text-sm text-muted-foreground">
                    Remembered it? <Link href="/login" className="underline">Back to Login</Link>
                </p>
            </form>
        </div>
    );
}
