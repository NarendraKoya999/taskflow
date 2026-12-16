// Sequential phase limits shared by both forms. Never retry an ambiguous write.
export const BODY_TIMEOUT_MS = 2_000;
export const TURNSTILE_TIMEOUT_MS = 10_000;
export const DATABASE_TIMEOUT_MS = 6_000;
const NETWORK_MARGIN_MS = 3_000;
export const SUBMISSION_TIMEOUT_MS =
  BODY_TIMEOUT_MS + TURNSTILE_TIMEOUT_MS + DATABASE_TIMEOUT_MS + NETWORK_MARGIN_MS;
