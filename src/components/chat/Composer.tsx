"use client";

import { useRef, useState } from "react";

interface PendingAttachment {
  id: string;
  previewUrl: string;
  mimeType: string;
  name: string;
}

interface Props {
  onSubmit: (text: string) => void | Promise<void>;
  onAddImage: (file: File) => void | Promise<void>;
  onRemoveAttachment: (id: string) => void;
  pendingAttachments: PendingAttachment[];
  onStop?: () => void;
  disabled?: boolean;
}

export function Composer({
  onSubmit,
  onAddImage,
  onRemoveAttachment,
  pendingAttachments,
  onStop,
  disabled,
}: Props) {
  const [text, setText] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function pickFile(file: File) {
    setUploading(true);
    setErr(null);
    try {
      await onAddImage(file);
    } catch (e) {
      setErr(String(e));
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (!text.trim() && pendingAttachments.length === 0) return;
    const t = text;
    setText("");
    await onSubmit(t);
  }

  return (
    <div className="border-t border-(--color-border) bg-(--color-muted)">
      {pendingAttachments.length > 0 && (
        <div className="px-4 pt-3 flex gap-2 flex-wrap">
          {pendingAttachments.map((a) => (
            <div key={a.id} className="relative">
              <img src={a.previewUrl} alt={a.name} className="h-16 w-16 object-cover rounded-md" />
              <button
                onClick={() => onRemoveAttachment(a.id)}
                className="absolute -top-1 -right-1 bg-(--color-background) text-(--color-foreground) rounded-full h-5 w-5 text-xs border border-(--color-border)"
                aria-label="remove"
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      {err && <div className="px-4 pt-2 text-xs text-red-400">{err}</div>}
      <div className="p-3 flex items-end gap-2">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={disabled || uploading}
          className="h-10 px-3 rounded-md border border-(--color-border) text-(--color-muted-foreground) hover:text-(--color-foreground) disabled:opacity-50"
          title="attach image"
        >
          {uploading ? "…" : "📎"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void pickFile(f);
            e.target.value = "";
          }}
        />
        <textarea
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void submit();
            }
          }}
          placeholder="message…"
          className="flex-1 resize-none px-3 py-2 rounded-md bg-(--color-background) border border-(--color-border) outline-none focus:border-(--color-accent) min-h-10 max-h-40"
        />
        {onStop ? (
          <button
            onClick={onStop}
            className="h-10 px-3 rounded-md bg-red-500 text-white text-sm"
          >
            stop
          </button>
        ) : (
          <button
            onClick={() => void submit()}
            disabled={disabled || (!text.trim() && pendingAttachments.length === 0)}
            className="h-10 px-4 rounded-md bg-(--color-accent) text-(--color-accent-foreground) text-sm disabled:opacity-50"
          >
            send
          </button>
        )}
      </div>
    </div>
  );
}
