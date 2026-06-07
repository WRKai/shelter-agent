import { notFound } from "next/navigation";
import { getConversation } from "@/lib/db/queries/conversations";
import { ChatThread } from "@/components/chat/ChatThread";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const conv = await getConversation(id);
  if (!conv) notFound();

  return (
    <>
      <div className="px-4 py-3 border-b border-(--color-border) flex items-center justify-between">
        <h2 className="text-sm font-medium truncate">{conv.title || "(untitled)"}</h2>
        <span className="text-xs text-(--color-muted-foreground)">{conv.model || "unset model"}</span>
      </div>
      <ChatThread conversationId={id} />
    </>
  );
}
