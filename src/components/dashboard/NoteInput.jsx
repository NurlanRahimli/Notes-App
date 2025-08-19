import Link from "next/link";
import { useState } from "react";
import { Pencil } from "lucide-react"; // Make sure you have lucide-react installed

function NoteInput() {
    const [showForm, setShowForm] = useState(false);

    const handleClick = () => {
        setShowForm(!showForm);
    };


    return (
        <div className="w-full p-6 mt-5 transition bg-white shadow lg:mt-0 rounded-xl hover:shadow-md dark:bg-[#18181B] ">
            {/* Top clickable row */}
            <Link href={'/dashboard/newnote'}>
                <div
                    className="flex items-center space-x-2 text-gray-500 cursor-pointer"
                // onClick={() => setShowForm(true)}
                >
                    <Pencil size={18} />
                    <span className="text-md">Write Your Note</span>
                </div>
            </Link>

            {/* Note creation form */}
            {/* {showForm && (
                <div className="">
                    <textarea
                        className="w-full p-2 mt-4 border rounded-lg resize-none text-md placeholder:text-md"
                        rows="4"
                        placeholder="Start typing your note..."
                    ></textarea>
                    <div className="flex justify-end gap-4 mt-2">
                        <button
                            className="px-4 py-1 text-lg text-black transition duration-300 border border-black rounded-lg cursor-pointer dark:border-[#52525C] dark:text-white hover:bg-black dark:hover:bg-white dark:hover:text-black hover:text-white"
                            onClick={() => {
                                setShowForm(false); // hide form 
                            }}
                        >
                            Close
                        </button>
                        <button
                            className="px-4 py-1 text-white bg-black rounded-lg cursor-pointer text-md"
                        // onClick={() => {
                        //     setShowForm(false); 
                        // }}
                        >
                            Save
                        </button>
                    </div>
                </div>
            )} */}
        </div>
    )
}

export default NoteInput