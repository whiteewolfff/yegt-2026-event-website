/**
 * ============================================================
 *  YEGT 2026 – SINGLE SOURCE OF TRUTH FOR EVENT SETTINGS
 * ============================================================
 *  Edit the countdown targets here. Always keep the explicit
 *  "+08:00" offset so the countdown is correct for every visitor,
 *  no matter which time zone their device is set to.
 */

/** Philippine Standard Time, fixed UTC+08:00 (the Philippines has no DST). */
export const EVENT_TIME_ZONE = "Asia/Manila";

/** Countdown #1 – Year-End Get Together (December 28, 2026, 5:00 PM PHT). */
export const GET_TOGETHER_TARGET = "2026-12-28T17:00:00+08:00";

/**
 * Countdown #2 – Lokal ng Maliwalo: Road to Centennial.
 * No exact time was provided, so it starts at midnight (00:00) PHT on
 * May 8, 2027. Change this single line whenever a time is confirmed.
 */
export const ROAD_TO_CENTENNIAL_TARGET = "2027-05-08T00:00:00+08:00";

export const EVENT = {
  title: "GET TOGETHER 2026",
  organization: "CHRISTIAN FAMILY ORGANIZATIONS",
  district: "ECCLESIASTICAL DISTRICT OF TARLAC CITY, TARLAC",
  congregation: "LOCAL CONGREGATION OF MALIWALO",
  themeLine1: "99 YEARS OF LEGACY:",
  themeLine2: "The Prelude To A Century",
  themeFull: "99 YEARS OF LEGACY: THE PRELUDE TO A CENTURY",
  dateLabel: "DECEMBER 28, 2026",
  weekdayTime: "MONDAY | 5:00 PM",
  venue: "BAYANIHAN INSTITUTE COVERED COURT",
} as const;

export const TELEGRAM_PUBLIC = {
  username: "@MALIWALOYEGT2026",
  url: "https://t.me/MALIWALOYEGT2026",
  /** Put the ORIGINAL QR image at public/images/telegram-qr.png (see README). */
  qrImage: "/images/telegram-qr.png",
} as const;
