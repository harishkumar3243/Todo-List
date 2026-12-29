import Dexie from "dexie";

export const database = new Dexie("warm-todo");

database.version(1).stores({
  tasks: "id, completed, dueDate, priority, listId, createdAt, updatedAt",
  lists: "id, name, createdAt",
  preferences: "id",
});

export const createId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `todo-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export const DEFAULT_PREFERENCES = {
  id: "preferences",
  theme: "system",
  startOfWeek: 1,
  dateFormat: "locale",
  timeFormat: "12h",
  defaultPriority: "none",
  keepCompletedVisible: false,
};
