import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { hexToRgba, normalizeStatus } from "../../constants/taskConstants";

/**
 * Colored status pill. When `canChange` is true, clicking opens a portaled menu
 * of active statuses for that task's project (loading lazily if needed).
 */
const TaskStatusMenu = ({
  task,
  projectStatuses = null,
  canChange = false,
  getStatusesForProject,
  onSelectStatus,
}) => {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState([]);
  const [position, setPosition] = useState(null);

  const triggerRef = useRef(null);
  const menuRef = useRef(null);

  const currentStatus = normalizeStatus(task?.status);

  const loadOptions = useCallback(async () => {
    if (Array.isArray(projectStatuses) && projectStatuses.length > 0) {
      setOptions(projectStatuses.filter((s) => s.isActive !== false));
      return;
    }
    const projectId = task?.project?._id || task?.project;
    if (!projectId || !getStatusesForProject) return;

    setLoading(true);
    try {
      const list = await getStatusesForProject(projectId);
      setOptions(list.filter((s) => s.isActive !== false));
    } finally {
      setLoading(false);
    }
  }, [projectStatuses, task?.project, getStatusesForProject]);

  const calculatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const menuWidth = 200;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > 220;

    setPosition({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8)),
      width: menuWidth,
    });
  }, []);

  useLayoutEffect(() => {
    if (open) calculatePosition();
  }, [open, calculatePosition]);

  useEffect(() => {
    if (!open || loading || options.length === 0) return;
    const firstItem =
      menuRef.current?.querySelector('[aria-checked="true"]') ||
      menuRef.current?.querySelector('[role="menuitemradio"]');
    firstItem?.focus();
  }, [open, loading, options.length]);

  const handleMenuKeyDown = (e) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll('[role="menuitemradio"]') || [],
    );
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      items[(idx + 1) % items.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      items[(idx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  useEffect(() => {
    if (!open) return undefined;

    const handleOutside = (e) => {
      if (
        triggerRef.current?.contains(e.target) ||
        menuRef.current?.contains(e.target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleScroll = (e) => {
      if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
      setOpen(false);
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleScroll);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleScroll);
    };
  }, [open]);

  const handleToggle = (e) => {
    e.stopPropagation();
    if (!canChange) return;
    const next = !open;
    setOpen(next);
    if (next) {
      loadOptions();
    }
  };

  const pillStyle = {
    backgroundColor: hexToRgba(currentStatus.color, 0.14),
    color: currentStatus.color,
    borderColor: hexToRgba(currentStatus.color, 0.35),
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={!canChange}
        onClick={handleToggle}
        aria-haspopup={canChange ? "menu" : undefined}
        aria-expanded={canChange ? open : undefined}
        title={
          canChange
            ? `Change status (${currentStatus.label})`
            : currentStatus.label
        }
        style={pillStyle}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition ${
          canChange ? "cursor-pointer hover:brightness-95" : "cursor-default opacity-90"
        }`}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: currentStatus.color }}
        />
        <span className="max-w-[120px] truncate">{currentStatus.label}</span>
        {canChange && <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />}
      </button>

      {open &&
        position &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            onKeyDown={handleMenuKeyDown}
            style={{
              position: "fixed",
              top: position.top,
              bottom: position.bottom,
              left: position.left,
              width: position.width,
            }}
            onClick={(e) => e.stopPropagation()}
            className="dropdown-menu z-[10000] max-h-64 overflow-y-auto p-1"
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2 px-3 py-4 text-xs text-slate-500 dark:text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading statuses...
              </div>
            ) : options.length === 0 ? (
              <p className="px-3 py-2 text-xs text-slate-400 dark:text-zinc-500">
                No statuses available
              </p>
            ) : (
              options.map((status) => {
                const isSelected = status.key === currentStatus.key;
                return (
                  <button
                    key={status.key}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    onClick={() => {
                      setOpen(false);
                      if (!isSelected) {
                        onSelectStatus?.(task, status);
                      }
                    }}
                    className={`dropdown-item justify-between gap-2 rounded-md ${
                      isSelected ? "dropdown-item-active" : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: status.color || "#64748b" }}
                      />
                      <span className="truncate">{status.label}</span>
                    </span>
                    {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>,
          document.body,
        )}
    </>
  );
};

export default TaskStatusMenu;
