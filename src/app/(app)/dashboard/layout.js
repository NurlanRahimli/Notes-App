"use client";

import { useState } from "react";
import AppSidebar from "@/components/layout/AppSidebar";
import { Menu } from "lucide-react";

export default function DashboardLayout({ children }) {
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    return (
        <div className="relative flex h-screen ">
            {/* Sidebar */}
            <div className="lg:hidden">
                <AppSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
            </div>

            {/* Mobile overlay */}
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 z-40 bg-black/40 lg:hidden"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Content Area */}
            <div className="flex flex-col flex-1 md:ps-5">
                {/* Topbar for mobile */}
                <div className="sticky top-0 z-20 flex items-center justify-between p-4 bg-white shadow-sm lg:hidden dark:bg-zinc-900">
                    <button onClick={() => setIsSidebarOpen(true)} className="text-zinc-800 dark:text-white">
                        <Menu size={24} />
                    </button>
                    <h1 className="text-lg font-semibold">Dashboard</h1>
                </div>

                {/* Scrollable main content */}
                <div className="flex-1 px-4 ">
                    {children}
                </div>
            </div>
        </div>
    );
}
