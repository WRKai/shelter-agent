import { NextResponse } from "next/server";
import { streamText } from "ai";
import { isAuthed } from "@/lib/auth/session";
import { chatModel, maxOutputTokens } from "@/lib/ai/provider";
import { assembleContext } from "@/lib/ai/context-assembly";
import {
  finalizeAssistantMessage,
  insertMessage,
} from "@/lib/db/queries/messages";
import { linkAttachmentsToMessage } from "@/lib/db/queries/attachments";
import { touchConversation, getConversation } from "@/lib/db/queries/conversations";
import { tryPublishJob } from "@/lib/jobs/qstash-client";
import { estimateTokens } from "@/lib/ai/tokens";
import { env } from "@/lib/util/env";
import { log } from "@/lib/util/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatRequest {
  conversationId: string;
  userText: string;
  attachmentIds?: string[];
}

export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as ChatRequest | null;
  if (!body?.conversationId || !body.userText) {
    return NextResponse.json({ error: "missing fields" }, { status: 400 });
  }
  const conv = await getConversation(body.conversationId);
  if (!conv) return NextResponse.json({ error: "conversation not found" }, { status: 404 });

  const attachmentIds = body.attachmentIds ?? [];

  // 1. Persist the user message.
  const userMsgId = await insertMessage({
    conversationId: body.conversationId,
    role: "user",
    content: body.userText,
    attachments: attachmentIds.length > 0 ? attachmentIds : null,
    tokenCount: estimateTokens(body.userText),
    status: "saved",
  });
  if (attachmentIds.length > 0) {
    await linkAttachmentsToMessage(attachmentIds, userMsgId);
  }

  // 2. Reserve the assistant row up-front so resumption / error states have something to point at.
  const assistantMsgId = await insertMessage({
    conversationId: body.conversationId,
    role: "assistant",
    content: "",
    model: env().CHAT_MODEL,
    status: "streaming",
  });

  // 3. Assemble context.
  const { messages, debug } = await assembleContext({
    conversationId: body.conversationId,
    userText: body.userText,
    attachmentIds,
    excludeMessageId: userMsgId,
  });
  log.info("[chat] assembled", debug);

  // 4. Stream.
  const result = streamText({
    model: chatModel(),
    messages,
    maxOutputTokens: maxOutputTokens(),
    temperature: 0.7,
    onFinish: async ({ text, usage, finishReason }) => {
      try {
        const tokenCount =
          (usage?.outputTokens as number | undefined) ?? estimateTokens(text);
        await finalizeAssistantMessage(assistantMsgId, {
          content: text,
          tokenCount,
          model: env().CHAT_MODEL,
          status: finishReason === "error" ? "error" : "saved",
        });
        await touchConversation(body.conversationId, {
          addMessages: 2,
          addTokens: estimateTokens(body.userText) + tokenCount,
          model: env().CHAT_MODEL,
        });
        await Promise.all([
          tryPublishJob({ type: "embed", messageIds: [userMsgId, assistantMsgId], conversationId: body.conversationId }),
          tryPublishJob({ type: "summarize", conversationId: body.conversationId }),
        ]);
      } catch (err) {
        log.error("[chat] onFinish failed", { err: String(err) });
      }
    },
    onError: async ({ error }) => {
      log.error("[chat] stream error", { err: String(error) });
      try {
        await finalizeAssistantMessage(assistantMsgId, {
          content: "",
          status: "error",
          error: String(error).slice(0, 500),
        });
      } catch {
        /* swallow */
      }
    },
  });

  return result.toUIMessageStreamResponse({
    headers: {
      "x-assistant-message-id": assistantMsgId,
      "x-user-message-id": userMsgId,
    },
  });
}
