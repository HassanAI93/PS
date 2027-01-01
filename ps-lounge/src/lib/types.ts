// === [BLOCK 1: الأنواع الأساسية للنظام] ===
export type PlayMode = "Single" | "Multi";
export type SessionStatus = "open" | "closed";

export interface Settings {
  id: number;
  grace_minutes: number;
  rounding_minutes: number;
}

export interface Room {
  id: number;
  name: string;
  is_active: boolean;
  single_rate: number;
  multi_rate: number;
  sort_order: number;
}

export interface Drink {
  id: number;
  name: string;
  price: number;
  stock_qty: number;
  is_active: boolean;
}
// === [/BLOCK 1] ===

// === [BLOCK 2: أنواع الجلسات والطلبات والمصروفات] ===
export interface SessionSegment {
  id: number;
  session_id: number;
  mode: PlayMode;
  hourly_rate: number;
  started_at: string;
  ended_at: string | null;
}

export interface OrderItem {
  id: number;
  session_id: number | null;
  drink_id: number | null;
  drink_name: string;
  unit_price: number;
  quantity: number;
  total_price: number;
  created_at: string;
}

export interface GroupedDrinkItem {
  drink_id: number | null;
  drink_name: string;
  unit_price: number;
  quantity: number;
  total_price: number;
}

export interface SessionWithDetails {
  id: number;
  room_id: number | null;
  room_name: string;
  status: SessionStatus;
  started_at: string;
  closed_at: string | null;
  actual_minutes: number;
  billed_minutes: number;
  time_amount: number;
  drinks_amount: number;
  calculated_total: number;
  final_total: number;
  discount_amount: number;
  notes: string | null;
  segments: SessionSegment[];
  items: OrderItem[];
  grouped_items: GroupedDrinkItem[];
}

export interface Expense {
  id: number;
  category: string;
  amount: number;
  note: string | null;
  expense_date: string;
  created_at: string;
}
// === [/BLOCK 2] ===

// === [BLOCK 3: أنواع التقارير] ===
export interface RoomReportRow {
  room_name: string;
  sessions_count: number;
  actual_minutes: number;
  billed_minutes: number;
  time_revenue: number;
}

export interface DrinkReportRow {
  drink_name: string;
  quantity_sold: number;
  revenue: number;
}

export interface ExpenseCategoryRow {
  category: string;
  total_amount: number;
  count: number;
}

export interface ReportSummary {
  total_time_revenue: number;
  total_drinks_revenue: number;
  total_discounts: number;
  total_gross_revenue: number;
  total_expenses: number;
  net_profit: number;
  total_open_minutes: number;
  total_billed_minutes: number;
  rooms_breakdown: RoomReportRow[];
  drinks_breakdown: DrinkReportRow[];
  expenses_breakdown: ExpenseCategoryRow[];
}
// === [/BLOCK 3] ===