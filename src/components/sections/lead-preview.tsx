import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import Link from "next/link";

export function LeadPreview() {
  return <div className="grid gap-6 lg:grid-cols-2">
    <Card id="waitlist" className="scroll-mt-8">
      <h2 className="text-2xl font-bold">Join the waitlist</h2>
      <p className="mt-2 text-slate-600">Preview only — submissions are not enabled yet.</p>
      <fieldset disabled className="mt-6 space-y-4">
        <legend className="sr-only">Waitlist preview</legend>
        <div><label htmlFor="waitlist-email" className="mb-2 block text-sm font-semibold">Email address</label><Input id="waitlist-email" type="email" placeholder="you@example.com"/></div>
        <label className="flex items-start gap-3 text-sm text-slate-700"><input type="checkbox" className="mt-1 size-4"/>I agree to the use of my email for TaskFlow updates.</label>
        <Button disabled className="w-full">Coming soon</Button>
      </fieldset>
      <p className="mt-4 text-sm text-slate-600">Read the <Link href="/privacy" className="font-medium text-indigo-700 underline">preview privacy notice</Link>.</p>
    </Card>
    <Card id="contact" className="scroll-mt-8">
      <h2 className="text-2xl font-bold">Get in touch</h2>
      <p className="mt-2 text-slate-600">Contact form preview. Please do not provide personal information.</p>
      <fieldset disabled className="mt-6 space-y-4">
        <legend className="sr-only">Contact preview</legend>
        <div className="grid gap-4 sm:grid-cols-2"><div><label htmlFor="contact-name" className="mb-2 block text-sm font-semibold">Name</label><Input id="contact-name" placeholder="Sample name"/></div><div><label htmlFor="contact-email" className="mb-2 block text-sm font-semibold">Email</label><Input id="contact-email" type="email" placeholder="you@example.com"/></div></div>
        <div><label htmlFor="contact-subject" className="mb-2 block text-sm font-semibold">Subject</label><Input id="contact-subject" placeholder="Sample inquiry"/></div>
        <div><label htmlFor="contact-message" className="mb-2 block text-sm font-semibold">Message</label><Textarea id="contact-message" placeholder="Sample message"/></div>
        <Button disabled className="w-full">Coming soon</Button>
      </fieldset>
    </Card>
  </div>;
}
