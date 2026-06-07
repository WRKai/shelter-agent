import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { summaries, type Summary } from "@/lib/db/schema";
import { newSummaryId } from "@/lib/util/ulid";

export async function getLatestSummary(
  conversationId: string,
  level: number
): Promise<Summary | null> {
  const rows = await db
    .select()
    .from(summaries)
    .where(and(eq(summaries.conversationId, conversationId), eq(summaries.level, level)))
    .orderBy(desc(summaries.createdAt))
    .limit(1);
  return rows[0] ?? null;
}

export async function getL1SummariesAfter(
  conversationId: string,
  l2Cursor: string | null
): Promise<Summary[]> {
  const where = l2Cursor
    ? and(
        eq(summaries.conversationId, conversationId),
        eq(summaries.level, 1),
        gt(summaries.id, l2Cursor)
      )
    : and(eq(summaries.conversationId, conversationId), eq(summaries.level, 1));
  return db.select().from(summaries).where(where).orderBy(asc(summaries.createdAt));
}

export async function countL1SummariesAfter(
  conversationId: string,
  l2Cursor: string | null
): Promise<number> {
  const where = l2Cursor
    ? and(
        eq(summaries.conversationId, conversationId),
        eq(summaries.level, 1),
        gt(summaries.id, l2Cursor)
      )
    : and(eq(summaries.conversationId, conversationId), eq(summaries.level, 1));
  const rows = await db
    .select({ c: sql<number>`COUNT(*)` })
    .from(summaries)
    .where(where);
  return Number(rows[0]?.c ?? 0);
}

export async function insertSummary(opts: {
  conversationId: string;
  level: number;
  fromMessageId: string;
  toMessageId: string;
  text: string;
  tokenCount: number;
}): Promise<string | null> {
  const id = newSummaryId();
  try {
    await db.insert(summaries).values({
      id,
      conversationId: opts.conversationId,
      level: opts.level,
      fromMessageId: opts.fromMessageId,
      toMessageId: opts.toMessageId,
      text: opts.text,
      tokenCount: opts.tokenCount,
      createdAt: Date.now(),
    });
    return id;
  } catch (err) {
    // unique constraint hit → another runner inserted; safe to no-op.
    const msg = String(err);
    if (msg.includes("UNIQUE") || msg.includes("constraint")) return null;
    throw err;
  }
}
