import type { ModelMessage } from "ai";
import { loadRecent } from "@/lib/db/queries/messages";
import { getLatestSummary, getL1SummariesAfter } from "@/lib/db/queries/summaries";
import { getAttachmentsById } from "@/lib/db/queries/attachments";
import { getConversation } from "@/lib/db/queries/conversations";
import { embedText } from "@/lib/ai/embed-provider";
import { vectorQuery, type VectorHit } from "@/lib/vector/upstash";
import { presignR2Get, objectAsBase64DataUrl } from "@/lib/storage/r2";
import { estimateTokens, IMAGE_TOKEN_COST } from "@/lib/ai/tokens";
import { BASE_SYSTEM_PROMPT } from "@/lib/ai/prompts/base-system";
import { env } from "@/lib/util/env";
import { imageMode, modelCtxWindow, maxOutputTokens } from "@/lib/ai/provider";
import { loadMessagesById } from "@/lib/db/queries/messages";
import type { Message, Summary, Attachment } from "@/lib/db/schema";

export interface AssemblyInput {
  conversationId: string;
  userText: string;
  attachmentIds: string[];
  /** ID of the user message that was just inserted — excluded from L1 to avoid duplication with the trailing turn. */
  excludeMessageId?: string;
}

export interface AssemblyOutput {
  messages: ModelMessage[];
  debug: {
    l1Count: number;
    l2Blocks: number;
    l3Hits: number;
    totalTokens: number;
    budget: {
      prompt: number;
      l1: number;
      l2: number;
      l3: number;
    };
  };
}

function parseAttachmentIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

async function messageToMultimodalContent(
  msg: Message,
  attachmentCache: Map<string, Attachment>
): Promise<ModelMessage["content"]> {
  const attachIds = parseAttachmentIds(msg.attachments);
  if (attachIds.length === 0) return msg.content;
  const parts: Array<
    | { type: "text"; text: string }
    | { type: "image"; image: URL | string }
  > = [];
  if (msg.content) parts.push({ type: "text", text: msg.content });
  for (const aid of attachIds) {
    const att = attachmentCache.get(aid);
    if (!att) continue;
    if (imageMode() === "base64") {
      const dataUrl = await objectAsBase64DataUrl(att.r2Key, att.mimeType);
      parts.push({ type: "image", image: dataUrl });
    } else {
      const url = await presignR2Get(att.r2Key, 15 * 60);
      parts.push({ type: "image", image: new URL(url) });
    }
  }
  // Type assertion: SDK accepts an array of these parts for user role.
  return parts as ModelMessage["content"];
}

function formatRetrievedBlock(msg: Message): string {
  const when = new Date(msg.createdAt).toISOString().slice(0, 10);
  return `<retrieved id="${msg.id}" role="${msg.role}" when="${when}">\n${msg.content}\n</retrieved>`;
}

function formatSummaryBlock(s: Summary, label: string): string {
  return `<${label} from="${s.fromMessageId}" to="${s.toMessageId}">\n${s.text}\n</${label}>`;
}

export async function assembleContext(input: AssemblyInput): Promise<AssemblyOutput> {
  const e = env();
  const ctx = modelCtxWindow();
  const promptBudget = Math.max(2000, ctx - maxOutputTokens() - 2000);
  const l1Budget = Math.floor(promptBudget * e.L1_BUDGET_RATIO);
  const l2Budget = Math.floor(promptBudget * e.L2_BUDGET_RATIO);
  const l3Budget = Math.floor(promptBudget * e.L3_BUDGET_RATIO);

  const conv = await getConversation(input.conversationId);
  const baseSystem = conv?.systemPrompt?.trim() || BASE_SYSTEM_PROMPT;

  // --- Parallel fan-out (independent reads) ---
  const [recent, l2Latest, queryEmbedding] = await Promise.all([
    loadRecent(input.conversationId, 80),
    getLatestSummary(input.conversationId, 2),
    embedText(input.userText).catch((err) => {
      console.warn("[context] embed failed, RAG disabled this turn", String(err));
      return null;
    }),
  ]);

  const l1Summaries = await getL1SummariesAfter(input.conversationId, conv?.l2Cursor ?? null);

  let vectorHits: VectorHit[] = [];
  if (queryEmbedding) {
    try {
      vectorHits = await vectorQuery({
        vector: queryEmbedding,
        topK: e.RAG_TOP_K,
        filter: `conversationId = '${input.conversationId.replace(/'/g, "''")}'`,
      });
    } catch (err) {
      console.warn("[context] vector query failed", String(err));
    }
  }

  // --- Step B: build L1 (recent verbatim) within budget, newest-first walk ---
  // Exclude:
  //   • the freshly-inserted user message (appended explicitly as the trailing turn)
  //   • any streaming/error placeholders (transient rows with empty content)
  const recentFiltered = recent.filter(
    (m) => m.status === "saved" && m.id !== input.excludeMessageId
  );
  const l1: Message[] = [];
  let l1Tokens = 0;
  for (let i = recentFiltered.length - 1; i >= 0; i--) {
    const m = recentFiltered[i];
    const attachIds = parseAttachmentIds(m.attachments);
    const mTokens = (m.tokenCount || estimateTokens(m.content)) + attachIds.length * IMAGE_TOKEN_COST;
    if (l1Tokens + mTokens > l1Budget) break;
    l1.unshift(m);
    l1Tokens += mTokens;
  }
  const l1Ids = new Set(l1.map((m) => m.id));
  const l1OldestId = l1[0]?.id;

  // --- Step C: build L2 (summaries) ---
  const l2Blocks: string[] = [];
  let l2Tokens = 0;
  if (l2Latest) {
    const txt = formatSummaryBlock(l2Latest, "long_term_summary");
    l2Blocks.push(txt);
    l2Tokens += estimateTokens(txt);
  }
  // Only include L1 summaries whose coverage is *older* than what L1 already provides verbatim.
  const relevantL1Summaries = l1Summaries.filter((s) => !l1OldestId || s.toMessageId < l1OldestId);
  for (const s of relevantL1Summaries) {
    const txt = formatSummaryBlock(s, "recent_summary");
    const t = estimateTokens(txt);
    if (l2Tokens + t > l2Budget) break;
    l2Blocks.push(txt);
    l2Tokens += t;
  }

  // --- Step D: build L3 (RAG) ---
  const summarizedRanges = relevantL1Summaries.map((s) => ({ from: s.fromMessageId, to: s.toMessageId }));
  if (l2Latest) summarizedRanges.push({ from: l2Latest.fromMessageId, to: l2Latest.toMessageId });

  const filteredHits = vectorHits
    .filter((h) => h.score >= e.RAG_SCORE_THRESHOLD)
    .filter((h) => !l1Ids.has(h.messageId))
    .filter((h) => !summarizedRanges.some((r) => h.messageId >= r.from && h.messageId <= r.to))
    .slice(0, e.RAG_KEEP_K);

  const l3Messages = filteredHits.length > 0 ? await loadMessagesById(filteredHits.map((h) => h.messageId)) : [];
  const l3MsgById = new Map(l3Messages.map((m) => [m.id, m]));

  const l3Blocks: string[] = [];
  let l3Tokens = 0;
  for (const h of filteredHits) {
    const m = l3MsgById.get(h.messageId);
    if (!m) continue;
    const block = formatRetrievedBlock(m);
    const t = estimateTokens(block);
    if (l3Tokens + t > l3Budget) break;
    l3Blocks.push(block);
    l3Tokens += t;
  }

  // --- Step E: assemble final messages array ---
  const systemSections: string[] = [baseSystem.trim()];
  if (l2Blocks.length > 0) {
    systemSections.push("## Long-term memory", ...l2Blocks);
  }
  if (l3Blocks.length > 0) {
    systemSections.push("## Possibly relevant past turns", ...l3Blocks);
  }
  const systemContent = systemSections.join("\n\n");

  // Resolve attachments for any messages that have them so we can build multimodal parts.
  const allAttachIdsInL1 = l1.flatMap((m) => parseAttachmentIds(m.attachments));
  const attachs = allAttachIdsInL1.length > 0 ? await getAttachmentsById(allAttachIdsInL1) : [];
  const attachCache = new Map(attachs.map((a) => [a.id, a]));

  const historyMessages: ModelMessage[] = [];
  for (const m of l1) {
    if (m.role === "system") continue; // never inject persisted system messages here
    const content = await messageToMultimodalContent(m, attachCache);
    historyMessages.push({
      role: m.role as "user" | "assistant",
      content,
    } as ModelMessage);
  }

  // Current user turn (fresh — not yet in L1)
  const newAttachs = input.attachmentIds.length > 0 ? await getAttachmentsById(input.attachmentIds) : [];
  const newAttachCache = new Map(newAttachs.map((a) => [a.id, a]));
  let userContent: ModelMessage["content"];
  if (input.attachmentIds.length === 0) {
    userContent = input.userText;
  } else {
    const parts: Array<
      | { type: "text"; text: string }
      | { type: "image"; image: URL | string }
    > = [{ type: "text", text: input.userText }];
    for (const aid of input.attachmentIds) {
      const att = newAttachCache.get(aid);
      if (!att) continue;
      if (imageMode() === "base64") {
        parts.push({ type: "image", image: await objectAsBase64DataUrl(att.r2Key, att.mimeType) });
      } else {
        parts.push({ type: "image", image: new URL(await presignR2Get(att.r2Key, 15 * 60)) });
      }
    }
    userContent = parts as ModelMessage["content"];
  }

  const messages: ModelMessage[] = [
    { role: "system", content: systemContent },
    ...historyMessages,
    { role: "user", content: userContent },
  ];

  // --- Step F: sanity-check + emergency trim (drop L3 → old L1 summaries → oldest L1 messages) ---
  let totalTokens =
    estimateTokens(systemContent) +
    l1Tokens +
    estimateTokens(input.userText) +
    input.attachmentIds.length * IMAGE_TOKEN_COST;

  if (totalTokens > promptBudget) {
    // Trim L3 first
    while (l3Blocks.length > 0 && totalTokens > promptBudget) {
      const removed = l3Blocks.pop()!;
      totalTokens -= estimateTokens(removed);
    }
    // Rebuild system if changed
    if (l3Blocks.length === 0) {
      // remove the L3 header too — easiest: rebuild
    }
    const rebuiltSystem = [
      baseSystem.trim(),
      ...(l2Blocks.length > 0 ? ["## Long-term memory", ...l2Blocks] : []),
      ...(l3Blocks.length > 0 ? ["## Possibly relevant past turns", ...l3Blocks] : []),
    ].join("\n\n");
    (messages[0] as ModelMessage).content = rebuiltSystem;
  }

  return {
    messages,
    debug: {
      l1Count: l1.length,
      l2Blocks: l2Blocks.length,
      l3Hits: l3Blocks.length,
      totalTokens,
      budget: { prompt: promptBudget, l1: l1Budget, l2: l2Budget, l3: l3Budget },
    },
  };
}
