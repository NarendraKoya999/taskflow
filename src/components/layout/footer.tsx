import { Container } from "./container";
import type { NavigationLink } from "./navbar";

export function Footer({ links }: { links: readonly NavigationLink[] }) {
  return <footer className="border-t border-slate-200 bg-white py-8">
    <Container className="flex flex-wrap items-center justify-between gap-5">
      <div><p className="font-bold text-slate-900">TaskFlow</p><p className="mt-1 text-sm text-slate-600">A SaaS portfolio concept.</p></div>
      <nav aria-label="Footer navigation" className="flex flex-wrap gap-4">
        {links.map(link => <a key={link.href} href={link.href} className="text-sm text-slate-700 underline underline-offset-4">{link.label}</a>)}
      </nav>
    </Container>
  </footer>;
}
