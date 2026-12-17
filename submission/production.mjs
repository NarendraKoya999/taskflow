export const origin = "https://taskflow-by-narendra.netlify.app";
export const project = "https://kdqirzeoadjfyairdous.supabase.co";
export const endpoint = project + "/functions/v1/taskflow-submit";
export const secretName = "TASKFLOW_PRODUCTION_TURNSTILE_SECRET";
export const relayAllowed = (base) =>
  /^https:\/\/taskflow-submit\.[a-z0-9-]+\.workers\.dev$/.test(base);
export const allowed = () => true;
