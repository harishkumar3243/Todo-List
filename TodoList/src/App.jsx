import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ArrowDownUp,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Cloud,
  CloudOff,
  Copy,
  Download,
  Inbox,
  List,
  ListChecks,
  ListTodo,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { database, createId, DEFAULT_PREFERENCES } from "./features/todo/database";
import {
  dateKey,
  formatDate,
  formatTime,
  isValidDateKey,
  nextOccurrence,
  parseQuickAdd,
  taskIsOverdue,
} from "./features/todo/taskUtils";
import "./App.css";

const PRIORITIES = ["none", "low", "medium", "high"];
const COLORS = ["sage", "clay", "ocean", "plum"];
const SECTIONS = [
  { id: "inbox", label: "Inbox", icon: Inbox },
  { id: "today", label: "Today", icon: CalendarDays },
  { id: "upcoming", label: "Upcoming", icon: Clock3 },
  { id: "all", label: "All tasks", icon: ListTodo },
  { id: "completed", label: "Completed", icon: CheckCircle2 },
];

function App() {
  const tasks = useLiveQuery(() => database.tasks.toArray(), [], []);
  const lists = useLiveQuery(() => database.lists.toArray(), [], []);
  const storedPreferences = useLiveQuery(
    () => database.preferences.get("preferences"),
    [],
    DEFAULT_PREFERENCES,
  );
  const preferences = { ...DEFAULT_PREFERENCES, ...storedPreferences };
  const [section, setSection] = useState("today");
  const [query, setQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [dueFilter, setDueFilter] = useState("all");
  const [sortBy, setSortBy] = useState("due");
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [listDialog, setListDialog] = useState(null);
  const [clearDataDialogOpen, setClearDataDialogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [waitingWorker, setWaitingWorker] = useState(null);
  const [online, setOnline] = useState(navigator.onLine);
  const quickAddRef = useRef(null);
  const searchRef = useRef(null);
  const importRef = useRef(null);
  const toastTimer = useRef(null);
  const reloadAfterUpdate = useRef(false);

  useEffect(() => {
    if (!storedPreferences) {
      database.preferences.put(DEFAULT_PREFERENCES).catch((error) => {
        console.error("Could not initialize preferences.", error);
        setToast({ message: "Preferences could not be saved. Check browser storage availability." });
      });
    }
  }, [storedPreferences]);

  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = preferences.theme === "dark" ? "#17191d" : "#f5f3ee";
    try {
      localStorage.setItem("todo-theme", preferences.theme);
    } catch (error) {
      console.warn("Could not save the theme bootstrap preference.", error);
    }
  }, [preferences.theme]);

  useEffect(() => {
    const onlineHandler = () => setOnline(true);
    const offlineHandler = () => setOnline(false);
    window.addEventListener("online", onlineHandler);
    window.addEventListener("offline", offlineHandler);
    return () => {
      window.removeEventListener("online", onlineHandler);
      window.removeEventListener("offline", offlineHandler);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return undefined;
    let registration;
    let installingWorker;
    let disposed = false;
    const handleUpdateFound = () => {
      installingWorker = registration.installing;
      installingWorker?.addEventListener("statechange", handleWorkerState);
    };
    const handleWorkerState = () => {
      if (installingWorker?.state === "installed" && navigator.serviceWorker.controller) {
        setWaitingWorker(installingWorker);
      }
    };
    const handleControllerChange = () => {
      if (reloadAfterUpdate.current) window.location.reload();
    };
    navigator.serviceWorker.addEventListener("controllerchange", handleControllerChange);
    navigator.serviceWorker.register("/sw.js").then((registered) => {
      if (disposed) return;
      registration = registered;
      if (registration.waiting && navigator.serviceWorker.controller) setWaitingWorker(registration.waiting);
      registration.addEventListener("updatefound", handleUpdateFound);
    }).catch((error) => {
      console.error("The offline service worker could not be registered.", error);
    });
    return () => {
      disposed = true;
      navigator.serviceWorker.removeEventListener("controllerchange", handleControllerChange);
      registration?.removeEventListener("updatefound", handleUpdateFound);
      installingWorker?.removeEventListener("statechange", handleWorkerState);
    };
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    const handleShortcut = (event) => {
      const target = event.target;
      const isTyping =
        target instanceof HTMLElement &&
        (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (!isTyping && event.key.toLowerCase() === "n") {
        event.preventDefault();
        setSettingsOpen(false);
        quickAddRef.current?.focus();
      } else if (!isTyping && event.key === "/") {
        event.preventDefault();
        searchRef.current?.focus();
      } else if (event.key === "Escape") {
        setSelectedTaskId(null);
        setListDialog(null);
        setClearDataDialogOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const selectedTask = tasks.find((task) => task.id === selectedTaskId);
  const listById = useMemo(() => new Map(lists.map((item) => [item.id, item])), [lists]);
  const activeTasks = tasks.filter((task) => !task.completed);
  const overdueCount = activeTasks.filter(taskIsOverdue).length;
  const todayTasks = activeTasks.filter((task) => task.dueDate === dateKey());
  const completedTodayTasks = tasks
    .filter((task) => task.completed && task.completedAt?.slice(0, 10) === dateKey())
    .sort((first, second) => second.completedAt.localeCompare(first.completedAt));
  const completedToday = completedTodayTasks.length;

  const visibleTasks = useMemo(() => {
    let result = tasks.filter((task) => {
      if (section === "completed") return task.completed;
      if (task.completed && !preferences.keepCompletedVisible) return false;
      if (section === "inbox") return !task.listId;
      if (section === "today") return task.dueDate && task.dueDate <= dateKey();
      if (section === "upcoming") return task.dueDate && task.dueDate > dateKey();
      if (section.startsWith("list:")) return task.listId === section.slice(5);
      return true;
    });

    if (query.trim()) {
      const term = query.trim().toLocaleLowerCase();
      result = result.filter((task) => {
        const listName = listById.get(task.listId)?.name || "";
        return `${task.title} ${task.description || ""} ${listName}`
          .toLocaleLowerCase()
          .includes(term);
      });
    }
    if (priorityFilter !== "all") result = result.filter((task) => task.priority === priorityFilter);
    if (dueFilter === "overdue") result = result.filter(taskIsOverdue);
    if (dueFilter === "today") result = result.filter((task) => task.dueDate === dateKey());
    if (dueFilter === "upcoming") result = result.filter((task) => task.dueDate > dateKey());
    if (dueFilter === "none") result = result.filter((task) => !task.dueDate);

    const priorityRank = { high: 0, medium: 1, low: 2, none: 3 };
    result.sort((first, second) => {
      if (sortBy === "priority") return priorityRank[first.priority] - priorityRank[second.priority];
      if (sortBy === "created") return second.createdAt - first.createdAt;
      if (sortBy === "updated") return second.updatedAt - first.updatedAt;
      if (sortBy === "alphabetical") return first.title.localeCompare(second.title);
      return (first.dueDate || "9999").localeCompare(second.dueDate || "9999");
    });
    return result;
  }, [tasks, section, query, priorityFilter, dueFilter, sortBy, listById, preferences.keepCompletedVisible]);

  const upcomingGroups = useMemo(() => {
    if (section !== "upcoming") return [];
    const groups = new Map();
    for (const task of visibleTasks) {
      if (!groups.has(task.dueDate)) groups.set(task.dueDate, []);
      groups.get(task.dueDate).push(task);
    }
    return [...groups.entries()].sort(([first], [second]) => first.localeCompare(second));
  }, [section, visibleTasks]);

  const pageTitle = section === "settings"
    ? "Settings"
    : section.startsWith("list:")
      ? listById.get(section.slice(5))?.name || "Your list"
      : SECTIONS.find((item) => item.id === section)?.label || "Today";

  const showToast = (message, actionLabel, action) => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, actionLabel, action });
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  };

  const runStorageAction = async (label, operation) => {
    try {
      return { ok: true, value: await operation() };
    } catch (error) {
      console.error(`Could not ${label}.`, error);
      showToast(`Could not ${label}. Your saved data was not changed.`);
      return { ok: false };
    }
  };

  const updatePreferences = (patch) => runStorageAction(
    "save preferences",
    () => database.preferences.put({ ...preferences, ...patch, id: "preferences" }),
  );

  const setTaskFields = (taskId, patch) => runStorageAction(
    "save task changes",
    () => database.tasks.update(taskId, { ...patch, updatedAt: Date.now() }),
  );

  const addTask = async ({ title, dueDate = "", priority = preferences.defaultPriority, listId = null, description = "" }) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const now = Date.now();
    const task = {
      id: createId(),
      title: cleanTitle,
      description,
      completed: false,
      priority,
      dueDate,
      dueTime: "",
      listId,
      subtasks: [],
      recurrence: null,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    const result = await runStorageAction("add the task", () => database.tasks.add(task));
    return result.ok ? task : undefined;
  };

  const patchTask = (taskId, patch) => setTaskFields(taskId, patch);

  const completeTask = async (task, completed = true) => {
    const completedAt = completed ? new Date().toISOString() : null;
    let nextTask = null;
    if (completed && task.recurrence?.frequency) {
      const now = Date.now();
      nextTask = {
        ...task,
        id: createId(),
        dueDate: nextOccurrence(task.dueDate, task.recurrence),
        completed: false,
        completedAt: null,
        subtasks: (task.subtasks || []).map((subtask) => ({ ...subtask, completed: false })),
        createdAt: now,
        updatedAt: now,
      };
    }
    const result = await runStorageAction("update task completion", () => database.transaction("rw", database.tasks, async () => {
      await database.tasks.update(task.id, { completed, completedAt, updatedAt: Date.now() });
      if (nextTask) await database.tasks.add(nextTask);
    }));
    if (!result.ok) return;
    if (nextTask) {
      showToast("Task completed; next occurrence added", "Undo", async () => {
        await runStorageAction("undo task completion", () => database.tasks.delete(nextTask.id));
        await patchTask(task.id, { completed: task.completed, completedAt: task.completedAt || null });
      });
    } else {
      showToast(completed ? "Task completed" : "Task reopened", "Undo", async () => {
        await patchTask(task.id, { completed: task.completed, completedAt: task.completedAt || null });
      });
    }
  };

  const deleteTask = async (task) => {
    const result = await runStorageAction("delete the task", () => database.tasks.delete(task.id));
    if (!result.ok) return;
    setSelectedTaskId(null);
    showToast("Task deleted", "Undo", () => runStorageAction("restore the task", () => database.tasks.put(task)));
  };

  const duplicateTask = async (task) => {
    const now = Date.now();
    const duplicate = {
      ...task,
      id: createId(),
      title: `${task.title} (copy)`,
      completed: false,
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      subtasks: (task.subtasks || []).map((subtask) => ({ ...subtask, id: createId(), completed: false })),
    };
    const result = await runStorageAction("duplicate the task", () => database.tasks.add(duplicate));
    if (!result.ok) return;
    showToast("Task duplicated");
  };

  const createList = async ({ name, color, id }) => {
    const cleanName = name.trim();
    if (!cleanName) return;
    const now = Date.now();
    const result = await runStorageAction("save the list", () => id
      ? database.lists.update(id, { name: cleanName, color, updatedAt: now })
      : database.lists.add({ id: createId(), name: cleanName, color, createdAt: now, updatedAt: now }));
    if (!result.ok) return;
    setListDialog(null);
  };

  const deleteList = async (list, disposition) => {
    const result = await runStorageAction("delete the list", () => database.transaction("rw", database.tasks, database.lists, async () => {
      if (disposition === "delete") {
        await database.tasks.where("listId").equals(list.id).delete();
      } else {
        await database.tasks.where("listId").equals(list.id).modify({ listId: null, updatedAt: Date.now() });
      }
      await database.lists.delete(list.id);
    }));
    if (!result.ok) return;
    if (section === `list:${list.id}`) setSection("inbox");
    setListDialog(null);
  };

  const setTheme = (theme) => updatePreferences({ theme });

  const toggleTheme = () => {
    const isDark = preferences.theme === "dark" ||
      (preferences.theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setTheme(isDark ? "light" : "dark");
  };

  const exportData = () => runStorageAction("export the backup", async () => {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      tasks: await database.tasks.toArray(),
      lists: await database.lists.toArray(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `daymark-${dateKey()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const importData = async (file) => {
    try {
      const payload = JSON.parse(await file.text());
      const validTask = (task) =>
        task && typeof task.id === "string" && typeof task.title === "string" &&
        task.title.trim().length > 0 && typeof task.completed === "boolean" &&
        (task.subtasks === undefined || (
          Array.isArray(task.subtasks) &&
          task.subtasks.every((subtask) => subtask && typeof subtask.title === "string" &&
            (subtask.id === undefined || typeof subtask.id === "string") &&
            (subtask.completed === undefined || typeof subtask.completed === "boolean"))
        )) &&
        (task.listId === undefined || task.listId === null || typeof task.listId === "string") &&
        (task.dueDate === undefined || task.dueDate === "" || isValidDateKey(task.dueDate)) &&
        (task.dueTime === undefined || task.dueTime === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime)) &&
        (task.description === undefined || typeof task.description === "string") &&
        (task.completedAt === undefined || task.completedAt === null || typeof task.completedAt === "string") &&
        (task.createdAt === undefined || Number.isFinite(task.createdAt)) &&
        (task.updatedAt === undefined || Number.isFinite(task.updatedAt)) &&
        (task.priority === undefined || PRIORITIES.includes(task.priority)) &&
        (task.recurrence === undefined || task.recurrence === null ||
          (["daily", "weekly", "monthly", "custom"].includes(task.recurrence.frequency) &&
            (task.recurrence.frequency !== "custom" ||
              (Number.isInteger(task.recurrence.interval) && task.recurrence.interval > 0 && task.recurrence.interval <= 365 &&
                ["day", "week", "month"].includes(task.recurrence.unit))) &&
            (task.recurrence.dayOfMonth === undefined ||
              (Number.isInteger(task.recurrence.dayOfMonth) && task.recurrence.dayOfMonth >= 1 && task.recurrence.dayOfMonth <= 31))));
      const validList = (list) =>
        list && typeof list.id === "string" && typeof list.name === "string" &&
        list.name.trim().length > 0 && (list.color === undefined || COLORS.includes(list.color));
      if (
        payload?.version !== 1 ||
        !Array.isArray(payload.tasks) ||
        !Array.isArray(payload.lists) ||
        !payload.tasks.every(validTask) ||
        !payload.lists.every(validList)
      ) {
        throw new Error("This file is not a valid Warm Todo export.");
      }
      const existingTaskIds = new Set((await database.tasks.toArray()).map((task) => task.id));
      const existingListIds = new Set((await database.lists.toArray()).map((list) => list.id));
      const importedTaskIds = new Set();
      const importedListIds = new Set();
      for (const list of payload.lists) {
        if (importedListIds.has(list.id)) throw new Error("The backup contains duplicate list IDs.");
        importedListIds.add(list.id);
      }
      for (const task of payload.tasks) {
        if (importedTaskIds.has(task.id)) throw new Error("The backup contains duplicate task IDs.");
        importedTaskIds.add(task.id);
        if (task.listId && !importedListIds.has(task.listId) && !existingListIds.has(task.listId)) {
          throw new Error("The backup contains a task assigned to a missing list.");
        }
      }
      const newTasks = payload.tasks.filter((task) => !existingTaskIds.has(task.id));
      const newLists = payload.lists.filter((list) => !existingListIds.has(list.id));
      if (!newTasks.length && !newLists.length) {
        showToast("No new tasks or lists to import");
        return;
      }
      if (!window.confirm(`Import ${newTasks.length} tasks and ${newLists.length} lists? Existing matching IDs will be skipped.`)) return;
      const now = Date.now();
      const normalizedLists = newLists.map((list) => ({
        ...list,
        color: list.color || "sage",
        createdAt: list.createdAt || now,
        updatedAt: list.updatedAt || now,
      }));
      const normalizedTasks = newTasks.map((task) => ({
        ...task,
        description: task.description || "",
        dueDate: task.dueDate || "",
        dueTime: task.dueTime || "",
        priority: task.priority || "none",
        listId: task.listId || null,
        subtasks: (task.subtasks || []).map((subtask) => ({
          ...subtask,
          id: subtask.id || createId(),
          title: typeof subtask.title === "string" ? subtask.title : "",
          completed: Boolean(subtask.completed),
        })),
        recurrence: task.recurrence || null,
        createdAt: task.createdAt || now,
        updatedAt: task.updatedAt || now,
        completedAt: task.completedAt || null,
      }));
      const result = await runStorageAction("import the backup", () => database.transaction("rw", database.tasks, database.lists, async () => {
        await database.lists.bulkAdd(normalizedLists);
        await database.tasks.bulkAdd(normalizedTasks);
      }));
      if (result.ok) showToast(`Imported ${newTasks.length} tasks and ${newLists.length} lists`);
    } catch (error) {
      window.alert(error instanceof SyntaxError ? "The selected file is not valid JSON." : error.message);
    }
  };

  const clearAllData = async () => {
    const result = await runStorageAction("clear your data", () => database.transaction("rw", database.tasks, database.lists, database.preferences, async () => {
      await database.tasks.clear();
      await database.lists.clear();
      await database.preferences.clear();
      await database.preferences.put(DEFAULT_PREFERENCES);
    }));
    if (!result.ok) return false;
    setSelectedTaskId(null);
    setClearDataDialogOpen(false);
    showToast("Tasks and lists cleared");
    return true;
  };

  const handleQuickAdd = async ({ title, dueDate, priority, listId, input }) => {
    if (!title.trim()) return;
    const created = await addTask({
      title,
      dueDate,
      priority: priority || preferences.defaultPriority,
      listId: listId === "__inbox__" ? null : listId,
    });
    if (!created) return false;
    input.value = "";
    input.focus();
    showToast("Task added");
    return true;
  };

  const navTo = (id) => {
    setSettingsOpen(id === "settings");
    if (id !== "settings") setSection(id);
    setSelectedTaskId(null);
    setMobileMenuOpen(false);
  };

  const renderTaskRow = (task) => (
    <TaskRow
      key={task.id}
      task={task}
      list={listById.get(task.listId)}
      dateFormat={preferences.dateFormat}
      timeFormat={preferences.timeFormat}
      selected={task.id === selectedTaskId}
      onSelect={() => setSelectedTaskId(task.id)}
      onComplete={() => completeTask(task, !task.completed)}
      onDuplicate={() => duplicateTask(task)}
      onDelete={() => deleteTask(task)}
    />
  );

  return (
    <div className={`app-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
      <aside className={`sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark" aria-hidden="true"><Check size={18} strokeWidth={2.8} /></div>
          <span className="brand-name">daymark</span>
          <button className="icon-button sidebar-collapse" aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            {sidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <button className="quick-add-sidebar" onClick={() => quickAddRef.current?.focus()}>
          <Plus size={17} /><span>New task</span><kbd>N</kbd>
        </button>
        <nav className="primary-nav" aria-label="Main navigation">
          <span className="nav-caption">WORKSPACE</span>
          {SECTIONS.map(({ id, label, icon: Icon }) => {
            const count = id === "inbox"
              ? activeTasks.filter((task) => !task.listId).length
              : id === "today"
                ? todayTasks.length + overdueCount - todayTasks.filter(taskIsOverdue).length
                : id === "completed"
                  ? tasks.filter((task) => task.completed).length
                  : null;
            return (
              <button key={id} className={`nav-item ${!settingsOpen && section === id ? "active" : ""}`} onClick={() => navTo(id)}>
                <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
                {count > 0 && <span className="nav-count">{count}</span>}
              </button>
            );
          })}
        </nav>
        <div className="list-nav-heading">
          <span className="nav-caption">YOUR LISTS</span>
          <button className="icon-button tiny-button" aria-label="Create a list" onClick={() => setListDialog({ mode: "create" })}><Plus size={16} /></button>
        </div>
        <nav className="custom-list-nav" aria-label="Custom lists">
          {lists.map((item) => (
            <div className="custom-list-row" key={item.id}>
              <button className={`nav-item ${section === `list:${item.id}` ? "active" : ""}`} onClick={() => navTo(`list:${item.id}`)}>
                <span className={`list-dot ${item.color || "sage"}`} /><span className="list-label">{item.name}</span>
                <span className="nav-count">{activeTasks.filter((task) => task.listId === item.id).length || ""}</span>
              </button>
              <button className="icon-button tiny-button list-edit-button" aria-label={`Edit ${item.name}`} onClick={() => setListDialog({ mode: "edit", list: item })}>···</button>
            </div>
          ))}
          {lists.length === 0 && <p className="no-lists">Your lists will appear here.</p>}
        </nav>
        <div className="sidebar-bottom">
          <div className={`connection-status ${online ? "" : "offline"}`}>
            {online ? <Cloud size={15} /> : <CloudOff size={15} />}
            <span>{online ? "Ready to focus" : "Working offline"}</span>
          </div>
          <button className={`nav-item settings-link ${settingsOpen ? "active" : ""}`} onClick={() => navTo("settings")}>
            <Settings size={18} strokeWidth={1.8} /><span>Settings</span>
          </button>
          <div className="sidebar-footer">A little more room for what matters.</div>
        </div>
      </aside>

      <main className="workspace">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label="Open navigation" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-separator">/</span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <label className="search-field">
              <Search size={16} />
              <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search tasks" aria-label="Search tasks" />
              <kbd>⌘ K</kbd>
            </label>
            <button className="icon-button theme-toggle" aria-label="Toggle light and dark theme" onClick={toggleTheme}>
              {preferences.theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>

        <div className={`workspace-grid ${selectedTask && !settingsOpen ? "has-details" : ""}`}>
          <section className="main-pane">
            {settingsOpen ? (
              <SettingsPage
                preferences={preferences}
                onPreferenceChange={updatePreferences}
                onExport={exportData}
                onImport={() => importRef.current?.click()}
                onClear={() => setClearDataDialogOpen(true)}
                importRef={importRef}
                onImportFile={importData}
              />
            ) : (
              <>
                <div className="page-heading">
                  <div>
                    <p className="eyebrow">{section === "today" ? dateHeading() : section === "upcoming" ? "PLAN AHEAD" : section === "completed" ? "YOUR ACCOMPLISHMENTS" : "YOUR SPACE"}</p>
                    <h1>{pageTitle}</h1>
                    <p className="page-description">{descriptionFor(section, activeTasks.length, overdueCount)}</p>
                  </div>
                  {section === "today" && (
                    <div className="daily-progress" aria-label={`${completedToday} tasks completed today`}>
                      <div className="progress-ring"><span>{Math.min(100, Math.round((completedToday / Math.max(1, completedToday + todayTasks.length)) * 100))}%</span></div>
                      <div><strong>{completedToday} done today</strong><span>{todayTasks.length} left on your list</span></div>
                    </div>
                  )}
                </div>

                {section !== "completed" && (
                  <QuickAdd
                    onSubmit={handleQuickAdd}
                    inputRef={quickAddRef}
                    lists={lists}
                    defaultPriority={preferences.defaultPriority}
                    currentListId={section.startsWith("list:") ? section.slice(5) : null}
                  />
                )}

                {section === "today" && overdueCount > 0 && (
                  <div className="attention-note"><Clock3 size={15} /> {overdueCount} overdue {overdueCount === 1 ? "task needs" : "tasks need"} a moment of attention</div>
                )}

                <div className="list-toolbar">
                  <div className="task-count">{visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"}{query || priorityFilter !== "all" || dueFilter !== "all" ? <button className="clear-filters" onClick={() => { setQuery(""); setPriorityFilter("all"); setDueFilter("all"); }}>Clear filters</button> : null}</div>
                  <div className="toolbar-controls">
                    <label className="compact-select"><SlidersHorizontal size={14} /><select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)}><option value="all">Priority</option>{PRIORITIES.map((value) => <option key={value} value={value}>{capitalize(value)}</option>)}</select></label>
                    <label className="compact-select due-filter"><CalendarDays size={14} /><select aria-label="Filter by due date" value={dueFilter} onChange={(event) => setDueFilter(event.target.value)}><option value="all">Due date</option><option value="overdue">Overdue</option><option value="today">Today</option><option value="upcoming">Upcoming</option><option value="none">No date</option></select></label>
                    <label className="compact-select"><ArrowDownUp size={14} /><select aria-label="Sort tasks" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="due">Due date</option><option value="priority">Priority</option><option value="created">Created</option><option value="updated">Recently updated</option><option value="alphabetical">Alphabetical</option></select></label>
                  </div>
                </div>

                {visibleTasks.length ? (
                  section === "upcoming" ? (
                    <div className="upcoming-groups">
                      {upcomingGroups.map(([dueDate, group]) => (
                        <section className="upcoming-day-group" key={dueDate}>
                          <h2>{formatGroupDate(dueDate)}</h2>
                          <div className="task-list" role="list" aria-label={`Tasks due ${formatGroupDate(dueDate)}`}>
                            {group.map(renderTaskRow)}
                          </div>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <div className="task-list" role="list" aria-label={`${pageTitle} tasks`}>
                      {visibleTasks.map(renderTaskRow)}
                    </div>
                  )
                ) : (
                  <EmptyState section={section} hasQuery={Boolean(query || priorityFilter !== "all" || dueFilter !== "all")} onAdd={() => quickAddRef.current?.focus()} />
                )}

                {section === "today" && completedToday > 0 && (
                  <>
                    <div className="recent-completion">
                      <span><Sparkles size={15} /> You’ve completed {completedToday} {completedToday === 1 ? "task" : "tasks"} today. Nice work.</span>
                      <button onClick={() => navTo("completed")}>See completed</button>
                    </div>
                    <div className="recent-completed-list" aria-label="Recently completed today">
                      {completedTodayTasks.slice(0, 3).map((task) => (
                        <button key={task.id} onClick={() => { setSection("completed"); setSelectedTaskId(task.id); }}>
                          <span><Check size={12} /></span>{task.title}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </section>

          {selectedTask && !settingsOpen && (
            <TaskDetails
              key={selectedTask.id}
              task={selectedTask}
              lists={lists}
              dateFormat={preferences.dateFormat}
              onClose={() => setSelectedTaskId(null)}
              onPatch={(patch) => patchTask(selectedTask.id, patch)}
              onDelete={() => deleteTask(selectedTask)}
              onDuplicate={() => duplicateTask(selectedTask)}
              onComplete={() => completeTask(selectedTask)}
            />
          )}
        </div>
      </main>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {[SECTIONS[1], SECTIONS[0], SECTIONS[2], SECTIONS[3], { id: "settings", label: "Settings", icon: Settings }].map(({ id, label, icon: Icon }) => (
          <button key={id} className={(settingsOpen ? id === "settings" : section === id) ? "active" : ""} onClick={() => navTo(id)}>
            <Icon size={19} /><span>{label}</span>
          </button>
        ))}
      </nav>

      {mobileMenuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileMenuOpen(false)} />}
      {listDialog && <ListDialog dialog={listDialog} lists={lists} onClose={() => setListDialog(null)} onSave={createList} onDelete={deleteList} />}
      {clearDataDialogOpen && <ClearDataDialog onClose={() => setClearDataDialogOpen(false)} onConfirm={clearAllData} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.message}</span>
          {toast.action && <button onClick={async () => { await toast.action(); setToast(null); }}>{toast.actionLabel}</button>}
          <button className="toast-close" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={15} /></button>
        </div>
      )}
      {waitingWorker && (
        <div className="toast update-toast" role="status">
          <span>A daymark update is ready.</span>
          <button onClick={() => {
            reloadAfterUpdate.current = true;
            waitingWorker.postMessage({ type: "SKIP_WAITING" });
          }}>Refresh</button>
          <button className="toast-close" aria-label="Dismiss update notice" onClick={() => setWaitingWorker(null)}><X size={15} /></button>
        </div>
      )}
    </div>
  );
}

function QuickAdd({ onSubmit, inputRef, lists, defaultPriority, currentListId }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState(defaultPriority);
  const [listId, setListId] = useState(currentListId || "__inbox__");

  useEffect(() => {
    setListId(currentListId || "__inbox__");
  }, [currentListId]);

  return (
    <form className={`quick-add ${detailsOpen ? "expanded" : ""}`} onSubmit={async (event) => {
      event.preventDefault();
      const field = event.currentTarget.elements.namedItem("task-title");
      const parsed = parseQuickAdd(field.value.trim());
      if (!parsed.title) return;
      const created = await onSubmit({
        title: parsed.title,
        dueDate: dueDate || parsed.dueDate,
        priority,
        listId,
        input: field,
      });
      if (created === false) return;
      setDueDate("");
      setPriority(defaultPriority);
      setListId(currentListId || "__inbox__");
      setDetailsOpen(false);
    }}>
      <div className="quick-add-main">
        <Plus size={19} />
        <input ref={inputRef} name="task-title" placeholder="Add a task... (try “Buy groceries tomorrow”)" aria-label="Task title" />
        <button type="button" className={`quick-more ${detailsOpen ? "selected" : ""}`} aria-label="Show task options" onClick={() => setDetailsOpen(!detailsOpen)}><ChevronDown size={16} /></button>
        <button type="submit" className="quick-add-submit">Add task <kbd>↵</kbd></button>
      </div>
      {detailsOpen && (
        <div className="quick-add-options">
          <label><CalendarDays size={15} /><input type="date" aria-label="Task due date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /></label>
          <label><span className="option-label">Priority</span><select aria-label="Task priority" value={priority} onChange={(event) => setPriority(event.target.value)}>{PRIORITIES.map((value) => <option key={value} value={value}>{capitalize(value)}</option>)}</select></label>
          <label><List size={15} /><select aria-label="Assign to list" value={listId} onChange={(event) => setListId(event.target.value)}><option value="__inbox__">Inbox</option>{lists.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        </div>
      )}
    </form>
  );
}

function TaskRow({ task, list, dateFormat, timeFormat, selected, onSelect, onComplete, onDuplicate, onDelete }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const subtasks = task.subtasks || [];
  const completedSubtasks = subtasks.filter((item) => item.completed).length;
  return (
    <article className={`task-row ${selected ? "selected" : ""} ${taskIsOverdue(task) ? "overdue" : ""}`} role="listitem">
      <button className={`task-check ${task.completed ? "checked" : ""}`} aria-label={task.completed ? "Reopen task" : "Complete task"} onClick={onComplete}>
        {task.completed ? <Check size={14} strokeWidth={2.5} /> : <span />}
      </button>
      <button className="task-main" onClick={onSelect}>
        <span className={`task-title ${task.completed ? "completed" : ""}`}>{task.title}</span>
        <span className="task-meta">
          {task.dueDate && <span className={`task-due ${taskIsOverdue(task) ? "late" : ""}`}><CalendarDays size={13} />{formatDate(task.dueDate, dateFormat)}{task.dueTime ? ` · ${formatTime(task.dueTime, timeFormat)}` : ""}</span>}
          {task.priority && task.priority !== "none" && <span className={`priority-mark ${task.priority}`}><i />{capitalize(task.priority)}</span>}
          {list && <span className="task-list-name"><span className={`list-dot ${list.color || "sage"}`} />{list.name}</span>}
          {subtasks.length > 0 && <span className="subtask-count"><ListChecks size={13} />{completedSubtasks}/{subtasks.length}</span>}
        </span>
      </button>
      <div className="task-row-actions">
        <button className="icon-button open-task" aria-label={`Open ${task.title}`} onClick={onSelect}><ChevronDown size={15} /></button>
        <button className="icon-button more-task" aria-label="Task actions" onClick={() => setMenuOpen(!menuOpen)}><span>···</span></button>
        {menuOpen && (
          <div className="task-menu">
            <button onClick={() => { onDuplicate(); setMenuOpen(false); }}><Copy size={14} />Duplicate</button>
            <button className="danger-action" onClick={() => { onDelete(); setMenuOpen(false); }}><Trash2 size={14} />Delete</button>
          </div>
        )}
      </div>
    </article>
  );
}

function TaskDetails({ task, lists, dateFormat, onClose, onPatch, onDelete, onDuplicate, onComplete }) {
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const updateSubtask = (id, patch) => onPatch({ subtasks: task.subtasks.map((item) => item.id === id ? { ...item, ...patch } : item) });
  const addSubtask = (event) => {
    event.preventDefault();
    const title = subtaskTitle.trim();
    if (!title) return;
    onPatch({ subtasks: [...(task.subtasks || []), { id: createId(), title, completed: false }] });
    setSubtaskTitle("");
  };
  const subtasks = task.subtasks || [];
  const recurrence = task.recurrence || { frequency: "none", interval: 1, unit: "week" };
  const setRecurrenceFrequency = (frequency) => {
    if (frequency === "none") {
      onPatch({ recurrence: null });
      return;
    }
    const nextRecurrence = { ...recurrence, frequency };
    if (
      task.dueDate &&
      !nextRecurrence.dayOfMonth &&
      (frequency === "monthly" || (frequency === "custom" && nextRecurrence.unit === "month"))
    ) {
      nextRecurrence.dayOfMonth = Number(task.dueDate.slice(-2));
    }
    onPatch({ recurrence: nextRecurrence });
  };
  const setRecurrenceUnit = (unit) => {
    const nextRecurrence = { ...recurrence, unit };
    if (unit === "month" && task.dueDate && !nextRecurrence.dayOfMonth) {
      nextRecurrence.dayOfMonth = Number(task.dueDate.slice(-2));
    }
    onPatch({ recurrence: nextRecurrence });
  };

  return (
    <aside className="details-panel" aria-label="Task details">
      <div className="details-topbar">
        <span className="details-label"><ListChecks size={15} /> TASK DETAILS</span>
        <button className="icon-button" aria-label="Close task details" onClick={onClose}><X size={18} /></button>
      </div>
      <div className="details-scroll">
        <label className="detail-title-label" htmlFor="detail-title">Task name</label>
        <textarea id="detail-title" className="detail-title" rows={2} value={task.title} onChange={(event) => onPatch({ title: event.target.value })} />
        <label className="field-label" htmlFor="detail-description">Notes</label>
        <textarea id="detail-description" className="detail-notes" rows={4} value={task.description || ""} placeholder="Add a little more context..." onChange={(event) => onPatch({ description: event.target.value })} />

        <div className="detail-field-grid">
          <label className="detail-field"><span><CalendarDays size={15} />Due date</span><input type="date" value={task.dueDate || ""} onChange={(event) => onPatch({ dueDate: event.target.value })} /></label>
          <label className="detail-field"><span><Clock3 size={15} />Time</span><input type="time" value={task.dueTime || ""} onChange={(event) => onPatch({ dueTime: event.target.value })} /></label>
        </div>
        {task.dueDate && <p className={taskIsOverdue(task) ? "detail-overdue" : "detail-date-hint"}>{taskIsOverdue(task) ? "This task is overdue" : `Due ${formatDate(task.dueDate, dateFormat)}`}</p>}

        <label className="detail-field full-field"><span><Sparkles size={15} />Priority</span><select value={task.priority || "none"} onChange={(event) => onPatch({ priority: event.target.value })}>{PRIORITIES.map((value) => <option key={value} value={value}>{capitalize(value)}</option>)}</select></label>
        <label className="detail-field full-field"><span><List size={15} />List</span><select value={task.listId || ""} onChange={(event) => onPatch({ listId: event.target.value || null })}><option value="">Inbox</option>{lists.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>

        <section className="subtasks-section">
          <div className="subtasks-heading"><div><strong>Subtasks</strong><span>{subtasks.filter((item) => item.completed).length} of {subtasks.length} complete</span></div><div className="subtask-progress"><i style={{ width: `${subtasks.length ? (subtasks.filter((item) => item.completed).length / subtasks.length) * 100 : 0}%` }} /></div></div>
          {subtasks.map((item) => (
            <div className="subtask-row" key={item.id}>
              <button className={`subtask-check ${item.completed ? "checked" : ""}`} aria-label={item.completed ? "Reopen subtask" : "Complete subtask"} onClick={() => updateSubtask(item.id, { completed: !item.completed })}>{item.completed && <Check size={12} />}</button>
              <input value={item.title} aria-label="Subtask title" className={item.completed ? "completed" : ""} onChange={(event) => updateSubtask(item.id, { title: event.target.value })} />
              <button className="icon-button tiny-button" aria-label="Delete subtask" onClick={() => onPatch({ subtasks: subtasks.filter((subtask) => subtask.id !== item.id) })}><X size={14} /></button>
            </div>
          ))}
          <form className="subtask-add" onSubmit={addSubtask}><Plus size={15} /><input value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} placeholder="Add a subtask" aria-label="New subtask" /><button type="submit" disabled={!subtaskTitle.trim()}>Add</button></form>
        </section>

        <label className="detail-field full-field recurrence-field"><span><Clock3 size={15} />Repeat</span><select value={recurrence.frequency} onChange={(event) => setRecurrenceFrequency(event.target.value)}><option value="none">Does not repeat</option><option value="daily">Every day</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="custom">Custom interval</option></select></label>
        {recurrence.frequency === "custom" && (
          <div className="custom-recurrence">
            <span>Every</span>
            <input aria-label="Repeat interval" type="number" min="1" max="365" value={recurrence.interval || 1} onChange={(event) => onPatch({ recurrence: { ...recurrence, interval: Math.min(365, Math.max(1, Number(event.target.value))) } })} />
            <select aria-label="Repeat unit" value={recurrence.unit || "week"} onChange={(event) => setRecurrenceUnit(event.target.value)}><option value="day">day(s)</option><option value="week">week(s)</option><option value="month">month(s)</option></select>
          </div>
        )}
        <div className="task-history"><span>Created {new Date(task.createdAt).toLocaleDateString()}</span><span>Updated {new Date(task.updatedAt).toLocaleDateString()}</span></div>
      </div>
      <div className="details-actions">
        <button className="button-secondary" onClick={onDuplicate}><Copy size={15} />Duplicate</button>
        <button className="button-secondary danger-action" onClick={onDelete}><Trash2 size={15} />Delete</button>
        {!task.completed && <button className="button-primary" onClick={onComplete}><Check size={16} />Complete task</button>}
      </div>
    </aside>
  );
}

function SettingsPage({ preferences, onPreferenceChange, onExport, onImport, onClear, importRef, onImportFile }) {
  return (
    <div className="settings-page">
      <div className="page-heading settings-heading"><div><p className="eyebrow">MAKE IT YOURS</p><h1>Settings</h1><p className="page-description">A few thoughtful choices to make this space feel like yours.</p></div></div>
      <section className="settings-section">
        <div className="settings-section-heading"><div><h2>Appearance</h2><p>Choose how daymark looks across your devices.</p></div></div>
        <div className="theme-choices">
          {[{ id: "light", label: "Light", icon: Sun }, { id: "dark", label: "Dark", icon: Moon }, { id: "system", label: "System", icon: Settings }].map(({ id, label, icon: Icon }) => (
            <button key={id} className={`theme-choice ${preferences.theme === id ? "selected" : ""}`} onClick={() => onPreferenceChange({ theme: id })}><Icon size={18} /><span>{label}</span>{preferences.theme === id && <Check size={15} />}</button>
          ))}
        </div>
      </section>
      <section className="settings-section">
        <div className="settings-section-heading"><div><h2>Preferences</h2><p>Small defaults that make daily planning easier.</p></div></div>
        <label className="setting-row"><span><strong>Week starts on</strong><small>Used when planning your week.</small></span><select value={preferences.startOfWeek} onChange={(event) => onPreferenceChange({ startOfWeek: Number(event.target.value) })}><option value={1}>Monday</option><option value={0}>Sunday</option></select></label>
        <label className="setting-row"><span><strong>Date format</strong><small>Choose how dates appear in your task list.</small></span><select value={preferences.dateFormat} onChange={(event) => onPreferenceChange({ dateFormat: event.target.value })}><option value="locale">Jan 12</option><option value="iso">2026-01-12</option></select></label>
        <label className="setting-row"><span><strong>Time format</strong><small>Choose 12-hour or 24-hour task times.</small></span><select value={preferences.timeFormat} onChange={(event) => onPreferenceChange({ timeFormat: event.target.value })}><option value="12h">12-hour</option><option value="24h">24-hour</option></select></label>
        <label className="setting-row"><span><strong>Default task priority</strong><small>Applied to new tasks unless changed.</small></span><select value={preferences.defaultPriority} onChange={(event) => onPreferenceChange({ defaultPriority: event.target.value })}>{PRIORITIES.map((value) => <option key={value} value={value}>{capitalize(value)}</option>)}</select></label>
        <label className="setting-row"><span><strong>Keep completed tasks in place</strong><small>Completed tasks stay visible in their list.</small></span><input type="checkbox" checked={preferences.keepCompletedVisible} onChange={(event) => onPreferenceChange({ keepCompletedVisible: event.target.checked })} /></label>
      </section>
      <section className="settings-section data-section">
        <div className="settings-section-heading"><div><h2>Your data</h2><p>Your tasks are stored on this device. They are not synced to a cloud account.</p></div></div>
        <div className="data-actions"><button className="button-secondary" onClick={onExport}><Download size={15} />Export backup</button><button className="button-secondary" onClick={onImport}><Upload size={15} />Import backup</button><button className="button-secondary danger-action" onClick={onClear}><Trash2 size={15} />Clear all data</button></div>
        <input ref={importRef} className="visually-hidden" type="file" accept="application/json,.json" onChange={async (event) => { const file = event.target.files?.[0]; if (file) await onImportFile(file); event.target.value = ""; }} />
      </section>
      <div className="keyboard-hint"><strong>Keyboard shortcuts</strong><span><kbd>N</kbd> New task</span><span><kbd>/</kbd> Search</span><span><kbd>⌘ K</kbd> Search</span><span><kbd>Esc</kbd> Close panel</span></div>
    </div>
  );
}

function ClearDataDialog({ onClose, onConfirm }) {
  const [clearing, setClearing] = useState(false);

  const confirmClear = async () => {
    setClearing(true);
    const cleared = await onConfirm();
    if (!cleared) setClearing(false);
  };

  return (
    <div
      className="dialog-scrim"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !clearing) onClose();
      }}
    >
      <section
        className="modal-card clear-data-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="clear-data-title"
        aria-describedby="clear-data-description"
      >
        <div className="modal-heading">
          <div className="clear-data-icon"><Trash2 size={18} /></div>
          <button className="icon-button" aria-label="Close dialog" disabled={clearing} onClick={onClose}><X size={18} /></button>
        </div>
        <h2 id="clear-data-title">Clear all your data?</h2>
        <p id="clear-data-description" className="clear-data-description">
          This permanently removes every task and list from this device and resets your preferences. This action cannot be undone.
        </p>
        <div className="clear-data-actions">
          <button className="button-secondary" autoFocus disabled={clearing} onClick={onClose}>Cancel</button>
          <button className="button-primary danger-button" disabled={clearing} onClick={confirmClear}>
            {clearing ? "Clearing…" : "Clear all data"}
          </button>
        </div>
      </section>
    </div>
  );
}

function ListDialog({ dialog, lists, onClose, onSave, onDelete }) {
  const [name, setName] = useState(dialog.list?.name || "");
  const [color, setColor] = useState(dialog.list?.color || "sage");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const existing = lists.some((item) => item.name.toLowerCase() === name.trim().toLowerCase() && item.id !== dialog.list?.id);
  return (
    <div className="dialog-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="list-dialog-title">
        <div className="modal-heading"><div><h2 id="list-dialog-title">{dialog.mode === "edit" ? "Edit list" : "Create a list"}</h2><p>Give this space a name and a little color.</p></div><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></div>
        {confirmDelete ? (
          <div className="delete-list-confirm">
            <p>What would you like to do with the tasks in <strong>{dialog.list.name}</strong>?</p>
            <button className="button-secondary" onClick={() => onDelete(dialog.list, "move")}>Move tasks to Inbox</button>
            <button className="button-secondary danger-action" onClick={() => onDelete(dialog.list, "delete")}>Delete list and its tasks</button>
            <button className="text-button" onClick={() => setConfirmDelete(false)}>Go back</button>
          </div>
        ) : (
          <form onSubmit={(event) => { event.preventDefault(); if (!existing) onSave({ name, color, id: dialog.list?.id }); }}>
            <label className="modal-field">List name<input autoFocus value={name} onChange={(event) => setName(event.target.value)} maxLength={40} placeholder="e.g. Personal" required /></label>
            {existing && <p className="form-error">A list with this name already exists.</p>}
            <div className="modal-field"><span className="modal-label">Color</span><div className="color-choices">{COLORS.map((item) => <button key={item} type="button" className={`color-choice ${item} ${color === item ? "selected" : ""}`} aria-label={`${item} color`} aria-pressed={color === item} onClick={() => setColor(item)} />)}</div></div>
            <div className="modal-actions">{dialog.mode === "edit" && <button type="button" className="button-secondary danger-action" onClick={() => setConfirmDelete(true)}><Trash2 size={15} />Delete list</button>}<span /><button type="button" className="button-secondary" onClick={onClose}>Cancel</button><button className="button-primary" type="submit" disabled={!name.trim() || existing}>{dialog.mode === "edit" ? "Save changes" : "Create list"}</button></div>
          </form>
        )}
      </section>
    </div>
  );
}

function EmptyState({ section, hasQuery, onAdd }) {
  const completed = section === "completed";
  return (
    <div className="empty-state">
      <div className="empty-icon">{hasQuery ? <Search size={21} /> : completed ? <CheckCircle2 size={21} /> : <ListChecks size={21} />}</div>
      <h2>{hasQuery ? "No tasks match" : completed ? "Nothing completed just yet" : "A little breathing room"}</h2>
      <p>{hasQuery ? "Try changing your search or clearing the filters." : completed ? "When you finish a task, it will find a home here." : "Add a task when you're ready. Your list can wait."}</p>
      {!completed && !hasQuery && <button className="text-button" onClick={onAdd}><Plus size={15} />Add your first task</button>}
    </div>
  );
}

function dateHeading() {
  return new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase();
}

function formatGroupDate(value) {
  const date = new Date(`${value}T12:00:00`);
  return new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(date);
}

function descriptionFor(section, activeCount, overdueCount) {
  if (section === "today") return "A clear view of what matters today.";
  if (section === "upcoming") return "A gentle look at what's coming next.";
  if (section === "inbox") return "A home for ideas before they find their place.";
  if (section === "completed") return "Every small finish is worth noticing.";
  if (section === "all") return `${activeCount} active ${activeCount === 1 ? "task" : "tasks"}${overdueCount ? ` · ${overdueCount} overdue` : ""}.`;
  return "Keep everything for this list together.";
}

function capitalize(value) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default App;
