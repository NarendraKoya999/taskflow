import type { Task, Status, Priority } from "./types";

export const MAX_TASKS = 30;
export const MAX_TITLE_LENGTH = 100;
export const PRIORITIES: readonly Priority[] = ["Low", "Medium", "High"];
export const COLUMNS: readonly { id: Status; label: string }[] = [
  { id: "todo", label: "To do" },
  { id: "in-progress", label: "In progress" },
  { id: "done", label: "Done" },
];

export const INITIAL_TASKS: readonly Task[] = [
  { id: 1, title: "Research audience", status: "todo", priority: "High" },
  { id: 2, title: "Plan launch", status: "todo", priority: "Medium" },
  { id: 3, title: "Design landing page", status: "in-progress", priority: "High" },
  { id: 4, title: "Build prototype", status: "in-progress", priority: "Medium" },
  { id: 5, title: "Define scope", status: "done", priority: "Medium" },
  { id: 6, title: "Set up workspace", status: "done", priority: "Low" },
];
