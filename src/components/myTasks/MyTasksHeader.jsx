import { Columns, FolderPlus, List, ListTodo, Plus } from "lucide-react";
import Button from "../../reusableComponents/Button";

const MyTasksHeader = ({
  view,
  hasProject,
  canCreateProject,
  selectedProjectName,
  onViewChange,
  onBoardDisabledClick,
  onNewProject,
  onAddTask,
}) => {
  const boardDisabled = !hasProject;

  return (
    <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-sky-500/15 dark:text-sky-300">
          <ListTodo className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="text-xl font-bold text-slate-800 dark:text-zinc-100">
            My Tasks
          </h1>
          <p className="truncate text-sm text-slate-500 dark:text-zinc-400">
            {selectedProjectName
              ? `Viewing tasks in ${selectedProjectName}`
              : "Organize your work and track task progress."}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div
          className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-[#1b1b1f]"
          role="group"
          aria-label="Task view mode"
        >
          <button
            type="button"
            onClick={() => onViewChange("list")}
            aria-pressed={view === "list"}
            aria-label="List view"
            title="List view"
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              view === "list"
                ? "bg-white text-blue-600 shadow-sm dark:bg-[#131316] dark:text-sky-300"
                : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <List className="h-4 w-4" />
          </button>

          <button
            type="button"
            aria-disabled={boardDisabled}
            onClick={() => {
              if (boardDisabled) {
                onBoardDisabledClick?.();
                return;
              }
              onViewChange("board");
            }}
            aria-pressed={view === "board"}
            aria-label="Board view"
            title={
              boardDisabled
                ? "Select a project to use the board"
                : "Board view"
            }
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
              boardDisabled
                ? "cursor-not-allowed text-slate-400 opacity-50 dark:text-zinc-500"
                : view === "board"
                  ? "bg-white text-blue-600 shadow-sm dark:bg-[#131316] dark:text-sky-300"
                  : "text-slate-500 hover:text-slate-700 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <Columns className="h-4 w-4" />
          </button>
        </div>

        {canCreateProject && (
          <Button
            variant="secondary"
            size="md"
            onClick={onNewProject}
            className="rounded-xl"
          >
            <FolderPlus className="h-4 w-4" />
            New project
          </Button>
        )}

        <Button
          variant="primary"
          size="md"
          onClick={onAddTask}
          className="rounded-xl shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Add New Task
        </Button>
      </div>
    </header>
  );
};

export default MyTasksHeader;
