// === [BLOCK 1: إضافة وتعديل وحذف الغرف] ===
import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { Room } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = String(body.name || "").trim();
    const singleRate = Math.max(0, Number(body.single_rate ?? 0));
    const multiRate = Math.max(0, Number(body.multi_rate ?? 0));
    const isActive = body.is_active !== false;

    if (!name) {
      return NextResponse.json({ error: "اسم الغرفة مطلوب" }, { status: 400 });
    }

    const orderRes = await query<{ next_order: number }>(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order FROM rooms`
    );

    const res = await query<Room>(
      `INSERT INTO rooms (name, is_active, single_rate, multi_rate, sort_order)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, is_active, single_rate::float8 AS single_rate, multi_rate::float8 AS multi_rate, sort_order`,
      [name, isActive, singleRate, multiRate, orderRes.rows[0].next_order]
    );

    return NextResponse.json({ room: res.rows[0] }, { status: 201 });
  } catch (error) {
    console.error("Rooms POST error:", error);
    return NextResponse.json({ error: "فشل إضافة الغرفة" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const id = Number(body.id);
    const name = String(body.name || "").trim();
    const singleRate = Math.max(0, Number(body.single_rate ?? 0));
    const multiRate = Math.max(0, Number(body.multi_rate ?? 0));
    const isActive = Boolean(body.is_active);

    if (!id || !name) {
      return NextResponse.json({ error: "بيانات الغرفة غير مكتملة" }, { status: 400 });
    }

    const res = await query<Room>(
      `UPDATE rooms
       SET name = $1, single_rate = $2, multi_rate = $3, is_active = $4
       WHERE id = $5
       RETURNING id, name, is_active, single_rate::float8 AS single_rate, multi_rate::float8 AS multi_rate, sort_order`,
      [name, singleRate, multiRate, isActive, id]
    );

    if (res.rows.length === 0) {
      return NextResponse.json({ error: "الغرفة غير موجودة" }, { status: 404 });
    }

    return NextResponse.json({ room: res.rows[0] });
  } catch (error) {
    console.error("Rooms PATCH error:", error);
    return NextResponse.json({ error: "فشل تعديل الغرفة" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "رقم الغرفة مطلوب" }, { status: 400 });
    }

    const openCheck = await query(
      `SELECT id FROM sessions WHERE room_id = $1 AND status = 'open' LIMIT 1`,
      [id]
    );
    if (openCheck.rows.length > 0) {
      return NextResponse.json(
        { error: "لا يمكن حذف غرفة مفتوحة حالياً، أغلق الجلسة أولاً" },
        { status: 400 }
      );
    }

    await query(`DELETE FROM rooms WHERE id = $1`, [id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Rooms DELETE error:", error);
    return NextResponse.json({ error: "فشل حذف الغرفة" }, { status: 500 });
  }
}
// === [/BLOCK 1] ===