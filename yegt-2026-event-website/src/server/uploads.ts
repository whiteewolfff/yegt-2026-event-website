import "server-only";
import { getRedis } from "./redis";

/**
 * Upload record lifecycle:
 *   initiated  → browser is sending bytes directly to private storage
 *   stored     → bytes verified in storage, delivery job queued
 *   delivering → background worker is sending it to Telegram
 *   delivered  → Telegram confirmed (ok:true + message_id)
 *   link_sent  → too large for Telegram; secure download link was delivered instead
 *   failed     → delivery failed (visitor can retry; same upload id → no duplicates)
 */
export type UploadStatus = "initiated" | "stored" | "delivering" | "delivered" | "link_sent" | "failed";

export interface UploadRecord {
  id: string;
  status: UploadStatus;
  fileName: string;
  mime: string;
  kind: "image" | "video";
  ext: string;
  size: number;
  key: string;
  s3UploadId?: string;
  partSize?: number;
  partCount?: number;
  objectVerified?: string; // "1" once storage upload has been verified
  deliveredAs?: string; // photo | video | document | link
  telegramMessageId?: string;
  attempts?: number;
  error?: string;
  createdAt: number;
  updatedAt: number;
}

const RECORD_TTL = 60 * 60 * 24 * 30; // 30 days of delivery history

export const recordKey = (id: string) => `yegt:upload:${id}`;

export async function getRecord(id: string): Promise<UploadRecord | null> {
  const data = await getRedis().hgetall<Record<string, unknown>>(recordKey(id));
  if (!data || Object.keys(data).length === 0) return null;
  const num = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : Number(v));
  const str = (v: unknown) => (v === undefined || v === null ? undefined : String(v));
  return {
    id,
    status: String(data.status) as UploadStatus,
    fileName: String(data.fileName ?? "file"),
    mime: String(data.mime),
    kind: String(data.kind) as "image" | "video",
    ext: String(data.ext),
    size: Number(data.size),
    key: String(data.key),
    s3UploadId: str(data.s3UploadId),
    partSize: num(data.partSize),
    partCount: num(data.partCount),
    objectVerified: str(data.objectVerified),
    deliveredAs: str(data.deliveredAs),
    telegramMessageId: str(data.telegramMessageId),
    attempts: num(data.attempts),
    error: str(data.error),
    createdAt: Number(data.createdAt ?? 0),
    updatedAt: Number(data.updatedAt ?? 0),
  };
}

export async function createRecord(rec: UploadRecord): Promise<void> {
  const redis = getRedis();
  const fields: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(rec)) if (v !== undefined) fields[k] = v as string | number;
  await redis.hset(recordKey(rec.id), fields);
  await redis.expire(recordKey(rec.id), RECORD_TTL);
}

export async function patchRecord(id: string, patch: Partial<UploadRecord>): Promise<void> {
  const fields: Record<string, string | number> = { updatedAt: Date.now() };
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) fields[k] = v as string | number;
  await getRedis().hset(recordKey(id), fields);
}

/** Public-safe view of a record for the status endpoint. */
export function publicView(rec: UploadRecord) {
  return {
    id: rec.id,
    status: rec.status,
    deliveredAs: rec.deliveredAs ?? null,
    error: rec.status === "failed" ? (rec.error ?? "Delivery failed") : null,
  };
}

export const UPLOAD_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
