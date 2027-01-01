// === [BLOCK 1: الإطار الرئيسي للتطبيق وخط Cairo] ===
import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import "./globals.css";
import BottomNav from "@/components/BottomNav";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "إدارة البلايستيشن",
  description: "سيستم إدارة غرف البلايستيشن والمشروبات والتقارير",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl">
      <body className={`${cairo.className} min-h-screen bg-slate-100 text-slate-900 pb-24`}>
        <header className="sticky top-0 z-30 bg-slate-900 text-white shadow-md">
          <div className="mx-auto max-w-2xl px-4 py-3 flex items-center justify-between">
            <h1 className="text-lg font-extrabold tracking-tight">🎮 إدارة البلايستيشن</h1>
            <span className="text-xs font-semibold bg-slate-800 text-emerald-400 px-2.5 py-1 rounded-full border border-slate-700">
              كاش
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-2xl px-3 py-4">{children}</main>
        <BottomNav />
      </body>
    </html>
  );
}
// === [/BLOCK 1] ===