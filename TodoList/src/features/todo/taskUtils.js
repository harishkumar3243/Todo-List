export const dateKey = (date = new Date()) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const isValidDateKey = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && dateKey(date) === value;
};

export const nextOccurrence = (dateValue, recurrence, afterDate = dateKey()) => {
  const date = dateValue ? new Date(`${dateValue}T12:00:00`) : new Date();
  const interval = Math.max(1, Number(recurrence.interval) || 1);

  const advance = () => {
    if (recurrence.frequency === "daily") date.setDate(date.getDate() + 1);
    if (recurrence.frequency === "weekly") date.setDate(date.getDate() + 7);
    if (recurrence.frequency === "monthly") {
      advanceMonth(date, 1, recurrence.dayOfMonth);
    }
    if (recurrence.frequency === "custom") {
      const unit = recurrence.unit || "day";
      if (unit === "day") date.setDate(date.getDate() + interval);
      if (unit === "week") date.setDate(date.getDate() + interval * 7);
      if (unit === "month") advanceMonth(date, interval, recurrence.dayOfMonth);
    }
  };

  do {
    advance();
  } while (dateKey(date) <= afterDate);
  return dateKey(date);
};

function advanceMonth(date, interval, dayOfMonth) {
  const day = dayOfMonth || date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + interval);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
}

export const parseQuickAdd = (value) => {
  const patterns = [
    { expression: /\b(today)\b/i, date: () => new Date() },
    {
      expression: /\b(tomorrow)\b/i,
      date: () => {
        const date = new Date();
        date.setDate(date.getDate() + 1);
        return date;
      },
    },
    {
      expression: /\bnext week\b/i,
      date: () => {
        const date = new Date();
        date.setDate(date.getDate() + 7);
        return date;
      },
    },
    {
      expression: /\bnext\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
      date: (match) => weekdayDate(match[1], true),
    },
    {
      expression: /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
      date: (match) => weekdayDate(match[1], false),
    },
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern.expression);
    if (match) {
      const dueDate = dateKey(pattern.date(match));
      const title = value.replace(pattern.expression, " ").replace(/\s+/g, " ").trim();
      if (title) return { title, dueDate };
    }
  }
  return { title: value.trim(), dueDate: "" };
};

function weekdayDate(dayName, forceNextWeek) {
  const weekdays = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
  const target = weekdays.indexOf(dayName.toLowerCase());
  const date = new Date();
  let days = (target - date.getDay() + 7) % 7;
  if (days === 0 || forceNextWeek) days += 7;
  date.setDate(date.getDate() + days);
  return date;
}

export const formatDate = (value, format = "locale") => {
  if (!value) return "";
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  if (format === "iso") return value;
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(date);
};

export const formatTime = (value, format = "12h") => {
  if (!value || format === "24h") return value;
  const date = new Date(`1970-01-01T${value}`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
};

export const taskIsOverdue = (task) => !task.completed && task.dueDate && task.dueDate < dateKey();
