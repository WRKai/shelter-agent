import { generateText, type ModelMessage } from "ai";
import { chatModel } from "@/lib/ai/provider";
import { SUMMARIZER_SYSTEM_PROMPT } from "@/lib/ai/prompts/summarizer-system";
import { estimateTokens } from "@/lib/ai/tokens";
import type { Message, Summary } from "@/lib/db/schema";

function renderTurns(msgs: Message[]): string {
  return msgs
    .map((m) => {
      const role = m.role.toUpperCase();
      const body = m.content?.trim() || "";
      const hasImage = Boolean(m.attachments);
      const tag = hasImage ? " [contains image]" : "";
      return `### ${role}${tag}\n${body}`;
    })
    .join("\n\n");
}

export async function summarizeWindow(opts: {
  priorL1Summaries: Summary[]; // L1 summaries before this window — provided for coherence
  priorL2?: Summary | null; // top-of-stack L2 root, if any
  messages: Message[]; // new messages not yet summarized at L1
}): Promise<{ text: string; tokenCount: number }> {
  const turnsBlock = renderTurns(opts.messages);
  const contextHints: string[] = [];
  if (opts.priorL2) {
    contextHints.push(
      `## Existing long-term summary (do not repeat; only supplement)\n${opts.priorL2.text}`
    );
  }
  if (opts.priorL1Summaries.length > 0) {
    contextHints.push(
      `## Recent summaries already produced (do not repeat)\n${opts.priorL1Summaries
        .slice(-3)
        .map((s, i) => `[${i + 1}] ${s.text}`)
        .join("\n\n")}`
    );
  }
  contextHints.push(`## New turns to summarize\n${turnsBlock}`);

  const messages: ModelMessage[] = [
    { role: "system", content: SUMMARIZER_SYSTEM_PROMPT },
    { role: "user", content: contextHints.join("\n\n") },
  ];

  const result = await generateText({
    model: chatModel(),
    messages,
    temperature: 0.2,
    maxOutputTokens: 600,
  });
  const text = (result.text || "").trim();
  return { text, tokenCount: estimateTokens(text) };
}

export async function summarizeL2(opts: {
  priorL2?: Summary | null;
  l1Summaries: Summary[];
}): Promise<{ text: string; tokenCount: number }> {
  const lines: string[] = [];
  if (opts.priorL2) lines.push(`## Existing root summary\n${opts.priorL2.text}`);
  lines.push(
    `## L1 summaries to fold in (in chronological order)\n${opts.l1Summaries
      .map((s, i) => `[${i + 1}] ${s.text}`)
      .join("\n\n")}`
  );
  lines.push(
    "Produce a single condensed summary that merges the L1 summaries into the root (or replaces it if no root). Keep the same section format. Aim for the same length as one L1 summary, even though you're folding in many."
  );

  const messages: ModelMessage[] = [
    { role: "system", content: SUMMARIZER_SYSTEM_PROMPT },
    { role: "user", content: lines.join("\n\n") },
  ];

  const result = await generateText({
    model: chatModel(),
    messages,
    temperature: 0.2,
    maxOutputTokens: 700,
  });
  const text = (result.text || "").trim();
  return { text, tokenCount: estimateTokens(text) };
}
