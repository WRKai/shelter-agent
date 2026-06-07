import { eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { attachments, type Attachment } from "@/lib/db/schema";
import { newAttachId } from "@/lib/util/ulid";

export async function reserveAttachment(opts: {
  conversationId: string;
  r2Key: string;
  mimeType: string;
  sizeBytes: number;
}) {
  const id = newAttachId();
  await db.insert(attachments).values({
    id,
    conversationId: opts.conversationId,
    messageId: null,
    r2Key: opts.r2Key,
    mimeType: opts.mimeType,
    sizeBytes: opts.sizeBytes,
    width: null,
    height: null,
    createdAt: Date.now(),
  });
  return id;
}

export async function linkAttachmentsToMessage(ids: string[], messageId: string) {
  if (ids.length === 0) return;
  await db.update(attachments).set({ messageId }).where(inArray(attachments.id, ids));
}

export async function getAttachmentsById(ids: string[]): Promise<Attachment[]> {
  if (ids.length === 0) return [];
  return db.select().from(attachments).where(inArray(attachments.id, ids));
}

export async function getAttachment(id: string): Promise<Attachment | null> {
  const rows = await db.select().from(attachments).where(eq(attachments.id, id)).limit(1);
  return rows[0] ?? null;
}
