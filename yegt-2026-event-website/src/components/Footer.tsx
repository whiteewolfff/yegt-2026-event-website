import { EVENT } from "@/config/event";

export default function Footer() {
  return (
    <footer className="relative z-10 border-t border-[rgba(201,162,75,0.3)] bg-[rgba(3,10,31,0.7)] px-4 py-14 text-center">
      <div className="gold-divider mb-6" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="sparkle"><path d="M12 0c.6 6.4 5.6 11.4 12 12-6.4.6-11.4 5.6-12 12-.6-6.4-5.6-11.4-12-12C6.4 11.4 11.4 6.4 12 0z" /></svg>
      </div>
      <p className="font-script gold-text text-5xl sm:text-6xl">Get Together 2026</p>
      <p className="font-display mt-5 text-sm tracking-[0.24em] text-[var(--gold-light)] sm:text-base">{EVENT.congregation}</p>
      <p className="font-display mx-auto mt-3 max-w-xl text-[0.7rem] leading-relaxed tracking-[0.2em] text-[var(--gold-mid)] sm:text-sm">{EVENT.themeFull}</p>
      <p className="mt-8 text-sm text-[#7f8aa8]">
        {EVENT.organization} · {EVENT.district}
      </p>
    </footer>
  );
}
