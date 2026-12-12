import { Badge } from "@/components/ui/badge";
import { TaskCard } from "./task-card";
import type { Task, Status } from "../types";

export function KanbanColumn({ id, label, tasks, onMove, onDelete }: { id: Status; label: string; tasks: Task[]; onMove: (id: number, status: Status) => void; onDelete: (id: number) => void }) {
  return <section aria-labelledby={"kanban-column-" + id} className="min-w-0 rounded-xl bg-slate-100 p-3">
    <div className="mb-3 flex items-center justify-between gap-2"><h4 id={"kanban-column-" + id} className="text-sm font-bold">{label}</h4><Badge tone={id === "done" ? "success" : id === "in-progress" ? "accent" : "neutral"}>{tasks.length}</Badge></div>
    {tasks.length ? <ul className="space-y-3">{tasks.map(task => <TaskCard key={task.id} task={task} onMove={onMove} onDelete={onDelete}/>)}</ul> : <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">No tasks</p>}
  </section>;
}
