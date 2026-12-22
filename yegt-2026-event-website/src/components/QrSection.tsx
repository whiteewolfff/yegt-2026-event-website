"use client";

import { useState } from "react";
import { TELEGRAM_PUBLIC } from "@/config/event";

function TelegramGlyph({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z" />
    </svg>
  );
}

export default function QrSection() {
  const [missing, setMissing] = useState(false);

  return (
    <section id="connect" className="relative z-10 px-4 py-20 sm:py-28" aria-labelledby="qr-title">
      <div className="mx-auto max-w-3xl text-center">
        <p className="font-script text-3xl text-[var(--gold)] sm:text-4xl">Stay connected</p>
        <h2 id="qr-title" className="font-display gold-text mt-2 text-3xl font-semibold tracking-[0.1em] sm:text-5xl">
          SCAN TO CONNECT WITH US
        </h2>
        <div className="gold-divider mt-5" aria-hidden="true">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="sparkle"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z" /></svg>
        </div>

        <div className="mt-10 flex justify-center">
          <div className="pulse-glow w-full max-w-[380px] rounded-[34px] border border-[rgba(227,195,111,0.55)] bg-white p-4 shadow-[0_28px_70px_rgba(0,0,0,0.55)] sm:p-5">
            {missing ? (
              <div className="grid aspect-square place-items-center rounded-2xl bg-[#f3f5fa] p-6 text-center text-[#1b2a4e]">
                <div>
                  <div className="mx-auto mb-3 grid h-16 w-16 place-items-center rounded-full bg-[#229ed9] text-white">
                    <TelegramGlyph />
                  </div>
                  <p className="font-display text-sm tracking-[0.1em]">{TELEGRAM_PUBLIC.username}</p>
                  <p className="mt-2 text-base">Tap the button below to open our Telegram.</p>
                </div>
              </div>
            ) : (
              <a href={TELEGRAM_PUBLIC.url} target="_blank" rel="noopener noreferrer" aria-label={`Open ${TELEGRAM_PUBLIC.username} on Telegram`}>
                {/* Plain <img>: the original QR must never be re-encoded, resized or recoloured by an optimiser. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={TELEGRAM_PUBLIC.qrImage}
                  alt={`Telegram QR code for ${TELEGRAM_PUBLIC.username}`}
                  className="block h-auto w-full rounded-2xl"
                  loading="lazy"
                  decoding="async"
                  onError={() => setMissing(true)}
                />
              </a>
            )}
            <p className="font-display mt-3 text-lg font-semibold tracking-[0.06em] text-[#16244a] sm:text-xl">{TELEGRAM_PUBLIC.username}</p>
          </div>
        </div>

        <a href={TELEGRAM_PUBLIC.url} target="_blank" rel="noopener noreferrer" className="btn-gold mt-10">
          <TelegramGlyph size={20} />
          OPEN {TELEGRAM_PUBLIC.username.toUpperCase()}
        </a>
        <p className="mt-4 text-base text-[#b9b49f]">
          Or visit{" "}
          <a href={TELEGRAM_PUBLIC.url} target="_blank" rel="noopener noreferrer" className="text-[var(--gold)] underline underline-offset-4">
            t.me/MALIWALOYEGT2026
          </a>
        </p>
      </div>
    </section>
  );
}
