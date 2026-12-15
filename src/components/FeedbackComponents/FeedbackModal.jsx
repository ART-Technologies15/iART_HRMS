import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { toast } from "react-toastify";
import FormModal from "../../reusableComponents/FormModal";
import Select from "../../reusableComponents/Select";
import Textarea from "../../reusableComponents/Textarea";
import { createFeedback, updateFeedback } from "../../api/feedbackApi";

// Lists on screen listen for this and reload themselves
export const FEEDBACK_CHANGED = "feedback:changed";

const categoryOptions = [
  { value: "suggestion", label: "Suggestion" },
  { value: "feedback", label: "Feedback" },
];

/**
 * No `feedback` prop = create. Pass a feedback object = edit.
 * <FeedbackModal isOpen={open} onClose={() => setOpen(false)} />
 */
const FeedbackModal = ({ isOpen, onClose, feedback = null, onSaved }) => {
  const [category, setCategory] = useState("suggestion");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(feedback?._id);
  const tooShort = message.trim().length < 4;

  useEffect(() => {
    if (!isOpen) return;
    setCategory(feedback?.category || "suggestion");
    setMessage(feedback?.message || "");
  }, [isOpen, feedback?._id]);

  const handleSubmit = async () => {
    if (tooShort) {
      toast.error("Please write at least 4 characters");
      return;
    }
    try {
      setSaving(true);
      const payload = { category, message };
      const res = isEdit
        ? await updateFeedback(feedback._id, payload)
        : await createFeedback(payload);

      toast.success(isEdit ? "Post updated" : "Submitted anonymously");
      window.dispatchEvent(new Event(FEEDBACK_CHANGED));
      onSaved?.(res.feedback);
      onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || "Unable to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? "Edit your post" : "New suggestion / feedback"}
      onSubmit={handleSubmit}
      submitting={saving}
      submitLabel={isEdit ? "Save changes" : "Submit anonymously"}
    >
      <p className="flex items-start gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
        <ShieldCheck size={15} className="shrink-0" />
        Your name is hidden from everyone in the app, including admins. Your employee ID is
        stored privately and may be checked if a post is inappropriate.
      </p>

      <Select
        label="Type"
        name="category"
        options={categoryOptions}
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        searchOption={false}
        
      />

      <Textarea
        label="Message"
        name="message"
        rows={5}
        maxLength={1000}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Share your idea or concern..."
        hint={`${message.length}/1000 (minimum 10 characters)`}
      />
    </FormModal>
  );
};

export default FeedbackModal;
