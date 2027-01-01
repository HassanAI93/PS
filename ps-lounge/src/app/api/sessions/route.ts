// === [BLOCK 1: الاستيراد وبدء جلسة جديدة (تلقائي أو يدوي)] ===
import { NextRequest, NextResponse } from "next/server";
import { withTransaction } from "@/lib/db";
import { calculateSessionTime } from "@/lib/pricing";
import { getCairoDateString } from "@/lib/time";
import { PlayMode, Room, SessionSegment, Settings } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const roomId = Number(body.room_id);
    const mode: PlayMode = body.mode === "Multi" ? "Multi" : "Single";
    const manualTime: string | undefined = body.manual_time?.trim();
    const manualDate: string | undefined = body.manual_date?.trim();

    if (!roomId) {
      return NextResponse.json({ error: "رقم الغرفة مطلوب" }, { status: 400 });
    }

    const sessionId = await withTransaction(async (client) => {
      const roomRes = await client.query<Room>(
        `SELECT id, name, single_rate::float8 AS single_rate, multi_rate::float8 AS multi_rate
         FROM rooms WHERE id = $1`,
        [roomId]
      );
      const room = roomRes.rows[0];
      if (!room) throw new Error("الغرفة غير موجودة");

      const existingOpen = await client.query(
        `SELECT id FROM sessions WHERE room_id = $1 AND status = 'open' LIMIT 1`,
        [roomId]
      );
      if (existingOpen.rows.length > 0) {
        throw new Error("هذه الغرفة مفتوحة بالفعل");
      }

      const hourlyRate = mode === "Multi" ? Number(room.multi_rate) : Number(room.single_rate);

      let startedAtExpr = "NOW()";
      let params: unknown[] = [room.id, room.name];

      if (manualTime) {
        const targetDate = manualDate || getCairoDateString();
        const tsString = `${targetDate} ${manualTime}:00`;
        const checkTime = await client.query<{ is_future: boolean }>(
          `SELECT (($1::timestamp AT TIME ZONE 'Africa/Cairo') > NOW() + INTERVAL '2 minutes') AS is_future`,
          [tsString]
        );
        if (checkTime.rows[0]?.is_future) {
          throw new Error("وقت البداية اليدوي لا يمكن أن يكون في المستقبل");
        }
        startedAtExpr = `($3::timestamp AT TIME ZONE 'Africa/Cairo')`;
        params.push(tsString);
      }

      const sessInsert = await client.query<{ id: number; started_at: string }>(
        `INSERT INTO sessions (room_id, room_name, status, started_at)
         VALUES ($1, $2, 'open', ${startedAtExpr})
         RETURNING id, started_at`,
        params
      );

      const newSession = sessInsert.rows[0];

      await client.query(
        `INSERT INTO session_segments (session_id, mode, hourly_rate, started_at)
         VALUES ($1, $2, $3, $4)`,
        [newSession.id, mode, hourlyRate, newSession.started_at]
      );

      return newSession.id;
    });

    return NextResponse.json({ id: sessionId }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "فشل بدء الجلسة";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
// === [/BLOCK 1] ===

// === [BLOCK 2: تعديل الجلسة (تحويل النوع / وقت البداية / المشروبات / الإغلاق)] ===
export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "switch_mode") {
      const sessionId = Number(body.session_id);
      await withTransaction(async (client) => {
        const sessRes = await client.query<{ id: number; room_id: number | null; status: string }>(
          `SELECT id, room_id, status FROM sessions WHERE id = $1`,
          [sessionId]
        );
        const sess = sessRes.rows[0];
        if (!sess || sess.status !== "open") throw new Error("الجلسة غير مفتوحة");

        const segRes = await client.query<SessionSegment>(
          `SELECT id, mode, hourly_rate::float8 AS hourly_rate
           FROM session_segments
           WHERE session_id = $1 AND ended_at IS NULL
           ORDER BY id DESC LIMIT 1`,
          [sessionId]
        );
        const activeSeg = segRes.rows[0];
        if (!activeSeg) throw new Error("لا توجد فترة نشطة");

        const nextMode: PlayMode = activeSeg.mode === "Single" ? "Multi" : "Single";
        let nextRate = 0;

        if (sess.room_id) {
          const roomRes = await client.query<Room>(
            `SELECT single_rate::float8 AS single_rate, multi_rate::float8 AS multi_rate
             FROM rooms WHERE id = $1`,
            [sess.room_id]
          );
          if (roomRes.rows[0]) {
            nextRate =
              nextMode === "Multi"
                ? Number(roomRes.rows[0].multi_rate)
                : Number(roomRes.rows[0].single_rate);
          }
        }

        const nowRes = await client.query<{ now_ts: string }>(`SELECT NOW() AS now_ts`);
        const nowTs = nowRes.rows[0].now_ts;

        await client.query(`UPDATE session_segments SET ended_at = $1 WHERE id = $2`, [
          nowTs,
          activeSeg.id,
        ]);

        await client.query(
          `INSERT INTO session_segments (session_id, mode, hourly_rate, started_at)
           VALUES ($1, $2, $3, $4)`,
          [sessionId, nextMode, nextRate, nowTs]
        );
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "update_start_time") {
      const sessionId = Number(body.session_id);
      const manualTime = String(body.manual_time || "").trim();
      const manualDate = String(body.manual_date || getCairoDateString()).trim();

      if (!manualTime) throw new Error("يرجى إدخال الوقت");

      await withTransaction(async (client) => {
        const tsString = `${manualDate} ${manualTime}:00`;
        const validRes = await client.query<{ ts: string; is_future: boolean }>(
          `SELECT ($1::timestamp AT TIME ZONE 'Africa/Cairo') AS ts,
                  (($1::timestamp AT TIME ZONE 'Africa/Cairo') > NOW() + INTERVAL '2 minutes') AS is_future`,
          [tsString]
        );
        if (validRes.rows[0].is_future) {
          throw new Error("لا يمكن وضع وقت في المستقبل");
        }
        const newStart = validRes.rows[0].ts;

        const segsRes = await client.query<{ id: number; ended_at: string | null }>(
          `SELECT id, ended_at FROM session_segments WHERE session_id = $1 ORDER BY started_at ASC, id ASC`,
          [sessionId]
        );
        const firstSeg = segsRes.rows[0];
        if (!firstSeg) throw new Error("الجلسة غير موجودة");

        if (firstSeg.ended_at && new Date(newStart) > new Date(firstSeg.ended_at)) {
          throw new Error("وقت البداية لا يمكن أن يكون بعد وقت التحويل");
        }

        await client.query(`UPDATE sessions SET started_at = $1 WHERE id = $2`, [
          newStart,
          sessionId,
        ]);
        await client.query(`UPDATE session_segments SET started_at = $1 WHERE id = $2`, [
          newStart,
          firstSeg.id,
        ]);
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "add_drink") {
      const sessionId = Number(body.session_id);
      const drinkId = Number(body.drink_id);
      const quantity = Math.max(1, Number(body.quantity || 1));

      await withTransaction(async (client) => {
        const sessRes = await client.query<{ id: number; status: string }>(
          `SELECT id, status FROM sessions WHERE id = $1`,
          [sessionId]
        );
        const sess = sessRes.rows[0];
        if (!sess) throw new Error("الجلسة غير موجودة");

        const drinkRes = await client.query<{
          id: number;
          name: string;
          price: number;
        }>(`SELECT id, name, price::float8 AS price FROM drinks WHERE id = $1`, [drinkId]);
        const drink = drinkRes.rows[0];
        if (!drink) throw new Error("المشروب غير موجود");

        const unitPrice = Number(drink.price);
        const totalPrice = unitPrice * quantity;

        await client.query(
          `INSERT INTO order_items (session_id, drink_id, drink_name, unit_price, quantity, total_price)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [sessionId, drink.id, drink.name, unitPrice, quantity, totalPrice]
        );

        await client.query(`UPDATE drinks SET stock_qty = stock_qty - $1 WHERE id = $2`, [
          quantity,
          drink.id,
        ]);

        if (sess.status === "closed") {
          await client.query(
            `UPDATE sessions
             SET drinks_amount = drinks_amount + $1,
                 calculated_total = calculated_total + $1,
                 final_total = final_total + $1
             WHERE id = $2`,
            [totalPrice, sessionId]
          );
        }
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "remove_item") {
      const itemId = Number(body.item_id);

      await withTransaction(async (client) => {
        const itemRes = await client.query<{
          id: number;
          session_id: number | null;
          drink_id: number | null;
          quantity: number;
          total_price: number;
        }>(
          `SELECT id, session_id, drink_id, quantity, total_price::float8 AS total_price
           FROM order_items WHERE id = $1`,
          [itemId]
        );
        const item = itemRes.rows[0];
        if (!item) throw new Error("الصنف غير موجود");

        if (item.drink_id) {
          await client.query(`UPDATE drinks SET stock_qty = stock_qty + $1 WHERE id = $2`, [
            item.quantity,
            item.drink_id,
          ]);
        }

        await client.query(`DELETE FROM order_items WHERE id = $1`, [itemId]);

        if (item.session_id) {
          const sessRes = await client.query<{ status: string }>(
            `SELECT status FROM sessions WHERE id = $1`,
            [item.session_id]
          );
          if (sessRes.rows[0]?.status === "closed") {
            await client.query(
              `UPDATE sessions
               SET drinks_amount = GREATEST(0, drinks_amount - $1),
                   calculated_total = GREATEST(0, calculated_total - $1),
                   final_total = GREATEST(0, final_total - $1)
               WHERE id = $2`,
              [Number(item.total_price), item.session_id]
            );
          }
        }
      });

      return NextResponse.json({ ok: true });
    }
// === [/BLOCK 2] ===

// === [BLOCK 3: إغلاق الجلسة وتعديل السعر النهائي] ===
    if (action === "close") {
      const sessionId = Number(body.session_id);
      const customFinalTotal =
        body.final_total !== undefined && body.final_total !== null && body.final_total !== ""
          ? Number(body.final_total)
          : null;
      const notes = body.notes ? String(body.notes) : null;

      await withTransaction(async (client) => {
        const sessRes = await client.query<{ id: number; status: string }>(
          `SELECT id, status FROM sessions WHERE id = $1`,
          [sessionId]
        );
        const sess = sessRes.rows[0];
        if (!sess || sess.status !== "open") throw new Error("الجلسة غير مفتوحة");

        const nowRes = await client.query<{ now_ts: string }>(`SELECT NOW() AS now_ts`);
        const nowTs = nowRes.rows[0].now_ts;

        await client.query(
          `UPDATE session_segments SET ended_at = $1 WHERE session_id = $2 AND ended_at IS NULL`,
          [nowTs, sessionId]
        );

        const [segsRes, itemsRes, settingsRes] = await Promise.all([
          client.query<SessionSegment>(
            `SELECT id, session_id, mode, hourly_rate::float8 AS hourly_rate, started_at, ended_at
             FROM session_segments WHERE session_id = $1 ORDER BY started_at ASC`,
            [sessionId]
          ),
          client.query<{ sum: number }>(
            `SELECT COALESCE(SUM(total_price), 0)::float8 AS sum FROM order_items WHERE session_id = $1`,
            [sessionId]
          ),
          client.query<Settings>(
            `SELECT id, grace_minutes, rounding_minutes FROM settings WHERE id = 1`
          ),
        ]);

        const settings = settingsRes.rows[0] ?? {
          id: 1,
          grace_minutes: 5,
          rounding_minutes: 30,
        };

        const calc = calculateSessionTime(
          segsRes.rows,
          new Date(nowTs),
          settings.grace_minutes,
          settings.rounding_minutes
        );

        const drinksAmount = Number(itemsRes.rows[0]?.sum ?? 0);
        const calculatedTotal = calc.timeAmount + drinksAmount;
        const finalTotal = customFinalTotal !== null ? Math.max(0, customFinalTotal) : calculatedTotal;
        const discountAmount = calculatedTotal - finalTotal;

        await client.query(
          `UPDATE sessions
           SET status = 'closed',
               closed_at = $1,
               actual_minutes = $2,
               billed_minutes = $3,
               time_amount = $4,
               drinks_amount = $5,
               calculated_total = $6,
               final_total = $7,
               discount_amount = $8,
               notes = $9
           WHERE id = $10`,
          [
            nowTs,
            calc.actualMinutes,
            calc.billedMinutes,
            calc.timeAmount,
            drinksAmount,
            calculatedTotal,
            finalTotal,
            discountAmount,
            notes,
            sessionId,
          ]
        );
      });

      return NextResponse.json({ ok: true });
    }

    if (action === "update_closed_total") {
      const sessionId = Number(body.session_id);
      const finalTotal = Math.max(0, Number(body.final_total));
      const notes = body.notes !== undefined ? String(body.notes) : null;

      await withTransaction(async (client) => {
        const res = await client.query<{ calculated_total: number }>(
          `SELECT calculated_total::float8 AS calculated_total FROM sessions WHERE id = $1 AND status = 'closed'`,
          [sessionId]
        );
        const row = res.rows[0];
        if (!row) throw new Error("الفاتورة غير موجودة");

        const discountAmount = Number(row.calculated_total) - finalTotal;

        await client.query(
          `UPDATE sessions SET final_total = $1, discount_amount = $2, notes = COALESCE($3, notes) WHERE id = $4`,
          [finalTotal, discountAmount, notes, sessionId]
        );
      });

      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "إجراء غير معروف" }, { status: 400 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "حدث خطأ";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
// === [/BLOCK 3] ===

// === [BLOCK 4: حذف جلسة مفتوحة بالغلط أو فاتورة مقفولة مع استرجاع المخزون] ===
export async function DELETE(req: NextRequest) {
  try {
    const idParam = req.nextUrl.searchParams.get("id");
    const sessionId = Number(idParam);
    if (!sessionId) {
      return NextResponse.json({ error: "رقم الجلسة مطلوب" }, { status: 400 });
    }

    await withTransaction(async (client) => {
      const itemsRes = await client.query<{ drink_id: number | null; quantity: number }>(
        `SELECT drink_id, quantity FROM order_items WHERE session_id = $1`,
        [sessionId]
      );

      for (const item of itemsRes.rows) {
        if (item.drink_id) {
          await client.query(`UPDATE drinks SET stock_qty = stock_qty + $1 WHERE id = $2`, [
            item.quantity,
            item.drink_id,
          ]);
        }
      }

      const delRes = await client.query(`DELETE FROM sessions WHERE id = $1 RETURNING id`, [
        sessionId,
      ]);
      if (delRes.rows.length === 0) throw new Error("الجلسة غير موجودة");
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "فشل الحذف";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
// === [/BLOCK 4] ===