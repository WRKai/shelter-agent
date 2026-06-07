import { eq, desc, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { conversations } from "@/lib/db/schema";
import { newConvId } from "@/lib/util/ulid";

export async function createConversation(opts: {
  title?: string;
  model?: string;
  systemPrompt?: string;
} = {}) {
  const now = Date.now();
  const id = newConvId();
  await db.insert(conversations).values({
    id,
    title: opts.title ?? null,
    createdAt: now,
    updatedAt: now,
    archived: 0,
    model: opts.model ?? null,
    systemPrompt: opts.systemPrompt ?? null,
    summaryCursor: null,
    l2Cursor: null,
    messageCount: 0,
    tokenEstimate: 0,
  });
  return id;
}

export async function listConversations(limit = 100) {
  return db
    .select()
    .from(conversations)
    .where(eq(conversations.archived, 0))
    .orderBy(desc(conversations.updatedAt))
    .limit(limit);
}

export async function getConversation(id: string) {
  const rows = await db.select().from(conversations).where(eq(conversations.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function touchConversation(
  id: string,
  delta: { addMessages?: number; addTokens?: number; model?: string } = {}
) {
  const now = Date.now();
  await db
    .update(conversations)
    .set({
      updatedAt: now,
      messageCount: sql`${conversations.messageCount} + ${delta.addMessages ?? 0}`,
      tokenEstimate: sql`${conversations.tokenEstimate} + ${delta.addTokens ?? 0}`,
      ...(delta.model ? { model: delta.model } : {}),
    })
    .where(eq(conversations.id, id));
}

export async function renameConversation(id: string, title: string) {
  await db.update(conversations).set({ title, updatedAt: Date.now() }).where(eq(conversations.id, id));
}

export async function archiveConversation(id: string) {
  await db.update(conversations).set({ archived: 1, updatedAt: Date.now() }).where(eq(conversations.id, id));
}

/**
 * Optimistic lock for summary generation. Returns true if the caller acquired
 * the lock; false if another runner holds it.
 */
export async function tryAcquireSummaryLock(id: string, ttlMs = 60_000): Promise<boolean> {
  const now = Date.now();
  const expiry = now - ttlMs;
  const result = await db
    .update(conversations)
    .set({ summaryLockAt: now })
    .where(
      sql`${conversations.id} = ${id} AND (${conversations.summaryLockAt} IS NULL OR ${conversations.summaryLockAt} < ${expiry})`
    );
  // sqlite-proxy doesn't surface affected row count consistently; do a verification read.
  const row = await getConversation(id);
  return row?.summaryLockAt === now;
}

export async function releaseSummaryLock(id: string) {
  await db.update(conversations).set({ summaryLockAt: null }).where(eq(conversations.id, id));
}

export async function setSummaryCursor(id: string, cursor: string) {
  await db.update(conversations).set({ summaryCursor: cursor }).where(eq(conversations.id, id));
}

export async function setL2Cursor(id: string, cursor: string) {
  await db.update(conversations).set({ l2Cursor: cursor }).where(eq(conversations.id, id));
}
