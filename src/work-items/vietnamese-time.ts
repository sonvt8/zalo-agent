import { DateTime } from "luxon";
import { ZONE } from "./commands.js";

const days: Record<string, number> = { hai: 1, ba: 2, tư: 3, bốn: 3, năm: 4, sáu: 5, bảy: 6, bẩy: 6 };
const amounts: Record<string, number> = {
  một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10,
  "mười một": 11, "mười hai": 12,
};
const invalid = "⏰ Hãy ghi một hạn cụ thể, ví dụ “3 giờ chiều mai” hoặc “ngày/tháng/năm 15:00” (giờ Việt Nam).";
const past = "⏰ Mốc này đã qua. Hãy chọn thời gian khác, ví dụ “3 giờ chiều mai”.";
export type Deadline = { due?: string; error?: string; rest?: string };

// Bỏ đúng đoạn thời gian, kể cả khi thứ tự giờ và ngày đảo nhau.
// Không thay chữ trong tên việc hoặc trong các trường hợp có nhiều mốc.
function withoutTime(text: string, parts: RegExpMatchArray[]) {
  let rest = text;
  for (const part of parts.sort((a, b) => b.index! - a.index!)) {
    const start = part.index!;
    const before = rest.slice(0, start)
      .replace(/(?:^|\s)(?:(?:vào|lúc|hạn(?: chót)?(?: là)?|deadline|chậm nhất|trước|đến|tới|ngày|khoảng)(?:\s*[:：]\s*|\s+))+$/iu, " ");
    rest = before + " " + rest.slice(start + part[0].length);
  }
  return rest.replace(/\s+/g, " ").trim();
}

export function naturalDeadline(text: string, now: Date, oldDue?: string): Deadline {
  const local = DateTime.fromJSDate(now, { zone: ZONE });
  const s = text.toLowerCase();
  const dates = [...s.matchAll(/(?<![\p{L}\d/])(?:(sáng|chiều|tối|trưa)\s+)?(\d{1,2}\/\d{1,2}(?:\/\d{4})?|hôm nay|ngày kia|ngày mốt|(?:ngày )?mai|(?:thứ (?:hai|ba|tư|bốn|năm|sáu|bảy|bẩy|[2-7])|chủ nhật)(?: tuần (?:này|sau|tới))?|cuối tháng(?: này)?|nay)(?![\p{L}\d/])/gu)]
    .filter(m => m[2] !== "nay" || m[1]);
  const clocks = [...s.matchAll(/(?<![\p{L}\d:/])(\d{1,2}|mười một|mười hai|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)(?:\s*(?:giờ|h)(?:\s*(rưỡi|\d{2}(?!\/))(?:\s*phút)?)?|:(\d{2})|\s+(rưỡi))(?:\s*(sáng|chiều|tối|trưa)(?!\s+(?:nay|mai|ngày|hôm|thứ|chủ nhật|\d{1,2}\/)))?(?![\d:/\p{L}])/gu)];
  const durations = [...s.matchAll(/(?:trong(?: vòng)?|sau|thêm|gia hạn(?: thêm)?)\s+(\d{1,3}|một|hai|ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(ngày|tuần|giờ|tiếng|phút)(?: nữa)?(?!\p{L})/gu)];
  const bad = { error: invalid };
  if (dates.length > 1 || clocks.length > 1 || durations.length > 1 ||
      /cuối tuần|đầu tuần|ngày làm việc|sớm nhất|hoặc|hay là|giờ kém/.test(s)) return bad;
  if (durations.length) {
    const [phrase, amount, unit] = durations[0];
    const n = amounts[amount] ?? Number(amount);
    if (dates.length || !n || (clocks.length && !phrase.includes(clocks[0][0]))) return bad;
    const from = oldDue ? DateTime.fromISO(oldDue, { zone: ZONE }) : local;
    const date = from.plus(unit === "giờ" || unit === "tiếng" ? { hours: n } :
      unit === "phút" ? { minutes: n } : unit === "tuần" ? { weeks: n } : { days: n });
    return date > local ? { due: date.toUTC().toISO()!, rest: withoutTime(text, durations) } : bad;
  }
  if (!dates.length && !clocks.length) return {};
  const rest = withoutTime(text, [...dates, ...clocks]);
  if (!clocks.length) return { ...bad, rest };
  const [, hour, minutes, afterColon, half, period] = clocks[0];
  const prefix = dates[0]?.[1];
  const part = prefix ?? period;
  const date = dates[0]?.[2] ?? "hôm nay";
  if (!dates.length && !part) return { ...bad, rest };
  if (period && prefix && period !== prefix) return bad;
  let h = amounts[hour] ?? Number(hour);
  const minute = minutes === "rưỡi" || half ? 30 : Number(minutes ?? afterColon ?? 0);
  if (h > 23 || minute > 59 || (part === "sáng" && h >= 12) || (part && part !== "sáng" && h === 0)) return bad;
  if (part && part !== "sáng" && h < 12 && !(part === "trưa" && h === 11)) h += 12;
  if ((part === "trưa" && (h < 11 || h > 13)) ||
      (part === "chiều" && (h < 12 || h > 18)) || (part === "tối" && h < 18)) return bad;
  let day = local.startOf("day");
  if (date.includes("/")) {
    const [d, m, y] = date.split("/").map(Number);
    if (!y) return { error: "📅 Cần cả năm trong ngày hẹn. Bạn cũng có thể ghi “3 giờ chiều mai”.", rest };
    day = DateTime.fromObject({ year: y, month: m, day: d }, { zone: ZONE });
  } else if (date.includes("mai")) day = day.plus({ days: 1 });
  else if (/kia|mốt/.test(date)) day = day.plus({ days: 2 });
  else if (date.startsWith("cuối tháng")) day = day.endOf("month").startOf("day");
  else if (date !== "hôm nay" && date !== "nay") {
    const word = date.split(" ")[1];
    const target = date.startsWith("chủ nhật") ? 7 : days[word] ?? (Number(word) - 1);
    let delta = target - local.weekday;
    if (/tuần (sau|tới)/.test(date) || (delta < 0 && !date.includes("tuần này"))) delta += 7;
    day = day.plus({ days: delta });
  }
  const result = day.set({ hour: h, minute });
  if (!result.isValid) return { ...bad, rest };
  return result > local ? { due: result.toUTC().toISO()!, rest } : { error: past, rest };
}
