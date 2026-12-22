import { assertSameOrigin, enforceRateLimit, errorResponse, issueSession, json, readJson, verifyTurnstile } from "@/server/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Step 0: the browser proves it is human (Cloudflare Turnstile) once and receives
 * a short-lived signed session token for the rest of the batch.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await enforceRateLimit(req, "session", 120);
    const body = await readJson<{ turnstileToken?: string }>(req, 8 * 1024);
    await verifyTurnstile(typeof body.turnstileToken === "string" ? body.turnstileToken : undefined, req);
    const { token, expiresAt } = issueSession();
    return json({ token, expiresAt });
  } catch (err) {
    return errorResponse(err);
  }
}
