import { localTime, type Fields } from "./commands.js";

export function assignmentSummary(data: Fields) {
  return [
    data.title && "📋 Công việc · " + data.title,
    data.people?.length && "👤 Người nhận · " + data.people.map(p => p.name).join(", "),
    data.due && "⏰ Hạn nộp · " + localTime(data.due) + " (giờ Việt Nam)",
    data.expected && "📦 Kết quả · " + data.expected,
  ].filter(Boolean).join("\n");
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
