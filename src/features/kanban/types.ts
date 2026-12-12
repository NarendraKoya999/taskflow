export type Status = "todo" | "in-progress" | "done";
export type Priority = "Low" | "Medium" | "High";
export type Task = { id: number; title: string; status: Status; priority: Priority };
