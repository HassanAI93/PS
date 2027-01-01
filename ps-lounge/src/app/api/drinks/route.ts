// === [BLOCK 1: إضافة وتعديل واستوك وحذف المشروبات] ===
import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { Drink } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const price = Math.max(0, Number(body.price ?? 0));
    const stockQty = Number(body.stock_qty ?? 0);
    const isActive = body.is_active !== false;

    if (!name) {
      return NextResponse.json({ error: "اسم المشروب مطلوب" }, { status: 400 });
    }

    const res = await query<Drink>(
      `INSERT INTO drinks (name, price, stock_qty, is_active)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, price::float8 AS price, stock_qty, is_active`,
      [name, price, stockQty, isActive]
    );

    return NextResponse.json({ drink: res.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Drinks POST error:", error);
    return NextResponse.json({ error: "فشل إضافة المشروب" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = Number(body.id);

    if (!id) {
      return NextResponse.json({ error: "رقم المشروب مطلوب" }, { status: 400 });
    }

    if (body.add_stock !== undefined) {
      const addQty = Number(body.add_stock);
      const res = await query<Drink>(
        `UPDATE drinks
         SET stock_qty = stock_qty + $1
         WHERE id = $2
         RETURNING id, name, price::float8 AS price, stock_qty, is_active`,
        [addQty, id]
      );
      return NextResponse.json({ drink: res.rows[0] });
    }

    const name = String(body.name || "").trim();
    const price = Math.max(0, Number(body.price ?? 0));
    const stockQty = Number(body.stock_qty ?? 0);
    const isActive = Boolean(body.is_active);

    if (!name) {
      return NextResponse.json({ error: "اسم المشروب مطلوب" }, { status: 400 });
    }

    const res = await query<Drink>(
      `UPDATE drinks
       SET name = $1, price = $2, stock_qty = $3, is_active = $4
       WHERE id = $5
       RETURNING id, name, price::float8 AS price, stock_qty, is_active`,
      [name, price, stockQty, isActive, id]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: "المشروب غير موجود" }, { status: 404 });
    }

    return NextResponse.json({ drink: res.rows[0] });
  } catch (error) {
    console.error("Drinks PATCH error:", error);
    return NextResponse.json({ error: "فشل تعديل المشروب" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "رقم المشروب مطلوب" }, { status: 400 });
    }

    await query(`DELETE FROM drinks WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Drinks DELETE error:", error);
    return NextResponse.json({ error: "فشل حذف المشروب" }, { status: 500 });
  }
}
// === [/BLOCK 1] ===