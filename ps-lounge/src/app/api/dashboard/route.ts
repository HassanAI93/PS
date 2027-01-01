// === [BLOCK 1: تهيئة المسار وجلب بيانات لوحة التحكم] ===
import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { groupOrderItems } from "@/lib/pricing";
import { getCairoDateString } from "@/lib/time";
import {
  Drink,
  OrderItem,
  Room,
  SessionSegment,
  SessionWithDetails,
  Settings,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const todayCairo = getCairoDateString();

    const [settingsRes, roomsRes, drinksRes, openSessRes, closedTodayRes, takeawayRes] =
      await Promise.all([
        query<Settings>(`SELECT id, grace_minutes, rounding_minutes FROM settings WHERE id = 1`),
        query<Room>(
          `SELECT id, name, is_active, single_rate::float8 AS single_rate, multi_rate::float8 AS multi_rate, sort_order
           FROM rooms
           ORDER BY sort_order ASC, id ASC`
        ),
        query<Drink>(
          `SELECT id, name, price::float8 AS price, stock_qty, is_active
           FROM drinks
           WHERE is_active = TRUE
           ORDER BY name ASC`
        ),
        query<SessionWithDetails>(
          `SELECT id, room_id, room_name, status, started_at, closed_at,
                  actual_minutes, billed_minutes,
                  time_amount::float8 AS time_amount,
                  drinks_amount::float8 AS drinks_amount,
                  calculated_total::float8 AS calculated_total,
                  final_total::float8 AS final_total,
                  discount_amount::float8 AS discount_amount,
                  notes
           FROM sessions
           WHERE status = 'open'
           ORDER BY started_at ASC`
        ),
        query<SessionWithDetails>(
          `SELECT id, room_id, room_name, status, started_at, closed_at,
                  actual_minutes, billed_minutes,
                  time_amount::float8 AS time_amount,
                  drinks_amount::float8 AS drinks_amount,
                  calculated_total::float8 AS calculated_total,
                  final_total::float8 AS final_total,
                  discount_amount::float8 AS discount_amount,
                  notes
           FROM sessions
           WHERE status = 'closed'
             AND closed_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND closed_at < (($1::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Cairo')
           ORDER BY closed_at DESC`,
          [todayCairo]
        ),
        query<OrderItem>(
          `SELECT id, session_id, drink_id, drink_name,
                  unit_price::float8 AS unit_price,
                  quantity,
                  total_price::float8 AS total_price,
                  created_at
           FROM order_items
           WHERE session_id IS NULL
             AND created_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND created_at < (($1::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Africa/Cairo')
           ORDER BY created_at DESC`,
          [todayCairo]
        ),
      ]);
// === [/BLOCK 1] ===

// === [BLOCK 2: ربط الفترات والمشروبات بكل جلسة] ===
    const allSessions = [...openSessRes.rows, ...closedTodayRes.rows];
    const sessionIds = allSessions.map((s) => s.id);

    let segmentsBySession = new Map<number, SessionSegment[]>();
    let itemsBySession = new Map<number, OrderItem[]>();

    if (sessionIds.length > 0) {
      const [segRes, itemsRes] = await Promise.all([
        query<SessionSegment>(
          `SELECT id, session_id, mode, hourly_rate::float8 AS hourly_rate, started_at, ended_at
           FROM session_segments
           WHERE session_id = ANY($1::int[])
           ORDER BY started_at ASC, id ASC`,
          [sessionIds]
        ),
        query<OrderItem>(
          `SELECT id, session_id, drink_id, drink_name,
                  unit_price::float8 AS unit_price,
                  quantity,
                  total_price::float8 AS total_price,
                  created_at
           FROM order_items
           WHERE session_id = ANY($1::int[])
           ORDER BY created_at ASC, id ASC`,
          [sessionIds]
        ),
      ]);

      for (const seg of segRes.rows) {
        const list = segmentsBySession.get(seg.session_id) ?? [];
        list.push(seg);
        segmentsBySession.set(seg.session_id, list);
      }

      for (const item of itemsRes.rows) {
        if (item.session_id !== null) {
          const list = itemsBySession.get(item.session_id) ?? [];
          list.push(item);
          itemsBySession.set(item.session_id, list);
        }
      }
    }

    const enrichSession = (s: SessionWithDetails): SessionWithDetails => {
      const items = itemsBySession.get(s.id) ?? [];
      return {
        ...s,
        segments: segmentsBySession.get(s.id) ?? [],
        items,
        grouped_items: groupOrderItems(items),
      };
    };

    const settings: Settings = settingsRes.rows[0] ?? {
      id: 1,
      grace_minutes: 5,
      rounding_minutes: 30,
    };

    return NextResponse.json({
      today: todayCairo,
      settings,
      rooms: roomsRes.rows,
      drinks: drinksRes.rows,
      open_sessions: openSessRes.rows.map(enrichSession),
      closed_today_sessions: closedTodayRes.rows.map(enrichSession),
      today_takeaway_items: takeawayRes.rows,
    });
  } catch (error) {
    console.error("Dashboard GET error:", error);
    return NextResponse.json({ error: "فشل تحميل البيانات" }, { status: 500 });
  }
}
// === [/BLOCK 2] ===