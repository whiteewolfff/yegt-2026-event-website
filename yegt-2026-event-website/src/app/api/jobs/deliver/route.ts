import { deliverUpload } from "@/server/deliver";
import { errorResponse, HttpError, json } from "@/server/guard";
import { verifyQueueRequest } from "@/server/queue";
import { UPLOAD_ID_RE } from "@/server/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Vercel: allow long deliveries (Fluid compute / Pro). Netlify: see README for function timeouts.
export const maxDuration = 300;

/** Background job (called ONLY by QStash with a valid signature): deliver one stored upload to Telegram. */
export async function POST(req: Request) {
  try {
    const raw = await verifyQueueRequest(req);
    let uploadId = "";
    try {
      uploadId = String((JSON.parse(raw) as { uploadId?: string }).uploadId ?? "");
    } catch {
      throw new HttpError(400, "Invalid job");
    }
    if (!UPLOAD_ID_RE.test(uploadId)) throw new HttpError(400, "Invalid job");
    const result = await deliverUpload(uploadId);
    return json(result, 200);
  } catch (err) {
    return errorResponse(err);
  }
}
