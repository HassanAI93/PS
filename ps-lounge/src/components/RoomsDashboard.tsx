// === [BLOCK 1: الاستيراد والأنواع والحالة] ===
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Play,
  RefreshCw,
  Coffee,
  CheckCircle2,
  Trash2,
  Clock,
  Pencil,
  Plus,
  X,
  ReceiptText,
  AlertCircle,
} from "lucide-react";
import { calculateSessionTime } from "@/lib/pricing";
import {
  formatDurationHMS,
  formatEnglishTime,
  formatMinutesHM,
  formatMoney,
  getCairoDateString,
} from "@/lib/time";
import {
  Drink,
  OrderItem,
  PlayMode,
  Room,
  SessionWithDetails,
  Settings,
} from "@/lib/types";

interface DashboardResponse {
  today: string;
  settings: Settings;
  rooms: Room[];
  drinks: Drink[];
  open_sessions: SessionWithDetails[];
  closed_today_sessions: SessionWithDetails[];
  today_takeaway_items: OrderItem[];
}

function getCurrentCairoHHMM(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

export default function RoomsDashboard() {
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(Date.now());

  // نوافذ منبثقة (Modals)
  const [manualStartRoom, setManualStartRoom] = useState<Room | null>(null);
  const [manualMode, setManualMode] = useState<PlayMode>("Single");
  const [manualTime, setManualTime] = useState<string>(getCurrentCairoHHMM());
  const [manualYesterday, setManualYesterday] = useState(false);

  const [editStartSession, setEditStartSession] = useState<SessionWithDetails | null>(null);
  const [editStartTime, setEditStartTime] = useState<string>("");
  const [editStartYesterday, setEditStartYesterday] = useState(false);

  const [drinkModalTarget, setDrinkModalTarget] = useState<
    { type: "session"; session: SessionWithDetails } | { type: "takeaway" } | null
  >(null);
  const [drinkQty, setDrinkQty] = useState<number>(1);

  const [checkoutSession, setCheckoutSession] = useState<SessionWithDetails | null>(null);
  const [checkoutFinalTotal, setCheckoutFinalTotal] = useState<string>("");
  const [checkoutNotes, setCheckoutNotes] = useState<string>("");

  const [inspectClosed, setInspectClosed] = useState<SessionWithDetails | null>(null);
  const [closedFinalInput, setClosedFinalInput] = useState<string>("");
// === [/BLOCK 1] ===

// === [BLOCK 2: جلب البيانات وتحديث العداد كل ثانية] ===
  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل التحميل");
      setData(json);
      setErrorMsg(null);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "خطأ في الاتصال");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // مزامنة الفاتورة المفتوحة لو اتضاف لها مشروب أثناء المعاينة
  useEffect(() => {
    if (inspectClosed && data) {
      const updated = data.closed_today_sessions.find((s) => s.id === inspectClosed.id);
      if (updated) {
        setInspectClosed(updated);
        setClosedFinalInput(String(updated.final_total));
      }
    }
  }, [data, inspectClosed]);
// === [/BLOCK 2] ===

// === [BLOCK 3: دوال التحكم في الغرف والمشروبات] ===
  async function apiAction(url: string, method: string, body?: unknown) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(url, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل تنفيذ العملية");
      await fetchDashboard();
      return true;
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "حدث خطأ");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function getDateOffset(yesterday: boolean): string {
    const d = new Date();
    if (yesterday) d.setDate(d.getDate() - 1);
    return getCairoDateString(d);
  }

  async function handleQuickStart(roomId: number, mode: PlayMode) {
    await apiAction("/api/sessions", "POST", { room_id: roomId, mode });
  }

  async function handleManualStartSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualStartRoom) return;
    const ok = await apiAction("/api/sessions", "POST", {
      room_id: manualStartRoom.id,
      mode: manualMode,
      manual_time: manualTime,
      manual_date: getDateOffset(manualYesterday),
    });
    if (ok) setManualStartRoom(null);
  }

  async function handleUpdateStartTime(e: React.FormEvent) {
    e.preventDefault();
    if (!editStartSession) return;
    const ok = await apiAction("/api/sessions", "PATCH", {
      action: "update_start_time",
      session_id: editStartSession.id,
      manual_time: editStartTime,
      manual_date: getDateOffset(editStartYesterday),
    });
    if (ok) setEditStartSession(null);
  }

  async function handleSwitchMode(sessionId: number) {
    await apiAction("/api/sessions", "PATCH", {
      action: "switch_mode",
      session_id: sessionId,
    });
  }

  async function handleCancelSession(session: SessionWithDetails) {
    const confirmed = window.confirm(
      `هل أنت متأكد من إلغاء وحذف جلسة ${session.room_name}؟ سيتم استرجاع أي مشروبات للمخزن.`
    );
    if (!confirmed) return;
    await apiAction(`/api/sessions?id=${session.id}`, "DELETE");
  }

  async function handleAddDrink(drinkId: number) {
    if (!drinkModalTarget) return;
    if (drinkModalTarget.type === "session") {
      const ok = await apiAction("/api/sessions", "PATCH", {
        action: "add_drink",
        session_id: drinkModalTarget.session.id,
        drink_id: drinkId,
        quantity: drinkQty,
      });
      if (ok) {
        setDrinkQty(1);
        setDrinkModalTarget(null);
      }
    } else {
      const ok = await apiAction("/api/takeaway", "POST", {
        drink_id: drinkId,
        quantity: drinkQty,
      });
      if (ok) {
        setDrinkQty(1);
        setDrinkModalTarget(null);
      }
    }
  }

  async function handleRemoveSessionItem(itemId: number) {
    if (!window.confirm("حذف هذا المشروب واسترجاع الكمية للمخزن؟")) return;
    await apiAction("/api/sessions", "PATCH", {
      action: "remove_item",
      item_id: itemId,
    });
  }

  function openCheckoutModal(session: SessionWithDetails) {
    if (!data) return;
    const calc = calculateSessionTime(
      session.segments,
      new Date(nowMs),
      data.settings.grace_minutes,
      data.settings.rounding_minutes
    );
    const drinksSum = session.items.reduce((s, i) => s + Number(i.total_price), 0);
    const total = calc.timeAmount + drinksSum;
    setCheckoutSession(session);
    setCheckoutFinalTotal(String(total));
    setCheckoutNotes("");
  }

  async function handleConfirmCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!checkoutSession) return;
    const ok = await apiAction("/api/sessions", "PATCH", {
      action: "close",
      session_id: checkoutSession.id,
      final_total: Number(checkoutFinalTotal),
      notes: checkoutNotes || null,
    });
    if (ok) setCheckoutSession(null);
  }
// === [/BLOCK 3] ===

// === [BLOCK 4: واجهة الغرف والطلبات السريعة] ===
  if (loading) {
    return (
      <div className="py-16 text-center text-slate-600 font-bold">
        جاري تحميل الغرف...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-700 font-bold text-center">
        {errorMsg || "تعذر تحميل البيانات"}
      </div>
    );
  }

  const activeRooms = data.rooms.filter((r) => r.is_active);
  const openSessionByRoom = new Map<number, SessionWithDetails>();
  for (const s of data.open_sessions) {
    if (s.room_id) openSessionByRoom.set(s.room_id, s);
  }

  const takeawayTotal = data.today_takeaway_items.reduce(
    (sum, i) => sum + Number(i.total_price),
    0
  );

  return (
    <div className="space-y-5">
      {errorMsg && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-red-100 border border-red-300 text-red-800 text-sm font-bold">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* زر بيع مشروب مباشر بدون غرفة */}
      <button
        onClick={() => {
          setDrinkQty(1);
          setDrinkModalTarget({ type: "takeaway" });
        }}
        disabled={busy}
        className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-amber-500 hover:bg-amber-600 active:scale-[0.99] text-slate-950 font-extrabold shadow-sm transition"
      >
        <Coffee className="w-5 h-5" />
        <span>بيع مشروب مباشر (بدون غرفة)</span>
      </button>

      {/* قائمة الغرف النشطة */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-extrabold text-slate-800">
            الغرف النشطة ({activeRooms.length})
          </h2>
          <button
            onClick={fetchDashboard}
            className="text-xs font-bold text-blue-700 flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            تحديث
          </button>
        </div>

        {activeRooms.length === 0 && (
          <div className="p-6 bg-white rounded-2xl border border-slate-200 text-center text-slate-600 font-semibold">
            لا توجد غرف مفعّلة حالياً. يمكنك تفعيل الغرف وإضافة الأسعار من قسم{" "}
            <span className="text-blue-700 font-bold">الضبط</span>.
          </div>
        )}

        {activeRooms.map((room) => {
          const openSession = openSessionByRoom.get(room.id);

          if (!openSession) {
            return (
              <div
                key={room.id}
                className="bg-white rounded-2xl border-2 border-slate-200 p-4 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold text-slate-900 num-en">
                      {room.name}
                    </span>
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                      متاح
                    </span>
                  </div>
                  <div className="text-xs font-bold text-slate-600 num-en">
                    Single: {formatMoney(room.single_rate)} | Multi:{" "}
                    {formatMoney(room.multi_rate)}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => handleQuickStart(room.id, "Single")}
                    disabled={busy}
                    className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-sm shadow-sm active:scale-[0.98] transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span className="num-en">Single</span>
                  </button>
                  <button
                    onClick={() => handleQuickStart(room.id, "Multi")}
                    disabled={busy}
                    className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold text-sm shadow-sm active:scale-[0.98] transition"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span className="num-en">Multi</span>
                  </button>
                </div>

                <button
                  onClick={() => {
                    setManualStartRoom(room);
                    setManualMode("Single");
                    setManualTime(getCurrentCairoHHMM());
                    setManualYesterday(false);
                  }}
                  className="w-full py-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-1"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>فتح الغرفة بوقت سابق (يدوي)</span>
                </button>
              </div>
            );
          }

          // الغرفة شغالة حالياً
          const activeSeg = openSession.segments[openSession.segments.length - 1];
          const currentMode: PlayMode = activeSeg?.mode ?? "Single";
          const isMulti = currentMode === "Multi";

          const calc = calculateSessionTime(
            openSession.segments,
            new Date(nowMs),
            data.settings.grace_minutes,
            data.settings.rounding_minutes
          );
          const drinksSum = openSession.items.reduce(
            (s, i) => s + Number(i.total_price),
            0
          );
          const liveTotal = calc.timeAmount + drinksSum;

          return (
            <div
              key={room.id}
              className={`bg-white rounded-2xl border-2 p-4 shadow-md space-y-3 ${
                isMulti ? "border-purple-500" : "border-blue-500"
              }`}
            >
              {/* رأس الكارت */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-extrabold text-slate-900 num-en">
                    {room.name}
                  </span>
                  <span
                    className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full text-white num-en ${
                      isMulti ? "bg-purple-600" : "bg-blue-600"
                    }`}
                  >
                    {currentMode}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      setEditStartSession(openSession);
                      setEditStartTime(formatEnglishTime(openSession.started_at));
                      setEditStartYesterday(false);
                    }}
                    className="flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg num-en"
                    title="تعديل وقت البداية"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{formatEnglishTime(openSession.started_at)}</span>
                  </button>
                  <button
                    onClick={() => handleCancelSession(openSession)}
                    disabled={busy}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                    title="إلغاء وحذف الجلسة"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* العداد والحساب اللحظي */}
              <div className="bg-slate-900 text-white rounded-xl p-3 flex items-center justify-between">
                <div>
                  <div className="text-[11px] text-slate-400 font-semibold">الوقت الفعلي</div>
                  <div className="text-2xl font-extrabold tracking-wider num-en text-emerald-400">
                    {formatDurationHMS(calc.actualSeconds)}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[11px] text-slate-400 font-semibold">
                    المحسوب (<span className="num-en">{formatMinutesHM(calc.billedMinutes)}</span>)
                  </div>
                  <div className="text-xl font-extrabold num-en">
                    {formatMoney(liveTotal)} <span className="text-xs font-normal">ج</span>
                  </div>
                  <div className="text-[11px] text-slate-300 num-en">
                    وقت {formatMoney(calc.timeAmount)} + مشروبات {formatMoney(drinksSum)}
                  </div>
                </div>
              </div>

              {/* المشروبات المضافة للغرفة (مجمعة) */}
              {openSession.grouped_items.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {openSession.grouped_items.map((g, idx) => (
                    <span
                      key={idx}
                      className="text-xs font-bold bg-amber-50 text-amber-900 border border-amber-200 px-2.5 py-1 rounded-lg"
                    >
                      <span className="num-en">{g.quantity}</span> × {g.drink_name} (
                      <span className="num-en">{formatMoney(g.total_price)}</span>)
                    </span>
                  ))}
                </div>
              )}

              {/* أزرار التحكم */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => handleSwitchMode(openSession.id)}
                  disabled={busy}
                  className={`py-2.5 px-2 rounded-xl font-extrabold text-xs text-white flex items-center justify-center gap-1 active:scale-[0.98] transition ${
                    isMulti
                      ? "bg-blue-600 hover:bg-blue-700"
                      : "bg-purple-600 hover:bg-purple-700"
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span className="num-en">{isMulti ? "Single" : "Multi"}</span>
                </button>

                <button
                  onClick={() => {
                    setDrinkQty(1);
                    setDrinkModalTarget({ type: "session", session: openSession });
                  }}
                  disabled={busy}
                  className="py-2.5 px-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 active:scale-[0.98] transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>مشروب</span>
                </button>

                <button
                  onClick={() => openCheckoutModal(openSession)}
                  disabled={busy}
                  className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1 active:scale-[0.98] transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>تحصيل</span>
                </button>
              </div>
            </div>
          );
        })}
      </section>
{/* === [/BLOCK 4] === */}

{/* === [BLOCK 5: قسم المشروبات المباشرة وفواتير اليوم] === */}
      {/* مبيعات المشروبات المباشرة اليوم */}
      {data.today_takeaway_items.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-800">
              مشروبات مباشرة اليوم (بدون غرفة)
            </h3>
            <span className="text-sm font-extrabold text-amber-700 num-en">
              {formatMoney(takeawayTotal)} ج
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {data.today_takeaway_items.map((item) => (
              <div
                key={item.id}
                className="py-2 flex items-center justify-between text-sm"
              >
                <div className="font-bold text-slate-800">
                  <span className="num-en">{item.quantity}</span> × {item.drink_name}
                  <span className="text-xs text-slate-500 mr-2 num-en">
                    ({formatEnglishTime(item.created_at)})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-slate-900 num-en">
                    {formatMoney(item.total_price)} ج
                  </span>
                  <button
                    onClick={() => {
                      if (window.confirm("حذف هذا الطلب واسترجاع المخزون؟")) {
                        apiAction(`/api/takeaway?id=${item.id}`, "DELETE");
                      }
                    }}
                    className="p-1 text-red-600 hover:bg-red-50 rounded"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* فواتير اليوم المقفولة */}
      <section className="space-y-2.5">
        <h2 className="text-base font-extrabold text-slate-800 px-1">
          فواتير اليوم المقفولة ({data.closed_today_sessions.length})
        </h2>

        {data.closed_today_sessions.length === 0 ? (
          <div className="p-4 bg-white rounded-2xl border border-slate-200 text-center text-sm text-slate-500 font-semibold">
            لا توجد فواتير مقفولة اليوم بعد
          </div>
        ) : (
          <div className="space-y-2">
            {data.closed_today_sessions.map((sess) => (
              <div
                key={sess.id}
                onClick={() => {
                  setInspectClosed(sess);
                  setClosedFinalInput(String(sess.final_total));
                }}
                className="bg-white rounded-xl border border-slate-200 p-3.5 flex items-center justify-between cursor-pointer hover:border-blue-400 transition"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-slate-900 num-en">
                      {sess.room_name}
                    </span>
                    <span className="text-xs font-bold text-slate-500 num-en">
                      {formatEnglishTime(sess.started_at)} →{" "}
                      {sess.closed_at ? formatEnglishTime(sess.closed_at) : ""}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 font-semibold">
                    وقت:{" "}
                    <span className="num-en">{formatMinutesHM(sess.billed_minutes)}</span>{" "}
                    ({formatMoney(sess.time_amount)} ج) | مشروبات:{" "}
                    <span className="num-en">{formatMoney(sess.drinks_amount)}</span> ج
                  </div>
                </div>

                <div className="text-left flex items-center gap-2">
                  <div>
                    <div className="text-base font-extrabold text-emerald-700 num-en">
                      {formatMoney(sess.final_total)} ج
                    </div>
                    {sess.discount_amount > 0 && (
                      <div className="text-[11px] font-bold text-red-600 num-en">
                        خصم {formatMoney(sess.discount_amount)}
                      </div>
                    )}
                  </div>
                  <ReceiptText className="w-4 h-4 text-slate-400" />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
{/* === [/BLOCK 5] === */}

{/* === [BLOCK 6: النوافذ المنبثقة (بدء يدوي / تعديل وقت / مشروبات / تحصيل / مراجعة فاتورة)] === */}
      {/* 1. نافذة بدء غرفة بوقت سابق */}
      {manualStartRoom && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleManualStartSubmit}
            className="bg-white w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                فتح <span className="num-en">{manualStartRoom.name}</span> بوقت يدوي
              </h3>
              <button
                type="button"
                onClick={() => setManualStartRoom(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(["Single", "Multi"] as PlayMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setManualMode(m)}
                  className={`py-2.5 rounded-xl font-extrabold text-sm num-en border-2 ${
                    manualMode === m
                      ? m === "Multi"
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-blue-600 text-white border-blue-600"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                وقت البداية (بنظام 24 ساعة)
              </label>
              <input
                type="time"
                required
                value={manualTime}
                onChange={(e) => setManualTime(e.target.value)}
                className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold text-lg num-en"
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <input
                type="checkbox"
                checked={manualYesterday}
                onChange={(e) => setManualYesterday(e.target.checked)}
                className="w-4 h-4"
              />
              <span>الوقت كان بالأمس (قبل منتصف الليل)</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-slate-900 text-white font-extrabold"
            >
              تأكيد البدء
            </button>
          </form>
        </div>
      )}

      {/* 2. نافذة تعديل وقت بداية جلسة مفتوحة */}
      {editStartSession && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3">
          <form
            onSubmit={handleUpdateStartTime}
            className="bg-white w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                تعديل وقت بداية <span className="num-en">{editStartSession.room_name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setEditStartSession(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                وقت البداية الصحيح
              </label>
              <input
                type="time"
                required
                value={editStartTime}
                onChange={(e) => setEditStartTime(e.target.value)}
                className="w-full p-3 rounded-xl border-2 border-slate-300 font-bold text-lg num-en"
              />
            </div>

            <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <input
                type="checkbox"
                checked={editStartYesterday}
                onChange={(e) => setEditStartYesterday(e.target.checked)}
                className="w-4 h-4"
              />
              <span>كان بالأمس (قبل منتصف الليل)</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-blue-600 text-white font-extrabold"
            >
              حفظ التعديل
            </button>
          </form>
        </div>
      )}

      {/* 3. نافذة إضافة مشروب (للغرفة أو مباشر) */}
      {drinkModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                {drinkModalTarget.type === "session"
                  ? `إضافة مشروب إلى ${drinkModalTarget.session.room_name}`
                  : "بيع مشروب مباشر (بدون غرفة)"}
              </h3>
              <button
                onClick={() => setDrinkModalTarget(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* اختيار الكمية */}
            <div className="flex items-center justify-between bg-slate-100 p-2.5 rounded-xl">
              <span className="text-sm font-bold text-slate-700">الكمية:</span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setDrinkQty((q) => Math.max(1, q - 1))}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-300 font-extrabold text-lg"
                >
                  -
                </button>
                <span className="text-lg font-extrabold num-en w-6 text-center">
                  {drinkQty}
                </span>
                <button
                  type="button"
                  onClick={() => setDrinkQty((q) => q + 1)}
                  className="w-9 h-9 rounded-lg bg-white border border-slate-300 font-extrabold text-lg"
                >
                  +
                </button>
              </div>
            </div>

            {/* أزرار المشروبات */}
            {data.drinks.length === 0 ? (
              <div className="p-4 text-center text-sm text-slate-500 font-bold">
                لا توجد مشروبات مضافة. أضف المشروبات من قسم الضبط أولاً.
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {data.drinks.map((drink) => (
                  <button
                    key={drink.id}
                    onClick={() => handleAddDrink(drink.id)}
                    disabled={busy}
                    className="p-3 rounded-xl border-2 border-slate-200 hover:border-amber-500 hover:bg-amber-50 text-right transition active:scale-[0.98]"
                  >
                    <div className="font-extrabold text-slate-900">{drink.name}</div>
                    <div className="flex items-center justify-between mt-1 text-xs">
                      <span className="font-extrabold text-emerald-700 num-en">
                        {formatMoney(drink.price)} ج
                      </span>
                      <span
                        className={`font-bold num-en ${
                          drink.stock_qty <= 3 ? "text-red-600" : "text-slate-500"
                        }`}
                      >
                        متاح: {drink.stock_qty}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* المشروبات الحالية في الغرفة لإمكانية حذفها */}
            {drinkModalTarget.type === "session" &&
              drinkModalTarget.session.items.length > 0 && (
                <div className="pt-3 border-t border-slate-200 space-y-2">
                  <div className="text-xs font-extrabold text-slate-600">
                    المشروبات المسجلة حالياً:
                  </div>
                  {drinkModalTarget.session.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-xs bg-slate-50 p-2 rounded-lg"
                    >
                      <span className="font-bold">
                        <span className="num-en">{item.quantity}</span> × {item.drink_name} (
                        <span className="num-en">{formatMoney(item.total_price)}</span> ج)
                      </span>
                      <button
                        onClick={() => handleRemoveSessionItem(item.id)}
                        className="text-red-600 font-bold flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              )}
          </div>
        </div>
      )}

      {/* 4. نافذة ملخص الإغلاق والتحصيل وتعديل السعر النهائي */}
      {checkoutSession &&
        (() => {
          const calc = calculateSessionTime(
            checkoutSession.segments,
            new Date(nowMs),
            data.settings.grace_minutes,
            data.settings.rounding_minutes
          );
          const drinksSum = checkoutSession.items.reduce(
            (s, i) => s + Number(i.total_price),
            0
          );
          const calculatedTotal = calc.timeAmount + drinksSum;
          const finalNum = Number(checkoutFinalTotal || 0);
          const discount = calculatedTotal - finalNum;

          return (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3">
              <form
                onSubmit={handleConfirmCheckout}
                className="bg-white w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-extrabold text-slate-900">
                    إغلاق وتحصيل <span className="num-en">{checkoutSession.room_name}</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setCheckoutSession(null)}
                    className="p-1 text-slate-500"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* تفصيل الوقت */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-sm">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>الوقت الفعلي:</span>
                    <span className="num-en">{formatMinutesHM(calc.actualMinutes)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-slate-700">
                    <span>الوقت المحسوب (بعد التقريب):</span>
                    <span className="num-en text-blue-700">
                      {formatMinutesHM(calc.billedMinutes)}
                    </span>
                  </div>
                  {(calc.singleMinutes > 0 || calc.multiMinutes > 0) && (
                    <div className="text-xs text-slate-500 font-semibold num-en">
                      Single: {calc.singleMinutes}m | Multi: {calc.multiMinutes}m
                    </div>
                  )}
                  <div className="flex justify-between font-extrabold text-slate-900 pt-1 border-t border-slate-200">
                    <span>حساب الوقت:</span>
                    <span className="num-en">{formatMoney(calc.timeAmount)} ج</span>
                  </div>
                </div>

                {/* تفصيل المشروبات المفرزة والمجمعة */}
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-1.5 text-sm">
                  <div className="font-extrabold text-amber-950">المشروبات:</div>
                  {checkoutSession.grouped_items.length === 0 ? (
                    <div className="text-xs text-amber-800">لا توجد مشروبات</div>
                  ) : (
                    checkoutSession.grouped_items.map((g, idx) => (
                      <div key={idx} className="flex justify-between font-bold text-amber-900">
                        <span>
                          <span className="num-en">{g.quantity}</span> × {g.drink_name}
                        </span>
                        <span className="num-en">{formatMoney(g.total_price)} ج</span>
                      </div>
                    ))
                  )}
                  <div className="flex justify-between font-extrabold text-amber-950 pt-1 border-t border-amber-200">
                    <span>إجمالي المشروبات:</span>
                    <span className="num-en">{formatMoney(drinksSum)} ج</span>
                  </div>
                </div>

                {/* الإجمالي وتعديل السعر النهائي للخصم */}
                <div className="space-y-2">
                  <div className="flex justify-between text-sm font-bold text-slate-700">
                    <span>الإجمالي المحسوب:</span>
                    <span className="num-en">{formatMoney(calculatedTotal)} ج</span>
                  </div>

                  <div>
                    <label className="block text-xs font-extrabold text-slate-800 mb-1">
                      السعر النهائي للتحصيل (يمكنك تعديله للخصم):
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      required
                      value={checkoutFinalTotal}
                      onChange={(e) => setCheckoutFinalTotal(e.target.value)}
                      className="w-full p-3 rounded-xl border-2 border-emerald-500 font-extrabold text-2xl text-emerald-700 text-center num-en"
                    />
                  </div>

                  {discount !== 0 && (
                    <div
                      className={`text-xs font-extrabold text-center num-en ${
                        discount > 0 ? "text-red-600" : "text-blue-600"
                      }`}
                    >
                      {discount > 0
                        ? `خصم للزبون: ${formatMoney(discount)} ج`
                        : `زيادة: ${formatMoney(Math.abs(discount))} ج`}
                    </div>
                  )}

                  <input
                    type="text"
                    placeholder="ملاحظة (اختياري)"
                    value={checkoutNotes}
                    onChange={(e) => setCheckoutNotes(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-base shadow-md"
                >
                  تأكيد التحصيل وإغلاق الغرفة
                </button>
              </form>
            </div>
          );
        })()}

      {/* 5. نافذة مراجعة وتعديل وحذف فاتورة مقفولة */}
      {inspectClosed && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-3">
          <div className="bg-white w-full max-w-md rounded-2xl p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">
                فاتورة <span className="num-en">{inspectClosed.room_name}</span>
              </h3>
              <button
                onClick={() => setInspectClosed(null)}
                className="p-1 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-xl text-sm space-y-1">
              <div className="flex justify-between font-bold">
                <span>من / إلى:</span>
                <span className="num-en">
                  {formatEnglishTime(inspectClosed.started_at)} →{" "}
                  {inspectClosed.closed_at ? formatEnglishTime(inspectClosed.closed_at) : ""}
                </span>
              </div>
              <div className="flex justify-between font-bold">
                <span>الوقت المحسوب:</span>
                <span className="num-en">
                  {formatMinutesHM(inspectClosed.billed_minutes)} ({formatMoney(inspectClosed.time_amount)} ج)
                </span>
              </div>
            </div>

            {/* المشروبات المجمعة + إمكانية إضافة أو حذف */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-slate-800">المشروبات:</span>
                <button
                  onClick={() => {
                    setDrinkQty(1);
                    setDrinkModalTarget({ type: "session", session: inspectClosed });
                  }}
                  className="text-xs font-extrabold text-amber-700 bg-amber-100 px-2.5 py-1 rounded-lg"
                >
                  + إضافة مشروب للفاتورة
                </button>
              </div>

              {inspectClosed.grouped_items.map((g, idx) => (
                <div
                  key={idx}
                  className="flex justify-between text-sm font-bold bg-amber-50 px-3 py-2 rounded-lg"
                >
                  <span>
                    <span className="num-en">{g.quantity}</span> × {g.drink_name}
                  </span>
                  <span className="num-en">{formatMoney(g.total_price)} ج</span>
                </div>
              ))}

              {inspectClosed.items.length > 0 && (
                <div className="pt-1 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500">
                    لحذف صنف مفرد:
                  </div>
                  {inspectClosed.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between text-xs bg-slate-50 px-2.5 py-1.5 rounded"
                    >
                      <span>
                        <span className="num-en">{item.quantity}</span> × {item.drink_name}
                      </span>
                      <button
                        onClick={() => handleRemoveSessionItem(item.id)}
                        className="text-red-600 font-bold"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* تعديل السعر النهائي للفاتورة */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex justify-between text-xs font-bold text-slate-600">
                <span>الإجمالي المحسوب:</span>
                <span className="num-en">{formatMoney(inspectClosed.calculated_total)} ج</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={closedFinalInput}
                  onChange={(e) => setClosedFinalInput(e.target.value)}
                  className="flex-1 p-2.5 rounded-xl border-2 border-slate-300 font-extrabold text-lg num-en"
                />
                <button
                  onClick={async () => {
                    await apiAction("/api/sessions", "PATCH", {
                      action: "update_closed_total",
                      session_id: inspectClosed.id,
                      final_total: Number(closedFinalInput),
                    });
                  }}
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-extrabold text-sm"
                >
                  حفظ السعر
                </button>
              </div>
            </div>

            <button
              onClick={async () => {
                if (
                  window.confirm(
                    "هل تريد حذف هذه الفاتورة نهائياً؟ سيتم استرجاع المشروبات للمخزن."
                  )
                ) {
                  const ok = await apiAction(`/api/sessions?id=${inspectClosed.id}`, "DELETE");
                  if (ok) setInspectClosed(null);
                }
              }}
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200 font-extrabold text-sm"
            >
              حذف الفاتورة بالكامل
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
// === [/BLOCK 6] ===