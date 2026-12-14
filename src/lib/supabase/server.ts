import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Privileged backend client. Never use with browser sessions or unvalidated input. */
export function createSupabaseServerClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const localTest = process.env.NODE_ENV === "development" && process.env.LEAD_INTEGRATION_TEST_MODE === "true" && url === "http://127.0.0.1:15421";
  if (!url || !key || (!key.startsWith("sb_secret_") && !(localTest && key.startsWith("eyJ")))) {
    throw new Error("Supabase server configuration is missing or invalid.");
  }
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
