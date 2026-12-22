import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, json, readJson, requireSession } from "@/server/guard";
import { settings } from "@/server/env";
import { enqueueDelivery } from "@/server/queue";
import { getRedis } from "@/server/redis";
import { sniffOrReject } from "@/server/verify";
import { completeMultipart, headObject } from "@/server/storage";
import { getRecord, patchRecord, recordKey, UPLOAD_ID_RE } from "@/server/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

interface CompleteBody {
  id?: string;
  parts?: { partNumber?: number; etag?: string }[];
}

/**
 * Step 2: the browser says "all bytes are in storage". We verify that (size + magic bytes),
 * then create the durable delivery job. Idempotent: calling it again never duplicates delivery.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    requireSession(req);
    await enforceRateLimit(req, "complete", settings.rateLimitInit * 2);

    const body = await readJson<CompleteBody>(req, 512 * 1024);
    const id = typeof body.id === "string" ? body.id : "";
    if (!UPLOAD_ID_RE.test(id)) throw new HttpError(400, "Invalid upload request.");
    const rec = await getRecord(id);
    if (!rec) throw new HttpError(404, "Upload not found. Please try again.");

    if (rec.status === "delivered" || rec.status === "link_sent") return json({ status: rec.status });

    if (rec.objectVerified !== "1") {
      if (rec.s3UploadId) {
        const parts = (body.parts ?? []).map((p) => ({ partNumber: Number(p.partNumber), etag: String(p.etag ?? "") }));
        const valid =
          parts.length === rec.partCount &&
          parts.every((p) => Number.isInteger(p.partNumber) && p.partNumber >= 1 && p.etag.length > 0 && p.etag.length < 200);
        if (!valid) throw new HttpError(400, "Some parts of this file did not upload. Please retry.");
        try {
          await completeMultipart(rec.key, rec.s3UploadId, parts);
        } catch (err) {
          // Completing twice (a retry) fails once the object exists; fall through to the HEAD check.
          if (!(await headObject(rec.key))) throw err;
        }
      }
      const head = await headObject(rec.key);
      if (!head) throw new HttpError(400, "The file did not reach storage. Please retry.");
      await sniffOrReject(rec, head.size);
      await patchRecord(id, { objectVerified: "1", status: "stored", error: "" });
    } else if (rec.status !== "failed") {
      // Already verified and queued/in progress: nothing more to do.
      return json({ status: rec.status });
    } else {
      await patchRecord(id, { status: "stored", error: "" });
    }

    const enqueueCount = await getRedis().hincrby(recordKey(id), "enq", 1);
    try {
      await enqueueDelivery(id, enqueueCount);
    } catch (err) {
      await patchRecord(id, { status: "failed", error: "Could not queue delivery." });
      throw err;
    }
    return json({ status: "stored" });
  } catch (err) {
    return errorResponse(err);
  }
}
