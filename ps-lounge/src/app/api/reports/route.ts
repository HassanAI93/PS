// === [BLOCK 1: تحديد الفترة الزمنية بتوقيت القاهرة] ===
import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";
import { getCairoDateString, getCairoMonthString } from "@/lib/time";
import {
  DrinkReportRow,
  ExpenseCategoryRow,
  ReportSummary,
  RoomReportRow,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const type = req.nextUrl.searchParams.get("type") === "monthly" ? "monthly" : "daily";
    const dateParam = req.nextUrl.searchParams.get("date") || getCairoDateString();
    const monthParam = req.nextUrl.searchParams.get("month") || getCairoMonthString();

    const baseDate = type === "monthly" ? `${monthParam}-01` : dateParam;
    const intervalSql = type === "monthly" ? `INTERVAL '1 month'` : `INTERVAL '1 day'`;
// === [/BLOCK 1] ===

// === [BLOCK 2: استعلامات الجلسات والمشروبات والمصروفات] ===
    const [sessionsAggRes, roomsRes, takeawayAggRes, drinksRes, expensesRes] =
      await Promise.all([
        query<{
          total_time_revenue: number;
          total_session_drinks_revenue: number;
          total_discounts: number;
          total_final_sessions: number;
          total_open_minutes: number;
          total_billed_minutes: number;
        }>(
          `SELECT
             COALESCE(SUM(time_amount), 0)::float8 AS total_time_revenue,
             COALESCE(SUM(drinks_amount), 0)::float8 AS total_session_drinks_revenue,
             COALESCE(SUM(discount_amount), 0)::float8 AS total_discounts,
             COALESCE(SUM(final_total), 0)::float8 AS total_final_sessions,
             COALESCE(SUM(actual_minutes), 0)::int AS total_open_minutes,
             COALESCE(SUM(billed_minutes), 0)::int AS total_billed_minutes
           FROM sessions
           WHERE status = 'closed'
             AND closed_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND closed_at < (($1::date + ${intervalSql})::timestamp AT TIME ZONE 'Africa/Cairo')`,
          [baseDate]
        ),
        query<RoomReportRow>(
          `SELECT
             room_name,
             COUNT(*)::int AS sessions_count,
             COALESCE(SUM(actual_minutes), 0)::int AS actual_minutes,
             COALESCE(SUM(billed_minutes), 0)::int AS billed_minutes,
             COALESCE(SUM(time_amount), 0)::float8 AS time_revenue
           FROM sessions
           WHERE status = 'closed'
             AND closed_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND closed_at < (($1::date + ${intervalSql})::timestamp AT TIME ZONE 'Africa/Cairo')
           GROUP BY room_name
           ORDER BY room_name ASC`,
          [baseDate]
        ),
        query<{ takeaway_revenue: number }>(
          `SELECT COALESCE(SUM(total_price), 0)::float8 AS takeaway_revenue
           FROM order_items
           WHERE session_id IS NULL
             AND created_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND created_at < (($1::date + ${intervalSql})::timestamp AT TIME ZONE 'Africa/Cairo')`,
          [baseDate]
        ),
        query<DrinkReportRow>(
          `SELECT
             oi.drink_name,
             COALESCE(SUM(oi.quantity), 0)::int AS quantity_sold,
             COALESCE(SUM(oi.total_price), 0)::float8 AS revenue
           FROM order_items oi
           LEFT JOIN sessions s ON s.id = oi.session_id
           WHERE (
             oi.session_id IS NULL
             AND oi.created_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND oi.created_at < (($1::date + ${intervalSql})::timestamp AT TIME ZONE 'Africa/Cairo')
           ) OR (
             oi.session_id IS NOT NULL
             AND s.status = 'closed'
             AND s.closed_at >= ($1::date::timestamp AT TIME ZONE 'Africa/Cairo')
             AND s.closed_at < (($1::date + ${intervalSql})::timestamp AT TIME ZONE 'Africa/Cairo')
           )
           GROUP BY oi.drink_name
           ORDER BY revenue DESC, quantity_sold DESC`,
          [baseDate]
        ),
        query<ExpenseCategoryRow>(
          `SELECT
             category,
             COALESCE(SUM(amount), 0)::float8 AS total_amount,
             COUNT(*)::int AS count
           FROM expenses
           WHERE expense_date >= $1::date
             AND expense_date < ($1::date + ${intervalSql})
           GROUP BY category
           ORDER BY total_amount DESC`,
          [baseDate]
        ),
      ]);
// === [/BLOCK 2] ===

// === [BLOCK 3: تجميع ملخص التقرير النهائي] ===
    const sessAgg = sessionsAggRes.rows[0];
    const takeawayRev = Number(takeawayAggRes.rows[0]?.takeaway_revenue ?? 0);

    const totalTimeRevenue = Number(sessAgg.total_time_revenue);
    const totalDrinksRevenue = Number(sessAgg.total_session_drinks_revenue) + takeawayRev;
    const totalDiscounts = Number(sessAgg.total_discounts);
    const totalGrossRevenue = Number(sessAgg.total_final_sessions) + takeawayRev;
    const totalExpenses = expensesRes.rows.reduce(
      (sum, row) => sum + Number(row.total_amount),
      0
    );
    const netProfit = totalGrossRevenue - totalExpenses;

    const summary: ReportSummary = {
      total_time_revenue: totalTimeRevenue,
      total_drinks_revenue: totalDrinksRevenue,
      total_discounts: totalDiscounts,
      total_gross_revenue: totalGrossRevenue,
      total_expenses: totalExpenses,
      net_profit: netProfit,
      total_open_minutes: Number(sessAgg.total_open_minutes),
      total_billed_minutes: Number(sessAgg.total_billed_minutes),
      rooms_breakdown: roomsRes.rows,
      drinks_breakdown: drinksRes.rows,
      expenses_breakdown: expensesRes.rows,
    };

    return NextResponse.json({ summary });
  } catch (error) {
    console.error("Reports GET error:", error);
    return NextResponse.json({ error: "فشل استخراج التقرير" }, { status: 500 });
  }
}
// === [/BLOCK 3] ===