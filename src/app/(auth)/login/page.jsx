// src/app/login/page.jsx
"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { loginEmail, loginGoogle } from "@/lib/auth";
import { auth } from "@/FirebaseConfig";
import { fetchSignInMethodsForEmail } from "firebase/auth";

export default function LoginPage() {
    const [form, setForm] = useState({ email: "", password: "" });
    const [loading, setLoading] = useState(false);
    const router = useRouter();

    async function handleLogin(e) {
        e.preventDefault();
        setLoading(true);

        const email = form.email.trim().toLowerCase();
        const password = form.password;

        try {
            await loginEmail({ email, password });
            toast.success("You're logged in successfully 🎉");
            router.replace("/dashboard");
        } catch (e) {
            const code = e.code || "";
            const email = form.email.trim().toLowerCase();

            if (code === "auth/user-not-found") {
                toast.error("No account with that email.");
                return;
            }

            if (code === "auth/wrong-password") {
                toast.error("Incorrect password. Please try again.");
                return;
            }

            if (code === "auth/invalid-email") {
                toast.error("Please enter a valid email address.");
                return;
            }

            if (code === "auth/invalid-credential") {
                try {
                    const methods = await fetchSignInMethodsForEmail(auth, email);
                    if (methods.includes("password")) {
                        toast.error("Incorrect password. Please try again.");
                    } else if (methods.includes("google.com")) {
                        toast.error("This account uses Google sign-in. Use Google or set a password first.");
                    } else {
                        toast.error("Login failed. Please try again.");
                    }
                } catch (lookupErr) {
                    // If the lookup fails, default to "wrong password" UX.
                    toast.error("Incorrect password. Please try again.");
                }
                return;
            }

            if (code === "auth/too-many-requests") {
                toast.error("Too many attempts. Please wait and try again.");
                return;
            }

            if (code === "auth/network-request-failed") {
                toast.error("Network error. Check your connection and try again.");
                return;
            }

            toast.error(e.message || "Login failed");
            console.log("login error:", e.code, e.message);
            console.log("methods:", methods);
        } finally {
            setLoading(false);
        }
    }

    async function handleGoogle() {
        setLoading(true);
        try {
            await loginGoogle();
            toast.success("You're logged in successfully 🎉");
            router.replace("/dashboard");
        } catch (e) {
            const code = e.code || "";
            if (code === "auth/popup-blocked" || code === "auth/popup-closed-by-user") {
                toast.error("Popup was blocked or closed. Please try again.");
            } else {
                toast.error(e.message || "Google sign-in failed");
            }
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
            <form onSubmit={handleLogin} className="w-full max-w-sm space-y-4 p-6 rounded-xl border bg-white dark:bg-[#18181B]">
                <h1 className="text-xl font-semibold">Log in</h1>

                <input
                    className="w-full px-3 py-2 border rounded dark:bg-neutral-800"
                    type="email"
                    placeholder="Email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    required
                />

                <input
                    className="w-full px-3 py-2 border rounded dark:bg-neutral-800"
                    type="password"
                    placeholder="Password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                />

                <button
                    className="w-full py-2 text-white bg-black rounded cursor-pointer dark:bg-white dark:text-black disabled:opacity-60"
                    disabled={loading}
                >
                    {loading ? "Signing in…" : "Sign in"}
                </button>

                <button
                    type="button"
                    onClick={handleGoogle}
                    className="w-full py-2 border rounded cursor-pointer disabled:opacity-60"
                    disabled={loading}
                >
                    Continue with Google
                </button>

                <div className="flex justify-between text-sm text-muted-foreground">
                    <p className="">
                        No account? <Link href="/signup" className="underline cursor-pointer">Sign up</Link>
                    </p>
                    <Link href={"/forgot-password"} className="underline cursor-pointer">Forgot Password?</Link>
                </div>
            </form>
        </div>
    );
}
