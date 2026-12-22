import "server-only";
import { Redis } from "@upstash/redis";
import { requireEnv } from "./env";

let client: Redis | null = null;

/** Upstash Redis (REST) – works on any serverless runtime, no TCP connections. */
export function getRedis(): Redis {
  if (client) return client;
  const env = requireEnv(["UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]);
  client = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });
  return client;
}

/** Fixed-window rate limiter. Returns true if the call is allowed. */
export async function rateLimit(
  bucket: string,
  id: string,
  limit: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; retryAfter: number }> {
  const redis = getRedis();
  const window = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = `yegt:rl:${bucket}:${id}:${window}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, windowSeconds + 5);
  const retryAfter = windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds);
  return { allowed: count <= limit, retryAfter };
}
