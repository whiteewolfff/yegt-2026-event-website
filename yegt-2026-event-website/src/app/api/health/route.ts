export const dynamic = "force-dynamic";

/** Liveness probe. Checks the optional local database only when one is configured. */
export async function GET() {
  try {
    if (process.env.DATABASE_URL) {
      const [{ db }, { sql }] = await Promise.all([import("@/db"), import("drizzle-orm")]);
      await db.execute(sql`select 1`);
    }
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
