import React, { useState } from 'react'
import { Appointment } from '../components/AdminHrLetterFormats/Appointment';
import { Offer } from '../components/AdminHrLetterFormats/Offer';
import { Termination } from '../components/AdminHrLetterFormats/Termination';
import { Appraisal } from '../components/AdminHrLetterFormats/Appraisal';
import { Experience } from '../components/AdminHrLetterFormats/Experience';
import { Relieving } from '../components/AdminHrLetterFormats/Relieving';

export const AdminHrLetters = () => {
    const [letterType, setLetterType] = useState("appointment");

    return (
        // Fixed to the visible area (viewport - header 4rem - content padding 2.5rem),
        // so the page itself never scrolls. The form (left) and the letter preview
        // (right) each scroll on their own inside the letter component.
        <div className="flex h-[calc(100vh-6.5rem)] min-h-[560px] max-w-full flex-col gap-4 overflow-hidden bg-[#F3F8FB]">
            {/* -------------------------------- Header + Filters ------------------------------- */}
            <div className="flex justify-between items-center shrink-0">
                <h1 className="text-xl sm:text-2xl font-semibold text-gray-800">Create Letters</h1>

                <select
                    value={letterType}
                    onChange={(e) => setLetterType(e.target.value)}
                    className="border border-gray-300 rounded-md px-3 py-1.5 text-sm"
                >
                    <option value="appointment">Appointment Letter</option>
                    <option value="offer">Offer Letter</option>
                    {/* <option value="termination">Termination Letter</option> */}
                    <option value="appraisal">Appraisal Letter</option>
                    <option value="experience">Experience Letter</option>
                    <option value="relieving">Relieving Letter</option>
                </select>
            </div>

            {/* -------------------------------- Letter Formats ------------------------------- */}
            {/* Each wrapper is h-full so the letter component gets a real height to split
                between its two scrolling panes. */}
            <div className="min-h-0 flex-1 overflow-auto">
                {letterType === "appointment" && <div className="h-full"> <Appointment /> </div>}
                {letterType === "offer" && <div className="h-full"> <Offer /> </div>}
                {/* {letterType === "termination" && <div className="h-full"> <Termination /> </div>} */}
                {letterType === "appraisal" && <div className="h-full"> <Appraisal /> </div>}
                {letterType === "experience" && <div className="h-full"> <Experience /> </div>}
                {letterType === "relieving" && <div className="h-full"> <Relieving /> </div>}
            </div>
        </div>
    )
}