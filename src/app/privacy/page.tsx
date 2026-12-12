import Link from "next/link";
import { Section } from "@/components/layout/section";

export default function PrivacyPage() {
  return <main className="flex-1"><Section><div className="mx-auto max-w-2xl space-y-5">
    <Link href="/" className="font-medium text-indigo-700 underline">Back to TaskFlow</Link>
    <h1 className="text-4xl font-bold">Preview privacy notice</h1>
    <p>TaskFlow is an independent portfolio concept, not an operational task management service.</p>
    <p>The current waitlist and contact controls are disabled. This preview does not transmit form submissions or store task records.</p>
    <p>Hosting infrastructure may process ordinary request information. Do not enter sensitive or personal information into this preview.</p>
    <p>Before enabling submissions, this notice must be updated with the actual data uses, retention period and contact or deletion request mechanism.</p>
  </div></Section></main>;
}
