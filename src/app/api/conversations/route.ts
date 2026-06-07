import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth/session";
import { createConversation, listConversations } from "@/lib/db/queries/conversations";

export const runtime = "nodejs";

export async function GET() {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rows = await listConversations();
  return NextResponse.json({ conversations: rows });
}

export async function POST(req: Request) {
  if (!(await isAuthed())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as {
    title?: string;
    systemPrompt?: string;
  };
  const id = await createConversation({
    title: body.title,
    systemPrompt: body.systemPrompt,
  });
  return NextResponse.json({ id });
}
