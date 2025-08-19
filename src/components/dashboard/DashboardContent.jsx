"use client";

import React, { useState } from "react";

import NoteInput from "./NoteInput";   // top input area
import NotesTabs from "./NotesTabs";   // "All", "Shared Notes", etc.
import NotesGrid from "./NotesGrid";   // displays NoteCard list

export default function DashboardContent() {
    const [activeTab, setActiveTab] = useState("All");

    return (
        <div className="flex flex-col space-y-6">
            {/* Top input area */}
            <NoteInput />

            <div className="px-8 py-10 bg-white rounded-lg dark:bg-[#18181B]">
                {/* Tab filters */}
                <NotesTabs activeTab={activeTab} onTabChange={setActiveTab} />

                {/* List of note cards */}
                <NotesGrid activeTab={activeTab} />
            </div>
        </div>
    );
}
