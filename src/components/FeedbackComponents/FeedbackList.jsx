import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  MessageSquareText,
  Lightbulb,
  ThumbsUp,
  ThumbsDown,
  Trash2,
  Pencil,
  Clock3,
  RefreshCw,
  ArrowRight,
} from "lucide-react";
import { toast } from "react-toastify";

import { useAuth } from "../../context/AuthContext";
import { getFeedback, reactToFeedback, removeFeedback } from "../../api/feedbackApi";

import Card from "../../reusableComponents/Card";
import Spinner from "../../reusableComponents/Spinner";
import Pagination from "../../reusableComponents/Pagination";
import ConfirmationModal from "../../reusableComponents/ConfirmationModal";

import FeedbackModal, { FEEDBACK_CHANGED } from "./FeedbackModal";
import FeedbackButton from "./FeedbackButton";
import FeedbackComments from "./FeedbackComments";

const errorText = (err, fallback) => err?.response?.data?.message || fallback;

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

const iconBtn =
  "cursor-pointer rounded-lg p-2 text-slate-400 transition";

// ======================================================
// FEEDBACK CARD
// ======================================================

const FeedbackCard = ({ item, isAdmin, busy, onReact, onEdit, onRemove }) => {
  const [expanded, setExpanded] = useState(false);
  const isLong = (item.message || "").length > 220;
  const isSuggestion = item.category === "suggestion";
  const CategoryIcon = isSuggestion ? Lightbulb : MessageSquareText;

  return (
    <article className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:border-[#0FBAFB]/50 hover:shadow-md dark:border-[#33333a] dark:bg-[#18181b]">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#0FBAFB]/10 px-2.5 py-1 text-xs font-semibold capitalize text-[#0798D0] dark:text-[#0FBAFB]">
            <CategoryIcon size={13} />
            {item.category || "feedback"}
          </span>

          {item.isEdited && (
            <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
              Edited
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {item.isMine && (
            <button
              type="button"
              title="Edit feedback"
              aria-label="Edit feedback"
              onClick={() => onEdit(item)}
              className={`${iconBtn} hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-sky-500/10 dark:hover:text-sky-400`}
            >
              <Pencil size={16} />
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              title="Remove feedback"
              aria-label="Remove feedback"
              onClick={() => onRemove(item)}
              className={`${iconBtn} hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-500/10 dark:hover:text-red-400`}
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Message */}
      <div className="flex-1">
        <p
          className={`whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-zinc-200 ${expanded ? "" : "line-clamp-2"
            }`}
        >
          {item.message}
        </p>

        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 cursor-pointer text-xs font-semibold text-[#0798D0] hover:underline dark:text-[#0FBAFB]"
          >
            {expanded ? "Show less" : "Read more"}
          </button>
        )}
      </div>

      {/* Footer: reactions + meta */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-[#33333a]">

        <div className="flex items-center gap-2">
          {[
            { type: "like", Icon: ThumbsUp, count: item.likes, label: "Like" },
            { type: "dislike", Icon: ThumbsDown, count: item.dislikes, label: "Dislike" },
          ].map(({ type, Icon, count, label }) => {
            // Your own post: counts only, no clicking
            if (item.isMine) {
              return (
                <span
                  key={type}
                  title={`${count || 0} ${label.toLowerCase()}${count === 1 ? "" : "s"}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:border-[#33333a] dark:text-zinc-400"
                >
                  <Icon size={14} />
                  <span className="hidden sm:inline">{label}</span>
                  <span>{count || 0}</span>
                </span>
              );
            }

            const active = item.myReaction === type;

            return (
              <button
                key={type}
                type="button"
                aria-label={label}
                aria-pressed={active}
                disabled={busy}
                onClick={() => onReact(item, type)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${active
                  ? type === "like"
                    ? "border-[#0FBAFB] bg-[#0FBAFB]/10 text-[#0798D0] dark:text-[#0FBAFB]"
                    : "border-red-400 bg-red-50 text-red-600 dark:border-red-500 dark:bg-red-500/10 dark:text-red-400"
                  : "border-slate-200 text-slate-500 hover:border-[#0FBAFB] hover:text-[#0798D0] dark:border-[#33333a] dark:text-zinc-400 dark:hover:text-[#0FBAFB]"
                  }`}
              >
                <Icon size={14} />
                <span className="hidden sm:inline">{label}</span>
                <span>{count || 0}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-zinc-500">
          <span className="flex items-center gap-1.5">
            <Clock3 size={13} />
            {formatDate(item.date)}
          </span>
          <span className="flex items-center gap-1.5 font-medium text-slate-500 dark:text-zinc-400">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {item.isMine ? "You" : "Anonymous"}
          </span>
        </div>
      </div>

      <FeedbackComments item={item} />
    </article>
  );
};

// ======================================================
// MAIN FEEDBACK LIST
//
//   <FeedbackList />                                   full page: summary + card + pagination
//   <FeedbackList variant="compact" limit={4}
//                 showPagination={false} />            dashboard: just the posts + "View all"
// ======================================================

const FeedbackList = ({ variant = "page", limit = 10, showPagination = true }) => {
  const compact = variant === "compact";
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [editing, setEditing] = useState(null);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const closeEdit = useCallback(() => setEditing(null), []);

  const load = useCallback(
    async (silent = false) => {
      try {
        if (silent) setRefreshing(true);
        else setLoading(true);

        const res = await getFeedback({ page, limit });
        const list = res.feedback || [];
        const p = res.pagination || {};

        // The last post on this page was removed: go back one page
        if (list.length === 0 && page > 1) {
          setPage(page - 1);
          return;
        }

        const current = p.page || page;
        const totalPages = p.totalPages || 1;

        setItems(list);
        setPagination({
          page: current,
          limit: p.limit || limit,
          total: p.total ?? 0,
          totalPages,
          hasNextPage: current < totalPages,
          hasPreviousPage: current > 1,
        });
      } catch (err) {
        toast.error(errorText(err, "Unable to load feedback"));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, limit]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Reload when a post is created or edited from anywhere in the app
  useEffect(() => {
    const refresh = () => load(true);
    window.addEventListener(FEEDBACK_CHANGED, refresh);
    return () => window.removeEventListener(FEEDBACK_CHANGED, refresh);
  }, [load]);

  const handleReact = async (item, type) => {
    try {
      setBusyId(item._id);
      const res = await reactToFeedback(item._id, item.myReaction === type ? null : type);
      setItems((prev) => prev.map((i) => (i._id === item._id ? res.feedback : i)));
    } catch (err) {
      toast.error(errorText(err, "Unable to save your reaction"));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async () => {
    if (!removeTarget) return;
    try {
      setRemoving(true);
      await removeFeedback(removeTarget._id);
      toast.success("Feedback removed successfully");
      setRemoveTarget(null);
      await load(true);
    } catch (err) {
      toast.error(errorText(err, "Unable to remove feedback"));
    } finally {
      setRemoving(false);
    }
  };

  const total = pagination?.total ?? 0;

  // ---------- posts (shared by both variants) ----------
  const posts = loading ? (
    <div className={`flex items-center justify-center ${compact ? "min-h-[160px]" : "min-h-[250px]"}`}>
      <Spinner size={28} />
    </div>
  ) : items.length === 0 ? (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-5 text-center dark:border-[#33333a] ${compact ? "min-h-[180px] py-6" : "min-h-[260px]"
        }`}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0FBAFB]/10 text-[#0FBAFB]">
        <MessageSquareText size={24} />
      </div>
      <h3 className="text-sm font-semibold text-slate-700 dark:text-zinc-200">No feedback yet</h3>
      <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500 dark:text-zinc-400">
        Be the first to share an idea or suggestion with your team.
      </p>
      <div className="mt-4">
        <FeedbackButton label="Share Your Feedback" variant="primary" size="sm" />
      </div>
    </div>
  ) : (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {items.map((item) => (
        <FeedbackCard
          key={item._id}
          item={item}
          isAdmin={isAdmin}
          busy={busyId === item._id}
          onReact={handleReact}
          onEdit={setEditing}
          onRemove={setRemoveTarget}
        />
      ))}
    </div>
  );

  const pager = showPagination && !loading && items.length > 0 && (
    <div className="mt-5 border-t border-slate-100 pt-2 dark:border-[#33333a]">
      <Pagination pagination={pagination} onPageChange={setPage} />
    </div>
  );

  // "View all" only makes sense where the sidebar page isn't already showing everything
  const viewAll = compact && !loading && total > limit && (
    <div className="mt-4 flex justify-center">
      <Link
        to="/feedback"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0798D0] hover:underline dark:text-[#0FBAFB]"
      >
        View all {total} posts <ArrowRight size={15} />
      </Link>
    </div>
  );

  return (
    <div className="space-y-6">
      {compact ? (
        <div>
          {posts}
          {pager}
          {viewAll}
        </div>
      ) : (
        <>
          {/* Posts */}
          <Card
            title="Employee Feedback"
            action={
              <div className="flex items-center gap-2">
                {refreshing && <RefreshCw size={14} className="animate-spin text-slate-400" />}
                <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {total} {total === 1 ? "Post" : "Posts"}
                </span>
              </div>
            }
            className="rounded-2xl border border-slate-200 shadow-sm dark:border-[#33333a]"
          >
            <div className="px-4 sm:px-5">
              {posts}
              {pager}
            </div>
          </Card>
        </>
      )}

      <FeedbackModal isOpen={Boolean(editing)} feedback={editing} onClose={closeEdit} />

      <ConfirmationModal
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={handleRemove}
        title="Remove Feedback"
        message="This hides the feedback post from everyone. The record remains in the database for review."
        confirmText="Remove"
        loading={removing}
      />
    </div>
  );
};

export default FeedbackList;