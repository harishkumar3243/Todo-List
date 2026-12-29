import test from "node:test";
import assert from "node:assert/strict";
import {
  dateKey,
  isValidDateKey,
  nextOccurrence,
  parseQuickAdd,
  taskIsOverdue,
} from "./taskUtils.js";

test("quick add extracts unambiguous relative dates from titles", () => {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  assert.deepEqual(parseQuickAdd("Buy groceries tomorrow"), {
    title: "Buy groceries",
    dueDate: dateKey(tomorrow),
  });

  const nextMonday = parseQuickAdd("Call client next Monday");
  assert.equal(nextMonday.title, "Call client");
  assert.equal(isValidDateKey(nextMonday.dueDate), true);

  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);
  assert.deepEqual(parseQuickAdd("Review proposal next week"), {
    title: "Review proposal",
    dueDate: dateKey(nextWeek),
  });
});

test("quick add leaves unsupported date wording in the title", () => {
  assert.deepEqual(parseQuickAdd("Maybe plan it someday"), {
    title: "Maybe plan it someday",
    dueDate: "",
  });
});

test("recurrence advances by interval and clamps month-end dates", () => {
  assert.equal(nextOccurrence("2024-02-28", { frequency: "daily" }, "2024-02-28"), "2024-02-29");
  assert.equal(nextOccurrence("2024-02-28", { frequency: "weekly" }, "2024-02-28"), "2024-03-06");
  assert.equal(nextOccurrence("2024-01-31", { frequency: "monthly", dayOfMonth: 31 }, "2024-01-31"), "2024-02-29");
  assert.equal(nextOccurrence("2024-01-31", { frequency: "monthly", dayOfMonth: 31 }, "2024-03-01"), "2024-03-31");
  assert.equal(nextOccurrence("2024-01-31", { frequency: "custom", interval: 2, unit: "month", dayOfMonth: 31 }, "2024-01-31"), "2024-03-31");
});

test("date validation rejects impossible calendar dates", () => {
  assert.equal(isValidDateKey("2024-02-29"), true);
  assert.equal(isValidDateKey("2023-02-29"), false);
  assert.equal(isValidDateKey("2024-13-01"), false);
});

test("completed tasks are not marked overdue", () => {
  assert.equal(taskIsOverdue({ dueDate: "2000-01-01", completed: false }), true);
  assert.equal(taskIsOverdue({ dueDate: "2000-01-01", completed: true }), false);
});
