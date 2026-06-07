import { NextResponse } from "next/server";
import { verifyQStashRequest } from "@/lib/jobs/qstash-receiver";
import {
  getConversation,
  releaseSummaryLock,
  setL2Cursor,
  setSummaryCursor,
  tryAcquireSummaryLock,
} from "@/lib/db/queries/conversations";
import {
  countL1SummariesAfter,
  getL1SummariesAfter,
  getLatestSummary,
  insertSummary,
} from "@/lib/db/queries/summaries";
import { loadMessagesAfter } from "@/lib/db/queries/messages";
import { summarizeL2, summarizeWindow } from "@/lib/ai/summarizer";
import { env } from "@/lib/util/env";
import { log } from "@/lib/util/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  let body: string;
  try {
    body = await verifyQStashRequest(req);
  } catch (err) {
    log.warn("[summarize] signature verification failed", { err: String(err) });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const job = JSON.parse(body) as { type: string; conversationId?: string };
  if (job.type !== "summarize" || !job.conversationId) {
    return NextResponse.json({ error: "bad job" }, { status: 400 });
  }
  const conversationId = job.conversationId;
  const e = env();

  const conv = await getConversation(conversationId);
  if (!conv) return NextResponse.json({ ok: true, skipped: "missing conversation" });

  const locked = await tryAcquireSummaryLock(conversationId);
  if (!locked) return NextResponse.json({ ok: true, skipped: "lock contended" });

  try {
    // ----- L1 trigger check -----
    const pending = await loadMessagesAfter(conversationId, conv.summaryCursor);
    const pendingNonStreaming = pending.filter((m) => m.status === "saved" || m.status === "error");
    const pendingTokens = pendingNonStreaming.reduce((n, m) => n + (m.tokenCount || 0), 0);
    const triggerL1 =
      pendingNonStreaming.length >= e.SUMMARY_TRIGGER_MESSAGES ||
      pendingTokens >= e.SUMMARY_TRIGGER_TOKENS;

    let l1Inserted = false;
    if (triggerL1 && pendingNonStreaming.length > 0) {
      const priorL2 = await getLatestSummary(conversationId, 2);
      const priorL1 = await getL1SummariesAfter(conversationId, conv.l2Cursor);

      const { text, tokenCount } = await summarizeWindow({
        priorL1Summaries: priorL1,
        priorL2,
        messages: pendingNonStreaming,
      });
      if (text) {
        const fromId = pendingNonStreaming[0].id;
        const toId = pendingNonStreaming[pendingNonStreaming.length - 1].id;
        const inserted = await insertSummary({
          conversationId,
          level: 1,
          fromMessageId: fromId,
          toMessageId: toId,
          text,
          tokenCount,
        });
        if (inserted) {
          await setSummaryCursor(conversationId, toId);
          l1Inserted = true;
        }
      }
    }

    // ----- L2 trigger check (reload counts after potential L1 insert) -----
    const convAfter = await getConversation(conversationId);
    if (!convAfter) return NextResponse.json({ ok: true });
    const l1Count = await countL1SummariesAfter(conversationId, convAfter.l2Cursor);

    if (l1Count >= e.L2_TRIGGER_L1_COUNT) {
      const priorL2 = await getLatestSummary(conversationId, 2);
      const l1s = await getL1SummariesAfter(conversationId, convAfter.l2Cursor);
      if (l1s.length > 0) {
        const { text, tokenCount } = await summarizeL2({ priorL2, l1Summaries: l1s });
        if (text) {
          const fromId = l1s[0].fromMessageId;
          const toId = l1s[l1s.length - 1].toMessageId;
          const inserted = await insertSummary({
            conversationId,
            level: 2,
            fromMessageId: fromId,
            toMessageId: toId,
            text,
            tokenCount,
          });
          if (inserted) {
            await setL2Cursor(conversationId, l1s[l1s.length - 1].id);
          }
        }
      }
    }

    return NextResponse.json({ ok: true, l1Inserted });
  } catch (err) {
    log.error("[summarize] failed", { err: String(err) });
    // Return 503 so QStash retries with backoff.
    return NextResponse.json({ error: "transient failure" }, { status: 503 });
  } finally {
    await releaseSummaryLock(conversationId);
  }
}
