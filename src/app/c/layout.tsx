import { Sidebar } from "@/components/conversations/Sidebar";
import { SidebarHeader } from "@/components/conversations/SidebarHeader";

export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-screen flex">
      <aside className="w-72 border-r border-(--color-border) bg-(--color-muted) flex flex-col">
        <SidebarHeader />
        <Sidebar />
      </aside>
      <main className="flex-1 flex flex-col min-w-0">{children}</main>
    </div>
  );
}
