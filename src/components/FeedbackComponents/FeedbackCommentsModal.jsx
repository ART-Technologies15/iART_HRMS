import { useCallback, useEffect, useRef, useState } from "react";
import { ThumbsUp, ThumbsDown, Trash2 } from "lucide-react";
import { toast } from "react-toastify";

import { useAuth } from "../../context/AuthContext";
import {
    getComments,
    addComment,
    removeComment,
    reactToComment,
} from "../../api/feedbackApi";

import Modal from "../../reusableComponents/Model";
import Button from "../../reusableComponents/Button";
import Spinner from "../../reusableComponents/Spinner";
import Textarea from "../../reusableComponents/Textarea";

// Keep in sync with the backend limits
const MIN_COMMENT = 2;
const MAX_COMMENT = 500;

const errorText = (err, fallback) => err?.response?.data?.message || fallback;

const formatTime = (date) =>
    new Date(date).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
    });

// Like + dislike. On your own comment they are read-only counts.
const ReactionButtons = ({ comment, busy, onReact }) => {
    const base =
        "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition";

    return (
        <div className="flex items-center gap-1.5">
            {[
                { type: "like", Icon: ThumbsUp, count: comment.likes, label: "Like" },
                { type: "dislike", Icon: ThumbsDown, count: comment.dislikes, label: "Dislike" },
            ].map(({ type, Icon, count, label }) => {
                if (comment.isMine) {
                    return (
                        <span
                            key={type}
                            title={`${count} ${label.toLowerCase()}${count === 1 ? "" : "s"}`}
                            className={`${base} border-slate-200 text-slate-400 dark:border-[#33333a] dark:text-zinc-500`}
                        >
                            <Icon size={12} /> {count}
                        </span>
                    );
                }

                const active = comment.myReaction === type;

                return (
                    <button
                        key={type}
                        type="button"
                        title={active ? `Remove ${label.toLowerCase()}` : label}
                        aria-label={label}
                        aria-pressed={active}
                        disabled={busy}
                        onClick={() => onReact(comment, type)}
                        className={`${base} cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${active
                            ? type === "like"
                                ? "border-[#0FBAFB] bg-[#0FBAFB]/10 text-[#0798D0] dark:text-[#0FBAFB]"
                                : "border-red-400 bg-red-50 text-red-600 dark:border-red-500 dark:bg-red-500/10 dark:text-red-400"
                            : "border-slate-200 text-slate-500 hover:border-[#0FBAFB] hover:text-[#0798D0] dark:border-[#33333a] dark:text-zinc-400 dark:hover:text-[#0FBAFB]"
                            }`}
                    >
                        <Icon size={12} /> {count}
                    </button>
                );
            })}
        </div>
    );
};

/**
 * <FeedbackCommentsModal isOpen onClose item={item} onCountChange={setCount} />
 * Shows the comment thread of one post, with the box to add a comment.
 */
const FeedbackCommentsModal = ({ isOpen, onClose, item, onCountChange }) => {
    const { user } = useAuth();
    const isAdmin = user?.role === "admin";

    const [comments, setComments] = useState(null); // null = not loaded yet
    const [loading, setLoading] = useState(false);
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);
    const [reactingId, setReactingId] = useState(null);
    const [confirmId, setConfirmId] = useState(null); // comment waiting for "are you sure?"
    const [removingId, setRemovingId] = useState(null);

    const listRef = useRef(null);
    const scrollToEnd = useRef(false);

    const load = useCallback(async () => {
        try {
            setLoading(true);
            const res = await getComments(item._id);
            const list = res.comments || [];
            setComments(list);
            onCountChange?.(list.length);
        } catch (err) {
            toast.error(errorText(err, "Unable to load comments"));
        } finally {
            setLoading(false);
        }
    }, [item._id, onCountChange]);

    // Fresh load every time the modal opens
    useEffect(() => {
        if (!isOpen) return;
        setComments(null);
        setText("");
        setConfirmId(null);
        load();
    }, [isOpen, load]);

    // Jump to the newest comment after posting
    useEffect(() => {
        if (scrollToEnd.current && listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
            scrollToEnd.current = false;
        }
    }, [comments]);

    const trimmed = text.trim();
    const canSend = trimmed.length >= MIN_COMMENT && !sending;

    const handleSend = async () => {
        if (!canSend) return;
        try {
            setSending(true);
            const res = await addComment(item._id, trimmed);
            scrollToEnd.current = true;
            setComments((prev) => {
                const next = [...(prev || []), res.comment];
                onCountChange?.(next.length);
                return next;
            });
            setText("");
        } catch (err) {
            toast.error(errorText(err, "Unable to add comment"));
        } finally {
            setSending(false);
        }
    };

    const handleReact = async (comment, type) => {
        // Clicking the active reaction again removes it
        const next = comment.myReaction === type ? null : type;
        const restore = {
            likes: comment.likes,
            dislikes: comment.dislikes,
            myReaction: comment.myReaction,
        };

        // Optimistic update, rolled back if the request fails
        const optimistic = {
            likes: comment.likes - (comment.myReaction === "like" ? 1 : 0) + (next === "like" ? 1 : 0),
            dislikes:
                comment.dislikes - (comment.myReaction === "dislike" ? 1 : 0) + (next === "dislike" ? 1 : 0),
            myReaction: next,
        };
        const patch = (changes) => (c) => (c._id === comment._id ? { ...c, ...changes } : c);

        setReactingId(comment._id);
        setComments((prev) => prev.map(patch(optimistic)));

        try {
            const res = await reactToComment(item._id, comment._id, next);
            setComments((prev) => prev.map((c) => (c._id === comment._id ? res.comment : c)));
        } catch (err) {
            setComments((prev) => prev.map(patch(restore)));
            toast.error(errorText(err, "Unable to save your reaction"));
        } finally {
            setReactingId(null);
        }
    };

    const handleRemove = async (comment) => {
        try {
            setRemovingId(comment._id);
            await removeComment(item._id, comment._id);
            setComments((prev) => {
                const next = prev.filter((c) => c._id !== comment._id);
                onCountChange?.(next.length);
                return next;
            });
            setConfirmId(null);
            toast.success("Comment removed");
        } catch (err) {
            toast.error(errorText(err, "Unable to remove comment"));
        } finally {
            setRemovingId(null);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Comments" size="lg">
            <div className="space-y-4">
                {/* The post, for context */}
                <p className="line-clamp-3 whitespace-pre-wrap break-words rounded-xl border border-slate-200 px-3 py-2.5 text-xs leading-5 text-slate-500 dark:border-[#33333a] dark:text-zinc-400">
                    {item.message}
                </p>

                {/* Add a comment */}
                <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-[#33333a]">
                    <Textarea
                        name={`comment-${item._id}`}
                        label="Add a comment"
                        rows={3}
                        maxLength={MAX_COMMENT}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        onKeyDown={(e) => {
                            // Ctrl/Cmd + Enter sends
                            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) handleSend();
                        }}
                        placeholder="Write an anonymous comment..."
                        hint={`${text.length}/${MAX_COMMENT} · Your name stays hidden · Ctrl+Enter to send`}
                    />
                    <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={onClose}>
                            Close
                        </Button>
                        <Button variant="green" loading={sending} disabled={!canSend} onClick={handleSend}>
                            Comment
                        </Button>
                    </div>
                </div>

                {/* Thread */}
                {loading || comments === null ? (
                    <div className="flex min-h-[120px] items-center justify-center">
                        <Spinner size={24} />
                    </div>
                ) : comments.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
                        No comments yet. Be the first to reply.
                    </p>
                ) : (
                    <ul ref={listRef} className="max-h-[45vh] space-y-2.5 overflow-y-auto pr-1">
                        {comments.map((c) => (
                            <li
                                key={c._id}
                                className="rounded-xl border border-slate-100 px-3 py-2.5 dark:border-[#33333a]"
                            >
                                <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-slate-400 dark:text-zinc-500">
                                    <span>
                                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                                            {c.isMine ? "You" : "Anonymous"}
                                        </span>
                                        {" · "}
                                        {formatTime(c.createdAt)}
                                    </span>

                                    {(c.isMine || isAdmin) && confirmId !== c._id && (
                                        <button
                                            type="button"
                                            title="Remove comment"
                                            aria-label="Remove comment"
                                            onClick={() => setConfirmId(c._id)}
                                            className="cursor-pointer rounded p-1 transition hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                                        >
                                            <Trash2 size={13} />
                                        </button>
                                    )}
                                </div>

                                <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-zinc-200">
                                    {c.message}
                                </p>

                                <div className="mt-2 flex items-center justify-between gap-2">
                                    <ReactionButtons
                                        comment={c}
                                        busy={reactingId === c._id}
                                        onReact={handleReact}
                                    />

                                    {confirmId === c._id && (
                                        <div className="flex items-center gap-2 text-xs">
                                            <span className="text-slate-500 dark:text-zinc-400">Remove this comment?</span>
                                            <Button
                                                size="sm"
                                                variant="secondary"
                                                disabled={removingId === c._id}
                                                onClick={() => setConfirmId(null)}
                                            >
                                                Cancel
                                            </Button>
                                            <Button
                                                size="sm"
                                                variant="danger"
                                                loading={removingId === c._id}
                                                onClick={() => handleRemove(c)}
                                            >
                                                Remove
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

            </div>
        </Modal>
    );
};

export default FeedbackCommentsModal;