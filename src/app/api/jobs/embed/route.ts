import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { verifyQStashRequest } from "@/lib/jobs/qstash-receiver";
import { loadMessagesById } from "@/lib/db/queries/messages";
import { embedBatch, embedModel, embedDims } from "@/lib/ai/embed-provider";
import { vectorUpsert } from "@/lib/vector/upstash";
import { getEmbeddingLogs, upsertEmbeddingLog } from "@/lib/db/queries/embeddings-log";
import { log } from "@/lib/util/logger";

export const runtime = "nodejs";
export const maxDuration = 60;

function sha256(text: string) {
  return createHash("sha256").update(text).digest("hex");
}

export async function POST(req: Request) {
  let body: string;
  try {
    body = await verifyQStashRequest(req);
  } catch (err) {
    log.warn("[embed] signature verification failed", { err: String(err) });
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const job = JSON.parse(body) as { type: string; messageIds?: string[]; conversationId?: string };
  if (job.type !== "embed" || !Array.isArray(job.messageIds) || !job.conversationId) {
    return NextResponse.json({ error: "bad job" }, { status: 400 });
  }

  const msgs = await loadMessagesById(job.messageIds);
  if (msgs.length === 0) return NextResponse.json({ ok: true, skipped: "no messages" });

  const eligible = msgs.filter((m) => m.role !== "system" && m.content && m.content.trim().length > 0);
  if (eligible.length === 0) return NextResponse.json({ ok: true, skipped: "no eligible content" });

  const existing = await getEmbeddingLogs(eligible.map((m) => m.id));
  const existingByMsg = new Map(existing.map((e) => [e.messageId, e]));

  const toEmbed: { msg: typeof eligible[number]; hash: string }[] = [];
  for (const m of eligible) {
    const hash = sha256(m.content);
    const prior = existingByMsg.get(m.id);
    if (prior && prior.contentHash === hash) continue;
    toEmbed.push({ msg: m, hash });
  }

  if (toEmbed.length === 0) return NextResponse.json({ ok: true, skipped: "all hashes unchanged" });

  try {
    const vectors = await embedBatch(toEmbed.map((t) => t.msg.content));
    for (let i = 0; i < toEmbed.length; i++) {
      const { msg, hash } = toEmbed[i];
      const vector = vectors[i];
      if (!vector) continue;
      await vectorUpsert({
        id: msg.id,
        vector,
        metadata: {
          conversationId: msg.conversationId,
          messageId: msg.id,
          role: msg.role,
          createdAt: msg.createdAt,
        },
      });
      await upsertEmbeddingLog({
        messageId: msg.id,
        conversationId: msg.conversationId,
        vectorId: msg.id,
        contentHash: hash,
        model: embedModel(),
        dims: embedDims(),
      });
    }
    return NextResponse.json({ ok: true, embedded: toEmbed.length });
  } catch (err) {
    log.error("[embed] failed", { err: String(err) });
    // Return 503 so QStash retries with backoff. Honor Retry-After if the relay surfaced one.
    return NextResponse.json({ error: "transient failure" }, { status: 503 });
  }
}
