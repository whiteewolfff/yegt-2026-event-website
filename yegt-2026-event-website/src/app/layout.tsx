import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "GET TOGETHER 2026 · Local Congregation of Maliwalo",
  description:
    "Christian Family Organizations – Ecclesiastical District of Tarlac City, Tarlac. 99 Years of Legacy: The Prelude To A Century. December 28, 2026, 5:00 PM, Bayanihan Institute Covered Court.",
  openGraph: {
    title: "GET TOGETHER 2026",
    description: "99 Years of Legacy: The Prelude To A Century – Local Congregation of Maliwalo",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#030a1f",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,600&family=Great+Vibes&display=swap"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
