"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

export function SidebarHeader() {
  const router = useRouter();

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  return (
    <div className="px-4 py-3 border-b border-(--color-border) flex items-center justify-between">
      <Link href="/c" className="font-semibold">
        shelter
      </Link>
      <button
        onClick={logout}
        className="text-xs text-(--color-muted-foreground) hover:underline"
      >
        logout
      </button>
    </div>
  );
}
