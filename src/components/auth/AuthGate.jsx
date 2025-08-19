// src/components/auth/AuthGate.jsx
"use client";
import { useEffect, useState } from "react";
import { watchAuth } from "@/lib/auth";
import { useRouter } from "next/navigation";

export default function AuthGate({ children }) {
    const [ready, setReady] = useState(false);
    const [user, setUser] = useState(null);
    const router = useRouter();

    useEffect(() => {
        const unsub = watchAuth((u) => {
            setUser(u);
            setReady(true);
            if (!u) router.replace("/login");
        });
        return () => unsub();
    }, [router]);

    if (!ready) {
        return <div className="p-8 text-sm text-muted-foreground">Loading…</div>;
    }
    if (!user) return null;
    return children;
}
