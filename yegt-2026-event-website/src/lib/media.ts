/**
 * Shared (browser + server) media-type rules.
 * Extension → canonical MIME type. Mobile browsers frequently report an empty
 * or generic MIME type for HEIC / MOV files, so the extension is the fallback.
 */
export type MediaKind = "image" | "video";

interface MediaRule {
  mime: string;
  kind: MediaKind;
}

export const MEDIA_BY_EXTENSION: Record<string, MediaRule> = {
  jpg: { mime: "image/jpeg", kind: "image" },
  jpeg: { mime: "image/jpeg", kind: "image" },
  png: { mime: "image/png", kind: "image" },
  webp: { mime: "image/webp", kind: "image" },
  gif: { mime: "image/gif", kind: "image" },
  heic: { mime: "image/heic", kind: "image" },
  heif: { mime: "image/heif", kind: "image" },
  mp4: { mime: "video/mp4", kind: "video" },
  m4v: { mime: "video/x-m4v", kind: "video" },
  mov: { mime: "video/quicktime", kind: "video" },
  webm: { mime: "video/webm", kind: "video" },
  "3gp": { mime: "video/3gpp", kind: "video" },
  avi: { mime: "video/x-msvideo", kind: "video" },
  mkv: { mime: "video/x-matroska", kind: "video" },
};

/** MIME types a browser/OS may legitimately report for each canonical type. */
const MIME_ALIASES: Record<string, string[]> = {
  "image/jpeg": ["image/jpeg", "image/jpg", "image/pjpeg"],
  "image/heic": ["image/heic", "image/heif", "image/heic-sequence"],
  "image/heif": ["image/heic", "image/heif", "image/heif-sequence"],
  "video/mp4": ["video/mp4"],
  "video/x-m4v": ["video/x-m4v", "video/mp4"],
  "video/quicktime": ["video/quicktime"],
  "video/3gpp": ["video/3gpp", "video/3gp"],
  "video/x-msvideo": ["video/x-msvideo", "video/avi", "video/vnd.avi"],
  "video/x-matroska": ["video/x-matroska", "video/matroska"],
};

export const ACCEPT_ATTRIBUTE = [
  ...Object.keys(MEDIA_BY_EXTENSION).map((e) => `.${e}`),
  "image/*",
  "video/*",
].join(",");

export function getExtension(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx === -1 ? "" : fileName.slice(idx + 1).toLowerCase();
}

export interface ResolvedMedia {
  mime: string;
  kind: MediaKind;
  ext: string;
}

/**
 * Resolve a file to an allowed media type, or return null if unsupported.
 * The declared MIME (if any) must agree with the extension.
 */
export function resolveMedia(fileName: string, declaredMime: string): ResolvedMedia | null {
  const ext = getExtension(fileName);
  const rule = MEDIA_BY_EXTENSION[ext];
  if (!rule) return null;
  const declared = declaredMime.trim().toLowerCase();
  if (declared && declared !== "application/octet-stream") {
    const allowed = MIME_ALIASES[rule.mime] ?? [rule.mime];
    if (!allowed.includes(declared)) return null;
  }
  return { mime: rule.mime, kind: rule.kind, ext };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(value >= 100 ? 0 : 1)} ${units[i]}`;
}

/** Messages shown to visitors – kept in one place. */
export const MESSAGES = {
  success: "Your file has been successfully uploaded! ✅\nYour file has now been added to our YEGT '26 memories.",
} as const;
