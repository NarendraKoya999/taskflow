export function BoardStats({ total, inProgress, completed, progress }: { total: number; inProgress: number; completed: number; progress: number }) {
  return <div className="mt-5 space-y-4">
    <dl className="grid grid-cols-3 gap-2 sm:gap-4">
      {[["Total tasks", total], ["In progress", inProgress], ["Completed", completed]].map(([label, count]) =>
        <div key={label} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
          <dt className="text-xs font-medium text-slate-600 sm:text-sm">{label}</dt>
          <dd className="mt-1 text-2xl font-bold tabular-nums text-slate-900">{count}</dd>
        </div>
      )}
    </dl>
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between gap-3">
        <label htmlFor="kanban-progress" className="text-sm font-bold">Project progress</label>
        <span className="font-bold tabular-nums text-teal-800">{progress}%</span>
      </div>
      <progress id="kanban-progress" value={progress} max={100} className="mt-3 block h-3 w-full overflow-hidden rounded-full accent-teal-700"/>
      <p className="mt-2 text-xs text-slate-600">{completed} of {total} tasks completed</p>
    </div>
  </div>;
}
