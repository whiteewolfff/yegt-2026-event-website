import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, json } from "@/server/guard";
import { getRecord, publicView, UPLOAD_ID_RE } from "@/server/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Step 3: the browser polls delivery status. IDs are unguessable UUIDs; only status is exposed. */
export async function GET(req: Request) {
  try {
    assertSameOrigin(req);
    await enforceRateLimit(req, "status", 6000);
    const ids = (new URL(req.url).searchParams.get("ids") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0 || ids.length > 50 || !ids.every((i) => UPLOAD_ID_RE.test(i))) {
      throw new HttpError(400, "Invalid request.");
    }
    const records = await Promise.all(ids.map((id) => getRecord(id)));
    return json({ uploads: records.filter((r) => r !== null).map((r) => publicView(r!)) });
  } catch (err) {
    return errorResponse(err);
  }
}
