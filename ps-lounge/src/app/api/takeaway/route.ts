// === [BLOCK 1: بيع مشروب مباشر أو حذفه] ===
import { NextRequest, NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const drinkId = Number(body.drink_id);
    const quantity = Math.max(1, Number(body.quantity || 1));

    if (!drinkId) {
      return NextResponse.json({ error: "اختر المشروب" }, { status: 400 });
    }

    await withTransaction(async (client) => {
      const drinkRes = await client.query<{ id: number; name: string; price: number }>(
        `SELECT id, name, price::float8 AS price FROM drinks WHERE id = $1`,
        [drinkId]
      );
      const drink = drinkRes.rows[0];
      if (!drink) throw new Error("المشروب غير موجود");

      const unitPrice = Number(drink.price);
      const totalPrice = unitPrice * quantity;

      await client.query(
        `INSERT INTO order_items (session_id, drink_id, drink_name, unit_price, quantity, total_price)
         VALUES (NULL, $1, $2, $3, $4, $5)`,
        [drink.id, drink.name, unitPrice, quantity, totalPrice]
      );

      await client.query(`UPDATE drinks SET stock_qty = stock_qty - $1 WHERE id = $2`, [
        quantity,
        drink.id,
      ]);
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "فشل تسجيل المشروب";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const itemId = Number(req.nextUrl.searchParams.get("id"));
    if (!itemId) {
      return NextResponse.json({ error: "رقم الصنف مطلوب" }, { status: 400 });
    }

    await withTransaction(async (client) => {
      const itemRes = await client.query<{ drink_id: number | null; quantity: number }>(
        `SELECT drink_id, quantity FROM order_items WHERE id = $1 AND session_id IS NULL`,
        [itemId]
      );
      const item = itemRes.rows[0];
      if (!item) throw new Error("الطلب غير موجود");

      if (item.drink_id) {
        await client.query(`UPDATE drinks SET stock_qty = stock_qty + $1 WHERE id = $2`, [
          item.quantity,
          item.drink_id,
        ]);
      }

      await client.query(`DELETE FROM order_items WHERE id = $1`, [itemId]);
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "فشل الحذف";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
// === [/BLOCK 1] ===