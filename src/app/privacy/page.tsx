import { liveForms, privacyEmail } from "@/lib/release/site";
import Link from "next/link";
import { Section } from "@/components/layout/section";

export default function PrivacyPage() {
  return (
    <main className="flex-1">
      <Section>
        <div className="mx-auto max-w-2xl space-y-5">
          <Link href="/" className="font-medium text-indigo-700 underline">
            Back to TaskFlow
          </Link>
          <h1 className="text-4xl font-bold">
            {liveForms ? "Privacy notice" : "Preview privacy notice"}
          </h1>
          <p>
            TaskFlow is an independent portfolio concept, not an operational
            task management service.
          </p>
          {liveForms ? (
            <>
              <p>
                TaskFlow uses your email and consent date for requested updates.
                Your name, email, subject and message are used to answer your
                inquiry. Please avoid sensitive details.
              </p>
              <p>
                Netlify hosts this site. Cloudflare Turnstile checks browser
                signals to help detect spam. A Cloudflare Worker processes your
                IP address and form details and forwards the submission to
                Supabase, where TaskFlow stores it.
                TaskFlow uses a keyed fingerprint of your IP for rate limiting
                and a separate challenge fingerprint to prevent reuse.
              </p>
              <p>
                When you send a contact message, your browser creates a random
                ID. If you retry the same message on the open form after a
                connection problem, TaskFlow uses that ID to avoid saving it
                twice. Reloading the page starts a new attempt.
              </p>
              <p>
                TaskFlow removes submissions and their IDs from the active database at
                the next daily cleanup after 30 days. Rate-limit counters expire
                after 24 hours. Challenge fingerprints expire after ten minutes
                and are cleared every five minutes.
              </p>
              <p>
                TaskFlow stores encrypted backups on Google Drive for recovery.
                Each backup has its own 30-day period starting when the copy is
                created. A submission can therefore remain in a backup after
                it has been removed from the active database.
              </p>
              <p>
                After verifying a new backup, TaskFlow permanently deletes eligible
                backups that are at least 30 days old, skipping Google Drive Trash.
                A missed or failed cleanup can delay deletion. Before restoring
                service, TaskFlow reapplies verified deletion requests and removes
                expired records. Infrastructure providers may retain
                separate logs or backups.
              </p>
              <p>
                To withdraw consent, request deletion or ask about your data,
                write to{" "}
                <a
                  className="underline break-all"
                  href={"mailto:" + privacyEmail}
                >
                  {privacyEmail}
                </a>{" "}
                from the address you used.
              </p>
            </>
          ) : (
            <>
              <p>
                Public waitlist and contact controls are disabled. An optional
                development-only form test validates fictional input in memory
                without transmitting or storing it. This preview does not store
                task records.
              </p>
              <p>
                In the optional local security widget test, Cloudflare Turnstile
                processes browser challenge information. Fictional form details
                remain local. See{" "}
                <a
                  href="https://www.cloudflare.com/privacypolicy/"
                  className="underline"
                >
                  Cloudflare’s privacy policy
                </a>
                .
              </p>
              <p>
                Hosting infrastructure may process ordinary request information.
                Do not enter sensitive or personal information into this
                preview.
              </p>
            </>
          )}
        </div>
      </Section>
    </main>
  );
}
