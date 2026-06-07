import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";
import { env } from "@/lib/util/env";

export interface SessionData {
  authed?: boolean;
  loggedInAt?: number;
}

let cachedOpts: SessionOptions | null = null;
function sessionOptions(): SessionOptions {
  if (cachedOpts) return cachedOpts;
  cachedOpts = {
    cookieName: "shelter_session",
    password: env().SESSION_SECRET,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days
    },
  };
  return cachedOpts;
}

export async function getSession() {
  const store = await cookies();
  return getIronSession<SessionData>(store, sessionOptions());
}

export async function isAuthed(): Promise<boolean> {
  const s = await getSession();
  return Boolean(s.authed);
}
