import Link from "next/link";
import { Container } from "./container";
import { buttonClasses } from "@/components/ui/button";

export type NavigationLink = { href: string; label: string };

export function Navbar({ links, action }: { links: readonly NavigationLink[]; action: NavigationLink }) {
  return <header className="border-b border-slate-200 bg-white">
    <Container className="flex min-h-16 flex-wrap items-center justify-between gap-3 py-3">
      <Link href="/" className="inline-flex items-center gap-2 text-xl font-bold text-slate-900"><span aria-hidden="true" className="grid size-8 place-items-center rounded-lg bg-primary-action text-white">T</span>TaskFlow</Link>
      <nav aria-label="Main navigation" className="hidden items-center gap-5 md:flex">
        {links.map(link => <a key={link.href} href={link.href} className="text-sm font-medium text-slate-700 hover:text-indigo-700">{link.label}</a>)}
        <a href={action.href} className={buttonClasses()}>{action.label}</a>
      </nav>
      <details className="w-full md:hidden">
        <summary className="min-h-11 cursor-pointer rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-900">Menu</summary>
        <nav aria-label="Mobile navigation" className="mt-2 flex flex-col gap-2">
          {links.map(link => <a key={link.href} href={link.href} className="rounded-lg px-3 py-3 text-slate-700 hover:bg-slate-100">{link.label}</a>)}
          <a href={action.href} className={buttonClasses()}>{action.label}</a>
        </nav>
      </details>
    </Container>
  </header>;
}
