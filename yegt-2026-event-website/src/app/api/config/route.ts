
import { json } from "@/server/guard";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// This is a PUBLIC site key, not a secret.
const TURNSTILE_SITE_KEY = "0x4AAAAAAG9Cj5gJjtZR5FGUh0YkcyuG_B0
";

const MAX_FILE_BYTES = 50 * 1024 * 1024;

export async function GET() {
  return json({
    uploadsEnabled:
      TURNSTILE_SITE_KEY !== "PASTE_YOUR_SITE_KEY_HERE",

    turnstileSiteKey: TURNSTILE_SITE_KEY,

    maxFileBytes: MAX_FILE_BYTES,

    telegramMaxBytes: MAX_FILE_BYTES
  });
}
