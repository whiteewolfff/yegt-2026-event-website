import { resolveMedia } from "@/lib/media";
import { settings, MB } from "@/server/env";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError, json, readJson, requireSession } from "@/server/guard";
import { createMultipart, presignParts, presignSinglePut } from "@/server/storage";
import { createRecord, getRecord, UPLOAD_ID_RE, type UploadRecord } from "@/server/uploads";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MULTIPART_THRESHOLD = 100 * MB;
const MIN_PART = 16 * MB;
const MAX_PARTS = 9000; // S3/R2 hard limit is 10,000

interface InitBody {
  id?: string;
  fileName?: string;
  contentType?: string;
  size?: number;
}

/**
 * Step 1: validate the request and hand the browser short-lived signed URL(s)
 * so it can upload straight to private object storage (bytes never touch this function).
 * Safe to call repeatedly with the same id (retry / resume): no duplicate record is created.
 */
export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    requireSession(req);
    await enforceRateLimit(req, "init", settings.rateLimitInit);

    const body = await readJson<InitBody>(req, 8 * 1024);
    const id = typeof body.id === "string" ? body.id : "";
    const fileName = typeof body.fileName === "string" ? body.fileName.slice(0, 255) : "";
    const size = typeof body.size === "number" ? Math.floor(body.size) : NaN;
    if (!UPLOAD_ID_RE.test(id)) throw new HttpError(400, "Invalid upload request.");
    if (!fileName) throw new HttpError(400, "Invalid file name.");
    if (!Number.isFinite(size) || size <= 0) throw new HttpError(400, "This file is empty.");
    if (size > settings.maxFileBytes) {
      throw new HttpError(413, `This file is larger than the ${Math.round(settings.maxFileBytes / MB)} MB limit.`);
    }
    const media = resolveMedia(fileName, typeof body.contentType === "string" ? body.contentType : "");
    if (!media) throw new HttpError(415, "This file type is not supported. Please choose a photo or video.");

    const existing = await getRecord(id);
    if (existing) {
      if (existing.size !== size || existing.ext !== media.ext) throw new HttpError(409, "Upload id conflict.");
      if (existing.status === "delivered" || existing.status === "link_sent") {
        return json({ uploadId: id, state: "done", status: existing.status });
      }
      if (existing.objectVerified === "1") {
        return json({ uploadId: id, state: "stored", status: existing.status });
      }
      return json(await buildUploadPlan(existing));
    }

    const now = Date.now();
    const month = new Date(now).toISOString().slice(0, 7);
    const rec: UploadRecord = {
      id,
      status: "initiated",
      fileName,
      mime: media.mime,
      kind: media.kind,
      ext: media.ext,
      size,
      key: `uploads/${month}/${id}.${media.ext}`,
      createdAt: now,
      updatedAt: now,
    };
    if (size > MULTIPART_THRESHOLD) {
      const partSize = Math.max(MIN_PART, Math.ceil(size / MAX_PARTS / MB) * MB);
      rec.partSize = partSize;
      rec.partCount = Math.ceil(size / partSize);
      rec.s3UploadId = await createMultipart(rec.key, media.mime);
    }
    await createRecord(rec);
    return json(await buildUploadPlan(rec));
  } catch (err) {
    return errorResponse(err);
  }
}

async function buildUploadPlan(rec: UploadRecord) {
  if (rec.s3UploadId && rec.partSize && rec.partCount) {
    const urls = await presignParts(rec.key, rec.s3UploadId, rec.partCount);
    return {
      uploadId: rec.id,
      state: "upload" as const,
      mode: "multipart" as const,
      contentType: rec.mime,
      partSize: rec.partSize,
      parts: urls.map((url, i) => ({ partNumber: i + 1, url })),
    };
  }
  return {
    uploadId: rec.id,
    state: "upload" as const,
    mode: "single" as const,
    contentType: rec.mime,
    url: await presignSinglePut(rec.key, rec.mime),
  };
}
