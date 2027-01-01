// === [BLOCK 1: شريط التنقل السفلي للموبايل] ===
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gamepad2, Receipt, BarChart3, Settings } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "الغرف", icon: Gamepad2 },
  { href: "/expenses", label: "مصروفات", icon: Receipt },
  { href: "/reports", label: "التقارير", icon: BarChart3 },
  { href: "/settings", label: "الضبط", icon: Settings },
];

export default function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 bg-white border-t-2 border-slate-200 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
      <div className="mx-auto max-w-2xl grid grid-cols-4">
        {NAV_ITEMS.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-2.5 gap-1 text-xs font-bold transition-colors ${
                isActive
                  ? "text-blue-700 bg-blue-50 border-t-2 border-blue-700 -mt-[2px]"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
// === [/BLOCK 1] ===