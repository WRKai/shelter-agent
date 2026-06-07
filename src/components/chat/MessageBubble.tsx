"use client";

interface Props {
  role: "user" | "assistant";
  content: string;
  attachmentIds: string[];
}

export function MessageBubble({ role, content, attachmentIds }: Props) {
  const isUser = role === "user";
  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-lg px-4 py-2 whitespace-pre-wrap text-sm leading-relaxed ${
          isUser
            ? "bg-(--color-accent) text-(--color-accent-foreground)"
            : "bg-(--color-muted) text-(--color-foreground) border border-(--color-border)"
        }`}
      >
        {attachmentIds.length > 0 && (
          <div className="grid grid-cols-2 gap-2 mb-2">
            {attachmentIds.map((id) => (
              // /api/uploads/[id] 307-redirects to a presigned R2 GET URL
              <img
                key={id}
                src={`/api/uploads/${id}`}
                alt=""
                className="rounded-md max-h-48 object-contain"
              />
            ))}
          </div>
        )}
        {content}
      </div>
    </div>
  );
}
