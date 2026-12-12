import type { ReactNode } from "react";

export function Accordion({ items }: { items: readonly { id: string; question: string; answer: ReactNode }[] }) {
  return <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
    {items.map(({ id, question, answer }) => (
      <details key={id} className="group px-5">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 font-semibold text-slate-900">
          {question}<span aria-hidden="true" className="text-xl group-open:rotate-45">+</span>
        </summary>
        <div className="pb-5 leading-relaxed text-slate-600">{answer}</div>
      </details>
    ))}
  </div>;
}
