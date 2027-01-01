// === [BLOCK 1: الاستيراد وجلب التقارير اليومية والشهرية] ===
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  formatHoursDecimal,
  formatMinutesHM,
  formatMoney,
  getCairoDateString,
  getCairoMonthString,
} from "@/lib/time";
import { ReportSummary } from "@/lib/types";

export default function ReportsClient() {
  const [type, setType] = useState<"daily" | "monthly">("daily");
  const [date, setDate] = useState<string>(getCairoDateString());
  const [month, setMonth] = useState<string>(getCairoMonthString());
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs =
        type === "daily" ? `type=daily&date=${date}` : `type=monthly&month=${month}`;
      const res = await fetch(`/api/reports?${qs}`, { cache: "no-store" });
      const json = await res.json();
      setSummary(json.summary || null);
    } finally {
      setLoading(false);
    }
  }, [type, date, month]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);
// === [/BLOCK 1] ===

// === [BLOCK 2: عرض الملخص والجداول التفصيلية] ===
  return (
    <div className="space-y-4">
      {/* التبديل بين يومي وشهري */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200 grid grid-cols-2 gap-2">
        <button
          onClick={() => setType("daily")}
          className={`py-2.5 rounded-xl font-extrabold text-sm transition ${
            type === "daily" ? "bg-slate-900 text-white" : "text-slate-600"
          }`}
        >
          تقرير يومي
        </button>
        <button
          onClick={() => setType("monthly")}
          className={`py-2.5 rounded-xl font-extrabold text-sm transition ${
            type === "monthly" ? "bg-slate-900 text-white" : "text-slate-600"
          }`}
        >
          تقرير شهري
        </button>
      </div>

      {/* اختيار التاريخ أو الشهر */}
      <div className="bg-white p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between">
        <span className="font-extrabold text-slate-800">
          {type === "daily" ? "اليوم:" : "الشهر:"}
        </span>
        {type === "daily" ? (
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="p-2 rounded-xl border border-slate-300 font-bold text-sm num-en"
          />
        ) : (
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="p-2 rounded-xl border border-slate-300 font-bold text-sm num-en"
          />
        )}
      </div>

      {loading || !summary ? (
        <div className="py-12 text-center font-bold text-slate-500">
          جاري حساب التقرير...
        </div>
      ) : (
        <>
          {/* ملخص الأرقام الرئيسية */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-blue-600 text-white p-4 rounded-2xl shadow-sm">
              <div className="text-xs font-bold text-blue-100">إجمالي دخل الساعات</div>
              <div className="text-2xl font-extrabold mt-1 num-en">
                {formatMoney(summary.total_time_revenue)} ج
              </div>
              <div className="text-[11px] font-bold text-blue-100 mt-1 num-en">
                ساعات مفتوحة: {formatMinutesHM(summary.total_open_minutes)} (
                {formatHoursDecimal(summary.total_open_minutes)}h)
              </div>
            </div>

            <div className="bg-amber-500 text-slate-950 p-4 rounded-2xl shadow-sm">
              <div className="text-xs font-bold text-amber-950">إجمالي دخل المشروبات</div>
              <div className="text-2xl font-extrabold mt-1 num-en">
                {formatMoney(summary.total_drinks_revenue)} ج
              </div>
              {summary.total_discounts !== 0 && (
                <div className="text-[11px] font-bold text-amber-950 mt-1 num-en">
                  الخصومات: {formatMoney(summary.total_discounts)} ج
                </div>
              )}
            </div>

            <div className="bg-red-600 text-white p-4 rounded-2xl shadow-sm">
              <div className="text-xs font-bold text-red-100">إجمالي المصروفات</div>
              <div className="text-2xl font-extrabold mt-1 num-en">
                {formatMoney(summary.total_expenses)} ج
              </div>
            </div>

            <div
              className={`p-4 rounded-2xl shadow-sm text-white ${
                summary.net_profit >= 0 ? "bg-emerald-600" : "bg-rose-700"
              }`}
            >
              <div className="text-xs font-bold opacity-90">
                {type === "daily" ? "صافي اليوم" : "صافي الشهر"}
              </div>
              <div className="text-2xl font-extrabold mt-1 num-en">
                {formatMoney(summary.net_profit)} ج
              </div>
              <div className="text-[11px] font-bold opacity-90 mt-1 num-en">
                إجمالي التحصيل: {formatMoney(summary.total_gross_revenue)} ج
              </div>
            </div>
          </div>

          {/* 1. تفصيل كل غرفة */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">
              تفصيل الغرف (الساعات والدخل)
            </h3>
            {summary.rooms_breakdown.length === 0 ? (
              <div className="text-xs text-slate-500 font-semibold">لا توجد جلسات</div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {summary.rooms_breakdown.map((r) => (
                  <div key={r.room_name} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-slate-900 num-en">
                        {r.room_name}
                      </span>
                      <span className="text-xs text-slate-500 mr-2 num-en">
                        ({r.sessions_count} جلسة)
                      </span>
                      <div className="text-xs text-slate-600 font-semibold num-en">
                        فعلي: {formatMinutesHM(r.actual_minutes)} | محسوب:{" "}
                        {formatMinutesHM(r.billed_minutes)}
                      </div>
                    </div>
                    <span className="font-extrabold text-blue-700 num-en">
                      {formatMoney(r.time_revenue)} ج
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. تفصيل كل مشروب */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">
              تفصيل المشروبات (الكمية والدخل)
            </h3>
            {summary.drinks_breakdown.length === 0 ? (
              <div className="text-xs text-slate-500 font-semibold">لا توجد مبيعات</div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {summary.drinks_breakdown.map((d) => (
                  <div key={d.drink_name} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-slate-900">{d.drink_name}</span>
                      <span className="text-xs font-bold text-slate-500 mr-2 num-en">
                        × {d.quantity_sold}
                      </span>
                    </div>
                    <span className="font-extrabold text-amber-700 num-en">
                      {formatMoney(d.revenue)} ج
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 3. تفصيل بنود المصروفات */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h3 className="text-sm font-extrabold text-slate-900">
              تفصيل بنود المصروفات
            </h3>
            {summary.expenses_breakdown.length === 0 ? (
              <div className="text-xs text-slate-500 font-semibold">لا توجد مصروفات</div>
            ) : (
              <div className="divide-y divide-slate-100 text-sm">
                {summary.expenses_breakdown.map((e) => (
                  <div key={e.category} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-extrabold text-slate-900">{e.category}</span>
                      <span className="text-xs text-slate-500 mr-2 num-en">
                        ({e.count} مرة)
                      </span>
                    </div>
                    <span className="font-extrabold text-red-600 num-en">
                      {formatMoney(e.total_amount)} ج
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
// === [/BLOCK 2] ===