import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
try {
  const parsed = new URL(url ?? "");
  if (parsed.protocol !== "https:" || !parsed.hostname.endsWith(".supabase.co") || parsed.username || parsed.password || parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.port || !key?.startsWith("sb_secret_")) throw new Error();
  const client = createClient(parsed.origin, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  // An invalid endpoint is rejected by the function before any counter mutation.
  const { data, error } = await client.rpc("taskflow_take_submission_slot", { p_endpoint: "connectivity_check" }).abortSignal(AbortSignal.timeout(6000));
  if (error || data !== false) throw new Error();
  console.log("PASS: authenticated Data API RPC reachable; no counter or lead writes.");
} catch {
  console.error("FAIL: check server-only URL, secret key, network and deployed RPC permissions.");
  process.exitCode = 1;
}
