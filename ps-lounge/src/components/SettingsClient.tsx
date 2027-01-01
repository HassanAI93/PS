// === [BLOCK 1: الاستيراد وإدارة بيانات الضبط] ===
"use client";

import { useCallback, useEffect, useState } from "react";
import { Save, Trash2, Plus, PackagePlus, Check } from "lucide-react";
import { Drink, Room, Settings } from "@/lib/types";

export default function SettingsClient() {
  const [settings, setSettings] = useState<Settings>({
    id: 1,
    grace_minutes: 5,
    rounding_minutes: 30,
  });
  const [rooms, setRooms] = useState<Room[]>([]);
  const [drinks, setDrinks] = useState<Drink[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  // إضافة غرفة جديدة
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomSingle, setNewRoomSingle] = useState("");
  const [newRoomMulti, setNewRoomMulti] = useState("");

  // إضافة مشروب جديد
  const [newDrinkName, setNewDrinkName] = useState("");
  const [newDrinkPrice, setNewDrinkPrice] = useState("");
  const [newDrinkStock, setNewDrinkStock] = useState("");

  const [addStockMap, setAddStockMap] = useState<Record<number, string>>({});

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      const json = await res.json();
      if (json.settings) setSettings(json.settings);
      setRooms(json.rooms || []);
      setDrinks(json.drinks || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);
// === [/BLOCK 1] ===

// === [BLOCK 2: دوال حفظ الإعدادات والغرف والمشروبات والاستوك] ===
  async function saveGeneralSettings() {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (res.ok) notify("تم حفظ إعدادات الوقت");
  }

  async function saveRoom(room: Room) {
    const res = await fetch("/api/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(room),
    });
    if (res.ok) {
      notify(`تم حفظ ${room.name}`);
      fetchSettings();
    }
  }

  async function addRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    const res = await fetch("/api/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newRoomName.trim(),
        single_rate: Number(newRoomSingle || 0),
        multi_rate: Number(newRoomMulti || 0),
        is_active: true,
      }),
    });
    if (res.ok) {
      setNewRoomName("");
      setNewRoomSingle("");
      setNewRoomMulti("");
      notify("تمت إضافة الغرفة");
      fetchSettings();
    }
  }

  async function deleteRoom(room: Room) {
    if (!window.confirm(`حذف ${room.name}؟`)) return;
    const res = await fetch(`/api/rooms?id=${room.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || "تعذر الحذف");
      return;
    }
    notify("تم حذف الغرفة");
    fetchSettings();
  }

  async function saveDrink(drink: Drink) {
    const res = await fetch("/api/drinks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(drink),
    });
    if (res.ok) {
      notify(`تم حفظ ${drink.name}`);
      fetchSettings();
    }
  }

  async function addDrink(e: React.FormEvent) {
    e.preventDefault();
    if (!newDrinkName.trim()) return;
    const res = await fetch("/api/drinks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newDrinkName.trim(),
        price: Number(newDrinkPrice || 0),
        stock_qty: Number(newDrinkStock || 0),
        is_active: true,
      }),
    });
    if (res.ok) {
      setNewDrinkName("");
      setNewDrinkPrice("");
      setNewDrinkStock("");
      notify("تمت إضافة المشروب");
      fetchSettings();
    }
  }

  async function addStock(drinkId: number) {
    const qty = Number(addStockMap[drinkId] || 0);
    if (!qty) return;
    const res = await fetch("/api/drinks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: drinkId, add_stock: qty }),
    });
    if (res.ok) {
      setAddStockMap((prev) => ({ ...prev, [drinkId]: "" }));
      notify("تم تزويد المخزون");
      fetchSettings();
    }
  }

  async function deleteDrink(drink: Drink) {
    if (!window.confirm(`حذف ${drink.name}؟`)) return;
    const res = await fetch(`/api/drinks?id=${drink.id}`, { method: "DELETE" });
    if (res.ok) {
      notify("تم حذف المشروب");
      fetchSettings();
    }
  }

  if (loading) {
    return <div className="py-12 text-center font-bold text-slate-500">جاري التحميل...</div>;
  }

  return (
    <div className="space-y-6">
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-emerald-600 text-white px-4 py-2 rounded-full text-sm font-extrabold shadow-lg flex items-center gap-1.5">
          <Check className="w-4 h-4" />
          <span>{toast}</span>
        </div>
      )}

      {/* 1. إعدادات تقريب الوقت */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-base font-extrabold text-slate-900">إعدادات حساب الوقت</h2>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              فترة السماح (دقائق)
            </label>
            <input
              type="number"
              min="0"
              max="29"
              value={settings.grace_minutes}
              onChange={(e) =>
                setSettings({ ...settings, grace_minutes: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-slate-300 font-bold num-en"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              وحدة التقريب (دقائق)
            </label>
            <input
              type="number"
              min="1"
              value={settings.rounding_minutes}
              onChange={(e) =>
                setSettings({ ...settings, rounding_minutes: Number(e.target.value) })
              }
              className="w-full p-2.5 rounded-xl border border-slate-300 font-bold num-en"
            />
          </div>
        </div>
        <button
          onClick={saveGeneralSettings}
          className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-extrabold text-sm flex items-center justify-center gap-1.5"
        >
          <Save className="w-4 h-4" />
          <span>حفظ إعدادات الوقت</span>
        </button>
      </section>
{/* === [/BLOCK 2] === */}

{/* === [BLOCK 3: إدارة الغرف وأسعارها] === */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-base font-extrabold text-slate-900">الغرف والأسعار</h2>

        <div className="space-y-3">
          {rooms.map((room, idx) => (
            <div
              key={room.id}
              className={`p-3 rounded-xl border-2 space-y-2.5 ${
                room.is_active ? "border-blue-200 bg-blue-50/40" : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={room.name}
                  onChange={(e) => {
                    const copy = [...rooms];
                    copy[idx] = { ...room, name: e.target.value };
                    setRooms(copy);
                  }}
                  className="flex-1 p-2 rounded-lg border border-slate-300 font-extrabold text-sm num-en"
                />
                <label className="flex items-center gap-1.5 text-xs font-extrabold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={room.is_active}
                    onChange={(e) => {
                      const copy = [...rooms];
                      copy[idx] = { ...room, is_active: e.target.checked };
                      setRooms(copy);
                    }}
                    className="w-4 h-4"
                  />
                  <span>مفعّلة</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-blue-700 mb-0.5 num-en">
                    Single / ساعة
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={room.single_rate}
                    onChange={(e) => {
                      const copy = [...rooms];
                      copy[idx] = { ...room, single_rate: Number(e.target.value) };
                      setRooms(copy);
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 font-bold text-sm num-en"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-purple-700 mb-0.5 num-en">
                    Multi / ساعة
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={room.multi_rate}
                    onChange={(e) => {
                      const copy = [...rooms];
                      copy[idx] = { ...room, multi_rate: Number(e.target.value) };
                      setRooms(copy);
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 font-bold text-sm num-en"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => saveRoom(room)}
                  className="flex-1 py-2 rounded-lg bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ</span>
                </button>
                <button
                  onClick={() => deleteRoom(room)}
                  className="px-3 py-2 rounded-lg bg-red-50 text-red-600 border border-red-200 font-bold text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* إضافة غرفة جديدة */}
        <form onSubmit={addRoom} className="pt-3 border-t border-slate-200 space-y-2">
          <div className="text-xs font-extrabold text-slate-700">+ إضافة غرفة جديدة</div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              placeholder="Room 6"
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              className="p-2 rounded-lg border border-slate-300 text-xs font-bold num-en"
            />
            <input
              type="number"
              placeholder="Single"
              value={newRoomSingle}
              onChange={(e) => setNewRoomSingle(e.target.value)}
              className="p-2 rounded-lg border border-slate-300 text-xs font-bold num-en"
            />
            <input
              type="number"
              placeholder="Multi"
              value={newRoomMulti}
              onChange={(e) => setNewRoomMulti(e.target.value)}
              className="p-2 rounded-lg border border-slate-300 text-xs font-bold num-en"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-slate-900 text-white font-extrabold text-xs flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة الغرفة</span>
          </button>
        </form>
      </section>
{/* === [/BLOCK 3] === */}

{/* === [BLOCK 4: إدارة المشروبات والمخزون (الاستوك)] === */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h2 className="text-base font-extrabold text-slate-900">المشروبات والمخزن (الاستوك)</h2>

        {/* إضافة مشروب جديد */}
        <form
          onSubmit={addDrink}
          className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2"
        >
          <div className="text-xs font-extrabold text-amber-950">+ إضافة مشروب جديد</div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="الاسم (بيبسي)"
              value={newDrinkName}
              onChange={(e) => setNewDrinkName(e.target.value)}
              className="p-2 rounded-lg border border-amber-300 bg-white text-xs font-bold"
            />
            <input
              type="number"
              step="0.5"
              required
              placeholder="السعر"
              value={newDrinkPrice}
              onChange={(e) => setNewDrinkPrice(e.target.value)}
              className="p-2 rounded-lg border border-amber-300 bg-white text-xs font-bold num-en"
            />
            <input
              type="number"
              placeholder="الكمية"
              value={newDrinkStock}
              onChange={(e) => setNewDrinkStock(e.target.value)}
              className="p-2 rounded-lg border border-amber-300 bg-white text-xs font-bold num-en"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2 rounded-lg bg-amber-500 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة المشروب</span>
          </button>
        </form>

        {/* قائمة المشروبات الحالية */}
        <div className="space-y-3">
          {drinks.map((drink, idx) => (
            <div
              key={drink.id}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={drink.name}
                  onChange={(e) => {
                    const copy = [...drinks];
                    copy[idx] = { ...drink, name: e.target.value };
                    setDrinks(copy);
                  }}
                  className="flex-1 p-2 rounded-lg border border-slate-300 bg-white font-extrabold text-sm"
                />
                <label className="flex items-center gap-1 text-xs font-extrabold">
                  <input
                    type="checkbox"
                    checked={drink.is_active}
                    onChange={(e) => {
                      const copy = [...drinks];
                      copy[idx] = { ...drink, is_active: e.target.checked };
                      setDrinks(copy);
                    }}
                    className="w-4 h-4"
                  />
                  <span>متاح</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">
                    السعر (ج)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={drink.price}
                    onChange={(e) => {
                      const copy = [...drinks];
                      copy[idx] = { ...drink, price: Number(e.target.value) };
                      setDrinks(copy);
                    }}
                    className="w-full p-2 rounded-lg border border-slate-300 bg-white font-bold text-sm num-en"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-0.5">
                    الاستوك الحالي
                  </label>
                  <input
                    type="number"
                    value={drink.stock_qty}
                    onChange={(e) => {
                      const copy = [...drinks];
                      copy[idx] = { ...drink, stock_qty: Number(e.target.value) };
                      setDrinks(copy);
                    }}
                    className={`w-full p-2 rounded-lg border bg-white font-bold text-sm num-en ${
                      drink.stock_qty <= 3 ? "border-red-400 text-red-600" : "border-slate-300"
                    }`}
                  />
                </div>
              </div>

              {/* تزويد الاستوك بسرعة */}
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  placeholder="أضف كمية (+24)"
                  value={addStockMap[drink.id] || ""}
                  onChange={(e) =>
                    setAddStockMap((prev) => ({ ...prev, [drink.id]: e.target.value }))
                  }
                  className="flex-1 p-2 rounded-lg border border-slate-300 bg-white text-xs font-bold num-en"
                />
                <button
                  type="button"
                  onClick={() => addStock(drink.id)}
                  className="px-3 py-2 rounded-lg bg-emerald-600 text-white font-extrabold text-xs flex items-center gap-1"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span>تزويد</span>
                </button>
              </div>

              <div className="flex gap-2">
                <button
                  onClick={() => saveDrink(drink)}
                  className="flex-1 py-2 rounded-lg bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ التعديل</span>
                </button>
                <button
                  onClick={() => deleteDrink(drink)}
                  className="px-3 py-2 rounded-lg bg-red-50 text-red-600 border border-red-200 font-bold text-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
// === [/BLOCK 4] ===