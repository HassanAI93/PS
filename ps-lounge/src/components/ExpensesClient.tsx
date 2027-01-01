// === [BLOCK 1: الاستيراد وإدارة حالة المصروفات] ===
"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Pencil, X } from "lucide-react";
import { formatMoney, getCairoDateString } from "@/lib/time";
import { Expense } from "@/lib/types";

const CATEGORIES = ["مشتريات", "صيانة", "كهرباء", "أخرى"];

export default function ExpensesClient() {
  const [date, setDate] = useState<string>(getCairoDateString());
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);

  const [category, setCategory] = useState<string>("مشتريات");
  const [amount, setAmount] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [editing, setEditing] = useState<Expense | null>(null);

  const fetchExpenses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/expenses?date=${date}`, { cache: "no-store" });
      const json = await res.json();
      setExpenses(json.expenses || []);
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    fetchExpenses();
  }, [fetchExpenses]);
// === [/BLOCK 1] ===

// === [BLOCK 2: إضافة وتعديل وحذف المصروفات] ===
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || Number(amount) <= 0) return;

    const method = editing ? "PATCH" : "POST";
    const body = editing
      ? { id: editing.id, category, amount: Number(amount), note, expense_date: date }
      : { category, amount: Number(amount), note, expense_date: date };

    const res = await fetch("/api/expenses", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (res.ok) {
      setAmount("");
      setNote("");
      setEditing(null);
      await fetchExpenses();
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("حذف هذا المصروف؟")) return;
    const res = await fetch(`/api/expenses?id=${id}`, { method: "DELETE" });
    if (res.ok) await fetchExpenses();
  }

  function startEdit(exp: Expense) {
    setEditing(exp);
    setCategory(exp.category);
    setAmount(String(exp.amount));
    setNote(exp.note || "");
  }

  const totalDay = expenses.reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between bg-white p-3.5 rounded-2xl border border-slate-200">
        <span className="font-extrabold text-slate-800">التاريخ:</span>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="p-2 rounded-xl border border-slate-300 font-bold text-sm num-en"
        />
      </div>

      {/* فورم إضافة / تعديل مصروف */}
      <form
        onSubmit={handleSubmit}
        className="bg-white p-4 rounded-2xl border-2 border-slate-200 space-y-3 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-slate-900">
            {editing ? "تعديل مصروف" : "إضافة مصروف جديد"}
          </h2>
          {editing && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setAmount("");
                setNote("");
              }}
              className="text-slate-500 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`py-2 rounded-xl text-xs font-extrabold border transition ${
                category === cat
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-slate-50 text-slate-700 border-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            step="0.5"
            min="0.5"
            required
            placeholder="المبلغ (ج)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="p-3 rounded-xl border border-slate-300 font-extrabold text-base num-en"
          />
          <input
            type="text"
            placeholder="التفاصيل (اختياري)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="p-3 rounded-xl border border-slate-300 text-sm font-semibold"
          />
        </div>

        <button
          type="submit"
          className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          <span>{editing ? "حفظ التعديل" : "تسجيل المصروف"}</span>
        </button>
      </form>

      {/* قائمة المصروفات */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-800">مصروفات اليوم</h3>
          <span className="text-base font-extrabold text-red-600 num-en">
            {formatMoney(totalDay)} ج
          </span>
        </div>

        {loading ? (
          <div className="text-center text-sm text-slate-500 py-4">جاري التحميل...</div>
        ) : expenses.length === 0 ? (
          <div className="text-center text-sm text-slate-500 py-4 font-semibold">
            لا توجد مصروفات مسجلة في هذا اليوم
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {expenses.map((exp) => (
              <div key={exp.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold bg-slate-100 text-slate-800 px-2 py-0.5 rounded-md">
                      {exp.category}
                    </span>
                    <span className="font-extrabold text-red-600 num-en">
                      {formatMoney(exp.amount)} ج
                    </span>
                  </div>
                  {exp.note && (
                    <div className="text-xs text-slate-600 mt-0.5 font-semibold">
                      {exp.note}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => startEdit(exp)}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(exp.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
// === [/BLOCK 2] ===