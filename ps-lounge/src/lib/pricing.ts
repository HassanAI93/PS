// === [BLOCK 1: دالة تقريب الوقت النسبية] ===
import { GroupedDrinkItem, OrderItem, SessionSegment } from "./types";

export function applyRelativeRounding(
  actualMinutes: number,
  graceMinutes: number = 5,
  blockMinutes: number = 30
): number {
  const safeMins = Math.max(0, Math.floor(actualMinutes));
  const safeGrace = Math.max(0, Math.floor(graceMinutes));
  const safeBlock = Math.max(1, Math.floor(blockMinutes));

  if (safeMins <= safeGrace) {
    return 0;
  }

  const fullBlocks = Math.floor(safeMins / safeBlock);
  const remainder = safeMins % safeBlock;

  if (remainder > safeGrace) {
    return (fullBlocks + 1) * safeBlock;
  }

  return fullBlocks * safeBlock;
}
// === [/BLOCK 1] ===

// === [BLOCK 2: محرك حساب سعر الجلسة مع التحويل Single/Multi] ===
export interface TimeCalculationResult {
  actualSeconds: number;
  actualMinutes: number;
  billedMinutes: number;
  singleMinutes: number;
  multiMinutes: number;
  timeAmount: number;
}

export function calculateSessionTime(
  segments: Pick<SessionSegment, "mode" | "hourly_rate" | "started_at" | "ended_at">[],
  referenceEnd: Date = new Date(),
  graceMinutes: number = 5,
  blockMinutes: number = 30
): TimeCalculationResult {
  if (!segments || segments.length === 0) {
    return {
      actualSeconds: 0,
      actualMinutes: 0,
      billedMinutes: 0,
      singleMinutes: 0,
      multiMinutes: 0,
      timeAmount: 0,
    };
  }

  let totalSeconds = 0;
  let singleSeconds = 0;
  let multiSeconds = 0;

  const segDurations = segments.map((seg) => {
    const startMs = new Date(seg.started_at).getTime();
    const endMs = seg.ended_at ? new Date(seg.ended_at).getTime() : referenceEnd.getTime();
    const sec = Math.max(0, Math.floor((endMs - startMs) / 1000));
    totalSeconds += sec;
    if (seg.mode === "Single") singleSeconds += sec;
    else multiSeconds += sec;
    return {
      mode: seg.mode,
      hourlyRate: Number(seg.hourly_rate),
      seconds: sec,
    };
  });

  const actualMinutes = Math.floor(totalSeconds / 60);
  const billedMinutes = applyRelativeRounding(actualMinutes, graceMinutes, blockMinutes);

  if (billedMinutes === 0 || totalSeconds === 0) {
    return {
      actualSeconds: totalSeconds,
      actualMinutes,
      billedMinutes: 0,
      singleMinutes: Math.round(singleSeconds / 60),
      multiMinutes: Math.round(multiSeconds / 60),
      timeAmount: 0,
    };
  }

  let rawAmount = 0;

  if (segDurations.length === 1) {
    rawAmount = (billedMinutes / 60) * segDurations[0].hourlyRate;
  } else {
    // حساب كل فترة بدقة، وإضافة فرق التقريب (أو خصمه) على آخر فترة لعب
    const actualMinsExact = totalSeconds / 60;
    const diffMinutes = billedMinutes - actualMinsExact;

    segDurations.forEach((seg, idx) => {
      let segMins = seg.seconds / 60;
      if (idx === segDurations.length - 1) {
        segMins = Math.max(0, segMins + diffMinutes);
      }
      rawAmount += (segMins / 60) * seg.hourlyRate;
    });
  }

  const timeAmount = Math.round(rawAmount);

  return {
    actualSeconds: totalSeconds,
    actualMinutes,
    billedMinutes,
    singleMinutes: Math.round(singleSeconds / 60),
    multiMinutes: Math.round(multiSeconds / 60),
    timeAmount,
  };
}
// === [/BLOCK 2] ===

// === [BLOCK 3: تجميع وفرز المشروبات المكررة] ===
export function groupOrderItems(items: OrderItem[]): GroupedDrinkItem[] {
  const map = new Map<string, GroupedDrinkItem>();

  for (const item of items) {
    const key = `${item.drink_id ?? "custom"}__${item.drink_name}__${Number(item.unit_price)}`;
    const existing = map.get(key);
    if (existing) {
      existing.quantity += Number(item.quantity);
      existing.total_price += Number(item.total_price);
    } else {
      map.set(key, {
        drink_id: item.drink_id,
        drink_name: item.drink_name,
        unit_price: Number(item.unit_price),
        quantity: Number(item.quantity),
        total_price: Number(item.total_price),
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.drink_name.localeCompare(b.drink_name, "ar")
  );
}
// === [/BLOCK 3] ===