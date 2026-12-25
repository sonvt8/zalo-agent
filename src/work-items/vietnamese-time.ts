import { DateTime } from "luxon";
import { ZONE } from "./commands.js";

const days: Record<string, number> = { hai: 1, ba: 2, tư: 3, bốn: 3, năm: 4, sáu: 5, bảy: 6, bẩy: 6 };
const amounts: Record<string, number> = { một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10 };
const invalid = "Cần một hạn rõ ràng trong tương lai, ví dụ ngày/tháng/năm 17:00 (giờ Việt Nam).";
type Deadline = { due?: string; error?: string; matched?: string[] };

export function naturalDeadline(text: string, now: Date, oldDue?: string): Deadline {
  const local = DateTime.fromJSDate(now, { zone: ZONE });
  const s = text.toLowerCase();
  const dateParts = [...s.matchAll(/(?<![\p{L}\d/])(?:\d{1,2}\/\d{1,2}(?:\/\d{4})?|hôm nay|ngày kia|ngày mốt|(?:ngày )?mai|(?:thứ (?:hai|ba|tư|bốn|năm|sáu|bảy|bẩy|[2-7])|chủ nhật)(?: tuần (?:này|sau|tới))?|cuối tháng(?: này)?)(?![\p{L}\d/])/gu)];
  const hours = [...s.matchAll(/(?<![\d:/])(\d{1,2})(?:\s*(?:giờ|h)(?:\s*(\d{2})(?:\s*phút)?)?|:(\d{2}))(?:\s*(sáng|chiều|tối|trưa))?(?![\d:/\p{L}])/gu)];
  const durations = [...s.matchAll(/(?:trong(?: vòng)?|sau|thêm|gia hạn(?: thêm)?)\s+(\d{1,3}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(ngày|tuần|giờ)(?!\p{L})/gu)];
  const bad = { error: invalid };
  if (dateParts.length > 1 || hours.length > 1 || durations.length > 1 ||
      /cuối tuần|đầu tuần|ngày làm việc|sớm nhất|hoặc|hay là/.test(s)) return bad;
  if (durations.length) {
    const [phrase, amount, unit] = durations[0];
    const n = amounts[amount] ?? Number(amount);
    if (dateParts.length || !n || (hours.length && !phrase.includes(hours[0][0]))) return bad;
    const from = oldDue ? DateTime.fromISO(oldDue, { zone: ZONE }) : local;
    const date = from.plus(unit === "giờ" ? { hours: n } : unit === "tuần" ? { weeks: n } : { days: n });
    return date > local ? { due: date.toUTC().toISO()!, matched: [phrase] } : bad;
  }
  if (!dateParts.length && !hours.length) return {};
  if (!dateParts.length || !hours.length) return bad;
  const date = dateParts[0][0];
  const [clock, hour, minutes, afterColon, period] = hours[0];
  let h = Number(hour);
  const minute = Number(minutes ?? afterColon ?? 0);
  const prefix = s.slice(0, dateParts[0].index).match(/(sáng|chiều|tối|trưa)\s*$/)?.[1];
  const part = period ?? prefix;
  if (period && prefix && prefix !== period) return bad;
  if (h > 23 || minute > 59 || (part === "sáng" && h >= 12)) return bad;
  if (part && part !== "sáng" && h < 12) h += 12;
  let day = local.startOf("day");
  if (date.includes("/")) {
    const [d, m, y] = date.split("/").map(Number);
    if (!y) return bad;
    day = DateTime.fromObject({ year: y, month: m, day: d }, { zone: ZONE });
  } else if (date.includes("mai")) day = day.plus({ days: 1 });
  else if (/kia|mốt/.test(date)) day = day.plus({ days: 2 });
  else if (date.startsWith("cuối tháng")) day = day.endOf("month").startOf("day");
  else if (date !== "hôm nay") {
    const word = date.split(" ")[1];
    const target = date.startsWith("chủ nhật") ? 7 : days[word] ?? (Number(word) - 1);
    let delta = target - local.weekday;
    if (/tuần (sau|tới)/.test(date) || (delta < 0 && !date.includes("tuần này"))) delta += 7;
    day = day.plus({ days: delta });
  }
  const result = day.set({ hour: h, minute });
  return result.isValid && result > local ? { due: result.toUTC().toISO()!, matched: [date, clock] } : bad;
}
