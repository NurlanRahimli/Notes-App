"use client";

import React, { useEffect, useRef, useState } from "react";
import { NotepadText, FolderPen } from "lucide-react";

import { auth, db, storage } from "@/FirebaseConfig";
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from "firebase/firestore";

import { onAuthStateChanged, updateProfile } from "firebase/auth";
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";

export function PersonalProfileCard({ stats = { notes: 7, shared: 7, reminders: 7, pending: 7 } }) {

    const [uid, setUid] = useState(null);
    const [loading, setLoading] = useState(true);
    const [uploading, setUploading] = useState(false);
    const [uploadPct, setUploadPct] = useState(0);
    const fileInputRef = useRef(null);

    const [values, setValues] = useState({
        username: "",
        name: "",
        photoURL: "",
    });

    useEffect(() => {
        const unsub = onAuthStateChanged(auth, async (user) => {
            if (!user) {
                setUid(null);
                setLoading(false);
                return;
            }
            setUid(user.uid);
            const userRef = doc(db, "users", user.uid);
            const snap = await getDoc(userRef);
            if (!snap.exists()) {
                await setDoc(userRef, {
                    email: user.email || "",
                    username: "",
                    name: user.displayName || "",
                    photoURL: user.photoURL || "",
                    createdAt: serverTimestamp(),
                    lastSeen: serverTimestamp(),
                });
            }
            const fresh = (await getDoc(userRef)).data();
            setValues((v) => ({ ...v, ...fresh }));
            setLoading(false);
        });
        return () => unsub();
    }, []);

    const onThumbClick = () => fileInputRef.current?.click();

    const onFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file || !uid) return;

        // Check file type
        if (!file.type.match('image.*')) {
            alert("Please select an image file");
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            alert("Please choose an image under 10 MB.");
            e.target.value = "";
            return;
        }

        try {
            setUploading(true);
            setUploadPct(0);

            // Use a consistent filename
            const storageRef = ref(storage, `users/${uid}/profile.jpg`);

            // Add metadata with cache control
            const metadata = {
                contentType: file.type,
                cacheControl: 'public, max-age=31536000',
            };

            const task = uploadBytesResumable(storageRef, file, metadata);

            task.on("state_changed",
                (snap) => {
                    const pct = Math.round((snap.bytesTransferred / snap.totalBytes) * 100);
                    setUploadPct(pct);
                },
                (error) => {
                    console.error("Upload error:", error);
                    alert("Upload failed: " + error.message);
                    setUploading(false);
                }
            );

            await task;
            const url = await getDownloadURL(storageRef);

            // Update all relevant places
            const batchUpdates = Promise.all([
                updateDoc(doc(db, "users", uid), {
                    photoURL: url,
                    updatedAt: serverTimestamp()
                }),
                auth.currentUser && updateProfile(auth.currentUser, {
                    photoURL: url
                })
            ]);

            await batchUpdates;

            setValues((v) => ({ ...v, photoURL: url }));
        } catch (err) {
            console.error("Error in profile upload:", err);
            alert("Error updating profile: " + err.message);
        } finally {
            setUploading(false);
            setUploadPct(0);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const displayName = values.name?.trim() || values.username?.trim() || "Your Name";
    const email = values.email?.trim() || "Your Email";


    return (
        <>
            <div className="w-full p-6 mt-5 transition bg-white shadow lg:mt-0 rounded-xl hover:shadow-md dark:bg-[#18181B] ">
                <div className="space-x-2 cursor-pointer ">
                    <span className="text-[23px]">User Profile</span>
                </div>
            </div>

            {/* Profile thumbnail */}
            <div className="relative justify-between mt-5 md:flex xl:mt-10 ">
                <button
                    type="button"
                    onClick={onThumbClick}
                    className="md:w-[40%] relative overflow-hidden rounded-lg cursor-pointer group focus:outline-none"
                    title="Change profile photo"
                >
                    {values.photoURL ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={values.photoURL} className="w-full object-cover xl:h-[350px] rounded-lg img-fluid" alt="Profile" />
                    ) : (
                        <div className="w-full aspect-[16/9] rounded-lg grid place-items-center bg-neutral-100 dark:bg-zinc-800">
                            <span className="text-5xl">👤</span>
                        </div>
                    )}
                    <div className="absolute inset-0 items-center justify-center hidden text-sm text-white group-hover:flex bg-black/40">
                        Click to change photo
                    </div>
                    <div className="absolute bottom-0 right-0 dark:bg-[#18181B] px-3 py-3 ">
                        <FolderPen className="text-xl" />
                    </div>
                </button>
                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture
                    className="hidden"
                    onChange={onFileChange}
                />
                <div className="bg-white  w-full md:w-[50%] dark:bg-[#18181B] md:text-xl lg:text-2xl xl:text-3xl md:py-7 md:px-5 py-4 px-3 mt-5 md:mt-0 rounded-lg capitalize">
                    {loading ? "Loading…" : displayName}
                    <span className="block pt-5 lowercase">{loading ? "Loading…" : email}</span>
                </div>
                {uploading && (
                    <span className="absolute px-2 py-1 text-xs rounded top-2 left-2 bg-white/90 dark:bg-black/60">
                        Uploading {uploadPct}%
                    </span>
                )}
            </div>


        </>
    );
}

function StatCard({ label, value }) {
    return (
        <div className="flex flex-col items-center dark:bg-[#18181B] dark:text-white justify-between gap-3 px-8 py-4 text-center bg-white rounded-lg">
            <span><NotepadText /></span>
            <span className="text-[32px]">{value}</span>
            <span className="text-[23px]">{label}</span>
        </div>
    );
}

function Field({ label, value }) {
    return (
        <div>
            <div className="text-xs tracking-wide uppercase opacity-60">{label}</div>
            <div className="mt-1 text-[15px]">{value}</div>
        </div>
    );
}
