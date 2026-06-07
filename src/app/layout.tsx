import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "shelter",
  description: "Self-hosted AI chat with layered memory",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
