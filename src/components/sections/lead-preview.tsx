import { liveForms, publicKey } from "@/lib/release/site";
import { Card } from "@/components/ui/card";
import { WaitlistForm } from "@/features/waitlist/components/waitlist-form";
import { ContactForm } from "@/features/contact/components/contact-form";
import type { LeadMode } from "@/lib/api/leads";

export function LeadPreview() {
  const widgetTest =
    process.env.NODE_ENV === "development" &&
    process.env.NEXT_PUBLIC_TURNSTILE_WIDGET_TEST_MODE === "true" &&
    process.env.NEXT_PUBLIC_SITE_URL === "http://127.0.0.1:3000";
  const siteKey = liveForms
    ? publicKey
    : widgetTest
      ? "1x00000000000000000000AA"
      : "";
  const mode: LeadMode = liveForms
    ? "live"
    : widgetTest
      ? "widget-test"
      : process.env.NODE_ENV === "development" &&
          process.env.NEXT_PUBLIC_LEAD_FORM_TEST_MODE === "true"
        ? "local-test"
        : "disabled";
  const description =
    mode === "widget-test"
      ? "Local security widget test only. Cloudflare processes challenge information; fictional form details are not transmitted or stored."
      : mode === "local-test"
        ? "Local validation test only. Use fictional information; nothing is transmitted or stored."
        : "Preview only — submissions are not enabled yet.";
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card id="waitlist" className="scroll-mt-8">
        <h2 className="text-2xl font-bold">
          {liveForms ? "Join the waitlist" : "Waitlist preview"}
        </h2>
        <p className="mt-2 text-slate-600">
          {liveForms
            ? "Request updates or send an inquiry. Read the privacy notice before submitting."
            : description}
        </p>
        <WaitlistForm mode={mode} siteKey={siteKey} />
      </Card>
      <Card id="contact" className="scroll-mt-8">
        <h2 className="text-2xl font-bold">
          {liveForms ? "Get in touch" : "Contact preview"}
        </h2>
        <p className="mt-2 text-slate-600">
          {liveForms
            ? "Request updates or send an inquiry. Read the privacy notice before submitting."
            : description}
        </p>
        <ContactForm mode={mode} siteKey={siteKey} />
      </Card>
    </div>
  );
}
