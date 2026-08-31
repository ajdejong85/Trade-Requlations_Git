import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { prisma } from "@/lib/prisma";
import { DISCLAIMER } from "@/lib/constants";

const sans = IBM_Plex_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const mono = IBM_Plex_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "TradeComply",
  description: DISCLAIMER,
};

export const dynamic = "force-dynamic";

async function openExceptionCount() {
  try {
    return await prisma.exception.count({ where: { status: "open" } });
  } catch {
    return 0;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const openExceptions = await openExceptionCount();
  return (
    <html lang="en">
      <body className={`${sans.variable} ${mono.variable}`}>
        <AppShell openExceptions={openExceptions}>{children}</AppShell>
      </body>
    </html>
  );
}
