import type { Mention } from "zca-js";
import { getTuning } from "../config/runtime-tuning-settings.js";
import { code, localTime, type Assignment, type Fields } from "./commands.js";
import { shortText } from "./reports.js";

export type AssignmentNotice = { msg: string; mentions: Mention[] };

// Tính vị trí UTF-16 ngay khi ghép từng tên. Không tìm lại tên trong tiêu đề hoặc kết quả.
export function assignmentSummary(data: Fields, heading = "", mentions?: Mention[]) {
  const lines = [heading, data.title && "📋 Công việc · " + data.title].filter(Boolean);
  if (data.people?.length) {
    const start = lines.length ? lines.join("\n").length + 1 : 0;
    let row = "👤 Người nhận · ";
    for (const [i, person] of data.people.entries()) {
      if (i) row += ", ";
      const tag = "@" + person.name;
      mentions?.push({ uid: person.uid, pos: start + row.length, len: tag.length });
      row += tag;
    }
    lines.push(row);
  }
  if (data.due) lines.push("⏰ Hạn nộp · " + localTime(data.due) + " (giờ Việt Nam)");
  if (data.expected) lines.push("📦 Kết quả · " + data.expected);
  return lines.join("\n");
}

// Chia theo người, trước khi ghi việc. Mỗi người chỉ được tag một lần, không cắt giữa tên.
export function assignmentNotices(data: Assignment, number: number, bot = "@Bot"): AssignmentNotice[] | undefined {
  const heading = "✅ Đã giao việc " + code(number) + "\n";
  const id = "#" + String(number).padStart(3, "0");
  const steps = [
    "💬 Bấm Trả lời tin này, chọn tên bot và gửi một lệnh",
    bot + " nhận",
    bot + " tiến độ 50%",
    bot + " xong <kết quả hoặc liên kết>",
    "",
    "🔎 Xem lại · " + bot + " chi tiết " + id,
  ].join("\n");
  const maxChars = getTuning("ZALO_MAX_MESSAGE_CHARS");
  const maxBytes = getTuning("ZALO_RICH_TEXT_MAX_PAYLOAD_BYTES");
  const maxParts = getTuning("ZALO_MAX_MESSAGE_PARTS");
  function format(fields: Fields, guide: string) {
    const mentions: Mention[] = [];
    const msg = assignmentSummary(fields, heading, mentions) + "\n\n" + guide;
    // zca-js thêm type=0 cho mỗi thẻ cá nhân khi tạo mentionInfo.
    const info = JSON.stringify(mentions.map(m => ({ ...m, type: 0 })));
    if (msg.length <= maxChars && Buffer.byteLength(msg) + Buffer.byteLength(info) <= maxBytes) {
      return { msg, mentions };
    }
  }
  const full = format(data, steps);
  if (full) return [full];

  // Danh sách dài hoặc trần gửi thấp. Mỗi phần vẫn có mã, hạn và cách xem toàn văn.
  const parts: AssignmentNotice[] = [];
  const guide = "🔎 " + bot + " chi tiết " + id;
  const compact = { title: shortText(data.title), due: data.due, expected: shortText(data.expected) };
  const people = data.people.map(p => ({ uid: p.uid, name: shortText(p.name, 40) }));
  for (let first = 0; first < people.length;) {
    if (parts.length >= maxParts) return;
    let part: AssignmentNotice | undefined;
    for (let end = first + 1; end <= people.length; end++) {
      const next = format({ ...compact, people: people.slice(first, end) }, guide);
      if (!next) break;
      part = next;
    }
    if (!part) return;
    parts.push(part);
    first += part.mentions.length;
  }
  return parts;
}

export function askForMissing(data: Fields, tag = "@Bot", hint?: string) {
  const missing = [!data.people?.length && "người nhận", !data.title && "tên việc",
    !data.due && "hạn nộp", !data.expected && "kết quả cần nộp"].filter(Boolean);
  const example = !data.people?.length && !data.title ? "nhờ @An kiểm kê kho trước 3 giờ chiều mai, gửi bảng kê" :
    !data.people?.length ? "@An" : !data.title ? "tên việc: Kiểm kê kho" :
    !data.due ? "trước 3 giờ chiều mai" + (!data.expected ? ", gửi file Excel" : "") : "gửi file Excel";
  const summary = assignmentSummary(data);
  return [
    "✍️ Cần bổ sung " + missing.join(", "),
    ...(summary ? ["", summary] : []),
    ...(hint ? [hint] : []),
    "",
    "Trong 20 phút, gọi lại bot và bổ sung thông tin.",
    "Ví dụ “" + tag + " " + example + "”",
    "Để bỏ nháp, gửi “" + tag + " hủy nháp”.",
  ].join("\n");
}
