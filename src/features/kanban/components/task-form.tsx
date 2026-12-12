"use client";

import { useState, type FormEvent } from "react";
import { Input, fieldClasses } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { MAX_TASKS, MAX_TITLE_LENGTH, PRIORITIES } from "../constants";
import type { Priority } from "../types";

export function TaskForm({ count, onAdd }: { count: number; onAdd: (title: string, priority: Priority) => void }) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<Priority>("Medium");
  const full = count >= MAX_TASKS;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = title.trim();
    if (!normalized || normalized.length > MAX_TITLE_LENGTH || full) return;
    onAdd(normalized, priority);
    setTitle("");
    setPriority("Medium");
  }
  return <form onSubmit={submit} className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
    <h4 className="font-bold">Add a sample task</h4>
    <p id="kanban-task-hint" className="mt-1 text-xs text-slate-600">Use fictional task names only. Maximum {MAX_TASKS} tasks and {MAX_TITLE_LENGTH} characters per title.</p>
    <div className="mt-3 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]">
      <div className="min-w-0"><label htmlFor="kanban-title" className="mb-2 block text-sm font-semibold">Task name</label><Input id="kanban-title" value={title} onChange={event => setTitle(event.target.value)} maxLength={MAX_TITLE_LENGTH} required disabled={full} aria-describedby="kanban-task-hint" placeholder="Plan a sample project"/></div>
      <div><label htmlFor="kanban-priority" className="mb-2 block text-sm font-semibold">Priority</label><select id="kanban-priority" className={fieldClasses + " min-h-11"} value={priority} disabled={full} onChange={event => { const next = PRIORITIES.find(item => item === event.target.value); if (next) setPriority(next); }}>{PRIORITIES.map(item => <option key={item}>{item}</option>)}</select></div>
      <Button type="submit" disabled={full || !title.trim()}>Add task</Button>
    </div>
    {full && <p className="mt-3 text-sm text-slate-700">Board limit reached. Delete a task or reset the board to add more.</p>}
  </form>;
}
