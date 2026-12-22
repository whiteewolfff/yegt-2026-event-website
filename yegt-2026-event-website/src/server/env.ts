import "server-only";

/**
 * All server-side configuration is read lazily from process.env.
 * NOTHING in this file is ever imported by client components ("server-only").
 */

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

export class ConfigError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Missing configuration: ${missing.join(", ")}`);
  }
}

export function requireEnv(names: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const n of names) {
    const v = process.env[n];
    if (!v) missing.push(n);
    else out[n] = v;
  }
  if (missing.length) throw new ConfigError(missing);
  return out;
}

export const MB = 1024 * 1024;

export const settings = {
  get siteUrl(): string {
    return (process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL || "").replace(/\/+$/, "");
  },
  get telegramChatId(): string {
    return process.env.TELEGRAM_CHAT_ID || "1789332292";
  },
  /** Largest single file visitors may upload. Default 2 GB. */
  get maxFileBytes(): number {
    return num("MAX_FILE_SIZE_MB", 2048) * MB;
  },
  /** Largest file Telegram's cloud Bot API accepts for upload (50 MB). */
  get telegramMaxBytes(): number {
    return num("TELEGRAM_MAX_UPLOAD_MB", 50) * MB;
  },
  /** Photos above this size are sent as documents (Telegram photo limit: 10 MB). */
  get telegramPhotoMaxBytes(): number {
    return 10 * MB;
  },
  get deleteAfterSuccess(): boolean {
    return bool("DELETE_AFTER_SUCCESS", true);
  },
  /** Lifetime of the secure download link for files too big for Telegram (max 168h = 7 days for SigV4). */
  get linkExpirySeconds(): number {
    return Math.min(num("LINK_EXPIRY_HOURS", 168), 168) * 3600;
  },
  get maxConcurrentDeliveries(): number {
    return Math.floor(num("MAX_CONCURRENT_DELIVERIES", 4));
  },
  /** Per-IP limits per 10 minute window (generous: event venues share Wi-Fi/NAT). */
  get rateLimitInit(): number {
    return Math.floor(num("RATE_LIMIT_UPLOADS_PER_10_MIN", 600));
  },
  get turnstileSecret(): string {
    return process.env.TURNSTILE_SECRET_KEY || "";
  },
  get turnstileSiteKey(): string {
    return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";
  },
};
