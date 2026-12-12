import { Accordion } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { Section } from "@/components/layout/section";

const links = [{ href: "#components", label: "Components" }, { href: "#questions", label: "FAQ" }];
const palette = [
  ["Indigo", "#6366F1"], ["Action", "#4338CA"], ["Teal", "#14B8A6"],
  ["Slate", "#0F172A"], ["Light", "#F8FAFC"],
];

export default function Home() {
  return <>
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4">Skip to content</a>
    <Navbar links={links} action={{ href: "#components", label: "Explore components" }} />
    <main id="main" tabIndex={-1} className="flex-1">
      <Section className="bg-white">
        <div className="mx-auto max-w-3xl text-center">
          <Badge tone="accent">Design system preview</Badge>
          <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 sm:text-6xl">Less chaos. More progress.</h1>
          <p className="mt-5 text-lg leading-relaxed text-slate-600">TaskFlow is a productivity SaaS portfolio concept. Explore the building blocks of its upcoming interface.</p>
          <a href="#components" className={buttonClasses("primary", "mt-8")}>Explore components</a>
        </div>
      </Section>
      <Section id="components">
        <h2 className="text-3xl font-bold tracking-tight text-slate-900">Design foundations</h2>
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {palette.map(([name, hex]) => <Card key={name} className="p-3"><div className="h-20 rounded-lg border border-slate-200" style={{ backgroundColor: hex }} /><p className="mt-3 font-semibold">{name}</p><p className="text-xs text-slate-600">{hex}</p></Card>)}
        </div>
        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <Card><h3 className="text-xl font-bold">Buttons and badges</h3><div className="mt-5 flex flex-wrap gap-3"><Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="ghost">Ghost</Button><Button disabled>Disabled</Button></div><div className="mt-5 flex flex-wrap gap-2"><Badge>Neutral</Badge><Badge tone="accent">Accent</Badge><Badge tone="success">Success</Badge><Badge tone="error">Error</Badge></div></Card>
          <Card><h3 className="text-xl font-bold">Form controls</h3><p className="mt-2 text-sm text-slate-600">Visual preview only. Nothing is submitted.</p><div className="mt-5 space-y-4"><div><label htmlFor="preview-email" className="mb-2 block text-sm font-semibold">Email</label><Input id="preview-email" type="email" placeholder="you@example.com" /></div><div><label htmlFor="preview-message" className="mb-2 block text-sm font-semibold">Message</label><Textarea id="preview-message" placeholder="Write a sample message" /></div></div></Card>
        </div>
      </Section>
      <Section id="questions" className="bg-white">
        <h2 className="mb-6 text-3xl font-bold">Frequently asked questions</h2>
        <Accordion items={[{ id: "concept", question: "Is TaskFlow a live SaaS?", answer: "No. This is a portfolio concept under development." }, { id: "preview", question: "Does this preview submit my information?", answer: "No. These components are for visual and keyboard verification only." }]} />
      </Section>
    </main>
    <Footer links={links} />
  </>;
}
