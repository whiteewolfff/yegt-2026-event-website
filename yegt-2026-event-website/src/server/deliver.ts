import "server-only";
import { HttpError, sanitize } from "./guard";
import { settings } from "./env";
import { getRedis } from "./redis";
import { deleteObject, getObjectBytes, presignGet } from "./storage";
import { sendFile, sendText, TelegramError, type SendMethod } from "./telegram";
import { getRecord, patchRecord, type UploadRecord } from "./uploads";
import { formatBytes } from "@/lib/media";

const ACTIVE_KEY = "yegt:deliver:active";
const lockKey = (id: string) => `yegt:deliver:lock:${id}`;

/** Process-wide (cross-instance) concurrency gate so bursts never exhaust memory or hit Telegram limits. */
async function acquireSlot(): Promise<void> {
  const redis = getRedis();
  const active = await redis.incr(ACTIVE_KEY);
  await redis.expire(ACTIVE_KEY, 20 * 60); // self-heals if an instance dies mid-delivery
  if (active > settings.maxConcurrentDeliveries) {
    await redis.decr(ACTIVE_KEY);
    throw new HttpError(429, "Delivery capacity reached, retry shortly", { "Retry-After": "15" });
  }
}

async function releaseSlot(): Promise<void> {
  const redis = getRedis();
  const v = await redis.decr(ACTIVE_KEY);
  if (v < 0) await redis.set(ACTIVE_KEY, 0, { ex: 20 * 60 });
}

function pickMethod(rec: UploadRecord): SendMethod {
  if (rec.kind === "image") {
    const photoFriendly = ["jpg", "jpeg", "png", "webp"].includes(rec.ext);
    return photoFriendly && rec.size <= settings.telegramPhotoMaxBytes ? "photo" : "document";
  }
  return ["mp4", "m4v", "mov"].includes(rec.ext) ? "video" : "document";
}

export type DeliverResult =
  | { ok: true; skipped: string }
  | { ok: true; deliveredAs: string; messageId: number }
  | { ok: false; error: string };

/**
 * Delivers one stored upload to Telegram. Idempotent: running it again for an
 * already-delivered upload is a no-op, so queue retries never create duplicates.
 */
export async function deliverUpload(id: string): Promise<DeliverResult> {
  const first = await getRecord(id);
  if (!first) return { ok: true, skipped: "unknown-upload" };
  if (first.status === "delivered" || first.status === "link_sent") return { ok: true, skipped: first.status };
  if (first.objectVerified !== "1") return { ok: true, skipped: "not-stored" };

  const redis = getRedis();
  // Per-upload lock: two workers can never deliver the same upload at once.
  const locked = await redis.set(lockKey(id), "1", { nx: true, ex: 15 * 60 });
  if (!locked) throw new HttpError(429, "Already being processed", { "Retry-After": "30" });

  let slot = false;
  try {
    await acquireSlot();
    slot = true;

    // Re-read inside the lock (a previous worker may have just finished).
    const rec = await getRecord(id);
    if (!rec) return { ok: true, skipped: "unknown-upload" };
    if (rec.status === "delivered" || rec.status === "link_sent") return { ok: true, skipped: rec.status };

    await patchRecord(id, { status: "delivering", attempts: (rec.attempts ?? 0) + 1, error: "" });
    const tgName = `YEGT26-${id.slice(0, 8)}.${rec.ext}`;

    // 1) Too large for Telegram's cloud Bot API → keep in private storage and send a secure, expiring link.
    if (rec.size > settings.telegramMaxBytes) {
      const url = await presignGet(rec.key, tgName, settings.linkExpirySeconds);
      const days = Math.round(settings.linkExpirySeconds / 86400);
      const messageId = await sendText(
        `📎 YEGT '26 memory (${rec.kind}, ${formatBytes(rec.size)}) is too large to send as a Telegram attachment.\n` +
          `It is safely stored. Secure download link (expires in ${days} day${days === 1 ? "" : "s"}):\n${url}\n\nUpload ID: ${id}`,
      );
      await patchRecord(id, { status: "link_sent", deliveredAs: "link", telegramMessageId: String(messageId) });
      return { ok: true, deliveredAs: "link", messageId };
    }

    // 2) Normal path: stream from private storage → Telegram attachment.
    const bytes = await getObjectBytes(rec.key);
    let method = pickMethod(rec);
    let messageId: number;
    try {
      messageId = await sendFile(method, bytes, tgName, rec.mime);
    } catch (err) {
      // Telegram refused the "rich" format (e.g. PHOTO_INVALID_DIMENSIONS) → send the original as a document.
      if (err instanceof TelegramError && err.permanent && method !== "document") {
        method = "document";
        messageId = await sendFile(method, bytes, tgName, rec.mime);
      } else {
        throw err;
      }
    }

    await patchRecord(id, { status: "delivered", deliveredAs: method, telegramMessageId: String(messageId) });
    if (settings.deleteAfterSuccess) await deleteObject(rec.key).catch(() => undefined);
    return { ok: true, deliveredAs: method, messageId };
  } catch (err) {
    if (err instanceof HttpError) throw err; // capacity / lock → queue retries
    const message = sanitize(err);
    if (err instanceof TelegramError && err.permanent) {
      // Telegram rejected the file for good. Keep it in storage and let the visitor retry / owner investigate.
      console.error("[deliver] permanent failure", id, message);
      await patchRecord(id, { status: "failed", error: "Telegram could not accept this file." });
      return { ok: false, error: message };
    }
    // Transient: leave it queued as "stored" so the UI stays truthful, and let QStash retry with backoff.
    console.error("[deliver] transient failure", id, message);
    await patchRecord(id, { status: "stored", error: "Delivery is being retried automatically." }).catch(
      () => undefined,
    );
    if (err instanceof TelegramError && err.status === 429) {
      throw new HttpError(429, "Telegram rate limit", { "Retry-After": String(Math.max(err.retryAfter ?? 30, 5)) });
    }
    throw err;
  } finally {
    if (slot) await releaseSlot().catch(() => undefined);
    await redis.del(lockKey(id)).catch(() => undefined);
  }
}
