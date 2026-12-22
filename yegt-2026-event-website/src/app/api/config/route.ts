import { settings } from "@/server/env";
import { json } from "@/server/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const REQUIRED = [
  "TELEGRAM_BOT_TOKEN",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
  "QSTASH_TOKEN",
  "QSTASH_CURRENT_SIGNING_KEY",
  "QSTASH_NEXT_SIGNING_KEY",
  "SITE_URL",
];

/** Public-safe runtime configuration for the browser. Never includes secrets. */
export async function GET() {
  const hasEndpoint = Boolean(process.env.R2_ENDPOINT || process.env.R2_ACCOUNT_ID);
  const missing = REQUIRED.filter((n) => {
    if (n === "SITE_URL") return !settings.siteUrl;
    return !process.env[n];
  });
  return json({
    uploadsEnabled: missing.length === 0 && hasEndpoint,
    turnstileSiteKey: settings.turnstileSiteKey || null,
    maxFileBytes: settings.maxFileBytes,
    telegramMaxBytes: settings.telegramMaxBytes,
  });
}
