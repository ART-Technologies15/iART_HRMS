import { MessageSquare, ShieldCheck } from "lucide-react";
import FeedbackButton from "../components/FeedbackComponents/FeedbackButton";
import FeedbackList from "../components/FeedbackComponents/FeedbackList";

const FeedbackPage = () => (
    <div className="mx-auto max-w-9xl space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0FBAFB]/10 text-[#0798D0] dark:text-[#0FBAFB]">
                    <MessageSquare size={22} />
                </div>
                <div className="min-w-0">
                    <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                        Suggestions &amp; Feedback
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-zinc-400">
                        Share ideas openly, and react to what your colleagues post.
                    </p>
                </div>
            </div>

            <FeedbackButton label="Add Feedback" variant="primary" className="w-full sm:w-auto" />
        </div>

        {/* Privacy note */}
        <div
            role="note"
            className="flex items-start gap-3 rounded-xl border border-[#0FBAFB]/30 bg-[#0FBAFB]/10 px-4 py-3"
        >
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-[#0798D0] dark:text-[#0FBAFB]" />
            <p className="text-sm leading-6 text-slate-600 dark:text-zinc-300">
                <span className="font-semibold text-slate-800 dark:text-zinc-100">
                    Your posts are anonymous.
                </span>{" "}
                Colleagues and admins can't see who wrote a post. Your employee ID is stored privately
                and is only checked if a post is reported as inappropriate.
            </p>
        </div>

        <FeedbackList />
    </div>
);

export default FeedbackPage;