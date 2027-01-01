// === [BLOCK 1: جلب وتحديث إعدادات النظام] ===
import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { Drink, Room, Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [settingsRes, roomsRes, drinksRes] = await Promise.all([
      query<Settings>(`SELECT id, grace_minutes, rounding_minutes FROM settings WHERE id = 1`),
      query<Room>(
        `SELECT id, name, is_active, single_rate::float8 AS single_rate, multi_rate::float8 AS multi_rate, sort_order
         FROM rooms
         ORDER BY sort_order ASC, id ASC`
      ),
      query<Drink>(
        `SELECT id, name, price::float8 AS price, stock_qty, is_active
         FROM drinks
         ORDER BY name ASC, id ASC`
      ),
    ]);

    return NextResponse.json({
      settings: settingsRes.rows[0] ?? { id: 1, grace_minutes: 5, rounding_minutes: 30 },
      rooms: roomsRes.rows,
      drinks: drinksRes.rows,
    });
  } catch (error) {
    console.error("Settings GET error:", error);
    return NextResponse.json({ error: "فشل تحميل الضبط" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const graceMinutes = Math.max(0, Math.min(29, Number(body.grace_minutes ?? 5)));
    const roundingMinutes = Math.max(1, Number(body.rounding_minutes ?? 30));

    const res = await query<Settings>(
      `UPDATE settings
       SET grace_minutes = $1, rounding_minutes = $2, updated_at = NOW()
       WHERE id = 1
       RETURNING id, grace_minutes, rounding_minutes`,
      [graceMinutes, roundingMinutes]
    );

    return NextResponse.json({ settings: res.rows[0] });
  } catch (error) {
    console.error("Settings PATCH error:", error);
    return NextResponse.json({ error: "فشل حفظ الإعدادات" }, { status: 500 });
  }
}
// === [/BLOCK 1] ===