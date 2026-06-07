import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(),
  title: text("title"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  archived: integer("archived").notNull().default(0),
  model: text("model"),
  systemPrompt: text("system_prompt"),
  summaryCursor: text("summary_cursor"),
  l2Cursor: text("l2_cursor"),
  messageCount: integer("message_count").notNull().default(0),
  tokenEstimate: integer("token_estimate").notNull().default(0),
  summaryLockAt: integer("summary_lock_at"),
});

export const messages = sqliteTable(
  "messages",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id").notNull(),
    role: text("role").notNull(),
    content: text("content").notNull().default(""),
    attachments: text("attachments"),
    tokenCount: integer("token_count").notNull().default(0),
    model: text("model"),
    status: text("status").notNull().default("saved"),
    error: text("error"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => ({
    byConv: index("messages_conv_created_idx").on(t.conversationId, t.createdAt),
  })
);

export const attachments = sqliteTable("attachments", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull(),
  messageId: text("message_id"),
  r2Key: text("r2_key").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  width: integer("width"),
  height: integer("height"),
  createdAt: integer("created_at").notNull(),
});

export const summaries = sqliteTable(
  "summaries",
  {
    id: text("id").primaryKey(),
    conversationId: text("conversation_id").notNull(),
    level: integer("level").notNull(),
    fromMessageId: text("from_message_id").notNull(),
    toMessageId: text("to_message_id").notNull(),
    text: text("text").notNull(),
    tokenCount: integer("token_count").notNull().default(0),
    createdAt: integer("created_at").notNull(),
  },
  (t) => ({
    uniqLevelTo: uniqueIndex("summaries_conv_level_to_uq").on(
      t.conversationId,
      t.level,
      t.toMessageId
    ),
    byConv: index("summaries_conv_level_created_idx").on(
      t.conversationId,
      t.level,
      t.createdAt
    ),
  })
);

export const embeddingsLog = sqliteTable("embeddings_log", {
  messageId: text("message_id").primaryKey(),
  conversationId: text("conversation_id").notNull(),
  vectorId: text("vector_id").notNull(),
  contentHash: text("content_hash").notNull(),
  model: text("model").notNull(),
  dims: integer("dims").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

export type Conversation = typeof conversations.$inferSelect;
export type NewConversation = typeof conversations.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
export type Attachment = typeof attachments.$inferSelect;
export type NewAttachment = typeof attachments.$inferInsert;
export type Summary = typeof summaries.$inferSelect;
export type NewSummary = typeof summaries.$inferInsert;
export type EmbeddingLog = typeof embeddingsLog.$inferSelect;
