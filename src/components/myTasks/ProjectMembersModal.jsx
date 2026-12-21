import { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "react-toastify";
import { getAllUsers } from "../../api/authApi";
import {
  addProjectMembers,
  getProjectMembers,
  removeProjectMember,
} from "../../api/projectApi";
import { getInitials, normalizeMember } from "../../constants/taskConstants";
import { getErrorMessage } from "../../helper/apiError";
import Button from "../../reusableComponents/Button";
import ConfirmationModal from "../../reusableComponents/ConfirmationModal";
import Input from "../../reusableComponents/Input";
import Modal from "../../reusableComponents/Model";
import Select from "../../reusableComponents/Select";
import Skeleton from "../../reusableComponents/Skeleton";
import MemberMultiPicker from "./MemberMultiPicker";

const ROLE_OPTIONS = [
  { value: "member", label: "Member" },
  { value: "lead", label: "Lead" },
  { value: "reviewer", label: "Reviewer" },
  { value: "viewer", label: "Viewer" },
];

const ProjectMembersModal = ({
  isOpen,
  project,
  canManage = false,
  onClose,
  onMembersChanged,
}) => {
  const projectId = project?._id;
  const manager = project?.manager || null;
  const managerId = String(manager?._id || "");

  const [assignmentType, setAssignmentType] = useState(
    project?.assignmentType || "specific",
  );
  const [members, setMembers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  // Add members panel
  const [addingMode, setAddingMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [selectedRole, setSelectedRole] = useState("member");
  const [submittingAdd, setSubmittingAdd] = useState(false);

  // Remove member
  const [removeTarget, setRemoveTarget] = useState(null);
  const [removing, setRemoving] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const res = await getProjectMembers(projectId);
      if (res?.success) {
        const data = res.data || {};
        if (data.assignmentType) setAssignmentType(data.assignmentType);
        const list = (Array.isArray(data.members) ? data.members : data)
          .map(normalizeMember)
          .filter(Boolean);
        setMembers(list);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to load project members"));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    if (!isOpen || !projectId) return;
    setSearch("");
    setAddingMode(false);
    setSelectedIds([]);
    setSelectedRole("member");
    loadMembers();
  }, [isOpen, projectId, loadMembers]);

  useEffect(() => {
    if (!isOpen || !addingMode || allUsers.length > 0) return;
    getAllUsers({ page: 1, limit: 1000, isActive: true })
      .then((res) => {
        if (res?.success) {
          setAllUsers((res.users || []).map(normalizeMember).filter(Boolean));
        }
      })
      .catch(() => {});
  }, [isOpen, addingMode, allUsers.length]);

  const memberIdsSet = useMemo(
    () => new Set(members.map((m) => String(m._id))),
    [members],
  );

  const addableUsers = useMemo(
    () =>
      allUsers.filter(
        (u) => String(u._id) !== managerId && !memberIdsSet.has(String(u._id)),
      ),
    [allUsers, managerId, memberIdsSet],
  );

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((m) => String(m._id) !== managerId)
      .filter(
        (m) =>
          !q ||
          `${m.name} ${m.employeeId} ${m.projectRole}`
            .toLowerCase()
            .includes(q),
      );
  }, [members, managerId, search]);

  const handleAdd = async () => {
    if (selectedIds.length === 0) return;
    setSubmittingAdd(true);
    try {
      const res = await addProjectMembers(projectId, {
        userIds: selectedIds,
        role: selectedRole,
      });
      if (res?.success) {
        toast.success(
          selectedIds.length === 1 ? "Member added" : "Members added",
        );
        setSelectedIds([]);
        setAddingMode(false);
        await loadMembers();
        onMembersChanged?.();
      } else {
        toast.error(res?.message || "Unable to add members");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to add members"));
    } finally {
      setSubmittingAdd(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!removeTarget?._id) return;
    setRemoving(true);
    try {
      const res = await removeProjectMember(projectId, removeTarget._id);
      if (res?.success) {
        toast.success(`${removeTarget.name} removed from project`);
        setRemoveTarget(null);
        await loadMembers();
        onMembersChanged?.();
      } else {
        toast.error(res?.message || "Unable to remove member");
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Unable to remove member"));
    } finally {
      setRemoving(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title={`Members · ${project?.name || "Project"}`}
        size="lg"
        footer={
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
        }
      >
        <div className="space-y-4">
          {assignmentType === "all" && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300">
              All active employees are included in this project.
            </div>
          )}

          {canManage && assignmentType === "specific" && (
            <div className="flex justify-end">
              <Button
                variant={addingMode ? "secondary" : "primary"}
                size="sm"
                onClick={() => setAddingMode((p) => !p)}
              >
                <UserPlus className="h-3.5 w-3.5" />
                {addingMode ? "Cancel adding" : "Add members"}
              </Button>
            </div>
          )}

          {addingMode && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-[#27272c] dark:bg-[#18181c]">
              <Select
                label="Role"
                name="member-role"
                searchOption={false}
                value={selectedRole}
                options={ROLE_OPTIONS}
                onChange={(e) => setSelectedRole(e.target.value)}
              />

              <MemberMultiPicker
                label="Select employees to add"
                members={addableUsers}
                selectedIds={selectedIds}
                onChange={setSelectedIds}
                emptyMessage="No remaining active employees to add."
              />

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  loading={submittingAdd}
                  disabled={selectedIds.length === 0}
                  onClick={handleAdd}
                >
                  Add {selectedIds.length || ""} member
                  {selectedIds.length === 1 ? "" : "s"}
                </Button>
              </div>
            </div>
          )}

          <Input
            name="search-project-members"
            icon={Search}
            isCrossAble
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members..."
          />

          {manager && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-[#27272c] dark:bg-[#18181c]">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                  {getInitials(manager.name)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800 dark:text-zinc-100">
                    {manager.name}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-zinc-400">
                    {manager.employeeId || "Project manager"}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-sky-500/15 dark:text-sky-300">
                Manager
              </span>
            </div>
          )}

          {loading ? (
            <div className="space-y-2">
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="rounded-xl border border-slate-200 p-8 text-center dark:border-[#27272c]">
              <Users className="mx-auto h-7 w-7 text-slate-300 dark:text-zinc-600" />
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400">
                {search ? "No matching members." : "No members assigned yet."}
              </p>
            </div>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {filteredMembers.map((m) => (
                <li
                  key={m._id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-[#27272c] dark:bg-[#131316]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {m.profilePhoto ? (
                      <img
                        src={m.profilePhoto}
                        alt=""
                        className="h-8 w-8 shrink-0 rounded-full object-cover"
                      />
                    ) : (
                      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-xs font-semibold text-sky-700 dark:bg-sky-500/20 dark:text-sky-300">
                        {getInitials(m.name)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-zinc-100">
                        {m.name}
                      </p>
                      <p className="truncate text-xs capitalize text-slate-500 dark:text-zinc-400">
                        {[m.employeeId, m.projectRole].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>

                  {canManage && assignmentType === "specific" && (
                    <button
                      type="button"
                      onClick={() => setRemoveTarget(m)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      <ConfirmationModal
        isOpen={Boolean(removeTarget)}
        onClose={() => !removing && setRemoveTarget(null)}
        onConfirm={handleConfirmRemove}
        loading={removing}
        title="Remove Member"
        message={`Remove ${removeTarget?.name || "this member"} from the project? Their active task assignments in this project will be deactivated.`}
        confirmText="Remove"
        confirmVariant="danger"
      />
    </>
  );
};

export default ProjectMembersModal;
