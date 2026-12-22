"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ACCEPT_ATTRIBUTE, formatBytes, MESSAGES } from "@/lib/media";
import { UploadEngine, type QueueItem } from "@/lib/uploadEngine";
import { useTurnstile } from "./useTurnstile";

interface PublicConfig {
  uploadsEnabled: boolean;
  turnstileSiteKey: string | null;
  maxFileBytes: number;
  telegramMaxBytes: number;
}

const DEFAULT_MAX = 2048 * 1024 * 1024;

export default function UploadSection() {
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [rejected, setRejected] = useState<{ name: string; reason: string }[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { container: turnstileRef, getToken } = useTurnstile(config?.turnstileSiteKey);
  const [engine] = useState(() => new UploadEngine({ maxFileBytes: DEFAULT_MAX }));
  useEffect(() => {
    engine.setTokenProvider(getToken);
  }, [engine, getToken]);
  const items = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);

  useEffect(() => {
    engine.activate();
    return () => engine.dispose();
  }, [engine]);

  useEffect(() => {
    let live = true;
    fetch("/api/config", { cache: "no-store" })
      .then((r) => r.json())
      .then((c: PublicConfig) => {
        if (!live) return;
        setConfig(c);
        engine.setLimits({ maxFileBytes: c.maxFileBytes });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [engine]);

  const counts = useMemo(() => {
    const c = { queued: 0, uploading: 0, delivering: 0, delivered: 0, link_sent: 0, failed: 0 };
    for (const i of items) c[i.status]++;
    return c;
  }, [items]);

  const overall = useMemo(() => {
    const total = items.reduce((s, i) => s + i.size, 0);
    if (!total) return 0;
    const done = items.reduce((s, i) => {
      const p = ["delivering", "delivered", "link_sent"].includes(i.status) ? 100 : i.progress;
      return s + (i.size * p) / 100;
    }, 0);
    return Math.round((done / total) * 100);
  }, [items]);

  const busy = counts.uploading > 0;

  // Warn before leaving while bytes are still being sent.
  useEffect(() => {
    if (!busy) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [busy]);

  const addFiles = useCallback(
    (list: FileList | File[] | null) => {
      if (!list) return;
      const rej = engine.addFiles(Array.from(list));
      setRejected(rej);
    },
    [engine],
  );

  const uploadsDisabled = config?.uploadsEnabled === false;
  const finished = counts.delivered + counts.link_sent;

  return (
    <section id="upload" className="relative z-10 px-4 py-20 sm:py-28" aria-labelledby="upload-title">
      <div className="mx-auto max-w-4xl">
        <div className="mb-10 text-center">
          <p className="font-script text-3xl text-[var(--gold)] sm:text-4xl">Cherish every moment</p>
          <h2 id="upload-title" className="font-display gold-text mt-2 text-3xl font-semibold tracking-[0.1em] sm:text-5xl">
            SHARE YOUR YEGT MEMORIES
          </h2>
          <div className="gold-divider mt-5" aria-hidden="true">
            <Star size={14} />
          </div>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-[#e8dfc6] sm:text-xl">
            Be part of our celebration. Upload your favorite photos and videos and help us preserve these unforgettable
            memories.
          </p>
        </div>

        {uploadsDisabled && (
          <div role="status" className="mb-6 rounded-2xl border border-amber-300/40 bg-amber-300/10 p-4 text-center text-base text-amber-100">
            Uploads are not available yet. Please check back soon.
          </div>
        )}

        {/* Drag & drop area */}
        <div
          className={`dropzone p-6 text-center sm:p-12 ${dragging ? "is-over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            addFiles(e.dataTransfer.files);
          }}
        >
          <div className="pulse-glow mx-auto mb-5 grid h-24 w-24 place-items-center rounded-full border border-[rgba(227,195,111,0.5)] bg-[rgba(227,195,111,0.07)]">
            <svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="url(#ug)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <defs>
                <linearGradient id="ug" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fbe9b0" />
                  <stop offset="1" stopColor="#b98a2f" />
                </linearGradient>
              </defs>
              <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
              <path d="M20 15v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3" />
            </svg>
          </div>
          <p className="font-display text-lg tracking-[0.12em] text-[var(--ivory)] sm:text-xl">
            Drag &amp; drop your photos and videos here
          </p>
          <p className="mt-2 text-base text-[#b9b49f]">or</p>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept={ACCEPT_ATTRIBUTE}
            className="sr-only"
            tabIndex={-1}
            aria-label="Select photos and videos"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = ""; // allow re-selecting the same files
            }}
          />
          <button type="button" className="btn-gold mt-4" onClick={() => inputRef.current?.click()}>
            SELECT PHOTOS &amp; VIDEOS
          </button>
          <p className="mt-5 text-sm text-[#a9a48f] sm:text-base">
            JPG · PNG · WEBP · HEIC · MP4 · MOV and more &nbsp;|&nbsp; up to {formatBytes(config?.maxFileBytes ?? DEFAULT_MAX)} each &nbsp;|&nbsp; no
            limit on how many
          </p>
          <div ref={turnstileRef} className="mt-4 flex justify-center" />
        </div>

        {rejected.length > 0 && (
          <div role="alert" className="mt-4 rounded-2xl border border-red-400/40 bg-red-500/10 p-4 text-base text-red-100">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">Some files could not be added:</p>
              <button type="button" className="text-sm underline" onClick={() => setRejected([])}>
                Dismiss
              </button>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {rejected.slice(0, 8).map((r, i) => (
                <li key={`${r.name}-${i}`} className="break-all">
                  {r.name} — {r.reason}
                </li>
              ))}
              {rejected.length > 8 && <li>…and {rejected.length - 8} more.</li>}
            </ul>
          </div>
        )}

        {/* Queue */}
        {items.length > 0 && (
          <div className="mt-8" aria-live="polite">
            <div className="frame !rounded-3xl !p-4 sm:!p-6">
              <div className="relative z-10">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="font-display text-sm tracking-[0.18em] text-[var(--gold)] sm:text-base">
                    {items.length} FILE{items.length === 1 ? "" : "S"} · {formatBytes(items.reduce((s, i) => s + i.size, 0))}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {counts.failed > 0 && (
                      <button type="button" className="btn-ghost" onClick={() => engine.retryAllFailed()}>
                        RETRY FAILED ({counts.failed})
                      </button>
                    )}
                    {finished > 0 && (
                      <button type="button" className="btn-ghost" onClick={() => engine.clearFinished()}>
                        CLEAR COMPLETED
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-sm text-[#cfc7ad]">
                    <span>
                      Overall progress
                      {counts.delivering > 0 ? ` · ${counts.delivering} delivering to Telegram` : ""}
                    </span>
                    <span className="font-display">{overall}%</span>
                  </div>
                  <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall} aria-label="Overall upload progress">
                    <div className="progress-fill" style={{ width: `${overall}%` }} />
                  </div>
                </div>

                {counts.delivered > 0 && (
                  <div role="status" className="mt-4 whitespace-pre-line rounded-2xl border border-emerald-300/40 bg-emerald-400/10 p-4 text-center text-base leading-relaxed text-emerald-50">
                    {MESSAGES.success}
                    {counts.delivered > 1 && <span className="mt-1 block text-sm text-emerald-200/80">({counts.delivered} files delivered so far)</span>}
                  </div>
                )}
                {counts.link_sent > 0 && (
                  <div role="status" className="mt-3 rounded-2xl border border-sky-300/40 bg-sky-400/10 p-4 text-center text-sm leading-relaxed text-sky-50 sm:text-base">
                    {counts.link_sent} large file{counts.link_sent > 1 ? "s were" : " was"} safely stored. Because {counts.link_sent > 1 ? "they are" : "it is"} too big to be sent as a Telegram
                    attachment, a secure download link was delivered instead.
                  </div>
                )}

                <ul className="mt-5 space-y-3">
                  {items.map((item) => (
                    <FileRow key={item.id} item={item} engine={engine} />
                  ))}
                </ul>

                {counts.queued > 0 && (
                  <div className="mt-6 text-center">
                    <button type="button" className="btn-gold w-full sm:w-auto" disabled={uploadsDisabled} onClick={() => engine.startAll()}>
                      UPLOAD {counts.queued} FILE{counts.queued === 1 ? "" : "S"}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function FileRow({ item, engine }: { item: QueueItem; engine: UploadEngine }) {
  const canRemove = item.status === "queued" || item.status === "failed";
  return (
    <li className="file-row flex items-center gap-3 p-3">
      <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-[rgba(201,162,75,0.3)] bg-[#061636]">
        {item.previewUrl && item.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.previewUrl} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
        ) : item.previewUrl && item.kind === "video" ? (
          <video src={`${item.previewUrl}#t=0.1`} className="h-full w-full object-cover" preload="metadata" muted playsInline />
        ) : (
          <span className="font-display text-xs text-[var(--gold)]">{item.ext.toUpperCase()}</span>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-base text-[var(--ivory)]">{item.name}</p>
        <p className="text-sm text-[#a9a48f]">
          {formatBytes(item.size)} · <StatusText item={item} />
        </p>
        {item.status === "uploading" && (
          <div className="progress-track mt-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.progress} aria-label={`Upload progress for ${item.name}`}>
            <div className="progress-fill" style={{ width: `${item.progress}%` }} />
          </div>
        )}
        {item.status === "failed" && item.error && (
          <p role="alert" className="mt-1 text-sm text-red-300">
            {item.error}
          </p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {item.status === "failed" && (
          <button type="button" className="btn-ghost" onClick={() => engine.retry(item.id)} aria-label={`Retry ${item.name}`}>
            RETRY
          </button>
        )}
        {canRemove && (
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full text-[#b9b49f] transition hover:bg-white/10 hover:text-white"
            onClick={() => engine.remove(item.id)}
            aria-label={`Remove ${item.name} from the list`}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
        {(item.status === "delivered" || item.status === "link_sent") && <span className="text-xl" aria-hidden="true">{item.status === "delivered" ? "✅" : "🔗"}</span>}
      </div>
    </li>
  );
}

function StatusText({ item }: { item: QueueItem }) {
  switch (item.status) {
    case "queued":
      return <span>Ready to upload</span>;
    case "uploading":
      return <span className="text-[var(--gold)]">Uploading… {item.progress}%</span>;
    case "delivering":
      return <span className="text-sky-300">Uploaded · delivering to Telegram…</span>;
    case "delivered":
      return <span className="text-emerald-300">Delivered ✓</span>;
    case "link_sent":
      return <span className="text-sky-300">Stored safely · secure link sent (too large for Telegram)</span>;
    case "failed":
      return <span className="text-red-300">Failed</span>;
  }
}

function Star({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className="sparkle" aria-hidden="true">
      <path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z" />
    </svg>
  );
}
