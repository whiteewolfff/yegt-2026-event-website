import Countdown from "@/components/Countdown";
import Footer from "@/components/Footer";
import Hero from "@/components/Hero";
import Particles from "@/components/Particles";
import QrSection from "@/components/QrSection";
import Reveal from "@/components/Reveal";
import UploadSection from "@/components/UploadSection";
import { GET_TOGETHER_TARGET, ROAD_TO_CENTENNIAL_TARGET } from "@/config/event";

export default function HomePage() {
  return (
    <>
      <noscript>
        <style>{".reveal{opacity:1!important;transform:none!important}.hero-rise{opacity:1!important;animation:none!important}"}</style>
      </noscript>
      <Particles />
      <main className="relative">
        <Hero />

        {/* SECTION 2 – FIRST COUNTDOWN */}
        <section id="countdown" className="relative z-10 px-3 pb-10 pt-16 sm:px-6 sm:pt-24" aria-label="Countdown to the Year-End Get Together">
          <Reveal>
            <Countdown
              id="cd-event"
              target={GET_TOGETHER_TARGET}
              eyebrow="Save the date"
              titleLine1="COUNTDOWN TO OUR YEAR-END GET"
              titleLine2="TOGETHER"
              dateLine="DECEMBER 28, 2026 – 5:00 PM"
              doneMessage="THE DAY HAS ARRIVED!"
            />
          </Reveal>
        </section>

        {/* SECTION 3 – SECOND COUNTDOWN */}
        <section id="centennial" className="relative z-10 px-3 py-10 sm:px-6 sm:py-16" aria-label="Lokal ng Maliwalo Road to Centennial countdown">
          <Reveal>
            <Countdown
              id="cd-centennial"
              target={ROAD_TO_CENTENNIAL_TARGET}
              eyebrow="Journey to a century"
              titleLine1="LOKAL NG MALIWALO"
              titleLine2="ROAD TO CENTENNIAL"
              dateLine="MAY 8, 2027"
              doneMessage="THE ROAD TO CENTENNIAL HAS ARRIVED!"
            />
          </Reveal>
        </section>

        {/* SECTION 4 – UPLOADS */}
        <Reveal>
          <UploadSection />
        </Reveal>

        {/* SECTION 5 – TELEGRAM QR */}
        <Reveal>
          <QrSection />
        </Reveal>
      </main>
      {/* SECTION 6 – FOOTER */}
      <Footer />
    </>
  );
}
