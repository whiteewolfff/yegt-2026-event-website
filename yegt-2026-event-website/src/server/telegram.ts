import "server-only";
import { sanitize } from "./guard";
import { requireEnv, settings } from "./env";

/**
 * Thin wrapper around Telegram's official Bot API.
 * The bot token is read from the server environment only and never leaves it.
 */

export class TelegramError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    /** Seconds Telegram asked us to wait (HTTP 429). */
    public readonly retryAfter?: number,
  ) {
    super(message);
  }
  /** 4xx (other than 429) means Telegram rejected the request itself – retrying won't help. */
  get permanent(): boolean {
    return this.status >= 400 && this.status < 500 && this.status !== 429 && this.status !== 408;
  }
}

interface TelegramResponse {
  ok: boolean;
  description?: string;
  error_code?: number;
  parameters?: { retry_after?: number };
  result?: { message_id?: number };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function callOnce(method: string, body: FormData | string, isJson: boolean): Promise<number> {
  const { TELEGRAM_BOT_TOKEN } = requireEnv(["TELEGRAM_BOT_TOKEN"]);
  let res: Response;
  try {
    res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`, {
      method: "POST",
      body,
      headers: isJson ? { "Content-Type": "application/json" } : undefined,
      signal: AbortSignal.timeout(110_000),
    });
  } catch (err) {
    // Network error / timeout – transient. Make sure the token can never leak via the message.
    throw new TelegramError(sanitize(err), 599);
  }
  const data = (await res.json().catch(() => null)) as TelegramResponse | null;
  // Confirm Telegram really accepted the request.
  if (res.ok && data?.ok && data.result?.message_id !== undefined) return data.result.message_id;
  throw new TelegramError(
    data?.description ?? `Telegram HTTP ${res.status}`,
    data?.error_code ?? res.status,
    data?.parameters?.retry_after,
  );
}

/**
 * Calls Telegram with exponential backoff for transient failures.
 *  - 429: waits for `retry_after` (if short enough to wait inside this invocation)
 *  - 5xx / network: 1s, 2s, 4s backoff
 * Anything else is thrown to the caller; the durable queue (QStash) retries later.
 */
async function call(method: string, build: () => { body: FormData | string; isJson: boolean }): Promise<number> {
  const maxAttempts = 4;
  for (let attempt = 1; ; attempt++) {
    try {
      const { body, isJson } = build();
      return await callOnce(method, body, isJson);
    } catch (err) {
      if (!(err instanceof TelegramError) || err.permanent || attempt >= maxAttempts) throw err;
      if (err.status === 429) {
        const wait = err.retryAfter ?? 5;
        if (wait > 20) throw err; // too long to sleep in a serverless call – let the queue retry
        await sleep((wait + 1) * 1000);
      } else {
        await sleep(2 ** (attempt - 1) * 1000);
      }
    }
  }
}

export type SendMethod = "photo" | "video" | "document";

const FIELD: Record<SendMethod, string> = { photo: "photo", video: "video", document: "document" };
const API: Record<SendMethod, string> = { photo: "sendPhoto", video: "sendVideo", document: "sendDocument" };

/** Sends a file as an actual Telegram attachment. No caption is ever attached. */
export async function sendFile(
  method: SendMethod,
  bytes: Uint8Array,
  fileName: string,
  mime: string,
): Promise<number> {
  const blob = new Blob([bytes as BlobPart], { type: mime });
  return call(API[method], () => {
    const form = new FormData();
    form.set("chat_id", settings.telegramChatId);
    if (method === "video") form.set("supports_streaming", "true");
    if (method === "document") form.set("disable_content_type_detection", "false");
    form.set(FIELD[method], blob, fileName);
    return { body: form, isJson: false };
  });
}

/** Plain text message – only used for the oversized-file secure-link fallback. */
export async function sendText(text: string): Promise<number> {
  return call("sendMessage", () => ({
    body: JSON.stringify({
      chat_id: settings.telegramChatId,
      text,
      disable_web_page_preview: true,
    }),
    isJson: true,
  }));
}
