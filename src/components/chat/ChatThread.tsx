"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { Composer } from "./Composer";
import { MessageBubble } from "./MessageBubble";
import type { Message as DbMessage } from "@/lib/db/schema";

interface UploadedAttachment {
  id: string;
  previewUrl: string;
  mimeType: string;
  name: string;
}

interface ChatThreadProps {
  conversationId: string;
}

export function ChatThread({ conversationId }: ChatThreadProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<UploadedAttachment[]>([]);
  const [history, setHistory] = useState<DbMessage[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setHistoryLoaded(false);
    fetch(`/api/conversations/${conversationId}/messages`)
      .then((r) => r.json())
      .then((j: { messages?: DbMessage[] }) => {
        if (cancelled) return;
        setHistory((j.messages ?? []).filter((m) => m.status === "saved"));
        setHistoryLoaded(true);
      })
      .catch(() => setHistoryLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const { messages, sendMessage, status, error, stop } = useChat({
    id: conversationId,
    transport: new DefaultChatTransport({
      api: "/api/chat",
      prepareSendMessagesRequest: ({ messages: msgs, id, body }) => {
        const last = msgs[msgs.length - 1] as
          | {
              content?: unknown;
              parts?: Array<{ type: string; text?: string }>;
            }
          | undefined;
        const text =
          typeof last?.content === "string"
            ? (last.content as string)
            : Array.isArray(last?.parts)
            ? last!.parts
                .filter((p) => p.type === "text")
                .map((p) => p.text ?? "")
                .join("\n")
            : "";
        const extra = (body ?? {}) as { attachmentIds?: string[]; conversationId?: string };
        return {
          body: {
            conversationId: extra.conversationId ?? id,
            userText: text,
            attachmentIds: extra.attachmentIds ?? [],
          },
        };
      },
    }),
  });

  // Autoscroll
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, history]);

  const onSubmit = useCallback(
    async (text: string) => {
      const attachmentIds = pendingAttachments.map((a) => a.id);
      await sendMessage(
        { text },
        { body: { conversationId, attachmentIds } }
      );
      setPendingAttachments([]);
    },
    [sendMessage, pendingAttachments, conversationId]
  );

  const onAddImage = useCallback(
    async (file: File) => {
      const presign = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          filename: file.name,
          contentType: file.type,
          byteSize: file.size,
        }),
      });
      if (!presign.ok) throw new Error(`presign failed: ${await presign.text()}`);
      const { uploadUrl, key } = (await presign.json()) as { uploadUrl: string; key: string };
      const put = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!put.ok) throw new Error(`upload failed: ${put.status}`);
      const confirm = await fetch("/api/uploads/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          key,
          contentType: file.type,
          byteSize: file.size,
        }),
      });
      if (!confirm.ok) throw new Error(`confirm failed: ${await confirm.text()}`);
      const { attachmentId } = (await confirm.json()) as { attachmentId: string };
      const previewUrl = URL.createObjectURL(file);
      setPendingAttachments((prev) => [
        ...prev,
        { id: attachmentId, previewUrl, mimeType: file.type, name: file.name },
      ]);
    },
    [conversationId]
  );

  const removeAttachment = useCallback((id: string) => {
    setPendingAttachments((prev) => {
      const next = prev.filter((a) => a.id !== id);
      const dropped = prev.find((a) => a.id === id);
      if (dropped) URL.revokeObjectURL(dropped.previewUrl);
      return next;
    });
  }, []);

  return (
    <>
      <div ref={scrollerRef} className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
        {!historyLoaded && (
          <div className="text-center text-xs text-(--color-muted-foreground)">loading…</div>
        )}
        {historyLoaded &&
          history.map((m) => (
            <MessageBubble
              key={m.id}
              role={m.role as "user" | "assistant"}
              content={m.content}
              attachmentIds={parseAttachmentIds(m.attachments)}
            />
          ))}
        {messages.map((m) => (
          <MessageBubble
            key={m.id}
            role={m.role as "user" | "assistant"}
            content={extractMessageText(m)}
            attachmentIds={[]}
          />
        ))}
        {status === "streaming" && (
          <div className="text-xs text-(--color-muted-foreground)">…streaming</div>
        )}
        {error && (
          <div className="text-xs text-red-400">error: {String(error.message ?? error)}</div>
        )}
      </div>
      <Composer
        onSubmit={onSubmit}
        onAddImage={onAddImage}
        pendingAttachments={pendingAttachments}
        onRemoveAttachment={removeAttachment}
        onStop={status === "streaming" ? stop : undefined}
        disabled={status === "streaming"}
      />
    </>
  );
}

interface ChatMessageLike {
  parts?: Array<{ type: string; text?: string }>;
  content?: unknown;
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

function extractMessageText(m: ChatMessageLike): string {
  if (Array.isArray(m.parts)) {
    return m.parts
      .filter((p) => p.type === "text")
      .map((p) => p.text ?? "")
      .join("");
  }
  if (typeof m.content === "string") return m.content;
  return "";
}
