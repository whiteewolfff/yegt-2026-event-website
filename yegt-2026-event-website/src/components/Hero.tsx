import { EVENT } from "@/config/event";

function Wave({ className, flip = false }: { className: string; flip?: boolean }) {
  return (
    <svg
      className={`swoosh ${className}`}
      viewBox="0 0 400 400"
      fill="none"
      aria-hidden="true"
      style={flip ? { transform: "rotate(180deg)" } : undefined}
    >
      <defs>
        <linearGradient id={`wb${flip ? "f" : "n"}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d56c4" />
          <stop offset="1" stopColor="#071f55" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`wg${flip ? "f" : "n"}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fbe9b0" />
          <stop offset="1" stopColor="#b98a2f" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 0H330C250 30 170 70 120 150C80 215 40 250 0 270Z" fill={`url(#wb${flip ? "f" : "n"})`} opacity="0.85" />
      <path d="M0 0H250C190 40 130 80 90 140C60 185 30 215 0 230Z" fill="#0b3a96" opacity="0.7" />
      <path d="M0 270C40 250 80 215 120 150C170 70 250 30 330 0" stroke={`url(#wg${flip ? "f" : "n"})`} strokeWidth="2.5" />
      <path d="M0 230C30 215 60 185 90 140C130 80 190 40 250 0" stroke={`url(#wg${flip ? "f" : "n"})`} strokeWidth="1.5" opacity="0.8" />
      <path d="M0 300C60 270 110 220 150 160C200 85 270 40 360 8" stroke="#e3c36f" strokeWidth="0.8" opacity="0.45" />
      <path d="M0 320C70 285 125 230 165 170C215 95 285 48 380 14" stroke="#e3c36f" strokeWidth="0.8" opacity="0.35" />
    </svg>
  );
}

function Church() {
  return (
    <svg viewBox="0 0 420 150" className="mx-auto h-auto w-[min(78vw,400px)]" fill="none" stroke="url(#cg)" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
      <defs>
        <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbe9b0" />
          <stop offset="1" stopColor="#b98a2f" />
        </linearGradient>
      </defs>
      <path d="M8 140H412" />
      {/* towers + spires */}
      <path d="M32 140V58L47 6l15 52v82M32 58H62" />
      <path d="M358 140V58l15-52 15 52v82M358 58h30" />
      <path d="M40 140V86M54 140V86M366 140V86M380 140V86" opacity="0.6" />
      {/* side wings */}
      <path d="M62 140V104L148 88M358 140V104L272 88" />
      <path d="M80 140v-24a8 8 0 0 1 16 0v24M112 140v-24a8 8 0 0 1 16 0v24M292 140v-24a8 8 0 0 1 16 0v24M324 140v-24a8 8 0 0 1 16 0v24" opacity="0.8" />
      {/* main facade */}
      <path d="M142 140V66L210 24l68 42v74" />
      <path d="M154 66L210 33l56 33" opacity="0.7" />
      <circle cx="210" cy="64" r="9" />
      <circle cx="210" cy="64" r="4.5" opacity="0.7" />
      <path d="M184 140v-40a26 26 0 0 1 52 0v40M196 140v-36a14 14 0 0 1 28 0v36" />
      <path d="M156 140v-28a8 8 0 0 1 16 0v28M248 140v-28a8 8 0 0 1 16 0v28" opacity="0.8" />
      <path d="M205 12h10M210 6v12" opacity="0.9" />
    </svg>
  );
}

function TopOrnament() {
  return (
    <div className="mx-auto flex w-[min(90vw,520px)] items-center gap-2" aria-hidden="true">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent via-[#e3c36f] to-[#e3c36f]" />
      <span className="flex items-center gap-[3px] border border-[#e3c36f] px-1.5 py-0.5">
        <i className="block h-3 w-[3px] bg-[#e3c36f]" />
        <i className="block h-3 w-[3px] bg-[#e3c36f]" />
        <i className="block h-3 w-[3px] bg-[#e3c36f]" />
      </span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent via-[#e3c36f] to-[#e3c36f]" />
    </div>
  );
}

export default function Hero() {
  return (
    <header id="top" className="relative isolate flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-16 text-center sm:py-24">
      <div className="hero-glow" aria-hidden="true" />
      <Wave className="left-0 top-0 w-[62vw] max-w-[560px]" />
      <Wave className="bottom-0 right-0 w-[62vw] max-w-[560px]" flip />

      <div className="relative z-10 mx-auto w-full max-w-4xl">
        <div className="hero-rise" style={{ animationDelay: "0.1s" }}>
          <TopOrnament />
        </div>

        <p className="hero-rise font-display mt-8 text-[0.72rem] leading-relaxed tracking-[0.22em] text-[var(--gold)] sm:text-base" style={{ animationDelay: "0.3s" }}>
          {EVENT.organization}
          <br />
          {EVENT.district}
        </p>

        <div className="hero-rise mt-8" style={{ animationDelay: "0.55s" }}>
          <Church />
          <p className="font-display mt-3 text-sm tracking-[0.2em] text-[var(--gold-light)] sm:text-lg">{EVENT.congregation}</p>
        </div>

        <h1 className="hero-rise relative mt-8 sm:mt-10" style={{ animationDelay: "0.85s" }}>
          <span className="sr-only">{EVENT.title}</span>
          <span aria-hidden="true" className="font-script relative inline-block text-[clamp(4rem,19vw,10rem)] leading-[0.95]">
            <span className="ivory-glow bg-gradient-to-b from-white via-[#fff3cf] to-[#e3c36f] bg-clip-text text-transparent [-webkit-text-fill-color:transparent]">Get Together</span>
            <span className="font-display absolute -right-2 top-[6%] translate-x-full text-[0.16em] tracking-[0.1em] text-[var(--ivory)] sm:text-[0.14em]">2026</span>
          </span>
        </h1>

        <div className="hero-rise mt-6 sm:mt-8" style={{ animationDelay: "1.1s" }}>
          <p className="font-display text-base tracking-[0.12em] text-[var(--gold)] sm:text-2xl">{EVENT.themeLine1}</p>
          <p className="mt-1 font-serif text-xl italic text-[var(--gold-light)] sm:text-3xl">{EVENT.themeLine2}</p>
        </div>

        <div className="hero-rise mt-10 sm:mt-14" style={{ animationDelay: "1.35s" }}>
          <p className="font-display ivory-glow text-[clamp(1.7rem,7vw,3.6rem)] tracking-[0.06em]">{EVENT.dateLabel}</p>
          <p className="font-display mt-1 text-sm tracking-[0.3em] text-[var(--ivory)] sm:text-xl">{EVENT.weekdayTime}</p>
          <p className="font-display mt-6 text-xs tracking-[0.2em] text-[var(--gold-light)] sm:text-base">{EVENT.venue}</p>
        </div>

        <div className="hero-rise mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row" style={{ animationDelay: "1.6s" }}>
          <a href="#countdown" className="btn-gold">
            VIEW COUNTDOWN
          </a>
          <a href="#upload" className="btn-ghost !min-h-[52px] !px-7 !text-[0.8rem]">
            SHARE YOUR MEMORIES
          </a>
        </div>
      </div>
    </header>
  );
}
