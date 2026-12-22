import "server-only";
import { Client, Receiver } from "@upstash/qstash";
import { ConfigError, requireEnv, settings } from "./env";
import { HttpError } from "./guard";

/** Durable background processing via Upstash QStash (retries, backoff, signed callbacks). */
export async function enqueueDelivery(uploadId: string, enqueueCount: number): Promise<void> {
  const env = requireEnv(["QSTASH_TOKEN"]);
  if (!settings.siteUrl) throw new ConfigError(["SITE_URL"]);
  const client = new Client({
    token: env.QSTASH_TOKEN,
    ...(process.env.QSTASH_URL ? { baseUrl: process.env.QSTASH_URL } : {}),
  });
  await client.publishJSON({
    url: `${settings.siteUrl}/api/jobs/deliver`,
    body: { uploadId },
    retries: Number(process.env.QSTASH_RETRIES || 3),
    // Same upload + same enqueue round can never produce two jobs.
    deduplicationId: `${uploadId}-${enqueueCount}`,
    failureCallback: `${settings.siteUrl}/api/jobs/failed`,
  });
}

/** Verifies the QStash signature on a background-job request and returns the raw body. */
export async function verifyQueueRequest(req: Request): Promise<string> {
  const env = requireEnv(["QSTASH_CURRENT_SIGNING_KEY", "QSTASH_NEXT_SIGNING_KEY"]);
  const body = await req.text();
  const signature = req.headers.get("upstash-signature");
  if (!signature) throw new HttpError(401, "Unauthorized");
  const receiver = new Receiver({
    currentSigningKey: env.QSTASH_CURRENT_SIGNING_KEY,
    nextSigningKey: env.QSTASH_NEXT_SIGNING_KEY,
  });
  let valid = false;
  try {
    valid = await receiver.verify({ signature, body });
  } catch {
    valid = false;
  }
  if (!valid) throw new HttpError(401, "Unauthorized");
  return body;
}
