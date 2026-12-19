"use client";

import { useRef, useState } from "react";
import { useHydrated } from "@/lib/hooks/use-hydrated";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import Link from "next/link";
import { contactSchema } from "@/lib/validation/leads";
import { submitLead, type LeadMode, type LeadResult } from "@/lib/api/leads";
import { TurnstileWidget } from "@/components/ui/turnstile-widget";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FieldError, FormFeedback } from "@/components/ui/form-feedback";

type Fields = z.input<typeof contactSchema>;
type Validated = z.output<typeof contactSchema>;
const fields = [
  { key: "name", label: "Name", max: 100, type: "text", autoComplete: "name", placeholder: "Demo User", error: "Enter a name between 2 and 100 characters." },
  { key: "email", label: "Email", max: 254, type: "email", autoComplete: "email", placeholder: "demo@example.com", error: "Enter a valid email address." },
  { key: "subject", label: "Subject", max: 150, type: "text", autoComplete: "off", placeholder: "Sample inquiry", error: "Enter a subject between 3 and 150 characters." },
] as const;

export function ContactForm({ mode, siteKey = "" }: { mode: LeadMode; siteKey?: string }) {
  const [token, setToken] = useState<string | null>(null);
  const tokenRef = useRef<string | null>(null);
  // Keep only the pending attempt in memory. A changed inquiry gets a new ID.
  const pending = useRef<{ fields: string; id: string } | null>(null);
  const submitting = useRef(false);
  const [resetVersion, setResetVersion] = useState(0);
  const requiresWidget = mode === "widget-test" || mode === "live";
  function onTokenChange(value: string | null) {
    tokenRef.current = value;
    setToken(value);
  }
  const [result, setResult] = useState<LeadResult | null>(null);
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Fields, unknown, Validated>({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: "", email: "", subject: "", message: "", website: "" },
  });
  const hydrated = useHydrated();
  const disabled = !hydrated || mode === "disabled";
  async function submit(values: Validated) {
    if (disabled || submitting.current) return;
    const currentToken = tokenRef.current;
    if (requiresWidget && !currentToken) {
      setResult({ success: false, message: "Complete the security check first." });
      return;
    }
    submitting.current = true;
    onTokenChange(null);
    setResult(null);
    try {
      if (mode === "live") {
        const fields = JSON.stringify([values.name, values.email, values.subject, values.message]);
        if (pending.current?.fields !== fields) pending.current = { fields, id: crypto.randomUUID() };
      }
      const payload = requiresWidget
        ? { ...values, turnstileToken: currentToken, submissionId: pending.current?.id }
        : values;
      const response = await submitLead("contact", payload, mode);
      setResult(response);
      if (response.success) {
        pending.current = null;
        reset();
      }
    } finally {
      if (requiresWidget) {
        onTokenChange(null);
        setResetVersion(value => value + 1);
      }
      submitting.current = false;
    }
  }
  return <form method="post" action="/api/contact" noValidate onSubmit={event => { void handleSubmit(submit, () => setResult(null))(event); }} className="mt-6 space-y-4">
    <fieldset disabled={disabled || isSubmitting} className="space-y-4">
      <legend className="sr-only">Contact details</legend>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map(field => <div key={field.key} className={field.key === "subject" ? "sm:col-span-2" : "min-w-0"}>
          <label htmlFor={"contact-" + field.key} className="mb-2 block text-sm font-semibold">{field.label}</label>
          <Input id={"contact-" + field.key} type={field.type} maxLength={field.max} autoComplete={mode !== "live" ? "off" : field.autoComplete} required placeholder={field.placeholder} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? "contact-" + field.key + "-error" : undefined} {...register(field.key)}/>
          <FieldError id={"contact-" + field.key + "-error"} message={errors[field.key] ? field.error : undefined}/>
        </div>)}
      </div>
      <div><label htmlFor="contact-message" className="mb-2 block text-sm font-semibold">Message</label><Textarea id="contact-message" required maxLength={2000} placeholder={mode === "live" ? "Tell us how we can help" : "Write a synthetic sample message"} aria-invalid={!!errors.message} aria-describedby={errors.message ? "contact-message-error" : undefined} {...register("message")}/><FieldError id="contact-message-error" message={errors.message && "Enter a message between 10 and 2000 characters."}/></div>
      <div hidden><label htmlFor="contact-website">Leave this empty</label><input id="contact-website" tabIndex={-1} autoComplete="off" {...register("website")}/></div>
      <p className="text-sm text-slate-600">Read the <Link href="/privacy" className="font-medium text-indigo-700 underline">privacy notice</Link>. Do not include sensitive information.</p>
      {hydrated && requiresWidget && <TurnstileWidget siteKey={siteKey} action="contact" onTokenChange={onTokenChange} resetVersion={resetVersion}/>}
      <Button type="submit" disabled={disabled || isSubmitting || (requiresWidget && !token)} className="w-full">{!hydrated && mode !== "disabled" ? "Loading form..." : disabled ? "Coming soon" : isSubmitting ? "Submitting..." : mode !== "live" ? "Test contact form" : "Send message"}</Button>
    </fieldset>
    <FormFeedback result={result}/>
  </form>;
}
