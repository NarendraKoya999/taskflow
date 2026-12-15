import { liveForms } from "@/lib/release/site";
import Link from "next/link";
import { Navbar } from "@/components/layout/navbar";
import { Section } from "@/components/layout/section";
import { Container } from "@/components/layout/container";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { buttonClasses } from "@/components/ui/button";
import { Accordion } from "@/components/ui/accordion";
import { BoardPreview } from "@/components/sections/board-preview";
import { Pricing } from "@/components/sections/pricing";
import { LeadPreview } from "@/components/sections/lead-preview";

const links = [{ href: "#features", label: "Features" }, { href: "#pricing", label: "Pricing" }, { href: "#faq", label: "FAQ" }];
const features = [
  ["01", "See the whole picture", "Bring tasks into clear boards so priorities and next steps are easy to find."],
  ["02", "Make ownership clear", "Imagine a shared workspace where every task has a purpose and an owner."],
  ["03", "Track progress", "Visualize work from to do through done without losing sight of the big picture."],
  ["04", "Plan with confidence", "Break ambitious projects into manageable steps and milestones."],
  ["05", "Reduce context switching", "Keep project notes and task details together in one organized view."],
  ["06", "Work your way", "A responsive interface concept designed for desks and smaller screens."],
];
const steps = [["Create a workspace", "Start with a project and outline the work ahead."], ["Organize your tasks", "Group work into clear stages and assign priorities."], ["Move work forward", "Review progress and focus on the next meaningful action."]];
const audiences = [["Freelancers", "Keep client deliverables and personal projects organized."], ["Startup founders", "Turn product ideas into a focused launch plan."], ["Small and remote teams", "Build a shared picture of priorities and progress."]];
const faq = [
  { id: "live", question: "Is TaskFlow a live SaaS product?", answer: "No. TaskFlow is an independent developer portfolio concept, not an operational task management service." },
  { id: "demo", question: "Can I try the product?", answer: "Yes. Add, move and delete sample tasks in the interactive board, or reset it at any time. Changes are temporary; no real account or persistent task storage is offered." },
  { id: "plans", question: "Are the pricing plans real?", answer: "No. All plans and prices are illustrative. There is no checkout or subscription." },
  { id: "data", question: "Can I submit the waitlist or contact form?", answer: liveForms ? "Yes. Read the privacy notice and complete the security check before submitting. Do not include sensitive information." : "Public submissions are disabled. A development-only form test can validate fictional information without sending it anywhere. Please do not provide personal information." },
];
function Heading({ label, title, description }: { label: string; title: string; description: string }) {
  return <div className="mx-auto max-w-2xl text-center"><p className="text-sm font-bold uppercase tracking-widest text-indigo-700">{label}</p><h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{title}</h2><p className="mt-4 leading-relaxed text-slate-600">{description}</p></div>;
}

export default function Home() {
  return <>
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4">Skip to content</a>
    <Navbar links={links} action={{ href: "#demo", label: "Try the demo" }}/>
    <main id="main" tabIndex={-1} className="flex-1">
      <Section className="bg-gradient-to-b from-indigo-50 to-white">
        <div className="mx-auto max-w-4xl text-center">
          <Badge tone="accent">Independent SaaS portfolio concept</Badge>
          <h1 className="mt-6 text-4xl font-bold leading-tight tracking-tight text-slate-900 sm:text-6xl lg:text-7xl">Less chaos.<br/><span className="text-indigo-700">More progress.</span></h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-slate-600">Imagine a calmer way to organize projects, align your team and focus on the work that matters — all in one workspace.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><a href="#demo" className={buttonClasses()}>Try the demo</a><a href="#features" className={buttonClasses("secondary")}>Explore features</a></div>
          <p className="mt-4 text-sm text-slate-600">Concept preview · No account or payment required</p>
        </div>
      </Section>
      <Section id="demo" className="bg-white">
        <Heading label="Product preview" title="From scattered tasks to clear progress" description="Try adding, moving and deleting sample tasks. Watch project progress update as you work. Your changes stay in this page only."/>
        <div className="mx-auto mt-10 max-w-5xl"><BoardPreview/></div>
      </Section>
      <Section id="features">
        <Heading label="Features" title="Designed around the way you work" description="A proposed toolkit for staying organized, with clarity at the center."/>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{features.map(([number,title,description]) => <Card key={number}><span className="inline-flex size-11 items-center justify-center rounded-xl bg-indigo-100 font-bold text-indigo-800">{number}</span><h3 className="mt-5 text-xl font-bold">{title}</h3><p className="mt-3 leading-relaxed text-slate-600">{description}</p></Card>)}</div>
      </Section>
      <Section className="bg-white">
        <Heading label="How it works" title="Three steps to a clearer workflow" description="The proposed TaskFlow experience keeps project planning simple."/>
        <ol className="mt-10 grid gap-6 md:grid-cols-3">{steps.map(([title,description],i) => <li key={title} className="rounded-2xl border border-slate-200 p-6"><span className="grid size-10 place-items-center rounded-full bg-primary-action font-bold text-white">{i+1}</span><h3 className="mt-4 text-xl font-bold">{title}</h3><p className="mt-2 text-slate-600">{description}</p></li>)}</ol>
      </Section>
      <Section>
        <Heading label="Use cases" title="Make room for your best work" description="A flexible concept for independent professionals and growing teams."/>
        <div className="mt-10 grid gap-5 md:grid-cols-3">{audiences.map(([title,description]) => <Card key={title}><h3 className="text-xl font-bold">{title}</h3><p className="mt-3 text-slate-600">{description}</p></Card>)}</div>
      </Section>
      <Section id="pricing" className="bg-white">
        <Heading label="Pricing concept" title="Simple plans for different ways of working" description="Explore illustrative pricing. These are not purchasable subscriptions."/><Pricing/>
      </Section>
      <Section id="faq">
        <Heading label="FAQ" title="Your questions, answered" description="What to expect from this portfolio concept."/>
        <div className="mx-auto mt-10 max-w-3xl"><Accordion items={faq}/></div>
      </Section>
      <Section className="bg-indigo-50"><LeadPreview/></Section>
    </main>
    <footer className="border-t border-slate-200 bg-white py-10"><Container className="flex flex-wrap items-start justify-between gap-6"><div><p className="text-xl font-bold">TaskFlow</p><p className="mt-2 max-w-sm text-sm text-slate-600">An independent developer portfolio concept. Not a live SaaS service.</p></div><nav aria-label="Footer navigation" className="flex flex-wrap gap-4 text-sm text-slate-700">{[...links, { href: "#demo", label: "Demo" }].map(link => <a key={link.href} href={link.href} className="underline underline-offset-4">{link.label}</a>)}<a href="#contact" className="underline underline-offset-4">Contact</a><Link href="/privacy" className="underline underline-offset-4">Privacy</Link></nav></Container></footer>
  </>;
}
