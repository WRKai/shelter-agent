"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

interface Conv {
  id: string;
  title: string | null;
  updatedAt: number;
}

export function Sidebar() {
  const router = useRouter();
  const params = useParams<{ id?: string }>();
  const [items, setItems] = useState<Conv[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/conversations");
      const j = (await res.json()) as { conversations?: Conv[] };
      setItems(j.conversations ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function newChat() {
    const res = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const j = (await res.json()) as { id?: string };
    if (j.id) {
      router.push(`/c/${j.id}`);
      refresh();
    }
  }

  return (
    <>
      <div className="px-3 py-2">
        <button
          onClick={newChat}
          className="w-full px-3 py-2 rounded-md bg-(--color-accent) text-(--color-accent-foreground) text-sm"
        >
          + new chat
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-1 space-y-0.5">
        {loading && <p className="px-3 text-xs text-(--color-muted-foreground)">loading…</p>}
        {!loading && items.length === 0 && (
          <p className="px-3 text-xs text-(--color-muted-foreground)">no conversations yet</p>
        )}
        {items.map((c) => {
          const active = params?.id === c.id;
          return (
            <Link
              key={c.id}
              href={`/c/${c.id}`}
              className={`block px-3 py-2 rounded-md text-sm truncate ${
                active
                  ? "bg-(--color-background) text-(--color-foreground)"
                  : "text-(--color-muted-foreground) hover:bg-(--color-background)/50"
              }`}
            >
              {c.title || "(untitled)"}
            </Link>
          );
        })}
      </div>
    </>
  );
}
