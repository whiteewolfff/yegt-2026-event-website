"use client";

import { useEffect, useMemo, useState } from "react";

interface CountdownProps {
  /** ISO-8601 timestamp WITH explicit offset, e.g. 2026-12-28T17:00:00+08:00 */
  target: string;
  id: string;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  dateLine: string;
  /** Shown instead of the cards when the target moment has passed. */
  doneMessage: string;
}

/* ---- Server clock offset (so a wrong device clock can't skew the countdown) ---- */
let offsetPromise: Promise<number> | null = null;
function getServerOffset(): Promise<number> {
  if (!offsetPromise) {
    offsetPromise = (async () => {
      try {
        const t0 = Date.now();
        const res = await fetch("/api/time", { cache: "no-store" });
        const { now } = (await res.json()) as { now: number };
        const t1 = Date.now();
        return now + (t1 - t0) / 2 - t1;
      } catch {
        return 0;
      }
    })();
  }
  return offsetPromise;
}

function split(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  return {
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}

export default function Countdown({ target, id, eyebrow, titleLine1, titleLine2, dateLine, doneMessage }: CountdownProps) {
  // Absolute instant – independent of the visitor's time zone because the string carries +08:00.
  const targetMs = useMemo(() => Date.parse(target), [target]);
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    let offset = 0;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = () => {
      if (stopped) return;
      const now = Date.now() + offset;
      setRemaining(targetMs - now);
      // Re-align to the next whole second to avoid drift.
      timer = setTimeout(tick, 1000 - (now % 1000) + 5);
    };
    tick();
    getServerOffset().then((o) => {
      offset = o;
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [targetMs]);

  const ready = remaining !== null;
  const done = ready && remaining <= 0;
  const t = split(remaining ?? 0);
  const pad = (n: number) => String(n).padStart(2, "0");

  const cards: { label: string; value: string }[] = [
    { label: "DAYS", value: ready ? String(t.days) : "–" },
    { label: "HOURS", value: ready ? pad(t.hours) : "–" },
    { label: "MINUTES", value: ready ? pad(t.minutes) : "–" },
    { label: "SECONDS", value: ready ? pad(t.seconds) : "–" },
  ];

  return (
    <div className="frame mx-auto max-w-5xl" role="timer" aria-labelledby={`${id}-title`}>
      <span className="frame-corner tl" aria-hidden="true" />
      <span className="frame-corner tr" aria-hidden="true" />
      <span className="frame-corner bl" aria-hidden="true" />
      <span className="frame-corner br" aria-hidden="true" />

      <div className="relative z-10 text-center">
        <p className="font-script text-4xl leading-none text-[var(--gold)] sm:text-5xl">{eyebrow}</p>
        <h2 id={`${id}-title`} className="font-display mt-3 text-[clamp(1.35rem,4.6vw,3.1rem)] font-semibold leading-[1.18] tracking-[0.12em]">
          <span className="gold-text block">{titleLine1}</span>
          <span className="gold-text-deep block">{titleLine2}</span>
        </h2>

        <div className="gold-divider my-6 sm:my-8" aria-hidden="true">
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" className="sparkle"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z" /></svg>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="sparkle"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z" /></svg>
          <svg width="8" height="8" viewBox="0 0 24 24" fill="currentColor" className="sparkle"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z" /></svg>
        </div>

        {done ? (
          <div className="pulse-glow mx-auto my-4 max-w-2xl rounded-3xl border border-[rgba(227,195,111,0.5)] bg-[rgba(6,22,54,0.7)] px-6 py-10">
            <p className="font-display shimmer-text text-2xl font-semibold tracking-[0.14em] sm:text-4xl">{doneMessage}</p>
          </div>
        ) : (
          <div className="cd-grid">
            {cards.map((c) => (
              <div key={c.label} className="cd-card">
                <span key={c.value} className="cd-number tick" aria-hidden={false}>
                  {c.value}
                </span>
                <span className="cd-label">{c.label}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-7 sm:mt-9">
          <div className="date-pill">
            <p className="font-display text-[0.62rem] tracking-[0.32em] text-[var(--gold-mid)] sm:text-xs">EVENT DATE</p>
            <p className="mt-1 text-lg tracking-wide text-[var(--ivory)] sm:text-2xl">{dateLine}</p>
            <p className="font-display mt-1 text-[0.7rem] tracking-[0.3em] text-[var(--gold)] sm:text-sm">PHILIPPINE TIME</p>
          </div>
        </div>
      </div>
    </div>
  );
}
