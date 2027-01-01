import type { Metadata } from "next";
import { Geist, Instrument_Serif } from "next/font/google";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { getGroups } from "@/lib/data";
import "./globals.css";

const geist = Geist({
  variable: "--font-geist",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Ledger",
  description: "Split expenses",
};

async function ShellLoader({ children }: { children: React.ReactNode }) {
  await connection();
  const groups = await getGroups();
  return <AppShell groups={groups}>{children}</AppShell>;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F4F1EA] text-[#171712]">
        <Suspense fallback={<div className="min-h-screen bg-[#F4F1EA]" />}>
          <ShellLoader>{children}</ShellLoader>
        </Suspense>
      </body>
    </html>
  );
}
