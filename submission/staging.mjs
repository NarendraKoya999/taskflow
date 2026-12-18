export const origin = "https://taskflow-staging-by-narendra.netlify.app";
export const project = "https://trmbwyumdxbkqjpkbfsh.supabase.co";
export const endpoint = project + "/functions/v1/taskflow-submit-staging";
export const secretName = "TASKFLOW_STAGING_TURNSTILE_SECRET";
export const relayAllowed = (base) =>
  /^https:\/\/taskflow-submit-staging\.[a-z0-9-]+\.workers\.dev$/.test(base);
const email = "taskflow-test@example.invalid";
export const fixtures = {
  waitlist: { email, consent: true },
  contact: {
    email,
    name: "Demo User",
    subject: "Product inquiry",
    message: "I would like to know more about TaskFlow.",
  },
};
export function allowed(action, body) {
  try {
    const data = JSON.parse(body),
      fields = fixtures[action];
    return (
      typeof data.turnstileToken === "string" &&
      /^[!-~]{1,2048}$/.test(data.turnstileToken) &&
      Object.keys(data).length === Object.keys(fields).length + (action === "contact" ? 2 : 1) &&
      (action !== "contact" || (typeof data.submissionId === "string" &&
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(data.submissionId))) &&
      Object.entries(fields).every(([k, v]) => data[k] === v)
    );
  } catch {
    return false;
  }
}
