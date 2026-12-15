import { POST as contact } from "@/app/api/contact/route";
import { POST as waitlist } from "@/app/api/waitlist/route";
import {
  admitDeployment,
  type Deployment,
} from "@/lib/security/netlify-access";
import { leadResponse } from "@/lib/security/lead-request";

export default async function handle(request: Request, context: Deployment) {
  const path = new URL(request.url).pathname;
  if (path !== "/api/waitlist" && path !== "/api/contact")
    return leadResponse(404, "Not found.");
  if (request.method !== "POST")
    return leadResponse(405, "POST required.", { Allow: "POST" });
  if (!admitDeployment(request, context))
    return leadResponse(503, "Submissions are temporarily unavailable.");
  return path === "/api/contact" ? contact(request) : waitlist(request);
}
