import type { LeadResult } from "@/lib/api/leads";

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <p id={id} className="mt-1 text-sm text-red-700">{message}</p> : null;
}

export function FormFeedback({ result }: { result: LeadResult | null }) {
  return <div role="status" aria-live="polite" className="min-h-5">
    {result && <p className={result.success ? "text-sm text-green-800" : "text-sm text-red-700"}>{result.message}</p>}
  </div>;
}
