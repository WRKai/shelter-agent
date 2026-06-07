import { Client } from "@upstash/qstash";
import { env } from "@/lib/util/env";

let cached: Client | null = null;

function client() {
  if (cached) return cached;
  cached = new Client({ token: env().QSTASH_TOKEN });
  return cached;
}

type JobKind = "summarize" | "embed";

export interface SummarizeJob {
  type: "summarize";
  conversationId: string;
}

export interface EmbedJob {
  type: "embed";
  messageIds: string[];
  conversationId: string;
}

export type Job = SummarizeJob | EmbedJob;

function jobUrl(kind: JobKind) {
  const base = env().APP_BASE_URL.replace(/\/$/, "");
  return `${base}/api/jobs/${kind}`;
}

export async function publishJob(job: Job): Promise<void> {
  await client().publishJSON({
    url: jobUrl(job.type),
    body: job,
    retries: 3,
  });
}

/** Best-effort enqueue — never throws upstream (we don't want a QStash blip to fail a chat). */
export async function tryPublishJob(job: Job): Promise<void> {
  try {
    await publishJob(job);
  } catch (err) {
    console.warn("[qstash] publish failed", { kind: job.type, err: String(err) });
  }
}
