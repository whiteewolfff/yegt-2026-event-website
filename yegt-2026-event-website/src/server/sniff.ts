import "server-only";
/**
 * Magic-number validation: confirms the stored bytes really look like the
 * media type claimed by the visitor (defence against renamed executables etc).
 */
function ascii(b: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...b.slice(start, end));
}

export function looksLikeMedia(head: Uint8Array, ext: string): boolean {
  if (head.length < 12) return false;
  const b = head;
  switch (ext) {
    case "jpg":
    case "jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "png":
      return b[0] === 0x89 && ascii(b, 1, 4) === "PNG";
    case "gif":
      return ascii(b, 0, 3) === "GIF";
    case "webp":
      return ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 12) === "WEBP";
    case "avi":
      return ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 11) === "AVI";
    case "webm":
    case "mkv":
      return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;
    case "heic":
    case "heif":
    case "mp4":
    case "m4v":
    case "mov":
    case "3gp":
      // ISO base media file format: bytes 4..8 are "ftyp" (QuickTime may also use moov/mdat/wide/free).
      return ["ftyp", "moov", "mdat", "wide", "free", "skip"].includes(ascii(b, 4, 8));
    default:
      return false;
  }
}
