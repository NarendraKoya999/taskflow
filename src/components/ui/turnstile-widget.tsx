"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";

type Options = {
  sitekey: string;
  action: "waitlist" | "contact";
  theme: "auto";
  size: "flexible";
  retry: "never";
  "refresh-expired": "manual";
  "refresh-timeout": "manual";
  "response-field": false;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => boolean;
  "timeout-callback": () => void;
  "unsupported-callback": () => void;
};
type TurnstileApi = {
  render(container: HTMLElement, options: Options): string;
  remove(id: string): void;
};
const getApi = () => (window as Window & { turnstile?: TurnstileApi }).turnstile;
const scriptUrl = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=taskflowTurnstileLoaded";
const browser = () => window as Window & { taskflowTurnstileLoaded?: () => void };
let loading: Promise<TurnstileApi> | undefined;

function loadTurnstile(): Promise<TurnstileApi> {
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    let settled = false;
    const script = document.createElement("script");
    const timer = window.setTimeout(fail, 15000);
    function clear() {
      window.clearTimeout(timer);
      if (browser().taskflowTurnstileLoaded === ready) delete browser().taskflowTurnstileLoaded;
    }
    function fail() {
      if (settled) return;
      settled = true;
      clear();
      script.remove();
      reject(new Error("Security check unavailable"));
    }
    function ready() {
      if (settled) return;
      const api = getApi();
      if (!api || typeof api.render !== "function" || typeof api.remove !== "function") return fail();
      settled = true;
      clear();
      resolve(api);
    }
    browser().taskflowTurnstileLoaded = ready;
    script.src = scriptUrl;
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => {
    loading = undefined;
    throw error;
  });
  return loading;
}

const dummySiteKeys = new Set([
  "1x00000000000000000000AA",
  "2x00000000000000000000AB",
  "1x00000000000000000000BB",
  "2x00000000000000000000BB",
  "3x00000000000000000000FF",
]);

type Props = {
  siteKey: string;
  action: "waitlist" | "contact";
  onTokenChange: (token: string | null) => void;
  resetVersion?: number;
};

type Status = "loading" | "pending" | "verified" | "expired" | "error" | "unavailable";
const messages: Record<Status, string> = {
  loading: "Loading security check…",
  pending: "Complete the security check to continue.",
  verified: "Security check completed.",
  expired: "Security check expired. Please try again.",
  error: "Security check failed. Please try again.",
  unavailable: "Security check is unavailable.",
};

/** Mount only when the parent explicitly permits verification. Never authorizes a submission. */
export function TurnstileWidget({ siteKey, action, onTokenChange, resetVersion = 0 }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [attempt, setAttempt] = useState(0);
  const notify = useEffectEvent((token: string | null) => onTokenChange(token));

  useEffect(() => {
    let active = true;
    let api: TurnstileApi | undefined;
    let widgetId: string | undefined;
    let expiry: number | undefined;
    let terminal = false;
    function invalidate(next: Status) {
      if (!active) return;
      terminal = true;
      window.clearTimeout(expiry);
      notify(null);
      setStatus(next);
    }
    // Defer state updates so mount/reset does not synchronously update state in an effect.
    void Promise.resolve().then(async () => {
      if (!active) return;
      notify(null);
      setStatus("loading");
      const key = siteKey.trim();
      const localDummy = process.env.NODE_ENV === "development" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);
      if (!key || (dummySiteKeys.has(key) && !localDummy)) {
        invalidate("unavailable");
        return;
      }
      try {
        api = await loadTurnstile();
        if (!active || !container.current) return;
        setStatus("pending");
        widgetId = api.render(container.current, {
          sitekey: key, action, theme: "auto", size: "flexible",
          retry: "never", "refresh-expired": "manual", "refresh-timeout": "manual",
          "response-field": false,
          callback(token) {
            if (!active || terminal) return;
            if (!token || token.length > 2048 || /\s/.test(token)) {
              invalidate("error");
              return;
            }
            window.clearTimeout(expiry);
            expiry = window.setTimeout(() => invalidate("expired"), 290000);
            notify(token);
            setStatus("verified");
          },
          "expired-callback": () => invalidate("expired"),
          "timeout-callback": () => invalidate("expired"),
          "unsupported-callback": () => invalidate("unavailable"),
          "error-callback": () => { invalidate("error"); return true; },
        });
      } catch { invalidate("error"); }
    });
    return () => {
      active = false;
      window.clearTimeout(expiry);
      try { if (widgetId !== undefined) api?.remove(widgetId); } catch { /* stale widget */ }
      notify(null);
    };
  }, [siteKey, action, resetVersion, attempt]);

  return (
    <div className="min-w-0 space-y-2">
      <div ref={container} className="min-w-0 max-w-full" />
      <p role="status" className="text-sm text-slate-600">{messages[status]}</p>
      {(status === "error" || status === "expired" || status === "unavailable") && (
        <button type="button" className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-medium"
          onClick={() => { onTokenChange(null); setStatus("loading"); setAttempt(value => value + 1); }}>
          Retry security check
        </button>
      )}
    </div>
  );
}
