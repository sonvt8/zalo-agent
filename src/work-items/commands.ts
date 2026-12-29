import { DateTime } from "luxon";
import type { ParsedMessage } from "../zalo/zalo-message-parser.js";
import { groupId } from "./group-scope.js";

export const ZONE = "Asia/Ho_Chi_Minh";
export const code = (n: number) => "#CV-" + String(n).padStart(3, "0");
export const localTime = (iso: string) => DateTime.fromISO(iso, { zone: ZONE }).toFormat("dd/MM/yyyy HH:mm");
export type Person = { uid: string; name: string };
export type Assignment = {
  type: "assign"; people: Person[]; title: string; due: string; expected: string; quoteId?: string;
};
export type Fields = Partial<Pick<Assignment, "people" | "title" | "due" | "expected" | "quoteId">>;
export type Edits = Partial<Pick<Assignment, "title" | "expected" | "due" | "people">>;
export type Change = { type: "change"; action: Action; no: number; value: string; fromQuote?: boolean; suggested?: boolean; version?: number };
export type Command =
  | Assignment
  | { type: "edit"; no: number; fields: Edits }
  | { type: "help" | "mine" | "late" | "weekly" | "soon" | "review" | "backlog" | "owned" }
  | { type: "search"; query: string }
  | { type: "collect"; fields: Fields; hint?: string }
  | { type: "discard"; token?: string }
  | { type: "error"; message: string }
  | { type: "confirm"; token: string }
  | Change;
export type Action = "nhận" | "tiến độ" | "vướng" | "xong" | "duyệt" | "trả lại" | "hủy" | "gia hạn" |
  "duyệt hạn" | "từ chối hạn" | "chi tiết";
const error = (message: string): Command => ({ type: "error", message });
export const usage = "📋 Chọn tên bot và từng người nhận bằng @ từ gợi ý của Zalo. Ghi việc, hạn và kết quả trong cùng một tin.\nVí dụ “@Bot nhờ @An kiểm kê kho trước 3 giờ chiều mai, gửi bảng kê”.";
const tracking = "💬 Trả lời tin gốc, ví dụ “@Bot giao việc này cho @An trước 3 giờ chiều mai, gửi biên bản”.";
export const HELP = [
  "📋 Giao ngay khi đủ thông tin",
  "@Bot nhờ @An kiểm kê kho trước 3 giờ chiều mai, gửi bảng kê.",
  "Chọn từng tên từ gợi ý @ của Zalo.",
  "",
  "🔎 Tra cứu",
  "@Bot việc tôi đã giao",
  "@Bot việc của tôi",
  "@Bot chi tiết #001",
  "",
  "💬 Trả lời tin giao việc",
  "Người giao · @Bot sửa hạn 16h ngày mai",
  "Người nhận · @Bot xong Đã kiểm đủ 12 hộp",
  "Đủ kết quả là hoàn thành. Xem thêm trên web.",
].join("\n");

export function botTag(msg: ParsedMessage, selfId: string) {
  const mentions = msg.rawData.mentions;
  const tag = Array.isArray(mentions) && mentions.find(m => m?.uid === selfId);
  const name = tag && msg.text.slice(tag.pos, tag.pos + tag.len).trim();
  return name && /^@[^@\r\n|]{1,100}$/u.test(name) ? name : "@Bot";
}

export function parseDue(text: string, now: Date): { due: string } | { message: string } {
  const parts = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?\s+(\d{1,2})(?::(\d{2})|h(\d{2})?)$/i.exec(text.trim());
  if (!parts) return { message: "Cần ghi hạn dạng ngày/tháng/năm giờ:phút, giờ Việt Nam." };
  const [, day, month, year, hour, minute, minH] = parts;
  const date = DateTime.fromObject({
    day: +day, month: +month, year: year ? +year : DateTime.fromJSDate(now, { zone: ZONE }).year,
    hour: +hour, minute: Number(minute ?? minH ?? 0),
  }, { zone: ZONE });
  if (!date.isValid || +hour > 23) return { message: "Ngày hoặc giờ không hợp lệ. Vui lòng kiểm tra lại hạn." };
  if (date.toMillis() <= now.getTime()) return { message: "Hạn đã qua. Gửi lại lệnh với ngày, tháng, năm và giờ trong tương lai." };
  if (!year) return { message: "Vui lòng xác nhận bằng cách gửi lại lệnh với đủ năm, ví dụ " + date.toFormat("dd/MM/yyyy HH:mm") + "." };
  return { due: date.toUTC().toISO()! };
}

// Trích dẫn là dữ liệu do máy khách khai, không dùng để chứng minh tác giả hay cấp quyền.
export function quotedText(msg: ParsedMessage) {
  const q = msg.rawData.quote as Record<string, unknown> | undefined;
  if (!msg.trichDan?.msgIdGoc || !q ||
      [q.threadId, q.groupId, q.idTo].some(id => id != null && String(id) !== msg.threadId)) return;
  const text = msg.trichDan.chu.trim();
  if (text && !/^\[(ảnh|video|tệp|sticker|tin nhắn thoại)(?: ".*")?\]$/u.test(text)) return text;
}

// Các vị trí của Zalo tính theo UTF-16. UID chỉ đến từ metadata của lệnh.
export function calledFirst(msg: ParsedMessage, selfId: string) {
  const mentions = msg.rawData.mentions;
  return !!selfId && msg.senderId !== selfId && Array.isArray(mentions) &&
    mentions.some(m => m?.uid === selfId && Number.isInteger(m.pos) && m.pos >= 0 &&
      Number.isInteger(m.len) && m.len >= 2 && m.pos + m.len <= msg.text.length &&
      !msg.text.slice(0, m.pos).trim() && msg.text[m.pos] === "@");
}

export function readHeader(msg: ParsedMessage, selfId: string, natural = false) {
  const mentions = msg.rawData.mentions;
  if (!Array.isArray(mentions) || !selfId) return;
  const sorted = [...mentions].sort((a, b) => Number(a?.pos) - Number(b?.pos));
  const people = new Map<string, Person>();
  const head = natural ? msg.text : msg.text.split("|", 1)[0];
  let masked = "";
  let position = 0;
  let command = "";
  for (const m of sorted) {
    if (typeof m?.uid !== "string" || !Number.isInteger(m.pos) || !Number.isInteger(m.len) ||
        m.pos < position || m.len < 2 || m.pos + m.len > head.length || head[m.pos] !== "@") return;
    const gap = head.slice(position, m.pos);
    if (position) masked += gap + " [người nhận] ";
    if (!position && (gap.trim() || m.uid !== selfId)) return;
    if (position && (m.uid === selfId || !groupId.safeParse(m.uid).success)) return;
    const name = head.slice(m.pos + 1, m.pos + m.len).trim();
    if (!name || name.length > 100 || /[\r\n|]/.test(name)) return;
    if (position) {
      if (!people.size) command = gap.trim().toLowerCase();
      else if (!natural && gap.replace(/[,\s]/g, "")) return;
      people.set(m.uid, { uid: m.uid, name });
    }
    position = m.pos + m.len;
  }
  if (!position) return;
  if (!natural && people.size && head.slice(position).trim()) return;
  return { people: [...people.values()], command, tail: msg.text.slice(position).trim(),
    masked: (masked + msg.text.slice(position)).trim() };
}

export function parseCommand(msg: ParsedMessage, selfId: string, now: Date): Command {
  const header = readHeader(msg, selfId);
  if (!header) return error(usage);
  const { people, command, tail } = header;
  if (people.length) {
    const follow = command === "theo dõi";
    if (!follow && command !== "giao") return error(usage);
    if (people.length > 50) return error("Tối đa 50 người trong một lệnh giao việc.");
    const fields = tail.split("|").map(s => s.trim());
    if (fields.shift() || fields.length !== (follow ? 2 : 3)) return error(follow ? tracking : usage);
    const title = follow ? quotedText(msg) : fields.shift();
    if (follow && (!msg.trichDan?.msgIdGoc || !title)) return error("Không đọc được tin cần theo dõi. " + usage);
    if (!title || !fields[1]) return error("Cần ghi rõ công việc và kết quả yêu cầu. " + usage);
    if (title.length > 500 || fields[1].length > 500) return error("Mỗi phần công việc và kết quả tối đa 500 ký tự.");
    const deadline = parseDue(fields[0], now);
    if ("message" in deadline) return error(deadline.message + "\n" + usage);
    return { type: "assign", title, people, due: deadline.due, expected: fields[1],
      ...(follow ? { quoteId: msg.trichDan!.msgIdGoc } : {}) };
  }
  const lower = tail.toLowerCase();
  const cancel = /^(?:hủy|huỷ|bỏ) (?:bản )?nháp(?:\s+([a-f0-9]{8}))?$/.exec(lower);
  if (cancel) return { type: "discard", token: cancel[1] };
  if (/^việc tôi (?:đã )?giao$/u.test(lower)) return { type: "owned" };
  if (lower === "việc của tôi") return { type: "mine" };
  if (lower === "quá hạn") return { type: "late" };
  if (lower === "báo cáo tuần") return { type: "weekly" };
  const confirm = /^xác nhận\s+([a-f0-9]{8})$/.exec(lower);
  if (confirm) return { type: "confirm", token: confirm[1] };
  if (/^(giao|theo dõi)\b/iu.test(lower)) return error(usage);
  const m = /^(nhận|tiến độ|vướng|xong|duyệt|trả lại|hủy|gia hạn|duyệt hạn|từ chối hạn|chi tiết)\s+#(?:CV-)?(\d{1,9})(?:\s+([\s\S]+))?$/iu.exec(tail);
  if (!m || !Number(m[2])) return { type: "help" };
  const action = m[1].toLowerCase() as Action;
  const value = m[3]?.trim() ?? "";
  if (action === "xong" && !value) {
    const evidence = quotedText(msg);
    if (!evidence) return error("Gửi kết quả hoặc liên kết sau mã việc.");
    if (evidence.length > 1000) return error("Nội dung cập nhật tối đa 1.000 ký tự.");
    return { type: "change", no: Number(m[2]), action, value: evidence, fromQuote: true };
  }
  return parseChange(action, Number(m[2]), value, now);
}

// Chỉ áp dụng cho một tin đã liên kết chính xác. Kiểm tra quyền trong giao dịch ghi.
export function taskReply(text: string, no: number, now: Date): Command | undefined {
  if (/^(?:đã )?nhận(?: việc)?[.!]*$/iu.test(text)) return parseChange("nhận", no, "", now);
  if (/^\d{1,3}%$/.test(text)) return parseChange("tiến độ", no, text, now);
  if (/^(?:duyệt|duyệt hạn|từ chối hạn|hủy|chi tiết)$/iu.test(text)) {
    return parseChange(text.toLowerCase() as Action, no, "", now);
  }
  const match = /^(tiến độ|vướng|xong|trả lại|gia hạn)(?:\s+([\s\S]+))?$/iu.exec(text);
  if (!match) return;
  const action = match[1].toLowerCase() as Action;
  const value = match[2]?.trim() ?? "";
  if (action === "gia hạn" && !/^\d{1,2}\//.test(value)) return;
  if (action === "tiến độ" && !/^\d+%$/.test(value)) return;
  if (action === "xong" && (!value || /^(?:rồi|rồi nhé|nhé|việc này|xong)[.!]*$/iu.test(value))) {
    return error("Hãy ghi kết quả, ví dụ “@Bot xong Kho còn 12 hộp”.");
  }
  const prose = value.replace(/https?:\/\/\S+/giu, "");
  if (prose.includes("?") || /(?:^|\s)(?:hoặc|hay là|và (?:hủy|huỷ|duyệt|giao|nhận|trả lại))\s/iu.test(prose)) return;
  return parseChange(action, no, value, now);
}

function parseChange(action: Action, no: number, value: string, now: Date): Command {
  if (action === "gia hạn") {
    const time = parseDue(value, now);
    if ("message" in time) return error(time.message);
    value = time.due;
  } else if (action === "tiến độ") {
    if (!/^(?:\d{1,2}|100)%$/.test(value)) return error("Ghi tiến độ từ 0% đến 100%.");
    value = value.slice(0, -1);
  } else if (["xong", "vướng", "trả lại"].includes(action)) {
    if (/^(?:chưa|không|đừng|khoan)(?:\s|[?.!]|$)/iu.test(value) || /\?$/.test(value)) {
      return error("Chưa rõ yêu cầu cập nhật. Gửi một lệnh kèm kết quả hoặc lý do.");
    }
    if (!value) return error(action === "xong" ? "Gửi kết quả hoặc liên kết sau mã việc." : "Vui lòng ghi rõ lý do.");
  } else if (value) return error("Mỗi tin chỉ chứa một lệnh. Kiểm tra phần sau mã việc.");
  if (value.length > 1000) return error("Nội dung cập nhật tối đa 1.000 ký tự.");
  return { type: "change", no, action, value };
}
