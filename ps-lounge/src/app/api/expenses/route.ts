// === [BLOCK 1: إدارة المصروفات اليومية والشهرية] ===
import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCairoDateString } from "@/lib/time";
import { Expense } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const dateParam = req.nextUrl.searchParams.get("date");
    const monthParam = req.nextUrl.searchParams.get("month");

    if (monthParam) {
      const startDate = `${monthParam}-01`;
      const res = await query<Expense>(
        `SELECT id, category, amount::float8 AS amount, note, expense_date::text AS expense_date, created_at
         FROM expenses
         WHERE expense_date >= $1::date
           AND expense_date < ($1::date + INTERVAL '1 month')
         ORDER BY expense_date DESC, id DESC`,
        [startDate]
      );
      return NextResponse.json({ expenses: res.rows });
    }

    const targetDate = dateParam || getCairoDateString();
    const res = await query<Expense>(
      `SELECT id, category, amount::float8 AS amount, note, expense_date::text AS expense_date, created_at
       FROM expenses
       WHERE expense_date = $1::date
       ORDER BY id DESC`,
      [targetDate]
    );
    return NextResponse.json({ expenses: res.rows });
  } catch (error) {
    console.error("Expenses GET error:", error);
    return NextResponse.json({ error: "فشل تحميل المصروفات" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const category = String(body.category || "أخرى").trim();
    const amount = Number(body.amount);
    const note = body.note ? String(body.note).trim() : null;
    const expenseDate = body.expense_date ? String(body.expense_date) : getCairoDateString();

    if (!amount || amount <= 0) {
      return NextResponse.json({ error: "أدخل مبلغاً صحيحاً" }, { status: 400 });
    }

    const res = await query<Expense>(
      `INSERT INTO expenses (category, amount, note, expense_date)
       VALUES ($1, $2, $3, $4::date)
       RETURNING id, category, amount::float8 AS amount, note, expense_date::text AS expense_date, created_at`,
      [category, amount, note, expenseDate]
    );

    return NextResponse.json({ expense: res.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Expenses POST error:", error);
    return NextResponse.json({ error: "فشل إضافة المصروف" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = Number(body.id);
    const category = String(body.category || "أخرى").trim();
    const amount = Number(body.amount);
    const note = body.note ? String(body.note).trim() : null;
    const expenseDate = body.expense_date ? String(body.expense_date) : getCairoDateString();

    if (!id || !amount || amount <= 0) {
      return NextResponse.json({ error: "بيانات التعديل غير صحيحة" }, { status: 400 });
    }

    const res = await query<Expense>(
      `UPDATE expenses
       SET category = $1, amount = $2, note = $3, expense_date = $4::date
       WHERE id = $5
       RETURNING id, category, amount::float8 AS amount, note, expense_date::text AS expense_date, created_at`,
      [category, amount, note, expenseDate, id]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: "المصروف غير موجود" }, { status: 404 });
    }

    return NextResponse.json({ expense: res.rows[0] });
  } catch (error) {
    console.error("Expenses PATCH error:", error);
    return NextResponse.json({ error: "فشل تعديل المصروف" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "رقم المصروف مطلوب" }, { status: 400 });
    }

    const res = await query(`DELETE FROM expenses WHERE id = $1 RETURNING id`, [id]);
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "المصروف غير موجود" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Expenses DELETE error:", error);
    return NextResponse.json({ error: "فشل حذف المصروف" }, { status: 500 });
  }
}
// === [/BLOCK 1] ===