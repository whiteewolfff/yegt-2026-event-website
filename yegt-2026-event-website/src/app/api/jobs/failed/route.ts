import { errorResponse, json } from "@/server/guard";
import { verifyQueueRequest } from "@/server/queue";
import { getRecord, patchRecord, UPLOAD_ID_RE } from "@/server/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** QStash failure callback: all automatic retries are exhausted → mark failed so the visitor can retry. */
export async function POST(req: Request) {
  try {
    const raw = await verifyQueueRequest(req);
    let uploadId = "";
    try {
      const payload = JSON.parse(raw) as { sourceBody?: string };
      const source = JSON.parse(Buffer.from(payload.sourceBody ?? "", "base64").toString("utf8")) as { uploadId?: string };
      uploadId = String(source.uploadId ?? "");
    } catch {
      return json({ ok: true, ignored: true });
    }
    if (!UPLOAD_ID_RE.test(uploadId)) return json({ ok: true, ignored: true });
    const rec = await getRecord(uploadId);
    if (rec && rec.status !== "delivered" && rec.status !== "link_sent") {
      await patchRecord(uploadId, { status: "failed", error: "Delivery failed after several automatic attempts." });
    }
    return json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
