import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  STATUS_KINDS,
  STATUS_KIND_MAP,
  STATUS_LABEL_MAX_LENGTH,
  STATUS_PRESET_COLORS,
  formatTaskDate,
} from "../../constants/taskConstants";
import { getErrorMessage } from "../../helper/apiError";
import { useProjectStatuses } from "../../hooks/useProjectStatuses";
import Button from "../../reusableComponents/Button";
import ConfirmationModal from "../../reusableComponents/ConfirmationModal";
import Input from "../../reusableComponents/Input";
import Modal from "../../reusableComponents/Model";
import Select from "../../reusableComponents/Select";
import Skeleton from "../../reusableComponents/Skeleton";

const ManageStatusesModal = ({
  isOpen,
  projectId,
  onClose,
  onStatusesChanged,
}) => {
  const {
    activeStatuses,
    removedStatuses,
    loading,
    addStatus,
    editStatus,
    reorderStatuses,
    deleteStatus,
  } = useProjectStatuses(projectId, {
    includeRemoved: true,
    enabled: Boolean(isOpen && projectId),
  });

  // Add status form
  const [newLabel, setNewLabel] = useState("");
  const [newKind, setNewKind] = useState("open");
  const [newColor, setNewColor] = useState("#64748b");
  const [adding, setAdding] = useState(false);

  // Inline editing state
  const [editingKey, setEditingKey] = useState(null);
  const [editLabel, setEditLabel] = useState("");
  const [editColor, setEditColor] = useState("#64748b");
  const [savingEdit, setSavingEdit] = useState(false);

  // Reorder & remove
  const [reordering, setReordering] = useState(false);
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [showRemoved, setShowRemoved] = useState(false);

  const handleAdd = async (e) => {
    e.preventDefault();
    const label = newLabel.trim();
    if (!label) {
      toast.error("Status label is required");
      return;
    }

    setAdding(true);
    try {
      const res = await addStatus({ label, kind: newKind, color: newColor });
      if (res?.success) {
        toast.success(`Status "${label}" added`);
        setNewLabel("");
        setNewKind("open");
        setNewColor("#64748b");
        onStatusesChanged?.();
      } else {
        toast.error(res?.message || "Unable to add status");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to add status"));
    } finally {
      setAdding(false);
    }
  };

  const startEdit = (status) => {
    setEditingKey(status.key);
    setEditLabel(status.label || "");
    setEditColor(status.color || "#64748b");
  };

  const handleSaveEdit = async (key) => {
    const label = editLabel.trim();
    if (!label) {
      toast.error("Status label is required");
      return;
    }
    setSavingEdit(true);
    try {
      const res = await editStatus(key, { label, color: editColor });
      if (res?.success) {
        toast.success("Status updated");
        setEditingKey(null);
        onStatusesChanged?.();
      } else {
        toast.error(res?.message || "Unable to update status");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to update status"));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleMove = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= activeStatuses.length) return;
    const keys = activeStatuses.map((s) => s.key);
    const [moved] = keys.splice(index, 1);
    keys.splice(target, 0, moved);

    setReordering(true);
    try {
      const res = await reorderStatuses(keys);
      if (res?.success) {
        onStatusesChanged?.();
      } else {
        toast.error(res?.message || "Unable to reorder statuses");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to reorder statuses"));
    } finally {
      setReordering(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget?.key) return;
    setRemoving(true);
    try {
      const res = await deleteStatus(removeTarget.key);
      if (res?.success) {
        const moved = Number(res.data?.movedTasks ?? 0);
        toast.success(
          `${moved} task${moved === 1 ? "" : "s"} moved to Backlog`,
        );
        setRemoveTarget(null);
        onStatusesChanged?.();
      } else {
        toast.error(res?.message || "Unable to remove status");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to remove status"));
    } finally {
      setRemoving(false);
    }
  };

  const kindHelper = STATUS_KIND_MAP[newKind]?.description || "";

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Manage Project Statuses"
        size="lg"
        footer={
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        }
      >
        <div className="space-y-6">
          {/* Active statuses list */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Active statuses ({activeStatuses.length})
            </h3>

            {loading && activeStatuses.length === 0 ? (
              <div className="space-y-2">
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
                <Skeleton className="h-11 w-full" />
              </div>
            ) : (
              <ul className="space-y-2">
                {activeStatuses.map((status, index) => {
                  const isEditing = editingKey === status.key;
                  const isProtected =
                    Boolean(status.isProtected) || status.key === "backlog";
                  const kindLabel =
                    STATUS_KIND_MAP[status.kind]?.label || status.kind;

                  return (
                    <li
                      key={status.key}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 dark:border-[#27272c] dark:bg-[#18181c]"
                    >
                      {isEditing ? (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            type="color"
                            aria-label="Status color"
                            value={editColor}
                            onChange={(e) => setEditColor(e.target.value)}
                            className="h-8 w-10 cursor-pointer rounded border border-slate-300 bg-transparent p-0.5 dark:border-[#33333a]"
                          />
                          <div className="min-w-[160px] flex-1">
                            <Input
                              name={`edit-status-${status.key}`}
                              value={editLabel}
                              maxLength={STATUS_LABEL_MAX_LENGTH}
                              onChange={(e) => setEditLabel(e.target.value)}
                              aria-label="Status label"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              variant="primary"
                              size="sm"
                              loading={savingEdit}
                              onClick={() => handleSaveEdit(status.key)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              Save
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              disabled={savingEdit}
                              onClick={() => setEditingKey(null)}
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-black/10"
                              style={{
                                backgroundColor: status.color || "#64748b",
                              }}
                            />
                            <span className="truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">
                              {status.label}
                            </span>
                            <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200 dark:bg-[#131316] dark:text-zinc-400 dark:ring-[#33333a]">
                              {kindLabel}
                            </span>
                            {isProtected && (
                              <span
                                title="Protected status cannot be removed"
                                className="inline-flex items-center gap-1 text-[11px] text-slate-400 dark:text-zinc-500"
                              >
                                <Lock className="h-3 w-3" />
                                Protected
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={reordering || index === 0}
                              onClick={() => handleMove(index, -1)}
                              aria-label={`Move ${status.label} up`}
                              title="Move up"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-[#232328] dark:hover:text-zinc-100"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={
                                reordering ||
                                index === activeStatuses.length - 1
                              }
                              onClick={() => handleMove(index, 1)}
                              aria-label={`Move ${status.label} down`}
                              title="Move down"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-slate-800 disabled:opacity-30 dark:text-zinc-400 dark:hover:bg-[#232328] dark:hover:text-zinc-100"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(status)}
                              aria-label={`Edit ${status.label}`}
                              title="Rename or recolor"
                              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-blue-600 dark:text-zinc-400 dark:hover:bg-[#232328] dark:hover:text-sky-400"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            {!isProtected && (
                              <button
                                type="button"
                                onClick={() => setRemoveTarget(status)}
                                aria-label={`Remove ${status.label}`}
                                title="Remove status"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/15 dark:hover:text-red-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Add status form */}
          <section className="rounded-xl border border-slate-200 p-4 dark:border-[#27272c]">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Add new status
            </h3>

            <form onSubmit={handleAdd} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                  <Input
                    label="Label"
                    name="new-status-label"
                    value={newLabel}
                    maxLength={STATUS_LABEL_MAX_LENGTH}
                    placeholder="e.g. QA Review"
                    onChange={(e) => setNewLabel(e.target.value)}
                  />
                </div>

                <div className="sm:col-span-4">
                  <Select
                    label="Kind"
                    name="new-status-kind"
                    searchOption={false}
                    value={newKind}
                    options={STATUS_KINDS.map((k) => ({
                      value: k.value,
                      label: k.label,
                    }))}
                    onChange={(e) => {
                      const nextKind = e.target.value;
                      setNewKind(nextKind);
                      const defColor = STATUS_KIND_MAP[nextKind]?.defaultColor;
                      if (defColor) setNewColor(defColor);
                    }}
                  />
                </div>

                <div className="sm:col-span-3">
                  <span className="label">Color</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="New status color"
                      value={newColor}
                      onChange={(e) => setNewColor(e.target.value)}
                      className="h-[38px] w-11 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-1 dark:border-[#33333a]"
                    />
                    <span className="text-xs font-mono text-slate-500 dark:text-zinc-400">
                      {newColor}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {STATUS_PRESET_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setNewColor(hex)}
                      aria-label={`Use color ${hex}`}
                      className={`h-5 w-5 rounded-full transition ${
                        newColor.toLowerCase() === hex.toLowerCase()
                          ? "ring-2 ring-blue-500 ring-offset-2 dark:ring-offset-[#131316]"
                          : "opacity-80 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  loading={adding}
                  disabled={!newLabel.trim()}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add status
                </Button>
              </div>

              {kindHelper && (
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  <strong>{STATUS_KIND_MAP[newKind]?.label}:</strong>{" "}
                  {kindHelper}
                </p>
              )}
            </form>
          </section>

          {/* Collapsible Removed statuses */}
          {removedStatuses.length > 0 && (
            <section className="rounded-xl border border-slate-200 dark:border-[#27272c]">
              <button
                type="button"
                aria-expanded={showRemoved}
                onClick={() => setShowRemoved((p) => !p)}
                className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 hover:bg-slate-50 dark:text-zinc-400 dark:hover:bg-[#18181c]"
              >
                <span>Removed statuses ({removedStatuses.length})</span>
                {showRemoved ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>

              {showRemoved && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 px-4 dark:divide-[#212125] dark:border-[#27272c]">
                  {removedStatuses.map((status) => (
                    <li
                      key={status.key}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 opacity-70"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{
                              backgroundColor: status.color || "#64748b",
                            }}
                          />
                          <span className="text-xs font-semibold text-slate-600 line-through dark:text-zinc-300">
                            {status.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                          Created by {status.createdBy?.name || "Unknown"} ·
                          Removed by {status.removedBy?.name || "Unknown"}
                          {status.removedAt
                            ? ` on ${formatTaskDate(status.removedAt)}`
                            : ""}
                        </p>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                        Cannot be re-added
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      </Modal>

      <ConfirmationModal
        isOpen={Boolean(removeTarget)}
        onClose={() => !removing && setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
        loading={removing}
        title={`Remove "${removeTarget?.label}"?`}
        message={`All tasks in ${removeTarget?.label || "this status"} will move to Backlog. This status cannot be added again.`}
        confirmText="Remove status"
        confirmVariant="danger"
      />
    </>
  );
};

export default ManageStatusesModal;
