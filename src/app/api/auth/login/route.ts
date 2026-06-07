import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { env } from "@/lib/util/env";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!password || password !== env().APP_PASSWORD) {
    return NextResponse.json({ ok: false, error: "invalid password" }, { status: 401 });
  }
  const session = await getSession();
  session.authed = true;
  session.loggedInAt = Date.now();
  await session.save();
  return NextResponse.json({ ok: true });
}
