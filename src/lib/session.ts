import { cookies } from "next/headers";
import { randomBytes } from "crypto";

/**
 * Anonymous watchlist identity. No accounts, no PII (MRD §9: store minimal
 * personal data). A random opaque token in an httpOnly cookie scopes the
 * watchlist to this browser. Nothing sensitive is ever derived from it.
 */
export const SESSION_COOKIE = "tape_sid";

export async function readSessionId(): Promise<string | null> {
  const store = await cookies();
  const v = store.get(SESSION_COOKIE)?.value;
  return v && /^[a-f0-9]{32}$/.test(v) ? v : null;
}

/** Route-handler / server-action only: mints a cookie if absent. */
export async function ensureSessionId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(SESSION_COOKIE)?.value;
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
  const id = randomBytes(16).toString("hex");
  store.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
    path: "/",
  });
  return id;
}
