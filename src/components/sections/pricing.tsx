"use client";

import { liveForms } from "@/lib/release/site";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonClasses } from "@/components/ui/button";

const plans = [
  { name: "Free", monthly: 0, description: "For exploring the concept.", features: ["Personal task board", "Basic organization", "Sample workspace"] },
  { name: "Pro", monthly: 12, description: "For independent professionals.", features: ["Everything in Free", "Multiple project boards", "Progress views"] },
  { name: "Team", monthly: 24, description: "For small teams.", features: ["Everything in Pro", "Shared workspaces", "Team planning views"] },
];

export function Pricing() {
  const [annual, setAnnual] = useState(false);
  return <>
    <div className="mt-6 flex justify-center">
      <fieldset className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3">
        <legend className="sr-only">Billing interval</legend>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="radio" name="billing" checked={!annual} onChange={() => setAnnual(false)} className="accent-indigo-700"/>Monthly</label>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="radio" name="billing" checked={annual} onChange={() => setAnnual(true)} className="accent-indigo-700"/>Yearly <Badge tone="success">Save 20%</Badge></label>
      </fieldset>
    </div>
    <div className="mt-8 grid gap-5 md:grid-cols-3">
      {plans.map(plan => <Card key={plan.name} className={plan.name === "Pro" ? "flex flex-col border-indigo-600 ring-1 ring-indigo-600" : "flex flex-col"}>
        <h3 className="text-xl font-bold">{plan.name}</h3><p className="mt-2 text-sm text-slate-600">{plan.description}</p>
        <p className="mt-6"><span className="text-4xl font-bold tracking-tight text-slate-900">${(annual ? plan.monthly * 0.8 : plan.monthly).toLocaleString("en-US", { maximumFractionDigits: 2 })}</span><span className="text-sm text-slate-600"> / user / month</span></p>
        <p className="mt-1 text-xs text-slate-600">{annual ? "Illustrative annual billing" : "Illustrative monthly billing"}</p>
        <ul className="my-6 flex-1 space-y-3">{plan.features.map(feature => <li key={feature} className="flex gap-2 text-sm text-slate-700"><span aria-hidden="true" className="font-bold text-teal-700">✓</span>{feature}</li>)}</ul>
        <a href="#waitlist" className={buttonClasses(plan.name === "Pro" ? "primary" : "secondary")}>{liveForms ? "Join waitlist" : "View waitlist preview"}</a>
      </Card>)}
    </div>
    <p className="mt-5 text-center text-sm text-slate-600">Example pricing in USD only. No subscriptions, payments or product enrollment are available.</p>
  </>;
}
