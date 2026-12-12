"use client";

import { useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { waitlistSchema } from "@/lib/validation/leads";
import { submitLead, type LeadMode, type LeadResult } from "@/lib/api/leads";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FieldError, FormFeedback } from "@/components/ui/form-feedback";

const formSchema = waitlistSchema.extend({ consent: z.boolean().refine(value => value, { message: "Consent is required." }) });
type Fields = z.input<typeof formSchema>;
type Validated = z.output<typeof formSchema>;

export function WaitlistForm({ mode }: { mode: LeadMode }) {
  const [result, setResult] = useState<LeadResult | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Fields, unknown, Validated>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: "", consent: false, website: "" },
  });
  const hydrated = useHydrated();
  const disabled = !hydrated || mode === "disabled";
  async function submit(values: Validated) {
    if (disabled) return;
    const parsed = waitlistSchema.safeParse(values);
    if (!parsed.success) return;
    setResult(null);
    const response = await submitLead("waitlist", parsed.data, mode);
    setResult(response);
    if (response.success) reset();
  }
  return <form method="post" action="/api/waitlist" noValidate onSubmit={handleSubmit(submit, () => setResult(null))} className="mt-6 space-y-4">
    <fieldset disabled={disabled || isSubmitting} className="space-y-4">
      <legend className="sr-only">Waitlist details</legend>
      <div>
        <label htmlFor="waitlist-email" className="mb-2 block text-sm font-semibold">Email address</label>
        <Input id="waitlist-email" type="email" autoComplete={mode === "local-test" ? "off" : "email"} maxLength={254} required placeholder="demo@example.com" aria-invalid={!!errors.email} aria-describedby={errors.email ? "waitlist-email-error" : undefined} {...register("email")}/>
        <FieldError id="waitlist-email-error" message={errors.email?.message && "Enter a valid email address (up to 254 characters)."}/>
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm text-slate-700"><input type="checkbox" className="mt-1 size-4 accent-indigo-700" required aria-invalid={!!errors.consent} aria-describedby={errors.consent ? "waitlist-consent-error" : undefined} {...register("consent")}/>I consent to the use of my email for TaskFlow updates.</label>
        <FieldError id="waitlist-consent-error" message={errors.consent?.message}/>
      </div>
      <div hidden><label htmlFor="waitlist-website">Leave this empty</label><input id="waitlist-website" tabIndex={-1} autoComplete="off" {...register("website")}/></div>
      <Button type="submit" disabled={disabled || isSubmitting} className="w-full">{!hydrated && mode !== "disabled" ? "Loading form..." : disabled ? "Coming soon" : isSubmitting ? "Submitting..." : mode === "local-test" ? "Test waitlist form" : "Join waitlist"}</Button>
    </fieldset>
    <FormFeedback result={result}/>
    <p className="text-sm text-slate-600">Read the <Link href="/privacy" className="font-medium text-indigo-700 underline">preview privacy notice</Link>.</p>
  </form>;
}
