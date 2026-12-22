export const dynamic = "force-dynamic";

/** Server clock, used by the countdowns to correct a visitor's wrong device clock. */
export async function GET() {
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
