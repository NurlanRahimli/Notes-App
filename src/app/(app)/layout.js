import AppSidebar from "@/components/layout/AppSidebar";

// No <html> or <body> here — those live in the root layout.
export default function AppLayout({ children }) {
    return (
        <div className="relative flex justify-between px-4 py-8 mx-auto sm:px-4 md:px-6 lg:px-8 max-w-8xl">
            <AppSidebar />
            <main className="lg:w-[85%] w-full">
                {children}
            </main>
        </div>
    );
}