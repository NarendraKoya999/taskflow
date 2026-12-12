import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const columns = [
  { title: "To do", tasks: ["Research audience", "Plan launch"], tone: "neutral" },
  { title: "In progress", tasks: ["Design landing page", "Build prototype"], tone: "accent" },
  { title: "Done", tasks: ["Define scope", "Set up workspace"], tone: "success" },
] as const;

export function BoardPreview() {
  return <Card className="overflow-hidden bg-slate-50 p-3 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
      <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-600">Example workspace</p><h3 className="mt-1 text-lg font-bold text-slate-900">Product launch</h3></div>
      <Badge tone="accent">Sample data</Badge>
    </div>
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      {columns.map(column => <div key={column.title} className="rounded-xl bg-slate-100 p-3">
        <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-bold">{column.title}</h4><Badge tone={column.tone}>{column.tasks.length}</Badge></div>
        <div className="space-y-3">{column.tasks.map(task => <div key={task} className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"><p className="text-sm font-medium text-slate-900">{task}</p><div className="mt-3 flex items-center gap-2"><span className="size-2 rounded-full bg-primary" aria-hidden="true"/><span className="text-xs text-slate-600">Launch project</span></div></div>)}</div>
      </div>)}
    </div>
    <p className="mt-4 text-sm text-slate-600">Static product preview. Interactive task controls are planned for the next milestone.</p>
  </Card>;
}
