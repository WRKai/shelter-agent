import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { embeddingsLog, type EmbeddingLog } from "@/lib/db/schema";

export async function getEmbeddingLog(messageId: string): Promise<EmbeddingLog | null> {
  const rows = await db
    .select()
    .from(embeddingsLog)
    .where(eq(embeddingsLog.messageId, messageId))
    .limit(1);
  return rows[0] ?? null;
}

export async function getEmbeddingLogs(messageIds: string[]): Promise<EmbeddingLog[]> {
  if (messageIds.length === 0) return [];
  return db.select().from(embeddingsLog).where(inArray(embeddingsLog.messageId, messageIds));
}

export async function upsertEmbeddingLog(opts: {
  messageId: string;
  conversationId: string;
  vectorId: string;
  contentHash: string;
  model: string;
  dims: number;
}) {
  const existing = await getEmbeddingLog(opts.messageId);
  if (existing) {
    await db
      .update(embeddingsLog)
      .set({
        contentHash: opts.contentHash,
        vectorId: opts.vectorId,
        model: opts.model,
        dims: opts.dims,
      })
      .where(eq(embeddingsLog.messageId, opts.messageId));
    return;
  }
  await db.insert(embeddingsLog).values({
    messageId: opts.messageId,
    conversationId: opts.conversationId,
    vectorId: opts.vectorId,
    contentHash: opts.contentHash,
    model: opts.model,
    dims: opts.dims,
    createdAt: Date.now(),
  });
}
