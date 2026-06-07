import { and, desc, eq, gt, inArray, asc } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { messages, type Message } from "@/lib/db/schema";
import { newMsgId } from "@/lib/util/ulid";

export type MessageRole = "user" | "assistant" | "system";
export type MessageStatus = "streaming" | "saved" | "error";

export async function insertMessage(opts: {
  conversationId: string;
  role: MessageRole;
  content: string;
  attachments?: string[] | null;
  tokenCount?: number;
  model?: string;
  status?: MessageStatus;
}) {
  const id = newMsgId();
  await db.insert(messages).values({
    id,
    conversationId: opts.conversationId,
    role: opts.role,
    content: opts.content,
    attachments: opts.attachments && opts.attachments.length > 0 ? JSON.stringify(opts.attachments) : null,
    tokenCount: opts.tokenCount ?? 0,
    model: opts.model ?? null,
    status: opts.status ?? "saved",
    error: null,
    createdAt: Date.now(),
  });
  return id;
}

export async function finalizeAssistantMessage(
  id: string,
  patch: { content: string; tokenCount?: number; model?: string; status: MessageStatus; error?: string }
) {
  await db
    .update(messages)
    .set({
      content: patch.content,
      tokenCount: patch.tokenCount ?? 0,
      model: patch.model ?? null,
      status: patch.status,
      error: patch.error ?? null,
    })
    .where(eq(messages.id, id));
}

export async function loadRecent(conversationId: string, limit = 80): Promise<Message[]> {
  const rows = await db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function loadMessagesAfter(conversationId: string, afterId: string | null): Promise<Message[]> {
  const base = db
    .select()
    .from(messages)
    .where(
      afterId
        ? and(eq(messages.conversationId, conversationId), gt(messages.id, afterId))
        : eq(messages.conversationId, conversationId)
    )
    .orderBy(asc(messages.createdAt));
  return base;
}

export async function loadMessagesById(ids: string[]): Promise<Message[]> {
  if (ids.length === 0) return [];
  return db.select().from(messages).where(inArray(messages.id, ids));
}

export async function getMessage(id: string): Promise<Message | null> {
  const rows = await db.select().from(messages).where(eq(messages.id, id)).limit(1);
  return rows[0] ?? null;
}
