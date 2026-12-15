"use client";

import { useRef, useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { waitlistSchema } from "@/lib/validation/leads";
import { submitLead, type LeadMode, type LeadResult } from "@/lib/api/leads";
import { TurnstileWidget } from "@/components/ui/turnstile-widget";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FieldError, FormFeedback } from "@/components/ui/form-feedback";

const formSchema = waitlistSchema.extend({ consent: z.boolean().refine(value => value, { message: "Consent is required." }) });
type Fields = z.input<typeof formSchema>;
type Validated = z.output<typeof formSchema>;

export function WaitlistForm({ mode, siteKey = "" }: { mode: LeadMode; siteKey?: string }) {
  const [token, setToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  const submitting = useRef(false);
  const [resetVersion, setResetVersion] = useState(0);
  const requiresWidget = mode === "widget-test" || mode === "live";
  function onTokenChange(value: string | null) {
    tokenRef.current = value;
    setToken(value);
  }
  const [result, setResult] = useState<LeadResult | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Fields, unknown, Validated>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: "", consent: false, website: "" },
  });
  const hydrated = useHydrated();
  const disabled = !hydrated || mode === "disabled";
  async function submit(values: Validated) {
    if (disabled || submitting.current) return;
    const parsed = waitlistSchema.safeParse(values);
    if (!parsed.success) return;
    const currentToken = tokenRef.current;
    if (requiresWidget && !currentToken) {
      setResult({ success: false, message: "Complete the security check first." });
      return;
    }
    submitting.current = true;
    onTokenChange(null);
    setResult(null);
    try {
      const payload = requiresWidget ? { ...parsed.data, turnstileToken: currentToken } : parsed.data;
      const response = await submitLead("waitlist", payload, mode);
      setResult(response);
      if (response.success) reset();
    } finally {
      if (requiresWidget) {
        onTokenChange(null);
        setResetVersion(value => value + 1);
      }
      submitting.current = false;
    }
  }
  return <form method="post" action="/api/waitlist" noValidate onSubmit={event => { void handleSubmit(submit, () => setResult(null))(event); }} className="mt-6 space-y-4">
    <fieldset disabled={disabled || isSubmitting} className="space-y-4">
      <legend className="sr-only">Waitlist details</legend>
      <div>
        <label htmlFor="waitlist-email" className="mb-2 block text-sm font-semibold">Email address</label>
        <Input id="waitlist-email" type="email" autoComplete={mode !== "live" ? "off" : "email"} maxLength={254} required placeholder="demo@example.com" aria-invalid={!!errors.email} aria-describedby={errors.email ? "waitlist-email-error" : undefined} {...register("email")}/>
        <FieldError id="waitlist-email-error" message={errors.email?.message && "Enter a valid email address (up to 254 characters)."}/>
      </div>
      <div>
        <label className="flex items-start gap-3 text-sm text-slate-700"><input type="checkbox" className="mt-1 size-4 accent-indigo-700" required aria-invalid={!!errors.consent} aria-describedby={errors.consent ? "waitlist-consent-error" : undefined} {...register("consent")}/>I consent to the use of my email for TaskFlow updates.</label>
        <FieldError id="waitlist-consent-error" message={errors.consent?.message}/>
      </div>
      <div hidden><label htmlFor="waitlist-website">Leave this empty</label><input id="waitlist-website" tabIndex={-1} autoComplete="off" {...register("website")}/></div>
      {hydrated && requiresWidget && <TurnstileWidget siteKey={siteKey} action="waitlist" onTokenChange={onTokenChange} resetVersion={resetVersion}/>}
      <Button type="submit" disabled={disabled || isSubmitting || (requiresWidget && !token)} className="w-full">{!hydrated && mode !== "disabled" ? "Loading form..." : disabled ? "Coming soon" : isSubmitting ? "Submitting..." : mode !== "live" ? "Test waitlist form" : "Join waitlist"}</Button>
    </fieldset>
    <FormFeedback result={result}/>
    <p className="text-sm text-slate-600">Read the <Link href="/privacy" className="font-medium text-indigo-700 underline">preview privacy notice</Link>.</p>
  </form>;
}
