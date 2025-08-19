import React, { useCallback } from "react";

export default function NotesTabs({ activeTab, onTabChange, counts = {} }) {
    const tabs = ["All", "Shared Notes", "Shared By Me"];

    const onKeyDown = useCallback(
        (e) => {
            const idx = tabs.indexOf(activeTab);
            if (idx < 0) return;
            if (e.key === "ArrowRight") {
                e.preventDefault();
                onTabChange(tabs[(idx + 1) % tabs.length]);
            } else if (e.key === "ArrowLeft") {
                e.preventDefault();
                onTabChange(tabs[(idx - 1 + tabs.length) % tabs.length]);
            }
        },
        [activeTab, onTabChange]
    );

    return (
        <div className="mb-6">
            <h1 className="pb-5 text-xl font-semibold dark:text-white">Your Notes</h1>

            <div
                role="tablist"
                aria-label="Notes tabs"
                className="flex flex-col gap-4 md:flex-row md:gap-6"
                onKeyDown={onKeyDown}
            >
                {tabs.map((tab) => {
                    const selected = activeTab === tab;
                    const count = counts[tab]; // optional badge if provided
                    return (
                        <button
                            key={tab}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-controls={`panel-${tab.replace(/\s+/g, "-").toLowerCase()}`}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => {
                                if (!selected) onTabChange(tab);
                            }}
                            className={`relative pb-1 font-medium transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-black dark:focus-visible:ring-white ${selected
                                ? "text-black dark:text-white after:content-[''] after:absolute after:-bottom-1 after:left-0 after:w-full after:h-[2px] after:bg-black dark:after:bg-white"
                                : "text-gray-500 hover:text-black dark:hover:text-white cursor-pointer"
                                }`}
                        >
                            <span className="flex items-center gap-2">
                                {tab}
                                {typeof count === "number" && (
                                    <span className="text-xs px-2 py-0.5 rounded-full bg-neutral-200 dark:bg-neutral-700">
                                        {count}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
