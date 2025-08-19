// src/app/signup/page.jsx
"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { signupEmail } from "@/lib/auth";
import { toast } from "react-toastify";

export default function SignupPage() {
    const [form, setForm] = useState({ username: "", email: "", password: "" });
    const [loading, setLoading] = useState(false);
    const [sent, setSent] = useState(false);

    async function handleSignup(e) {
        e.preventDefault();
        setLoading(true);
        try {
            await signupEmail({
                email: form.email,
                password: form.password,
                username: form.username,
            });
            toast.success("Account created successfully 🎉 Please verify your email.");
            setSent(true);
        } catch (err) {
            toast.error(err.message || "Signup failed");
        } finally {
            setLoading(false);
        }
    }

    if (sent) {
        return (
            <div className="min-h-[60vh] flex items-center justify-center p-6">
                <div className="w-full max-w-sm space-y-4 p-6 rounded-xl border bg-white dark:bg-[#18181B]">
                    <h1 className="text-xl font-semibold">Verify your email</h1>
                    <p className="text-sm text-muted-foreground">
                        We sent a link to <span className="font-medium">{form.email.trim()}</span>.
                    </p>
                    <Link href="/login" className="inline-block w-full py-2 text-center text-white bg-black rounded cursor-pointer dark:bg-white dark:text-black">
                        Go to login
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
            <form onSubmit={handleSignup} className="w-full max-w-sm space-y-4 p-6 rounded-xl border bg-white dark:bg-[#18181B]">
                <h1 className="text-xl font-semibold">Create account</h1>

                <input
                    className="w-full px-3 py-2 border rounded dark:bg-neutral-800"
                    type="text"
                    placeholder="Username"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    required
                />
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
                    placeholder="Password (6+ chars)"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    minLength={6}
                    required
                />

                <button className="w-full py-2 text-white bg-black rounded cursor-pointer dark:bg-white dark:text-black disabled:opacity-60" disabled={loading}>
                    {loading ? "Creating…" : "Sign up"}
                </button>

                <p className="text-sm text-muted-foreground">
                    Already have an account? <Link href="/login" className="underline cursor-pointer">Log in</Link>
                </p>
            </form>
        </div>
    );
}
