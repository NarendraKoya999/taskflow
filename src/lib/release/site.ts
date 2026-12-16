// Public, compile-time settings only. The browser never authorizes writes.
export const siteOrigin = "https://taskflow-by-narendra.netlify.app";
export const privacyEmail = process.env.NEXT_PUBLIC_PRIVACY_EMAIL ?? "";
export const publicKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
export const liveForms =
  process.env.NEXT_PUBLIC_LEAD_RELEASE === "live" &&
  process.env.NEXT_PUBLIC_SITE_URL === siteOrigin &&
  /^[^\s@?&#]+@[^\s@?&#]+\.[a-z]+$/i.test(privacyEmail) &&
  /^[a-zA-Z0-9_-]{10,100}$/.test(publicKey) &&
  !/^[123]x0{8}/.test(publicKey);
