import { formatBytes, resolveMedia, type MediaKind } from "./media";

/**
 * Browser-side upload engine (framework independent).
 *
 *   select → queue → [session] → init → PUT straight to private storage (single or multipart)
 *          → complete → poll delivery status → delivered / link_sent / failed
 *
 * Every file keeps ONE stable upload id for its whole life, so retries can never
 * produce a duplicate delivery on the server.
 */

export type ItemStatus = "queued" | "uploading" | "delivering" | "delivered" | "link_sent" | "failed";

export interface QueueItem {
  id: string;
  name: string;
  size: number;
  kind: MediaKind;
  ext: string;
  previewUrl: string | null;
  status: ItemStatus;
  /** 0–100 bytes sent to storage */
  progress: number;
  error: string | null;
}

export interface EngineLimits {
  maxFileBytes: number;
}

const FILE_CONCURRENCY = 3;
const PART_CONCURRENCY = 4;
const PUT_ATTEMPTS = 4;

class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Fallback for very old browsers (RFC 4122 v4).
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

interface InitSingle {
  uploadId: string;
  state: "upload";
  mode: "single";
  contentType: string;
  url: string;
}
interface InitMultipart {
  uploadId: string;
  state: "upload";
  mode: "multipart";
  contentType: string;
  partSize: number;
  parts: { partNumber: number; url: string }[];
}
interface InitDone {
  uploadId: string;
  state: "done" | "stored";
  status: string;
}
type InitResponse = InitSingle | InitMultipart | InitDone;

export class UploadEngine {
  items: QueueItem[] = [];
  private files = new Map<string, File>();
  private listeners = new Set<() => void>();
  private pending: string[] = [];
  private active = 0;
  private session: { token: string; expiresAt: number } | null = null;
  private sessionPromise: Promise<string> | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private pollStart = new Map<string, number>();
  private disposed = false;

  /** Returns a Cloudflare Turnstile token (or undefined when Turnstile is not configured). */
  private getTurnstileToken: () => Promise<string | undefined> = async () => undefined;

  constructor(private limits: EngineLimits) {}

  setTokenProvider(fn: () => Promise<string | undefined>) {
    this.getTurnstileToken = fn;
  }

  setLimits(limits: EngineLimits) {
    this.limits = limits;
  }

  /* ---------- store plumbing (useSyncExternalStore) ---------- */

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getSnapshot = () => this.items;

  private emit() {
    if (this.disposed) return;
    for (const l of this.listeners) l();
  }

  private update(id: string, patch: Partial<QueueItem>) {
    this.items = this.items.map((i) => (i.id === id ? { ...i, ...patch } : i));
    this.emit();
  }

  /** Re-arms the engine (React StrictMode mounts effects twice in development). */
  activate() {
    this.disposed = false;
  }

  dispose() {
    this.disposed = true;
    if (this.pollTimer) clearTimeout(this.pollTimer);
    for (const i of this.items) if (i.previewUrl) URL.revokeObjectURL(i.previewUrl);
  }

  /* ---------- queue management ---------- */

  addFiles(list: File[]): { name: string; reason: string }[] {
    const rejected: { name: string; reason: string }[] = [];
    const fresh: QueueItem[] = [];
    for (const file of list) {
      const media = resolveMedia(file.name, file.type);
      if (!media) {
        rejected.push({ name: file.name, reason: "Unsupported file type. Please choose a photo or video." });
        continue;
      }
      if (file.size === 0) {
        rejected.push({ name: file.name, reason: "This file is empty." });
        continue;
      }
      if (file.size > this.limits.maxFileBytes) {
        rejected.push({ name: file.name, reason: `Larger than the ${formatBytes(this.limits.maxFileBytes)} limit.` });
        continue;
      }
      const dupe = [...this.files.entries()].some(
        ([id, f]) =>
          f.name === file.name &&
          f.size === file.size &&
          f.lastModified === file.lastModified &&
          this.items.some((i) => i.id === id),
      );
      if (dupe) {
        rejected.push({ name: file.name, reason: "Already in your list." });
        continue;
      }
      const id = uuid();
      this.files.set(id, file);
      const previewable = media.kind === "video" || ["jpg", "jpeg", "png", "webp", "gif"].includes(media.ext);
      fresh.push({
        id,
        name: file.name,
        size: file.size,
        kind: media.kind,
        ext: media.ext,
        previewUrl: previewable ? URL.createObjectURL(file) : null,
        status: "queued",
        progress: 0,
        error: null,
      });
    }
    if (fresh.length) {
      this.items = [...this.items, ...fresh];
      this.emit();
    }
    return rejected;
  }

  remove(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (!item || item.status === "uploading" || item.status === "delivering") return;
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    this.files.delete(id);
    this.pending = this.pending.filter((p) => p !== id);
    this.items = this.items.filter((i) => i.id !== id);
    this.emit();
  }

  clearFinished() {
    for (const i of this.items) {
      if ((i.status === "delivered" || i.status === "link_sent") && i.previewUrl) URL.revokeObjectURL(i.previewUrl);
      if (i.status === "delivered" || i.status === "link_sent") this.files.delete(i.id);
    }
    this.items = this.items.filter((i) => i.status !== "delivered" && i.status !== "link_sent");
    this.emit();
  }

  /** Starts uploading every queued file (and retries nothing else). */
  startAll() {
    for (const i of this.items) if (i.status === "queued") this.enqueue(i.id);
    this.pump();
  }

  retry(id: string) {
    const item = this.items.find((i) => i.id === id);
    if (!item || item.status !== "failed") return;
    this.enqueue(id);
    this.pump();
  }

  retryAllFailed() {
    for (const i of this.items) if (i.status === "failed") this.enqueue(i.id);
    this.pump();
  }

  private enqueue(id: string) {
    if (this.pending.includes(id)) return;
    this.update(id, { status: "uploading", progress: 0, error: null });
    this.pending.push(id);
  }

  private pump() {
    while (this.active < FILE_CONCURRENCY && this.pending.length > 0) {
      const id = this.pending.shift()!;
      this.active++;
      void this.process(id).finally(() => {
        this.active--;
        this.pump();
      });
    }
  }

  /* ---------- per-file pipeline ---------- */

  private async process(id: string) {
    const file = this.files.get(id);
    if (!file) return;
    try {
      const status = await this.uploadOne(id, file);
      this.applyServerStatus(id, status);
    } catch (err) {
      this.update(id, {
        status: "failed",
        error: err instanceof Error ? err.message : "Upload failed. Please try again.",
      });
    }
    this.schedulePoll(1500);
  }

  private applyServerStatus(id: string, status: string) {
    if (status === "delivered") this.update(id, { status: "delivered", progress: 100, error: null });
    else if (status === "link_sent") this.update(id, { status: "link_sent", progress: 100, error: null });
    else if (status === "failed") {
      this.update(id, { status: "failed", error: "Delivery to Telegram failed. Tap retry to try again." });
    } else {
      this.pollStart.set(id, this.pollStart.get(id) ?? Date.now());
      this.update(id, { status: "delivering", progress: 100, error: null });
    }
  }

  private async uploadOne(id: string, file: File): Promise<string> {
    const init = await this.api<InitResponse>("/api/uploads/init", {
      id,
      fileName: file.name,
      contentType: file.type,
      size: file.size,
    });

    if (init.state === "done") return init.status;
    let parts: { partNumber: number; etag: string }[] | undefined;

    if (init.state === "upload") {
      if (init.mode === "single") {
        await this.putWithRetry(init.url, file, init.contentType, (loaded) =>
          this.update(id, { progress: Math.min(99, Math.round((loaded / file.size) * 100)) }),
        );
      } else {
        parts = await this.uploadParts(id, file, init);
      }
    }
    const res = await this.api<{ status: string }>("/api/uploads/complete", { id, parts });
    return res.status;
  }

  private async uploadParts(id: string, file: File, plan: InitMultipart) {
    const loadedByPart = new Map<number, number>();
    const results: { partNumber: number; etag: string }[] = [];
    const queue = [...plan.parts];
    const report = () => {
      let total = 0;
      for (const v of loadedByPart.values()) total += v;
      this.update(id, { progress: Math.min(99, Math.round((total / file.size) * 100)) });
    };
    const worker = async () => {
      for (;;) {
        const part = queue.shift();
        if (!part) return;
        const start = (part.partNumber - 1) * plan.partSize;
        const blob = file.slice(start, Math.min(start + plan.partSize, file.size));
        const etag = await this.putWithRetry(part.url, blob, plan.contentType, (loaded) => {
          loadedByPart.set(part.partNumber, loaded);
          report();
        });
        if (!etag) {
          throw new Error("Storage did not confirm a part. Please retry.");
        }
        loadedByPart.set(part.partNumber, blob.size);
        report();
        results.push({ partNumber: part.partNumber, etag });
      }
    };
    await Promise.all(Array.from({ length: Math.min(PART_CONCURRENCY, plan.parts.length) }, worker));
    return results;
  }

  /** PUT with progress + exponential backoff. Returns the ETag header (needed for multipart). */
  private async putWithRetry(
    url: string,
    body: Blob,
    contentType: string,
    onProgress: (loaded: number) => void,
  ): Promise<string> {
    let lastError: Error = new Error("Upload failed");
    for (let attempt = 1; attempt <= PUT_ATTEMPTS; attempt++) {
      try {
        return await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("PUT", url);
          xhr.setRequestHeader("Content-Type", contentType);
          xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded);
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve((xhr.getResponseHeader("ETag") || "").trim());
            } else {
              const e = new ApiError(`Storage rejected the upload (${xhr.status}).`, xhr.status);
              reject(e);
            }
          };
          xhr.onerror = () => reject(new ApiError("Network problem while uploading.", 0));
          xhr.ontimeout = () => reject(new ApiError("The upload timed out.", 0));
          xhr.send(body);
        });
      } catch (err) {
        lastError = err instanceof Error ? err : lastError;
        const status = err instanceof ApiError ? err.status : 0;
        const retryable = status === 0 || status >= 500 || status === 429;
        if (!retryable || attempt === PUT_ATTEMPTS) break;
        onProgress(0);
        await sleep(2 ** (attempt - 1) * 1000);
      }
    }
    throw lastError;
  }

  /* ---------- API helpers ---------- */

  private async ensureSession(force = false): Promise<string> {
    if (!force && this.session && this.session.expiresAt - Date.now() > 5 * 60_000) return this.session.token;
    if (!this.sessionPromise) {
      this.sessionPromise = (async () => {
        const turnstileToken = await this.getTurnstileToken();
        const res = await fetch("/api/uploads/session", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ turnstileToken }),
        });
        const data = (await res.json().catch(() => ({}))) as { token?: string; expiresAt?: number; error?: string };
        if (!res.ok || !data.token) throw new ApiError(data.error || "Could not start the upload session.", res.status);
        this.session = { token: data.token, expiresAt: data.expiresAt ?? Date.now() + 3_000_000 };
        return data.token;
      })().finally(() => {
        this.sessionPromise = null;
      });
    }
    return this.sessionPromise;
  }

  private async api<T>(path: string, body: unknown, retried = false): Promise<T> {
    const token = await this.ensureSession(retried);
    let res: Response;
    try {
      res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
    } catch {
      throw new ApiError("Network problem. Please check your connection and retry.", 0);
    }
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (res.status === 401 && !retried) return this.api<T>(path, body, true);
    if (res.status === 429 && !retried) {
      const wait = Math.min(Number(res.headers.get("Retry-After")) || 5, 30);
      await sleep(wait * 1000);
      return this.api<T>(path, body, true);
    }
    if (!res.ok) throw new ApiError(data.error || "Something went wrong. Please try again.", res.status);
    return data;
  }

  /* ---------- delivery status polling ---------- */

  private schedulePoll(delay: number) {
    if (this.pollTimer || this.disposed) return;
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      void this.poll();
    }, delay);
  }

  private async poll() {
    const waiting = this.items.filter((i) => i.status === "delivering");
    if (waiting.length === 0 || this.disposed) return;
    for (let i = 0; i < waiting.length; i += 50) {
      const ids = waiting.slice(i, i + 50).map((w) => w.id);
      try {
        const res = await fetch(`/api/uploads/status?ids=${ids.join(",")}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { uploads: { id: string; status: string }[] };
          for (const u of data.uploads) {
            const current = this.items.find((x) => x.id === u.id);
            if (current?.status === "delivering") this.applyServerStatus(u.id, u.status);
          }
        }
      } catch {
        /* transient – try again on next tick */
      }
    }
    if (this.items.some((i) => i.status === "delivering")) {
      const oldest = Math.min(...[...this.pollStart.values(), Date.now()]);
      this.schedulePoll(Date.now() - oldest > 120_000 ? 10_000 : 2_500);
    }
  }
}
