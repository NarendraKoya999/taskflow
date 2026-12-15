"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COLUMNS } from "../constants";
import { useKanban } from "../hooks/use-kanban";
import type { Status } from "../types";
import { BoardStats } from "./board-stats";
import { TaskForm } from "./task-form";
import { KanbanColumn } from "./kanban-column";

export function KanbanBoard() {
  const board = useKanban();
  const [formVersion, setFormVersion] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const movedTask = useRef<number | null>(null);
  // Restore focus in the commit that moves the card, before another keypress.
  useLayoutEffect(() => {
    const id = movedTask.current;
    if (id === null) return;
    movedTask.current = null;
    document.getElementById("kanban-status-" + id)?.focus();
  }, [board.tasks]);
  function move(id: number, status: Status) {
    movedTask.current = id;
    board.move(id, status);
  }
  function remove(id: number) {
    board.remove(id);
    heading.current?.focus();
  }
  return <Card className="bg-slate-50 p-3 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-600">Interactive sample workspace</p><h3 ref={heading} tabIndex={-1} className="mt-1 text-xl font-bold text-slate-900">Product launch</h3></div>
      <div className="flex flex-wrap items-center gap-2"><Badge tone="accent">Local demo</Badge><Button variant="secondary" onClick={() => { board.reset(); setFormVersion(version => version + 1); }}>Reset board</Button></div>
    </div>
    <BoardStats total={board.tasks.length} inProgress={board.inProgress} completed={board.completed} progress={board.progress}/>
    <TaskForm key={formVersion} count={board.tasks.length} onAdd={board.add}/>
    <p role="status" className="mt-3 min-h-5 text-sm text-slate-700">{board.notice}</p>
    <div className="mt-2 grid gap-3 md:grid-cols-3">{COLUMNS.map(column => <KanbanColumn key={column.id} id={column.id} label={column.label} tasks={board.tasks.filter(task => task.status === column.id)} onMove={move} onDelete={remove}/>)}</div>
    <p className="mt-4 text-sm text-slate-600">Changes are temporary and reset on page reload. No task data is sent to a server or saved in Supabase.</p>
  </Card>;
}
