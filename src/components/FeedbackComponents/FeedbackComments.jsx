import { useEffect, useState } from "react";
import { MessageCircle, ChevronRight } from "lucide-react";
import FeedbackCommentsModal from "./FeedbackCommentsModal";

/**
 * The "3 comments" row on a post card. Clicking it opens the comments modal.
 * <FeedbackComments item={item} />   (needs item._id, item.message, item.commentCount)
 */
const FeedbackComments = ({ item }) => {
    const [open, setOpen] = useState(false);
    const [count, setCount] = useState(item.commentCount || 0);

    // The list refreshed with a new number
    useEffect(() => {
        setCount(item.commentCount || 0);
    }, [item.commentCount]);

    return (
        <div className="mt-3">
            <button
                type="button"
                onClick={() => setOpen(true)}
                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1.5 text-xs font-semibold text-slate-500 transition hover:text-[#0798D0] dark:text-zinc-400 dark:hover:text-[#0FBAFB]"
            >
                <span className="inline-flex items-center gap-1.5">
                    <MessageCircle size={14} />
                    {count === 0 ? "Add a comment" : `${count} ${count === 1 ? "comment" : "comments"}`}
                </span>
                <ChevronRight size={14} />
            </button>

            <FeedbackCommentsModal
                isOpen={open}
                onClose={() => setOpen(false)}
                item={item}
                onCountChange={setCount}
            />
        </div>
    );
};

export default FeedbackComments;