"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fieldClasses } from "@/components/ui/input";
import { COLUMNS } from "../constants";
import type { Task, Status } from "../types";

export function TaskCard({ task, onMove, onDelete }: { task: Task; onMove: (id: number, status: Status) => void; onDelete: (id: number) => void }) {
  return <li className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
    <p className="break-words text-sm font-semibold text-slate-900">{task.title}</p>
    <Badge className="mt-2" tone={task.priority === "High" ? "error" : task.priority === "Low" ? "success" : "neutral"}>{task.priority} priority</Badge>
    <label htmlFor={"kanban-status-" + task.id} className="mt-4 block text-xs font-semibold text-slate-700">Move task<span className="sr-only">: {task.title}</span></label>
    <select id={"kanban-status-" + task.id} className={fieldClasses + " mt-1 min-h-11 text-sm"} value={task.status} onChange={event => { const column = COLUMNS.find(item => item.id === event.target.value); if (column) onMove(task.id, column.id); }}>
      {COLUMNS.map(column => <option key={column.id} value={column.id}>{column.label}</option>)}
    </select>
    <Button variant="ghost" className="mt-2 w-full px-2 text-red-700 hover:bg-red-50" aria-label={"Delete task: " + task.title} onClick={() => onDelete(task.id)}>Delete</Button>
  </li>;
}
