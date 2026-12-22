import "server-only";
import { HttpError } from "./guard";
import { looksLikeMedia } from "./sniff";
import { deleteObject, readHead } from "./storage";
import { patchRecord, type UploadRecord } from "./uploads";

/**
 * Verifies the object that landed in storage: the size must equal what was declared
 * (and authorised) and the first bytes must match the claimed media type.
 * Bad objects are deleted immediately.
 */
export async function sniffOrReject(rec: UploadRecord, actualSize: number): Promise<void> {
  if (actualSize !== rec.size) {
    await deleteObject(rec.key).catch(() => undefined);
    await patchRecord(rec.id, { status: "failed", error: "Upload size mismatch." });
    throw new HttpError(400, "The uploaded file was incomplete. Please retry.");
  }
  const head = await readHead(rec.key, 64);
  if (!looksLikeMedia(head, rec.ext)) {
    await deleteObject(rec.key).catch(() => undefined);
    await patchRecord(rec.id, { status: "failed", error: "Unsupported file content." });
    throw new HttpError(415, "This file does not look like a valid photo or video.");
  }
}
