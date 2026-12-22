import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { ConfigError, settings } from "./env";
import { rateLimit } from "./redis";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly headers: Record<string, string> = {},
  ) {
    super(message);
  }
}

const NO_STORE = { "Cache-Control": "no-store" };

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { ...NO_STORE, ...headers } });
}

/** Convert any thrown value into a safe JSON response (never leaks internals or secrets). */
export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError) return json({ error: err.message }, err.status, err.headers);
  if (err instanceof ConfigError) {
    console.error("[config]", err.message);
    return json({ error: "Uploads are not available right now. Please try again later." }, 503);
  }
  console.error("[api]", sanitize(err));
  return json({ error: "Something went wrong. Please try again." }, 500);
}

/** Strip any secret that might appear in an error message. */
export function sanitize(err: unknown): string {
  let msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  for (const secret of [process.env.TELEGRAM_BOT_TOKEN, process.env.R2_SECRET_ACCESS_KEY, process.env.QSTASH_TOKEN]) {
    if (secret) msg = msg.split(secret).join("[redacted]");
  }
  return msg.replace(/bot\d+:[A-Za-z0-9_-]+/g, "bot[redacted]");
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-nf-client-connection-ip") || req.headers.get("x-real-ip");
  if (fwd) return fwd.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim();
  return "unknown";
}

/** Hash the IP so raw addresses are never stored in Redis keys. */
function ipKey(req: Request): string {
  return createHash("sha256").update(clientIp(req)).digest("hex").slice(0, 24);
}

/**
 * CORS / CSRF protection. The API is same-origin only: a browser request
 * carrying an Origin header must match this deployment's host (or SITE_URL).
 */
export function assertSameOrigin(req: Request): void {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser / same-origin GET
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "Forbidden");
  }
  const allowed = new Set<string>();
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (host) allowed.add(host);
  if (settings.siteUrl) {
    try {
      allowed.add(new URL(settings.siteUrl).host);
    } catch {
      /* ignore */
    }
  }
  if (!allowed.has(originHost)) throw new HttpError(403, "Forbidden");
}

export async function enforceRateLimit(req: Request, bucket: string, limit: number, windowSeconds = 600) {
  const { allowed, retryAfter } = await rateLimit(bucket, ipKey(req), limit, windowSeconds);
  if (!allowed) {
    throw new HttpError(429, "Too many requests. Please wait a moment and try again.", {
      "Retry-After": String(retryAfter),
    });
  }
}

/* ---------------- Turnstile ---------------- */

export async function verifyTurnstile(token: string | undefined, req: Request): Promise<void> {
  const secret = settings.turnstileSecret;
  if (!secret) return; // Turnstile is optional until configured (documented in README).
  if (!token) throw new HttpError(400, "Please complete the security check and try again.");
  const body = new URLSearchParams({ secret, response: token, remoteip: clientIp(req) });
  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  if (!data.success) throw new HttpError(403, "Security check failed. Please refresh the page and try again.");
}

/* ---------------- Short-lived signed session ---------------- */

const SESSION_TTL_MS = 60 * 60 * 1000; // 1 hour

function sessionKey(): string {
  const explicit = process.env.UPLOAD_SESSION_SECRET;
  if (explicit) return explicit;
  const fallback = process.env.TELEGRAM_BOT_TOKEN;
  if (!fallback) throw new ConfigError(["UPLOAD_SESSION_SECRET"]);
  return createHash("sha256").update(`yegt-session:${fallback}`).digest("hex");
}

function sign(payload: string): string {
  return createHmac("sha256", sessionKey()).update(payload).digest("base64url");
}

export function issueSession(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const payload = `v1.${expiresAt}`;
  return { token: `${payload}.${sign(payload)}`, expiresAt };
}

export function requireSession(req: Request): void {
  const header = req.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") throw new HttpError(401, "Session expired. Please try again.");
  const payload = `${parts[0]}.${parts[1]}`;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given) || Number(parts[1]) < Date.now()) {
    throw new HttpError(401, "Session expired. Please try again.");
  }
}

export async function readJson<T>(req: Request, maxBytes = 256 * 1024): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Request too large");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "Invalid request");
  }
}
