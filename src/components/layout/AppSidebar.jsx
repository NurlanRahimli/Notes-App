// components/AppSidebar.jsx
"use client";

import Link from 'next/link';
import { toast } from "react-toastify";

import React, { useState, useEffect } from 'react'
import Image from "next/image";
import { ChevronDown, ChevronRightIcon, Notebook, Clock, Tag, Trash2, FileText, Plus, Hash, X, Moon, Sun } from "lucide-react";
import { useTheme } from 'next-themes'
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuCheckboxItem,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

import { logout } from "@/lib/auth";
import { useRouter } from "next/navigation";


import SidebarIcon from '../../../public/images/sidebar-logo.png'
import ProfilePicture from '../../../public/images/sidebar-profile.jpg'



import { auth, db } from "@/FirebaseConfig";
import { onAuthStateChanged } from "firebase/auth";
import {
    doc,
    getDoc,
    setDoc,
    onSnapshot,
    serverTimestamp,
} from "firebase/firestore";


export default function AppSidebar({ isOpen, onClose, user }) {
    const { setTheme } = useTheme()
    const router = useRouter();
    const [profile, setProfile] = useState(null);
    const [loadingUser, setLoadingUser] = useState(true);

    useEffect(() => {
        let unsubDoc = null;

        const unsubAuth = onAuthStateChanged(auth, async (u) => {
            // no user
            if (!u) {
                if (unsubDoc) unsubDoc(); // cleanup previous doc sub
                setProfile(null);
                setLoadingUser(false);
                return;
            }

            const userRef = doc(db, "users", u.uid);
            const snap = await getDoc(userRef);

            // create profile if missing
            if (!snap.exists()) {
                await setDoc(userRef, {
                    email: u.email || "",
                    username: "", // you can default later
                    name: u.displayName || "",
                    photoURL: u.photoURL || "",
                    createdAt: serverTimestamp(),
                    lastSeen: serverTimestamp(),
                });
            }

            // live updates to profile
            if (unsubDoc) unsubDoc();
            unsubDoc = onSnapshot(userRef, (s) => {
                const data = s.data() || {};
                setProfile({
                    uid: u.uid,
                    email: u.email,
                    photoURL: data.photoURL ?? u.photoURL ?? "",
                    username:
                        data.username ||
                        u.displayName ||
                        (u.email ? u.email.split("@")[0] : "User"),
                    name: data.name || u.displayName || "",
                });
                setLoadingUser(false);
            });
        });

        return () => {
            unsubAuth();
            if (unsubDoc) unsubDoc();
        };
    }, []);



    const handleLogout = async () => {
        try {
            await logout(); // calls signOut(auth)
            toast.success("You have logged out successfully 👋");
            router.replace("/login");
        } catch (err) {
            toast.error("Failed to log out");
        }
    };

    return (
        <div
            className={`z-50 w-[260px] bg-white dark:bg-zinc-900 shadow-lg transform transition-transform duration-300 ease-in-out
    ${isOpen ? "translate-x-0" : "-translate-x-full"}
    fixed lg:relative lg:translate-x-0 h-full  top-0 left-0 rounded-lg `}
        >
            {/* Close button for mobile */}
            <div className="flex justify-end p-4 lg:hidden">
                <button onClick={onClose}>
                    <X className="w-6 h-6 text-zinc-700 dark:text-zinc-300" />
                </button>
            </div>

            <div className="flex flex-col gap-5 px-6 py-4 ">
                {/* Logo */}
                <div className="flex items-center justify-between gap-4">
                    <div className='flex items-center gap-2'>
                        <Image src={SidebarIcon} alt="Logo" width={50} height={50} />
                        <h1 className="font-semibold dark:text-white">Noto</h1>
                    </div>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="icon">
                                <Sun className="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
                                <Moon className="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
                                <span className="sr-only">Toggle theme</span>
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setTheme("light")} className='cursor-pointer'>
                                Light
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setTheme("dark")} className='cursor-pointer'>
                                Dark
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setTheme("system")} className='cursor-pointer'>
                                System
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>

                {/* Profile Section */}
                <div className="flex items-center gap-3">
                    <img
                        width={50}
                        height={50}
                        src={profile?.photoURL}
                        alt={profile}
                        className="object-cover rounded-lg img-fluid"
                    />
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" className="h-auto text-sm font-medium capitalize">
                                {profile?.username} <ChevronRightIcon className="w-4 h-4 ml-1" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent className="w-48">
                            <Link href={'/profile'}>
                                <DropdownMenuCheckboxItem className='cursor-pointer'>My Profile</DropdownMenuCheckboxItem>
                            </Link>
                            <Link href={'/profile/edit'}>
                                <DropdownMenuCheckboxItem className='cursor-pointer'>Edit Profile</DropdownMenuCheckboxItem>
                            </Link>
                            <DropdownMenuSeparator />
                            <DropdownMenuCheckboxItem onClick={handleLogout} className='cursor-pointer'>
                                Logout
                            </DropdownMenuCheckboxItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>


                {/* Add New Button */}
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button className="w-full justify-between bg-[#0F0D1D] text-white hover:bg-[#1a1833] dark:bg-zinc-700 dark:hover:bg-zinc-600">
                            <div className="flex items-center gap-2">
                                <Plus size={16} />
                                Add New
                            </div>
                            <ChevronDown size={16} />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-full mt-2">
                        <Link href={'/dashboard/newnote'}>

                            <DropdownMenuCheckboxItem className='cursor-pointer'>New Note</DropdownMenuCheckboxItem>
                        </Link>

                    </DropdownMenuContent>
                </DropdownMenu>

                {/* Navigation Menu */}
                <div className="flex flex-col gap-6 pt-4 text-sm font-medium text-muted-foreground dark:text-zinc-400">
                    <Link href={'/dashboard'}>
                        <SidebarLink icon={<FileText size={20} />} label="Your Notes" />
                    </Link>


                    {/* <Link href={'/reminder'}>
                        <SidebarLink icon={<Clock size={20} />} label="Reminder" />
                    </Link> */}

                </div>
            </div>
        </div>
    );
}

function SidebarLink({ icon, label, hasArrow }) {
    return (
        <div className="flex items-center justify-between transition-colors cursor-pointer group hover:text-black dark:hover:text-white">
            <div className="flex items-center gap-2">
                {icon}
                <span>{label}</span>
            </div>
            {hasArrow && <ChevronRightIcon className="w-4 h-4 text-muted-foreground group-hover:text-black dark:group-hover:text-white" />}
        </div>
    );
}
